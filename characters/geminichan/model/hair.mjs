// Golden hour. Drawing dimensions below are millimetres in the GP bind pose.
// Each lock has an oval section, a lengthwise UV rail and a separate tip.
import {BufferGeometry,Float32BufferAttribute,Vector3,Color} from 'three'

const V=(...a)=>new Vector3(...a)
const {sin,cos,PI}=Math, TAU=2*PI
const mix=(a,b,t)=>a+(b-a)*t
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
const bell=x=>Math.exp(-x*x)
const paint=h=>new Color(h)
const swatch=stops=>stops.map(([a,h])=>[a,paint(h)])
function ramp(stops,x){
  for(let i=1;i<stops.length;i++){
    const [a,c]=stops[i-1],[b,d]=stops[i]
    if(x<=b)return c.clone().lerp(d,smooth(a,b,x))
  }
  return stops.at(-1)[1].clone()
}
// The same wheat-gold midtones run through the crown, side locks and tails.
const gold=swatch([
  [1400,0xffc075],[1490,0xffde96],[1550,0xffeaac],
  [1590,0xffedb5],[1643,0xffe19b],[1660,0xffefbd]
])
const fire=swatch([
  [1310,0x6dcfff],[1324,0x39a6ff],[1340,0x4373ed],[1361,0x694dc7],
  [1380,0xf45376],[1404,0xff5c58],[1427,0xff7956],[1441,0xffc774],
  [1477,0xffe8a7],[1571,0xffecb1],[1619,0xffe398],[1645,0xffeeb7]
])
const peach=swatch([
  [1356,0xeb3d6c],[1392,0xff5d5e],[1428,0xffaf65],[1450,0xffcc77],
  [1500,0xffda90],[1570,0xffeaa9],[1640,0xffe49c]
])
const glow=paint(0xfffdea),umber=paint(0xe99651),cobalt=paint(0x914a81)

// Uniform cardinal sections keep the taper and changes of direction in sync.
function sample(points,t) {
  const s=Math.max(0,Math.min(1,t))*(points.length-1),k=Math.min(Math.floor(s),points.length-2)
  const a=points[Math.max(0,k-1)],b=points[k],c=points[k+1],d=points[Math.min(points.length-1,k+2)]
  const u=s-k
  return b.map((v,i)=>v+.5*u*(c[i]-a[i]+u*(2*a[i]-5*v+4*c[i]-d[i]+u*(3*(v-c[i])+d[i]-a[i]))))
}

class Batch {
  positions=[]; colors=[]; uv=[]; indices=[]
  vertex(p,c,u,v){
    this.positions.push(p.x*.001,p.y*.001,p.z*.001)
    this.colors.push(Math.min(c.r,1),Math.min(c.g,1),Math.min(c.b,1))
    this.uv.push(u,v)
  }
  surface(cols,rows,f,reverse=false,closed=true){
    const start=this.positions.length/3,stride=cols+1
    for(let j=0;j<=rows;j++){
      const row=f(j/rows)
      for(let i=0;i<=cols;i++){
        const u=i/cols
        const [p,c]=row(u)
        this.vertex(p,c,u,j/rows)
        if(j&&i){
          const b=start+j*stride+i,a=b-stride
          if(reverse)this.indices.push(a-1,b-1,a,a,b-1,b)
          else this.indices.push(a-1,a,b-1,b-1,a,b)
        }
      }
    }
    if(closed){
      this.seams??=[]
      for(let j=0;j<=rows;j++)this.seams.push([start+j*stride,start+j*stride+cols])
    }
  }
  build(){
    const g=new BufferGeometry()
    for(const [name,a,n] of [['position',this.positions,3],['color',this.colors,3],['uv',this.uv,2]])g.setAttribute(name,new Float32BufferAttribute(a,n))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    const normal=g.attributes.normal
    for(const [i,j] of this.seams??[]){
      const p=V().fromBufferAttribute(normal,i).add(V().fromBufferAttribute(normal,j)).normalize()
      normal.setXYZ(i,p.x,p.y,p.z)
      normal.setXYZ(j,p.x,p.y,p.z)
    }
    return g
  }
}

