// Rest stations on the joined template. Coordinates and radii in pattern
// units, followed by measured centre and diameter changes in millimetres.
// Row order is distance down, transverse centre/radius, sagittal centre/radius,
// outward shift, extra width, forward shift, extra depth.
const sections=[
  [0,34,32,0,40,5,9,16,4],
  [34,34,32,1,38,5,9,14,4],
  [50,33.7,31.3,2.2,37.5,6,10,12,5],
  [66,33,29.8,2.3,36.3,6,14,12,11],
  [86,32.2,27.1,2,34,4,13,13,17],
  [100,31.7,25.3,1.5,32,2,15,7,15],
  [118,30.7,22.9,.4,28.1,0,16,6,12],
  [138,30,19.9,-1.8,24.8,0,14,4,10],
  [149,29.5,18.3,-3,23.4,0,10,3,6],
  [170,29,16.4,-4.9,21.5,1,7,4,6],
  [180,29,16.2,-5.6,21.1,3,6,5,8],
  [192,29.6,15.9,-6,21.5,7,6,0,4],
  [203,30.6,16.5,-7.7,22.2,12,3,-3,1],
  [214,31.4,18,-10.8,22.7,14,3,0,0],
  [225,31.8,18.9,-12.9,22.9,15,4,1,0],
  [235,31.8,19.1,-14.5,22.7,15,7,1,2],
  [247,31.6,18.7,-16.2,21.8,15,10,2,3],
  [268,30.6,16.1,-16.6,18.9,15,12,1,6],
  [280,30.2,14.7,-16.3,17.4,13,11,0,6],
  [290,29.9,13.7,-16.2,16.4,10,10,0,6],
  [302,29.6,12.5,-16.3,15,6,9,1,5],
  [313,29.3,11.3,-16.5,13.8,5,7,2,6]
]
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
function section(t){
  let k=1
  while(t>sections[k][0])k++
  const a=sections[Math.max(0,k-2)],b=sections[k-1],c=sections[k],d=sections[Math.min(k+1,sections.length-1)]
  const h=c[0]-b[0],u=(t-b[0])/h
  return b.map((v,i)=>v+(c[i]-v)*u*u*(3-2*u)+h*u*(1-u)*
    ((1-u)*(c[i]-a[i])/(c[0]-a[0])-u*(d[i]-v)/(d[0]-b[0])))
}
export function fitLeg(a,x,y,z,p,region){
  if(y>=0||y<=-313||Math.abs(region)===1)return
  const t=-y,u=Math.abs(x)
  const [,cx,rx,cz,rz,dx,dw,dz,dd]=section(t)
  const side=(u-cx)/rx,fore=(z-cz)/rz
  const weight=smooth(0,35,t)
  // Narrow the calf about its own centreline. The rear contour reaches
  // its widest section slightly above the lateral contour. Both blends
  // end at the fixed boot shaft and leave the knee fold intact.
  const taper=smooth(313,234,t)
  const calfWidth=7.8*smooth(192,233,t)*taper
  const calfDepth=8.1*smooth(192,224,t)*taper
  const lateral=weight*(dx+(dw-calfWidth)*.5*side)
  const room=smooth(1,16,p.sign*a.x)
  a.x+=p.sign*lateral*smooth(0,10,u)*(lateral<0?room:1)
  // Keep the high-lift release in the front of the thigh and the
  // posterior knee contact in deep flexion. The boot lock follows.
  const raised=smooth(8,51,p.lift)*smooth(151,77,t)
  const fold=smooth(31,97,p.bend)*smooth(80,144,t)*smooth(277,216,t)
  const shin=smooth(159,204,t)
  const seam=smooth(0,14,u+14*smooth(36,67,t))
  // Make room between the posterior tendons and the top of the calf
  // through the two deepest Sprint intervals, including in-betweens.
  const clearance=1.08*smooth(86,119,p.bend)*smooth(-.18,-.84,fore)*smooth(139,161,t)*smooth(226,201,t)
  const delta=clearance+seam*weight*(dz+(dd-calfDepth)*.5*fore)*(1-raised)*(1-fold*smooth(.64,-.03,fore))
  a.addScaledVector(p.thigh,delta*(1-shin)).addScaledVector(p.shin,delta*shin)
}
