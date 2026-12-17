// Browser check for the sketch-built universal handle demo, the sketch cut
// operations and the universal handle kitchen in all eight languages.
// Run: node scripts/e2e/handle-from-sketches-check.mjs
import { setTimeout as sleep } from 'node:timers/promises'
import { startHarness } from './harness.mjs'
import { log } from './lib.mjs'

const LANGUAGES = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk']
const EXTRUDE_CUT = {
  lv: 'Izspiest ar izgriešanu', en: 'Extrude cut', ru: 'Вырез выдавливанием', de: 'Ausschnitt extrudieren',
  uk: 'Витиснути з вирізом', lt: 'Išspausti su išpjova', et: 'Väljalõike välja venitamine', kk: 'Созу арқылы кесу',
}
const CUT_NOTE = {
  lv: 'Noņem materiālu', en: 'Removes material', ru: 'Удаляет материал', de: 'Entfernt Material',
  uk: 'Видаляє матеріал', lt: 'Pašalina medžiagą', et: 'Eemaldab materjali', kk: 'Таңдалған денеден материалды алып тастайды',
}
const KIT_LABEL = {
  lv: 'Universālais rokturis ar uzgriezni un serdi', en: 'Universal handle with nut and mandrel',
  ru: 'Универсальная ручка с гайкой и оправкой', de: 'Universalgriff mit Mutter und Dorn',
  uk: 'Універсальна ручка з гайкою та оправкою', lt: 'Universali rankena su veržle ir įtvaru',
  et: 'Universaalne käepide mutri ja südamikuga', kk: 'Әмбебап тұтқа, сомын және өзекпен',
}
const PART_CHIPS = {
  lv: ['Universālais rokturis', 'Uzgrieznis', 'Ass'], en: ['Universal handle', 'Nut', 'Shaft'],
  ru: ['Универсальная ручка', 'Гайка', 'Вал'], de: ['Universalgriff', 'Mutter', 'Welle'],
  uk: ['Універсальна ручка', 'Гайка', 'Вал'], lt: ['Universali rankena', 'Veržlė', 'Velenas'],
  et: ['Universaalne käepide', 'Mutter', 'Võll'], kk: ['Әмбебап тұтқа', 'Сомын', 'Білік'],
}
const PART_BUILDER_LABEL = {
  lv: 'Universālais rokturis', en: 'Universal handle', ru: 'Универсальная ручка', de: 'Universalgriff',
  uk: 'Універсальна ручка', lt: 'Universali rankena', et: 'Universaalne käepide', kk: 'Әмбебап тұтқа',
}
const PARAM_SAMPLES = {
  gripLength: {
    lv: 'Roktura garums', en: 'Grip length', ru: 'Длина рукояти', de: 'Grifflänge',
    uk: 'Довжина рукояті', lt: 'Rankenos ilgis', et: 'Käepideme pikkus', kk: 'Тұтқа ұзындығы',
  },
  flutes: {
    lv: 'Garenrievas', en: 'Grip flutes', ru: 'Продольные канавки', de: 'Längsriefen',
    uk: 'Поздовжні канавки', lt: 'Išilginės griovelės', et: 'Pikisuunalised sooned', kk: 'Бойлық ойықтар',
  },
  acrossFlats: {
    lv: 'Šķautņu platums', en: 'Across flats', ru: 'Размер под ключ', de: 'Schlüsselweite',
    uk: 'Розмір під ключ', lt: 'Rakto matmuo', et: 'Võtme mõõt', kk: 'Кілт өлшемі',
  },
  pitch: {
    lv: 'Solis', en: 'Pitch', ru: 'Шаг', de: 'Steigung',
    uk: 'Крок', lt: 'Žingsnis', et: 'Samm', kk: 'Қадам',
  },
}
const BODIES = ['Rokturis', 'Vītne', 'Uzgrieznis', 'Serde']
const RAW_KEY = /\b(?:ui|app|tutorial|ai|start|workspace|ribbon|tool|library|material|reference|param|part|sketch|solid|report|website|advanced|manufacturing|ft|man)\.[a-z0-9_]+/i
const NOISE = /WebGL|ResizeObserver|GPU stall|Electron Security|favicon|Failed to load resource/i
const failures = []
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 500))
  if (!ok) failures.push(`${label}${detail === undefined ? '' : `: ${JSON.stringify(detail).slice(0, 300)}`}`)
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
const near = (actual, expected, tolerance = 0.08) =>
  Array.isArray(actual) && actual.length === expected.length && actual.every((value, index) => Math.abs(value - expected[index]) <= tolerance)

