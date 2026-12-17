// Browser check for the SolidWorks-style sketch tools: path length dimension,
// angle to axis (with Shift doubled angle), linear sketch pattern, virtual
// sharp point, trim undo with right click, bounding box on the Design page,
// and the translated labels in all eight languages.
// Run: node scripts/e2e/sketch-video-check.mjs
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
  lv: { dimPath: 'Ceļa garuma izmērs', dimAngleAxis: 'Leņķa izmērs pret asi', linearSketch: 'Lineārs skices raksts', sharpPoint: 'Virtuālais asais punkts', bbox: 'Ietverošā kaste' },
  en: { dimPath: 'Path length dimension', dimAngleAxis: 'Angle to axis dimension', linearSketch: 'Linear sketch pattern', sharpPoint: 'Virtual sharp point', bbox: 'Bounding box' },
  ru: { dimPath: 'Размер длины пути', dimAngleAxis: 'Угловой размер к оси', linearSketch: 'Линейный массив эскиза', sharpPoint: 'Виртуальная острая точка', bbox: 'Габаритный контейнер' },
  de: { dimPath: 'Pfadlängenmaß', dimAngleAxis: 'Winkelmaß zur Achse', linearSketch: 'Lineares Skizzenmuster', sharpPoint: 'Virtueller scharfer Punkt', bbox: 'Begrenzungsrahmen' },
  uk: { dimPath: 'Розмір довжини шляху', dimAngleAxis: 'Кутовий розмір до осі', linearSketch: 'Лінійний масив ескізу', sharpPoint: 'Віртуальна гостра точка', bbox: 'Габаритна рамка' },
  lt: { dimPath: 'Kelio ilgio matmuo', dimAngleAxis: 'Kampo matmuo su ašimi', linearSketch: 'Linijinis eskizo masyvas', sharpPoint: 'Virtualus aštrus taškas', bbox: 'Ribinis rėmas' },
  et: { dimPath: 'Teekonna pikkuse mõõt', dimAngleAxis: 'Nurga mõõt telje suhtes', linearSketch: 'Lineaarne visandimuster', sharpPoint: 'Virtuaalne teravpunkt', bbox: 'Piirikast' },
  kk: { dimPath: 'Жол ұзындығы өлшемі', dimAngleAxis: 'Оське қатысты бұрыш өлшемі', linearSketch: 'Сызықтық эскиз үлгісі', sharpPoint: 'Виртуалды өткір нүкте', bbox: 'Шекаралық қорап' },
}