// W is the width of a curl, N its outward face. Project into the plane
// normal to the centreline as the fibre curls back under the visible side.
function sweep(batch,points,shade,{steps=32,rings=24,normal=[0,0,1],roll=0,ridges=0}={}){
  const at=t=>V(...sample(points,t))
  let last
  batch.surface(rings,steps,t=>{
    const [x,y,z,w,d]=sample(points,t),c=V(x,y,z)
    const tangent=at(t+.0005).sub(at(t-.0005)).normalize()
    const n=typeof normal==='function'?normal(c,t):V(...normal)
    let across=n.cross(tangent)
    if(across.lengthSq()<.005&&last)across=last.clone().addScaledVector(tangent,-last.dot(tangent))
    across.normalize()
    if(last&&last.dot(across)<0)across.negate()
    last=across.clone()
    across.applyAxisAngle(tangent,roll*t)
    const out=tangent.clone().cross(across).normalize()
    return u=>{
      const a=TAU*u,r=cos(a),f=sin(a)
      const carving=ridges*(.65*cos(8*a+1.25*t)+.35*sin(13*a-1.9*t))
      const p=c.clone().addScaledVector(across,r*Math.max(.07,w)).addScaledVector(out,f*Math.max(.065,d)*(1+carving))
      return [p,shade(p,r,f,t,u)]
    }
  })
}

function lock(batch,points,{palette=gold,seed=0,depth=0,flash=0,wisp=false,...opts}={}){
  const tail=palette===fire
  sweep(batch,points,(p,r,f,t,u)=>{
    const a=u*TAU
    const groove=sin(a*6.0+.87*sin(4*t+seed)+seed)
    const flank=Math.pow(1-Math.abs(f),2)
    // The coral line climbs up the creases. Different locks meet the
    // colour break at different heights, also in side and rear views.
    const h=p.y+(tail?bell((p.y-1430)/49)*(24*groove+19*sin(seed)+7*cos(a*3+seed)-4):0)
    const base=ramp(palette,h)
    const root=palette===gold&&!wisp
      ?bell((t-.118)/.109)*smooth(1590,1620,p.y)*smooth(54,82,p.z)*smooth(58,18,Math.abs(p.x)):0
    const dim=.27*flank+.14*smooth(-.1,-.78,f)+.17*smooth(.22,0,t)+depth+.45*root
    const shadow=tail&&h<1406?cobalt:umber
    base.lerp(shadow,Math.min(.72,dim)).multiplyScalar(.972+.028*groove)
    const strand=bell((r-.23*sin(seed-1.6*t)-.2)/.12)
    const sheen=(p.y-flash-3*groove+6*r)/(8+1.5*groove)
    const shine=flash&&bell(sheen*sheen)*smooth(.24,.8,f)*(.94-.42*r*r)
    const thread=bell((r+.46+.075*sin(5*t+seed))/.07)*smooth(.04,.38,t)*smooth(.99,.75,t)
    const bright=(wisp?.11:.019)+.067*strand+.105*thread+.92*shine
    return base.lerp(tail&&h<1440?paint(0xffb5be):glow,Math.min(1,bright))
  },{steps:wisp?24:36,rings:wisp?7:28,ridges:wisp?0:.067,...opts})
}

