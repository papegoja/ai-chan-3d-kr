// Hair paths in bind-pose millimetres. +X is the character's left.
// Each lock carries a continuous longitudinal rail for the silk shader.
import {Vector3,Color} from 'three'
import {Batch,sweep,ramp,swatch,smooth,sample} from '../../geminichan/model/hair.mjs'
const {sin,cos,PI,abs}=Math,turn=2*PI
const V=(...args)=>new Vector3(...args)
const pearl=swatch([[884,0xeee0d2],[1012,0xf0e4dc],[1110,0xd4bdb1],[1250,0xeddcd1],
  [1390,0xd1b3a5],[1450,0xeacfc2],[1560,0xf5e1d7],[1636,0xdfc9bf],[1664,0xf3e8df]])
const apricot=swatch([[890,0xd58d75],[1050,0xffc497],[1190,0xe3906b],[1345,0xffc9a4],[1490,0xcd7f68]])
const glint=new Color(0xfff8e8),ink=new Color(0x6f4b4c)
const bell=x=>Math.exp(-x*x)
const radial=p=>V(p.x,(p.y-1525)*.75,p.z-10).normalize()
function lock(batch,points,{seed=0,shade=0,palette=pearl,fine=false,...shape}={}){
  sweep(batch,points,(p,r,f,t,u)=>{
    const a=u*turn,b=seed+.61*sin(4*t+seed)
    const channel=cos(a*7+b)*.048+cos(a*11-b)*.025
    const root=smooth(1590,1648,p.y)*bell((p.x+12)/17)
    const low=.42*(1-abs(f))**2+.16*smooth(.25,-.36,f)+shade+.27*root
    const color=ramp(palette,p.y).lerp(ink,Math.min(.94,low)).multiplyScalar(1+channel)
    const band=p.y-1567-.0045*p.x*p.x+6*r+4*sin(a*6+b)+2*sin(a*9)
    const sky=bell((band/7)**2)*smooth(.42,.96,f)*(.74+.24*sin(a*4+b))
    const thread=bell((r-.28-.10*sin(5*t+seed))/.095)+.67*bell((r+.54-.08*cos(4*t+b))/.09)
    return color.lerp(glint,Math.min(1,sky+.13*thread*smooth(.05,.26,t)*smooth(1,.74,t)+(fine?.14:0)))
  },{steps:fine?32:42,rings:fine?7:22,ridges:fine?0:.052,...shape})
}
function cap(batch){
  batch.surface(96,38,t=>u=>{
    const a=u*turn,limit=1.19+.52*smooth(.86,.04,cos(a))+.9*smooth(.1,-.84,cos(a))
    const b=.004+t*limit
    const p=V(sin(a)*sin(b)*101,1528+121*cos(b),8+cos(a)*sin(b)*103)
    return [p,ramp(pearl,p.y).lerp(ink,.25+.46*t)]
  },true)
  for(const s of [-1,1]){
    // The part runs from the hairline towards the back, feeding a fan
    // that divides into the plait and the long underlying curtains.
    for(let i=0;i<12;i++){
      const a=-.82+i*.207,points=[]
      for(let j=0;j<=9;j++){
        const t=j/9,angle=a+.03*sin(PI*t+i)
        const b=-.015+t*(1.72+.22*sin(a))
        const v=V(s*sin(b),cos(angle)*cos(b),-sin(angle)*cos(b))
        const x=v.x*110-11*(1-t)+s*4*sin(PI*t)
        const p=V(x,1529+123*v.y+3*bell((t-.18)/.16),8+105*v.z)
        if(t>.63){
          const k=smooth(.63,1,t)
          p.y-=k*(66+36*sin(a))
          // Turn the short ends under the gathered hair, away from the
          // bright lining beside the ear.
          const under=k*k*smooth(.35,1.05,a)
          p.z-=k*46+under*61
          p.x-=s*(k*(20+22*sin(a))-under*9)
        }
        points.push([...p.toArray(),(j===0?15:j===9?1:17+3*cos(PI*t)),j===9?.3:6.4])
      }
      lock(batch,points,{seed:i+2*s,shade:.014*i,normal:radial,steps:30,rings:16})
    }
    // Sweep the sections above the ear back into the start of the braid.
    // Stagger their turns so the strand directions converge at the plait.
    for(let i=0;i<4;i++){
      const d=i*9
      lock(batch,[[-10,1641,54-d,4,2],[39*s,1644-i,54-d,13,6],
        [80*s,1616-i*2,53-d,16,6],[105*s,1572+i*4,47-d,17,7],
        [(115-i)*s,1529+i*6,24-d,15-i,6],[111*s,1512+i*6,-9-d*.88,14-i,5],
        [94*s,1511+i*5,-45-d*.5,9,4],[80*s,1515+i*4,-68,.1,.09]],
        {normal:radial,seed:17+i*s,steps:48,shade:.012*i})
    }
  }
}
// Sculpt the fringe by its two outlines. A width measured on a ring
// normal to the path flares when a bang turns. Here the cut edge and
// painted filaments can turn independently at the last few millimetres.
// Rows specify left/right x, height, centre depth, half thickness,
// then the vertical and depth slope across the section.
function fringe(b){
  const panels=[
    // The heavier side turns round the cheek. The finer layer behind
    // it points down at the lid, leaving the lash tip free.
    [[-17,-6,1635,67,3,0,0],[-54,-12,1620,86,7,11,6],[-74,-33,1583,105,10,8,8],
      [-83,-50,1545,105,11,6,8],[-88,-62,1518,100,8,3,8],[-84,-73,1490,94,4,0,4],[-62,-61.8,1467,92,.1,0,0]],
    // The comb holds back a longer, oblique section on the other side.
    [[-12,-5,1635,68,2,1,0],[-1,39,1619,85,7,-10,-6],[5,65,1583,103,9,-10,-11],
      [23,76,1544,101,9,-9,-11],[39,76,1523,100,6,-6,-9],[53,72,1511,97,3,-3,-3],
      [61,71,1507,94,1.6,-.5,-1],[72,72.3,1501,92,.12,0,0]],
    [[-12,-5,1635,70,2,0,0],[3,33,1623,85,5,-7,-4],[22,56,1597,101,7,-4,-7],
      [44,75,1555,98,7,-8,-9],[60,83,1527,87,5,-6,-9],[76,76.3,1491,83,.1,0,0]],
    [[-12,-5,1635,71,2,0,0],[-38,-12,1611,99,6,6,4],[-54,-27,1577,115,7,5,5],
      [-63,-39,1540,111,8,2,5],[-60,-44,1518,107,4,1,3],[-52,-51.8,1506,104,.08,0,0]],
    // The centre fan rolls across the bridge. Three tips release at
    // different heights so a sliver of skin separates them in profile.
    [[-11,-4,1636,72,2,0,0],[-28,13,1616,99,7,1,2],[-32,21,1580,115,9,2,2],
      [-32,19,1548,117,9,2,1],[-24,12,1518,120,8,2,1],[-15,10,1502,119,6,0,0],
      [-5,9,1494,117,3.2,1,0],[3,10,1489,115,1.5,1.5,0],[14,14.2,1484,114,.09,0,0]],
    [[-10,-4,1634,75,1,0,0],[-32,-12,1608,105,6,1,3],[-34,-18,1577,122,6,0,2],
      [-33,-15,1540,124,6,3,1],[-30,-11,1518,123,5,2,1],[-23,-9,1502,118,3,1,-1],
      [-14,-6,1493,118,2,1,0],[-7,-6.85,1487,116,.08,0,0]],
    [[-10,-4,1635,68,1,0,0],[3,20,1612,93,4,-2,-2],[12,24,1585,108,4,-2,-2],
      [13,22,1555,118,4,0,-2],[12,19,1528,120,3,0,-1],[11,14,1508,119,1,0,0],[12,12.2,1498,118,.1,0,0]]
  ]
  // All seven sections meet the same off-centre part.
  for(const rows of panels)for(const row of rows){
    const root=smooth(1550,1635,row[2])
    row[0]+=5*root
    row[1]+=5*root
    row[2]-=3*root
  }
  const surface=(rows,t,u)=>{
    const [l,r,y,z,d,dy,dz]=sample(rows,t)
    const cross=Math.sqrt(Math.max(0,1-u*u))
    return V((l+r+(r-l)*u)*.5,y+dy*u,z+dz*u+d*cross)
  }
  panels.forEach((rows,k)=>{
    b.surface(44,63,t=>{
      const [l,r,y,z,d,dy,dz]=sample(rows,t)
      return u=>{
        const a=turn*u,q=cos(a),f=sin(a),phase=6*a+.47*sin(5*t+k)
        const p=V((l+r+(r-l)*q)*.5,y+dy*q,z+dz*q+f*d*(1+.029*sin(phase)+.009*cos(2*phase)))
        const dark=.54*(1-abs(f))**2+.23*smooth(.1,-.4,f)+.38*bell(t/.133)+.09*smooth(.76,1,t)
        const c=ramp(pearl,p.y).lerp(ink,dark).multiplyScalar(.961+.041*sin(phase)+.021*cos(a*13+t))
        const streak=bell((q+.48-.06*sin(3*t))/.056)+.62*bell((q-.26-.13*sin(4*t+k))/.069)
        const ridge=p.y-1565-.0048*p.x*p.x-5*abs(sin(phase))+.86*cos(2*phase)
        const sky=bell((ridge/(4.5+3*sin(phase+k)))**2)*smooth(.29,.96,f)
        c.lerp(glint,Math.min(1,.78*sky+.25*streak*bell((t-.53)/.32)))
        return [p,c]
      }
    })
    // Offset the secondary cuts from their own parent surface. Some end
    // at the brow, some float away from the lower edge and cross the tip.
    const split=(start,end,q0,q1,width,dx,dy,bow)=>{
      const strand=Array.from({length:14},(_,j)=>{
        const v=j/13,t=start+(end-start)*v
        const u=q0+(q1-q0)*smooth(0,1,v)
        const p=surface(rows,t,u),release=smooth(.45,1,v)
        p.x+=dx*release+bow*sin(PI*v)
        p.y+=dy*release
        p.z+=.65*sin(PI*v)+2.35*release
        const w=.062+width*sin(PI*v)**.89
        return [...p.toArray(),w,w*.48]
      })
      lock(b,strand,{seed:k+q0,shade:.024,steps:48,rings:width>2?12:7})
    }
    if(k<4)split(.035,.86,-.13,-.79,.93,-2,-1,-1.9)
    if(k<3)split(.013,.93,.13,.81,.92,3,1,1.9)
    if(k===4){
      split(.04,.92,-.52,.67,2.15,5,1,-4.5)
      split(.12,.84,.47,.95,1.46,0,6,2)
      split(.08,.89,-.23,-.86,1.9,-5,-1,-2.3)
    }
    if(k===5)split(.03,.91,-.7,-.84,1.65,-4,-1,-2.7)
    if(k===6)split(.04,.9,.19,-.1,1.4,1,-1,2.5)
    if(k===1)split(.066,.85,-.75,-.88,2.5,-5,-2,-2.8)
    if(k===3)split(.07,.97,.62,.79,2.6,8,-2,1.7)
    if(k===0)split(.16,.91,.63,.68,2.1,-3,11,1.5)
  })
  for(const s of [-1,1]){
    const mirror=p=>p.map(([x,...rest])=>[x*s,...rest])
    // Overlapping root arches separate the dark part from the fringe.
    for(let i=0;i<4;i++){
      const offset=6*i
      lock(b,[[-6,1628+4*i,68-offset,4,2],[-5+18*s,1642+2.95*i,65-offset,12,5],
        [-3+43*s,1631+2.38*i,69-offset,16,6],[s*(66+5*i)-4,1612,75-offset,16,6],
        [s*(91+4*i),1564,73-offset,13,6],[s*(105+1.6*i),1514,48-offset,11,5],
        [s*108,1488+i*4,24-offset,7,3],[s*97,1488+i*6,2-offset,.1,.1]],
        {normal:radial,seed:2*i+3*s,shade:.035*i,steps:45})
    }
    lock(b,[[-11,1637,64,2,1],[-11+27*s,1635,85,4.8,2.5],
      [s*58-8,1609,96,6.5,3],[s*86-7,1552,97,4.2,2.7],[s*83-6,1506,90,.1,.1]],
      {normal:radial,seed:6+s,steps:42})
    // Leave the end of the lash visible between the temple curl and its fine strands.
    const temple=mirror([[31,1624,72,7,4],[62,1598,92,17,8],[84,1547,90,16,8],
      [91,1508,84,13,7],[s<0?81:84,1473,89,9,5],[s<0?49:56,s<0?1461:1449,94,.1,.06]])
    lock(b,temple,{seed:s,normal:[s*.26,0,1]})
    for(let j=0;j<3;j++)lock(b,temple.map(([x,y,z,w,h],i)=>{
      const v=i/5
      const flick=smooth(.52,1,v)*(j-1)
      return [x+s*((j-1)*w*.86+5*flick),y-8*flick,z+h*.8+3,w*.129,h*.15]
    }),{fine:true,seed:j*s,steps:44})
    if(s<0){
      lock(b,[[-64,1610,77,2,1],[-92,1568,83,12,6],[-99,1512,87,14,8],
        [-92,1478,92,10,6],[-74,1462,94,5.3,3],[-54,1450,98,.08,.07]],{seed:4})
      lock(b,[[-42,1631,78,.6,.5],[-89,1588,79,2.1,1.7],[-126,1520,78,2.9,1.55],
        [-133,1498,69,2.45,1.25],[-122,1483,63,1.4,1],[-95,1502,57,.06,.05]],{fine:true,steps:47})
      lock(b,[[-54,1611,77,.8,.3],[-97,1550,94,2.2,1.7],[-104,1488,88,2,1.5],[-89,1450,90,1.4,1],[-64,1430,95,.08,.07]],{fine:true,steps:42})
    }
    // Offset curls lift free of the larger temple lock. Their roots
    // stay within the crown, leaving the cheek silhouette fine and airy.
    lock(b,mirror([[47,1618,72,1,1],[79,1589,91,3.9,2.6],[98,1522,92,6,3],
      [96,1481,95,5,2],[79,1452,99,3,1.4],[s<0?54:64,1434,100,.08,.08]]),{seed:7+s,steps:44})
    if(s<0){
      lock(b,[[-58,1598,85,1,.6],[-92,1564,93,1.45,.8],[-117,1516,92,1.28,.72],
        [-118,1470,86,1.22,.71],[-92,1436,86,.74,.52],[-67,1426,90,.09,.05]],{fine:true,steps:52})
    }
  }
}

