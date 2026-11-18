import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9395)
const name = process.argv[3] ?? 'cilindriskais zobrats'
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
const shot = async (file) => {
  await sleep(450)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, file), Buffer.from(result.data, 'base64'))
  log('shot', file)
}
const clickViewport = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('.viewport-toolbar button')].find((b) => re.test(b.getAttribute('title') || ''))
  hit?.click()
  return !!hit
})()`)

try {
  const one = await launch(port, 'gear-one')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await sleep(500)
  await client.evaluate("(() => { const hit = [...document.querySelectorAll('.browser-toolbar button')].find((b) => /bibliot/i.test(b.title)); hit?.click(); return !!hit })()")
  await waitFor(async () => await client.evaluate("!!document.querySelector('.library-modal')"), 'library')
  await sleep(500)
  const inserted = await client.evaluate(`(() => {
    const card = [...document.querySelectorAll('.library-preset')].find((el) => (el.innerText || '').toLowerCase().includes(${JSON.stringify(name)}))
    const button = card && [...card.querySelectorAll('button')].find((b) => /ievietot/i.test(b.innerText || ''))
    button?.click()
    return !!button
  })()`)
  log('inserted', inserted)
  await sleep(1500)
  await shot('dbg-before.png')
  await clickViewport('orbīt|orbit')
  await sleep(500)
  await clickViewport('ietilpin|fit')
  await sleep(1500)
  await shot('dbg-fit.png')
  const rect = await client.evaluate(`(() => { const r = document.querySelector('.viewport').getBoundingClientRect(); return { x: r.x + r.width * 0.55, y: r.y + r.height * 0.5 } })()`)
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', buttons: 1, clickCount: 1 })
  for (let step = 1; step <= 6; step += 1) {
    await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect.x - (80 * step) / 6, y: rect.y + (40 * step) / 6, button: 'left', buttons: 1 })
    await sleep(20)
  }
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x - 80, y: rect.y + 40, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(600)
  await shot('dbg-after.png')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error))
  try { await shot('dbg-error.png') } catch { /* ignore */ }
  process.exit(1)
}
