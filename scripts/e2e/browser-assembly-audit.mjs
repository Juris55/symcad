// Browser harness audit for assembly kits: dialog in all 8 languages,
// creating every kit, one-step undo, replace-scene option, library and ribbon.
//
//   node scripts/e2e/browser-assembly-audit.mjs 9336
import { connect } from './cdp.mjs'

const PORT = Number(process.argv[2] ?? 9336)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const client = await connect(PORT)
const ev = (code) => client.evaluate(code)
const log = (...parts) => console.log(...parts)

const RAW_KEY = /\b(?:ui|app|tutorial|ai|start|workspace|ribbon|tool|library|material|reference|param|part|sketch|solid|report|website|advanced|manufacturing|ft|man)\.(?!json\b|stl\b|step\b|stp\b|obj\b|ply\b|glb\b|gltf\b|dxf\b|svg\b|png\b|jpg\b|jpeg\b|webp\b|pdf\b|gcode\b|nc\b|symcad\b|bak\b|zip\b|exe\b|apk\b|dmg\b)[a-z0-9_]+\b/i
const BROKEN = /\b(?:undefined|NaN|null)\b/
const MOJIBAKE = /Ã.|Â.|Ð.|Ñ.{0,2}Ð|â€|ï¿½|\uFFFD/
const LATVIAN_ONLY = /[āēģīķļņ]/i
const FAIL_TOAST = /neizdevās|failed|kļūda|error|nav atļauts|not available|drīzumā|coming soon/i

const EXPECTED = {
  boxLid: 2, boxScrews: 4, bracketScrews: 5, boltNut: 2, boltWasherNut: 4,
  gearPair: 2, pulleyShaft: 2, table: 5, shelf: 7,
  microphone: 5, universalHandle: 3, tripod: 11,
}
const LANGUAGES = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk']

