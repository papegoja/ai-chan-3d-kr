// Gemini's pleated twill. Dimensions are millimetres, +Z faces the camera.
// The fold bottoms, turned edge and ribbon share the same vertices so the
// bands cannot slide apart when the skirt bones carry the cloth forward.
import {BufferGeometry, Float32BufferAttribute, Color} from 'three'
import {grayscale} from './weave.mjs'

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
      return ctx.add('Skirt / '+name,mesh,0xffffff,'Hips',{roughness,extras:{garment:'skirt',part:name}})
    }
  }
}

// Each of the twenty knife pleats has one crisp pressed edge and a longer
// sloping return underneath the next leaf. Both close flat at the waistband.
function press(u,t){
  const inset=.5-abs(u)
  const width=(u>0?.052:.098)*(.52+.48*t)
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
  const fold=press(u,t),depth=(1.45+8.15*t)*smooth(t*10)
  const bow=sin(PI*t)
  // The leading edge is pressed flat. Cut a shallow diagonal across
  // each panel, then tuck it sharply under the adjoining one.
  const flat=(.49+.51*t)*(5.6*u*u+2.12*u-.71)
  const lip=bell(u-.438,.023)*(.37+.28*t)
  const flatness=smooth(t*6)
  const relief=flatness*(flat+lip-.74*bell(u+.36,.106))
  const radius=offset-depth*fold+relief
    +1.10*bow*sin(7*a+2*t)+1.48*t*sin(3*a+.4)
    +2.48*tension(a,t)+.44*sin(12*a+5*t)*bell(t-.21,.14)
  const x=102+98*t+13*bow+radius
  const z=79+83*t+5*bow+radius
  // The two thighs need a little more room off-axis than a true ellipse.
  const scale=1+.062*bow*(2*c*s)**2
  const centre=30*t+9*bow
  // The cut edge dips at the middle of each flat and turns under at the fold.
  const hem=641+20*s*s+3.7*(1-c)+3.2*sin(5*a+.6)+3.6*fold
    -1.1*cos(PI*u)-1.75*u
  return [x*s*scale,mix(943,hem,t),z*c*scale+centre]
}

// Both skirts have a continuous pattern with the front centred half a
// panel past the cut. Store the small shadows on the unscaled UV chart
// so that they follow the cloth independently of the repeating weave.
export function skirtShadows(ctx,node,draft,hem,turn){
  const width=3072,height=1024
  const pixels=Buffer.alloc(height*(width+1))
  for(let i=0;i<width;i++){
    const a=tau*((i+.5)/width-.5/panels)
    const x=sin(a),front=cos(a)>0
    // A continuous row of tonal pick stitches follows the hem of each
    // pleat, stopping in the return. The surface uses a single UV chart.
    const panel=(i+.5)*panels/width
    const u=panel-Math.floor(panel)-.5
    const face=smooth((abs(abs(u)-turn)-.068)/.065)
    const thread=.46*face*smooth((cos(tau*15*panel)+.38)/.63)
    for(let j=0;j<height;j++){
      const t=1-(j+.5)/height
      // The facing overlaps the first part of this chart.
      const ao=t>.12&&t<.88?draft(x,t)*smooth((t-.12)/.056)*(front?1:.27):0
      const stitch=abs(t-hem)<.005?thread*bell(t-hem,.0016):0
      pixels[j*(width+1)+i+1]=Math.round(255*(1-ao-stitch))
    }
  }
  const {glb}=ctx
  const png=grayscale(width,height,pixels)
  const bufferView=glb.accessors[ctx.store(png,'SCALAR')].bufferView
  const source=glb.images.push({name:'Pressed folds',mimeType:'image/png',bufferView})-1
  const sampler=glb.samplers.push({magFilter:9729,minFilter:9987,wrapS:10497,wrapT:33071})-1
  const index=glb.textures.push({source,sampler})-1
  glb.materials[ctx.prim(node).material].occlusionTexture={index,strength:.60}
}

