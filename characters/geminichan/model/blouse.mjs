// Gemini's tucked blouse, grosgrain braces and neck ribbon. Drafting and
// pattern coordinates are in mm. All the panels use the same moving surface.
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
const point=(x,y,z,c)=>[x,y,z,c]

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

// All closures and stitchwork follow the same weights as the cloth beneath.
export function tailoring(x,y){
  const hips=1-smooth(1.133,1.196,y),chest=smooth(1.182,1.265,y)
  const shoulder=.42*smooth(1.242,1.337,y)*smooth(.065,.14,abs(x))
  const side=x<0?'Right':'Left'
  // A short section of the side panel follows the underarm. The movement
  // dies out before the braces, the yoke and the waistband.
  const ease=.45*smooth(.083,.114,abs(x))*smooth(1.144,1.209,y)*(1-smooth(1.21,1.242,y))
  const body=(1-hips)*(1-ease)
  return {Hips:hips,Spine:body*(1-chest),Chest:body*chest*(1-shoulder),
    [side+'Shoulder']:body*chest*shoulder,[side+'Armhole']:(1-hips)*ease}
}

// Draft the panels at the final waist height. The cotton hangs off the
// yoke, eases out around the ribs and rolls into a narrow tucked edge.
// Heights, half breadth, back and front are in millimetres.
const sections=[
 [1095,78,-59,58],[1116,85,-67,67],[1122,89,-70,71],
 [1132,100,-78,81],[1146,104,-80,86],[1175,104,-81,89],
 [1208,113,-82,97],[1243,120,-80,104],[1270,126,-76,102],
 [1302,132,-69,90],[1325,136,-63,74],[1341,137,-52,60],
 [1350,128,-43,52],[1357,110,-38,45],[1363,77,-34,40],
 [1367,48,-32,37],[1369,35,-30,35]
]
const bottomX=54,topX=77,claspX=63.5,crownX=73.5,web=11.7
// A straight run from the shoulder with most of the turn into the
// brass clip concentrated in the bottom third of the webbing.
const frontStrap=y=>mix(claspX,78,smooth(1120,1260,y))-(78-crownX)*smooth(1260,1332,y)
// Raise the shirt against the inside edge of the shoulder tape.
// The roll eases out before reaching either the neck or the sleeve seam.
const shoulderRoll=(x,y)=>4.6*smooth(1332,1361,y)*smooth(31,59,abs(x))*smooth(100,54,abs(x))
// Turn continuously onto the yoke at the top and into the straight clasp
// below. Keep the diagonal taut between these two short bends.
function backStrap(y){
  const d=clamp((y-1132)/200)*200
  const run=d<20?d*d/40:d>164?172-(200-d)**2/72:d-10
  return mix(-bottomX,topX,run/172)
}
const crossing=1142+172*bottomX/(bottomX+topX)
function cloth(a,y){
  const [r,back,front]=loft(sections,y)
  const side=sin(a),face=cos(a),x=r*side,w=abs(x),d=y-1120
  const frontHalf=smooth(-.05,.08,face)
  // Keep the common sleeve block and its sewn edge fixed. Localise the
  // extra fullness to the front panel and the last 80 mm above the waist.
  const inset=smooth(.53,.74,face)
  const lower=1-smooth(1179,1213,y)
  const apron=mix(inset,frontHalf,lower)
  const base=mix(bottomX,topX,smooth(1134,1332,y))
  const underStrap=abs(w-mix(abs(backStrap(y)),mix(base,frontStrap(y),apron),frontHalf))
  const seated=smooth(1119,1134,y)
  const gather=seated*bell(d-20,32)
  // Broad, asymmetric cloth tension with one return beside each deep fold.
  // Keep the fabric beneath the stiff straps and the centre placket quiet.
  const free=smooth(7,26,w)*smooth(9,24,underStrap)
  const u=w-(29+.36*d+side*7)
  const v=w-(67+.25*d+side*3)
  const flutes=(2.6*bell(u+9,9)-3.1*bell(u,7)+1.8*bell(v+8,8)-2.4*bell(v,6))
  const diagonal=d-(54+.79*(w-33)+side*15)
  const bias=bell(w-47,43)*seated
  const pull=bias*(2.6*bell(diagonal-16,16)-3.6*bell(diagonal,8))
  const pleat=d-18-.28*(w-48)-4*side
  const lip=bell(w-37,22)*seated*(2.4*bell(pleat+7,7)-2.6*bell(pleat,5))
  const dart=w-84-.30*(y-1210)+side*3
  const tuck=bell(dart,6.7)*bell(y-1191,48)
  const pit=bell(w-94+.23*(y-1252),9)*bell(y-1260,47)
  const fold=bell(d-27-.43*(w-74)+8*side,6)*smooth(51,92,w)
  const plait=(1-frontHalf)*bell(w-14+.13*(y-1292),6)*bell(y-1248,56)
  const roll=gather*(1.4*sin(11*a+.023*d)+1.75*sin(6*a-.015*d))
  const flutter=free*(flutes*seated*bell(d-30,58)+pull)
  // The fabric tents away from the tucked edge, held by a short return
  // across the hem. One oblique ridge runs up from each clip.
  const hem=d-11-4*sin(.086*x+.3)
  const returnFold=seated*(2.4*bell(hem-7,7)-2.9*bell(hem,4.7))
  const seam=w+.52*(d-64)-29+14*side
  const draw=free*bell(d-58,41)*seated
  const ridge=draw*(2.6*bell(seam-6,8)-1.8*bell(seam+4,7))
  const sideCut=lower*seated*(1.0*bell(d-19,14)-1.35*bell(d-67,37))*side**4
  const radial=roll+flutter+lip-2.8*pit-2.4*plait-2.1*tuck-2.7*fold+sideCut
    +apron*(returnFold+ridge-.85*flutter-.54*lip)
    -lower*smooth(.84,.98,abs(side))*.38*roll
  const drape=apron*seated*(6.2*bell(d-102,54)-2.1*bell(d-32,28)+
    2.1*bell(w-68,34)*bell(d-112,56))
  const z=(front+back)*.5+((front-back)*.5+radial)*face+drape
  const bowShadow=frontHalf*bell(y-1290+.23*w,43)*smooth(66,42,w)
  // Occlusion is drafted against the same patterns as the straps,
  // ribbon tails, centre placket and back yoke. Sharpen the inner edge
  // and let the facing roll back into the full light beside it.
  const band=underStrap-mix(16,mix(12.8,web,apron),frontHalf)
  const contact=.29*bell(band-.6,4.8)-.11*bell(band-7.5,3.6)
  const tails=smooth(49,39,w)*smooth(1227,1246,y-.31*w)*smooth(1329,1295,y)
  const frontDetail=.29*tails+.31*bell(w-11.9,3.1)*smooth(1120,1135,y)*smooth(1335,1275,y)
  const yoke=y-1294-8*bell(a-PI,.554)
  const backDetail=(.30*bell(yoke+2.8,3.4)-.11*bell(yoke-3.2,3))*smooth(1,.7,abs(a-PI))
  const pleatPaint=free*seated*(.28*bell(diagonal+2,5.6)*bell(w-47,43)
    +.23*bell(pleat,3)*bell(w-37,22)-.13*bell(pleat+8,5))
  // A broad soft shadow below the high fold, with a narrow strip of
  // reflected light on the diagonal return to the placket.
  const pool=bell(d-64+.19*w,54)*smooth(108,94,d+.12*w)*smooth(16,34,d)
  const crease=bell(seam+5,5)*draw
  const press=bell(seam-5,4.6)*bell(d-61,37)
  // Leave the diagonal turns of the front panels to the local fold map.
  const highTuck=.28*pool-.25*press+.14*crease+.32*bell(hem,3.9)*seated-.70*pleatPaint
  const shadow=contact+mix(backDetail,frontDetail,frontHalf)+highTuck*apron+pleatPaint+.44*bell(d,9)+.46*pit+.29*plait+.27*tuck+.27*fold
    +.16*clamp(-roll*.41)+.48*clamp(-flutter*.34)+.32*clamp(-lip*.39)
    +.32*bell(y-1332,18)*smooth(95,35,w)
    +.62*smooth(24,9,underStrap)+.40*bowShadow
    +.28*bell(w-101,14)*bell(y-1240,48)
  const neckline=13*smooth(1331,1369,y)*smooth(.52,1,face)
  return [x+side*radial,y-neckline+shoulderRoll(x,y),z,blend(0xfffbfb,0xc9b3c4,.82*shadow)]
}

