// Claude's cropped waistcoat. All drafting dimensions are in millimetres.
// Use the same set-in shoulder and skin weights as the shirt sleeves.
import {armhole, sleeveSegments, tailoring} from '../../geminichan/model/blouse.mjs'
import * as T from 'three'

const {sin,cos,sqrt,exp,abs,PI}=Math
const turn=2*PI
const clamp=x=>Math.max(0,Math.min(1,x))
const mix=(a,b,t)=>a+(b-a)*t
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const bell=(x,w)=>exp(-x*x/(w*w))
const col=x=>x?.isColor?x.clone():new T.Color(x)
const blend=(a,b,t)=>col(a).lerp(col(b),clamp(t))
const vector=p=>new T.Vector3(p[0],p[1],p[2])

function loft(rows,y){
  let i=0
  while(i<rows.length-2&&rows[i+1][0]<y)i++
  const a=rows[Math.max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[Math.min(rows.length-1,i+2)]
  const span=c[0]-b[0], t=clamp((y-b[0])/span)
  return b.slice(1).map((_,k)=>{
    k++
    const low=(c[k]-a[k])*span/(c[0]-a[0])
    const high=(d[k]-b[k])*span/(d[0]-b[0])
    return mix(b[k],c[k],t*t*(3-2*t))+t*(1-t)*((1-t)*low-t*high)
  })
}

// Build one indexed batch per material. Each patch can have its own grain,
// seam boundaries and tint, without making every stitch a separate draw.
class Cloth {
  p=[]; c=[]; f=[]
  vertex([x,y,z,color]){
    this.p.push(x/1000,y/1000,z/1000)
    const rgb=col(color)
    this.c.push(rgb.r,rgb.g,rgb.b)
    return this.p.length/3-1
  }
  patch(nx,ny,sample,flip=false,loop=false){
    const width=nx+Number(!loop), k=this.p.length/3
    for(let j=0;j<=ny;j++)for(let i=0;i<width;i++)this.vertex(sample(i/nx,j/ny))
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const a=k+j*width+i,b=k+j*width+(i+1)%width,d=a+width,c=b+width
      if(flip)this.f.push(a,d,b,b,d,c)
      else this.f.push(a,b,d,b,c,d)
    }
  }
  cord(samples,radius,color,sides=5){
    const path=new T.CatmullRomCurve3(samples.map(vector))
    const tube=new T.TubeGeometry(path,samples.length-1,radius,sides,false)
    const p=tube.attributes.position,k=this.p.length/3
    for(let i=0;i<p.count;i++)this.vertex([p.getX(i),p.getY(i),p.getZ(i),color])
    for(const i of tube.index.array)this.f.push(i+k)
    tube.dispose()
  }
  oval([x,y,z],w,h,d,c,cols=16){
    this.patch(cols,8,(u,v)=>{
      const a=u*turn,b=(v-.5)*3.139
      return [x+w*sin(a)*cos(b),y+h*sin(b),z+d*cos(a)*cos(b),c]
    },false,true)
  }
  submit(ctx,name,weights,extras,roughness=.79,metalness=0){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    g.setIndex(this.f)
    g.computeVertexNormals()
    ctx.add(name,g,0xffffff,weights,{roughness,metalness,extras})
  }
}
const line=(count,fn)=>Array.from({length:count+1},(_,i)=>fn(i/count))

