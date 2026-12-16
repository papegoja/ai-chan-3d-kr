import {Euler,Quaternion,Vector3} from 'three'
import {poseGuides} from '../../gptchan/viewer/pose-guides.mjs'

// Keep the small weight transfer of the idle clip, but let the hips
// rise over the supporting foot. Both loafers stay in their bind pose.
// Solve before baking the pleat motion so the hem follows the new thighs.
export function standingIdle({glb,nodes,data,store}){
  const idle=glb.animations.find(a=>a.name==='Idle')
  const track=(name,path)=>idle.samplers[idle.channels.find(({target})=>
    nodes[target.node].name===name&&target.path===path).sampler]
  const offset=name=>new Vector3().fromArray(nodes.find(n=>n.name===name).translation)
  const hips=offset('Hips')
  const legs=['Left','Right'].map(side=>{
    const socket=offset(side+'UpperLeg'),thigh=offset(side+'LowerLeg'),shin=offset(side+'Foot')
    const leg=thigh.clone().add(shin)
    const ankle=hips.clone().add(socket).add(leg)
    // Bend in the plane of the fitted thigh, easing back the forward
    // component to retain the inward knee contour in front view.
    const pole=thigh.clone().projectOnPlane(leg)
    pole.z*=.34
    return {side,socket,ankle,thigh,shin,pole,a:thigh.length(),b:shin.length()}
  })
  function fit(centre,rotation,scale){
    const pelvis=rotation('Hips')
    for(const {side,socket,ankle,thigh,shin,pole,a,b} of legs){
      const hip=socket.clone().applyQuaternion(pelvis).add(centre)
      const leg=ankle.clone().sub(hip),d=leg.length()
      const along=(a*a-b*b+d*d)/(2*d)
      const across=pole.clone().projectOnPlane(leg).setLength(Math.sqrt(a*a-along*along))
      const upper=leg.clone().setLength(along).add(across)
      const lower=leg.sub(upper)
      const swing=(v,w)=>new Quaternion().setFromUnitVectors(v.clone().normalize(),w.normalize())
      const u=swing(thigh,upper),v=swing(shin,lower)
      rotation(side+'UpperLeg').copy(pelvis).invert().multiply(u)
      rotation(side+'LowerLeg').copy(u).invert().multiply(v)
      rotation(side+'Knee').identity().slerp(rotation(side+'LowerLeg'),.5)
      rotation(side+'Foot').copy(v).invert()
    }

    // Open the chest and draw the nape back. Counter-rotate the head
    // to keep the gaze near level, then let both arms hang from the
    // new shoulder position instead of swinging out in front.
    const pitch=(name,degrees)=>rotation(name).premultiply(
      new Quaternion().setFromAxisAngle(new Vector3(1,0,0),degrees*scale*Math.PI/180))
    pitch('Spine',-1.1)
    pitch('Chest',-1.1)
    pitch('Neck',-2.8)
    pitch('Head',2.7)
    // Leave space beside the moving pleats, including the book cover.
    for(const side of ['Left','Right']){
      pitch(side+'UpperArm',3.8)
      const out=(side==='Left'?1:-1)*.012*scale
      rotation(side+'UpperArm').premultiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),out))
    }
    poseGuides(rotation)
  }

  // Neutral is a pose of the same rig. Keep the original bind matrices
  // and use the clip's absolute local rotations during playback.
  const neutral=new Map()
  fit(hips,name=>{
    if(!neutral.has(name))neutral.set(name,new Quaternion())
    return neutral.get(name)
  },1)
  for(const [name,q] of neutral){
    if(q.w!==1)nodes.find(n=>n.name===name).rotation=q.toArray()
  }
  const root=track('Hips','translation')
  const times=data(root.input),p=data(root.output).slice()
  const rotations=new Map()
  for(const {target,sampler} of idle.channels){
    if(target.path!=='rotation')continue
    const {input,output}=idle.samplers[sampler]
    const clock=data(input)
    if(clock.length!==times.length||clock.some((t,i)=>t!==times[i]))throw Error('Mismatched idle tracks')
    const values=data(output)
    rotations.set(nodes[target.node].name,{sampler,values,q:new Quaternion(),out:values.slice()})
  }
  const rotation=name=>rotations.get(name).q
  const e=new Euler(0,0,0,'YXZ')
  for(let i=0;i<times.length;i++){
    for(const {values,q} of rotations.values())q.fromArray(values,4*i)
    const pelvis=rotation('Hips'),spine=rotation('Spine')
    const centre=new Vector3().fromArray(p,3*i)
    centre.x=.80*(centre.x-.008)
    centre.z=hips.z-.008+.38*(centre.z-hips.z)
    e.setFromQuaternion(pelvis,'YXZ')
    e.x*=.12
    const roll=e.z
    // Tilt toward the supporting hip. A fixed roll bias forces the
    // free knee inward when the weight crosses the centre line.
    const support=.14*centre.x
    e.z=support
    pelvis.setFromEuler(e)
    // Lift the ribcage slightly, keeping the breathing cycle and gaze.
    e.setFromQuaternion(spine,'YXZ')
    e.x-=.013
    e.z+=.79*roll-support
    spine.setFromEuler(e)

    // For each socket find the highest pelvis that still leaves a soft
    // knee. Leave 0.31 mm of shortening in a 781 mm chain (about
    // 3.2 degrees of flexion), easing the handover between feet.
    const limits=legs.map(({socket,ankle,a,b})=>{
      const hip=socket.clone().applyQuaternion(pelvis)
      const dx=centre.x+hip.x-ankle.x,dz=centre.z+hip.z-ankle.z
      return ankle.y-hip.y+Math.sqrt((a+b-.00031)**2-dx*dx-dz*dz)
    })
    const [l,r]=limits
    centre.y=(l+r-Math.hypot(l-r,.00016))*.5
    centre.toArray(p,3*i)
    fit(centre,rotation,.65)
    for(const {out,q} of rotations.values())q.toArray(out,4*i)
  }
  root.output=store(p,'VEC3')
  for(const {sampler,out,values} of rotations.values()){
    if(out.some((v,i)=>v!==values[i]))idle.samplers[sampler].output=store(out,'VEC4')
  }
  // The stock tights have residual deltas trained on the deep crouch.
  // The upright pose is close to the neutral cut, with only a little flex.
  const body=track('Body','weights')
  body.output=store(data(body.output).map(v=>v*.08),'SCALAR')
}
