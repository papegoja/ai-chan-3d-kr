import assert from 'node:assert/strict'
import {embedRig, writeViewer} from '../../../scripts/standalone.mjs'

const root = new URL('../../../', import.meta.url)
const fromBuild = process.argv.includes('--from-build')
const base = fromBuild ? new URL('build/', root) : root

const embed = file => embedRig(new URL(file, base))
const rigs = [embed('GP-chan.glb'), embed(fromBuild ? 'GP-chan-far.glb' : 'assets/GP-chan-far.glb')]
assert(rigs[0].triangles > rigs[1].triangles)
await writeViewer(new URL('.', import.meta.url), new URL('GP-chan.html', base), rigs, {
  name: '지피쨩', brand: 'GP-chan', footwear: '양쪽 부츠', theme: '',
  logo: `<svg aria-hidden="true" width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="#075fea" stroke-linejoin="round" stroke-width="4"><path d="M17 4 3 34H37Z"/><path d="M19 17 14 28H26Z" fill="#075fea" stroke="none"/></svg>`,
  outfit: `<span> · <span id="outfit">재킷</span></span>`,
  wardrobe: `<nav id="wardrobe" aria-label="의상" aria-keyshortcuts="J"><button id="jacket" title="재킷 입기 · J">재킷</button>
  <button id="halter" title="홀터넥만 입기 · J">홀터넥</button></nav>`,
  quality: `<section id="quality" aria-label="모델 정밀도"><button id="near" title="가까이에서 보는 정밀한 모델">정밀</button>
  <button id="far" title="멀리서 보는 간소화된 모델">간소화</button></section>`,
  garment: `<option value="coat">재킷</option>
  <option value="hood">후드</option>`,
})
