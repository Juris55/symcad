import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/** Hollow tray + Šķautņot, only the top rim marked. Screenshots 184-185. */
const port = Number(process.argv[2] ?? 9491)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const local = join(root, '.tmp', 'e2e', 'hollow-chamfer.symcad')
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
const clickRow = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const row = [...document.querySelectorAll('.solid-feature-edge')].find((b) => re.test((b.innerText || '').replace(/\\s+/g, ' ')))
  if (!row) return null
  row.click()
  return (row.innerText || '').replace(/\\s+/g, ' ')
})()`)

try {
  const one = await launch(port, 'hollow-chamfer')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate(`(() => { window.symcadDebugOpen(${JSON.stringify(local)}); return true })()`)
  await sleep(4000)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(5000)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(500)
  await clickCommand('^Cietvielas$')
  await sleep(500)
  log('commands', JSON.stringify(await client.evaluate("(() => [...document.querySelectorAll('.su-commandbar-button')].map((b) => (b.innerText || '').trim()).filter(Boolean))()")))
  log('chamfer click', await clickCommand('^Šķautņot$'))
  await sleep(1200)
  const open = await client.evaluate("!!document.querySelector('.solid-feature-layer')")
  log('dialog open', open)
  if (!open) throw new Error('chamfer dialog did not open')
  for (const label of ['Edge 17 ', 'Edge 19 ', 'Edge 18 ', 'Edge 20 ']) await clickRow(label)
  log('marked', JSON.stringify(await client.evaluate("(() => [...document.querySelectorAll('.solid-feature-edge.on')].map((b) => (b.innerText || '').replace(/\\s+/g, ' ')))()")))
  await shot('184-doba-kaste-skautnes-atzimetas.png')
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'applied', 180000)
  await sleep(3500)
  const state = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    debug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    state: window.symcadDebugState?.() ?? null,
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
  }))()`)
  log('after', JSON.stringify(state))
  const feature = state.state?.[0]?.edgeFeature
  if (feature?.kind !== 'chamfer') throw new Error(`feature kind ${feature?.kind}`)
  if (feature?.edges !== 4) throw new Error(`edges ${feature?.edges}`)
  await clickCommand('ietilpin|fit')
  await sleep(1500)
  await shot('185-doba-kaste-skautnes-piemerotas.png')
  log('PASS', 'hollow chamfer is selective')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-400)')) } catch { /* ignore */ }
  process.exit(1)
}
