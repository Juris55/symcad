import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * A sketch may only place holes on the part that owns it. Two parts are built:
 * part A from a sketch with two circles, part B as a plain box. Opening Hole on
 * B must show no sketch positions and must cut nothing; A must still get both.
 */
const port = Number(process.argv[2] ?? 9580)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
let child

const exists = (selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const count = (selector) => client.evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`)
const click = (selector) => client.evaluate(`(() => {
  const hit = document.querySelector(${JSON.stringify(selector)})
  if (!hit) return false
  hit.click()
  return true
})()`)
const meshes = async () => JSON.parse(await client.evaluate(`JSON.stringify((window.symcadDebugState?.() ?? []).map((mesh) => ({
  id: mesh.id, name: mesh.name, vertices: mesh.vertices, holes: mesh.holeFeature?.holes?.length ?? 0,
})))`))
const toast = () => client.evaluate(`(() => [...document.querySelectorAll('.toast-message')].map((el) => el.innerText.trim()).slice(-1)[0] ?? '')()`)
const shot = async (file) => {
  await sleep(400)
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, file), Buffer.from(image.data, 'base64'))
  log('shot', file)
}

const drawCanvas = async (fx, fy) => {
  const rect = await client.evaluate(`(() => {
    const el = document.querySelector('.sketch-canvas svg'); if (!el) return null
    const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }
  })()`)
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(220)
  return true
}

const createBox = async () => {
  if (!(await click('[data-command="primitiveBox"]'))) {
    await click('[data-tab="solid"]')
    await sleep(400)
    await click('[data-command="primitiveBox"]')
  }
  await waitFor(() => exists('.part-builder-modal'), 'part builder', 15000)
  await sleep(600)
  await client.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('.part-builder-modal .pb-footer button')]
    const hit = [...buttons].reverse().find((el) => !el.disabled)
    hit?.click(); return Boolean(hit)
  })()`)
  await waitFor(async () => !(await exists('.part-builder-modal')), 'box created', 30000)
  await sleep(1400)
}

const openHoleDialog = async () => {
  await click('[data-tab="solid"]')
  await sleep(300)
  if (!(await click('[data-command="hole"]'))) throw new Error('no hole command')
  await waitFor(() => exists('.solid-feature-layer'), 'hole dialog', 15000)
  await sleep(900)
}

const rows = () => count('.solid-feature-layer .solid-feature-edge-row')
const apply = async () => {
  if (!(await click('.solid-feature-layer .sf-btn.accent'))) throw new Error('no apply button')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'applied', 90000)
  await sleep(2200)
}

try {
  const one = await launch(port, 'sketch-hole-owner')
  client = one.client
  child = one.child
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(800)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await exists('.start-screen')), 'workspace', 30000)
  await sleep(900)

  // Part A: a sketch with two circles, then a solid built from that sketch.
  await click('[data-tab="design"]')
  await sleep(300)
  await click('[data-command="circle"]')
  await waitFor(() => exists('.sketch-canvas'), 'sketch canvas', 15000)
  await sleep(700)
  await drawCanvas(0.34, 0.46)
  await drawCanvas(0.4, 0.46)
  await sleep(400)
  await click('[data-command="circle"]')
  await sleep(300)
  await drawCanvas(0.58, 0.55)
  await drawCanvas(0.64, 0.55)
  await sleep(600)
  await client.evaluate(`(() => {
    const action = [...document.querySelectorAll('.sketch-head-actions button')]
      .find((el) => /cietviel|solid/i.test(el.innerText || ''))
    action?.click()
    return Boolean(action)
  })()`)
  await waitFor(() => exists('.sketch-solid-create'), 'solid panel', 10000)
  await sleep(400)
  await click('.sketch-solid-create')
  await waitFor(async () => !(await exists('.sketch-canvas')), 'part A created', 30000)
  await sleep(1500)

  // Part B: a plain box, unrelated to the sketch.
  await createBox()

  const built = await meshes()
  log('parts', JSON.stringify(built))
  if (built.length !== 2) throw new Error(`expected two parts, saw ${built.length}`)
  const [partA, partB] = built

  // B must not inherit the sketch of A.
  await click(`.tree-mesh[data-mesh-id="${partB.id}"] .tree-mesh-name`)
  await sleep(700)
  await openHoleDialog()
  const foreignRows = Number(await rows())
  const hint = await client.evaluate("(() => Boolean([...document.querySelectorAll('.solid-feature-layer small')].find((el) => /skic/i.test(el.innerText || ''))))()")
  await shot('0179-svesa-skice-caurumi-netiek-piemeroti.png')
  log('part B sketch rows', foreignRows, 'hint', hint)
  // B keeps its own geometry: nothing from the claimed sketch may be cut.
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.plain')?.click()")
  await sleep(600)

  // A part built from its sketch never drills its own profile: the Ø80 circle
  // of a cylinder is its outline, and cutting it turned the part into a ring.
  await click(`.tree-mesh[data-mesh-id="${partA.id}"] .tree-mesh-name`)
  await sleep(700)
  const beforeA = (await meshes()).find((mesh) => mesh.id === partA.id)
  await openHoleDialog()
  const profileRows = Number(await rows())
  log('part A profile rows', profileRows)
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.plain')?.click()")
  await sleep(600)
  const afterAOpen = (await meshes()).find((mesh) => mesh.id === partA.id)

  // A separate sketch drawn for the holes works: it is not any part's profile.
  await click('[data-tab="design"]')
  await sleep(300)
  await click('[data-command="circle"]')
  await waitFor(() => exists('.sketch-canvas'), 'hole sketch', 15000)
  await sleep(600)
  await drawCanvas(0.42, 0.44)
  await drawCanvas(0.46, 0.44)
  await sleep(300)
  await click('[data-command="circle"]')
  await sleep(250)
  await drawCanvas(0.6, 0.56)
  await drawCanvas(0.64, 0.56)
  await sleep(500)
  await client.evaluate(`(() => {
    const close = [...document.querySelectorAll('button')].find((el) => /aizvērt skici|close sketch/i.test(el.getAttribute('title') || '') || /aizvērt skici|close sketch/i.test(el.innerText || ''))
    close?.click(); return Boolean(close)
  })()`)
  await waitFor(async () => !(await exists('.sketch-canvas')), 'hole sketch closed', 15000)
  await sleep(800)

  await click(`.tree-mesh[data-mesh-id="${partB.id}"] .tree-mesh-name`)
  await sleep(700)
  await openHoleDialog()
  const ownRows = Number(await rows())
  log('part B hole-sketch rows', ownRows)
  await apply()
  const afterB = await meshes()
  const b = afterB.find((mesh) => mesh.id === partB.id)
  log('part B after apply', JSON.stringify(b), await toast())

  const ok = foreignRows === 0 && profileRows === 0
    && ownRows >= 1 && (b?.holes ?? 0) === ownRows
    && (afterAOpen?.vertices ?? 0) === (beforeA?.vertices ?? -1)
  log(ok ? 'PASS' : 'FAIL', JSON.stringify({
    foreignRows, profileRows, ownRows,
    holesB: b?.holes ?? 0, vertsA: [beforeA?.vertices, afterAOpen?.vertices],
  }))
  await exitChild(child, ok ? 0 : 1)
  process.exit(ok ? 0 : 1)
} catch (error) {
  log('FAIL', String(error))
  if (child) await exitChild(child, 1)
  process.exit(1)
}
