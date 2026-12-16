// Sculpt the bob in bind space. Use the same map for the skinned
// locks, their painted strokes, the highlight strips and the blue lining.
import assert from 'node:assert/strict'
import {eyeLiftMm} from './face.mjs'

function ease(lo,hi,x){
  const t=Math.min(1,Math.max(0,(x-lo)/(hi-lo)))
  return t*t*(3-2*t)
}
function shape(x,y,z){
  const r=Math.abs(x),side=Math.sign(x)
  // Pull back the high flyaways outside the barrette. Keep the lower
  // locks broad until they turn in just below the cheek.
  const sweep=ease(1523,1496,y)*ease(1436,1496,y)*ease(80,118,r)
  const wisp=ease(1570,1511,y)*ease(1390,1455,y)*ease(108,134,r)
  const jaw=ease(1502,1418,y)*ease(1381,1416,y)
  const outer=ease(55,98,r)*ease(-59,35,z)
  // Carry the side panels and the recessed lining down around the jaw.
  // Fade both displacements out near the central nape and the lowest tips.
  const deep=ease(1492,1412,y)*ease(1379,1412,y)
  const sideLock=ease(26,59,r)*ease(-82,-19,z)*ease(79,44,z)
  const wrap=ease(1380,1409,y)*ease(1456,1413,y)*ease(42,80,r)*ease(-68,-8,z)*ease(58,25,z)
  const cheek=ease(1480,1441,y)*ease(1408,1430,y)*ease(82,40,r)*ease(50,73,z)
  const lining=ease(1458,1412,y)*ease(1380,1404,y)*ease(29,49,r)*ease(87,57,r)*ease(-52,-17,z)*ease(49,23,z)
  // The central blue lining needs a little clearance over the back rim
  // of the high collar when the head tips back in the running still.
  const nape=ease(1442,1413,y)*ease(57,26,r)*ease(-69,-38,z)*ease(-1,-22,z)
  const width=9.5*jaw*outer+1.5*cheek+lining-(2*sweep+10*wisp)*ease(-112,-29,z)
  // Lift the full side panels over the ears. Keep the barrette and its
  // attachment surface fixed, and fade out before the lower tips turn in.
  const Y=y-14*deep*sideLock-4*cheek-8*lining
  const height=ease(1588,1490,y)*ease(1416,1467,Y)
  const panel=ease(83,112,r)*ease(-100,-39,z)*ease(46+14*ease(1523,1475,y),6,z)
  const X=x+side*(width+15.7*height*panel)
  const Z=z+7*wrap-3*nape
  const u=Math.abs(X)
  // Match the upper arc independently of the widest section at the ear.
  // Let the outer locks turn in sooner, preserving the long face frame.
  const dome=ease(1490,1599,y)*ease(1651,1610,y)*ease(22,72,u)*ease(55,9,Z)
  const curl=ease(1467,1393,Y)*ease(62,100,u)
  const lift=ease(1460,1384,Y)*(.43*ease(25,62,u)+.57*ease(60,91,u))
  const wispLift=ease(98,134,u)*ease(1546,1486,Y)*ease(1412,1476,Y)
  // Sweep the short tips down the cheek and extend the centre bang into
  // the space between the eyes. Keep the ends in front of the eyelashes.
  const cheekTip=ease(1479,1453,Y)*ease(73,40,u)*ease(60,83,Z)
  const fringe=ease(1543,1494,Y)*ease(30,10,u)*ease(86,110,Z)
  // Leave a narrow opening over the inner brows, draw the central tip
  // closer to the bridge, and let the side locks turn under the jaw.
  const bangs=ease(1560,1501,Y)*ease(75,101,Z)
  const part=bangs*ease(22,36,u)*ease(64,44,u)
  const frame=ease(1498,1443,Y)*ease(1370,1409,Y)*ease(42,68,u)*ease(103,79,u)*ease(25,77,Z)
  return [
    X+side*(5.65*dome-7.1*curl+6*cheekTip+3.8*part+3.4*frame)-1.3*fringe,
    Y+15.8*lift+3.4*wispLift-10*cheekTip-14*fringe+5*part-2.4*frame,
    Z+2*cheekTip-5*fringe
  ]
}

const h=.002
const diff=(p,q)=>p.map((t,i)=>(t-q[i])/(2*h))

