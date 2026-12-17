// Browser check for sheet metal tools (Vent, Tab and Slot) and BOM equations,
// plus translations in all eight languages.
// Run: node scripts/e2e/sheet-bom-check.mjs
import { setTimeout as sleep } from 'node:timers/promises'
import { startHarness } from './harness.mjs'
import { log } from './lib.mjs'

const NOISE = /WebGL|ResizeObserver|GPU stall|Electron Security|favicon|Failed to load resource|--localstorage-file/i
const failures = []
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 400))
  if (!ok) failures.push(label)
}
const waitFor = async (test, label, timeoutMs = 30000) => {
  const deadline = Date.now() + timeoutMs
  let last
  while (Date.now() < deadline) {
    try { last = await test(); if (last) return last } catch (error) { last = String(error?.message ?? error) }
    await sleep(250)
  }
  throw new Error(`timeout: ${label} (last=${JSON.stringify(last)})`)
}
const near = (a, b, tolerance = 0.08) => Math.abs(a - b) <= tolerance

const LABELS = {
  lv: { sheetVent: 'Ventilācijas spraugas', sheetTabSlot: 'Mēlīte un sprauga', bomEquations: 'Vienādojumi' },
  en: { sheetVent: 'Vent', sheetTabSlot: 'Tab and Slot', bomEquations: 'Equations' },
  ru: { sheetVent: 'Вентиляция', sheetTabSlot: 'Язычок и паз', bomEquations: 'Уравнения' },
  de: { sheetVent: 'Lüftung', sheetTabSlot: 'Zunge und Schlitz', bomEquations: 'Gleichungen' },
  uk: { sheetVent: 'Вентиляція', sheetTabSlot: 'Язичок і паз', bomEquations: 'Рівняння' },
  lt: { sheetVent: 'Ventiliacija', sheetTabSlot: 'Liežuvėlis ir plyšys', bomEquations: 'Lygtys' },
  et: { sheetVent: 'Ventilatsioon', sheetTabSlot: 'Keeleke ja soon', bomEquations: 'Võrrandid' },
  kk: { sheetVent: 'Желдету', sheetTabSlot: 'Тілше және ойық', bomEquations: 'Теңдеулер' },
}

