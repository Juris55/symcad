// Browser check for the sketch-built mini tripod demo, the tripod assembly kit
// and the tripod part builder in all eight languages.
// Run: node scripts/e2e/tripod-from-sketches-check.mjs
import { setTimeout as sleep } from 'node:timers/promises'
import { startHarness } from './harness.mjs'
import { log } from './lib.mjs'

const LANGUAGES = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk']
const KIT_LABEL = {
  lv: 'Mini fotostatīvs', en: 'Mini camera tripod', ru: 'Мини-штатив для камеры',
  de: 'Mini-Kamerastativ', uk: 'Міні-штатив для камери', lt: 'Mini foto stovas',
  et: 'Mini kaamerastatiiv', kk: 'Мини камера штативі',
}
const PART_CHIPS = {
  lv: ['Korpuss', 'Kāja', 'Pēdas uzgalis', 'Stienis', 'Galva', 'Skrūves turētājs', '1/4" skrūve'],
  en: ['Housing', 'Leg', 'Foot cap', 'Pin', 'Head', 'Screw mount', '1/4" screw'],
  ru: ['Корпус', 'Ножка', 'Колпачок', 'Штырь', 'Головка', 'Крепление винта', 'Винт 1/4"'],
  de: ['Körper', 'Bein', 'Fußkappe', 'Stift', 'Kopf', 'Schraubenhalter', '1/4"-Schraube'],
  uk: ['Корпус', 'Ніжка', 'Ковпачок', 'Штир', 'Головка', 'Кріплення гвинта', 'Гвинт 1/4"'],
  lt: ['Korpusas', 'Koja', 'Pėdutės gaubtelis', 'Štiftas', 'Galvutė', 'Varžto laikiklis', '1/4" varžtas'],
  et: ['Korpus', 'Jalg', 'Jalamüts', 'Tihvt', 'Pea', 'Kruvi hoidik', '1/4" kruvi'],
  kk: ['Корпус', 'Аяқ', 'Башпай қалпағы', 'Тірек', 'Бас', 'Бұранда ұстағышы', '1/4" бұрандасы'],
}
const PART_BUILDER_LABEL = {
  lv: '3D drukas statīvs', en: '3D print tripod', ru: 'Штатив для 3D-печати',
  de: '3D-Druck-Stativ', uk: 'Штатив для 3D-друку', lt: '3D spausdinamas stovas',
  et: '3D-printimise statiiv', kk: '3D басып шығару штативі',
}
const PARAM_SAMPLES = {
  legCount: {
    lv: 'Kāju skaits', en: 'Leg count', ru: 'Количество ножек', de: 'Beinzahl',
    uk: 'Кількість ніжок', lt: 'Kojų skaičius', et: 'Jalgade arv', kk: 'Аяқтар саны',
  },
  housingDiameter: {
    lv: 'Korpusa diametrs', en: 'Housing diameter', ru: 'Диаметр корпуса', de: 'Körperdurchmesser',
    uk: 'Діаметр корпусу', lt: 'Korpuso skersmuo', et: 'Korpuse läbimõõt', kk: 'Корпус диаметрі',
  },
  housingLength: {
    lv: 'Korpusa garums', en: 'Housing length', ru: 'Длина корпуса', de: 'Körperlänge',
    uk: 'Довжина корпусу', lt: 'Korpuso ilgis', et: 'Korpuse pikkus', kk: 'Корпус ұзындығы',
  },
  legLength: {
    lv: 'Kājas garums', en: 'Leg length', ru: 'Длина ножки', de: 'Beinlänge',
    uk: 'Довжина ніжки', lt: 'Kojos ilgis', et: 'Jala pikkus', kk: 'Аяқ ұзындығы',
  },
  legSpread: {
    lv: 'Kāju izvēršanas leņķis', en: 'Leg spread angle', ru: 'Угол раскрытия ножек', de: 'Beinspreizwinkel',
    uk: 'Кут розкриття ніжок', lt: 'Kojų išskleidimo kampas', et: 'Jalgade avanemisnurk', kk: 'Аяқтардың ашылу бұрышы',
  },
  footDiameter: {
    lv: 'Pēdas uzgaļa diametrs', en: 'Foot cap diameter', ru: 'Диаметр колпачка', de: 'Fußkappendurchmesser',
    uk: 'Діаметр ковпачка', lt: 'Pėdutės gaubtelio skersmuo', et: 'Jalamütsi läbimõõt', kk: 'Башпай қалпағының диаметрі',
  },
  headBlockHeight: {
    lv: 'Galvas augstums', en: 'Head height', ru: 'Высота головки', de: 'Kopfhöhe',
    uk: 'Висота головки', lt: 'Galvutės aukštis', et: 'Pea kõrgus', kk: 'Бас биіктігі',
  },
  housingFloor: {
    lv: 'Korpusa dibens', en: 'Housing floor', ru: 'Дно корпуса', de: 'Körperboden',
    uk: 'Дно корпусу', lt: 'Korpuso dugnas', et: 'Korpuse põhi', kk: 'Корпус түбі',
  },
  legRibWidth: {
    lv: 'Kājas ribas platums', en: 'Leg rib width', ru: 'Ширина ребра ножки', de: 'Beinrippenbreite',
    uk: 'Ширина ребра ніжки', lt: 'Kojos briaunos plotis', et: 'Jala ribi laius', kk: 'Аяқ қабырғасының ені',
  },
  headPlateThickness: {
    lv: 'Galvas plāksnes biezums', en: 'Head plate thickness', ru: 'Толщина пластины головки', de: 'Kopfplattenstärke',
    uk: 'Товщина пластини головки', lt: 'Galvutės plokštelės storis', et: 'Pea plaadi paksus', kk: 'Бас пластинасының қалыңдығы',
  },
  mountWallRadius: {
    lv: 'Turētāja līknes rādiuss', en: 'Retainer curve radius', ru: 'Радиус изгиба держателя', de: 'Halter-Krümmungsradius',
    uk: 'Радіус вигину тримача', lt: 'Laikiklio kreivės spindulys', et: 'Hoidiku kõverusraadius', kk: 'Ұстағыш қисықтық радиусы',
  },
  knobTeeth: {
    lv: 'Roktura rievu skaits', en: 'Knob knurl teeth', ru: 'Число рифлений барашка', de: 'Rändelscheibe-Riffelzahl',
    uk: 'Кількість рифлень', lt: 'Rumbelės rievelių skaičius', et: 'Nupu rihvide arv', kk: 'Бұрама бас ойықтарының саны',
  },
  boltCenterHole: {
    lv: 'Skrūves centrālais caurums', en: 'Screw centre hole', ru: 'Центральное отверстие винта', de: 'Schrauben-Mittelloch',
    uk: 'Центральний отвір гвинта', lt: 'Varžto centrinė anga', et: 'Kruvi keskava', kk: 'Бұранданың орталық тесігі',
  },
}
const BODY_NAMES = ['Korpuss', 'Kāja 1', 'Kāja 2', 'Kāja 3', 'Pēda 1', 'Pēda 2', 'Pēda 3', 'Stienis', 'Galva', 'Skrūves turētājs', '1/4" skrūve']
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
  await client.evaluate("(() => { window.symcadDebugOpen('demo/Mini_stativs_no_skicem.symcad'); return true })()")
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh').length")) >= 37, 'demo loaded', 30000)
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

