// Browser check for the sketch-built canister cap demo and the canister cap
// part builder in all eight languages.
// Run: node scripts/e2e/cap-from-sketches-check.mjs
import { setTimeout as sleep } from 'node:timers/promises'
import { startHarness } from './harness.mjs'
import { log } from './lib.mjs'

const LANGUAGES = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk']
const PART_BUILDER_LABEL = {
  lv: 'Kanistras vāciņš', en: 'Canister cap', ru: 'Крышка канистры',
  de: 'Kanisterdeckel', uk: 'Кришка каністри', lt: 'Kanistros dangtelis',
  et: 'Kanistri kaas', kk: 'Канистр қақпағы',
}
const PART_CHIPS = {
  lv: ['Vāciņš', 'Atbalsta gredzens'],
  en: ['Cap', 'Support ring'],
  ru: ['Крышка', 'Опорное кольцо'],
  de: ['Deckel', 'Stützring'],
  uk: ['Кришка', 'Опорне кільце'],
  lt: ['Dangtelis', 'Atraminis žiedas'],
  et: ['Kaas', 'Tugirõngas'],
  kk: ['Қақпақ', 'Тіреуіш сақина'],
}
const PARAM_SAMPLES = {
  capDiameter: {
    lv: 'Ārējais diametrs', en: 'Outer diameter', ru: 'Наружный диаметр', de: 'Außendurchmesser',
    uk: 'Зовнішній діаметр', lt: 'Išorinis skersmuo', et: 'Väline läbimõõt', kk: 'Сыртқы диаметрі',
  },
  capHeight: {
    lv: 'Vāciņa augstums', en: 'Cap height', ru: 'Высота крышки', de: 'Deckelhöhe',
    uk: 'Висота кришки', lt: 'Dangtelio aukštis', et: 'Kaane kõrgus', kk: 'Қақпақ биіктігі',
  },
  capWall: {
    lv: 'Sienas biezums', en: 'Wall thickness', ru: 'Толщина стенки', de: 'Wandstärke',
    uk: 'Товщина стінки', lt: 'Sienelės storis', et: 'Seina paksus', kk: 'Қабырға қалыңдығы',
  },
  capFloor: {
    lv: 'Dibena biezums', en: 'Floor thickness', ru: 'Толщина дна', de: 'Bodenstärke',
    uk: 'Товщина дна', lt: 'Dugno storis', et: 'Põhja paksus', kk: 'Түбінің қалыңдығы',
  },
  threadPitch: {
    lv: 'Vītnes solis', en: 'Thread pitch', ru: 'Шаг резьбы', de: 'Gewindesteigung',
    uk: 'Крок різьби', lt: 'Sriegio žingsnis', et: 'Keerme samm', kk: 'Бұранда қадамы',
  },
  threadLength: {
    lv: 'Vītnes garums', en: 'Thread length', ru: 'Длина резьбы', de: 'Gewindelänge',
    uk: 'Довжина різьби', lt: 'Sriegio ilgis', et: 'Keerme pikkus', kk: 'Бұранда ұзындығы',
  },
  threadDepth: {
    lv: 'Vītnes dziļums', en: 'Thread depth', ru: 'Глубина резьбы', de: 'Gewindetiefe',
    uk: 'Глибина різьби', lt: 'Sriegio gylis', et: 'Keerme sügavus', kk: 'Бұранда тереңдігі',
  },
  capThreadWidth: {
    lv: 'Vītnes zoba platums', en: 'Thread tooth width', ru: 'Ширина витка резьбы', de: 'Gewindezahnbreite',
    uk: 'Ширина витка різьби', lt: 'Sriegio danties plotis', et: 'Keerme hamba laius', kk: 'Бұранда тісінің ені',
  },
  capRibs: {
    lv: 'Ribu skaits', en: 'Grip rib count', ru: 'Количество рёбер', de: 'Anzahl der Griffrippen',
    uk: 'Кількість ребер', lt: 'Ribų skaičius', et: 'Ribide arv', kk: 'Қырлар саны',
  },
  capRibDiameter: {
    lv: 'Ribu diametrs', en: 'Grip rib diameter', ru: 'Диаметр ребра', de: 'Griffrippen-Durchmesser',
    uk: 'Діаметр ребра', lt: 'Ribos skersmuo', et: 'Ribi läbimõõt', kk: 'Қыр диаметрі',
  },
  capBossDiameter: {
    lv: 'Centrēšanas cilindra diametrs', en: 'Centring boss diameter', ru: 'Диаметр центрирующего буртика', de: 'Zentrierbund-Durchmesser',
    uk: 'Діаметр центрувального буртика', lt: 'Centravimo cilindro skersmuo', et: 'Tsentreerimissilindri läbimõõt', kk: 'Орталықтау цилиндрінің диаметрі',
  },
  capBossWall: {
    lv: 'Centrēšanas cilindra sienas biezums', en: 'Centring boss wall', ru: 'Толщина стенки буртика', de: 'Zentrierbund-Wandstärke',
    uk: 'Товщина стінки буртика', lt: 'Centravimo cilindro sienelės storis', et: 'Tsentreerimissilindri seina paksus', kk: 'Орталықтау цилиндрі қабырғасының қалыңдығы',
  },
  capBossHeight: {
    lv: 'Centrēšanas cilindra augstums', en: 'Centring boss height', ru: 'Высота центрирующего буртика', de: 'Zentrierbund-Höhe',
    uk: 'Висота центрувального буртика', lt: 'Centravimo cilindro aukštis', et: 'Tsentreerimissilindri kõrgus', kk: 'Орталықтау цилиндрінің биіктігі',
  },
  capSupportWall: {
    lv: 'Atbalsta gredzena biezums', en: 'Support ring wall', ru: 'Толщина опорного кольца', de: 'Stützring-Wandstärke',
    uk: 'Товщина опорного кільця', lt: 'Atraminio žiedo storis', et: 'Tugirõnga paksus', kk: 'Тіреуіш сақинаның қалыңдығы',
  },
  capSupportSlots: {
    lv: 'Atbalsta spraugu skaits', en: 'Support slot count', ru: 'Количество прорезей', de: 'Anzahl der Stützschlitze',
    uk: 'Кількість прорізів', lt: 'Atraminių plyšių skaičius', et: 'Tugipilude arv', kk: 'Тіреуіш ойықтар саны',
  },
  capSupportSlotWidth: {
    lv: 'Atbalsta spraugas platums', en: 'Support slot width', ru: 'Ширина прорези', de: 'Stützschlitzbreite',
    uk: 'Ширина прорізу', lt: 'Atraminio plyšio plotis', et: 'Tugipilu laius', kk: 'Тіреуіш ойық ені',
  },
}
const BODY_NAMES = ['Vāciņš', 'Vītne', 'Atbalsts']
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
  await client.evaluate("(() => { window.symcadDebugOpen('demo/Kanistras_vacins_no_skicem.symcad'); return true })()")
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

