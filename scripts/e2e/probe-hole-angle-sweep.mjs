import { launch, waitFor, exitChild, log, root } from './lib.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The user reports holes cannot be made at set angles from 1 to 90 degrees for
 * any outline. This probe walks every outline through three angles (7 = an odd
 * one-degree value, 45, 90), checks the rotation field is actually visible in
 * the window, accepts one-degree typing, and that the angle really rotates the
 * cut (different vertex counts for different angles, except the symmetric
 * circle). A counterbored slot at 37 and a countersunk rectangle at 1 prove the
 * head styles keep the angle too.
 */
const port = Number(process.argv[2] ?? 9750)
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
const mustClickButton = async (pattern) => {
  const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const ok = await clickButton(escaped)
  if (!ok) throw new Error(`button not found: ${pattern}`)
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
const rotationFieldInfo = () => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll('.solid-feature-modal label')].find((label) => /Pagrieziens|Rotation/i.test(label.innerText || ''))
  if (!hit) return { present: false }
  const input = hit.querySelector('input')
  const rect = hit.getBoundingClientRect()
  return {
    present: true, step: input?.step ?? null, min: input?.min ?? null, value: input?.value ?? null,
    visible: rect.width > 0 && rect.height > 0,
    inWindow: rect.top >= 0 && rect.left >= 0 && rect.bottom <= innerHeight && rect.right <= innerWidth,
  }
})()`)
const holesState = () => client.evaluate(`(() => {
  const mesh = window.symcadDebugState?.()?.[0] ?? null
  return {
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    holes: (mesh?.holeFeature?.holes ?? []).map((hole) => ({
      x: Math.round((hole.x ?? 0) * 10) / 10, z: Math.round((hole.z ?? 0) * 10) / 10,
      shape: hole.holeShape ?? 'round',
      w: hole.holeWidth, h: hole.holeHeight, rot: hole.holeRotation ?? 0,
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
/** Shape tab: set outline, size and angle, then add the row at a grid offset. */
const place = async ({ shape, w, h, rot, x, z, type }) => {
  await openDialog()
  await setTab(1)
  await sleep(300)
  const info = await rotationFieldInfo()
  log(' rotation field', JSON.stringify(info))
  if (!info.present) throw new Error('rotation field missing')
  if (!info.visible || !info.inWindow) throw new Error('rotation field not visible in the window')
  await mustClickButton(shape)
  log(' shape', shape, 'clicked')
  await sleep(250)
  if (w) log(' width', await setField('Platums|Width', w))
  if (h) log(' height', await setField('Augstums|Height', h))
  log(' rotation', await setField('Pagrieziens|Rotation', rot))
  await sleep(250)
  const typed = await rotationFieldInfo()
  if (Number(typed.value) !== Number(rot)) throw new Error(`typed ${rot} but the field holds ${typed.value}`)
  await setTab(0)
  await sleep(250)
  log(' new hole', await clickButton('Jauns caurums'))
  await sleep(400)
  if (type) {
    await setTab(1)
    await sleep(250)
    log(' head', await clickButton(type))
    await sleep(250)
    await setTab(0)
    await sleep(250)
  }
  log(' offset X', await setField('Nobīde X', x))
  log(' offset Z', await setField('Nobīde Z', z))
  await sleep(300)
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'apply', 240000)
  await sleep(2500)
  const state = await holesState()
  log(' after', JSON.stringify(state.holes.at(-1)), 'verts', state.verts)
  if (state.toasts.some((toast) => /neizdev/i.test(toast))) throw new Error(`${shape} rot${rot}: apply failed`)
  const got = state.holes.find((hole) => hole.shape === SHAPE_KEYS[shape] && hole.rot === Number(rot))
  if (!got) throw new Error(`${shape} rot${rot}: not stored (${JSON.stringify(state.holes)})`)
  return state
}

const SHAPE_KEYS = {
  'Apaļš': 'round', 'Ovāls': 'oval', 'Olveidīgs': 'egg',
  'Pusapaļš (D)': 'halfRound', 'Kvadrāts': 'square', 'Taisnstūris': 'rect',
  'Sešstūris': 'hex', 'Garencaurums': 'slot',
}
// Every pass carries its own width/height: the dialog resets to defaults on
// each reopen, so "same outline, new angle" needs explicit sizes again.
const SHAPES = [
  { shape: 'Apaļš', rot: 7 },
  { shape: 'Apaļš', rot: 45 },
  { shape: 'Apaļš', rot: 90 },
  { shape: 'Ovāls', rot: 7, w: 14, h: 8 },
  { shape: 'Ovāls', rot: 45, w: 14, h: 8 },
  { shape: 'Ovāls', rot: 90, w: 14, h: 8 },
  { shape: 'Olveidīgs', rot: 7, w: 12, h: 9 },
  { shape: 'Olveidīgs', rot: 90, w: 12, h: 9 },
  { shape: 'Pusapaļš (D)', rot: 37, w: 12, h: 8 },
  { shape: 'Pusapaļš (D)', rot: 90, w: 12, h: 8 },
  { shape: 'Kvadrāts', rot: 7, w: 10, h: 10 },
  { shape: 'Kvadrāts', rot: 45, w: 10, h: 10 },
  { shape: 'Kvadrāts', rot: 90, w: 10, h: 10 },
  { shape: 'Taisnstūris', rot: 1, w: 14, h: 8 },
  { shape: 'Taisnstūris', rot: 45, w: 14, h: 8 },
  { shape: 'Taisnstūris', rot: 90, w: 14, h: 8 },
  { shape: 'Sešstūris', rot: 7, w: 12, h: 10 },
  { shape: 'Sešstūris', rot: 45, w: 12, h: 10 },
  { shape: 'Sešstūris', rot: 90, w: 12, h: 10 },
  { shape: 'Garencaurums', rot: 7, w: 16, h: 6 },
  { shape: 'Garencaurums', rot: 45, w: 16, h: 6 },
  { shape: 'Garencaurums', rot: 90, w: 16, h: 6 },
  // Head styles keep the angle: counterbored slot at 37, countersunk rectangle at 1.
  { shape: 'Garencaurums', rot: 37, w: 16, h: 6, type: 'Iegremdējums' },
  { shape: 'Taisnstūris', rot: 1, w: 14, h: 8, type: 'Konusiegremdējums' },
]
const shapeButtons = () => client.evaluate(`(() => {
  return [...document.querySelectorAll('.solid-hole-shape .solid-shape-segment button')].map((b) => (b.innerText || '').trim())
})()`)

try {
  const one = await launch(port, 'hole-angle-sweep')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  // The start screen may be the only thing open: click “Jauna detaļa” so a
  // document exists (Escape alone can leave the workspace without one).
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
  log('box command', await clickCommand('^Kaste$'))
  await sleep(1300)
  log('create box', await clickButton('Izveidot detaļu'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.tree-mesh-name')"), 'box', 20000)
  await sleep(900)

  // The exact button labels, once, so the passes never guess.
  await openDialog()
  await setTab(1)
  await sleep(300)
  const labels = await shapeButtons()
  log('shape buttons', JSON.stringify(labels))
  const byKey = {}
  for (const label of labels) {
    const key = SHAPE_KEYS[label]
    if (key && !byKey[key]) byKey[key] = label
  }
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.plain, .solid-feature-foot button')?.click()")
  await sleep(400)
  for (const pass of SHAPES) {
    const key = SHAPE_KEYS[pass.shape]
    pass.shape = byKey[key] ?? pass.shape
  }
  log('resolved shapes', JSON.stringify(Object.fromEntries(SHAPES.slice(0, 3).map((p) => [SHAPE_KEYS[p.shape], p.shape]))))

  // Grid positions: 5 columns x spacing 14, 5 rows x spacing 12 (80x60 box).
  let cell = 0
  const vertsByShapeAngle = []
  for (const pass of SHAPES) {
    const col = cell % 5
    const row = Math.floor(cell / 5) % 5
    cell += 1
    const x = String(-28 + col * 14)
    const z = String(-24 + row * 12)
    log(`pass ${cell}`, SHAPE_KEYS[pass.shape], 'rot', pass.rot)
    const state = await place({ ...pass, x, z })
    vertsByShapeAngle.push({ key: SHAPE_KEYS[pass.shape], rot: pass.rot, verts: Number((state.verts || '').replace(/\D/g, '')) })
  }
  await shot('angle-sweep-all.png')

  // The angle must really rotate the cutter: different angles give different
  // geometry (the symmetric circle is the one exception).
  for (const key of ['oval', 'square', 'rect', 'hex', 'slot', 'egg', 'halfRound']) {
    const variants = vertsByShapeAngle.filter((entry) => entry.key === key)
    const counts = new Set(variants.map((entry) => entry.verts))
    if (counts.size < 2) throw new Error(`${key}: angles 7/45/90 all cut the same geometry (${[...counts]})`)
    log('angle effect OK', key, JSON.stringify(variants.map((entry) => `${entry.rot}°:${entry.verts}`)))
  }
  const rounds = vertsByShapeAngle.filter((entry) => entry.key === 'round')
  log('round (symmetric)', JSON.stringify(rounds.map((entry) => `${entry.rot}°:${entry.verts}`)))

  // Reopen: no row auto-selected; clicking a row loads its angle into the field;
  // changing it rewrites only that row.
  await openDialog()
  const sel = await client.evaluate(`(() => {
    const rows = [...document.querySelectorAll('.solid-hole-row')]
    return { rows: rows.length, selected: rows.findIndex((row) => row.classList.contains('on')) }
  })()`)
  log('reopen', JSON.stringify(sel))
  if (sel.selected !== -1) throw new Error('a row is auto-selected on reopen')
  await setTab(0)
  await sleep(250)
  // Click the counterbored slot row (rot 37) and check the field loads 37.
  const rowsText = await client.evaluate(`(() => [...document.querySelectorAll('.solid-hole-row .solid-hole-main')].map((b) => (b.innerText || '').replace(/\\s+/g, ' ')))()`)
  log('rows', JSON.stringify(rowsText))
  const slotIndex = rowsText.findIndex((text) => /37°/.test(text) && /Iegremdējums/.test(text))
  if (slotIndex < 0) throw new Error('the counterbored rot-37 row is missing from the list')
  await client.evaluate(`(() => { document.querySelectorAll('.solid-hole-row .solid-hole-main')[${slotIndex}]?.click(); return true })()`)
  await sleep(400)
  await setTab(1)
  await sleep(300)
  const loaded = await rotationFieldInfo()
  log('loaded angle', JSON.stringify(loaded))
  if (Number(loaded.value) !== 37) throw new Error(`row angle 37 did not load, field holds ${loaded.value}`)
  // Change it to 63 (odd one-degree step) and apply; only that row changes.
  log(' retype 63', await setField('Pagrieziens|Rotation', '63'))
  await sleep(250)
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'apply 63', 240000)
  await sleep(2500)
  const after = await holesState()
  log('after 63', JSON.stringify(after.holes.find((hole) => hole.rot === 63)))
  if (!after.holes.some((hole) => hole.rot === 63 && hole.type === 'counterbore')) throw new Error('the retyped angle 63 was not stored')
  if (after.holes.some((hole) => hole.rot === 37 && hole.type === 'counterbore')) throw new Error('the counterbored slot kept its old 37 angle')
  if (after.holes.length !== SHAPES.length) throw new Error(`hole count ${after.holes.length}, expected ${SHAPES.length}`)

  log('errs', await client.evaluate('JSON.stringify(window.__errs ?? [])'))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-700)')) } catch { /* ignore */ }
  process.exit(1)
}