const closeSketch = async (client) => {
  await client.evaluate("(() => { const icons = [...document.querySelectorAll('.sketch-head-actions .sketch-icon')]; icons[icons.length - 1]?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.sketch-canvas'))")), 'sketch closed')
  await sleep(300)
}

const installErrorCapture = async (client) => {
  await client.evaluate(`(() => {
    window.__tripodErrors = []
    const push = (value) => window.__tripodErrors.push(String(value).replace(/\\s+/g, ' ').slice(0, 300))
    const original = console.error
    console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => push(event.message))
    window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
    return true
  })()`)
}
const readErrors = async (client) => (await client.evaluate('(window.__tripodErrors || []).slice()')).filter((message) => !NOISE.test(message))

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
  await client.evaluate("(() => { document.querySelector('.asm-nav-item[data-kit=\"tripod\"]')?.click(); return true })()")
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
  check(Boolean(info), `${language}: tripod assembly kit opens`)
  if (!info) return
  check(info.title === KIT_LABEL[language], `${language}: tripod kit title translated`, info.title)
  check(info.chips.length === 11 && PART_CHIPS[language].every((label) => info.chips.includes(label)),
    `${language}: tripod parts translated (11 parts)`, info.chips)
  const missing = Object.keys(PARAM_SAMPLES).filter((key) => info.labels[key] !== PARAM_SAMPLES[key][language])
  check(missing.length === 0, `${language}: tripod kit settings translated`, missing.map((key) => [key, info.labels[key], PARAM_SAMPLES[key][language]]))
  check(!RAW_KEY.test(info.text), `${language}: no raw keys in tripod kit`, (info.text.match(RAW_KEY) ?? [''])[0])
  check(!/\b(?:undefined|NaN)\b/.test(info.text), `${language}: no broken values in tripod kit`, info.text.slice(0, 160))
  await closeModal(client, '.assembly-modal')
}

