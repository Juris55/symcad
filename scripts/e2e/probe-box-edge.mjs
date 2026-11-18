import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * One picked edge of a generated box must take its own inner radius; the other
 * eleven stay sharp. (0.13.57 routed every pick through the whole-part builder,
 * which made a single-edge pick meaningless.)
 */
const port = Number(process.argv[2] ?? 9472)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const shot = async (name) => {
  await sleep(500)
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

try {
  const one = await launch(port, 'box-edge')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(1200)

  await clickCommand('^Cietvielas$')
  await sleep(400)
  log('box', await clickCommand('^Kaste$'))
  await sleep(1500)
  log('create', await clickButton('Izveidot detaļu'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.tree-mesh-name')"), 'part created', 20000)
  await sleep(1200)

  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(500)
  log('fillet', await clickCommand('^Noapaļot$'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1200)

  // Pick exactly one edge row. With `side-first` the side button is pressed
  // BEFORE the edge is picked — the order the user reported as broken.
  const sideFirst = process.argv[3] === 'side-first'
  if (sideFirst) {
    log('inner first', await clickButton('Iekšējā'))
    await sleep(700)
  }
  const picked = await client.evaluate(`(() => {
    const rows = [...document.querySelectorAll('.solid-feature-edge')]
    rows[0]?.click()
    return { rows: rows.length, text: (rows[0]?.innerText || '').replace(/\\s+/g, ' ') }
  })()`)
  log('picked one', JSON.stringify(picked))
  await sleep(700)
  if (!sideFirst) log('side', await clickButton('Iekšējā'))
  await sleep(1200)
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'applied', 180000)
  await sleep(4000)
  const after = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    debug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
    state: window.symcadDebugState?.() ?? null,
  }))()`)
  log('after apply', JSON.stringify(after))
  const stored = after.state?.[0]?.edgeFeature
  if (!stored) throw new Error('no edge feature after apply')
  if (stored.edges !== 1) throw new Error(`expected exactly one treated edge, got ${stored.edges}`)
  if (Object.values(stored.sides ?? {}).filter((side) => side === 'inner').length !== 1) throw new Error(`the picked edge is not inner: ${JSON.stringify(stored.sides)}`)
  await clickCommand('ietilpin|fit')
  await sleep(1500)
  await shot('169-kaste-viena-mala-iekseja.png')
  log('PASS', `one edge treated inward; verts=${after.verts}`)
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-600)')) } catch { /* ignore */ }
  process.exit(1)
}