const radial=p=>V(p.x,(p.y-1537)*.73,p.z-11).normalize()
function crown(batch){
  // A continuous underlayer runs from the central part to the hairline.
  // Its lower edge rises above both ears and continues behind the fringe.
  batch.surface(104,42,t=>u=>{
    const angle=TAU*u,side=sin(angle),face=cos(angle)
    const limit=1.693+.807*smooth(.10,-.9,face)-.509*smooth(.21,.8,face)
    const a=.002+t*limit
    const r=sin(a)*(1-.21*smooth(1.7,2.6,a)),x=side*r*99,z=13+face*r*105
    const y=1529+cos(a)*123
    const c=ramp(gold,y).lerp(umber,.17+.50*smooth(1598,1420,y))
    return [V(x,y,z),c.multiplyScalar(.95+.042*cos(32*angle))]
  },true)
  // From the centre seam the hair fans up into two high ties. The rows
  // are independently rounded so that the parting casts an actual shadow.
  for(const s of [-1,1]){
    for(let row=0;row<15;row++){
      const staggerWeight=1-smooth(11,14,row)
      const a=-.34+.204*row+.016*cos(1.8*row+s)*staggerWeight
      const points=[]
      for(let j=0;j<=8;j++){
        const t=j/8
        const stagger=(s*.043+.021*cos(row*2.3))*staggerWeight*(1-smooth(.03,.4,t))
        const theta=a+stagger+(.067+.039*sin(row*1.7+s)*staggerWeight)*sin(t*PI)+.046*sin(t*TAU)*cos(a)
        const root=V(s*.012,cos(theta),-sin(theta))
        const knot=V(s*.788,.414,-.487).normalize()
        const ray=root.lerp(knot,t).normalize()
        const w=1.8+(1-t)*14.8*smooth(-.098,.058,t)
        const d=1.6+(4.9+1.2*sin(row*2.4))*sin(t*PI)
        const radius=1-.21*smooth(-.11,-.84,ray.y)
        const sink=j===0?.989:1
        const part=1.8*sin(row*1.83)*staggerWeight*(1-smooth(0,.26,t))
        points.push([s*Math.abs(ray.x)*101*radius+part,1529+ray.y*123*sink,13+ray.z*107*radius*sink,w,d])
      }
      lock(batch,points,{normal:radial,seed:row*2+.82*s,depth:.01+.23*smooth(4,12,row),steps:27,rings:16})
    }
    // A few finer fibres cross the fan diagonally toward each knot.
    for(const row of [4,8,10,12]){
      const p=[]
      for(let j=0;j<=7;j++){
        const t=j/7
        const angle=-.24+.204*row+.05*s+.075*sin(PI*t)
        const ray=V(.1,cos(angle),-sin(angle)).lerp(V(.788,.414,-.487),t*.84).normalize()
        const loft=(1-.21*smooth(-.11,-.84,ray.y))*(1+.073*sin(t*PI))
        const thickness=.15+1.44*sin(t*PI)
        p.push([s*ray.x*101*loft,1529+ray.y*(123+9*sin(t*PI)),13+ray.z*107*loft,thickness,thickness*.56])
      }
      lock(batch,p,{wisp:true,normal:radial,depth:.12,seed:s+row})
    }
    // The roots rise from a shared whorl. Keep a flat fan of swept
    // locks above the ties and an occasional isolated filament.
    const petals=[
      [[-6*s,1631,64,2,2],[19-5*s,1644,57,10,5],[51,1635,43,14,6],[79,1612,17,13,5],[89,1584,-26,6,4]],
      [[-4*s,1641,36,1,1],[21,1650,30,8,4],[51,1634,11,12,5],[79,1608,-12,11,6],[87,1589,-33,5,4]],
      [[-5*s,1632,57,.3,.3],[21,1648,62,1.7,1.2],[53,1638,48,1.5,1],[82,1608,19,.9,.7],[97,1579,-4,.1,.1]],
      [[11,1648,15,.4,.2],[36,1648,1,1.3,.9],[62,1628,-17,1.2,1],[80,1606,-33,.09,.07]]
    ]
    for(const [i,p] of petals.entries())lock(batch,p.map(([x,...v])=>[s*x,...v]),{normal:radial,seed:s*1.56+i,wisp:i>=2,steps:26,rings:i<2?19:8})
    // Short, upturned ends escape at the soft edge of the nape.
    lock(batch,[[26,1448,-53,.7,.7],[18,1438,-49,3,1.8],[11,1425,-45,2.4,1.4],[14,1416,-41,.1,.07]]
      .map(([x,...v])=>[s*x,...v]),{normal:radial,seed:s,depth:.32,wisp:true})
    // Small combed arcs visible between the fringe, ear and ribbon.
    for(let i=0;i<5;i++){
      const p=[[12+i*11,1636-i*14,36+i*6,4,3],
        [52+i*8,1627-i*22,42+i*2,14,6],
        [82+i*4,1600-i*21,28+i*3,13,6],
        [90+i,1591-i*10,-12,8,5],
        [85,1581,-36,5,4]]
      lock(batch,p.map(([x,...v])=>[s*x,...v]),{seed:i,normal:radial,depth:.03+.05*i,steps:20,rings:16})
    }
    for(const i of [0,1]){
      const p=[[84,1530,-20,5,3],[81,1500,-17,9,4],[79-i*7,1461,-4,8,4],[65-i*5,1438,8,6,3],[43+i*6,1422-i*4,15,.2,.1]]
      lock(batch,p.map(([x,...v])=>[s*x,...v]),{seed:i,normal:radial,depth:.23,steps:20,rings:12})
    }
  }
}

