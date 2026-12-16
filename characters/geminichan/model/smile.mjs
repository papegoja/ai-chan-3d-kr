import {BufferGeometry,Float32BufferAttribute,Color,MathUtils} from 'three'

// Interpolate the actual jaw surface for each lip target. The mouth follows
// the curve of the face even in profile, with separate contours for the
// top lip, tooth line, corners and lower lip.
function cheek(ctx,key){
  const skull=ctx.nodes.find(n=>n.name==='Head shell')
  const a=ctx.attr(skull,'POSITION').clone(),idx=ctx.attr(skull,'indices').array
  if(key){
    const {extras}=ctx.glb.meshes[skull.mesh]
    const delta=ctx.data(ctx.prim(skull).targets[extras.targetNames.indexOf(key)].POSITION)
    for(let i=0;i<a.array.length;i++)a.array[i]+=delta[i]
  }
  const candidates=[]
  for(let i=0;i<idx.length;i+=3){
    const f=idx.subarray(i,i+3)
    if(!f.some(j=>Math.abs(a.getX(j))<.036&&a.getY(j)>1.41&&a.getY(j)<1.46&&a.getZ(j)>.06))continue
    const [p,q,r]=f
    const x=a.getX(p),y=a.getY(p)
    const dx=a.getX(q)-x,dy=a.getY(q)-y,ex=a.getX(r)-x,ey=a.getY(r)-y
    const det=dx*ey-dy*ex
    if(Math.abs(det)>1e-12)candidates.push({p,q,r,x,y,dx,dy,ex,ey,det})
  }
  return (x,y)=>{
    let z=0
    for(const t of candidates){
      const u=((x-t.x)*t.ey-(y-t.y)*t.ex)/t.det
      if(u<-.00001||u>1.00001)continue
      const v=((y-t.y)*t.dx-(x-t.x)*t.dy)/t.det
      if(v<-.00001||u+v>1.00001)continue
      z=Math.max(z,(1-u-v)*a.getZ(t.p)+u*a.getZ(t.q)+v*a.getZ(t.r))
    }
    if(!z)throw Error('Lip outside face')
    return z
  }
}

// Roll the skin up to the top and bottom of the open grin in profile.
// Fit the stroke to this surface before calculating the other mouth poses.
function smileProfile(ctx){
  const shell=ctx.nodes.find(n=>n.name==='Head shell')
  const neutral=ctx.attr(shell,'POSITION').array
  const shape=ctx.prim(shell).targets[ctx.glb.meshes[shell.mesh].extras.targetNames.indexOf('Smile')]
  const delta=ctx.data(shape.POSITION).slice()
  for(let i=0;i<neutral.length;i+=3){
    if(neutral[i+2]<.073)continue
    const x=neutral[i]+delta[i],y=neutral[i+1]+delta[i+1]
    const roll=(center,r)=>Math.exp(-(((y-center)/r)**2))
    delta[i+2]+=Math.exp(-((x/.012)**2))*(.00215*roll(1.4479,.0038)+.0017*roll(1.422,.006))
  }
  shape.POSITION=ctx.store(delta,'VEC3',true,34962)
}

