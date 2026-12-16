// Fit the joined surface to the pivots of the GP-chan skeleton.
// All solves happen in the hip frame, millimetres, before world placement.
import {Vector3,Quaternion,Euler,Matrix4} from 'three'
import {shoulders,blendShoulder} from './deltoid.js'
import {shoulderFrame,girdle} from './girdle.js'
import {fitLeg} from './leg-proportions.js'
import {tailoring,contours} from './design.js'
import {arm} from './anatomy/upper/arm.js'
import {torso,sockets} from './anatomy/upper/torso.js'
import {join} from './anatomy/upper/shoulder.js'
import {attachLegs} from './anatomy/whole/legs.js'
const V=(...p)=>new Vector3(...p),Q=()=>new Quaternion()
const smooth=(a,b,x)=>{let t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
const deg=180/Math.PI
const angles=q=>new Euler().setFromQuaternion(q,'YXZ').toArray().slice(0,3).map(a=>a*deg)
const sides=['Left','Right']
function surface(pose,reference,bends){
  const g=join(torso(pose.body),arm(pose.left),arm(pose.right),pose,reference)
  return attachLegs(g,pose.body,...bends)
}
const neutral={body:{pelvis:[0,0,0],rib:[0,0,0],left:[0,0,0],right:[0,0,0]}}
for(const s of [1,-1]){
  const shoulder=V(s*47,168,-10),elbow=V(s*.51,-.85,.16).normalize().multiplyScalar(90).add(shoulder)
  const wrist=V(s*.51,-.85,.26).normalize().multiplyScalar(96).add(elbow)
  neutral[s===1?'left':'right']={side:s,shoulder:shoulder.toArray(),elbow:elbow.toArray(),wrist:wrist.toArray()}
}
export const pattern=surface(neutral,null,[0,0])
export const regions=new Int8Array(pattern.attributes.position.count)
const template=pattern.attributes.position,axial=new Float32Array(template.count)
const ring=arm(neutral.left).attributes.station
const armSpan=pattern.userData.bridges[1].armStart-pattern.userData.bridges[0].armStart
const ends=pattern.userData.ankles.map(a=>a.ring.at(-1)+1)
for(const [k,b] of pattern.userData.bridges.entries()){
  const sign=k?-1:1
  const end=b.armStart+armSpan
  for(let i=b.armStart;i<end;i++){
    regions[i]=sign
    axial[i]=i<=pattern.userData.wrists[k].at(-1)?ring.getX(b.begin+i-b.armStart):-65
  }
  regions.fill(2*sign,k?ends[0]:end+armSpan,ends[k])
}
// Derive the material zones once, so they survive contact and crossing.
for(let i=0;i<template.count;i++)if(!regions[i]&&template.getY(i)<-52)regions[i]=template.getX(i)>0?2:-2
const sleeves=shoulders(pattern,axial)
const fit=tailoring(pattern,regions,axial)
const profile=contours(pattern,regions,axial)
const ribPivot=V(0,76,4)
export function solve(bones){
  const root=bones.Hips.matrixWorld, inv=root.clone().invert()
  const loc=name=>new Matrix4().multiplyMatrices(inv,bones[name].matrixWorld)
  const pt=name=>V().setFromMatrixPosition(loc(name)).multiplyScalar(1000)
  const rot=name=>Q().setFromRotationMatrix(loc(name))
  const rib=rot('Chest'),body={pelvis:[0,0,0],rib:angles(rib)},pose={body}
  const bends=[],parts=[]
  for(const [k,side] of sides.entries()){
    const sign=k?-1:1,field=side.toLowerCase()
    const A=pt(side+'UpperArm'),E=pt(side+'LowerArm'),W=pt(side+'Hand')
    const hum=E.clone().sub(A).normalize(),fore=W.clone().sub(E).normalize()
    const S=V(...sockets(body)[field]),U=S.clone().addScaledVector(hum,90)
    // Project a stable anterior axis for small bends. The forearm's
    // actual lateral offset is restored gradually below the elbow.
    const front=V(0,0,1).applyQuaternion(rib)
    front.addScaledVector(hum,-hum.dot(front)).normalize()
    const bend=Math.max(.05,Math.atan2(front.dot(fore),hum.dot(fore)))
    const plane=fore.clone().addScaledVector(hum,-fore.dot(hum)).normalize()
    front.lerp(plane,smooth(.12,.85,bend)*.93).normalize()
    const D=U.clone().addScaledVector(hum,96*Math.cos(bend)).addScaledVector(front,96*Math.sin(bend))
    pose[field]={side:sign,shoulder:S.toArray(),elbow:U.toArray(),wrist:D.toArray()}
    const K=pt(side+'LowerLeg'),F=pt(side+'Foot')
    const G=pt(side+'UpperLeg'),fem=K.clone().sub(G).normalize(),tib=F.clone().sub(K).normalize()
    const flex=Math.atan2(-fem.z,-fem.y)*deg
    // The lower-leg carrier has a small posterior pitch at rest.
    const knee=Math.max(0,Math.min(131.5,Math.atan2(-tib.z,-tib.y)*deg-flex-3.35))
    body[field]=[flex,0,0]
    bends.push(knee)
    const foreAxis=(v)=>V(0,v.z,-v.y).normalize()
    const out=front.clone().cross(hum).normalize().multiplyScalar(sign)
    const foreFront=front.clone().multiplyScalar(Math.cos(bend)).addScaledVector(hum,-Math.sin(bend))
    const forearm=rot(side+'LowerArm')
    parts.push({forearm,invFore:forearm.clone().invert(),front,out,foreFront,elbow:bend,A,E,W,K,F,U,D,S,sign,thigh:foreAxis(fem),shin:foreAxis(tib),lower:rot(side+'LowerLeg'),lift:-flex,bend:knee})
  }
  const geometry=surface(pose,neutral,bends)
  const data=geometry.attributes.position
  // Pin the neck inside the high collar, preserve lateral breadth across
  // the ribs and match the full-length shafts at elbow, wrist and boot.
  const delta=(target,source,scale)=>target.clone().addScaledVector(source,-scale)
  const scale=2.16
  const offset=delta(pt('Neck'),V(0,201,-9).sub(ribPivot).applyQuaternion(rib).add(ribPivot),scale)
  for(const [k,p] of parts.entries()){
    const ankle=geometry.userData.ankles[k]
    p.dk=delta(p.K,V(...ankle.knee),scale)
    p.df=delta(p.F,V(...ankle.center),scale)
    p.de=delta(p.E,p.U,scale)
    p.dw=delta(p.W,p.D,scale)
  }
  const neckBase=pt('Neck')
  const context=shoulderFrame(pose,rib,neckBase,parts)
  const up=V(0,1,0).applyQuaternion(rib)
  const depth=V(0,0,1).applyQuaternion(rib)
  const a=V(),b=V(),v=V(),width=V(1,0,0).applyQuaternion(rib)
  const invR=rib.clone().invert()
  const correction=V(),applied=V()
  for(let i=0;i<data.count;i++){
    const region=regions[i],x=template.getX(i),y=template.getY(i)
    const p=parts[region?+(region<0):+(x<0)]
    v.fromBufferAttribute(data,i)
    const local=b.copy(v).sub(ribPivot).applyQuaternion(invR).add(ribPivot)
    const top=smooth(37,122,y),along=axial[i]
    const sleeve=Math.abs(region)===1
    const free=sleeve?smooth(-57,-6,along):0
    const neck=smooth(177,204,y)
    a.copy(v).multiplyScalar(scale)
    if(y>37||sleeve){
      const t=sleeve?1:top
      a.addScaledVector(offset,t*(1-free))
      a.addScaledVector(width,local.x*(.265+.23*smooth(24,50,Math.abs(local.x)))*t*(1-neck)*(1-free))
      // Small lift across the top of the back. The seam at the throat
      // compresses gently to meet the existing high collar.
      // The collar is elliptical (39 by 48 mm radii at its lower edge).
      // Continue into its lining and taper before the neck cap.
      const flare=smooth(184,199,y)*(1-.35*smooth(201,207,y))
      a.addScaledVector(width,local.x*(-.28*neck+.66*flare))
      a.addScaledVector(depth,(.78*(local.z+10)-.85)*flare+2*smooth(175,194,y))
      if(sleeve){
        const wrist=smooth(3,94,along)
        a.addScaledVector(p.de,free*(1-wrist)).addScaledVector(p.dw,wrist)
        // Preserve the elbow fold while widening the shafts. Work in
        // the local bend plane so the oval travels with the arm swing.
        if(along> -65){
          const fore=smooth(-10,10,along)
          const center=applied.copy(v).sub(p.U)
          const lateral=center.dot(p.out)
          // Bring the outer contour up to the deltoid without filling in
          // the moving axilla on the inside of the upper arm.
          const {reach:swing}=context.sides[+(region<0)]
          const moving=smooth(.10,.60,Math.abs(swing))
          const inside=moving*smooth(4,-6,lateral)
          const fill=inside*smooth(-56,-34,along)+(1-inside)*smooth(-65,-41,along)
          const sagittal=center.dot(p.front)*(1-fore)+center.dot(p.foreFront)*fore
          const cuff=smooth(77,96,along)
          const reach=smooth(-24,25,along)
          const opening=1-smooth(.45,1.3,p.elbow)*smooth(35,3,Math.abs(along))*smooth(0,6,sagittal)
          const widen=.315+.009*smooth(-21,0,along)*smooth(60,26,along)+.024*smooth(-22,-6,along)+.054*smooth(12,44,along)-.19*cuff
          const inner=smooth(-2,-10,lateral)*smooth(-22,-39,along)*moving
          const offset=-3+5.4*reach+1.4*smooth(56,79,along)-3*cuff-4*inner
          // The elbow plane rotates through the stride. Ease the excess
          // medial width where it would otherwise peak halfway down.
          const belly=moving*Math.exp(-(((along+38)/15)**2))
          const ease=belly*smooth(-1,-11,lateral)*smooth(-62,-44,along)
          a.addScaledVector(p.out,fill*(offset+2.16*lateral*widen)+6.7*ease)
          const deepen=.11+.051*smooth(-12,1,along)*smooth(67,32,along)+.033*smooth(-30,-8,along)-.03*smooth(0,19,along)+.02*smooth(51,70,along)
          const shift=-5.1+4.5*reach+4.8*smooth(34,80,along)-3.5*cuff
          const dz=fill*(shift+2.16*sagittal*deepen*opening)-belly*(.099*sagittal+1.05)
          a.addScaledVector(p.front,dz*(1-fore)).addScaledVector(p.foreFront,dz*fore)
        }
      }
    }
    if(!sleeve&&y<50){
      const knee=smooth(-43,-152,y),foot=smooth(-205,-355,y)
      a.x+=v.x*.36*(1-knee)*(1-smooth(21,67,y))
      a.z+=v.z*.24*(1-knee)*(1-smooth(0,70,y))
      a.addScaledVector(p.dk,knee*(1-foot)).addScaledVector(p.df,foot)
    }
    const j=i*6
    correction.fromArray(fit,j)
    a.add(correction.lerp(applied.copy(correction).applyQuaternion(rib),fit[j+5]))
    if(profile[2*i]){
      // The standing pelvic tilt relaxes on the compressed side of a lift.
      const release=smooth(4,54,p.lift)*smooth(43,-25,y)*smooth(0,24,Math.abs(x))
      const dz=profile[2*i]*(1-release)
      a.z+=dz*(1-fit[j+5])
      a.addScaledVector(depth,dz*fit[j+5]).addScaledVector(width,profile[2*i+1]*(x<0?-1:1))
    }
    if(!sleeve&&y>179){
      // Ease the last rings into the flared bottom of the collar.
      // In the chest frame it starts just above the neck pivot.
      const rim=applied.copy(a).sub(neckBase).applyQuaternion(invR)
      const rx=38.5-.50*rim.y,rz=rx+8
      const u=rim.x/rx,w=(rim.z-.8)/rz,r=Math.hypot(u,w)
      if(r>.4){
        rim.set(rx*u/r,rim.y,.8+rz*w/r).applyQuaternion(rib).add(neckBase)
        a.lerp(rim,smooth(179+8*smooth(.48,.95,Math.abs(u)/r),194,y))
      }
    }
    if(y>147){
      // Slope from the lateral collar into the clavicle. Lift mostly
      // behind the strap so the collar still sits flat at the front.
      const shoulder=applied.copy(a).sub(neckBase).applyQuaternion(invR)
      const u=Math.abs(shoulder.x)
      const rise=(10.3+2.7*smooth(15,-22,shoulder.z))*smooth(-45,0,shoulder.y)
      const side=smooth(15,39,u)*smooth(94,25,u)*smooth(52,21,Math.abs(shoulder.z))
      a.addScaledVector(up,rise*side)
    }
    if(!sleeve&&y < -16){
      a.x+=fit[j+3]
      const shin=smooth(-159,-204,y)
      const fold=smooth(32,101,p.bend)*smooth(-90,-154,y)*smooth(-290,-215,y)
      // The posterior edges approach one another in flexion. Preserve
      // clearance there while retaining the lateral width of the calf.
      const dz=fit[j+4]*(1-fold*smooth(4,-3,fit[j+4]))
      a.addScaledVector(p.thigh,dz*(1-shin)).addScaledVector(p.shin,dz*shin)
    }
    if(!sleeve&&y<0&&y>-122){
      // As the thigh lifts, remove the high forward crown introduced
      // by fitting the standing hip. Move along the femur's anterior
      // axis and leave the fold, side attachment and hamstring intact.
      const face=smooth(10,38,template.getZ(i))*smooth(4,26,Math.abs(x))
      const raised=smooth(9,55,p.lift)
      const arch=smooth(0,35,-y)*smooth(120,52,-y)
      a.addScaledVector(p.thigh,-9.6*face*raised*arch)
    }
    girdle(a,x,y,template.getZ(i),region,context)
    if(!sleeve&&y<0)fitLeg(a,x,y,template.getZ(i),p,region)
    if(!sleeve&&y < -274){
      // Lock the hidden stocking to the shin just as the upper boot is
      // weighted to that bone. The pattern ankle sits 184 units below the
      // knee and the rest shaft pitches back by four degrees.
      const z=template.getZ(i),h=y+362.551785
      const rounding=smooth(-297,-327,y)
      const u=x-p.sign*28.91
      applied.set(2.16*u+fit[j+3],2.16*h,2.16*(z+18.435191)+fit[j+4])
      applied.x+=p.sign*(.25-1.1*rounding)
      applied.z-=3.85-1.2*rounding
      applied.applyQuaternion(p.lower).add(p.F)
      a.lerp(applied,smooth(-274,-313,y))
    }
    if(sleeve&&along>55){
      // The cuff follows the forearm. Tuck the end of the skin into
      // its opening in that frame, including during pronation.
      const wrist=applied.copy(a).sub(p.W).applyQuaternion(p.invFore)
      const flare=7*smooth(4,16,wrist.y)
      const rx=18+flare,rz=21+flare
      const u=(p.sign*wrist.x-4)/rx,w=wrist.z/rz,r=Math.hypot(u,w)
      if(r>1){
        const weight=smooth(49,29,wrist.y)
        wrist.set(p.sign*(4+rx*u/r),wrist.y,rz*w/r).applyQuaternion(p.forearm).add(p.W)
        a.lerp(wrist,weight)
      }
    }
    a.multiplyScalar(.001).applyMatrix4(root).toArray(data.array,3*i)
  }
  for(let k=0;k<2;k++)blendShoulder(data,sleeves[k],parts[k],context,{inv,world:root})
  geometry.computeVertexNormals()
  return {geometry,bends,pose}
}
