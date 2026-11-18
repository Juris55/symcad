import { launch, waitFor, exitChild, log, root } from './lib.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The user's case: a cylinder built from its own profile sketch (one Ø80
 * circle), then a SECOND sketch with 8 bolt-circle holes. Hole → "Add sketch
 * holes" must take the 8 small circles, not the Ø80 profile circle, and the
 * cut must be clean.
 */
const port = Number(process.argv[2] ?? 9820)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const exists = (selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (selector) => client.evaluate(`(() => {
  const hit = document.querySelector(${JSON.stringify(selector)})
  if (!hit) return false
  hit.click()
  return true
})()`)
const clickTitle = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button, [role=button]')].find((b) => re.test(b.getAttribute('title') || '') || re.test(b.getAttribute('aria-label') || ''))
  if (!hit) return false
  hit.click()
  return true
})()`)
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
  await sleep(280)
  return true
}
const shot = async (name) => {
  await sleep(500)
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(image.data, 'base64'))
  log('shot', name)
}
const state = () => client.evaluate(`(() => {
  const state = window.symcadDebugState?.() ?? []
  const meshes = Array.isArray(state) ? state : []
  const mesh = meshes[meshes.length - 1] ?? null
  return {
    names: meshes.map((entry) => entry.name),
    verts: mesh?.vertices ?? 0,
    sketchSource: mesh?.sketchSource ?? null,
    sketches: state.sketches ?? [],
    holes: (mesh?.holeFeature?.holes ?? []).map((hole) => ({
      x: Math.round(hole.x * 10) / 10, z: Math.round(hole.z * 10) / 10,
      d: Math.round(hole.diameter * 10) / 10, rot: hole.holeRotation ?? 0, tilt: hole.tilt ?? 0,
    })),
    toasts: [...document.querySelectorAll('.toast-message')].map((el) => el.innerText.trim()),
  }
})()`)

try {
  const one = await launch(port, 'sketch-eight-holes')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(900)
  // Create a document (the start screen may be the only thing open).
  await client.evaluate(`(() => {
    const hit = [...document.querySelectorAll('.start-screen button, .start-screen [role=button], button')].find((b) => /Jauna detaļa/i.test(b.innerText || ''))
    if (hit) { hit.click(); return true }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    return false
  })()`)
  await waitFor(async () => !(await exists('.start-screen')), 'workspace', 30000)
  await sleep(2500)

  // Sketch 1: the Ø80 profile circle, extruded into a cylinder.
  await click('[data-command="circle"]')
  await waitFor(async () => await exists('.sketch-canvas'), 'sketch 1', 15000)
  await sleep(600)
  await canvasClick(0.5, 0.5)
  await canvasClick(0.66, 0.5)
  await sleep(400)
  await client.evaluate("(() => { const actions=[...document.querySelectorAll('.sketch-head-actions .sketch-action')]; actions[1]?.click(); return actions.length })()")
  await waitFor(async () => await exists('.sketch-solid-panel'), 'solid panel', 15000)
  await sleep(400)
  await client.evaluate("(() => { const buttons=[...document.querySelectorAll('.sketch-solid-ops button')]; buttons[0]?.click(); return buttons.length })()")
  await sleep(400)
  await client.evaluate("document.querySelector('.sketch-solid-create')?.click()")
  await waitFor(async () => !(await exists('.sketch-canvas')), 'solid created', 30000)
  await sleep(1600)
  log('after extrude', JSON.stringify(await state()))

  // Sketch 2: 8 small circles in a bolt circle.
  if (!(await click('[data-command="circleCenter"]'))) await click('[data-command="circle"]')
  await waitFor(async () => await exists('.sketch-canvas'), 'sketch 2', 15000)
  await sleep(700)
  const bolt = { cx: 0.5, cy: 0.5, r: 0.16 }
  for (let index = 0; index < 8; index += 1) {
    const angle = (Math.PI * 2 * index) / 8
    const x = bolt.cx + Math.cos(angle) * bolt.r
    const y = bolt.cy + Math.sin(angle) * bolt.r
    await click('[data-command="circleCenter"]')
    await sleep(220)
    await canvasClick(x, y)
    await canvasClick(x + 0.014, y)
    await sleep(180)
  }
  await sleep(700)
  log('sketch 2 elements', await client.evaluate("(() => document.querySelector('.sketch-foot')?.innerText.match(/Elementi:\\s*\\d+/)?.[0] ?? '')()"))
  await shot('sketch-holes-0-sketch.png')
  await clickTitle('Aizvērt skici|Close sketch')
  await waitFor(async () => !(await exists('.sketch-canvas')), 'sketch 2 closed', 15000)
  await sleep(900)

  // Select the cylinder and open the Hole command.
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(500)
  await click('[data-tab="solid"]')
  await sleep(400)
  await click('[data-command="hole"]')
  await waitFor(async () => await exists('.solid-feature-layer'), 'hole dialog', 15000)
  await sleep(900)

  const seeded = await client.evaluate(`(() => {
    const rows = [...document.querySelectorAll('.solid-feature-hole-positions .solid-feature-edge-row')]
    const button = document.querySelector('[data-action="add-sketch-holes"]')
    return {
      rows: rows.length,
      labels: rows.map((row) => (row.innerText || '').replace(/\\s+/g, ' ').trim()).slice(0, 12),
      button: Boolean(button),
      disabled: button ? button.disabled : null,
      hint: (document.querySelector('.solid-feature-hole-positions')?.innerText ?? '').slice(0, 160),
    }
  })()`)
  log('after open', JSON.stringify(seeded))
  await shot('sketch-holes-1-open.png')

  if (seeded.button && !seeded.disabled) {
    await click('[data-action="add-sketch-holes"]')
    await sleep(800)
  }
  const afterAdd = await client.evaluate(`(() => {
    const rows = [...document.querySelectorAll('.solid-feature-hole-positions .solid-feature-edge-row')]
    return { rows: rows.length, labels: rows.map((row) => (row.innerText || '').replace(/\\s+/g, ' ').trim()).slice(0, 12) }
  })()`)
  log('after add', JSON.stringify(afterAdd))
  await shot('sketch-holes-2-added.png')

  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'applied', 240000)
  await sleep(2800)
  const after = await state()
  log('after apply', JSON.stringify(after))
  await shot('sketch-holes-3-applied.png')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-600)')) } catch { /* ignore */ }
  process.exit(1)
}
