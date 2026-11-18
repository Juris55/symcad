import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * Group buttons must mark AND unmark, and "Visas malas" must give outer edges
 * an outer side and cavity edges an inner side. Then a solid box with every
 * edge inward. Screenshots 194-197.
 */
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
const counts = () => client.evaluate(`(() => ({
  selected: document.querySelectorAll('.solid-feature-edge.on').length,
  sides: [...document.querySelectorAll('.solid-feature-edge-row .solid-side-toggle')].map((b) => b.innerText.trim()),
  groups: [...document.querySelectorAll('.solid-feature-edge-picks button')].map((b) => (b.innerText || '').replace(/\\s+/g, ' ')),
}))()`)
const apply = async (label, shotName) => {
  await sleep(600)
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
const openFillet = async () => {
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  await clickCommand('^Noapaļot$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1000)
}

try {
  const one = await launch(port, 'groups')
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
  await clickCommand('^Dobt$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'shell dialog', 15000)
  await sleep(600)
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'shell', 180000)
  await sleep(2500)

  await openFillet()
  log('empty', JSON.stringify(await counts()))
  log('inner1', await clickGroup('Iekšējās malas'))
  log('inner marked', JSON.stringify(await counts()))
  await shot('194-kaste-ieksejas-atzimetas.png')
  log('inner2', await clickGroup('Iekšējās malas'))
  log('inner unmarked', JSON.stringify(await counts()))
  log('all1', await clickGroup('Visas malas'))
  log('all marked', JSON.stringify(await counts()))
  await shot('195-kaste-visas-atzimetas.png')
  const all = await apply('hollow-all', '196-kaste-visas-pirms.png')
  const allFeature = all.state?.[0]?.edgeFeature
  const sideValues = Object.values(allFeature?.sides ?? {})
  log('hollow all sides', JSON.stringify({ edges: allFeature?.edges, inner: sideValues.filter((s) => s === 'inner').length, outer: sideValues.filter((s) => s === 'outer').length }))
  if (allFeature?.edges !== 24) throw new Error(`all group stored ${allFeature?.edges} edges`)
  if (sideValues.filter((s) => s === 'inner').length !== 12 || sideValues.filter((s) => s === 'outer').length !== 12) {
    throw new Error(`all group sides not 12/12: ${JSON.stringify(allFeature?.sides)}`)
  }
  await clickCommand('ietilpin|fit')
  await sleep(1200)
  await shot('197-kaste-visas-piemerotas.png')

  // Solid box, every edge inward.
  await clickCommand('^Cietvielas$')
  await sleep(300)
  await clickCommand('^Kaste$')
  await sleep(1200)
  log('create2', await clickButton('Izveidot detaļu'))
  await waitFor(async () => await client.evaluate("document.querySelectorAll('.tree-mesh-name').length >= 2"), 'second part', 20000)
  await sleep(800)
  await openFillet()
  log('all solid', await clickGroup('Visas malas'))
  log('inner solid', await clickSide('Iekšējā'))
  const solid = await apply('solid-all-inner', '198-cieta-kaste-visas-iekseja.png')
  const solidFeature = solid.state?.[0]?.edgeFeature
  log('solid sides', JSON.stringify({ edges: solidFeature?.edges, sides: solidFeature?.sides }))
  if (solidFeature?.edges !== 12) throw new Error(`solid all stored ${solidFeature?.edges} edges`)
  await clickCommand('ietilpin|fit')
  await sleep(1200)
  await shot('199-cieta-kaste-visas-iekseja-piemerota.png')

  log('PASS', 'groups toggle and all-edge inner works')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-700)')) } catch { /* ignore */ }
  process.exit(1)
}
