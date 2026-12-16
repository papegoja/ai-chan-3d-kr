import {BufferGeometry,Float32BufferAttribute,Color,MathUtils} from 'three'

// Interpolate the actual jaw surface for each lip target. The mouth follows
// the curve of the face even in profile, with separate contours for the
// top lip, tooth line, corners and lower lip.
function cheek(ctx){
  const skull=ctx.nodes.find(n=>n.name==='Head shell')
  const a=ctx.attr(skull,'POSITION'),idx=ctx.attr(skull,'indices').array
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

export function smile(ctx){
  const depth=cheek(ctx),sides=64
  const names=['Smile','HalfSmile','HalfSmileRight','PartLips','RoundLips','LipPress']
  const points=[],colors=[],index=[],targets=names.map(()=>[])
  const rows=[0,.06,.115,.16,.23,.42,.62,.76,.835,.9,.96,1]
  // At neutral, the inner rows are tucked behind the folded ink edge.
  function position(u,v,key){
    const arc=u*u,fall=Math.pow(Math.max(.0001,1-arc),.63)
    const wide=key==='Smile',round=key==='RoundLips',talk=key==='PartLips'
    const half=key==='HalfSmile'?(1+u)*.5:key==='HalfSmileRight'?(1-u)*.5:0
    const width=wide?.0275:round?.0065:talk?.010:.012+.004*half
    const x=u*width
    const top=1.434+(wide?.0036*arc+.00175*u:.0014*arc)+half*.004*arc+(round?.002:0)
    const gap=(wide?.0152:talk?.008:round?.003:.00006)*fall
    const rim=wide||round||talk?v:.5+.5*(2*v-1)**5+.09*(v-.5)
    const edge=(rim-.5)*.0014*(.35+.65*fall)
    const y=top-gap*v-edge
    return [x,y,depth(x,y)+.0012+(wide?.00038:0)]
  }
  for(let j=0;j<rows.length;j++)for(let i=0;i<=sides;i++){
    const u=i*2/sides-1,v=rows[j]
    const p=position(u,v,'')
    points.push(...p)
    for(const [k,name] of names.entries()){
      const goal=position(u,v,name)
      targets[k].push(...goal.map((val,d)=>val-p[d]))
    }
    const line=new Color(v<.5?0x522234:0x8b444a)
    const inside=MathUtils.smoothstep(v,.055,.16)*(1-MathUtils.smoothstep(v,.82,.96))
    const enamel=new Color(0xfffdfa).lerp(new Color(0xcca8b6),.52*Math.exp(-((v-.18)**2)/.02))
    enamel.lerp(new Color(0xd5857a),.53*MathUtils.smoothstep(v,.73,.94))
    const corner=MathUtils.smoothstep(Math.abs(u),.65,.94)
    // Tiny warm shadow at the mouth corners and the lower tooth edge.
    const notch=Math.exp(-((Math.abs(u)-.58)**2)/.004-((v-.54)**2)/.029)
    enamel.lerp(new Color(0xb98992),.21*notch+.53*corner)
    const shade=MathUtils.smoothstep(Math.abs(u),.805,.955)
    colors.push(...line.lerp(enamel,inside*(1-shade)).toArray())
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
