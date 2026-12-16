// Dress last in millimetres, positive Z toward the toe. The ankle ring, floor
// profile and flexion weights use the same GP pivots as the other loafers.
import { Color, Vector3 } from 'three'
import { spline, group, floor, mid, shin, stocking, throat, topline } from '../../geminichan/model/loafers.mjs'

const { sin, cos, abs, sqrt, min, max, PI }=Math
const V=(x,y,z)=>new Vector3(x,y,z)
const dye=hex=>new Color(hex)
const mix=(a,b,t)=>a+(b-a)*t
const ease=(lo,hi,x)=>{
  const t=min(1,max(0,(x-lo)/(hi-lo)))
  return t*t*(3-2*t)
}
const path=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
const width=spline([[-84,0],[-83,8.5],[-79,19],[-70,29.5],[-58,35],[-38,37.8],[-22,37.7],[-6,36.8],[16,36],[32,36.5],[60,41.6],[87,45.5],[102,45.8],[121,43.6],[138,39.2],[152,32.4],[162,22],[167,12.5],[169,0]])
const welt=spline([[-84,54.8],[-56,54.4],[-33,53],[-13,50],[4,44],[21,36],[39,26.6],[59,20],[82,17],[105,16.8],[124,17.7],[141,20],[154,24],[166,30],[167.5,30.82],[168.6,31],[169,31]])
const crown=spline([[49,109],[56,106],[70,93],[83,80],[95,72.7],[113,68],[133,63],[150,56],[158,48],[163,40],[165,33.4]])
const contour=z=>z<=49 ? topline(z) : crown(z)
const rim=z=>Math.asin(throat(z)/(width(z)-3.7))

function last(z,a,h=0){
  const cap=max(.0006,min((z+81)/11,(165-z)/12,1))
  const r=(width(z)-3.7)*sqrt(cap*(2-cap))
  const lift=welt(z)+2.5, top=max(0,cos(a)/cos(rim(z)))**.82
  return V(mid(z)+(r+h)*sin(a),mix(lift,contour(z),top)+h*cos(a),z)
}

function outsole(rubber,gold){
  // Keep the low forefoot thin, with a slim bevel and a full block under the heel.
  const rows=path(94,t=>42.5-126.473*cos(PI*t))
  rows.push(-16,-15,-14,-13,-12,-11,-10,-9)
  rows.sort((a,b)=>a-b)
  const section=[
    [0,0,0,0,0x1d1516],[1,-2,0,0,0x1d1516],[1,-.68,0,.6,0x261c1d],[1,-.2,0,1.8,0x302324],
    [1,-.2,0,3,0x2b2020],[1,-.45,0,3.6,0x160f13],[1,-.18,0,4.1,0x36292a],
    [1,0,.56,0,0x392c2d],[1,0,1,-3,0x372a2b],[1,-.4,1,-2,0x261d1f],
    [1,-1,1,-1.5,0x1b1012],[1,-1.7,1,0,0x2e2123],[1,-2.9,1,1.4,0x381c1e],
    [1,-5,1,2.7,0x241a1c],[0,0,1,2.7,0x190e11]
  ]
  const ring=[...section,...section.slice(1,-1).reverse().map(([x,...s])=>[-x,...s])]
  const n=ring.length
  const grid=rubber.patch(rows.length-1,n,(_,v,i,j)=>{
    const z=rows[i], [x,inset,t,h]=ring[j], w=width(z)
    const X=mid(z)+x*(w+inset*ease(4,13,w))
    const roll=.11+1.25*ease(75,158,X)*ease(155,125,z)
    return V(X,mix(floor(z)+roll,welt(z),t)+h,z)
  },(_,v,i,j)=>dye(ring[j][4]),true,false,true)
  for(const i of [0,rows.length-1]){
    const z=rows[i],k=rubber.point(V(mid(z),.5*(floor(z)+welt(z)),z),dye(0x2d2022))
    for(let j=0;j<n;j++)rubber.face(k,grid[i][j],grid[i][(j+1)%n],i===0)
  }
  // Round, continuous gilt wire set just below the feather edge.
  const wire=path(144,t=>{
    const angle=2*PI*t, z=42.5+126.58*cos(angle)
    return V(mid(z)+Math.sign(sin(angle))*width(42.5+126.5*cos(angle))*.995,welt(z)-.36,z)
  }).slice(0,-1)
  gold.piping(wire,1.18,dye(0xdfa759),true,8)
}

