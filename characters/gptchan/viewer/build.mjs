import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {writeViewer} from '../../../scripts/standalone.mjs'

const root = new URL('../../../', import.meta.url)
const fromBuild = process.argv.includes('--from-build')
const base = fromBuild ? new URL('build/', root) : root

function embed(filename) {
  const bytes = readFileSync(new URL(filename, base))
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
  assert(totals.jacket && totals.halter, '두 의상이 모두 필요합니다.')
  const speeds = Object.fromEntries(doc.animations.map(a => [a.name, a.extras?.speed ?? 0]))
  assert(['Run','Walk','Sprint','Stroll'].every(name => speeds[name] > 0) && 'Idle' in speeds)
  const {drawingUnitsToMeters: scale, headScale, headPivot} = doc.scenes[doc.scene ?? 0].extras
  assert(scale > 0 && headScale > 0 && headPivot.length === 3 && headPivot.every(Number.isFinite))
  return {
    triangles: totals.shared + totals.jacket,
    halterTriangles: totals.shared + totals.halter,
    jacket: true, scale, headScale, headPivot, speeds,
    data: bytes.toString('base64')
  }
}

const rigs = [embed('GP-chan.glb'), embed(fromBuild ? 'GP-chan-far.glb' : 'assets/GP-chan-far.glb')]
assert(rigs[0].triangles > rigs[1].triangles)
await writeViewer(new URL('.', import.meta.url), new URL('GP-chan.html', base), rigs)
