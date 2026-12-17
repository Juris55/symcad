// Render-level regression check for Solid → Skeleton view.
//
// The metadata test (skeleton-icons-check.mjs) proves that the five modes are
// wired up. This test goes further: it opens a real demo part in WebGL, saves
// the pixels of every mode, proves all five renders are visually distinct,
// checks that the chooser is compact, and orbits the skeleton to confirm the
// inner edges stay in place after the camera moves.
//
//   npm run test:skeleton-visual
//   SYMCAD_QA_SHOTS=1 npm run test:skeleton-visual   # keep screenshots in .tmp/
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import sharp from 'sharp'
import { startHarness } from './harness.mjs'
import { log, root } from './lib.mjs'

const DEMO = process.env.SYMCAD_SKELETON_DEMO ?? 'Kastite_ar_vacinu.symcad'
const MODES = ['shaded', 'xray', 'skeleton', 'wireframe', 'ghost']
const NOISE = /WebGL|ResizeObserver|GPU stall|Electron Security|favicon|Failed to load resource|THREE\.WebGLRenderer/i
const SHOT_DIR = join(root, '.tmp', 'skeleton-qa')
const KEEP_SHOTS = process.env.SYMCAD_QA_SHOTS === '1'

const failures = []
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 800))
  if (!ok) failures.push(label)
}

const waitFor = async (test, label, timeoutMs = 60000) => {
  const deadline = Date.now() + timeoutMs
  let last
  while (Date.now() < deadline) {
    try { last = await test(); if (last) return last } catch (error) { last = String(error?.message ?? error) }
    await sleep(200)
  }
  throw new Error(`timeout: ${label} (last=${JSON.stringify(last)})`)
}

/** Mean absolute RGB difference (0..1) over the centre of the viewport, where the part is framed. */
const centreDifference = async (a, b) => {
  const meta = await sharp(a).metadata()
  const left = Math.floor((meta.width ?? 0) * 0.2)
  const top = Math.floor((meta.height ?? 0) * 0.15)
  const width = Math.max(1, Math.floor((meta.width ?? 0) * 0.6))
  const height = Math.max(1, Math.floor((meta.height ?? 0) * 0.65))
  const read = (input) => sharp(input).extract({ left, top, width, height }).removeAlpha().raw().toBuffer()
  const [x, y] = await Promise.all([read(a), read(b)])
  let total = 0
  for (let i = 0; i < x.length; i++) total += Math.abs(x[i] - y[i])
  return total / Math.max(1, x.length) / 255
}

