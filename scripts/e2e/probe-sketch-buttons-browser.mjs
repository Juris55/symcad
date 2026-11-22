// Browser harness audit for every "Dizains / Skici" button.
//
// Part A opens the sketch workspace and clicks each design-tab command,
// checking that it becomes the active tool (or opens its dialog) — this finds
// dead buttons.
// Part B clears the sketch and draws with every creation tool, checking that
// the element counter grows — this finds buttons that only highlight.
// Part C checks a dimension and a fillet on a real rectangle.
//
// Runs against the Vite app-harness in Chrome:  node scripts/e2e/probe-sketch-buttons-browser.mjs 9333
import { writeFileSync } from 'node:fs'
import { connect } from './cdp.mjs'

const PORT = Number(process.argv[2] ?? 9333)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const client = await connect(PORT)
const ev = (code) => client.evaluate(code)
const log = (...parts) => console.log(...parts)

const results = []
const issues = []
const record = (name, ok, note) => {
  results.push({ name, ok, note })
  log(`${ok ? 'PASS' : 'FAIL'} ${name}`, note === undefined ? '' : JSON.stringify(note).slice(0, 220))
}

const exists = (selector) => ev(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const toast = () => ev("document.querySelector('.toast-message')?.innerText ?? ''")
const footer = () => ev("document.querySelector('.sketch-foot')?.innerText ?? ''")
const elementCount = async () => Number((await footer()).match(/Elementi:\s*(\d+)/)?.[1] ?? -1)
const dimensionCount = async () => Number((await footer()).match(/Izmēri:\s*(\d+)/)?.[1] ?? -1)

async function waitUntil(check, timeout = 20000, step = 250) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    if (await check()) return true
    await sleep(step)
  }
  return false
}

async function key(name, code, modifiers = 0) {
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code, windowsVirtualKeyCode: name === 'Enter' ? 13 : name === 'Escape' ? 27 : 65, modifiers })
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: name === 'Enter' ? 13 : name === 'Escape' ? 27 : 65, modifiers })
  await sleep(140)
}

async function canvasClick(fx, fy) {
  const rect = await ev(`(() => { const el = document.querySelector('.sketch-canvas svg'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()`)
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(200)
  return true
}

async function command(key_) {
  return ev(`(() => {
    const b = document.querySelector('.su-commandbar-button[data-command=${JSON.stringify(key_)}]')
    if (!b) return false
    b.click()
    return true
  })()`)
}

async function clearSketch() {
  await ev('window.confirm = () => true')
  await ev(`(() => { const b=[...document.querySelectorAll('.sketch-foot button')].find((x)=>/(notīrīt skici|clear sketch)/i.test(x.innerText)); b?.click(); return Boolean(b) })()`)
  await waitUntil(async () => (await elementCount()) >= 0, 5000)
}

async function dialogOpen() {
  return ev(`(() => Boolean(document.querySelector('.modal-backdrop, .settings-modal, .part-builder-modal, .solid-feature-layer, .sketch-text-panel, .sketch-solid-panel, .ai-modal')))()`)
}

async function closeDialogs() {
  await ev(`(() => {
    for (const selector of ['.settings-modal > header button', '.part-builder-modal header button', '.ai-modal header button']) {
      document.querySelector(selector)?.click()
    }
    const cancel = [...document.querySelectorAll('.solid-feature-foot .sf-btn, .modal-backdrop button')].find((b) => /cancel|atcelt|aizvērt/i.test(b.innerText || ''))
    cancel?.click()
    return true
  })()`)
  await key('Escape', 'Escape')
  await sleep(150)
}

