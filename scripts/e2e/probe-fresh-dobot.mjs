import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * The user's exact fresh-session flow: Kaste -> Dobot -> Noapaļot, then one
 * inner corner and one inner top mouth marked individually. Screenshots 186-188.
 */
const port = Number(process.argv[2] ?? 9495)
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
const clickRow = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const row = [...document.querySelectorAll('.solid-feature-edge')].find((b) => re.test((b.innerText || '').replace(/\\s+/g, ' ')))
  if (!row) return null
  row.click()
  return (row.innerText || '').replace(/\\s+/g, ' ')
})()`)
const setRowSide = (side) => client.evaluate(`(() => {
  const toggle = document.querySelector('.solid-feature-edge-row .solid-side-toggle')
  if (!toggle) return null
  const label = toggle.innerText.trim()
  const inner = /Iekšēj/.test(label)
  if ((${JSON.stringify(side)} === 'inner') !== inner) toggle.click()
  return toggle.innerText.trim()
})()`)
const dialogInfo = () => client.evaluate(`(() => ({
  groups: [...document.querySelectorAll('.solid-feature-edge-picks button')].map((b) => (b.innerText || '').replace(/\\s+/g, ' ')),
  rows: [...document.querySelectorAll('.solid-feature-edge')].map((b) => (b.innerText || '').replace(/\\s+/g, ' ')),
}))()`)

try {
  const one = await launch(port, 'fresh-dobot')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(1200)

  await clickCommand('^Cietvielas$')
  await sleep(300)
  log('box', await clickCommand('^Kaste$'))
  await sleep(1200)
  log('create', await clickButton('Izveidot detaļu'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.tree-mesh-name')"), 'part', 20000)
  await sleep(800)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)

  // Dobot with the defaults (3 mm wall, open top).
  log('shell command', await clickCommand('^Dobt$'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'shell dialog', 15000)
  await sleep(800)
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'shell applied', 180000)
  await sleep(3000)
  const shell = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    state: window.symcadDebugState?.() ?? null,
  }))()`)
  log('shell', JSON.stringify(shell))
  await shot('186-doba-kaste-jauna.png')

  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  await clickCommand('^Noapaļot$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'fillet dialog', 15000)
  await sleep(1200)
  log('dialog', JSON.stringify(await dialogInfo()))

  // One inner vertical corner.
  log('inner corner row', await clickRow('14\\.0 mm'))
  log('corner side', await client.evaluate("(() => document.querySelector('.solid-feature-edge-row .solid-side-toggle')?.innerText.trim() ?? null)()"))
  await shot('187-doba-kaste-ieksejais-sturis.png')
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'corner applied', 180000)
  await sleep(3000)
  const corner = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    debug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    state: window.symcadDebugState?.() ?? null,
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
  }))()`)
  log('corner applied', JSON.stringify(corner))

  // One inner top mouth edge.
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  await clickCommand('^Noapaļot$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'fillet dialog 2', 15000)
  await sleep(1000)
  await client.evaluate("document.querySelector('.solid-feature-edge-picks .clear')?.click()")
  log('mouth row', await clickRow('74\\.0 mm.*Augšpuse.*Iekšēj'))
  log('mouth side', await client.evaluate("(() => document.querySelector('.solid-feature-edge-row .solid-side-toggle')?.innerText.trim() ?? null)()"))
  await shot('188-doba-kaste-iekseja-augsmala.png')
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'mouth applied', 180000)
  await sleep(3000)
  const mouth = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    debug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    state: window.symcadDebugState?.() ?? null,
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
  }))()`)
  log('mouth applied', JSON.stringify(mouth))
  log('PASS', 'fresh box -> Dobot -> per-edge inner corner and inner mouth')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-600)')) } catch { /* ignore */ }
  process.exit(1)
}
