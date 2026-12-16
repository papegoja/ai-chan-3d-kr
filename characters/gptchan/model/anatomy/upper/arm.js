// One articulated arm in the standing reference's drawing units.
// Station is signed length along the resting limb, with elbow at zero.
// Columns start at the elbow crease and advance toward the outer arm.
import {BufferGeometry,Float32BufferAttribute,Vector3} from 'three'

export const lengths={upper:90,lower:96}
export const columns=48
const {abs,cos,sin,PI,max,hypot}=Math
const rad=PI/180
const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
const lerp=(a,b,t)=>a+(b-a)*t
const bell=t=>Math.exp(-t*t)

// Station from elbow, front and back profiles in the bend plane, half
// breadth across that plane, and outward drift of the section centre.
// Shoulders and wrists come from the standing front and rear views.
// 14, 17, 18 and 20 separate the brachial and radial profiles in depth.
// A single set of widths for all poses. In the first contour fit the
// exposed elbow edges lay about 1.4 units inside the silhouette while
// the distal forearm already matched closely in front view.
const upper=[
  [0,10.5,-11.5,10.6,0],[8,10.72,-11.46,10.35,-.15],
  [17,11.57,-11.32,10.63,-.32],[29,12.5,-11.86,11.24,-.42],
  [45,13.21,-12.77,11.6,-.48],[59,13.18,-13.69,11.79,-.35],
  [71,13.56,-14.69,12.1,.18],[81,14.45,-15.92,13.07,.38],
  [87,14.68,-16.21,13.52,.1],[91,14.56,-16.1,13.67,-.33],
  [95,13.83,-15.15,13.13,-.8],[99,12,-12.85,11.61,-1.44],
  [102,8.65,-9.48,8.65,-2.48],[103.5,5.43,-6.19,5.48,-3.04],
  [104,3.12,-3.79,3.09,-3.28]
]
const lower=[
  upper[0],[7,11.05,-11.96,11.01,.05],
  [15,11.81,-12.14,11.53,.21],[24,12.21,-12,11.85,.55],
  [33,12.02,-11.46,11.39,.73],[43,11.43,-10.61,10.36,.70],
  [54,10.56,-9.3,9.03,.42],[66,9.58,-8.3,7.88,.21],
  [76,8.82,-7.51,6.95,.1],[85,8.28,-7.04,6.36,.02],
  [91,8.02,-7.35,6.25,0],[96,8.21,-8.21,6.5,0]
]
function section(rows,d){
  let i=0
  while(i+2<rows.length&&rows[i+1][0]<d)i++
  const a=rows[i],b=rows[i+1],m=rows[i-1]||a,n=rows[i+2]||b
  const h=b[0]-a[0],t=(d-a[0])/h
  return [1,2,3,4].map(k=>lerp(a[k],b[k],ease(t))+h*t*(1-t)*(
    (1-t)*(b[k]-m[k])/(b[0]-m[0])-t*(n[k]-a[k])/(n[0]-a[0])))
}

// Separate the upper-arm belly, triceps, extensor ridge and styloid. These
// are rest-space details, so the distal shape follows its local frame.
function profile(t,[f,b,w,l],c,s){
  const d=abs(t)
  let x=.5*(f+b+(f-b)*c), z=w*s+l
  if(t<0){
    x+=ease(d/13)*c*(c>0 ? .68*bell((d-41)/20)*bell((s+.3)/.51)
      : .78*bell((d-52)/25)*bell((s-.45)/.47))
    z+=.46*bell((d-75)/12)*s*ease((d-10)/20)*ease((102-d)/10)*bell((c-.19)/.63)
  }else{
    x+=ease(d/11)*ease((96-d)/5)*c*(.68*bell((d-25)/20)*bell((s-.5)/.46)
      +.40*bell((d-68)/29)*bell((s+.25)/.3))
    z+=.39*ease(d/13)*ease((96-d)/4)*s*(bell((d-18)/18)*bell((s+.85)/.35)
      +bell((d-91)/4)*bell((s-.95)/.45))
  }
  return [x,z]
}

