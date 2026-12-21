// Browser harness workflow audit: real dialogs, part creation, solid features,
// library/tutorial/menu/palette, icon settings and live language switching.
//
//   node scripts/e2e/browser-workflows-audit.mjs 9336
import { writeFileSync } from 'node:fs'
import { connect } from './cdp.mjs'

const PORT = Number(process.argv[2] ?? 9336)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const client = await connect(PORT)
const ev = (code) => client.evaluate(code)
const log = (...parts) => console.log(...parts)

const RAW_KEY = /\b(?:ui|app|tutorial|ai|start|workspace|ribbon|tool|library|material|reference|param|part|sketch|solid|report|website|advanced|manufacturing|ft|man)\.(?!json\b|stl\b|step\b|stp\b|obj\b|ply\b|glb\b|gltf\b|dxf\b|svg\b|png\b|jpg\b|jpeg\b|webp\b|pdf\b|gcode\b|nc\b|symcad\b|bak\b|zip\b|exe\b|apk\b|dmg\b)[a-z0-9_]+\b/i
const BROKEN = /\b(?:undefined|NaN|null)\b/
const MOJIBAKE = /Ã.|Â.|Ð.|Ñ.{0,2}Ð|â€|ï¿½|\uFFFD/
const FAIL_TOAST = /neizdevās|failed|kļūda|error|nav atļauts|not available|drīzumā|coming soon/i

