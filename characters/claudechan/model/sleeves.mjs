// The ivory shirt uses the same shoulder opening and elbow helpers as
// Gemini. Fit its pleats, cuffs and embroidery before scaling the arm rig.
import {BufferGeometry,Float32BufferAttribute,Color,Vector3} from 'three'
import {sculptSleeve} from '../../geminichan/model/folds.mjs'
import {sleevePanel} from '../../geminichan/model/sleeves.mjs'
import {sleeveSegments} from '../../geminichan/model/blouse.mjs'

const tau=2*Math.PI
const {sin,cos}=Math
const bell=x=>Math.exp(-x*x)
const clamp=x=>Math.max(0,Math.min(1,x))
function smooth(a,b,x){
  const t=clamp((x-a)/(b-a))
  return t*t*(3-2*t)
}
const ivory=new Color(0xfff4e6),umber=new Color(0xcdaea7)
const cloth=d=>ivory.clone().lerp(umber,clamp(d))
const side=s=>s>0?'Left':'Right'

// All pattern coordinates are in mm. Keep trim of the same material on
// one mesh, even where its individual stitches form disjoint patches.
class Trim {
  points=[]; colors=[]; index=[]; weights=[]
  grid(m,n,sample,flip=false,loop=false){
    const start=this.points.length/3,stride=m+Number(!loop)
    for(let j=0;j<=n;j++)for(let i=0;i<stride;i++){
      const [v,c,w]=sample(i/m,j/n)
      const shade=c?.isColor?c:new Color(c)
      this.points.push(v[0]*.001,v[1]*.001,v[2]*.001)
      this.colors.push(shade.r,shade.g,shade.b)
      this.weights.push(w)
    }
    for(let j=0;j<n;j++)for(let i=0;i<m;i++){
      const a=start+j*stride+i,b=start+j*stride+(i+1)%stride,c=a+stride,d=b+stride
      if(flip)this.index.push(a,b,c,b,d,c)
      else this.index.push(a,c,b,b,c,d)
    }
  }
  add(ctx,name,bone,roughness=.8,metalness=0){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(this.points,3))
    g.setAttribute('color',new Float32BufferAttribute(this.colors,3))
    g.setIndex(this.index)
    g.computeVertexNormals()
    ctx.add(name,g,0xffffff,bone??((x,y,z,i)=>this.weights[i]),{roughness,metalness,extras:{piece:'sleeve'}})
  }
}

function cuffs(ctx,s){
  const arm=side(s)+'LowerArm',band=new Trim(),buttons=new Trim()
  function p(a,t,r=0){
    const x=(31.5-.035*t+r)*cos(a),z=(31.8-.03*t+r)*sin(a)
    return [s*(228-.24*t+x),870+t+.24*x+.1*z,34-.10*t+z]
  }
  const hem=[[-26,-.8,.23],[-25,0,.1],[-22,0,.02],[22,0,0],[25,0,.02],
    [26,-.8,.18],[26,-8,.44],[22,-10,.83],[-24,-2.3,.97],[-26,-.8,.23]]
  band.grid(64,hem.length-1,(u,v)=>{
    const [h,r,d]=hem[Math.round(v*(hem.length-1))]
    return [p(tau*u,h,r),cloth(d+.08*cos(tau*u)+.24*bell((h-25)/3)+.18*bell((tau*u-.11)/.095))]
  },s<0,true)
  const edge=t=>.07-.115*smooth(.64,1,Math.abs(t))
  band.grid(12,14,(u,v)=>{
    const a=-.96+(edge(v*2-1)+.96)*u,t=51*v-25.5
    const button=bell((a+.25)/.22)*bell((Math.abs(t+1)-12.5)/7.8)
    return [p(a,t,.72),cloth(.05+.36*button+.20*v**8+.16*u**10)]
  },s<0)
  band.grid(1,14,(u,v)=>[p(edge(v*2-1)+u*.023,51*v-25.5,.86),0xb48d74],s<0)
  for(const h of [-23,23])for(let i=0;i<50;i++){
    band.grid(1,1,(u,v)=>{
      const a=tau*(i+.72*u)/50
      return [p(a,h+.46*v,a>tau-.96?1.05:.23),0xd7b9a1]
    },s<0)
  }
  for(const h of [-12.5,12.5]){
    const rings=[[.85,0,0x87542e],[1,1,0xad7038],[1,2,0xd59952],
      [.90,3,0xffde95],[.75,3.15,0xffcd76],[.69,2.65,0x9b632f],
      [.61,2.9,0xe7ad53],[.46,3.53,0xffdc8d],[.01,3.82,0xffe8ac]]
    band.grid(24,1,(u,v)=>{
      const d=(6+1.8*v)
      return [p(-.27+d*cos(tau*u)/32,h+d*sin(tau*u),.87),cloth(1-v)]
    },s>0,true)
    buttons.grid(24,rings.length-1,(u,v)=>{
      const [r,d,c]=rings[Math.round(v*(rings.length-1))]
      return [p(-.27+.18*r*cos(tau*u),h+5.7*r*sin(tau*u),.78+d),c]
    },s<0,true)
  }
  band.add(ctx,side(s)+' turned cuff',arm)
  buttons.add(ctx,side(s)+' gilt cuff buttons',arm,.31,.52)
}

