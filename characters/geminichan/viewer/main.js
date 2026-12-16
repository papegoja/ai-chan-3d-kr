import {start} from '../../gptchan/viewer/player.js'
import {fabric} from './fabric.js'
import {dressMaterial as sunlight} from './sunlight.js'
import {pleat} from '../model/motion.mjs'

// Bind once. Straight strides use the exported pleat animation. The player
// asks for a refit after steering, a change of pace or a manual pose.
function garment(bones) {
  const panels = [...bones].filter(([name]) => /^Pleat\d+$/.test(name))
  const ribs = panels.map(([name, {bone}]) => ({
    angle: (Number(name.slice(5)) - 1) * 2 * Math.PI / panels.length,
    rotation: bone.quaternion
  }))
  const flex = side => {
    const q = bones.get(side + 'UpperLeg').bone.quaternion
    return -2 * Math.atan2(q.x, q.w)
  }
  return () => {
    const right = flex('Right'), left = flex('Left')
    for (const {angle, rotation} of ribs) rotation.copy(pleat(angle, right, left))
  }
}

function dressMaterial(m){
  fabric(m)
  sunlight(m)
}

start({garment, dressMaterial})
