// Real-app check: drag the split plane over a large single-body STL and record
// the frame times. The plane moves; the camera stays still; the drag stays smooth.
import { statSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { launch, waitFor, waitDialog, fillDialog, exitChild, killApp, log, outDir, scriptDir } from './lib.mjs'

const dismissAll = () => {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    let out = ''
    try {
      out = execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(scriptDir, 'dismiss-dialog.ps1'), '-Title', 'Import mesh'], { encoding: 'utf8', windowsHide: true })
    } catch (error) {
      out = String(error?.stdout ?? '')
    }
    if (out.includes('NODIALOG')) return
  }
}

const port = Number(process.argv[2] ?? 9484)
const file = process.argv[3] ?? 'C:/Users/daimo/Desktop/SymCad/SymCad_kodols/Pudeļu griezējs.STL'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let failures = 0
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 800))
  if (!ok) failures += 1
}

let client
let child
try {
  const app = await launch(port, `split-drag-perf-${Date.now()}`)
  client = app.client
  child = app.child
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(800)
  check(await client.evaluate("Boolean(document.querySelector('.start-screen'))"), 'start screen is shown')

  dismissAll()
  await client.evaluate("document.querySelector('[data-action=card-import]')?.click()")
  await waitDialog('Import mesh', 15000)
  const filled = fillDialog('Import mesh', file.replace(/\//g, '\\'))
  check(filled.status === 0, 'import dialog filled', filled)
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh').length")) > 0, 'mesh imported', 60000)
  await sleep(1800)
  const model = await client.evaluate('window.symcadDebugState?.()?.[0] ?? null')
  // Binary STL: 84-byte header plus 50 bytes per triangle.
  const fileSize = statSync(file).size
  const stlTriangles = Math.round((fileSize - 84) / 50)
  check(Boolean(model) && stlTriangles > 50000 && model.vertices > 100000, 'large single-body STL is loaded', { stlTriangles, fileSize, vertices: model?.vertices })

  await client.evaluate("document.querySelector('.tree-mesh-name')?.click()")
  await sleep(300)
  await client.evaluate("document.querySelector('[data-tab=mesh]')?.click()")
  await sleep(300)
  await client.evaluate("document.querySelector('[data-command=splitMeshParts]')?.click()")
  check(await waitFor(async () => (await client.evaluate("Boolean(document.querySelector('[data-split-apply]'))")), 'split dialog', 10000), 'cut dialog opens')
  await client.evaluate("document.querySelector('[data-split-axis=y]')?.click()")
  await client.evaluate(`(() => {
    const input = document.querySelector('[data-split-position]')
    if (!input) return false
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, '50')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(400)

  const canvas = await client.evaluate("(() => { const el = document.querySelector('.viewport canvas'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()")
  const badge = await client.evaluate("(() => { const el = document.querySelector('.split-plane-badge'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()")
  check(Boolean(canvas && badge), 'canvas and cutting plane are visible', { canvas, badge })
  const before = await client.evaluate(`(() => ({
    ratio: Number(document.querySelector('[data-split-position]')?.value ?? 0),
    camera: window.symcadDebugView?.() ?? null,
  }))()`)

  await client.evaluate(`(() => {
    window.__symcadDragPerf = { frames: [], on: true, last: null }
    const loop = (now) => {
      const perf = window.__symcadDragPerf
      if (!perf?.on) return
      if (perf.last !== null) perf.frames.push(now - perf.last)
      perf.last = now
      requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
    return true
  })()`)
  const startX = badge.x
  const startY = badge.y
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: startX, y: startY, button: 'left', buttons: 1, clickCount: 1 })
  for (let step = 1; step <= 48; step += 1) {
    await client.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: startX + step * 2.2,
      y: startY + step * 0.9,
      button: 'left',
      buttons: 1,
    })
    await sleep(28)
  }
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: startX + 106, y: startY + 43, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(300)
  const measured = await client.evaluate(`(() => {
    const perf = window.__symcadDragPerf
    if (!perf) return null
    perf.on = false
    return {
      frames: perf.frames,
      ratio: Number(document.querySelector('[data-split-position]')?.value ?? 0),
      camera: window.symcadDebugView?.() ?? null,
    }
  })()`)
  const after = measured
  const frames = (after?.frames ?? []).filter((value) => Number.isFinite(value) && value > 0)
  const sorted = [...frames].sort((a, b) => a - b)
  const average = frames.length ? frames.reduce((sum, value) => sum + value, 0) / frames.length : Infinity
  const p95 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : Infinity
  const worst = sorted.length ? sorted[sorted.length - 1] : Infinity
  const stats = {
    frames: frames.length,
    averageMs: Number(average.toFixed(2)),
    fps: Number((1000 / average).toFixed(1)),
    p95Ms: Number(p95.toFixed(2)),
    worstMs: Number(worst.toFixed(2)),
    over33ms: frames.filter((value) => value > 33.4).length,
    over50ms: frames.filter((value) => value > 50).length,
    beforeRatio: before.ratio,
    afterRatio: after?.ratio,
  }
  check(Boolean(after) && after.ratio !== before.ratio, 'dragging moves the cutting plane', stats)
  check(
    before.camera && after?.camera
      && before.camera.position.every((value, index) => Math.abs(value - after.camera.position[index]) < 1e-6)
      && before.camera.target.every((value, index) => Math.abs(value - after.camera.target[index]) < 1e-6),
    'dragging keeps the camera still',
    { before: before.camera, after: after?.camera },
  )
  check(frames.length >= 25, 'enough frames were measured', stats)
  check(Number.isFinite(average) && average <= 33.4, 'average drag stays at 30 FPS or better', stats)
  check(p95 <= 50, '95% of drag frames are under 50 ms', stats)
  check(worst <= 150, 'no drag frame takes longer than 150 ms', stats)
  const shot = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(outDir, 'split-drag-perf.png'), Buffer.from(shot.data, 'base64'))
} catch (error) {
  log('CHECK FAILED', String(error?.stack ?? error).slice(0, 2000))
  failures += 1
} finally {
  try { await client?.evaluate('window.close()') } catch { /* ignore */ }
  if (child) await exitChild(child, 6000)
  killApp(port)
  dismissAll()
  log(failures ? `${failures} FAILED` : 'ALL PASS')
  process.exit(failures ? 1 : 0)
}