// Draft the neck to the jaw. Keep the yoke and neck pivot in place,
// bringing the turned edge and the clasp up to the base of the throat.
function neckline(ctx){
  const skin=new Cloth(),band=new Cloth(),corners=new Cloth(),thread=new Cloth()
  const neckShape=[[1333,43,-30,40],[1363,34.5,-29,35],[1388,30.2,-25,32],
    [1407,28.8,-24,32],[1423,30.5,-24,35],[1450,34,-26,43],[1475,34,-24,44]]
  skin.patch(60,24,(u,v)=>{
    const a=turn*u,y=mix(1333,1475,v),[w,b,f]=loft(neckShape,y)
    const jawShade=.13+.67*smooth(1378,1415,y)+.12*(1-cos(a))
    return [w*sin(a),y,mix(b,f,(cos(a)+1)*.5),blend(0xffdbd2,0xd38d85,jawShade)]
  },false,true)
  skin.submit(ctx,'Neck skin • nape and throat',(x,y)=>{
    const h=smooth(1.404,1.459,y),c=1-smooth(1.343,1.387,y)
    return {Chest:c,Neck:1-h-c,Head:h}
  },{kind:'skin',piece:'neck'},.72)

  const stand=(u,v)=>{
    const a=u*turn,c=cos(a),forward=clamp(1-abs(sin(a))/.92)*smooth(0,.36,c)
    const bottom=1357-12*forward,top=1395-29*forward+2*forward*(1-forward)
    return [(mix(57,35.7,v)+1.1*sin(v*PI))*sin(a),
      mix(bottom,top,v),4+mix(49,33,v)*c+(16-2*v)*forward,blend(0xfff1df,0xd6bab0,.26+.38*(1-v))]
  }
  band.patch(76,8,stand,false,true)
  band.patch(76,3,(u,v)=>{
    const p=stand(u,1),a=u*turn
    return [mix(p[0],27*sin(a),v),p[1]-5*v,mix(p[2],2+25*cos(a),v),0xceabb6]
  },false,true)
  band.cord(line(77,t=>stand(t,1)),.85,0xb79b8f)
  band.cord(line(77,t=>stand(t,0)),.75,0xbaa1b0)
  // Turned collar band at the back, ending in two pointed, folded leaves.
  const roll=(s,u,v)=>{
    const p=stand((s>0?u:1-u),1)
    const a=u*turn
    return [p[0]+s*(2+19*v)*sin(a),p[1]-37*v,p[2]+(2+19*v)*cos(a),
      blend(0xfff5e8,0xd5ada1,.46*(1-v)+.11*cos(a)+.12*bell(v-.97,.07))]
  }
  for(const s of [-1,1]){
    const wrap=(u,v)=>roll(s,.19+.31*u,v)
    band.patch(30,7,wrap,s>0)
    band.cord(line(28,t=>wrap(t,1)),.78,0xbfaebb)
    const leaf=(u,v)=>{
      const A=roll(s,.19*u,0),B=roll(s,.19,1)
      const x=mix(A[0],mix(s*38.5,B[0],u),v)
      const y=mix(A[1],mix(1328,B[1],u),v)
      const endZ=mix(88,B[2],u)
      const z=Math.max(mix(A[2],endZ,v)+sin(PI*v)*4.4+sin(PI*u)*8,
        onBlouse(x,y,1,2.3)[2]-20*smooth(1350,1370,y))
      // Soft chin shadow, a narrow return inside the rolled edge and a
      // warmer shadow touching the petals of the central brooch.
      const edge=.24*bell(u,.05)+.17*bell(v-.96,.052)
      const brooch=bell(x,24)*bell(y-1338,22)
      const fall=.38*bell(u-.96,.15)+.50*(1-v)**2+.78*brooch
      return [x,y,z,blend(0xfff7e9,0xbd8b7b,edge+fall)]
    }
    corners.patch(21,14,leaf,s>0)
    for(const edge of [t=>leaf(t,1),t=>leaf(0,t),t=>leaf(t,0)])
      corners.cord(line(22,edge),.72,0xac8c7a)
    corners.cord(line(20,t=>leaf(t,.94)),.32,0xe5c8ac)

    // Satin stitch on the turned leaf. Trace the sprig in the collar's
    // own chart so the two halves follow its different surface slopes.
    const needle=(u,v,h=.82)=>{
      const [x,y,z]=leaf(u,v)
      return [x+.42*s,y,z+h]
    }
    const stalk=t=>[.29+.105*t-.063*t*t,.81-.285*t]
    thread.cord(line(12,t=>needle(...stalk(t))),.38,0xb78852)
    for(const [start,du,dv] of [[.13,-.133,-.069],[.29,.133,-.041],
                                 [.49,-.117,-.076],[.62,.113,-.055],[.81,-.016,-.12]]){
      const [a,b]=stalk(start)
      thread.patch(4,8,(u,t)=>{
        const r=(u-.5)*(.05+.95*sin(PI*t))
        const pt=needle(a+t*du-.69*dv*r,b+t*dv+.36*du*r,.9+.28*sin(PI*u))
        return [...pt,blend(0xad7d49,0xffdf9d,.25+.7*sin(PI*u))]
      },s<0)
    }
  }
  band.submit(ctx,'Blouse • turned collar band','Chest',{piece:'blouse'})
  corners.submit(ctx,'Blouse • collar leaves','Chest',{piece:'blouse'})
  thread.submit(ctx,'Blouse • embroidered collar sprigs','Chest',{piece:'blouse'},.52)
}


