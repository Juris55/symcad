import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9381)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

let client
const results = []
const record = (name, ok, note) => {
  results.push({ name, ok, note })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${note === undefined ? '' : JSON.stringify(note).slice(0, 300)}`)
}
const shot = async (name) => {
  await sleep(350)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(result.data, 'base64'))
  log(`shot ${name}`)
}

const clickCommand = (text) => client.evaluate(`(() => {
  const buttons = [...document.querySelectorAll('.su-commandbar-button, .workspace-tab')]
  const target = ${JSON.stringify(text)}.toLowerCase()
  const hit = buttons.find((b) => (b.innerText || '').trim().toLowerCase().includes(target))
  if (!hit) return { ok: false, labels: buttons.map((b) => (b.innerText || '').trim()).filter(Boolean).slice(0, 50) }
  hit.click()
  return { ok: true, label: (hit.innerText || hit.title || '').trim() }
})()`)

const clickText = (selector, text) => client.evaluate(`(() => {
  const items = [...document.querySelectorAll(${JSON.stringify(selector)})]
  const hit = items.find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(text)}.toLowerCase()))
  if (!hit) return { ok: false, seen: items.map((b) => (b.innerText || '').trim()).filter(Boolean).slice(0, 30) }
  hit.click()
  return { ok: true, label: (hit.innerText || '').trim() }
})()`)

const clickTitle = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const items = [...document.querySelectorAll('button')]
  const hit = items.find((b) => re.test(b.getAttribute('title') || '') || re.test(b.getAttribute('aria-label') || ''))
  if (!hit) return { ok: false }
  hit.click()
  return { ok: true, label: hit.getAttribute('title') || hit.getAttribute('aria-label') }
})()`)

const meshCount = async () => Number(await client.evaluate("(() => document.querySelector('.su-commandbar-note')?.innerText ?? '0')()")) || 0

/** Dispatch a real mouse press+release over the sketch sheet. */
const canvasClick = async (fx, fy) => {
  const rect = await client.evaluate(`(() => {
    const el = document.querySelector('.sketch-canvas svg')
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, w: r.width, h: r.height }
  })()`)
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(220)
  return true
}

const drawRectangle = async () => {
  await sleep(300)
  await canvasClick(0.38, 0.35)
  await canvasClick(0.62, 0.65)
  return true
}

const key = async (keyName, code) => {
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: keyName, code })
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: keyName, code })
  await sleep(200)
}

/** Draw a straight path segment for the sweep profile to follow. */
const drawPath = async () => {
  const line = await clickCommand('Līnija')
  log('line tool', JSON.stringify(line))
  await sleep(300)
  await canvasClick(0.2, 0.5)
  await canvasClick(0.8, 0.5)
  await key('Enter', 'Enter')
}

/** Loft needs two loops in one sketch. */
const drawSecondLoop = async () => {
  const rect = await clickCommand('Taisnstūris')
  log('second rect tool', JSON.stringify(rect))
  await sleep(300)
  await canvasClick(0.55, 0.55)
  await canvasClick(0.7, 0.75)
}

const createSolid = async (operation) => {
  const panelOpen = await client.evaluate("!!document.querySelector('.sketch-solid-panel')")
  if (!panelOpen) {
    const openedPanel = await clickText('button', 'izveidot cietvielu')
    log('open solid panel', JSON.stringify(openedPanel))
    await sleep(400)
  }
  const opened = await clickText('.sketch-solid-ops button', operation)
  log('solid op', operation, JSON.stringify(opened))
  await sleep(300)
  const created = await clickText('.sketch-solid-create', '')
  log('create solid button', JSON.stringify(created))
  try {
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.sketch-canvas')")), 'sketch closed', 12000)
    await sleep(1000)
    return opened.ok && created.ok
  } catch {
    const toast = await client.evaluate("(() => [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-2))()")
    log('solid not created', JSON.stringify(toast))
    await key('Escape', 'Escape')
    await sleep(400)
    await key('Escape', 'Escape')
    return false
  }
}

const startSketch = async () => {
  const tab = await clickCommand('Dizains')
  log('design tab', JSON.stringify(tab))
  await sleep(400)
  // Choosing a sketch tool opens the sketch workspace with that tool active.
  const sketch = await clickCommand('Taisnstūris')
  log('rectangle tool', JSON.stringify(sketch))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.sketch-canvas')"), 'sketch pad', 20000)
  await sleep(600)
}

try {
  const one = await launch(port, 'sketch-sweep')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')
  await client.evaluate("(() => { const tabs = [...document.querySelectorAll('.workspace-tab')]; tabs.find((t) => /cietvielas|solid/i.test(t.innerText))?.click(); return true })()")
  await sleep(400)

  for (const [operation, label, file] of [
    ['extrude', 'Izspiest', '19-izpiests.png'],
    ['revolve', 'Griezt', '20-griezts-ap-asi.png'],
    ['sweep', 'Vilkt', null],
    ['loft', 'Savienot', null],
  ]) {
    await startSketch()
    const drawn = await drawRectangle()
    if (operation === 'sweep') await drawPath()
    if (operation === 'loft') await drawSecondLoop()
    log('drawn', drawn)
    await shot('skice-pirms-' + operation + '.png')
    const before = await meshCount()
    const created = await createSolid(label)
    const after = await meshCount()
    const ok = drawn && created && after === before + 1
    record(`${label} no skices`, ok, { before, after, created })
    if (file) await shot(file)
  }

  await shot('21-sketches.png')
  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pārbaudes izturētas${failed.length ? ` · kļūdas: ${failed.map((f) => f.name).join(', ')}` : ''}`)
  await exitChild(one.child, 0)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  record('Skrējiens pārtraukts', false, String(error))
  if (client) { try { await shot('99-sketch-sweep-error.png') } catch { /* ignore */ } }
  process.exit(1)
}
