import { launch, waitFor, exitChild, log, root } from './lib.mjs'
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Stability: a document with a generated box, two holes (own size/position),
 * a fillet and a saved sketch must survive save → new document → reopen with
 * identical geometry and feature data.
 */
const port = Number(process.argv[2] ?? 9910)
const dir = join(root, '.tmp', 'save-reopen')
mkdirSync(dir, { recursive: true })
const file = join(dir, 'stability.symcad')
if (existsSync(file)) rmSync(file)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const exists = (selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (selector) => client.evaluate(`(() => {
  const hit = document.querySelector(${JSON.stringify(selector)})
  if (!hit) return false
  hit.click()
  return true
})()`)
const clickText = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)
const setField = (field, value) => client.evaluate(`(() => {
  const input = [...document.querySelectorAll('.solid-feature-layer input[data-field]')].find((node) => (node.getAttribute('data-field') || '') === ${JSON.stringify(field)})
  if (!input) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(value)})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)
const snapshot = () => client.evaluate(`(() => {
  const state = window.symcadDebugState?.() ?? []
  const meshes = state.map((mesh) => ({
    name: mesh.name,
    vertices: mesh.vertices,
    generator: mesh.generator?.kind ?? null,
    holes: (mesh.holeFeature?.holes ?? []).map((hole) => ({
      x: Math.round(hole.x * 100) / 100, z: Math.round(hole.z * 100) / 100,
      diameter: Math.round(hole.diameter * 100) / 100,
      shape: hole.holeShape ?? 'round', rotation: hole.holeRotation ?? 0, tilt: hole.tilt ?? 0,
      type: hole.holeType ?? 'simple',
    })),
    edge: mesh.edgeFeature ? { kind: mesh.edgeFeature.kind, build: mesh.edgeFeature.build, edges: mesh.edgeFeature.edges } : null,
  }))
  const sketches = (state.sketches ?? []).map((sketch) => ({ name: sketch.name, plane: sketch.plane, entities: sketch.entities.length }))
  return JSON.stringify({ meshes, sketches, issues: document.querySelector('.issue-panel')?.innerText ?? '' })
})()`)
const shot = async (name) => {
  await sleep(400)
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  const { writeFileSync } = await import('node:fs')
  writeFileSync(join(root, 'docs', 'screenshots', name), Buffer.from(image.data, 'base64'))
  log('shot', name)
}
const canvasClick = async (fx, fy) => {
  const rect = await client.evaluate(`(() => {
    const el = document.querySelector('.sketch-canvas svg')
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, w: r.width, h: r.height }
  })()`)
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(260)
  return true
}

try {
  const one = await launch(port, 'save-reopen')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(900)
  await client.evaluate(`(() => {
    const hit = [...document.querySelectorAll('.start-screen button, .start-screen [role=button], button')].find((b) => /Jauna detaļa/i.test(b.innerText || ''))
    if (hit) { hit.click(); return true }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    return false
  })()`)
  await waitFor(async () => !(await exists('.start-screen')), 'workspace', 30000)
  await sleep(2000)

  // 1. Generated box.
  if (!(await click('[data-command="primitiveBox"]'))) {
    await click('[data-tab="solid"]')
    await sleep(400)
    await click('[data-command="primitiveBox"]')
  }
  await waitFor(() => exists('.part-builder-modal'), 'part builder', 15000)
  await sleep(700)
  await client.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('.part-builder-modal button')]
    const hit = buttons.filter((b) => /izveidot detaļu|create part/i.test(b.innerText || '')).at(-1)
      ?? buttons.filter((b) => /izveidot|create/i.test(b.innerText || '')).at(-1)
    hit?.click()
    return Boolean(hit)
  })()`)
  await waitFor(async () => !(await exists('.part-builder-modal')), 'box created', 30000)
  await sleep(1600)

  // 2. Two holes with their own positions.
  await click('[data-command="hole"]')
  await waitFor(() => exists('.solid-feature-layer'), 'hole dialog', 15000)
  await sleep(700)
  const addHole = async (diameter, x, z) => {
    if (!(await click('[data-action="new-hole"]'))) throw new Error('no new-hole button')
    await sleep(400)
    if (!(await setField('offsetX', x))) throw new Error('no offset X field')
    if (!(await setField('offsetZ', z))) throw new Error('no offset Z field')
    await client.evaluate("(() => { document.querySelectorAll('.solid-feature-layer .solid-tabs button')[1]?.click(); return true })()")
    await sleep(300)
    if (!(await setField('size', diameter))) throw new Error('no diameter field on the shape tab')
    await client.evaluate("(() => { document.querySelectorAll('.solid-feature-layer .solid-tabs button')[0]?.click(); return true })()")
    await sleep(300)
  }
  await addHole(8, -20, -10)
  await addHole(12, 20, 10)
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'holes applied', 240000)
  await sleep(2200)

  // 3. Fillet every edge.
  await click('[data-tab="solid"]')
  await sleep(300)
  if (!(await click('[data-command="fillet"]'))) await clickText('^Noapaļot$')
  await waitFor(() => exists('.solid-feature-layer'), 'fillet dialog', 15000)
  await sleep(700)
  await client.evaluate(`(() => {
    const re = /visas malas|all edges|alle kanten|все кромки|усі грані|visus kraštus|kõik servad|барлық жиек/i
    const button = [...document.querySelectorAll('.solid-feature-edge-picks button')].find((entry) => re.test(entry.innerText || ''))
    button?.click()
    return Boolean(button)
  })()`)
  await sleep(500)
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'fillet applied', 240000)
  await sleep(2200)

  // 4. A saved sketch (circle) goes into the document too.
  await click('[data-tab="design"]')
  await sleep(400)
  await click('[data-command="circle"]')
  await waitFor(() => exists('.sketch-canvas'), 'sketch', 15000)
  await sleep(600)
  await canvasClick(0.5, 0.5)
  await canvasClick(0.62, 0.5)
  await sleep(500)
  await client.evaluate(`(() => {
    const close = [...document.querySelectorAll('button')].find((el) => /aizvērt skici|close sketch/i.test(el.getAttribute('title') || '') || /aizvērt skici|close sketch/i.test(el.innerText || ''))
    close?.click()
    return Boolean(close)
  })()`)
  await waitFor(async () => !(await exists('.sketch-canvas')), 'sketch closed', 15000)
  await sleep(900)

  const before = JSON.parse(await snapshot())
  log('before save', JSON.stringify(before))
  if (!before.meshes.length) throw new Error('no solid was built')
  const meshBefore = before.meshes[0]
  if ((meshBefore.holes ?? []).length !== 2) throw new Error(`expected two holes, saw ${meshBefore.holes?.length}`)
  if (!meshBefore.edge) throw new Error('the fillet was not stored on the mesh')
  if (before.sketches.length < 1) throw new Error('the sketch was not saved in the document')
  if (before.issues) throw new Error(`unexpected error panel: ${before.issues.slice(0, 140)}`)
  await shot('stability-1-before-save.png')

  // 5. Save through the same serialiser as Ctrl+S, then start a blank document.
  const saved = await client.evaluate(`window.symcadDebugSave(${JSON.stringify(file)})`)
  if (!saved || !existsSync(file)) throw new Error('the document was not written')
  const parsed = JSON.parse(readFileSync(file, 'utf8'))
  log('saved file', JSON.stringify({ version: parsed.version, meshes: parsed.meshes?.length, sketches: parsed.sketches?.length, appVersion: parsed.appVersion }))
  if (parsed.version !== 2) throw new Error(`saved format is ${parsed.version}, expected 2`)
  if ((parsed.meshes ?? []).length !== 1) throw new Error('the saved file has no solid')

  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', ctrlKey: true, bubbles: true, cancelable: true })); return true })()")
  await waitFor(async () => {
    const state = JSON.parse(await snapshot())
    return state.meshes.length === 0
  }, 'blank document', 20000)
  await sleep(800)
  const blank = JSON.parse(await snapshot())
  log('after new document', JSON.stringify(blank))
  if (blank.sketches.length !== 0) throw new Error(`a new document still carries ${blank.sketches.length} sketch(es)`)

  // 6. Reopen and compare the stored features.
  await client.send('Runtime.evaluate', { expression: `window.symcadDebugOpen(${JSON.stringify(file)})`, awaitPromise: false, returnByValue: false })
  await waitFor(async () => {
    const state = JSON.parse(await snapshot())
    return state.meshes.length > 0
  }, 'reopened', 30000)
  await sleep(2200)
  const after = JSON.parse(await snapshot())
  log('after reopen', JSON.stringify(after))

  const meshAfter = after.meshes[0]
  if (after.meshes.length !== before.meshes.length) throw new Error(`mesh count ${after.meshes.length} vs ${before.meshes.length}`)
  if (meshAfter.vertices !== meshBefore.vertices) throw new Error(`vertices ${meshAfter.vertices} vs ${meshBefore.vertices}`)
  if (JSON.stringify(meshAfter.holes) !== JSON.stringify(meshBefore.holes)) throw new Error('hole data changed across save/reopen')
  if (JSON.stringify(meshAfter.edge) !== JSON.stringify(meshBefore.edge)) throw new Error('edge feature changed across save/reopen')
  if (meshAfter.generator !== meshBefore.generator) throw new Error('generator link changed across save/reopen')
  if (after.sketches.length !== before.sketches.length) throw new Error('sketch count changed across save/reopen')
  if (after.issues) throw new Error(`an error appeared after reopening: ${after.issues.slice(0, 160)}`)
  await shot('stability-2-after-reopen.png')

  log('errs', await client.evaluate('JSON.stringify(window.__errs ?? [])'))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-800)')) } catch { /* ignore */ }
  try { await shot('stability-fail.png') } catch { /* ignore */ }
  process.exit(1)
}
