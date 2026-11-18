import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, exitChild, waitFor, log, root } from './lib.mjs'

/** Photograph the hole dialog's shape tab with a shaped bore picked. */
const port = Number(process.argv[2] ?? 9501)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const shot = async (name) => {
  await sleep(600)
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(image.data, 'base64'))
  log('shot', name)
}
const exists = (selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (selector) => client.evaluate(`(() => {
  const hit = document.querySelector(${JSON.stringify(selector)})
  if (!hit) return false
  hit.click()
  return true
})()`)
const clickText = (selector, text) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => (el.innerText || '').trim() === ${JSON.stringify(text)})
  if (!hit) return false
  hit.click()
  return true
})()`)

try {
  const one = await launch(port, 'hole-shape-dialog')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await exists('.start-screen')), 'workspace', 30000)
  await sleep(800)

  if (!(await click('[data-command="primitiveBox"]'))) {
    await click('[data-tab="solid"]')
    await sleep(500)
    await client.evaluate("(() => { const b = [...document.querySelectorAll('button')].find((el) => (el.innerText || '').trim() === 'Kaste'); b?.click(); return Boolean(b) })()")
  }
  await waitFor(() => exists('.part-builder-modal'), 'builder', 15000)
  await sleep(600)
  await client.evaluate("(() => { const b = [...document.querySelectorAll('button')].find((el) => (el.innerText || '').trim() === 'Izveidot detaļu'); b?.click(); return Boolean(b) })()")
  await waitFor(async () => !(await exists('.part-builder-modal')), 'box created', 20000)
  await sleep(1200)

  await click('[data-tab="solid"]')
  await sleep(300)
  if (!(await click('[data-command="hole"]'))) throw new Error('no hole command')
  await waitFor(() => exists('.solid-feature-layer'), 'hole dialog', 15000)
  await sleep(600)
  await shot('0174-cauruma-dialogs-novietojums.png')

  if (!(await clickText('.solid-tabs button', 'Caurums'))) throw new Error('no shape tab')
  await sleep(400)
  if (!(await clickText('.solid-shape-segment button', 'Sešstūris'))) throw new Error('no hexagon button')
  await sleep(600)
  await shot('0174-cauruma-dialogs-forma.png')
  log('PASS')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-500)')) } catch { /* ignore */ }
  process.exit(1)
}