function upper(hide,trim){
  const stations=[
    ...path(16,t=>-81+23*t).slice(0,-1),
    ...path(52,t=>-5-53*cos(PI*t)).slice(0,-1),
    ...path(62,t=>48+117*sin(PI*t*.5))
  ]
  for(const s of [-1,1]){
    hide.patch(stations.length-1,20,(_,v,i)=>{
      const z=stations[i]
      return last(z,s*mix(rim(z),PI*.5,v))
    },(_,v,i)=>{
      const z=stations[i]
      const light=.78+.55*ease(.01,.44,v)-.44*ease(.76,.98,v)
      const shadow=1-.36*ease(51,65,z)*ease(103,84,z)
      return dye(0x31262a).multiplyScalar(light*shadow)
    },s<0)
  }
  for(const z of [-81,165]){
    hide.patch(40,4,(u,v)=>{
      const p=last(z,(u-.5)*PI)
      p.y=mix(p.y,welt(z)+1,v)
      p.z+=(z>0?.28:-.28)*v
      return p
    },dye(0x211518),z>0)
  }
  const collar=path(104,t=>{
    const z=-5+53*cos(2*PI*t)
    return V(mid(z)+Math.sign(sin(2*PI*t))*throat(z),topline(z),z)
  }).slice(0,-1)
  trim.piping(collar,1.66,dye(0x1d1116),true,8)
  trim.piping(collar.map(p=>p.clone().add(V(0,1.25,0))),.45,dye(0x644643),true)
  hide.patch(104,4,(u,v,i)=>{
    const p=collar[i]
    return V(mix(p.x,mid(p.z),.12*v),p.y-11*v,mix(p.z,-5,.09*v))
  },dye(0x632e34),false,true)
  // Fine counter seams, evenly spaced from the heel.
  for(const s of [-1,1]){
    const stay=path(22,t=>{
      const z=-56-11*t
      return last(z,s*mix(.74,1.56,t),.3)
    })
    trim.piping(stay,.58,dye(0x241317))
  }
}

function moccasin(hide,trim,thread){
  function apron(u,v){
    const a=2*u-1
    const z=mix(31+8*a*a,117+35*cos(1.48*a),v)
    const station=max(50,z)
    const x=mix(sin(.89*a),29*sin(1.45*a)/(width(station)-3.7),ease(.44,1,v))
    const p=last(station,Math.asin(x),2.35)
    p.y+=.80*max(0,50-z)
    p.z=z
    return p
  }
  hide.patch(36,34,apron,(u,v)=>{
    const burnish=1-.32*ease(.78,1,abs(2*u-1))-.22*ease(.94,1,v)
    return dye(0x3a2e30).multiplyScalar(burnish*(.63+.37*ease(.09,.27,abs(v-.37))))
  },true)
  // The inset tongue lining fills the throat even at full ankle flexion.
  function lining(u,t,v){
    const a=2*u-1
    const p=apron(u,t*.26)
    p.x-=a*4*v
    p.y-=v*(17-11*t)
    p.z-=v*(16*(1-a*a)*(1-t)-1)
    return p
  }
  for(const s of [0,1])hide.patch(10,5,(t,v)=>lining(s,t,v),dye(0x21181a),s===1)
  hide.patch(36,5,(u,v)=>lining(u,0,v),dye(0x4a2729))
  hide.patch(36,10,(u,t)=>lining(u,t,1),dye(0x351d21))
  const edge=[...path(36,t=>apron(t,0)).slice(0,-1),...path(34,t=>apron(1,t)).slice(0,-1),
    ...path(36,t=>apron(1-t,1)).slice(0,-1),...path(34,t=>apron(0,1-t)).slice(0,-1)]
  trim.piping(edge,1.84,dye(0x1e1519),true,8)
  trim.piping(edge.map(p=>p.clone().add(V(0,1.32,0))),.57,dye(0x6a4947),true)
  const line=[...path(9,t=>apron(.036,.53+.427*t)).slice(0,-1),...path(24,t=>apron(.036+.928*t,.957)).slice(0,-1),
    ...path(9,t=>apron(.964,.957-.427*t))]
  for(let i=1;i<line.length;i++){
    const a=line[i-1].clone().add(V(0,.47,0)), b=line[i].clone().add(V(0,.47,0))
    thread.piping([a,a.clone().lerp(b,.64)],.43,dye(0x957468),false,5)
  }
}

// Coordinates on the saddle are arc length, distance along the vamp and height.
// The metalwork and leather follow a single compound curve above the instep.
function saddle(x,y,h=0){
  const a=x/38
  const z=76+.76*y-3.2*sin(a)**2
  const lift=5.55-4.62*ease(.77,1.33,abs(a))+h
  return last(z,a,lift)
}

