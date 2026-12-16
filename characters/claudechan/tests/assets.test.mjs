import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {validateBytes} from 'gltf-validator'
import catalog from '../../catalog.json' with {type:'json'}
import {model} from '../../geminichan/model/mesh.mjs'

const file = new URL('../../../Claude-chan.glb', import.meta.url)
const {glb, nodes, rig, attr, prim, data} = model(file)
const parts = nodes.filter(n => n.mesh != null)

function part(name) {
  const n = parts.find(n => n.name === name)
  assert(n, name)
  return n
}

function bones(n) {
  const joints = attr(n, 'JOINTS_0').array, weights = attr(n, 'WEIGHTS_0').array
  const result = new Set()
  for (let i = 0; i < joints.length; i++) {
    if (weights[i] > 0) result.add(nodes[rig.joints[joints[i]]].name)
  }
  return result
}

test('클로드쨩 GLB에 원본 시트 링크와 모든 텍스처가 들어 있다', async () => {
  const scene = glb.scenes[glb.scene ?? 0]
  assert.equal(scene.name, 'Claude-chan')
  assert.equal(scene.extras.source, catalog.source + '/claudechan/original')
  assert(glb.images.length && glb.images.every(i => i.bufferView != null && !i.uri))
  assert(glb.buffers.every(b => !b.uri))
  const {issues} = await validateBytes(readFileSync(file))
  assert.equal(issues.numErrors + issues.numWarnings, 0, JSON.stringify(issues.messages.slice(0, 3)))
})

function morph(n, name) {
  const mesh = glb.meshes[n.mesh], index = mesh.extras.targetNames.indexOf(name)
  const target = prim(n).targets?.[index]
  assert(target?.POSITION != null && data(target.POSITION).some(v => v !== 0), n.name + ' ' + name)
  return (n.weights ?? mesh.weights)?.[index] ?? 0
}

test('양쪽 눈의 시선 좌표와 깜박임, 윙크, 찡그림 키가 유지된다', () => {
  for (const side of ['Left', 'Right']) {
    const eye = part('Iris • aurora.' + side[0])
    assert.equal(attr(eye, '_PORTRAIT').count, attr(eye, 'POSITION').count)
    for (const key of ['Blink', 'Wink' + side, 'Squint']) morph(eye, key)
  }
})

test('안경과 책은 기본적으로 숨겨지며 머리와 왼손을 따라간다', () => {
  for (const [id, bone] of [['glasses', 'Head'], ['book', 'LeftHand']]) {
    const props = parts.filter(n => n.extras?.sourceGroup?.endsWith('/props/' + id))
    assert(props.length, id)
    for (const n of props) {
      assert.equal(n.extras.accessory, id, n.name)
      assert.deepEqual(bones(n), new Set([bone]), n.name)
      const m = glb.materials[prim(n).material]
      assert.equal(m.alphaMode, 'MASK', n.name)
      assert.equal(m.pbrMetallicRoughness.baseColorFactor[3], 0, n.name)
      assert((m.alphaCutoff ?? .5) > 0, n.name)
    }
  }
  for (const name of ['Left hand', 'Left nails']) {
    const n = parts.find(n => n.extras?.sourceGroup?.endsWith('/hands/' + name))
    assert(n, name)
    assert.equal(morph(n, 'BookGrip'), 0)
  }
})

function boundary(n) {
  const indices = attr(n, 'indices').array, edges = new Map()
  for (let i = 0; i < indices.length; i++) {
    const a = indices[i], b = indices[i % 3 === 2 ? i - 2 : i + 1]
    if (!edges.delete(b + '/' + a)) edges.set(a + '/' + b, [a, b])
  }
  // 앞판과 뒤판은 정점 번호가 다르다. 위치와 실제 뼈 가중치로 양 끝을 맞춘다.
  const p = attr(n, 'POSITION'), j = attr(n, 'JOINTS_0'), w = attr(n, 'WEIGHTS_0')
  function key(i) {
    const links = []
    for (let k = 0; k < w.itemSize; k++) {
      const weight = w.getComponent(i, k)
      if (weight > 0) links.push(j.getComponent(i, k) + ':' + weight)
    }
    return [p.getX(i), p.getY(i), p.getZ(i), ...links.sort()].join(',')
  }
  return [...edges.values()].map(([a, b]) => [key(a), key(b)])
}

test('조끼의 앞뒤 진동선과 양쪽 소매가 같은 위치와 뼈 가중치로 이어진다', () => {
  const vest = part('Vest • twill, satin lapels and welts')
  const reversed = new Set(boundary(vest).map(([a, b]) => b + '/' + a))
  for (const side of ['Left', 'Right']) {
    const sleeve = part(side + ' gathered shirt sleeve')
    assert.equal(sleeve.skin, vest.skin)
    const seam = new Map()
    for (const [a, b] of boundary(sleeve)) {
      if (!reversed.has(a + '/' + b)) continue
      assert(!seam.has(a), side + ' 진동선 분기')
      seam.set(a, b)
    }
    const start = seam.keys().next().value
    assert(start, side + ' 진동선 누락')
    let current = start
    do {
      const next = seam.get(current)
      assert(next, side + ' 진동선 단절 ' + current)
      seam.delete(current)
      current = next
    } while (current !== start)
    assert.equal(seam.size, 0, side)
  }
})

test('다섯 동작에서 치마 주름과 긴 머리카락이 끝까지 움직인다', () => {
  const skirt = parts.find(n => n.extras?.garment === 'skirt')
  const pleats = [...bones(skirt)].filter(name => /^Pleat\d+$/.test(name))
  assert(pleats.length > 1)
  const wave = ['HairRoot', 'HairWave', 'HairTip']
  for (const side of ['L', 'R']) {
    const links = bones(part('Hair • apricot waves ' + side))
    for (const name of wave) assert(links.has(name), side + ' ' + name)
  }
  assert.deepEqual(glb.animations.map(a => a.name).sort(), ['Idle', 'Run', 'Sprint', 'Stroll', 'Walk'])
  for (const clip of glb.animations) {
    const end = Math.max(...clip.samplers.map(s => glb.accessors[s.input].max[0]))
    const tracks = new Map(clip.channels.filter(c => c.target.path === 'rotation')
      .map(c => [nodes[c.target.node].name, clip.samplers[c.sampler]]))
    for (const name of [...pleats, ...wave]) {
      const track = tracks.get(name), label = clip.name + ' ' + name
      assert(track, label)
      const {min, max} = glb.accessors[track.input]
      assert.equal(min[0], 0, label)
      assert.equal(max[0], end, label)
      const q = data(track.output)
      assert(q.some((v, i) => v !== q[i % 4]), label)
    }
  }
})
