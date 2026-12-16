import {Vector3,MathUtils} from 'three'

// Smooth positions and joint influences with the same stencil, including
// on the edges that used to be split between skin and glove materials.
function blend(stencil){
  const point=new Vector3(),color=new Vector3(),links=new Map()
  for(const [v,t] of stencil){
    point.addScaledVector(v.point,t)
    color.addScaledVector(v.color,t)
    for(let k=0;k<4;k++)if(v.weights[k]){
      const j=v.joints[k]
      links.set(j,(links.get(j)||0)+v.weights[k]*t)
    }
  }
  const top=[...links].sort((a,b)=>b[1]-a[1]).slice(0,4)
  const scale=255/top.reduce((s,[,w])=>s+w,0)
  const joints=new Uint8Array(4),weights=new Uint8Array(4)
  top.forEach(([j,w],k)=>{
    weights[k]=Math.round(w*scale)
    if(weights[k])joints[k]=j
  })
  weights[0]+=255-weights.reduce((a,b)=>a+b,0)
  return {point,color,normal:new Vector3(),joints,weights}
}

// The original gloves were bound by proximity. Some vertices on the sides
// of the long fingers follow the next digit. Use connectivity below the webs
// to transfer those weights to the same phalanx of the correct finger.
function separateDigits(ctx,verts){
  const bones=ctx.rig.joints.map(j=>ctx.nodes[j].name)
  const digit=name=>name.match(/^(?:Left|Right)(?:Index|Middle|Ring|Little|Thumb)/)?.[0]
  const loose=new Set(verts.filter(v=>v.point.y<.778))
  while(loose.size){
    const finger=new Set([loose.values().next().value])
    const count=new Map()
    for(const v of finger){
      loose.delete(v)
      for(const n of v.adj)if(loose.has(n))finger.add(n)
      const name=digit(bones[v.joints[0]])
      if(name)count.set(name,(count.get(name)||0)+1)
    }
    if(!count.size)continue
    const [owner]=[...count].sort((a,b)=>b[1]-a[1])[0]
    for(const v of finger){
      v.joints=v.joints.map(j=>{
        const from=digit(bones[j])
        if(!from||from===owner)return j
        const to=bones.indexOf(bones[j].replace(from,owner))
        return to===-1?j:to
      })
    }
  }
}

const bell=x=>Math.exp(-x*x)
function sculpt(point,normal){
  const {x,y,z}=point
  const sign=Math.sign(x)
  const u=.90*(z-.04)-.43*(Math.abs(x)-.233)
  const d=.90*(Math.abs(x)-.233)+.43*(z-.04)
  // Subtle knuckle lines radiate toward the wrist. Scoop the centre of the
  // palm between the ball of the thumb and the pad below the little finger.
  const knuckle=bell((y-.794)/.019)
  const fan=1-.27*MathUtils.smoothstep(y,.790,.824)
  const tendons=[-.023,-.007,.009,.024].reduce((v,a)=>v+bell((u-a*fan)/.0045),0)
  const back=MathUtils.smoothstep(d,.003,.015)
  const hollow=bell(u/.013)*bell((y-.803)/.016)
  const relief=back*knuckle*.00063*tendons+(1-back)*hollow*.00145
  point.x+=sign*.90*relief
  point.z+=.43*relief
  // Restore the slight fullness over the finger joints lost to smoothing.
  const pulp=.00039*bell((y-.759)/.016)+.00031*bell((y-.782)/.011)
  point.addScaledVector(normal,pulp)
}

function refine(ctx,verts,faces){
  const edges=new Map(),triangles=[]
  const key=(a,b)=>Math.min(a,b)*verts.length+Math.max(a,b)
  for(let i=0;i<faces.length;i+=3){
    for(let j=0;j<3;j++){
      const a=faces[i+j],b=faces[i+(j+1)%3],c=faces[i+(j+2)%3]
      verts[a].adj.add(verts[b])
      const id=key(a,b)
      if(!edges.has(id))edges.set(id,{index:verts.length+edges.size,a,b,opposite:[]})
      edges.get(id).opposite.push(c)
    }
  }
  separateDigits(ctx,verts)
  // Relax the uneven triangulation at the back of the former glove before
  // subdivision. Keep the pads, webs, nail beds and cuff out of this pass.
  const relaxed=verts.map(v=>{
    const {y}=v.point
    const t=.54*bell((y-.812)/.016)
    return blend([[v,1-t],...[...v.adj].map(n=>[n,t/v.adj.size])])
  })
  verts.forEach((v,i)=>Object.assign(v,relaxed[i]))
  const smooth=verts.map(v=>{
    const t=.28+.14*MathUtils.smoothstep(v.point.y,.741,.77)
    return blend([[v,1-t],...[...v.adj].map(n=>[n,t/v.adj.size])])
  })
  for(const {a,b,opposite} of edges.values()){
    if(opposite.length!==2)throw Error('Open hand surface')
    const [c,d]=opposite
    smooth.push(blend([[verts[a],.375],[verts[b],.375],[verts[c],.125],[verts[d],.125]]))
  }
  for(let i=0;i<faces.length;i+=3){
    const a=faces[i],b=faces[i+1],c=faces[i+2]
    const u=edges.get(key(a,b)).index,v=edges.get(key(b,c)).index,w=edges.get(key(c,a)).index
    triangles.push(a,u,w,b,v,u,c,w,v,u,v,w)
  }
  // Rebuild continuous normals over the former emblem and glove hem.
  const ab=new Vector3(),ac=new Vector3()
  for(let i=0;i<triangles.length;i+=3){
    const a=smooth[triangles[i]],b=smooth[triangles[i+1]],c=smooth[triangles[i+2]]
    const normal=ab.subVectors(b.point,a.point).cross(ac.subVectors(c.point,a.point))
    a.normal.add(normal)
    b.normal.add(normal)
    c.normal.add(normal)
  }
  for(const v of smooth)v.normal.normalize()
  return {smooth,triangles}
}

