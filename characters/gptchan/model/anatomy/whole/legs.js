// Upper units: X left, Y up, Z forward. The knee surface uses X forward,
// Y up and Z lateral. Mirror its cross-sections and winding together.
import {BufferAttribute,BufferGeometry,Euler,Quaternion,Vector3} from 'three'
import {leg} from '../leg.js'
import {stanceOffset} from '../upper/torso.js'

const V=(...p)=>new Vector3(...p)
const deg=Math.PI/180, N=80, M=192
const orient=([x=0,y=0,z=0]=[])=>new Quaternion().setFromEuler(new Euler(x*deg,y*deg,z*deg,'YXZ'))
const axis=V(1,0,0)
const shinLength=184
const upperStations=105
const femur=179

// The torso has a rigid thigh shaft below row 623. Follow its orientation
// to the cut, allowing the knee to turn back to vertical in narrow stances.
// The four degree pitch follows the sweep of the standing sagittal profile.
function frame(body,sign,bend){
  const {pelvis,hip,shift=[0,0,0]}=body
  const side=(sign>0?body.left:body.right)??[0,0,0]
  const adduction=Math.min(0,sign*(side[2]||0))
  const base=orient(pelvis),pelvic=base.clone().multiply(orient(hip))
  const thigh=pelvic.clone().multiply(orient(side))
  const pivot=V(sign*(26+stanceOffset(side[2])),0,1).applyQuaternion(pelvic)
    .add(V(...shift).applyQuaternion(base))
  const cut=V(sign*5.45,-upperStations,.5).applyQuaternion(thigh).add(pivot)
  const lower=thigh.multiply(orient([0,0,-sign*adduction]))
  const knee=V(-sign*2.54,upperStations-femur,-7.1).applyQuaternion(lower).add(cut)
  const pose=lower.multiply(orient([4,0,0]))
  const q=pose.clone().multiply(new Quaternion().setFromAxisAngle(axis,bend*deg))
  const ankle=V(0,-shinLength,0).applyQuaternion(q).add(knee)
  return {pose,knee,info:{sign,knee:knee.toArray(),center:ankle.toArray(),quaternion:q.toArray()}}
}

// Each leg cut ends with a 192-triangle fan. Locate both once, before
// replacing each centre with the first bridge vertex. This preserves all
// original vertex identifiers, including neck, wrist and shoulder anchors.
let layout
function capLayout(joined,source,first){
  const I=joined.index.array,n=joined.attributes.position.count
  if(layout&&layout.n===n&&layout.length===I.length)return layout
  const caps=[]
  for(let i=0;i<I.length;){
    let j=i+3
    while(j<I.length&&I[j]===I[i])j+=3
    if(j-i===M*3)caps.push({start:i,id:I[i]})
    i=j
  }
  if(caps.length!==2)throw Error('Expected two upper-thigh closure fans')
  const idx=[]
  for(let i=0;i<I.length;i+=3)if(I[i]!==caps[0].id&&I[i]!==caps[1].id)idx.push(I[i],I[i+1],I[i+2])
  const count=source.attributes.position.count-first,rows=[144,120,96,80,80]
  let next=n
  for(const [i,cap] of caps.entries()){
    const face=i===0?(a,b,c)=>idx.push(a,b,c):(a,b,c)=>idx.push(a,c,b)
    // The upper ring starts 1/6 turn before the anterior edge.
    const rim=Array.from({length:M},(_,j)=>cap.id-M+(j+M/6)%M)
    if(I[cap.start+(i===0?2:1)]!==cap.id-M)throw Error('Unexpected ordering on thigh rim')
    cap.rim=rim
    const link=(a,b)=>{
      // Use the next angular midpoint to choose which row advances.
      // This lets the ring count decrease without a long diagonal.
      for(let j=0,k=0;j<a.length||k<b.length;){
        const u=a[j%a.length],v=b[k%b.length]
        if((j+.5)*b.length<(k+.5)*a.length)face(u,v,a[(++j)%a.length])
        else face(u,v,b[(++k)%b.length])
      }
    }
    let previous=rim
    cap.bridge=rows.map((m,k)=>{
      const row=Array.from({length:m},(_,j)=>k===0&&j===0?cap.id:next++)
      link(previous,row);previous=row
      return row
    })
    cap.base=next
    next+=count
    link(previous,Array.from({length:N},(_,j)=>cap.base+j))
    cap.ring=Array.from({length:N},(_,j)=>next-N+j)
    const L=source.index.array
    for(let j=0;j<L.length;j+=3){
      if(L[j]<first||L[j+1]<first||L[j+2]<first)continue
      const offset=cap.base-first
      face(L[j]+offset,L[j+2]+offset,L[j+1]+offset)
    }
  }
  layout={n,length:I.length,caps,idx:new Uint32Array(idx),count:next}
  return layout
}

export function attachLegs(joined,body={},leftBend=0,rightBend=0){
  const left=leg(leftBend),right=leftBend===rightBend?left:leg(rightBend)
  const first=left.attributes.station.array.indexOf(-64)
  if(first<0)throw Error('Missing rigid thigh station')
  const {count,caps,idx}=capLayout(joined,left,first)
  const position=new Float32Array(count*3)
  position.set(joined.attributes.position.array)
  const ankles=[]
  const a=V(),b=V(),c=V(),d=V(),v=V()
  for(const [i,cap] of caps.entries()){
    const sign=i===0?1:-1
    const {pose,knee,info}=frame(body,sign,i===0?leftBend:rightBend)
    const p=(i===0?left:right).attributes.position
    for(let j=first;j<p.count;j++){
      const k=3*(cap.base+j-first)
      v.set(sign*p.getZ(j),p.getY(j),p.getX(j)).applyQuaternion(pose).add(knee).toArray(position,k)
    }
    // Hermite interpolation at constant material angle. Endpoint derivatives
    // come from the last unit-spaced upper row and the two-unit leg rows.
    const sample=(out,start,x,m)=>{
      const j=Math.floor(x)
      return out.fromArray(position,3*(start+j)).lerp(v.fromArray(position,3*(start+(j+1)%m)),x-j)
    }
    const gap=femur-upperStations-64
    for(const [k,row] of cap.bridge.entries()){
      const t=(k+1)/(cap.bridge.length+1),s=t*t*(3-2*t)
      for(let j=0;j<row.length;j++){
        const angle=j/row.length
        const u=(angle*M+M/6)%M
        sample(a,cap.id-M,u,M)
        sample(b,cap.id-2*M,u,M)
        sample(c,cap.base,angle*N,N)
        sample(d,cap.base+N,angle*N,N)
        b.subVectors(a,b);d.sub(c)
        v.copy(a).lerp(c,s).addScaledVector(b,gap*t*(1-t)**2)
          .addScaledVector(d,-gap*.5*t*t*(1-t)).toArray(position,3*row[j])
      }
    }
    ankles.push({...info,ring:cap.ring.slice()})
  }
  left.dispose()
  if(left!==right)right.dispose()
  const result=new BufferGeometry()
  result.setAttribute('position',new BufferAttribute(position,3))
  result.setIndex(new BufferAttribute(idx.slice(),1))
  result.computeVertexNormals()
  // Bridge offsets refer to triangle ordinals, shifted by the two fans.
  const bridges=joined.userData.bridges.map(b=>({...b,first:b.first-2*M,end:b.end-2*M}))
  result.userData={...joined.userData,bridges,ankles}
  return result
}