function harness(hide,trim,gold){
  hide.patch(52,12,(u,v)=>saddle(100*u-50,35*v-17.5),dye(0x35292b),true)
  for(const s of [-1,1]){
    const border=path(52,t=>saddle(100*t-50,s*17.5))
    trim.piping(border,1.31,dye(0x22161a))
    trim.piping(path(52,t=>saddle(100*t-50,s*17.5,1.12)),.44,dye(0x75615a))
    trim.piping(path(12,t=>saddle(s*50,35*t-17.5)),1.35,dye(0x201719))

    // Rectangular horsebit loop with a folded leather keeper.
    const frame=[]
    for(let k=0;k<4;k++){
      const signX=k===0||k===3?1:-1,signY=k<2?1:-1
      for(let j=0;j<=4;j++){
        const a=PI*.5*(k+j/4)
        frame.push(saddle(s*(33+5.0*signX+3.85*cos(a)),6.45*signY+3.85*sin(a),2.7))
      }
    }
    gold.piping(frame,1.31,dye(0xdba453),true,8)
    const tab=(u,v)=>saddle(s*(31+18*u),14*v-7,1.8+2.7*sin(PI*u))
    hide.patch(10,5,tab,dye(0x3e2c2c),s>0)
    for(const v of [0,1])trim.piping(path(10,u=>tab(u,v)),.8,dye(0x241416))
    trim.piping(path(6,v=>tab(0,v)),.9,dye(0x1f1518))
    gold.piping(path(18,u=>saddle(24.7*s*u,-1.7*sin(PI*u),2.2)),.97,dye(0xd39c4b),false,8)
  }

  // Curved leaves have a raised midrib and bevel toward the cut edges.
  function leaf(x,y,dx,dy,rise,span,petal){
    const len=Math.hypot(dx,dy)
    const tint=[0x8c5127,0xe6b571,0xc68642,0xffdc97,0xf4c47d,0x9e5b2d,0x744125]
    gold.patch(9,6,(u,v)=>{
      const t=2*v-1,bow=max(.035,sin(PI*u))**(petal ? .64 : .93)
      const off=(t+.25)*span*bow
      return saddle(x+dx*u-dy*off/len,y+dy*u+dx*off/len,
        rise*(1-.79*u)+bow*(1.0+1.45*(1-abs(t))))
    },(u,v,i,j)=>dye(tint[j]),true)
  }
  for(const s of [-1,1]){
    leaf(8*s,-.95,8.2*s,-6.3,2.9,2.23,false)
    leaf(10*s,-.7,9.0*s,6.8,2.85,2.12,false)
    leaf(13*s,-1,9.5*s,.86,3,1.8,false)
  }
  for(let k=0;k<6;k++){
    const a=2*PI*k/6+PI/6
    leaf(0,0,9.7*cos(a),9.1*sin(a),2.97,2.05,true)
  }
  // The rosette is soldered over the stem, including its underside.
  gold.patch(18,3,(u,v)=>{
    const r=2.75+2.2*v
    return saddle(r*cos(2*PI*u),r*sin(2*PI*u),.15+v*3.58)
  },dye(0xb5793b),false,true)
  const center=gold.point(saddle(0,0,6.35),dye(0xffefbd))
  const rosace=gold.patch(16,4,(u,v)=>{
    const a=2*PI*u,t=.28+1.35*v
    return saddle(2.75*sin(t)*cos(a),2.75*sin(t)*sin(a),3.65+2.7*cos(t))
  },(u,v)=>dye(v<.5?0xffdf92:0xbd7939),false,true)
  for(let i=0;i<rosace.length;i++)gold.face(center,rosace[(i+1)%rosace.length][0],rosace[i][0])
}

export function loafers(ctx){
  const body=ctx.nodes.find(n=>n.name==='Body')
  for(const sign of [-1,1]){
    const side=sign===1?'Left':'Right'
    const weights=(x,y,z)=>{
      const tip=ease(74,132,z*1000)
      const leg=shin(x*1000,y*1000,z*1000)
      return {[side+'LowerLeg']:leg,[side+'Foot']:(1-leg)*(1-tip),[side+'Toes']:(1-leg)*tip}
    }
    const rubber=group(),hide=group(true),trim=group(),thread=group(),gold=group()
    outsole(rubber,gold)
    upper(hide,trim)
    moccasin(hide,trim,thread)
    harness(hide,trim,gold)
    stocking(ctx,sign,side,body,0x654d4b)
    const add=(name,g,roughness,metalness,extras={})=>ctx.add('Loafers / '+name+' '+side,
      g.geometry(sign),0xffffff,weights,{roughness,metalness,extras})
    add('sole',rubber,.52,.03,{sole:side})
    add('leather',hide,.25,.065,{kind:'leather'})
    add('binding',trim,.29,.075,{kind:'leather'})
    add('topstitch',thread,.63,0)
    add('gilt laurel',gold,.24,.68)
  }
}