function nacre(ctx,n){
  const c=ctx.attr(n,'COLOR_0'),data=new Float32Array(c.count*3)
  for(let i=0;i<c.count;i++){
    const edge=MathUtils.smoothstep(c.getY(i),.84,.96)
    data[3*i]=c.getX(i)
    data[3*i+1]=.815*c.getY(i)+.17*edge
    data[3*i+2]=.96*c.getZ(i)+.04*edge
  }
  ctx.prim(n).attributes.COLOR_0=ctx.store(data,'VEC3',false,34962)
}

// The four materials on the donor hand partition one surface. In particular,
// the blue emblem fills a cutout in the back of the hand. Weld exact matches
// at the split boundaries before adjusting the knuckles or skin shading.
export function hands(ctx){
  for(const side of ['Left','Right']){
    const parts=ctx.nodes.filter(n=>n.extras?.sourceGroup?.endsWith('/'+side+' arm/Half gloves'))
    const fingers=parts.find(n=>n.name==='Fingers')
    const unique=new Map(),verts=[],faces=[]
    for(const n of parts){
      if(n.name==='Nacre • nail plate'){
        nacre(ctx,n)
        ctx.keep.add(n)
        n.extras={sourceGroup:ctx.label+'/hands/'+side+' nails'}
        continue
      }
      const a=ctx.prim(n).attributes
      const p=ctx.attr(n,'POSITION'),color=ctx.attr(n,'COLOR_0'),normal=ctx.attr(n,'NORMAL')
      const joints=ctx.data(a.JOINTS_0),weights=ctx.data(a.WEIGHTS_0)
      const remap=[]
      for(let i=0;i<p.count;i++){
        const point=new Vector3().fromBufferAttribute(p,i)
        const key=point.toArray().join('/')
        if(!unique.has(key)){
          unique.set(key,verts.length)
          sculpt(point,new Vector3().fromBufferAttribute(normal,i))
          verts.push({point,
            color:new Vector3().fromBufferAttribute(color,i),adj:new Set(),
            joints:joints.subarray(i*4,i*4+4),weights:weights.subarray(i*4,i*4+4)})
        }
        remap.push(unique.get(key))
      }
      for(const index of ctx.attr(n,'indices').array)faces.push(remap[index])
    }
    for(const v of verts){
      const {x,y,z}=v.point
      const t=y-.870-.24*(Math.abs(x)-.228)-.10*(z-.034)
      const occlusion=MathUtils.smoothstep(t,-.044,-.011)
      const base=new Vector3(1-.22*occlusion,.965-.30*occlusion,.978-.26*occlusion)
      const flush=bell((y-.789)/.009)+.55*bell((y-.760)/.004)
      v.color.lerp(base,.13+.87*MathUtils.smoothstep(y,.77,.794))
      v.color.y-=.048*flush
      v.color.z-=.027*flush
    }
    const {smooth,triangles}=refine(ctx,verts,faces)
    const p=ctx.prim(fingers),a=p.attributes
    for(const [key,k] of [['POSITION','point'],['NORMAL','normal'],['COLOR_0','color']]){
      const data=new Float32Array(smooth.length*3)
      smooth.forEach((v,i)=>v[k].toArray(data,3*i))
      a[key]=ctx.store(data,'VEC3',key==='POSITION',34962)
    }
    for(const [key,k] of [['JOINTS_0','joints'],['WEIGHTS_0','weights']]){
      const data=new Uint8Array(smooth.length*4)
      smooth.forEach((v,i)=>data.set(v[k],4*i))
      a[key]=ctx.store(data,'VEC4',false,34962)
    }
    ctx.glb.accessors[a.WEIGHTS_0].normalized=true
    p.indices=ctx.store(new Uint16Array(triangles),'SCALAR',false,34963)
    ctx.keep.add(fingers)
    ctx.glb.meshes[fingers.mesh].name=fingers.name=side+' hand'
    fingers.extras={sourceGroup:ctx.label+'/hands/'+side+' hand'}
  }
}
