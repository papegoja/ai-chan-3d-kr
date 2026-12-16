// Assemble the skinned surface, facial controls, equipment, jacket and motion clips.
import assert from 'node:assert/strict'
import {addJacket} from './parka.mjs'
import {fitBoots} from './boots.mjs'
import {fitCollar,collarPrint,onCollar} from './collar.mjs'
import {fitHair} from './hair.mjs'
import {iris} from './iris.mjs'
import {fitFace} from './face.mjs'
import {fitWrists} from './wrists.mjs'
import {fitPouch} from './pouch.mjs'
import {garment} from './garment.mjs'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {validateBytes} from 'gltf-validator'

const root=dirname(fileURLToPath(import.meta.url))
const group='지피쨩/body/Body'
const paces=['Run','Idle','Walk','Sprint','Stroll']
const align=n=>Math.ceil(n/4)*4

function read(path){
  const b=readFileSync(path)
  assert(b.readUInt32LE(0)===0x46546c67&&b.readUInt32LE(4)===2&&b.readUInt32LE(8)===b.length)
  const end=20+b.readUInt32LE(12)
  const doc=JSON.parse(b.subarray(20,end)),bin=b.subarray(end+8)
  assert(b.readUInt32LE(end+4)===0x004e4942&&b.readUInt32LE(end)===bin.length)
  return {doc,bin}
}
function encode(doc,chunks){
  const json=Buffer.from(JSON.stringify(doc)),end=20+align(json.length)
  const b=Buffer.alloc(end+8+doc.buffers[0].byteLength)
  b.writeUInt32LE(0x46546c67,0)
  b.writeUInt32LE(2,4)
  b.writeUInt32LE(b.length,8)
  b.writeUInt32LE(end-20,12)
  b.writeUInt32LE(0x4e4f534a,16)
  json.copy(b,20)
  b.fill(32,20+json.length,end)
  b.writeUInt32LE(b.length-end-8,end)
  b.writeUInt32LE(0x004e4942,end+4)
  let offset=end+8
  for(const bytes of chunks){
    b.set(bytes,offset)
    offset+=align(bytes.length)
  }
  assert.equal(offset,b.length)
  return b
}
function bounds(data,size){
  const min=Array(size).fill(Infinity),max=Array(size).fill(-Infinity)
  for(let i=0;i<data.length;i++){
    const j=i%size,v=data[i]
    min[j]=Math.min(min[j],v)
    max[j]=Math.max(max[j],v)
  }
  assert(min.every(Number.isFinite)&&max.every(Number.isFinite),'Invalid GLB bounds')
  return {min,max}
}

function viewBytes({doc,bin},id){
  const view=doc.bufferViews[id],start=view.byteOffset||0
  return bin.subarray(start,start+view.byteLength)
}