function onBlouse(x,y,side=1,lift=0){
  const r=loft(sections,y)[0]
  // Solve against the folded panel. Its radius changes laterally at the
  // tuck, so a sample on the undeformed ellipse can bury the strap edge.
  let u=x/r,p
  for(let i=0;i<3;i++){
    const a=Math.asin(Math.min(.999,Math.max(-.999,u)))
    p=cloth(side<0?PI-a:a,y)
    if(abs(p[0]-x)<.02)break
    u+=(x-p[0])/r
  }
  return [x,y,p[2]+side*lift]
}
// A set-in sleeve and both panels share a loop. Start at the shoulder,
// travel down the front, round the underarm and return up the back.
// Keep the front slightly narrower to allow the back to open in a reach.
export const sleeveSegments=80
const half=sleeveSegments/2
function opening(i){
  const a=turn*i/sleeveSegments
  const v=i===half||!i?0:sin(a)
  return {y:1285+71*cos(a),arc:v*(.61-.068*v+.17*Math.max(0,cos(a))**2)}
}
export function armhole(i,side){
  const {arc,y}=opening(i)
  return cloth(side*(PI/2-arc),y)
}
function panels(cotton){
  const lower=line(43,t=>mix(1095,opening(half).y,t)).slice(0,-1)
  const upper=line(9,t=>mix(opening(0).y,1369,t)).slice(1)
  const levels=lower.concat(line(half,t=>opening(half-Math.round(t*half)).y),upper)
  const steps=66
  let prev
  for(const [j,y] of levels.entries()){
    const k=j-lower.length,inside=k>0&&k<half
    const row=[]
    for(const face of [1,-1]){
      const i=half-face*k,arc=inside?opening(i).arc:0
      for(let x=0;x<=steps;x++){
        if(!inside&&face<0&&(x===0||x===steps)){
          row.push(row[steps-x])
          continue
        }
        const u=2*x/steps-1
        const a=(face<0?PI:0)+u*(PI/2-face*arc)
        const p=cloth(a,y)
        if(inside&&(x===0||x===steps))p[3]=blend(p[3],0x9b7485,.39)
        row.push(cotton.vertex(p))
      }
    }
    if(prev)for(let x=0;x<row.length-1;x++){
      if(x===steps)continue
      const a=prev[x],b=prev[x+1],c=row[x],d=row[x+1]
      cotton.f.push(a,b,c,b,d,c)
    }
    prev=row
  }
}

