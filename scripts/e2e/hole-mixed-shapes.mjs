import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * One part, three different holes.
 *
 * The Hole command keeps an outline, a head relief and an angle per hole, so a
 * plate can carry a hexagonal countersink, a square counterbore and a plain
 * round bore in one go. Removing the feature must put the clean part back.
 */
const port = Number(process.argv[2] ?? 9508)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const shot = async (name) => {
  await sleep(600)
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(image.data, 'base64'))
  log('shot', name)
}
const state = () => client.evaluate('JSON.stringify(window.symcadDebugState?.() ?? [])')
const exists = (selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (selector) => client.evaluate(`(() => {
  const hit = document.querySelector(${JSON.stringify(selector)})
  if (!hit) return false
  hit.click()
  return true
})()`)
const clickText = (selector, text) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => (el.innerText || '').trim() === ${JSON.stringify(text)})
  if (!hit) return false
  hit.click()
  return true
})()`)
const clickStarts = (selector, prefix) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => (el.innerText || '').trim().startsWith(${JSON.stringify(prefix)}))
  if (!hit) return false
  hit.click()
  return true
})()`)
/** Dialog fields commit on change, not on Enter (Enter applies the feature). */
const typeField = (selector, value) => client.evaluate(`(() => {
  const input = document.querySelector(${JSON.stringify(selector)})
  if (!input) return false
  input.focus()
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)
const typeShapeSize = (index, value) => client.evaluate(`(() => {
  const input = [...document.querySelectorAll('.solid-hole-shape-sizes input')][${index}]
  if (!input) return false
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)

const openHoleDialog = async () => {
  await click('[data-tab="solid"]')
  await sleep(250)
  if (!(await click('[data-command="hole"]'))) throw new Error('no hole command')
  await waitFor(() => exists('.solid-feature-layer'), 'hole dialog', 15000)
  await sleep(500)
}

/** Position, outline, head and angle for the hole that is being edited. */
const describeHole = async ({ x, z, shape, width, height, rotation, head, headDiameter, headDepth }) => {
  await clickText('.solid-tabs button', 'Novietojums')
  await sleep(250)
  // "+ Jauns caurums" adds and selects the row this outline will belong to.
  if (!(await clickStarts('.solid-feature-layer button', '+ '))) throw new Error('no new-hole button')
  await sleep(400)
  if (!(await typeField('.solid-feature-layer [data-field="offsetX"]', x))) throw new Error('no offset X field')
  await sleep(200)
  if (!(await typeField('.solid-feature-layer [data-field="offsetZ"]', z))) throw new Error('no offset Z field')
  await sleep(250)
  await clickText('.solid-tabs button', 'Caurums')
  await sleep(300)
  if (!(await clickText('.solid-shape-segment button', shape))) throw new Error(`no ${shape} outline button`)
  await sleep(300)
  if (shape !== 'Apaļš') {
    if (!(await typeShapeSize(0, width))) throw new Error('no outline width field')
    await sleep(150)
    if (!(await typeShapeSize(1, height))) throw new Error('no outline height field')
    await sleep(150)
    if (!(await typeShapeSize(2, rotation))) throw new Error('no outline rotation field')
    await sleep(200)
  }
  if (!(await clickText('.solid-feature-layer button', head))) throw new Error(`no ${head} button`)
  await sleep(300)
  if (head !== 'Vienkāršs') {
    if (!(await typeField('.solid-feature-layer [data-field="headDiameter"]', headDiameter))) throw new Error('no head diameter field')
    await sleep(200)
    if (!(await typeField('.solid-feature-layer [data-field="headDepth"]', headDepth))) throw new Error('no head depth field')
    await sleep(250)
  }
}

try {
  const one = await launch(port, 'hole-mixed')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await exists('.start-screen')), 'workspace', 30000)
  await sleep(800)

  if (!(await click('[data-command="primitiveBox"]'))) {
    await click('[data-tab="solid"]')
    await sleep(500)
    await client.evaluate("(() => { const b = [...document.querySelectorAll('button')].find((el) => (el.innerText || '').trim() === 'Kaste'); b?.click(); return Boolean(b) })()")
  }
  await waitFor(() => exists('.part-builder-modal'), 'builder', 15000)
  await sleep(600)
  await client.evaluate("(() => { const b = [...document.querySelectorAll('button')].find((el) => (el.innerText || '').trim() === 'Izveidot detaļu'); b?.click(); return Boolean(b) })()")
  await waitFor(async () => !(await exists('.part-builder-modal')), 'box created', 20000)
  await sleep(1300)

  await openHoleDialog()
  await describeHole({ x: -25, z: 0, shape: 'Sešstūris', width: 16, height: 16, rotation: 30, head: 'Konusiegremdējums', headDiameter: 28, headDepth: 4 })

  // Second hole: a different outline, a different head, its own place.
  await describeHole({ x: 0, z: 0, shape: 'Kvadrāts', width: 16, height: 16, rotation: 0, head: 'Iegremdējums', headDiameter: 30, headDepth: 3 })

  // Third hole: a plain round bore in the same part.
  await describeHole({ x: 25, z: 0, shape: 'Apaļš', width: 12, height: 12, rotation: 0, head: 'Vienkāršs', headDiameter: 14, headDepth: 3 })

  const rows = await client.evaluate("(() => document.querySelectorAll('.solid-hole-row').length)()")
  log('rows before apply', rows)
  if (!(await click('.solid-feature-layer .sf-btn.accent'))) throw new Error('no apply button')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'holes applied', 90000)
  await sleep(2500)

  const [cut] = JSON.parse(await state())
  const holes = cut.holeFeature?.holes ?? []
  log('holes', JSON.stringify(holes.map((hole) => ({ shape: hole.holeShape, type: hole.holeType, width: hole.holeWidth, rotation: hole.holeRotation, head: hole.headDiameter }))))
  log('body', JSON.stringify({ vertices: cut.vertices, generator: cut.generator?.kind }))
  if (holes.length !== 3) throw new Error(`expected three holes, got ${holes.length}`)
  const shapeNames = holes.map((hole) => hole.holeShape).join(',')
  if (shapeNames !== 'hex,square,round') throw new Error(`holes do not keep their own outline: ${shapeNames}`)
  const headNames = holes.map((hole) => hole.holeType).join(',')
  if (headNames !== 'countersink,counterbore,simple') throw new Error(`holes do not keep their own head: ${headNames}`)
  const spun = holes.find((hole) => hole.holeShape === 'hex')
  if ((spun?.holeRotation ?? 0) !== 30) throw new Error(`the hex hole lost its angle: ${spun?.holeRotation}`)
  if (cut.generator?.kind !== 'box') log('note: the part is no longer a generated box')

  await click('[data-command="fitView"]')
  await sleep(1500)
  await shot('0176-tris-dazadas-caurumu-formas.png')

  // A different feature must still work on the drilled part.
  await click('[data-tab="solid"]')
  await sleep(250)
  if (!(await click('[data-command="fillet"]'))) throw new Error('no fillet command')
  await waitFor(() => exists('.solid-feature-layer'), 'fillet dialog', 15000)
  await sleep(900)
  if (!(await clickStarts('.solid-feature-layer button', 'Visas malas'))) throw new Error('no all-edges button')
  await sleep(600)
  if (!(await click('.solid-feature-layer .sf-btn.accent'))) throw new Error('no apply button in the fillet')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'fillet applied', 90000)
  await sleep(2500)
  const [rounded] = JSON.parse(await state())
  log('after fillet', JSON.stringify({ vertices: rounded.vertices, holes: rounded.holeFeature?.holes?.length ?? 0, generator: rounded.generator?.kind, edge: rounded.edgeFeature?.kind }))
  if ((rounded.holeFeature?.holes?.length ?? 0) !== 3) throw new Error('the fillet dropped the editable hole list')
  if (rounded.edgeFeature?.kind !== 'fillet') throw new Error('the fillet was not stored')
  await click('[data-command="fitView"]')
  await sleep(1500)
  await shot('0176-caurumi-un-noapalojums.png')

  // Reopening the command lists the same three holes, so the feature stays editable.
  await openHoleDialog()
  const reopenedRows = await client.evaluate("(() => document.querySelectorAll('.solid-hole-row').length)()")
  log('rows on reopen', reopenedRows)
  if (reopenedRows !== 3) throw new Error(`reopened dialog lists ${reopenedRows} holes`)

  // Removing the feature puts the un-drilled part back.
  if (!(await clickText('.solid-feature-foot button', 'Noņemt operāciju'))) throw new Error('no remove-feature button')
  await waitFor(async () => JSON.parse(await state())[0]?.holeFeature === null, 'feature removed', 20000)
  await sleep(1500)
  const [clean] = JSON.parse(await state())
  const cleanHoles = (await vertsOf(clean))
  log('after removal', JSON.stringify({ vertices: clean.vertices, generator: clean.generator?.kind, holes: clean.holeFeature }))
  if (cleanHoles <= 0) throw new Error('the part lost its geometry')
  if (clean.holeFeature) throw new Error('the hole feature is still stored')

  await click('[data-command="fitView"]')
  await sleep(1500)
  await shot('0176-caurumi-nonemti.png')
  log('PASS')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-600)')) } catch { /* ignore */ }
  try { await shot('0176-caurumi-fail.png') } catch { /* ignore */ }
  process.exit(1)
}

async function vertsOf(entry) {
  return entry?.vertices ?? 0
}
