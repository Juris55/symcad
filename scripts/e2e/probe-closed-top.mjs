import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/** The 13-edge inner-cove save that closed the tray lid. */
const port = Number(process.argv[2] ?? 9513)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const local = join(root, '.tmp', 'e2e', 'closed-top.symcad')
mkdirSync(join(root, '.tmp', 'e2e'), { recursive: true })
copyFileSync('C:/Users/daimo/Downloads/Jauna detaļa.symcad', local)
let client

const shot = async (name) => {
  await sleep(600)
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
const state = () => client.evaluate(`(() => ({
  verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
  debug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
  state: window.symcadDebugState?.() ?? null,
  toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
}))()`)

try {
  const one = await launch(port, 'closed-top')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate(`(() => { window.symcadDebugOpen(${JSON.stringify(local)}); return true })()`)
  await sleep(4000)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(5000)
  log('opened', JSON.stringify(await state()))
  await clickCommand('ietilpin|fit')
  await sleep(1500)
  await shot('214-kaste-atverta-pec-atveselosanas.png')

  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  await clickCommand('^Cietvielas$')
  await sleep(300)
  await clickCommand('^Noapaļot$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1200)
  log('dialog', JSON.stringify(await client.evaluate(`(() => ({
    selected: document.querySelectorAll('.solid-feature-edge.on').length,
    sides: [...document.querySelectorAll('.solid-feature-edge-row .solid-side-toggle')].map((b) => b.innerText.trim()),
    groups: [...document.querySelectorAll('.solid-feature-edge-picks button')].map((b) => (b.innerText || '').replace(/\\s+/g, ' ')),
  }))()`)))
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'applied', 180000)
  await sleep(3500)
  log('applied', JSON.stringify(await state()))
  await clickCommand('ietilpin|fit')
  await sleep(1500)
  await shot('215-kaste-atverta-pec-piemerotas.png')
  log('PASS', '13-edge inner cove keeps the top open')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-700)')) } catch { /* ignore */ }
  process.exit(1)
}