// The two loose forelocks hang in front of the shoulders. Bind their
// lower sections to the blouse rather than dragging them with the chin.
function frames(b){
  for(const s of [-1,1]){
    const mirror=p=>p.map(([x,...rest])=>[s*x,...rest])
    // The longer lock turns beneath the lapel. On the flower side
    // the hair narrows through the collar and parts above the quill.
    const stem=[[36,1626,60,5,3],[70,1595,82,15,8],[95,1542,77,15,9],
      [99,1485,65,12,7]]
    const curl=s<0?[...stem,[91,1432,63,11,6],[78,1384,83,8,5],
      [81,1351,102,8,4.5],[92,1325,111,9.5,5],[94,1306,114,9,4.8],
      [87,1289,114,7.5,4],[73,1282,114,4,2.3],[59,1284,112,.09,.06]]:
      [...stem,[87,1432,63,9,5],[68,1384,86,6.6,4],[54,1355,105,4.5,2.7],
      [51,1338,111,2.6,1.56],[55,1327,112,1.35,.93],[63,1327,112,.08,.06]]
    lock(b,mirror(curl),{seed:s*2,steps:85,roll:s*.47})
    const outside=[[89,1576,45,.6,.4],[107,1510,53,10,6],[111,1455,61,8,5]]
    const loose=s<0?[...outside,[99,1409,67,5,3],[90,1373,83,3,2],
      [92,1343,98,2.4,1.5],[105,1317,107,2.1,1.2],
      [106,1292,111,1.5,.8],[97,1279,112,1,.72],[85,1275,110,.1,.1]]:
      [...outside,[97,1424,63,3.8,2],[85,1393,78,1.8,.92],[82,1371,87,1.35,.83],
      [76,1356,100,.91,.66],[64,1348,105,.09,.06]]
    lock(b,mirror(loose),{steps:68,seed:4})
    const inside=[[88,1528,65,.8,.4],[92,1463,69,3,1.6],[79,1413,82,3.2,1.5]]
    const split=s<0?[...inside,[67,1379,95,2.4,1.6],[72,1355,105,2.7,1.5],
      [81,1330,112,3.1,1.8],[82,1310,115,3.7,1.9],
      [76,1298,116,2.5,1.3],[62,1292,115,.07,.06]]:
      [...inside,[61,1377,95,2.4,1.4],[47,1353,108,1.4,.78],
      [43,1338,114,.72,.48],[48,1329,115,.08,.06]]
    lock(b,mirror(split),{seed:8,steps:61,roll:s*.57})
    lock(b,mirror(curl.map(([x,y,z,w,h],i)=>[x+w*.74+5*sin(i*1.56),y-3+4*cos(.91*i),z+5,w*.14,h*.17])),
      {seed:s,fine:true,steps:73})
    // The shortest inward curl separates from the long wave below
    // the jaw. Its point rests clear of the collar through head turns.
    lock(b,mirror([[87,1504,58,.65,.48],[83,1458,66,3.3,1.95],
      [74,1423,79,3.1,1.6],[60,1400,87,1.8,1.2],[48,1391,90,.08,.06]]),
      {steps:37,seed:3+s})
    lock(b,mirror([[81,1545,65,.3,.2],[108,1490,59,1.1,.9],[119,1447,51,1.2,1.1],
      [112,1415,54,1.1,.9],[94,1382,76,.9,.6],[83,1342,105,.1,.08]]),
      {fine:true,steps:50})
  }
}
// Fit every layer to one shared crown before calculating normals. Leave
// the eyes, brow and the lower waves untouched by the trim.
function trim(batch){
  const a=batch.positions
  for(let i=0;i<a.length;i+=3){
    const x=a[i]*1000,y=a[i+1]*1000,z=a[i+2]*1000
    const temple=smooth(1370,1550,y)
    const crown=smooth(1530,1650,y)
    a[i]*=1-(.099*temple+.036*crown)*smooth(47,100,abs(x))
    const part=bell((x+10)/17)*bell((z-9)/24)
    a[i+1]-=.005*crown+smooth(1600,1650,y)*(.002*smooth(16,72,z)+.0026*part)
    a[i+2]*=1-.063*crown
  }
  return batch.build()
}
function comb(ctx){
  const b=new Batch()
  const bar=(x,y,dx,dy)=>{
    const path=Array.from({length:9},(_,i)=>{
      const t=i/8,u=x+t*dx,v=y+t*dy
      return [u,v,109.4-.57*(u-58)+.17*(1582-v),i===0||i===8?.45:1.67,1.3]
    })
    sweep(b,path,(p,r,f)=>new Color(0xbe8134).lerp(glint,.83*bell((r-.32)/.46)),{rings:10,steps:12})
  }
  bar(34,1575,30,-15);bar(36,1554,24,27)
  ctx.add('Pins • crossed gold',trim(b),0xffffff,'Head',{metalness:.58,roughness:.25})
}

