import {lowerInk,outerLid} from './eyelid.mjs'
import {MathUtils as M} from 'three'
import {iris} from './iris.mjs'
import {waistRise} from './proportions.mjs'
const smooth=(a,b,t)=>M.smoothstep(t,a,b)
const bell=t=>Math.exp(-t*t)
const scale=1.15
function head(x,y,z){
  return [1.185*x,1.4+scale*(y-1.4)-.012*smooth(1.338,1.411,y),.01+scale*(z-.01)]
}

// Start at the neck, preserve the sockets in depth and compress the distance
// between the eyes and the chin. Apply the same map to the animated surfaces.
function features(x,y,z){
  const r=Math.abs(x),front=smooth(.018,.066,z)
  const socket=smooth(1.455,1.477,y)*(1-smooth(1.505,1.545,y))*front
  const corner=smooth(.025,.070,r)*socket
  const cheek=bell((y-1.444)/.037)
  const jaw=1-smooth(1.407,1.457,y)
  const lip=bell((y-1.439)/.012)*(1-smooth(.01,.029,r))*front
  const nose=bell((y-1.462)/.014)*(1-smooth(.004,.017,r))*front
  // Keep the upper lid open when smiling and in the blink targets.
  const lid=.0029*smooth(1.482,1.5,y)*(1-smooth(1.503,1.53,y))*front
    *smooth(.009,.023,r)*(1-.53*smooth(.047,.071,r))
  // Hold the iris between two tapered corners. Tuck in the inner lash tip
  // and carry its squint targets along with the rest of the socket.
  const orbit=front*smooth(.004,.016,r)*smooth(1.458,1.477,y)*(1-smooth(1.511,1.536,y))
  const lower=1-smooth(1.482,1.497,y)
  const rim=.0072*lower*bell((r-.030)/.012)
  const arch=.0030*(1-lower)*bell((r-.041)/.020)
  const aperture=orbit*(-.0002+rim+arch+.0011*smooth(.029,.052,r))
  const width=orbit*(.0023-.0071*bell((r-.031)/.010)-.0018*smooth(.035,.057,r))
  // Shorten the plane from the eye to the nose. Smooth the transition
  // towards the inner eye without disturbing the lids.
  const mid=front*(1-smooth(.005,.021,r))
  const bridge=.012*mid*smooth(1.416,1.458,y)*(1-smooth(1.465,1.507,y))
  const [dx,dy]=outerLid(x,y,z,.00245)
  const height=y+dy+aperture+lid+.005*jaw-.00825*socket*(1-.57*mid)+.00355*corner+bridge
     +.176*(y-1.491)*socket*(1-smooth(1.500,1.52,y))
  // Keep the nasal bridge and lip seam on one continuous profile.
  // The shortened eye socket ends at the sides of the bridge.
  const cheekLevel=1-smooth(1.449,1.465,y)
  const profile=front*(1-smooth(.005+.017*cheekLevel,.016+.031*cheekLevel,r))
    *smooth(1.414,1.433,y)*(1-smooth(1.47,1.5,y))
  const level=height+(y+.00384-height)*profile
  // Ease the square corner into the chin, keeping the smile and ears in place.
  const turn=.128*bell((y-1.433)/.025)*smooth(.023,.047,r)
  const jawline=.079*bell((y-1.42)/.011)-.026*bell((y-1.43)/.006)
  const chin=.157*bell((y-1.412)/.006)*smooth(.002,.012,r)
  const taper=(turn+jawline*smooth(.008,.028,r)+chin)*smooth(.008,.035,z)
  // Keep a gentle receding plane between the outer lip and cheek.
  const plane=.0014*bell((y-1.44)/.011)*smooth(.012,.028,r)*(1-smooth(.031,.052,r))*front
  return head(dx+x*(1+.135*cheek+.072*socket+.14*jaw+.15*lip-taper)+Math.sign(x)*width,level,z-.00105*nose-plane)
}
function transform(ctx,n,fn,face=false){
  const {attributes:a,targets=[]}=ctx.prim(n)
  const base=ctx.data(a.POSITION),next=new Float32Array(base.length)
  // Blink and the matching wink can share a single position accessor.
  // Transform each original delta once, including sparse targets.
  const fields=new Map()
  for(const {POSITION:id} of targets)if(!fields.has(id))fields.set(id,ctx.data(id).slice())
  for(let i=0;i<base.length;i+=3){
    const [x,y,z]=[base[i],base[i+1],base[i+2]]
    const v=fn(x,y,z)
    next.set(v,i)
    for(const d of fields.values()){
      const to=fn(x+d[i],y+d[i+1],z+d[i+2])
      for(let k=0;k<3;k++)d[i+k]=to[k]-v[k]
    }
  }
  if(face)a._PORTRAIT=a.POSITION
  a.POSITION=ctx.store(next,'VEC3',true,34962)
  for(const [id,delta] of fields)fields.set(id,ctx.store(delta,'VEC3',true,34962))
  for(const t of targets)t.POSITION=fields.get(t.POSITION)
}

