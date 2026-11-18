import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/** Every edge (or one outer edge) with an inner radius on the hollow tray. */
const port = Number(process.argv[2] ?? 9511)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const local = join(root, '.tmp', 'e2e', 'hollow-outer-cove.symcad')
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
const clickGroup = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const button = [...document.querySelectorAll('.solid-feature-edge-picks button')].find((b) => re.test((b.innerText || '').trim()))
  if (!button) return null
  button.click()
  return (button.innerText || '').replace(/\\s+/g, ' ')
})()`)
const clickSide = (value) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(value)}, 'i')
  const button = [...document.querySelectorAll('.solid-feature-segment button')].find((b) => re.test((b.innerText || '').trim()))
  if (!button) return null
  button.click()
  return (button.innerText || '').trim()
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
  const inner = /Iekšēj/.test(toggle.innerText || '')
  if ((${JSON.stringify(side)} === 'inner') !== inner) toggle.click()
  return { label: (toggle.innerText || '').trim(), disabled: toggle.disabled }
})()`)
const info = () => client.evaluate(`(() => ({
  selected: document.querySelectorAll('.solid-feature-edge.on').length,
  sides: [...document.querySelectorAll('.solid-feature-edge-row .solid-side-toggle')].map((b) => b.innerText.trim()),
}))()`)
const apply = async (label, shotName) => {
  await sleep(800)
  if (shotName) await shot(shotName)
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), `${label} applied`, 180000)
  await sleep(3200)
  const state = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    debug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    state: window.symcadDebugState?.() ?? null,
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
  }))()`)
  log(label, JSON.stringify(state))
  return state
}
const reopen = async () => {
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  await clickCommand('^Noapaļot$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1000)
  await client.evaluate("document.querySelector('.solid-feature-edge-picks .clear')?.click()")
}

try {
  const one = await launch(port, 'hollow-outer-cove')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate(`(() => { window.symcadDebugOpen(${JSON.stringify(local)}); return true })()`)
  await sleep(4000)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(4500)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  await clickCommand('^Cietvielas$')
  await sleep(400)
  await reopen()

  log('all', await clickGroup('Visas malas'))
  log('inner', await clickSide('Iekšējā'))
  log('all inner sides', JSON.stringify(await info()))
  const all = await apply('all-inner-outer-cove', '208-kaste-visas-iekseja-ar-cove-pirms.png')
  await clickCommand('ietilpin|fit')
  await sleep(1200)
  await shot('209-kaste-visas-iekseja-ar-cove.png')

  await reopen()
  log('one outer', await clickRow('Edge 17 '))
  log('one side', JSON.stringify(await setRowSide('inner')))
  const single = await apply('one-outer-inner', '210-kaste-viena-areja-iekseja-pirms.png')
  await clickCommand('ietilpin|fit')
  await sleep(1200)
  await shot('211-kaste-viena-areja-iekseja.png')

  await reopen()
  log('one corner', await clickRow('20\\.0 mm'))
  log('corner side', JSON.stringify(await setRowSide('inner')))
  const corner = await apply('one-outer-corner-inner', '212-kaste-viens-arejais-sturis-pirms.png')
  await clickCommand('ietilpin|fit')
  await sleep(1200)
  await shot('213-kaste-viens-arejais-sturis.png')

  log('PASS', `all ${all.verts}, single ${single.verts}, corner ${corner.verts}`)
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-700)')) } catch { /* ignore */ }
  process.exit(1)
}