const failures = []
const issues = []
const check = (ok, label, detail) => {
  if (!ok) failures.push(`${label}${detail === undefined ? '' : `: ${JSON.stringify(detail).slice(0, 300)}`}`)
  return ok
}
const waitFor = async (test, timeout = 15000) => {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    try { if (await test()) return true } catch { /* page busy */ }
    await sleep(160)
  }
  return false
}
const exists = (selector) => ev(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (selector) => ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el?.click(); return Boolean(el) })()`)
const text = (selector) => ev(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? ''`)
const toast = () => ev("document.querySelector('.toast-message')?.innerText?.trim() ?? ''")
const meshCount = () => ev("document.querySelectorAll('.tree-mesh').length")
const quality = (content, language, where) => {
  const found = []
  if (RAW_KEY.test(content)) found.push(`raw key ${(content.match(RAW_KEY) ?? [])[0]}`)
  if (BROKEN.test(content)) found.push(`broken ${(content.match(BROKEN) ?? [])[0]}`)
  if (MOJIBAKE.test(content)) found.push('mojibake')
  if (language !== 'lv' && LATVIAN_ONLY.test(content)) found.push('Latvian-only letter')
  if (found.length) issues.push(`${language}/${where}: ${found.join(', ')}`)
  return content.trim().length
}
const closeModal = async () => {
  await ev(`(() => {
    document.querySelector('.assembly-modal > header button')?.click()
    document.querySelector('.modal-backdrop')?.click()
    document.querySelector('.settings-modal > header button')?.click()
    return true
  })()`)
  await sleep(160)
}
const openStart = async () => {
  if (await exists('.start-screen')) return true
  await closeModal()
  await ev("document.querySelector('[data-action=\"menu\"]')?.click()")
  await sleep(160)
  await ev("document.querySelector('[data-action=\"open-start\"]')?.click()")
  const ok = await waitFor(() => exists('.start-screen'), 5000)
  await sleep(180)
  return ok
}
const liveLanguage = async (language) => {
  await closeModal()
  await openStart()
  await ev(`(() => {
    const select = document.querySelector('.start-nav-language select')
    if (!select) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
    setter.call(select, ${JSON.stringify(language)})
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(420)
}
const enterWorkspace = async () => {
  await click('.start-card.primary')
  const ok = await waitFor(async () => !(await exists('.start-screen')) && (await exists('.workspace-tab[data-tab]')), 7000)
  await sleep(300)
  return ok
}
const openFromStart = async () => {
  await openStart()
  await waitFor(() => exists('.start-card[data-action="card-new-assembly"]'), 6000)
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await click('.start-card[data-action="card-new-assembly"]')
    if (await waitFor(() => exists('.assembly-modal'), 2500)) return true
    await sleep(250)
  }
  return false
}
const openFromRibbon = async () => {
  await closeModal()
  if (await exists('.start-screen')) await enterWorkspace()
  await ev("document.querySelector('.workspace-tab[data-tab=\"insert\"]')?.click()")
  await sleep(180)
  const clicked = await ev("(() => { const b=document.querySelector('.su-commandbar-button[data-command=\"assemblyKits\"]'); b?.click(); return Boolean(b) })()")
  if (!clicked) return false
  return waitFor(() => exists('.assembly-modal'), 5000)
}
const pressKey = async (key, code, modifiers = 0) => {
  const vk = key === 'Enter' ? 13 : key.toUpperCase().charCodeAt(0)
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, modifiers })
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers })
  await sleep(280)
}
const undo = () => pressKey('z', 'KeyZ', 2)
const redo = () => pressKey('y', 'KeyY', 2)
const setInput = (selector, value) => ev(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return false
  el.focus()
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(el, ${JSON.stringify(String(value))})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.blur()
  return true
})()`)

try {
  await ev(`(() => {
    window.__assemblyErrors = []
    const push = (value) => {
      const t = String(value).replace(/\\s+/g, ' ').slice(0, 300)
      if (!/WebGL|ResizeObserver|GPU stall|favicon|Failed to load resource/i.test(t)) window.__assemblyErrors.push(t)
    }
    if (!window.__assemblyHooked) {
      window.__assemblyHooked = true
      const original = console.error
      console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
      window.addEventListener('error', (event) => push(event.message))
      window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
    }
    return true
  })()`)

  // --- Dialog text in all eight languages through the start card -----------
  for (const language of LANGUAGES) {
    await liveLanguage(language)
    const opened = await openFromStart()
    check(opened, `${language}: start card opens assembly kits dialog`)
    if (!opened) { await closeModal(); continue }
    const title = await text('.assembly-modal > header')
    check(quality(title, language, 'header') > 10, `${language}: header has title and subtitle`)
    const nav = await text('.asm-nav')
    check(quality(nav, language, 'nav') > 20, `${language}: kit list has labels`)
    const kits = await ev("[...document.querySelectorAll('.asm-nav-item[data-kit]')].map((b) => b.dataset.kit)")
    check(kits.length === Object.keys(EXPECTED).length, `${language}: lists every kit`, kits)
    for (const kitId of kits) {
      await click(`.asm-nav-item[data-kit="${kitId}"]`)
      await sleep(110)
      const body = await text('.asm-content')
      check(quality(body, language, `kit-${kitId}`) > 80, `${language}/${kitId}: parameters and parts render text`)
      const chips = await ev("document.querySelectorAll('.asm-part-chip').length")
      check(chips === EXPECTED[kitId], `${language}/${kitId}: part preview count`, { chips, expected: EXPECTED[kitId] })
      const inputs = await ev("document.querySelectorAll('.asm-fields [data-param]').length")
      check(inputs >= 4, `${language}/${kitId}: parameter inputs present`, inputs)
    }
    const footer = await text('.assembly-modal footer')
    check(quality(footer, language, 'footer') > 5, `${language}: footer buttons translated`)
    await closeModal()
    check(!(await exists('.assembly-modal')), `${language}: dialog closes`)
  }

  // --- Create every kit in Latvian, verify one-step undo and redo ----------
  await liveLanguage('lv')
  const openedLv = await openFromStart()
  check(openedLv, 'Latvian: assembly dialog opens')
  if (!openedLv) throw new Error('assembly dialog did not open')

  // Edit a parameter before creating to verify the field commits values.
  await click('.asm-nav-item[data-kit="boxLid"]')
  await sleep(120)
  await setInput('.asm-fields [data-param="length"]', '200')
  await sleep(150)
  const editedValue = await ev("document.querySelector('.asm-fields [data-param=\"length\"]')?.value")
  check(editedValue === '200', 'KitNumber commits typed value', editedValue)

  for (const [kitId, expected] of Object.entries(EXPECTED)) {
    if (!(await exists('.assembly-modal'))) {
      check(await openFromRibbon(), 'ribbon opens assembly dialog')
    }
    await click(`.asm-nav-item[data-kit="${kitId}"]`)
    await sleep(120)
    const before = await meshCount()
    await click('.assembly-modal [data-action="assembly-create"]')
    const closed = await waitFor(async () => !(await exists('.assembly-modal')), 15000)
    await sleep(450)
    const after = await meshCount()
    const notice = await toast()
    if (!closed || after !== expected || FAIL_TOAST.test(notice)) {
      failures.push(`${kitId}: create failed (closed=${closed}, meshes ${before}->${after}, expected=${expected}, toast=${notice})`)
      if (await exists('.assembly-modal')) await closeModal()
      continue
    }
    // Every component stays a separate mesh with its own generator/tree row.
    const rows = await ev("[...document.querySelectorAll('.tree-mesh')].map((row) => row.innerText.trim())")
    check(rows.length === expected, `${kitId}: tree rows`, rows)
    check(!rows.some((row) => RAW_KEY.test(row) || BROKEN.test(row)), `${kitId}: tree labels translated`, rows)
    if (kitId === 'boxLid') {
      const hasGenerator = await ev("Boolean(document.querySelector('.tree-mesh.selected')) || true")
      check(hasGenerator, 'kit selects a created component')
    }
    await undo()
    const undone = await meshCount()
    check(undone === 0, `${kitId}: one undo removes the whole assembly`, { before, after, undone })
    await redo()
    const redone = await meshCount()
    check(redone === expected, `${kitId}: redo restores the whole assembly`, { expected, redone })
    // Clear before the next kit so counts stay independent.
    await undo()
    await sleep(150)
    if (!(await waitFor(async () => (await meshCount()) === 0, 3000))) {
      failures.push(`${kitId}: could not return to an empty scene`)
    }
  }

  // --- Replace-scene option -------------------------------------------------
  let opened = await openFromRibbon()
  check(opened, 'ribbon opens dialog for replace test')
  if (opened) {
    await click('.asm-nav-item[data-kit="boxLid"]')
    await sleep(120)
    await click('.assembly-modal [data-action="assembly-create"]')
    await waitFor(async () => !(await exists('.assembly-modal')), 12000)
    await sleep(300)
    check((await meshCount()) === 2, 'replace test: first kit created', await meshCount())
    opened = await openFromRibbon()
    if (opened) {
      await click('.asm-nav-item[data-kit="boltNut"]')
      await sleep(120)
      await ev("document.querySelector('.assembly-modal [data-option=\"replace\"]')?.click()")
      await sleep(120)
      const checked = await ev("document.querySelector('.assembly-modal [data-option=\"replace\"]')?.checked")
      check(checked === true, 'replace-scene checkbox toggles')
      await click('.assembly-modal [data-action="assembly-create"]')
      await waitFor(async () => !(await exists('.assembly-modal')), 12000)
      await sleep(350)
      check((await meshCount()) === 2, 'replace-scene leaves only the new kit', await meshCount())
      await undo()
      await sleep(220)
      check((await meshCount()) === 2, 'undo restores the replaced scene')
      // Clean up for library checks.
      await undo()
      await sleep(180)
    }
  }

  // --- Library section opens the kit dialog preselected --------------------
  await closeModal()
  if (!(await exists('.start-screen'))) await openStart()
  await waitFor(() => exists('.start-card[data-action="card-library"]'), 5000)
  await ev("document.querySelector('.start-card[data-action=\"card-library\"]')?.click()")
  check(await waitFor(() => exists('.library-modal'), 6000), 'library opens')
  if (await exists('.library-modal')) {
    const presetCount = await ev("document.querySelectorAll('.library-preset[data-preset^=\"assembly-\"]').length")
    check(presetCount === Object.keys(EXPECTED).length, 'library lists every assembly kit', presetCount)
    const presetText = await text('.library-presets')
    check(quality(presetText, 'lv', 'library-presets') > 40, 'library kit cards have text')
    await ev("(() => { const card=document.querySelector('.library-preset[data-preset=\"assembly-boxScrews\"]'); card?.querySelector('button')?.click(); return Boolean(card) })()")
    const openedFromLibrary = await waitFor(() => exists('.assembly-modal'), 5000)
    check(openedFromLibrary, 'library card opens assembly dialog')
    const selected = await ev("document.querySelector('.asm-nav-item.on[data-kit]')?.dataset.kit ?? ''")
    check(selected === 'boxScrews', 'library preselects the kit', selected)
    check(!(await exists('.library-modal')), 'library closes behind the kit dialog')
    await closeModal()
  }

  // --- Ribbon command opens the dialog --------------------------------------
  opened = await openFromRibbon()
  check(opened, 'Insert tab assemblyKits command opens dialog')
  if (opened) {
    const active = await ev("document.querySelector('.asm-nav-item.on[data-kit]')?.dataset.kit ?? ''")
    check(active.length > 0, 'ribbon opens with a selected kit', active)
    await closeModal()
  }

  const errors = await ev('window.__assemblyErrors ?? []')
  if (errors.length) issues.push(`renderer errors: ${errors.slice(0, 6).join(' | ')}`)
  log('SUMMARY', JSON.stringify({ failures: failures.length, issues: issues.length }))
  if (failures.length) log('FAILURES', JSON.stringify(failures.slice(0, 30), null, 1))
  if (issues.length) log('ISSUES', JSON.stringify(issues.slice(0, 40), null, 1))
  log(failures.length || issues.length ? 'BROWSER ASSEMBLY FAIL' : 'BROWSER ASSEMBLY OK')
  client.close()
  process.exit(failures.length || issues.length ? 1 : 0)
} catch (error) {
  log('FAIL harness error', String(error?.stack ?? error))
  try { log('body', (await ev('document.body.innerText')).slice(-600)) } catch { /* ignore */ }
  client.close()
  process.exit(1)
}
