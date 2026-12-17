// Real-app check: import the bottle cutter, edit the recognized plate and hole.
import { writeFileSync } from 'node:fs'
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

const port = Number(process.argv[2] ?? 9472)
const file = process.argv[3] ?? 'C:/Users/daimo/Desktop/SymCad/SymCad_kodols/.tmp/e2e/pudelu-griezejs.STL'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let failures = 0
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 800))
  if (!ok) failures += 1
}
const setInput = (selector, value) => `(() => {
  const input = document.querySelector(${JSON.stringify(selector)})
  if (!input) return { error: 'missing ' + ${JSON.stringify(selector)} }
  input.focus()
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  input.blur()
  return { shown: input.value }
})()`

let client
let child
try {
  const app = await launch(port, `recognize-${Date.now()}`)
  client = app.client
  child = app.child
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(800)
  dismissAll()
  await client.evaluate("document.querySelector('[data-action=card-import]')?.click()")
  await waitDialog('Import mesh', 15000)
  const filled = fillDialog('Import mesh', file.replace(/\//g, '\\'))
  check(filled.status === 0, 'import dialog filled', filled.status)
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh').length")) > 0, 'mesh imported', 30000)
  await sleep(2000)

  const before = await client.evaluate(`(() => ({
    rows: [...document.querySelectorAll('.tree-mesh')].map((row) => (row.innerText || '').trim()),
    panel: Boolean(document.querySelector('[data-recognition]')),
    fields: [...document.querySelectorAll('[data-recognition] [data-property]')].map((row) => row.getAttribute('data-property')),
    toast: [...document.querySelectorAll('.toast-message')].map((item) => item.innerText.trim()).slice(-1)[0] ?? '',
    models: window.symcadDebugState?.(),
  }))()`)
  log('BEFORE', JSON.stringify(before).slice(0, 2200))
  check(before.rows.length === 1, 'STL imported as one mesh', before.rows)
  check(before.panel, 'recognized parametric panel is shown')
  check(before.fields.includes('recognition-width') && before.fields.includes('recognition-depth') && before.fields.includes('recognition-thickness'), 'plate size fields are present', before.fields.slice(0, 6))
  check(before.fields.filter((field) => field.endsWith('-diameter')).length === 8, 'eight holes and pockets are recognized', before.fields.filter((field) => field.endsWith('-diameter')).length)

  const shot = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(outDir, 'recognize-panel.png'), Buffer.from(shot.data, 'base64'))

  const sizeOf = () => client.evaluate('window.symcadDebugState?.()[0]?.size ?? null')
  const sizeBefore = await sizeOf()
  const setWidth = await client.evaluate(setInput('[data-property=recognition-width] input', 61))
  await sleep(600)
  const sizeWide = await sizeOf()
  log('WIDTH', JSON.stringify({ setWidth, sizeBefore, sizeWide }))
  check(!setWidth.error, 'plate width field accepts a value', setWidth)
  check(sizeWide && Math.abs(sizeWide[0] - 61) < 0.05, 'plate width rebuild changes the model', sizeWide)

  const setThickness = await client.evaluate(setInput('[data-property=recognition-thickness] input', 12))
  await sleep(600)
  const sizeThick = await sizeOf()
  check(!setThickness.error && sizeThick && sizeThick[1] > sizeWide[1] + 0.05, 'plate thickness adds material', sizeThick)

  const setHole = await client.evaluate(setInput('[data-property$="-diameter"] input', 12))
  await sleep(600)
  const sizeAfterHole = await sizeOf()
  check(!setHole.error, 'hole diameter field accepts a value', setHole)
  check(sizeAfterHole && Math.abs(sizeAfterHole[0] - sizeThick[0]) < 0.01, 'hole edit keeps the plate size', sizeAfterHole)

  const after = await client.evaluate(`(() => ({
    toast: [...document.querySelectorAll('.toast-message')].map((item) => item.innerText.trim()).slice(-1)[0] ?? '',
    values: [...document.querySelectorAll('[data-recognition] [data-property] input')].slice(0, 5).map((input) => input.value),
    models: window.symcadDebugState?.(),
  }))()`)
  log('AFTER', JSON.stringify(after).slice(0, 1200))
  const editedShot = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(outDir, 'recognize-edited.png'), Buffer.from(editedShot.data, 'base64'))

  // Undo must restore the STL plate; each field edit is one history step.
  await client.evaluate("document.activeElement?.blur()")
  for (let step = 0; step < 3; step += 1) {
    await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 })
    await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 })
    await sleep(350)
  }
  const undone = await sizeOf()
  check(undone && Math.abs(undone[0] - sizeBefore[0]) < 0.01 && Math.abs(undone[1] - sizeBefore[1]) < 0.01, 'undo restores the recognized geometry', undone)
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