const failures = []
const issues = []
const check = (ok, label, detail) => {
  if (!ok) failures.push(`${label}${detail === undefined ? '' : `: ${JSON.stringify(detail).slice(0, 350)}`}`)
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
const clickText = (selector, pattern) => ev(`(() => {
  const rx = new RegExp(${JSON.stringify(pattern)}, 'i')
  const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((item) => rx.test(item.innerText || item.getAttribute('aria-label') || item.title || ''))
  el?.click()
  return Boolean(el)
})()`)
const toast = () => ev("document.querySelector('.toast-message')?.innerText?.trim() ?? ''")
const meshCount = () => ev("document.querySelectorAll('.tree-mesh').length")
const bodyHas = (pattern) => ev(`new RegExp(${JSON.stringify(pattern)}, 'i').test(document.body.innerText || '')`)
const textQuality = (text, where) => {
  const checked = text.replace(/library\.json/g, '')
  if (RAW_KEY.test(checked)) issues.push(`${where}: raw key ${(checked.match(RAW_KEY) ?? [])[0]}`)
  if (BROKEN.test(checked)) issues.push(`${where}: broken word ${(checked.match(BROKEN) ?? [])[0]}`)
  if (MOJIBAKE.test(checked)) issues.push(`${where}: mojibake`)
}
const auditModalText = async (selector, where) => {
  const text = await ev(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? ''`)
  check(text.trim().length > 30, `${where}: dialog has text`, text.length)
  textQuality(text, where)
}
const pressKey = async (key, code, modifiers = 0) => {
  const vk = key === 'Enter' ? 13 : key === 'Escape' ? 27 : key.toUpperCase().charCodeAt(0)
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, modifiers })
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers })
  await sleep(120)
}
const undo = async () => {
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 })
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 })
  await sleep(260)
}
const closeModal = async () => {
  await ev(`(() => {
    document.querySelector('.modal-backdrop')?.click()
    document.querySelector('.settings-modal > header button')?.click()
    document.querySelector('.tutorial-close')?.click()
    document.querySelector('.palette-close')?.click()
    document.querySelector('.report-backdrop .settings-close')?.click()
    document.querySelector('.solid-feature-foot .sf-btn:not(.accent):not(.danger)')?.click()
    return true
  })()`)
  await sleep(180)
}
const openStart = async () => {
  if (await exists('.start-screen')) return true
  await closeModal()
  await ev("document.querySelector('[data-action=\"menu\"]')?.click()")
  await sleep(160)
  await ev("document.querySelector('[data-action=\"open-start\"]')?.click()")
  const ok = await waitFor(() => exists('.start-screen'), 5000)
  await sleep(200)
  return ok
}
const liveLanguage = async (language) => {
  await openStart()
  await ev(`(() => {
    const select = document.querySelector('.start-nav-language select')
    if (!select) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
    setter.call(select, ${JSON.stringify(language)})
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(400)
}
const enterWorkspace = async () => {
  await click('.start-card.primary')
  const ok = await waitFor(async () => !(await exists('.start-screen')) && (await exists('.workspace-tab[data-tab]')), 7000)
  await sleep(350)
  return ok
}
const setInput = (selector, value) => ev(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return false
  const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
  setter.call(el, ${JSON.stringify(String(value))})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)

async function openRibbonCommand(tab, command) {
  await closeModal()
  if (await exists('.start-screen')) await enterWorkspace()
  await ev(`document.querySelector('.workspace-tab[data-tab=${JSON.stringify(tab)}]')?.click()`)
  await sleep(200)
  const ok = await ev(`(() => { const el = document.querySelector('.su-commandbar-button[data-command=${JSON.stringify(command)}]'); el?.click(); return Boolean(el) })()`)
  await sleep(250)
  return ok
}

try {
  await ev(`(() => {
    window.__workflowErrors = []
    const push = (value) => {
      const text = String(value).replace(/\\s+/g, ' ').slice(0, 300)
      if (!/WebGL|ResizeObserver|GPU stall|favicon|Failed to load resource/i.test(text)) window.__workflowErrors.push(text)
    }
    if (!window.__workflowHooked) {
      window.__workflowHooked = true
      const original = console.error
      console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
      window.addEventListener('error', (event) => push(event.message))
      window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
    }
    return true
  })()`)

  // Fresh state through the UI: open start screen in Latvian.
  await liveLanguage('lv')
  await closeModal()
  await openStart()

  // --- Start screen: tutorial, library, shortcuts -------------------------
  await click('.start-card[data-action="card-tutorial"]')
  check(await waitFor(() => exists('.tutorial-center'), 6000), 'start tutorial opens')
  if (await exists('.tutorial-center')) {
    await auditModalText('.tutorial-center', 'tutorial')
    const topicCount = await ev("document.querySelectorAll('.tutorial-nav-item[data-topic]').length")
    check(topicCount >= 8, 'tutorial has topics', topicCount)
    const emptyTopics = []
    for (const topic of await ev("(() => [...document.querySelectorAll('.tutorial-nav-item[data-topic]')].slice(0, 8).map((b) => b.dataset.topic))()")) {
      await click(`.tutorial-nav-item[data-topic="${topic}"]`)
      await sleep(160)
      const text = await ev("document.querySelector('.tutorial-page')?.innerText ?? ''")
      if (text.trim().length < 30) emptyTopics.push(topic)
      textQuality(text, `tutorial-${topic}`)
    }
    check(emptyTopics.length === 0, 'tutorial topics render content', emptyTopics)
    // Search with no matches shows an empty message.
    await setInput('.tutorial-search input', 'zzzz-no-topic')
    await sleep(200)
    const emptySearch = await ev("document.querySelector('.tutorial-empty')?.innerText ?? ''")
    check(emptySearch.trim().length > 0, 'tutorial search empty state', emptySearch)
    await setInput('.tutorial-search input', '')
    await sleep(150)
    await click('.tutorial-close')
    check(await waitFor(async () => !(await exists('.tutorial-center')), 4000), 'tutorial closes')
  }

  if (!(await exists('.start-screen'))) await openStart()
  await click('.start-card[data-action="card-library"]')
  check(await waitFor(() => exists('.library-modal'), 6000), 'start library opens')
  if (await exists('.library-modal')) {
    await auditModalText('.library-modal', 'library')
    const items = await ev("document.querySelectorAll('.library-modal button').length")
    check(items >= 2, 'library renders controls', items)
    await click('.library-modal header button')
    await waitFor(async () => !(await exists('.library-modal')), 4000)
    if (await exists('.library-modal')) { await closeModal() }
    check(!(await exists('.library-modal')), 'library closes')
  }

  if (!(await exists('.start-screen'))) await openStart()
  await click('.start-card[data-action="card-shortcuts"]')
  check(await waitFor(() => exists('.shortcuts-modal'), 6000), 'start shortcuts opens')
  if (await exists('.shortcuts-modal')) {
    await auditModalText('.shortcuts-modal', 'shortcuts')
    const rows = await ev("document.querySelectorAll('.shortcut-row').length")
    check(rows >= 5, 'shortcuts has rows', rows)
    await closeModal()
    await waitFor(async () => !(await exists('.shortcuts-modal')), 4000)
    check(!(await exists('.shortcuts-modal')), 'shortcuts closes')
  }

  // --- Workspace menu: website and problem report -------------------------
  if (!(await enterWorkspace())) throw new Error('workspace did not open')
  await ev("document.querySelector('[data-action=\"menu\"]')?.click()")
  await sleep(250)
  check(await exists('.quick-menu'), 'quick menu opens')
  const menuText = await ev("document.querySelector('.quick-menu')?.innerText ?? ''")
  textQuality(menuText, 'quick-menu')
  const menuButtons = await ev("document.querySelectorAll('.quick-menu > button').length")
  check(menuButtons >= 10, 'quick menu has entries', menuButtons)

  await click('.quick-menu [data-action="symcad-website"]')
  check(await waitFor(() => exists('[data-website-qr]'), 5000), 'website dialog opens')
  if (await exists('[data-website-qr]')) {
    await auditModalText('.modal-backdrop', 'website')
    check(await exists('[data-website-qr] svg, [data-website-qr] canvas, [data-website-qr] img'), 'website QR renders')
    await closeModal()
    await waitFor(async () => !(await exists('[data-website-qr]')), 4000)
    check(!(await exists('[data-website-qr]')), 'website dialog closes')
  }

  await ev("document.querySelector('[data-action=\"menu\"]')?.click()")
  await sleep(200)
  await click('.quick-menu [data-action="report-problem"]')
  check(await waitFor(() => exists('[data-report-dialog]'), 5000), 'problem report opens')
  if (await exists('[data-report-dialog]')) {
    await auditModalText('[data-report-dialog]', 'problem-report')
    const fields = await ev("document.querySelectorAll('[data-report-dialog] [data-field]').length")
    check(fields >= 3, 'problem report has fields', fields)
    await closeModal()
    await waitFor(async () => !(await exists('[data-report-dialog]')), 4000)
    check(!(await exists('[data-report-dialog]')), 'problem report closes')
  }

  // --- Command palette ----------------------------------------------------
  await ev("document.querySelector('.workspace-tabs-end button')?.click()")
  check(await waitFor(() => exists('.command-palette'), 5000), 'command palette opens')
  if (await exists('.command-palette')) {
    await auditModalText('.command-palette', 'command-palette')
    const before = await ev("document.querySelectorAll('.palette-entry').length")
    check(before >= 10, 'command palette lists commands', before)
    await setInput('.command-palette input', 'taisnstūris')
    await sleep(250)
    const filtered = await ev("document.querySelectorAll('.palette-entry').length")
    const labels = await ev("(() => [...document.querySelectorAll('.palette-label')].map((e) => e.innerText).slice(0, 4))()")
    check(filtered > 0 && filtered < before, 'command palette filters in Latvian', { before, filtered, labels })
    await setInput('.command-palette input', 'zzzz-no-command')
    await sleep(180)
    const empty = await ev("document.querySelector('.palette-empty')?.innerText ?? ''")
    check(empty.trim().length > 0, 'command palette empty state', empty)
    await click('.palette-close')
    await waitFor(async () => !(await exists('.command-palette')), 4000)
    check(!(await exists('.command-palette')), 'command palette closes')
  }

  // --- Part builder creates every generated family ------------------------
  await openRibbonCommand('solid', 'partBuilder')
  check(await waitFor(() => exists('.part-builder-modal'), 6000), 'part builder opens')
  const kinds = await ev("(() => [...new Set([...document.querySelectorAll('.pb-nav .pb-nav-item[data-kind]')].map((b) => b.dataset.kind))])()")
  check(kinds.length >= 12, 'part builder exposes families', { count: kinds.length, kinds })
  const built = []
  for (const kind of kinds) {
    await closeModal()
    if (!(await exists('.part-builder-modal'))) {
      await openRibbonCommand('solid', 'partBuilder')
      await waitFor(() => exists('.part-builder-modal'), 5000)
    }
    if (!(await exists(`.pb-nav .pb-nav-item[data-kind="${kind}"]`))) { issues.push(`part-builder missing kind ${kind}`); continue }
    await click(`.pb-nav .pb-nav-item[data-kind="${kind}"]`)
    await sleep(130)
    const before = await meshCount()
    await click('.part-builder-modal [data-command="pbCreate"]')
    const closed = await waitFor(async () => !(await exists('.part-builder-modal')), 12000)
    await sleep(220)
    const after = await meshCount()
    const notice = await toast()
    if (!closed || after <= before) {
      failures.push(`part builder ${kind}: did not create a body (closed=${closed}, meshes ${before}->${after}, toast=${notice})`)
      await closeModal()
    } else if (FAIL_TOAST.test(notice)) {
      failures.push(`part builder ${kind}: error toast ${notice}`)
    } else {
      built.push(kind)
      await undo()
    }
  }
  log('part builder created', built.length, 'of', kinds.length)
  check(built.length === kinds.length, 'every part builder family creates a body', { built, kinds })

  // --- Create one box and apply solid features ----------------------------
  await closeModal()
  await ev("document.querySelector('.workspace-tab[data-tab=\"solid\"]')?.click()")
  await sleep(200)
  await ev("document.querySelector('.su-commandbar-button[data-command=\"partBuilder\"]')?.click()")
  await waitFor(() => exists('.part-builder-modal'), 5000)
  if (await exists('.pb-nav .pb-nav-item[data-kind="box"]')) await click('.pb-nav .pb-nav-item[data-kind="box"]')
  await sleep(120)
  const baseBefore = await meshCount()
  await click('.part-builder-modal [data-command="pbCreate"]')
  await waitFor(async () => !(await exists('.part-builder-modal')), 10000)
  await sleep(350)
  check((await meshCount()) === baseBefore + 1, 'box created for feature tests', { before: baseBefore, after: await meshCount() })

  // Hole dialog: default through hole on the selected box.
  await openRibbonCommand('solid', 'hole')
  if (await waitFor(() => exists('.solid-feature-layer'), 5000)) {
    await auditModalText('.solid-feature-layer', 'dialog-hole')
    const applyHole = await ev("(() => { const b=document.querySelector('.solid-feature-foot .sf-btn.accent'); if (!b || b.disabled) return false; b.click(); return true })()")
    check(applyHole, 'hole dialog has enabled apply')
    await waitFor(async () => !(await exists('.solid-feature-layer')), 10000)
    await sleep(300)
    const notice = await toast()
    check(!FAIL_TOAST.test(notice), 'hole applies without error', notice)
    if (await exists('.solid-feature-layer')) await closeModal()
  } else {
    failures.push('hole dialog did not open')
  }

  // Fillet: pick all edges, apply.
  await openRibbonCommand('solid', 'fillet')
  if (await waitFor(() => exists('.solid-feature-layer'), 5000)) {
    await auditModalText('.solid-feature-layer', 'dialog-fillet')
    const picked = await ev(`(() => {
      const all = [...document.querySelectorAll('.solid-feature-edges button')].find((b) => /visas|all|все|alle|visi|барлығы/i.test(b.innerText || ''))
      if (all) { all.click(); return 'all' }
      const edge = document.querySelector('.solid-feature-edge')
      if (edge) { edge.click(); return 'one' }
      return null
    })()`)
    if (!picked) {
      // Freshly created box has no hole rims; apply may still be allowed for all edges.
      const pressed = await ev("(() => { const b=document.querySelector('.solid-feature-foot .sf-btn.accent'); if (!b || b.disabled) return false; b.click(); return true })()")
      check(pressed, 'fillet can apply on box', { picked })
    } else {
      await sleep(200)
      await ev("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
    }
    await waitFor(async () => !(await exists('.solid-feature-layer')), 12000)
    await sleep(350)
    const notice = await toast()
    check(!FAIL_TOAST.test(notice), 'fillet applies without error', notice)
    if (await exists('.solid-feature-layer')) await closeModal()
  } else {
    failures.push('fillet dialog did not open')
  }

  // Chamfer.
  await openRibbonCommand('solid', 'chamfer')
  if (await waitFor(() => exists('.solid-feature-layer'), 5000)) {
    await auditModalText('.solid-feature-layer', 'dialog-chamfer')
    await ev(`(() => {
      const all = [...document.querySelectorAll('.solid-feature-edges button')].find((b) => /visas|all|все|alle|visi|барлығы/i.test(b.innerText || ''))
      if (all) all.click()
      else document.querySelector('.solid-feature-edge')?.click()
      return true
    })()`)
    await sleep(200)
    await ev("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
    await waitFor(async () => !(await exists('.solid-feature-layer')), 12000)
    await sleep(350)
    const notice = await toast()
    check(!FAIL_TOAST.test(notice), 'chamfer applies without error', notice)
    if (await exists('.solid-feature-layer')) await closeModal()
  } else {
    failures.push('chamfer dialog did not open')
  }

  // Other solid feature dialogs open and apply (shell/draft/thicken).
  for (const kind of ['shell', 'draft', 'thicken']) {
    await openRibbonCommand('solid', kind)
    if (!(await waitFor(() => exists('.solid-feature-layer'), 5000))) { failures.push(`${kind} dialog did not open`); continue }
    await auditModalText('.solid-feature-layer', `dialog-${kind}`)
    const clicked = await ev("(() => { const b=document.querySelector('.solid-feature-foot .sf-btn.accent'); if (!b || b.disabled) return false; b.click(); return true })()")
    if (!clicked) { failures.push(`${kind} apply disabled`); await closeModal(); continue }
    await waitFor(async () => !(await exists('.solid-feature-layer')), 12000)
    await sleep(300)
    const notice = await toast()
    check(!FAIL_TOAST.test(notice), `${kind} applies without error`, notice)
    if (await exists('.solid-feature-layer')) await closeModal()
  }

  // Text on body.
  await openRibbonCommand('solid', 'textOnBody')
  if (await waitFor(() => exists('.text-on-body-modal'), 5000)) {
    await auditModalText('.text-on-body-modal', 'dialog-text-on-body')
    await setInput('[data-textonbody-text]', 'SymCad')
    await click('[data-textonbody-apply]')
    await waitFor(async () => !(await exists('.text-on-body-modal')), 10000)
    await sleep(350)
    const notice = await toast()
    check(!FAIL_TOAST.test(notice), 'text on body applies without error', notice)
    if (await exists('.text-on-body-modal')) await closeModal()
  } else {
    failures.push('text on body dialog did not open')
  }

  // Pattern mirror / linear / circular open the quick pop-up or dialog.
  for (const command of ['mirrorSolid', 'arrayLinear', 'arrayCircular']) {
    await openRibbonCommand('solid', command)
    await sleep(250)
    const opened = await exists('.pattern-popover') || await exists('.modal-backdrop') || (await toast()).trim().length > 0
    check(opened, `pattern ${command} responds`, { popover: await exists('.pattern-popover'), modal: await exists('.modal-backdrop'), toast: await toast() })
    if (await exists('.pattern-popover')) { await pressKey('Escape', 'Escape'); await sleep(120) }
    if (await exists('.modal-backdrop')) await closeModal()
  }

  // Measure / section / interference / explode / recognise respond.
  for (const [tab, command] of [
    ['tools', 'measure'], ['tools', 'measureSize'], ['tools', 'measureAngle'], ['tools', 'measureRadius'],
    ['inspect', 'sectionInspect'], ['inspect', 'interference'], ['inspect', 'explodeView'], ['inspect', 'recogniseInspect'],
  ]) {
    const beforeText = await ev('document.body.innerText.slice(0, 4000)')
    await openRibbonCommand(tab, command)
    await sleep(300)
    const notice = await toast()
    const afterText = await ev('document.body.innerText.slice(0, 4000)')
    const responded = beforeText !== afterText || notice.trim().length > 0 || await exists('.modal-backdrop') || await exists('.issue-panel')
    check(responded, `${command} responds`, { notice: notice.slice(0, 80) })
    if (FAIL_TOAST.test(notice)) issues.push(`${command}: failure toast ${notice.slice(0, 100)}`)
    if (await exists('.modal-backdrop')) await closeModal()
  }

  // --- Settings: live language switch, icon order hide/move/reset ---------
  await closeModal()
  await ev("document.querySelector('.avatar-button')?.click()")
  check(await waitFor(() => exists('.settings-modal'), 5000), 'settings opens for workflow checks')
  if (await exists('.settings-modal')) {
    await click('.settings-nav button[data-section="general"]')
    await sleep(220)
    // Switch to English through the real setting select and back.
    const switched = await ev(`(() => {
      const select = document.querySelector('.settings-content select.su-select')
      if (!select) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'en')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(450)
    const enTitle = await ev("document.querySelector('.settings-content .su-section-title')?.innerText ?? ''")
    check(switched && /general/i.test(enTitle), 'settings language switches to English live', enTitle)
    await ev(`(() => {
      const select = document.querySelector('.settings-content select.su-select')
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'lv')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(450)
    const lvTitle = await ev("document.querySelector('.settings-content .su-section-title')?.innerText ?? ''")
    check(/vispārīgi|general/i.test(lvTitle), 'settings language switches back to Latvian live', lvTitle)

    // Icons: hide a ribbon command, verify the ribbon loses it, reset restores.
    await click('.settings-nav button[data-section="icons"]')
    await sleep(300)
    const rowCount = await ev("document.querySelectorAll('.su-order-row').length")
    check(rowCount >= 20, 'icon settings lists commands', rowCount)
    const firstLabel = await ev("document.querySelector('.su-order-row .su-order-label')?.innerText ?? ''")
    const firstMove = await ev("(() => { const b=[...document.querySelectorAll('.su-order-moves button')]; b[0]?.click(); return Boolean(b[0]); })()")
    await sleep(220)
    check(firstMove, 'icon move button exists', { firstLabel })
    const hidden = await ev("(() => { const b=document.querySelector('.su-order-row .su-eye'); b?.click(); return Boolean(b); })()")
    await sleep(250)
    check(hidden, 'icon hide button exists', { firstLabel })
    const hiddenCount = await ev("document.querySelector('.su-order-counts')?.innerText ?? ''")
    check(hiddenCount.trim().length > 0, 'icon hidden count shown', hiddenCount)
    await clickText('.su-order-toolbar button', "atiestat|reset|сброс|zurücksetzen|atstatyti|lähtesta")
    await sleep(300)
    const resetHidden = await ev("document.querySelector('.su-order-counts')?.innerText ?? ''")
    check(resetHidden.trim().length === 0, 'icon reset clears hidden commands', resetHidden)

    // Search filters settings sections.
    await setInput('.settings-nav input', 'atjaunin')
    await sleep(200)
    const filteredSections = await ev("(() => [...document.querySelectorAll('.settings-nav button[data-section]')].map((b) => b.dataset.section))()")
    check(filteredSections.includes('updates') && filteredSections.length < 13, 'settings search filters sections', filteredSections)
    await setInput('.settings-nav input', '')
    await sleep(160)
  }
  await closeModal()
  await ev("document.querySelector('.settings-modal footer button')?.click()")
  await waitFor(async () => !(await exists('.settings-modal')), 4000)
  check(!(await exists('.settings-modal')), 'settings closes after workflow checks')

  // Undo/redo toolbar buttons respond to creation history.
  const undoTitle = await ev("document.querySelector('.quick-access button[title]')?.title ?? ''")
  check(undoTitle.length > 0, 'toolbar exists', undoTitle)

  const errors = await ev('window.__workflowErrors ?? []')
  if (errors.length) issues.push(`renderer errors: ${errors.slice(0, 6).join(' | ')}`)
  writeFileSync('.tmp/browser-workflows-audit.json', JSON.stringify({ failures, issues, built }, null, 1), 'utf8')
  log('SUMMARY', JSON.stringify({ built: built.length, kinds: kinds.length, failures: failures.length, issues: issues.length }))
  if (failures.length) log('FAILURES', JSON.stringify(failures.slice(0, 30), null, 1))
  if (issues.length) log('ISSUES', JSON.stringify(issues.slice(0, 40), null, 1))
  log(failures.length || issues.length ? 'BROWSER WORKFLOWS FAIL' : 'BROWSER WORKFLOWS OK')
  client.close()
  process.exit(failures.length || issues.length ? 1 : 0)
} catch (error) {
  log('FAIL harness error', String(error?.stack ?? error))
  try { log('body', (await ev('document.body.innerText')).slice(-600)) } catch { /* ignore */ }
  client.close()
  process.exit(1)
}
