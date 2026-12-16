// Two shoulder windows in the torso grid. The cut is above the halter.
// Every bridge starts at the top and walks over the back to the armpit.
import {BufferGeometry,Float32BufferAttribute,Vector3,Euler,Quaternion} from 'three'
import {arm as canonicalArm,columns as ringWidth} from './arm.js'
const {sin,cos,PI,max,min,abs}=Math
const rad=PI/180
const rotation=r=>new Quaternion().setFromEuler(new Euler(...r.map(x=>x*rad),'YXZ'))
const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
const V=(x,y,z)=>new Vector3(x,y,z)
const cut=-56
const top=375,bot=415,front=44,back=116

function window(sign){
  const start=sign===1?0:236*161+77*192+1
  const at=(y,i)=>sign===1?(y-354)*161+i:start+(y-354)*159+i-1
  const border=[],inside=[]
  for(let y=top+1;y<bot;y++)for(let i=front+1;i<back;i++)inside.push(at(y,i))
  function segment(y0,i0,y1,i1,t0,t1){
    const n=max(abs(y1-y0),abs(i1-i0))
    for(let k=0;k<n;k++)border.push([at(y0+(y1-y0)*k/n,i0+(i1-i0)*k/n),t0+(t1-t0)*k/n])
  }
  segment(top,80,top,back,0,5)
  segment(top,back,bot,back,5,17)
  segment(bot,back,bot,front,17,31)
  segment(bot,front,top,front,31,43)
  segment(top,front,top,80,43,48)
  return {at,inside,border,sign}
}
const holes=[window(1),window(-1)]