// A broad shallow pull across the front, then a shorter return below it.
function folds(x,t){
  const r=Math.hypot(x,.032)
  const a=t+.445*r+.045*x-.448
  const b=t+.579*r-.026*x-.59
  const depth=1-smooth((r-.146)/.512)
  const returnDepth=1-smooth((r-.075)/.408)
  const first=smooth(a/.015)*smooth((.077*depth-a)/.044)
  const second=smooth(b/.018)*smooth((.066*returnDepth-b)/.046)
  return .243*depth*first+.202*returnDepth*second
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
    // Contact shadow under the clasp and a narrow glint on the rolled seam.
    const side=abs(sin(a)),strap=bell(side-.593,.14)
    const seam=.32*bell(side-.59,.023)+.11*bell(side-.97,.018)
    const roll=.13*bell(y-971,7)-.17*bell(y-981,2.5)+.11*bell(y-946,.83)
    const shade=navy.clone().multiplyScalar(value*(1-seam+roll-.49*strap+.05*cos(7*a)))
    return [[(100+2*q+d)*sin(a),y,(77+2*q+d)*cos(a)],shade]
  })

  // Fine strips in this section are the piping and the inlaid coloured tape.
  const hem=[
    [.934,0,.95],[.939,0,.74],[.940,.08,.82,1],[.942,.26,1.08,1],
    [.956,.35,1,1],[.966,.31,.91,1],[.968,.12,.74,1],[.969,0,.68],
    [.974,.05,.91],[.980,.12,.99],[.982,.06,.86],[.984,.14,1.05],[.986,.12,.90],[.99,.19,1.14],[.996,.12,.48],
    [1,-.35,.4],[1,-1.4,.32],[.998,-2,.33],[.99,-2.25,.41],[.981,-2.5,.47],
    [.97,-2.55,.49],[.945,-2.6,.49],[.92,-2.65,.47],[.875,-2.65,.42],[.83,-2.65,.36],
    [.78,-2.65,.31],[.73,-2.65,.25],[.68,-2.65,.21],[.63,-2.65,.16],[.58,-2.65,.12]
  ]
  const rows=[.002,.006,.013,.024,.042,.063,.086,.11,.14,.18,.23,.28,.33,.38,.43,.48,.53,.58,.63,.68,.73,.78,.83,.87,.90,.92]
  for(const [t,d,value,stripe] of [...rows.map(t=>[t,0,1]),...hem])ring(1-t,(k,u)=>{
    const a=angle(k,u),seam=.5-abs(u)
    const shadow=(1-.83*press(u,t))*(.61+.39*smooth(seam/(u>0?.067:.135)))
    // The pressed lip turns into a narrow bright plane, opposite a wider
    // return. Pull the highlight in towards the centre at the lower edge.
    const lip=bell(u-.411+.022*t,.037+.018*t)
    const turn=1-smooth((u+.395)/.245)
    const plane=.19*lip-.31*turn+.071*sin(7*a-.3)+.064*sin(2*a+.4)
    const raised=.154*tension(a,t)-.205*bell(t+.18*abs(sin(a))-.111,.04)
    const dart=bell(abs(sin(a))-.584,.148)*bell(t,.12)
    const pin=(.41+.59*smooth(t*9))*(1-.27*dart)
    const border=1-.14*bell(t-.93,.019)+.27*bell(t-.99,.004)
    const c=navy.clone()
    if(stripe)c.lerp(bars[k%bars.length],smooth((seam-.024)/.056))
    const face=1+plane+.097*bell(t-.74,.19)
    c.multiplyScalar(value*shadow*pin*face*(stripe?1:1+raised)*border)
    if(!stripe){
      // A cool reflection spreads over the right-hand face and tightens
      // along the pressed ridge. Keep the coloured tape free of the tint.
      const faceLight=smooth((u-.08+.11*t)/.235)*(1-smooth((u-.39)/.066))
      const blue=(.235*faceLight+.31*lip)*(.28+.72*smooth(t))
      c.b*=1.022-.12*raised+blue
      c.g*=.96+.34*blue
      c.r*=.91+.06*raised+.10*blue
    }
    return [drape(k,u,t,d),c]
  })
  skirtShadows(ctx,cloth.finish(),folds,.982,.5)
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
    const middle=vertex(0,0,paint(0x8090bd))
    let prev
    for(const r of [.32,.67,1]){
      const ring=[]
      for(let i=0;i<40;i++){
        const a=i*tau/40,x=r*cos(a)**3,y=r*sin(a)**3
        ring.push(vertex(x,y,loom.clone().lerp(paint(0x8793bc),.51-.23*r-.14*y+.15*x+.08*cos(a*4))))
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