const setLanguage = async (client, language) => {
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
  await sleep(700)
}

const enterWorkspace = async (client) => {
  await client.evaluate("(() => { document.querySelector('.start-card.primary')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.start-screen'))")), 'workspace')
  await sleep(500)
}

const openDemo = async (client) => {
  await client.evaluate("(() => { window.symcadDebugOpen('demo/Universalais_rokturis.symcad'); return true })()")
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh').length")) >= 13, 'demo loaded', 30000)
  await sleep(1200)
}

const openSketch = async (client, name) => {
  const clicked = await client.evaluate(`(() => {
    const row = [...document.querySelectorAll('.tree-mesh-name')].find((el) => (el.innerText || '').includes(${JSON.stringify(name)}))
    if (!row) return false
    row.click()
    return true
  })()`)
  if (!clicked) throw new Error(`sketch not found: ${name}`)
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('.sketch-canvas'))"), 'sketch open')
  await sleep(500)
}

const openSolidPanel = async (client) => {
  await client.evaluate("(() => { const buttons = [...document.querySelectorAll('.sketch-head-actions .sketch-action')]; buttons[buttons.length - 1]?.click(); return true })()")
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('.sketch-solid-panel'))"), 'solid panel')
  await sleep(300)
}

const closeSketch = async (client) => {
  await client.evaluate("(() => { const icons = [...document.querySelectorAll('.sketch-head-actions .sketch-icon')]; icons[icons.length - 1]?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.sketch-canvas'))")), 'sketch closed')
  await sleep(300)
}

const setInput = async (client, selector, value) => {
  const ok = await client.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    if (!el) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(el, ${JSON.stringify(String(value))})
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  if (!ok) throw new Error(`input not found: ${selector}`)
  await sleep(250)
}

const installErrorCapture = async (client) => {
  await client.evaluate(`(() => {
    window.__handleErrors = []
    const push = (value) => window.__handleErrors.push(String(value).replace(/\\s+/g, ' ').slice(0, 300))
    const original = console.error
    console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => push(event.message))
    window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
    return true
  })()`)
}
const readErrors = async (client) => (await client.evaluate('(window.__handleErrors || []).slice()')).filter((message) => !NOISE.test(message))

const openAssemblyKits = async (client) => {
  await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\"insert\"]')?.click(); return true })()")
  await sleep(300)
  await client.evaluate("(() => { document.querySelector('[data-command=\"assemblyKits\"]')?.click(); return true })()")
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('.assembly-modal'))"), 'assembly dialog')
  await sleep(300)
}

const openPartBuilder = async (client) => {
  await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\"solid\"]')?.click(); return true })()")
  await sleep(300)
  await client.evaluate("(() => { document.querySelector('[data-command=\"partBuilder\"]')?.click(); return true })()")
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('.part-builder-modal'))"), 'part builder dialog')
  await sleep(300)
}

const closeModal = async (client, selector) => {
  await client.evaluate(`(() => { document.querySelector(${JSON.stringify(selector)})?.closest('.modal-backdrop')?.click(); return true })()`)
  await waitFor(async () => !(await client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)), `close ${selector}`)
  await sleep(250)
}

