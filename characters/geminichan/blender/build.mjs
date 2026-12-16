import {execFileSync} from 'node:child_process'
import {existsSync, mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const root = new URL('../../../', import.meta.url)
const output = new URL('build/', root)
const generated = new URL('Gemini-chan.glb', output)
const input = existsSync(generated) ? generated : new URL('Gemini-chan.glb', root)
if (!existsSync(input)) throw new Error('먼저 npm run model -- geminichan을 실행하세요.')
mkdirSync(output, {recursive: true})
console.log('Importing', fileURLToPath(input))
execFileSync(process.env.BLENDER || 'blender', [
  '--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1',
  '-P', fileURLToPath(new URL('rig.py', import.meta.url)), '--', fileURLToPath(input)
], {cwd: output, stdio: 'inherit'})
