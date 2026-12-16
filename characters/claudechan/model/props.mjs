import {
  BufferGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute,
  LineCurve3, MathUtils, Matrix4, Shape, ShapeGeometry, SphereGeometry, TubeGeometry, Vector3
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Work in millimetres. Batch rigid parts by finish, keeping both props
// independent of the head and garment meshes for the outfit switches.
const vec=(x,y,z)=>new Vector3(x,y,z)
const bead=(x,y,z,a,b=a,c=a)=>new SphereGeometry(1,14,10).scale(a,b,c).translate(x,y,z)
function line(path,r,closed=false,n=path.length*3){
  const points=path.map(p=>vec(...p))
  const curve=path.length===2?new LineCurve3(...points):new CatmullRomCurve3(points,closed)
  return new TubeGeometry(curve,path.length===2?1:n,r,8,closed)
}
function part(ctx,id,basis){
  const book=id==='book'
  return (label,pieces,color,kind,roughness,metalness=0)=>{
    const g=mergeGeometries(pieces.map(p=>{
      p.deleteAttribute('uv')
      if(!p.index)p.setIndex(Array.from({length:p.attributes.position.count},(_,i)=>i))
      return p
    }))
    if(basis)g.applyMatrix4(basis)
    g.scale(.001,.001,.001)
    const n=ctx.add((book?'Book':'Glasses')+' / '+label,g,color,book?'LeftHand':'Head',
      {roughness,metalness,extras:{kind,accessory:id}})
    n.extras.sourceGroup='클로드쨩/props/'+id
    return ctx.glb.materials[ctx.prim(n).material]
  }
}

function glasses(ctx){
  const add=part(ctx,'glasses')
  const acetate=[],metal=[],pads=[],reflections=[]
  // Soft rectangular rims. The outer corners wrap backwards and the
  // lower edge sits a little nearer the cheek than the brow line.
  const rim=[[9,5],[13,14],[24,17.5],[43,18.4],[59,17.6],[69,14],[74,8],
    [73,-2],[69,-12],[60,-18],[41,-19],[24,-18],[14,-13],[10,-5]]
  const depth=(x,y)=>106+.11*y-.0027*(x-10)**2
  for(const s of [-1,1]){
    const lens=([x,y])=>[x*s,1491+y,depth(x,y)]
    acetate.push(line(rim.map(lens),.82,true,84),
      line([[72*s,1496,96],[77*s,1496,95],[79*s,1496,92]],1.7),
      line([[79*s,1496,92],[80*s,1497,83],[80*s,1499,49],[78*s,1500,21],[77*s,1498,10],[76*s,1492,0]],1.18),
      line([[77*s,1498,11],[76*s,1492,0],[75*s,1479,-12],[74*s,1469,-24]],1.97),
      bead(74*s,1469,-24,2))
    // Barrel, hinge pin, pins in the endpiece and a pair of nose rests.
    metal.push(new CylinderGeometry(1.46,1.46,4.6,14).translate(79*s,1496,92),
      bead(79*s,1498.35,92,1,.34,1),bead(76.7*s,1496.1,96.8,.92,.52,.43),
      line([[9*s,1491,106],[8*s,1490,103],[9*s,1486,101]],.53))
    pads.push(bead(9*s,1485.5,101,1.6,4.1,2.25))
    // Sparse diagonal catches keep the eyes readable in front and profile.
    for(const [x,y,l,w] of [[52,12,9,1.1],[57,10,4,.58]]){
      const p=new Shape()
      p.moveTo(0,0)
      p.quadraticCurveTo(l*.52,w,l,0)
      p.quadraticCurveTo(l*.46,-w,0,0)
      const stroke=new ShapeGeometry(p,10).rotateZ(-2.44).translate(x*s,1491+y,0)
      const a=stroke.attributes.position
      for(let i=0;i<a.count;i++)a.setZ(i,depth(Math.abs(a.getX(i)),a.getY(i)-1491))
      reflections.push(stroke)
    }
  }
  acetate.push(line([[-10,1494,106],[-8,1496,107],[0,1497.5,108],[8,1496,107],[10,1494,106]],1.07))
  add('Espresso acetate',acetate,0x412d32,'leather',.26,.13)
  add('Hinges and pins',metal,0xe1b782,'metal',.25,.63)
  add('Nose pads',pads,0xdfb49b,'fabric',.43)
  const gleam=add('Lens glints',reflections,0xfff9f6,'fabric',.3)
  gleam.pbrMetallicRoughness.baseColorFactor[3]=.35
  gleam.alphaMode='BLEND'
}

function rounded(w,h,r,depth,bevel,z){
  const a=w/2-bevel,b=h/2-bevel
  const p=new Shape()
  p.moveTo(a-r,-b)
  p.quadraticCurveTo(a,-b,a,-b+r).lineTo(a,b-r).quadraticCurveTo(a,b,a-r,b)
  p.lineTo(-a+r,b).quadraticCurveTo(-a,b,-a,b-r).lineTo(-a,-b+r)
  p.quadraticCurveTo(-a,-b,-a+r,-b).closePath()
  return new ExtrudeGeometry(p,{depth:depth-2*bevel,bevelSize:bevel,bevelThickness:bevel,
    bevelSegments:3,curveSegments:6}).translate(0,0,z-depth/2+bevel)
}

// Inset tooling steps inward in quarter circles at the four corners.
function tooling(z){
  const pts=[]
  for(const [i,j] of [[1,1],[-1,1],[-1,-1],[1,-1]]){
    for(let k=0;k<=10;k++){
      const t=(i*j===1?k:10-k)*Math.PI/20
      pts.push([i*(71-5*Math.sin(t)),j*(45-5*Math.cos(t))+2,z])
    }
  }
  pts.push(pts[0])
  return pts.slice(1).map((p,i)=>line([pts[i],p],.32))
}

function quill(gold,highlight){
  // Distinct cut barbs spread from a slightly bowed central rachis.
  const base=8.04
  const shaft=t=>[-62+25*t,-15+34*t-4*t*t,base]
  gold.push(line([[-66,-19,base],shaft(0),shaft(.5),shaft(1)],.56))
  for(let i=0;i<7;i++)for(const s of [-1,1]){
    const p=new Shape(),a=.15+i*.105
    const [x,y]=shaft(a),[u,v]=shaft(a+.128),[h,k]=shaft(Math.min(1,a+.24))
    const w=(s<0?5:4.1)*Math.sin(Math.PI*(i+.9)/8)
    p.moveTo(x,y)
    p.quadraticCurveTo(x+s*w,y-s*w,h+s*w*.83,k-s*w*.83)
    p.quadraticCurveTo(u+s*w*.65,v-s*w*.65,u,v)
    p.lineTo(x,y)
    ;(s<0?gold:highlight).push(new ShapeGeometry(p,8).translate(0,0,base-.08))
  }
  gold.push(line([[-65,-18,base],[-67,-18,base],[-67,-20,base],[-64,-19,base],
    [-60,-15,base],[-55,-13,base],[-48,-14,base],[-42,-12,base],[-44,-11,base]],.32))
  highlight.push(line([[-59,-15.5,base],[-55,-16.5,base],[-56,-19,base],[-58,-18.5,base]],.31))
}

function notebook(ctx,frame){
  const add=part(ctx,'book',frame)
  const covers=[rounded(155,108,4,2.5,.72,6.6),rounded(155,108,4,2.5,.72,-6.6)]
  const spine=(r,w,x)=>new CylinderGeometry(r,r,w,32).rotateZ(Math.PI/2).translate(x,-48,0)
  covers.push(spine(7.95,154,0))
  add('Chestnut calfskin',covers,0x443738,'fabric',.62)
  const ridges=[-61,-29,29,61].map(x=>spine(8.44,3,x))
  ridges.push(line([[-76,-39,7.8],[76,-39,7.8]],.52))
  add('Tooled binding',ridges,0x302528,'leather',.42)
  add('Ivory paper',[rounded(150,103,2,10.8,.33,0)],0xedd5ae,'fabric',.9)
  const leaves=[]
  for(const z of [-4.4,-3.1,-1.9,-.7,.3,1.4,2.2,3.6,4.5]){
    leaves.push(line([[-72,51.5,z],[72,51.5,z]],.117))
    for(const x of [-75,75])leaves.push(line([[x,-43,z],[x,49,z]],.117))
  }
  add('Page edges',leaves,0xc59671,'fabric',.83)
  const gold=tooling(7.90),light=[]
  quill(gold,light)
  const tab=new Shape()
  tab.moveTo(73,-37).lineTo(98,-35.5).lineTo(94,-40).lineTo(99,-44.5).lineTo(73,-46).closePath()
  const ribbon=new ExtrudeGeometry(tab,{depth:.64,bevelEnabled:false}).translate(0,0,-.44)
  add('Grosgrain marker',[ribbon],0x7d263c,'fabric',.58)
  for(const y of [-37.65,-45.15])gold.push(line([[75,y,.23],[97,y+1.33,.23]],.25))
  add('Gold leaf and scroll',gold,0xd9a458,'metal',.34,.46)
  add('Quill highlights',light,0xffdb9c,'metal',.32,.4)
}

// A custom grip closes against opposite sides of the cover. It is a shape
// key, so with the book off the original palm, fingers and nails are intact.
// Keep the left finger joints at rest while holding the book. Both the book
// and grip then follow the wrist through every stride.
function grip(ctx,frame,rest){
  const inverse=rest.clone().invert()
  const smooth=(a,b,x)=>MathUtils.smoothstep(x,a,b)
  for(const n of ctx.keep){
    if(!/\/hands\/Left (hand|nails)$/.test(n.extras?.sourceGroup))continue
    const prim=ctx.prim(n),mesh=ctx.glb.meshes[n.mesh]
    const pos=ctx.attr(n,'POSITION'),normal=ctx.attr(n,'NORMAL')
    const p=vec(),delta=new Float32Array(pos.count*3),target=new Float32Array(delta.length)
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i).multiplyScalar(1000).applyMatrix4(inverse)
      const {x,y}=p
      const t=smooth(54,78,y),f=smooth(41,56,y),gap=11*smooth(53,73,y)
      const thumb=smooth(32.5-4*f-gap,34-gap*.12,-9-x)
      const pad=smooth(1,11,x)
      // Fan the thumb around the top of the boards, leaving the other
      // fingers resting on the leather. Ease the tip pads into contact.
      const lift=(1.45+2.05*pad)*(1-smooth(0,14,y-4*pad))
      const press=4.25*smooth(7,29,y)*(1-f)
      const curled=p.z+lift-press+4.5*smooth(46,55,y)
      const back=p.z-6.45-3.9*smooth(35,55,y)
      const face=7.91
      const front=face+Math.log1p(Math.exp(curled-face))
      const rear=-face-Math.log1p(Math.exp(-back-face))
      p.z=MathUtils.lerp(front,rear,thumb)
      // Draw the thumb inwards and settle the web by the top of the
      // cover. The nail receives the same map as the pad beneath it.
      p.x+=3.2*thumb
      p.y-=3.6*Math.exp(-(((x+39)/6)**2+((y-64)/10)**2))
      const gripped=p.clone().applyMatrix4(frame)
      p.fromBufferAttribute(pos,i).multiplyScalar(1000).lerp(gripped,1-t).multiplyScalar(.001)
      p.toArray(target,3*i)
      p.sub(vec().fromBufferAttribute(pos,i)).toArray(delta,3*i)
    }
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(target,3))
    g.setIndex(ctx.attr(n,'indices'))
    g.computeVertexNormals()
    const dn=g.attributes.normal.array
    for(let i=0;i<normal.count;i++){
      p.fromBufferAttribute(g.attributes.normal,i).sub(vec().fromBufferAttribute(normal,i)).toArray(dn,3*i)
    }
    prim.targets=[{POSITION:ctx.store(delta,'VEC3',true,34962),NORMAL:ctx.store(dn,'VEC3',false,34962)}]
    mesh.weights=[0]
    mesh.extras={...mesh.extras,targetNames:['BookGrip']}
  }
}

export function props(ctx){
  glasses(ctx)
  const j=ctx.rig.joints.findIndex(id=>ctx.nodes[id].name==='LeftHand')
  const wrist=vec().fromArray(ctx.data(ctx.rig.inverseBindMatrices),16*j+12).multiplyScalar(-1000)
  const x=vec(.436,0,-.9).normalize(),z=vec(.9,0,.436).normalize()
  const top=wrist.add(vec(4,-65,2)).addScaledVector(z,-5).addScaledVector(x,9)
  const carry=angle=>{
    const y=vec(0,1,0).applyAxisAngle(x,angle)
    return new Matrix4().makeBasis(x,y,x.clone().cross(y)).setPosition(top.clone().addScaledVector(y,-54))
  }
  // Close on the natural curve of the hand, then roll the lower edge
  // outward a few degrees to clear the skirt in a standing pose.
  const frame=carry(.075)
  notebook(ctx,frame.clone().multiply(new Matrix4().makeTranslation(0,2.25,0)))
  grip(ctx,frame,carry(.16))
}
