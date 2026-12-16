import {start} from '../../gptchan/viewer/player.js'
import {dressMaterial} from './light.js'
import {garment} from '../../geminichan/viewer/garment.js'

function accessories(meshes,bones,refresh){
  // Restore the source brow names that glTF's animation loader sanitizes.
  // The studio uses them for the soft stroke visible through the bangs.
  for(const m of meshes)if(m.userData.name?.startsWith('Eyebrow.'))m.name=m.userData.name
  const fingers=[...bones].filter(([name])=>/^Left(Index|Middle|Ring|Little|Thumb)/.test(name))
  const toggles=Object.fromEntries(['glasses','book'].map(id=>{
    const button=document.getElementById(id)
    const objects=meshes.filter(m=>m.userData.accessory===id)
    for(const m of objects)m.material.opacity=1
    function show(on){
      for(const m of objects)m.visible=on
      button.setAttribute('aria-pressed',String(on))
    }
    show(false)
    button.onclick=()=>{show(!objects[0].visible);refresh()}
    return [id,{show,objects}]
  }))
  const enabled=id=>toggles[id].objects[0].visible
  return {
    update(face){
      face.BookGrip=Number(enabled('book'))
      face.Glasses=Number(enabled('glasses'))
    },
    grip(){
      if(enabled('book'))for(const [,joint] of fingers)joint.bone.quaternion.copy(joint.q)
    },
    reset(){ for(const {show} of Object.values(toggles))show(false) }
  }
}

document.getElementById('Smile').defaultValue=42
start({garment,dressMaterial,accessories})
