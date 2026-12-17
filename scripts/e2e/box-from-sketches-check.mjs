// Browser check for the sketch-built zener-tester enclosure demo, the new sketch
// cut operations, the box assembly kits and the printed box part builder in all
// eight languages. Run: node scripts/e2e/box-from-sketches-check.mjs
import { setTimeout as sleep } from 'node:timers/promises'
import { startHarness } from './harness.mjs'
import { log } from './lib.mjs'

const LANGUAGES = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk']
const CUT_LABELS = {
  lv: ['Izspiest ar izgriešanu', 'Vilkt ar izgriešanu'],
  en: ['Extrude cut', 'Sweep cut'],
  ru: ['Вырез выдавливанием', 'Вырез по траектории'],
  de: ['Ausschnitt extrudieren', 'Ausschnitt ziehen'],
  uk: ['Витиснути з вирізом', 'Протягнути з вирізом'],
  lt: ['Išspausti su išpjova', 'Traukti su išpjova'],
  et: ['Väljalõike välja venitamine', 'Väljalõike tõmbamine'],
  kk: ['Созу арқылы кесу', 'Тарту арқылы кесу'],
}
const KIT_LABEL = {
  lv: 'Kastīte ar vāku', en: 'Box with lid', ru: 'Коробка с крышкой',
  de: 'Kasten mit Deckel', uk: 'Коробка з кришкою', lt: 'Dėžė su dangteliu',
  et: 'Kast koos kaanega', kk: 'Қақпағы бар қорап',
}
const SCREW_KIT_LABEL = {
  lv: 'Kastīte ar vāku un 2 skrūvēm', en: 'Box with lid and 2 screws', ru: 'Коробка с крышкой и 2 винтами',
  de: 'Kasten mit Deckel und 2 Schrauben', uk: 'Коробка з кришкою та 2 гвинтами', lt: 'Dėžė su dangteliu ir 2 varžtais',
  et: 'Kast koos kaanega ja 2 kruviga', kk: 'Қақпағы мен 2 бұрандасы бар қорап',
}
const KIT_CHIPS = {
  lv: ['Korpuss', 'Vāks'], en: ['Body', 'Lid'], ru: ['Корпус', 'Крышка'],
  de: ['Körper', 'Deckel'], uk: ['Корпус', 'Кришка'], lt: ['Korpusas', 'Dangtelis'],
  et: ['Korpus', 'Kaas'], kk: ['Корпус', 'Қақпақ'],
}
const SCREW_LABEL = {
  lv: 'Skrūve', en: 'Screw', ru: 'Винт', de: 'Schraube',
  uk: 'Гвинт', lt: 'Varžtas', et: 'Kruvi', kk: 'Бұранда',
}
const PART_BUILDER_LABEL = {
  lv: '3D drukas kaste', en: '3D print box', ru: 'Коробка для 3D-печати',
  de: '3D-Druck-Box', uk: 'Коробка для 3D-друку', lt: '3D spausdinimo dėžė',
  et: '3D-printimise kast', kk: '3D басып шығаруға арналған қорап',
}
const PB_CHIPS = {
  lv: ['Korpuss', 'Vāciņš'], en: ['Body', 'Lid'], ru: ['Корпус', 'Крышка'],
  de: ['Körper', 'Deckel'], uk: ['Корпус', 'Кришка'], lt: ['Korpusas', 'Dangtelis'],
  et: ['Korpus', 'Kaas'], kk: ['Корпус', 'Қақпақ'],
}
// Translation key -> expected label in every language (length label is box specific).
const PARAM_SAMPLES = {
  length: {
    lv: 'Kastes garums', en: 'Box length', ru: 'Длина коробки', de: 'Kastenlänge',
    uk: 'Довжина коробки', lt: 'Dėžės ilgis', et: 'Kasti pikkus', kk: 'Қорап ұзындығы',
  },
  boxLobeExtra: {
    lv: 'Zondes borta izvirzījums', en: 'Probe lobe extension', ru: 'Выступ боковых ушек',
    de: 'Verlängerung der Fühlerlaschen', uk: 'Виступ бічних вушок', lt: 'Zondo auselių praplėtimas',
    et: 'Anduri kõrvade laiendus', kk: 'Зонд құлақшаларының шығыңқылығы',
  },
  boxProbeWidth: {
    lv: 'Zondes spraugas platums', en: 'Probe slot width', ru: 'Ширина паза щупа',
    de: 'Breite des Fühlerschlitzes', uk: 'Ширина паза щупа', lt: 'Zondo angos plotis',
    et: 'Anduri pilu laius', kk: 'Зонд ойығының ені',
  },
  boxWireHole: {
    lv: 'Vadu cauruma diametrs', en: 'Wire hole diameter', ru: 'Диаметр отверстия провода',
    de: 'Kabelbohrung Durchmesser', uk: 'Діаметр отвору проводу', lt: 'Laido angos skersmuo',
    et: 'Juhtmeava läbimõõt', kk: 'Сым тесігінің диаметрі',
  },
  boxClipWidth: {
    lv: 'Fiksatora platums', en: 'Clip tab width', ru: 'Ширина защёлки',
    de: 'Rastlasche Breite', uk: 'Ширина защіпки', lt: 'Fiksatoriaus plotis',
    et: 'Fiksaatori laius', kk: 'Бекіткіш тілшесінің ені',
  },
  boxButtonInset: {
    lv: 'Pogas cauruma atkāpe', en: 'Button hole inset', ru: 'Отступ отверстия кнопки',
    de: 'Tastenbohrung Einzug', uk: 'Відступ отвору кнопки', lt: 'Mygtuko angos atitrauka',
    et: 'Nupuava taandus', kk: 'Түйме тесігінің шегінісі',
  },
  lidThickness: {
    lv: 'Vāka biezums', en: 'Lid thickness', ru: 'Толщина крышки', de: 'Deckeldicke',
    uk: 'Товщина кришки', lt: 'Dangtelio storis', et: 'Kaane paksus', kk: 'Қақпақ қалыңдығы',
  },
}
const RAW_KEY = /\b(?:ui|app|tutorial|ai|start|workspace|ribbon|tool|library|material|reference|param|part|sketch|solid|report|website|advanced|manufacturing|ft|man)\.[a-z0-9_]+/i
const BROKEN = /\b(?:undefined|NaN)\b/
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
  await client.evaluate("(() => { window.symcadDebugOpen('demo/Kastite_ar_vacinu.symcad'); return true })()")
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh').length")) >= 26, 'demo loaded', 30000)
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
  await sleep(400)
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

