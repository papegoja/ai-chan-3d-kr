import assert from 'node:assert/strict'
import {chromium} from 'playwright'

const browser = await chromium.launch({
  args: process.platform === 'darwin'
    ? ['--ignore-gpu-blocklist','--enable-webgl','--enable-gpu','--use-gl=angle','--use-angle=metal']
    : []
})
try {
  const page = await browser.newPage({offline: true, viewport: {width: 1280, height: 860}})
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 500)) })
  page.on('request', r => { if (/^https?:/.test(r.url())) errors.push(r.url()) })
  const root = new URL('../../../', import.meta.url)
  const url = new URL(process.argv.includes('--from-build') ? 'build/GP-chan.html' : 'GP-chan.html', root)
  console.log('검사할 뷰어', url.href)
  await page.goto(url.href)
  await page.waitForSelector('canvas[data-serial]', {state: 'attached'})
  const pressed = async id => assert.equal(await page.getAttribute('#' + id, 'aria-pressed'), 'true', id)
  const key = async (code, id) => {
    await page.keyboard.press(code)
    await pressed(id)
  }
  assert.equal(await page.getAttribute('html','lang'), 'ko')
  await pressed('Run')
  await pressed('jacket')
  await page.keyboard.press('Space')
  assert.equal(await page.textContent('#play'), '재생')
  // A pan changes the framing while preserving the front view.
  await page.click('#front')
  const frame = () => page.screenshot({clip: {x: 150, y: 80, width: 640, height: 640}})
  const before = await frame()
  const drag = async button => {
    await page.mouse.move(420, 350)
    await page.mouse.down({button})
    await page.mouse.move(520, 400, {steps: 3})
    await page.mouse.up({button})
  }
  await drag('right')
  await pressed('front')
  assert(!(await frame()).equals(before), '오른쪽 드래그로 화면이 이동해야 합니다.')
  await drag('left')
  assert.equal(await page.getAttribute('#front', 'aria-pressed'), 'false')
  await page.click('#front')
  await page.keyboard.down('Shift')
  await drag('left')
  await page.keyboard.up('Shift')
  assert.equal(await page.getAttribute('#front', 'aria-pressed'), 'false')
  await key('j','halter')
  assert.equal(await page.textContent('#outfit'), '홀터넥')
  await key('r','rose')
  await key('l','sunset')
  await key('l','night')
  await key('l','day')
  await key('m','classic')
  await key('m','studio')
  await key('c','clay')
  await page.keyboard.press('p')
  assert.equal(await page.getAttribute('#portrait','aria-pressed'), 'false')
  await page.click('#reset')
  await pressed('jacket')
  await pressed('portrait')

  for (const id of ['Walk','Stroll','Idle','Sprint','static','Sequence']) {
    await page.click('#' + id)
    await pressed(id)
  }
  await page.click('#play')
  await page.selectOption('#Mood', {label: '왼쪽 윙크'})
  assert.equal(await page.inputValue('#Mood'), 'Wink left')
  await page.selectOption('#detail', {label: '후드'})
  await page.click('#far')
  await pressed('far')
  assert.match(await page.textContent('#count'), /^삼각형 [\d,]+개$/)
  await page.click('#body')
  for (const [width, height] of [[1280,860],[390,844],[320,655],[844,390]]) {
    await page.setViewportSize({width, height})
    const overflow = await page.evaluate(() =>
      [...document.querySelectorAll('aside,button,nav,label')].filter(el =>
        el.scrollWidth > el.clientWidth + 2 || el.getBoundingClientRect().right > innerWidth + 1
      ).map(el => el.id || el.tagName))
    assert.deepEqual(overflow, [], String(width))
  }
  await page.evaluate(() => { location.hash = 'Pose/0/head/27/2/color/halter' })
  await page.waitForSelector('canvas[data-outfit="halter"]')
  await pressed('head')
  await pressed('static')
  assert.deepEqual(errors, [])
  console.log('오프라인 재생, 단축키, 표정, 시점, 화면 크기 및 장면 링크를 확인했습니다.')
} finally {
  await browser.close()
}
