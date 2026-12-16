// Gemini's pleated twill. Dimensions are millimetres, +Z faces the camera.
// The fold bottoms, turned edge and ribbon share the same vertices so the
// bands cannot slide apart when the skirt bones carry the cloth forward.
import {BufferGeometry, Float32BufferAttribute, Color} from 'three'

const {cos,sin,PI,abs}=Math
const panels=20
const tau=2*PI
const mix=(a,b,x)=>a+(b-a)*x
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
const bell=(x,w)=>Math.exp(-((x/w)**2))
const paint=h=>new Color(h)
const navy=paint(0x314172),loom=paint(0x46578d)
const coral=paint(0xff4154),blue=paint(0x1584ff),jade=paint(0x00bd8c),gold=paint(0xffce27)
// Front and back both centre the red pair. The far side turns to jade.
const bars=[coral,coral,blue,blue,blue,jade,gold,blue,jade,gold]
const angle=(k,u)=>(k+u)*tau/panels

function batch(ctx,name,roughness) {
  const pos=[],colors=[],index=[],uv=[],seams=[]
  return {
    seams,
    point([x,y,z],c,u,v){
      pos.push(x*.001,y*.001,z*.001)
      colors.push(Math.min(1,c.r),Math.min(1,c.g),Math.min(1,c.b))
      uv.push(u,v)
      return pos.length/3-1
    },
    face(...indices){index.push(...indices)},
    finish(){
      const mesh=new BufferGeometry()
      mesh.setAttribute('position',new Float32BufferAttribute(pos,3))
      mesh.setAttribute('color',new Float32BufferAttribute(colors,3))
      mesh.setAttribute('uv',new Float32BufferAttribute(uv,2))
      mesh.setIndex(index)
      mesh.computeVertexNormals()
      const n=mesh.attributes.normal
      for(const [i,j] of seams){
        const x=n.getX(i)+n.getX(j),y=n.getY(i)+n.getY(j),z=n.getZ(i)+n.getZ(j),m=Math.hypot(x,y,z)
        n.setXYZ(i,x/m,y/m,z/m)
        n.setXYZ(j,x/m,y/m,z/m)
      }
      ctx.add('Skirt / '+name,mesh,0xffffff,'Hips',{roughness,extras:{garment:'skirt',part:name}})
    }
  }
}

// Each of the twenty knife pleats has one crisp pressed edge and a longer
// sloping return underneath the next leaf. Both close flat at the waistband.
function press(u,t){
  const inset=.5-abs(u)
  const width=(u>0?.056:.105)*(.43+.57*t)
  return 1-smooth(inset/width)
}

// The suspenders hold the front and back taut over two shallow chevrons.
// Displacement and thread shade both follow this bias across the pleats.
function tension(a,t){
  const side=abs(sin(a)),line=t+.33*side
  return (bell(line-.395,.07)-.58*bell(line-.46,.05)
    +.56*bell(line-.54,.049)-.42*bell(line-.59,.039))*(1-smooth(side/.77))
}
function drape(k,u,t,offset=0){
  const a=angle(k,u),c=cos(a),s=sin(a)
  const fold=press(u,t),depth=(1.9+7.8*t)*smooth(t*13)
  const bow=sin(PI*t)
  const leaf=.5+1.4*t
  const lip=bell(u-.423,.031)*t
  const radius=offset-depth*fold+lip+leaf*(.72*cos(tau*u)-.26*sin(tau*u))
    +1.38*bow*sin(7*a+2*t)+1.62*t*sin(3*a+.4)
    +2.9*tension(a,t)+.85*sin(12*a+5*t)*bell(t-.21,.14)
  const x=102+98*t+13*bow+radius
  const z=79+83*t+5*bow+radius
  // The two thighs need a little more room off-axis than a true ellipse.
  const scale=1+.062*bow*(2*c*s)**2
  const centre=30*t+9*bow
  // The cut edge dips at the middle of each flat and turns under at the fold.
  const hem=641+20*s*s+3.7*(1-c)+3.2*sin(5*a+.6)+4.2*fold
    -1.7*cos(PI*u)+1.2*sin(tau*u)
  return [x*s*scale,mix(943,hem,t),z*c*scale+centre]
}

