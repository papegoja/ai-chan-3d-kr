import {embedRig, writeViewer} from '../../../scripts/standalone.mjs'

const root = new URL('../../../', import.meta.url)
const base = process.argv.includes('--from-build') ? new URL('build/', root) : root
const rig = embedRig(new URL('Claude-chan.glb', base), 'vest')

// The shared player works in drawing units, with its head marker at y = 1354.
rig.headView = {width: .44 / rig.scale, height: .422 / rig.scale, offset: 1.482 / rig.scale - 1354}
rig.details = {
  vest: {a: 'RightUpperArm', b: 'LeftUpperArm', t: .5, yaw: 17, pitch: 2, span: 600, height: 545, drop: 45},
  cravat: {a: 'RightShoulder', b: 'LeftShoulder', t: .5, yaw: 0, pitch: 5, span: 335, height: 295, drop: 59},
  skirt: {a: 'RightUpperLeg', b: 'LeftUpperLeg', t: .5, yaw: 23, pitch: 0, span: 738, height: 588, drop: -20}
}

const player = new URL('../../gptchan/viewer/', import.meta.url)
await writeViewer(player, new URL('Claude-chan.html', base), [rig], {
  name: '클로드쨩', brand: 'Claude-chan', footwear: '양쪽 구두',
  outfit: '', wardrobe: `<nav id="wardrobe" aria-label="소품">
    <button id="glasses" aria-pressed="false">안경</button>
    <button id="book" aria-pressed="false">노트</button>
  </nav>`, quality: '',
  garment: '<option value="vest">조끼</option><option value="cravat">크라바트</option><option value="skirt">치마</option>',
  logo: `<svg aria-hidden="true" width="40" height="40" viewBox="0 0 40 40">
    <g transform="translate(20,20)" fill="#762f48">
      ${Array.from({length:8},(_,k)=>`<path transform="rotate(${k*45})" d="M0 -4 Q-11 -15 0 -19 Q11 -15 0 -4Z"/>`).join('')}
      <circle r="5" fill="#c48c46"/>
    </g>
  </svg>`,
  theme: `:root{--accent:#843c54;--panel:#f0e0e4}
    @media(max-width:780px) and (orientation:portrait){
      #course{grid-row:3/5;align-self:center}
    }`
}, new URL('main.js', import.meta.url))