// Copy only referenced accessors, views and materials, sharing repeated views.
function assemble(source,body,cloth,far){
  const old=source.doc,scene=structuredClone(old.scenes[old.scene??0])
  const doc={asset:{...old.asset,generator:'GP-chan'},scene:0,scenes:[scene],
    nodes:[],meshes:[],materials:[],skins:structuredClone(old.skins),textures:old.textures.slice(),
    samplers:old.samplers,buffers:[{byteLength:0}],bufferViews:[],accessors:[]}
  const chunks=[]
  function put(bytes,meta={}){
    const buffer=doc.buffers[0],byteOffset=buffer.byteLength
    const chunk=new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength)
    chunks.push(chunk)
    buffer.byteLength+=align(chunk.length)
    return doc.bufferViews.push({...meta,buffer:0,byteOffset,byteLength:chunk.length})-1
  }
  function memo(fn){
    const map=new Map()
    return id=>{if(!map.has(id))map.set(id,fn(id));return map.get(id)}
  }
  const view=memo(id=>put(viewBytes(source,id),old.bufferViews[id]))
  const attr=memo(id=>{
    const a=old.accessors[id]
    assert(!a.sparse&&a.bufferView!==undefined)
    return doc.accessors.push({...a,bufferView:view(a.bufferView)})-1
  })
  const material=memo(id=>doc.materials.push(old.materials[id])-1)
  const remap=set=>Object.fromEntries(Object.entries(set).map(([key,i])=>[key,attr(i)]))
  const mesh=memo(id=>{
    const m=structuredClone(old.meshes[id])
    for(const p of m.primitives){
      p.attributes=remap(p.attributes)
      if(p.targets)p.targets=p.targets.map(remap)
      p.indices=attr(p.indices)
      p.material=material(p.material)
    }
    return doc.meshes.push(m)-1
  })
  const eyes=new Map(old.textures.filter(t=>t.name?.startsWith('Sapphire • ')).map(t=>[t.source,t.name.endsWith('L')]))
  doc.images=old.images.map((image,i)=>({...image,bufferView:eyes.has(i)
    ?put(iris(viewBytes(source,image.bufferView),eyes.get(i))):view(image.bufferView)}))
  const index=new Map()
  for(const [i,n] of old.nodes.entries()){
    if(collarPrint(n))continue
    const copy=structuredClone(n)
    if(copy.mesh!==undefined)copy.mesh=mesh(copy.mesh)
    index.set(i,doc.nodes.push(copy)-1)
  }
  const node=id=>{assert(index.has(id));return index.get(id)}
  for(const n of doc.nodes)if(n.children)n.children=n.children.map(node)
  for(const skin of doc.skins){
    skin.joints=skin.joints.map(node)
    skin.skeleton=node(skin.skeleton)
    skin.inverseBindMatrices=attr(skin.inverseBindMatrices)
  }
  assert.equal(doc.meshes.length,129)
  assert.equal(doc.skins[0].joints.length,94)
  scene.name='GP-chan'
  Object.assign(scene.extras,{variant:'Motion',headScale:1,headPivot:[0,1.650,0]})
  scene.nodes=scene.nodes.filter(i=>index.has(i)).map(node)

  // A target uses sparse vectors if its nonzero entries and indices together
  // take less space than the full array. There is no displacement threshold.
  function accessor(data,type,{target,range=false,sparse=false}={}){
    const size={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[type],count=data.length/size
    const componentType=data instanceof Float32Array?5126:data instanceof Uint32Array?5125:
      data instanceof Uint16Array?5123:data instanceof Uint8Array?5121:0
    assert(componentType&&Number.isInteger(count)&&count>0)
    const a={type,componentType,count}
    if(range)Object.assign(a,bounds(data,size))
    if(sparse){
      assert(size===3&&componentType===5126)
      const Index=count<=65536?Uint16Array:Uint32Array
      const ids=new Index(count)
      let nz=0
      for(let i=0;i<count;i++)if(data[3*i]!==0||data[3*i+1]!==0||data[3*i+2]!==0)ids[nz++]=i
      if(nz>0&&nz*(12+ids.BYTES_PER_ELEMENT)<data.byteLength){
        const values=new Float32Array(3*nz)
        for(let i=0;i<nz;i++)for(let k=0;k<3;k++)values[3*i+k]=data[3*ids[i]+k]
        a.sparse={count:nz,indices:{bufferView:put(ids.subarray(0,nz)),componentType:Index===Uint16Array?5123:5125},
          values:{bufferView:put(values)}}
      }
    }
    if(!a.sparse)a.bufferView=put(data,target?{target}:{})
    return doc.accessors.push(a)-1
  }

  const {positions,normals,indices,colors,joints,weights,targets=[],clips={}}=body
  const count=positions.length/3
  assert.equal(normals.length,3*count)
  assert.equal(colors.length,3*count)
  assert.equal(joints.length,4*count)
  assert.equal(weights.length,4*count)
  assert.equal(indices.length%3,0)
  const vertex={target:34962}

  // The transfer mesh combines the raised GPT collar lettering with other
  // garment printing. Keep the disconnected letter islands and their skin.
  const transfer=old.nodes.find(collarPrint)
  const ink=old.meshes[transfer.mesh].primitives[0]
  const array=id=>{
    const a=old.accessors[id],v=viewBytes(source,a.bufferView)
    const ArrayType={5121:Uint8Array,5123:Uint16Array,5126:Float32Array}[a.componentType]
    return new ArrayType(v.buffer,v.byteOffset+(a.byteOffset||0),a.count*({VEC3:3,VEC4:4,SCALAR:1}[a.type]))
  }
  const xyz=array(ink.attributes.POSITION),tri=array(ink.indices)
  const lookup=new Map(),faces=[]
  for(let i=0;i<tri.length;i+=3){
    const ids=tri.subarray(i,i+3)
    const above=k=>onCollar(xyz[k*3+1])
    if(!ids.some(above))continue
    assert(ids.every(above),'Collar cut crosses an original triangle')
    for(const k of ids){
      if(!lookup.has(k))lookup.set(k,lookup.size)
      faces.push(lookup.get(k))
    }
  }
  assert([80,182].includes(faces.length/3))
  const glyphs={indices:accessor(new Uint16Array(faces),'SCALAR',{target:34963}),
    material:material(ink.material),attributes:{}}
  for(const [key,id] of Object.entries(ink.attributes)){
    const a=old.accessors[id],values=array(id),width=values.length/a.count
    const reduced=new values.constructor(width*lookup.size)
    for(const [k,i] of lookup)reduced.set(values.subarray(width*k,width*(k+1)),i*width)
    const output=glyphs.attributes[key]=accessor(reduced,a.type,{...vertex,range:key==='POSITION'})
    if(a.normalized)doc.accessors[output].normalized=true
  }
  scene.nodes.push(doc.nodes.push({name:'GPT collar lettering',mesh:doc.meshes.push({primitives:[glyphs]})-1,
    skin:0,extras:transfer.extras})-1)
  // glTF requires index zero on every lane whose weight is zero.
  const activeJoints=joints.map((j,i)=>weights[i]===0?0:j)
  // Material probes use the original vertex dye. For rendering, all
  // pigment comes from the embedded sRGB atlas in the bind pattern.
  assert.equal(cloth.uv.length,count*2)
  const name='Body • halter and stockings'
  const image=doc.images.push({name,mimeType:'image/png',bufferView:put(cloth.bytes)})-1
  const sampler=doc.samplers.findIndex(s=>s.minFilter===9987&&s.magFilter===9729&&s.wrapS===33071&&s.wrapT===33071)
  assert(sampler>=0)
  const map=doc.textures.push({name,sampler,source:image})-1
  const primitive={attributes:{
    POSITION:accessor(positions,'VEC3',{...vertex,range:true}),NORMAL:accessor(normals,'VEC3',vertex),
    COLOR_0:accessor(new Float32Array(3*count).fill(1),'VEC3',vertex),
    TEXCOORD_0:accessor(cloth.uv,'VEC2',vertex),_DYE:accessor(colors,'VEC3',vertex),
    JOINTS_0:accessor(activeJoints,'VEC4',vertex),
    WEIGHTS_0:accessor(weights,'VEC4',vertex)},
    indices:accessor(indices,'SCALAR',{target:34963}),
    material:doc.materials.push({name:'Body',extras:{kind:'skin'},doubleSided:true,
      pbrMetallicRoughness:{baseColorTexture:{index:map},metallicFactor:0,roughnessFactor:.69}})-1}
  const surface={name:'Body',primitives:[primitive]}
  if(targets.length){
    surface.weights=targets.map(()=>0)
    surface.extras={targetNames:targets.map((t,i)=>t.name||'Body'+String(i+1).padStart(2,'0'))}
    primitive.targets=targets.map(({position,normal})=>{
      assert.equal(position.length,positions.length)
      assert.equal(normal.length,positions.length)
      return {POSITION:accessor(position,'VEC3',{...vertex,range:true,sparse:true}),
        NORMAL:accessor(normal,'VEC3',{...vertex,sparse:true})}
    })
  }
  const bodyId=doc.nodes.push({name:'Body',mesh:doc.meshes.push(surface)-1,skin:0,extras:{sourceGroup:group}})-1
  scene.nodes.push(bodyId)

  doc.animations=paces.map(name=>{
    const a=old.animations.find(clip=>clip.name===name)
    const channels=[],samplers=[]
    for(const channel of a.channels){
      const {target,sampler}=channel
      const s=a.samplers[sampler]
      channels.push({target:{...target,node:node(target.node)},sampler:samplers.length})
      samplers.push({...s,input:attr(s.input),output:attr(s.output)})
    }
    if(targets.length){
      const {times,weights:values}=clips[name]
      assert.equal(values.length,times.length*targets.length,name+' morph track')
      channels.push({target:{node:bodyId,path:'weights'},sampler:samplers.length})
      samplers.push({input:accessor(times,'SCALAR',{range:true}),output:accessor(values,'SCALAR'),interpolation:'LINEAR'})
    }
    return {...a,channels,samplers}
  })
  addJacket(doc,scene,accessor,far)
  return encode(doc,chunks)
}


export async function pack(body,far){
  const cloth=garment(body)
  const source=read(join(root,'assets',far?'rig-far.glb':'rig.glb'))
  fitBoots(source)
  fitCollar(source)
  fitHair(source)
  fitFace(source,{gp:true})
  fitPouch(source)
  fitWrists(source)
  const bytes=assemble(source,body,cloth,far)
  const {issues}=await validateBytes(bytes)
  if(issues.numErrors)throw Error(JSON.stringify(issues.messages.filter(m=>m.severity===0)))
  const folder=join(root,'../../../build')
  const name=far?'GP-chan-far.glb':'GP-chan.glb'
  mkdirSync(folder,{recursive:true})
  writeFileSync(join(folder,name),bytes)
  console.log(name,bytes.length,'bytes',issues.numWarnings,'validator warnings')
}
