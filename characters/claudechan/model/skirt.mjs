// Claude's inverted pleats. Each charcoal panel turns underneath at its
// edge, exposing wedges of plum lining. Keep the hem, facing and fold
// together on the same mesh so that the lining cannot slide during a step.
import {BufferGeometry, Float32BufferAttribute, Color} from 'three'
import {skirtShadows} from '../../geminichan/model/skirt.mjs'
import {animateSkirt as pleatRig} from '../../geminichan/model/motion.mjs'
export {tights} from './tights.mjs'

const {cos,sin,PI,abs}=Math
const panels=20
const tau=2*PI
const mix=(a,b,x)=>a+(b-a)*x
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
const bell=(x,w)=>Math.exp(-((x/w)**2))
const paint=h=>new Color(h)
const charcoal=paint(0x453e42),plum=paint(0x854058)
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
      return ctx.add('Skirt / '+name,mesh,0xffffff,'Hips',{roughness,extras:{garment:'skirt',part:name}})
    }
  }
}

// The front has a central dark fold. At the back the central lining
// shows, and the two insets either side are a little narrower.
function reveal(k,t){
  const i=Math.min(k,panels-k)
  if(i<6 ? !(i%2) : i%2)return 0
  const start=i===1?.18:i===3?.28:.33
  return (i===1?.185:i===5?.156:.179)*smooth((t-start)/(1.26-start))
}

// Symmetric tension beneath the waist and a rounder fall at the sides.
function tension(a,t){
  const side=abs(sin(a)),line=t+.34*side
  return (bell(line-.337,.065)-.61*bell(line-.41,.048)
    +.56*bell(line-.475,.049)-.39*bell(line-.52,.039))*(1-smooth(side/.77))
}

// The upper fold of the wool lies nearly flat. The second catches
// under it and opens into a deeper point at the centre seam.
function folds(x,t){
  const r=Math.hypot(x,.036)
  const a=t+.406*r-.31
  const b=t+.635*r-.448
  const fan=1-smooth((r-.093)/.415)
  const point=1-smooth((r-.05)/.337)
  return .205*fan*smooth(a/.019)*smooth((.101*fan-a)/.051)
    +.225*point*smooth(b/.024)*smooth((.123*point-b)/.071)
}

function drape(k,u,t,offset,value){
  const revealWidth=reveal(k,t)
  const inset=abs(u)
  // Fan the sampling columns out from the centre of each opening. Seven
  // columns across each turned edge keep the stitched lip crisp in profile.
  const spread=(revealWidth-.083)*Math.min(1,inset*10,(.5-inset)/.32)
  const a=angle(k,u+Math.sign(u)*spread),c=cos(a),s=sin(a)
  const bow=sin(PI*t),fold=smooth(t*9)
  const silkWidth=smooth(revealWidth/.04)
  const returnFace=1-smooth((inset-.097-.012*silkWidth)/.040)
  const lip=bell(inset-.16,.018)
  const depth=(1.08+6.37*t)*fold
  // The wool falls in broad planes between opposed folds. Roll each
  // edge over the inset, leaving the silk just behind the seam.
  const crease=bell(inset-.5,.019)*fold
  const flap=smooth((inset-.122)/.054)
  const planeBias=(.33+.67*t)*fold*(.94-3.35*(inset-.16))
  const radius=offset-depth*returnFace+.73*lip*t-.23*crease
    +planeBias*flap+.88*bow*sin(7*a+2*t)+1.26*t*sin(3*a+.4)
    +2.60*tension(a,t)+.46*sin(12*a+5*t)*bell(t-.21,.14)
  const x=102+99*t+12*bow+radius
  const z=79+86*t+5*bow+radius
  const scale=1+.062*bow*(2*c*s)**2
  const centre=32*t+9*bow
  const hem=624+17*s*s+2.8*(1-c)+2.2*sin(5*a+.6)+3.1*returnFace-1.1*flap*cos((.5-inset)*PI)
  const pos=[x*s*scale,mix(943,hem,t),z*c*scale+centre]
  const silk=silkWidth*(1-smooth((inset-.094)/.023))
  // A narrow reflected rim and a deeper, cooler turned edge let the
  // charcoal read as pressed panels. Shade the plum lining independently.
  const glint=bell(inset-.17,.028)
  const wall=bell(inset-.217,.092)
  const plane=1.09-.105*crease+.323*glint-.189*wall+.074*sin(7*a-.3)+.057*sin(2*a+.4)
  const bias=.148*tension(a,t)-.11*bell(s,.086)*bell(t-.62,.27)
  const shadow=.31+.69*smooth((inset-.107-.013*silkWidth)/.054)
  const vest=1-.35*smooth((abs(s)-.31)/.32)*(1-smooth((t-.094)/.093))
  const cloth=charcoal.clone().multiplyScalar((1+bias)*plane*mix(1,shadow,fold)*vest)
  cloth.b*=.961-.11*bias
  cloth.r*=1.04+.042*glint
  // A soft return of light at the centre of the plum insert contrasts
  // with a deeper occlusion under the two overhanging edges.
  const glow=(.29+.66*smooth(t))*(.37+.63*bell(inset,.074))
  const lining=plum.clone().multiplyScalar(glow)
  lining.r*=1.033
  lining.b*=.94
  const hemLight=1-.073*bell(t-.964,.002)+.17*bell(t-.990,.004)
  const color=cloth.lerp(lining,silk)
    .multiplyScalar(value*hemLight*(.49+.51*smooth(t*10)))
  return [pos,color]
}

