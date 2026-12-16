// Shirt sleeves use the existing arm rig. The seam rolls into the shoulder
// panel above and gathers inside a turned cuff below. Draft dimensions in mm.
import {BufferGeometry,Float32BufferAttribute,Color} from 'three'

import {armhole,sleeveSegments as armSegments,tailoring} from './blouse.mjs'

const tau=2*Math.PI
const {cos,sin}=Math
const bell=x=>Math.exp(-x*x)
function ramp(a,b,x){
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

// Height, lateral and forward offsets, half-width and half-depth.
const cut=[
  [878,226,33,26,27],[892,223,31,29,31],[901,220,29,35,36],
  [920,214,25,49,48],[938,209,21,54,53],[958,203,18,53,52],
  [980,196,14,50,49],[1017,183,6,46,46],[1048,172,0,44,44],
  [1071,165,-5,43,44],[1090,160,-7,42,44],[1112,158,-8,41,44],
  [1150,154,-7,40,42],[1190,151,-4,40,45]
]
function section(y){
  const k=cut.findIndex((row,i)=>i>0&&y<=row[0])
  const a=cut[k-1],b=cut[k],l=cut[Math.max(0,k-2)],r=cut[Math.min(cut.length-1,k+1)]
  const d=b[0]-a[0],t=(y-a[0])/d
  return a.map((v,i)=>v+(b[i]-v)*t*t*(3-2*t)+d*t*(1-t)*
    ((1-t)*(b[i]-l[i])/(b[0]-l[0])-t*(r[i]-v)/(r[0]-a[0])))
}

// Draft the elbow in the same space as the sleeve. The helper follows
// half the forearm rotation. Keep the outer elbow round on this support
// and spread the compressing cloth over a longer run on the inside.
function elbow(sign){
  const side=sign>0?'Left':'Right'
  return (x,y,z)=>{
    const inside=ramp(-21,39,1000*z+.16*(sign*1000*x-162))
    const span=55+28*inside
    const h=1000*y-1086-.21*(sign*1000*x-162)
    const f=Math.min(1,Math.max(-1,h/span))
    // Odd quintic easing about the joint. A flatter centre keeps the
    // inside rows apart and the slope falls to zero on the rigid arm.
    const t=.5+f*(.59+f*f*(.07-.16*f*f))
    const support=(1-f*f)**2*(.64-.19*inside)
    return {[side+'LowerArm']:1-t-.5*support,[side+'Elbow']:support,
      [side+'UpperArm']:t-.5*support}
  }
}

// A periodic grid carries the paint through each fold. Shared meridians
// keep the normals continuous, including where the cuff doubles back.
function piece(ctx,sign,label,hex,weights,roughness=.8,metalness=0){
  const points=[],colors=[],indices=[]
  function rowSurface(rows,segments,sample,wrap=true,flip=false,cap=false){
    const first=points.length/3,count=segments+(wrap?0:1)
    for(let j=0;j<=rows;j++)for(let i=0;i<count;i++){
      const [x,y,z,r=1,g=r,b=r]=sample(j/rows,i/segments)
      points.push(sign*x*.001,y*.001,z*.001)
      colors.push(r,g,b)
    }
    for(let j=0;j<rows;j++)for(let i=0;i<segments;i++){
      const a=first+j*count+i,b=first+j*count+(i+1)%count,c=a+count,d=b+count
      if((sign>0)!==flip)indices.push(a,c,b,b,c,d)
      else indices.push(a,b,c,b,d,c)
    }
    if(cap){
      const end=points.length/3,start=end-segments
      for(const array of [points,colors])for(let k=0;k<3;k++){
        let sum=0
        for(let i=start;i<end;i++)sum+=array[3*i+k]
        array.push(sum/segments)
      }
      for(let i=0;i<segments;i++){
        const a=start+i,b=start+(i+1)%segments
        if((sign>0)!==flip)indices.push(a,end,b)
        else indices.push(a,b,end)
      }
    }
  }
  function finish(){
    const geo=new BufferGeometry()
    geo.setAttribute('position',new Float32BufferAttribute(points,3))
    geo.setAttribute('color',new Float32BufferAttribute(colors,3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    ctx.add((sign>0?'Left ':'Right ')+label,geo,hex,weights,{roughness,metalness,extras:{piece:'sleeve'}})
  }
  return {rowSurface,finish}
}

function sleeveSurface(y,a){
  const [,cx,cz,rx,rz]=section(y)
  const u=cos(a),v=sin(a)
  const turn=sin(2*a+.014*y)
  let relief=1.05*sin(3*a+.013*y)+.65*turn
  let tension=0
  function crease(d,width,depth){
    const sink=bell(d/width)
    tension+=sink*depth
    relief+=depth*(.48*bell((d-width*1.45)/(width*1.15))-sink)
  }
  // A shallow bias fold dies out towards the side seams. A full
  // ring here makes an artificial waist halfway along the forearm.
  const inside=ramp(-.24,.94,v)
  crease(y-1060+24*u+6*sin(2*a),14,4.35*v*v*(1-.75*inside))
  // A single tuck runs from the elbow hollow to the outside of the
  // sleeve. Its tip fades into the cut before reaching the silhouette.
  const tuck=ramp(-.18,.80,u)*ramp(-.49,.30,v)
  crease(y-1083+24*v,11,2.45*tuck)
  crease(y-1012-28*u,22,1.75*ramp(.25,1,-v))
  // A few broad gathers turn into the cuff. Leave the cloth above
  // them free to hang from the elbow without a transverse ridge.
  if(y<1000){
    const open=ramp(889,961,y),gather=ramp(890,910,y)*ramp(995,942,y)
    function pleat(angle,flare,rise,length,depth){
      const q=a-angle-flare*open
      const d=Math.atan2(sin(q),cos(q))
      crease(d,.175+.108*open,depth*gather*bell((y-rise)/length))
    }
    pleat(.32,-.23,925,31,4.2)
    pleat(1.36,-.38,924,31,6.5)
    pleat(2.29,.26,917,21,4.3)
    pleat(3.53,-.13,922,32,4.4)
    pleat(4.38,-.28,917,22,4.8)
    pleat(5.11,.22,920,28,5.7)
  }
  const d=relief*ramp(878,896,y)
  const slope=.24*ramp(1090,945,y)
  const dz=(rz+d)*v
  const dx=(rx+d)*u
  const shade=Math.min(.85,.055*tension+.28*ramp(919,890,y)+.14*ramp(-.5,-1,u))
  return [cx+dx,y+slope*(dx+.4*dz),cz+dz,1-.227*shade,1-.396*shade,1-.295*shade]
}

function cuffSurface(t,a,r=0){
  const x=(36.5-.060*t+r)*cos(a),z=(36-.061*t+r)*sin(a)
  return [228-.24*t+x,870+t+.24*x+.10*z,34-.10*t+z]
}

function cuffs(ctx,sign){
  const bone=(sign>0?'Left':'Right')+'LowerArm'
  const cuff=piece(ctx,sign,'turned cuff','#fffafa',bone)
  const hem=[[-20,-1],[-19.5,-.28],[-19,0],[-16,0],[16,0],[19,0],
    [19.5,-.28],[20,-1],[20,-10],[16,-13],[-19,-3],[-20,-1]]
  cuff.rowSurface(hem.length-1,48,(v,u)=>{
    const k=Math.round(v*(hem.length-1)),[y,r]=hem[k]
    const shade=k>=8&&k<11 ? .9 : k>=6 ? .32 : k<=1 ? .17 : 0
    return [...cuffSurface(y,tau*u,r),1-.25*shade,1-.36*shade,1-.27*shade]
  })
  cuff.rowSurface(8,12,(v,u)=>{
    const corner=ramp(.25,0,v)+ramp(.75,1,v)
    return cuffSurface(39*v-19.5,-1.04+(.77-.07*corner)*u,.65)
  },false)
  cuff.finish()
  const stitches=piece(ctx,sign,'cuff stitches','#c2aeb6',bone)
  for(const y of [-17.5,17.5]){
    for(let i=0;i<54;i++)stitches.rowSurface(1,1,(v,u)=>{
      const a=tau*(i+.71*u)/54
      return cuffSurface(y+.34*v,a,a>tau-1.04&&a<tau-.27?1.04:.26)
    },false)
  }
  stitches.rowSurface(1,8,(v,u)=>{
    const corner=ramp(.25,0,u)+ramp(.75,1,u)
    return cuffSurface(39*u-19.5,-.27-.07*corner+.018*v,.8)
  },false,true)
  stitches.finish()
  const top=piece(ctx,sign,'pearl button','#d2aa76',bone,.37,.36)
  function circle(layer,x,y,r,h,detail){
    layer.rowSurface(detail.length-1,20,(v,u)=>{
      const [scale,d]=detail[Math.round(v*(detail.length-1))]
      return cuffSurface(y+r*scale*sin(tau*u),-.57+(x+r*scale*cos(tau*u))/38,h+d)
    },true,false,true)
  }
  circle(top,0,0,6,.5,[[.93,0],[1,1],[.99,2.8],[.80,3.6],[.04,3.8]])
  top.finish()
  const pearl=piece(ctx,sign,'button inlay','#fff2d5',bone,.30,.12)
  circle(pearl,0,0,5.15,3.52,[[1,0],[.92,.76],[.8,.84],[.64,.47],[.01,.45]])
  // Crossed threads span the four button holes.
  for(const slope of [-1,1])pearl.rowSurface(2,8,(v,u)=>{
    const h=(u-.5)*3.05
    return cuffSurface(slope*h,-.57+(h+.56*(v-.5))/38,4.4+.48*sin(Math.PI*u)+.11*slope)
  },false,slope>0)
  pearl.finish()
  const holes=piece(ctx,sign,'button sewing holes','#83624f',bone)
  for(const x of [-1.5,1.5])for(const y of [-1.5,1.5])
    circle(holes,x,y,.66,4.29,[[1,0],[.05,.04]])
  holes.finish()
  // The embroidery wraps around the cuff, with a raised stitch at
  // each of the four tips. The blue tip always faces camera right.
  const star=piece(ctx,sign,'spectrum embroidery','#ffffff',bone,.62)
  const tips=['#2479ff','#ff4553','#ffd026','#16c387'].map(v=>new Color(v))
  star.rowSurface(6,48,(v,u)=>{
    const a=tau*u,r=(1-v*.99)*11.2/(1+.82*Math.abs(sin(2*a)))
    const x=cos(a)*r,y=sin(a)*r
    const i=Math.floor(4*u),mix=4*u-i
    const color=tips[i].clone().lerp(tips[(i+1)%4],mix).multiplyScalar(.90+.1*v)
    return [...cuffSurface(y,1.39-sign*x/36,.35+.48*v),color.r,color.g,color.b]
  },true,sign>0,true)
  star.finish()
}

// The crown is longer on the outside than in the axilla. Loft each
// meridian into the actual opening, retaining the elbow cut below it.
const lowerRows=67,capRows=44,freeRows=8
function setIn(ctx,sign){
  const bend=elbow(sign)
  const weight=(x,y,z,i)=>{
    const row=Math.floor(i/armSegments)
    if(row<=lowerRows)return bend(x,y,z)
    if(row===lowerRows+capRows)return tailoring(x,y)
    const t=(row-lowerRows)/capRows,u=cos(tau*(i%armSegments)/armSegments)
    const start=freeRows/capRows*ramp(-.90,-.15,u)
    if(t<=start)return bend(x,y,z)
    const [ex,ey]=edge[i%armSegments]
    const w=tailoring(ex*.001,ey*.001)
    // Spread strain along the short inside meridians on a high swing.
    const pin=ramp(start,1,t)**(1+.10*u)
    for(const key in w)w[key]*=pin
    w[(sign>0?'Left':'Right')+'UpperArm']=1-pin
    return w
  }
  const edge=Array.from({length:armSegments},(_,i)=>armhole(i,sign))
  const arm=piece(ctx,sign,'gathered shirt sleeve','#fffafa',weight)
  const rows=lowerRows+capRows
  arm.rowSurface(rows,armSegments,(r,s)=>{
    const row=Math.round(rows*r),a=tau*s
    if(row<=lowerRows)return sleeveSurface(878+272*row/lowerRows,a)
    const t=(row-lowerRows)/capRows,q=1-t,u=cos(a),v=sin(a)
    const [x,y,z,red,green,blue]=sleeveSurface(1150,a)
    const [ex,ey,ez]=edge[Math.round(s*armSegments)]
    const path=(a,b,c,d)=>q*q*(q*a+3*t*b)+t*t*(3*q*c+t*d)
    const X=path(x,148+38*u+3*u*u,135+32*u+16*u*u,sign*ex)
    const Y=path(y,1196+24*u,ey-19+3*u,ey)
    const Z=path(z,-11+40*v,12+64*v,ez)
    // Cut the seam allowance into the cap and gather the cotton just
    // outside the stitch line. The short creases fan away from the edge.
    const crown=ramp(-.86,.46,u)
    const lip=bell((q-.073)/.043)
    const d=sin(Math.PI*t)*(.46+.54*crown)
    const pull=bell((a-1.23-.33*q)/.128)+bell((a-4.99+.43*q)/.139)
    const roll=bell((a-1.02-.33*q)/.17)+bell((a-5.22+.43*q)/.19)
    const folds=d*(.66*sin(5*a-2.6*t)+.63*sin(4*a+2.1*t)
      +ramp(.16,.70,t)*(1.85*roll-3.35*pull))
    const rise=ramp(0,.94,t)*ramp(0,1,u)
    const relief=folds+1.10*lip*crown*ramp(0,.032,q)
    const shade=.35*bell(q/.028)+.08*bell(q/.075)+.15*d*pull
      +.27*ramp(.0,-.92,u)*t
    const fade=t*t*(3-2*t)
    return [X+relief*u*(1-rise),Y+relief*rise,Z+relief*v,
      red+fade*(1-red)-.33*shade,green+fade*(1-green)-.47*shade,
      blue+fade*(1-blue)-.35*shade]
  })
  arm.finish()
}

export function sleeves(ctx){
  for(const sign of [1,-1]){
    setIn(ctx,sign)
    cuffs(ctx,sign)
  }
}