function body(ctx){
  const cotton=new Cloth(),edging=new Cloth(),buttons=new Cloth()
  panels(cotton)
  const placket=(t,y)=>onBlouse(t*11.4,y,1,.43+1.25*(1-t*t))
  cotton.patch(14,105,(u,v)=>{
    const t=u*2-1
    const y=mix(1117,1335,v)
    const shade=.61*smooth(.75,1,abs(t))+.48*(bell(y-1161,7)+bell(y-1234,7))*bell(t,.56)+.53*smooth(1260,1325,y)
    const button=.31*(bell(y-1158,5)+bell(y-1231,5))*bell(t,.68)
    const turn=.51*bell(y-1180+5*t,42)+.36*bell(y-1133+3*t,4.7)
    return [...placket(t,y),blend(0xfffbfb,0xd2c0ca,shade+button+turn+.22*bell(y-1245,13))]
  })
  for(const k of [-1,1]){
    edging.cord(line(73,t=>placket(k,1120+217*t)),.58,0xb7a8b8)
    // Topstitch the pressed lip. Bury the two ends of every stitch
    // into the fabric and catch a little light at the middle.
    for(let j=0;j<48;j++){
      const y=1122+j*3.15
      edging.cord(line(3,t=>{
        const [x,h,z]=placket(k*.76,y+2.4*t)
        return [x,h,z-.22+.56*sin(PI*t)]
      }),.27,0xc7adbc,4)
    }
    edging.cord(line(28,t=>cloth(k*PI*.5,mix(1130,opening(half).y,t))),.38,0xd2c2ca)
  }
  const yoke=(u,lift)=>cloth(PI+1.786*(u-.5),1294+8*bell(u-.5,.31)+lift)
  edging.cord(line(54,t=>yoke(t,0)),.60,0xbaacbe)
  for(let j=0;j<64;j++){
    edging.cord(line(3,t=>{
      const [x,h,z]=yoke((j+.75*t)/64,2.8)
      return [x,h,z+.15-.59*sin(PI*t)]
    }),.27,0xc7adbc,4)
  }
  edging.cord(line(46,t=>cloth(PI,1120+181*t)),.44,0xd6c7d2)
  for(const y of [1161,1234]){
    const [x,,z]=placket(0,y)
    edging.cord(line(12,t=>placket(0,y+16.5*t-8.25)),.46,0xa07d8f)
    for(const k of [-1,1])
      edging.cord(line(10,t=>placket(.084*k*sin(t*PI),y+18*t-9)),.33,0xd9bfcd)
    const start=buttons.p.length
    const slope=(placket(0,y+6)[2]-placket(0,y-6)[2])/12
    buttons.oval([x,y,z+.7],6.35,6.35,1.9,0x9c7046)
    buttons.oval([x,y,z+1.55],5.65,5.65,2.1,0xf1be62)
    buttons.oval([x,y,z+2.25],4.15,4.15,1.72,0xfff3dc)
    buttons.oval([x-2,y+2.05,z+3.6],1,.55,.24,0xfffcf0,9)
    for(const dx of [-1.21,1.21])buttons.oval([x+dx,y,z+3.85],.45,.63,.17,0xb28962,8)
    for(let i=start;i<buttons.p.length;i+=3)
      buttons.p[i+2]+=slope*(buttons.p[i+1]-y/1000)
  }
  cotton.submit(ctx,'Blouse • tucked cotton',tailoring,{piece:'blouse'})
  edging.submit(ctx,'Blouse • placket and yoke seams',tailoring,{piece:'blouse'})
  buttons.submit(ctx,'Blouse • gilt pearl buttons',tailoring,{piece:'blouse'},.32,.36)
}