export function smile(ctx){
  const sides=80
  const names=['Smile','HalfSmile','HalfSmileRight','PartLips','RoundLips','LipPress']
  smileProfile(ctx)
  const depth=new Map(['',...names].map(key=>[key,cheek(ctx,key)]))
  const points=[],colors=[],index=[],targets=names.map(()=>[])
  const rows=Array.from({length:33},(_,i)=>i/32)
  // At neutral, the inner rows are tucked behind the folded ink edge.
  function position(u,v,key){
    const arc=u*u,side=Math.abs(u)
    const wide=key==='Smile',round=key==='RoundLips',talk=key==='PartLips'
    const half=key==='HalfSmile'?(1+u)*.5:key==='HalfSmileRight'?(1-u)*.5:0
    const open=wide||round||talk
    const width=wide?.0291:round?.0076:talk?.010:.01012+.0058*half
    const x=u*width
    // The upper edge stays nearly level between two small lifted corners.
    // The lower lip rolls down from a short return at each corner.
    const hook=.00104*Math.exp(-(((side-.878)/.11)**2))-.00238*side**23
    const corner=Math.exp(-(((side-.84)/.16)**2))
    // The small, downturned neutral line rests in the groove between the lips.
    const seam=1.43668-.00113*arc
    const top=wide?1.44547+hook+.00026*u:open?1.4384+.0005*arc+(round?.001:0):seam+half*.0057*arc
    const fall=Math.pow(Math.max(.0001,1-arc),wide?.59:.58)
    const gap=(wide?.0222:talk?.008:round?.003:0)*fall+(wide?hook*side*(1-side**14):0)
    // Shape the closed lip as a fine brush stroke, a little heavier
    // near the corners and tapered at both tips. Pin the enamel rows
    // between the two ink edges until the jaw opens.
    const ink=(.00087+.00019*corner+.00019*arc)*(1-.91*side**17)
    const folded=(v===0?-.5:v===1?.5:.315)*ink+.000009*(v-.5)
    // Rounding can be added on top of jaw opening. It inherits the
    // same seam instead of subtracting a second copy of it.
    const edge=wide||talk?(v-.5)*.0014*(.35+.65*fall):folded
    const y=top-gap*v-edge
    // Leave room for the matching cheek morph, especially where the
    // middle of a pressed or rounded lip pushes the face forward.
    const centre=(1-arc)**3
    const lift=wide ? .00152+centre*(.00148*(v-.48)**2*4-.00145*(1-v)**6-.0021*v**6)
      : talk||round ? .00145
      : key==='LipPress' ? .00117
      : .00099+.00082*centre*v
    return [x,y,depth.get(key)(x,y)+lift]
  }
  for(let j=0;j<rows.length;j++)for(let i=0;i<=sides;i++){
    const u=i*2/sides-1,v=rows[j]
    const p=position(u,v,'')
    points.push(...p)
    for(const [k,name] of names.entries()){
      const goal=position(u,v,name)
      targets[k].push(...goal.map((val,d)=>val-p[d]))
    }
    const r=Math.abs(u)
    const corner=MathUtils.smoothstep(r,.713,.977)
    const line=new Color(v<.49?0x32151c:0xc58e83)
    if(v<=1/32)line.lerp(new Color(0xf0b199),.85*(1-MathUtils.smoothstep(r,.02,.47)))
    line.lerp(new Color(0x300f14),corner)
    const inset=.047+.028*corner+.56*corner**3
    const inside=MathUtils.smoothstep(v,inset-.022,inset+.022)
      *(1-MathUtils.smoothstep(v,.918-.36*corner,.967-.32*corner))
    // The short break in the enamel arcs into the dark inner corner.
    const cusp=.386+.81*(r-.68)**2+.03*u+.08*Math.exp(-(((r-.782)/.05)**2))
    const notch=Math.exp(-(((v-cusp)/.035)**2)-(((r-.72)/.143)**2))
    const contact=Math.exp(-(((v-.068)/.071)**2))
    const enamel=new Color(0xfffefd).lerp(new Color(0xd89c91),.19*v**2)
    enamel.lerp(new Color(0x5f3034),Math.min(.98,.27*contact+.84*notch+.7*corner))
    colors.push(...line.lerp(enamel,inside).toArray())
    if(i&&j){
      const b=j*(sides+1)+i
      index.push(b-sides-2,b-1,b,b-sides-2,b,b-sides-1)
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.setAttribute('color',new Float32BufferAttribute(colors,3))
  g.setIndex(index)
  const node=ctx.add('Smile • crescent',g,0xffffff,'Head',{extras:{kind:'ink'}})
  const mesh=ctx.glb.meshes[node.mesh]
  mesh.extras={targetNames:names}
  mesh.weights=names.map(()=>0)
  mesh.primitives[0].targets=targets.map(delta=>({POSITION:ctx.store(new Float32Array(delta),'VEC3',true,34962)}))
}