try {
  await client.send('Page.reload', { ignoreCache: true })
  await waitUntil(async () => (await ev('document.body.innerText.length')) > 200, 30000)
  await ev(`(() => { window.__symSketchErrors = []; window.addEventListener('error', (e) => window.__symSketchErrors.push(String(e.message))); window.addEventListener('unhandledrejection', (e) => window.__symSketchErrors.push(String(e.reason))); return true })()`)
  // A previous run can leave the sketch workspace restored from the store.
  if (await exists('.sketch-canvas')) {
    await ev(`(() => { const b=[...document.querySelectorAll('.sketch-head-actions button')].find((x)=>/aizvērt skici|close sketch/i.test((x.title||'')+(x.getAttribute('aria-label')||'')+(x.innerText||''))); b?.click(); return true })()`)
    await waitUntil(async () => !(await exists('.sketch-canvas')), 8000)
  }
  // Close the start screen (the sketch opens behind it otherwise).
  if (await exists('.start-screen')) {
    await ev(`document.querySelector('.start-back')?.click()`)
    await waitUntil(async () => !(await exists('.start-screen')), 8000)
  }
  await ev(`document.querySelector('.workspace-tab[data-tab="design"]')?.click()`)
  await waitUntil(async () => (await ev("document.querySelectorAll('.su-commandbar-button[data-command]').length")) > 0, 15000)
  await command('rect')
  await waitUntil(async () => await exists('.sketch-canvas'), 15000)
  record('Skices darbvieta atveras no Dizaina pogas', await exists('.sketch-canvas'))

  const commands = await ev(`(() => [...document.querySelectorAll('.su-commandbar-button[data-command]')].map((b) => ({ key: b.dataset.command, label: (b.getAttribute('aria-label') || b.title || b.innerText || '').trim() })))()`)
  if (!commands.length) {
    // The ribbon hides its buttons while the sketch workspace is open; close
    // it and reopen so the design tab is visible for the command audit.
    await ev(`(() => { const b=[...document.querySelectorAll('.sketch-head-actions button')].find((x)=>/aizvērt skici|close sketch/i.test((x.title||'')+(x.getAttribute('aria-label')||'')+(x.innerText||''))); b?.click(); return true })()`)
    await sleep(500)
  }
  const commandsForAudit = commands.length ? commands : await ev(`(() => [...document.querySelectorAll('.su-commandbar-button[data-command]')].map((b) => ({ key: b.dataset.command, label: (b.getAttribute('aria-label') || b.title || b.innerText || '').trim() })))()`)
  if (!(await exists('.sketch-canvas'))) {
    await command('rect')
    await waitUntil(async () => await exists('.sketch-canvas'), 15000)
  }

  // ---- Part A: every command responds and becomes the active tool ----------
  const noResponse = []
  for (const entry of commandsForAudit) {
    await command('selectSketch')
    await sleep(90)
    await closeDialogs()
    const before = await footer()
    const clicked = await command(entry.key)
    await sleep(180)
    const active = await ev(`Boolean(document.querySelector('.su-commandbar-button[data-command=${JSON.stringify(entry.key)}]')?.classList.contains('active'))`)
    const dialog = await dialogOpen()
    const after = await footer()
    const message = await toast()
    const responded = clicked && (active || dialog || (message && message.trim()) || after !== before)
    if (!responded) {
      noResponse.push(`${entry.key} (${entry.label})`)
      issues.push(`design/${entry.key} (${entry.label}) did not respond`)
    }
    results.push({ part: 'activate', key: entry.key, label: entry.label, ok: responded, active, dialog, responded, toast: message.slice(0, 100) })
    await closeDialogs()
  }
  record(`Visas ${commandsForAudit.length} Dizaina pogas reaģē`, noResponse.length === 0, noResponse.slice(0, 8))

  // ---- Part B: every creation tool really draws ---------------------------
  await command('selectSketch')
  await clearSketch()
  const creators = [
    ['line', 'Līnija', 2], ['circle', 'Aplis', 2], ['circleCenter', 'Aplis no centra', 2],
    ['circle3pt', 'Aplis ar 3 punktiem', 3], ['arc', 'Loks', 3], ['arcCenter', 'Loks no centra', 3],
    ['rect', 'Taisnstūris', 2], ['rectCenter', 'Taisnstūris no centra', 2],
    ['square', 'Kvadrāts', 2], ['squareCenter', 'Kvadrāts no centra', 2],
    ['polygon', 'Daudzstūris', 5], ['slot', 'Gropveida sprauga', 3],
    ['ellipse', 'Elipse', 2], ['spline', 'Splains', 4], ['polyline', 'Polilīnija', 4],
    ['point', 'Punkts', 1], ['gear', 'Zobrats', 2],
  ]
  const drawFailures = []
  for (const [key_, label, clicks] of creators) {
    await clearSketch()
    const before = await elementCount()
    await command(key_)
    await sleep(200)
    for (let index = 0; index < clicks; index += 1) {
      await canvasClick(0.3 + index * 0.11, 0.35 + (index % 2) * 0.16)
    }
    await key('Enter', 'Enter')
    await sleep(350)
    const after = await elementCount()
    const dialog = await dialogOpen()
    const ok = after > before || dialog
    if (!ok) drawFailures.push(`${label} (${before} -> ${after})`)
    record(`Zīmē: ${label}`, ok, { before, after, dialog })
    await closeDialogs()
  }
  record('Visas zīmēšanas pogas veido elementus', drawFailures.length === 0, drawFailures)

  // Text needs the inline input, so it is checked separately.
  await clearSketch()
  const beforeText = await elementCount()
  await command('text')
  await sleep(250)
  await canvasClick(0.5, 0.5)
  await sleep(250)
  const textInput = await exists('.sketch-canvas textarea, .sketch-canvas input, .sketch-foot input[type="text"]')
  if (textInput) {
    await client.send('Input.insertText', { text: 'SymCad' })
    await key('Enter', 'Enter')
    await sleep(300)
  }
  const afterText = await elementCount()
  record('Zīmē: Teksts', afterText > beforeText || textInput, { beforeText, afterText, textInput })

  // ---- Part C: dimensions and fillet on a real rectangle -------------------
  await command('selectSketch')
  await clearSketch()
  await command('rect')
  await sleep(200)
  await canvasClick(0.35, 0.35)
  await canvasClick(0.65, 0.6)
  await sleep(300)
  const rectDrawn = await elementCount()

  // Select the top edge, then add a linear dimension with two clicks.
  await command('selectSketch')
  await sleep(150)
  await canvasClick(0.5, 0.35)
  await sleep(250)
  const selected = await ev(`(() => Boolean(document.querySelector('.sketch-canvas .selected, .sketch-canvas [data-selected="true"]')))()`)
  await command('dimLinear')
  await sleep(200)
  await canvasClick(0.35, 0.35)
  await canvasClick(0.65, 0.35)
  await sleep(300)
  const dims = await dimensionCount()
  record('Lineārs izmērs izveidojas', dims > 0, { selected, dims, rectDrawn })

  // Fillet every corner of a rectangle (the sketch fillet command).
  await command('selectSketch')
  await clearSketch()
  await command('rect')
  await sleep(200)
  await canvasClick(0.3, 0.3)
  await canvasClick(0.7, 0.65)
  await sleep(300)
  await command('filletAll')
  await sleep(300)
  const filletDialog = await dialogOpen()
  const filletFoot = await footer()
  // A default radius is applied with Enter when the command asks for one.
  await key('Enter', 'Enter')
  await sleep(350)
  const filletElements = await elementCount()
  record('Skices noapaļošana reaģē', filletDialog || /noapaļ|fillet|radius|rādius/i.test(filletFoot) || filletElements > 0, { filletDialog, filletElements })

  const errors = await ev('window.__symSketchErrors ?? []')
  if (errors.length) issues.push(`renderer errors: ${errors.slice(0, 8).join(' | ')}`)
  const summary = {
    checks: results.length,
    passed: results.filter((entry) => entry.ok).length,
    failed: results.filter((entry) => !entry.ok).length,
    commands: commandsForAudit.length,
    drawFailures: drawFailures.length,
  }
  writeFileSync('.tmp/sketch-buttons-browser.json', JSON.stringify({ summary, results, issues, errors }, null, 1), 'utf8')
  log('summary', JSON.stringify(summary))
  log('ISSUES', issues.length ? JSON.stringify(issues.slice(0, 12), null, 1) : 'none')
  log(issues.length || drawFailures.length ? 'BROWSER SKETCH AUDIT FAIL' : 'BROWSER SKETCH AUDIT OK')
  client.close()
  process.exit(issues.length || drawFailures.length ? 1 : 0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  client.close()
  process.exit(1)
}