export function fitHair({doc,bin}){
  function vec3(a){
    const v=doc.bufferViews[a.bufferView]
    assert(a.type==='VEC3'&&a.componentType===5126&&!a.sparse&&(v.byteStride??12)===12)
    return new Float32Array(bin.buffer,bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),a.count*3)
  }
  function bounds(a,values){
    const min=[Infinity,Infinity,Infinity],max=min.map(()=>-Infinity)
    for(let i=0;i<values.length;i++){
      const j=i%3
      min[j]=Math.min(min[j],values[i])
      max[j]=Math.max(max[j],values[i])
    }
    Object.assign(a,{min,max})
  }
  const rise=eyeLiftMm
  let changed=0
  for(const node of doc.nodes){
    const path=node.extras?.sourceGroup
    if(!path?.includes('/hair/'))continue
    const clip=path.endsWith('/Barrette')
    if(clip&&!rise)continue
    for(const p of doc.meshes[node.mesh].primitives){
      assert(!p.targets?.length)
      const pos=doc.accessors[p.attributes.POSITION],norm=doc.accessors[p.attributes.NORMAL]
      const v=vec3(pos),n=vec3(norm)
      for(let k=0;k<v.length;k+=3){
        const x=1000*v[k],y=1000*v[k+1],z=1000*v[k+2]
        if(y>=1651||clip)continue
        const [X,Y,Z]=shape(x,y,z)
        if(X===x&&Y===y&&Z===z)continue
        // Normalise the inverse transpose of the spatial map at this vertex.
        const [a,b,c]=diff(shape(x+h,y,z),shape(x-h,y,z))
        const [d,e,f]=diff(shape(x,y+h,z),shape(x,y-h,z))
        const [g,i,j]=diff(shape(x,y,z+h),shape(x,y,z-h))
        assert(a*(e*j-f*i)+b*(f*g-d*j)+c*(d*i-e*g)>0)
        const u=n[k],w=n[k+1],s=n[k+2]
        const nx=u*(e*j-f*i)+w*(i*c-j*b)+s*(b*f-c*e)
        const ny=u*(f*g-d*j)+w*(j*a-g*c)+s*(c*d-a*f)
        const nz=u*(d*i-e*g)+w*(g*b-i*a)+s*(a*e-b*d)
        const len=Math.hypot(nx,ny,nz)
        assert(len>0)
        v[k]=X/1000;v[k+1]=Y/1000;v[k+2]=Z/1000
        n[k]=nx/len;n[k+1]=ny/len;n[k+2]=nz/len
        changed++
      }
      // Raise the fringe, crown and clip together. Below the eyes
      // the vertical stretch falls off smoothly to keep the tips fixed.
      if(rise)for(let k=0;k<v.length;k+=3){
        const x=1000*v[k],y=1000*v[k+1],z=1000*v[k+2]+17
        // Delay the lift close to the nape so its lining stays seated.
        const r=Math.hypot(x,z),t=(y-1420-75*ease(88,48,r))/60
        if(t<=0)continue
        v[k+1]+=rise*ease(0,1,t)/1000
        if(t>=1)continue
        const d=rise*6*t*(1-t)/60,ny=n[k+1]/(1+d)
        const q=(r-48)/40,radial=q>0&&q<1?ny*d*75*6*q*(1-q)/(40*r):0
        const nx=n[k]-x*radial,nz=n[k+2]-z*radial
        const len=Math.hypot(nx,ny,nz)
        n[k]=nx/len;n[k+1]=ny/len;n[k+2]=nz/len
      }
      // Soften the transition from silver to lavender at the sides. Leave
      // the deep blue lining, painted highlights and outlines alone.
      if(p.attributes.COLOR_0!=null&&node.name==='Hair • moonstone'){
        const color=doc.accessors[p.attributes.COLOR_0],rgb=vec3(color)
        for(let i=0;i<rgb.length;i+=3){
          const fold=ease(1.635,1.46,v[i+1])
          const light=(.095+.165*fold)*ease(.06,.27,rgb[i])*ease(.96,.68,rgb[i])
          rgb[i]+=(.968-rgb[i])*light
          rgb[i+1]+=(.869-rgb[i+1])*light
          rgb[i+2]+=(.929-rgb[i+2])*light
        }
        bounds(color,rgb)
      }
      bounds(pos,v)
      bounds(norm,n)
    }
  }
  assert(changed>0)
  return changed
}
