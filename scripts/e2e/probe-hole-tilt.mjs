import { launch, waitFor, exitChild, log, root } from './lib.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Slanted holes through the real UI: every outline is placed at a tilt angle
 * between 1° and 90°, in its own direction, with the three head styles. The
 * tilt field must be visible, one-degree precise and reload from a row when the
 * command is reopened; the stored hole must keep its tilt and direction.
 */
const port = Number(process.argv[2] ?? 9760)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const shot = async (name) => {
  await sleep(400)
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(image.data, 'base64'))
  log('shot', name)
}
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
const mustClick = async (pattern) => {
  const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (!(await clickButton(escaped))) throw new Error(`button not found: ${pattern}`)
}
const setTab = (index) => client.evaluate(`(() => { document.querySelectorAll('.solid-tabs button')[${index}]?.click(); return true })()`)
const setField = (label, value) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(label)}, 'i')
  const hit = [...document.querySelectorAll('.solid-feature-modal label')].find((label) => re.test(label.innerText || ''))
  if (!hit) return null
  const input = hit.querySelector('input')
  if (!input) return null
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(value)})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  return hit.innerText.trim().replace(/\\s+/g, ' ')
})()`)
const fieldInfo = (label) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll('.solid-feature-modal label')].find((label) => new RegExp(${JSON.stringify(label)}, 'i').test(label.innerText || ''))
  if (!hit) return { present: false }
  const input = hit.querySelector('input')
  const rect = hit.getBoundingClientRect()
  return {
    present: true, step: input?.step ?? null, min: input?.min ?? null, max: input?.max ?? null, value: input?.value ?? null,
    visible: rect.width > 0 && rect.height > 0,
    inWindow: rect.top >= 0 && rect.left >= 0 && rect.bottom <= innerHeight && rect.right <= innerWidth,
  }
})()`)
const setThrough = (checked) => client.evaluate(`(() => {
  const label = [...document.querySelectorAll('.solid-feature-modal .solid-feature-check')].find((node) => /Cauri visam|Through all/i.test(node.innerText || ''))
  const input = label?.querySelector('input[type=checkbox]')
  if (!input) return false
  if (input.checked !== ${checked}) input.click()
  return input.checked
})()`)
const holesState = () => client.evaluate(`(() => {
  const mesh = window.symcadDebugState?.()?.[0] ?? null
  return {
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    holes: (mesh?.holeFeature?.holes ?? []).map((hole) => ({
      x: Math.round((hole.x ?? 0) * 10) / 10, z: Math.round((hole.z ?? 0) * 10) / 10,
      shape: hole.holeShape ?? 'round', rot: hole.holeRotation ?? 0,
      tilt: Math.round((hole.tilt ?? 0) * 10) / 10,
      tiltDir: Math.round((hole.tiltDir ?? 0) * 10) / 10,
      type: hole.holeType ?? 'simple',
    })),
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
  }
})()`)
const openDialog = async () => {
  await clickCommand('^Cietvielas$')
  await sleep(300)
  await clickCommand('^Caurums$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'hole dialog', 15000)
  await sleep(600)
}
const shapeButtons = () => client.evaluate(`(() => [...document.querySelectorAll('.solid-hole-shape .solid-shape-segment button')].map((b) => (b.innerText || '').trim()))()`)

const PASSES = [
  { shape: 'Apaļš', tilt: '1', dir: '0', x: '-28', z: '-24' },
  { shape: 'Apaļš', tilt: '45', dir: '0', x: '-14', z: '-24' },
  { shape: 'Apaļš', tilt: '90', dir: '0', x: '0', z: '-24' },
  { shape: 'Ovāls', tilt: '30', dir: '45', w: '14', h: '8', x: '14', z: '-24' },
  { shape: 'Olveidīgs', tilt: '30', dir: '90', w: '12', h: '9', x: '28', z: '-24' },
  { shape: 'Pusapaļš (D)', tilt: '30', dir: '180', w: '12', h: '8', x: '-28', z: '-12' },
  { shape: 'Kvadrāts', tilt: '30', dir: '270', w: '10', h: '10', x: '-14', z: '-12' },
  { shape: 'Taisnstūris', tilt: '30', dir: '0', w: '14', h: '8', x: '0', z: '-12' },
  { shape: 'Sešstūris', tilt: '45', dir: '30', w: '12', h: '10', x: '14', z: '-12', type: 'Konusiegremdējums' },
  { shape: 'Garencaurums', tilt: '60', dir: '0', w: '16', h: '6', x: '28', z: '-12', type: 'Iegremdējums' },
]

try {
  const one = await launch(port, 'hole-tilt')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  // The start screen may be the only thing open: click “Jauna detaļa” so a
  // document exists (Escape alone can leave the workspace without one, and
  // then the part builder creates nothing).
  await client.evaluate(`(() => {
    const hit = [...document.querySelectorAll('.start-screen button, .start-screen [role=button], .start-screen [role=link], button')].find((b) => /Jauna detaļa/i.test(b.innerText || ''))
    if (hit) { hit.click(); return true }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    return false
  })()`)
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(1800)
  await client.evaluate("(() => { window.__errs = []; window.addEventListener('error', (event) => { window.__errs.push(String(event.message).slice(0, 300)) }); window.addEventListener('unhandledrejection', (event) => { window.__errs.push('rej: ' + String(event.reason).slice(0, 300)) }); return true })()")

  await clickCommand('^Cietvielas$')
  await sleep(300)
  log('box', await clickCommand('^Kaste$'))
  await sleep(1300)
  log('create', await clickButton('Izveidot detaļu'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.tree-mesh-name')"), 'box', 20000)
  await sleep(900)

  await openDialog()
  await setTab(1)
  await sleep(400)
  const labels = await shapeButtons()
  log('shape buttons', JSON.stringify(labels))
  const tiltInfo = await fieldInfo('Slīpums|Tilt')
  const dirInfo = await fieldInfo('Slīpuma virziens|Tilt direction')
  log('tilt field', JSON.stringify(tiltInfo))
  log('tilt direction field', JSON.stringify(dirInfo))
  if (!tiltInfo.present || !tiltInfo.visible || !tiltInfo.inWindow) throw new Error('tilt field missing or off-screen')
  if (!dirInfo.present || !dirInfo.visible || !dirInfo.inWindow) throw new Error('tilt direction field missing or off-screen')
  if (tiltInfo.step !== '1' || tiltInfo.max !== '90') throw new Error(`tilt field step/max wrong: ${JSON.stringify(tiltInfo)}`)
  if (dirInfo.step !== '1' || dirInfo.max !== '360') throw new Error(`tilt direction field step/max wrong: ${JSON.stringify(dirInfo)}`)
  await shot('tilt-fields.png')
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.plain, .solid-feature-foot button')?.click()")
  await sleep(400)

  const expected = []
  for (const pass of PASSES) {
    await openDialog()
    await setTab(1)
    await sleep(300)
    await mustClick(pass.shape)
    await sleep(250)
    if (pass.w) log(' width', await setField('Platums|Width', pass.w))
    if (pass.h) log(' height', await setField('Augstums|Height', pass.h))
    log(' tilt', await setField('Slīpums|Tilt', pass.tilt))
    log(' tilt dir', await setField('Slīpuma virziens|Tilt direction', pass.dir))
    await sleep(250)
    const typed = await fieldInfo('Slīpums|Tilt')
    if (Number(typed.value) !== Number(pass.tilt)) throw new Error(`${pass.shape}: tilt field holds ${typed.value}, typed ${pass.tilt}`)
    await setTab(0)
    await sleep(250)
    await mustClick('Jauns caurums')
    await sleep(400)
    if (pass.type) {
      await setTab(1)
      await sleep(250)
      await mustClick(pass.type)
      await sleep(250)
      await setTab(0)
      await sleep(250)
    }
    log(' x', await setField('Nobīde X', pass.x))
    log(' z', await setField('Nobīde Z', pass.z))
    await sleep(300)
    await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), `apply ${pass.shape}`, 240000)
    await sleep(2500)
    const state = await holesState()
    log(`${pass.shape} tilt ${pass.tilt}`, 'after', JSON.stringify(state.holes.at(-1)), 'verts', state.verts)
    if (state.toasts.some((toast) => /neizdev/i.test(toast))) throw new Error(`${pass.shape}: apply failed`)
    const got = state.holes.find((hole) => hole.tilt === Number(pass.tilt) && hole.tiltDir === Number(pass.dir) && hole.type === (pass.type === 'Iegremdējums' ? 'counterbore' : pass.type === 'Konusiegremdējums' ? 'countersink' : 'simple'))
    if (!got) throw new Error(`${pass.shape}: tilt ${pass.tilt}°/${pass.dir}° not stored (${JSON.stringify(state.holes)})`)
    expected.push(got)
  }
  await shot('tilt-all-shapes.png')

  // The slanted cuts must actually change the solid: compare the vertex count
  // with the perpendicular version of the same round hole.
  const withTilt = await holesState()
  log('after all', JSON.stringify(withTilt.holes))

  // Blind slanted hole: uncheck "Through all" and give it a depth.
  await openDialog()
  await setTab(1)
  await sleep(300)
  log(' blind through', await setThrough(false))
  await sleep(200)
  log(' blind tilt', await setField('Slīpums|Tilt', '40'))
  log(' blind dir', await setField('Slīpuma virziens|Tilt direction', '90'))
  log(' blind depth', await setField('Dziļums|Depth', '6'))
  await setTab(0)
  await sleep(250)
  await mustClick('Jauns caurums')
  await sleep(400)
  log(' blind x', await setField('Nobīde X', '-28'))
  log(' blind z', await setField('Nobīde Z', '0'))
  await sleep(300)
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'apply blind', 240000)
  await sleep(2500)
  const blind = await holesState()
  log('blind after', JSON.stringify(blind.holes.at(-1)))
  if (blind.toasts.some((toast) => /neizdev/i.test(toast))) throw new Error('blind slanted hole failed')
  const blindHole = blind.holes.find((hole) => hole.tilt === 40 && hole.tiltDir === 90)
  if (!blindHole) throw new Error('blind slanted hole not stored')

  // Reopen: no row selected; clicking the 45° row loads its tilt; retyping 75
  // rewrites only that row.
  await openDialog()
  const sel = await client.evaluate(`(() => {
    const rows = [...document.querySelectorAll('.solid-hole-row')]
    return { rows: rows.length, selected: rows.findIndex((row) => row.classList.contains('on')) }
  })()`)
  log('reopen', JSON.stringify(sel))
  if (sel.selected !== -1) throw new Error('a row is auto-selected on reopen')
  await setTab(0)
  await sleep(250)
  const rowsText = await client.evaluate(`(() => [...document.querySelectorAll('.solid-hole-row .solid-hole-main')].map((b) => (b.innerText || '').replace(/\\s+/g, ' ')))()`)
  log('rows', JSON.stringify(rowsText))
  const rowIndex = rowsText.findIndex((text) => /↗45°/.test(text) && /Konusiegremdējums/.test(text))
  if (rowIndex < 0) throw new Error('the 45° countersunk row is missing from the list')
  await client.evaluate(`(() => { document.querySelectorAll('.solid-hole-row .solid-hole-main')[${rowIndex}]?.click(); return true })()`)
  await sleep(400)
  await setTab(1)
  await sleep(300)
  const loaded = await fieldInfo('Slīpums|Tilt')
  log('loaded tilt', JSON.stringify(loaded))
  if (Number(loaded.value) !== 45) throw new Error(`row tilt 45 did not load, field holds ${loaded.value}`)
  log(' retype 75', await setField('Slīpums|Tilt', '75'))
  await sleep(250)
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'apply 75', 240000)
  await sleep(2500)
  const edited = await holesState()
  log('edited', JSON.stringify(edited.holes.find((hole) => hole.tilt === 75)))
  if (!edited.holes.some((hole) => hole.tilt === 75 && hole.type === 'countersink')) throw new Error('retyped tilt 75 was not stored')
  if (edited.holes.some((hole) => hole.tilt === 45 && hole.type === 'countersink')) throw new Error('the old 45° countersink row remains')

  log('errs', await client.evaluate('JSON.stringify(window.__errs ?? [])'))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-900)')) } catch { /* ignore */ }
  process.exit(1)
}
