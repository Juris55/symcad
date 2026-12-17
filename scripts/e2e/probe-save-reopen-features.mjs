import { launch, waitFor, exitChild, log, root } from './lib.mjs'
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Save → new → reopen for threads, draft and shell (the workflows the first
 * round-trip test did not cover). Three boxes in one document:
 *   1. two holes, both threaded
 *   2. draft 15°
 *   3. shell (Dobu)
 * Every feature and vertex count has to survive the round-trip.
 */
const port = Number(process.argv[2] ?? 9970)
const dir = join(root, '.tmp', 'save-reopen-features')
mkdirSync(dir, { recursive: true })
const file = join(dir, 'features.symcad')
if (existsSync(file)) rmSync(file)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const h = document.querySelector(${JSON.stringify(s)}); h?.click(); return Boolean(h) })()`)
const setField = (field, value) => client.evaluate(`(() => {
  const input = [...document.querySelectorAll('.solid-feature-layer input[data-field]')].find((node) => (node.getAttribute('data-field') || '') === ${JSON.stringify(field)})
  if (!input) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(value)})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)
const tab = (index) => client.evaluate(`(() => { document.querySelectorAll('.solid-feature-layer .solid-tabs button')[${index}]?.click(); return true })()`)
const selectLastMesh = () => client.evaluate(`(() => {
  const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]
  rows[rows.length - 1]?.click()
  return rows.length
})()`)
const snapshot = () => client.evaluate(`(() => {
  const state = window.symcadDebugState?.() ?? []
  return JSON.stringify({
    meshes: state.map((mesh) => ({
      name: mesh.name,
      vertices: mesh.vertices,
      generator: mesh.generator?.kind ?? null,
      solid: mesh.solidFeature ?? null,
      thread: mesh.threadFeature ? { threaded: mesh.threadFeature.threaded, surfaces: mesh.threadFeature.surfaces, pitch: mesh.threadFeature.pitch } : null,
      edge: mesh.edgeFeature ? { kind: mesh.edgeFeature.kind, build: mesh.edgeFeature.build, edges: mesh.edgeFeature.edges } : null,
      holes: (mesh.holeFeature?.holes ?? []).map((hole) => ({
        x: Math.round(hole.x * 100) / 100, z: Math.round(hole.z * 100) / 100,
        d: Math.round(hole.diameter * 100) / 100,
        threaded: Boolean(hole.threaded), shape: hole.holeShape ?? 'round', tilt: hole.tilt ?? 0,
      })),
    })),
    sketches: (state.sketches ?? []).length,
    issues: document.querySelector('.issue-panel')?.innerText ?? '',
  })
})()`)
const createBox = async () => {
  if (!(await click('[data-command="primitiveBox"]'))) {
    await click('[data-tab="solid"]')
    await sleep(400)
    if (!(await click('[data-command="primitiveBox"]'))) throw new Error('no box command')
  }
  await waitFor(() => exists('.part-builder-modal'), 'builder', 15000)
  await sleep(600)
  await client.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('.part-builder-modal button')]
    const hit = buttons.filter((b) => /izveidot detaļu|create part/i.test(b.innerText || '')).at(-1) ?? buttons.at(-1)
    hit?.click(); return true
  })()`)
  await waitFor(async () => !(await exists('.part-builder-modal')), 'box', 30000)
  await sleep(1400)
  await selectLastMesh()
  await sleep(400)
}

try {
  const one = await launch(port, 'save-reopen-features')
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

  // 1. Box + two holes, both threaded.
  await createBox()
  await click('[data-command="hole"]')
  await waitFor(() => exists('.solid-feature-layer'), 'hole dialog', 15000)
  await sleep(700)
  for (const x of [-20, 20]) {
    if (!(await click('[data-action="new-hole"]'))) throw new Error('no new-hole button')
    await sleep(350)
    await setField('offsetX', x)
    await setField('offsetZ', 0)
    await sleep(250)
  }
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'holes applied', 240000)
  await sleep(2200)

  await selectLastMesh()
  await sleep(300)
  await click('[data-command="thread"]')
  await waitFor(() => exists('.solid-feature-layer'), 'thread dialog', 15000)
  await sleep(900)
  const marked = await client.evaluate(`(() => {
    const rows = [...document.querySelectorAll('[data-thread-row]')]
    // A plain part opens with every round surface already marked; only click
    // the rows that are still off so we do not toggle the thread back off.
    for (const row of rows.slice(0, 2)) {
      const button = row.querySelector('.solid-hole-main')
      if (button && button.getAttribute('aria-pressed') !== 'true') button.click()
    }
    return rows.length
  })()`)
  log('thread rows', marked)
  await sleep(600)
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'threads applied', 240000)
  await sleep(2500)

  // 2. Box + draft.
  await createBox()
  await click('[data-command="draft"]')
  await waitFor(() => exists('.solid-feature-layer'), 'draft dialog', 15000)
  await sleep(700)
  await tab(1)
  await sleep(300)
  await setField('angle', 15)
  await sleep(300)
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'draft applied', 240000)
  await sleep(2200)

  // 3. Box + shell.
  await createBox()
  await click('[data-command="shell"]')
  await waitFor(() => exists('.solid-feature-layer'), 'shell dialog', 15000)
  await sleep(700)
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'shell applied', 240000)
  await sleep(2500)

  const before = JSON.parse(await snapshot())
  log('before save', JSON.stringify(before))
  if (before.meshes.length !== 3) throw new Error(`expected three bodies, saw ${before.meshes.length}`)
  if (before.meshes[0].thread?.threaded !== 2) throw new Error(`the first body has ${before.meshes[0].thread?.threaded ?? 0} threaded surfaces instead of 2`)
  if (before.meshes[1].solid !== 'draft') throw new Error(`second body solid feature is ${before.meshes[1].solid}`)
  if (before.meshes[2].solid !== 'shell') throw new Error(`third body solid feature is ${before.meshes[2].solid}`)
  if (before.issues) throw new Error(`error panel before save: ${before.issues.slice(0, 140)}`)

  const saved = await client.evaluate(`window.symcadDebugSave(${JSON.stringify(file)})`)
  if (!saved || !existsSync(file)) throw new Error('the document was not written')
  const parsed = JSON.parse(readFileSync(file, 'utf8'))
  const threadedInFile = (parsed.meshes ?? []).reduce((sum, mesh) => sum + (mesh.threadFeature?.surfaces?.filter((surface) => surface.threaded)?.length ?? 0), 0)
  log('saved file', JSON.stringify({ version: parsed.version, meshes: parsed.meshes?.length, threaded: threadedInFile }))
  if ((parsed.meshes ?? []).length !== 3) throw new Error('the file does not contain three bodies')
  if (threadedInFile !== 2) throw new Error(`the file stores ${threadedInFile} threaded holes`)

  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', ctrlKey: true, bubbles: true, cancelable: true })); return true })()")
  await waitFor(async () => (JSON.parse(await snapshot())).meshes.length === 0, 'blank document', 20000)
  await sleep(700)

  await client.send('Runtime.evaluate', { expression: `window.symcadDebugOpen(${JSON.stringify(file)})`, awaitPromise: false, returnByValue: false })
  await waitFor(async () => (JSON.parse(await snapshot())).meshes.length > 0, 'reopened', 30000)
  await sleep(2500)
  const after = JSON.parse(await snapshot())
  log('after reopen', JSON.stringify(after))
  if (after.issues) throw new Error(`error panel after reopen: ${after.issues.slice(0, 160)}`)
  if (after.meshes.length !== before.meshes.length) throw new Error('body count changed across save/reopen')
  for (let index = 0; index < before.meshes.length; index += 1) {
    const a = before.meshes[index]
    const b = after.meshes[index]
    if (a.vertices !== b.vertices) throw new Error(`body ${index} vertices ${b.vertices} vs ${a.vertices}`)
    if (JSON.stringify(a.holes) !== JSON.stringify(b.holes)) throw new Error(`body ${index} hole data changed`)
    if (JSON.stringify(a.thread) !== JSON.stringify(b.thread)) throw new Error(`body ${index} thread data changed`)
    if (a.solid !== b.solid) throw new Error(`body ${index} solid feature ${b.solid} vs ${a.solid}`)
    if (JSON.stringify(a.edge) !== JSON.stringify(b.edge)) throw new Error(`body ${index} edge feature changed`)
  }

  log('PASS', JSON.stringify({ bodies: after.meshes.length, threaded: after.meshes[0].thread?.threaded ?? 0, verts: after.meshes.map((mesh) => mesh.vertices) }))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-700)')) } catch { /* ignore */ }
  process.exit(1)
}
