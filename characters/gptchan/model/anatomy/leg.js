// Local units follow the standing reference. X points forward, Y up,
// Z out toward the profile camera. Flexion turns the tibia about -Z.
import {BufferGeometry,Float32BufferAttribute} from 'three'
const {sin,cos,sqrt,PI,abs,max,min}=Math
const rad=PI/180
const N=80
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
const lerp=(a,b,u)=>a+(b-a)*u
const bell=x=>Math.exp(-x*x)
// distance from hinge, anterior extent, posterior extent, breadth radius,
// lateral offset. Each segment owns its own profile and coordinate system.
const femur=[
[0,21,-21,16.7,0],[10,21.3,-21.5,16.9,.1],[20,21.6,-22.3,17.4,.3],
[30,22.8,-23,18.3,.6],[44,24.5,-24.4,19.9,1.1],[60,27.5,-26.6,22,1.7],
[80,30.5,-30.9,24.9,2.8],[100,32.8,-35.8,27.6,4],[120,34.6,-38,30.4,4.9],
[136,35.3,-39.6,31.6,5.1],[148,35.8,-41,31.9,5.3]]
const tibia=[
[0,21,-21,16.7,0],[11,20.6,-20.7,16.5,.5],[19,20,-21.1,16.6,1.2],
[28,18.8,-23.1,17,1.9],[43,17.7,-26.3,18.1,2.8],[57,17,-26.9,18.2,2.9],
[72,16,-26.4,17.2,2.5],[90,14.8,-23,15.3,1.6],[110,13.5,-19.4,13.5,1],
[136,12,-15.1,11,.3],[157,11.2,-12.4,9.7,.1],[173,11,-11,9.5,0],[184,11.8,-11.5,10.7,0]]
function profile(rows,d){
  let i=0
  while(i<rows.length-2&&rows[i+1][0]<d)i++
  const a=rows[i],b=rows[i+1],m=rows[i-1]||a,n=rows[i+2]||b
  const h=b[0]-a[0],t=(d-a[0])/h
  return [1,2,3,4].map(k=>lerp(a[k],b[k],smooth(t))+h*t*(1-t)*(
    (1-t)*(b[k]-m[k])/(b[0]-m[0])-t*(n[k]-a[k])/(n[0]-a[0])))
}
function axes(d,leg){
  const [f,b,w,z]=profile(leg,d)
  return {f,b,w,z}
}
function form(p,c,s,d,lower){
  const {f,b,w,z}=p
  let x=.5*(f+b+(f-b)*c),l=w*s+z
  if(lower){
    x+=bell((d-45)/29)*smooth(d/20)*(c>0?1.25*bell((s+.09)/.27)*c:
       c*(1.15*bell((s+.52)/.4)+.6*bell((s-.52)/.43)-.55*bell(s/.26)))
  }else{
    x+=smooth(d/20)*bell((d-52)/40)*c*(1.45*bell((s-.62)/.42)+.8*bell((s+.6)/.35))
  }
  // Single correction per anatomical profile, shared by all poses.
  // The shank sweeps back a little past the gastrocnemius peak.
  if(lower){
    x-=1.12*bell((d-78)/24)*smooth(d/20)
    x+=smooth(c)*(1.48*bell((d-19)/18)*smooth(d/13)-.27*bell((d-56)/20))
    l+=s*(1.03*bell((d-65)/30)*smooth(d/21)-.58*bell(d/23)-.44*bell((d-16)/14)*smooth(d/12))
  }else{
    x+=(.49+.91*smooth(c))*bell((d-68)/39)*smooth(d/20)
    l+=s*(.7*bell((d-72)/30)*smooth(d/21)-.58*bell(d/23))
  }
  return [x,l]
}
const levels=[]
for(let j=-148;j< -64;j+=3)levels.push(j)
for(let j=-64;j< -20;j+=2)levels.push(j)
for(let j=-20;j<=20;j+=1)levels.push(j)
for(let j=22;j<=64;j+=2)levels.push(j)
for(let j=67;j<=184;j+=3)levels.push(j)
// Sagittal profiles at the back of the knee. The upper and lower arcs
// depart at different slopes, reaching a common soft corner in flexion.
// flexion, radius on the bisector, offset, hamstring slope, calf slope.
const contact=[
  [30,22,1,1.8,1.6],[48,23.8,3.25,1.38,1.28],[64,23.5,3.35,1.24,.96],
  [74,24.1,3.1,1.10,.70],[88,26.2,2.1,.86,.48],[98,28.4,1.7,.67,.29],
  [105,31.5,1.16,.54,.18],[114,37.5,.15,.40,.21],
  [121,43.7,-.35,.32,.2],[132,49.6,-.18,.27,.14]]