const closeModal = async (client, selector) => {
  await client.evaluate(`(() => { document.querySelector(${JSON.stringify(selector)})?.closest('.modal-backdrop')?.click(); return true })()`)
  await waitFor(async () => !(await client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)), `close ${selector}`)
  await sleep(250)
}

const openAssemblyKits = async (client) => {
  await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\\\"insert\\\"]')?.click(); return true })()")
  await sleep(300)
  await client.evaluate("(() => { document.querySelector('[data-command=\\\"assemblyKits\\\"]')?.click(); return true })()")
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('.assembly-modal'))"), 'assembly kits open')
  await sleep(400)
}

const openPartBuilder = async (client) => {
  await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\\\"solid\\\"]')?.click(); return true })()")
  await sleep(300)
  await client.evaluate("(() => { document.querySelector('[data-command=\\\"partBuilder\\\"]')?.click(); return true })()")
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('.part-builder-modal'))"), 'part builder open')
  await sleep(400)
}

const installErrorCapture = async (client) => {
  await client.evaluate(`(() => {
    window.__boxErrors = []
    const push = (value) => window.__boxErrors.push(String(value).replace(/\\s+/g, ' ').slice(0, 300))
    const original = console.error
    console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => push(event.message))
    window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
    return true
  })()`)
}
const readErrors = async (client) => (await client.evaluate('(window.__boxErrors || []).slice()')).filter((message) => !NOISE.test(message))

