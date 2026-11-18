import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9411)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const clickButton = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('.su-commandbar-button, .workspace-tab')]
    .find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return { ok: false }
  hit.click()
  return { ok: true, label: hit.innerText.trim() }
})()`)
const clickSelectorText = (selector, pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll(${JSON.stringify(selector)})]
    .find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return { ok: false, seen: [...document.querySelectorAll(${JSON.stringify(selector)})].map((b) => b.innerText.trim()) }
  hit.click()
  return { ok: true, label: hit.innerText.trim() }
})()`)
const shot = async (name) => {
  await sleep(500)
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(image.data, 'base64'))
  log('shot', name)
}
const edgeState = () => client.evaluate(`(() => ({
  buttons: [...document.querySelectorAll('.solid-feature-edge-picks button')].map((b) => b.innerText.trim()),
  edges: document.querySelectorAll('.solid-feature-edge').length,
  on: document.querySelectorAll('.solid-feature-edge.on').length,
  inner: [...document.querySelectorAll('.solid-feature-edge')].filter((b) => /iekšēj|inner/i.test(b.innerText)).length,
}))()`)

try {
  const one = await launch(port, 'inner-edges')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')

  await clickButton('Cietvielas')
  await sleep(400)
  await clickButton('^Kaste$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'box builder')
  await sleep(300)
  await clickSelectorText('.part-builder-modal button', 'izveidot')
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.part-builder-modal')")), 'box closed')
  await sleep(1200)
  const selected = await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  log('select box rows', selected)
  await sleep(500)

  // Hollow it exactly like the user does: Kaste -> Dobt.
  await clickButton('^Dobt$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'shell dialog')
  await sleep(600)
  await shot('140-dobt-dialogs.png')
  await clickSelectorText('.solid-feature-foot .sf-btn', 'piemērot')
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'shell applied', 60000)
  await sleep(2500)
  const verts = await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)?.[0] ?? '' })()")
  log('after shell', verts)

  // Fillet: every inner corner must be listed and selectable in one click.
  await clickButton('^Noapaļot$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'fillet dialog')
  await sleep(1200)
  const before = await edgeState()
  log('edges before', JSON.stringify(before))
  const innerClick = await clickSelectorText('.solid-feature-edge-picks button', 'iekšēj')
  log('inner click', JSON.stringify(innerClick))
  await sleep(700)
  const afterInner = await edgeState()
  log('edges after inner', JSON.stringify(afterInner))
  await shot('141-iekshejas-malas-dzeltnas.png')
  const allClick = await clickSelectorText('.solid-feature-edge-picks button', 'visas malas')
  log('all click', JSON.stringify(allClick))
  await sleep(700)
  const afterAll = await edgeState()
  log('edges after all', JSON.stringify(afterAll))
  await clickSelectorText('.solid-feature-foot .sf-btn', 'piemērot')
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'fillet applied', 120000)
  await sleep(3000)
  const done = await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)?.[0] ?? '' })()")
  log('after fillet', done)
  await client.evaluate("(() => { const re = /ietilpin|fit/i; const hit = [...document.querySelectorAll('button')].find((b) => re.test(b.title || '') || re.test(b.getAttribute('aria-label') || '')); hit?.click(); return Boolean(hit) })()")
  await sleep(1200)
  await shot('142-dobta-kaste-noapalota.png')

  const ok = before.inner >= 8 && afterInner.on >= 8 && afterAll.on === afterAll.edges && afterAll.edges >= 24
  log('verdict', ok, JSON.stringify({ inner: before.inner, onInner: afterInner.on, edges: afterAll.edges, onAll: afterAll.on }))
  await exitChild(one.child, 0)
  process.exit(ok ? 0 : 1)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-500)')) } catch { /* ignore */ }
  try { await shot('143-inner-edges-error.png') } catch { /* ignore */ }
  process.exit(1)
}
