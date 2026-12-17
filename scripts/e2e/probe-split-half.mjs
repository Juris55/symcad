// Real-app check: split the default 80x20x60 box in half. Both halves must be
// 40x20x60 mm, the properties panel must show that size, and the halves must
// move apart from the centre in any direction.
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9955)
const shotsDir = join(root, '.tmp', 'e2e')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let failures = 0
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 800))
  if (!ok) failures += 1
}
const near = (value, expected, tolerance = 0.02) => Number.isFinite(value) && Math.abs(value - expected) <= tolerance

const clickCommand = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('.su-commandbar-button, .workspace-tab')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)
const clickButton = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)
const setInput = (selector, value) => client.evaluate(`(() => {
  const input = document.querySelector(${JSON.stringify(selector)})
  if (!input) return false
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)
const readParts = () => client.evaluate(`(() => {
  const rows = window.symcadDebugState?.() ?? []
  return rows.slice(0, 2).map((mesh) => ({
    name: mesh.name,
    position: mesh.position,
    scale: mesh.scale,
    size: mesh.size,
    min: mesh.min,
  }))
})()`)
const worldMm = (part) => ({
  size: part.size.map((value, index) => value * Math.abs(part.scale[index]) * 25),
  min: part.min.map((value, index) => (value * part.scale[index] + part.position[index]) * 25),
  max: part.min.map((value, index) => ((value + part.size[index]) * part.scale[index] + part.position[index]) * 25),
})

let client
let child
try {
  const app = await launch(port, `split-half-${Date.now()}`)
  client = app.client
  child = app.child
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(1200)

  await clickCommand('^Cietvielas$')
  await sleep(400)
  check(await clickCommand('^Kaste$'), 'box command opens the part builder')
  await sleep(1200)
  check(await clickButton('Izveidot detaļu'), 'default box 80x20x60 is created')
  await waitFor(async () => (await client.evaluate("!!document.querySelector('.tree-mesh-name')")), 'part created', 20000)
  await sleep(1500)
  const before = await readParts()
  const start = before[0] ? worldMm(before[0]) : null
  check(Boolean(start) && start.size.every((value, index) => near(value, [80, 20, 60][index], 0.1)), 'box starts at 80x20x60 mm', start?.size)

  check(await clickCommand('^Sadalīt ķermeni$'), 'Split body command opens the dialog')
  await waitFor(async () => (await client.evaluate("Boolean(document.querySelector('[data-split-apply]'))")), 'split dialog', 10000)
  await sleep(500)
  const dialog = await client.evaluate(`(() => ({
    text: document.querySelector('.split-mesh-modal')?.innerText.replace(/\\s+/g, ' ').trim() ?? '',
    offsetX: document.querySelector('[data-split-offset=x]')?.value ?? null,
    offsetY: document.querySelector('[data-split-offset=y]')?.value ?? null,
    offsetZ: document.querySelector('[data-split-offset=z]')?.value ?? null,
  }))()`)
  check(dialog.text.includes('Nobīde no centra'), 'dialog shows the offset control in Latvian', dialog.text)
  check(dialog.text.includes('griešanas plaknes'), 'dialog explains the direction of the offset', dialog.text)
  check(dialog.offsetX === '5' && dialog.offsetY === '0' && dialog.offsetZ === '0', 'default offset moves 5 mm along the X cut axis', dialog)
  const dialogShot = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(shotsDir, 'split-half-dialog.png'), Buffer.from(dialogShot.data, 'base64'))

  await client.evaluate("document.querySelector('[data-split-apply]')?.click()")
  check(await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh').length")) === 2, 'split done', 60000), 'split creates two parts')
  await sleep(1500)
  const first = await readParts()
  const a = worldMm(first[0])
  const b = worldMm(first[1])
  check(first[0]?.name === 'Kaste A' && first[1]?.name === 'Kaste B', 'parts are named A and B', first.map((part) => part.name))
  check(a.size.every((value, index) => near(value, [40, 20, 60][index], 0.05)), 'half A is 40x20x60 mm', a.size)
  check(b.size.every((value, index) => near(value, [40, 20, 60][index], 0.05)), 'half B is 40x20x60 mm', b.size)
  check(near(first[0].position[0] * 25, -5) && near(first[1].position[0] * 25, 5), 'halves move 5 mm each from the centre on X', first.map((part) => part.position))
  check(near(b.min[0] - a.max[0], 10, 0.05), 'both halves show a 10 mm gap on X', { aMax: a.max[0], bMin: b.min[0] })

  const props = await client.evaluate(`(() => ({
    size: document.querySelector('[data-mesh-size]')?.innerText.replace(/\\s+/g, ' ').trim() ?? '',
    panel: document.querySelector('.properties-panel')?.innerText.replace(/\\s+/g, ' ').trim() ?? '',
  }))()`)
  check(/40\.00/.test(props.size) && /20\.00/.test(props.size) && /60\.00/.test(props.size), 'properties panel shows 40 x 20 x 60 mm for the selected half', props.size)
  check(props.size.includes('Izmēri'), 'dimensions section is translated to Latvian', props.size)

  await clickCommand('^Rīki$')
  await sleep(400)
  check(await clickCommand('^Mērīt izmēru$'), 'Measure size tool is opened')
  await sleep(1000)
  const badge = await client.evaluate("document.querySelector('.measure-badge')?.innerText.replace(/\\s+/g, ' ').trim() ?? ''")
  check(/40\.00/.test(badge) && /20\.00/.test(badge) && /60\.00/.test(badge), 'Measure size reads 40 x 20 x 60 mm for the half', badge)
  const shot1 = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(shotsDir, 'split-half-after.png'), Buffer.from(shot1.data, 'base64'))

  // Undo restores the single box, then split again in another direction (Y).
  await client.evaluate("document.activeElement?.blur()")
  await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 })
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 })
  check(await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh').length")) === 1, 'undo split', 10000).catch(() => false), 'undo restores the single box')
  await sleep(600)
  await client.evaluate("document.querySelector('.tree-mesh-name')?.click()")
  await sleep(400)
  await clickCommand('^Cietvielas$')
  await sleep(400)
  check(await clickCommand('^Sadalīt ķermeni$'), 'split command reopens')
  await waitFor(async () => (await client.evaluate("Boolean(document.querySelector('[data-split-apply]'))")), 'split dialog again', 10000)
  await sleep(400)
  await client.evaluate("document.querySelector('[data-split-axis=x]')?.click()")
  await sleep(200)
  for (const [axis, value] of [['x', '0'], ['y', '10'], ['z', '0']]) {
    check(await setInput(`[data-split-offset=${axis}]`, value), `offset ${axis.toUpperCase()} is set to ${value} mm`)
    await sleep(120)
  }
  await client.evaluate("document.querySelector('[data-split-apply]')?.click()")
  check(await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh').length")) === 2, 'split Y offset done', 60000), 'split with Y offset creates two parts')
  await sleep(1500)
  const second = await readParts()
  const c = worldMm(second[0])
  const d = worldMm(second[1])
  check(c.size.every((value, index) => near(value, [40, 20, 60][index], 0.05)), 'half A stays 40x20x60 mm after Y offset', c.size)
  check(d.size.every((value, index) => near(value, [40, 20, 60][index], 0.05)), 'half B stays 40x20x60 mm after Y offset', d.size)
  check(near(second[0].position[0] * 25, 0, 0.05) && near(second[1].position[0] * 25, 0, 0.05), 'X offset is zero when only Y is typed', second.map((part) => part.position))
  check(near(second[0].position[1] * 25, -10, 0.05) && near(second[1].position[1] * 25, 10, 0.05), 'halves move 10 mm each from the centre on Y', second.map((part) => part.position))
  const shot2 = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(shotsDir, 'split-half-after-y.png'), Buffer.from(shot2.data, 'base64'))
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  failures += 1
} finally {
  try { await client?.evaluate('window.close()') } catch { /* ignore */ }
  if (child) await exitChild(child, 6000)
  killApp(port)
  log(failures ? `${failures} FAILED` : 'ALL PASS')
  process.exit(failures ? 1 : 0)
}