// Height, half width, rearward depth, forward depth and the edge of the
// opening. The cut-away front exposes a separate buttoned waist section.
const shape=[
  [1040,129,-94,109,60],[1053,122,-91,105,56],[1081,108,-84,88,49],
  [1110,96,-78,81,43],[1138,93,-77,82,41],[1174,101,-80,90,45],
  [1214,114,-82,102,53],[1250,121,-80,106,59],[1285,128,-73,96,58],
  [1325,136,-63,74,54],[1341,137,-52,60,52],[1350,128,-43,52,50],
  [1356,114,-38,46,48],[1363,77,-34,40,44],[1367,48,-32,37,38],[1369,35,-30,35,30]
]
const wool=0x483e40,ink=0x241a22,lit=0x645157,brass=0xe6ba73,glint=0xffedb0
const braid=0xffd998
const gap=y=>loft(shape,y)[3]
const lapel=[[1154,1],[1226,30],[1272,43],[1309,45],[1322,15],[1333,45],[1354,25],[1365,5]]
// Distance to the outside lip of the folded lapel. Keep the corners sharp
// at the notch, where a smoothed loft would overshoot the gold braid.
function facingWidth(y){
  for(let k=1;k<lapel.length;k++){
    const [ya,a]=lapel[k-1],[yb,b]=lapel[k]
    if(y>=ya&&y<=yb)return mix(a,b,(y-ya)/(yb-ya))
  }
  return 0
}
// One compact spot under each raised fastener. The longer, displaced
// lobe is on the cloth just below it, where less light can reach.
function stud(dx,dy,r){
  return bell(dx,r)*(.73*bell(dy+1,r)+.44*bell(dy+r*.71,r*.8))
}
function fastenings(x,y,r){
  return stud(x,y-1114,r)+stud(x,y-1150,r)
}
// Shape the outer quarters around a fixed armhole, keeping the centre
// placket depth, underarm edge, back balance and waist block unchanged.
const fullness=y=>bell(y-1243,42)*smooth(1165,1211,y)*smooth(1313,1271,y)
function depth(x,y,face){
  const [r,b,f,g]=loft(shape,y),w=abs(x)
  const angle=sqrt(Math.max(0,1-(x/r)**2))
  const dart=bell(w-(g+25),3.7)*bell(y-1162,98)
  const tension=(1.9*bell(y-1142+.42*(w-52),6)-1.15*bell(y-1134+.42*(w-52),5))*smooth(41,70,w)
  const bow=face>0?9*fullness(y)*bell(w-88,28)*smooth(32,76,w):0
  return bow+(b+f)/2+face*((f-b)/2-1.13*dart-tension)*angle
}
function onBlouse(x,y,face=1,h=0){
  return [x,y,depth(x,y,face)+face*h]
}
const front=(x,y,h=0)=>onBlouse(x,y,1,h)
const neckY=(x,y)=>y-13*smooth(1331,1369,y)*smooth(.52,1,sqrt(Math.max(0,1-(x/loft(shape,y)[0])**2)))
function base(x,y,face){
  const w=abs(x),d=w-gap(y)
  const pull=y-1142+.42*(w-52),seam=bell(y-1162,92)
  const across=smooth(42,80,w)*smooth(107,90,w)
  const tuck=bell(pull,6)*smooth(41,70,w)
  const crease=bell(d-25,3.8)*seam
  // The lengthwise dart and the shallow bias fold beside the buttons
  // both turn a little light towards the middle of the panel.
  const bias=y-1167-.95*(w-63)-4*Math.sign(x)
  const crest=.22*bell(d-19,5)*seam+.27*bell(pull-9,5)*across
    +.32*bell(bias-13,10)*across
  const body=.54*bell(y-1243,35)*bell(w-89,34)+.19*bell(y-1094,41)*bell(w-72,15)
  const dark=.62*crease+.42*tuck+.29*bell(y-1341,22)+.34*bell(bias,8)*across
    +.40*bell(y-1193,21)*smooth(72,101,w)
  const baseTone=blend(blend(wool,lit,body+crest),ink,dark)
  let shadow=0
  if(face>0){
    const lip=d-facingWidth(y)
    const welt=y-1086-(w-67)*12/32
    shadow=.54*bell(lip-1,5)+.20*bell(lip-4,12)
      +.81*stud(d-10.5,y-1150,6.1)
      +.78*bell(welt,6)*smooth(61,69,w)*smooth(102,96,w)
  }else{
    shadow=.44*bell(w,6)+.39*bell(y-1304,59)*bell(w,65)
  }
  return [x,face>0?neckY(x,y):y,depth(x,y,face),blend(baseTone,0x190f18,shadow)]
}
const half=sleeveSegments/2
const levels=[...line(44,t=>mix(1049,1214,t)).slice(0,-1),
  ...line(half,t=>armhole(half-Math.round(t*half),1)[1]),...line(12,t=>mix(1356,1369,t)).slice(1)]
