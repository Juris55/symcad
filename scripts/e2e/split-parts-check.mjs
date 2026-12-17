// Real-app check: import Pudeļu griezējs.STL, press "Sadalīt daļās" and edit a part.
import { writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { launch, waitFor, waitDialog, fillDialog, exitChild, killApp, log, outDir, scriptDir } from './lib.mjs'

/** Close every file dialog a killed earlier run left open. */
const dismissAll = () => {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    let out = ''
    try {
      out = execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(scriptDir, 'dismiss-dialog.ps1'), '-Title', 'Import mesh'], { encoding: 'utf8', windowsHide: true })
    } catch (error) {
      // The script exits with 2 when no dialog is left, and still prints NODIALOG.
      out = String(error?.stdout ?? '')
    }
    if (out.includes('NODIALOG')) return
  }
}

const port = Number(process.argv[2] ?? 9471)
const file = process.argv[3] ?? 'C:/Users/daimo/Desktop/SymCad/SymCad_kodols/Pudeļu griezējs.STL'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let failures = 0
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 700))
  if (!ok) failures += 1
}
let client
let child
try {
  const app = await launch(port, `split-parts-${Date.now()}`)
  client = app.client
  child = app.child
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(800)
  check(await client.evaluate("Boolean(document.querySelector('.start-screen'))"), 'start screen is shown')

  // A dialog left open by an earlier run would swallow the keystrokes for this one.
  dismissAll()
  log('clicking import card', await client.evaluate("Boolean(document.querySelector('[data-action=card-import]'))"))
  await Promise.race([
    client.evaluate("document.querySelector('[data-action=card-import]')?.click()"),
    sleep(5000).then(() => 'click timeout'),
  ])
  log('import card clicked')
  await waitDialog('Import mesh', 15000)
  log('import dialog found')
  // The native name box only accepts Windows separators.
  const filled = fillDialog('Import mesh', file.replace(/\//g, '\\'))
  log('import dialog filled')
  check(filled.status === 0, 'import dialog filled', filled)
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh').length")) > 0, 'mesh imported', 30000)
  await sleep(1800)

  const before = await client.evaluate(`(() => ({
    rows: [...document.querySelectorAll('.tree-mesh')].map((r) => (r.innerText || '').replace(/\\s+/g, ' ').trim()),
    toast: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-1)[0] ?? '',
    splitButtons: [...document.querySelectorAll('[data-mesh-split-parts]')].map((b) => b.innerText.trim()),
    state: window.symcadDebugState?.(),
  }))()`)
  log('BEFORE', JSON.stringify(before).slice(0, 1500))
  check(before.rows.length === 1, 'STL imported as one mesh', before.rows)
  let beforeShot = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(outDir, 'split-parts-before.png'), Buffer.from(beforeShot.data, 'base64'))

  await client.evaluate("document.querySelector('[data-tab=mesh]')?.click()")
  await sleep(300)
  const pressed = await client.evaluate("(() => { const b = document.querySelector('[data-command=splitMeshParts]'); b?.click(); return Boolean(b) })()")
  check(pressed, 'ribbon Split into parts button is present and clicked')
  const dialog = await waitFor(async () => (await client.evaluate("Boolean(document.querySelector('[data-split-apply]'))")), 'split dialog', 10000).catch(() => false)
  check(dialog, 'one connected body opens the cut dialog')
  const dialogText = await client.evaluate("document.querySelector('.split-mesh-modal')?.innerText.replace(/\\s+/g, ' ').trim() ?? ''")
  check(/viens savienots/i.test(dialogText), `dialog explains that the model is one connected body: ${dialogText}`)
  check(/p[āa]rgriezt/i.test(dialogText), `dialog explains the cut: ${dialogText}`)
  check(await client.evaluate("Boolean(document.querySelector('.split-plane-badge'))"), 'cutting plane is visible in the 3D view')
  check(await client.evaluate("Boolean(document.querySelector('[data-split-preview-key]')) && document.querySelectorAll('.split-preview-key .split-dot').length === 2"), 'preview legend shows both sides')
  const previewShot = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(outDir, 'split-parts-preview.png'), Buffer.from(previewShot.data, 'base64'))
  const canvas = await client.evaluate("(() => { const el = document.querySelector('.viewport canvas'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()")
  const setSplitRatio = async (value) => client.evaluate(`(() => {
    const input = document.querySelector('[data-split-position]')
    if (!input) return false
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, ${JSON.stringify(String(value))})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  // This check measures the cut plane, so keep both halves on the plane.
  const zeroSplitOffset = async () => {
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
    await sleep(150)
  }
  const poseEqual = (a, b) => Boolean(a && b && a.position.every((value, index) => Math.abs(value - b.position[index]) < 1e-6))
  const dragAxis = async (axis) => {
    await client.evaluate(`document.querySelector('[data-split-axis=${axis}]')?.click()`)
    await sleep(250)
    await setSplitRatio(50)
    await sleep(250)
    const plane = await client.evaluate("(() => { const el = document.querySelector('.split-plane-badge'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()")
    const cameraBefore = await client.evaluate('window.symcadDebugView?.() ?? null')
    const before = await client.evaluate("Number(document.querySelector('[data-split-position]')?.value ?? 0)")
    let inside = before
    let outside = before
    let cameraDuring = cameraBefore
    let cameraAfter = cameraBefore
    if (!canvas || !plane) return { axis, before, inside, outside, cameraBefore, cameraDuring, cameraAfter }
    const farX = canvas.x + canvas.w - 30
    const farY = canvas.y + canvas.h - 30
    const originX = plane.x
    const originY = plane.y
    await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: originX, y: originY, button: 'left', buttons: 1, clickCount: 1 })
    // A short move that stays on the plane.
    for (let step = 1; step <= 2; step += 1) {
      await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: originX + step * 15, y: originY + step * 8, button: 'left', buttons: 1 })
      await sleep(50)
    }
    inside = await client.evaluate("Number(document.querySelector('[data-split-position]')?.value ?? 0)")
    cameraDuring = await client.evaluate('window.symcadDebugView?.() ?? null')
    // Leave the plane far behind and keep dragging to the canvas corner.
    for (let step = 1; step <= 8; step += 1) {
      await client.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: originX + 30 + ((farX - originX - 30) * step) / 8,
        y: originY + ((farY - originY) * step) / 8,
        button: 'left', buttons: 1,
      })
      await sleep(45)
    }
    outside = await client.evaluate("Number(document.querySelector('[data-split-position]')?.value ?? 0)")
    cameraAfter = await client.evaluate('window.symcadDebugView?.() ?? null')
    await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: farX, y: farY, button: 'left', buttons: 0, clickCount: 1 })
    await sleep(400)
    return { axis, before, inside, outside, cameraBefore, cameraDuring, cameraAfter }
  }
  const drags = []
  for (const axis of ['x', 'y', 'z']) drags.push(await dragAxis(axis))
  for (const drag of drags) {
    check(Boolean(canvas) && drag.outside !== drag.before, `${drag.axis.toUpperCase()} plane drag moves it (${drag.before}% -> ${drag.outside}%)`)
    check(drag.outside !== drag.inside, `${drag.axis.toUpperCase()} drag continues outside the plane (${drag.inside}% -> ${drag.outside}%)`)
    check(poseEqual(drag.cameraBefore, drag.cameraDuring) && poseEqual(drag.cameraBefore, drag.cameraAfter), `${drag.axis.toUpperCase()} drag keeps the camera still`, drag)
  }
  const afterDrag = await client.evaluate("Number(document.querySelector('[data-split-position]')?.value ?? 0)")
  const dialogShot = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(outDir, 'split-parts-dialog.png'), Buffer.from(dialogShot.data, 'base64'))

  // Escape must cancel the cut without touching the model.
  await client.evaluate("document.activeElement?.blur()")
  await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await sleep(400)
  const cancelled = await client.evaluate(`(() => ({
    dialog: Boolean(document.querySelector('[data-split-apply]')),
    plane: Boolean(document.querySelector('.split-plane-badge')),
    meshes: document.querySelectorAll('.tree-mesh').length,
  }))()`)
  check(!cancelled.dialog && !cancelled.plane && cancelled.meshes === 1, 'Escape cancels the cut and hides the plane', cancelled)

  await client.evaluate("document.querySelector('[data-mesh-split-parts]')?.click()")
  await waitFor(async () => (await client.evaluate("Boolean(document.querySelector('[data-split-apply]'))")), 'split dialog reopened', 10000)
  const splitStarted = Date.now()
  await client.evaluate("document.querySelector('[data-split-axis=y]')?.click()")
  await sleep(200)
  await zeroSplitOffset()
  await client.evaluate(`(() => { const input = document.querySelector('[data-split-position]'); if (!input) return false; const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; setter.call(input, '40'); input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); return true })()`)
  await client.evaluate("document.querySelector('[data-split-apply]')?.click()")
  const splitDone = await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh').length")) > 1, 'split finished', 90000).catch(() => false)
  const splitMs = Date.now() - splitStarted
  log('split ms', splitMs, 'done', splitDone)

  const after = await client.evaluate(`(() => ({
    rows: [...document.querySelectorAll('.tree-mesh')].map((r) => (r.innerText || '').replace(/\\s+/g, ' ').trim()),
    toast: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-1)[0] ?? '',
    splitButtons: [...document.querySelectorAll('[data-mesh-split-parts]')].map((b) => b.innerText.trim()),
    models: window.symcadDebugState?.(),
    body: document.body.innerText.slice(0, 2500),
  }))()`)
  log('AFTER', JSON.stringify({ rows: after.rows, toast: after.toast, models: after.models }).slice(0, 2500))
  const afterShot = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(outDir, 'split-parts-after.png'), Buffer.from(afterShot.data, 'base64'))

  check(after.rows.length > 1, 'split creates several parts', after.rows.length)
  check(/sadalīt/i.test(after.toast), 'toast reports the split', after.toast)
  const cut = await client.evaluate(`(() => {
    const rows = window.symcadDebugState?.() ?? []
    const lower = rows.find((mesh) => / A$/.test(mesh.name || ''))
    const upper = rows.find((mesh) => / B$/.test(mesh.name || ''))
    if (!lower || !upper || !lower.min || !lower.size || !upper.min || !upper.size) return null
    const boundary = lower.min[1] + lower.size[1]
    const min = Math.min(lower.min[1], upper.min[1])
    const max = Math.max(lower.min[1] + lower.size[1], upper.min[1] + upper.size[1])
    return { boundary, upperMin: upper.min[1], fraction: (boundary - min) / (max - min) }
  })()`)
  check(Boolean(cut) && Math.abs(cut.boundary - cut.upperMin) < 0.01, 'both halves meet on one cut plane', cut)
  check(Boolean(cut) && Math.abs(cut.fraction - 0.4) < 0.02, 'cut plane matches the 40% position', cut)

  // Undo restores the single body; redo brings both parts back.
  await client.evaluate("document.activeElement?.blur()")
  await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 })
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 })
  const undone = await waitFor(async () => {
    const count = await client.evaluate("document.querySelectorAll('.tree-mesh').length")
    return count === 1
  }, 'undo split', 10000).catch(() => false)
  const undoneRows = await client.evaluate("[...document.querySelectorAll('.tree-mesh')].map((r) => (r.innerText || '').trim())")
  check(undone, 'undo restores the single body', undoneRows)

  await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 10 })
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 10 })
  const redone = await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh').length")) > 1, 'redo split', 10000).catch(() => false)
  check(redone, 'redo brings both parts back')

  // The parts must be editable: change the position of the selected part.
  const edited = await client.evaluate(`(() => {
    const row = document.querySelector('[data-property=position-x] input')
    if (!row) return { error: 'no position X field' }
    row.focus()
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(row, '12')
    row.dispatchEvent(new Event('input', { bubbles: true }))
    row.dispatchEvent(new Event('change', { bubbles: true }))
    row.blur()
    return { shown: row.value }
  })()`)
  await sleep(700)
  const afterEdit = await client.evaluate(`(() => ({
    toast: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-1)[0] ?? '',
    models: window.symcadDebugState?.(),
  }))()`)
  log('EDIT', JSON.stringify({ edited, toast: afterEdit.toast, models: afterEdit.models }).slice(0, 2500))
  const part = afterEdit.models?.find((mesh) => mesh.name === afterEdit.models?.[0]?.name)
  check(!edited.error, 'selected part has transform fields', edited)
  check(part ? Math.abs(part.position?.[0] ?? 0) > 0.01 : false, 'selected part moves after editing', part?.position)

  const editedShot = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(outDir, 'split-parts-edited.png'), Buffer.from(editedShot.data, 'base64'))

  // Selecting another part must show its own properties (not the first part).
  const second = await client.evaluate(`(() => {
    const names = [...document.querySelectorAll('.tree-mesh-name')]
    names[1]?.click()
    return names[1]?.innerText.trim() ?? ''
  })()`)
  await sleep(600)
  const secondState = await client.evaluate(`(() => ({
    selected: document.querySelector('.object-card strong')?.innerText ?? '',
    name: document.querySelector('.property-name-input')?.value ?? '',
  }))()`)
  log('SECOND', JSON.stringify({ second, secondState }))
  check(Boolean(second), 'second part can be selected', second)
  check(secondState.selected === second || secondState.name === second, 'properties follow the second part', secondState)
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
