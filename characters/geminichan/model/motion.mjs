import {Vector3,Quaternion,Matrix4,MathUtils} from 'three'

// Fan the skirt from its sewn edge. Each strip follows the forward thigh
// on the front and the trailing thigh at the back. Use glTF joints so the
// motion survives outside the viewer, including in Blender.
const count=28,turn=2*Math.PI
const smooth=(lo,hi,x)=>MathUtils.smoothstep(x,lo,hi)
// A high step lifts the neighbouring pleats progressively across the front.
// Keep the opposite side low enough to fall against the trailing leg.
const transfer=q=>1-.49*smooth(-.68,1.26,q)
export function pleat(angle,right,left) {
  const x=Math.sin(angle),z=Math.cos(angle)
  const local=right+(left-right)*smooth(-.47,.47,x)
  const front=Math.max(0,local-.10,right*transfer(x)-.13,left*transfer(-x)-.13)
  const back=Math.min(0,local+.105,Math.min(right,left)*.68+.1)
  const amount=smooth(-.56,.59,z)
  // The seam sits high above the hip pivot. Reserve most of the lift for
  // long strides so a walking step leaves the lower folds nearly vertical.
  const carry=front*(.4+.26*front)
  const pitch=-(carry*amount+.74*back*(1-amount))
  const flare=x*(.002+.07*front-.041*back)
  return new Quaternion().setFromAxisAngle(new Vector3(1,0,0),pitch)
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),flare))
}
// Standing thighs stay inside the walking cut's dead zone. Let the hem
// trail the weight shift by about a tenth of a second instead. Take the
// velocity across the loop boundary too (last key repeats the first).
function idleDrape(times,hips){
  const frames=times.length-1,dt=times[frames]/frames
  const lag=.10,drop=.18
  return Array.from(times,(_,i)=>{
    const prev=3*((i+frames-1)%frames),next=3*((i+1)%frames)
    const slope=axis=>(hips[next+axis]-hips[prev+axis])*lag/(2*dt*drop)
    return new Quaternion().setFromAxisAngle(new Vector3(1,0,0),slope(2))
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),-slope(0)))
  })
}
export function animateSkirt(ctx){
  const {nodes,rig,store,data,glb}=ctx
  // Preserve the exposed leg contours. Only the hidden front under the
  // high waistband needs added clearance for the peak sprint pose.
  const body=ctx.attr(nodes.find(n=>n.name==='Body'),'POSITION')
  for(let i=0;i<body.count;i++){
    const y=body.getY(i),z=body.getZ(i)
    const ease=(.006+.008*smooth(.97,1.06,y))*smooth(.82,.898,y)
    body.setZ(i,z-ease*smooth(.01,.058,z))
  }
  const bone=name=>nodes.findIndex(n=>n.name===name)
  const hips=nodes[bone('Hips')],base=rig.joints.length
  const inv=new Float32Array(16*(base+count))
  inv.set(data(rig.inverseBindMatrices))
  const pleats=Array.from({length:count},(_,i)=>{
    const angle=i*turn/count
    const pivot=[.101*Math.sin(angle),.943,.078*Math.cos(angle)]
    const translation=pivot.map((v,k)=>v-hips.translation[k])
    const index=nodes.push({name:'Pleat'+String(i+1).padStart(2,'0'),translation})-1
    ctx.keep.add(nodes[index])
    hips.children.push(index)
    rig.joints.push(index)
    new Matrix4().makeTranslation(...pivot.map(x=>-x)).toArray(inv,(base+i)*16)
    return {index,angle}
  })
  rig.inverseBindMatrices=store(inv,'MAT4')
  for(const node of nodes.filter(n=>n.extras?.garment==='skirt')){
    const p=ctx.attr(node,'POSITION'),w=ctx.attr(node,'WEIGHTS_0'),j=ctx.attr(node,'JOINTS_0')
    for(let i=0;i<p.count;i++){
      const t=Math.max(0,(.943-p.getY(i))/.297)
      const u=p.getX(i)/(.102+.098*t)
      const v=(p.getZ(i)-.03*t-.009*Math.sin(Math.PI*t))/(.079+.083*t)
      const slot=(1+Math.atan2(u,v)/turn)*count
      const k=Math.floor(slot),q=slot-k,m=smooth(.005,.24,t)
      w.setXYZW(i,1-m,(1-q)*m,q*m,0)
      j.setXYZW(i,m===1?0:1,m>0?base+k%count:0,m*q>0?base+(k+1)%count:0,0)
    }
  }
  for(const a of glb.animations){
    function track(name,path='rotation'){
      const c=a.channels.find(c=>c.target.node===bone(name)&&c.target.path===path)
      const {input,output}=a.samplers[c.sampler]
      return {input,values:data(output)}
    }
    const {input,values:right}=track('RightUpperLeg'),{values:left}=track('LeftUpperLeg')
    const sway=a.name==='Idle'?idleDrape(data(input),track('Hips','translation').values):null
    const flex=(q,i)=>-2*Math.atan2(q[i],q[i+3])
    for(const {index,angle} of pleats){
      const keys=new Float32Array(right.length)
      for(let i=0;i<keys.length;i+=4){
        const q=pleat(angle,flex(right,i),flex(left,i))
        if(sway)q.premultiply(sway[i/4])
        q.toArray(keys,i)
      }
      const sampler=a.samplers.push({input,output:store(keys,'VEC4'),interpolation:'LINEAR'})-1
      a.channels.push({target:{node:index,path:'rotation'},sampler})
    }
  }
}
