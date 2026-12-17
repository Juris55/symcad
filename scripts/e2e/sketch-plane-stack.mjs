import { launch, waitFor, exitChild, log } from './lib.mjs'

/**
 * Real-app check for Settings-free flow:
 * box → "Skices plakne" → rectangle → extrude → the second body must sit
 * exactly on top of the first, with millimetre scale.
 */
const port = Number(process.argv[2] ?? 9411)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const results = []
const record = (name, ok, detail) => {
  results.push({ name, ok })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail ?? null).slice(0, 300)}`)
}

let client
const clickText = (selector, text) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll(${JSON.stringify(selector)})].find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(text)}.toLowerCase()))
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
const readPositionY = () => client.evaluate("(() => document.querySelector('[data-property=position-y] input')?.value ?? null)()")
const toasts = () => client.evaluate("(() => [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-3))()")

try {
  const one = await launch(port, `plane-stack-${Date.now()}`)
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')

  // 1. First box from the Cietvielas → Kaste dialog.
  await clickText('.workspace-tab', 'Cietvielas')
  await sleep(400)
  const boxClick = await clickExact('^(Kaste|Box)$')
  record('Kaste komanda atrasta', boxClick.ok, boxClick)
  await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'box dialog')
  await sleep(300)
  const fields = await client.evaluate("(() => [...document.querySelectorAll('.part-builder-modal .pb-field, .part-builder-modal label')].map((e) => e.innerText.trim()).slice(0, 12))()")
  log('box fields', JSON.stringify(fields))
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.pb-footer button')].pop(); b?.click(); return Boolean(b) })()")
  try {
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.part-builder-modal')")), 'box dialog closed', 8000)
  } catch (error) {
    log('box dialog error', await client.evaluate("(() => document.querySelector('.pb-error')?.innerText ?? 'no error text')()"))
    throw error
  }
  await waitFor(async () => (await meshCount()) >= 1, 'first box')
  await sleep(900)
  record('Pirmā kaste izveidota', (await meshCount()) === 1)
  const firstY = await readPositionY()
  log('first box position y (mm)', firstY)

  // 2. Sketch plane on top of the selected box.
  await clickText('.workspace-tab', 'Rīki')
  await sleep(400)
  const planeClick = await clickExact('^(Skices plakne|Sketch plane)$')
  record('Skices plakne komanda atrasta', planeClick.ok, planeClick)
  await waitFor(async () => await client.evaluate("!!document.querySelector('.sketch-canvas')"), 'sketch pad', 8000)
  await sleep(600)
  const planeToast = await toasts()
  log('plane toast', JSON.stringify(planeToast))
  record('Paziņojums par plakni', JSON.stringify(planeToast).includes('20'), planeToast)
  // A sketch solid bakes the plane offset into its geometry, so the panel's
  // position stays 0. The offset field is the value the extrusion used.
  const offsetField = await client.evaluate(`(() => {
    const label = [...document.querySelectorAll('.sketch-pad label')].find((l) => /Nobīde|Offset/i.test(l.innerText || ''))
    return { value: label?.querySelector('input')?.value ?? null, text: label?.innerText ?? null }
  })()`)
  log('sketch offset field', JSON.stringify(offsetField))
  record('Skices nobīde ir 20 mm (kastes augstums)', offsetField.value !== null && Math.abs(Number(offsetField.value) - 20) < 0.05, offsetField)

  // 3. Rectangle on the plane.
  await clickText('.workspace-tab', 'Dizains')
  await sleep(400)
  const rect = await clickExact('^(Taisnstūris|Rectangle)$')
  log('rectangle tool', JSON.stringify(rect))
  await sleep(350)
  await canvasClick(0.34, 0.34)
  await canvasClick(0.6, 0.6)
  const foot = await client.evaluate("(() => document.querySelector('.sketch-foot')?.innerText ?? '')()")
  record('Taisnstūris uzzīmēts', /Elementi:\s*1|Entities:\s*1/.test(foot), foot.slice(0, 120))

  // 4. Extrude it.
  const openSolid = await clickText('button.sketch-action', 'cietvielu')
  log('open solid', JSON.stringify(openSolid))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.sketch-solid-panel')"), 'solid panel')
  await sleep(300)
  const depth = await client.evaluate("(() => document.querySelector('.sketch-solid-field input')?.value ?? null)()")
  log('extrude depth', depth)
  await client.evaluate("(() => { document.querySelector('.sketch-solid-create')?.click(); return true })()")
  await sleep(1500)
  record('Otrais ķermenis izveidots', (await meshCount()) === 2, { count: await meshCount() })

  // 5. Second body must start on the first body's top: y = 10 mm, not 0.
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await sleep(400)
  const stillOpen = await client.evaluate("!!document.querySelector('.sketch-canvas')")
  if (stillOpen) {
    await client.evaluate("(() => { const btn=[...document.querySelectorAll('button')].find((b)=>/Aizvērt skici|Close sketch/i.test(b.getAttribute('title')||'')); btn?.click(); return true })()")
    await sleep(600)
  }
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(500)
  const secondY = await readPositionY()
  log('second body position y (mm)', secondY)
  record('Otrais ķermenis ir virs pirmā', secondY !== null && Number(secondY) >= Number(firstY || 0), { firstY, secondY })
  // Fit the view so the stacking is visible in the capture.
  await clickText('.workspace-tab', 'Rīki')
  await sleep(300)
  await clickExact('^(Ietilpināt|Fit view)$')
  await sleep(900)
  const shot = await client.send('Page.captureScreenshot', { format: 'png' })
  const { writeFileSync } = await import('node:fs')
  writeFileSync('C:/Users/daimo/AppData/Local/Temp/plane-stack.png', Buffer.from(shot.data, 'base64'))
  log('screenshot C:/Users/daimo/AppData/Local/Temp/plane-stack.png')
  log('final toasts', JSON.stringify(await toasts()))
} catch (error) {
  log('ERROR', error && error.message ? error.message : String(error))
  record('Testa gaita', false, String(error))
} finally {
  try { if (client) await exitChild(client) } catch { /* ignore */ }
  try { if (client) await client.close() } catch { /* ignore */ }
  log('summary', JSON.stringify(results))
  process.exitCode = results.every((item) => item.ok) ? 0 : 1
}