const checkKitTranslations = async (client, language) => {
  await openAssemblyKits(client)
  await client.evaluate("(() => { document.querySelector('.asm-nav-item[data-kit=\\\"boxLid\\\"]')?.click(); return true })()")
  await sleep(450)
  const readKit = async () => client.evaluate(`(() => {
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
    }
  })()`)
  const info = await readKit()
  check(Boolean(info), `${language}: boxLid kit opens`)
  if (info) {
    check(info.title === KIT_LABEL[language], `${language}: boxLid kit title translated`, info.title)
    check(info.chips.length === 2 && KIT_CHIPS[language].every((label) => info.chips.includes(label)), `${language}: boxLid parts translated`, info.chips)
    const sampleKeys = ['length', 'boxLobeExtra', 'boxProbeWidth', 'boxWireHole', 'boxClipWidth', 'boxButtonInset', 'lidThickness']
    const wrong = sampleKeys.filter((key) => info.labels[key] !== PARAM_SAMPLES[key][language])
    check(wrong.length === 0, `${language}: boxLid settings translated`, wrong.map((key) => [key, info.labels[key], PARAM_SAMPLES[key][language]]))
    check(!RAW_KEY.test(info.text), `${language}: no raw keys in boxLid kit`, (info.text.match(RAW_KEY) ?? [''])[0])
    check(!BROKEN.test(info.text), `${language}: no broken values in boxLid kit`, info.text.slice(0, 160))
  }
  await client.evaluate("(() => { document.querySelector('.asm-nav-item[data-kit=\\\"boxScrews\\\"]')?.click(); return true })()")
  await sleep(450)
  const screwInfo = await readKit()
  check(Boolean(screwInfo), `${language}: boxScrews kit opens`)
  if (screwInfo) {
    check(screwInfo.title === SCREW_KIT_LABEL[language], `${language}: boxScrews kit title translated`, screwInfo.title)
    check(screwInfo.chips.length === 4 && screwInfo.chips.includes(SCREW_LABEL[language]) && KIT_CHIPS[language].every((label) => screwInfo.chips.includes(label)),
      `${language}: boxScrews has 4 translated parts`, screwInfo.chips)
    check(screwInfo.labels.length !== 0, `${language}: boxScrews settings present`)
    check(!RAW_KEY.test(screwInfo.text) && !BROKEN.test(screwInfo.text), `${language}: boxScrews kit clean`, screwInfo.text.slice(0, 160))
  }
  await closeModal(client, '.assembly-modal')
}

const checkPartBuilderTranslations = async (client, language) => {
  await openPartBuilder(client)
  await client.evaluate("(() => { document.querySelector('.part-builder-modal [data-kind=\\\"printedBox\\\"]')?.click(); return true })()")
  await sleep(500)
  const readBuilder = async () => client.evaluate(`(() => {
    const modal = document.querySelector('.part-builder-modal')
    if (!modal) return null
    return {
      text: modal.innerText,
      head: modal.querySelector('.pb-head h3')?.innerText?.trim() ?? '',
      labels: [...modal.querySelectorAll('.pb-fields .pb-field > span:first-child')].map((span) => (span.innerText || '').trim()),
      chips: [...modal.querySelectorAll('.pb-content .pb-chips button')].map((button) => (button.innerText || '').trim()),
    }
  })()`)
  const bodyInfo = await readBuilder()
  check(Boolean(bodyInfo), `${language}: printed box part builder opens`)
  if (bodyInfo) {
    check(bodyInfo.head === PART_BUILDER_LABEL[language], `${language}: printed box part builder title translated`, bodyInfo.head)
    check(PB_CHIPS[language].every((label) => bodyInfo.chips.includes(label)), `${language}: printed box chips translated`, bodyInfo.chips)
    const bodyKeys = ['length', 'boxLobeExtra', 'boxProbeWidth', 'boxWireHole']
    const missing = bodyKeys.filter((key) => !bodyInfo.labels.includes(PARAM_SAMPLES[key][language]))
    check(missing.length === 0, `${language}: printed box body settings translated`, missing.map((key) => [key, PARAM_SAMPLES[key][language], bodyInfo.labels.slice(0, 12)]))
    check(!RAW_KEY.test(bodyInfo.text) && !BROKEN.test(bodyInfo.text), `${language}: printed box body clean`, bodyInfo.text.slice(0, 160))
  }
  // Switch to the lid chip and verify the lid specific translated settings.
  await client.evaluate(`(() => {
    const button = [...document.querySelectorAll('.part-builder-modal .pb-content .pb-chips button')].find((el) => (el.innerText || '').trim() === ${JSON.stringify(PB_CHIPS[language][1])})
    button?.click()
    return Boolean(button)
  })()`)
  await sleep(500)
  const lidInfo = await readBuilder()
  check(Boolean(lidInfo), `${language}: printed box lid chip opens`)
  if (lidInfo) {
    const lidKeys = ['length', 'lidThickness', 'boxClipWidth', 'boxButtonInset']
    const missing = lidKeys.filter((key) => !lidInfo.labels.includes(PARAM_SAMPLES[key][language]))
    check(missing.length === 0, `${language}: printed box lid settings translated`, missing.map((key) => [key, PARAM_SAMPLES[key][language], lidInfo.labels.slice(0, 12)]))
    check(!RAW_KEY.test(lidInfo.text) && !BROKEN.test(lidInfo.text), `${language}: printed box lid clean`, lidInfo.text.slice(0, 160))
  }
  await closeModal(client, '.part-builder-modal')
}