let harness
try {
  harness = await startHarness({ prefix: 'symcad-sheet-bom' })
  const { client } = harness

  const setLanguage = async (language) => {
    await client.evaluate(`(() => {
      try {
        const raw = localStorage.getItem('symcad-settings')
        const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 }
        parsed.state = { ...(parsed.state || {}), language: ${JSON.stringify(language)} }
        localStorage.setItem('symcad-settings', JSON.stringify(parsed))
      } catch { /* ignore */ }
      localStorage.setItem('symcad-language', ${JSON.stringify(language)})
      return true
    })()`)
    await client.evaluate('location.reload()')
    await sleep(800)
    await waitFor(async () => await client.evaluate("typeof window.symcadDebugOpen === 'function' && (Boolean(document.querySelector('.start-card.primary')) || Boolean(document.querySelector('.workspace-tab[data-tab=\"sheet\"]')))"), `app ready ${language}`, 45000)
    await client.evaluate("(() => { document.querySelector('.start-card.primary')?.click(); return true })()")
    await waitFor(async () => await client.evaluate("typeof window.symcadDebugOpen === 'function' && Boolean(document.querySelector('.workspace-tab[data-tab=\"sheet\"]'))"), 'workspace', 30000)
    await sleep(300)
  }

  const openDemo = async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await client.evaluate("(() => { window.symcadDebugOpen('demo/Kastite_ar_vacinu.symcad'); return true })()")
      const deadline = Date.now() + 12000
      while (Date.now() < deadline) {
        if ((await client.evaluate("document.querySelectorAll('.tree-mesh[data-mesh-id]').length")) >= 2) {
          await sleep(600)
          return
        }
        await sleep(300)
      }
    }
    throw new Error('timeout: demo bodies')
  }

  const tab = async (key) => {
    await client.evaluate(`(() => { document.querySelector('.workspace-tab[data-tab="${key}"]')?.click(); return true })()`)
    await sleep(350)
  }

  const clickCommand = async (key) => {
    const ok = await client.evaluate(`(() => { const b = document.querySelector('[data-command="${key}"]'); if (!b) return false; b.click(); return true })()`)
    if (!ok) throw new Error(`ribbon command not found: ${key}`)
    await sleep(300)
  }

  const selectMesh = async (id) => {
    await client.evaluate(`(() => { document.querySelector('.tree-mesh[data-mesh-id="${id}"] .tree-mesh-name')?.click(); return true })()`)
    await sleep(250)
  }

  const debugMeshes = async () => client.evaluate(`(() => {
    const state = window.symcadDebugState()
    return state.filter((entry) => entry && typeof entry === 'object' && 'id' in entry).map((mesh) => ({
      id: mesh.id, name: mesh.name, size: mesh.size, min: mesh.min, triangles: mesh.triangles, vertices: mesh.vertices,
    }))
  })()`)
  const meshState = async (id) => (await debugMeshes()).find((mesh) => mesh.id === id)

  const setInput = async (selector, value) => {
    const ok = await client.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)})
      if (!el) return false
      const proto = el instanceof HTMLTextAreaElement ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
      setter.call(el, ${JSON.stringify(value)})
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    if (!ok) throw new Error(`input not found: ${selector}`)
    await sleep(200)
  }
  const setSelect = async (selector, value) => {
    const ok = await client.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)})
      if (!el) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(el, ${JSON.stringify(value)})
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    if (!ok) throw new Error(`select not found: ${selector}`)
    await sleep(200)
  }

  await setLanguage('lv')
  await client.evaluate(`(() => {
    window.__sheetErrors = []
    const push = (value) => window.__sheetErrors.push(String(value).replace(/\\s+/g, ' ').slice(0, 300))
    const original = console.error
    console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => push(event.message))
    window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
    return true
  })()`)

  await openDemo()
  await tab('sheet')
  const titles = await client.evaluate(`(() => ({
    sheetVent: document.querySelector('[data-command="sheetVent"]')?.getAttribute('title') || '',
    sheetTabSlot: document.querySelector('[data-command="sheetTabSlot"]')?.getAttribute('title') || '',
  }))()`)
  check(titles.sheetVent === LABELS.lv.sheetVent && titles.sheetTabSlot === LABELS.lv.sheetTabSlot, 'Sheet tab shows Vent and Tab and Slot in Latvian', titles)

  const bodies = await debugMeshes()
  check(bodies.length >= 2, 'Demo has two bodies for Tab and Slot', bodies.map((body) => ({ name: body.name, triangles: body.triangles })))
  const firstId = bodies[0].id
  const secondId = bodies[1].id

  // ── Vent ──────────────────────────────────────────────────────────────────
  await selectMesh(firstId)
  const beforeVent = await meshState(firstId)
  await clickCommand('sheetVent')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-sheet-dialog=\"vent\"]'))"), 'vent dialog')
  const ventTitle = await client.evaluate("document.querySelector('[data-sheet-dialog=\"vent\"] header strong')?.textContent || ''")
  check(ventTitle === LABELS.lv.sheetVent, 'Vent dialog title in Latvian', ventTitle)
  await client.evaluate("(() => { document.querySelector('[data-sheet-dialog=\"vent\"] [data-sheet-axis=\"y\"]')?.click(); document.querySelector('[data-sheet-dialog=\"vent\"] [data-sheet-side=\"positive\"]')?.click(); return true })()")
  await setInput('[data-sheet-dialog="vent"] [data-sheet-field="slats"]', '4')
  await setInput('[data-sheet-dialog="vent"] [data-sheet-field="length"]', String(Math.round(beforeVent.size[0] * 0.6 * 100) / 100))
  await setInput('[data-sheet-dialog="vent"] [data-sheet-field="width"]', String(Math.round(beforeVent.size[2] * 0.6 * 100) / 100))
  await setInput('[data-sheet-dialog="vent"] [data-sheet-field="slotWidth"]', String(Math.round(beforeVent.size[2] * 0.6 * 0.2 * 100) / 100))
  await client.evaluate("(() => { document.querySelector('[data-sheet-dialog=\"vent\"] [data-sheet-apply]')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('[data-sheet-dialog]'))")), 'vent applied', 90000)
  const afterVent = await meshState(firstId)
  check(afterVent.triangles > beforeVent.triangles, 'Vent cuts slots into the face', { before: beforeVent.triangles, after: afterVent.triangles })
  check(near(afterVent.size[1], beforeVent.size[1], 0.1) && near(afterVent.size[0], beforeVent.size[0], 0.1), 'Vent keeps the outer size of the body', { before: beforeVent.size, after: afterVent.size })

  // ── Tab and Slot ──────────────────────────────────────────────────────────
  await selectMesh(firstId)
  const beforeTabs = await meshState(firstId)
  const beforeSlots = await meshState(secondId)
  await clickCommand('sheetTabSlot')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-sheet-dialog=\"tabSlot\"]'))"), 'tab and slot dialog')
  const tabsTitle = await client.evaluate("document.querySelector('[data-sheet-dialog=\"tabSlot\"] header strong')?.textContent || ''")
  check(tabsTitle === LABELS.lv.sheetTabSlot, 'Tab and Slot dialog title in Latvian', tabsTitle)
  await setSelect('[data-sheet-dialog="tabSlot"] [data-sheet-field="target"]', secondId)
  await client.evaluate("(() => { document.querySelector('[data-sheet-dialog=\"tabSlot\"] [data-sheet-axis=\"y\"]')?.click(); document.querySelector('[data-sheet-dialog=\"tabSlot\"] [data-sheet-side=\"positive\"]')?.click(); return true })()")
  await setInput('[data-sheet-dialog="tabSlot"] [data-sheet-field="count"]', '3')
  await setInput('[data-sheet-dialog="tabSlot"] [data-sheet-field="tabWidth"]', String(Math.round(beforeTabs.size[2] * 0.15 * 100) / 100))
  await setInput('[data-sheet-dialog="tabSlot"] [data-sheet-field="tabLength"]', '2')
  await setInput('[data-sheet-dialog="tabSlot"] [data-sheet-field="clearance"]', '0.05')
  await client.evaluate("(() => { document.querySelector('[data-sheet-dialog=\"tabSlot\"] [data-sheet-apply]')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('[data-sheet-dialog]'))")), 'tab and slot applied', 90000)
  const afterTabs = await meshState(firstId)
  const afterSlots = await meshState(secondId)
  check(afterTabs.triangles > beforeTabs.triangles && near(afterTabs.min[1] + afterTabs.size[1], beforeTabs.min[1] + beforeTabs.size[1] + 2, 0.15), 'Tab and Slot adds tabs on the selected body', { before: { triangles: beforeTabs.triangles, top: beforeTabs.min[1] + beforeTabs.size[1] }, after: { triangles: afterTabs.triangles, top: afterTabs.min[1] + afterTabs.size[1] } })
  check(afterSlots.triangles !== beforeSlots.triangles, 'Tab and Slot cuts matching slots into the other body', { before: beforeSlots.triangles, after: afterSlots.triangles })

  // ── BOM equations (Latvian) ───────────────────────────────────────────────
  await tab('tools')
  await clickCommand('manufacturing')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[role=\"dialog\"] [data-tab-key=\"bom\"]'))"), 'manufacturing dialog', 45000)
  await client.evaluate("(() => { document.querySelector('[data-tab-key=\"bom\"]')?.click(); return true })()")
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-bom-equations]'))"), 'bom tab')
  const bomTitle = await client.evaluate("document.querySelector('[data-bom-equations-title]')?.textContent || ''")
  check(bomTitle === LABELS.lv.bomEquations, 'BOM equations heading in Latvian', bomTitle)
  await setInput('[data-bom-equations]', 'Qty2 = Qty * 2\nCost = Qty2 * Mass')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-bom-computed]'))"), 'computed columns')
  const bomState = await client.evaluate(`(() => {
    const computed = document.querySelector('[data-bom-computed]')?.textContent || ''
    const heads = [...document.querySelectorAll('[role="dialog"] table thead th')].map((th) => th.textContent || '')
    return { computed, heads, hasError: Boolean(document.querySelector('[data-bom-equation-error]')) }
  })()`)
  check(bomState.computed.includes('Qty2: 2, 2') && !bomState.hasError, 'BOM equation Qty2 = Qty * 2 computes for each line', bomState.computed)
  check(bomState.heads.includes('Qty2') && bomState.heads.includes('Cost'), 'BOM table shows equation columns', bomState.heads)
  await setInput('[data-bom-equations]', 'Bad = Qty * Nope')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-bom-equation-error]'))"), 'equation error')
  const errorText = await client.evaluate("document.querySelector('[data-bom-equation-error]')?.textContent || ''")
  check(errorText.includes('Nope'), 'BOM shows an error for an unknown variable', errorText)
  await setInput('[data-bom-equations]', 'Qty2 = Qty * 2')
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('[data-bom-equation-error]'))")), 'error cleared')
  await client.evaluate("(() => { document.querySelector('[role=\"dialog\"] header button')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('[data-bom-equations]'))")), 'manufacturing closed')

  // ── All eight languages: sheet commands, dialogs and BOM heading ──────────
  for (const [language, expected] of Object.entries(LABELS)) {
    await setLanguage(language)
    await openDemo()
    await tab('sheet')
    const seen = await client.evaluate(`(() => ({
      sheetVent: document.querySelector('[data-command="sheetVent"]')?.getAttribute('title') || '',
      sheetTabSlot: document.querySelector('[data-command="sheetTabSlot"]')?.getAttribute('title') || '',
    }))()`)
    check(seen.sheetVent === expected.sheetVent && seen.sheetTabSlot === expected.sheetTabSlot, `Sheet commands in ${language}`, seen)
    const firstRow = await client.evaluate("document.querySelector('.tree-mesh[data-mesh-id]')?.getAttribute('data-mesh-id') || ''")
    await selectMesh(firstRow)
    let dialogsOk = true
    const details = {}
    for (const kind of ['vent', 'tabSlot']) {
      await clickCommand(kind === 'vent' ? 'sheetVent' : 'sheetTabSlot')
      await waitFor(async () => await client.evaluate(`Boolean(document.querySelector('[data-sheet-dialog="${kind}"]'))`), `dialog ${kind} ${language}`)
      const title = await client.evaluate(`document.querySelector('[data-sheet-dialog="${kind}"] header strong')?.textContent || ''`)
      const raw = await client.evaluate(`(() => { const text = document.querySelector('[data-sheet-dialog="${kind}"]')?.innerText || ''; return (text.match(/\\b(sht|srf)_[a-z_]+/g) || []).slice(0, 5) })()`)
      const want = kind === 'vent' ? expected.sheetVent : expected.sheetTabSlot
      if (title !== want || raw.length) { dialogsOk = false; details[kind] = { title, want, raw } }
      await client.evaluate(`(() => { document.querySelector('[data-sheet-dialog="${kind}"] header button')?.click(); return true })()`)
      await waitFor(async () => !(await client.evaluate(`Boolean(document.querySelector('[data-sheet-dialog="${kind}"]'))`)), `close ${kind}`)
    }
    check(dialogsOk, `Sheet dialogs in ${language}`, dialogsOk ? '2 titles' : details)
    await tab('tools')
    await clickCommand('manufacturing')
    await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[role=\"dialog\"] [data-tab-key=\"bom\"]'))"), `manufacturing dialog ${language}`, 45000)
    await client.evaluate("(() => { document.querySelector('[data-tab-key=\"bom\"]')?.click(); return true })()")
    await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-bom-equations]'))"), `bom tab ${language}`)
    const bomHeading = await client.evaluate("document.querySelector('[data-bom-equations-title]')?.textContent || ''")
    const bomRaw = await client.evaluate(`(() => { const text = document.querySelector('[data-bom-equations]')?.parentElement?.innerText || ''; return (text.match(/\\bman_bom_[a-z_]+/g) || []).slice(0, 5) })()`)
    check(bomHeading === expected.bomEquations && bomRaw.length === 0, `BOM equations heading in ${language}`, { bomHeading, raw: bomRaw })
    await client.evaluate("(() => { document.querySelector('[role=\"dialog\"] header button')?.click(); return true })()")
    await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('[data-bom-equations]'))")), `manufacturing closed ${language}`)
  }

  const errors = (await client.evaluate('(window.__sheetErrors || []).slice()')).filter((message) => !NOISE.test(message))
  check(errors.length === 0, 'No browser errors during the run', errors.slice(0, 5))
  log(`\n${failures.length === 0 ? 'ALL CHECKS PASSED' : `FAILED: ${failures.join(' | ')}`}`)
  harness.close()
  process.exit(failures.length ? 1 : 0)
} catch (error) {
  log('ERROR', error?.stack || String(error))
  try { harness?.close() } catch { /* ignore */ }
  process.exit(1)
}
