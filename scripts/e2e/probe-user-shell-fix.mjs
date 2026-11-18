import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * The user's exact case: a part-builder box made hollow with Dobot, then
 * Noapaļot. After 0.13.61 each marked edge is treated on its own — the top rim
 * does not drag the vertical corners in, and the cavity mouth can be picked as
 * an inner edge. Screenshots 176-183.
 */
const port = Number(process.argv[2] ?? 9485)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const source = process.argv[3] ?? 'C:/Users/daimo/Downloads/Jauna detaļa.symcad'
const local = join(root, '.tmp', 'e2e', 'user-shell-fix.symcad')
mkdirSync(join(root, '.tmp', 'e2e'), { recursive: true })
copyFileSync(source, local)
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
const rows = () => client.evaluate(`(() => [...document.querySelectorAll('.solid-feature-edge')].map((row) => ({ text: (row.innerText || '').replace(/\\s+/g, ' '), on: row.classList.contains('on') })))()`)
const clickRow = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const row = [...document.querySelectorAll('.solid-feature-edge')].find((b) => re.test((b.innerText || '').replace(/\\s+/g, ' ')))
  if (!row) return null
  row.click()
  return (row.innerText || '').replace(/\\s+/g, ' ')
})()`)
const clickGroup = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const button = [...document.querySelectorAll('.solid-feature-edge-picks button')].find((b) => re.test((b.innerText || '').trim()))
  if (!button) return null
  button.click()
  return (button.innerText || '').replace(/\\s+/g, ' ')
})()`)
const clear = () => client.evaluate(`(() => { document.querySelector('.solid-feature-edge-picks .clear')?.click(); return true })()`)
const flipSide = () => client.evaluate(`(() => {
  const toggle = document.querySelector('.solid-feature-edge-row .solid-side-toggle')
  if (!toggle) return null
  const before = toggle.innerText.trim()
  toggle.click()
  return before
})()`)
const setRowSide = (side) => client.evaluate(`(() => {
  const toggle = document.querySelector('.solid-feature-edge-row .solid-side-toggle')
  if (!toggle) return null
  const label = toggle.innerText.trim()
  const inner = /Iekšēj/.test(label)
  if ((${JSON.stringify(side)} === 'inner') !== inner) toggle.click()
  return label
})()`)
const apply = async (label, shotName) => {
  await sleep(1000)
  await shot(shotName)
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), `${label} applied`, 180000)
  await sleep(3500)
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
  await clickCommand('^Noapaļot$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1200)
}

try {
  const one = await launch(port, 'user-shell-fix')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate(`(() => { window.symcadDebugOpen(${JSON.stringify(local)}); return true })()`)
  await sleep(4000)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(5000)
  log('opened', JSON.stringify(await client.evaluate(`(() => ({
    version: document.querySelector('.brand-version')?.innerText ?? null,
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    state: window.symcadDebugState?.() ?? null,
  }))()`)))

  await clickCommand('^Cietvielas$')
  await sleep(300)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  await reopen()

  const dialog = await client.evaluate(`(() => ({
    groups: [...document.querySelectorAll('.solid-feature-edge-picks button')].map((b) => (b.innerText || '').replace(/\\s+/g, ' ')),
    rows: [...document.querySelectorAll('.solid-feature-edge')].map((row) => (row.innerText || '').replace(/\\s+/g, ' ')),
  }))()`)
  log('dialog', JSON.stringify(dialog))
  await shot('176-kaste-malas-sadalitas.png')

  // 1) Only the four TOP OUTER edges.
  for (const pattern of ['Edge 17 ', 'Edge 19 ', 'Edge 18 ', 'Edge 20 ']) await clickRow('^' + pattern)
  const top = await rows()
  log('top marked', JSON.stringify(top.filter((row) => row.on)))
  const topState = await apply('top-rim-four', '177-kaste-augsa-4-malas.png')
  if (topState.state?.[0]?.edgeFeature?.edges !== 4) throw new Error(`top rim applied ${topState.state?.[0]?.edgeFeature?.edges} edges`)

  // 2) One vertical corner as an INNER cove.
  await reopen()
  await clear()
  await clickRow('20\\.0 mm')
  log('corner side', await setRowSide('inner'))
  const cornerState = await apply('one-corner-inner', '178-kaste-viens-sturis-ieksejs.png')
  if (cornerState.state?.[0]?.edgeFeature?.edges !== 1) throw new Error('corner did not stay a single edge')

  // 3) One cavity mouth edge as an inner cove.
  await reopen()
  await clear()
  await clickRow('Edge 21 ')
  log('mouth side', await setRowSide('inner'))
  const mouthState = await apply('mouth-inner', '179-kaste-iekseja-augsa-mala.png')
  if (mouthState.state?.[0]?.edgeFeature?.edges !== 1) throw new Error('mouth did not stay a single edge')
  if (mouthState.state?.[0]?.edgeFeature?.sides?.['edge-21'] !== 'inner') throw new Error('mouth side was not inner')

  // 4) The whole cavity group, then the whole outside group.
  await reopen()
  await clear()
  log('inner group', await clickGroup('Iekšējās malas'))
  const innerState = await apply('inner-group', '180-kaste-visa-iekseja.png')
  await reopen()
  await clear()
  log('outer group', await clickGroup('Ārējās malas'))
  const outerState = await apply('outer-group', '181-kaste-visa-areja.png')
  log('group counts', JSON.stringify({
    inner: innerState.state?.[0]?.edgeFeature?.edges,
    outer: outerState.state?.[0]?.edgeFeature?.edges,
  }))
  if (innerState.state?.[0]?.edgeFeature?.edges !== 12) throw new Error('inner group did not select 12 cavity edges')
  if (outerState.state?.[0]?.edgeFeature?.edges !== 12) throw new Error('outer group did not select 12 outside edges')

  await clickCommand('ietilpin|fit')
  await sleep(1200)
  await shot('182-kaste-areja-izometrija.png')
  log('PASS', 'per-edge and per-group treatment works on the hollow box')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-600)')) } catch { /* ignore */ }
  process.exit(1)
}