// Coordinates are measured in the bend plane. u points into the fold,
// v follows the bisector of the two shaft directions. The broad outside
// rolls around the olecranon while the inside meets a separation plane.
function fold(x,z,t,c,s,a){
  const d=abs(t),sign=t<0?-1:1
  if(a<1e-6||t<=-38)return [x,t,z]
  if(t>=38)return [x*cos(a)+t*sin(a),t*cos(a)-x*sin(a),z]
  const h=a*.5,ca=cos(h),sa=sin(h)
  const load=ease((a-.22)/1.4),deep=ease((a-1.57)/.93)
  const fade=1-ease((d-16)/22)
  const tip=ease(-c)
  x-=tip*load*(1.05*bell((t-1)/6)+.4*bell((t-8)/7))*fade
  const run=7.8-2.3*tip
  // Let more of the outer skin travel around the tip at high bend.
  const arc=run+tip*(4.2*load+2.65*deep)
  let u,v
  if(d<arc){
    const j=h*d/arc,r=run*ca/sa
    u=x*cos(j)+run*(2*ca*sin(j/2)**2+2*sin(h/2)**2)/sa
    v=(r-x)*sin(j)
  }else{
    const shift=(arc-run)*(1-ease((d-arc)/(38-arc)))
    u=x*ca+(d-shift)*sa
    v=(d-shift)*ca-x*sa
  }
  const inside=ease((c+.04)/.23)*ease((a-.1)/.63)
  if(inside){
    // The contact starts at the same section as both rest profiles.
    const [,front,back]=upper[0]
    const root=.5*(front+back+(front-back)*c)
    const extra=max(0,root)*sa/ca*.41
    const span=1-ease(d/38)
    const D=d+extra*span
    const X=lerp(root,x,ease(d/9))
    // On the sides k*sin(h) equals run*tan(h/2), the sag of the
    // outer arc. Mismatched radii can turn the surface inside out.
    const k=lerp(run/(1+ca),lerp(5,1.3,load),ease(c/.85))
    const U=X*ca+sa*(D+span*(hypot(d,k)-d))
    const edge=load*ease(c)*ease(d/10)*fade
    const V=D*ca-X*sa
    const w=lerp(2.25,.68,load)+1.12*ease(1-c)*fade
    const soft=q=>q<=-w?0:q>=w?q:(q+w)**2/(4*w)
    const gap=d*(.038+.005*d)/(1+d*d/55)*(1-.59*deep)+.27*d*bell(d/3)
    const turn=gap+soft(V-gap)-soft(extra*ca-root*sa)*(1-ease(d/6))
    u=lerp(u,U,inside)
    // Bring the soft clearance to zero at the rigid boundary as well.
    // A rotated 90-unit socket can round station 38 just below 38.
    v=lerp(v,turn,inside*(1-ease((d-36)/2)))
    z+=edge*s*(.54+.75*deep)*(t>0?1:.5)
  }
  // At deep flexion, displace some of the squeezed tissue sideways.
  const spread=1.14*deep+.46*ease((a-1.92)/.52)
  z+=s*fade*(.52*load*bell((d-4)/8)+spread*bell((d-18)/17))
  v*=sign
  return [u*ca+v*sa,v*ca-u*sa,z]
}

// Fraction of the wrist's roll followed by a given forearm cross section.
// Rotation starts below the contact region and reaches full roll at the cuff.
export const rollAt=t=>ease((t-34)/60)
const stations=[-104,-103.5,-103,-102,-100.5,-99,-97,-95,-93,-91]
for(let t=-89;t< -38;t+=3)stations.push(t)
for(let t=-38;t< -14;t+=2)stations.push(t)
for(let t=-14;t<=14;t++)stations.push(t)
for(let t=16;t<=38;t+=2)stations.push(t)
for(let t=41;t<=95;t+=3)stations.push(t)
stations.push(96)
const V=p=>new Vector3(...p)
const add=(p,d,q)=>V(p).addScaledVector(d,q).toArray()

export function arm({side=1,shoulder=[side*47,168,-10],elbow,wrist,twist=0,pole}={}){
  elbow??=add(shoulder,new Vector3(.551*side,-.833,.041).normalize(),lengths.upper)
  wrist??=add(elbow,new Vector3(.52*side,-.842,.149).normalize(),lengths.lower)
  const down=V(elbow).sub(V(shoulder)),fore=V(wrist).sub(V(elbow))
  const U=down.length(),L=fore.length()
  if(!(U>0&&L>0&&Number.isFinite(U+L+twist)&&(side===1||side===-1)))
    throw Error('Invalid arm lengths, side or twist')
  down.normalize();fore.normalize()
  const angle=down.angleTo(fore)
  if(PI-angle<1e-6)throw Error('Elbow directions are antiparallel')
  const project=v=>v.addScaledVector(down,-down.dot(v))
  let axis=project(fore.clone())
  if(axis.lengthSq()<1e-12)axis=project(V(pole||[0,0,1]))
  if(axis.lengthSq()<1e-12)axis=project(V(abs(down.x)<.8?[1,0,0]:[0,1,0]))
  axis.normalize()
  const outer=axis.clone().cross(down).multiplyScalar(side)
  const point=V(elbow),positions=[],uv=[],levels=[],indices=[]
  const tri=(i,j,k)=>side===1?indices.push(i,j,k):indices.push(i,k,j)
  const vertex=(x,y,z,t,u)=>{
    point.fromArray(elbow).addScaledVector(axis,x).addScaledVector(down,y).addScaledVector(outer,z)
    positions.push(point.x,point.y,point.z);levels.push(t);uv.push(u,(t+104.25)/200.25)
  }
  for(const [k,t] of stations.entries()){
    const sec=section(t>0?lower:upper,abs(t))
    const roll=twist*rad*rollAt(t)*side
    // Scale axial distances to requested sockets. Keep the dome above
    // the shoulder independent of the length of the upper arm.
    const d=t< -90?t+90-U:t*(t>0?L/lengths.lower:U/lengths.upper)
    for(let i=0;i<columns;i++){
      const c=cos(2*PI*i/columns),s=sin(2*PI*i/columns)
      const [x,z]=profile(t,sec,c,s)
      const [X,Y,Z]=fold(x*cos(roll)+z*sin(roll),z*cos(roll)-x*sin(roll),d,c,s,angle)
      vertex(X,Y,Z,t,abs(i/columns-.5)*2)
      if(k){
        const a=k*columns+i,b=k*columns+(i+1)%columns
        tri(a-columns,a,b-columns);tri(b-columns,a,b)
      }
    }
  }
  const cap=levels.length
  vertex(-.33,-U-14.25,-3.35,-104.25,1)
  for(let i=0;i<columns;i++)tri(cap,i,(i+1)%columns)
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(positions,3))
  g.setAttribute('station',new Float32BufferAttribute(levels,1))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals()
  return g
}
