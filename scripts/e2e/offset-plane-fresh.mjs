import { launch, waitFor, exitChild, log } from './lib.mjs'

/**
 * Real-app check for "Nobīdīta plakne" while a sketch is open:
 * the drawn elements must stay in the old sketch and the new plane must start
 * empty.
 */
const port = Number(process.argv[2] ?? 9451)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const results = []
const record = (name, ok, detail) => {
  results.push({ name, ok })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail ?? null).slice(0, 300)}`)
}

let client
const clickText = (selector, text) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll(${JSON.stringify(selector)})].find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(text).toLowerCase()}))
  if (!hit) return { ok: false, seen: [...document.querySelectorAll(${JSON.stringify(selector)})].map((b) => (b.innerText || '').trim()).filter(Boolean).slice(0, 25) }
  hit.click()
  return { ok: true, label: (hit.innerText || '').trim() }
})()`)
const clickExact = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => {
    const label = (b.getAttribute('aria-label') || b.getAttribute('title') || '').trim()
    return re.test(label)
  })
  if (!hit) return { ok: false, seen: [...document.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') || b.getAttribute('title')).filter(Boolean).slice(0, 80) }
  if (hit.disabled) return { ok: false, disabled: true }
  hit.click()
  return { ok: true, label: hit.getAttribute('aria-label') || hit.getAttribute('title') }
})()`)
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
  await sleep(250)
  return true
}
const meshCount = async () => Number(await client.evaluate("(() => document.querySelector('.su-commandbar-note')?.innerText ?? '0')()")) || 0
const sketchFoot = () => client.evaluate("(() => document.querySelector('.sketch-foot')?.innerText ?? '')()")
const offsetField = () => client.evaluate(`(() => {
  const label = [...document.querySelectorAll('.sketch-pad label')].find((l) => /Nobīde|Offset/i.test(l.innerText || ''))
  return { value: label?.querySelector('input')?.value ?? null, text: label?.innerText ?? null }
})()`)
const savedSketches = () => client.evaluate("(() => { const m = document.body.innerText.match(/SKICES\\s*\\n?\\s*(\\d+)/i); return m ? Number(m[1]) : null })()")
const toasts = () => client.evaluate("(() => [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-3))()")
const workspaceReady = async () => {
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(600)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')
}

try {
  const app = await launch(port, `offset-plane-${Date.now()}`)
  client = app.client
  await workspaceReady()

  // 1. Box to have a part top (20 mm).
  await clickText('.workspace-tab', 'Cietvielas')
  await sleep(400)
  await clickExact('^(Kaste|Box)$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'box dialog')
  await sleep(250)
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.pb-footer button')].pop(); b?.click(); return Boolean(b) })()")
  await waitFor(async () => (await meshCount()) >= 1, 'box')
  await sleep(800)

  // 2. Open a sketch and draw a rectangle: one element on the current plane.
  await clickText('.workspace-tab', 'Dizains')
  await sleep(400)
  await clickExact('^(Taisnstūris|Rectangle)$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.sketch-canvas')"), 'sketch pad', 8000)
  await sleep(500)
  await canvasClick(0.34, 0.34)
  await canvasClick(0.6, 0.6)
  const footBefore = await sketchFoot()
  record('Skicē ir 1 elements', /Elementi:\s*1|Entities:\s*1/.test(footBefore), footBefore.slice(0, 120))

  // 3. Press "Nobīdīta plakne" with the sketch still open.
  await clickText('.workspace-tab', 'Rīki')
  await sleep(400)
  const planeClick = await clickExact('^(Nobīdīta plakne|Offset plane)$')
  record('Nobīdīta plakne komanda atrasta', planeClick.ok, planeClick)
  await sleep(900)

  // 4. New plane must be empty and the old sketch must be in the tree.
  const stillOpen = await client.evaluate("!!document.querySelector('.sketch-canvas')")
  record('Skice paliek atvērta', stillOpen)
  const footAfter = await sketchFoot()
  log('sketch foot after', JSON.stringify(footAfter.slice(0, 160)))
  record('Vecie elementi nav pārnesti', /Elementi:\s*0|Entities:\s*0/.test(footAfter), footAfter.slice(0, 160))
  const offset = await offsetField()
  log('offset after', JSON.stringify(offset))
  record('Jaunā plakne ir detaļas augšā (20 mm)', offset.value !== null && Math.abs(Number(offset.value) - 20) < 0.05, offset)
  const saved = await savedSketches()
  record('Vecā skice saglabāta kokā', saved !== null && saved >= 1, { saved })
  const messages = await toasts()
  log('toasts', JSON.stringify(messages))
  record('Paziņojums par saglabāšanu', JSON.stringify(messages).toLowerCase().includes('saglabāta') || JSON.stringify(messages).toLowerCase().includes('saved'), messages)

  // 5. Capture.
  const shot = await client.send('Page.captureScreenshot', { format: 'png' })
  const { writeFileSync } = await import('node:fs')
  writeFileSync('C:/Users/daimo/AppData/Local/Temp/offset-plane.png', Buffer.from(shot.data, 'base64'))
  log('screenshot C:/Users/daimo/AppData/Local/Temp/offset-plane.png')
} catch (error) {
  log('ERROR', error && error.message ? error.message : String(error))
  record('Testa gaita', false, String(error))
} finally {
  try { if (client) await exitChild(client) } catch { /* ignore */ }
  try { if (client) await client.close() } catch { /* ignore */ }
  log('summary', JSON.stringify(results))
  process.exitCode = results.every((item) => item.ok) ? 0 : 1
}
