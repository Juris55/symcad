import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9429)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const source = process.argv[3] ?? 'C:/Users/daimo/Downloads/Jauna detaļa.symcad'
const local = join(root, '.tmp', 'e2e', 'box-part.symcad')
copyFileSync(source, local)
let client

const shot = async (name) => {
  await sleep(500)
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
const clickEdgeButton = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('.solid-feature-edge-picks button')].find((b) => re.test(b.innerText))
  hit?.click()
  return Boolean(hit)
})()`)
const state = () => client.evaluate(`(() => ({
  buttons: [...document.querySelectorAll('.solid-feature-edge-picks button')].map((b) => b.innerText.trim()),
  edges: document.querySelectorAll('.solid-feature-edge').length,
  on: document.querySelectorAll('.solid-feature-edge.on').length,
  inner: [...document.querySelectorAll('.solid-feature-edge')].filter((b) => /iekšēj|inner/i.test(b.innerText)).length,
}))()`)
const verts = () => client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] })()")

try {
  const one = await launch(port, 'box-part')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate(`(() => { window.symcadDebugOpen(${JSON.stringify(local)}); return true })()`)
  await sleep(4000)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(3000)
  log('loaded', await verts())
  await clickCommand('^Cietvielas$')
  await sleep(300)

  // Fillet every edge, which is the case the user reported as a wrong radius.
  await clickCommand('^Noapaļot$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'fillet dialog', 15000)
  await sleep(1500)
  log('edges before', JSON.stringify(await state()))
  // Pick *only* the inner corners: the user's exact complaint.
  log('inner click', await clickEdgeButton('iekšēj|inner'))
  await sleep(500)
  log('edges inner', JSON.stringify(await state()))
  await shot('147-kaste-iekshejas-dzeltnas.png')
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'applied', 180000)
  await sleep(4000)
  log('after fillet', await verts())
  await clickCommand('ietilpin|fit')
  await sleep(1400)
  await shot('148-kaste-tikai-iekshejas-noapalotas.png')

  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-500)')) } catch { /* ignore */ }
  process.exit(1)
}