let harness
try {
  if (KEEP_SHOTS) await mkdir(SHOT_DIR, { recursive: true })
  harness = await startHarness({ prefix: 'symcad-skeleton-visual' })
  const { client } = harness
  const ev = (expression) => client.evaluate(expression)
  await ev(`(() => {
    window.__skVisualErrors = []
    const push = (value) => window.__skVisualErrors.push(String(value).replace(/\\s+/g, ' ').slice(0, 300))
    const original = console.error
    console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => push(event.message))
    window.addEventListener('unhandledrejection', (event) => push(event.reason?.stack || event.reason?.message || event.reason))
    return true
  })()`)

  await waitFor(() => ev("Boolean(document.querySelector('.start-card.primary'))"), 'start screen')
  await ev("(() => { document.querySelector('.start-card.primary').click(); return true })()")
  await waitFor(() => ev("typeof window.symcadDebugOpen === 'function' && Boolean(document.querySelector('.workspace-tab[data-tab=\"solid\"]'))"), 'workspace')
  await ev(`window.symcadDebugOpen('demo/${DEMO}')`)
  await waitFor(() => ev("document.querySelectorAll('.tree-mesh[data-mesh-id]').length >= 1"), 'demo part', 120000)
  await ev("(() => { document.querySelector('.workspace-tab[data-tab=\"solid\"]')?.click(); return true })()")
  await sleep(2500)

  const dialogOpen = () => ev("Boolean(document.querySelector('[data-skeleton-dialog]'))")
  const openDialog = async () => {
    if (await dialogOpen()) return
    await ev("(() => { document.querySelector('[data-command=\"skeletonView\"]')?.click(); return true })()")
    await waitFor(dialogOpen, 'skeleton dialog')
  }
  const closeDialog = async () => {
    if (!(await dialogOpen())) return
    await ev("(() => { document.querySelector('[data-skeleton-dialog] footer button')?.click(); return true })()")
    await waitFor(async () => !(await dialogOpen()), 'dialog closed')
  }
  const setMode = async (mode) => {
    await openDialog()
    const clicked = await ev(`(() => { const button = document.querySelector('[data-skeleton-mode="${mode}"]'); if (!button) return false; button.click(); return true })()`)
    if (!clicked) throw new Error(`missing skeleton mode: ${mode}`)
    await sleep(250)
    await closeDialog()
    await waitFor(() => ev(`window.symcadDebugSkeleton?.().mode === ${JSON.stringify(mode)}`), `mode ${mode}`)
    await sleep(650)
  }
  const capture = async (name, save = false) => {
    const { data } = await client.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false })
    const png = Buffer.from(data, 'base64')
    if (KEEP_SHOTS && save) await writeFile(join(SHOT_DIR, `${DEMO.replace(/\.symcad$/, '')}-${name}.png`), png)
    return png
  }
  const viewportCapture = async (name, save = false) => {
    const rect = await ev("(() => { const r = document.querySelector('.viewport').getBoundingClientRect(); return { x: Math.floor(r.x), y: Math.floor(r.y), width: Math.floor(r.width), height: Math.floor(r.height), scale: 1 } })()")
    const { data } = await client.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false, clip: rect })
    const png = Buffer.from(data, 'base64')
    if (KEEP_SHOTS && save) await writeFile(join(SHOT_DIR, `${DEMO.replace(/\.symcad$/, '')}-${name}.png`), png)
    return png
  }

  // ── Chooser layout and content ────────────────────────────────────────────
  await openDialog()
  if (KEEP_SHOTS) await capture('dialog', true)
  const layout = await ev(`(() => {
    const dialog = document.querySelector('[data-skeleton-dialog]')
    const dr = dialog.getBoundingClientRect()
    const footer = dialog.querySelector('footer').getBoundingClientRect()
    const cards = [...dialog.querySelectorAll('[data-skeleton-mode]')]
    const rects = cards.map((card) => card.getBoundingClientRect())
    return {
      dialogWidth: dr.width, dialogHeight: dr.height, viewportHeight: innerHeight,
      widthOverflow: dialog.scrollWidth - dialog.clientWidth, bodyOverflow: dialog.querySelector('.skeleton-view-body').scrollHeight - dialog.querySelector('.skeleton-view-body').clientHeight,
      descriptors: cards.map((card) => card.querySelector('.skeleton-view-desc')?.textContent?.trim() ?? ''),
      descFont: parseFloat(getComputedStyle(cards[0].querySelector('.skeleton-view-desc')).fontSize),
      cardHeight: rects[0].height,
      gapToFooter: footer.top - Math.max(...rects.map((r) => r.bottom)),
      footerInside: footer.bottom <= dr.bottom + 1 && dr.bottom <= innerHeight,
      allCardsInside: rects.every((r) => r.left >= dr.left - 1 && r.right <= dr.right + 1 && r.bottom <= footer.top + 1),
      activePressed: cards.filter((card) => card.getAttribute('aria-pressed') === 'true').length,
    }
  })()`)
  check(layout.dialogHeight >= 250 && layout.dialogHeight <= 470, 'Skeleton chooser has a compact height (no empty modal body)', { height: layout.dialogHeight, viewport: layout.viewportHeight })
  check(layout.dialogHeight <= layout.viewportHeight * 0.7, 'Skeleton chooser does not dominate the workspace')
  check(layout.widthOverflow <= 1 && layout.bodyOverflow <= 1, 'Skeleton chooser content fits without scrolling at desktop size', layout)
  check(layout.gapToFooter >= 0 && layout.gapToFooter <= 24, 'Close button sits directly below the cards', { gap: layout.gapToFooter })
  check(layout.footerInside && layout.allCardsInside, 'All five cards and the footer stay inside the dialog')
  check(layout.descriptors.length === 5 && layout.descriptors.every(Boolean) && new Set(layout.descriptors).size === 5, 'Each of the five cards has its own description', layout.descriptors)
  check(layout.descFont >= 10.5, 'Variant descriptions use readable text size', { px: layout.descFont })
  check(layout.cardHeight >= 80, 'Variant cards have a comfortable click target', { px: layout.cardHeight })
  check(layout.activePressed === 1, 'Exactly one variant is marked as active')
  await closeDialog()

  // ── Five real rendered modes ──────────────────────────────────────────────
  const rendered = {}
  const states = {}
  for (const mode of MODES) {
    await setMode(mode)
    states[mode] = await ev('window.symcadDebugSkeleton?.()')
    rendered[mode] = await viewportCapture(`${mode}-viewport`, true)
  }
  check(states.shaded.edgeCount === 0 && states.shaded.transparent === false && states.shaded.wireframe === false && states.shaded.opacity === 1, 'Normal: opaque, uncluttered solid', states.shaded)
  check(states.xray.edgeCount > 0 && states.xray.edgeVertexCount > 0 && states.xray.transparent && !states.xray.wireframe && Math.abs(states.xray.opacity - 0.18) < 0.01, 'X-ray: translucent body plus structural edges', states.xray)
  check(states.skeleton.edgeCount === states.xray.edgeCount && states.skeleton.edgeVertexCount >= states.xray.edgeVertexCount && states.skeleton.edgeVertexCount > 0 && states.skeleton.transparent && !states.skeleton.wireframe && Math.abs(states.skeleton.opacity - 0.06) < 0.01, 'Skeleton: faint body plus the fuller structural edge set', states.skeleton)
  check(states.wireframe.edgeCount === 0 && states.wireframe.wireframe && !states.wireframe.transparent && states.wireframe.opacity === 1, 'Wireframe: all triangle edges', states.wireframe)
  check(states.ghost.edgeCount === 0 && states.ghost.transparent && !states.ghost.wireframe && Math.abs(states.ghost.opacity - 0.28) < 0.01, 'Ghost: see-through body without extra lines', states.ghost)

  const differences = []
  for (let i = 0; i < MODES.length; i++) {
    for (let j = i + 1; j < MODES.length; j++) {
      const difference = await centreDifference(rendered[MODES[i]], rendered[MODES[j]])
      differences.push({ pair: `${MODES[i]}/${MODES[j]}`, difference: Number(difference.toFixed(4)), ok: difference > 0.008 })
    }
  }
  check(differences.every((entry) => entry.ok), 'All five modes produce visibly different WebGL frames', differences)
  const ghostDelta = differences.find((entry) => entry.pair === 'shaded/ghost')?.difference ?? 0
  // About 0.012 on this crop; the old 0.45 opacity measured roughly half this,
  // because the overlapping skins hid the interior and looked almost Normal.
  check(ghostDelta > 0.012, 'Ghost is clearly distinguishable from the opaque Normal view', { difference: ghostDelta })

  // ── Mode switching must not leak or stack edge overlays ──────────────────
  await setMode('xray')
  const firstXray = await ev('window.symcadDebugSkeleton?.()')
  await setMode('skeleton')
  await setMode('wireframe')
  await setMode('ghost')
  await setMode('xray')
  const secondXray = await ev('window.symcadDebugSkeleton?.()')
  check(firstXray.edgeCount === secondXray.edgeCount && firstXray.edgeVertexCount === secondXray.edgeVertexCount, 'Repeated mode switching does not leave stale edge overlays behind', { first: firstXray.edgeVertexCount, second: secondXray.edgeVertexCount })

  // ── Orbit while Skeleton is active ───────────────────────────────────────
  await setMode('skeleton')
  const beforeView = await ev('window.symcadDebugView?.()')
  const beforeRotate = await viewportCapture('skeleton-before-rotate-viewport', true)
  const point = await ev("(() => { const r = document.querySelector('.viewport canvas').getBoundingClientRect(); return { x: r.x + r.width * 0.55, y: r.y + r.height * 0.52 } })()")
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', buttons: 1, clickCount: 1 })
  for (let step = 1; step <= 12; step++) {
    await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x + step * 14, y: point.y - step * 3, button: 'left', buttons: 1 })
    await sleep(25)
  }
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x + 168, y: point.y - 36, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(800)
  const afterView = await ev('window.symcadDebugView?.()')
  const afterState = await ev('window.symcadDebugSkeleton?.()')
  const afterRotate = await viewportCapture('skeleton-rotated-viewport', true)
  const moved = beforeView && afterView ? Math.hypot(...afterView.position.map((value, index) => value - beforeView.position[index])) : 0
  const targetShift = beforeView && afterView ? Math.hypot(...afterView.target.map((value, index) => value - beforeView.target[index])) : 0
  const rotationDifference = await centreDifference(beforeRotate, afterRotate)
  check(moved > 0.5, 'Dragging the viewport orbits the part', { moved: Number(moved.toFixed(3)) })
  check(targetShift < 10, 'Orbiting keeps the model centred', { targetShift: Number(targetShift.toFixed(3)) })
  check(afterState.mode === 'skeleton' && afterState.edgeCount === states.skeleton.edgeCount && afterState.edgeVertexCount === states.skeleton.edgeVertexCount && Math.abs(afterState.opacity - 0.06) < 0.01, 'Skeleton overlays survive an orbit', afterState)
  check(rotationDifference > 0.008, 'The rotated Skeleton frame visibly changes', { difference: Number(rotationDifference.toFixed(4)) })

  const errors = (await ev('window.__skVisualErrors')).filter((message) => !NOISE.test(message))
  check(errors.length === 0, 'No browser errors while rendering the five skeleton modes', errors.slice(0, 5))
} catch (error) {
  check(false, 'Skeleton visual test crashed', String(error?.stack ?? error).slice(0, 1200))
} finally {
  harness?.close()
}

log(failures.length ? `${failures.length} FAILED` : 'ALL CHECKS PASSED')
process.exit(failures.length ? 1 : 0)
