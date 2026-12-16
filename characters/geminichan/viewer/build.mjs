import {embedRig, writeViewer} from '../../../scripts/standalone.mjs'

const root = new URL('../../../', import.meta.url)
const base = process.argv.includes('--from-build') ? new URL('build/', root) : root
const rig = embedRig(new URL('Gemini-chan.glb', base), 'blouse')

// Keep both bows and the ends of the twin tails in frame at narrow aspect ratios.
// The shared player works in drawing units, with its head marker at y = 1354.
rig.headView = {width: .61 / rig.scale, height: .48 / rig.scale, offset: 1.53 / rig.scale - 1354}
rig.details = {
  blouse: {a: 'RightUpperArm', b: 'LeftUpperArm', t: .5, yaw: 17, pitch: 2, span: 600, height: 545, drop: 45},
  ribbon: {a: 'RightShoulder', b: 'LeftShoulder', t: .5, yaw: 0, pitch: 5, span: 335, height: 295, drop: 59},
  skirt: {a: 'RightUpperLeg', b: 'LeftUpperLeg', t: .5, yaw: 23, pitch: 0, span: 738, height: 588, drop: -20}
}

const player = new URL('../../gptchan/viewer/', import.meta.url)
await writeViewer(player, new URL('Gemini-chan.html', base), [rig], {
  name: '제미나이쨩', brand: 'Gemini-chan', footwear: '양쪽 구두',
  outfit: '', wardrobe: '', quality: '',
  garment: '<option value="blouse">블라우스</option><option value="ribbon">리본</option><option value="skirt">치마</option>',
  logo: `<svg aria-hidden="true" width="40" height="40" viewBox="0 0 40 40">
    <path fill="#00857c" d="M18 2C20 14 23 18 35 20C23 22 20 26 18 38C16 26 13 22 1 20C13 18 16 14 18 2Z"/>
    <path fill="#35c8ba" d="M1 20C13 18 16 14 18 2V20H35C23 22 20 26 18 38V20Z"/>
    <path fill="#f49d30" d="M33 1Q33 7 39 8Q33 9 33 15Q32 9 26 8Q32 7 33 1Z"/>
  </svg>`,
  theme: `:root{--accent:#00756e;--panel:#d7efed}
    @media(max-width:780px) and (orientation:portrait){
      #course{grid-row:3/5;align-self:center}
    }`
}, new URL('main.js', import.meta.url))