// A front and a back share their side seams except at the two sleeve
// openings. Snap each boundary to the matching sleeve vertex, including
// the shaped underarm, before rolling the seam over to the facing.
function shell(w,trim){
  for(const side of [-1,1])for(const f of [-1,1]){
    const panel=(u,v)=>{
      const j=Math.round(v*(levels.length-1)),raw=levels[j],k=j-44
      const rise=f===1?22*u:22*(.5+.5*u)+24*bell(u,.095)
      const y=raw+rise*(1-smooth(1049,1106,raw))
      const [r,b,z,g]=loft(shape,y)
      const inner=f>0?g:0
      const seam=k>=0&&k<=half?armhole(half-f*k,side):null
      const limit=seam?Math.asin(Math.min(1,abs(seam[0])/r)):PI/2
      const angle=mix(Math.asin(inner/r),limit,u)
      const x=side*r*sin(angle),p=base(x,y,f)
      if(seam){
        const edge=base(side*r*sin(limit),y,f)
        for(let i=0;i<3;i++)p[i]+=smooth(.6,1,u)*(seam[i]-edge[i])
        p[3]=blend(p[3],ink,.65*smooth(.84,1,u))
      }
      if(f>0){
        // Roll the side panel back under the sleeve. The outside turn
        // belongs to the waistcoat, the final row is the sewn edge.
        const roll=smooth(1174,1213,y)*smooth(1308,1250,y)
        const breadth=104+16*smooth(1184,1281,y)+8*bell(y-1237,41)-400*(u-.694)**2
        const reach=55+18*bell(y-1248,29)-101*(u-.70)
        const ease=8*bell(y-1216,17)*smooth(.68,.84,u)*smooth(1,.84,u)
        p[0]=mix(p[0],side*breadth,roll*smooth(.39,.57,u)*smooth(.86,.735,u))-side*ease
        p[2]=mix(p[2],reach,roll*smooth(1260,1233,y)*smooth(.365,.56,u)*smooth(.91,.72,u))
      }
      p[3]=blend(p[3],0x1c131a,.66*bell(y-1049-rise,4))
      return p
    }
    w.patch(f===1?30:44,levels.length-1,panel,side*f<0)
    trim.cord(line(36,u=>panel(u,0)),2.28,braid,10)
    w.cord(line(36,u=>panel(u,.013)),.62,ink)
    if(f===1){
      trim.cord(levels.map((_,j)=>panel(0,j/(levels.length-1))),2.12,braid,10)
      w.patch(3,levels.length-1,(u,v)=>{
        const p=panel(0,v)
        return [p[0],p[1],p[2]-10*u,ink]
      },side<0)
    }
  }
  for(const s of [-1,1]){
    w.cord(line(sleeveSegments,t=>armhole(Math.round(sleeveSegments*t)%sleeveSegments,s)),1.19,ink)
    for(const face of [-1,1]){
      const seam=t=>{const y=mix(1059,1215,t)
        return onBlouse(s*(gap(y)+25),y,face,.4)}
      w.cord(line(44,seam),.67,ink)
    }
  }
  w.cord(line(60,t=>onBlouse(0,1083+t*277,-1,.35)),.65,ink)
}

