// Bind the animation mixer to the same local rig used by the GLB writer.
// Materials and image data are unnecessary when sampling bone transforms.
import {readFileSync} from 'node:fs'
import {AnimationMixer} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

const file=process.env.TIER==='far'?'./assets/rig-far.glb':'./assets/rig.glb'
const bytes=readFileSync(new URL(file,import.meta.url))
const end=20+bytes.readUInt32LE(12)
const gltf=JSON.parse(bytes.subarray(20,end))
for(const mesh of gltf.meshes)for(const p of mesh.primitives)delete p.material
delete gltf.images
delete gltf.textures
delete gltf.materials
gltf.buffers[0].uri='data:application/octet-stream;base64,'+bytes.subarray(end+8,end+8+gltf.buffers[0].byteLength).toString('base64')
globalThis.ProgressEvent??=class extends Event{constructor(type,data){super(type);Object.assign(this,data)}}
const {scene,animations}=await new GLTFLoader().parseAsync(JSON.stringify(gltf),'')
scene.updateMatrixWorld(true)
const mixer=new AnimationMixer(scene), skeleton=scene.children.find(o=>o.isSkinnedMesh).skeleton
const bones=Object.fromEntries(skeleton.bones.map(b=>[b.name,b]))
let act
function frame(clip,time){
  if(act?.getClip()!==clip){if(act)act.stop();act=clip?mixer.clipAction(clip).play():null}
  if(clip)mixer.setTime(time)
  scene.updateMatrixWorld(true)
  skeleton.update()
  return {bones,matrices:skeleton.boneMatrices}
}
export {animations,skeleton,frame}
