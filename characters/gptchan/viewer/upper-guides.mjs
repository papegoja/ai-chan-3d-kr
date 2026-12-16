// Local UpperArm angles and helper outputs are YXZ Euler radians.
// Mirror the transverse and axial rotations, never the sagittal swing.
export function upperGuides(side,armX,armY,armZ){
  const s=side==='Left'?1:-1
  const reach=Math.tanh(-1.55*armX),twist=Math.tanh(s*armY),lift=Math.tanh(s*armZ)
  // A soft rectifier keeps the two contracting heads smooth when the
  // upper arm passes through neutral, with zero displacement at rest.
  const load=Math.hypot(reach,.16)-.16
  const front=(load+reach)*.5,rear=(load-reach)*.5
  return {
    [side+'Scapula']:[-.034*reach+.024*lift,-s*(.158*reach+.04*twist),s*(.045*reach+.038*lift)],
    [side+'Pectoral']:[-.059*front,s*(-.099*front+.033*rear),s*(.047*front+.023*lift)],
    [side+'FrontDeltoid']:[-.085*front+.015*rear,s*.037*twist,s*(.048*front+.025*lift)],
    [side+'RearDeltoid']:[.074*rear-.015*front,-s*.025*twist,s*(.035*rear+.012*lift)]
  }
}