const closeSketch = async (client) => {
  await client.evaluate("(() => { const icons = [...document.querySelectorAll('.sketch-head-actions .sketch-icon')]; icons[icons.length - 1]?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.sketch-canvas'))")), 'sketch closed')
  await sleep(300)
}

const installErrorCapture = async (client) => {
  await client.evaluate(`(() => {
    window.__capErrors = []
    const push = (value) => window.__capErrors.push(String(value).replace(/\\s+/g, ' ').slice(0, 300))
    const original = console.error
    console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => push(event.message))
    window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
    return true
  })()`)
}
const readErrors = async (client) => (await client.evaluate('(window.__capErrors || []).slice()')).filter((message) => !NOISE.test(message))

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

const readPartBuilder = async (client) => client.evaluate(`(() => {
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

const checkPartBuilderTranslations = async (client, language) => {
  await openPartBuilder(client)
  await client.evaluate("(() => { document.querySelector('.part-builder-modal [data-kind=\"printedCap\"]')?.click(); return true })()")
  await sleep(600)
  const body = await readPartBuilder(client)
  check(Boolean(body), `${language}: canister cap part builder opens`)
  if (body) {
    check(body.head === PART_BUILDER_LABEL[language], `${language}: canister cap part builder title translated`, body.head)
    check(PART_CHIPS[language].every((label) => body.chips.includes(label)), `${language}: canister cap part chips translated`, body.chips)
    check(!RAW_KEY.test(body.text), `${language}: no raw keys in canister cap body`, (body.text.match(RAW_KEY) ?? [''])[0])
    check(!/\b(?:undefined|NaN)\b/.test(body.text), `${language}: no broken values in canister cap body`, body.text.slice(0, 160))
  }
  await client.evaluate("(() => { const modal = document.querySelector('.part-builder-modal'); const chips = [...modal.querySelectorAll('.pb-content .pb-chips button')]; chips[1]?.click(); return true })()")
  await sleep(600)
  const support = await readPartBuilder(client)
  check(Boolean(support), `${language}: support ring part opens`)
  if (support) {
    check(!RAW_KEY.test(support.text), `${language}: no raw keys in support ring`, (support.text.match(RAW_KEY) ?? [''])[0])
    check(!/\b(?:undefined|NaN)\b/.test(support.text), `${language}: no broken values in support ring`, support.text.slice(0, 160))
  }
  const allLabels = [...(body?.labels ?? []), ...(support?.labels ?? [])]
  const missing = Object.keys(PARAM_SAMPLES).filter((key) => !allLabels.includes(PARAM_SAMPLES[key][language]))
  check(missing.length === 0, `${language}: all 16 canister cap settings translated`, missing.map((key) => [key, PARAM_SAMPLES[key][language]]))
  await closeModal(client, '.part-builder-modal')
}

let harness
try {
  harness = await startHarness({ prefix: 'symcad-cap' })
  const { client } = harness

  // 1. Latvian: the demo made from sketches opens with three bodies and ten sketches.
  await setLanguage(client, 'lv')
  await installErrorCapture(client)
  await enterWorkspace(client)
  await openDemo(client)

  const state = await client.evaluate('(() => { const s = window.symcadDebugState(); return { meshes: [...s], sketches: s.sketches } })()')
  const meshes = state.meshes
  const sketches = state.sketches ?? []
  check(meshes.length === 3, 'demo has 3 canister cap bodies', meshes.map((m) => m.name))
  check(sketches.length === 10, 'demo has 10 saved sketches', sketches.length)
  check(BODY_NAMES.every((name) => meshes.some((mesh) => mesh.name === name)), 'all canister cap body names are present', meshes.map((m) => m.name))
  check(meshes.every((mesh) => mesh.vertices > 100), 'every cap body has geometry', meshes.map((m) => [m.name, m.vertices]))
  check(meshes.every((mesh) => mesh.sketchSource && sketches.some((sketch) => sketch.id === mesh.sketchSource)),
    'every cap body is linked to a saved sketch', meshes.map((m) => [m.name, m.sketchSource]))
  check(sketches.every((sketch) => (sketch.entities?.length ?? 0) > 0), 'every saved sketch has drawn geometry', sketches.map((sketch) => [sketch.name, sketch.entities?.length]))
  const byName = (name) => meshes.find((mesh) => mesh.name === name)
  check(near(byName('Vāciņš')?.size, [66.08 / 25, 22 / 25, 66.54 / 25], 0.1), 'cap shell with ribs is about 66 x 22 mm', byName('Vāciņš')?.size)
  check(near(byName('Vītne')?.size, [58 / 25, 21.83 / 25, 58 / 25], 0.08), 'internal thread spans the Ø58 mm ridge diameter', byName('Vītne')?.size)
  check(near(byName('Atbalsts')?.size, [14.5 / 25, 13 / 25, 14.5 / 25], 0.08), 'support ring is Ø14.5 x 13 mm', byName('Atbalsts')?.size)
  check(byName('Atbalsts')?.min?.[1] > 0.3 && byName('Atbalsts')?.min?.[1] < 0.45, 'support ring sits above the floor inside the cap', byName('Atbalsts')?.min)
  const treeText = await client.evaluate("document.querySelector('.tree-scroll')?.innerText ?? ''")
  check(BODY_NAMES.every((name) => treeText.includes(name)), 'tree lists all three cap bodies', treeText.slice(0, 300))
  check(treeText.includes('01 Vāciņš') && treeText.includes('10 Atbalsts'), 'tree lists the saved sketches', treeText.slice(0, 400))
  check(!RAW_KEY.test(treeText), 'tree has no raw translation keys', (treeText.match(RAW_KEY) ?? [''])[0])

  // 2. Design tab: the saved sketches open in the sketch editor.
  await openSketch(client, '07 Vītne — zoba profils')
  const sketchInfo = await client.evaluate("({ canvas: Boolean(document.querySelector('.sketch-canvas')), text: document.querySelector('.sketch-head')?.innerText ?? '' })")
  check(sketchInfo.canvas && !RAW_KEY.test(sketchInfo.text), 'thread profile sketch opens in Design tab', sketchInfo.text.slice(0, 160))
  await closeSketch(client)
  await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\"design\"]')?.click(); return true })()")
  await sleep(250)

  // 3. Latvian: part builder translations and creating the cap from the builder.
  await checkPartBuilderTranslations(client, 'lv')
  await openPartBuilder(client)
  await client.evaluate("(() => { document.querySelector('.part-builder-modal [data-kind=\"printedCap\"]')?.click(); return true })()")
  await sleep(500)
  const labelsLv = await readPartBuilder(client)
  check(labelsLv?.head === PART_BUILDER_LABEL.lv, 'lv: canister cap part builder opens for creation', labelsLv?.head)
  await client.evaluate("(() => { document.querySelector('.part-builder-modal [data-command=\"pbCreate\"]')?.click(); return true })()")
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh').length")) > 13, 'cap part created', 30000)
  await sleep(1200)
  const created = await client.evaluate('(() => { const s = window.symcadDebugState(); return [...s] })()')
  const generated = created.filter((mesh) => !BODY_NAMES.includes(mesh.name))
  check(generated.length === 1, 'part builder adds one editable canister cap', created.map((mesh) => mesh.name))
  check((generated[0]?.vertices ?? 0) > 100, 'generated canister cap has geometry', generated.map((mesh) => [mesh.name, mesh.vertices, mesh.size]))
  check(near(generated[0]?.size, [66.08, 22, 66.54], 0.6), 'generated canister cap size matches the video dimensions', generated[0]?.size)
  const errorsLv = await readErrors(client)
  check(errorsLv.length === 0, 'no console errors in Latvian run', errorsLv.slice(0, 3))

  // 4. All eight languages: the canister cap part builder stays translated.
  for (const language of LANGUAGES) {
    await setLanguage(client, language)
    await installErrorCapture(client)
    await enterWorkspace(client)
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
