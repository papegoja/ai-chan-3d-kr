// Transfer the tailored panels, decals and hardware onto the motion rig.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {fitSleeve} from './sleeves.mjs'
import {Matrix3,Vector3} from 'three'

const bell=(x,r)=>Math.exp(-x*x/(r*r))
function ramp(a,b,x){
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

// One map for the outer shell, facing, welt pockets, tacks, badges and
// hardware so the parts stay registered across the roll of the lapel.
function shape(x,y,z){
  const u=Math.abs(x),s=Math.sign(x)
  const top=ramp(1140,1330,y),side=ramp(48,128,u)
  const front=ramp(15,103,z),back=ramp(-20,-82,z)
  // Roll unsupported fabric back from the zipper and around the pocket,
  // making room for the vest and the seat below it.
  const band=ramp(930,1020,y)*ramp(1200,1100,y)
  const seat=bell(y-934,89)
  const yoke=bell(y-1293,75)*bell(u-117,44)
  const fold=bell(y-1337,45)*ramp(8,65,z)*ramp(77,128,u)
  const lift=top*(6+24*side)*ramp(1400,1317,y)
  const rim=ramp(1346,1388,y)*ramp(80,47,Math.hypot(x,z))
  const hood=ramp(-22,-97,z)*ramp(1290,1382,y)
  const roll=ramp(93,153,u)*bell(y-1321,47)*bell(z-13,66)
  const shoulder=11*bell(u-97,33)*bell(y-1334,31)*bell(z,56)
  const nape=6*bell(u-62,21)*bell(y-1376,28)*ramp(24,-24,z)
  const h=y+lift+7*roll-9*rim-12*fold+9*hood+shoulder-nape
  const out=front*((9+4*ramp(1170,1250,h))*bell(u-87,45)*ramp(1120,1180,h)*ramp(1310,1252,h)+band*8)
  const chest=(32+1.5*bell(u-55,23))*bell(h-1220,77)*ramp(122,69,u+out)
  const tuck=ramp(1251,1313,h)*ramp(1384,1355,h)*ramp(28,68,z)
  const facing=tuck*ramp(99,46,u)
  const [X,Y,Z]=[
    x+s*(hemEase(u,y,z)+top*side*3+seat*side*4+out+6*roll-11*facing)+x*.305*rim,
    h,
    z+front*(chest+seat*7-24*band*ramp(57,104,u)-15*ramp(83,119,u)*bell(h-1022,73))-back*(5*top+seat*9)+
      yoke*(16*ramp(0,38,z)-15*ramp(-12,-45,z))+z*.25*rim-21*tuck-3*facing+7*tuck*bell(h-1352,18)-6*hood
  ]
  // Drop the inner roll to cover the shoulder seam on a forward swing.
  const neck=bell(Math.abs(X)-65,29)*bell(Y-1372,24)*ramp(70,37,Math.abs(Z))
  const lip=bell(Math.abs(X)-44,20)*bell(Y-1310,61)*ramp(30,70,Z)

  // The harness sits about 96 mm off centre in the front sheet. Bring it
  // and the shell in together and ease the backing over the moving chest.
  const w=Math.abs(X)
  const bandFit=ramp(1125,1194,Y)*ramp(1332,1273,Y)
  const harness=bandFit*ramp(43,100,Z)*ramp(46,94,w)*(1-.19*ramp(96,132,w))
  const bevel=ramp(68,102,w)*ramp(138,110,w)
  const support=20*bevel*bell(Y-1220,48)-6*ramp(1218,1267,Y)*ramp(75,110,w)

  // Stop the side taper below the armhole, where the sleeve still needs
  // room to rotate. The narrow blue tabs turn in with the waist panels.
  const waist=ramp(998,1092,Y)*ramp(1179,1131,Y)
  const flank=ramp(975,1098,Y)*ramp(1160,1108,Y)
  const pocket=ramp(45,102,Z)*ramp(63,102,w)
  const taper=11*flank*ramp(67,122,w)*(1-.95*ramp(40,108,Z))
  const dx=taper+(7*waist+bandFit)*pocket+15*harness
  const dz=harness*support+4*flank*ramp(-36,-92,Z)
    -pocket*(13*waist+11*bell(Y-996,48)*ramp(97,131,w))
  const gather=ramp(1310,1344,Y)*ramp(1404,1363,Y)*ramp(142,176,w)
  return [X-s*(10*lip+dx+16*gather),Y-5.2*neck,Z-7*lip+dz+profileFit(Y,Z,w)]
}

// Take up the back between the seat and shoulder blade. Keep the inner
// edge of the front clear of the halter on both levels of detail.
function profileFit(y,z,x){
  const back=ramp(908,1065,y)*ramp(1300,1210,y)
  const draw=16+5.5*bell(y-1060,110)
  const front=ramp(92,132,z)*ramp(1042,1120,y)*ramp(1263,1228,y)
  return draw*back*ramp(-18,-85,z)-ramp(57,81,x)*front*(2.6+4*bell(y-1155,31)+2*ramp(1223,1245,y))
}

function hemEase(u,y,z){
  const ease=1.7*ramp(87,147,u)*bell(z-54,44)*bell(y-887,67)
  const pull=13*ramp(885,846,y)*ramp(95,135,z)
  return ease-pull
}
// Let the front of the hem yield to the
// passing hand instead of following the full outward swing of the thigh.
function fitHem({positions,joints,weights,bones}){
  const hips=bones.indexOf('Hips')
  for(let i=0,j=0;i<positions.length;i+=3,j+=4){
    const x=positions[i]*1000,y=positions[i+1]*1000,z=positions[i+2]*1000
    const yieldAmount=.38*ramp(98,134,Math.abs(x))*ramp(-8,68,z)*bell(y-915,68)
    if(yieldAmount<.001)continue
    let hem=-1,hip=-1
    for(let q=j;q<j+4;q++){
      if(bones[joints[q]]===(x>0?'LeftHem':'RightHem'))hem=q
      if(joints[q]===hips)hip=q
    }
    if(hip<0)for(let q=j;q<j+4;q++)if(!weights[q]){hip=q;break}
    if(hem<0||hip<0)continue
    const delta=weights[hem]*yieldAmount
    weights[hem]-=delta
    joints[hip]=hips
    weights[hip]+=delta
  }
}

function fitShell({positions:p,normals:n}){
  // Finite differences of the same deformation transport normals without
  // breaking hard edges at the metalwork or changing the seam normals.
  const J=new Matrix3(),N=new Vector3()
  for(let i=0;i<p.length;i+=3){
    const x=p[i]*1000,y=p[i+1]*1000,z=p[i+2]*1000,d=.01
    const center=shape(x,y,z)
    const dx=shape(x+d,y,z),dy=shape(x,y+d,z),dz=shape(x,y,z+d)
    for(let k=0;k<3;k++){
      p[i+k]=center[k]/1000
      J.elements[k]=(dx[k]-center[k])/d
      J.elements[k+3]=(dy[k]-center[k])/d
      J.elements[k+6]=(dz[k]-center[k])/d
    }
    N.fromArray(n,i).applyMatrix3(J.invert().transpose()).normalize().toArray(n,i)
  }
}

function jacketSource(far){
  return new URL(far?'./assets/jacket-far.glb':'./assets/jacket.glb',import.meta.url)
}
// The coarse lining has long diagonals that bridge across the curved
// placket, and its outer shell can cut through the raised lettering.
// Keep the surfaces that sandwich the reflective hem and the back print
// registered at distance. The thin edge disappears on coarse diagonals.
export function panels(far,bones){
  const pieces=readPanels(far,bones)
  if(far){
    const detailed=readPanels(false,bones)
    for(const [i,piece] of pieces.entries()){
      const group=piece.node.extras.sourceGroup
      const shell=group.includes('Shell ·') && [
        'Parka / graphite lining','Parka / milk ripstop','Parka / webbing',
        'Parka / selvage','Parka / black inset'
      ].includes(piece.material.name)
      if(shell||group.includes('Insignia · back print')){
        assert.equal(detailed[i].node.name,piece.node.name)
        pieces[i]=detailed[i]
      }
    }
  }
  return pieces
}

function readPanels(far,bones){
  const bytes=readFileSync(jacketSource(far)),end=20+bytes.readUInt32LE(12)
  const doc=JSON.parse(bytes.subarray(20,end))
  const remap=doc.skins[0].joints.map(i=>bones.indexOf(doc.nodes[i].name))
  assert.equal(remap.length,bones.length)
  assert(!remap.includes(-1))
  const typed=id=>{
    const {bufferView:v,byteOffset=0,componentType,type,count}=doc.accessors[id]
    const ArrayType={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[componentType]
    const view=doc.bufferViews[v]
    assert(!view.byteStride||view.byteStride===ArrayType.BYTES_PER_ELEMENT*({VEC3:3,VEC4:4}[type]))
    return new ArrayType(bytes.buffer,bytes.byteOffset+end+8+(view.byteOffset||0)+byteOffset,
       count*({VEC3:3,VEC4:4,SCALAR:1}[type])).slice()
  }
  const pieces=[]
  for (const node of doc.nodes) {
    if(node.mesh===undefined)continue
    const m=doc.meshes[node.mesh],p=m.primitives[0],material=doc.materials[p.material]
    if(!/^(Parka \/|Sleeve •)/.test(material.name))continue
    assert(m.primitives.length===1&&!p.targets&&node.skin===0)
    const a=p.attributes
    const positions=typed(a.POSITION),normals=typed(a.NORMAL),indices=typed(p.indices)
    const color=a.COLOR_0==null?null:typed(a.COLOR_0)
    const joints=Uint16Array.from(typed(a.JOINTS_0),j=>remap[j])
    const packed=typed(a.WEIGHTS_0)
    const weights=Float32Array.from(packed,w=>w/(packed.BYTES_PER_ELEMENT===1?255:65535))
    const part={node,material,positions,normals,joints,weights,indices,color,far,bones}
    if(material.name.startsWith('Sleeve'))fitSleeve(part,pieces)
    else {fitShell(part);fitHem(part)}
    pieces.push(part)
  }
  assert.equal(pieces.length,69)
  return pieces
}

export function addJacket(doc,scene,accessor,far){
  const bones=doc.skins[0].joints.map(i=>doc.nodes[i].name)
  const pieces=panels(far,bones)
  scene.extras.outfit='Jacket'
  for(const n of doc.nodes)if(n.extras?.sourceGroup?.endsWith('/Wrist wrap'))n.extras.wardrobe='halter'
  const materials=new Map()
  const vertex={target:34962}
  for(const {node,material,positions,normals,joints,weights,indices,color} of pieces){
    if(!materials.has(material))materials.set(material,doc.materials.push(material)-1)
    const attributes={
      POSITION:accessor(positions,'VEC3',{...vertex,range:true}),NORMAL:accessor(normals,'VEC3',vertex),
      JOINTS_0:accessor(joints.map((j,i)=>weights[i]===0?0:j),'VEC4',vertex),
      WEIGHTS_0:accessor(weights,'VEC4',vertex)}
    if(color)attributes.COLOR_0=accessor(color,'VEC3',vertex)
    const primitive={attributes,material:materials.get(material),indices:accessor(indices,'SCALAR',{target:34963})}
    const mesh=doc.meshes.push({name:node.name,primitives:[primitive]})-1
    const extras={...node.extras,wardrobe:'jacket'}
    scene.nodes.push(doc.nodes.push({name:node.name,mesh,skin:0,extras})-1)
  }
}
