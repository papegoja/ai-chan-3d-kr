import {buildRig} from '../../../scripts/blender/build.mjs'

buildRig('claudechan', 'Claude-chan', {
  // Frame the full flower and bow alongside the face.
  faceSpan: .54,
  faceShift: [.05, -.085],
  sheen: {
    Hair: [1, .74, .58, 1],
    Silk: [1, .56, .64, 1],
    Twill: [.36, .26, .30, 1]
  },
  backdrop: [[.98, .91, .88, 1], [.55, .50, .62, 1]]
})