function bangs(batch){
  // Start the fringe just ahead of the crown. The main curl folds
  // toward the stars and the smaller ends sweep past it in profile.
  const locks=[
    [[-8,1632,59,2,2],[-15,1625,87,13,9],[-14,1590,116,19,9],[-11,1554,123,19,8],[-8,1520,121,14,6],[-2,1506,117,10,4],[7,1496,110,.15,.12]],
    [[-13,1629,63,3,2],[-24,1607,98,8,6],[-27,1563,117,7,6],[-21,1522,116,5,4],[-14,1497,107,.16,.12]],
    [[-9,1630,69,2,1],[1,1609,103,12,8],[7,1575,122,13,8],[10,1533,121,9,5],[10,1510,117,6,3],[9,1496,111,.15,.1]],
    [[-11,1631,62,2,2],[-36,1624,80,14,8],[-47,1587,104,17,8],[-52,1548,103,14,7],[-56,1524,103,7,5],[-60,1504,99,.16,.14]],
    [[-12,1631,64,2,2],[-31,1610,98,8,6],[-41,1566,111,8,5],[-46,1528,107,4,3],[-47,1506,101,.2,.12]],
    [[-6,1632,62,2,2],[19,1628,84,14,9],[36,1595,108,20,10],[48,1559,108,17,8],[56,1528,99,7,6],[61,1508,97,.2,.15]],
    [[-7,1632,66,3,2],[11,1612,102,8,6],[23,1574,119,9,5],[38,1545,112,6,3],[55,1515,100,.12,.12]]
  ]
  for(const [i,points] of locks.entries())lock(batch,points,{seed:i*1.74+.19,steps:43,flash:1573+(i>2?8:0)+sin(i)*3,normal:[0,.33,1],roll:[.24,-.06,-.22,.19,.06,-.13,-.03][i]})
  // The thin ends leave the large shape for just the last few centimetres.
  const threads=[
    [[-24,1594,116,.25,.2],[-30,1558,121,1.1,.8],[-30,1529,120,1.4,1],[-22,1508,112,.75,.5],[-16,1500,105,.1,.08]],
    [[-22,1587,120,.5,.3],[-21,1556,130,1.5,1.2],[-15,1522,127,1.2,.9],[-10,1507,119,.85,.6],[-4,1495,112,.08,.07]],
    [[8,1594,116,.4,.3],[11,1561,129,1.3,.9],[10,1532,128,1.3,1],[12,1508,118,.8,.6],[12,1496,108,.08,.07]],
    [[-34,1591,108,.5,.4],[-39,1566,117,1.4,1.1],[-45,1532,116,.9,.7],[-52,1510,106,.08,.07]],
    [[22,1590,113,.7,.4],[30,1560,121,1.4,1.1],[44,1530,113,.8,.5],[56,1508,104,.1,.07]]
  ]
  for(const [i,p] of threads.entries())lock(batch,p,{wisp:true,seed:i,normal:[0,.3,1]})
  for(const s of [-1,1]){
    const signed=p=>p.map(([x,...v])=>[s*x,...v])
    lock(batch,signed([[6,1644,37,5,3],[41,1630,67,18,9],[63,1597,89,21,10],[77,1554,95,16,9],[84,1517,95,10,7],[84,1476,92,6,5],[58,1455,86,.25,.18]]),{seed:4.83*s,normal:[s*.42,.19,1],flash:1583})
    lock(batch,signed([[14,1644,34,6,3],[60,1613,59,21,8],[83,1570,69,17,10],[95.4,1515,68,14,9],[89,1461,68,9,7],[76,1428,70,7,5],[57,1410,72,.2,.15]]),{seed:1.8*s,normal:[s*.57,.23,1],depth:.09})
    lock(batch,signed([[37,1618,78,.4,.35],[66,1582,102,1.7,1.1],[78,1542,109,1.3,1],[75,1495,105,.9,.7],[62,1465,93,.08,.07]]),{seed:s,wisp:true,normal:[s*.45,.22,1]})
    lock(batch,signed([[26,1639,24,3,2],[60,1613,52,8,4],[72,1580,89,8,4],[87,1523,81,5,4],[84,1488,77,.2,.15]]),{seed:3*s,wisp:true,normal:[s*.57,.26,1]})
  }
}