const checkPartBuilderTranslations = async (client, language) => {
  await openPartBuilder(client)
  await client.evaluate("(() => { document.querySelector('.part-builder-modal [data-kind=\"printedTripod\"]')?.click(); return true })()")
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
  check(Boolean(info), `${language}: tripod part builder opens`)
  if (!info) return
  check(info.head === PART_BUILDER_LABEL[language], `${language}: tripod part builder title translated`, info.head)
  check(PART_CHIPS[language].every((label) => info.chips.includes(label)), `${language}: tripod part chips translated`, info.chips)
  check(info.labels.includes(PARAM_SAMPLES.legCount[language]) && info.labels.includes(PARAM_SAMPLES.housingDiameter[language]) && info.labels.includes(PARAM_SAMPLES.housingLength[language]) && info.labels.includes(PARAM_SAMPLES.housingFloor[language]),
    `${language}: tripod part settings translated`, info.labels)
  await client.evaluate(`(() => {
    const button = [...document.querySelectorAll('.part-builder-modal .pb-content .pb-chips button')].find((el) => (el.innerText || '').trim() === ${JSON.stringify(PART_CHIPS[language][6])})
    button?.click()
    return Boolean(button)
  })()`)
  await sleep(450)
  const screwInfo = await client.evaluate(`(() => {
    const modal = document.querySelector('.part-builder-modal')
    if (!modal) return null
    const labels = [...modal.querySelectorAll('.pb-fields .pb-field > span:first-child')].map((span) => (span.innerText || '').trim())
    return { text: modal.innerText, labels }
  })()`)
  check(Boolean(screwInfo) && screwInfo.labels.includes(PARAM_SAMPLES.knobTeeth[language]) && screwInfo.labels.includes(PARAM_SAMPLES.boltCenterHole[language]),
    `${language}: tripod screw settings translated`, screwInfo?.labels)
  check(Boolean(screwInfo) && !RAW_KEY.test(screwInfo.text) && !/\b(?:undefined|NaN)\b/.test(screwInfo.text),
    `${language}: tripod screw part builder clean`, screwInfo?.text.slice(0, 160))
  check(!RAW_KEY.test(info.text), `${language}: no raw keys in tripod part builder`, (info.text.match(RAW_KEY) ?? [''])[0])
  check(!/\b(?:undefined|NaN)\b/.test(info.text), `${language}: no broken values in tripod part builder`, info.text.slice(0, 160))
  await closeModal(client, '.part-builder-modal')
}

