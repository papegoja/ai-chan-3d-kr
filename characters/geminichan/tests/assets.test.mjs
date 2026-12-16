import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {validateBytes} from 'gltf-validator'
import catalog from '../../catalog.json' with {type:'json'}
import {model} from '../model/mesh.mjs'

const root = new URL('../../../', import.meta.url)
const file = new URL('Gemini-chan.glb', root)
const {glb, nodes, rig, attr, prim} = model(file)

function part(name) {
  const node = nodes.find(n => n.name === name && n.mesh != null)
  assert(node, name)
  return node
}

function influences(name) {
  const n = part(name)
  const joints = attr(n, 'JOINTS_0').array
  const weights = attr(n, 'WEIGHTS_0').array
  const result = new Set()
  for (let i = 0; i < joints.length; ++i) {
    if (weights[i] > 0) result.add(nodes[rig.joints[joints[i]]].name)
  }
  return result
}

test('제미나이쨩 GLB에 원본 시트 주소와 모든 텍스처가 들어 있다', async () => {
  const scene = glb.scenes[glb.scene ?? 0]
  assert.equal(scene.extras.source, catalog.source + '/geminichan/original')
  assert.equal(scene.name, 'Gemini-chan')
  assert(glb.images.length && glb.images.every(i => i.bufferView != null && !i.uri))
  assert(glb.buffers.every(b => !b.uri))
  assert(!nodes.some(n => n.extras?.wardrobe === 'jacket' || n.extras?.wardrobe === 'halter'))
  const {issues} = await validateBytes(readFileSync(file))
  assert.equal(issues.numErrors + issues.numWarnings, 0, JSON.stringify(issues.messages.slice(0, 3)))
})

test('의상에 지정한 재질과 GLB의 광택 설정이 일치한다', () => {
  const textiles = ['Cotton', 'Twill', 'Grosgrain', 'Silk', 'Embroidery']
  const trim = ['Enamel', 'Hardware', 'Pearl']
  const seen = new Set()
  for (const m of glb.materials) {
    const finish = m.extras?.finish
    if (!finish) continue
    seen.add(finish)
    if (textiles.includes(finish)) assert(m.extensions?.KHR_materials_sheen, m.name)
    if (trim.includes(finish)) assert(m.extensions?.KHR_materials_clearcoat, m.name)
  }
  for (const name of [...textiles, ...trim]) assert(seen.has(name), name)
})

test('눈의 원래 채색 좌표와 눈꺼풀, 입 모양 조절 키가 유지된다', () => {
  for (const side of ['L','R']) {
    const iris = part('Iris • aurora.' + side)
    const a = prim(iris).attributes
    assert.equal(glb.accessors[a._PORTRAIT].count, glb.accessors[a.POSITION].count)
    for (const name of ['Blink','Squint']) assert(glb.meshes[iris.mesh].extras.targetNames.includes(name))
  }
  const mouth = glb.meshes[part('Smile • crescent').mesh]
  assert(mouth.weights[mouth.extras.targetNames.indexOf('Smile')] > 0)
})

test('양쪽 소매와 목은 몸통에 연결되고 양 갈래 머리카락 끝은 독립적으로 움직인다', () => {
  const neck = influences('Neck skin • nape and throat')
  for (const bone of ['Chest','Neck','Head']) assert(neck.has(bone), bone)
  for (const side of ['Left','Right']) {
    const sleeve = influences(side + ' gathered shirt sleeve')
    for (const bone of ['Chest', side+'Shoulder', side+'UpperArm', side+'LowerArm']) assert(sleeve.has(bone), bone)
    assert(influences('Hair • sunset tail ' + side).has(side+'BobTip'))
  }
})