let harness
try {
  harness = await startHarness({ prefix: 'symcad-sketch-video' })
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
    await sleep(600)
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, `reload ${language}`)
    await sleep(500)
    await client.evaluate("(() => { document.querySelector('.start-card.primary')?.click(); return true })()")
    await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.start-screen'))")), 'workspace')
    await sleep(300)
  }

  const openDesignTab = async () => {
    await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\"design\"]')?.click(); return true })()")
    await sleep(250)
  }

  const tool = async (key) => {
    const ok = await client.evaluate(`(() => { const b = document.querySelector('[data-command="${key}"]'); if (!b) return false; b.click(); return true })()`)
    if (!ok) throw new Error(`ribbon command not found: ${key}`)
    await sleep(180)
  }

  const clickAt = async (fx, fy, opts = {}) => {
    const res = await client.evaluate(`(() => {
      const svg = document.querySelector('.sketch-canvas svg')
      if (!svg) return 'no-svg'
      const r = svg.getBoundingClientRect()
      const x = r.left + r.width * ${fx}
      const y = r.top + r.height * ${fy}
      const ev = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: 1, pointerId: 1, pointerType: 'mouse', shiftKey: ${opts.shift ? 'true' : 'false'} })
      svg.dispatchEvent(ev)
      return 'ok'
    })()`)
    if (res !== 'ok') throw new Error(`click failed: ${res}`)
    await sleep(140)
  }

  const stats = async () => {
    const text = await client.evaluate("document.querySelector('.sketch-foot')?.textContent || ''")
    const entities = Number((text.match(/Elementi:\s*(\d+)/) || [])[1] ?? NaN)
    const dims = Number((text.match(/Izmēri:\s*(\d+)/) || [])[1] ?? NaN)
    return { entities, dims, text }
  }

  const labels = async () => client.evaluate("[...document.querySelectorAll('.sketch-dimension-label')].map((el) => el.textContent || '')")

  await setLanguage('lv')
  await client.evaluate(`(() => {
    window.__sketchErrors = []
    const push = (value) => window.__sketchErrors.push(String(value).replace(/\\s+/g, ' ').slice(0, 300))
    const original = console.error
    console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => push(event.message))
    window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
    return true
  })()`)

  // ── 1. Sketch workspace: draw lines and use the new tools ─────────────────
  await openDesignTab()
  await tool('line')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('.sketch-canvas svg'))"), 'sketch canvas')
  await sleep(400)
  await clickAt(0.30, 0.50)
  await clickAt(0.60, 0.50)
  let s = await stats()
  check(s.entities === 1, 'Line drawn in the sketch', s)

  // Path length dimension on the line.
  await tool('dimPath')
  await clickAt(0.45, 0.50)
  let dimLabels = await labels()
  check(dimLabels.length === 1 && dimLabels[0].startsWith('L ') && dimLabels[0].includes('mm'), 'Path length dimension shows L … mm', dimLabels)

  // Angle to the horizontal axis, then Shift for the doubled angle.
  await tool('line')
  await clickAt(0.30, 0.70)
  await clickAt(0.50, 0.60)
  await tool('dimAngleAxis')
  await clickAt(0.40, 0.65)
  dimLabels = await labels()
  check(dimLabels.some((text) => text.endsWith('°') && !text.startsWith('2×')), 'Angle to axis dimension shows degrees', dimLabels)
  await tool('dimAngleAxis')
  await clickAt(0.40, 0.65, { shift: true })
  dimLabels = await labels()
  check(dimLabels.some((text) => text.startsWith('2× ') && text.endsWith('°')), 'Shift adds a doubled angle label (2× …°)', dimLabels)

  // Linear sketch pattern: select the line, click origin, click direction.
  await tool('line')
  await clickAt(0.70, 0.30)
  await clickAt(0.78, 0.30)
  const beforePattern = await stats()
  await tool('linearSketch')
  const footer = await client.evaluate("document.querySelector('.sketch-foot')?.textContent || ''")
  check(footer.includes('Solis'), 'Linear pattern footer shows the spacing field', footer.slice(0, 200))
  await clickAt(0.74, 0.30)
  await clickAt(0.70, 0.30)
  await clickAt(0.85, 0.30)
  const afterPattern = await stats()
  check(afterPattern.entities === beforePattern.entities + 5, 'Linear pattern adds 5 copies with the default count 6', { before: beforePattern.entities, after: afterPattern.entities })

  // Virtual sharp point: two lines that would meet at a sharp corner.
  await tool('line')
  await clickAt(0.20, 0.20)
  await clickAt(0.30, 0.20)
  await tool('line')
  await clickAt(0.35, 0.25)
  await clickAt(0.35, 0.35)
  const beforeSharp = await stats()
  await tool('sharpPoint')
  await clickAt(0.25, 0.20)
  await clickAt(0.35, 0.30)
  const afterSharp = await stats()
  const sharpMarks = await client.evaluate("document.querySelectorAll('.sketch-canvas svg circle[stroke-dasharray=\"2 2\"]').length")
  check(afterSharp.entities === beforeSharp.entities + 1 && sharpMarks >= 1, 'Virtual sharp point is placed at the corner', { before: beforeSharp.entities, after: afterSharp.entities, sharpMarks })

  // Trim undo with right click.
  await tool('line')
  await clickAt(0.20, 0.90)
  await clickAt(0.40, 0.90)
  const beforeTrim = await stats()
  await tool('trim')
  await clickAt(0.30, 0.90)
  const afterTrim = await stats()
  check(afterTrim.entities === beforeTrim.entities - 1, 'Trim removes the clicked line', { before: beforeTrim.entities, after: afterTrim.entities })
  await client.evaluate(`(() => {
    const svg = document.querySelector('.sketch-canvas svg')
    const r = svg.getBoundingClientRect()
    svg.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + r.width * 0.3, clientY: r.top + r.height * 0.9, button: 2 }))
    return true
  })()`)
  await sleep(250)
  const afterUndo = await stats()
  check(afterUndo.entities === beforeTrim.entities, 'Right click in Trim mode undoes the last trim', { before: beforeTrim.entities, afterTrim: afterTrim.entities, afterUndo: afterUndo.entities })

  // Close the sketch.
  await client.evaluate("(() => { document.querySelector('.sketch-head-actions button:last-child')?.click(); return true })()")
  await sleep(400)

  // ── 2. Design page: bounding box readout ──────────────────────────────────
  await client.evaluate("(() => { window.symcadDebugOpen('demo/Kastite_ar_vacinu.symcad'); return true })()")
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh[data-mesh-id]').length")) >= 2, 'demo bodies')
  await sleep(600)
  await client.evaluate("(() => { document.querySelector('.tree-mesh[data-mesh-id] .tree-mesh-name')?.click(); return true })()")
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-design-bbox]'))"), 'bounding box panel')
  const bbox = await client.evaluate(`(() => ({
    title: document.querySelector('[data-design-bbox] .property-heading')?.textContent || '',
    x: document.querySelector('[data-bbox-x]')?.textContent || '',
    y: document.querySelector('[data-bbox-y]')?.textContent || '',
    z: document.querySelector('[data-bbox-z]')?.textContent || '',
    volume: document.querySelector('[data-bbox-volume]')?.textContent || '',
  }))()`)
  check(bbox.title.includes(LABELS.lv.bbox), 'Design page shows the bounding box panel', bbox)
  check([bbox.x, bbox.y, bbox.z].every((value) => /\d+\.\d{2} mm/.test(value)) && /cm³/.test(bbox.volume), 'Bounding box shows X, Y, Z sizes and volume', bbox)

  // ── 3. All eight languages: ribbon labels and bounding box title ──────────
  for (const [language, expected] of Object.entries(LABELS)) {
    await setLanguage(language)
    await openDesignTab()
    const titles = await client.evaluate(`(() => {
      const read = (key) => document.querySelector('[data-command="' + key + '"]')?.getAttribute('title') || ''
      return { dimPath: read('dimPath'), dimAngleAxis: read('dimAngleAxis'), linearSketch: read('linearSketch'), sharpPoint: read('sharpPoint') }
    })()`)
    check(
      titles.dimPath === expected.dimPath && titles.dimAngleAxis === expected.dimAngleAxis && titles.linearSketch === expected.linearSketch && titles.sharpPoint === expected.sharpPoint,
      `Sketch tool labels in ${language}`,
      titles,
    )
    await client.evaluate("(() => { window.symcadDebugOpen('demo/Kastite_ar_vacinu.symcad'); return true })()")
    await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh[data-mesh-id]').length")) >= 2, `demo bodies ${language}`)
    await sleep(400)
    await client.evaluate("(() => { document.querySelector('.tree-mesh[data-mesh-id] .tree-mesh-name')?.click(); return true })()")
    await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-design-bbox]'))"), `bbox ${language}`)
    const title = await client.evaluate("document.querySelector('[data-design-bbox] .property-heading')?.textContent || ''")
    check(title.includes(expected.bbox), `Bounding box title in ${language}`, title)
  }

  const errors = (await client.evaluate('(window.__sketchErrors || []).slice()')).filter((message) => !NOISE.test(message))
  check(errors.length === 0, 'No browser errors during the run', errors.slice(0, 5))
  log(`\n${failures.length === 0 ? 'ALL CHECKS PASSED' : `FAILED: ${failures.join(' | ')}`}`)
  harness.close()
  process.exit(failures.length ? 1 : 0)
} catch (error) {
  log('ERROR', error?.stack || String(error))
  try { harness?.close() } catch { /* ignore */ }
  process.exit(1)
}
