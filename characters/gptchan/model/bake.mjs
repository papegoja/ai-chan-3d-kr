// Sample the surface against the rig, invert each
// weighted skin transform, then compress only the remaining nonrigid motion.
import {MeshoptSimplifier as S} from 'meshoptimizer'
import {Vector3,Matrix4} from 'three'
import {mkdtempSync,readFileSync,openSync,closeSync,writeSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync,spawnSync} from 'node:child_process'
import {pattern,regions,solve} from './transfer.js'
import {wardrobe} from './wardrobe.js'
import {retriangulate} from './retriangulate.mjs'
import {pack} from './pack.mjs'

if(!process.env.TIER){
  for(const tier of ['near','far'])execFileSync(process.execPath,['bake.mjs'],{stdio:'inherit',env:{...process.env,TIER:tier}})
}else{
  if(!['near','far'].includes(process.env.TIER))throw Error('TIER must be near or far')
  const cache=mkdtempSync(join(tmpdir(),'gp-body-'))
  try{await bake(process.env.TIER==='far',cache)}
  finally{rmSync(cache,{recursive:true,force:true})}
}

function reduce(args){
  const python=process.env.PYTHON||'python3'
  const installed=process.env.PYTHON||spawnSync(python,['-c','import numpy']).status===0
  if(installed)execFileSync(python,['reduce.py',...args],{stdio:'inherit'})
  else execFileSync('uv',['run','--no-project','--offline','--with','numpy','python','reduce.py',...args],{stdio:'inherit'})
}