function pleats(ctx){
  const cloth=batch(ctx,'Pressed twill and bound hem',.76)
  const columns=[-.5,-.47,-.4,-.3,-.22,-.18,-.16,-.146,-.128,-.112,-.1,-.07,0,
    .07,.1,.112,.128,.146,.16,.18,.22,.3,.4,.47]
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
  for(const [y,d,value] of belt)ring((y-624)/359,(k,u)=>{
    const a=angle(k,u),q=(983-y)/40
    const seam=.36*bell(abs(sin(a))-.59,.023)+.08*bell(sin(a),.05)
    const roll=.12*bell(y-967,7)-.18*bell(y-980,2.5)+.13*bell(y-946,.83)
    const shade=charcoal.clone().multiplyScalar(value*(1-seam+.05*sin(8*a)+roll))
    return [[(100+2*q+d)*sin(a),y,(77+2*q+d)*cos(a)],shade]
  })

  // Pick-stitched lower band and turned facing. Darken the lining with
  // distance from the opening to avoid a bright inner rim in a stride.
  const hem=[
    [.958,0,1],[.962,.08,.87],[.964,.16,.71],[.966,.22,1.1],
    [.974,.05,.96],[.985,.12,.91],[.99,.19,1.11],[.996,.12,.74],
    [1,-.35,.51],[1,-1.4,.37],[.998,-2,.33],[.99,-2.25,.41],
    [.98,-2.55,.49],[.945,-2.6,.49],[.92,-2.65,.47],[.875,-2.65,.42],[.83,-2.65,.36],
    [.78,-2.65,.31],[.73,-2.65,.25],[.68,-2.65,.21],[.63,-2.65,.16],[.58,-2.65,.12]
  ]
  const rows=[.002,.006,.013,.024,.042,.063,.086,.11,.14,.18,.23,.28,.33,.38,.43,.48,.53,.58,.63,.68,.73,.78,.83,.87,.9,.92,.94]
  for(const [t,d,value] of [...rows.map(t=>[t,0,1]),...hem])
    ring(1-t,(k,u)=>drape(k,u,t,d,value))
  skirtShadows(ctx,cloth.finish(),folds,.964,0)
}

export function skirt(ctx){ pleats(ctx) }

// Anchor the first 35 mm under the vest to the same joint as the chain.
// Ease into the swinging pleats over the next 166 mm so the skirt can
// drape across the raised knee without a hard horizontal crease.
export function animateSkirt(ctx){
  pleatRig(ctx)
  const hips=ctx.rig.joints.findIndex(i=>ctx.nodes[i].name==='Hips')
  for(const n of ctx.keep)if(n.extras?.garment==='skirt'){
    const p=ctx.attr(n,'POSITION'),w=ctx.attr(n,'WEIGHTS_0'),j=ctx.attr(n,'JOINTS_0')
    for(let i=0;i<p.count;i++){
      const free=smooth((.908-p.getY(i))/.166)
      if(free>1-1e-6)continue
      const a=w.getY(i)*free,b=w.getZ(i)*free
      w.setXYZW(i,1-a-b,a,b,0)
      j.setXYZW(i,hips,a?j.getY(i):0,b?j.getZ(i):0,0)
    }
  }
}