function neckline(ctx){
  const skin=new Cloth(),band=new Cloth(),corners=new Cloth()
  const neckShape=[[1333,43,-30,40],[1363,36,-29,35],[1400,31.4,-26,33],
    [1422,32,-25,38],[1450,34,-26,43],[1475,34,-24,44]]
  skin.patch(60,24,(u,v)=>{
    const a=turn*u,y=mix(1333,1475,v),[w,b,f]=loft(neckShape,y)
    const jawShade=.6*smooth(1389,1428,y)+.18*(1-cos(a))
    return [w*sin(a),y,mix(b,f,(cos(a)+1)*.5),blend(0xffdbd2,0xd38d85,jawShade)]
  },false,true)
  skin.submit(ctx,'Neck skin • nape and throat',(x,y)=>{
    const h=smooth(1.404,1.459,y),c=1-smooth(1.343,1.387,y)
    return {Chest:c,Neck:1-h-c,Head:h}
  },{kind:'skin',piece:'neck'},.72)

  const stand=(u,v)=>{
    const a=u*turn,c=cos(a),forward=clamp(1-abs(sin(a))/.92)*smooth(0,.36,c)
    const bottom=1357-19*forward,top=1396-38*forward-8*forward**10
    return [(mix(57,39,v)+1.1*sin(v*PI))*sin(a),
      mix(bottom,top,v),4+mix(49,36,v)*c+16*forward,blend(0xfff8f9,0xd8c6d3,.26+.38*(1-v))]
  }
  band.patch(76,8,stand,false,true)
  band.patch(76,3,(u,v)=>{
    const p=stand(u,1),a=u*turn
    return [mix(p[0],28*sin(a),v),p[1]-6*v,mix(p[2],2+25*cos(a),v),blend(0xc8b3c4,0x987e95,v)]
  },false,true)
  band.cord(line(77,t=>stand(t,1)),.85,0xb49daf)
  band.cord(line(77,t=>stand(t,0)),.56,0xd1bdc7)
  // Turned collar band at the back, ending in two pointed, folded leaves.
  const roll=(s,u,v)=>{
    const p=stand((s>0?u:1-u),1)
    const a=u*turn
    return [p[0]+s*(2+20*v)*sin(a),p[1]-38*v,p[2]+(2+20*v)*cos(a),
      blend(0xfffbfa,0xc5afbf,.46*(1-v)+.16*cos(a))]
  }
  for(const s of [-1,1]){
    const wrap=(u,v)=>roll(s,.19+.31*u,v)
    band.patch(30,7,wrap,s>0)
    band.cord(line(28,t=>wrap(t,1)),.78,0xbfaebb)
    const leaf=(u,v)=>{
      const A=roll(s,mix(.031,.19,u),0),B=roll(s,.19,1)
      const x=mix(A[0],mix(s*49,B[0],u),v)
      const y=mix(A[1],mix(1324,B[1],u),v)+2.3*sin(PI*v)*sin(PI*u)
      const endZ=mix(86,B[2],u)
      const z=mix(A[2],endZ,v)+sin(PI*v)*5*(1-u)+sin(PI*u)*7
      const hem=.26*bell(v-.98,.064)-.08*bell(v-.84,.07)
      const shade=.50*smooth(.71,.42,v+.13*u)+.24*bell(u-.89,.20)+.12*bell(u,.13)
      return [x,y,z,blend(0xfffcfc,0xc5afc2,shade+hem)]
    }
    corners.patch(21,14,leaf,s>0)
    // Turn the upper edge back on itself, leaving a short upright notch.
    // Carry its tucked end down behind the bow instead of crossing tips.
    const returnEdge=(u,v)=>{
      const a=leaf(0,v),b=stand(s*.030*v,1-v)
      const p=sin(u*PI)
      return [mix(a[0],b[0],u)-s*p*1.1,mix(a[1],b[1]-8*v,u)+1.9*p,
        mix(a[2],b[2]-2*v,u)+1.45*p,blend(0xeee2ed,0x99839a,smooth(.02,.7,u))]
    }
    corners.patch(8,14,returnEdge,s<0)
    corners.patch(21,3,(u,v)=>{
      const a=leaf(u,1)
      return [a[0]-2.3*s*v,a[1]-1.2*v,a[2]-2.1*v,0xbca1ae]
    },s>0)
    for(const edge of [t=>leaf(t,1),t=>leaf(0,t),t=>leaf(t,0)])
      corners.cord(line(22,edge),.63,0xa78598)
    corners.cord(line(20,t=>leaf(t,.94)),.32,0xe6d5dc)
  }
  band.submit(ctx,'Blouse • turned collar band','Chest',{piece:'blouse'})
  corners.submit(ctx,'Blouse • collar leaves','Chest',{piece:'blouse'})
}