function side(batch,s){
  const signed=p=>p.map(([x,...v])=>[s*x,...v])
  const locks=[
    [[27,1636,26,5,2],[59,1613,64,16,9],[82,1570,74,16,11],[96,1510,64,14,11],[88,1450,77,11,8],[76,1398,78,7,5],[53,1370,81,.25,.18]],
    [[36,1622,21,4,4],[78,1594,49,15,8],[93,1540,49,15,10],[93,1484,47,13,8],[86,1425,53,9,6],[76,1402,61,6,4],[66,1389,72,.2,.15]],
    [[72,1596,57,3,2],[84,1571,84,4,3],[91,1510,74,3,2],[91,1451,67,2,1.6],[77,1390,73,.1,.07]],
    [[44,1617,63,1,1],[81,1573,79,1.6,1.2],[105,1512,70,1.7,1.4],[111,1449,66,1.4,1.05],[96,1401,64,.14,.1]],
    [[83,1486,69,1.6,1],[88,1455,74,2.8,1.9],[72,1408,79,1.8,1.2],[61,1379,82,.08,.1]],
    [[85,1579,33,2,2],[101,1515,35,3,2],[104,1461,30,2,2],[91,1417,37,.1,.09]]
  ]
  for(const [i,points] of locks.entries())lock(batch,signed(points),{seed:s*(i+.1),palette:peach,normal:[s*.59,.17,1],flash:1588,wisp:i>=2,depth:i===1?.09:0})
}

