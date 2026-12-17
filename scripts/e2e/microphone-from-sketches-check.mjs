// Browser check for the sketch-built microphone demo, Revolve cut and the
// microphone part builder / assembly kit in all eight languages.
// Run: node scripts/e2e/microphone-from-sketches-check.mjs
import { setTimeout as sleep } from 'node:timers/promises'
import { startHarness } from './harness.mjs'
import { log } from './lib.mjs'

const LANGUAGES = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk']
const REVOLVE_CUT = {
  lv: 'Griezt ar izgriešanu',
  en: 'Revolve cut',
  ru: 'Вырез вращением',
  de: 'Ausschnitt rotieren',
  uk: 'Обертання з вирізом',
  lt: 'Sukti su išpjova',
  et: 'Väljalõike pööramine',
  kk: 'Айналдыру арқылы кесу',
}
const CUT_NOTE = {
  lv: 'Noņem materiālu', en: 'Removes material', ru: 'Удаляет материал', de: 'Entfernt Material',
  uk: 'Видаляє матеріал', lt: 'Pašalina medžiagą', et: 'Eemaldab materjali', kk: 'материалды алып тастайды',
}
const KIT_LABEL = {
  lv: 'Mikrofons ar pop filtru', en: 'Microphone with pop filter', ru: 'Микрофон с поп-фильтром',
  de: 'Mikrofon mit Popfilter', uk: 'Мікрофон із поп-фільтром', lt: 'Mikrofonas su pop filtru',
  et: 'Mikrofon popfiltriga', kk: 'Поп-сүзгісі бар микрофон',
}
const PART_CHIPS = {
  lv: ['Korpuss', 'Pop filtra turētājs', 'Putu filtrs', 'Statīva stiprinājums', 'Kapsula'],
  en: ['Body', 'Pop filter holder', 'Foam filter', 'Tripod mount', 'Capsule'],
  ru: ['Корпус', 'Держатель поп-фильтра', 'Поролоновый фильтр', 'Крепление для штатива', 'Капсула'],
  de: ['Körper', 'Popfilter-Halter', 'Schaumfilter', 'Stativhalterung', 'Kapsel'],
  uk: ['Корпус', 'Тримач поп-фільтра', 'Поролоновий фільтр', 'Кріплення для штатива', 'Капсула'],
  lt: ['Korpusas', 'Pop filtro laikiklis', 'Poroloninis filtras', 'Stovo tvirtinimas', 'Kapsulė'],
  et: ['Korpus', 'Popfiltri hoidik', 'Vahtfilter', 'Statiivikinnitus', 'Kapsel'],
  kk: ['Корпус', 'Поп-сүзгі ұстағышы', 'Көбік сүзгі', 'Штатив бекіткіші', 'Капсула'],
}
const PART_BUILDER_LABEL = {
  lv: '3D drukas mikrofons', en: '3D print microphone', ru: 'Микрофон для 3D-печати',
  de: '3D-Druck-Mikrofon', uk: 'Мікрофон для 3D-друку', lt: '3D spausdinamas mikrofonas',
  et: '3D-printimise mikrofon', kk: '3D басып шығару микрофоны',
}
const PARAM_SAMPLES = {
  bodyLength: {
    lv: 'Korpusa garums', en: 'Body length', ru: 'Длина корпуса', de: 'Körperlänge',
    uk: 'Довжина корпуса', lt: 'Korpuso ilgis', et: 'Korpuse pikkus', kk: 'Корпус ұзындығы',
  },
  capsuleDiameter: {
    lv: 'Kapsulas diametrs', en: 'Capsule diameter', ru: 'Диаметр капсулы', de: 'Kapseldurchmesser',
    uk: 'Діаметр капсули', lt: 'Kapsulės skersmuo', et: 'Kapsli läbimõõt', kk: 'Капсула диаметрі',
  },
  foamLength: {
    lv: 'Putu garums', en: 'Foam length', ru: 'Длина поролона', de: 'Schaumlänge',
    uk: 'Довжина поролону', lt: 'Porolono ilgis', et: 'Vahu pikkus', kk: 'Көбік ұзындығы',
  },
  slotCount: {
    lv: 'Spraugu skaits', en: 'Slot count', ru: 'Количество прорезей', de: 'Schlitzanzahl',
    uk: 'Кількість прорізів', lt: 'Plyšių skaičius', et: 'Pilude arv', kk: 'Саңылаулар саны',
  },
  bossLength: {
    lv: 'Statīva izcilņa garums', en: 'Tripod boss length', ru: 'Длина бобышки штатива', de: 'Stativ-Bosslänge',
    uk: 'Довжина бобишки штатива', lt: 'Stovo bosos ilgis', et: 'Statiivibossi pikkus', kk: 'Штатив бобышкасының ұзындығы',
  },
  threadPitch: {
    lv: 'Vītnes solis', en: 'Thread pitch', ru: 'Шаг резьбы', de: 'Gewindesteigung',
    uk: 'Крок різьби', lt: 'Sriegio žingsnis', et: 'Keerme samm', kk: 'Бұранда қадамы',
  },
  bodyNoseLength: {
    lv: 'Korpusa kakliņa garums', en: 'Body nose length', ru: 'Длина носка корпуса', de: 'Korpus-Halslänge',
    uk: 'Довжина носка корпусу', lt: 'Korpuso kakliuko ilgis', et: 'Korpuse kaela pikkus', kk: 'Корпус мойны ұзындығы',
  },
  windowCorner: {
    lv: 'Loga stūra rādiuss', en: 'Window corner radius', ru: 'Радиус угла окна', de: 'Fenstereckenradius',
    uk: 'Радіус кута вікна', lt: 'Lango kampo spindulys', et: 'Akna nurga raadius', kk: 'Терезе бұрышының радиусы',
  },
  tripodLength: {
    lv: 'Adaptera uzmavas garums', en: 'Adapter sleeve length', ru: 'Длина муфты адаптера', de: 'Adapterhülsenlänge',
    uk: 'Довжина муфти адаптера', lt: 'Adapterio įvorės ilgis', et: 'Adapterihülsi pikkus', kk: 'Адаптер жеңінің ұзындығы',
  },
  adapterDiameter: {
    lv: 'Statīva adaptera ārējais diametrs', en: 'Tripod adapter outer diameter', ru: 'Наружный диаметр адаптера штатива', de: 'Stativadapter-Außendurchmesser',
    uk: 'Зовнішній діаметр адаптера штатива', lt: 'Stovo adapterio išorinis skersmuo', et: 'Statiiviadapteri välisläbimõõt', kk: 'Штатив адаптерінің сыртқы диаметрі',
  },
}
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
  await client.evaluate("(() => { window.symcadDebugOpen('demo/Mikrofons_ar_pop_filtru.symcad'); return true })()")
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh').length")) >= 22, 'demo loaded', 30000)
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