let harness
try {
  harness = await startHarness({ prefix: 'symcad-box-sketches' })
  const { client } = harness

  // 1. Latvian: open the sketch-built demo and inspect both bodies and all sketches.
  await setLanguage(client, 'lv')
  await installErrorCapture(client)
  await enterWorkspace(client)
  await openDemo(client)

  const state = await client.evaluate('(() => { const s = window.symcadDebugState(); return { meshes: [...s], sketches: s.sketches } })()')
  const meshes = state.meshes
  const sketches = state.sketches ?? []
  check(meshes.length === 2, 'demo has 2 bodies', meshes.map((m) => m.name))
  check(sketches.length === 24, 'demo has 24 saved sketches', sketches.length)
  check(meshes.every((m) => m.vertices > 100), 'every body has geometry', meshes.map((m) => [m.name, m.vertices]))
  const body = meshes.find((m) => m.name === 'Korpuss')
  const lid = meshes.find((m) => m.name === 'Vāciņš')
  const near = (value, expected) => Math.abs(value - expected) < 0.03
  check(Boolean(body) && near(body.size[0], 2.36) && near(body.size[1], 0.96) && near(body.size[2], 2.24),
    'body size matches 59 x 24 x 56 mm', body?.size)
  check(Boolean(lid) && near(lid.size[0], 2.36) && near(lid.size[1], 0.32) && near(lid.size[2], 1.76),
    'lid size matches 59 x 8 x 44 mm', lid?.size)
  check(Boolean(body) && body.sketchSource === 'sk-box-1', 'body is built from the saved main sketch', body?.sketchSource)
  check(Boolean(lid) && lid.sketchSource === 'sk-box-15', 'lid is built from the saved plate sketch', lid?.sketchSource)
  const treeText = await client.evaluate("document.querySelector('.tree-scroll')?.innerText ?? ''")
  check(/Korpuss/.test(treeText) && /Vāciņš/.test(treeText) && /01 Korpuss — galvenā kontūra/.test(treeText) && /24 Vāciņš — fiksatora ass/.test(treeText),
    'tree lists both bodies and the named sketches', treeText.slice(0, 240))
  check(!/Skrūve 1/.test(treeText), 'demo no longer contains the old screw bodies')
  check(!RAW_KEY.test(treeText), 'tree has no raw translation keys', (treeText.match(RAW_KEY) ?? [''])[0])

  // 2. The Solid ribbon exposes both cut commands and opens the sketch panel.
  await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\\\"solid\\\"]')?.click(); return true })()")
  await sleep(400)
  const ribbonLabels = await client.evaluate("(() => { const a=document.querySelector('[data-command=\\\"extrudeCut\\\"]'); const b=document.querySelector('[data-command=\\\"sweepCut\\\"]'); return [a?.getAttribute('title') || a?.innerText?.trim() || '', b?.getAttribute('title') || b?.innerText?.trim() || ''] })()")
  check(ribbonLabels.includes(CUT_LABELS.lv[0]) && ribbonLabels.includes(CUT_LABELS.lv[1]), 'Solid ribbon has both cut commands', ribbonLabels)
  await client.evaluate("(() => { document.querySelector('[data-command=\\\"extrudeCut\\\"]')?.click(); return true })()")
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('.sketch-solid-panel'))"), 'ribbon opens cut panel')
  await sleep(300)
  const selectedOp = await client.evaluate("document.querySelector('.sketch-solid-ops button.on')?.innerText?.trim() ?? ''")
  check(selectedOp === CUT_LABELS.lv[0], 'ribbon selects Extrude cut', selectedOp)
  await closeSketch(client)

  // 3. Exercise Extrude cut from a saved lid sketch on the selected body.
  await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\\\"design\\\"]')?.click(); return true })()")
  await sleep(400)
  // Select Korpuss in the tree so the cut applies to the body, not the lid.
  const bodySelected = await client.evaluate(`(() => {
    const row = [...document.querySelectorAll('.tree-mesh')].find((el) => (el.innerText || '').includes('Korpuss'))
    if (!row) return false
    row.click()
    return true
  })()`)
  check(bodySelected, 'Korpuss body row can be selected')
  await sleep(300)
  await openSketch(client, '21 Vāciņš — pogas caurums')
  const offsetInput = await client.evaluate("(() => { const input = document.querySelector('.sketch-plane-group input[type=number]'); return Boolean(input) })()")
  check(offsetInput, 'sketch offset field is present')
  // Move the circle to the bed and cut a hole through the floor.
  await setInput(client, '.sketch-plane-group input[type=number]', '10')
  await openSolidPanel(client)
  const ops = await client.evaluate("[...document.querySelectorAll('.sketch-solid-ops button')].map((b) => (b.innerText || '').trim())")
  check(ops.includes(CUT_LABELS.lv[0]) && ops.includes(CUT_LABELS.lv[1]), 'cut operations are in the sketch solid panel', ops)
  await client.evaluate(`(() => { [...document.querySelectorAll('.sketch-solid-ops button')].find((b) => (b.innerText || '').trim() === ${JSON.stringify(CUT_LABELS.lv[0])})?.click(); return true })()`)
  await sleep(300)
  const cutNote = await client.evaluate("document.querySelector('.sketch-solid-panel')?.innerText ?? ''")
  check(/Noņem materiālu/.test(cutNote), 'cut note is translated in Latvian', cutNote.slice(0, 200))
  const depthInput = await client.evaluate("(() => { const label = [...document.querySelectorAll('.sketch-solid-field')].find((el) => /Dziļums/.test(el.innerText || '')); const input = label?.querySelector('input'); return Boolean(input) })()")
  check(depthInput, 'cut depth field is present')
  await setInput(client, '.sketch-solid-field input[type=number]', '10')
  const beforeVertices = body.vertices
  await client.evaluate("(() => { document.querySelector('.sketch-solid-create')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.sketch-canvas'))")), 'cut applied', 30000)
  await sleep(1200)
  const afterState = await client.evaluate('(() => { const s = window.symcadDebugState(); return [...s] })()')
  const afterBody = afterState.find((m) => m.name === 'Korpuss')
  const toast = await client.evaluate("document.querySelector('.toast-message')?.innerText?.trim() ?? ''")
  check(Boolean(afterBody) && afterBody.vertices !== beforeVertices, 'extrude cut changes the selected body', { beforeVertices, afterVertices: afterBody?.vertices, toast })
  check(/Izgriešana veikta/.test(toast), 'cut completion toast is translated', toast)
  const errorsLv = await readErrors(client)
  check(errorsLv.length === 0, 'no console errors in Latvian run', errorsLv.slice(0, 3))

  // 4. All eight languages: cut operations, box kits and part builder are translated.
  for (const language of LANGUAGES) {
    await setLanguage(client, language)
    await installErrorCapture(client)
    await enterWorkspace(client)
    await openDemo(client)
    await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\\\"solid\\\"]')?.click(); return true })()")
    await sleep(300)
    const ribbon = await client.evaluate("(() => { const a=document.querySelector('[data-command=\\\"extrudeCut\\\"]'); const b=document.querySelector('[data-command=\\\"sweepCut\\\"]'); return [a?.getAttribute('title') || a?.innerText?.trim() || '', b?.getAttribute('title') || b?.innerText?.trim() || ''] })()")
    check(ribbon.includes(CUT_LABELS[language][0]) && ribbon.includes(CUT_LABELS[language][1]), `${language}: ribbon cut commands translated`, ribbon)
    await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\\\"design\\\"]')?.click(); return true })()")
    await sleep(300)
    await openSketch(client, '07 Korpuss — zondes līkums priekšā')
    await openSolidPanel(client)
    const labels = await client.evaluate("[...document.querySelectorAll('.sketch-solid-ops button')].map((b) => (b.innerText || '').trim())")
    check(labels.includes(CUT_LABELS[language][0]) && labels.includes(CUT_LABELS[language][1]), `${language}: cut operations translated`, labels)
    await client.evaluate(`(() => { [...document.querySelectorAll('.sketch-solid-ops button')].find((b) => (b.innerText || '').trim() === ${JSON.stringify(CUT_LABELS[language][1])})?.click(); return true })()`)
    await sleep(250)
    const panelText = await client.evaluate("document.querySelector('.sketch-solid-panel')?.innerText ?? ''")
    check(!RAW_KEY.test(panelText), `${language}: no raw keys in solid panel`, (panelText.match(RAW_KEY) ?? [''])[0])
    check(!BROKEN.test(panelText), `${language}: no broken values in solid panel`, panelText.slice(0, 160))
    await closeSketch(client)

    await checkKitTranslations(client, language)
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