// Retain a single arm correspondence while editing a fitted pose. The seam
// is an index rotation of existing vertices, never a resampled elbow or cuff.
function phase(g,sign,inverse){
  const p=g.attributes.position,begin=g.attributes.station.array.indexOf(cut)
  const mid=V()
  for(let j=0;j<ringWidth;j++)mid.add(V().fromBufferAttribute(p,begin+j))
  mid.divideScalar(ringWidth)
  let start=0,score=-Infinity
  for(let j=0;j<ringWidth;j++){
    const dir=V().fromBufferAttribute(p,begin+j).sub(mid).normalize().applyQuaternion(inverse)
    if(dir.x*sign>score){score=dir.x*sign;start=j}
  }
  return start
}
const phaseCache=new WeakMap()
function seamFor(reference,p,g,sign,inverse){
  if(!reference||reference===p)return phase(g,sign,inverse)
  if(!phaseCache.has(reference)){
    const q=rotation(reference.body.rib).invert()
    const a=canonicalArm(reference.left),b=canonicalArm(reference.right)
    phaseCache.set(reference,[phase(a,1,q),phase(b,-1,q)])
    a.dispose();b.dispose()
  }
  return phaseCache.get(reference)[sign>0?0:1]
}
export function join(torso,left,right,pose,reference){
  const {body}=pose
  const rib=rotation(body.rib),inverse=rib.clone().invert()
  const anchor=V(0,76,4),origin=anchor.clone().applyQuaternion(rotation(body.pelvis))
  const local=p=>p.sub(origin).applyQuaternion(inverse).add(anchor)
  const world=p=>p.sub(anchor).applyQuaternion(rib).add(origin)
  const pos=[],indices=[],rim=[],bridges=[]
  const P=torso.attributes.position
  const remap=new Int32Array(P.count)
  for(const {inside} of holes)for(const v of inside)remap[v]=-1
  for(let i=0;i<P.count;i++)if(remap[i]!==-1){
    remap[i]=pos.length/3
    pos.push(P.getX(i),P.getY(i),P.getZ(i))
  }
  // A backswing can brush the waist with the end of the forearm.
  // Allow a small local indentation beneath the wrist. Use the axis
  // of the actual posed limb and leave all its stations unchanged.
  const delta=V()
  for(const limb of [pose.left,pose.right]){
    const tip=V(...limb.wrist)
    if(tip.y>126||tip.y< -22)continue
    const forearm=V(...limb.elbow).sub(tip).normalize()
    for(let k=0;k<pos.length;k+=3){
      const waist=smooth((pos[k+1]-4)/18)*smooth((102-pos[k+1])/22)
      if(!waist||abs(pos[k]-tip.x)>26||abs(pos[k+1]-tip.y)>26)continue
      delta.fromArray(pos,k).sub(tip)
      const along=delta.dot(forearm)
      if(along< -6||along>20)continue
      delta.addScaledVector(forearm,-along)
      const radius=delta.length()
      if(radius>=11||radius<1e-6)continue
      const press=1.7*waist*smooth((11-radius)/6)*smooth((along+6)/6)*smooth((20-along)/9)
      delta.multiplyScalar(press/radius)
      pos[k]+=delta.x; pos[k+1]+=delta.y; pos[k+2]+=delta.z
    }
  }
  const idx=torso.index.array
  // A rectangular cut leaves two diagonals at the corners. Remove the
  // extra triangles with their three vertices on the border too.
  const boundary=new Set(holes.flatMap(h=>h.border.map(([i])=>i)))
  for(let j=0;j<idx.length;j+=3){
    const a=idx[j],b=idx[j+1],c=idx[j+2]
    if(remap[a]<0||remap[b]<0||remap[c]<0||boundary.has(a)&&boundary.has(b)&&boundary.has(c))continue
    indices.push(remap[a],remap[b],remap[c])
  }
  for(const {sign,border,at} of holes){
    const g=sign===1?left:right,arm=g.attributes.position
    const begin=g.attributes.station.array.indexOf(cut)
    if(begin<0)throw Error('Arm cut station is missing')
    const add=p=>{
      const i=pos.length/3
      world(p).toArray(pos,pos.length)
      return i
    }
    const point=i=>local(V().fromArray(pos,i*3))
    const sample=i=>local(V().fromBufferAttribute(arm,i))
    const push=(a,b,c)=>sign>0?indices.push(a,b,c):indices.push(a,c,b)
    const center=V()
    for(let i=0;i<ringWidth;i++)center.add(sample(begin+i))
    center.divideScalar(ringWidth)
    const outward=smooth((13-(sign*center.x-47))/12)
    const start=seamFor(reference,pose,g,sign,inverse)
    for(let y=bot;y<464;y++)for(let i=40;i<135;i++){
      const k=remap[at(y,i)]
      if(k<0)continue
      const p=point(k)
      p.x-=sign*3.9*outward*smooth((464-y)/28)*smooth((abs(p.x)-28)/11)
      world(p).toArray(pos,3*k)
    }
    const armStart=pos.length/3
    let armEnd=armStart
    for(let k=begin;k<arm.count-1;k+=ringWidth){
      const t=g.attributes.station.getX(k)
      const row=[]
      for(let j=0;j<ringWidth;j++){
        const p=sample(k+(start+j)%ringWidth)
        p.x+=sign*4.5*outward*smooth((-t-10)/36)*smooth((54-abs(p.x))/15)
        const a=add(p)
        row.push(a)
        if(k!==begin){
          const b=j===ringWidth-1?a-ringWidth+1:a+1
          push(a-ringWidth,a,b-ringWidth);push(b-ringWidth,a,b)
        }
      }
      if(t===96)rim.push(row)
      if(t< -33)armEnd=pos.length/3
    }
    let old=border.map(([v,t])=>[remap[v],t])
    const first=indices.length/3
    const base=pos.length/3
    function bridge(next){
      let i=0,j=0
      while(i<old.length||j<next.length){
        const a=old[i%old.length][0],b=next[j%next.length][0]
        if(j===next.length||i<old.length&&(old[i+1]?.[1]??48)<(next[j+1]?.[1]??48))
          push(a,b,old[++i%old.length][0])
        else push(a,b,next[++j%next.length][0])
      }
      old=next
    }
    // Build the deltoid sweep between the collar, armpit and arm.
    const source=old.map(([v,t])=>[point(v),t])
    function edge(t){
      const k=source.findLastIndex(([,a])=>a<=t)
      const [p,a]=source[k],[q,b]=source[k+1]??[source[0][0],48]
      return p.clone().lerp(q,(t-a)/(b-a))
    }
    function target(j){
      const i=Math.floor(j)
      return point(armStart+i).lerp(point(armStart+((i+1)%48)),j-i)
    }
    function patch(j,t){
      const s=sin(j*PI/24),c=cos(j*PI/24)
      const A=edge(j),B=target(j)
      const P=V(sign*(48+6*c+1.8*c*c-2.5*outward*max(0,-c)),165+18*c,-10-17*s)
      const Q=V(sign*(52+10*c+2*c*c-1.5*outward*max(0,-c)),158+9*c,-10-15*s)
      const delta=center.clone().sub(V(sign*47,168,-10)).normalize()
      // Let the armpit follow the advancing humerus in the rib frame.
      // The clavicle keeps its footprint while the lower rim travels.
      const follow=delta.z*(1-c)
      P.z+=4*follow
      Q.z+=7*follow
      P.y+=1.8*delta.z**2*(1-c)-4*delta.z*s
      Q.y+=3.7*delta.z**2*(1-c)-7*delta.z*s
      const R=B.clone().addScaledVector(delta,-(15+8*c))
      if(t<.36)return A.lerp(P,t/.36)
      const h=(t-.36)/.64
      return P.multiplyScalar((1-h)**3).addScaledVector(Q,3*h*(1-h)**2)
        .addScaledVector(R,3*h*h*(1-h)).addScaledVector(B,h*h*h)
    }
    for(let k=1;k<23;k++){
      const n=k<=3?144:k<=6?96:48
      const next=Array.from({length:n},(_,i)=>[add(patch(i*48/n,k/23)),i*48/n])
      bridge(next)
    }
    bridge(Array.from({length:48},(_,j)=>[armStart+j,j]))
    bridges.push({first,end:indices.length/3,armStart,start,begin})
    const adj=new Map()
    function weight(i,w){if(i>=0)adj.set(i,{w,neighbors:[]})}
    for(let i=base;i<pos.length/3;i++)weight(i,1)
    for(let y=top-3;y<=bot+4;y++)for(let i=front-4;i<=back+4;i++){
      const offset=max(top-y,y-bot,front-i,i-back)
      if(offset>=0)weight(remap[at(y,i)],smooth(1-offset/5))
    }
    for(let i=0;i<3*ringWidth;i++)weight(armStart+i,1-Math.floor(i/ringWidth)/3)
    for(let j=0;j<indices.length;j++){
      const a=indices[j],b=indices[j%3===2?j-2:j+1]
      adj.get(a)?.neighbors.push(b)
    }
    const tmp=new Float64Array(adj.size*3)
    function relax(passes){
      for(let pass=0;pass<passes;pass++){
        let t=0
        for(const [i,{w,neighbors}] of adj){
          for(let k=0;k<3;k++){
            let sum=0
            for(const v of neighbors)sum+=pos[v*3+k]
            tmp[t++]=.64*w*(sum/neighbors.length-pos[i*3+k])
          }
        }
        t=0
        for(const i of adj.keys())for(let k=0;k<3;k++)pos[i*3+k]+=tmp[t++]
      }
    }
    relax(44)
    // The lateral crest stays almost level before turning into the arm.
    // Mirror a single rib-local correction across the whole welded patch.
    const bell=t=>Math.exp(-t*t)
    // Lower the axilla further when the arm lies against the ribs.
    // At full forward reach the underside already turns with the arm.
    const narrow=smooth((61-sign*center.x)/8),wide=smooth((sign*center.x-60)/6)
    const socket=V(sign*47,168,-10),axis=center.clone().sub(socket).normalize()
    const forward=smooth((axis.z-.64)/.16)
    const sculpt=(i,w)=>{
      if(i<0||!w)return
      const p=point(i),x=sign*p.x,{y,z}=p
      if(x<19||y<110)return
      const high=bell((y-173)/18.5)*smooth((x-28)/20)*smooth((79-x)/22)
      const low=(1-forward)*bell((x-44)/11)*bell((y-147)/20)*smooth((x-19)/16)*smooth((y-110)/16)
      const cap=(1-.5*forward)*high*bell((z+10)/24)
      p.x+=sign*w*((5.25-wide)*cap-(.16+.18*narrow)*(x-44)*low)
      p.y+=w*((6.45-1.65*wide)*cap*bell((x-49)/17)+.52*cap*bell((y-181)/8)-(6.7+6.8*narrow)*bell((z+4)/53)*low)
      if(i>=armStart){
        // Restore the upper arm radius lost to smoothing at the seam.
        const radial=p.clone().sub(socket),h=radial.dot(axis)
        radial.addScaledVector(axis,-h)
        const r=radial.length()
        const falloff=bell((h-29)/15)*smooth((x-42)/12)*smooth((h-5)/16)
        const spread=1.5*(1-forward)*falloff*smooth((13.9-r)/2.9)
        p.addScaledVector(radial,w*spread/max(1,r))
      }
      world(p).toArray(pos,3*i)
    }
    function visitPatch(fn){
      for(let y=354;y<=464;y++)for(let i=1;i<160;i++)
        fn(remap[at(y,i)],smooth((464-y)/22))
      for(let i=base;i<pos.length/3;i++)fn(i,1)
      for(let i=armStart;i<armEnd;i+=ringWidth){
        const w=smooth((-33-g.attributes.station.getX(begin+i-armStart))/23)
        for(let j=0;j<ringWidth;j++)fn(i+j,w)
      }
    }
    visitPatch(sculpt)
    relax(15)

    // The arm section rotates about the socket. Its lateral axis is the
    // rib-frame left/right direction projected normal to the humerus.
    const lateral=V(sign,0,0).addScaledVector(axis,-axis.x*sign).normalize()
    const anterior=lateral.clone().cross(axis).multiplyScalar(-sign)
    const smoothMax=(a,b,k)=>max(a,b)+.25*k*max(0,1-abs(a-b)/k)**2
    visitPatch((i,w)=>{
      if(!w||i<0)return
      const p=point(i),x=p.x*sign,{y,z}=p
      if(x<24||y<114)return
      const d=p.clone().sub(socket)
      const h=d.dot(axis),u=d.dot(lateral),v=d.dot(anterior)
      const r=Math.hypot(u,v)
      if(r<1)return
      w*=smooth((r-1)/3)
      const belly=bell((h-8)/15)
      const width=11.6+1.3*belly,depth=13.6+1.1*belly
      const armRadius=r/Math.hypot(u/width,v/depth)
      // The cap stays in the rib frame. Use a superellipsoid to hold
      // the long, nearly level crest and turn more tightly at its end.
      const dx=x-45.5,dy=y-168,dz=z+10
      const shape=2.74
      const capNorm=(abs(dx/16.65)**shape+abs(dy/19.15)**shape+abs(dz/17.2)**shape)**(1/shape)
      const crest=16*(1-capNorm)
      const shaft=armRadius-r
      const mixArm=smooth((h+4)/12)
      // Combine signed radial corrections with a narrow soft union.
      const union=smoothMax(crest,shaft,3.2)
      const dist=crest+mixArm*(union-crest)
      const outside=smooth((x-36)/14)*smooth((48-h)/22)
      const support=smooth((dy-2)/11)
      const contour=.65*outside*max(support,smooth((u+1)/9))*4*Math.tanh(dist/4)
      const guide=V(dx*sign,dy,dz).normalize()
      const radial=lateral.clone().multiplyScalar(u/r).addScaledVector(anterior,v/r)
      guide.lerp(radial,mixArm*smooth((shaft-crest+3)/6))
      p.addScaledVector(guide,w*contour)

      // Carry the anterior web up along the chest. The visible fold
      // sits above the actual gap between the arm and the rib cage.
      // At forward reach the fold opens and the collar rises slightly.
      const facing=smooth((.3-axis.z)/.38)*smooth((.72-sign*axis.x)/.35)
      const load=facing*bell((y-137)/20)*bell((x-43)/12)*bell((z-2)/14)
        *smooth((v-3)/14)*smooth((y-116)/20)
      const lift=load*(13.95+axis.z*9.25)
      const reach=smooth((axis.z-.37)/.22)
      const backswing=smooth((-axis.z-.2)/.22)*bell((x-44)/8.5)*bell((y-136)/16)
      p.y+=w*(lift-1.8*backswing-3.6*reach*bell((x-45)/11)*bell((y-144)/18)
        +2.25*reach*bell((x-52)/13)*bell((y-181)/10))
      p.z-=w*1.75*bell((v-13)/8)*bell((x-46)/7)*bell((y-146-(x-48)*.6)/9)
      p.z+=w*load*(2.20-2.85*axis.z)
      p.x+=sign*w*load*0.95*bell((y-130)/8)
      world(p).toArray(pos,3*i)
    })
    relax(5)
    // Collarbone, shoulder blade and axillary walls share the rib frame.
    // Humeral reach advances the outer clavicle and sweeps the blade
    // around the ribs. Keep both medial ends clear of the centre seam.
    const reach=Math.tanh(1.95*(axis.z-.03))
    const elevation=smooth((axis.y+.98)/.8)
    const flare=smooth((sign*axis.x-.24)/.55)
    visitPatch((i,w)=>{
      if(i<0||!w)return
      const p=point(i),x=p.x*sign,{y,z}=p
      if(y<=115||y>194||x<=1||x>=66)return
      w*=smooth((y-115)/16)*smooth((194-y)/9)*smooth((66-x)/12)*smooth((x-1)/6)
      const outer=smooth((x-14)/30)
      const front=smooth((z+6)/14),back=smooth((-z-12)/14)
      const height=162.3+.385*x+1.2*bell((x-22)/11)+outer*(2.3*elevation-1.45*reach)
      const collar=y-height
      const collarEnd=smooth((48-x)/14)
      const ridge=(1.22-.25*reach)*bell(collar/3.9)-.68*bell((collar-5.1)/5.6)
        +.48*bell((collar+7)/9)
      const head=bell((x-44)/15)*bell((y-171)/16)
      const chest=bell((x-33)/13)*bell((y-155)/13)
      // Clavicular head of the pectoral and the oblique deltopectoral groove.
      const diagonal=x-37-.30*(166-y)-reach*2.2
      const fold=smooth((x-26)/9)*bell((y-152)/13)
      const anterior=fold*((.98+.38*reach)*bell((diagonal+4)/5.5)
        -(.84-.27*reach)*bell(diagonal/3.35))
      const bladeX=22+6.2*reach+2*elevation+.16*(y-150)
      const dx=x-bladeX
      const blade=bell(dx/12.5)*bell((y-155-2.5*elevation)/18)
      const border=bell((dx+9)/4.6)*bell((y-152)/14)
      const spine=bell((y-165-.34*dx-3*elevation)/4.8)*bell((dx-5)/14)
      const posterior=bell((y-143)/11)*bell((x-38)/9)
      const wall=bell((x-40+.30*(149-y)+reach*2)/3.75)
      p.z+=w*(front*(collarEnd*ridge+anterior+.52*reach*chest)
        +1.15*reach*head*bell((y-165)/16)*smooth((186-y)/9)-back*((2.09-.59*reach)*blade+.94*spine-.82*border
        +posterior*(1.12-1.45*wall+.42*reach)))
      p.x+=sign*w*(back*1.48*reach*blade-.22*reach*reach*head)
      p.y+=w*(head*(.42*elevation+.14*flare-.18*reach)*smooth((185-y)/11)
        +back*(.85*elevation*blade+1.4*posterior*reach)
        +front*fold*(.72-.5*reach))
      world(p).toArray(pos,3*i)
    })
  }
  const result=new BufferGeometry()
  result.setIndex(indices)
  result.setAttribute('position',new Float32BufferAttribute(pos,3))
  result.computeVertexNormals()
  result.userData.bridges=bridges
  result.userData.wrists=rim
  return result
}