function ramp(a,b,x){
  const w=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return w*w*(3-2*w)
}
async function bake(far,cache){
  const {skeleton,frame,animations}=await import('./source.mjs')
  const {stills,portrait}=await import('./capture.mjs')
  await S.ready
  const tier=far?'Far':'Near'
  const index=pattern.index.array,rest=pattern.attributes.position
  const slot=Object.fromEntries(skeleton.bones.map((b,i)=>[b.name,i]))
  wardrobe(pattern,regions)
  const color=pattern.attributes.color
  const geom=solve(frame(null,0).bones).geometry
  // Include station-dependent motion in the collapse cost to keep knots at
  // the joints. Color anchors the small hardware and the halter stitching.
  const attr=new Float32Array(rest.count*5)
  const lock=new Uint8Array(rest.count)
  for(let i=0;i<rest.count;i++){
    const y=rest.getY(i),zone=regions[i],j=i*5
    // Preserve narrow compression surfaces through mesh reduction.
    const q=geom.attributes.position
    const x=Math.abs(q.getX(i)),z=q.getZ(i),h=q.getY(i)
    // At the lower level a long diagonal can bridge the front hip
    // fold. Retain the short edges on both sides of the lifted thigh.
    if(far&&h>.846&&h<.906&&x<.079&&z>.072)lock[i]=1
    // On Far protect the collar by its pattern rows. An absolute height
    // cutoff locks most of the raised shoulder and starves other regions.
    const collar=far?y>193:h>1.335
    // Keep short edges at the back of the shoulder and the lower
    // armhole where either fold can reverse slope during a reach.
    if(far&&h>1.211&&h<1.24&&x>.130&&x<.145&&z<-.022&&z>-.052)lock[i]=1
    if(far&&h>1.275&&h<1.299&&x>.095&&x<.123&&z<-.032)lock[i]=1
    if(far&&h>1.145&&h<1.177&&x>.079&&x<.105&&z>-.006&&z<.028)lock[i]=1
    if((h>1.197&&h<1.285&&x>.079&&x<.133&&Math.abs(z)<.06)||
       (h>.463&&h<.618&&(z<.013||h>.493&&h<.596))||
       (h>.755&&h<.81&&x>.112&&z<-.026)||collar)lock[i]=1
    attr.set(color.array.subarray(i*3,i*3+3),j)
    attr[j+3]=Math.abs(zone)===1?ramp(105,76,y):ramp(-150,-204,y)
    attr[j+4]=Math.abs(zone)===1?ramp(176,128,y):ramp(27,-44,y)
  }
  for(const r of [...pattern.userData.wrists,...pattern.userData.ankles.map(a=>a.ring)])for(const i of r)lock[i]=1
  // A small triangle that is straight at rest can fold over in motion.
  // Protect the original neighbourhood of a sliver, then reduce again.
  const probes=[geom,...stills.map(mode=>solve(portrait(mode).bones).geometry)]
  // Include both sides of the fastest stride when choosing diagonals.
  // The inner seam sees a tighter fold here than in the three stills.
  if(far){
    const sprint=animations.find(a=>a.name==='Sprint')
    for(const phase of [1/3,5/6])probes.push(solve(frame(sprint,sprint.duration*phase).bones).geometry)
  }
  const u=new Vector3(),v0=new Vector3(),w0=new Vector3(),normal=new Vector3()
  let reduced
  for(let pass=0;pass<(far?16:9);pass++){
    ;[reduced]=S.simplifyWithAttributes(index,rest.array,3,attr,5,[2,2,2,.15,.16],lock,
      (far?28000:40500)*6,1,['LockBorder','RegularizeLight','PreserveFolds'])
    const alert=new Uint8Array(rest.count)
    for(const {attributes:{position:q,normal:n}} of probes){
      for(let f=0;f<reduced.length;f+=3){
        const a=reduced[f],b=reduced[f+1],c=reduced[f+2]
        if(lock[a]&&lock[b]&&lock[c])continue
        u.fromBufferAttribute(q,a)
        v0.fromBufferAttribute(q,b).sub(u)
        w0.fromBufferAttribute(q,c).sub(u)
        normal.crossVectors(v0,w0)
        const threshold=.00018*Math.max(v0.length(),w0.length(),v0.distanceTo(w0))
        if(normal.dot(u.fromBufferAttribute(n,a))<threshold)alert[a]=alert[b]=alert[c]=1
      }
    }
    let more=0
    for(let f=0;f<index.length;f+=3){
      if(alert[index[f]]||alert[index[f+1]]||alert[index[f+2]]){
        for(let j=f;j<f+3;j++)if(!lock[index[j]]){lock[index[j]]=1;more++}
      }
    }
    console.log(tier,'protected neighbours',more)
    if(!more)break
  }
  // Drop coincident opposite caps made by collapsing a thin triangle strip.
  const faces=new Map(),skip=new Set()
  for(let i=0;i<reduced.length;i+=3){
    const key=[reduced[i],reduced[i+1],reduced[i+2]].sort((a,b)=>a-b).join(',')
    if(faces.has(key)){skip.add(i);skip.add(faces.get(key))}
    else faces.set(key,i)
  }
  const indices=skip.size?reduced.filter((_,i)=>!skip.has(i-i%3)):reduced
  const [remap,n]=S.compactMesh(indices)
  const ids=new Uint32Array(n)
  remap.forEach((j,i)=>{if(j<n)ids[j]=i})
  retriangulate(indices,probes,ids)
  const take=a=>{
    const r=new Float32Array(3*n)
    ids.forEach((i,j)=>{for(let k=0;k<3;k++)r[3*j+k]=a[i*3+k]})
    return r
  }
  const positions=take(geom.attributes.position.array),normals=take(geom.attributes.normal.array)
  const joints=new Uint8Array(n*4),weights=new Float32Array(n*4)
  const body={indices,positions,normals,colors:take(color.array),joints,weights,targets:[],clips:{},patternIds:ids}
  for(let k=0;k<n;k++){
    const i=ids[k],x=rest.getX(i),y=rest.getY(i),r=regions[i]
    const side=(r?r>0:x>0)?'Left':'Right'
    const b=(a,c,w)=>{
      joints[4*k]=slot[a];joints[4*k+1]=slot[c]
      weights[4*k]=1-w;weights[4*k+1]=w
    }
    if(Math.abs(r)===1){
      const upper=side+'UpperArm',fore=side+'LowerArm'
      if(i>pattern.userData.wrists[r>0?0:1].at(-1)){
        // The first bridge row is immediately adjacent to the chest.
        // Fade in the arm influence over the first six rows. A weight
        // step here can fold a submillimetre edge after compression.
        const offset=i-pattern.userData.wrists[r>0?0:1].at(-1)-1
        const row=offset<432?1+Math.floor(offset/144):4+Math.floor((offset-432)/96)
        b('Chest',upper,ramp(33,55,Math.abs(x))*ramp(0,7,row))
      }else b(upper,fore,ramp(109,75,y))
    }else if(y<40){
      if(y< -94)b(side+'UpperLeg',side+'LowerLeg',ramp(-147,-209,y))
      else b('Hips',side+'UpperLeg',ramp(26,-45,y)*ramp(0,12,Math.abs(x)))
    }else if(y<76)b('Hips','Spine',ramp(40,76,y))
    else if(y<125)b('Spine','Chest',ramp(76,125,y))
    else b('Chest','Neck',ramp(181,206,y))
  }
  console.log(tier,n,'vertices',indices.length/3,'triangles')
  const out=openSync(join(cache,'samples'),'w'),temp=new Float32Array(n*6)
  const v=new Vector3(),matrix=new Matrix4(),e=matrix.elements
  const emphasis=[]
  function residual({bones,matrices},training=false){
    const {geometry:g,bends}=solve(bones)
    // Deep flexion closes the space between hamstring and calf. Preserve
    // these frames in the residual basis even on the sparser mesh.
    if(far&&Math.max(...bends)>116&&training)emphasis.push(count)
    for(let k=0;k<n;k++){
      const i=ids[k],a=joints[k*4]*16,b=joints[k*4+1]*16,t=weights[k*4+1]
      for(let j=0;j<16;j++)e[j]=(1-t)*matrices[a+j]+t*matrices[b+j]
      matrix.invert()
      v.fromBufferAttribute(g.attributes.position,i).applyMatrix4(matrix).toArray(temp,k*3)
      v.fromBufferAttribute(g.attributes.normal,i).transformDirection(matrix).toArray(temp,k*3+3*n)
    }
    for(let j=0;j<3*n;j++){temp[j]-=positions[j];temp[j+3*n]-=normals[j]}
    if(!temp.every(Number.isFinite))throw Error('Invalid corrective')
    return temp
  }
  let count=0
  const schedule=[]
  for(const clip of animations){
    const size=({Run:48,Walk:36,Sprint:48,Stroll:36,Idle:20})[clip.name]
    schedule.push({name:clip.name,start:count,size,duration:clip.duration})
    for(let f=0;f<size;f++){
      writeSync(out,residual(frame(clip,clip.duration*f/size),true))
      count++
    }
    console.log(tier,clip.name,count)
  }
  closeSync(out)
  // Preserve the compressed knee at full flexion on both detail levels.
  const rank=31
  reduce([cache,count,n,rank,...emphasis].map(String))
  const floats=f=>{const b=readFileSync(join(cache,f));return new Float32Array(b.buffer,b.byteOffset,b.byteLength/4)}
  const modes=floats('targets'),scores=floats('weights')
  for(let j=0;j<rank;j++){
    const start=j*n*6
    body.targets.push({position:modes.subarray(start,start+3*n),normal:modes.subarray(start+3*n,start+6*n)})
  }
  for(const mode of stills){
    const correction=residual(portrait(mode))
    const name='Fit'+mode[0].toUpperCase()+mode.slice(1)
    body.targets.push({name,position:correction.slice(0,3*n),normal:correction.slice(3*n)})
  }
  const width=body.targets.length
  for(const {name,start,size,duration} of schedule){
    const times=new Float32Array(size+1),values=new Float32Array(width*(size+1))
    for(let f=0;f<=size;f++){
      times[f]=duration*f/size
      const j=(start+f%size)*rank
      values.set(scores.subarray(j,j+rank),f*width)
    }
    body.clips[name]={times,weights:values}
  }
  await pack(body,far)
}