// A four-colour inset with smoothly curved edges, gold rim and faceted dome.
// The optional slope follows the local plane of the woven strap.
function sparkle(pool,x,y,z,size,tilt=0,slope=0,rise=0){
  const tones=[0xf34031,0x197bfa,0x0ec671,0xffcd19]
  const px=(u,v,d,c)=>{
    const a=u*cos(tilt)+v*sin(tilt),b=v*cos(tilt)-u*sin(tilt)
    return [x+a,y+b,z+d+a*slope+b*rise,c]
  }
  function outline(a){
    return [Math.sign(sin(a))*Math.pow(abs(sin(a)),2.59),
            Math.sign(cos(a))*Math.pow(abs(cos(a)),2.59)]
  }
  const rim=(u,v)=>{
    const [a,b]=outline(u*turn)
    return px(size*a,size*b,mix(-2,1.7,v),blend(0x633f36,0xffdc89,v))
  }
  pool.patch(56,2,rim,false,true)
  pool.cord(line(56,t=>rim(t,1)),size*.053,0xfffff0)
  for(let i=0;i<4;i++){
    pool.patch(10,5,(u,v)=>{
      const a=PI*(i+u-.5)/2
      const [dx,dy]=outline(a)
      const r=.997-.995*v
      const glint=bell(dx*r+.20-dy*r*.28,.053)*bell(dy*r-.31,.25)
      const shade=blend(tones[i],0x341e53,.19*(i===2||i===1)*(1-v))
      const color=blend(shade,0xffffff,.08*v+.72*glint+.13*bell(v-.21,.1))
      return px(size*r*dx,size*r*dy,1.6+size*.20*v,color)
    },true)
  }
}