const checkAssemblyTranslations = async (client, language) => {
  await openAssemblyKits(client)
  await client.evaluate("(() => { document.querySelector('.asm-nav-item[data-kit=\"universalHandle\"]')?.click(); return true })()")
  await sleep(600)
  const info = await client.evaluate(`(() => {
    const modal = document.querySelector('.assembly-modal')
    if (!modal) return null
    const labels = {}
    for (const field of modal.querySelectorAll('.asm-fields [data-param]')) {
      labels[field.getAttribute('data-param')] = field.closest('label')?.querySelector('span')?.innerText?.trim() ?? ''
    }
    return {
      text: modal.innerText,
      title: modal.querySelector('.asm-head h3')?.innerText?.trim() ?? '',
      chips: [...modal.querySelectorAll('.asm-part-chip')].map((chip) => (chip.innerText || '').trim()),
      labels,
      count: modal.querySelectorAll('.asm-part-chip').length,
    }
  })()`)
  check(Boolean(info), `${language}: handle assembly kit opens`)
  if (!info) return
  check(info.title === KIT_LABEL[language], `${language}: handle kit title translated`, info.title)
  check(info.chips.length === 3 && PART_CHIPS[language].every((label) => info.chips.includes(label)), `${language}: three handle parts translated`, info.chips)
  const sampleKeys = Object.keys(PARAM_SAMPLES)
  const missing = sampleKeys.filter((key) => info.labels[key] !== PARAM_SAMPLES[key][language])
  check(missing.length === 0, `${language}: handle settings translated`, missing.map((key) => [key, info.labels[key], PARAM_SAMPLES[key][language]]))
  check(!RAW_KEY.test(info.text), `${language}: no raw keys in handle kit`, (info.text.match(RAW_KEY) ?? [''])[0])
  check(!/\b(?:undefined|NaN)\b/.test(info.text), `${language}: no broken values in handle kit`, info.text.slice(0, 160))
  await closeModal(client, '.assembly-modal')
}

const checkPartBuilderTranslations = async (client, language) => {
  await openPartBuilder(client)
  await client.evaluate("(() => { document.querySelector('.part-builder-modal [data-kind=\"universalHandle\"]')?.click(); return true })()")
  await sleep(500)
  const info = await client.evaluate(`(() => {
    const modal = document.querySelector('.part-builder-modal')
    if (!modal) return null
    const labels = [...modal.querySelectorAll('.pb-fields .pb-field > span:first-child')].map((span) => (span.innerText || '').trim())
    const chips = [...modal.querySelectorAll('.pb-content .pb-chips button')].map((button) => (button.innerText || '').trim())
    return {
      text: modal.innerText,
      head: modal.querySelector('.pb-head h3')?.innerText?.trim() ?? '',
      labels,
      chips,
    }
  })()`)
  check(Boolean(info), `${language}: handle part builder opens`)
  if (!info) return
  check(info.head === PART_BUILDER_LABEL[language], `${language}: handle part builder title translated`, info.head)
  check(PARAM_SAMPLES.gripLength[language] === info.labels[0] || info.labels.includes(PARAM_SAMPLES.gripLength[language]),
    `${language}: handle part settings translated`, info.labels.slice(0, 6))
  check(info.labels.includes(PARAM_SAMPLES.flutes[language]) && info.labels.includes(PARAM_SAMPLES.acrossFlats[language]) && info.labels.includes(PARAM_SAMPLES.pitch[language]),
    `${language}: handle flute, hex and thread settings translated`, info.labels)
  check(!RAW_KEY.test(info.text), `${language}: no raw keys in handle part builder`, (info.text.match(RAW_KEY) ?? [''])[0])
  check(!/\b(?:undefined|NaN)\b/.test(info.text), `${language}: no broken values in handle part builder`, info.text.slice(0, 160))
  await closeModal(client, '.part-builder-modal')
}

