// Dimensions are authored on the neutral surface. Keep the
// material stations fixed through a stride, and carry the corrections in
// the chest and limb frames. Values are millimetres unless stated otherwise.
const mix=(a,b,t)=>a+(b-a)*t
const smooth=(a,b,x)=>{let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
function profile(rows,t){
  if(t<=rows[0][0])return rows[0]
  let j=1
  while(j<rows.length&&t>rows[j][0])j++
  if(j===rows.length)return rows[j-1]
  const a=rows[Math.max(0,j-2)],b=rows[j-1],c=rows[j],d=rows[Math.min(rows.length-1,j+1)]
  const h=c[0]-b[0],f=(t-b[0])/h
  return b.map((v,i)=>{
    const m=(c[i]-a[i])*h/(c[0]-a[0]),n=(d[i]-b[i])*h/(d[0]-b[0])
    return mix(v,c[i],f*f*(3-2*f))+f*(1-f)*((1-f)*m-f*n)
  })
}
// Rest height, back and front on the pattern, lateral shift at unit X,
// back offset, front offset, and lift at the front of the fitted halter.
// The small of the back was nearly level with the centre of the ankle.
// Restore the posterior rib and lumbar depth before shaping the pelvis.
const trunk=[
  [-64,-35,39,0,0,0,0],[-40,-36,40,0,0,3,0],
  [-16,-43,40,-.10,-1,9,0],[0,-44,40,-.11,-3,7,0],
  [16,-37,40,-.10,-15,5,0],[24,-32,41,-.055,-23,4,0],
  [32,-27,41,.044,-31,3,0],[40,-22,41,.16,-38,2,0],
  [48,-18,40,.235,-45,2,0],[62,-13,40,.29,-51,2,0],
  [78,-11,42,.30,-53,-2,0],[94,-14,45,.20,-49,-9,0],
  [106,-19,47,.16,-45,-10,1],[119,-26,49,.20,-39,4,6],
  [132,-29,49,.24,-33,19,10],[145,-33,39,.21,-27,20,10],
  [160,-36,26,.13,-16,15,5],[172,-34,18,.08,-9,7,1],
  [184,-30,10,0,-3,3,0],[194,-26,6,0,0,0,0]
]
// Rest station, lateral centre and sagittal centre on the pattern, width
// and depth multipliers, and displacement of the section in the two axes.
const leg=[
  [-364,29,-18.3,1.03,1.03,0,-2],[-340,29,-17.5,1.1,1.13,.2,-3],
  [-320,29.5,-16.5,1.18,1.18,1,-4],[-303,29.5,-16.5,1.1,1.14,0,-4],
  [-275,30.5,-16.5,1.11,1.1,0,-4],[-251,31.5,-17,1.17,1.13,0,-5],
  [-230,32,-13.5,1.24,1.17,.2,-7],[-215,31,-11,1.27,1.16,0,-8],
  [-196,30,-6.5,1.32,1.11,0,-4],[-178,29,-5.6,1.29,1.105,0,1],
  [-159,29,-4,1.2,1.07,0,2],[-136,30,-2,1.056,1.025,0,2],
  [-115,30.5,1,1,1,0,1],[-91,31.5,3,.954,.95,-1,4],
  [-70,32,2,.914,.95,-4.3,8],[-50,33,2,.886,.968,-6.6,9],
  [-33,34,2,.94,1.01,-4,5],[-16,34,2,1,1,0,0]
]

// Bind the height changes to material rows. Keep the waistband almost
// still, raise the chest and shoulder together, then shorten the exposed
// throat below the fixed collar. Section offsets are in the rib frame.
const rise=[[0,0],[32,4],[56,9],[80,12],[113,14],[147,18],
  [169,25],[184,29.5],[188,29],[193,23],[201,11.5],[207,4.5]]
export function tailoring(pattern,regions,station){
  const q=pattern.attributes.position
  const offsets=new Float32Array(q.count*6)
  for(let i=0;i<q.count;i++){
    const y=q.getY(i),x=q.getX(i),z=q.getZ(i),s=x<0?-1:1,j=i*6
    const sleeve=Math.abs(regions[i])===1
    if(y>=-64&&y<=194){
      const [,back,front,dx,rear,bust,lift]=profile(trunk,y)
      const t=Math.max(0,Math.min(1,(z-back)/(front-back)))
      const across=smooth(27,48,Math.abs(x))*smooth(104,144,y)
      const cap=sleeve?smooth(-37,-65,station[i]):1
      const strength=cap*(1-.90*across)
      offsets[j]=dx*x*strength
      offsets[j+1]=lift*smooth(.48,.95,t)*strength
      offsets[j+2]=mix(rear,bust,t)*strength
    }
    if(y>0){
      const u=Math.abs(x)
      const cap=sleeve?smooth(-30,-63,station[i]):1
      const shoulder=1-.32*smooth(46,63,u)*smooth(150,183,y)
      const throat=smooth(161,185,y)*smooth(34,17,u)
      offsets[j+1]+=(profile(rise,y)[1]*shoulder-6.65*throat)*cap
      // The outer deltoid is widest just below the crown. Taper that
      // section in the rib frame, leaving the axilla and shaft in place.
      const lateral=smooth(38,59,u)
      const deltoid=smooth(149,174,y)*smooth(188,178,y)
      offsets[j]-=s*7.6*lateral*deltoid
      // Ease the halter into the axilla at the widest rib section.
      const side=smooth(10,37,u)*(1-smooth(39,53,u))
      const panel=smooth(105,129,y)*smooth(153,136,y)
      offsets[j]+=s*6.1*side*panel*cap
    }
    if(!sleeve&&y < -16){
      const [,u,v,sx,sz,dx,dz]=profile(leg,y)
      offsets[j+3]=((Math.abs(x)-u)*(sx-1)*2.16+dx)*s*smooth(0,12,Math.abs(x))
      offsets[j+4]=(z-v)*(sz-1)*2.16+dz
    }
    offsets[j+5]=smooth(23,110,y)
  }
  return offsets
}

// The side drawing locates the body above the ankle. Front and back
// adjustments are independent, indexed by pattern height. This preserves
// the waist width while restoring the lumbar curve and the rib projection.
const contour=[
  [-35,9,16,5],[-15,12,18,4],[0,17,23,2],[16,23,28,1],
  [30,27,34,0],[46,29,33,1.5],[60,21,30,1],[78,16,29,0],
  [96,16,33,0],[109,16.8,27,1],[112,16.8,29,1.3],[116,21,31,1.7],[119,22,32,2],[127,20,23,2.7],
  [136,15,17,2.6],[148,10,14,1.2],[160,7,9,0],[172,0,8,0],
  [182,-2,4,0],[190,0,0,0]
]
export function contours(pattern,regions,station){
  const q=pattern.attributes.position,fit=new Float32Array(q.count*2)
  for(let i=0;i<q.count;i++){
    const y=q.getY(i),u=Math.abs(q.getX(i)),z=q.getZ(i)
    if(y<=-35||y>=190)continue
    const weight=smooth(-35,0,y)*(Math.abs(regions[i])===1?smooth(-56,-65,station[i]):1)
    if(!weight)continue
    const [,rear,front,lateral]=profile(contour,y)
    const t=smooth(-27,29,z)
    const armhole=smooth(25,48,u)*smooth(100,144,y)
    fit[2*i]=weight*mix(rear,front,t)*(1-.94*armhole)
    fit[2*i+1]=weight*lateral*smooth(0,38,u)*(1-.95*armhole)
  }
  return fit
}