// The ivory bib tucks into a structured double-breasted insert. Long
// pleats come off the collar, smaller bias folds gather above the facing.
const bib=(x,y)=>{
  const w=abs(x),d=y-1170
  const folds=bell(w-18-.12*d,4)*.79+bell(w-38-.08*d,3.7)*.75+
    bell(d-15-.38*w,4.5)+.55*bell(d-47+.43*w,5)
  const h=folds*smooth(5,17,w)
  const fall=bell(y-1204-.41*w,14)*smooth(51,33,w)
  const fold=.38*bell(w-8.5,2)+.33*bell(w-gap(y),7)
  const collar=.47*bell(y-1317,16)*bell(w-42,19)
  const contact=.81*stud(x,y-1187,6.4)+.59*fall+collar
  const shadow=.26*h+.38*bell(y-1170,11)+.47*bell(w-gap(y),10)+.52*bell(y-1287,57)*bell(x,47)
  const cotton=blend(0xfff5e7,0xc9a38e,shadow)
  return [x,neckY(x,y),depth(x,y,1)-3.6-3.1*h,blend(cotton,0x9a6c67,.72*(contact+fold))]
}
function underlay(shirt,w,trim){
  shirt.patch(52,62,(u,v)=>{
    const y=mix(1152,1369,v)
    return bib((2*u-1)*(gap(y)+4),y)
  })
  for(const s of [-1,1]){
    shirt.cord(line(48,t=>{
      const p=bib(8.8*s,1168+t*163)
      p[2]+=.5
      return p
    }),.67,0xb79887)
  }
  for(const y of [1187,1241,1296]){
    const z=bib(0,y)[2]
    trim.oval([0,y,z+1],5,5,2.6,brass)
    shirt.oval([0,y,z+2],3.8,3.8,2.2,0xfff3d8)
  }
  const insert=(u,v)=>{
    const x=(2*u-1)*54,y=mix(1091,1174-10*bell(x,18),v)
    const p=front(x,y,-3.5)
    const a=abs(x),seam=.51*bell(x,2.3)+.37*bell(y-1116-.25*x,4)
    const hole=.54*fastenings(a-8,y,4)
    const shade=.69*bell(a-gap(y),8)+.37*bell(y-1091,3)
      +.81*fastenings(a-18.3,y,9.8)+.83*stud(x-26,y-1098,6)
    const press=.18*bell(a-18,18)*bell(y-1133,7)+.27*bell(y-1164,5)
    const cloth=blend(blend(wool,lit,press),ink,seam+hole)
    return [...p,blend(cloth,0x190f18,shade)]
  }
  w.patch(36,22,insert)
  w.cord(line(30,t=>insert(t,1)),1.18,ink)
  w.cord(line(30,t=>insert(t,0)),1.18,ink)
  w.cord(line(24,t=>insert(.5,t)),.67,ink)
  for(const s of [-1,1])for(const y of [1114,1150]){
    const x=s*18.3
    button(trim,x,y,-3.1,7.7)
    if(y===1150)button(trim,s*(gap(y)+10.5),y,.4,4.65)
    w.cord(line(10,t=>front(s*mix(4,18,t),y,-2.6)),1.1,ink)
    w.cord(line(10,t=>front(s*mix(4,18,t),y+1.5,-2.6)),.42,lit)
  }
}
function button(pool,x,y,h,r){
  const high=(dx,dy,z)=>front(x+dx,y+dy,h+z)
  pool.patch(24,8,(u,v)=>{
    const angle=turn*u,rad=r*(1-.997*v*v)
    const h=2.2+1.9*v-.9*bell(v-.49,.16)
    const c=blend(0xaf6a37,glint,.49+.37*cos(angle+.5)-.27*bell(v-.5,.14))
    return [...high(rad*sin(angle),rad*cos(angle),h),c]
  },true,true)
  pool.oval(high(0,0,.9),r*1.03,r*1.03,1.8,0x734333)
  pool.oval(high(-r*.30,r*.39,3.57),.21*r,.16*r,.74,glint,10)
}


