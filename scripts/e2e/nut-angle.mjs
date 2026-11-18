import { writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9387)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
let child

const shot = async (name) => {
  await sleep(450)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(result.data, 'base64'))
  log(`shot ${name}`)
}
const clickText = (selector, text) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll(${JSON.stringify(selector)})].find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(text).toLowerCase()}))
  if (!hit) return { ok: false }
  hit.click()
  return { ok: true, label: (hit.innerText || '').trim() }
})()`)
const clickTitle = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => re.test(b.getAttribute('title') || '') || re.test(b.getAttribute('aria-label') || ''))
  if (!hit) return { ok: false }
  hit.click()
  return { ok: true }
})()`)
const setNumber = (labelPattern, value) => client.evaluate(`(async () => {
  const re = new RegExp(${JSON.stringify(labelPattern)}, 'i')
  const input = [...document.querySelectorAll('input')].find((el) => re.test(el.getAttribute('aria-label') || ''))
  if (!input) return { ok: false }
  input.focus()
  await new Promise((resolve) => setTimeout(resolve, 60))
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, String(${JSON.stringify(value)}))
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await new Promise((resolve) => setTimeout(resolve, 80))
  input.blur()
  await new Promise((resolve) => setTimeout(resolve, 40))
  return { ok: true, value: input.value }
})()`)
const orbit = async (dx, dy) => {
  const rect = await client.evaluate(`(() => { const r = document.querySelector('.viewport').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()`)
  const x = rect.x + rect.w * 0.55, y = rect.y + rect.h * 0.5
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  for (let step = 1; step <= 8; step += 1) {
    await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + (dx * step) / 8, y: y + (dy * step) / 8, button: 'left', buttons: 1 })
    await sleep(25)
  }
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + dx, y: y + dy, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(300)
}
const zoom = async (delta) => {
  const rect = await client.evaluate(`(() => { const r = document.querySelector('.viewport').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()`)
  await client.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, deltaX: 0, deltaY: delta })
  await sleep(300)
}

try {
  const one = await launch(port, 'nut-angle')
  client = one.client
  child = one.child
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(600)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')
  await client.evaluate("(() => { const tabs = [...document.querySelectorAll('.workspace-tab')]; tabs.find((t) => /cietvielas|solid/i.test(t.innerText))?.click(); return true })()")
  await sleep(400)

  await clickText('.su-commandbar-button', 'Vītne')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'builder')
  await sleep(300)
  await clickText('.part-builder-modal button', 'Uzgrieznis')
  await sleep(300)
  await clickText('.part-builder-modal button', 'izveidot')
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.part-builder-modal')")), 'closed')
  await sleep(1500)

  for (const [label, value] of [['^Diametrs', 20], ['^Augstums', 16], ['^Solis', 2.5]]) {
    log('param', label, JSON.stringify(await setNumber(label, value)))
    await sleep(1600)
  }
  await setNumber('Rotācija X|Rotation X', 50)
  await setNumber('Rotācija Y|Rotation Y', 35)
  await sleep(800)
  await clickTitle('ietilpin|fit')
  await sleep(900)
  await orbit(-90, 40)
  await zoom(-200)
  await shot('23-uzgrieznis-vitne.png')

  await setNumber('Rotācija X|Rotation X', 0)
  await setNumber('Rotācija Y|Rotation Y', 0)
  await sleep(600)
  await clickTitle('augša|top')
  await sleep(900)
  await shot('23b-uzgrieznis-augsa.png')

  for (const stale of ['kand-30.png', 'kand-50.png', 'kand-75.png', '23b-uzgrieznis-sans.png']) {
    rmSync(join(shotsDir, stale), { force: true })
  }
  await exitChild(child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error))
  if (client) { try { await shot('99-nut-angle-error.png') } catch { /* ignore */ } }
  process.exit(1)
}