function ribbon(ctx){
  const silk=new Cloth(),jewel=new Cloth()
  const teal=0x28a6a8,shade=0x054554,piping=0x105264
  for(const s of [-1,1]){
    // The narrow ribbon band tucks under each folded leaf near the throat.
    const tie=(u,v)=>{
      const x=s*mix(5,38,u)
      return [x,mix(1330,1344,v)+27*u,mix(89,42,u)-16*u*v+1.2*sin(u*PI)+1.2*sin(v*PI),
        blend(0x227d83,shade,.32+.50*u+.18*bell(v,.14))]
    }
    silk.patch(13,6,tie,s<0)
    silk.cord(line(13,t=>tie(t,1)),.61,piping)
    // Velvet falls, gathered towards the knot and cut diagonally at the hem.
    function tail(u,v){
      const w=u*2-1
      const y=mix(1334,mix(1254,1266,u)+(s<0?2:0),v)
      const x=s*(mix(8,25,v)+w*mix(6,20,v)+3*sin(PI*v))
      const ridge=sin((w+.29)*PI)*bell(v-.2,.43)
      const z=onBlouse(x,y)[2]+5.8+4.3*(1-v)+3.7*ridge+2.4*bell(v-.91,.22)+1.8*(1-w*w)
      const seam=bell(w+.24,.2)*bell(v-.26,.37)
      return [x,y,z,blend(teal,shade,.58*(1-v)+.69*seam+.17*abs(w)**4)]
    }
    silk.patch(13,30,tail,s>0)
    for(const fn of [t=>tail(t,1),t=>tail(0,t),t=>tail(1,t)])silk.cord(line(23,fn),.69,piping)
    // The loops roll under and return to the knot. A darker underside
    // remains visible under the pleated front when viewed from below.
    function loop(u,v,inside=false){
      const w=2*v-1
      const x=s*(8+u*(26+30*v)+5.6*sin(PI*u)-2.1*u*w*w)
      const y=1334+mix(5,14,u)*w-38*u+8.4*sin(PI*u)
      const fold=bell(w+.12-.34*u,.24)*bell(u-.30,.4)
      const ridge=bell(w-.45-.15*u,.22)*bell(u-.40,.43)
      const z=onBlouse(x,y)[2]+13+mix(7,9,u)+6.9*sin(PI*u)+5*v-5*fold+2*ridge-
        (inside?(9+2*sin(PI*v))*sin(PI*u)+5*u*(1-v):0)
      const dye=blend(teal,0x88e1d9,.23*ridge)
      return [x,y,z,blend(dye,shade,inside?.83:.95*fold+.22*(1-v)+.38*bell(u,.17)+.34*bell(u-1,.12))]
    }
    silk.patch(24,16,(u,v)=>loop(u,v),s<0)
    silk.patch(24,12,(u,v)=>loop(u,v,true),s>0)
    // Continuous dark rolled lip on the outer return of the loop.
    silk.patch(6,16,(u,v)=>{
      const p=loop(1,v),q=loop(1,v,true)
      return [p[0]+s*1.8*sin(u*PI),p[1],mix(p[2],q[2],u),0x12616b]
    },s<0)
    if(s>0){
      const [x,y,z]=loop(.65,.51)
      sparkle(jewel,x,y,z+5.3,16,.16,-.13,-.47)
    }
    silk.patch(24,3,(u,v)=>{
      const p=loop(u,0),q=loop(u,0,true)
      return [p[0],p[1]-1.8*sin(v*PI),mix(p[2],q[2],v),0x1b6b78]
    },s<0)
    for(const fn of [t=>loop(t,0),t=>loop(t,1),t=>loop(1,t)])silk.cord(line(24,fn),.78,piping)
  }
  silk.oval([0,1334,89],9,12,15,shade)
  silk.patch(28,15,(u,v)=>{
    const a=turn*u,w=2*v-1
    const bulge=1-.36*Math.pow(w,6)+.08*sin(v*PI*3)
    return [11.2*bulge*sin(a),1333+w*12,100+10*bulge*cos(a)-w*5.4,
      blend(0x38b7ba,shade,.1+.6*abs(sin(a))+.36*bell(w+.79,.22)+.24*bell(w-.2,.22))]
  },false,true)
  silk.submit(ctx,'Ribbon • gathered teal silk','Chest',{piece:'ribbon'},.48)
  jewel.submit(ctx,'Ribbon • enamel glint','Chest',{piece:'ribbon'},.31,.17)
}


