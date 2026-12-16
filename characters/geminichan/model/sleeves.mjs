// Shirt sleeves use the existing arm rig. The seam rolls into the shoulder
// panel above and gathers inside a turned cuff below. Draft dimensions in mm.
import {BufferGeometry,Float32BufferAttribute,Color} from 'three'

import {lowerRows,capRows,sculptSleeve} from './folds.mjs'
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
  function finish(shape){
    const geo=new BufferGeometry()
    geo.setAttribute('position',new Float32BufferAttribute(points,3))
    geo.setAttribute('color',new Float32BufferAttribute(colors,3))
    geo.setIndex(indices)
    // Keep deformation weights on the original cut. Raised ridges and
    // deep pleats should travel with the same elbow and shoulder rows.
    let binding=weights
    if(shape){
      const rest=geo.attributes.position.clone()
      binding=(x,y,z,i)=>weights(rest.getX(i),rest.getY(i),rest.getZ(i),i)
      shape(geo,sign)
    }
    geo.computeVertexNormals()
    ctx.add((sign>0?'Left ':'Right ')+label,geo,hex,binding,{roughness,metalness,extras:{piece:'sleeve'}})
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
    // Concentrate the painted half-tone on the compressed side of a
    // fold. The turned edge catches light just before the cloth opens.
    const k=d/width
    tension+=depth*(sink+.96*bell((k+.29)/.62)-.51*bell((k-1.03)/.57))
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
  // Tension along the stitch line of the cuff.
  if(y<1000){
    const open=ramp(889,961,y),gather=ramp(890,910,y)*ramp(995,942,y)
    function pleat(angle,flare,rise,length,depth){
      const q=a-angle-flare*open
      const d=Math.atan2(sin(q),cos(q))
      crease(d,.175+.108*open,depth*.42*gather*bell((y-rise)/length))
    }
    pleat(.32,-.23,925,31,3.45)
    pleat(1.36,-.38,924,31,4.2)
    pleat(2.29,.26,917,21,4.3)
    pleat(3.53,-.13,922,32,4.4)
    pleat(4.38,-.28,917,22,4.8)
    pleat(5.11,.22,920,28,5.7)
  }
  const d=relief*ramp(878,896,y)
  const slope=.24*ramp(1090,945,y)
  const dz=(rz+d)*v
  const dx=(rx+d)*u
  // A broad diagonal pull from the wrist into the elbow. Vary its
  // width as it opens and leave the elbow joint clear of a painted band.
  const bias=y-994-57*u+11*sin(2*a)
  const fall=bell(bias/(10+9*v*v))-.47*bell((bias-18)/13)
  const shade=Math.max(0,Math.min(1,.039*tension+.36*ramp(919,890,y)+.14*ramp(-.5,-1,u)
    +.21*fall*v*v*ramp(910,961,y)+.27*bell((y-1090+31*u)/10)*ramp(.07,.88,v)))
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
    const shade=k>=8&&k<11 ? .9 : k>=6 ? .42 : k<=1 ? .23 :
      .24*bell((y-19)/3.5)+.20*bell((tau*u-tau+.25)/.11)
    return [...cuffSurface(y,tau*u,r),1-.25*shade,1-.36*shade,1-.27*shade]
  })
  cuff.rowSurface(8,12,(v,u)=>{
    const corner=ramp(.25,0,v)+ramp(.75,1,v)
    const y=39*v-19.5,a=-1.04+(.77-.07*corner)*u
    const occlusion=.36*bell((a+.55)/.18)*bell((y+1)/7)+.19*v**8+.14*u**8
    return [...cuffSurface(y,a,.65),1-.32*occlusion,1-.47*occlusion,1-.37*occlusion]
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
const freeRows=8
// Join the straight draft to the crown on a common tangent. Follow each
// meridian in physical height as its row spacing shortens under the arm.
function easeJoin(p){
  const N=armSegments
  for(let i=0;i<N;i++){
    const lo=(lowerRows-5)*N+i,hi=(lowerRows+6)*N+i
    const span=p.getY(hi)-p.getY(lo)
    for(const axis of [0,2]){
      const at=j=>p.getComponent(j,axis)
      const slope=j=>span*(at(j+N)-at(j-N))/(p.getY(j+N)-p.getY(j-N))
      const m=slope(lo),n=slope(hi)
      for(let j=lo+N;j<hi;j+=N){
        const t=(p.getY(j)-p.getY(lo))/span,q=1-t
        p.setComponent(j,axis,at(lo)*q*q*(1+2*t)+at(hi)*t*t*(1+2*q)+t*q*(q*m-t*n))
      }
    }
  }
}

// Radial gathers are measured on the unbent cloth, in mm. A fold has a
// deep valley, one narrow return and a broad, soft shoulder on its far side.
function drape(geo,sign){
  const {position:p,color:c}=geo.attributes
  easeJoin(p)
  for(let i=0;i<p.count-armSegments;i++){
    const row=Math.floor(i/armSegments),seam=lowerRows+capRows-row
    const a=tau*(i%armSegments)/armSegments,u=cos(a),v=sin(a)
    const y=row<=lowerRows?878+272*row/lowerRows:p.getY(i)*1000
    let offset=0,shade=0
    function fold(k,depth){
      const hollow=bell(k),ridge=bell((k-1.37)/1.18)
      offset+=depth*(.62*ridge+.21*bell((k+1.6)/1.3)-hollow)
      shade+=depth*(.052*hollow-.019*ridge)
    }
    // A fold may wander across the texture seam on the outer arm.
    const arc=angle=>Math.atan2(sin(a-angle),cos(a-angle))
    // A few pulls radiate out of the set-in seam. The longest is on
    // the inside, leaving the outer arm quiet for the embroidered badge.
    const cap=ramp(1082,1194,y)*ramp(1,9,seam)*ramp(-.65,-.22,u)
    fold(arc(1.61+.0046*(1300-y)+sign*.06)/.196,4.6*cap*bell((y-1240)/69))
    fold(arc(4.45-.0054*(1302-y)-sign*.045)/.18,4.2*cap*bell((y-1245)/74))
    fold(arc(.84-.004*(1280-y))/.15,2.9*cap*bell((y-1306)/43))
    fold(arc(5.58+.003*(1288-y))/.17,3.5*cap*bell((y-1301)/51))

    // A long outside fold runs down and away from the shoulder. Pull
    // it behind the badge so its front stays legible through a swing.
    const bias=arc(-.54-.0038*(1290-y)+sign*.065)
    fold(bias/.205,3.6*cap*bell((y-1212)/92))
    fold(arc(.26+.003*(1322-y))/.16,2.25*cap*ramp(1269,1303,y))
    fold(arc(.84-.0064*(1200-y)-sign*.11)/.20,3.0*cap*bell((y-1187)/62))

    // Draw the lower lip outward on either side of the point of tension.
    offset+=bell((y-918)/13)*(.9+.6*sin(3*a+sign*.21))
    const free=ramp(891,905,y)*ramp(0,5,seam)
    const d=free*offset*.00062
    p.setXYZ(i,p.getX(i)+sign*u*d,p.getY(i)+.24*ramp(1090,945,y)*(u+.4*v)*d,p.getZ(i)+v*d)
    const tint=.45*free*shade
    const dye=(value,scale)=>Math.min(1,Math.max(.18,value-scale*tint))
    c.setXYZ(i,dye(c.getX(i),.28),dye(c.getY(i),.43),dye(c.getZ(i),.34))
  }
}

// Return the draped sleeve to the caller before adding any cuffs.
// Claude's longer cut needs an additional fitting before the fine folds.
export function sleevePanel(ctx,sign,sculpt){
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
    const peak=bell((a-1.68-.41*q)/.135)+bell((a-4.53+.48*q)/.16)
    const shade=Math.max(0,.54*bell(q/.026)+.15*bell(q/.064)-.085*lip*crown
      +d*(.38*pull-.11*roll+.34*peak*bell((t-.49)/.33))
      +.36*ramp(.0,-.92,u)*t)
    const fade=t*t*(3-2*t)
    return [X+relief*u*(1-rise),Y+relief*rise,Z+relief*v,
      red+fade*(1-red)-.33*shade,green+fade*(1-green)-.47*shade,
      blue+fade*(1-blue)-.35*shade]
  })
  arm.finish(geo=>{
    drape(geo,sign)
    if(sculpt)sculpt(geo.attributes.position,armSegments,sign)
  })
}

export function sleeves(ctx){
  for(const sign of [1,-1]){
    sleevePanel(ctx,sign,sculptSleeve)
    cuffs(ctx,sign)
  }
}
