// Browser check for the remaining sketch features: Sketch Picture AutoTrace,
// break view, recent document pinning, dimension orientation lock, and the
// translated labels in all eight languages.
// Run: node scripts/e2e/sketch-extras-check.mjs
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

const LABELS = {
  lv: { sketchPicture: 'Skices attēls / AutoTrace', breakView: 'Pārtraukuma skats', pin: 'Piespraust dokumentu' },
  en: { sketchPicture: 'Sketch Picture / AutoTrace', breakView: 'Break view', pin: 'Pin document' },
  ru: { sketchPicture: 'Картинка эскиза / AutoTrace', breakView: 'Разрыв вида', pin: 'Закрепить документ' },
  de: { sketchPicture: 'Skizzenbild / AutoTrace', breakView: 'Bruchansicht', pin: 'Dokument anheften' },
  uk: { sketchPicture: 'Зображення ескізу / AutoTrace', breakView: 'Розрив виду', pin: 'Закріпити документ' },
  lt: { sketchPicture: 'Eskizo paveikslėlis / AutoTrace', breakView: 'Vaizdo pertraukimas', pin: 'Prisegti dokumentą' },
  et: { sketchPicture: 'Visandi pilt / AutoTrace', breakView: 'Vaate katkestus', pin: 'Kinnita dokument' },
  kk: { sketchPicture: 'Эскиз суреті / AutoTrace', breakView: 'Көріністі үзу', pin: 'Құжатты бекіту' },
}