let harness
try {
  harness = await startHarness({ prefix: 'symcad-tripod' })
  const { client } = harness

  // 1. Latvian: the demo made from sketches opens with all eleven bodies and twenty-six sketches.
  await setLanguage(client, 'lv')
  await installErrorCapture(client)
  await enterWorkspace(client)
  await openDemo(client)

  const state = await client.evaluate('(() => { const s = window.symcadDebugState(); return { meshes: [...s], sketches: s.sketches } })()')
  const meshes = state.meshes
  const sketches = state.sketches ?? []
  check(meshes.length === 11, 'demo has 11 tripod bodies', meshes.map((m) => m.name))
  check(sketches.length === 26, 'demo has 26 saved sketches', sketches.length)
  check(BODY_NAMES.every((name) => meshes.some((mesh) => mesh.name === name)), 'all tripod body names are present', meshes.map((m) => m.name))
  check(meshes.every((mesh) => mesh.vertices > 100), 'every tripod body has geometry', meshes.map((m) => [m.name, m.vertices]))
  check(meshes.every((mesh) => mesh.sketchSource && sketches.some((sketch) => sketch.id === mesh.sketchSource)),
    'every tripod body is linked to a saved sketch', meshes.map((m) => [m.name, m.sketchSource]))
  check(sketches.every((sketch) => (sketch.entities?.length ?? 0) > 0), 'every saved sketch has drawn geometry', sketches.map((sketch) => [sketch.name, sketch.entities?.length]))
  const byName = (name) => meshes.find((mesh) => mesh.name === name)
  check(near(byName('Korpuss')?.size, [1.6184, 2.88, 1.8688]), 'housing is about 40.5 x 72 x 46.7 mm', byName('Korpuss')?.size)
  check(near(byName('Kāja 1')?.size, [0.44, 2.98, 0.208]), 'leg is 11 x 74.5 x 5.2 mm', byName('Kāja 1')?.size)
  check(near(byName('Pēda 1')?.size, [0.6, 0.5, 0.6]), 'foot cap is 15 x 12.5 mm', byName('Pēda 1')?.size)
  check(near(byName('Stienis')?.size, [0.548, 2.964, 0.548]), 'pin is 13.7 x 74.1 mm', byName('Stienis')?.size)
  check(near(byName('Galva')?.size, [1.6, 0.76, 0.8]), 'head is 40 x 19 x 20 mm', byName('Galva')?.size)
  check(near(byName('Skrūves turētājs')?.size, [1.6, 0.3992, 0.8]), 'screw retainer is 40 x 10 x 20 mm', byName('Skrūves turētājs')?.size)
  check(near(byName('1/4" skrūve')?.size, [1.1344, 0.636, 1.1336]), '1/4 inch screw is 28.4 x 15.9 mm', byName('1/4" skrūve')?.size)
  check(['Kāja 1', 'Kāja 2', 'Kāja 3'].every((name) => near(byName(name)?.rotation, [0, (Number(name.slice(-1)) - 1) * 120, 38], 0.1)),
    'three legs are rotated and spread around the housing', ['Kāja 1', 'Kāja 2', 'Kāja 3'].map((name) => [name, byName(name)?.rotation]))
  check(['Pēda 1', 'Pēda 2', 'Pēda 3'].every((name) => Math.abs((byName(name)?.position?.[1] ?? 1) + (byName(name)?.min?.[1] ?? 1)) < 0.03),
    'foot caps rest on the ground', ['Pēda 1', 'Pēda 2', 'Pēda 3'].map((name) => [byName(name)?.position?.[1], byName(name)?.min?.[1]]))
  const treeText = await client.evaluate("document.querySelector('.tree-scroll')?.innerText ?? ''")
  check(BODY_NAMES.every((name) => treeText.includes(name)), 'tree lists all eleven tripod bodies', treeText.slice(0, 300))
  check(treeText.includes('01 Korpuss') && treeText.includes('26 Skrūve'), 'tree lists the saved sketches', treeText.slice(0, 400))
  check(!RAW_KEY.test(treeText), 'tree has no raw translation keys', (treeText.match(RAW_KEY) ?? [''])[0])

  // 2. Design tab: the saved sketches open in the sketch editor.
  await openSketch(client, '07 Kāja — profils')
  const sketchInfo = await client.evaluate("({ canvas: Boolean(document.querySelector('.sketch-canvas')), text: document.querySelector('.sketch-head')?.innerText ?? '' })")
  check(sketchInfo.canvas && !RAW_KEY.test(sketchInfo.text), 'leg sketch opens in Design tab', sketchInfo.text.slice(0, 160))
  await closeSketch(client)
  await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\"design\"]')?.click(); return true })()")
  await sleep(250)

  // 3. Latvian: assembly kit dialog and tripod part builder.
  await checkAssemblyTranslations(client, 'lv')
  await checkPartBuilderTranslations(client, 'lv')

  // 4. Create the tripod assembly from the kit and confirm eleven new editable parts appear.
  await openAssemblyKits(client)
  await client.evaluate("(() => { document.querySelector('.asm-nav-item[data-kit=\"tripod\"]')?.click(); return true })()")
  await sleep(500)
  await client.evaluate("(() => { document.querySelector('[data-action=\"assembly-create\"]')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.assembly-modal'))")), 'tripod assembly created', 30000)
  await sleep(1500)
  const created = await client.evaluate('(() => { const s = window.symcadDebugState(); return [...s] })()')
  check(created.length === 22, 'tripod kit adds 11 editable parts to the demo', created.length)
  check(created.every((mesh) => mesh.vertices > 100), 'every generated tripod part has geometry', created.map((mesh) => [mesh.name, mesh.vertices]).slice(11))
  const errorsLv = await readErrors(client)
  check(errorsLv.length === 0, 'no console errors in Latvian run', errorsLv.slice(0, 3))

  // 5. All eight languages: the assembly kit and part builder stay translated.
  for (const language of LANGUAGES) {
    await setLanguage(client, language)
    await installErrorCapture(client)
    await enterWorkspace(client)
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