// Relax the inner brow at rest. The grin brings back the slanted brow
// from the smiling sheet independently of the eyelids and gaze.
function browAtRest(ctx,n){
  const p=ctx.prim(n),mesh=ctx.glb.meshes[n.mesh]
  const relaxed=ctx.attr(n,'POSITION').array.slice()
  const grin=new Float32Array(relaxed.length)
  for(let i=0;i<relaxed.length;i+=3){
    const t=1-smooth(.020,.067,Math.abs(relaxed[i]))
    grin[i+1]=-.0115*t
    grin[i+2]=-.0018*t
    relaxed[i+1]-=grin[i+1]
    relaxed[i+2]-=grin[i+2]
  }
  p.attributes.POSITION=ctx.store(relaxed,'VEC3',true,34962)
  p.targets.push({POSITION:ctx.store(grin,'VEC3',true,34962)})
  mesh.extras.targetNames.push('Smile')
  mesh.weights.push(0)
}

export function portrait(ctx,hair){
  for(const n of ctx.nodes.filter(n=>n.extras?.sourceGroup?.split('/')[1]==='face')){
    ctx.keep.add(n)
    n.extras.sourceGroup=n.extras.sourceGroup.replace('지피쨩','제미나이쨩')
    const p=ctx.prim(n)
    const m=ctx.glb.materials[p.material]
    if(n.name.startsWith('Iris')){
      const map=m.pbrMetallicRoughness.baseColorTexture
      const image=ctx.glb.images[ctx.glb.textures[map.index].source]
      const pixels=iris(n.name.endsWith('.L'))
      image.bufferView=ctx.glb.accessors[ctx.store(pixels,'SCALAR')].bufferView
      image.mimeType='image/png'
    }
    if(n.name.startsWith('Eyebrow')){
      const color=ctx.data(p.attributes.COLOR_0)
      for(let i=0;i<color.length;i+=3){
        const shade=.76+color[i]*2
        color.set([.510*shade,.264*shade,.095*shade],i)
      }
      p.attributes.COLOR_0=ctx.store(color,'VEC3',false,34962)
      m.name='Honey brown'
    }
    if(n.name==='Smile • commissure'||n.name==='Smile • lustre'){
      ctx.keep.delete(n)
      continue
    }
    if(n.name==='Nose • stroke'){
      const ink=ctx.attr(n,'COLOR_0'),point=ctx.attr(n,'POSITION')
      for(let i=0;i<ink.count;i++){
        const t=.82-.58*smooth(1.458,1.463,point.getY(i))
        ink.setXYZ(i,M.lerp(ink.getX(i),1,t),M.lerp(ink.getY(i),.745,t),M.lerp(ink.getZ(i),.69,t))
      }
      p.attributes.COLOR_0=ctx.store(ink.array,'VEC3',false,34962)
    }
    lowerInk(ctx,n)
    transform(ctx,n,n.name.startsWith('Eyebrow')?
      (x,y,z)=>features(x,y+.0024+.006*smooth(.015,.062,Math.abs(x)),z+.001):features,true)
    if(n.name.startsWith('Iris'))limbus(ctx,n)
    if(n.name.startsWith('Eyebrow'))browAtRest(ctx,n)
  }
  const start=ctx.nodes.length
  hair(ctx)
  for(const n of ctx.nodes.slice(start))transform(ctx,n,head)
}

