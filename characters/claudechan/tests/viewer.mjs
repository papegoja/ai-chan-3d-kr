import assert from 'node:assert/strict'
import {chromium} from 'playwright'

const root = new URL('../../../', import.meta.url)
const base = process.argv.includes('--from-build') ? new URL('build/', root) : root
const url = new URL('Claude-chan.html', base)
const browser = await chromium.launch({
  args: process.platform === 'darwin'
    ? ['--ignore-gpu-blocklist', '--enable-webgl', '--enable-gpu', '--use-gl=angle', '--use-angle=metal']
    : []
})
try {
  const page = await browser.newPage({offline: true, viewport: {width: 1280, height: 860}})
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text().slice(-600)) })
  page.on('request', request => { if (/^https?:/.test(request.url())) errors.push(request.url()) })

  console.log('검사할 뷰어', url.href)
  await page.goto(url.href)
  await page.waitForSelector('canvas[data-outfit="vest"][data-serial]')
  const pressed = async (id, state = true) =>
    assert.equal(await page.getAttribute('#' + id, 'aria-pressed'), String(state), id)
  assert.equal(await page.getAttribute('html', 'lang'), 'ko')
  assert.equal(await page.textContent('h1'), '클로드쨩')
  assert.equal(await page.locator('#quality').count(), 0)
  await pressed('Run')
  for (const id of ['book','glasses']) {
    await pressed(id, false)
    await page.click('#'+id)
    await pressed(id)
  }
  await page.waitForFunction(old => document.querySelector('#Phase').value !== old, await page.inputValue('#Phase'))
  await page.evaluate(() => document.activeElement.blur())
  await page.keyboard.press('Space')
  assert.equal(await page.textContent('#play'), '재생')
  for (const [key, id] of [['l','sunset'], ['l','night'], ['l','day'], ['m','classic'], ['m','studio'], ['r','rose'], ['c','clay']]) {
    await page.keyboard.press(key)
    await pressed(id)
  }
  await page.keyboard.press('p')
  await pressed('portrait', false)
  await page.click('#reset')
  await pressed('portrait')
  await pressed('book', false)
  await pressed('glasses', false)
  for (const id of ['Walk','Stroll','Idle','Sprint','Sequence','static','front','quarter','side','rear','head']) {
    await page.click('#' + id)
    await pressed(id)
  }
  await page.selectOption('#Mood', {label: '오른쪽 윙크'})
  assert.equal(await page.inputValue('#Mood'), 'Wink right')
  for (const part of ['vest','cravat','skirt','boots']) {
    await page.selectOption('#detail', part)
    assert.equal(await page.inputValue('#detail'), part)
  }
  await page.evaluate(() => { location.hash = 'Pose/0/head/0/0/color' })
  await page.waitForSelector('#head[aria-pressed=true]')
  await pressed('front')
  for (const [width, height] of [[1280,860],[390,844],[320,655],[844,390]]) {
    await page.setViewportSize({width, height})
    const overflow = await page.evaluate(() => [...document.querySelectorAll('aside,button,nav,label')]
      .filter(el => el.scrollWidth > el.clientWidth + 2 || el.getBoundingClientRect().right > innerWidth + 1)
      .map(el => el.id || el.tagName))
    assert.deepEqual(overflow, [], String(width))
  }

  // Call the same standalone entry point used for repeatable renders.
  await page.setViewportSize({width: 600, height: 640})
  await page.goto(url.href + '?proof')
  await page.waitForFunction(() => typeof window.setFrame === 'function')
  for (const clip of ['Idle','Stroll','Walk','Run','Sprint','Sequence','Pose']) {
    const frame = await page.evaluate(clip =>
      window.setFrame({clip, phase: .6, yaw: 0, pitch: 0, head: clip === 'Pose'}), clip)
    assert.equal(frame.outfit, 'vest')
    assert(frame.ankles.flat().every(Number.isFinite), clip)
    assert(frame.camera.span > 0, clip)
  }
  const portrait = async blink => {
    await page.evaluate(blink => window.setFrame({clip:'Pose', head:true, yaw:0, pitch:0, blink}), blink)
    return page.screenshot({clip:{x:180, y:205, width:240, height:210}})
  }
  const open = await portrait(0)
  await page.evaluate(() => document.getElementById('glasses').click())
  assert(!open.equals(await portrait(0)), '안경을 쓰면 얼굴이 달라져야 합니다.')
  await page.evaluate(() => document.getElementById('glasses').click())
  assert(open.equals(await portrait(0)), '안경을 벗으면 원래 얼굴로 돌아가야 합니다.')
  assert(!open.equals(await portrait(1)), '눈을 감으면 얼굴이 달라져야 합니다.')
  assert.deepEqual(errors, [])
  console.log('클로드쨩의 오프라인 재생, 표정, 단축키, 카메라, 화면 크기와 장면 링크를 확인했습니다.')
} finally {
  await browser.close()
}
