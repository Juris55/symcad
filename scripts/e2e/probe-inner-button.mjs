import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/** Press the global Iekšējā FIRST, then pick an edge / all edges. */
const port = Number(process.argv[2] ?? 9516)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const local = join(root, '.tmp', 'e2e', 'inner-button.symcad')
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
  return { text: (button.innerText || '').trim(), on: button.classList.contains('on') }
})()`)
const clickRow = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const row = [...document.querySelectorAll('.solid-feature-edge')].find((b) => re.test((b.innerText || '').replace(/\\s+/g, ' ')))
  if (!row) return null
  row.click()
  return (row.innerText || '').replace(/\\s+/g, ' ')
})()`)
const info = () => client.evaluate(`(() => ({
  global: [...document.querySelectorAll('.solid-feature-segment button')].map((b) => ({ text: (b.innerText || '').trim(), on: b.classList.contains('on') })),
  selected: [...document.querySelectorAll('.solid-feature-edge.on')].map((b) => (b.innerText || '').replace(/\\s+/g, ' ')),
  rows: [...document.querySelectorAll('.solid-feature-edge-row')].map((row) => ({
    label: (row.innerText || '').replace(/\\s+/g, ' '),
    side: row.querySelector('.solid-side-toggle')?.innerText.trim() ?? null,
  })),
}))()`)

try {
  const one = await launch(port, 'inner-button')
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
  await sleep(300)
  await clickCommand('^Noapaļot$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1200)
  await client.evaluate("document.querySelector('.solid-feature-edge-picks .clear')?.click()")

  log('inner first', JSON.stringify(await clickSide('Iekšējā')))
  log('after global', JSON.stringify(await info()))
  log('pick outer', await clickRow('Edge 17 '))
  log('after pick', JSON.stringify(await info()))
  await shot('216-iekseja-pirma-tad-mala.png')
  log('all', await clickGroup('Visas malas'))
  log('after all', JSON.stringify(await info()))
  await shot('217-iekseja-pirma-tad-visas.png')
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'applied', 180000)
  await sleep(3200)
  const applied = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    debug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    state: window.symcadDebugState?.() ?? null,
  }))()`)
  log('applied', JSON.stringify(applied))
  log('PASS', 'global inner before picking')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-700)')) } catch { /* ignore */ }
  process.exit(1)
}