let harness
try {
  harness = await startHarness({ prefix: 'symcad-handle' })
  const { client } = harness

  // 1. Latvian: the sketch-built universal handle demo opens with four bodies and nine sketches.
  await setLanguage(client, 'lv')
  await installErrorCapture(client)
  await enterWorkspace(client)
  await openDemo(client)

  const state = await client.evaluate('(() => { const s = window.symcadDebugState(); return { meshes: [...s], sketches: s.sketches } })()')
  const meshes = state.meshes
  const sketches = state.sketches ?? []
  check(meshes.length === 4, 'demo has 4 handle bodies', meshes.map((m) => m.name))
  check(sketches.length === 9, 'demo has 9 saved sketches', sketches.length)
  check(meshes.every((m) => m.vertices > 100), 'every handle body has geometry', meshes.map((m) => [m.name, m.vertices]))
  const byName = (name) => meshes.find((m) => m.name === name)
  check(near(byName('Rokturis')?.size, [1.92, 5.28, 1.92]), 'handle body is 48 x 132 mm', byName('Rokturis')?.size)
  check(near(byName('Vītne')?.size, [0.8, 0.545, 0.8]), 'thread ridge matches the M20 neck', byName('Vītne')?.size)
  check(near(byName('Uzgrieznis')?.size, [1.36, 0.44, 1.57]), 'hex nut is 34 mm across flats', byName('Uzgrieznis')?.size)
  check(near(byName('Serde')?.size, [0.312, 6.16, 0.312]), 'mandrel is 8 x 154 mm', byName('Serde')?.size)
  const treeText = await client.evaluate("document.querySelector('.tree-scroll')?.innerText ?? ''")
  check(BODIES.every((name) => treeText.includes(name)), 'tree lists all four handle bodies', treeText.slice(0, 300))
  check(treeText.includes('01 Rokturis') && treeText.includes('09 Serde'), 'tree lists the saved sketches', treeText.slice(0, 500))
  check(!RAW_KEY.test(treeText), 'tree has no raw translation keys', (treeText.match(RAW_KEY) ?? [''])[0])

  // 2. Solid ribbon exposes Extrude cut and the saved flute sketch shows it.
  await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\"solid\"]')?.click(); return true })()")
  await sleep(400)
  const ribbonLabel = await client.evaluate("(() => { const el = document.querySelector('[data-command=\"extrudeCut\"]'); return el?.getAttribute('title') || el?.innerText?.trim() || '' })()")
  check(ribbonLabel === EXTRUDE_CUT.lv, 'Solid ribbon has Extrude cut', ribbonLabel)
  await client.evaluate("(() => { document.querySelector('[data-command=\"extrudeCut\"]')?.click(); return true })()")
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('.sketch-solid-panel'))"), 'ribbon opens extrude cut panel')
  await sleep(300)
  const selectedOp = await client.evaluate("document.querySelector('.sketch-solid-ops button.on')?.innerText?.trim() ?? ''")
  check(selectedOp === EXTRUDE_CUT.lv, 'ribbon selects Extrude cut', selectedOp)
  await closeSketch(client)

  await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\"design\"]')?.click(); return true })()")
  await sleep(400)
  await openSketch(client, '02 Rokturis — garenrievas (6)')
  await openSolidPanel(client)
  const ops = await client.evaluate("[...document.querySelectorAll('.sketch-solid-ops button')].map((b) => (b.innerText || '').trim())")
  check(ops.includes(EXTRUDE_CUT.lv), 'Extrude cut is in the sketch solid panel', ops)
  await client.evaluate(`(() => { [...document.querySelectorAll('.sketch-solid-ops button')].find((b) => (b.innerText || '').trim() === ${JSON.stringify(EXTRUDE_CUT.lv)})?.click(); return true })()`)
  await sleep(300)
  const cutPanel = await client.evaluate(`(() => {
    const panel = document.querySelector('.sketch-solid-panel')
    return { text: panel?.innerText ?? '', inputs: panel?.querySelectorAll('input[type=number]').length ?? 0 }
  })()`)
  check(cutPanel.text.includes(CUT_NOTE.lv), 'sketch panel shows the extrude cut note', cutPanel.text.slice(0, 160))
  check(cutPanel.inputs >= 1, 'extrude cut shows depth controls', cutPanel.inputs)
  check(!RAW_KEY.test(cutPanel.text), 'no raw keys in the saved sketch extrude cut panel', (cutPanel.text.match(RAW_KEY) ?? [''])[0])

  // 3. Apply the flute cut from the saved sketch to the handle body.
  const beforeVertices = byName('Rokturis')?.vertices
  const depthSelector = '.sketch-solid-field input[type=number]'
  await setInput(client, depthSelector, '95')
  await client.evaluate("(() => { document.querySelector('.sketch-solid-create')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.sketch-canvas'))")), 'flute cut applied', 30000)
  await sleep(1200)
  const afterState = await client.evaluate('(() => { const s = window.symcadDebugState(); return [...s] })()')
  const afterHandle = afterState.find((m) => m.name === 'Rokturis')
  const toast = await client.evaluate("document.querySelector('.toast-message')?.innerText?.trim() ?? ''")
  check(Boolean(afterHandle) && afterHandle.vertices !== beforeVertices, 'extrude cut changes the handle body', { beforeVertices, afterVertices: afterHandle?.vertices, toast })
  check(/Izgriešana veikta/.test(toast), 'cut completion toast is translated', toast)
  const errorsLv = await readErrors(client)
  check(errorsLv.length === 0, 'no console errors in Latvian run', errorsLv.slice(0, 3))

  // 4. Latvian: assembly kit dialog and handle part builder.
  await checkAssemblyTranslations(client, 'lv')
  await checkPartBuilderTranslations(client, 'lv')

  // 5. Create the handle assembly from the kit and confirm three editable parts appear.
  await openAssemblyKits(client)
  await client.evaluate("(() => { document.querySelector('.asm-nav-item[data-kit=\"universalHandle\"]')?.click(); return true })()")
  await sleep(500)
  await client.evaluate("(() => { document.querySelector('[data-action=\"assembly-create\"]')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.assembly-modal'))")), 'assembly created', 30000)
  await sleep(1500)
  const created = await client.evaluate('(() => { const s = window.symcadDebugState(); return [...s] })()')
  const added = created.slice(4)
  check(created.length === 7 && added.length === 3, 'handle kit adds 3 editable parts to the demo', created.map((m) => m.name))
  check(added.map((m) => m.name).join('|') === 'Universālais rokturis|Uzgrieznis|Ass', 'handle kit parts are the handle, nut and mandrel', added.map((m) => m.name))
  check(added.every((m) => m.vertices > 100), 'every generated handle part has geometry', added.map((m) => [m.name, m.vertices]))
  const errorsKit = await readErrors(client)
  check(errorsKit.length === 0, 'no console errors after kit creation', errorsKit.slice(0, 3))

  // 6. All eight languages: Extrude cut, the assembly kit and the part builder stay translated.
  for (const language of LANGUAGES) {
    await setLanguage(client, language)
    await installErrorCapture(client)
    await enterWorkspace(client)
    await openDemo(client)
    await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\"solid\"]')?.click(); return true })()")
    await sleep(300)
    const label = await client.evaluate("(() => { const el = document.querySelector('[data-command=\"extrudeCut\"]'); return el?.getAttribute('title') || el?.innerText?.trim() || '' })()")
    check(label === EXTRUDE_CUT[language], `${language}: Extrude cut ribbon label translated`, label)
    await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\"design\"]')?.click(); return true })()")
    await sleep(300)
    await openSketch(client, '02 Rokturis — garenrievas (6)')
    await openSolidPanel(client)
    const panelOps = await client.evaluate("[...document.querySelectorAll('.sketch-solid-ops button')].map((b) => (b.innerText || '').trim())")
    check(panelOps.includes(EXTRUDE_CUT[language]), `${language}: Extrude cut translated in sketch panel`, panelOps)
    await client.evaluate(`(() => { [...document.querySelectorAll('.sketch-solid-ops button')].find((b) => (b.innerText || '').trim() === ${JSON.stringify(EXTRUDE_CUT[language])})?.click(); return true })()`)
    await sleep(300)
    const panelText = await client.evaluate("document.querySelector('.sketch-solid-panel')?.innerText ?? ''")
    check(panelText.includes(CUT_NOTE[language]), `${language}: extrude cut note translated`, panelText.slice(0, 180))
    check(!RAW_KEY.test(panelText), `${language}: no raw keys in extrude cut panel`, (panelText.match(RAW_KEY) ?? [''])[0])
    check(!/\b(?:undefined|NaN)\b/.test(panelText), `${language}: no broken values in extrude cut panel`, panelText.slice(0, 160))
    await closeSketch(client)

    await checkAssemblyTranslations(client, language)
    await checkPartBuilderTranslations(client, language)
    const errors = await readErrors(client)
    check(errors.length === 0, `${language}: no console errors`, errors.slice(0, 2))
  }
} catch (error) {
  check(false, 'browser check failed', String(error?.stack ?? error).slice(0, 800))
} finally {
  harness?.close()
}
log(failures.length ? `${failures.length} FAILED` : 'ALL PASS')
process.exit(failures.length ? 1 : 0)