function pleats(ctx){
  const cloth=batch(ctx,'Pressed twill and bound hem',.77)
  const columns=[-.5,-.485,-.47,-.45,-.42,-.37,-.28,-.14,0,.14,.28,.37,.42,.45,.47,.485]
  const count=panels*columns.length
  let prev
  function ring(v,point){
    const row=[]
    for(let k=0;k<panels;k++)for(const u of columns){
      const [xyz,color]=point(k,u)
      row.push(cloth.point(xyz,color,(k+u+.5)/panels,v))
    }
    const [xyz,c]=point(0,-.5)
    row.push(cloth.point(xyz,c,1,v))
    cloth.seams.push([row[0],row[count]])
    if(prev)for(let i=0;i<count;i++){
      const j=i+1
      cloth.face(prev[i],row[i],prev[j],prev[j],row[i],row[j])
    }
    prev=row
  }
  // Turned top edge, waistband facings, and dark piping where the skirt joins.
  const belt=[
    [979.5,-3,.39],[982.4,-2,.52],[983,-.8,.75],[982.6,.05,.95],[982,.2,.73],
    [980.7,.28,1.05],[979,.32,.98],[973,.38,1],[964,.5,1.01],[954,.38,1],
    [947,.3,.96],[946,.33,1.06],[944.6,.2,.75],[943.5,0,.45],[943,-.35,.36]
  ]
  for(const [y,d,value] of belt)ring((y-646)/337,(k,u)=>{
    const a=angle(k,u),q=(983-y)/40
    const seam=.36*bell(abs(sin(a))-.59,.023)+.05*bell(sin(a),.19)
    const shade=navy.clone().multiplyScalar(value*(1-seam+.04*sin(13*a)+.075*bell(y-968,6)))
    return [[(100+2*q+d)*sin(a),y,(77+2*q+d)*cos(a)],shade]
  })

  // Fine strips in this section are the piping and the inlaid coloured tape.
  const hem=[
    [.934,0,.95],[.939,0,.74],[.940,.08,.82,1],[.942,.26,1.08,1],
    [.956,.35,1,1],[.966,.31,.91,1],[.968,.12,.74,1],[.969,0,.68],
    [.974,.05,.91],[.985,.12,.83],[.99,.19,1.14],[.996,.12,.48],
    [1,-.35,.4],[1,-1.4,.32],[.998,-2,.33],[.99,-2.25,.41],[.981,-2.5,.47],
    [.97,-2.55,.49],[.945,-2.6,.49],[.92,-2.65,.47],[.875,-2.65,.42],[.83,-2.65,.36],
    [.78,-2.65,.31],[.73,-2.65,.25],[.68,-2.65,.21],[.63,-2.65,.16],[.58,-2.65,.12]
  ]
  const rows=[.002,.006,.013,.024,.042,.063,.086,.11,.14,.18,.23,.28,.33,.38,.43,.48,.53,.58,.63,.68,.73,.78,.83,.87,.90,.92]
  for(const [t,d,value,stripe] of [...rows.map(t=>[t,0,1]),...hem])ring(1-t,(k,u)=>{
    const a=angle(k,u),seam=.5-abs(u)
    const shade=(1-.82*press(u,t))*(.78+.22*smooth(seam/.084))
    const roll=.15*bell(u-.39,.052)-.125*bell(u+.36,.08)
    const grain=.047*sin(7*a-.3)+.032*sin(PI*u)+.045*sin(2*a+.4)
    const raised=1+grain+roll+.14*tension(a,t)+.075*bell(t-.71,.29)
    const pin=.48+.52*smooth(t*12)
    const c=navy.clone()
    if(stripe)c.lerp(bars[k%bars.length],smooth((seam-.027)/.047))
    c.multiplyScalar(value*shade*raised*pin)
    return [drape(k,u,t,d),c]
  })
  cloth.finish()
}

// Tonal four-point satin motifs confined to the flat face of each pleat.
function stars(ctx){
  const star=batch(ctx,'Woven stars',.57)
  function motif(k,u,t,w,h,tilt){
    const c=cos(tilt),s=sin(tilt)
    function vertex(x,y,tone){
      const U=u+w*(x*c-y*s),T=t+h*(x*s+y*c)
      return star.point(drape(k,U,T,1.05),tone,(x+1)/2,(1-y)/2)
    }
    const middle=vertex(0,0,paint(0x7381ad))
    let prev
    for(const r of [.32,.67,1]){
      const ring=[]
      for(let i=0;i<40;i++){
        const a=i*tau/40,x=r*cos(a)**3,y=r*sin(a)**3
        ring.push(vertex(x,y,loom.clone().lerp(paint(0x7d86b0),.53-.22*r-.19*y+.13*x)))
      }
      for(let i=0;i<40;i++){
        const j=(i+1)%40
        if(prev)star.face(prev[i],prev[j],ring[i],ring[i],prev[j],ring[j])
        else star.face(middle,ring[j],ring[i])
      }
      prev=ring
    }
  }
  motif(1,.015,.722,.387,.084,-.084)
  motif(2,-.064,.557,.307,.063,.066)
  motif(2,-.159,.823,.208,.044,.15)
  // The rear illustration has only two flashes, higher up and farther apart.
  motif(11,.02,.364,.363,.092,.105)
  motif(12,-.015,.711,.337,.071,-.096)
  star.finish()
}

export function skirt(ctx){
  pleats(ctx)
  stars(ctx)
}