// A pair of three-strand plaits joins at the nape. Each strand passes
// over its neighbour on alternating sides at a crossing.
function braid(b){
  // Brush a second layer over the part towards the two gathered sections.
  for(const s of [-1,1])for(let i=0;i<6;i++){
    const x=i*14,y=i*i*.92
    lock(b,[[s*(x*.53)-11,1645-y,16,5,3],[s*(x*.78)-8,1647-y,-35,14,7],
      [s*x-5,1613-y,-83+4*i,17,7],[s*x,1555,-106+1.52*i*i,18,8],
      [s*x*.75,1502,-110+i*i,15,7],[s*x*.36,1453,-114,1,.5]],
      {normal:radial,seed:i+s,steps:36,rings:18})
  }
  // Loose sections follow the curve of the skull into the gathered hair.
  for(const s of [-1,1])for(let j=0;j<5;j++){
    const f=j/4
    const arc=[[-11,1648-18*f,4+50*f,3,2],[24*s-7,1648-2*f,-22+53*f,12,7],
      [s*(40+27*f),1629-3*f,-67+46*f,13,7],[s*(44+45*f),1591-4*f,-95+41*f,14,7],
      [s*(44+46*f),1536,-107+47*f,12,6],[s*(31+43*f),1494+39*f,-112+37*f,8,4],
      [s*(24+37*f),1462+43*f,-102+29*f,.1,.1]]
    lock(b,arc,{seed:1.3*j+s,normal:radial,steps:42,rings:16})
  }
  const plait=(guide,w,start,end)=>{
    for(let k=0;k<3;k++){
      const path=Array.from({length:53},(_,i)=>{
        const t=i/52,[x,y,z,dx,dy]=guide(t),a=turn*(start+(end-start)*t+k/3)
        const scale=w*(1-.27*t)*(.16+.84*smooth(0,.08,t)*smooth(1,.91,t))
        return [x+dx*scale*sin(a),y+dy*scale*sin(a),z-scale*.47*sin(2*a),scale*.74,scale*.64]
      })
      lock(b,path,{steps:114,rings:18,normal:[0,0,-1],seed:k})
    }
  }
  for(const s of [-1,1]){
    plait(t=>[s*(98-89*t),1560-106*t,-36-81*sin(t*PI/2)-5*sin(t*PI),.75,-s*.65],15,.05,1.68)
  }
  // A narrow three-strand plait shows between the temple and the shoulder.
  plait(t=>[91+15*t-5*sin(PI*t),1490-126*t,25+17*t,1,0],4.25,.1,2.65)
  plait(t=>[0,1467-192*t,-125-61*t,1,0],22,0,2.36)
}
function cascade(b,s){
  // The control points give centre, half-width and optional depth.
  // Three layers descend from the nape
  // with a warm lining, pearl waves and loose outer coils.
  // Move the crests on either side independently, keeping the roots at
  // the braid and the two sides of the clasp seated together.
  const lining=swatch([[965,0xe7b290],[1080,0xffcba8],[1160,0xeaa286],
    [1210,0xeeb193],[1295,0xecdbcb],[1390,0xd9b3a3],[1530,0xe6c4ae]])
  function fall(path,id,{warm=false,outer=false,roll=.55,shade=0,fine=false}={}){
    const phase=id*2.39,seed=phase+s*.43
    const points=path.map(([x,y,z,w,d])=>{
      const free=smooth(1430,1090,y),a=phase+y*.014
      return [s*(x+s*free*(9*sin(a)+6*cos(phase))),
        y+s*free*(16*cos(phase)+9*sin(a)),z+free*s*8*sin(a+.4),
        w*(1-.15*free),d??w*(.48+.075*cos(phase))]
    })
    lock(b,points,{seed,palette:warm?lining:pearl,shade,fine,roll:s*roll*1.15,
      steps:Math.max(48,points.length*(fine?5:7)),rings:fine?8:18,
      normal:outer?[s*.62,0,1]:[s*.18,0,-1]})
  }
  // Interior folds continue down behind the braid. The ochre ribbons
  // show through at the inside of each bend, stopping short of its lip.
  for(let i=0;i<4;i++){
    const u=i/3,off=[-9,16,-17,10][i],end=[1044,1091,1039,1077][i]
    const x=17+u*121
    fall([[10+u*67,1562,-62+32*u,12],[14+u*70,1471,-84+37*u,23],
      [15+u*75,1389,-104+31*u,24],[21+u*76,1323,-130+20*u,21],
      [x-9,1260+off,-146,23],[x+16,1196+off,-152,20],[x-6,1139+off,-142,16],
      [x-12,1105+off,-151,13],[x+10,end+24,-154,10],
      [x+9,end,-142,5],[x-11,end-5,-132,.12]],i,{warm:i===1||i===3,shade:.12,roll:-.49})
  }
  // The wide outside face of each wave narrows and rolls onto its edge
  // before the tip turns back. Adjacent ends leave different sized gaps.
  fall([[10,1568,-58,10],[16,1472,-98,22],[21,1382,-128,25],[31,1315,-155,22],
    [55,1250,-177,20],[70,1203,-180,18],[61,1164,-177,15],
    [35,1116,-172,12],[39,1070,-186,9],[57,1046,-187,6],[77,1053,-174,.1]],4)
  fall([[37,1562,-59,10],[38,1487,-85,22],[42,1392,-121,24],[60,1310,-156,23],
    [94,1247,-182,26],[94,1207,-206,20],[66,1156,-203,21],[65,1118,-192,18],
    [89,1079,-181,15],[96,1048,-168,12],[83,1025,-152,8],
    [59,1025,-143,4],[52,1043,-146,.09]],5,{roll:-.88})
  fall([[55,1544,-40,11],[62,1470,-78,24],[72,1380,-107,25],[87,1323,-138,26],
    [121,1257,-161,22],[126,1207,-170,17],[109,1160,-187,16],
    [115,1122,-199,14],[139,1093,-197,12],[140,1060,-173,8],[121,1049,-156,4],
    [106,1059,-142,.12]],6,{roll:.84})
  fall([[77,1541,-32,12],[84,1488,-61,22],[92,1406,-91,21],[108,1345,-131,20],
    [141,1290,-171,23],[150,1240,-190,21],[128,1194,-203,19],[93,1150,-216,14],
    [87,1113,-221,11],[96,1088,-214,7],[111,1082,-199,3],[121,1094,-189,.1]],7,{roll:-.45})
  fall([[69,1500,-55,9],[88,1421,-78,16],[91,1352,-101,18],[116,1300,-116,18],
    [153,1253,-145,20],[165,1212,-169,18],[150,1161,-179,15],
    [150,1124,-169,11],[164,1104,-151,8],[179,1102,-143,4],[194,1115,-138,.1]],8,{roll:.8})
  // A few slender sections split off within a bend instead of following
  // the silhouette all the way to its end.
  fall([[50,1412,-99,2],[71,1321,-151,7],[104,1250,-187,10],[110,1200,-194,10],
    [90,1155,-198,8],[79,1118,-194,6],[99,1088,-178,.1]],9,{warm:true})
  fall([[81,1422,-80,4],[126,1328,-141,3.7],[169,1261,-176,2.7],[158,1205,-190,2],
    [126,1169,-205,1.4],[112,1148,-199,.09]],10,{fine:true})
  // Unbraided centre. One long reverse curl is threaded between two
  // shorter twists. Keep the clasp visible when the hair swings out.
  const stem=[[7,1458,-109,11],[12,1396,-139,17],[10,1332,-155,17],[8,1284,-178,12,9]]
  fall([...stem,[17,1235,-187,15],[24,1194,-191,20],[13,1151,-194,16],
    [1,1118,-197,12],[13,1071,-203,11],[34,1051,-199,7],[49,1058,-185,.1]],11,{shade:.08})
  const tail=s>0?
    [[11,1244,-194,17],[-9,1194,-213,15],[11,1147,-226,20],[39,1105,-236,16],
      [36,1072,-233,13],[13,1048,-219,9],[-10,1045,-202,4],[-19,1058,-188,.1]]:
    [[7,1248,-190,17],[24,1209,-209,17],[25,1160,-216,18],[3,1109,-209,16],
      [6,1068,-212,13],[27,1022,-196,9],[52,1011,-183,5],[63,1030,-171,.1]]
  fall([...stem,...tail],12,{roll:.44})
  fall([...stem,[17,1237,-193,6],[36,1194,-207,5],[28,1143,-215,4],
    [4,1080,-228,3],[32,1027,-214,1.5],[67,1039,-199,.1]],13,{fine:true})
  fall([[19,1346,-131,4],[41,1285,-172,6],[58,1233,-194,7],
    [48,1183,-207,6],[40,1136,-210,5],[63,1086,-204,4],
    [64,1048,-191,2.5],[52,1031,-182,.1]],24,{warm:true})
  fall([[59,1409,-103,1],[72,1325,-155,2],[110,1251,-196,2.5],
    [99,1204,-218,2.1],[75,1151,-217,1.9],[90,1101,-215,1.4],
    [120,1087,-202,.08]],25,{fine:true})
  // Warm wisps just behind the ears. Their lower halves fall towards
  // the nape, leaving the upper sleeves room to rotate.
  for(let i=0;i<4;i++){
    const d=i*5
    const p=[[90,1520,-3,6,5],[92+d,1454,-4-d,11,7],[94+d,1395,-22-d,12,6],
      [83+d,1350,-57-d,12,6],[104+d,1282,-92-d,10,6],[134+d,1235,-135-d,6,4],[148+d,1170,-150-d,.2,.1]]
    lock(b,p.map(([x,...q])=>[s*x,...q]),{normal:[s*.45,0,1],seed:i,palette:i<2?apricot:pearl})
  }
  // A warm turned edge picks up reflected light beside the neck.
  lock(b,[[72*s,1490,-4,5,3],[68*s,1440,-29,13,7],[59*s,1386,-64,18,7],
    [65*s,1329,-95,14,6],[109*s,1263,-120,8,4],[118*s,1243,-133,.1,.1]],
    {normal:[s*.18,0,1],palette:apricot,seed:s*5,steps:46})
  // Roll the hair over the shoulder in two directions. Leave room inside
  // the outer curl for the background to show through from in front.
  fall([[91,1564,8,6],[106,1497,-15,11],[115,1436,-37,14],
    [129,1384,-59,10],[153,1324,-94,11],[190,1275,-118,12],
    [203,1229,-137,15],[194,1182,-142,14],[219,1140,-133,11],
    [236,1103,-124,8],[219,1075,-116,6],[194,1074,-127,2.8],[182,1089,-140,.10]],14,{outer:true,roll:.57})
  fall([[89,1546,6,6],[103,1483,-15,10],[113,1421,-40,14],
    [146,1364,-72,13],[180,1324,-110,11],[197,1282,-133,11],
    [184,1233,-144,10],[166,1193,-136,9],[172,1150,-149,7],
    [195,1120,-151,4],[193,1093,-139,.1]],15,{outer:true,warm:true})
  fall([[88,1555,2,5],[103,1494,-12,8],[109,1431,-34,9],
    [125,1389,-63,9],[148,1345,-100,11],[159,1298,-125,14],
    [137,1246,-147,15],[152,1194,-154,16],[193,1149,-173,15],
    [206,1107,-182,12],[183,1070,-177,10],[157,1040,-155,5],
    [132,1042,-146,.11]],16,{outer:true,roll:-.78})
  fall([[99,1447,-43,1],[121,1392,-83,2],[183,1330,-118,2.2],
    [225,1281,-143,2],[232,1243,-168,1.6],[203,1209,-172,1],
    [177,1176,-162,.08]],26,{fine:true})
  // A narrow opening remains between the rising and falling arcs.
  fall([[89,1510,-5,1.5],[109,1431,-31,2.4],[131,1381,-58,3.6],
    [181,1318,-91,4.1],[196,1283,-110,4.7],[191,1257,-120,3.1],
    [166,1225,-134,1.7],[177,1190,-145,.1]],28,{outer:true,roll:-.39})
  // A separate lock passes outside the turn and curls into the lining.
  fall([[94,1485,-24,2],[114,1411,-45,3.2],[147,1341,-78,5],
    [199,1277,-117,5.8],[230,1230,-122,5.6],[231,1194,-129,4.3],
    [209,1158,-142,2.8],[197,1122,-152,1.7],[216,1094,-146,.08]],27,{outer:true,roll:-.46})
  // The low section curls back outside the sleeve. Its return strand
  // draws a smaller, shallower arc rather than echoing the long loop.
  fall([[90,1552,-18,6],[101,1484,-37,12],[110,1418,-58,15],
    [121,1354,-111,16],[148,1312,-151,17],[180,1268,-181,15],
    [183,1214,-203,18],[162,1156,-211,16],[168,1107,-201,14],
    [193,1068,-180,11],[220,1064,-164,6],[236,1082,-153,.09]],17,{roll:.83})
  fall([[90,1473,-50,6],[102,1400,-92,9],[128,1345,-126,13],
    [162,1295,-143,15],[158,1231,-150,15],[154,1180,-157,13],
    [181,1130,-159,11],[190,1090,-137,8],[180,1051,-136,5],
    [159,1038,-151,2.5],[144,1050,-166,.1]],18,{roll:-.74})
  fall([[92,1470,-37,3],[116,1405,-69,6],[166,1340,-99,7],
    [193,1298,-129,8],[211,1249,-151,8],[198,1194,-156,6],
    [201,1151,-141,5],[230,1117,-125,4],[227,1086,-120,2.3],
    [204,1076,-134,.1]],19,{outer:true,warm:true})
  // Small rolling flyaways are anchored inside a larger section.
  fall([[101,1493,-18,1],[120,1427,-46,2],[141,1367,-69,3.3],
    [180,1306,-110,3.7],[220,1262,-148,5.5],[225,1225,-168,4.1],
    [186,1192,-178,1.2],[187,1169,-174,.09]],20,{outer:true,fine:true})
  fall([[128,1362,-85,2],[167,1317,-118,3],[200,1277,-159,3],
    [209,1223,-177,2.2],[181,1173,-189,1.9],[180,1119,-194,2],
    [212,1082,-173,1.6],[211,1053,-149,1],[185,1041,-140,.1]],21,{fine:true})
  fall([[101,1420,-93,3],[115,1340,-141,4],[139,1289,-191,5],
    [167,1234,-206,5],[151,1179,-222,4],[118,1141,-216,3],
    [111,1095,-196,2],[132,1074,-183,.1]],22,{roll:-.78})
  fall([[100,1384,-111,1.4],[142,1307,-129,2],[133,1244,-153,2],
    [148,1187,-174,2.5],[197,1146,-178,1.9],[222,1097,-171,1.5],
    [218,1059,-144,1.1],[193,1044,-137,.1]],23,{fine:true})
}

