import { launch, waitFor, exitChild, log } from './lib.mjs'

/**
 * Real-app check for the reported path:
 * box 100×20×60 → "Skices plakne" → Cietvielas → Kaste 80×20×60.
 * The new box must start on the sketch plane, above the first box.
 */
const port = Number(process.argv[2] ?? 9441)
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
const meshCount = async () => Number(await client.evaluate("(() => document.querySelector('.su-commandbar-note')?.innerText ?? '0')()")) || 0
const readPositionY = () => client.evaluate("(() => document.querySelector('[data-property=position-y] input')?.value ?? null)()")
const dialogField = (label) => client.evaluate(`(() => {
  const field = [...document.querySelectorAll('.part-builder-modal .pb-field')].find((f) => (f.innerText || '').toLowerCase().includes(${JSON.stringify(label.toLowerCase())}))
  return { value: field?.querySelector('input')?.value ?? null, text: field?.innerText ?? null }
})()`)
const setDialogField = (label, value) => client.evaluate(`(() => {
  const field = [...document.querySelectorAll('.part-builder-modal .pb-field')].find((f) => (f.innerText || '').toLowerCase().includes(${JSON.stringify(label.toLowerCase())}))
  const input = field?.querySelector('input')
  if (!input) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  input.dispatchEvent(new FocusEvent('blur', { bubbles: true }))
  return true
})()`)
const createPart = () => client.evaluate("(() => { const b=[...document.querySelectorAll('.pb-footer button')].pop(); b?.click(); return Boolean(b) })()")
const workspaceReady = async () => {
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(600)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')
}

try {
  const app = await launch(port, `sketch-plane-box-${Date.now()}`)
  client = app.client
  await workspaceReady()

  // 1. First box: 100×20×60.
  await clickText('.workspace-tab', 'Cietvielas')
  await sleep(400)
  await clickExact('^(Kaste|Box)$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'box dialog')
  await sleep(250)
  await setDialogField('Platums', 100)
  await sleep(250)
  await createPart()
  await waitFor(async () => (await meshCount()) >= 1, 'first box')
  await sleep(800)
  const firstY = await readPositionY()
  record('Pirmā kaste 100×20×60 izveidota', firstY !== null && Math.abs(Number(firstY) + 10) < 0.5, { firstY })

  // 2. Sketch plane on top of the first box (this opens the sketch pad).
  await clickText('.workspace-tab', 'Rīki')
  await sleep(400)
  const planeClick = await clickExact('^(Skices plakne|Sketch plane)$')
  record('Skices plakne komanda atrasta', planeClick.ok, planeClick)
  await waitFor(async () => await client.evaluate("!!document.querySelector('.sketch-canvas')"), 'sketch pad', 8000)
  await sleep(600)

  // 3. The reported path: Cietvielas → Kaste without drawing a sketch.
  await clickText('.workspace-tab', 'Cietvielas')
  await sleep(500)
  const boxClick = await clickExact('^(Kaste|Box)$')
  record('Kaste atveras pie atvērtas skices plaknes', boxClick.ok, boxClick)
  await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'second box dialog', 8000)
  await sleep(300)
  const base = await dialogField('Sākuma augstums')
  log('base field', JSON.stringify(base))
  record('Kastei ir sākuma augstums', base.value !== null, base)
  record('Sākuma augstums ir 20 mm (plakne virs detaļas)', base.value !== null && Math.abs(Number(base.value) - 20) < 0.05, base)

  // 4. Second box 80×20×60.
  await setDialogField('Platums', 80)
  await sleep(300)
  await createPart()
  await waitFor(async () => (await meshCount()) >= 2, 'second box', 8000)
  await sleep(1200)
  // The sketch pad hides the properties panel, so leave the sketch first.
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await sleep(400)
  if (await client.evaluate("!!document.querySelector('.sketch-canvas')")) {
    await client.evaluate("(() => { const btn=[...document.querySelectorAll('button')].find((b)=>/Aizvērt skici|Close sketch/i.test(b.getAttribute('title')||'')); btn?.click(); return true })()")
    await sleep(700)
  }
  await client.evaluate("(() => { const rows=[...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(600)
  const secondY = await readPositionY()
  log('second box position y (mm)', secondY)
  record('Otrā kaste ir virs pirmās (Y = 10 mm)', secondY !== null && Math.abs(Number(secondY) - 10) < 0.5, { firstY, secondY })

  // 5. Capture the result.
  await clickText('.workspace-tab', 'Rīki')
  await sleep(300)
  await clickExact('^(Ietilpināt|Fit view)$')
  await sleep(900)
  const shot = await client.send('Page.captureScreenshot', { format: 'png' })
  const { writeFileSync } = await import('node:fs')
  writeFileSync('C:/Users/daimo/AppData/Local/Temp/sketch-plane-box.png', Buffer.from(shot.data, 'base64'))
  log('screenshot C:/Users/daimo/AppData/Local/Temp/sketch-plane-box.png')
} catch (error) {
  log('ERROR', error && error.message ? error.message : String(error))
  record('Testa gaita', false, String(error))
} finally {
  try { if (client) await exitChild(client) } catch { /* ignore */ }
  try { if (client) await client.close() } catch { /* ignore */ }
  log('summary', JSON.stringify(results))
  process.exitCode = results.every((item) => item.ok) ? 0 : 1
}
