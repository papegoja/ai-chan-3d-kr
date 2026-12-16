// Bundle just one character so opening the HTML offline needs no other files.
import assert from 'node:assert/strict'
import {readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

export function embedRig(file, outfit) {
  const filename = fileURLToPath(file)
  const bytes = readFileSync(file)
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF', filename)
  assert.equal(bytes.readUInt32LE(8), bytes.length, filename)
  const doc = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)))
  assert(doc.skins[0].joints.length)
  assert(![...doc.buffers, ...doc.images].some(o => o.uri), '외부 리소스가 있는 모델입니다.')

  const totals = {shared: 0, jacket: 0, halter: 0}
  for (const node of doc.nodes) {
    if (node.mesh == null) continue
    const key = node.extras?.wardrobe ?? 'shared'
    assert(Object.hasOwn(totals, key))
    for (const p of doc.meshes[node.mesh].primitives) totals[key] += doc.accessors[p.indices].count / 3
  }
  if (outfit) assert(!totals.jacket && !totals.halter, '의상이 하나인 모델만 사용할 수 있습니다.')
  else assert(totals.jacket && totals.halter, '두 의상이 모두 필요합니다.')
  const speeds = Object.fromEntries(doc.animations.map(a => [a.name, a.extras?.speed ?? 0]))
  assert(['Run','Walk','Sprint','Stroll'].every(name => speeds[name] > 0) && 'Idle' in speeds)
  const {drawingUnitsToMeters: scale, headScale, headPivot} = doc.scenes[doc.scene ?? 0].extras
  assert(scale > 0 && headScale > 0 && headPivot.length === 3 && headPivot.every(Number.isFinite))
  return {
    triangles: totals.shared + totals.jacket,
    ...(outfit ? {outfit} : {jacket: true, halterTriangles: totals.shared + totals.halter}),
    scale, headScale, headPivot, speeds,
    data: bytes.toString('base64')
  }
}

export async function writeViewer(directory, output, assets, slots = {}, entry = new URL('main.js', directory)) {
  const readText = path => readFileSync(new URL(path, directory), 'utf8')
  const bundle = await build({
    entryPoints: [fileURLToPath(entry)],
    bundle: true, write: false, minify: true, format: 'iife', charset: 'utf8'
  })
  const parts = {
    ...slots,
    license: readFileSync(new URL('../licenses/three.txt', import.meta.url), 'utf8'),
    styles: readText('style.css'),
    assets: JSON.stringify(assets).replaceAll('<', '\\u003c'),
    player: bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
  }
  const html = readText('template.html').replace(/{{(\w+)}}/g, (_, name) => {
    assert(Object.hasOwn(parts, name), name)
    return parts[name]
  })
  writeFileSync(output, html)
  console.log('뷰어를 만들었습니다.', fileURLToPath(output))
}
