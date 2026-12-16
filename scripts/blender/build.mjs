import {execFileSync} from 'node:child_process'
import {existsSync, mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import catalog from '../../characters/catalog.json' with {type: 'json'}

export function buildRig(id, model, options = {}) {
  const root = new URL('../../', import.meta.url)
  const output = new URL('build/', root)
  const generated = new URL(model + '.glb', output)
  const input = existsSync(generated) ? generated : new URL(model + '.glb', root)
  if (!existsSync(input)) throw new Error(`먼저 npm run model -- ${id}을 실행하세요.`)
  mkdirSync(output, {recursive: true})
  console.log('Importing', fileURLToPath(input))
  const settings = {name: catalog.characters[id].name, ...options}
  execFileSync(process.env.BLENDER || 'blender', [
    '--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1',
    '-P', fileURLToPath(new URL('rig.py', import.meta.url)), '--', JSON.stringify(settings), fileURLToPath(input)
  ], {cwd: output, stdio: 'inherit'})
}