const installErrorCapture = async (client) => {
  await client.evaluate(`(() => {
    window.__micErrors = []
    const push = (value) => window.__micErrors.push(String(value).replace(/\\s+/g, ' ').slice(0, 300))
    const original = console.error
    console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => push(event.message))
    window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
    return true
  })()`)
}
const readErrors = async (client) => (await client.evaluate('(window.__micErrors || []).slice()')).filter((message) => !NOISE.test(message))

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
  await client.evaluate("(() => { document.querySelector('.asm-nav-item[data-kit=\"microphone\"]')?.click(); return true })()")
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
  check(Boolean(info), `${language}: microphone assembly kit opens`)
  if (!info) return
  check(info.title === KIT_LABEL[language], `${language}: microphone kit title translated`, info.title)
  check(info.chips.length === 5 && PART_CHIPS[language].every((label) => info.chips.includes(label)), `${language}: five microphone parts translated`, info.chips)
  const sampleKeys = Object.keys(PARAM_SAMPLES)
  const missing = sampleKeys.filter((key) => info.labels[key] !== PARAM_SAMPLES[key][language])
  check(missing.length === 0, `${language}: microphone settings translated`, missing.map((key) => [key, info.labels[key], PARAM_SAMPLES[key][language]]))
  check(!RAW_KEY.test(info.text), `${language}: no raw keys in microphone kit`, (info.text.match(RAW_KEY) ?? [''])[0])
  check(!/\b(?:undefined|NaN)\b/.test(info.text), `${language}: no broken values in microphone kit`, info.text.slice(0, 160))
  await closeModal(client, '.assembly-modal')
}

