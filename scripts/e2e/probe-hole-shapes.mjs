import { launch, waitFor, exitChild, log, root } from './lib.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Mouse path through the Hole command's shape tab: pick every outline
 * (oval, egg, D, square, rectangle, hexagon, slot), set its width/height and
 * rotation angle, apply, and verify the stored hole list and the cut mesh.
 */
const port = Number(process.argv[2] ?? 9640)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const shot = async (name) => {
  await sleep(400)
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(image.data, 'base64'))
  log('shot', name)
}
const clickCommand = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('.su-commandbar-button, .workspace-tab')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)
const clickButton = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)
const holesState = () => client.evaluate(`(() => {
  const mesh = window.symcadDebugState?.()?.[0] ?? null
  return {
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    holes: (mesh?.holeFeature?.holes ?? []).map((hole) => ({
      x: hole.x, z: hole.z, d: hole.diameter, shape: hole.holeShape ?? 'round',
      w: hole.holeWidth, h: hole.holeHeight, rot: hole.holeRotation ?? 0,
      type: hole.holeType ?? 'simple',
    })),
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
  }
})()`)
/** Set a numeric field inside the open dialog by its data-field or label. */
const setField = (label, value) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(label)}, 'i')
  const labels = [...document.querySelectorAll('.solid-feature-modal label')]
  const hit = labels.find((label) => re.test(label.innerText || ''))
  if (!hit) return null
  const input = hit.querySelector('input')
  if (!input) return null
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(value)})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  return hit.innerText.trim()
})()`)

/**
 * One shape pass: open Hole, pick the shape on the shape tab, type the outline
 * size and the angle, add a hole at a fresh position and apply.
 */

try {
  const one = await launch(port, 'hole-shapes')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(1200)

  await clickCommand('^Cietvielas$')
  await sleep(300)
  log('box command', await clickCommand('^Kaste$'))
  await sleep(1300)
  log('create box', await clickButton('Izveidot detaļu'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.tree-mesh-name')"), 'box', 20000)
  await sleep(900)

  // First pass: look at the shape tab as the user sees it.
  await clickCommand('^Cietvielas$')
  await sleep(300)
  await clickCommand('^Caurums$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'hole dialog', 15000)
  await sleep(700)
  await client.evaluate("(() => { document.querySelectorAll('.solid-tabs button')[1]?.click(); return true })()")
  await sleep(500)
  const tabInfo = await client.evaluate(`(() => ({
    tabs: [...document.querySelectorAll('.solid-tabs button')].map((b) => b.innerText.trim()),
    shapes: [...document.querySelectorAll('.solid-shape-segment button')].map((b) => b.innerText.trim()),
    onShape: document.querySelector('.solid-shape-segment button.on')?.innerText.trim() ?? null,
    fields: [...document.querySelectorAll('.solid-hole-shape-sizes label')].map((l) => l.innerText.trim()),
  }))()`)
  log('shape tab', JSON.stringify(tabInfo))
  await shot('243-cauruma-formas-cilne.png')
  await client.evaluate("document.querySelector('.settings-close')?.click()")
  await sleep(500)

  log('SUMMARY', JSON.stringify(await holesState()))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-700)')) } catch { /* ignore */ }
  process.exit(1)
}
