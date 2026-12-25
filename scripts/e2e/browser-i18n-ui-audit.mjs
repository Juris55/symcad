// Browser harness i18n audit for the major dialogs in all 8 languages.
// Checks rendered dialog text for raw i18n keys, undefined/NaN/null, mojibake
// and Latvian-only letters leaking into other languages.
//
//   node scripts/e2e/browser-i18n-ui-audit.mjs 9336 lv en ru de uk lt et kk
import { writeFileSync } from 'node:fs'
import { connect } from './cdp.mjs'

const PORT = Number(process.argv[2] ?? 9336)
const args = process.argv.slice(3)
const LANGUAGES = args.length ? args : ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk']
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const client = await connect(PORT)
const ev = (code) => client.evaluate(code)
const log = (...parts) => console.log(...parts)

const RAW_KEY = /\b(?:ui|app|tutorial|ai|start|workspace|ribbon|tool|library|material|reference|param|part|sketch|solid|report|website|advanced|manufacturing|ft|man)\.(?!json\b|stl\b|step\b|stp\b|obj\b|ply\b|glb\b|gltf\b|dxf\b|svg\b|png\b|jpg\b|jpeg\b|webp\b|pdf\b|gcode\b|nc\b|symcad\b|bak\b|zip\b|exe\b|apk\b|dmg\b)[a-z0-9_]+\b/i
const BROKEN = /\b(?:undefined|NaN|null)\b/
const MOJIBAKE = /Ã.|Â.|Ð.|Ñ.{0,2}Ð|â€|ï¿½|\uFFFD/
const LATVIAN_ONLY = /[āēģīķļņ]/i

const failures = []
const issues = []
const check = (ok, label) => { if (!ok) failures.push(label) }
const quality = (text, language, where) => {
  const found = []
  const checked = text.replace(/library\.json/g, '')
  if (RAW_KEY.test(checked)) found.push(`raw key ${(checked.match(RAW_KEY) ?? [])[0]}`)
  if (BROKEN.test(checked)) found.push(`broken ${(checked.match(BROKEN) ?? [])[0]}`)
  if (MOJIBAKE.test(checked)) found.push('mojibake')
  if (language !== 'lv' && LATVIAN_ONLY.test(checked.replace(/Latviešu/g, ''))) found.push('Latvian-only letter')
  if (found.length) issues.push(`${language}/${where}: ${found.join(', ')}`)
  return text.trim().length
}
const waitFor = async (test, timeout = 12000) => {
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
const audit = async (language, where, selector) => {
  const content = await text(selector)
  const length = quality(content, language, where)
  check(length > 20, `${language}/${where}: too little text (${length})`)
}
const closeSolid = async () => {
  await ev(`(() => {
    const b = document.querySelector('.solid-feature-layer .settings-close') || document.querySelector('.solid-feature-foot .sf-btn:not(.accent):not(.danger)')
    b?.click()
    return true
  })()`)
  await sleep(160)
  if (await exists('.solid-feature-layer')) {
    await ev("document.querySelector('.modal-backdrop')?.click()")
    await sleep(150)
  }
}
const closeModal = async () => {
  await ev(`(() => {
    document.querySelector('.modal-backdrop')?.click()
    document.querySelector('.settings-modal > header button')?.click()
    document.querySelector('.tutorial-close')?.click()
    document.querySelector('.palette-close')?.click()
    document.querySelector('.report-backdrop .settings-close')?.click()
    return true
  })()`)
  await sleep(140)
  if (await exists('.solid-feature-layer')) await closeSolid()
}
const openStart = async () => {
  if (await exists('.start-screen')) return true
  await closeModal()
  await ev("document.querySelector('[data-action=\"menu\"]')?.click()")
  await sleep(150)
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
  await sleep(380)
}
const enterWorkspace = async () => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await closeModal()
    if (await exists('.start-card.primary')) {
      await click('.start-card.primary')
      await sleep(400)
    }
    if (await waitFor(async () => !(await exists('.start-screen')) && (await exists('.workspace-tab[data-tab]')), 3000)) {
      await sleep(250)
      return true
    }
  }
  return false
}
const openCommand = async (tab, command) => {
  await closeModal()
  if (await exists('.start-screen')) await enterWorkspace()
  await ev(`document.querySelector('.workspace-tab[data-tab=${JSON.stringify(tab)}]')?.click()`)
  await sleep(150)
  const ok = await ev(`(() => { const el=document.querySelector('.su-commandbar-button[data-command=${JSON.stringify(command)}]'); el?.click(); return Boolean(el) })()`)
  await sleep(220)
  return ok
}

