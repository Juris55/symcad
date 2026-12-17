// Real-app check: rotate and scale Pudeļu griezējs.STL, then cut it. The plane
// shown in the viewport must sit exactly where the two halves meet.
import { writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import sharp from 'sharp'
import { join } from 'node:path'
import { launch, waitFor, waitDialog, fillDialog, exitChild, killApp, log, outDir, scriptDir } from './lib.mjs'

/** Close every file dialog a killed earlier run left open. */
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

const port = Number(process.argv[2] ?? 9482)
const file = process.argv[3] ?? 'C:/Users/daimo/Desktop/SymCad/SymCad_kodols/Pudeļu griezējs.STL'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let failures = 0
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 800))
  if (!ok) failures += 1
}
const near = (value, expected, tolerance) => Number.isFinite(value) && Math.abs(value - expected) <= tolerance

const setNumber = (client, property, value) => client.evaluate(`(() => {
  const input = document.querySelector('[data-property=${JSON.stringify(property)}] input')
  if (!input) return { ok: false, property: ${JSON.stringify(property)} }
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  input.focus()
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  input.blur()
  return { ok: true, value: input.value }
})()`)

let client
let child
try {
  const app = await launch(port, `split-transform-${Date.now()}`)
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
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh').length")) > 0, 'mesh imported', 30000)
  await sleep(1800)
  check(await client.evaluate("document.querySelectorAll('.tree-mesh').length === 1"), 'STL imported as one mesh')

  await client.evaluate("document.querySelector('.tree-mesh-name')?.click()")
  await sleep(500)
  const baseScale = Number(await client.evaluate("document.querySelector('[data-property=scale] input')?.value ?? NaN"))
  check(Number.isFinite(baseScale) && baseScale > 0, 'transform fields are visible', { baseScale })

  const rotations = [25, 35, 15]
  for (const [index, axis] of ['x', 'y', 'z'].entries()) {
    const set = await setNumber(client, `rotation-${axis}`, rotations[index])
    check(set.ok, `rotation ${axis.toUpperCase()} field set`, set)
    await sleep(250)
  }
  const targetScale = baseScale * 1.4
  const scaled = await setNumber(client, 'scale', targetScale)
  check(scaled.ok, 'scale field set', scaled)
  await sleep(1200)

  const transformed = await client.evaluate('window.symcadDebugState?.()?.[0] ?? null')
  check(
    transformed && rotations.every((value, index) => near(transformed.rotation[index], value, 0.01)),
    'mesh keeps the requested rotation',
    transformed?.rotation,
  )
  const expectedScale = targetScale / 25
  check(
    transformed && near(transformed.scale[0], expectedScale, 0.0002),
    'mesh keeps the requested scale',
    { scale: transformed?.scale, expectedScale },
  )
  const beforeShot = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(outDir, 'split-transform-before.png'), Buffer.from(beforeShot.data, 'base64'))

  await client.evaluate("document.querySelector('[data-tab=mesh]')?.click()")
  await sleep(300)
  const opened = await client.evaluate("(() => { const b = document.querySelector('[data-command=splitMeshParts]'); b?.click(); return Boolean(b) })()")
  check(opened, 'Split into parts command clicked')
  check(await waitFor(async () => (await client.evaluate("Boolean(document.querySelector('[data-split-apply]'))")), 'split dialog', 10000), 'cut dialog opens')

  await client.evaluate("document.querySelector('[data-split-axis=y]')?.click()")
  await sleep(200)
  // This check verifies where the cut plane is, so keep both halves on it.
  for (const axis of ['x', 'y', 'z']) {
    await client.evaluate(`(() => {
      const input = document.querySelector('[data-split-offset=${axis}]')
      if (!input) return false
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      setter.call(input, '0')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
  }
  await client.evaluate(`(() => {
    const input = document.querySelector('[data-split-position]')
    if (!input) return false
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, '40')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(500)
  const plane = await client.evaluate(`(() => {
    const el = document.querySelector('.split-plane-badge')
    if (!el) return null
    return {
      text: el.innerText.replace(/\\s+/g, ' ').trim(),
      axis: el.dataset.splitAxis,
      at: Number(el.dataset.splitAt),
      min: Number(el.dataset.splitMin),
      max: Number(el.dataset.splitMax),
    }
  })()`)
  check(Boolean(plane) && plane.axis === 'y' && /Y/.test(plane.text) && /40%/.test(plane.text), 'visible plane reports Y at 40%', plane)
  check(
    Boolean(plane) && near(plane.at, plane.min + (plane.max - plane.min) * 0.4, 1e-6),
    'visible plane uses the transformed world bounds',
    plane,
  )
  const previewShot = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(outDir, 'split-transform-preview.png'), Buffer.from(previewShot.data, 'base64'))
  const view = await client.evaluate(`(() => {
    const canvas = document.querySelector('.viewport canvas')?.getBoundingClientRect()
    return { canvas: canvas ? { x: canvas.x, y: canvas.y, w: canvas.width, h: canvas.height } : null, width: window.innerWidth, pose: window.symcadDebugView?.() ?? null }
  })()`)
  const pose = view.pose
  const cameraAbove = Boolean(pose && pose.position[1] > pose.target[1])
  check(cameraAbove, 'camera looks down on the cut plane', pose)
  const colors = await (async () => {
    if (!view.canvas) return null
    const meta = await sharp(Buffer.from(previewShot.data, 'base64')).metadata()
    const scale = (meta.width ?? view.width) / view.width
    const left = Math.max(0, Math.round(view.canvas.x * scale))
    const top = Math.max(0, Math.round(view.canvas.y * scale))
    const width = Math.min(Math.round(view.canvas.w * scale), (meta.width ?? 0) - left)
    const height = Math.min(Math.round(view.canvas.h * scale), (meta.height ?? 0) - top)
    const { data, info } = await sharp(Buffer.from(previewShot.data, 'base64'))
      .extract({ left, top, width, height })
      .raw()
      .toBuffer({ resolveWithObject: true })
    const green = { n: 0, x: 0, y: 0 }
    const purple = { n: 0, x: 0, y: 0 }
    for (let at = 0; at < data.length; at += info.channels) {
      const r = data[at]
      const g = data[at + 1]
      const b = data[at + 2]
      const pixel = at / info.channels
      const x = pixel % info.width
      const y = Math.floor(pixel / info.width)
      if (g > r + 25 && g > b + 30 && g > 80) { green.n += 1; green.x += x; green.y += y }
      if (b > g + 40 && r > g + 25 && b > 90) { purple.n += 1; purple.x += x; purple.y += y }
    }
    return {
      green: green.n ? { n: green.n, x: green.x / green.n, y: green.y / green.n } : green,
      purple: purple.n ? { n: purple.n, x: purple.x / purple.n, y: purple.y / purple.n } : purple,
    }
  })()
  check(Boolean(colors) && colors.green.n > 200 && colors.purple.n > 200, 'preview shows both side colours', colors)
  check(
    Boolean(colors) && (cameraAbove ? colors.green.y > colors.purple.y : colors.green.y < colors.purple.y),
    'green preview is on the A side and purple on the B side',
    { cameraAbove, colors },
  )

  await client.evaluate("document.querySelector('[data-split-apply]')?.click()")
  const splitDone = await waitFor(
    async () => (await client.evaluate("document.querySelectorAll('.tree-mesh').length")) > 1,
    'split finished',
    120000,
  ).catch(() => false)
  check(splitDone, 'rotated and scaled body is cut into two parts')
  await sleep(900)

  const cut = await client.evaluate(`(() => {
    const rows = window.symcadDebugState?.() ?? []
    const lower = rows.find((mesh) => / A$/.test(mesh.name || ''))
    const upper = rows.find((mesh) => / B$/.test(mesh.name || ''))
    if (!lower || !upper || !lower.min || !lower.size || !upper.min || !upper.size) return null
    const aMin = lower.min.map((v, i) => v * lower.scale[i] + lower.position[i])
    const aMax = lower.min.map((v, i) => (v + lower.size[i]) * lower.scale[i] + lower.position[i])
    const bMin = upper.min.map((v, i) => v * upper.scale[i] + upper.position[i])
    const bMax = upper.min.map((v, i) => (v + upper.size[i]) * upper.scale[i] + upper.position[i])
    return {
      a: { min: aMin, max: aMax, rotation: lower.rotation, scale: lower.scale, position: lower.position },
      b: { min: bMin, max: bMax, rotation: upper.rotation, scale: upper.scale, position: upper.position },
      names: [lower.name, upper.name],
    }
  })()`)
  check(Boolean(cut), 'both cut parts have bounds', cut)

  if (cut && plane) {
    const boundary = cut.a.max[1]
    check(near(boundary, cut.b.min[1], 0.02), 'both halves meet on one cut plane', { lowerMax: boundary, upperMin: cut.b.min[1] })
    check(near(boundary, plane.at, 0.02), 'actual cut matches the visible plane', { cut: boundary, plane: plane.at })
    const aCenterY = (cut.a.min[1] + cut.a.max[1]) / 2
    const bCenterY = (cut.b.min[1] + cut.b.max[1]) / 2
    check(aCenterY < plane.at && bCenterY > plane.at, 'A is the negative side and B the positive side', { aCenterY, bCenterY, plane: plane.at })
    const unionMin = Math.min(cut.a.min[1], cut.b.min[1])
    const unionMax = Math.max(cut.a.max[1], cut.b.max[1])
    check(near(unionMin, plane.min, 0.02) && near(unionMax, plane.max, 0.02), 'cut covers the transformed body bounds', { unionMin, unionMax, planeMin: plane.min, planeMax: plane.max })
    const ratio = (boundary - unionMin) / (unionMax - unionMin)
    check(near(ratio, 0.4, 0.02), 'cut keeps the 40% position after transform', ratio)
    check(
      cut.a.rotation.every((value) => near(value, 0, 1e-6)) && cut.b.rotation.every((value) => near(value, 0, 1e-6)),
      'cut parts are stored in world space',
      { a: cut.a.rotation, b: cut.b.rotation },
    )
  }

  const afterShot = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(outDir, 'split-transform-after.png'), Buffer.from(afterShot.data, 'base64'))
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