test('소매와 몸판은 같은 위치와 뼈 가중치로 닫힌 진동선을 이룬다', () => {
  function boundary(node) {
    const indices = attr(node, 'indices').array
    const edges = new Map()
    for (let i = 0; i < indices.length; i++) {
      const a = indices[i], b = indices[i % 3 === 2 ? i - 2 : i + 1]
      if (!edges.delete(b + '/' + a)) edges.set(a + '/' + b, [a, b])
    }
    // The panels have independent vertex indices. Match their bind positions
    // and active influences, ignoring the order of packed joint slots.
    const p = attr(node, 'POSITION'), j = attr(node, 'JOINTS_0'), w = attr(node, 'WEIGHTS_0')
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

  const blouse = part('Blouse • tucked cotton')
  const reversed = new Set(boundary(blouse).map(([a, b]) => b + '/' + a))
  for (const side of ['Left', 'Right']) {
    const sleeve = part(side + ' gathered shirt sleeve')
    assert.equal(sleeve.skin, blouse.skin, side)
    const seam = new Map()
    for (const [a, b] of boundary(sleeve)) {
      if (!reversed.has(a + '/' + b)) continue
      assert(!seam.has(a), side + ' branched armhole')
      seam.set(a, b)
    }
    const start = seam.keys().next().value
    assert(start, side + ' missing armhole')
    let current = start
    do {
      const next = seam.get(current)
      assert(next, side + ' open armhole at ' + current)
      seam.delete(current)
      current = next
    } while (current !== start)
    assert.equal(seam.size, 0, side + ' disconnected armhole')
  }
})

test('블라우스와 멜빵 고리가 허리단에 닿고 소맷단이 양쪽 손목을 덮는다', () => {
  // Check the joins without prescribing a waist height or sleeve length.
  const extent = name => glb.accessors[prim(part(name)).attributes.POSITION]
  const skirt = extent('Skirt / Pressed twill and bound hem')
  const straps = extent('Braces • crossed grosgrain straps')
  const clips = extent('Braces • sliders and waist clasps')
  const blouse = extent('Blouse • tucked cotton')
  const waist = skirt.max[1]
  assert(blouse.min[1] < waist && waist < blouse.max[1])
  assert(clips.min[1] < waist && clips.max[1] >= straps.min[1])
  for (const name of ['Blouse • tucked cotton', 'Braces • crossed grosgrain straps']) {
    const bones = influences(name)
    for (const bone of ['Hips', 'Chest']) assert(bones.has(bone), name + ' ' + bone)
  }
  for (const side of ['Left', 'Right']) {
    const cuff = extent(side + ' turned cuff')
    const wrist = extent(side + ' hand').max[1]
    assert(cuff.min[1] < wrist && wrist < cuff.max[1], side)
    assert(extent(side + ' gathered shirt sleeve').min[1] < cuff.max[1], side)
  }
})

test('다섯 동작의 길이, 몸의 보정 키와 치마 주름의 재생 시간이 일치한다', () => {
  const original = model(new URL('GP-chan.glb', root)).glb
  const pleats = [...influences('Skirt / Pressed twill and bound hem')].filter(n => /^Pleat\d+$/.test(n))
  assert(pleats.length > 1)
  const end = (doc, clip) => Math.max(...clip.samplers.map(s => doc.accessors[s.input].max[0]))
  for (const name of ['Idle','Stroll','Walk','Run','Sprint']) {
    const clip = glb.animations.find(a => a.name === name)
    const duration = end(original, original.animations.find(a => a.name === name))
    assert.equal(end(glb, clip), duration)
    const tracks = new Map(clip.channels.map(c => [nodes[c.target.node].name + '/' + c.target.path, c.sampler]))
    for (const key of ['Body/weights', ...[...pleats,'RightBobTip','LeftBobTip'].map(n => n + '/rotation')]) {
      const track = clip.samplers[tracks.get(key)]
      assert(track, name + ' ' + key)
      const {min, max} = glb.accessors[track.input]
      assert.equal(min[0], 0)
      assert.equal(max[0], duration)
    }
  }
})
