// The shoulder surface follows the upper arm.
// These shallow contours live on the fitted rib cage, in millimetres
// relative to Neck. Only the mask follows the pattern through the arm cut.
import {Vector3} from 'three'

const bell=x=>Math.exp(-x*x)
const ramp=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

export function shoulderFrame(pose,rib,neckBase,parts){
  const inverse=rib.clone().invert()
  const sides=parts.map(({A,E,sign})=>{
    const arm=E.clone().sub(A).normalize().applyQuaternion(inverse)
    const reach=Math.tanh(1.95*(arm.z-.03))
    const lift=ramp(-.98,-.18,arm.y)
    const spread=ramp(.19,.78,arm.x*sign)
    // Protraction slides the blade away from the vertebral column.
    // Upward rotation carries its inferior angle farther laterally.
    const swing=ramp(.10,.70,Math.abs(reach)+lift+.45*spread)
    return {reach,lift,spread,swing,
      blade:59+15.2*reach+5*lift,
      crest:-49+7.7*lift+2.5*spread,
      tilt:.16-.26*lift-.09*spread-.06*reach}
  })
  return {neckBase,inverse,sides,local:new Vector3(),
    depth:new Vector3(0,0,1).applyQuaternion(rib),
    width:new Vector3(1,0,0).applyQuaternion(rib),
    up:new Vector3(0,1,0).applyQuaternion(rib)}
}

export function girdle(a,x,y,z,region,frame){
  const u=Math.abs(x)
  if(y<=80||y>=197||u<1.5||u>=93||Math.abs(region)>1)return
  const fade=ramp(104,126,y)*ramp(191,181,y)*ramp(1.5,8,u)*ramp(53,40,u)
  const {local,inverse,neckBase,sides,depth,width,up}=frame
  const side=x<0?-1:1
  const {reach,lift,spread,swing,blade,crest,tilt}=sides[side<0?1:0]
  local.copy(a).sub(neckBase).applyQuaternion(inverse)
  const X=local.x*side,Y=local.y
  // The neck slopes into a much flatter lateral clavicle, then turns
  // over the acromion. Spread its height through the upper deltoid.
  // Work in the rib frame so the crest travels with the shoulder.
  const roof=ramp(149,184,y)*ramp(197,190,y)
  const nape=bell((X-51)/23)*ramp(6,-13,z)*ramp(155,183,y)*ramp(197,187,y)
  const crestRise=2.55*ramp(54,103,X)+5.25*bell((X-132)/22)
  const turn=ramp(174,130,X)
  const root=2.6*bell((X-41)/13)*ramp(30,43,X)+1.45*bell((X-78)/19)
  a.addScaledVector(up,(2.5+1.7*lift)*nape+roof*(root+crestRise*turn)*(1-.28*swing))
  // The floor of the axilla travels up as the arm reaches. At rest,
  // lengthen the web on both banks without pushing the arm into the ribs.
  const floor=bell((X-114)/27)*bell((Y+122)/77)*bell(local.z/43)
  const floorMask=ramp(81,101,y)*ramp(180,163,y)*ramp(92,73,u)
  a.addScaledVector(up,-26*floor*floorMask*(1-.96*swing))
  if(z> -6){
    // Shallow S from the sternal end to the acromion. Follow the
    // humerus only near the outer end and leave the collar rim alone.
    const outer=ramp(33,104,X)
    const arc=-29.5+.13*X+2.9*bell((X-73)/30)
    const d=Y-arc-outer*(7.6*lift+2.3*spread-3.1*reach)
    const mask=fade*ramp(-6,9,z)*ramp(12,31,X)*ramp(125,94,X)
    const ridge=(3.15-.48*reach)*bell(d/6.1)
    const hollow=-1.45*bell((d-12)/12.8)*bell((X-67)/37)
    const shelf=.68*bell((d+13)/18)*bell((X-65)/41)
    // Fan from the upper ribs under the strap to the humeral insertion.
    // Pattern coordinates carry the fold across the cut. Forward reach
    // bunches the lower edge, extension flattens and lengthens it.
    const fold=y-140-.72*(u-30)-.14*reach*(u-27)-3.3*lift
    const span=ramp(15,31,u)*ramp(54,43,u)
    const fan=bell((fold-7)/(13-.15*(u-25)))*bell((u-32)/15)
    const roll=bell(fold/(4.3-.72*reach))*ramp(25,42,u)
    const hollowBelow=bell((fold+5)/4.3)*ramp(25,39,u)
    const pec=span*ramp(-2,8,z)*((4.5+1.1*reach)*fan+
      (5.65+1.85*reach)*roll-(3.6+.74*reach)*hollowBelow)
    // Ease the outer pectoral plane back into the shoulder. Keep the
    // medial chest and the tendon at the armhole on their own arcs.
    const returnPlane=bell((u-37)/8.5)*bell((y-154)/12)*ramp(6,18,z)*ramp(32,21,z)
    // The line separating the pectoral and anterior deltoid angles
    // inward toward the clavicle. It softens as the arm extends.
    const groove=u-44+.39*(y-157)
    const cleft=bell(groove/3.5)*bell((y-159)/12)*ramp(-3,10,z)
    a.addScaledVector(depth,mask*(ridge+hollow+shelf)+pec-(7.4-1.2*reach)*returnPlane
      -(2.6+.85*reach)*cleft)
    a.addScaledVector(width,side*(.24*pec*ramp(26,43,u)-.8*cleft))
  }else{
    // Taper the plane toward the rounded tip. The spine branches off
    // the medial border, running upward toward the rear deltoid.
    const mask=fade*ramp(-10,-27,z)*ramp(8,23,X)*ramp(126,91,X)
    const h=Y-crest
    const dx=X-blade-tilt*(h+23)
    const lower=ramp(-19,-68,h)
    const margin=dx+20-10*lower+2.4*bell((h+20)/18)
    const plane=bell(dx/(33-16*lower))*bell((h+31)/55)
    const border=(1.8*bell(margin/13)-1.94*bell((margin+12)/14))*bell((h+34)/44)
    const arch=h-(.35+.09*spread)*dx-3*bell((dx+3)/15)
    const spine=1.9*bell(arch/14.8)*bell((dx-11)/35)
    const tip=1.9*bell((dx+4)/15)*bell((h+72)/19)
    // Continue the outer edge of the blade into the posterior shoulder.
    // Leave a broad plane here and a short hollow by the rear fold.
    const rear=5.3*bell((dx-30+.15*h)/21)*bell((h+9)/39)
    // The trapezius descends from the nape to the scapular spine.
    // Below that, the latissimus swings out from the lateral ribs
    // and folds forward under the posterior deltoid.
    const trap=bell((Y+13+.49*(X-32)-4*lift)/15)*bell((X-63)/39)
    const relief=(3.7-.82*reach)*plane+border+spine+tip+.53*rear+3.3*trap
    const lat=(y-134)-1.16*(u-34)-4.4*lift+1.9*reach
    const axilla=ramp(15,35,u)*ramp(54,44,u)*ramp(-9,-23,z)
    const flank=bell((u-33-.12*(y-124))/10)*bell((y-119)/23)
    const fold=axilla*((5.6-1.45*reach)*bell(lat/7.2)-2*bell((lat+8)/5.5)+
      3.4*flank)
    a.addScaledVector(depth,-mask*relief-fold)
    a.addScaledVector(width,side*(mask*.22*relief*ramp(43,94,X)+.30*fold))
  }
}
