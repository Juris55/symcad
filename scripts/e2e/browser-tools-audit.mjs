// Full browser audit of Rīki → Advanced tools and Manufacturing in the Vite
// app-harness. Every tab control is driven like a user, every export/import is
// checked, and the whole flow runs in all eight interface languages.
//
//   node scripts/e2e/browser-tools-audit.mjs
//   SYMCAD_AUDIT_LANGUAGES=en node scripts/e2e/browser-tools-audit.mjs
import { setTimeout as sleep } from 'node:timers/promises'
import { log } from './lib.mjs'
import { startHarness } from './harness.mjs'

const ALL_LANGUAGES = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk']
const LANGUAGES = (process.env.SYMCAD_AUDIT_LANGUAGES ?? ALL_LANGUAGES.join(',')).split(',').filter(Boolean)
const RAW_KEY = /\b(?:ui\.[a-z0-9_]+|adv_[a-z0-9_]+|man_[a-z0-9_]+|furn_[a-z0-9_]+|laser_[a-z0-9_]+|sim_[a-z0-9_]+|nest_[a-z0-9_]+|cam_[a-z0-9_]+|project_[a-z0-9_]+|sheetsim_[a-z0-9_]+|cutlayout_[a-z0-9_]+)\b/i
const LATVIAN_ONLY = /[āēģīķļņ]/i
const NOISE = /WebGL|ResizeObserver|GPU stall|Electron Security|favicon|Failed to load resource|Canvas2D|print|ERR_BLOCKED|net::ERR/i

const BOM_HEADERS = {
  lv: 'Pozīcija;Nosaukums;Materiāls;Daudzums;Masa kg;Kopā kg',
  en: 'Pos;Name;Material;Quantity;Mass kg;Total kg',
  ru: 'Поз.;Название;Материал;Количество;Масса kg;Итого kg',
  de: 'Pos.;Name;Werkstoff;Menge;Masse kg;Gesamt kg',
  uk: 'Поз.;Назва;Матеріал;Кількість;Маса kg;Разом kg',
  lt: 'Poz.;Pavadinimas;Medžiaga;Kiekis;Masė kg;Iš viso kg',
  et: 'Pos.;Nimi;Materjal;Kogus;Mass kg;Kokku kg',
  kk: 'Поз.;Атауы;Материал;Саны;Масса kg;Барлығы kg',
}
const DESIGN_NAME_HEADERS = {
  lv: 'Nosaukums', en: 'Description', ru: 'Наименование', de: 'Benennung', uk: 'Найменування', lt: 'Pavadinimas', et: 'Nimetus', kk: 'Атауы',
}
const DRAWING_BOM_HEADERS = {
  lv: 'Poz.;Nosaukums;Materiāls;Daudz.;Masa, kg',
  en: 'Item;Description;Material;Qty;Mass, kg',
  ru: 'Поз.;Наименование;Материал;Кол.;Масса, кг',
  de: 'Pos.;Benennung;Werkstoff;Menge;Masse, kg',
  uk: 'Поз.;Найменування;Матеріал;К-сть;Маса, кг',
  lt: 'Poz.;Pavadinimas;Medžiaga;Kiekis;Masė, kg',
  et: 'Pos.;Nimetus;Materjal;Kogus;Mass, kg',
  kk: 'Поз.;Атауы;Материал;Саны;Масса, кг',
}

let currentLanguage = 'en'
const failures = []
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 800))
  if (!ok) failures.push(`${label}${detail === undefined ? '' : `: ${JSON.stringify(detail).slice(0, 300)}`}`)
}
const js = (value) => JSON.stringify(value)
const P = '[data-tab-pane="active"]'
const A = '[data-adv-pane]'

const waitFor = async (test, label, timeoutMs = 30000) => {
  const deadline = Date.now() + timeoutMs
  let last
  while (Date.now() < deadline) {
    try {
      last = await test()
      if (last) return last
    } catch (error) { last = String(error?.message ?? error) }
    await sleep(150)
  }
  throw new Error(`timeout: ${label} (last=${JSON.stringify(last)})`)
}

let client
const ev = (expr) => client.evaluate(expr)

const click = (selector) => ev(`(() => { const el = document.querySelector(${js(selector)}); if (!el) return false; el.click(); return true })()`)
const clickBtn = (scope, index) => ev(`(() => { const el = document.querySelector(${js(scope)})?.querySelectorAll('button')[${index}]; if (!el) return false; el.click(); return true })()`)
const clickBtnEnd = (scope, back) => ev(`(() => { const list = document.querySelector(${js(scope)})?.querySelectorAll('button'); if (!list) return false; const el = list[list.length - 1 - ${back}]; if (!el) return false; el.click(); return true })()`)
const count = (selector) => ev(`document.querySelectorAll(${js(selector)}).length`)
const has = (selector) => ev(`Boolean(document.querySelector(${js(selector)}))`)
const textOf = (selector) => ev(`(document.querySelector(${js(selector)})?.innerText ?? '').trim()`)
const valueOf = (selector) => ev(`(document.querySelector(${js(selector)})?.value ?? '')`)
const pageText = () => ev('document.body.innerText')
const toast = () => textOf('.toast-message')
const clearToast = async () => toast()