// Notched satin revers. The fold and outer lip roll several millimetres
// clear of the waistcoat, sharing the same weights underneath.
function trimwork(w,trim){
  const roll=(x,y)=>3.1*bell(x-gap(y)-13,23)+3.9+12*fullness(y)*smooth(74,105,x)
  for(const s of [-1,1]){
    const at=(x,y,d)=>front(s*x,y,d)
    for(let i=1;i<lapel.length;i++){
      const [y0,d0]=lapel[i-1],[y1,d1]=lapel[i]
      const band=(u,v)=>{
        const y=mix(y0,y1,v),x=gap(y)+u*mix(d0,d1,v)
        const p=at(x,y,roll(x,y))
        const rib=.27+.22*bell(y-1260,33)+.14*bell(u-.66,.28)
        const pin=s===1?.64*bell(x-82-.51*(y-1278),7)*bell(y-1276,17):0
        const dark=.38*bell(u-.99,.092)+.33*bell(u,.12)
          +.56*bell(y-1315-.41*(x-88),6)+pin
        const satin=blend(0x473c42,0x6c5b5b,rib)
        return [...p,blend(satin,0x21141b,dark)]
      }
      const n=Math.ceil((y1-y0)/3)
      w.patch(15,n,band,s<0)
      trim.cord(line(n+4,t=>band(1,t)),2.26,braid,10)
      w.cord(line(n+4,t=>band(.02,t)),.68,ink)
      w.patch(2,n,(u,v)=>{
        const p=band(0,v)
        return [p[0],p[1],p[2]-u*8,ink]
      },s>0)
      w.patch(2,n,(u,v)=>{
        const p=band(1,v)
        return [p[0],p[1],p[2]-u*11,ink]
      },s<0)
    }
    // Tiny gilt flourishes in the notch corners. Seat them on the
    // same rolled facing as the feather so the stitches follow the fold.
    const stitch=(x,y)=>at(x,y,roll(x,y)+.7)
    for(const [x,y,dy] of [[97,1309,-1],[90,1335,1]]){
      if(s>0&&dy<0)continue // the gilt feather occupies this corner
      trim.cord(line(10,t=>stitch(x-7*t,y+dy*(.7+5*t*t))),.47,brass)
      trim.cord(line(7,t=>stitch(x-2.3*t,y+dy*6*t)),.42,brass)
      trim.oval(stitch(x-4.2,y+dy*5),.87,1.1,.66,glint,8)
    }
    const flap=(u,v)=>{
      const x=mix(67,99,u),y=1086+12*u+15*v
      const face=.39+.25*bell(v-.68,.25)-.18*bell(v,.17)-.10*abs(2*u-1)
      return [...at(x,y,2.6+1.2*sin(v*PI)),blend(ink,lit,face)]
    }
    w.patch(18,5,flap,s<0)
    trim.cord(line(16,t=>flap(t,0)),1.04,brass)
    for(const fn of [t=>flap(t,1),t=>flap(0,t),t=>flap(1,t)])w.cord(line(17,fn),1.08,ink)
    // Small ornamental corner stitches.
    trim.cord(line(15,t=>at(61+8*t,1058+6*(1-t)**3,1)),.61,brass)
    trim.oval(at(64,1062,1.25),.91,1.24,.74,glint,8)
  }
  // A gold quill, embossed into the left lapel.
  const vane=(u,v)=>{
    const width=(.02+sin(PI*v)**.72)*(1-.45*bell((v*6)%1-.45,.12))
    const x=75+16*v+(2*u-1)*6.1*width
    const y=1264+29*v-(2*u-1)*3.5*width
    return [...front(x,y,roll(x,y)+1.3),blend(0x925538,glint,u<.5?.52:.88)]
  }
  trim.patch(6,45,vane)
  trim.cord(line(18,t=>vane(.5,t)),.82,0x9e6734)
  for(let i=0;i<4;i++)for(const s of [-1,1])
    trim.cord(line(7,t=>vane(.5+s*.5*t,.16+.16*i+.085*t)),.34,0x855336)
  trim.cord(line(20,t=>{
    const x=72+4*t+2.6*sin(t*PI*2),y=1264-5.6*sin(t*PI)
    return front(x,y,roll(x,y)+1.75)
  }),.73,brass)
  for(const [x,y,r] of [[70,1281,1.42],[75,1287,1],[73,1275,1],[85,1267,1.41]])
    trim.oval(front(x,y,roll(x,y)+.58),r,r,r,glint,8)
}
function watch(trim){
  // Alternate the planes of neighbouring links. The chain rolls over the
  // projecting edge of the vest before disappearing into the pocket welt.
  const path=t=>new T.Vector3(32+48*t,1076-55*sin(t*PI)+18*t,
    89-29*t+36*sin(t*PI)+23*bell(t-.83,.14)*smooth(1,.89,t))
  const pin=path(0)
  trim.oval(pin.toArray(),5.1,5.1,3.8,0x8b522e)
  trim.oval(pin.add(new T.Vector3(0,0,2.8)).toArray(),4,4,2.15,brass,12)
  const strand=new T.CatmullRomCurve3(line(32,path))
  for(let i=0;i<=42;i++){
    const t=i/42,p=strand.getPointAt(t),a=strand.getTangentAt(t)
    const b=new T.Vector3(-a.y,a.x,0).normalize().applyAxisAngle(a,i%2?.93:-.48)
    const points=line(11,u=>p.clone().addScaledVector(a,2.9*cos(turn*u)).addScaledVector(b,1.71*sin(turn*u)).toArray())
    trim.cord(points,.69,i%2?brass:glint,5)
  }
}

