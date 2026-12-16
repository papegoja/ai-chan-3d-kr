import {MathUtils as M} from 'three'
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
  // Open the aperture at the top. The lower rim and cheeks stay put,
  // including on the blink and squint targets.
  const lid=.0029*smooth(1.482,1.5,y)*(1-smooth(1.503,1.53,y))*front
    *smooth(.009,.023,r)*(1-.53*smooth(.047,.071,r))
  const height=y+lid+.005*jaw-.0075*socket+.0058*corner-.003*nose
     +.176*(y-1.491)*socket*(1-smooth(1.500,1.52,y))
  // Soften the projecting tip in profile without moving the bridge or lids.
  const tip=Math.max(0,z-.101)*.43*smooth(1.443,1.454,y)*(1-smooth(1.467,1.482,y))
  return head(x*(1+.135*cheek+.072*socket+.14*jaw+.15*lip),height,z-.0013*nose-tip)
}
function transform(ctx,n,fn,face=false){
  const {attributes:a,targets=[]}=ctx.prim(n)
  const base=ctx.data(a.POSITION),next=new Float32Array(base.length)
  const fields=targets.map(t=>ctx.data(t.POSITION))
  for(let i=0;i<base.length;i+=3){
    const [x,y,z]=[base[i],base[i+1],base[i+2]]
    const v=fn(x,y,z)
    next.set(v,i)
    for(const d of fields){
      const to=fn(x+d[i],y+d[i+1],z+d[i+2])
      for(let k=0;k<3;k++)d[i+k]=to[k]-v[k]
    }
  }
  if(face)a._PORTRAIT=a.POSITION
  a.POSITION=ctx.store(next,'VEC3',true,34962)
  for(const t of targets)t.POSITION=ctx.store(ctx.data(t.POSITION),'VEC3',true,34962)
}

export function portrait(ctx,hair){
  for(const n of ctx.nodes.filter(n=>n.extras?.sourceGroup?.split('/')[1]==='face')){
    ctx.keep.add(n)
    n.extras.sourceGroup=n.extras.sourceGroup.replace('지피쨩','제미나이쨩')
    const p=ctx.prim(n)
    const m=ctx.glb.materials[p.material]
    if(n.name.startsWith('Eyebrow')){
      const color=ctx.data(p.attributes.COLOR_0)
      for(let i=0;i<color.length;i+=3){
        const shade=.76+color[i]*2
        color.set([.409*shade,.167*shade,.049*shade],i)
      }
      p.attributes.COLOR_0=ctx.store(color,'VEC3',false,34962)
      m.name='Honey brown'
    }
    if(n.name==='Smile • commissure'||n.name==='Smile • lustre'){
      ctx.keep.delete(n)
      continue
    }
    transform(ctx,n,n.name.startsWith('Eyebrow')?
      (x,y,z)=>features(x,y-.005+.010*smooth(.015,.062,Math.abs(x)),z+.001):features,true)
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
  ctx.glb.materials[p.material]={name:'Tights / smoke',doubleSided:true,extras:{kind:'stocking',gemini:true},
    pbrMetallicRoughness:{baseColorFactor:[.11954,.07227,.07227,1],metallicFactor:0,roughnessFactor:.77}}
  node.extras={sourceGroup:'제미나이쨩/body/Body'}
}