function gather(g,s){
  const {position:p,color:c}=g.attributes
  for(let i=0;i<p.count;i++){
    const x=s*1000*p.getX(i),y=1000*p.getY(i),z=1000*p.getZ(i)
    const a=tau*(i%sleeveSegments)/sleeveSegments
    const u=cos(a),v=sin(a)
    const t=(y-870-.24*(x-228)-.1*(z-34))/1.0676
    // Gather at the top of the tall cuff, then open into long sweeping
    // pleats. The elbow hollow stays free to compress in the running pose.
    const wrist=smooth(18,61,t)*smooth(174,80,t)
    const pinch=bell((t-21)/12)
    const roll=bell((t-57)/24)
    let d=wrist*(6.2+1.06*cos(4*a-.014*t))-4.25*pinch
    d+=1.1*roll*cos(6*a-.023*t)
    const h=7*smooth(88,20,t)-2.6*bell((t-58)/25)*smooth(22,46,t)
    // Leave the sewn perimeter fixed. Pull a little fullness out from
    // the yoke and taper it down the arm, with a quiet area for the crest.
    const seamDistance=Math.floor((p.count-1-i)/sleeveSegments)
    const cap=smooth(-.95,.18,u)*smooth(1163,1305,y)*smooth(0,11,seamDistance)
    const pin=bell((a-1.10+.005*(y-1300))/.14)+bell((a-5.22-.004*(y-1300))/.16)
    d+=cap*(5.3-4.6*pin+1.0*cos(7*a-.014*y))
    // Short knife pleats at the shoulder release into the much
    // looser bishop sleeve. The long folds open diagonally as they
    // descend, avoiding an unbroken shadow around the elbow.
    let tension=0
    function pleat(angle,width,depth){
      const delta=Math.atan2(sin(a-angle),cos(a-angle))/width
      const crease=bell(delta)*depth
      tension+=crease+depth*(.49*bell((delta+.32)/.52)-.38*bell((delta-1.06)/.72))
      d+=.32*depth*bell((delta-1.55)/1.3)-.64*crease
    }
    const head=smooth(1260,1305,y)*smooth(0,6,seamDistance)
    pleat(.33+.003*(1310-y),.122,2.6*head)
    pleat(-.38-.003*(1310-y),.146,3.1*head)
    pleat(1.47+.007*(1230-y),.19,2.65*bell((y-1205)/88)*cap)
    const fall=bell((y-1000)/94)*smooth(908,941,y)*smooth(1125,1080,y)
    pleat(.48+.008*(y-950),.24,2.2*fall)
    pleat(1.87-.007*(y-950),.215,2.82*fall)
    pleat(-.3-.007*(y-970),.22,3*fall)
    pleat(-1.80+.004*(y-970),.26,2.45*fall)
    // Deepen the longer ivory sleeve's hanging flutes and roll its
    // fullness over the narrow cuff, keeping the inner wrist compact.
    const puff=bell((t-72)/40)*smooth(21,43,t)
    d+=puff*(1.65+1.45*v*v+.86*s*cos(3*a))
    pleat(.68+.007*(t-48),.20,2.48*puff)
    pleat(-2.55-.008*(t-65),.20,3.1*puff)
    pleat(1.68+.007*(t-64),.22,1.72*puff)
    // Taper the inside up to the seam. Even a small inward bulge
    // here would pass through the waistcoat on a forward arm swing.
    d-=2.0*bell((a-Math.PI)/.55)*(1-Math.exp(-seamDistance/3))*smooth(35,9,seamDistance)
    if(d||h)p.setXYZ(i,s*(x+d*u-.24*h)*.001,(y+h+.24*d*(u+.4*v)*smooth(1040,940,y))*.001,(z+d*v-.1*h)*.001)
    // Contact beneath the badge follows the pointed hem of the shield.
    const edge=clamp((y-1218)/52)
    const width=21*(1-(1-clamp(edge/.68))**2.25)
    const xBadge=48*Math.abs(Math.atan2(sin(a-.38),cos(a-.38)))
    const patch=s>0 ? smooth(-6,1,width-xBadge)*smooth(1212,1219,y)*smooth(1271,1260,y) : 0
    const shade=clamp(.076*tension+(1-c.getY(i))*2.50+.39*cap*pin+.29*patch
      +.10*roll*(1-cos(6*a-.023*t)))
    const tint=cloth(shade)
    c.setXYZ(i,tint.r,tint.g,tint.b)
  }
  sculptSleeve(p,sleeveSegments,s,true)
  g.computeVertexNormals()
}

