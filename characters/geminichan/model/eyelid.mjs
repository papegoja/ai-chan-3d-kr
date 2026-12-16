import {MathUtils,Color} from 'three'
const ramp=(a,b,v)=>MathUtils.smoothstep(v,a,b)

// Turn the return stroke diagonally into the wing. Keep both the iris
// and the upper arch anchored, including at the closed morph endpoint.
export function outerLid(x,y,z,rise){
  const r=Math.abs(x)
  const t=ramp(.043,.056,r)*(1-ramp(.06,.073,r))*ramp(.048,.072,z)
    *ramp(1.47,1.483,y)*(1-ramp(1.491,1.5,y))
  const angle=2*ramp(1.484,1.496,y)-1
  return [Math.sign(x)*t*.00138*angle,t*rise]
}

// In daylight the gap between the final lower lashes and the wing
// reads as skin. Keep a warm fine edge beneath the iris.
export function lowerInk(ctx,n){
  const rim=n.name.startsWith('Lid • lower rim')
  const line=n.name.startsWith('Liner • lower')
  const lash=n.name.startsWith('Lashes • lower')
  if(!rim&&!line&&!lash)return
  const c=new Color(),skin=new Color(0xffe4de),blush=new Color(.936,.468,.412)
  const p=ctx.attr(n,'POSITION'),rgb=ctx.attr(n,'COLOR_0')
  for(let i=0;i<rgb.count;i++){
    c.fromBufferAttribute(rgb,i)
    const end=ramp(.039,.05,Math.abs(p.getX(i)))
    if(rim)c.lerp(blush,(.42+.49*end)*(1-ramp(.31,.48,c.g)))
    else if(line)c.lerp(skin,.58*end)
    else c.lerp(skin,.072+.29*ramp(.078,.15,c.g))
    rgb.setXYZ(i,c.r,c.g,c.b)
  }
  ctx.prim(n).attributes.COLOR_0=ctx.store(rgb.array,'VEC3',false,34962)
}
