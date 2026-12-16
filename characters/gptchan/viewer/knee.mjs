// All dimensions in mm, relative to the knee pivot. These are also the
// weights used when solving the posed silhouette back into bind space.
export const span=123
export function flexWeights(degrees){
  const t=Math.min(1,Math.max(0,degrees/span)),s=1-t
  return [3*t*s*s,3*t*t*s,t*t*t]
}
export function kneeBlend(h,r){
  const a=Math.min(1,Math.max(0,(r+45)/89))
  const front=a*a*(3-2*a)
  // A broad transfer for the soft back, narrower over the hard patella.
  const band=140-41*front
  const t=Math.min(1,Math.max(0,.5+.5*h/band)),s=t*t*(3-2*t)
  const order=1.94+2.6*front
  const up=s**order,low=(1-s)**order
  return [low,up,1-low-up]
}
