import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/** Reproduce "Visas malas" + Iekšējā on the hollow tray (the reported mess). */
const port = Number(process.argv[2] ?? 9507)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const local = join(root, '.tmp', 'e2e', 'hollow-all-inner.symcad')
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
const info = () => client.evaluate(`(() => ({
  selected: document.querySelectorAll('.solid-feature-edge.on').length,
  sides: [...document.querySelectorAll('.solid-feature-edge-row .solid-side-toggle')].map((b) => b.innerText.trim()),
}))()`)
const apply = async (label, shotName) => {
  await sleep(900)
  if (shotName) await shot(shotName)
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
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  await clickCommand('^Noapaļot$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1000)
  await client.evaluate("document.querySelector('.solid-feature-edge-picks .clear')?.click()")
}

try {
  const one = await launch(port, 'hollow-all-inner')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate(`(() => { window.symcadDebugOpen(${JSON.stringify(local)}); return true })()`)
  await sleep(4000)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(4500)
  log('opened', JSON.stringify(await client.evaluate(`(() => ({
    version: document.querySelector('.brand-version')?.innerText ?? null,
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    state: window.symcadDebugState?.() ?? null,
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
  }))()`)))
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  await clickCommand('^Cietvielas$')
  await sleep(400)
  await reopen()

  log('all', await clickGroup('Visas malas'))
  log('before inner', JSON.stringify(await info()))
  log('inner', await clickSide('Iekšējā'))
  log('after inner', JSON.stringify(await info()))
  const first = await apply('all-then-inner', '204-kaste-visas-tad-iekseja-pirms.png')
  await clickCommand('ietilpin|fit')
  await sleep(1200)
  await shot('205-kaste-visas-tad-iekseja-piemerota.png')

  await reopen()
  log('inner-first', await clickSide('Iekšējā'))
  log('all-second', await clickGroup('Visas malas'))
  log('after inner-first all', JSON.stringify(await info()))
  const second = await apply('inner-then-all', '206-kaste-iekseja-tad-visas-pirms.png')
  await clickCommand('ietilpin|fit')
  await sleep(1200)
  await shot('207-kaste-iekseja-tad-visas-piemerota.png')

  log('PASS', `all-then-inner ${first.state?.[0]?.edgeFeature?.edges} edges, ${first.verts}; inner-then-all ${second.state?.[0]?.edgeFeature?.edges} edges, ${second.verts}`)
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-600)')) } catch { /* ignore */ }
  process.exit(1)
}
