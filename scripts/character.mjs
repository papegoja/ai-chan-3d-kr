import {spawnSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import catalog from '../characters/catalog.json' with {type: 'json'}

const tasks = {
  build: 'viewer/build.mjs',
  model: 'model/bake.mjs',
  blend: 'blender/build.mjs',
  'test:viewer': 'tests/viewer.mjs'
}
const entry = (id, task) => new URL(`../characters/${id}/${tasks[task]}`, import.meta.url)
const designs = id => catalog.characters[id].versions
  .map(version => `${catalog.source}/${id}/${version}`).join('\n  ')

function fail(message) {
  console.error(message)
  process.exit(1)
}

const [task, ...args] = process.argv.slice(2)
if (task === 'list') {
  for (const [id, {name}] of Object.entries(catalog.characters)) {
    const status = existsSync(entry(id, 'build')) ? '3D 모델' : '시트만 있음'
    const label = id === catalog.default ? ' · 기본' : ''
    console.log(`${id}  ${name}  (${status}${label})\n  ${designs(id)}`)
  }
} else {
  if (!Object.hasOwn(tasks, task)) fail('지원하지 않는 작업입니다.')
  const viewer = task === 'build' || task === 'test:viewer'
  const fromBuild = viewer && args.includes('--from-build')
  const targets = fromBuild ? args.filter(arg => arg !== '--from-build') : args
  if (targets.length > 1 || targets[0]?.startsWith('-')) {
    fail(`사용법  npm run ${task} -- [캐릭터 ID]${viewer ? ' [--from-build]' : ''}`)
  }
  const id = targets[0] ?? catalog.default
  if (!Object.hasOwn(catalog.characters, id)) {
    fail(`등록되지 않은 캐릭터입니다. npm run characters로 목록을 확인하세요. (${id})`)
  }
  const script = entry(id, task)
  if (!existsSync(script)) {
    fail(`아직 ${catalog.characters[id].name}의 ${task} 작업을 지원하지 않습니다.\n  ${designs(id)}`)
  }
  const child = spawnSync(process.execPath, [fileURLToPath(script), ...(fromBuild ? ['--from-build'] : [])], {
    cwd: new URL('.', script), stdio: 'inherit'
  })
  if (child.error) throw child.error
  process.exitCode = child.status ?? 1
}