export function tights(ctx){
  const node=ctx.nodes.find(n=>n.name==='Body')
  ctx.keep.add(node)
  const p=ctx.prim(node),positions=ctx.attr(node,'POSITION'),index=ctx.data(p.indices)
  const remap=new Map(),tri=[]
  // Keep the closed hip and original leg correctives under the opaque skirt.
  // The changing waistband cross-section follows the new blouse.
  const bones=ctx.rig.joints.map(i=>ctx.nodes[i].name)
  const joints=ctx.attr(node,'JOINTS_0'),weights=ctx.attr(node,'WEIGHTS_0')
  function inside(i){
    if(positions.getY(i)>=.973||Math.abs(positions.getX(i))>=.178)return false
    for(let k=0;k<4;k++)if(weights.getComponent(i,k)>0&&/Arm|Hand/.test(bones[joints.getComponent(i,k)]))return false
    return true
  }
  for(let i=0;i<index.length;i+=3){
    const f=index.subarray(i,i+3)
    if(f.every(inside))for(const j of f){
      if(!remap.has(j))remap.set(j,remap.size)
      tri.push(remap.get(j))
    }
  }
  const ids=[...remap.keys()]
  const shrink=ids.map(i=>smooth(.766,.96,positions.getY(i)))
  // Blend the hidden extension into the waist joint. The band follows
  // the pelvis, so a high knee must not rotate this part like the thigh.
  const anchor=ids.map(i=>smooth(.808,.932,positions.getY(i)))
  const slice=(a,k)=>{
    const count=ctx.glb.accessors[a].type==='VEC4'?4:3,src=ctx.data(a)
    const dst=new src.constructor(count*ids.length)
    for(let j=0;j<ids.length;j++){
      const i=ids[j]*count
      dst.set(src.subarray(i,i+count),j*count)
      if(k==='POSITION'){
        dst[j*3]*=1-.47*shrink[j]
        dst[j*3+2]*=1-.54*shrink[j]
        if(a===p.attributes.POSITION)dst[j*3+1]+=waistRise*shrink[j]
      }
    }
    return ctx.store(dst,count===4?'VEC4':'VEC3',k==='POSITION',34962)
  }
  for(const k of Object.keys(p.attributes)){
    if(['NORMAL','JOINTS_0','WEIGHTS_0','POSITION'].includes(k))p.attributes[k]=slice(p.attributes[k],k)
    else delete p.attributes[k]
  }
  for(const t of p.targets)for(const k of Object.keys(t))t[k]=slice(t[k],k)
  const j=ctx.data(p.attributes.JOINTS_0),w=ctx.data(p.attributes.WEIGHTS_0)
  const hip=bones.indexOf('Hips')
  for(let i=0;i<ids.length;i++){
    const t=anchor[i]
    if(!t)continue
    let slot=4*i
    for(let a=4*i;a<4*i+4;a++){
      if(j[a]===hip){slot=a;break}
      if(w[a]<w[slot])slot=a
    }
    if(j[slot]!==hip&&w[slot]>0){
      const sum=1-w[slot]
      for(let a=4*i;a<4*i+4;a++)w[a]=a===slot?0:w[a]/sum
    }
    j[slot]=hip
    for(let a=4*i;a<4*i+4;a++){
      w[a]=(1-t)*w[a]+(a===slot?t:0)
      if(w[a]===0)j[a]=0
    }
  }
  p.indices=ctx.store(new Uint16Array(tri),'SCALAR',false,34963)
  ctx.glb.materials[p.material]={name:'Tights / smoke',doubleSided:true,extras:{kind:'stocking',[ctx.tag]:true},
    pbrMetallicRoughness:{baseColorFactor:[.11954,.07227,.07227,1],metallicFactor:0,roughnessFactor:.77}}
  node.extras={sourceGroup:ctx.label+'/body/Body'}
}

// The socket fitting also clips the iris to a sloping lower lid. Round
// the outer arc back towards an oval while leaving the pupil untouched.
function limbus(ctx,n){
  const pos=ctx.attr(n,'POSITION'),uv=ctx.attr(n,'TEXCOORD_0'),p=ctx.prim(n)
  const blink=ctx.glb.meshes[n.mesh].extras.targetNames.indexOf('Blink')
  const closing=p.targets[blink].POSITION,delta=ctx.data(closing)
  for(let i=0;i<pos.count;i++){
    const x=Math.abs(pos.getX(i)),y=pos.getY(i)
    const dx=x-.0454,dy=y-1.4928
    const r=Math.hypot(dx/.0192,dy/.0195)
    const t=Math.max(0,r-.75)**2/Math.max(.001,r*(r-.50))
    const u=-t*dx
    const v=-.000128*smooth(.011,.015,-dy)*(1-smooth(.005,.013,Math.abs(dx)))
    const d=[Math.sign(pos.getX(i))*u,v,-.16*u+.000155*smooth(.008,.013,-dy)+.00017*smooth(.011,.015,dx)*smooth(.002,.008,-dy)]
    for(let k=0;k<3;k++){
      pos.array[3*i+k]+=d[k]
      delta[3*i+k]-=d[k]
    }
    // Centre the gold pupil and catchlight on the same axis in each
    // atlas window. Fade the offset before the outer reflections.
    uv.array[2*i]+=(n.name.endsWith('.R')?4.55:-.9)/128*(1-smooth(.26,.85,r))
    // Keep the dark rim at the sides of the clipped iris.
    uv.array[2*i+1]+=.033*smooth(.76,.96,r)*smooth(.003,.014,-dy)
  }
  p.attributes.POSITION=ctx.store(pos.array,'VEC3',true,34962)
  p.attributes.TEXCOORD_0=ctx.store(uv.array,'VEC2',false,34962)
  const close=ctx.store(delta,'VEC3',true,34962)
  for(const target of p.targets)if(target.POSITION===closing)target.POSITION=close
}