function skin(x,z,t,c,s,a,relief,guide){
  const d=abs(t),dir=t>0?1:-1,h=a/2,ca=cos(h),sa=sin(h)
  if(!a||t<=-64)return [x,-t,z]
  if(t>=64)return [x*cos(a)-d*sin(a),-d*cos(a)-x*sin(a),z]
  // The kneecap leads the shin. Keep the patellar tendon on the
  // tibial side of the hinge as the quadriceps rolls over its upper edge.
  x+=smooth(c)*(.72+smooth((a-1.1)/.84)*.63)*(
    -3.13*bell((t+7)/12)-.74*bell((t+20)/13)+1.1*bell((t-14)/14)
  )*smooth(a/.88)*(1-smooth((d-36)/25))
  // Anterior fillet, measured in the plane bisecting the flexion.
  const f=13-4.2*smooth(c), j=min(d/f,1)*h, r=f*ca/sa
  let u=x*ca-d*sa,v=d*ca+x*sa
  if(d<f){
    u=x*cos(j)-2*f*(ca*sin(j/2)**2+sin(h/2)**2)/sa
    v=(x+r)*sin(j)
  }
  // Two inward faces. Slide the material station toward its own segment,
  // then flatten only its contact with the plane separating the two.
  const back=smooth((-c+.035)/.30)
  const bend=smooth((a-.31)/1.17)
  const deep=smooth((a-1.56)/.77)
  if(back){
    const cr=21*max(0,-c)
    const offset=cr*sa/ca*.43
    const span=1-smooth(d/64)
    const D=d+offset*span
    const load=smooth((a-.87)/1.1)*smooth(-c)*smooth(d/15)
    const X=x-(x+cr)*(1-smooth(d/16))+load*(dir<0?1.7:3.55)*bell((d-23)/20)*span
    // Resolve the opposing skin folds against a shared separation plane.
    // The clearance fades out before the stationary material of the shaft.
    const V=X*sa+D*ca
    const k=lerp(f/(1+ca),lerp(10,2.6,bend),smooth(-c/.84))
    const U=X*ca-sa*(D+span*(Math.hypot(d,k)-d))
    const w=lerp(4,1.15,bend)+relief*3.2*smooth((c+1)/.73)*bell(d/22)
    const sideClearance=relief*.37*d*smooth((c+.78)/.48)*bell(d/13)
    const gap=sideClearance+d*(.036+.0025*d)/(1+d*d/100)*(1-.78*deep)+.26*d*bell(d/5)
    const soft=q=>q< -w?0:q>w?q:(q+w)*(q+w)/(4*w)
    const turn=gap+soft(V-gap)-soft(-cr*sa+offset*ca)*(1-smooth(d/8))
    const use=back*smooth((a-.12)/.76)
    u=lerp(u,U,use)
    v=lerp(v,turn,use)
  }
  // Spread the inner calf in the transverse plane as compression rises.
  const side=smooth((-c+.24)/.74)
  const weight=side*smooth(d/12)*(1-smooth((d-12)/52))*s
  z+=bend*weight*(dir>0?2:.48)
  // A transverse bulge, localized behind the knee, compensates for squeeze.
  const squeeze=deep**2*bell((d-30)/26)*(1-smooth((d-40)/24))
  z+=3.38*squeeze*s
  // Lift the base of the fold. Restrict the displacement to the
  // hidden side of the contact so it cannot lift both silhouettes.
  const depth=27+13*smooth((a-1.26)/.90)
  const tuck=bend*(1-smooth((d-23)/28))*smooth((2-u)/22)*smooth((u+depth)/15)
  u-=relief*4.75*tuck*bell(v/7)*(1-.92*smooth(abs(z)/14))
  const fill=bend*(1-smooth((d-20)/24))*smooth((-u-1)/12)*(1-smooth((-u-20)/17))
  const rounded=(16.1-.045*u+.017*v+2.1*squeeze)*Math.tanh(z/6.3)
  z=lerp(z,rounded,relief*fill*.94*bell(v/12))
  // The upper calf rises and rolls toward the rim. Use one shear for the
  // two faces to preserve a continuous fold and keep the cleft oblique.
  const roll=smooth((a-.78)/1.03)*(1-smooth((d-37)/27))*(1-smooth((-u-41)/18))
  const bias=roll*smooth((-u+6)/21)*(.1+.9*smooth(abs(z)/18))
  const settle=relief*1.5*bell((u+25)/14)*bell(v/12)*smooth(abs(z)/14)*(1-smooth((d-28)/23))
  v=v*dir+settle+bias*(2.5*bell((u+10)/16)-(2.24+2.84*smooth((a-1.36)/.48))*bell((u+34)/16))*bell(v/15)
  // As the calf first meets the thigh, the crease travels down the
  // proximal calf. Fade the slide once the two surfaces bear weight.
  const slide=(3.85-(guide ? .8*smooth((a/rad-47)/15):0))*bell((a-1.29)/.30)*smooth((a-.45)/.65)
  v+=slide*bell((u+17)/15)*bell(v/18)*(1-smooth((d-29)/31))*smooth((-u+4)/12)
  if(guide&&c<-.36){
    const [r0,v0,thigh,calf]=guide
    const mask=smooth((a/rad-47)/15)*smooth((-c-.36)/.63)*(1-smooth((d-15)/24))*(1-smooth((a/rad-105)/18))
    const delta=-u-r0
    const clear=dir*(dir<0?thigh:calf)
    const R=1.05
    const hinge=delta<-R?0:delta>R?delta:(delta+R)**2/(4*R)
    const q=smooth(d/6)
    const wing=smooth((1+c)/.5)
    const spread=dir*(.29+wing*.45)*(1-.56*deep)*Math.tanh(d/1.45)
    const lip=(1-smooth((d-2)/8))*smooth((a-0.68)/.46)*(1-smooth((a-1.43)/.42))
    // Offset both sides as contact migrates toward the thinner side of the calf.
    const goal=1.16*lip+v0+clear*hinge*q+spread - (1.35+1.4*deep)*smooth((a-1.35)/.38)*smooth(abs(z)/10)*bell((u+33)/14)
    v=lerp(v,goal,mask*(1-smooth((abs(z)-1.5)/13))*.92)
  }
  if(guide&&u<0){
    const w=smooth((a/rad-47)/24)*smooth((-u-5)/10)*(1-smooth((-u-18-9*deep)/16))*(1-smooth((d-22)/28))
    const height=16.84+.032*v+2*squeeze-.008*max(0,-u-19)**2
    const sideZ=Math.tanh(z/6.1)*height
    z=lerp(z,sideZ,w*.835*bell(v/13))
  }
  if(guide){
    // Shear the contact towards the calf while the two sides press
    // together. Move both sides equally near the hinge to avoid a ledge.
    const lift=smooth((a/rad-77)/24)*(1-smooth((a/rad-115)/17))
    const limit=smooth((-u-15)/14)*(1-smooth((-u-42)/16))
    const inner=(1-smooth((abs(z)-6)/9))
    const roll=.39*lift*inner*bell(v/7)
    const shift=.52*smooth((a-1.24)/.46)*bell(d/7)-.34*smooth((a-1.29)/.47)
    // Let the head of the calf round off before the deeper part of the fold.
    v+=.50*lift*bell((u+38)/11)*smooth((d-10)/14)*smooth((c+.99)/.08)*smooth((-c-.35)/.4)*bell((v-2)/6)*dir*(1-smooth((d-42)/20))
    v+=(roll+shift*(1-smooth((abs(z)-9)/7))*(1-smooth((d-8)/13))*bell(v/6))*limit*(1-smooth((d-32)/31))
  }
  // Preserve the planar shin ridge and a short lower facet on the patella.
  u+=bend*smooth(c)*(1.26*bell((t-1)/4)+1.84*bell((t-9)/3.5))
  return [ca*u-sa*v,-sa*u-ca*v,z]
}
function grid(A,at){
  const g=new BufferGeometry(),p=[],uv=[],indices=[],st=[]
  for(let k=0;k<A.length;k++){
    const t=A[k],d=abs(t),lower=t>0,sec=axes(d,lower?tibia:femur)
    for(let j=0;j<N;j++){
      const angle=j*2*PI/N,c=cos(angle),s=sin(angle)
      const [x,z]=form(sec,c,s,d,lower)
      p.push(...at(x,z,t,c,s))
      st.push(t)
      const u=abs(j/N-.175+.026*smooth((t+28)/36))
      const v=(396+t-9.8*bell((t+23)/32)+5*smooth((t-4)/22))/500
      uv.push(.02+.96*(.02+.92*min(u,1-u)),v<=.90?v:.90+(v-.90)*.29)
      if(k){
        const b=k*N+j,cc=k*N+(j+1)%N
        indices.push(b-N,cc-N,b,cc-N,cc,b)
      }
    }
  }
  g.setAttribute('position',new Float32BufferAttribute(p,3))
  g.setAttribute('station',new Float32BufferAttribute(st,1))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
export function leg(deg){
  if(!(deg>=0&&deg<=132))throw Error('Knee flexion must be in [0,132] degrees')
  const guide=deg>47?profile(contact,deg):null
  const relief=smooth((deg-57)/33)
  const g=grid(levels,(x,z,t,c,s)=>skin(x,z,t,c,s,deg*rad,relief,guide))
  if(guide){
    fair(g,deg)
    refine(g,deg)
    roll(g,deg)
    contactRim(g,deg)
  }
  return g
}

// Relax only posterior rings. The stencil never touches a shaft or the patella.
function fair(g,deg){
 const p=g.attributes.position.array,st=g.attributes.station.array,out=p.slice()
 const alpha=smooth((deg-47)/15)
 for(let n=0;n<7;n++){
  for(let i=0;i<st.length;i++){
    const d=abs(st[i])
    if(d>=34)continue
    const c=cos((i%N)*2*PI/N)
    if(c>0)continue
    const weight=.37*alpha*smooth(-c/.44)*(1-smooth((d-6)/28))
    for(let j=3*i;j<3*i+3;j++)out[j]=p[j]+weight*(.57*(p[j-3*N]+p[j+3*N])+.43*(p[j-3]+p[j+3])-2*p[j])
  }
  p.set(out)
 }
 g.computeVertexNormals()
}

// Work on the two sides of the crease in the bisector frame.
// r heads toward the back of the knee, positive v points into the calf.
// Each field moves both sheets together near contact. The material stations,
// contour on the front of the knee and both rigid segments are unchanged.
function refine(g,deg){
  const amount=smooth((deg-58)/23)*(1-smooth((deg-115)/16))
  if(!amount)return
  const p=g.attributes.position.array,t=g.attributes.station.array
  const c=cos(deg*rad/2),s=sin(deg*rad/2)
  const deep=smooth((deg-80)/24),last=smooth((deg-103)/18)
  const early=bell((deg-72)/6),mid=bell((deg-88)/6)
  const high=bell((deg-103)/7),late=bell((deg-115)/6)
  const load=bell((deg-103)/11)
  for(let i=0;i<t.length;i++){
    const d=abs(t[i])
    if(d>=54)continue
    const j=i*3,x=p[j],y=p[j+1],z=p[j+2]
    const r=-x*c+y*s,v=-x*s-y*c
    if(r<4)continue
    const w=amount*(1-smooth((d-31)/23))*smooth((r-4)/6)

    // Let the visible flank reach further along the bisector, then fill
    // the narrow channel and round off the proximal end of the calf.
    const lift=smooth((z-10)/6)
    const reach=2.3*w*lift*bell((r-20-2*deep)/11)*bell(v/11)
    const R=r+reach
    const slip=(.1+deep*.38)*bell((R-28-4*deep)/13)*bell(v/13)*smooth((z-8)/7)
    const fill=(.45+.30*last)*smooth((R-7)/10)*(1-smooth((R-21)/10))*lift*bell(v/7)
    const cap=(1.05+.23*deep)*bell((R-25-1.4*deep)/5.6)*bell((v-5.9)/4)*smooth((z-9)/6)

    // The calf rolls in first. At stronger flexion a small transverse
    // shear seats it under the thigh without flattening the rear overlap.
    const approach=.85*mid*bell((r-26)/5)*bell((z-6)/5)*bell((v-3)/3)
      -(.46*mid*bell((r-34)/6)+.5*early*bell((r-30)/7))*smooth((v-1)/5)
    const seat=.43*bell((r-34)/8)*bell((z-1)/7)*bell(v/4)+.35*bell((r-49)/7)*bell((v-6)/5)
    const roll=.52*bell((r-51)/7)*Math.tanh(v/2)+.33*bell((r-39)/5)*smooth((-v+1.2)/1.8)
    const inner=(approach+high*seat+late*roll)*(1-smooth((abs(z)-7)/5))
    const shear=high*(1.12*bell((z+2)/3.5)*bell((r-33)/6)*bell(v/4)
      +.52*bell((z-5)/3.5)*bell((r-31)/4)*bell((v-1)/3))
      -1.04*load*bell((r-30)/7)*bell((z-1)/6)*bell(v/6)
    const dv=(slip+inner+shear)*w
    p[j]-=s*dv+c*reach
    p[j+1]-=c*dv-s*reach
    p[j+2]=z+w*(fill+cap)
  }
  g.computeVertexNormals()
}

// Keep the material rings fixed. Move both sides of
// the contact in the same frame so the two shafts remain independent.
// All fields depend on flexion and position, with no camera input.
function roll(g,deg){
  const amount=smooth((deg-73)/13)*(1-smooth((deg-118)/14))
  if(!amount)return
  const p=g.attributes.position.array,t=g.attributes.station.array
  const c=cos(deg*rad/2),s=sin(deg*rad/2)
  const mid=bell((deg-87)/6),high=bell((deg-104)/7),late=bell((deg-114)/5)
  const deep=smooth((deg-85)/28)
  for(let i=0;i<t.length;i++){
    const d=abs(t[i])
    if(d>=59)continue
    const j=i*3,x=p[j],y=p[j+1],z=p[j+2],r=-x*c+y*s,v=-x*s-y*c
    if(r<3)continue
    const w=amount*(1-smooth((d-36)/23))*smooth((r-3)/9)
    // Spread the shallow lateral shelf toward the opening and let
    // the upper calf taper into it. Keep the initial approach compact.
    const reach=(2.34+deep*1.44)*bell((r-18-4*deep)/8)*smooth((z-9)/7)*bell(v/9)*(1-.98*mid*smooth((r-18)/7))
      -1.49*high*bell((r-32.4)/3.4)*bell((v-1.9)/1.3)*bell(z/13)
    const R=r+reach
    const fill=(.96+.12*deep**3)*bell((R-21)/7)*smooth((z-10)/6)*bell((v-1.3)/6)
    // As the contact patch migrates, the visible and hidden halves
    // of the fold roll past each other. The opposite displacements
    // preserve the overlap in an oblique view.
    const turn=.48*mid*bell((r-24)/5)*bell((z-4)/4)+1.58*high*bell((r-31.5)/4)*bell((z-5.4)/4)
      -.62*high*bell((r-38)/3)*bell((z-6)/5)
      -.335*late*bell((r-38)/5)*bell((z-7)/7)
    const dv=turn*bell(v/4)
      -.25*high*bell((r-35.4)/2.9)*bell((z-9)/3.0)*bell((v-2)/3)
      +.43*high*bell((r-33.0)/2.7)*bell((z-3.5)/2.4)*bell((v-.3)/2)
      +1.04*mid*bell((r-26)/4)*bell((z-10)/3.6)*bell((v-3)/4)
      +1.34*high*bell((r-33)/3.2)*bell((z+4)/7)*bell((v-2)/2.2)
      -2.49*high*bell((r-30.7)/2.8)*bell((z+2)/5.5)*bell(v/5)
      +.58*smooth((z-9)/6)*bell((R-26-2*deep)/9)*bell(v/12)
      +.22*late*bell((r-43)/5)*bell((z+1)/6)*bell((v+1.5)/3)
      +(.79*late*bell((r-54)/6)+.36*high*bell((r-52)/6))*bell((v-5.5)/3)*bell(z/9)
    p[j]-=w*(c*reach+s*dv)
    p[j+1]+=w*(s*reach-c*dv)
    const flank=(1.60+.74*deep)*bell((R-27-1.42*deep)/5.35)*bell((v-6.25)/4.45)*smooth((z-9)/7)
    p[j+2]+=w*(fill+flank)
  }

  // Relax the outer patch along and across the material rings.
  // Only a small fraction of that relaxation reaches the inner wall.
  const scratch=p.slice()
  for(let k=0;k<12;k++){
    for(let i=0;i<t.length;i++){
      const j=3*i,z=p[j+2]
      if(abs(t[i])>=36)continue
      const r=-p[j]*c+p[j+1]*s,v=-p[j]*s-p[j+1]*c
      if(r<12)continue
      const w=.18*amount*lerp(.06*high,1,smooth((z-10)/5))*smooth((r-12)/8)*(1-smooth((abs(t[i])-24)/12))*bell(v/10)
      const left=i%N===0?3*(N-1):-3,right=i%N===N-1?-3*(N-1):3
      for(let e=j;e<j+3;e++)scratch[e]=p[e]+w*(p[e+left]+p[e+right]+p[e-3*N]+p[e+3*N]-4*p[e])
    }
    p.set(scratch)
  }
  g.computeVertexNormals()
}

// Spread the compressed calf in the plane of the crease.
// Move both sheets together so their separation is preserved.
function contactRim(g,deg){
  const amount=smooth((deg-73)/9)*(1-smooth((deg-118)/14))
  if(!amount)return
  const p=g.attributes.position.array,t=g.attributes.station.array
  const c=cos(deg*rad/2),s=sin(deg*rad/2)
  const deep=smooth((deg-84)/26)
  const pressure=smooth((deg-87)/9)*(1-smooth((deg-105)/9))
  const early=bell((deg-87)/4.5),fold=bell((deg-105)/4.5)
  const first=.32*bell((deg-78)/3.7)
  for(let i=0;i<t.length;i++){
    const d=abs(t[i])
    if(d>=44)continue
    const j=i*3,x=p[j],y=p[j+1],z=p[j+2],r=-x*c+y*s,v=-x*s-y*c
    if(r<6)continue
    const w=amount*(1-smooth((d-26)/18))*smooth((r-6)/8)
    const fill=(.32+.32*deep)*bell((r-22)/8)*smooth((z-12)/4)*bell(v/6.6)
    // The calf first bears against the centre, then rolls across the
    // hamstrings. Offset the medial and lateral sides in opposite directions.
    const dv=-1.98*(1-fold)*pressure*bell((r-28)/4.4)*bell((z-3.5)/6.7)*bell(v/4)*(1-smooth((r-28.5)/3))
      +1.24*fold*bell((z+12)/4.15)*bell((r-27)/8)*bell(v/5)
      -2.05*fold*bell((z-5.5)/6.5)*bell((r-29.95)/3.4)*bell((v-.5)/3)*(1-smooth((r-29.9)/2.3))
      +first*bell((z+4)/3.8)*bell((r-26)/4.5)*bell((v-3)/5)
      +.22*deep*deep*bell((r-54)/6)*bell((v-5.6)/3)*bell((z-4)/8)
      +.43*fold*bell((z-1.3)/6.5)*bell((r-28.1)/2.3)*bell(v/5)
      -.65*fold*bell((z+9.6)/3.9)*bell((r-44)/10)*bell((v-8)/4)
      +.1*fold*bell((z+1)/3.5)*bell((r-40)/2.6)*bell((v+4)/2.6)
      -.18*fold*bell((z+6.4)/3.4)*bell((r-30.8)/2)*bell((v-1)/2.6)
      -.12*fold*bell((z-8.8)/2.3)*bell((r-34)/2)*bell((v-2)/1.9)
    // Ease the short step at the edge of the compressed fold.
    const dr=-.78*early*bell((r-26)/3)*bell((z-4)/6)*bell((v-2.5)/1.3)
      -.64*fold*bell((r-32)/3)*bell((z-10)/4)*bell((v-1.8)/.72)
    p[j]-=w*(s*dv+c*dr)
    p[j+1]+=w*(s*dr-c*dv)
    p[j+2]+=w*fill
  }
  // Fair the narrow posterior rim along the rings, limiting the
  // across-ring motion at the inner turn to preserve clearance.
  if(!pressure){g.computeVertexNormals();return}
  const out=p.slice()
  for(let k=0;k<5;k++){
    for(let i=0;i<t.length;i++){
      const j=3*i,d=abs(t[i])
      if(d>=17)continue
      const r=-p[j]*c+p[j+1]*s,v=-p[j]*s-p[j+1]*c,z=p[j+2]
      if(r<22||abs(z)>=16)continue
      const w=.19*pressure*bell((r-28.8)/3.6)*bell(v/6)*(1-smooth((abs(z)-12)/4))*(1-smooth((d-6)/11))*smooth((r-22)/3)
      const a=.26+.6*smooth((d-4)/8)
      for(let h=j;h<j+3;h++)out[h]=p[h]+w*(p[h-3]+p[h+3]-2*p[h]+a*(p[h-3*N]+p[h+3*N]-2*p[h]))
    }
    p.set(out)
  }
  g.computeVertexNormals()
}