function cravat(ctx){
  const silk=new Cloth(),metal=new Cloth(),petals=new Cloth()
  const wine=0x85384b,shade=0x36101e
  // Two handkerchief layers, with a scalloped return under the front pleats.
  for(const outer of [false,true]){
    const tie=(u,v)=>{
      const w=u*2-1,width=mix(11,outer?49:43,v)
      const x=w*width-3*v
      const edge=(outer?1231:1213)+abs(w-.08)*9+4.2*sin(w*PI*2)
      const y=mix(1353,edge,v)
      const rib=cos((w+.071*v)*PI*3.5+(outer?0:2.7))
      const fold=6.4*rib*(.36+.64*v)-.75*w
      const z=depth(x,y,1)+8+fold+(outer?15:0)+4*bell(v-.94,.14)
      const hem=.43*bell(v-.988,.039)+.27*abs(w)**8
      const shadow=outer?.67*bell(y-1336,21)*bell(x,27):.58*smooth(.93,.71,v)
      const shadeMix=.36*(1-rib)+.13*abs(w)+hem+shadow
      const band=bell(v-.7-.12*w,.16)*(.55+.45*rib)
      const dyestuff=blend(wine,0xbc626d,.21*bell(w-.21,.24)+.34*band)
      return [x,y,z,blend(dyestuff,shade,shadeMix)]
    }
    silk.patch(44,32,tie,true)
    silk.patch(44,8,(u,v)=>{
      const p=tie(u,1)
      return [p[0],p[1]-2*sin(v*PI),p[2]-v*9,shade]
    },true)
    metal.cord(line(68,t=>tie(t,.983)),.94,brass)
    if(outer)for(const u of [.20,.49,.78]){
      metal.cord(line(5,t=>tie(u,.978-t*.037)),.51,brass)
      const p=tie(u,.94)
      metal.oval([p[0],p[1],p[2]+.54],.92,.89,.6,glint,8)
    }
    for(const s of [0,1]){
      metal.cord(line(40,t=>tie(s,t)),.66,brass)
      silk.patch(3,30,(u,v)=>{
        const p=tie(s,v)
        return [p[0],p[1],p[2]-u*(outer?16:10),shade]
      },s===1)
    }
  }
  // Sculpted brooch with five ivory petals, pointed leaves and a pearl.
  const origin=new T.Vector3(0,1341,97)
  silk.oval([0,1343,77],21,18,20,shade)
  silk.oval([0,1330,89],17,14,16,shade)
  const rim=metal.p.length
  metal.oval([0,1341,98],16,16,6,0x9c6236)
  for(let i=rim;i<metal.p.length;i+=3)metal.p[i+2]-=.50*(metal.p[i+1]-1.341)
  for(let i=0;i<15;i++){
    const iris=i<5,angle=turn*(iris?i/5:(i-5)/10+.05)
    const tab=(u,v)=>{
      const t=2*u-1
      const radius=iris?mix(3,16,v):mix(11,i%2?22:24,v)
      const w=(iris?5.6:4.9)*(.03+sin(PI*v)**(iris?.5:.78))
      const x=radius*sin(angle)+t*w*cos(angle),y=radius*cos(angle)-t*w*sin(angle)
      const z=(iris?6:0)+1.4*abs(t)+2*sin(v*PI)+y*-.50
      const c=iris?blend(0xfff8ed,0xb97443,.64*(1-v)**2+.32*abs(t)**3):
        blend(0x95542e,glint,.45+.48*v-.42*abs(t))
      return [x+origin.x,y+origin.y,z+origin.z,c]
    }
    const pool=iris?petals:metal
    pool.patch(8,10,tab)
    if(!iris)metal.cord(line(8,t=>tab(.5,t)),.49,0xa5743c)
    else for(const s of [0,1])metal.cord(line(9,t=>tab(s,t)),.35,0xaa7134)
  }
  metal.oval([0,1341,106],6.6,6.6,5.6,brass)
  petals.oval([0,1341,109],4.35,4.35,3.15,0xffefd2)
  petals.oval([-1.2,1342.8,111.4],1.15,1.15,.61,0xffffff,10)
  silk.submit(ctx,'Cravat • folded wine silk','Chest',{piece:'cravat'},.4)
  metal.submit(ctx,'Cravat • gilt leaves and braid','Chest',{piece:'cravat'},.32,.42)
  petals.submit(ctx,'Cravat • ivory flower and pearl','Chest',{piece:'cravat'},.31,.14)
}

export function vest(ctx){
  const coat=new Cloth(),shirt=new Cloth(),gold=new Cloth(),chain=new Cloth()
  shell(coat,gold)
  underlay(shirt,coat,gold)
  trimwork(coat,gold)
  watch(chain)
  coat.submit(ctx,'Vest • twill, satin lapels and welts',tailoring,{piece:'vest'},.68)
  shirt.submit(ctx,'Blouse • pleated ivory bib',tailoring,{piece:'blouse'})
  gold.submit(ctx,'Vest • brass buttons, braid and quill',tailoring,{piece:'vest'},.33,.45)
  chain.submit(ctx,'Vest • watch chain','Hips',{piece:'vest'},.28,.55)
  neckline(ctx)
  cravat(ctx)
}
