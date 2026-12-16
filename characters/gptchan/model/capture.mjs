import {frame,skeleton} from './source.mjs'
import {drape} from '../viewer/drape.js'
const {bones}=frame(null,0)
const rig={bones:new Map(Object.entries(bones).map(([name,bone])=>[name,{bone,q:bone.quaternion.clone(),p:bone.position.clone()}])),morphs:new Map()}
export const stills=['standing','seated','running']
export function portrait(mode){
  frame(null,0)
  drape(rig,mode)
  skeleton.bones[0].parent.updateMatrixWorld(true)
  skeleton.update()
  return {bones,matrices:skeleton.boneMatrices}
}
