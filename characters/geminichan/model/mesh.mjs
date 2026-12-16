// Retain the rig, expression channels and their original packed data. Rebuild
// the index tables from reachable resources so the new file has no old outfit.
import {readFileSync} from 'node:fs'
import {BufferAttribute,Color} from 'three'
import assert from 'node:assert/strict'

const lengths={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}
const types={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}
const align=n=>(n+3)&~3

export function model(path, {label="제미나이쨩", tag="gemini"}={}) {
  const bytes=readFileSync(path)
  const end=20+bytes.readUInt32LE(12)
  const glb=JSON.parse(bytes.subarray(20,end)), bin=bytes.subarray(end+8)
  const {nodes,materials,accessors,meshes,skins}=glb
  const rig=skins[0]
  const scene=glb.scenes[0]
  const joint=new Map(rig.joints.map((j,i)=>[nodes[j].name,i]))
  const keep=new Set(rig.joints.map(j=>nodes[j]))
  const buffers=glb.bufferViews.map(v=>bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength))
  function data(i){
    const a=accessors[i],b=buffers[a.bufferView]
    const T=types[a.componentType],size=lengths[a.type]
    if(a.sparse){
      const {count,indices,values}=a.sparse
      const view=buffers[indices.bufferView],src=buffers[values.bufferView]
      assert(!b)
      const ids=new types[indices.componentType](view.buffer,view.byteOffset+(indices.byteOffset||0),count)
      const packed=new T(src.buffer,src.byteOffset+(values.byteOffset||0),size*count)
      const dst=new T(size*a.count)
      ids.forEach((v,i)=>dst.set(packed.subarray(i*size,i*size+size),v*size))
      return dst
    }
    const stride=glb.bufferViews[a.bufferView].byteStride
    assert(!stride||stride===T.BYTES_PER_ELEMENT*size)
    return new T(b.buffer,b.byteOffset+(a.byteOffset||0),size*a.count)
  }
  const prim=n=>meshes[n.mesh].primitives[0]
  function attr(n,key){
    const p=prim(n),id=key==='indices'?p.indices:p.attributes[key],a=accessors[id]
    return new BufferAttribute(data(id),lengths[a.type],!!a.normalized)
  }
  function store(array,type,bounds=false,target){
    const componentType=Number(Object.keys(types).find(t=>array instanceof types[t]))
    const size=lengths[type],count=array.length/size
    assert(componentType&&Number.isInteger(count)&&count>0)
    const bufferView=glb.bufferViews.push({buffer:0,byteLength:array.byteLength,target})-1
    buffers.push(Buffer.from(array.buffer,array.byteOffset,array.byteLength))
    const a={bufferView,type,count,componentType}
    if(bounds){
      a.min=Array(size).fill(Infinity);a.max=Array(size).fill(-Infinity)
      for(let i=0;i<array.length;i++){
        const k=i%size
        a.min[k]=Math.min(a.min[k],array[i]);a.max[k]=Math.max(a.max[k],array[i])
      }
      assert(a.min.every(Number.isFinite)&&a.max.every(Number.isFinite))
    }
    return accessors.push(a)-1
  }
  function add(name,g,hex,weights,{roughness=.72,metalness=0,extras={},side=2}={}){
    const p=g.attributes.position
    const joints=new Uint8Array(p.count*4),values=new Float32Array(joints.length)
    for(let i=0;i<p.count;i++){
      const links=typeof weights==='string'?{[weights]:1}:weights(p.getX(i),p.getY(i),p.getZ(i),i)
      const pairs=Object.entries(links).filter(([,w])=>w>1e-7)
      const sum=pairs.reduce((s,[,v])=>s+v,0)
      assert(pairs.length<=4&&sum>0,name+' weights at '+i)
      pairs.forEach(([bone,v],j)=>{
        if(!joint.has(bone))joint.set(bone,rig.joints.findIndex(i=>nodes[i].name===bone))
        assert(joint.get(bone)>=0&&joint.get(bone)<256,'Missing joint '+bone)
        joints[4*i+j]=joint.get(bone)
        values[4*i+j]=v/sum
      })
    }
    if(!g.index)g.setIndex(Array.from({length:p.count},(_,i)=>i))
    if(!g.attributes.normal)g.computeVertexNormals()
    const attributes={POSITION:store(p.array,'VEC3',true,34962),NORMAL:store(g.attributes.normal.array,'VEC3',false,34962),
      JOINTS_0:store(joints,'VEC4',false,34962),WEIGHTS_0:store(values,'VEC4',false,34962)}
    if(g.attributes.color)attributes.COLOR_0=store(g.attributes.color.array,'VEC3',false,34962)
    if(g.attributes.uv)attributes.TEXCOORD_0=store(g.attributes.uv.array,'VEC2',false,34962)
    const isHair=name.startsWith('Hair • ')
    const kind=extras.kind??(isHair?'hair':name.startsWith('Tights')?'stocking':name.startsWith('Loafers / leather')?'leather':
      /neck skin|neckline skin/i.test(name)?'skin':metalness>.22?'metal':'fabric')
    const material=materials.push({name,extras:{kind,[tag]:true},doubleSided:side===2,
      pbrMetallicRoughness:{baseColorFactor:[...new Color(hex).toArray(),1],roughnessFactor:roughness,metallicFactor:metalness}})-1
    const indices=store(g.index.array,'SCALAR',false,34963)
    const mesh=meshes.push({name,primitives:[{attributes,indices,material}]})-1
    const node={name,mesh,skin:0,extras:{...extras,sourceGroup:label+'/'+(isHair?'hair':'garment')+'/'+name}}
    scene.nodes.push(nodes.push(node)-1)
    keep.add(node)
    return node
  }

  function encode(){
    // Compact tables in reference order. Copy each shared item only once.
    const pick=(key,fn=x=>x)=>{
      const source=glb[key],indices=new Map()
      glb[key]=[]
      return id=>{
        if(!indices.has(id))indices.set(id,glb[key].push(fn(source[id],id))-1)
        return indices.get(id)
      }
    }
    let size=0
    const chunks=[]
    const view=pick('bufferViews',(v,id)=>{
      chunks.push(buffers[id])
      const byteOffset=size
      size+=align(v.byteLength)
      return {...v,byteOffset}
    })
    const acc=pick('accessors',a=>({...a,bufferView:view(a.bufferView)}))
    const img=pick('images',i=>({...i,bufferView:view(i.bufferView)}))
    const sampler=pick('samplers')
    const tex=pick('textures',t=>({...t,source:img(t.source),sampler:sampler(t.sampler)}))
    const material=pick('materials',m=>{
      const map=m.pbrMetallicRoughness.baseColorTexture
      if(map)map.index=tex(map.index)
      if(m.occlusionTexture)m.occlusionTexture.index=tex(m.occlusionTexture.index)
      return m
    })
    const remap=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,acc(v)]))
    const mesh=pick('meshes',m=>{
      for(const p of m.primitives){
        p.material=material(p.material)
        p.attributes=remap(p.attributes)
        if(p.targets)p.targets=p.targets.map(remap)
        p.indices=acc(p.indices)
      }
      return m
    })
    const ids=new Map()
    glb.nodes=nodes.filter((n,i)=>{
      if(!keep.has(n))return false
      ids.set(i,ids.size)
      if(n.mesh!=null)n.mesh=mesh(n.mesh)
      return true
    })
    const id=i=>{assert(ids.has(i));return ids.get(i)}
    scene.nodes=scene.nodes.filter(i=>ids.has(i)).map(id)
    for(const n of glb.nodes)if(n.children)n.children=n.children.map(id)
    rig.skeleton=id(rig.skeleton)
    rig.joints=rig.joints.map(id)
    rig.inverseBindMatrices=acc(rig.inverseBindMatrices)
    for(const a of glb.animations){
      for(const c of a.channels)c.target.node=id(c.target.node)
      for(const s of a.samplers){s.input=acc(s.input);s.output=acc(s.output)}
    }
    glb.buffers=[{byteLength:size}]
    const json=Buffer.from(JSON.stringify(glb))
    const offset=align(json.length)+20
    const file=Buffer.alloc(offset+8+size)
    ;[0x46546c67,2,file.length,offset-20,0x4e4f534a].forEach((x,i)=>file.writeUInt32LE(x,i*4))
    json.copy(file,20)
    file.fill(32,20+json.length,offset)
    file.writeUInt32LE(size,offset);file.writeUInt32LE(0x004e4942,offset+4)
    let start=offset+8
    for(const b of chunks){b.copy(file,start);start+=align(b.length)}
    return file
  }
  return {glb,nodes,scene,rig,keep,prim,attr,data,store,add,encode,label,tag}
}
