// Use the same local transforms as the viewer's fitting poses.
import {execFileSync} from 'node:child_process'
import {existsSync, mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {portrait, stills} from '../model/capture.mjs'

const poses = {}
for (const mode of stills) {
  const name = 'Fit' + mode[0].toUpperCase() + mode.slice(1)
  const {bones} = portrait(mode)
  poses[name] = Object.fromEntries(Object.entries(bones).map(([joint, bone]) => [
    joint, {local: bone.quaternion.toArray(), world: bone.matrixWorld.toArray()}
  ]))
}

const output = new URL('../../../build/', import.meta.url)
mkdirSync(output, {recursive: true})
const generated = new URL('GP-chan.glb', output)
const input = existsSync(generated) ? generated : new URL('../../../GP-chan.glb', import.meta.url)
const script = new URL('./rig.py', import.meta.url)
console.log('Importing', fileURLToPath(input))
execFileSync(process.env.BLENDER || 'blender', [
  '--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1',
  '-P', fileURLToPath(script), '--', fileURLToPath(input)
], {cwd: output, input: JSON.stringify(poses), stdio: ['pipe', 'inherit', 'inherit']})
