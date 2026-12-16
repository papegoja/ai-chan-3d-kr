// Bind in millimetres before the global head lift. Share the canthus curve
// with the player so the painted socket stays aligned through a blink.
const corners=[[10,18,.65],[18,28,-.65],[42,68,-3.8],[57,74,-.8]]
const limits=[[56,67],[1447,1471],[1502,1516]]
export function eyeShift(x,y,z,smooth){
  const [[a,b],[c,d],[e,f]]=limits
  if(y<c||y>f||z<a)return 0
  const r=Math.abs(x)
  let offset=0
  for(const [lo,hi,m] of corners)offset+=m*smooth(lo,hi,r)
  return offset*smooth(a,b,z)*smooth(c,d,y)*(1-smooth(e,f,y))
}
const curve=corners.map(([a,b,d])=>'('+d+'*smoothstep('+a+'.,'+b+'.,abs(mm.x)))').join('+')
const [[a,b],[c,d],[e,f]]=limits
export const undoEyeShift=/* glsl */`
  #ifdef FITTED_FACE
    vec3 mm=rest*1.12001053;
    float change=(${curve})*smoothstep(${a}.,${b}.,mm.z);
    float y=mm.y;
    for(int i=0;i<4;i++)y=mm.y-change*smoothstep(${c}.,${d}.,y)*(1.-smoothstep(${e}.,${f}.,y));
    rest.y=y/1.12001053;
  #endif
`
