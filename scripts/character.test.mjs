import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {existsSync, readFileSync} from 'node:fs'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import catalog from '../characters/catalog.json' with {type: 'json'}

const script = fileURLToPath(new URL('character.mjs', import.meta.url))
const run = (...args) => spawnSync(process.execPath, [script, ...args], {encoding: 'utf8'})
const viewer = id => new URL(`../characters/${id}/viewer/build.mjs`, import.meta.url)

test('기본 뷰어와 캐릭터별 시트 링크', () => {
  const result = run('list')
  assert.equal(result.status, 0, result.stderr)
  assert(Object.hasOwn(catalog.characters, catalog.default))
  assert(existsSync(viewer(catalog.default)))
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  for (const [id, character] of Object.entries(catalog.characters)) {
    assert(result.stdout.includes(character.name))
    for (const version of character.versions) {
      const url = `${catalog.source}/${id}/${version}`
      assert(result.stdout.includes(url))
      assert(readme.includes(url))
    }
  }
})

test('시트만 있는 캐릭터를 지정하면 해당 시트를 안내하고 빌드를 중단한다', () => {
  for (const id of Object.keys(catalog.characters)) {
    if (existsSync(viewer(id))) continue
    const result = run('build', id)
    assert.equal(result.status, 1)
    assert(result.stderr.includes(`${catalog.source}/${id}/`))
  }
})

test('알 수 없는 ID나 중복 선택으로 기본 캐릭터를 빌드하지 않는다', () => {
  for (const args of [['unknown'], ['../gptchan'], [catalog.default, catalog.default]]) {
    const result = run('build', ...args)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /등록되지 않은 캐릭터|사용법/)
  }
})