export function hair(ctx){
  const scalp=new Batch(),bangs=new Batch(),plait=new Batch()
  cap(scalp);fringe(bangs);braid(plait)
  const emit=(name,b,weights='Head')=>ctx.add('Hair • '+name,trim(b),0xffffff,weights,{roughness:.48})
  emit('satin crown',scalp);emit('swept fringe',bangs)
  // The rear plait and waves share the nape falloff. The short braid
  // in front of the ear (+z) follows the temple to clear the shoulder.
  const follow=(x,y)=>{
    const root=smooth(1.496,1.344,y),middle=smooth(1.352,1.153,y),tip=smooth(1.184,.998,y)
    return {Head:1-root,HairRoot:root*(1-middle),HairWave:middle*(1-tip),HairTip:tip}
  }
  const locks=new Batch()
  frames(locks)
  const temple=(x,y)=>{
    const chest=smooth(1.473,1.341,y)
    return {Head:1-chest,Chest:chest}
  }
  emit('temple curls',locks,temple)
  emit('woven plait',plait,(x,y,z)=>z>0?temple(x,y):follow(x,y))
  for(const s of [-1,1]){
    const b=new Batch()
    cascade(b,s)
    emit('apricot waves '+(s>0?'L':'R'),b,follow)
  }
  const cuff=new Batch()
  for(let i=-2;i<=2;i++)sweep(cuff,[[-23,1286+4*i,-149,1,1],[-22,1285+3*i,-184,3,2.6],[0,1281+3*i,-201,3,3],
    [22,1285+3*i,-184,3,2.6],[23,1286+4*i,-149,1,1]],(p,r,f)=>new Color(0x9c642d).lerp(glint,.84*bell((r-.32)/.42)),{normal:[0,1,0],rings:10,steps:24})
  ctx.add('Pins • plait clasp',cuff.build(),0xffffff,follow,{roughness:.28,metalness:.6})
  comb(ctx)
}
