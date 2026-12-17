// Browser check for wood colouring: one colour for all wooden parts, or a
// colour per wooden part, on the Design page and in the furniture project.
// Run: node scripts/e2e/wood-colors-check.mjs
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

const TITLES = {
  lv: 'Koku krāsas', en: 'Wood colors', ru: 'Цвета дерева', de: 'Holzfarben',
  uk: 'Кольори деревини', lt: 'Medienos spalvos', et: 'Puidu värvid', kk: 'Ағаш түстері',
}

let harness
try {
  harness = await startHarness({ prefix: 'symcad-wood-colors' })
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
    await sleep(600)
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, `reload ${language}`)
    await sleep(500)
    await client.evaluate("(() => { document.querySelector('.start-card.primary')?.click(); return true })()")
    await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.start-screen'))")), 'workspace')
    await sleep(300)
  }

  const openProjectTab = async () => {
    await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\"tools\"]')?.click(); return true })()")
    await sleep(300)
    await client.evaluate("(() => { document.querySelector('[data-command=\"manufacturingProject\"]')?.click(); return true })()")
    await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[role=\"dialog\"]'))"), 'manufacturing dialog')
    await sleep(500)
    await client.evaluate("(() => { document.querySelector('[role=\"dialog\"] nav button[data-tab-key=\"project\"]')?.click(); return true })()")
    await sleep(400)
  }

  const closeDialog = async () => {
    await client.evaluate("(() => { const h=document.querySelector('[role=\"dialog\"] header button'); h?.click(); return true })()")
    await sleep(300)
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
    await sleep(300)
  }

  const setColorInput = async (selector, value) => {
    const ok = await client.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)})
      if (!el) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(el, ${JSON.stringify(value)})
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    if (!ok) throw new Error(`input not found: ${selector}`)
    await sleep(300)
  }

  await setLanguage('lv')
  await client.evaluate(`(() => {
    window.__woodErrors = []
    const push = (value) => window.__woodErrors.push(String(value).replace(/\\s+/g, ' ').slice(0, 300))
    const original = console.error
    console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => push(event.message))
    window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
    return true
  })()`)

  // ── 1. Furniture project: one colour for all wooden parts, then per part ──
  await openProjectTab()
  const card = await client.evaluate(`(() => {
    const host = document.querySelector('[data-wood-colors]')
    return { host: Boolean(host), title: host?.querySelector('p')?.textContent || '', mode: document.querySelector('[data-wood-color-mode]')?.value || '' }
  })()`)
  check(card.host && card.title === TITLES.lv, 'Furniture project shows the wood colour card in Latvian', card)
  check(card.mode === 'material', 'Default wood colour mode is the material finish', card.mode)

  await setSelect('[data-wood-color-mode]', 'single')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-wood-swatch]'))"), 'single swatches')
  await client.evaluate("(() => { document.querySelector('[data-wood-swatch=\"#7a5230\"]')?.click(); return true })()")
  await sleep(300)
  const singleValue = await client.evaluate("document.querySelector('[data-wood-color-all]')?.value || ''")
  check(singleValue === '#7a5230', 'One colour is applied to all wooden parts at once', singleValue)

  await client.evaluate("(() => { document.querySelector('[data-project-create]')?.click(); return true })()")
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-furniture-inspect] canvas'))"), 'furniture 3D review')
  await sleep(800)

  await setSelect('[data-wood-color-mode]', 'perPart')
  await waitFor(async () => await client.evaluate("document.querySelectorAll('[data-wood-part-row]').length > 0"), 'per-part rows')
  const partRows = await client.evaluate("document.querySelectorAll('[data-wood-part-row]').length")
  const firstCode = await client.evaluate("document.querySelector('[data-wood-part-row]')?.getAttribute('data-wood-part-row') || ''")
  check(partRows >= 4 && Boolean(firstCode), 'Per-part mode lists the wooden parts', { partRows, firstCode })
  await client.evaluate(`(() => { document.querySelector('[data-wood-part-swatch="${firstCode}:#e6dfd3"]')?.click(); return true })()`)
  await sleep(300)
  const partValue = await client.evaluate(`document.querySelector('[data-wood-part-color="${firstCode}"]')?.value || ''`)
  check(partValue === '#e6dfd3', 'Each wooden part takes its own chosen colour', { firstCode, partValue })
  // A second part keeps a different chosen colour.
  const secondCode = await client.evaluate("document.querySelectorAll('[data-wood-part-row]')[1]?.getAttribute('data-wood-part-row') || ''")
  await client.evaluate(`(() => { document.querySelector('[data-wood-part-swatch="${secondCode}:#c99a5b"]')?.click(); return true })()`)
  await sleep(300)
  const secondValue = await client.evaluate(`document.querySelector('[data-wood-part-color="${secondCode}"]')?.value || ''`)
  check(secondValue === '#c99a5b' && secondValue !== partValue, 'Two wooden parts can have two different colours', { secondCode, secondValue })

  const rawKeys = await client.evaluate(`(() => {
    const host = document.querySelector('[role="dialog"]')
    const text = host ? host.innerText : ''
    return (text.match(/\\bwood_[a-z_]+/g) || []).slice(0, 5)
  })()`)
  check(rawKeys.length === 0, 'No raw wood translation keys in the dialog', rawKeys)
  await closeDialog()

  // ── 2. Design page: wooden bodies from a sketch-built demo ────────────────
  await client.evaluate("(() => { window.symcadDebugOpen('demo/Kastite_ar_vacinu.symcad'); return true })()")
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh[data-mesh-id]').length")) >= 2, 'demo bodies')
  await sleep(800)
  const meshIds = await client.evaluate("[...document.querySelectorAll('.tree-mesh[data-mesh-id]')].map((row) => row.getAttribute('data-mesh-id'))")
  for (const id of meshIds.slice(0, 2)) {
    await client.evaluate(`(() => { document.querySelector('.tree-mesh[data-mesh-id="${id}"] .tree-mesh-name')?.click(); return true })()`)
    await sleep(300)
    await setSelect('.material-select', 'wood')
  }
  await waitFor(async () => await client.evaluate("document.querySelectorAll('[data-wood-body-row]').length >= 2"), 'design wood bodies')
  const designTitle = await client.evaluate("document.querySelector('[data-design-wood-colors] .property-heading')?.textContent || ''")
  check(designTitle.includes(TITLES.lv), 'Design page shows the wood colour panel for wooden bodies', designTitle)

  await client.evaluate("(() => { document.querySelector('[data-wood-body-all-swatch=\"#3f3f46\"]')?.click(); return true })()")
  await sleep(400)
  const allValues = await client.evaluate("[...document.querySelectorAll('[data-wood-body-color]')].map((input) => input.value)")
  check(allValues.length >= 2 && allValues.every((value) => value === '#3f3f46'), 'Design page paints every wooden body with one colour', allValues)

  const firstBody = await client.evaluate("document.querySelector('[data-wood-body-row]')?.getAttribute('data-wood-body-row') || ''")
  await setColorInput(`[data-wood-body-color="${firstBody}"]`, '#e6dfd3')
  await sleep(400)
  const perBody = await client.evaluate("[...document.querySelectorAll('[data-wood-body-color]')].map((input) => input.value)")
  check(perBody.includes('#e6dfd3') && perBody.includes('#3f3f46'), 'Design page gives one wooden body its own colour', perBody)

  // ── 3. Every one of the eight languages shows the translated card ─────────
  for (const [language, title] of Object.entries(TITLES)) {
    await setLanguage(language)
    await openProjectTab()
    const text = await client.evaluate("document.querySelector('[data-wood-colors] p')?.textContent || ''")
    check(text === title, `Wood colour card in ${language}`, text)
    await closeDialog()
  }

  const errors = (await client.evaluate('(window.__woodErrors || []).slice()')).filter((message) => !NOISE.test(message))
  check(errors.length === 0, 'No browser errors during the run', errors.slice(0, 5))
  log(`\n${failures.length === 0 ? 'ALL CHECKS PASSED' : `FAILED: ${failures.join(' | ')}`}`)
  harness.close()
  process.exit(failures.length ? 1 : 0)
} catch (error) {
  log('ERROR', error?.stack || String(error))
  try { harness?.close() } catch { /* ignore */ }
  process.exit(1)
}
