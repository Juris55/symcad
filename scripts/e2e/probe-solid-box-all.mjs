import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/** Solid box: every edge inward. Prism: every edge chamfered. Screenshots 200-203. */
const port = Number(process.argv[2] ?? 9502)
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
const apply = async (label, shotName) => {
  await sleep(700)
  if (shotName) await shot(shotName)
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), `${label} applied`, 180000)
  await sleep(3200)
  const state = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    debug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    branch: (window.__branchLog ?? []).slice(-6),
    state: window.symcadDebugState?.() ?? null,
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
  }))()`)
  log(label, JSON.stringify(state))
  return state
}
const createPart = async (command) => {
  await clickCommand('^Cietvielas$')
  await sleep(300)
  log(command, await clickCommand(command))
  await sleep(1300)
  log('create', await clickButton('Izveidot detaļu'))
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh-name').length")) >= 1, 'part', 20000)
  await sleep(900)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
}
const openCommand = async (command) => {
  await clickCommand(command)
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1000)
}

try {
  const one = await launch(port, 'solid-box')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(1200)

  await createPart('^Kaste$')
  await openCommand('^Noapaļot$')
  log('all', await clickGroup('Visas malas'))
  log('inner', await clickSide('Iekšējā'))
  const box = await apply('solid-box-all-inner', '200-cieta-kaste-visas-iekseja.png')
  const boxFeature = box.state?.[0]?.edgeFeature
  log('box feature', JSON.stringify({ edges: boxFeature?.edges, sides: boxFeature?.sides }))
  if (boxFeature?.edges !== 12) throw new Error(`solid box stored ${boxFeature?.edges} edges`)
  await clickCommand('ietilpin|fit')
  await sleep(1200)
  await shot('201-cieta-kaste-visas-iekseja-piemerota.png')

  // A new prism with every edge chamfered.
  await createPart('^Prizma$')
  await openCommand('^Šķautņot$')
  log('prism all', await clickGroup('Visas malas'))
  log('prism outer', await clickSide('Ārējā'))
  const prism = await apply('prism-all-chamfer', '202-prizma-skautnes-visas.png')
  const prismFeature = prism.state?.[prism.state.length - 1]?.edgeFeature
  log('prism feature', JSON.stringify({ kind: prismFeature?.kind, edges: prismFeature?.edges }))
  if (prismFeature?.kind !== 'chamfer') throw new Error('prism feature not chamfer')
  if (prismFeature?.edges !== 18) throw new Error(`prism stored ${prismFeature?.edges} edges`)
  await clickCommand('ietilpin|fit')
  await sleep(1200)
  await shot('203-prizma-skautnes-piemerotas.png')

  log('PASS', 'solid box all-inner and prism all-chamfer')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-700)')) } catch { /* ignore */ }
  process.exit(1)
}
