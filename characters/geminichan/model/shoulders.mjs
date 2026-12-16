// Narrow the set-in sleeves and yoke as one pattern. Pin the collar and
// centre front and lower underarm so the inside rows have room to swing
// past the shirt. Coordinates are in metres after fitting wrist and spine.
import {sleeveSegments} from './blouse.mjs'

const cubic=t=>t*t*(3-2*t)
const slope=t=>6*t*(1-t)
const clamp=t=>Math.min(1,Math.max(0,t))
// The cotton shirt keeps its full width out past the braces, then turns
// more sharply into the sleeve. The waistcoat turns inside the sleeve to expose more ivory.
function cut(claude){
  const [inner,span,inset]=claude?[.046,.083,.0182]:[.100,.067,.0228]
  const height=claude?.097:.100
  const start=claude?1.184:1.196
  const across=x=>clamp((Math.abs(x)-inner)/span)
  const above=y=>clamp((y-start)/height)
  const shift=(x,y)=>-Math.sign(x)*inset*cubic(across(x))*cubic(above(y))
  return {across,above,shift,span,height,inset,lift:turn(claude)}
}

// Carry the shallow slope of the yoke out to a distinct corner. Measure
// along a diagonal through the cap so the turned edge wraps around the
// arm. A 2 mm easing radius keeps the cloth pliable at the change of slope.
function turn(claude){
  const [start,corner,finish,rise]=claude?[109,143,174,9.95]:[110,126.5,152,4.95]
  const round=d=>d<=-2 ? 0 : d>=2 ? d : (d+2)**2/8
  return (x,y,z)=>{
    const width=Math.abs(x)
    if(width<=.100||y<=1.319)return 0
    const d=1000*width+.5*(1356-1000*y)
    const t=clamp(1-round(corner-d)/(corner-start))
    const u=clamp(1-round(d-corner)/(finish-corner))
    const side=cubic(clamp((.057-Math.abs(z-.004))/.042))
    const top=cubic(clamp((y-1.319)/.025))*cubic(clamp((width-.100)/.015))
    return .001*rise*t*t*u*u*top*side
  }
}

// At this stage the seam ring has not yet been split at the UV boundary.
// Darken the single stitch line and its adjacent roll, leaving the folds.
function seam(ctx,node){
  const rgb=ctx.attr(node,'COLOR_0')
  for(let i=rgb.count-sleeveSegments*2;i<rgb.count;i++){
    const k=i<rgb.count-sleeveSegments ? .965 : .78
    rgb.setXYZ(i,k*rgb.getX(i),k*rgb.getY(i),k*rgb.getZ(i))
  }
}

function tailor(ctx,node,{across,above,shift,span,height,inset,lift}){
  const fields=ctx.prim(node).attributes
  const p=ctx.attr(node,'POSITION'),n=ctx.attr(node,'NORMAL')
  let changed=false
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),offset=shift(x,y)
    if(!offset)continue
    changed=true
    const X=x+offset,z=p.getZ(i),rise=lift(X,y,z)
    p.setXYZ(i,X,y+rise,z)
    // Transform the normals in two stages, first across the pattern,
    // then up the cap. Each inverse transpose preserves the seam.
    const u=across(x),v=above(y)
    const dx=1-inset*slope(u)*cubic(v)/span
    const dy=-Math.sign(x)*inset*cubic(u)*slope(v)/height
    let nx=n.getX(i)/dx,ny=n.getY(i)-dy*nx,nz=n.getZ(i)
    if(rise){
      const h=.0001
      const a=(lift(X+h,y,z)-lift(X-h,y,z))/(2*h)
      const b=(lift(X,y+h,z)-lift(X,y-h,z))/(2*h)
      const c=(lift(X,y,z+h)-lift(X,y,z-h))/(2*h)
      ny/=1+b
      nx-=ny*a
      nz-=ny*c
    }
    const len=Math.hypot(nx,ny,nz)
    n.setXYZ(i,nx/len,ny/len,nz/len)
  }
  if(changed)fields.POSITION=ctx.store(p.array,'VEC3',true,34962)
}

export function shoulders(ctx){
  const {rig,nodes}=ctx,claude=ctx.tag==='claude'
  const pattern=cut(claude)
  for(const n of ctx.keep){
    if(n.mesh==null)continue
    const piece=n.extras?.piece
    if(piece==='sleeve'||piece==='vest'||piece==='blouse')tailor(ctx,n,pattern)
    if(!claude&&n.name.endsWith('gathered shirt sleeve'))seam(ctx,n)
  }
  // Rebind the upper arm and its helper pivots to the same displacement.
  // Subtract the parent shift in local space, keeping the lower arm and
  // elbow in place. The two sides of the armhole retain matching weights.
  const inv=ctx.data(rig.inverseBindMatrices),move=new Map()
  rig.joints.forEach((id,i)=>{
    if(!/(UpperArm|Armhole|Yoke|Deltoid)$/.test(nodes[id].name))return
    const k=16*i+12,offset=pattern.shift(-inv[k],-inv[k+1])
    inv[k]-=offset
    move.set(id,offset)
  })
  for(const id of rig.joints)for(const child of nodes[id].children??[]){
    const dx=(move.get(child)??0)-(move.get(id)??0)
    if(dx)nodes[child].translation[0]+=dx
  }
}
