import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * Two more cases: a SOLID part-builder box with only the top rim marked, and a
 * CHAMFER on the hollow tray. Screenshots 183-186.
 */
const port = Number(process.argv[2] ?? 9488)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const local = join(root, '.tmp', 'e2e', 'partial-source.symcad')
const source = 'C:/Users/daimo/Downloads/Jauna detaļa.symcad'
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
const clickButton = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => re.test((b.innerText || '').trim()))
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
const clickRows = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hits = [...document.querySelectorAll('.solid-feature-edge')].filter((b) => re.test((b.innerText || '').replace(/\\s+/g, ' ')))
  for (const row of hits) row.click()
  return hits.map((row) => (row.innerText || '').replace(/\\s+/g, ' '))
})()`)
const apply = async (label) => {
  await sleep(900)
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), `${label} applied`, 180000)
  await sleep(3200)
  const state = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    debug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    state: window.symcadDebugState?.() ?? null,
  }))()`)
  log(label, JSON.stringify(state))
  return state
}
const openDialog = async (command) => {
  await clickCommand(command)
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1000)
}

try {
  const one = await launch(port, 'box-partial')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(1200)

  // --- A solid box, only the top rim marked ---------------------------------
  await clickCommand('^Cietvielas$')
  await sleep(300)
  log('box', await clickCommand('^Kaste$'))
  await sleep(1400)
  log('create', await clickButton('Izveidot detaļu'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.tree-mesh-name')"), 'part', 20000)
  await sleep(1000)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  await openDialog('^Noapaļot$')
  log('solid rows', JSON.stringify(await rows()))
  log('solid picked', JSON.stringify(await clickRows('(80|60)\\.0 mm.*Augšpuse')))
  log('solid marked', JSON.stringify((await rows()).filter((row) => row.on)))
  await shot('183-cieta-kaste-augsa-4-malas.png')
  const solid = await apply('solid-top-rim')
  const solidEdges = solid.state?.[0]?.edgeFeature?.edges
  if (solidEdges !== 4) throw new Error(`solid top rim stored ${solidEdges} edges`)

  // --- Chamfer on the hollow tray ------------------------------------------
  await client.evaluate(`(() => { window.symcadDebugOpen(${JSON.stringify(local)}); return true })()`)
  await sleep(3500)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await sleep(3500)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(500)
  await clickCommand('^Cietvielas$')
  await sleep(500)
  await openDialog('^Šķautņot$')
  for (const label of ['Edge 17 ', 'Edge 19 ', 'Edge 18 ', 'Edge 20 ']) await clickRow(label)
  log('hollow marked', JSON.stringify((await rows()).filter((row) => row.on)))
  await shot('184-doba-kaste-skautnes-atzimetas.png')
  const hollow = await apply('hollow-chamfer-top')
  const feature = hollow.state?.[0]?.edgeFeature
  if (feature?.kind !== 'chamfer') throw new Error(`hollow feature is ${feature?.kind}`)
  if (feature?.edges !== 4) throw new Error(`hollow chamfer stored ${feature?.edges} edges`)
  await clickCommand('ietilpin|fit')
  await sleep(1500)
  await shot('185-doba-kaste-skautnes-piemerotas.png')
  log('PASS', 'solid rim selection and hollow chamfer are selective')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-600)')) } catch { /* ignore */ }
  process.exit(1)
}
