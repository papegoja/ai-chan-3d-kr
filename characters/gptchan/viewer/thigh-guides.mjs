// Skin helpers follow the femur. Only the soft tissue rotates relative to
// it. The existing Quad track carries stance load separately from flexion.
function unit(x){return Math.min(1,Math.max(0,x))}
function ramp(a,b,x){const t=unit((x-a)/(b-a));return t*t*(3-2*t)}
export function thighGuides(side,hip,knee,quad){
  const s=side==='Left'?1:-1
  const load=ramp(0,.048,quad)
  const drive=ramp(.09,1.19,-hip)
  const folded=ramp(.35,1.92,knee)
  const behind=ramp(.035,.45,hip)
  // Separate the shortened hamstrings in recovery from the long
  // posterior contour of a limb reaching for the ground.
  const shorten=folded*(1-.69*drive)+.41*behind*(1-folded)
  const lengthen=drive*(1-folded)
  const sweep=.62*load+.86*drive
  return {
    [side+'Rectus']:[0.118*folded-.009*sweep,0,s*.017*sweep],
    [side+'Hamstring']:[0.015*shorten-.015*lengthen,0,s*.014*shorten],
    [side+'Adductor']:[-.010*drive,0,-s*(.020*drive+.009*load-.010*behind)]
  }
}
