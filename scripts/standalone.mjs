// Bundle just one character so opening the HTML offline needs no other files.
import assert from 'node:assert/strict'
import {readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

export async function writeViewer(directory, output, assets) {
  const readText = path => readFileSync(new URL(path, directory), 'utf8')
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL('player.js', directory))],
    bundle: true, write: false, minify: true, format: 'iife', charset: 'utf8'
  })
  const parts = {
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