function suspenders(ctx){
  const braces=new Cloth(),silver=new Cloth(),gems=new Cloth()
  const leather=0x312e39,edge=0x161421,thread=0x524956
  const steel=0xaba7b4,polish=0xfaf5ec
  const fixture=(fn,x,y,w,h,depth,r=1)=>{
    // Closed rolled rim, with a dark reflection under the top bar.
    const path=[]
    for(let i=0;i<4;i++)for(let j=0;j<=4;j++){
      const a=(i+j/4)*PI/2
      const sx=i===0||i===3?1:-1,sy=i<2?1:-1
      path.push(fn(x+sx*(w-2.1)+2.1*cos(a),y+sy*(h-2.1)+2.1*sin(a),depth))
      if(j===4)for(let k=1;k<9;k++){
        const t=1-2*k/9
        path.push(fn(x+sx*(i%2?w:t*(w-2.1)),y+sy*(i%2?t*(h-2.1):h),depth))
      }
    }
    silver.cord([...path,path[0]],r,steel,8)
    silver.cord(line(12,t=>fn(mix(x-w+2,x+w-2,t),y+h+.27*r,depth+.91*r)),.43,polish)
    silver.cord(line(12,t=>fn(mix(x-w+2,x+w-2,t),y-h+.33*r,depth+.92*r)),.4,0xc7c0ce)
  }
  for(const s of [-1,1]){
    // A common contact surface lets the webbing and its rolled edges follow
    // the same path over the shoulder as the moving blouse.
    const strap=(face,w,y,offset=0)=>{
      // Keep both the webbing and its slider square to the diagonal.
      const center=s*(face===1?frontStrap(y):backStrap(y))
      const slope=face===1?0:s*(backStrap(y+1)-backStrap(y-1))*.5*smooth(1141,1155,y)
      const width=face>0?web:mix(13.9,12.8,smooth(1304,1332,y))
      const dx=w*width/Math.hypot(1,slope)
      const x=center+dx
      y-=slope*dx
      const cross=s>0&&face<0?4.6*bell(y-crossing,64):0
      const p=onBlouse(x,y,face,4.5+cross+offset)
      // Stiff grosgrain bridges the valleys between the cotton tucks.
      const span=smooth(1132,1148,y)*(1-smooth(1250,1290,y))
      if(span){
        const mean=(onBlouse(x,y-16,face)[2]+onBlouse(x,y+16,face)[2]+
          onBlouse(x,y-8,face)[2]+onBlouse(x,y+8,face)[2])/4
        const bridge=mean+face*(4.5+cross+offset)
        p[2]=mix(p[2],bridge,span*(face*(bridge-p[2])>0?.85:.17))
      }
      if(y<1129){
        const z=face*(73*sqrt(1-(x/90)**2)+4.3+offset)
        p[2]=mix(z,p[2],smooth(1119,1129,y))
      }
      return p
    }
    const over=(w,t,offset=0)=>{
      const x=s*mix(crownX,topX,smooth(0,1,t))+mix(web,12.8,t)*w
      const z=mix(onBlouse(x,1332,1)[2],onBlouse(x,1332,-1)[2],t)
      // The upper yoke curves away at the sides. Locate the top of this
      // exact panel column before laying the leather over it.
      let lo=1332,hi=1369
      for(let j=0;j<13;j++){
        const h=(lo+hi)*.5
        if(abs(x)<loft(sections,h)[0]&&z>onBlouse(x,h,-1)[2]&&z<onBlouse(x,h,1)[2])lo=h
        else hi=h
      }
      return [x,lo+shoulderRoll(x,lo)+(1.72+.51*offset)*sin(PI*t),z+(4.5+offset)*cos(PI*t)]
    }
    const ribbon=(fn,n,reverse=false)=>{
      const tape=(u,v)=>{
        const w=u*2-1
        const sheen=bell(w+.58,.19)*(.42+.58*bell(v-.82,.23))
        const webbing=blend(leather,thread,.39*sheen)
        return [...fn(w,v,.58*(1-w*w)),blend(webbing,edge,.60*abs(w)**4+.09*sin(17*w))]
      }
      braces.patch(12,n,tape,reverse)
      for(const sign of [-1,1]){
        braces.patch(2,n,(u,v)=>[...fn(sign,v,-u*3.6),edge],sign>0!==reverse)
        braces.cord(line(n,t=>fn(sign,t,0)),.51,edge)
        braces.cord(line(n,t=>fn(.83*sign,t,.32)),.30,thread)
      }
    }
    ribbon((w,t,d)=>strap(1,w,mix(1140,1332,t),d),70)
    ribbon((w,t,d)=>strap(-1,w,mix(1130,1332,t),d),70,true)
    ribbon(over,28)
    for(const face of [-1,1]){
      const place=(w,y,lift)=>strap(face,w/(face===1?web:13.9),y,lift)
      const cx=face*s*(face>0?claspX:bottomX)
      const belt=(x,y,d)=>{
        const q=clamp((1121-y)/40)
        const r=.90*(100.4+2*q),depth=.95*(77.4+2*q)
        return [x,y,face*(depth*sqrt(1-(x/r)**2)+d)]
      }
      if(face>0){
        // Thread the webbing around the top of a small brass D ring.
        const ring=(a,d)=>place(13.1*sin(a),1137+7.3*cos(a),.8-3.2*cos(a)+d)
        silver.cord(line(44,t=>ring(turn*t,0)),1.71,0x8c5631,9)
        silver.cord(line(44,t=>ring(turn*t,1)),.97,0xf1bf64,7)
        silver.cord(line(18,t=>ring(PI*(.54+.84*t),1.87)),.38,0xffe8b1)
        braces.patch(12,6,(u,v)=>{
          const a=(v-.5)*PI
          return [...place((2*u-1)*web,1140-3*cos(a),2*sin(a)-1.7),edge]
        })
        braces.cord(line(11,t=>place(mix(-11.3,11.3,t),1145,.96)),.41,thread)
      }else fixture(place,0,1136,14.1,4.4,2.1,1.4)
      // A turned metal lip and prismatic sapphire on the waistband clip.
      const clip=(w,v,extra=0)=>{
        const y=mix((face>0?1097:1088)+8*(1-sqrt(1-w*w)),1129.95,v)
        const dx=w*(face>0?9.5+.7*sin(PI*v)-3.8*smooth(.63,1,v):
          mix(9.9,11.2,smooth(0,.45,v)))
        const p=belt(cx+dx,y,3.4+1.1*(1-w*w)+extra)
        if(y>1119)p[2]=mix(p[2],place(dx,1130,(face>0?4:.7)+extra)[2],smooth(1119,1130,y))
        return p
      }
      silver.patch(14,14,(u,v)=>{
        const w=2*u-1,c=blend(0xffdb75,0x98562a,.28+.32*abs(w)+.25*sin(PI*3*v))
        return [...clip(w,v),blend(c,0xfff4bc,.53*bell(w+.65,.12))]
      },face<0)
      for(const edge of [t=>clip(-1,t),t=>clip(1,t),t=>clip(2*t-1,0)]){
        silver.cord(line(16,edge),.69,0x8e5730)
      }
      for(const [sx,sy,tint] of [[-1,1,0x56cfff],[1,1,0x108cf1],[-1,-1,0x1b8add],[1,-1,0x1555bd]]){
        gems.patch(5,5,(u,v)=>{
          const r=1-.998*v,w=sx*r*u,k=sy*r*(1-u)
          const p=face>0?clip(.84*w,.56+.35*k+.07*w*w,2.3+2.5*v):
            belt(cx+8.4*w,1107+13*k,6.1+3.1*v)
          return [...p,blend(tint,0xa6ecff,.38*v+.12*bell(v-.19,.1))]
        },face*sx*sy<0)
      }
      if(face>0)gems.oval(clip(-.19,.67,3.8),.93,1.93,.83,0xeafeff,12)
      else{
        gems.oval(belt(cx+2.36,1111.4,7.7),.98,2.1,.77,0xeafeff,12)
        fixture(place,0,1293,14.15,5.75,2.5,1.2)
        silver.cord(line(9,t=>place(mix(-12.8,12.8,t),1292.4,2.1)),.85,0x807a8a)
      }
    }
    if(s===1){
      const [x,y,z]=strap(1,0,1234)
      const slope=(strap(1,1,y)[2]-strap(1,-1,y)[2])/(2*web)
      const rise=(strap(1,0,y+15)[2]-strap(1,0,y-15)[2])/30
      sparkle(gems,x,y,z+7.3,24,.035,.57*slope,rise)
      braces.oval([x,y,z+1.7],4.5,6,3.2,edge,12)
    }
  }
  // Turned edge around the keeper bridges the two levels of crossed webbing.
  function keeper(w,k,d){
    return onBlouse(17*w*(1-.73*abs(k)),crossing+23*k,-1,d)
  }
  braces.patch(12,16,(u,v)=>[...keeper(2*u-1,2*v-1,10.3),0x292633],true)
  for(const s of [-1,1]){
    braces.patch(3,16,(u,v)=>[...keeper(s,2*v-1,10.3-u*6.3),edge],s>0)
    braces.patch(8,3,(u,v)=>[...keeper(2*u-1,s,10.3-v*6.3),edge],s<0)
    braces.cord(line(18,t=>keeper(s*.9,(2*t-1)*.92,10.56)),.43,thread)
    braces.cord(line(4,t=>keeper((2*t-1)*.9,s*.92,10.56)),.43,thread)
  }
  braces.submit(ctx,'Braces • crossed grosgrain straps',tailoring,{piece:'suspenders'},.64)
  silver.submit(ctx,'Braces • sliders and waist clasps',tailoring,{piece:'suspenders'},.32,.62)
  gems.submit(ctx,'Braces • gold and enamel pins',tailoring,{piece:'suspenders'},.26,.18)
}

export function blouse(ctx){
  body(ctx)
  neckline(ctx)
  suspenders(ctx)
  ribbon(ctx)
}