const checkPartBuilderTranslations = async (client, language) => {
  await openPartBuilder(client)
  await client.evaluate("(() => { document.querySelector('.part-builder-modal [data-kind=\"printedMicrophone\"]')?.click(); return true })()")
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
  check(Boolean(info), `${language}: microphone part builder opens`)
  if (!info) return
  check(info.head === PART_BUILDER_LABEL[language], `${language}: microphone part builder title translated`, info.head)
  check(PART_CHIPS[language].every((label) => info.chips.includes(label)), `${language}: microphone part chips translated`, info.chips)
  check(info.labels.includes(PARAM_SAMPLES.bodyLength[language]) && info.labels.includes(PARAM_SAMPLES.capsuleDiameter[language]) && info.labels.includes(PARAM_SAMPLES.bodyNoseLength[language]),
    `${language}: microphone part settings translated`, info.labels)
  check(!RAW_KEY.test(info.text), `${language}: no raw keys in microphone part builder`, (info.text.match(RAW_KEY) ?? [''])[0])
  check(!/\b(?:undefined|NaN)\b/.test(info.text), `${language}: no broken values in microphone part builder`, info.text.slice(0, 160))
  await closeModal(client, '.part-builder-modal')
}

let harness
try {
  harness = await startHarness({ prefix: 'symcad-mic' })
  const { client } = harness

  // 1. Latvian: the demo made from sketches opens with all five bodies and sketches.
  await setLanguage(client, 'lv')
  await installErrorCapture(client)
  await enterWorkspace(client)
  await openDemo(client)

  const state = await client.evaluate('(() => { const s = window.symcadDebugState(); return { meshes: [...s], sketches: s.sketches } })()')
  const meshes = state.meshes
  const sketches = state.sketches ?? []
  check(meshes.length === 5, 'demo has 5 microphone bodies', meshes.map((m) => m.name))
  check(sketches.length === 17, 'demo has 17 saved sketches', sketches.length)
  check(meshes.every((m) => m.vertices > 100), 'every microphone body has geometry', meshes.map((m) => [m.name, m.vertices]))
  const byName = (name) => meshes.find((m) => m.name === name)
  check(near(byName('Korpuss')?.size, [0.6, 3.7, 0.6]), 'body is 15 x 92.5 mm', byName('Korpuss')?.size)
  check(near(byName('Pop filtra turētājs')?.size, [1.2, 1.52, 1.2]), 'pop filter holder is 30 x 38 mm', byName('Pop filtra turētājs')?.size)
  check(near(byName('Putu pop filtrs')?.size, [1.0, 0.8, 1.0]), 'foam is 25 x 20 mm', byName('Putu pop filtrs')?.size)
  check(near(byName('Statīva stiprinājums')?.size, [1.32, 0.6, 0.82]), 'tripod adapter is 33 x 15 x 20.5 mm', byName('Statīva stiprinājums')?.size)
  check(near(byName('Mikrofona kapsula')?.size, [0.24, 0.14, 0.24]), 'capsule is 6 x 3.5 mm', byName('Mikrofona kapsula')?.size)
  const treeText = await client.evaluate("document.querySelector('.tree-scroll')?.innerText ?? ''")
  check(['Korpuss', 'Pop filtra turētājs', 'Putu pop filtrs', 'Statīva stiprinājums', 'Mikrofona kapsula'].every((name) => treeText.includes(name)),
    'tree lists all five microphone bodies', treeText.slice(0, 300))
  check(treeText.includes('01 Korpuss') && treeText.includes('17 Kapsula'), 'tree lists the saved sketches', treeText.slice(0, 400))
  check(!RAW_KEY.test(treeText), 'tree has no raw translation keys', (treeText.match(RAW_KEY) ?? [''])[0])

  // 2. Solid ribbon and sketch panel expose Revolve cut.
  await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\"solid\"]')?.click(); return true })()")
  await sleep(400)
  const ribbonLabel = await client.evaluate("(() => { const el = document.querySelector('[data-command=\"revolveCut\"]'); return el?.getAttribute('title') || el?.innerText?.trim() || '' })()")
  check(ribbonLabel === REVOLVE_CUT.lv, 'Solid ribbon has Revolve cut', ribbonLabel)
  await client.evaluate("(() => { document.querySelector('[data-command=\"revolveCut\"]')?.click(); return true })()")
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('.sketch-solid-panel'))"), 'ribbon opens revolve cut panel')
  await sleep(300)
  const selectedOp = await client.evaluate("document.querySelector('.sketch-solid-ops button.on')?.innerText?.trim() ?? ''")
  check(selectedOp === REVOLVE_CUT.lv, 'ribbon selects Revolve cut', selectedOp)
  const ribbonPanel = await client.evaluate("document.querySelector('.sketch-solid-panel')?.innerText ?? ''")
  check(ribbonPanel.includes(CUT_NOTE.lv), 'Revolve cut note is translated in Latvian', ribbonPanel.slice(0, 200))
  check(!RAW_KEY.test(ribbonPanel), 'no raw keys in Revolve cut panel', (ribbonPanel.match(RAW_KEY) ?? [''])[0])
  await closeSketch(client)

  await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\"design\"]')?.click(); return true })()")
  await sleep(300)
  await openSketch(client, '03 Korpuss — kapsulas ligzda')
  await openSolidPanel(client)
  const ops = await client.evaluate("[...document.querySelectorAll('.sketch-solid-ops button')].map((b) => (b.innerText || '').trim())")
  check(ops.includes(REVOLVE_CUT.lv), 'Revolve cut is in the sketch solid panel', ops)
  await client.evaluate(`(() => { [...document.querySelectorAll('.sketch-solid-ops button')].find((b) => (b.innerText || '').trim() === ${JSON.stringify(REVOLVE_CUT.lv)})?.click(); return true })()`)
  await sleep(300)
  const cutPanel = await client.evaluate(`(() => {
    const panel = document.querySelector('.sketch-solid-panel')
    return { text: panel?.innerText ?? '', inputs: panel?.querySelectorAll('input[type=number]').length ?? 0 }
  })()`)
  check(cutPanel.text.includes(CUT_NOTE.lv), 'sketch panel shows the revolve cut note', cutPanel.text.slice(0, 160))
  check(cutPanel.inputs >= 1, 'revolve cut shows angle and axis controls', cutPanel.inputs)
  check(!RAW_KEY.test(cutPanel.text), 'no raw keys in the saved sketch revolve cut panel', (cutPanel.text.match(RAW_KEY) ?? [''])[0])
  await closeSketch(client)

  // 3. Latvian: assembly kit dialog and microphone part builder.
  await checkAssemblyTranslations(client, 'lv')
  await checkPartBuilderTranslations(client, 'lv')

  // 4. Create the microphone assembly from the kit and confirm five editable parts appear.
  await openAssemblyKits(client)
  await client.evaluate("(() => { document.querySelector('.asm-nav-item[data-kit=\"microphone\"]')?.click(); return true })()")
  await sleep(500)
  await client.evaluate("(() => { document.querySelector('[data-action=\"assembly-create\"]')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.assembly-modal'))")), 'assembly created', 30000)
  await sleep(1200)
  const created = await client.evaluate('(() => { const s = window.symcadDebugState(); return [...s] })()')
  check(created.length === 10, 'microphone kit adds 5 editable parts to the demo', created.map((m) => m.name))
  check(created.every((m) => m.vertices > 100), 'every generated microphone part has geometry', created.map((m) => [m.name, m.vertices]))
  const errorsLv = await readErrors(client)
  check(errorsLv.length === 0, 'no console errors in Latvian run', errorsLv.slice(0, 3))

  // 5. All eight languages: Revolve cut, the assembly kit and part builder stay translated.
  for (const language of LANGUAGES) {
    await setLanguage(client, language)
    await installErrorCapture(client)
    await enterWorkspace(client)
    await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\"solid\"]')?.click(); return true })()")
    await sleep(300)
    const label = await client.evaluate("(() => { const el = document.querySelector('[data-command=\"revolveCut\"]'); return el?.getAttribute('title') || el?.innerText?.trim() || '' })()")
    check(label === REVOLVE_CUT[language], `${language}: Revolve cut ribbon label translated`, label)
    await client.evaluate("(() => { document.querySelector('[data-command=\"revolveCut\"]')?.click(); return true })()")
    await waitFor(async () => await client.evaluate("Boolean(document.querySelector('.sketch-solid-panel'))"), `${language}: revolve cut panel`)
    await sleep(300)
    const panel = await client.evaluate("document.querySelector('.sketch-solid-panel')?.innerText ?? ''")
    const selected = await client.evaluate("document.querySelector('.sketch-solid-ops button.on')?.innerText?.trim() ?? ''")
    check(selected === REVOLVE_CUT[language], `${language}: Revolve cut selected in sketch panel`, selected)
    check(panel.includes(CUT_NOTE[language]), `${language}: revolve cut note translated`, panel.slice(0, 180))
    check(!RAW_KEY.test(panel), `${language}: no raw keys in revolve cut panel`, (panel.match(RAW_KEY) ?? [''])[0])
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
