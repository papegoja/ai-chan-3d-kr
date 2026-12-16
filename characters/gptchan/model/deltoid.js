// The armhole converges to the 48 columns of the upper arm. Use the same
// angular coordinate across the last shoulder rows and the first arm rows.
// This makes the transition independent of the location of the mesh join.
import {Vector3} from 'three'
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
const bell=u=>Math.exp(-u*u)
const columns=48
export function shoulders(pattern,station){
  return pattern.userData.bridges.map(({armStart},side)=>{
    const rows=[]
    let base=pattern.userData.wrists[side].at(-1)+1
    for(let k=1;k<=22;k++){
      const n=k<=3?144:k<=6?96:columns
      if(k>=7)rows.push({base,t:-56+(k-23)*3})
      base+=n
    }
    for(let i=armStart;station[i]<65;i+=columns)rows.push({base:i,t:station[i]})
    return rows
  })
}
export function blendShoulder(data,rows,part,body,root){
  const {sign,A,E}=part
  const {reach,lift}=body.sides[+(sign<0)]
  const axis=E.clone().sub(A).normalize()
  const lateral=body.width.clone().multiplyScalar(sign)
  lateral.addScaledVector(axis,-axis.dot(lateral)).normalize()
  const front=lateral.clone().cross(axis).multiplyScalar(-sign)
  const up=new Vector3(0,1,0).applyQuaternion(body.inverse.clone().invert())
  const v=new Vector3()
  const moving=smooth(.12,.78,Math.abs(reach)+.3*lift)
  const p=data.array
  for(const [k,{base,t}] of rows.entries()){
    const blend=smooth(0,7,k)
    const cap=bell((t+75)/24)
    const triceps=bell((t+44)/21)
    const shaft=smooth(-68,-36,t)*smooth(19,-10,t)
    for(let j=0;j<columns;j++){
      const i=base+j,angle=j*Math.PI/24
      const c=Math.cos(angle),s=-Math.sin(angle)
      const outside=smooth(-.65,.85,c),inner=smooth(-.32,-.96,c)
      // The three heads share a low acromial shelf and converge on the
      // outer humerus. Keep a short plane change above the biceps.
      const crown=bell((t+92)/9)*smooth(.28,.96,c)
      const head=bell((t+75)/16)
      const insertion=bell((t+55)/11)
      const pad=cap*(1.6+2.4*outside)+1.55*head*outside-.65*insertion*outside
      // The front and rear portions end obliquely on the humerus.
      // Their lower edges meet in a shared lateral insertion.
      const edge=t+53+13*s*s+12*(1-c)
      const contour=(2.9*bell((edge+9)/11)-1.85*bell(edge/6.3))*smooth(-.44,.34,c)
      const roll=(head*3.65-insertion*1.4)*s*smooth(-.6,.22,c)+s*contour
      const taper=inner*(1-moving)*(-4.25*bell((t+68)/15)+2.35*bell((t+40)/13))
      // Let the arm descend beside the ribs. Retain clearance when the
      // elbow passes the rib cage during a run.
      const inside=1-inner*(1-smooth(-62,-34,t))
      const settle=(1-moving)*inside*bell((t+47)/15)
      const medial=(1.05*bell((t+41)/11)+2.65*bell((t+73)/14))*inner*(1-moving)
      const side=blend*(pad+triceps*(.6+3.2*moving)+shaft*.25*c+taper-
        2.25*settle-medial+.53*contour*c)
      const depth=blend*(cap*(6.9*s+1.2)+triceps*(-.84*s-.42)+shaft*(.33*s+.4)+roll)
      const drop=10*inner*bell((t+82)/19)*(1-.84*moving)*smooth(0,5,k)
        -4.2*outside*bell((t+91)/14)*smooth(0,4,k)-6.2*crown*smooth(0,2,k)
      v.fromBufferAttribute(data,i).applyMatrix4(root.inv).multiplyScalar(1000)
      v.addScaledVector(lateral,side).addScaledVector(front,depth).addScaledVector(up,-drop)
      v.multiplyScalar(.001).applyMatrix4(root.world).toArray(p,3*i)
    }
  }
  // Fair longitudinally. Each pass keeps the top and elbow fixed and
  // keeps all of the original circumferential sections independent.
  const tmp=new Float32Array(rows.length*3*columns)
  for(let pass=0;pass<12;pass++){
    for(let k=1;k<rows.length-1;k++){
      const {base,t}=rows[k],a=rows[k-1].base,b=rows[k+1].base
      const w=(.39+.3*smooth(2,10,k))*smooth(0,5,k)*smooth(-8,-39,t)
      for(let j=0;j<columns*3;j++)tmp[3*k*columns+j]=(1-w)*p[3*base+j]+.5*w*(p[3*a+j]+p[3*b+j])
    }
    for(let k=1;k<rows.length-1;k++)p.set(tmp.subarray(3*k*columns,3*(k+1)*columns),3*rows[k].base)
  }
}