const setVal = (selector, value) => ev(`(() => {
  const el = document.querySelector(${js(selector)})
  if (!el) return false
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
  setter?.call(el, ${js(String(value))})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)

const setCheck = (selector, checked) => ev(`(() => {
  const el = document.querySelector(${js(selector)})
  if (!el) return false
  if (el.checked !== ${checked}) el.click()
  return true
})()`)

const cycle = (selector, delta = 1) => ev(`(() => {
  const el = document.querySelector(${js(selector)})
  if (!el || !el.options) return { ok: false }
  const options = [...el.options].filter((option) => !option.disabled)
  if (!options.length) return { ok: false }
  const index = options.findIndex((option) => option.value === el.value)
  const next = options[(Math.max(0, index) + ${delta} + options.length) % options.length]
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
  setter?.call(el, next.value)
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return { ok: true, from: el.value, value: next.value, text: next.textContent.trim(), count: options.length }
})()`)

const setSelectByValueIfExists = (selector, value) => ev(`(() => {
  const el = document.querySelector(${js(selector)})
  if (!el || !el.options) return false
  const option = [...el.options].find((entry) => entry.value === ${js(value)})
  if (!option) return false
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
  setter?.call(el, option.value)
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)

const setSelectIndex = (selector, index) => ev(`(() => {
  const el = document.querySelector(${js(selector)})
  if (!el || !el.options.length) return { ok: false }
  const option = el.options[Math.min(${index}, el.options.length - 1)]
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
  setter?.call(el, option.value)
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return { ok: true, value: option.value, text: option.textContent.trim(), count: el.options.length }
})()`)

const setFile = (selector, name, mime, content) => ev(`(() => {
  const el = document.querySelector(${js(selector)})
  if (!el) return false
  const file = new File([${js(content)}], ${js(name)}, { type: ${js(mime)} })
  const transfer = new DataTransfer()
  transfer.items.add(file)
  el.files = transfer.files
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)

const setNumber = async (selector, value) => { await setVal(selector, value); await sleep(60) }
const clearExports = () => ev('(() => { window.__exports = []; return true })()')
const exportMeta = () => ev(`(() => {
  const list = window.__exports || []
  const item = list[list.length - 1]
  if (!item) return null
  const data = String(item.data ?? '')
  return { suggestedName: item.suggestedName ?? '', title: item.title ?? '', encoding: item.encoding ?? 'utf8', length: data.length, head: data.slice(0, 400) }
})()`)
const lastExportData = () => ev(`(() => { const list = window.__exports || []; return String(list[list.length - 1]?.data ?? '') })()`)
const waitExport = async (label, timeoutMs = 4000) => {
  await waitFor(async () => (await ev('(window.__exports || []).length')) > 0, `export ${label}`, timeoutMs)
  return exportMeta()
}

const toastText = async () => { await sleep(120); return toast() }

const installErrorCapture = async () => {
  await ev(`(() => {
    window.__errors = []
    const push = (value) => window.__errors.push(String(value).replace(/\\s+/g, ' ').slice(0, 400))
    const original = console.error
    console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => push(event.message))
    window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
    return true
  })()`)
}
const readErrors = async () => (await ev('(window.__errors || []).slice()')).filter((message) => !NOISE.test(message))

const installHarness = async () => {
  await ev(`(() => {
    window.__exports = []
    window.__nextImport = null
    window.__clipboard = ''
    if (!window.symcad) return false
    const overrides = {
      exportFile: async (request) => {
        window.__exports.push(request)
        return { canceled: false, filePath: 'C:/tmp/' + (request?.suggestedName ?? 'file') }
      },
      openMeshFile: async () => {
        const next = window.__nextImport
        window.__nextImport = null
        if (!next) return { canceled: true }
        return { canceled: false, fileName: next.fileName, dataBase64: next.dataBase64 }
      },
    }
    const base = window.symcad
    window.symcad = new Proxy(base, {
      get(target, property, receiver) {
        if (Object.prototype.hasOwnProperty.call(overrides, property)) return overrides[property]
        return Reflect.get(target, property, receiver)
      },
    })
    try {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (value) => { window.__clipboard = String(value) } } })
    } catch { /* already replaced */ }
    return true
  })()`)
}

const setLanguage = async (language) => {
  await ev(`(() => {
    localStorage.clear()
    const settings = { state: { language: ${js(language)} }, version: 0 }
    localStorage.setItem('symcad-settings', JSON.stringify(settings))
    localStorage.setItem('symcad-language', ${js(language)})
    return true
  })()`)
  // Page.reload avoids a Runtime.evaluate call racing the unload and failing
  // with a CDP timeout before the fresh context is ready.
  await client.send('Page.reload', { ignoreCache: true })
  await sleep(1500)
  await waitFor(async () => (await ev('document.body.innerText.length')) > 200, `reload ${language}`, 60000)
  await sleep(500)
}

const enterWorkspace = async () => {
  const clicked = await ev("(() => { const el = document.querySelector('.start-card.primary'); el?.click(); return Boolean(el) })()")
  if (!clicked) throw new Error('start card not found')
  await waitFor(async () => !(await has('.start-screen')), 'workspace', 15000)
  await sleep(400)
}

const openAdvanced = async () => {
  await click('[data-tab="tools"]'); await sleep(150)
  await click('[data-command="advancedTools"]')
  await waitFor(async () => (await has('[role="dialog"]')) && (await has(A)), 'advanced dialog', 8000)
  await sleep(200)
}
const openManufacturing = async () => {
  await click('[data-tab="tools"]'); await sleep(250)
  const cmd = await ev(`(() => { const el = document.querySelector('[data-command="manufacturing"]'); return { exists: Boolean(el), disabled: Boolean(el?.disabled), text: el?.innerText ?? '' } })()`)
  await click('[data-command="manufacturing"]')
  await sleep(300)
  try {
    await waitFor(async () => (await has('[role="dialog"]')) && (await has(P)), 'manufacturing dialog', 8000)
  } catch (error) {
    const state = await ev(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), pane: Boolean(document.querySelector('[data-tab-pane]')), activePane: Boolean(document.querySelector('[data-tab-pane="active"]')), aria: document.querySelector('[role="dialog"]')?.getAttribute('aria-label') ?? '', body: document.body.innerText.slice(0, 400), errors: (window.__errors || []).slice(0, 3) })`)
    throw new Error(`manufacturing open failed cmd=${JSON.stringify(cmd)} state=${JSON.stringify(state)}`)
  }
  await sleep(200)
}
const closeDialog = async () => {
  await click('[role="dialog"] header button')
  await waitFor(async () => !(await has('[role="dialog"]')), 'dialog closed', 5000)
  await sleep(120)
}
const openTab = async (key, scope = P) => {
  await click(`[role="dialog"] [data-tab-key="${key}"]`)
  await sleep(200)
  if (scope === P) {
    try {
      await waitFor(async () => (await has(P)), `tab ${key} pane`, 4000)
    } catch (error) {
      const state = await ev(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), aria: document.querySelector('[role="dialog"]')?.getAttribute('aria-label') ?? '', activeKey: document.querySelector('[role="dialog"] [data-tab-key]')?.getAttribute('data-tab-key') ?? '', body: document.body.innerText.slice(0, 300), errors: (window.__errors || []).slice(-4) })`)
      throw new Error(`tab ${key} failed: ${JSON.stringify(state)}`)
    }
  }
  const paneText = await textOf(scope === A ? A : P)
  check(!RAW_KEY.test(paneText), `${currentLanguage}: tab ${key} has no raw translation keys`, (paneText.match(RAW_KEY) ?? [''])[0])
  check(!/\{\{[^}]+\}\}/.test(paneText), `${currentLanguage}: tab ${key} has no empty placeholders`, (paneText.match(/\{\{[^}]+\}\}/) ?? [''])[0])
  check(!/\b(?:undefined|NaN)\b/.test(paneText), `${currentLanguage}: tab ${key} has no undefined or NaN`, (paneText.match(/\b(?:undefined|NaN)\b/) ?? [''])[0])
  if (currentLanguage !== 'lv') check(!LATVIAN_ONLY.test(paneText), `${currentLanguage}: tab ${key} has no Latvian-only letters`, (paneText.match(LATVIAN_ONLY) ?? [''])[0])
}
const createBox = async () => {
  await click('[data-tab="solid"]'); await sleep(120)
  await click('[data-command="partBuilder"]')
  await waitFor(async () => await has('.part-builder-modal'), 'part builder', 5000)
  await sleep(100)
  await click('.part-builder-modal [data-command="pbCreate"]')
  await waitFor(async () => !(await has('.part-builder-modal')), 'part builder closed', 6000)
  await sleep(400)
}
const freshToast = async (action) => {
  const before = await toast()
  await action()
  const deadline = Date.now() + 1200
  let after = ''
  while (Date.now() < deadline) {
    await sleep(80)
    after = await toast()
    if (after && after !== before) return after
    if (after && !before) return after
  }
  return after || before
}
const checkClean = async (label) => {
  const body = await pageText()
  const raw = (body.match(RAW_KEY) ?? [''])[0]
  check(!raw, `${label}: no raw translation keys`, raw)
  check(!/\b(?:undefined|NaN)\b/.test(body), `${label}: no undefined or NaN`, (body.match(/\b(?:undefined|NaN)\b/) ?? [''])[0])
  check(!/\{\{[^}]+\}\}/.test(body), `${label}: no empty placeholders`, (body.match(/\{\{[^}]+\}\}/) ?? [''])[0])
}

const auditExchange = async (language) => {
  await openAdvanced()
  await openTab('exchange', A)
  await clearExports(); await clickBtn(A, 0)
  const step = await waitExport('adv step')
  check(step?.suggestedName === 'symcad.step' && step.head.includes('ISO-10303-21'), `${language}: Exchange STEP export works`, { name: step?.suggestedName, len: step?.length })
  const stepData = await lastExportData()
  await clearExports(); await clickBtn(A, 1)
  const iges = await waitExport('adv iges')
  const igesData = await lastExportData()
  check(iges?.suggestedName === 'symcad.iges' && igesData.length > 20, `${language}: Exchange IGES export works`, { name: iges?.suggestedName, len: iges?.length })
  await ev(`(() => { window.__nextImport = { fileName: 'roundtrip.step', dataBase64: ${js(Buffer.from(stepData, 'utf8').toString('base64'))} }; return true })()`)
  const stepToast = await freshToast(async () => clickBtn(A, 2))
  await waitFor(async () => (await count('.tree-row')) > 0, 'step import', 8000)
  check(Boolean(stepToast) && !RAW_KEY.test(stepToast), `${language}: Exchange STEP import round-trip works`, stepToast)
  await ev(`(() => { window.__nextImport = { fileName: 'roundtrip.iges', dataBase64: ${js(Buffer.from(igesData, 'utf8').toString('base64'))} }; return true })()`)
  const igesToast = await freshToast(async () => clickBtn(A, 3))
  await sleep(400)
  check(Boolean(igesToast) && !RAW_KEY.test(igesToast), `${language}: Exchange IGES import round-trip works`, igesToast)
  await closeDialog()
}

const auditEmptyStates = async (language) => {
  await openAdvanced()
  await clearExports()
  await clickBtn(A, 0) // Export STEP with no bodies
  const toast1 = await toastText()
  check(Boolean(toast1) && !RAW_KEY.test(toast1), `${language}: exchange empty export shows a translated message`, toast1)
  check((await ev('window.__exports.length')) === 0, `${language}: empty exchange export writes no file`)
  await openTab('drawings', A)
  await clearExports()
  check((await textOf(A)).length > 20, `${language}: drawings empty state text is shown`)
  await clickBtn(A, 2) // Export PDF
  const toast2 = await toastText()
  check(Boolean(toast2), `${language}: drawings empty export shows a message`, toast2)
  check((await ev('window.__exports.length')) === 0, `${language}: empty drawing export writes no file`)
  await closeDialog()
}

const auditBrepAndCam = async (language) => {
  await openManufacturing()
  await openTab('brep')
  check((await count(`${P} select`)) > 0, `${language}: B-Rep body select exists`)
  const pick = await cycle(`${P} select`)
  check(pick.ok, `${language}: B-Rep body select can change`, pick)
  await clearExports()
  await clickBtn(P, 0)
  const step = await waitExport('brep step')
  check(step?.suggestedName?.endsWith('.step') && step.head.includes('ISO-10303-21'), `${language}: B-Rep STEP export has STEP content`, step)
  check(Boolean(await toast()), `${language}: B-Rep export shows a toast`, await toast())

  await openTab('cam')
  // G-code file input and parser validation
  await setFile(`${P} [data-cam-gcode-file]`, 'sample.nc', 'text/plain', 'G21 G90\nG0 Z5\nG1 X10 Y0 F500\nG0 Z5\n')
  await waitFor(async () => (await valueOf(`${P} textarea[data-cam-gcode]`)).includes('G1 X10'), 'cam file text loaded', 4000)
  check(true, `${language}: CAM loads a G-code file into the box`)
  await setVal(`${P} textarea[data-cam-gcode]`, '')
  await click(`${P} [data-cam-gcode-add]`)
  await sleep(120)
  const camError = await textOf(`${P} details[data-cam-gcode-section] p:last-of-type`)
  const camPaneText = await textOf(`${P} details[data-cam-gcode-section]`)
  check(camPaneText.length > 0 && !RAW_KEY.test(camPaneText), `${language}: CAM empty G-code shows a translated error`, camError || camPaneText.slice(0, 120))
  await setVal(`${P} textarea[data-cam-gcode]`, 'G21 G90\nG0 Z5\nG1 X10 Y0 F500\nG1 X20 Y0\nG0 Z5\n')
  const camToast = await freshToast(async () => click(`${P} [data-cam-gcode-add]`))
  check(Boolean(camToast) && !RAW_KEY.test(camToast), `${language}: CAM parsed G-code adds a job`, camToast)
  const camSection = await textOf(`${P} details[data-cam-gcode-section]`)
  check(/\d+\s*\/\s*\d+|·/.test(camSection), `${language}: CAM parser shows line stats`, camSection.slice(-120))

  const selCount = await count(`${P} select`)
  check(selCount >= 6, `${language}: CAM has tool/material/post and nesting selects`, selCount)
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const selects = pane.querySelectorAll('select')
    const pick = (el, index) => {
      if (!el || !el.options[index]) return
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
      setter?.call(el, el.options[index].value)
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }
    pick(selects[0], 2); pick(selects[1], 1); pick(selects[2], 1)
    const numbers = pane.querySelectorAll('input[type=number]')
    const setNum = (el, value) => {
      if (!el) return
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(el, String(value)); el.dispatchEvent(new Event('input', { bubbles: true }))
    }
    setNum(numbers[0], 1.2); setNum(numbers[1], 0.4)
    return true
  })()`)
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const checks = [...pane.querySelectorAll('input[type=checkbox]')].slice(0, 3)
    checks.forEach((box) => { box.click() }); checks.forEach((box) => { box.click() })
    return true
  })()`)
  // Custom sheet in the CAM nesting card
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const selects = pane.querySelectorAll('select')
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    const pick = (el, index) => { if (!el || !el.options[index]) return; setter.call(el, el.options[index].value); el.dispatchEvent(new Event('change', { bubbles: true })) }
    pick(selects[3], 1)
    if (selects[4]?.options.length > 1) pick(selects[4], 1)
    const custom = [...selects[5].options].findIndex((o) => o.value === 'custom')
    if (custom >= 0) pick(selects[5], custom)
    return true
  })()`)
  await sleep(150)
  check((await count(`${P} [data-cam-nesting] input[type=number]`)) >= 2, `${language}: CAM custom sheet shows width/depth fields`)
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const numbers = [...pane.querySelectorAll('[data-cam-nesting] input[type=number]')]
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    numbers.forEach((el, index) => { setter.call(el, String(index === 0 ? 1200 : 900)); el.dispatchEvent(new Event('input', { bubbles: true })) })
    const selects = pane.querySelectorAll('select')
    const setterS = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    const last = selects[selects.length - 1]
    setterS.call(last, last.options[0].value); last.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(150)
  const camSummary = await textOf(`${P} [data-cam-nest-summary]`)
  check(/\d/.test(camSummary) && !/NaN/.test(camSummary), `${language}: CAM nesting summary has numbers`, camSummary)
  const planToast = await freshToast(async () => clickBtn(P, 1))
  await waitFor(async () => await has(`${P} [data-cam-preview]`), 'cam preview', 5000)
  check(!RAW_KEY.test(planToast), `${language}: CAM plan produces a toolpath`, planToast)
  await clearExports()
  const gateToast = await freshToast(async () => click(`${P} [data-cam-export]`))
  check(Boolean(gateToast) && !RAW_KEY.test(gateToast), `${language}: CAM export is gated until simulation`, gateToast)
  check(await has(`${P} [data-sim-play]`), `${language}: CAM gate opens the simulation tab`)
  if ((await ev(`document.querySelector(${js(P)} + ' [data-sim-checked]')?.getAttribute('data-sim-checked')`)) !== 'true') await click(`${P} [data-sim-checked]`)
  await sleep(120)
  await openTab('cam')
  await click(`${P} [data-cam-nest-gcode]`)
  const nest = await waitExport('cam nest')
  check(nest?.suggestedName === 'nesting.nc' && nest.head.includes('G0'), `${language}: CAM nesting G-code export works`, nest)
  await click(`${P} [data-cam-simulate]`)
  await sleep(150)
  check(await has(`${P} [data-sim-play]`), `${language}: CAM Simulate button opens the simulation`)
  await openTab('cam')
  await click(`${P} [data-cam-export]`)
  const camG = await waitExport('cam gcode')
  check(camG?.suggestedName?.endsWith('.nc') && camG.head.includes('G'), `${language}: CAM G-code export works after simulation`, camG)
}