export function sleeves(ctx){
  for(const s of [1,-1])sleevePanel({add(name,g,base,weight){
    const p=g.attributes.position
    const w=Array.from({length:p.count},(_,i)=>weight(p.getX(i),p.getY(i),p.getZ(i),i))
    gather(g,s)
    ctx.add(name,g,0xffffff,(x,y,z,i)=>w[i],{roughness:.76,extras:{piece:'sleeve'}})
    cuffs(ctx,s)
    if(s>0)crest(ctx,g,w)
  }},s)
}

// Sample each stitch on its backing triangle, including the blend from
// the shoulder to the arm. A rigid badge floats off the cloth in a sprint.
function embroidery(g,weights){
  const {position:p,normal:n}=g.attributes
  const N=sleeveSegments
  return (x,y,h,tint)=>{
    const a=(.38-x/48+tau)%tau*N/tau,i=Math.floor(a),j=(i+1)%N,f=a-i
    const height=row=>1000*((1-f)*p.getY(row*N+i)+f*p.getY(row*N+j))
    let l=0,r=p.count/N-1
    while(r-l>1){
      const k=(l+r)>>1
      if(height(k)<1244+y)l=k
      else r=k
    }
    const t=(1244+y-height(l))/(height(r)-height(l))
    const A=l*N+i,B=l*N+j,C=A+N,D=B+N
    const triangle=f+t<1?[[A,1-f-t],[B,f],[C,t]]:[[B,1-t],[C,1-f],[D,f+t-1]]
    const w={},v=new Vector3(),out=new Vector3(),q=new Vector3()
    for(const [k,u] of triangle){
      v.addScaledVector(q.fromBufferAttribute(p,k),1000*u)
      out.addScaledVector(q.fromBufferAttribute(n,k),u)
      for(const [key,s] of Object.entries(weights[k]))w[key]=(w[key]||0)+s*u
    }
    return [v.addScaledVector(out.normalize(),h).toArray(),tint,w]
  }
}

function crest(ctx,g,w){
  const at=embroidery(g,w),field=new Trim(),thread=new Trim()
  const gold=0xd9a151,light=0xffdb86,dark=0x99552e
  // The small pointed heater shield has dark bound edges and gilt braid.
  for(const [size,h,color] of [[1,.49,0x38232a],[.92,.81,gold],[.86,1.13,0x632937]]){
    field.grid(24,28,(u,v)=>{
      const x=2*u-1,width=.12+20.9*(1-(1-clamp(v/.68))**2.25)
      return at(size*width*x,size*(52*v-26-5*(2*Math.abs(x)-x*x)*v**6),h,color)
    },true)
  }
  function stroke([x,y],[xx,yy],width,leaf=false,z=1.62){
    const dx=xx-x,dy=yy-y,r=Math.hypot(dx,dy)
    thread.grid(6,2,(u,v)=>{
      const a=leaf?sin(Math.PI*u):1
      const d=(2*v-1)*width*(.025+.975*a)/r
      return at(x+dx*u-d*dy,y+dy*u+d*dx,z+.2*a*sin(Math.PI*v),v===.5?light:v?gold:dark)
    },true)
  }
  for(const s of [-1,1]){
    // Book cover, curved leaves and the three lines of type.
    const page=(u,v,z,color)=>at(s*(.27+7.6*u),8.4*v-3.9+1.22*sin(2.45*u),z,color)
    thread.grid(8,2,(u,v)=>page(u,v-.14,1.42,dark),s>0)
    thread.grid(8,4,(u,v)=>page(u,v,1.67+.16*sin(Math.PI*u),u<.3?gold:light),s>0)
    for(const t of [.25,.48,.71])thread.grid(8,1,(u,v)=>page(.15+.71*u,t+.05*v,1.99,dark),s>0)
    // Laurel stalks and individual satin-stitched leaves.
    const stalk=t=>[s*13*sin(.13+2.04*t),-12+23*t]
    for(let i=0;i<8;i++)stroke(stalk(i/8),stalk((i+1)/8),.40,false,1.4)
    for(let i=0;i<6;i++){
      const t=i*.153+.075,[x,y]=stalk(t),[xx,yy]=stalk(t+.15)
      const dx=xx-x,dy=yy-y
      for(const k of [-1,1])stroke([x,y],[xx+k*s*dy*.68,yy-k*s*dx*.68],1.03,true)
    }
    stroke([s*.45,-12.4],[s*6.1,-11.8],1.32,true,1.9)
    stroke([s*.42,-12.5],[s*5.4,-17.1],.88,false,1.77)
    stroke([s*.25,7.6],[s*4.3,13.4],1.37,true)
    stroke([s*3.3,13.1],[s*5.5,10.7],.83,true)
  }
  stroke([0,-13.7],[0,-10.9],1.32,true,2.1)
  stroke([0,7],[0,19],1.73,true)
  stroke([-2.7,8],[2.7,8],.61,false,1.92)
  field.add(ctx,'Left shield • merlot twill',null)
  thread.add(ctx,'Left shield • embroidered book and laurel',null,.6,.17)
}