// Each bundle folds back on itself in profile. The hem advances at the
// temple, sweeps behind the shoulder, then separates into three hooks.
function pony(batch,s){
  const curls=[
    [[87,1580,-35,9,8],[113,1592,-53,17,15],[133,1581,-69,23,25],[136,1524,-73,24,28],[143,1465,-77,23,31],[144,1403,-88,21,29],[149,1364,-91,13,14],[142,1338,-96,7,8],[121,1335,-98,.18,.18]],
    [[97,1582,-37,5,6],[122,1603,-50,18,14],[138,1570,-49,22,17],[133,1516,-38,24,19],[121,1459,-40,21,17],[125,1409,-53,20,17],[138,1374,-64,14,10],[125,1337,-72,7,5],[135,1325,-79,.17,.12]],
    [[100,1581,-46,3,3],[125,1601,-66,15,13],[145,1565,-60,19,15],[149,1500,-48,20,15],[164,1440,-41,19,15],[162,1391,-47,18,14],[173,1360,-57,13,10],[193,1350,-65,7,6],[205,1368,-67,.19,.14]],
    [[101,1576,-31,6,3],[116,1594,-31,13,8],[123,1571,-21,15,9],[129,1525,-10,15,9],[143,1478,-11,18,10],[147,1422,-25,19,13],[135,1387,-43,14,9],[112,1363,-57,8.5,6.5],[89,1372,-66,.2,.15]],
    [[94,1574,-54,5,6],[109,1593,-81,14,11],[119,1565,-100,19,17],[118,1513,-101,19,21],[109,1452,-96,19,21],[106,1414,-95,14,14],[115,1386,-93,8,8],[103,1368,-94,.16,.13]],
    [[99,1583,-48,2,3],[132,1600,-83,15,10],[149,1575,-96,20,19],[147,1511,-98,21,23],[156,1458,-99,23,22],[159,1405,-105,19,17],[142,1374,-111,14,13],[144,1339,-109,10,8],[168,1320,-102,.17,.15]],
    [[99,1585,-40,4,3],[125,1602,-71,13,11],[136,1575,-102,17,14],[129,1523,-119,17,14],[126,1470,-119,16,14],[135,1428,-126,16,14],[144,1394,-126,13,11],[130,1361,-118,7,5],[109,1350,-112,.17,.16]],
    [[95,1580,-36,4,3],[117,1607,-38,9,8],[144,1598,-50,12,11],[156,1569,-59,9,9],[155,1521,-65,7,6],[164,1473,-69,7,6],[184,1434,-80,9,7],[180,1399,-91,7,6],[158,1386,-99,.2,.16]]
  ]
  const echo=[
    [[116,1605,-62,1,1],[147,1588,-71,4,4],[151,1524,-69,4,4],[172,1474,-74,3,3],[202,1438,-79,3.8,3],[198,1410,-75,6.5,6],[177,1392,-61,7,4],[149,1392,-50,.12,.12]],
    [[129,1572,-21,.3,.3],[140,1523,-6,4,3],[123,1461,-11,5,4],[108,1409,-31,5,4],[102,1371,-45,3,2],[111,1356,-54,.12,.12]],
    [[114,1600,-57,.2,.2],[130,1619,-54,1.6,1.4],[158,1596,-48,2,1.5],[177,1550,-48,1.3,1.1],[167,1508,-39,.1,.12]],
    [[130,1555,-90,.2,.2],[134,1503,-86,1.6,1],[156,1441,-92,4,4],[166,1391,-88,5.8,4],[190,1374,-86,.3,.16]],
    [[146,1587,-78,1,1],[161,1553,-89,2,2],[158,1508,-95,2,1.7],[178,1463,-101,1.2,1],[188,1445,-94,.1,.12]],
    [[131,1537,-12,1,1],[137,1489,-7,2.9,2],[159,1437,-18,5,3],[175,1394,-25,4,2],[159,1367,-37,.13,.13]],
    [[124,1551,-115,1,1],[123,1505,-133,5,3],[144,1466,-130,5,4],[158,1416,-128,4,3],[151,1381,-124,.1,.1]],
    [[122,1554,-98,.4,.4],[127,1510,-133,2,1.8],[135,1474,-139,2.7,2],
      [147,1437,-157,3.8,3.6],[153,1405,-151,5,4],[150,1388,-131,3.3,3],[139,1389,-117,.15,.15]],
    [[150,1552,-60,.5,.5],[160,1504,-38,1.4,1],[188,1466,-34,1.2,.85],[208,1430,-53,1,1],[189,1401,-66,.14,.1]],
    [[118,1490,-98,.2,.2],[93,1442,-86,2.7,2],[85,1416,-77,2.4,1.7],[95,1393,-68,.1,.1]],
    [[158,1435,-45,1,1],[155,1396,-53,7,5],[143,1369,-63,8,6],[146,1344,-69,6,5],[164,1334,-77,4,3],[182,1340,-84,.12,.13]]
  ]
  for(const [i,points] of [...curls,...echo].entries()){
    const path=points.map(([x,y,z,...v],j)=>{
      const fade=smooth(1540,1320,y)
      const taper=1-.18*smooth(1610,1460,y)
      const lean=smooth(1580,1470,y)*smooth(1360,1460,y)
      // A twist through the waist brings the outside locks over the front,
      // then uncoils under gravity before the short turned tips.
      const bend=smooth(1600,1520,y)*smooth(1355,1420,y)
      const phi=((y-1446)*.035+.64*sin(i*1.4)+s*.18)
      const sway=(i<8?7.4:4.8)*bend
      x+=sway*sin(phi)+1.5*bend*s*cos(i+.67)
      z+=sway*(.85*cos(phi)+.7*sin(i*1.31))
      // The terminal flick in depth is independent of the painted
      // silhouette. It opens up the hooks in profile, even in motion.
      const hook=([26,-8,-34,13,-21,-24,28][i]||0)*smooth(1420,1340,y)
      const flick=([-.47,-1,-1.35,.08,1,-1.16,1][i]||0)*27*Math.max(0,(j-points.length+3)/2)**2
      return [s*(x-lean*8+cos(i*2)*5*fade)+fade*3*cos(i+.2),y+fade*4*s*sin(i+.63)+(i===5?7:i===2?5:0)*smooth(points.length-3,points.length-1,j),z+fade*3*s+hook+flick,v[0]*taper,v[1]*taper]
    })
    const rear=i===4||i===5||i===6||i===14||i===15
    lock(batch,path,{palette:fire,seed:1.72*i+s*.37,depth:i===0?.09:i===4?.10:0,
      flash:1586+sin(1.8*i)*7,normal:[s*.22,.25,rear?-1:1],roll:s*(.28-.67*sin(i)),
      steps:i<8?42:32,rings:i<8?26:12})
  }
}

