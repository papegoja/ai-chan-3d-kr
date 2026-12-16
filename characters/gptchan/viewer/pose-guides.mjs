import {Euler} from 'three'
import {thighGuides} from './thigh-guides.mjs'
import {hipGuides} from './hip-guides.mjs'
import {upperGuides} from './upper-guides.mjs'

// Use local rotations after IK. The same functions drive the exported
// channels and the viewer, including bends, cross-fades and alternate gaits.
export function poseGuides(rotation,enabled=true){
  const arm=new Euler(),leg=new Euler(),knee=new Euler(),quad=new Euler()
  for(const side of ['Right','Left']){
    const angle=(out,name)=>out.setFromQuaternion(rotation(side+name),'YXZ')
    angle(arm,'UpperArm')
    angle(leg,'UpperLeg')
    angle(knee,'LowerLeg')
    angle(quad,'Quad')
    const targets={
      ...upperGuides(side,arm.x,arm.y,arm.z),
      ...hipGuides(side,leg.x,leg.y,leg.z),
      ...thighGuides(side,leg.x,knee.x,quad.x)
    }
    for(const [name,[x,y,z]] of Object.entries(targets)){
      const q=rotation(name)
      if(enabled)q.setFromEuler(arm.set(x,y,z,'YXZ'))
      else q.identity()
    }
  }
}