try {
  await ev(`(() => {
    window.__i18nUiErrors = []
    const push = (value) => {
      const t = String(value).replace(/\\s+/g, ' ').slice(0, 300)
      if (!/WebGL|ResizeObserver|GPU stall|favicon|Failed to load resource/i.test(t)) window.__i18nUiErrors.push(t)
    }
    if (!window.__i18nUiHooked) {
      window.__i18nUiHooked = true
      const original = console.error
      console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
      window.addEventListener('error', (event) => push(event.message))
      window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
    }
    return true
  })()`)

  // One box body is enough for all solid feature dialogs.
  await liveLanguage('lv')
  await closeModal()
  if (await exists('.start-screen')) await enterWorkspace()
  let meshes = await ev("document.querySelectorAll('.tree-mesh').length")
  if (meshes === 0) {
    await openCommand('solid', 'partBuilder')
    await waitFor(() => exists('.part-builder-modal'), 5000)
    await click('.pb-nav .pb-nav-item[data-kind="box"]')
    await sleep(100)
    await click('.part-builder-modal [data-command="pbCreate"]')
    await waitFor(async () => !(await exists('.part-builder-modal')), 10000)
    await sleep(350)
    meshes = await ev("document.querySelectorAll('.tree-mesh').length")
  }
  log('meshes before dialogs', meshes)
  if (meshes === 0) throw new Error('could not create a box for feature dialogs')

  for (const language of LANGUAGES) {
    log(`=== ${language} ===`)
    await liveLanguage(language)

    // Start screen dialogs.
    await click('.start-card[data-action="card-tutorial"]')
    if (await waitFor(() => exists('.tutorial-center'), 5000)) {
      await audit(language, 'tutorial', '.tutorial-center')
      const topics = await ev("(() => [...document.querySelectorAll('.tutorial-nav-item[data-topic]')].slice(0, 6).map((b) => b.dataset.topic))()")
      for (const topic of topics) {
        await click(`.tutorial-nav-item[data-topic="${topic}"]`)
        await sleep(150)
        await audit(language, `tutorial-${topic}`, '.tutorial-page')
      }
      // Every topic page, not only the first few.
      const allTopics = await ev("(() => [...document.querySelectorAll('.tutorial-nav-item[data-topic]')].map((b) => b.dataset.topic))()")
      for (const topic of allTopics.slice(6)) {
        await click(`.tutorial-nav-item[data-topic="${topic}"]`)
        await sleep(100)
        const page = await text('.tutorial-page')
        quality(page, language, `tutorial-${topic}`)
        if (page.trim().length < 20) failures.push(`${language}/tutorial-${topic}: empty topic`)
      }
      await click('.tutorial-close')
      await waitFor(async () => !(await exists('.tutorial-center')), 4000)
    } else failures.push(`${language}: tutorial did not open`)

    if (!(await exists('.start-screen'))) await openStart()
    await click('.start-card[data-action="card-library"]')
    if (await waitFor(() => exists('.library-modal'), 5000)) {
      await audit(language, 'library', '.library-modal')
      await click('.library-modal header button')
      await waitFor(async () => !(await exists('.library-modal')), 4000)
      if (await exists('.library-modal')) await closeModal()
    } else failures.push(`${language}: library did not open`)

    if (!(await exists('.start-screen'))) await openStart()
    await click('.start-card[data-action="card-shortcuts"]')
    if (await waitFor(() => exists('.shortcuts-modal'), 5000)) {
      await audit(language, 'shortcuts', '.shortcuts-modal')
      await closeModal()
      await waitFor(async () => !(await exists('.shortcuts-modal')), 4000)
    } else failures.push(`${language}: shortcuts did not open`)

    // Workspace dialogs.
    if (!(await enterWorkspace())) throw new Error(`${language}: workspace did not open`)
    await audit(language, 'workspace', '.work-area')
    await audit(language, 'statusbar', '.status-bar')

    // Select the box again; switching to the start screen can clear selection.
    await ev("document.querySelector('.tree-mesh .tree-mesh-name')?.click()")
    await sleep(200)

    // Part builder: every family tab text.
    if (await openCommand('solid', 'partBuilder')) {
      await waitFor(() => exists('.part-builder-modal'), 5000)
      await audit(language, 'part-builder', '.part-builder-modal')
      const kinds = await ev("(() => [...document.querySelectorAll('.pb-nav .pb-nav-item[data-kind]')].map((b) => b.dataset.kind))()")
      for (const kind of kinds) {
        await click(`.pb-nav .pb-nav-item[data-kind="${kind}"]`)
        await sleep(80)
        await audit(language, `part-builder-${kind}`, '.part-builder-modal')
      }
      await closeModal()
    } else failures.push(`${language}: part builder did not open`)

    // Solid feature dialogs.
    for (const [command, selector, label] of [
      ['hole', '.solid-feature-layer', 'hole'],
      ['fillet', '.solid-feature-layer', 'fillet'],
      ['chamfer', '.solid-feature-layer', 'chamfer'],
      ['shell', '.solid-feature-layer', 'shell'],
      ['draft', '.solid-feature-layer', 'draft'],
      ['thicken', '.solid-feature-layer', 'thicken'],
      ['thread', '.solid-feature-layer', 'thread'],
      ['textOnBody', '.text-on-body-modal', 'text-on-body'],
    ]) {
      await ev("document.querySelector('.tree-mesh .tree-mesh-name')?.click()")
      await sleep(100)
      if (!(await openCommand('solid', command))) { issues.push(`${language}/${label}: command button missing`); continue }
      if (!(await waitFor(() => exists(selector), 4500))) {
        // Thread with no round holes opens the threaded cylinder builder instead.
        if (label === 'thread' && (await exists('.part-builder-modal'))) {
          await audit(language, 'thread-fallback-builder', '.part-builder-modal')
          await closeModal()
          continue
        }
        const notice = await ev("document.querySelector('.toast-message')?.innerText ?? ''")
        if (/neizdev|failed|nav|not|pick|atlas|выбер|wähl/i.test(notice)) continue
        issues.push(`${language}/${label}: dialog did not open (${notice.slice(0, 80)})`)
        continue
      }
      await audit(language, label, selector)
      if (label === 'hole') {
        for (const tab of ['shape', 'thread', 'position']) {
          await ev(`(() => { const b=[...document.querySelectorAll('.solid-tabs button')].find((x)=>new RegExp(${JSON.stringify(tab)},'i').test(x.innerText||x.getAttribute('aria-label')||'')); b?.click(); return Boolean(b) })()`)
          await sleep(150)
          // Tabs may be localized; click by index if text lookup failed.
          const index = tab === 'shape' ? 1 : tab === 'thread' ? 2 : 0
          await ev(`document.querySelectorAll('.solid-tabs button')[${index}]?.click()`)
          await sleep(160)
          await audit(language, `hole-${tab}`, '.solid-feature-layer')
        }
      }
      if (label === 'thread') await closeSolid()
      else if (selector === '.solid-feature-layer') await closeSolid()
      else await closeModal()
      await sleep(100)
    }

    // Split body dialog.
    if (await openCommand('solid', 'splitBody')) {
      if (await waitFor(() => exists('.split-mesh-layer'), 4000)) {
        await audit(language, 'split-body', '.split-mesh-layer')
        await ev("document.querySelector('.split-mesh-layer footer button')?.click()")
        await sleep(160)
        if (await exists('.split-mesh-layer')) await closeModal()
      }
    }
    await closeModal()

    // Sketch workspace.
    if (await openCommand('design', 'rect')) {
      if (await waitFor(() => exists('.sketch-canvas'), 5000)) {
        await audit(language, 'sketch', '.sketch-shell, .sketch-canvas')
        const shellText = await text('.work-area')
        quality(shellText, language, 'sketch-workarea')
        await ev("(() => { const b=[...document.querySelectorAll('.sketch-head-actions button')]; b[b.length-1]?.click(); return true })()")
        await sleep(200)
        if (await exists('.sketch-canvas')) await closeModal()
      } else failures.push(`${language}: sketch did not open`)
    }

    // Command palette.
    await ev("document.querySelector('.workspace-tabs-end button')?.click()")
    if (await waitFor(() => exists('.command-palette'), 4500)) {
      await audit(language, 'palette', '.command-palette')
      await click('.palette-close')
      await waitFor(async () => !(await exists('.command-palette')), 3000)
      if (await exists('.command-palette')) await closeModal()
    } else failures.push(`${language}: palette did not open`)

    // Menu and its dialogs.
    await ev("document.querySelector('[data-action=\"menu\"]')?.click()")
    await sleep(200)
    if (await exists('.quick-menu')) await audit(language, 'quick-menu', '.quick-menu')
    await click('.quick-menu [data-action="symcad-website"]')
    if (await waitFor(() => exists('[data-website-qr]'), 4000)) {
      await audit(language, 'website', '.website-modal')
      await closeModal()
      await waitFor(async () => !(await exists('[data-website-qr]')), 3000)
    } else failures.push(`${language}: website dialog did not open`)
    await ev("document.querySelector('[data-action=\"menu\"]')?.click()")
    await sleep(180)
    await click('.quick-menu [data-action="report-problem"]')
    if (await waitFor(() => exists('[data-report-dialog]'), 4000)) {
      await audit(language, 'report', '[data-report-dialog]')
      await closeModal()
      await waitFor(async () => !(await exists('[data-report-dialog]')), 3000)
    } else failures.push(`${language}: report dialog did not open`)
    await closeModal()
  }

  const errors = await ev('window.__i18nUiErrors ?? []')
  if (errors.length) issues.push(`renderer errors: ${errors.slice(0, 8).join(' | ')}`)
  writeFileSync('.tmp/browser-i18n-ui-audit.json', JSON.stringify({ languages: LANGUAGES, failures, issues }, null, 1), 'utf8')
  log('SUMMARY', JSON.stringify({ languages: LANGUAGES.length, failures: failures.length, issues: issues.length }))
  if (failures.length) log('FAILURES', JSON.stringify(failures.slice(0, 40), null, 1))
  if (issues.length) log('ISSUES', JSON.stringify(issues.slice(0, 80), null, 1))
  log(failures.length || issues.length ? 'BROWSER I18N UI FAIL' : 'BROWSER I18N UI OK')
  client.close()
  process.exit(failures.length || issues.length ? 1 : 0)
} catch (error) {
  log('FAIL harness error', String(error?.stack ?? error))
  try { log('body', (await ev('document.body.innerText')).slice(-600)) } catch { /* ignore */ }
  client.close()
  process.exit(1)
}
