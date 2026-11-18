import { launch, waitFor, exitChild, log, root } from './lib.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Mouse path through the new hole-shape flow: with no row selected the shape,
 * sizes and angle describe the NEXT hole, so the order is
 *   pick shape + angle -> "+ Jauns caurums" (adds and selects the row)
 *   -> head style (row only) -> Nobīde X / Nobīde Z (live-sync into the row)
 *   -> Apply.
 * Verifies: reopening never auto-selects a row (no silent rewrite of hole 0),
 * every hole keeps its own shape/angle/head, and duplicate/coincident bores
 * no longer fail the CSG.
 */
const port = Number(process.argv[2] ?? 9644)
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
const setTab = (index) => client.evaluate(`(() => { document.querySelectorAll('.solid-tabs button')[${index}]?.click(); return true })()`)
const holesState = () => client.evaluate(`(() => {
  const mesh = window.symcadDebugState?.()?.[0] ?? null
  return {
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    holes: (mesh?.holeFeature?.holes ?? []).map((hole) => ({
      x: Math.round((hole.x ?? 0) * 10) / 10, z: Math.round((hole.z ?? 0) * 10) / 10,
      d: Math.round((hole.diameter ?? 0) * 10) / 10,
      shape: hole.holeShape ?? 'round',
      w: hole.holeWidth, h: hole.holeHeight, rot: hole.holeRotation ?? 0,
      type: hole.holeType ?? 'simple',
    })),
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
  }
})()`)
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
const selectedRow = () => client.evaluate(`(() => {
  const rows = [...document.querySelectorAll('.solid-hole-row')]
  return { rows: rows.length, selected: rows.findIndex((row) => row.classList.contains('on')) }
})()`)
const openDialog = async () => {
  await clickCommand('^Cietvielas$')
  await sleep(300)
  await clickCommand('^Caurums$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'hole dialog', 15000)
  await sleep(600)
}

try {
  const one = await launch(port, 'hole-shapes-apply')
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

  // Five holes, each with its own outline, angle and head style.
  const passes = [
    { shape: 'Sešstūris', key: 'hex', w: '12', h: '10', rot: '30', x: '-24', z: '0', type: 'Vienkāršs', typeKey: 'simple' },
    { shape: 'Kvadrāts', key: 'square', w: '10', h: '10', rot: '45', x: '24', z: '0', type: 'Vienkāršs', typeKey: 'simple' },
    { shape: 'Garencaurums', key: 'slot', w: '16', h: '6', rot: '90', x: '0', z: '-18', type: 'Iegremdējums', typeKey: 'counterbore' },
    { shape: 'Ovāls', key: 'oval', w: '14', h: '8', rot: '-30', x: '-12', z: '18', type: 'Konusiegremdējums', typeKey: 'countersink' },
    { shape: 'Apaļš', key: 'round', rot: '15', x: '12', z: '18', type: 'Vienkāršs', typeKey: 'simple' },
  ]
  const expected = []
  for (const pass of passes) {
    await openDialog()
    const sel = await selectedRow()
    log('reopen selection', JSON.stringify(sel))
    if (sel.selected !== -1) throw new Error(`a row is auto-selected on open (index ${sel.selected})`)
    await setTab(1)
    await sleep(300)
    log('shape', pass.shape, await clickButton(pass.shape))
    await sleep(250)
    if (pass.w) log(' width', await setField('Platums|Width', pass.w))
    if (pass.h) log(' height', await setField('Augstums|Height', pass.h))
    log(' rotation', await setField('Pagrieziens|Rotation', pass.rot))
    await sleep(250)
    // Add the row: it is created at the centre and selected; positions come after.
    await setTab(0)
    await sleep(250)
    log(' new hole', await clickButton('Jauns caurums'))
    await sleep(400)
    const added = await selectedRow()
    if (added.selected === -1) throw new Error(`${pass.shape}: the new row is not selected`)
    if (pass.type) {
      await setTab(1)
      await sleep(250)
      log(' head', await clickButton(pass.type))
      await sleep(250)
      await setTab(0)
      await sleep(250)
    }
    // With the row selected the offsets live-sync into it.
    log(' offset X', await setField('Nobīde X', pass.x))
    log(' offset Z', await setField('Nobīde Z', pass.z))
    await sleep(300)
    const expectedEntry = {
      x: Number(pass.x), z: Number(pass.z), shape: pass.key, rot: Number(pass.rot), type: pass.typeKey,
    }
    expected.push(expectedEntry)
    await shot(`24${4 + expected.length}-forma-${expected.length}.png`)
    await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), `apply ${pass.shape}`, 180000)
    await sleep(2200)
    const after = await holesState()
    log(pass.shape, 'after', JSON.stringify(after))
    if (after.toasts.some((toast) => /neizdev/i.test(toast))) throw new Error(`${pass.shape}: apply failed`)
    if (after.holes.length !== expected.length) throw new Error(`${pass.shape}: ${after.holes.length} holes stored, expected ${expected.length}`)
    // Every earlier hole keeps its own outline, angle and head.
    for (const want of expected) {
      const got = after.holes.find((hole) => hole.shape === want.shape && hole.rot === want.rot && hole.type === want.type && hole.x === want.x && hole.z === want.z)
      if (!got) throw new Error(`${pass.shape}: missing ${JSON.stringify(want)} in ${JSON.stringify(after.holes)}`)
    }
  }

  // Duplicate coincident bores: repeat the hexagon exactly; the geometry layer
  // collapses identical cutters so the apply still succeeds.
  await openDialog()
  await setTab(1)
  await sleep(250)
  log('dup shape', await clickButton('Sešstūris'))
  await sleep(200)
  log('dup width', await setField('Platums|Width', '12'))
  log('dup height', await setField('Augstums|Height', '10'))
  log('dup rotation', await setField('Pagrieziens|Rotation', '30'))
  await setTab(0)
  await sleep(250)
  log('dup new hole', await clickButton('Jauns caurums'))
  await sleep(350)
  log('dup offset X', await setField('Nobīde X', '-24'))
  log('dup offset Z', await setField('Nobīde Z', '0'))
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'apply duplicate', 180000)
  await sleep(2200)
  const dup = await holesState()
  log('DUPLICATE after', JSON.stringify(dup))
  if (dup.toasts.some((toast) => /neizdev/i.test(toast))) throw new Error('duplicate bore still fails the apply')

  const final = await holesState()
  log('FINAL', JSON.stringify(final))
  log('errs', await client.evaluate('JSON.stringify(window.__errs ?? [])'))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-700)')) } catch { /* ignore */ }
  process.exit(1)
}
