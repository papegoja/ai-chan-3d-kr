import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {validateBytes} from 'gltf-validator'

const root = new URL('../../../', import.meta.url)
const load = file => readFileSync(new URL(file, root))
const tiers = ['GP-chan.glb', 'assets/GP-chan-far.glb']

function documentOf(bytes) {
  return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)))
}

for (const file of tiers) {
  test(file + ' 모델과 애니메이션', async () => {
    const bytes = load(file)
    const {issues} = await validateBytes(new Uint8Array(bytes), {uri: file})
    const problems = issues.messages.filter(m => m.severity <= 1)
    assert.equal(issues.numErrors + issues.numWarnings, 0, JSON.stringify(problems.slice(0, 3)))
    const doc = documentOf(bytes)
    assert([...doc.buffers, ...doc.images].every(resource => !resource.uri))
    assert.deepEqual(doc.animations.map(a => a.name).sort(), ['Idle','Run','Sprint','Stroll','Walk'])
    for (const animation of doc.animations) {
      const tracks = new Set(animation.channels.map(c => c.target.path))
      assert(tracks.has('rotation') && tracks.has('weights'), animation.name)
    }
    const layers = new Set(doc.nodes.map(node => node.extras?.wardrobe))
    assert(layers.has('jacket') && layers.has('halter'))
  })
}

test('두 모델의 뼈대와 동작 시간 일치', () => {
  const [near, far] = tiers.map(file => documentOf(load(file)))
  const bones = doc => doc.skins[0].joints.map(id => doc.nodes[id].name)
  const durations = doc => doc.animations.map(clip =>
    Math.max(...clip.samplers.map(s => doc.accessors[s.input].max[0])))
  assert.deepEqual(bones(near), bones(far))
  assert.deepEqual(durations(near), durations(far))
})