function ellipsoid(batch,center,radii,color){
  const c=V(...center),scale=V(...radii)
  batch.surface(18,12,t=>u=>{
    const a=TAU*u,b=.005+t*(PI-.01)
    const p=V(sin(a)*sin(b),cos(b),cos(a)*sin(b)).multiply(scale).add(c)
    return [p,color.clone().multiplyScalar(.71+.29*smooth(1,.3,t))]
  },true)
}

// Two separate silk loops folded around a pinched knot, with short tails.
function bow(batch,s){
  const knot=V(100*s,1589,-14)
  const teal=paint(0x32afaf),light=paint(0xa3fff8),dark=paint(0x086179)
  const satin=(u,t,strength)=>teal.clone().lerp(dark,.064+.71*strength)
    .lerp(light,.21*bell((u-.28)/.10)*smooth(.03,.35,t))
  for(const top of [true,false]){
    const axis=top?V(.016*s,.98,-.21):V(.51*s,-.54,.68)
    const side=top?V(.74*s,.22,.72):V(.76*s,.74,.25)
    side.addScaledVector(axis,-axis.dot(side)).normalize()
    const normal=axis.clone().cross(side).normalize().multiplyScalar(s)
    batch.surface(18,26,t=>u=>{
      // The loop has an actual opening when seen from the side.
      const phi=t*PI,w=2*u-1,width=mix(6,24,sin(phi))-(top?20:0)*Math.pow(sin(phi),5)
      const run=(top?77:61)*sin(phi)
      const crease=bell(w/.29)*bell((t-.16)/.15)
      const p=knot.clone().addScaledVector(axis,run-3*w*w*sin(phi))
       .addScaledVector(side,w*width)
       .addScaledVector(normal,8*sin(2*phi)+4.6*(1-w*w)*sin(phi)-7*crease)
      const ink=.50*smooth(.49,.75,t)+.62*crease+.17*w*w
      return [p,satin(u,t,ink)]
    },s>0,false)
  }
  // The reverse loop and cinching band cradle the root of the ponytail.
  const anchor=V(87*s,1587,-77)
  const silk=paint(0x149d9e)
  sweep(batch,[[103*s,1588,-7,8,7],[96*s,1601,-40,10,8],[90*s,1587,-76,8,7],
    [87*s,1563,-73,9,8],[92*s,1557,-34,8,7],[101*s,1583,-8,7,7]],
    (p,r,f)=>silk.clone().lerp(dark,.1+.3*r*r),{normal:[s,.3,.1],steps:30,rings:12})
  batch.surface(16,24,t=>u=>{
    const w=2*u-1,phi=t*PI,span=sin(phi)
    const crease=bell(w/.37)*bell((t-.22)/.13)
    const p=anchor.clone().add(V(
      -s*(7*span+w*(6+11*span)),
      -52*span+6*w+4*w*w*span,
      -23*span+8*sin(2*phi)+6*crease+w*(7+7*span)+4*w*w*span))
    return [p,satin(u,t,.21+.35*smooth(.42,1,t)+.36*crease)]
  },s>0,false)
  ellipsoid(batch,[anchor.x,anchor.y,anchor.z],[11,13,9],paint(0x18b3ac))
  for(const fold of [-1,1]){
    batch.surface(14,12,t=>u=>{
      const w=2*u-1,h=t*(64+7*w*fold)
      const p=knot.clone().add(V(s*(h*.21+fold*(4+8*t)+sin(t*PI)*5),-h,h*fold*.49-9))
      p.add(V(w*9*s,3*w*fold,w*14+6*bell(w/.52)))
      return [p,satin(u,t,.48*bell(.72*w+.44*fold)+.27*(1-t))]
    },s<0,false)
  }
  ellipsoid(batch,[knot.x,knot.y,knot.z],[10,12,11],paint(0x1ab7b5))
}

