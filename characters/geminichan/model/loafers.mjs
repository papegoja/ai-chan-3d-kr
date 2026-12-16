// A shoe last in millimetres. Positive X is lateral on the left foot, +Z points toward the toe.
// Each sole carries the existing foot and toe pivots. No geometry from the previous boots is used.
import { BufferGeometry, Float32BufferAttribute, Color, Vector3 } from 'three'

const {sin,cos,PI,sqrt,abs,max,min}=Math, tau=2*PI
const lerp=(a,b,t)=>a+(b-a)*t
const smooth=(a,b,x)=>{const t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
const color=hex=>new Color(hex)
const V=(x,y,z)=>new Vector3(x,y,z)

// Monotone Hermite sections prevent a bulge near either end of the toe box.
function spline(rows){
  const slopes=rows.slice(1).map(([x,y],i)=>(y-rows[i][1])/(x-rows[i][0]))
  const d=rows.map((_,i)=>{
    if(!i)return slopes[0]
    if(i===rows.length-1)return slopes[i-1]
    const a=slopes[i-1],b=slopes[i]
    return a*b>0 ? 2*a*b/(a+b) : 0
  })
  return x=>{
    let i=0
    while(i<rows.length-2 && x>rows[i+1][0])i++
    const [a,u]=rows[i],[b,v]=rows[i+1],h=b-a,t=min(1,max(0,(x-a)/h))
    return lerp(u,v,t*t*(3-2*t)) + h*t*(1-t)*((1-t)*d[i]-t*d[i+1])
  }
}
const mid=spline([[-84,98.7],[-32,99],[1,100.6],[50,104],[95,108.5],[135,109],[169,108]])
const half=spline([[-84,0],[-83,10],[-79,21],[-70,30],[-56,36.6],[-34,38.7],[-12,36.9],[6,35.2],[38,38.5],[70,44],[94,47],[113,46.7],[136,43.6],[151,37],[161,26],[167,13.8],[169,0]])
const floor=spline([[-84,5.93],[-80,3.71],[-74,1.87],[-63,.25],[-31,.25],[-21,1.5],[-16,2.5],[-14,4],[-11,27],[-9,30],[0,30.5],[17,26],[32,16],[45,4],[53,1.4],[68,.25],[108,.25],[120,.75],[130,1.75],[137,2.96],[151,6.8],[161,10.38],[169,15.3]])
const deck=spline([[-84,55],[-60,54],[-22,53],[0,52],[22,48],[48,37],[69,31],[96,29],[125,29],[150,33],[166,39],[169,39]])
const topline=spline([[-84,59],[-81,59.6],[-78,80],[-70,104],[-61,117],[-56,118],[-41,109],[-15,96],[4,90],[21,86],[31,87],[40,96],[46,106],[52,111],[69,100],[92,80],[117,73],[136,71.8],[148,68],[156,62],[162,54],[165,43.3],[169,42]])
const throat=z=>sqrt(max(0,1-((z+5)/53)**2))*lerp(30.8,26.2,smooth(-18,46,z))
const rimAngle=z=>Math.asin(throat(z)/max(1,half(z)-4.5))
function last(z,t){
  // t is an angle from the centreline, ending at the feather edge.
  const end=rimAngle(z),h=deck(z)+4
  // Follow the offset curve of the welt along the toe and back of the last.
  const ends=min(1,max(.0004,(165-z)/11),max(.0004,(z+81)/11))
  const x=mid(z)+(half(z)-4.5)*sqrt(ends*(2-ends))*sin(t)
  const y=h+(topline(z)-h)*(max(0,cos(t))/cos(end))**.82
  return V(x,y,z)
}
const opening=z=>V(mid(z)+throat(z),topline(z),z)
const hues=[0x268dff,0xff4051,0xffcc38,0x2ad07c]

function group(weldCenter=false){
  const xyz=[],rgb=[],tri=[],centerline=new Map()
  function point(p,c){
    // Share the centreline of mirrored leather panels so the specular
    // highlight crosses the heel and toe without a crease.
    if(weldCenter&&p.x===mid(p.z)){
      const key=p.y+','+p.z
      if(centerline.has(key))return centerline.get(key)
      centerline.set(key,xyz.length/3)
    }
    xyz.push(p.x,p.y,p.z)
    rgb.push(c.r,c.g,c.b)
    return xyz.length/3-1
  }
  function face(a,b,c,rev){
    if(rev)tri.push(a,c,b)
    else tri.push(a,b,c)
  }
  // Winding follows du x dv. The first and last rows can close on shared vertices.
  function patch(m,n,fn,paint,rev=false,wrapU=false,wrapV=false){
    const ix=Array.from({length:wrapU?m:m+1},(_,i)=>Array.from({length:wrapV?n:n+1},(_,j)=>{
      const p=fn(i/m,j/n,i,j)
      return point(p,typeof paint==='function'?paint(i/m,j/n,i,j,p):paint)
    }))
    for(let i=0;i<m;i++)for(let j=0;j<n;j++){
      const a=ix[i],b=ix[(i+1)%ix.length],k=(j+1)%a.length
      face(a[j],b[j],a[k],rev)
      face(a[k],b[j],b[k],rev)
    }
    return ix
  }
  function piping(path,r,paint,closed=false,n=6){
    const m=path.length
    let normal=V(0,1,0)
    const frames=path.map((p,i)=>{
      const prev=path[i-1]??(closed?path[m-1]:p),next=path[i+1]??(closed?path[0]:p)
      const dir=next.clone().sub(prev).normalize()
      if(abs(normal.dot(dir))>.9999)normal=V(1,0,0)
      const cross=dir.clone().cross(normal).normalize()
      normal=cross.clone().cross(dir)
      return [normal,cross]
    })
    patch(closed?m:m-1,n,(u,v,i)=>{
      const [a,b]=frames[i]
      return path[i].clone().addScaledVector(a,r*cos(tau*v)).addScaledVector(b,r*sin(tau*v))
    },paint,true,closed,true)
  }
  function geometry(sign){
    const g=new BufferGeometry()
    if(sign<0)for(let i=0;i<tri.length;i+=3)[tri[i],tri[i+1]]=[tri[i+1],tri[i]]
    g.setAttribute('position',new Float32BufferAttribute(xyz,3))
    g.setAttribute('color',new Float32BufferAttribute(rgb,3))
    g.setIndex(tri)
    g.scale(.001*sign,.001,.001)
    g.computeVertexNormals()
    return g
  }
  return {point,face,patch,piping,geometry}
}

function platform(sole,trim){
  // The arch, block heel and toe rocker share one continuous underside.
  const stations=[-83.996,-83.75,-83.5,-83,-82,-80,-78,-75,-72,-69,-66,-63,-59,-54,-48,-42,-36,-30,-26,-22,-19,-17,-16,-15,-14,-13,-12,-11,-10,-9,-8,-6,-3,0,5,10,15,20,24,28,32,36,40,44,47,50,55,60,65,70,74,78,82,86,90,94,98,102,106,110,114,118,122,126,130,135,140,145,150,154,157,160,162,164,166,167,168,168.5,168.85,168.996]
  const section=[
    // half-width, edge inset, height across the bevel, vertical offset
    [0,0,0,0],[.42,0,0,0],[1,-2,0,.3],[1,-.6,0,1],[1,0,0,2],
    [1,0,0,4.7],[1,-.24,0,5.2],[1,-.55,0,5.4],[1,-.55,0,5.95],[1,-.1,0,6.5],
    [1,0,.38,.4],[1,0,1,-4],[1,-.12,1,-3.15],[1,-.63,1,-2.58],[1,-1.25,1,-2.25],
    [1,-1.25,1,0],[1,-1.6,1,.55],[1,-2,1,1],[.37,0,1,1],[0,0,1,1]
  ]
  const rubber=[0x141216,0x141216,0x171419,0x282229,0x211e24,0x231f24,0x141119,0x110e12,0x161419,0x302c31,
    0x332e34,0x302b31,0x3c363e,0x1a151d,0x0f0d10,0x121015,0x201d22,0x161418,0x100e13,0x100e13]
  const outline=[...section,...section.slice(1,-1).reverse().map(([x,...rest])=>[-x,...rest])]
  const k=outline.length
  const rows=sole.patch(stations.length-1,k,(_,v,i,j)=>{
    const z=stations[i], [sx,dx,u,h]=outline[j],w=half(z)
    const x=mid(z)+sx*(w+dx*smooth(.6,5,w))
    const roll=1.25*smooth(75,158,x)*smooth(155,125,z)
    return V(x,lerp(floor(z)+roll,deck(z),u)+h,z)
  },(_,v,i,j)=>{
    const k0=min(j,k-j)
    return color(rubber[k0])
  },true,false,true)
  for(const i of [0,stations.length-1]){
    const z=stations[i]
    const center=sole.point(V(mid(z),.5*(floor(z)+deck(z)),z),color(0x302b35))
    for(let j=0;j<k;j++)sole.face(center,rows[i][j],rows[i][(j+1)%k],i===0)
  }
  // Flush dark welt and tightly rolled edge above the platform.
  const band=[[7,-1],[3,-1],[2,0],[2,1.2],[2.6,2.2],[3,2.5],[3,4.2],[4,5],[7,4.6],[7,0]]
  trim.patch(104,band.length,(u,v,i,j)=>{
    const [d,h]=band[j],z=42.5+(126.5-d)*cos(tau*u)
    const x=mid(z)+Math.sign(sin(tau*u))*half(42.5+126.5*cos(tau*u))*(1-d/45)
    return V(x,deck(z)+h,z)
  },(_,v,i,j)=>color(j===4||j===5?0x554c53:0x1c181d),false,true,true)
}

// The back half has an open collar. Forward of the tongue, the sides meet over the toe.
function upper(leather,trim){
  const rear=[-81,-80,-79,-77,-74,-71,-68,-65,-62,-60,-59,-58.4,-58]
  const sides=Array.from({length:41},(_,i)=>-5-53*cos(PI*i/40))
  const front=[48,48.3,49,50,52,55,59,63,67,71,75,79,83,87,91,95,99,103,107,111,115,119,123,127,131,135,139,143,146,149,152,154,156,158,159,160,161,162,163,164,165]
  const zones=[...rear,...sides.slice(1,-1),...front]
  for(const s of [-1,1]){
    leather.patch(zones.length-1,16,(u,v,i)=>{
      const z=zones[i]
      return last(z,s*lerp(rimAngle(z),PI*.5,v))
    },(_,v,i,j,p)=>{
      const k=smooth(.16,.65,v)*(1-smooth(.68,1,v))
      const w=(.73+.71*k+.28*(1-v))*(1-.53*smooth(.86,1,v))
      return color(0x27242a).multiplyScalar(w)
    },s<0)
  }
  // At each extreme the upper rolls inward to the welt.
  for(const z of [-81,165]){
    const end=z===165?165.2:-81.2
    leather.patch(32,6,(u,v)=>{
      const p=last(z,PI*(u-.5))
      return V(lerp(p.x,mid(z)+.79*(p.x-mid(z)),v),lerp(p.y,deck(z)+2,v*v),lerp(z,end,sin(v*PI*.5)))
    },color(0x18151b),z>0)
  }
  const lip=Array.from({length:80},(_,i)=>{
    const a=tau*i/80,z=-5+53*cos(a)
    return V(mid(z)+Math.sign(sin(a))*throat(z),topline(z),z)
  })
  trim.piping(lip,1.8,color(0x17141b),true,8)
  trim.piping(lip.map(p=>p.clone().add(V(0,1.25,0))),.42,color(0x65535a),true)
  trim.patch(80,3,(u,v,i)=>{
    const p=lip[i]
    return V(lerp(p.x,mid(p.z),.13*v),p.y-12*v,lerp(p.z,-5,.06*v))
  },color(0x3d2225),false,true)
}

function saddle(leather,trim,brass,enamel){
  const points=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
  function vamp(u,v){
    const a=u*2-1
    // Round the apron in plan, then project onto the last. Using a fixed
    // section angle here would square the corners as the shoe narrows.
    const phi=1.45*a
    const z=lerp(32+7*a*a,117+31*cos(phi),v)
    const station=max(51,z)
    const width=lerp(sin(a*.89),31*sin(phi)/(half(station)-4.5),smooth(.4,1,v))
    const t=Math.asin(width)
    const p=last(station,t)
    p.z=z
    p.y+=.62*max(0,51-z)
    p.y+=2.85*cos(t)
    p.x+=1.8*sin(t)
    return p
  }
  leather.patch(36,32,vamp,(u,v)=>{
    const a=abs(2*u-1)
    const rim=1-.26*smooth(.76,1,a)-.21*smooth(.95,1,v)
    return color(0x332e34).multiplyScalar(rim*(.58+.42*smooth(.10,.225,abs(v-.355))))
  },true)
  const border=[...points(28,u=>vamp(u,0)).slice(0,-1),...points(24,v=>vamp(1,v)).slice(0,-1),
    ...points(32,u=>vamp(1-u,1)).slice(0,-1),...points(24,v=>vamp(0,1-v)).slice(0,-1)]
  // Bind the exposed underside of the tongue into the throat.
  for(const u of [0,1])leather.patch(10,4,(v,t)=>{
    const q=vamp(u,.25*v)
    return q.add(V((u===0?1:-1)*t*3,-5*t,1.3*t))
  },color(0x17121a),u===1)
  leather.patch(28,4,(u,t)=>vamp(u,0).add(V(0,-6*t,2*t)),color(0x19151a),false)
  trim.piping(border,2.2,color(0x110e13),true,8)
  trim.piping(border.map(p=>p.clone().add(V(0,1.76,0))),.61,color(0x675d64),true)
  // Broken topstitching follows the toe apron.
  const seam=[...points(10,v=>vamp(.048,.56+.398*v)).slice(0,-1),
    ...points(23,u=>vamp(.048+.904*u,.958)).slice(0,-1),...points(10,v=>vamp(.952,.958-.398*v))]
  for(let i=1;i<seam.length;i++){
    const a=seam[i-1].clone().add(V(0,.55,0)),b=seam[i].clone().add(V(0,.55,0))
    trim.piping([a,a.clone().lerp(b,.58)],.42,color(0x847780),false,4)
  }
  // Broad strap with a recessed coin slot and enamel inlays.
  function strap(u,v,r=0){
    const t=(2*u-1)*1.35
    const z=lerp(60,90,v)-4*sin(t)**2+1.8*(1-2*v)*sin(1.6*t)**2
    const p=last(z,t)
    const pad=5.7-.42*sin(v*PI)-4.70*smooth(.8,1.34,abs(t))+r
    return p.add(V(pad*sin(t),pad*cos(t),0))
  }
  leather.patch(42,8,(u,v)=>strap(u,v),color(0x28242a),true)
  for(const v of [0,1]){
    const path=points(44,u=>strap(u,v))
    trim.piping(path,1.38,color(0x100d16))
    trim.piping(path.map(p=>p.clone().add(V(0,1.25,0))),.38,color(0x514855))
  }
  for(const u of [0,1])trim.piping(points(10,v=>strap(u,v)),1.35,color(0x100e16))
  trim.patch(32,4,(u,v)=>strap(.26+.48*u,.32+.36*v,.7),color(0x100d16),true)
  for(let k=0;k<4;k++){
    const cx=.5+(k-1.5)*.078
    brass.patch(3,2,(u,v)=>strap(cx+.047*(u-.5),.5+.176*(v-.5),.98),color(0xd2a455),true)
    enamel.patch(3,2,(u,v)=>strap(cx+.041*(u-.5),.5+.153*(v-.5),1.22),color(hues[k]),true)
  }
  // Rear counter stitch and a slim leather backstay.
  for(const s of [-1,1]){
    const path=points(16,u=>{
      const z=-63-u*11
      const a=(.79+.763*u)*s
      return last(z,a)
    })
    trim.piping(path,.66,color(0x19141e))
  }
}

function jewels(brass,enamel){
  // Four enamel facets wrap the outside of the heel counter.
  const jewel=(u,v,d)=>{
    const y=79+12*v,z=-34-11.4*u
    const f=(y-deck(z)-4)/(topline(z)-deck(z)-4)
    const t=Math.acos(min(1,cos(rimAngle(z))*max(0,f)**(1/.82)))
    return V(last(z,t).x+d,y,z)
  }
  const tips=[0xff4254,0x268dff,0x24cd6f,0xffd335]
  const path=(u,r,d)=>{
    const a=u*tau, e=Math.floor(a/(PI/2)),b=a-e*PI/2,t=sin(b),s=cos(b)
    const A=3.02
    const x=(t**A*cos(e*PI/2)+s**A*sin(e*PI/2))*r
    const y=(s**A*cos(e*PI/2)-t**A*sin(e*PI/2))*r
    return jewel(lerp(x,r*sin(a),.065),lerp(y,r*cos(a),.065),d)
  }
  const bezel=[[.96,.72],[1.014,1.53],[1.082,1.63],[1.135,1.08],[1.135,-.22]]
  brass.patch(48,4,(u,v,i,j)=>path(u,...bezel[j]),color(0xf4c56e),false,true)
  const center=enamel.point(jewel(0,0,2.8),color(0xffb164))
  const rings=[]
  for(let j=0;j<4;j++){
    const r=.28+.24*j,row=[]
    for(let i=0;i<48;i++){
      const s=i/12, k=Math.floor(s), t=s-k
      const col=color(tips[k]).lerp(color(tips[(k+1)%4]),smooth(.22,.78,t))
      row.push(enamel.point(path(i/48,r,1+1.8*(1-r*r)),col))
    }
    rings.push(row)
  }
  for(let i=0;i<48;i++){
    const k=(i+1)%48
    enamel.face(center,rings[0][k],rings[0][i])
    for(let j=1;j<4;j++){
      const a=rings[j-1],b=rings[j]
      enamel.face(a[i],a[k],b[k]);enamel.face(a[i],b[k],b[i])
    }
  }
  for(let i=0;i<4;i++){
    const square=(a,b,d)=>{
      const z=-25-7*i+a
      return V(mid(z)+half(z)+d,deck(z)-7.8+b,z)
    }
    brass.patch(2,1,(u,v)=>square(4*(u-.5),4.1*(v-.5),.46),color(0xc59755),true)
    enamel.patch(2,1,(u,v)=>square(3.18*(u-.5),3.2*(v-.5),.64),color(hues[i]),true)
  }
}

function shin(x,y,z){
  return .38*smooth(83,123,y)+.08*smooth(23,39,z)*smooth(101,124,y)
}
function stocking(ctx,sign,side,body,dye=0x614c4c){
  const p=ctx.attr(body,'POSITION'), n=ctx.attr(body,'NORMAL')
  const ids=[]
  for(let i=0;i<p.count;i++)if(p.getY(i)<.146&&p.getX(i)*sign>0)ids.push(i)
  if(ids.length<12)throw new Error('No ankle boundary for '+side)
  const angle=i=>Math.atan2(p.getX(i)*sign-.1001,p.getZ(i)+.0074)
  ids.sort((a,b)=>angle(a)-angle(b))
  const sock=group(),weights=[]
  const rows=sock.patch(ids.length,9,(u,v,i)=>{
    const a=angle(ids[i]),z=-5+53*cos(a)
    const base=V(p.getX(ids[i])*1000*sign,p.getY(ids[i])*1000,p.getZ(ids[i])*1000)
    const outer=opening(z)
    if(sin(a)<0)outer.x=2*mid(z)-outer.x
    // Carry the stocking into the leather, contacting the topline just inside its roll.
    const t=v*9/8
    const target=V(lerp(mid(z),outer.x,.971),outer.y-1.2,lerp(-5,outer.z,.982))
    const point=base.clone().lerp(target,min(1,t))
    const bow=sin(min(1,t)*PI)
    point.x-=1.05*sin(a)*bow
    point.z-=4.9*cos(a)*bow
    if(t>1)point.y-=11
    const w=lerp(1,shin(outer.x,outer.y,z),smooth(0,1,t))
    weights.push({[side+'LowerLeg']:w,[side+'Foot']:1-w})
    return point
  },(u,v)=>color(dye).multiplyScalar(1-.54*smooth(.58,.91,v)),true,true)
  const geo=sock.geometry(sign)
  // Match the body exactly at the shared rim, including its smoothed normals.
  ids.forEach((id,i)=>{
    const k=rows[i][0]
    geo.attributes.position.setXYZ(k,p.getX(id),p.getY(id),p.getZ(id))
    geo.attributes.normal.setXYZ(k,n.getX(id),n.getY(id),n.getZ(id))
  })
  ctx.add('Tights / ankle '+side,geo,0xffffff,(x,y,z,i)=>weights[i],{roughness:.78})
}

export function loafers(ctx){
  const body=ctx.nodes.find(n=>n.name==='Body')
  for(const sign of [-1,1]){
    const side=sign>0?'Left':'Right'
    const weights=(x,y,z)=>{
      const tip=smooth(74,132,z*1000)
      const leg=shin(x*1000,y*1000,z*1000)
      return {[side+'LowerLeg']:leg,[side+'Foot']:(1-leg)*(1-tip),[side+'Toes']:(1-leg)*tip}
    }
    const sole=group(),trim=group(),leather=group(true),brass=group(),enamel=group()
    platform(sole,trim)
    upper(leather,trim)
    saddle(leather,trim,brass,enamel)
    jewels(brass,enamel)
    stocking(ctx,sign,side,body)
    const add=(name,mesh,roughness,metalness,extras={})=>ctx.add('Loafers / '+name+' '+side,
      mesh.geometry(sign),0xffffff,weights,{roughness,metalness,extras})
    add('sole',sole,.53,.025,{sole:side})
    add('welt',trim,.27,.09,{kind:'leather'})
    add('leather',leather,.145,.13)
    add('gilt',brass,.29,.68)
    add('enamel',enamel,.24,.04)
  }
}

export { spline, group, floor, mid, shin, stocking, throat, topline }