let harness
try {
  harness = await startHarness({ prefix: 'symcad-sketch-extras' })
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
    await sleep(800)
    await waitFor(async () => await client.evaluate("typeof window.symcadDebugOpen === 'function' && (Boolean(document.querySelector('.start-card.primary')) || Boolean(document.querySelector('.workspace-tab[data-tab=\"design\"]')))"), `app ready ${language}`, 45000)
    await client.evaluate("(() => { window.__pinTitle = document.querySelector('[data-action=\"pin-recent\"]')?.getAttribute('title') || ''; document.querySelector('.start-card.primary')?.click(); return true })()")
    await waitFor(async () => await client.evaluate("typeof window.symcadDebugOpen === 'function' && Boolean(document.querySelector('.workspace-tab[data-tab=\"design\"]'))"), 'workspace', 30000)
    await sleep(300)
  }

  const openDemo = async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await client.evaluate("(() => { window.symcadDebugOpen('demo/Kastite_ar_vacinu.symcad'); return true })()")
      const deadline = Date.now() + 12000
      while (Date.now() < deadline) {
        if ((await client.evaluate("document.querySelectorAll('.tree-mesh[data-mesh-id]').length")) >= 2) {
          await sleep(600)
          return
        }
        await sleep(300)
      }
    }
    throw new Error('timeout: demo bodies')
  }

  const tab = async (key) => {
    await client.evaluate(`(() => { document.querySelector('.workspace-tab[data-tab="${key}"]')?.click(); return true })()`)
    await sleep(350)
  }

  const clickCommand = async (key) => {
    const ok = await client.evaluate(`(() => { const b = document.querySelector('[data-command="${key}"]'); if (!b) return false; b.click(); return true })()`)
    if (!ok) throw new Error(`ribbon command not found: ${key}`)
    await sleep(300)
  }

  const clickAt = async (fx, fy) => {
    const res = await client.evaluate(`(() => {
      const svg = document.querySelector('.sketch-canvas svg')
      if (!svg) return 'no-svg'
      const r = svg.getBoundingClientRect()
      const x = r.left + r.width * ${fx}
      const y = r.top + r.height * ${fy}
      const ev = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: 1, pointerId: 1, pointerType: 'mouse' })
      svg.dispatchEvent(ev)
      const up = new PointerEvent('pointerup', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: 0, pointerId: 1, pointerType: 'mouse' })
      svg.dispatchEvent(up)
      return 'ok'
    })()`)
    if (res !== 'ok') throw new Error(`click failed: ${res}`)
    await sleep(160)
  }

  const sketchInfo = async () => client.evaluate("window.symcadDebugState().activeSketch")
  const labels = async () => client.evaluate("[...document.querySelectorAll('.sketch-dimension-label')].map((el) => el.textContent || '')")

  await setLanguage('lv')
  await client.evaluate(`(() => {
    window.__extrasErrors = []
    const push = (value) => window.__extrasErrors.push(String(value).replace(/\\s+/g, ' ').slice(0, 300))
    const original = console.error
    console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => push(event.message))
    window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
    return true
  })()`)

  await openDemo()
  await tab('design')

  // ── 1. Recent document pinning ───────────────────────────────────────────
  await client.evaluate("(() => { document.querySelector('[data-action=\"menu\"]')?.click(); return true })()")
  await sleep(250)
  const openedStart = await client.evaluate("(() => { const b = document.querySelector('[data-action=\"open-start\"]'); if (!b) return false; b.click(); return true })()")
  check(openedStart, 'Menu opens the start screen', { openedStart })
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('.start-screen'))"), 'start screen')
  await sleep(300)
  const pinBefore = await client.evaluate("document.querySelectorAll('[data-action=\"pin-recent\"]').length")
  check(pinBefore >= 1, 'Recent project has a pin button on the start screen', { pinBefore })
  await client.evaluate("(() => { document.querySelector('[data-action=\"pin-recent\"]')?.click(); return true })()")
  await sleep(250)
  const pinned = await client.evaluate(`(() => {
    const row = document.querySelector('.start-recent-row')
    return { pinned: row?.getAttribute('data-pinned'), button: row?.querySelector('[data-action="pin-recent"]')?.getAttribute('data-pinned'), pressed: row?.querySelector('[data-action="pin-recent"]')?.getAttribute('aria-pressed'), first: row?.querySelector('[data-action="recent-file"]')?.getAttribute('title') || '' }
  })()`)
  check(pinned.pinned === 'true' && pinned.button === 'true' && pinned.pressed === 'true', 'Pin button marks the recent project as pinned', pinned)
  const storedPinned = await client.evaluate("(() => { try { const raw = localStorage.getItem('symcad-settings'); const parsed = raw ? JSON.parse(raw) : {}; const list = parsed?.state?.recentFiles || []; return Boolean(list[0]?.pinned) } catch { return false } })()")
  check(storedPinned, 'Pinned recent project is saved in settings', { storedPinned })
  await client.evaluate("(() => { document.querySelector('[data-action=\"pin-recent\"]')?.click(); return true })()")
  await sleep(250)
  const unpinned = await client.evaluate("document.querySelector('.start-recent-row')?.getAttribute('data-pinned')")
  check(unpinned === 'false', 'Clicking the pin again unpins the recent project', { unpinned })
  await client.evaluate("(() => { document.querySelector('.start-card.primary')?.click(); return true })()")
  await waitFor(async () => await client.evaluate("!document.querySelector('.start-screen') && Boolean(document.querySelector('.workspace-tab[data-tab=\"design\"]'))"), 'close start screen')

  // ── 2. Sketch workspace: diagonal line, linear dimension lock ────────────
  await tab('design')
  await clickCommand('line')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('.sketch-canvas svg'))"), 'sketch canvas')
  await sleep(400)
  await clickAt(0.30, 0.35)
  await clickAt(0.60, 0.65)
  let info = await sketchInfo()
  check(info && info.entities === 1, 'Diagonal line drawn in the sketch', info)

  await clickCommand('dimLinear')
  await clickAt(0.30, 0.35)
  await clickAt(0.60, 0.65)
  await waitFor(async () => (await sketchInfo())?.dimensions?.length === 1, 'linear dimension created')
  const labelBefore = (await labels())[0] || ''
  const valueBefore = parseFloat(labelBefore.replace(',', '.'))
  await client.evaluate("(() => { document.querySelector('[data-sketch-dims-toggle]')?.click(); return true })()")
  await sleep(250)
  const lockVisible = await client.evaluate("document.querySelectorAll('[data-dim-lock]').length")
  check(lockVisible === 1, 'Dimension list shows an orientation lock button', { lockVisible })
  await client.evaluate("(() => { document.querySelector('[data-dim-lock]')?.click(); return true })()")
  await sleep(300)
  info = await sketchInfo()
  const lockedDim = info.dimensions[0]
  const labelLocked = (await labels())[0] || ''
  const valueLocked = parseFloat(labelLocked.replace(',', '.'))
  check(
    lockedDim && ['horizontal', 'vertical'].includes(lockedDim.orientLock) && valueLocked < valueBefore - 0.5,
    'Lock fixes the dimension to one axis and shortens a diagonal measurement',
    { lockedDim, labelBefore, labelLocked },
  )
  const pressedOn = await client.evaluate("document.querySelector('[data-dim-lock]')?.getAttribute('aria-pressed')")
  check(pressedOn === 'true', 'Lock button shows the pressed state', { pressedOn })
  await client.evaluate("(() => { document.querySelector('[data-dim-lock]')?.click(); return true })()")
  await sleep(300)
  info = await sketchInfo()
  const labelUnlocked = (await labels())[0] || ''
  check(!info.dimensions[0]?.orientLock && Math.abs(parseFloat(labelUnlocked.replace(',', '.')) - valueBefore) < 0.2, 'Unlock restores the diagonal measurement', { dim: info.dimensions[0], labelUnlocked, labelBefore })

  // ── 3. Sketch Picture AutoTrace ──────────────────────────────────────────
  const beforeTrace = (await sketchInfo()).entities
  const png = await client.evaluate(`(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 32
    canvas.height = 32
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, 32, 32)
    ctx.strokeStyle = '#000000'
    ctx.lineWidth = 3
    ctx.strokeRect(5, 5, 22, 22)
    return canvas.toDataURL('image/png')
  })()`)
  const inputSet = await client.evaluate(`(async () => {
    const input = document.querySelector('[data-sketch-picture-input]')
    if (!input) return 'no-input'
    const blob = await (await fetch(${JSON.stringify(png)})).blob()
    const file = new File([blob], 'shape.png', { type: 'image/png' })
    const dt = new DataTransfer()
    dt.items.add(file)
    input.files = dt.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return 'ok'
  })()`)
  check(inputSet === 'ok', 'Sketch Picture file input accepts an image', { inputSet })
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-sketch-picture-image]'))"), 'picture preview')
  const picture = await client.evaluate(`(() => {
    const img = document.querySelector('[data-sketch-picture-image]')
    const panel = document.querySelector('[data-sketch-picture]')
    return { href: (img?.getAttribute('href') || '').slice(0, 22), width: document.querySelector('[data-sketch-picture-width]')?.value, panelText: (panel?.textContent || '').slice(0, 80) }
  })()`)
  check(picture.href.startsWith('data:image/png') && picture.width === '80', 'Picture preview and width field show on the sketch', picture)

  // Attaching a picture starts precise AutoTrace straight away.
  await waitFor(async () => {
    const current = await sketchInfo()
    return (current?.traceLines ?? 0) > 0 && (await client.evaluate("Boolean(document.querySelector('[data-sketch-trace-summary]')) && !document.querySelector('[data-sketch-autotrace]')?.disabled"))
  }, 'AutoTrace after picture load')
  await sleep(250)
  info = await sketchInfo()
  check(info.traceLines >= 4 && info.entities === beforeTrace + info.traceLines, 'AutoTrace adds outline geometry right after the picture loads', { beforeTrace, ...info })
  const toastText = await client.evaluate("[...document.querySelectorAll('.toast-message, .toast')].map((el) => el.textContent || '').join(' ') || (document.body.innerText.match(/Atpazīti punkti:[^\\n]*/) || [''])[0]")
  check(/Atpazīti punkti/.test(toastText), 'AutoTrace reports the detected points, lines and circles', { toastText })
  const traceIds = info.entityIds || []
  check(traceIds.length === info.entities && new Set(traceIds).size === traceIds.length, 'AutoTrace entity ids are unique', { entities: info.entities, ids: new Set(traceIds).size })
  const summaryText = await client.evaluate("document.querySelector('[data-sketch-trace-summary]')?.textContent || ''")
  check(/Svarīgie punkti: \d+ · līnijas: \d+ · riņķi: \d+ · izmēri: \d+/.test(summaryText), 'AutoTrace summary shows points, lines, circles and dimensions', { summaryText })
  const toggleOn = await client.evaluate("document.querySelector('[data-sketch-autotrace]')?.getAttribute('aria-pressed')")
  check(toggleOn === 'true', 'AutoTrace button shows the on state', { toggleOn })
  const panelLayout = await client.evaluate(`(() => {
    const panel = document.querySelector('[data-sketch-picture]')
    const summary = document.querySelector('[data-sketch-trace-summary]')
    const hint = document.querySelector('.sketch-hint')
    const container = panel?.parentElement
    const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom } }
    const p = rect(panel); const h = rect(hint); const c = rect(container)
    const icons = [...(panel?.querySelectorAll('svg') ?? [])].map(rect)
    const controls = [...(panel?.querySelectorAll('button, label, input:not([type=file])') ?? [])]
    return {
      inside: !!(p && c && p.x >= c.x && p.right <= c.right + 0.5 && p.y >= c.y && p.bottom <= c.bottom + 0.5),
      overlapsHint: !!(p && h && !(p.bottom <= h.y || h.bottom <= p.y || p.right <= h.x || h.right <= p.x)),
      icons, clipped: controls.filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1).length,
      summaryClipped: Boolean(summary && (summary.scrollWidth > summary.clientWidth + 1 || summary.scrollHeight > summary.clientHeight + 1)),
    }
  })()`)
  check(panelLayout.inside && !panelLayout.overlapsHint && panelLayout.icons.length >= 2 && panelLayout.icons.every((icon) => icon.w <= 16 && icon.h <= 16) && panelLayout.clipped === 0 && !panelLayout.summaryClipped, 'AutoTrace panel, summary and button fit without clipping', panelLayout)
  await client.evaluate("(() => { document.querySelector('[data-sketch-autotrace]')?.click(); return true })()")
  await waitFor(async () => ((await sketchInfo())?.traceLines ?? 0) === 0, 'AutoTrace off removes lines')
  await sleep(250)
  const offInfo = await sketchInfo()
  const toggleOff = await client.evaluate("document.querySelector('[data-sketch-autotrace]')?.getAttribute('aria-pressed')")
  const summaryOff = await client.evaluate("Boolean(document.querySelector('[data-sketch-trace-summary]'))")
  check(offInfo.entities === beforeTrace && toggleOff === 'false' && !summaryOff, 'AutoTrace button turns off and removes traced geometry and summary', { beforeTrace, entities: offInfo.entities, toggleOff, summaryOff })
  await client.evaluate("(() => { document.querySelector('[data-sketch-autotrace]')?.click(); return true })()")
  await waitFor(async () => ((await sketchInfo())?.traceLines ?? 0) > 0, 'AutoTrace on again')
  await sleep(300)
  const repeated = await sketchInfo()
  check(repeated.entities === beforeTrace + repeated.traceLines && repeated.traceLines === info.traceLines, 'Turning AutoTrace on again adds no duplicate geometry', { before: info.entities, after: repeated.entities })

  // ── 3b. AutoTrace calibration by a known drawing size ───────────────────
  const calibTarget = repeated.dimensions?.find((dimension) => dimension.kind === 'linear' && dimension.orientLock === 'horizontal')
  const calibExpected = calibTarget ? repeated.pictureWidth * 100 / calibTarget.value : 0
  const calibSet = await client.evaluate(`(() => {
    const select = document.querySelector('[data-sketch-calibrate-dim]')
    const input = document.querySelector('[data-sketch-calibrate-value]')
    if (!select || !input) return 'no-controls'
    const setSelect = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
    setSelect.call(select, ${JSON.stringify(calibTarget?.id ?? '')})
    select.dispatchEvent(new Event('change', { bubbles: true }))
    const setInput = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setInput.call(input, '100')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    document.querySelector('[data-sketch-calibrate-apply]')?.click()
    return 'ok'
  })()`)
  check(calibSet === 'ok' && Boolean(calibTarget), 'Calibration row selects a traced dimension and applies a known size', { calibSet, target: calibTarget })
  await waitFor(async () => {
    const current = await sketchInfo()
    const width = current?.dimensions?.find((dimension) => dimension.kind === 'linear' && dimension.orientLock === 'horizontal')
    return Boolean(width && Math.abs(width.value - 100) < 0.5 && current.traceLines > 0)
  }, 'calibrated geometry 1:1')
  await sleep(250)
  const calibrated = await sketchInfo()
  const calibratedWidth = calibrated.dimensions?.find((dimension) => dimension.kind === 'linear' && dimension.orientLock === 'horizontal')
  const calibratedHeight = calibrated.dimensions?.find((dimension) => dimension.kind === 'linear' && dimension.orientLock === 'vertical')
  const calibratedLabels = await labels()
  check(
    Boolean(calibratedWidth) && Math.abs(calibratedWidth.value - 100) < 0.5 && Math.abs(calibrated.pictureWidth - calibExpected) < 0.5
      && Boolean(calibratedHeight) && Math.abs(calibratedHeight.value - calibratedWidth.value) < 0.5
      && calibratedLabels.some((text) => /100[.,]00/.test(text)),
    'Calibration rescales picture and all AutoTrace geometry proportionally',
    { expectedWidth: calibExpected, pictureWidth: calibrated.pictureWidth, calibratedWidth, calibratedHeight, calibratedLabels },
  )

  // Turning AutoTrace off while a width re-trace is pending must stay off.
  await client.evaluate(`(() => {
    const input = document.querySelector('[data-sketch-picture-width]')
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    set.call(input, '90')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    document.querySelector('[data-sketch-autotrace]')?.click()
    return true
  })()`)
  await sleep(500)
  const cancelled = await sketchInfo()
  const cancelledPressed = await client.evaluate("document.querySelector('[data-sketch-autotrace]')?.getAttribute('aria-pressed')")
  check(cancelled.traceLines === 0 && cancelledPressed === 'false', 'Turning AutoTrace off cancels a pending width re-trace', { traceLines: cancelled.traceLines, cancelledPressed })
  await client.evaluate("(() => { document.querySelector('[data-sketch-autotrace]')?.click(); return true })()")
  await waitFor(async () => ((await sketchInfo())?.traceLines ?? 0) > 0, 'AutoTrace on after cancel')
  await sleep(300)

  const png2 = await client.evaluate(`(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 32
    canvas.height = 32
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, 32, 32)
    ctx.strokeStyle = '#000000'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(4, 27)
    ctx.lineTo(4, 6)
    ctx.lineTo(16, 6)
    ctx.lineTo(16, 18)
    ctx.lineTo(28, 18)
    ctx.lineTo(28, 27)
    ctx.stroke()
    window.__secondPic = canvas.toDataURL('image/png')
    return window.__secondPic
  })()`)
  const inputSet2 = await client.evaluate(`(async () => {
    const input = document.querySelector('[data-sketch-picture-input]')
    if (!input) return 'no-input'
    const blob = await (await fetch(${JSON.stringify(png2)})).blob()
    const file = new File([blob], 'shape2.png', { type: 'image/png' })
    const dt = new DataTransfer()
    dt.items.add(file)
    input.files = dt.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return 'ok'
  })()`)
  await waitFor(async () => await client.evaluate("Boolean(window.__secondPic) && document.querySelector('[data-sketch-picture-image]')?.getAttribute('href') === window.__secondPic"), 'second picture preview')
  await waitFor(async () => {
    const current = await sketchInfo()
    return (current?.traceLines ?? 0) > 0 && current.entities > beforeTrace
  }, 'second AutoTrace lines')
  await sleep(300)
  info = await sketchInfo()
  const allIds = info.entityIds || []
  check(inputSet2 === 'ok' && info.entities > beforeTrace && allIds.length === info.entities && new Set(allIds).size === allIds.length, 'A second picture with AutoTrace on adds lines with unique ids', { before: beforeTrace, after: info.entities, ids: new Set(allIds).size })

  // ── 4. The picture is saved with the sketch and survives close/reopen ───
  const savedHref = await client.evaluate("document.querySelector('[data-sketch-picture-image]')?.getAttribute('href') || ''")
  await client.evaluate(`(() => {
    const input = document.querySelector('[data-sketch-picture-width]')
    if (!input) return false
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    set.call(input, '55')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(700)
  await client.evaluate("(() => { document.querySelector('.sketch-head-actions button:last-child')?.click(); return true })()")
  await waitFor(async () => await client.evaluate("!document.querySelector('.sketch-canvas svg')"), 'sketch closed after picture')
  const savedWithPicture = await client.evaluate("(() => { const s = window.symcadDebugState().sketches || []; return s.find((entry) => entry.hasPicture) || null })()")
  check(Boolean(savedWithPicture) && savedWithPicture.pictureWidth === 55, 'Closing the sketch saves the picture with AutoTrace dimensions in the document tree', { savedWithPicture: savedWithPicture ? { width: savedWithPicture.pictureWidth, dimensions: savedWithPicture.dimensions?.length ?? 0 } : null })

  // Reopen the saved sketch from the tree.
  await client.evaluate("(() => { document.querySelector('.tree-row.tree-child.tree-mesh .tree-mesh-name')?.click(); return true })()")
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-sketch-picture-image]'))"), 'picture restored on reopen')
  const reopenedPicture = await client.evaluate("(() => ({ href: document.querySelector('[data-sketch-picture-image]')?.getAttribute('href') || '', width: document.querySelector('[data-sketch-picture-width]')?.value, active: window.symcadDebugState().activeSketch }))()")
  check(reopenedPicture.href === savedHref && savedHref.startsWith('data:image/png') && reopenedPicture.width === '55' && reopenedPicture.active?.hasPicture === true, 'Reopening the sketch restores the picture and its width', { width: reopenedPicture.width, hasPicture: reopenedPicture.active?.hasPicture, hrefLength: reopenedPicture.href.length })

  // The document file round-trip (serialize / parse) is covered by the unit
  // tests, because the browser harness has no file-write bridge.
  await client.evaluate("(() => { document.querySelector('[data-sketch-picture-clear]')?.click(); return true })()")
  await sleep(200)
  const pictureCleared = await client.evaluate("Boolean(document.querySelector('[data-sketch-picture-image]'))")
  check(!pictureCleared, 'Remove picture hides the preview', { pictureCleared })

  // Close the sketch and test the break view in the 3D viewport.
  await client.evaluate("(() => { document.querySelector('.sketch-head-actions button:last-child')?.click(); return true })()")
  await waitFor(async () => await client.evaluate("!document.querySelector('.sketch-canvas svg')"), 'sketch closed')
  await openDemo()
  await tab('inspect')
  const shoot = async (name) => client.evaluate(`(() => {
    const canvas = document.querySelector('.viewport canvas')
    if (!canvas) return false
    const off = document.createElement('canvas')
    off.width = 160
    off.height = 100
    const ctx = off.getContext('2d')
    ctx.drawImage(canvas, 0, 0, off.width, off.height)
    window.__breakShots = window.__breakShots || {}
    window.__breakShots[${JSON.stringify(name)}] = Array.from(ctx.getImageData(0, 0, off.width, off.height).data)
    return true
  })()`)
  const changedPixels = async (a, b) => client.evaluate(`(() => {
    const A = window.__breakShots[${JSON.stringify(a)}]
    const B = window.__breakShots[${JSON.stringify(b)}]
    if (!A || !B) return -1
    let changed = 0
    for (let i = 0; i < A.length; i += 4) {
      if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 24) changed += 1
    }
    return changed
  })()`)
  const nonBackground = () => client.evaluate(`(() => {
    const canvas = document.querySelector('.viewport canvas')
    if (!canvas) return 0
    const off = document.createElement('canvas')
    off.width = 160
    off.height = 100
    const ctx = off.getContext('2d')
    ctx.drawImage(canvas, 0, 0, off.width, off.height)
    const data = ctx.getImageData(0, 0, off.width, off.height).data
    const bg = [data[0], data[1], data[2]]
    let count = 0
    for (let i = 0; i < data.length; i += 4) {
      if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 24) count += 1
    }
    return count
  })()`)
  await waitFor(async () => (await nonBackground()) > 500, 'viewport rendered')
  await client.evaluate("(() => { document.querySelector('.viewport-toolbar button')?.click(); return true })()")
  await sleep(1200)
  await shoot('normal')
  await clickCommand('breakView')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-break-view]'))"), 'break view band')
  await waitFor(async () => {
    await shoot('breakX')
    return (await changedPixels('normal', 'breakX')) > 40
  }, 'break X hides model pixels', 12000)
  const cutX = await changedPixels('normal', 'breakX')
  check(cutX > 40, 'Break view really hides model pixels in the middle (X axis)', { cutX })
  const breakX = await client.evaluate("document.querySelector('[data-break-view]')?.getAttribute('data-break-view')")
  check(breakX === 'x', 'Break view command shows the vertical break axis', { breakX })
  await client.evaluate("(() => { document.querySelector('[data-break-axis=\"y\"]')?.click(); return true })()")
  await waitFor(async () => {
    await shoot('breakY')
    return (await changedPixels('breakX', 'breakY')) > 40
  }, 'break Y hides model pixels', 12000)
  const cutY = await changedPixels('breakX', 'breakY')
  check(cutY > 40, 'Switching the break axis changes the hidden part of the model (Y axis)', { cutY })
  const breakY = await client.evaluate("document.querySelector('[data-break-view]')?.getAttribute('data-break-view')")
  check(breakY === 'y', 'Break axis button switches to the horizontal break axis', { breakY })
  await client.evaluate("(() => { document.querySelector('[data-break-view-exit]')?.click(); return true })()")
  await waitFor(async () => {
    await shoot('off')
    const diff = await changedPixels('normal', 'off')
    return diff >= 0 && diff < 10
  }, 'break view restores model', 12000)
  const restored = await changedPixels('normal', 'off')
  check(restored >= 0 && restored < 10, 'Closing break view restores the whole model', { restored })
  const breakGone = await client.evaluate("Boolean(document.querySelector('[data-break-view]'))")
  check(!breakGone, 'Break view close button removes the controls', { breakGone })
  await clickCommand('breakView')
  await sleep(200)
  const breakAgain = await client.evaluate("Boolean(document.querySelector('[data-break-view]'))")
  check(breakAgain, 'Break view command toggles on again', { breakAgain })
  await clickCommand('breakView')
  await sleep(300)
  check(!(await client.evaluate("Boolean(document.querySelector('[data-break-view]'))")), 'Break view command toggles off', {})

  // ── 4. All eight languages: ribbon labels and pin tooltip ────────────────
  for (const [language, expected] of Object.entries(LABELS)) {
    await setLanguage(language)
    await tab('design')
    const pictureTitle = await client.evaluate("document.querySelector('[data-command=\"sketchPicture\"]')?.getAttribute('title') || ''")
    await tab('inspect')
    const breakTitle = await client.evaluate("document.querySelector('[data-command=\"breakView\"]')?.getAttribute('title') || ''")
    const pinTitle = await client.evaluate("window.__pinTitle || ''")
    check(
      pictureTitle === expected.sketchPicture && breakTitle === expected.breakView && pinTitle === expected.pin,
      `Sketch Picture, break view and pin labels in ${language}`,
      { pictureTitle, breakTitle, pinTitle },
    )
  }

  const errors = (await client.evaluate('(window.__extrasErrors || []).slice()')).filter((message) => !NOISE.test(message))
  check(errors.length === 0, 'No browser errors during the run', errors.slice(0, 5))
  log(`\n${failures.length === 0 ? 'ALL CHECKS PASSED' : `FAILED: ${failures.join(' | ')}`}`)
  harness.close()
  process.exit(failures.length ? 1 : 0)
} catch (error) {
  log('ERROR', error?.stack || String(error))
  try { harness?.close() } catch { /* ignore */ }
  process.exit(1)
}
