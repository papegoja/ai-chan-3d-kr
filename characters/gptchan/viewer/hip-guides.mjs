// Local YXZ femur angles in radians. Drive flexion with sagittal pitch
// so that pure hip swing and axial twist never activate the roll.
export function hipGuides(side,hipX,hipY,hipZ){
  const ramp=(a,b,v)=>{
    const t=Math.max(0,Math.min(1,(v-a)/(b-a)))
    return t*t*(3-2*t)
  }
  const drive=ramp(.32,1.125,-hipX)
  const trail=ramp(.06,.39,hipX)
  return {
    [side+'HipFold']:[.215*drive,0,0],
    [side+'Seat']:[.15*drive+.12*trail,0,0]
  }
}