function pins(batch,bangs){
  // Sample the outer envelope of the actual locks so the clips follow
  // the fringe instead of standing upright on an imaginary flat card.
  const {positions:p,indices:f}=bangs
  function surface(x,y){
    let front=-Infinity
    for(let i=0;i<f.length;i+=3){
      const a=3*f[i],b=3*f[i+1],c=3*f[i+2]
      const u=x*.001-p[a],v=y*.001-p[a+1]
      const ax=p[b]-p[a],ay=p[b+1]-p[a+1],bx=p[c]-p[a],by=p[c+1]-p[a+1]
      const det=ax*by-ay*bx
      if(Math.abs(det)<1e-13)continue
      const s=(u*by-v*bx)/det,t=(ax*v-ay*u)/det
      if(s<0||t<0||s+t>1)continue
      front=Math.max(front,(1-s-t)*p[a+2]+s*p[b+2]+t*p[c+2])
    }
    return front*1000
  }
  function seat(x,y,r){
    const slope=Math.max(-.69,Math.min(.69,-x/125))
    const lean=(1570-y)*.002
    let z=0
    for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++){
      const u=i*r/4,v=j*r/4
      if(Math.hypot(i,j)>5.7)continue
      z=Math.max(z,surface(x+u,y+v)-slope*u-lean*v)
    }
    return (u,v,h)=>[x+u,y+v,z+u*slope+v*lean+h]
  }
  const pad=seat(-64,1548,15)
  for(const s of [-1,1]){
    const c=paint(0x202233)
    const outline=[-1,-.93,-.5,0,.5,.93,1].map(t=>{
      const p=pad(t*(s>0?16:11),s*t*(s>0?9:15),1+1.55*s+1.2*(1-t*t))
      return [...p,Math.abs(t)>.96?.4:1.9,Math.abs(t)>.96?.3:1.85]
    })
    sweep(batch,outline,(p,r,f)=>c.clone().lerp(paint(0x797486),.54*bell((r-.44)/.24)*Math.max(0,f)),{steps:20,rings:10})
  }
  for(const high of [true,false]){
    const place=seat(high?52:57,high?1579:1553,14)
    const radius=high?14.4:13.1
    const gradient=swatch(high?[
      [-1,0xf58623],[-.52,0xffd640],[-.22,0xf66077],[.24,0x4b77f9],[.75,0x0bafff],[1,0x64cffa]]:
      [[-1,0x04708d],[-.23,0x0fd6c5],[.26,0x55ddab],[.66,0xffac53],[1,0xfb4043]])
    batch.surface(64,16,t=>u=>{
      const a=TAU*u-.07
      const radial=t+.002
      const r=radial*radius*(1-.58*Math.pow(Math.abs(sin(4*PI*u)),.68))
      const x=r*cos(a),y=r*sin(a),h=4.9-2*radial-2.2*smooth(.94,1,radial)
      const c=ramp(gradient,(y-.74*x)/radius)
      if(high)c.lerp(paint(0xff5450),smooth(.04,.46,x/radius)*smooth(-.09,.24,y/radius))
      c.lerp(paint(0xfffbe2),.59*bell((radial-.70)/.09)*bell((sin(a)-.83)/.25))
      c.lerp(paint(0xd6a34c),smooth(.875,.978,t))
      return [V(...place(x,y,h)),c]
    },true)
  }
}

export function hair(ctx){
  const scalp=new Batch(),fringe=new Batch(),ribbons=new Batch(),clips=new Batch()
  crown(scalp);bangs(fringe);pins(clips,fringe)
  const emit=(name,batch,weights='Head',roughness=.48,metalness=0)=>
    ctx.add(name,batch.build(),0xffffff,weights,{roughness,metalness})
  emit('Hair • gathered crown',scalp)
  emit('Hair • apricot fringe',fringe)
  for(const s of [-1,1]){
    const bone=s>0?'Left':'Right'
    const veil=new Batch(),tail=new Batch()
    side(veil,s);pony(tail,s);bow(ribbons,s)
    emit('Hair • cheek lock '+bone,veil,(x,y)=>{
      const tip=.68*smooth(1.525,1.375,y)
      return {Head:1-tip,[bone+'Temple']:tip}
    })
    emit('Hair • sunset tail '+bone,tail,(x,y)=>{
      const follow=smooth(1.58,1.455,y),tip=.92*smooth(1.493,1.365,y)
      return {Head:1-follow,[bone+'Bob']:follow*(1-tip),[bone+'BobTip']:follow*tip}
    })
  }
  emit('Ribbon • twin bows',ribbons,'Head',.33)
  emit('Clips • X and two stars',clips,'Head',.29,.28)
}

export { Batch, sweep, ramp, swatch, smooth, sample }