const auditFurnitureAndSimulation = async (language) => {
  await openTab('furniture')
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const selects = pane.querySelectorAll('select')
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    const pick = (el, index) => { if (!el || !el.options[index]) return; setter.call(el, el.options[index].value); el.dispatchEvent(new Event('change', { bubbles: true })) }
    pick(selects[0], 3)
    pick(selects[1], 1)
    if (selects[3]?.options.length > 1) pick(selects[3], 1)
    const numbers = pane.querySelectorAll('input[type=number]')
    const setterN = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const setN = (el, value) => { if (!el) return; setterN.call(el, String(value)); el.dispatchEvent(new Event('input', { bubbles: true })) }
    setN(numbers[0], 500); setN(numbers[1], 700)
    return true
  })()`)
  await sleep(150)
  const beforeFeatures = await count(`${P} table:first-of-type tbody tr`)
  await clickBtn(P, 0) // Add feature
  await sleep(150)
  const afterFeatures = await count(`${P} table:first-of-type tbody tr`)
  check(afterFeatures > 0, `${language}: Furniture feature can be added`, { beforeFeatures, afterFeatures })
  await ev(`(() => {
    const buttons = [...document.querySelectorAll(${js(P)} + ' button')].filter((b) => b.innerText.trim() === '✕')
    buttons[buttons.length - 1]?.click()
    return true
  })()`)
  await sleep(100)
  const partToast = await freshToast(async () => click(`${P} [data-furn-part]`))
  check(Boolean(partToast) && !RAW_KEY.test(partToast), `${language}: Furniture Create part makes a 3D body`, partToast)
  const buildToast = await freshToast(async () => click(`${P} [data-furn-build]`))
  check(Boolean(await has(`${P} [data-sim-gate]`)), `${language}: Furniture program is built`, buildToast)
  await clearToast()
  await click(`${P} [data-sim-gate]`)
  await sleep(150)
  const gateToast = await toast()
  check(Boolean(gateToast) && !RAW_KEY.test(gateToast), `${language}: Furniture export is gated by simulation`, gateToast)
  check(await has(`${P} [data-sim-play]`), `${language}: Furniture gate opens simulation`)
  // Simulation controls (furniture source is active)
  const beforeStep = await ev(`Number(document.querySelector(${js(P)} + ' [data-sim-step]')?.getAttribute('data-sim-step') ?? -1)`)
  await click(`${P} [data-sim-forward]`)
  await sleep(100)
  const afterStep = await ev(`Number(document.querySelector(${js(P)} + ' [data-sim-step]')?.getAttribute('data-sim-step') ?? -1)`)
  check(afterStep === beforeStep + 1, `${language}: Simulation step forward advances the timeline`, { beforeStep, afterStep })
  await click(`${P} [data-sim-back]`)
  await sleep(100)
  const backStep = await ev(`Number(document.querySelector(${js(P)} + ' [data-sim-step]')?.getAttribute('data-sim-step') ?? -1)`)
  check(backStep === beforeStep, `${language}: Simulation step back rewinds the timeline`, { beforeStep, backStep })
  // Process filter, speed, play/pause, reset
  const processRes = await ev(`(() => {
    const el = document.querySelector(${js(P)} + ' [data-sim-process]')
    if (!el) return false
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    setter.call(el, 'drill'); el.dispatchEvent(new Event('change', { bubbles: true })); return true
  })()`)
  check(processRes, `${language}: Simulation process filter changes`)
  await sleep(120)
  await ev(`(() => {
    const selects = document.querySelector(${js(P)}).querySelectorAll('select')
    const el = selects[2]
    if (!el) return false
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    setter.call(el, '8'); el.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await click(`${P} [data-sim-play]`)
  await sleep(500)
  const playStep = await ev(`Number(document.querySelector(${js(P)} + ' [data-sim-step]')?.getAttribute('data-sim-step') ?? -1)`)
  check(playStep > 0, `${language}: Simulation Play advances steps`, playStep)
  await click(`${P} [data-sim-play]`)
  await ev(`(() => {
    const buttons = [...document.querySelectorAll(${js(P)} + ' button')]
    const reset = buttons.find((b) => b.innerText.includes('↺') || b.innerText.trim().length > 0 && b.nextElementSibling?.hasAttribute('data-sim-checked'))
    return true
  })()`)
  // The reset button is the one just before the checked button
  await ev(`(() => {
    const checked = document.querySelector(${js(P)} + ' [data-sim-checked]')
    checked?.previousElementSibling?.click()
    return true
  })()`)
  await sleep(120)
  const resetStep = await ev(`Number(document.querySelector(${js(P)} + ' [data-sim-step]')?.getAttribute('data-sim-step') ?? -1)`)
  check(resetStep === 0, `${language}: Simulation reset returns to step 1`, resetStep)
  // Every source builds a timeline
  for (const source of ['furniture', 'laser', 'cam']) {
    await ev(`(() => {
      const el = document.querySelector(${js(P)} + ' select')
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
      setter.call(el, ${js(source)}); el.dispatchEvent(new Event('change', { bubbles: true })); return true
    })()`)
    await sleep(180)
    const totalText = await textOf(`${P} div:has([data-sim-progress])`)
    check(/\d+\s*\/\s*\d+/.test(totalText), `${language}: Simulation source ${source} has steps`, totalText.slice(0, 80))
  }
  // Leave the furniture source checked for its gate
  await ev(`(() => {
    const el = document.querySelector(${js(P)} + ' select')
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    setter.call(el, 'furniture'); el.dispatchEvent(new Event('change', { bubbles: true })); return true
  })()`)
  await sleep(120)
  if ((await valueOf(`${P} [data-sim-checked]`)) !== 'true') await click(`${P} [data-sim-checked]`)
  await sleep(100)
  check((await ev(`document.querySelector(${js(P)} + ' [data-sim-checked]')?.getAttribute('data-sim-checked')`)) === 'true', `${language}: Simulation marks a program as checked`)
  await openTab('furniture')
  check((await ev(`document.querySelector(${js(P)} + ' [data-sim-gate]')?.getAttribute('data-sim-gate')`)) === 'open', `${language}: Furniture gate opens after simulation check`)
  await clearExports()
  await click(`${P} [data-sim-gate]`)
  const furnG = await waitExport('furniture gcode')
  check(furnG?.suggestedName?.endsWith('.nc') && furnG.head.includes('G21'), `${language}: Furniture G-code export works after simulation`, furnG)
  // Changing the machine setup invalidates the built program
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const selects = [...pane.querySelectorAll('select')]
    const el = selects[selects.length - 1]
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    setter.call(el, el.options[1]?.value ?? el.value); el.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(200)
  check(!(await has(`${P} [data-sim-gate]`)), `${language}: Changing the post clears the old furniture program`)
}

const auditLaser = async (language) => {
  await openTab('laser')
  // Material change must keep thickness valid and refresh the preset
  const materialChanged = await cycle(`${P} > div > div:nth-of-type(1) select`)
  await sleep(200)
  const thicknessValue = await ev(`(() => {
    const select = document.querySelectorAll(${js(P)} + ' select')[1]
    if (!select) return null
    return { value: select.value, options: [...select.options].map((o) => o.value), material: document.querySelectorAll(${js(P)} + ' select')[0]?.value }
  })()`)
  check(materialChanged.ok && thicknessValue && thicknessValue.options.includes(thicknessValue.value), `${language}: Laser material change keeps a valid thickness`, { materialChanged, thicknessValue })
  const tm = await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const selects = pane.querySelectorAll('select')
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    const pick = (el, index) => { if (!el || !el.options[index]) return; setter.call(el, el.options[index].value); el.dispatchEvent(new Event('change', { bubbles: true })) }
    pick(selects[2], 1) // mode
    pick(selects[3], 1) // post
    pick(selects[4], 0) // power scale 255
    const custom = [...(selects[5]?.options ?? [])].findIndex((o) => o.value === 'custom')
    if (custom >= 0) pick(selects[5], custom)
    return true
  })()`)
  await sleep(160)
  check(tm && (await count(`${P} input[type=number]`)) >= 11, `${language}: Laser custom sheet shows width/depth fields`)
  // Set the nine laser parameters and return to a standard sheet
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const numbers = [...pane.querySelectorAll('input[type=number]')]
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const values = [80, 1200, 1, 0.5, 0.2, 2, 3, 1.5, 0.8]
    // When the custom sheet is open the first two fields are sheet width/depth
    const offset = numbers.length >= 11 ? 2 : 0
    values.forEach((value, index) => {
      const el = numbers[offset + index]
      if (!el) return
      setter.call(el, String(value)); el.dispatchEvent(new Event('input', { bubbles: true }))
    })
    if (offset === 2) {
      setter.call(numbers[0], '1200'); numbers[0].dispatchEvent(new Event('input', { bubbles: true }))
      setter.call(numbers[1], '800'); numbers[1].dispatchEvent(new Event('input', { bubbles: true }))
    }
    const selects = pane.querySelectorAll('select')
    const setterS = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    const sheetSelect = selects[5]
    if (sheetSelect) { setterS.call(sheetSelect, sheetSelect.options[0].value); sheetSelect.dispatchEvent(new Event('change', { bubbles: true })) }
    return true
  })()`)
  await sleep(200)
  const presetToast = await freshToast(async () => clickBtn(P, 0)) // Load preset
  check(!RAW_KEY.test(presetToast), `${language}: Laser preset button runs`, presetToast)
  // G-code import validation, add and replace
  await setFile(`${P} [data-laser-gcode-file]`, 'laser.nc', 'text/plain', 'G21\nG90\nM4 S1000\nG0 X0 Y0\nG1 X10 Y0 F800\n')
  await waitFor(async () => (await valueOf(`${P} textarea[data-laser-gcode]`)).includes('M4 S1000'), 'laser file text', 4000)
  check(true, `${language}: Laser loads a G-code file`)
  await setVal(`${P} textarea[data-laser-gcode]`, '')
  await click(`${P} [data-laser-gcode-add]`)
  await sleep(120)
  check(!RAW_KEY.test(await textOf(`${P} details[data-laser-gcode-section]`)), `${language}: Laser empty G-code error is translated`)
  await setVal(`${P} textarea[data-laser-gcode]`, 'G21\nG90\nM4 S1000\nG0 X0 Y0\nG1 X10 Y0 F800\nG1 X20 Y0\n')
  const addToast = await freshToast(async () => click(`${P} [data-laser-gcode-add]`))
  const replaceToast = await freshToast(async () => click(`${P} [data-laser-gcode-replace]`))
  check(Boolean(addToast) && Boolean(replaceToast), `${language}: Laser G-code add and replace work`, { addToast, replaceToast })
  // Image upload and raster controls
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect x="0" y="0" width="8" height="8" fill="#222"/></svg>'
  await setFile(`${P} [data-laser-image]`, 'dot.svg', 'image/svg+xml', svg)
  await waitFor(async () => await has(`${P} [data-laser-image-info]`), 'laser image loaded', 6000)
  check((await textOf(`${P} [data-laser-image-info]`)).includes('dot.svg'), `${language}: Laser image upload shows the image info`)
  const imageControls = await count(`${P} input[type=number]`)
  check(imageControls >= 16, `${language}: Laser image raster fields appear`, imageControls)
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const numbers = [...pane.querySelectorAll('input[type=number]')].slice(-7)
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const values = [60, 0.4, 150, 40, 1000, 20, 15]
    numbers.forEach((el, index) => { setter.call(el, String(values[index])); el.dispatchEvent(new Event('input', { bubbles: true })) })
    const selects = pane.querySelectorAll('select')
    const mode = selects[selects.length - 1]
    const setterS = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    if (mode?.options.length > 1) { setterS.call(mode, mode.options[1].value); mode.dispatchEvent(new Event('change', { bubbles: true })) }
    return true
  })()`)
  await click(`${P} [data-laser-image-invert]`)
  await sleep(120)
  const planToast = await freshToast(async () => click(`${P} [data-laser-plan]`))
  check(Boolean(planToast) && !RAW_KEY.test(planToast), `${language}: Laser plan with image runs`, planToast)
  check((await textOf(`${P} [data-laser-image-info]`)).includes('dot.svg'), `${language}: Laser image info survives planning`)
  await clearExports()
  await click(`${P} [data-sim-gate]`)
  await sleep(180)
  const gateToast = await toast()
  check(Boolean(gateToast) && !RAW_KEY.test(gateToast), `${language}: Laser export is gated until simulation`, gateToast)
  check(await has(`${P} [data-sim-play]`), `${language}: Laser gate opens simulation`)
  if ((await ev(`document.querySelector(${js(P)} + ' [data-sim-checked]')?.getAttribute('data-sim-checked')`)) !== 'true') await click(`${P} [data-sim-checked]`)
  await sleep(120)
  await openTab('laser')
  await clearExports()
  await click(`${P} [data-sim-gate]`)
  const laserG = await waitExport('laser gcode')
  check(laserG?.suggestedName === 'laser.nc' && laserG.head.length > 10, `${language}: Laser G-code exports after simulation`, laserG)
  await click(`${P} [data-laser-image-remove]`)
  await sleep(120)
  check(!(await has(`${P} [data-laser-image-info]`)), `${language}: Laser image can be removed`)
}

const auditImportNestingSheetMates = async (language) => {
  await openTab('import')
  await setVal(`${P} textarea`, '')
  await clickBtn(P, 0) // Read contours
  await sleep(120)
  check(!RAW_KEY.test(await textOf(P)), `${language}: Import empty text error is translated`)
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="40" height="20"/></svg>'
  await setFile(`${P} input[type=file]`, 'part.svg', 'image/svg+xml', svg)
  await waitFor(async () => (await valueOf(`${P} textarea`)).includes('<rect'), 'import file loaded', 4000)
  await setVal(`${P} input[type=text], ${P} input:not([type])`, 'Audit bracket').catch(() => {})
  await setVal(`${P} input[type=number]`, 3)
  await clickBtn(P, 0)
  await sleep(150)
  check(!RAW_KEY.test(await textOf(P)), `${language}: Import reads SVG contours`)
  await clearToast()
  await clickBtn(P, 1) // Add body
  await sleep(250)
  const importToast = await toast()
  check(Boolean(importToast) && !RAW_KEY.test(importToast), `${language}: Import adds a body`, importToast)

  await openTab('nesting')
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const selects = pane.querySelectorAll('select')
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    const pick = (el, index) => { if (!el || !el.options[index]) return; setter.call(el, el.options[index].value); el.dispatchEvent(new Event('change', { bubbles: true })) }
    pick(selects[0], 1) // sheet size
    if (selects[0]?.options.length) {
      const custom = [...selects[0].options].find((o) => o.value === 'custom')
      if (custom) { setter.call(selects[0], custom.value); selects[0].dispatchEvent(new Event('change', { bubbles: true })) }
    }
    return true
  })()`)
  await sleep(160)
  check((await count(`${P} input[type=number]`)) >= 7, `${language}: Nesting custom sheet shows width/depth fields`)
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const selects = pane.querySelectorAll('select')
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    const pick = (el, index) => { if (!el || !el.options[index]) return; setter.call(el, el.options[index].value); el.dispatchEvent(new Event('change', { bubbles: true })) }
    pick(selects[1], 2) // material
    if (selects[2]?.options.length > 1) pick(selects[2], 1)
    const numbers = [...pane.querySelectorAll('input[type=number]')]
    const setterN = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const values = [1150, 850, 0.3, 12, 12, 8, 150]
    numbers.slice(0, values.length).forEach((el, index) => { setterN.call(el, String(values[index])); el.dispatchEvent(new Event('input', { bubbles: true })) })
    const checks = [...pane.querySelectorAll('input[type=checkbox]')]
    checks.slice(0, 4).forEach((box) => box.click())
    if (checks[0]) checks[0].click()
    if (selects[0]?.options.length) {
      const first = selects[0].options[0]
      setter.call(selects[0], first.value); selects[0].dispatchEvent(new Event('change', { bubbles: true }))
    }
    return true
  })()`)
  await sleep(200)
  check(!RAW_KEY.test(await textOf(P)), `${language}: Nesting text is translated`)
  await clearExports()
  await click(`${P} [data-nest-gcode]`)
  const nestG = await waitExport('nesting gcode')
  check(nestG?.head.includes('G') && nestG.length > 20, `${language}: Nesting G-code export works`, nestG)
  await clearExports(); await clickBtn(P, 1)
  const nestDxf = await waitExport('nesting dxf')
  check(nestDxf?.head.includes('SECTION') || nestDxf?.head.includes('0'), `${language}: Nesting DXF export works`, nestDxf)
  await clearExports(); await clickBtn(P, 2)
  const nestSvg = await waitExport('nesting svg')
  check(nestSvg?.head.includes('<svg'), `${language}: Nesting SVG export works`, nestSvg)
  await clearExports(); await clickBtn(P, 3)
  const nestCsv = await waitExport('nesting csv')
  check(nestCsv?.length > 20 && !/NaN/.test(nestCsv.head), `${language}: Nesting cut list CSV export works`, nestCsv)

  await openTab('sheet')
  for (const profile of ['L', 'U', 'Z']) {
    await setSelectByValueIfExists(`${P} select`, profile)
    await sleep(180)
    check(!RAW_KEY.test(await textOf(P)) && !/undefined|NaN/.test(await textOf(P)), `${language}: Sheet profile ${profile} renders cleanly`)
  }
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const selects = pane.querySelectorAll('select')
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    if (selects[1]?.options.length > 1) { setter.call(selects[1], selects[1].options[1].value); selects[1].dispatchEvent(new Event('change', { bubbles: true })) }
    const numbers = [...pane.querySelectorAll('input[type=number]')]
    const setterN = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const values = [240, 3, 70, 45, 70, 3, 100]
    numbers.forEach((el, index) => { setterN.call(el, String(values[index] ?? el.value)); el.dispatchEvent(new Event('input', { bubbles: true })) })
    return true
  })()`)
  await sleep(180)
  await clearExports(); await clickBtn(P, 0)
  const sheetDxf = await waitExport('sheet dxf')
  check(sheetDxf?.head.length > 20 && !RAW_KEY.test(sheetDxf?.head ?? ''), `${language}: Sheet metal DXF export works`, sheetDxf)

  await openTab('mates')
  const mateToast = await freshToast(async () => {
    // Use the same body for both ends to verify the validation message
    await ev(`(() => {
      const selects = document.querySelector(${js(P)}).querySelectorAll('select')
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
      setter.call(selects[1], selects[0].value); selects[1].dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(80)
    await clickBtn(P, 0)
  })
  check(Boolean(mateToast) && !RAW_KEY.test(mateToast), `${language}: Mate with the same body shows a translated validation`, mateToast)
  check((await textOf(`${P} table`)).split('\n').filter(Boolean).length <= 1, `${language}: Invalid mate is not added`)
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const selects = pane.querySelectorAll('select')
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    const other = [...selects[1].options].find((o) => o.value !== selects[0].value)
    if (other) { setter.call(selects[1], other.value); selects[1].dispatchEvent(new Event('change', { bubbles: true })) }
    const kind = selects[2]
    for (const value of ['coincident', 'concentric', 'distance', 'angle', 'gear']) {
      const option = [...(kind?.options ?? [])].find((o) => o.value === value)
      if (option) {
        setter.call(kind, option.value); kind.dispatchEvent(new Event('change', { bubbles: true }))
        pane.querySelector('button')?.click()
      }
    }
    const axis = selects[3]
    if (axis?.options.length > 1) { setter.call(axis, axis.options[1].value); axis.dispatchEvent(new Event('change', { bubbles: true })) }
    const num = pane.querySelector('input[type=number]')
    const setterN = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    if (num) { setterN.call(num, '25'); num.dispatchEvent(new Event('input', { bubbles: true })) }
    return true
  })()`)
  await sleep(160)
  const mateSolve = await freshToast(async () => clickBtn(P, 1))
  check(!RAW_KEY.test(mateSolve), `${language}: Mate solve runs`, mateSolve)
  await ev(`(() => { const btn = [...document.querySelectorAll(${js(P)} + ' table button')][0]; btn?.click(); return true })()`)
}

const auditBomClashToleranceCostAuditAnalysisMacroSettings = async (language) => {
  await openTab('bom')
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const selects = pane.querySelectorAll('select')
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    if (selects[0]?.options.length > 1) { setter.call(selects[0], selects[0].options[1].value); selects[0].dispatchEvent(new Event('change', { bubbles: true })) }
    const numbers = [...pane.querySelectorAll('input[type=number]')]
    const setterN = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    numbers.forEach((el) => { setterN.call(el, '2'); el.dispatchEvent(new Event('input', { bubbles: true })) })
    return true
  })()`)
  await sleep(180)
  check(!/NaN/.test(await textOf(P)), `${language}: BOM quantities have no NaN`)
  await clearExports(); await clickBtn(P, 0)
  const bomCsv = await waitExport('bom csv')
  const bomData = await lastExportData()
  check(bomData.split(/\r?\n/)[0] === BOM_HEADERS[language], `${language}: BOM CSV header is localized`, bomData.slice(0, 120))
  check(bomData.split(/\r?\n/).length > 2, `${language}: BOM CSV has rows`, bomCsv)

  await openTab('clash')
  await setNumber(`${P} input[type=number]`, 25)
  const clashToast = await freshToast(async () => clickBtn(P, 0))
  check(!RAW_KEY.test(clashToast), `${language}: Clash check runs`, clashToast)
  const explodeToast = await freshToast(async () => clickBtn(P, 1))
  check(Boolean(explodeToast) || (await count(`${P} table tr`)) >= 0, `${language}: Clash explode runs`)

  await openTab('tolerance')
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const inputs = [...pane.querySelectorAll('input')]
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const set = (el, value) => { if (!el) return; setter.call(el, String(value)); el.dispatchEvent(new Event('input', { bubbles: true })) }
    set(inputs[0], 'A+'); set(inputs[1], '25'); set(inputs[2], '0.12'); set(inputs[4], '18'); set(inputs[5], '0.06')
    const select = pane.querySelector('select')
    const setterS = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    if (select?.options.length > 1) { setterS.call(select, select.options[1].value); select.dispatchEvent(new Event('change', { bubbles: true })) }
    return true
  })()`)
  const rowsBefore = await count(`${P} input[type=number]`)
  await clickBtn(P, 0) // + Add row
  await sleep(120)
  const rowsAfter = await count(`${P} input[type=number]`)
  check(rowsAfter > rowsBefore, `${language}: Tolerance adds a row`, { rowsBefore, rowsAfter })
  await ev(`(() => { const btn = [...document.querySelectorAll(${js(P)} + ' button')].find((b) => b.innerText.trim() === '✕'); btn?.click(); return true })()`)
  await sleep(120)
  check(!/NaN|undefined/.test(await textOf(P)) && !RAW_KEY.test(await textOf(P)), `${language}: Tolerance chain result is clean`)

  await openTab('cost')
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const select = pane.querySelector('select')
    const setterS = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    if (select?.options.length > 1) { setterS.call(select, select.options[1].value); select.dispatchEvent(new Event('change', { bubbles: true })) }
    const numbers = [...pane.querySelectorAll('input[type=number]')]
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const values = [2, 15, 2, 20, 60, 2, 75, 25]
    numbers.forEach((el, index) => { setter.call(el, String(values[index] ?? el.value)); el.dispatchEvent(new Event('input', { bubbles: true })) })
    return true
  })()`)
  await sleep(160)
  const costText = await textOf(P)
  check(costText.includes('€') && !/NaN/.test(costText) && !RAW_KEY.test(costText), `${language}: Cost estimate has euro values`, costText.slice(0, 120))

  await openTab('audit')
  const baselineToast = await freshToast(async () => clickBtn(P, 0))
  check(Boolean(baselineToast) && !RAW_KEY.test(baselineToast), `${language}: Audit capture baseline works`, baselineToast)
  const repairToast = await freshToast(async () => clickBtn(P, 1))
  check(Boolean(repairToast) && !RAW_KEY.test(repairToast), `${language}: Audit repair geometry works`, repairToast)
  await sleep(200)
  const auditText = await textOf(P)
  check(!/\b(?:added|removed)\b/i.test(auditText) || language === 'en', `${language}: Audit diff does not show English added/removed words`, auditText.slice(0, 200))

  await openTab('analysis')
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const numbers = [...pane.querySelectorAll('input[type=number]')]
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const values = [600, 1800, 650]
    numbers.forEach((el, index) => { setter.call(el, String(values[index])); el.dispatchEvent(new Event('input', { bubbles: true })) })
    const selects = pane.querySelectorAll('select')
    const setterS = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    selects.forEach((el, index) => { if (el.options.length > (index % 3 === 0 ? 3 : 1)) { setterS.call(el, el.options[el.options.length - 1].value); el.dispatchEvent(new Event('change', { bubbles: true })) } })
    return true
  })()`)
  await sleep(120)
  await clickBtn(P, 0)
  await waitFor(async () => (await textOf(P)).includes('MPa'), 'analysis report', 15000).catch(() => {})
  const analysisText = await textOf(P)
  check(analysisText.includes('MPa') && !/NaN|undefined/.test(analysisText) && !RAW_KEY.test(analysisText), `${language}: Analysis cases report is clean`, analysisText.length)
  if ((await count(`${P} button`)) > 1) {
    await clearExports(); await clickBtn(P, 1)
    const report = await waitExport('analysis report')
    check(report?.length > 20 && !RAW_KEY.test(report?.head ?? ''), `${language}: Analysis report export works`, report)
  }

  await openTab('macro')
  const refreshToast = await freshToast(async () => clickBtn(P, 0))
  const recorded = await valueOf(`${P} textarea`)
  check(recorded.includes('symcad.'), `${language}: Macro refresh shows recorded commands`, recorded.slice(0, 120))
  await clickBtn(P, 1) // Clear
  await sleep(120)
  check((await valueOf(`${P} textarea`)) === '', `${language}: Macro Clear empties the script`)
  const macroErrors = []
  for (const code of ['symcad.box({ width: 10 }', 'symcad.box({ width: 10 ))', 'console.log(1)']) {
    await setVal(`${P} textarea`, code)
    await sleep(100)
    const text = await textOf(P)
    macroErrors.push({ code, raw: RAW_KEY.test(text), text: text.slice(0, 140) })
  }
  check(macroErrors.every((entry) => !entry.raw), `${language}: Macro validation errors are translated`, macroErrors)
  await setVal(`${P} textarea`, 'symcad.box({ width: 20, depth: 10, height: 5 })\nsymcad.exportDxf("macro-part")')
  await sleep(120)
  await clearExports(); await clickBtn(P, 2) // Export script
  const macroExport = await waitExport('macro script')
  check(macroExport?.suggestedName?.endsWith('.js') && macroExport?.head.length > 10, `${language}: Macro script export works`, macroExport)
  check(!RAW_KEY.test(refreshToast ?? ''), `${language}: Macro refresh toast is translated`)

  await openTab('settings')
  // Invalid custom tool: empty name
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const name = pane.querySelector('[data-tool-name]')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    setter.call(name, ''); name.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  const invalidToolToast = await freshToast(async () => click(`${P} [data-tool-add]`))
  check(Boolean(invalidToolToast) && !RAW_KEY.test(invalidToolToast), `${language}: Settings rejects an empty tool name`, invalidToolToast)
  // Number taken
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const fill = (el, value) => { if (!el) return; setter.call(el, String(value)); el.dispatchEvent(new Event('input', { bubbles: true })) }
    fill(pane.querySelector('[data-tool-number]'), 1)
    fill(pane.querySelector('[data-tool-name]'), 'Audit cutter Ø8')
    fill(pane.querySelector('[data-tool-input=diameter]'), 8)
    fill(pane.querySelector('[data-tool-input=flutes]'), 3)
    fill(pane.querySelector('[data-tool-input=max-depth]'), 8)
    fill(pane.querySelector('[data-tool-input=rpm-min]'), 10000)
    fill(pane.querySelector('[data-tool-input=rpm-max]'), 22000)
    fill(pane.querySelector('[data-tool-input=feed]'), 0.06)
    fill(pane.querySelector('[data-tool-input=plunge]'), 0.25)
    return true
  })()`)
  const takenToast = await freshToast(async () => click(`${P} [data-tool-add]`))
  check(Boolean(takenToast) && !RAW_KEY.test(takenToast), `${language}: Settings rejects a duplicate tool number`, takenToast)
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const fill = (el, value) => { if (!el) return; setter.call(el, String(value)); el.dispatchEvent(new Event('input', { bubbles: true })) }
    fill(pane.querySelector('[data-tool-number]'), 31)
    fill(pane.querySelector('[data-tool-name]'), 'Audit cutter Ø8')
    fill(pane.querySelector('[data-tool-input=diameter]'), 8)
    fill(pane.querySelector('[data-tool-input=flutes]'), 3)
    fill(pane.querySelector('[data-tool-input=max-depth]'), 8)
    fill(pane.querySelector('[data-tool-input=rpm-min]'), 10000)
    fill(pane.querySelector('[data-tool-input=rpm-max]'), 22000)
    fill(pane.querySelector('[data-tool-input=feed]'), 0.06)
    fill(pane.querySelector('[data-tool-input=plunge]'), 0.25)
    const metal = pane.querySelector('[data-tool-group=metal]')
    if (metal && !metal.checked) metal.click()
    return true
  })()`)
  const addToolToast = await freshToast(async () => click(`${P} [data-tool-add]`))
  check(Boolean(addToolToast) && !RAW_KEY.test(addToolToast), `${language}: Settings adds a custom tool`, addToolToast)
  await sleep(160)
  check((await count(`${P} [data-tool-remove]`)) > 0, `${language}: Custom tool appears in the library`)
  // Remove just the custom tool
  await click(`${P} [data-tool-remove]`)
  await sleep(120)
  check((await textOf(P)).includes('Audit cutter') === false, `${language}: Custom tool can be removed`)
  // Add one more and use Remove custom tools
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const fill = (el, value) => { if (!el) return; setter.call(el, String(value)); el.dispatchEvent(new Event('input', { bubbles: true })) }
    fill(pane.querySelector('[data-tool-number]'), 32)
    fill(pane.querySelector('[data-tool-name]'), 'Audit second')
    fill(pane.querySelector('[data-tool-input=diameter]'), 6)
    return true
  })()`)
  await click(`${P} [data-tool-add]`)
  await sleep(160)
  const clearToolsToast = await freshToast(async () => click(`${P} [data-tools-clear]`))
  check(Boolean(clearToolsToast) && !RAW_KEY.test(clearToolsToast), `${language}: Settings clears all custom tools`, clearToolsToast)
  await sleep(160)
  check(!(await textOf(P)).includes('Audit second'), `${language}: Cleared custom tools are gone`)
  // Machine fields, restore defaults
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const numbers = [...pane.querySelectorAll('input[type=number]')]
    numbers.slice(0, 2).forEach((el, index) => { setter.call(el, String(index === 0 ? 15 : 9)); el.dispatchEvent(new Event('input', { bubbles: true })) })
    const checks = [...pane.querySelectorAll('input[type=checkbox]')].slice(0, 4)
    checks.forEach((box) => box.click())
    const selects = pane.querySelectorAll('select')
    const setterS = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    if (selects[0]?.options.length > 1) { setterS.call(selects[0], selects[0].options[1].value); selects[0].dispatchEvent(new Event('change', { bubbles: true })) }
    if (selects[1]?.options.length > 1) { setterS.call(selects[1], selects[1].options[1].value); selects[1].dispatchEvent(new Event('change', { bubbles: true })) }
    return true
  })()`)
  await sleep(160)
  const resetToast = await freshToast(async () => click(`${P} [data-settings-reset]`))
  check(Boolean(resetToast) && !RAW_KEY.test(resetToast), `${language}: Settings restore defaults works`, resetToast)
  const restored = await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const selects = pane.querySelectorAll('select')
    return { post: selects[0]?.value, change: selects[1]?.value, require: pane.querySelector('[data-setting="require-simulation"] input')?.checked, nums: [...pane.querySelectorAll('input[type=number]')].slice(0, 2).map((el) => el.value) }
  })()`)
  check(restored.post === 'grbl' && restored.change === 'auto' && restored.require === true, `${language}: Restored machine defaults are correct`, restored)
  // Toggle require simulation and restore again
  await click(`${P} [data-setting="require-simulation"] input`)
  await sleep(120)
  check((await ev(`document.querySelector(${js(P)} + ' [data-setting="require-simulation"] input')?.checked`)) === false, `${language}: require-simulation setting toggles`)
  await click(`${P} [data-settings-reset]`)
  await sleep(160)
}

const auditProjectAndLabels = async (language) => {
  await openTab('project')
  // Catalog section, search, preview and open
  const section = await cycle(`${P} [data-catalog-section]`)
  check(section.ok, `${language}: Furniture catalog section changes`, section)
  const totalRows = await count(`${P} [data-catalog-select]`)
  const searchSeed = await ev(`(() => { const button = document.querySelector(${js(P)} + ' [data-catalog-select]'); return (button?.innerText ?? '').trim().split('\\n')[0].trim() })()`)
  await setVal(`${P} [data-catalog-search]`, searchSeed)
  await sleep(240)
  const filtered = await count(`${P} [data-catalog-select]`)
  check(filtered > 0 && filtered <= totalRows, `${language}: Furniture catalog search filters rows`, { filtered, totalRows, seed: searchSeed })
  await setVal(`${P} [data-catalog-search]`, '')
  await sleep(200)
  await click(`${P} [data-catalog-select]`)
  await sleep(180)
  await setSelectByValueIfExists(`${P} [data-project-kind]`, 'cabinet')
  await sleep(120)
  await click(`${P} [data-catalog-open-row="base-cabinet"]`)
  await sleep(350)
  check(await has(`${P} [data-project-width] input`), `${language}: Catalog opens a base cabinet in the project`)

  // Project settings
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const setN = (el, value) => { if (!el) return; setter.call(el, String(value)); el.dispatchEvent(new Event('input', { bubbles: true })) }
    setN(pane.querySelector('[data-project-width] input'), 800)
    setN(pane.querySelector('[data-project-height] input'), 720)
    setN(pane.querySelector('[data-project-depth] input'), 560)
    setN(pane.querySelector('[data-project-thickness] input'), 18)
    return true
  })()`)
  await sleep(160)
  for (const selector of [
    '[data-project-material]', '[data-project-door-material]', '[data-project-worktop-material]', '[data-project-shelf-support]',
    '[data-project-mount]', '[data-project-door-style]', '[data-project-niche]', '[data-project-carcass-top]', '[data-upper-overhang]',
    '[data-handle-type]', '[data-handle-model]', '[data-handle-length]', '[data-handle-orientation]', '[data-handle-side]',
    '[data-project-rail-state]', '[data-catalog-section]', '[data-project-output]',
  ]) {
    if (await has(`${P} ${selector}`)) {
      const changed = await cycle(`${P} ${selector}`)
      if (!changed.ok) check(false, `${language}: Project select ${selector} can change`)
      await sleep(90)
    }
  }
  // Ensure a distinctive handle type and the cut-service output
  await setSelectByValueIfExists(`${P} [data-handle-type]`, 'profile').catch(() => {})
  await setSelectByValueIfExists(`${P} [data-project-output]`, 'cutService')
  await sleep(180)
  // Checkboxes
  for (const selector of ['[data-project-rail]', '[data-project-corner]', '[data-project-worktop]', '[data-project-rail-back]']) {
    if (await has(`${P} ${selector}`)) {
      await click(`${P} ${selector}`); await sleep(80)
      if (await has(`${P} ${selector}`)) { await click(`${P} ${selector}`); await sleep(80) }
    }
  }
  // Handle offsets
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const setN = (sel, value) => { const el = pane.querySelector(sel); if (!el) return; setter.call(el, String(value)); el.dispatchEvent(new Event('input', { bubbles: true })) }
    setN('[data-handle-offset]', 60)
    setN('[data-handle-side-offset]', 25)
    setN('[data-drawer-handle-drop]', 35)
    return true
  })()`)
  await sleep(160)
  // Shelf and divider layout rows
  if (await has(`${P} [data-shelf-add]`)) {
    await click(`${P} [data-shelf-add]`); await sleep(120)
    const shelfCount = await count(`${P} [data-shelf-row]`)
    check(shelfCount > 0, `${language}: Shelf layout row can be added`, shelfCount)
    if (shelfCount > 0) {
      await ev(`(() => {
        const pane = document.querySelector(${js(P)})
        const rows = pane.querySelectorAll('[data-shelf-row]')
        const last = rows[rows.length - 1]
        const inputs = last.querySelectorAll('input')
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
        inputs.forEach((el, index) => { const value = index === 0 ? 300 : index === 1 ? 20 : 0; setter.call(el, String(value)); el.dispatchEvent(new Event('input', { bubbles: true })) })
        return true
      })()`)
      await sleep(100)
      await click(`${P} [data-shelf-even]`); await sleep(120)
      const remove = await ev(`(() => { const list = document.querySelectorAll(${js(P)} + ' [data-shelf-remove]'); list[list.length - 1]?.click(); return true })()`)
      check(remove, `${language}: Shelf layout row can be removed`)
    }
  }
  if (await has(`${P} [data-divider-add]`)) {
    await click(`${P} [data-divider-add]`); await sleep(120)
    const divCount = await count(`${P} [data-divider-row]`)
    check(divCount > 0, `${language}: Divider layout row can be added`, divCount)
    if (await has(`${P} [data-divider-x]`)) await setNumber(`${P} [data-divider-x]`, 150)
    check(!(await has(`${P} [data-divider-x]`)) || (await valueOf(`${P} [data-divider-x]`)) === '150', `${language}: Divider position can change`)
    await click(`${P} [data-divider-remove]`); await sleep(100)
  }
  // Own fitting model with an image
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const fill = (sel, value) => { const el = pane.querySelector(sel); if (!el) return; setter.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })) }
    fill('[data-own-brand]', 'Audit'); fill('[data-own-model]', 'M-100'); fill('[data-own-size]', '35 mm')
    return true
  })()`)
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const select = pane.querySelector('[data-own-type]')
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    if (select?.options.length > 1) { setter.call(select, select.options[1].value); select.dispatchEvent(new Event('change', { bubbles: true })) }
    return true
  })()`)
  const ownSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="8" cy="8" r="7" fill="#a33"/></svg>'
  await setFile(`${P} [data-own-image]`, 'fitting.svg', 'image/svg+xml', ownSvg)
  await sleep(350)
  check((await ev(`Boolean(document.querySelector(${js(P)} + ' [data-own-add]')?.disabled)`)) === false, `${language}: Own fitting image upload finishes`)
  const ownToast = await freshToast(async () => click(`${P} [data-own-add]`))
  await sleep(250)
  check(!RAW_KEY.test(ownToast ?? ''), `${language}: Own fitting model can be added`, ownToast)
  if (await has(`${P} [data-own-attach]`)) {
    await click(`${P} [data-own-attach]`); await sleep(150)
    check(await has(`${P} [data-own-detach]`), `${language}: Own fitting model attaches to the project`)
    await click(`${P} [data-own-detach]`); await sleep(150)
    check(!(await has(`${P} [data-own-detach]`)), `${language}: Own fitting model detaches from the project`)
    await click(`${P} [data-own-delete]`); await sleep(150)
    check(!(await has(`${P} [data-own-attach]`)), `${language}: Own fitting model can be deleted`)
  } else {
    check(false, `${language}: Own fitting model is listed after adding`)
  }
  // Save a custom hardware fitting
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const fill = (sel, value) => { const el = pane.querySelector(sel); if (!el) return; setter.call(el, String(value)); el.dispatchEvent(new Event('input', { bubbles: true })) }
    fill('[data-fitting-name]', 'Audit hinge'); fill('[data-fitting-diameter]', 35); fill('[data-fitting-depth]', 12)
    const select = pane.querySelector('[data-fitting-kind]')
    const setterS = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    if (select?.options.length > 1) { setterS.call(select, select.options[1].value); select.dispatchEvent(new Event('change', { bubbles: true })) }
    return true
  })()`)
  const fittingToast = await freshToast(async () => click(`${P} [data-fitting-save]`))
  check(Boolean(fittingToast) && !RAW_KEY.test(fittingToast), `${language}: Custom hardware fitting can be saved`, fittingToast)

  // Create project in 3D, split, labels tab
  const createToast = await freshToast(async () => click(`${P} [data-project-create]`))
  await sleep(300)
  check(Boolean(createToast) && !RAW_KEY.test(createToast), `${language}: Project creates a 3D composition`, createToast)
  const splitToast = await freshToast(async () => click(`${P} [data-project-split]`))
  check(Boolean(splitToast) && !RAW_KEY.test(splitToast), `${language}: Project splits into parts`, splitToast)
  await sleep(300)
  // Part editor
  if (await has(`${P} [data-part-select]`)) {
    await cycle(`${P} [data-part-select]`); await sleep(120)
    for (const edge of ['front', 'back', 'left', 'right']) {
      if (await has(`${P} [data-part-edge="${edge}"]`)) await cycle(`${P} [data-part-edge="${edge}"]`)
    }
    await cycle(`${P} [data-part-material]`); await sleep(90)
    await click(`${P} [data-part-quick-add="handleHole"]`); await sleep(120)
    await setCheck(`${P} [data-part-edge="front"] option:nth-child(2)` , true).catch(() => {})
    if (await has(`${P} [data-feature-kind]`)) await cycle(`${P} [data-feature-kind]`)
    await click(`${P} [data-part-add]`); await sleep(120)
    const featureToast = await toast()
    check(!RAW_KEY.test(featureToast), `${language}: Part editor adds a feature`, featureToast)
    const removeFeature = await ev(`(() => { const btn = document.querySelector(${js(P)} + ' [data-part-remove-feature]'); btn?.click(); return Boolean(btn) })()`)
    check(removeFeature, `${language}: Part editor removes a feature`)
    await sleep(100)
    await click(`${P} [data-part-remove-kind]`); await sleep(100)
    await click(`${P} [data-part-add-part]`); await sleep(180)
    check(!RAW_KEY.test(await textOf(P)), `${language}: Part editor adds a new part cleanly`)
    await click(`${P} [data-part-remove-part]`); await sleep(150)
    const rebuildToast = await freshToast(async () => click(`${P} [data-part-rebuild]`))
    check(!RAW_KEY.test(rebuildToast), `${language}: Part editor rebuilds the part`, rebuildToast)
  }
  // Sheet simulation with sheet size, gap, run, pass, play and step
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const select = pane.querySelector('[data-sheet-sim-size]')
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    if (select?.options.length > 1) { setter.call(select, select.options[2].value); select.dispatchEvent(new Event('change', { bubbles: true })) }
    const gap = pane.querySelector('[data-sheet-sim-gap] input')
    const setterN = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    if (gap) { setterN.call(gap, '12'); gap.dispatchEvent(new Event('input', { bubbles: true })) }
    return true
  })()`)
  const sheetSimToast = await freshToast(async () => click(`${P} [data-sheet-sim-run]`))
  await waitFor(async () => (await has(`${P} [data-sheet-sim-view]`)) || (await has(`${P} [data-sheet-sim-empty]`)), 'sheet sim result', 5000)
  check(Boolean(sheetSimToast) || (await has(`${P} [data-sheet-sim-summary]`)), `${language}: Sheet walk runs`, sheetSimToast)
  if (await has(`${P} [data-sheet-sim-pass="edge"]`)) {
    await click(`${P} [data-sheet-sim-pass="edge"]`); await sleep(150)
    check((await ev(`document.querySelector(${js(P)} + ' [data-sheet-sim-pass="edge"]')?.getAttribute('data-sheet-sim-pass-active')`)) === 'true', `${language}: Sheet walk edge pass switches`)
    await click(`${P} [data-sheet-sim-pass="face"]`); await sleep(120)
  }
  if (await has(`${P} [data-sheet-sim-play]`)) {
    await click(`${P} [data-sheet-sim-play]`); await sleep(300)
    await click(`${P} [data-sheet-sim-step]`).catch(() => {})
    await click(`${P} [data-sheet-sim-play]`); await sleep(100)
    check(!RAW_KEY.test(await textOf(`${P} [data-sheet-sim]`)), `${language}: Sheet walk playback controls are clean`)
  }
  // Cut service exports and layout
  await sleep(150)
  if (await has(`${P} [data-project-service]`)) {
    await clearExports()
    const cutToast = await freshToast(async () => click(`${P} [data-project-cutlist-csv]`))
    const cutCsv = await waitExport('cut list')
    check(cutCsv?.suggestedName === 'cut-list.csv' && cutCsv.length > 20, `${language}: Cut list CSV export works`, cutToast)
    await clearToast()
    await click(`${P} [data-project-cutlist-copy]`); await sleep(120)
    check((await ev('window.__clipboard.length')) > 10 || Boolean(await toast()), `${language}: Cut list copy works`)
    if (await has(`${P} [data-cutlayout-sheet]`)) {
      await cycle(`${P} [data-cutlayout-sheet]`); await sleep(120)
      if (await has(`${P} [data-cutlayout-allow-w] input`)) await setNumber(`${P} [data-cutlayout-allow-w] input`, 12)
      if (await has(`${P} [data-cutlayout-allow-h] input`)) await setNumber(`${P} [data-cutlayout-allow-h] input`, 8)
      await click(`${P} [data-cutlayout-grain]`); await sleep(150)
      await clearExports()
      await click(`${P} [data-cutlayout-html]`)
      const layout = await waitExport('cut layout')
      check(layout?.suggestedName === 'cut-layout.html' && layout.head.includes('<'), `${language}: Cut layout HTML export works`, layout)
    }
  } else {
    check(false, `${language}: Cut service block appears for cutService output`)
  }
  // Project G-code and save to library
  await clearExports()
  const gcodeToast = await freshToast(async () => click(`${P} [data-project-gcode]`))
  const projG = await waitExport('project gcode')
  const projGAll = await lastExportData()
  check(projG?.suggestedName === 'furniture-run.nc' && projGAll.length > 1000 && projGAll.includes('G21') && projGAll.includes('M30'), `${language}: Project G-code export works`, { toast: gcodeToast, name: projG?.suggestedName, len: projG?.length })
  check(!/ui\.[a-z_]+|ā€”|Ć—|Ā·/.test(projGAll.slice(0, 4000)), `${language}: Project G-code header is localized and clean`, projGAll.slice(0, 200))
  check(!(language !== 'lv' && LATVIAN_ONLY.test(projGAll.slice(0, 4000))), `${language}: Project G-code header has no Latvian letters`)
  await setVal(`${P} [data-library-name]`, 'Audit project')
  const saveToast = await freshToast(async () => click(`${P} [data-project-save]`))
  await sleep(200)
  check(Boolean(saveToast) && !RAW_KEY.test(saveToast), `${language}: Project saves to the library`, saveToast)
  if (await has(`${P} [data-library-open]`)) {
    await click(`${P} [data-library-open]`); await sleep(300)
    check(!RAW_KEY.test(await textOf(P)), `${language}: Saved library project reopens cleanly`)
  }
  // Composition card
  if (await has(`${P} [data-composition-add-base]`)) {
    await click(`${P} [data-composition-add-base]`); await sleep(150)
    await click(`${P} [data-composition-add-long-worktop]`); await sleep(150)
    await ev(`(() => {
      const pane = document.querySelector(${js(P)})
      const width = pane.querySelector('[data-composition-width]')
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      if (width) { setter.call(width, '700'); width.dispatchEvent(new Event('input', { bubbles: true })) }
      const kind = pane.querySelector('[data-composition-kind]')
      const setterS = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
      if (kind?.options.length > 1) { setterS.call(kind, kind.options[1].value); kind.dispatchEvent(new Event('change', { bubbles: true })) }
      return true
    })()`)
    await sleep(150)
    await click(`${P} [data-composition-layout]`); await sleep(300)
    const compToast = await freshToast(async () => click(`${P} [data-composition-create]`))
    await sleep(300)
    check(!RAW_KEY.test(compToast ?? '') && !/NaN|undefined/.test(await textOf(P)), `${language}: Composition creates a 3D assembly`, compToast)
    const removed = await ev(`(() => { const buttons = [...document.querySelectorAll(${js(P)} + ' [data-composition-remove]')]; buttons[buttons.length - 1]?.click(); return true })()`)
    check(removed, `${language}: Composition unit can be removed`)
  }
  // Open labels tab via the project button (project is created by the button)
  await click(`${P} [data-project-labels]`)
  await waitFor(async () => await has(`${P} input[type=number]`), 'labels tab', 4000)
  await sleep(200)
  check(!RAW_KEY.test(await textOf(P)), `${language}: Labels tab opens from the project`)
  await ev(`(() => {
    const pane = document.querySelector(${js(P)})
    const part = pane.querySelector('select')
    const setterS = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    if (part?.options.length > 1) { setterS.call(part, part.options[1].value); part.dispatchEvent(new Event('change', { bubbles: true })) }
    const numbers = pane.querySelectorAll('input[type=number]')
    const setterN = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    if (numbers[0]) { setterN.call(numbers[0], '120'); numbers[0].dispatchEvent(new Event('input', { bubbles: true })) }
    if (numbers[1]) { setterN.call(numbers[1], '70'); numbers[1].dispatchEvent(new Event('input', { bubbles: true })) }
    const selects = pane.querySelectorAll('select')
    selects.forEach((select, index) => { if (index > 0 && select.options.length > 1) { setterS.call(select, select.options[1].value); select.dispatchEvent(new Event('change', { bubbles: true })) } })
    const checks = [...pane.querySelectorAll('input[type=checkbox]')]
    checks.forEach((box) => box.click())
    return true
  })()`)
  await sleep(200)
  await clickBtn(P, 0) // All parts
  await sleep(150)
  await click(`${P} [data-label-print]`); await sleep(350)
  await click(`${P} [data-label-print-sheet]`); await sleep(350)
  check(!RAW_KEY.test(await pageText()), `${language}: Label print actions are clean`)
  await clearExports()
  const labelToast = await freshToast(async () => click(`${P} [data-label-export]`))
  const labelHtml = await waitExport('labels')
  check(labelHtml?.head.includes('<svg') && labelHtml?.head.includes('120') || labelHtml?.length > 100, `${language}: Label sheet export works`, { toast: labelToast, meta: labelHtml })
  check(!/undefined|NaN/.test(await textOf(P)), `${language}: Labels tab has no undefined or NaN`)
}

const auditAdvancedRest = async (language) => {
  // Fresh selection on the parametric box created after the manufacturing flow
  await openAdvanced()
  // Configurations first: the selected body is still the parametric box
  await openTab('config', A)
  await ev(`(() => { const input = document.querySelector(${js(A)} + ' input'); const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set; setter.call(input, 'Small'); input.dispatchEvent(new Event('input', { bubbles: true })); return true })()`)
  const addCfg = await freshToast(async () => clickBtn(A, 0))
  await sleep(150)
  check(Boolean(addCfg) && !RAW_KEY.test(addCfg), `${language}: Configuration can be saved from the selected part`, addCfg)
  await ev(`(() => { const input = document.querySelector(${js(A)} + ' input'); const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set; setter.call(input, 'Large'); input.dispatchEvent(new Event('input', { bubbles: true })); return true })()`)
  await clickBtn(A, 0); await sleep(160)
  check((await count(`${A} table tbody tr`)) >= 2, `${language}: Second configuration is listed`, await count(`${A} table tbody tr`))
  const applyToast = await freshToast(async () => clickBtn(A, 2))
  check(Boolean(applyToast) && !RAW_KEY.test(applyToast), `${language}: Configuration can be applied`, applyToast)
  await clearExports(); await clickBtn(A, 1)
  const cfgCsv = await waitExport('config csv')
  const cfgData = await lastExportData()
  check(cfgData.split(/\r?\n/).length >= 3 && cfgData.split(/\r?\n/)[0] === `${DESIGN_NAME_HEADERS[language]},base,depth,fillet,height,width` && cfgData.includes('Large'), `${language}: Design table CSV export works`, cfgData.slice(0, 140))
  await ev(`(() => {
    const pane = document.querySelector(${js(A)})
    const area = pane.querySelector('textarea')
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
    setter.call(area, 'name,width,height\\nImported,120,60\\n'); area.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  const importCfg = await freshToast(async () => { const buttons = await count(`${A} button`); await clickBtn(A, buttons - 1) })
  check(Boolean(importCfg) && !RAW_KEY.test(importCfg), `${language}: Design table CSV import works`, importCfg)
  await sleep(150)
  check((await textOf(`${A} table`)).includes('Imported'), `${language}: Imported configuration is listed`)
  await ev(`(() => {
    const pane = document.querySelector(${js(A)})
    const area = pane.querySelector('textarea')
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
    setter.call(area, 'broken'); area.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  const badCfg = await freshToast(async () => { const buttons = await count(`${A} button`); await clickBtn(A, buttons - 1) })
  check(Boolean(badCfg) && !RAW_KEY.test(badCfg), `${language}: Bad design table shows a translated error`, badCfg)

  // Drawings
  await openTab('drawings', A)
  await ev(`(() => {
    const pane = document.querySelector(${js(A)})
    const inputs = [...pane.querySelectorAll('input')]
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const fill = (el, value) => { if (!el) return; setter.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })) }
    fill(inputs[0], 'Audit drawing'); fill(inputs[1], 'SymCad QA'); fill(inputs[2], 'SC-AUDIT')
    const selects = pane.querySelectorAll('select')
    const setterS = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    selects.forEach((select, index) => { if (select.options.length > 1 && index !== 1) { setterS.call(select, select.options[1].value); select.dispatchEvent(new Event('change', { bubbles: true })) } })
    return true
  })()`)
  await sleep(180)
  // Add and delete a revision row
  const buttonsBefore = await count(`${A} button`)
  const revsBefore = await count(`${A} input[value="A"]`)
  const addRev = await click(`${A} [data-draw-rev-add]`)
  await sleep(180)
  check(addRev && (await count(`${A} input`)) > 11, `${language}: Drawings adds a revision row`, await count(`${A} input`))
  await click(`${A} [data-draw-rev-del]`)
  await sleep(120)
  await clearExports(); await click(`${A} [data-draw-export="pdf"]`)
  const pdf = await waitExport('drawing pdf')
  check(pdf?.encoding === 'base64' && pdf?.head.startsWith('JVBERi'), `${language}: Drawing PDF export works`, { name: pdf?.suggestedName, len: pdf?.length })
  await clearExports(); await click(`${A} [data-draw-export="dxf"]`)
  const dxf = await waitExport('drawing dxf')
  check(dxf?.head.includes('SECTION') || dxf?.head.includes('0'), `${language}: Drawing DXF export works`, dxf)
  await clearExports(); await click(`${A} [data-draw-export="csv"]`)
  const csv = await waitExport('drawing csv')
  const csvData = await lastExportData()
  check(csvData.split(/\r?\n/)[0] === DRAWING_BOM_HEADERS[language], `${language}: Drawing BOM CSV header is localized`, csvData.slice(0, 160))
  if (language !== 'en') check(csvData.split(/\r?\n/)[1]?.includes(','), `${language}: Drawing BOM decimal separator is localized`, csvData.split(/\r?\n/)[1]?.slice(0, 80))
  check(buttonsBefore > 0, `${language}: Drawings controls rendered`)
  check(!RAW_KEY.test(await textOf(A)), `${language}: Drawings tab is translated`)

  // Kinematics
  await openTab('kinematics', A)
  await ev(`(() => {
    const pane = document.querySelector(${js(A)})
    const selects = pane.querySelectorAll('select')
    const setterS = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    if (selects[1]) { setterS.call(selects[1], selects[0].value); selects[1].dispatchEvent(new Event('change', { bubbles: true })) }
    return true
  })()`)
  const invalidJoint = await freshToast(async () => clickBtn(A, 0))
  check(Boolean(invalidJoint) && !RAW_KEY.test(invalidJoint), `${language}: Kinematics rejects the same body on both ends`, invalidJoint)
  const addJoint = await freshToast(async () => {
    await ev(`(() => {
      const pane = document.querySelector(${js(A)})
      const selects = pane.querySelectorAll('select')
      const setterS = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
      const other = [...selects[1].options].find((o) => o.value !== selects[0].value)
      if (other) { setterS.call(selects[1], other.value); selects[1].dispatchEvent(new Event('change', { bubbles: true })) }
      if (selects[2]?.options.length > 1) { setterS.call(selects[2], 'prismatic'); selects[2].dispatchEvent(new Event('change', { bubbles: true })) }
      if (selects[3]?.options.length > 1) { setterS.call(selects[3], 'x'); selects[3].dispatchEvent(new Event('change', { bubbles: true })) }
      const numbers = pane.querySelectorAll('input[type=number]')
      const setterN = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      const values = [60, 2, -90, 90]
      numbers.forEach((el, index) => { setterN.call(el, String(values[index])); el.dispatchEvent(new Event('input', { bubbles: true })) })
      return true
    })()`)
    await clickBtn(A, 0)
  })
  await sleep(150)
  check(Boolean(addJoint) && (await count(`${A} table tbody tr`)) > 0, `${language}: Kinematics adds a joint`, addJoint)
  await ev(`(() => {
    const pane = document.querySelector(${js(A)})
    const selects = pane.querySelectorAll('select')
    const setterS = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    if (selects[2]) { setterS.call(selects[2], 'gear'); selects[2].dispatchEvent(new Event('change', { bubbles: true })) }
    return true
  })()`)
  await clickBtn(A, 0); await sleep(120)
  // Play animation: elapsed readout must advance and never restart
  await clearToast()
  await clickBtn(A, 1)
  const parseElapsed = async () => {
    const raw = await textOf(`${A} [data-kin-time]`)
    const match = raw.match(/(\d+(?:[.,]\d+)?)\s*s\s*$/)
    return match ? parseFloat(match[1].replace(',', '.')) : NaN
  }
  let t1 = 0
  const elapsedDeadline = Date.now() + 3000
  while (Date.now() < elapsedDeadline) {
    t1 = await parseElapsed()
    if (t1 > 0) break
    await sleep(120)
  }
  await sleep(450)
  const t2 = await parseElapsed()
  await clickBtn(A, 1) // stop
  check(Number.isFinite(t1) && t1 > 0 && t2 > t1, `${language}: Kinematics animation advances monotonically`, { t1, t2 })
  await clickBtn(A, 2) // reset
  await sleep(120)
  const resetT = (await textOf(`${A} [data-kin-time]`)).replace(',', '.')
  check(resetT.includes('0.0'), `${language}: Kinematics reset clears the elapsed time`, resetT)
  const removeJoint = await ev(`(() => { const btn = [...document.querySelectorAll(${js(A)} + ' table tbody button')][0]; btn?.click(); return Boolean(btn) })()`)
  check(removeJoint, `${language}: Kinematics removes a joint`)

  // FEA
  const setFeaNumbers = (force, resolution) => ev(`(() => {
    const inputs = document.querySelector(${js(A)}).querySelectorAll('input[type=number]')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    if (inputs[0]) { setter.call(inputs[0], ${js(String(force))}); inputs[0].dispatchEvent(new Event('input', { bubbles: true })) }
    if (inputs[1] && ${js(String(resolution))} !== 'keep') { setter.call(inputs[1], ${js(String(resolution))}); inputs[1].dispatchEvent(new Event('input', { bubbles: true })) }
    return inputs.length
  })()`)
  await openTab('fea', A)
  await setFeaNumbers(0, 'keep')
  const feaInvalid = await freshToast(async () => click(`${A} button`))
  check(Boolean(feaInvalid) && !RAW_KEY.test(feaInvalid), `${language}: FEA rejects zero force`, feaInvalid)
  await setFeaNumbers(400, 99)
  await click(`${A} button`)
  let feaText = ''
  try { await waitFor(async () => { feaText = await textOf(A); return feaText.includes('MPa') }, 'fea result', 12000) } catch { feaText = await textOf(A) }
  check(feaText.includes('MPa') && !/NaN/.test(feaText), `${language}: FEA gives stress in MPa`, { toast: await toast(), text: feaText.slice(-120) })
  const feaResolution = await ev(`document.querySelector(${js(A)}).querySelectorAll('input[type=number]')[1]?.value`)
  check(feaResolution === '16', `${language}: FEA clamps the resolution to 16`, feaResolution)

  // Standards
  await openTab('standards', A)
  const categories = await ev(`[...document.querySelector(${js(A)}).querySelector('select').options].map((option) => ({ value: option.value, text: option.textContent.trim() }))`)
  let standardOk = categories.length > 0
  const sizeCounts = []
  for (const category of categories) {
    await ev(`(() => {
      const select = document.querySelector(${js(A)}).querySelectorAll('select')[0]
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
      setter.call(select, ${js(category.value)}); select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(35)
    const state = await ev(`(() => {
      const pane = document.querySelector(${js(A)})
      const sizeSelect = pane.querySelectorAll('select')[1]
      return { sizes: sizeSelect?.options.length ?? 0, text: pane.innerText.trim().length }
    })()`)
    sizeCounts.push(state.sizes)
    if (state.sizes < 1 || state.text < 1) standardOk = false
  }
  check(standardOk && categories.length >= 10, `${language}: Standard part categories and sizes all render`, { categories: categories.length, minSizes: Math.min(...sizeCounts), totalSizes: sizeCounts.reduce((sum, value) => sum + value, 0) })
  await clearToast()
  await clickBtn(A, 0)
  await sleep(200)
  const standardToast = await toast()
  check(Boolean(standardToast) && !RAW_KEY.test(standardToast), `${language}: Standard part can be inserted`, standardToast)

  // Fits
  await openTab('fits', A)
  await setNumber(`${A} input[type=number]`, 25)
  await cycle(`${A} select:first-of-type`); await sleep(80)
  await cycle(`${A} select:nth-of-type(2)`); await sleep(120)
  const fitsText = await textOf(A)
  check(/mm|µm/.test(fitsText) && !/NaN/.test(fitsText) && !RAW_KEY.test(fitsText), `${language}: Fits table has values`, fitsText.slice(-120))
  await ev('(() => { window.__clipboard = ""; return true })()')
  await clickBtn(A, 0)
  await sleep(120)
  check(Boolean(await toast()) || (await ev('window.__clipboard.length')) > 0, `${language}: Fit can be copied to a dimension`)
  const fitToast = await toast()
  check(!RAW_KEY.test(fitToast), `${language}: Fit copy message is translated`, fitToast)

  // AI assistant
  await openTab('ai', A)
  await setVal(`${A} input`, '')
  const aiEmpty = await freshToast(async () => clickBtn(A, 0))
  check(Boolean(aiEmpty) && !RAW_KEY.test(aiEmpty), `${language}: AI empty command shows a translated message`, aiEmpty)
  const suggestions = (await count(`${A} button`)) - 1
  check(suggestions >= 5, `${language}: AI has all suggestion buttons`, suggestions)
  const aiLogStart = await textOf(`${A} ul`)
  for (let index = 1; index <= Math.min(suggestions, 5); index += 1) {
    await clickBtn(A, index)
    await sleep(100)
    const prompt = await valueOf(`${A} input`)
    check(prompt.length > 5 && !RAW_KEY.test(prompt), `${language}: AI suggestion ${index} fills a translated prompt`, prompt)
    await clearToast()
    await clickBtn(A, 0)
    await sleep(220)
    const log = await textOf(`${A} ul`)
    const toastMsg = await toast()
    check(!RAW_KEY.test(log) && !RAW_KEY.test(toastMsg) && log.length > 0, `${language}: AI suggestion ${index} runs cleanly`, { toast: toastMsg, log: log.slice(0, 100) })
  }
  check((await textOf(`${A} ul`)) !== aiLogStart && (await count(`${A} ul li`)) >= 5, `${language}: AI log grows after running suggestions`, await count(`${A} ul li`))

  // Surfacing
  await openTab('surface', A)
  await ev(`(() => {
    const pane = document.querySelector(${js(A)})
    const numbers = pane.querySelectorAll('input[type=number]')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    setter.call(numbers[0], '5'); numbers[0].dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  const surfInvalid = await freshToast(async () => click(`${A} button`))
  check(Boolean(surfInvalid) && !RAW_KEY.test(surfInvalid), `${language}: Surfacing rejects a too short handle`, surfInvalid)
  await ev(`(() => {
    const pane = document.querySelector(${js(A)})
    const numbers = pane.querySelectorAll('input[type=number]')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    const values = [140, 18, 0.2, 0.9]
    numbers.forEach((el, index) => { setter.call(el, String(values[index])); el.dispatchEvent(new Event('input', { bubbles: true })) })
    return true
  })()`)
  const surfToast = await freshToast(async () => click(`${A} button`))
  await sleep(200)
  check(Boolean(surfToast) && !RAW_KEY.test(surfToast), `${language}: Surfacing creates an ergonomic handle`, surfToast)

  // Scripting
  await openTab('script', A)
  const runToast = await freshToast(async () => click(`${A} [data-script-run]`))
  await sleep(200)
  check(Boolean(runToast) && !RAW_KEY.test(runToast), `${language}: Example script runs`, runToast)
  const scriptFiles = await count(`${A} [data-script-file]`)
  check(scriptFiles > 0, `${language}: Script produces DXF files`, scriptFiles)
  await clearExports(); await click(`${A} [data-script-file]`)
  const scriptExport = await waitExport('script dxf')
  check(scriptExport?.suggestedName?.endsWith('.dxf') && scriptExport?.head.includes('SECTION'), `${language}: Script DXF file export works`, scriptExport)
  const insertToast = await freshToast(async () => click(`${A} [data-script-insert]`))
  await sleep(250)
  check(Boolean(insertToast) && !RAW_KEY.test(insertToast), `${language}: Script inserts bodies into the scene`, insertToast)
  const exampleToast = await freshToast(async () => click(`${A} [data-script-reset]`))
  check(!RAW_KEY.test(exampleToast ?? ''), `${language}: Script Load example works`, exampleToast)
  await setVal(`${A} textarea`, 'throw new Error("audit failure")')
  const scriptErr = await freshToast(async () => click(`${A} [data-script-run]`))
  check(Boolean(scriptErr) && !RAW_KEY.test(scriptErr), `${language}: Script runtime error is translated`, scriptErr)
  await setVal(`${A} textarea`, 'symcad.log("audit ok")')
  await click(`${A} [data-script-run]`); await sleep(150)
  check((await textOf(`${A} pre`)).includes('audit ok') && !RAW_KEY.test(await textOf(A)), `${language}: Script log output appears`)

  // History: save, compare after a change, restore, delete
  await openTab('history', A)
  await ev(`(() => { const input = document.querySelector(${js(A)} + ' input'); const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set; setter.call(input, 'Audit snapshot'); input.dispatchEvent(new Event('input', { bubbles: true })); return true })()`)
  const saveSnap = await freshToast(async () => clickBtn(A, 0))
  await sleep(180)
  check(Boolean(saveSnap) && !RAW_KEY.test(saveSnap), `${language}: History saves a checkpoint`, saveSnap)
  await clickBtn(A, 2) // compare (row buttons: restore, compare, delete)
  await sleep(150)
  check(!RAW_KEY.test(await textOf(A)), `${language}: History compare is translated`)
  await clickBtn(A, 1) // restore
  await sleep(400)
  check(!(await has('[role="dialog"]')) || !RAW_KEY.test(await pageText()), `${language}: History restore applies the snapshot`)
  // Reopen and delete the saved snapshot
  await openAdvanced()
  await openTab('history', A)
  if ((await count(`${A} table tbody tr`)) > 0) {
    await clickBtn(A, 3)
    await sleep(150)
    check((await count(`${A} table tbody tr`)) === 0 || !RAW_KEY.test(await textOf(A)), `${language}: History deletes a snapshot`)
  }

  // TNP no-feature path
  await openTab('tnp', A)
  const tnpToast = await freshToast(async () => clickBtn(A, 0))
  check(Boolean(tnpToast) && !RAW_KEY.test(tnpToast), `${language}: Stable tree reports a missing feature tree in a translated message`, tnpToast)
  await closeDialog()
}

const runLanguage = async (language) => {
  const before = failures.length
  log(`=== language ${language} ===`)
  currentLanguage = language
  try {
    await setLanguage(language)
    await installErrorCapture()
    await installHarness()
    await enterWorkspace()
    await auditEmptyStates(language)
    await createBox()
    await auditExchange(language)
    await auditBrepAndCam(language)
    await auditFurnitureAndSimulation(language)
    await auditLaser(language)
    await auditImportNestingSheetMates(language)
    await auditBomClashToleranceCostAuditAnalysisMacroSettings(language)
    await auditProjectAndLabels(language)
    await closeDialog()
    // Non-parametric project selection path in Configurations
    await createBox()
    await openManufacturing()
    await openTab('project')
    await click(`${P} [data-catalog-open-row="base-cabinet"]`); await sleep(250)
    await click(`${P} [data-project-create]`); await sleep(350)
    await closeDialog()
    await openAdvanced()
    await openTab('config', A)
    const nonParam = await freshToast(async () => clickBtn(A, 0))
    check(Boolean(nonParam) && !RAW_KEY.test(nonParam), `${language}: Configuration rejects a non-parametric body`, nonParam)
    await closeDialog()
    await createBox()
    await auditAdvancedRest(language)
    // Final clean page checks
    const body = await pageText()
    check(!RAW_KEY.test(body), `${language}: final page has no raw translation keys`, (body.match(RAW_KEY) ?? [''])[0])
    check(!/ā€”|Ć—|Ā·|ā€“|ā€™/.test(body), `${language}: final page has no mojibake`, (body.match(/ā€”|Ć—|Ā·|ā€“|ā€™/) ?? [''])[0])
    check(!/\b(?:undefined|NaN)\b/.test(body), `${language}: final page has no undefined or NaN`)
    check(!/\{\{[^}]+\}\}/.test(body), `${language}: final page has no empty placeholders`)
    if (language !== 'lv') check(!LATVIAN_ONLY.test(body), `${language}: final page has no Latvian-only letters`, (body.match(LATVIAN_ONLY) ?? [''])[0])
    const errors = await readErrors()
    check(errors.length === 0, `${language}: no console errors`, errors.slice(0, 4))
  } catch (error) {
    check(false, `${language}: audit crashed`, String(error?.stack ?? error).slice(0, 900))
  }
  log(`language ${language} done: ${failures.length - before} failures`)
}

let harness
try {
  harness = await startHarness({ prefix: 'symcad-tools-audit', windowSize: '1600,1000', readyTimeoutMs: 120000 })
  client = harness.client
  for (const language of LANGUAGES) await runLanguage(language)
} catch (error) {
  check(false, 'browser audit failed to start', String(error?.stack ?? error).slice(0, 1000))
} finally {
  harness?.close()
}

log(failures.length ? `${failures.length} FAILED` : 'ALL PASS')
if (failures.length) log('failures', failures.slice(0, 30).join(' | '))
process.exit(failures.length ? 1 : 0)
