import { mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { launch, waitFor, killApp, log, root } from './lib.mjs'

/**
 * Real-app check of STL export with several generated parts in one scene:
 * build three boxes of different size, move/scale/rotate them apart, export
 * STL for every print plane and compare each part's size and spacing with the
 * model in the app.
 */
const port = Number(process.argv[2] ?? 9531)
const tag = `stl-multi-${Date.now()}`
const exportDir = join(root, '.tmp', 'e2e', `exports-${tag}`)
mkdirSync(exportDir, { recursive: true })
process.env.SYMCAD_TEST_EXPORT_DIR = exportDir
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const results = []
const record = (name, ok, detail) => {
  results.push({ name, ok })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail ?? null).slice(0, 500)}`)
}

let client
const clickText = (selector, text) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll(${JSON.stringify(selector)})].find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(text).toLowerCase()}))
  if (!hit) return { ok: false, seen: [...document.querySelectorAll(${JSON.stringify(selector)})].map((b) => (b.innerText || '').trim()).filter(Boolean).slice(0, 25) }
  hit.click()
  return { ok: true, label: (hit.innerText || '').trim() }
})()`)
const clickExact = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => re.test((b.getAttribute('aria-label') || b.getAttribute('title') || '').trim()))
  if (!hit) return { ok: false, seen: [...document.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') || b.getAttribute('title')).filter(Boolean).slice(0, 40) }
  if (hit.disabled) return { ok: false, disabled: true }
  hit.click()
  return { ok: true, label: hit.getAttribute('aria-label') || hit.getAttribute('title') }
})()`)
const meshCount = async () => Number(await client.evaluate("(() => document.querySelector('.su-commandbar-note')?.innerText ?? '0')()")) || 0
const createPart = () => client.evaluate("(() => { const b=[...document.querySelectorAll('.pb-footer button')].pop(); b?.click(); return Boolean(b) })()")

/** Set a dialog field by its first input whose data-param or label matches. */
const setBoxField = (match, value) => client.evaluate(`(() => {
  const fields = [...document.querySelectorAll('.part-builder-modal .pb-field')]
  const field = fields.find((entry) => {
    const input = entry.querySelector('input')
    const label = entry.innerText.split('\\n')[0] || ''
    const param = input?.getAttribute('data-param') || ''
    return /${match}/i.test(param) || /${match}/i.test(label)
  })
  const input = field?.querySelector('input')
  if (!input) return { ok: false, seen: fields.map((entry) => entry.innerText.split('\\n')[0]) }
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  input.focus()
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  input.blur()
  return { ok: true, value: input.value, label: field.innerText.split('\\n')[0] }
})()`)

const setProperty = (property, value) => client.evaluate(`(() => {
  const input = document.querySelector('[data-property="${property}"] input')
  if (!input) return { ok: false, seen: [...document.querySelectorAll('[data-property]')].map((row) => row.getAttribute('data-property')) }
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  input.focus()
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  input.blur()
  return { ok: true, value: input.value }
})()`)

async function makeBox(size) {
  const before = await meshCount()
  await clickText('.workspace-tab', 'Cietvielas')
  await sleep(300)
  const opened = await clickExact('^(Kaste|Box)$')
  if (!opened.ok) throw new Error(`box dialog button not found: ${JSON.stringify(opened)}`)
  await waitFor(async () => client.evaluate("!!document.querySelector('.part-builder-modal')"), 'box builder')
  await sleep(300)
  const labels = size.map((_, index) => ['width|platums', 'height|augstums', 'depth|dziļums'][index])
  for (let index = 0; index < 3; index += 1) {
    const set = await setBoxField(labels[index], size[index])
    if (!set.ok) throw new Error(`field ${labels[index]} not found: ${JSON.stringify(set)}`)
    await sleep(180)
  }
  await sleep(250)
  await createPart()
  await waitFor(async () => (await meshCount()) > before, `box ${size.join('x')}`)
  await sleep(600)
}

/** Connected components of a binary STL, in print coordinates (mm). */
function components(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const count = view.getUint32(80, true)
  const triangles = []
  let offset = 84
  for (let t = 0; t < count; t += 1) {
    offset += 12
    const tri = []
    for (let v = 0; v < 3; v += 1) {
      tri.push([view.getFloat32(offset, true), view.getFloat32(offset + 4, true), view.getFloat32(offset + 8, true)])
      offset += 12
    }
    triangles.push(tri)
    offset += 2
  }
  const keyOf = (p) => p.map((value) => Math.round(value * 1000)).join(',')
  const parent = new Map()
  const find = (a) => {
    while (parent.get(a) !== a) { parent.set(a, parent.get(parent.get(a))); a = parent.get(a) }
    return a
  }
  const union = (a, b) => {
    const ra = find(a); const rb = find(b)
    if (ra !== rb) parent.set(ra, rb)
  }
  for (const tri of triangles) {
    const keys = tri.map(keyOf)
    for (const key of keys) if (!parent.has(key)) parent.set(key, key)
    union(keys[0], keys[1]); union(keys[1], keys[2])
  }
  const groups = new Map()
  for (const tri of triangles) {
    const root = find(keyOf(tri[0]))
    let group = groups.get(root)
    if (!group) {
      group = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], triangles: 0 }
      groups.set(root, group)
    }
    group.triangles += 1
    for (const p of tri) {
      for (let axis = 0; axis < 3; axis += 1) {
        group.min[axis] = Math.min(group.min[axis], p[axis])
        group.max[axis] = Math.max(group.max[axis], p[axis])
      }
    }
  }
  return [...groups.values()].map((g) => ({
    size: g.max.map((value, i) => +(value - g.min[i]).toFixed(3)),
    center: g.max.map((value, i) => +((value + g.min[i]) / 2).toFixed(3)),
    min: g.min.map((value) => +value.toFixed(3)),
    max: g.max.map((value) => +value.toFixed(3)),
    triangles: g.triangles,
  }))
}

try {
  const app = await launch(port, tag)
  client = app.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(600)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')

  // Three boxes: 80 x 20 x 40, 20 x 10 x 30 and 4 x 4 x 4 mm.
  await makeBox([80, 20, 40])
  await makeBox([20, 10, 30])
  await makeBox([4, 4, 4])
  record('Trīs kastes izveidotas', (await meshCount()) === 3, { meshes: await meshCount() })

  // Select row by row: move the second box +100 mm, scale x2 and rotate 90°;
  // move the tiny box -100 mm so the three parts do not touch.
  const selectRow = (index) => client.evaluate(`(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[${index}]?.click(); return rows.length })()`)
  await selectRow(1)
  await sleep(400)
  const moved = await setProperty('position-x', 100)
  const scaled = await setProperty('scale', 2)
  const rotated = await setProperty('rotation-y', 90)
  record('Otrā daļa pārvietota +100 mm, dubultota un pagriezta 90°', moved.ok && scaled.ok && rotated.ok, { moved, scaled, rotated })
  await sleep(300)
  await selectRow(2)
  await sleep(400)
  const movedTiny = await setProperty('position-x', -100)
  record('Mazā daļa pārvietota -100 mm pa X', movedTiny.ok, movedTiny)
  await sleep(500)

  const state = await client.evaluate('window.symcadDebugState?.()')
  const originals = (state ?? []).map((mesh) => {
    if (!mesh.size || !mesh.min) return null
    const matrix = new Matrix4().compose(
      new Vector3(...mesh.position),
      new Quaternion().setFromEuler(new Euler(
        (mesh.rotation[0] * Math.PI) / 180,
        (mesh.rotation[1] * Math.PI) / 180,
        (mesh.rotation[2] * Math.PI) / 180,
      )),
      new Vector3(...mesh.scale),
    )
    const min = [Infinity, Infinity, Infinity]
    const max = [-Infinity, -Infinity, -Infinity]
    const point = new Vector3()
    for (const x of [mesh.min[0], mesh.min[0] + mesh.size[0]]) {
      for (const y of [mesh.min[1], mesh.min[1] + mesh.size[1]]) {
        for (const z of [mesh.min[2], mesh.min[2] + mesh.size[2]]) {
          point.set(x, y, z).applyMatrix4(matrix)
          const values = [point.x, point.y, point.z]
          for (const axis of [0, 1, 2]) {
            min[axis] = Math.min(min[axis], values[axis])
            max[axis] = Math.max(max[axis], values[axis])
          }
        }
      }
    }
    return {
      name: mesh.name,
      sizeMm: max.map((value, i) => +((value - min[i]) * 25).toFixed(3)),
      centerMm: max.map((value, i) => +(((value + min[i]) / 2) * 25).toFixed(3)),
    }
  }).filter(Boolean)
  log('originals', JSON.stringify(originals))

  // Scene axes to printer axes: XZ turns scene Y into printer Z, XY keeps
  // them, YZ turns scene X into printer Z.
  const expectPrint = (size) => ({ xz: [size[0], size[2], size[1]], xy: [size[0], size[1], size[2]], yz: [size[2], size[1], size[0]] })
  const axisForPlane = { xz: 0, xy: 0, yz: 2 }
  const waitNewFile = async (countBefore, label) => {
    await waitFor(() => readdirSync(exportDir).filter((name) => name.toLowerCase().endsWith('.stl')).length > countBefore, label, 20000)
    const files = readdirSync(exportDir).filter((name) => name.toLowerCase().endsWith('.stl'))
      .map((name) => ({ name, time: statSync(join(exportDir, name)).mtimeMs }))
      .sort((a, b) => b.time - a.time)
    return join(exportDir, files[0].name)
  }
  for (const plane of ['xz', 'xy', 'yz']) {
    await clickText('.workspace-tab', 'Tīkls')
    await sleep(300)
    const before = readdirSync(exportDir).filter((name) => name.toLowerCase().endsWith('.stl')).length
    const opened = await clickExact('^Eksportēt STL$')
    if (!opened.ok) { record(`Plakne ${plane}: eksporta poga`, false, opened); continue }
    await waitFor(async () => client.evaluate("!!document.querySelector('.export-plane-modal')"), `plane dialog ${plane}`, 6000)
    await client.evaluate(`(() => { document.querySelector('[data-export-plane="${plane}"]')?.click(); return true })()`)
    await client.evaluate("(() => { document.querySelector('[data-export-plane-go]')?.click(); return true })()")
    const file = await waitNewFile(before, `STL fails ${plane}`).catch(() => null)
    if (!file) { record(`Plakne ${plane}: fails ierakstīts`, false, { exportDir }); continue }
    const parts = components(readFileSync(file))
    record(`Plakne ${plane}: STL satur 3 atsevišķas daļas`, parts.length === 3, parts.map((p) => ({ size: p.size, triangles: p.triangles })))
    if (parts.length !== 3) continue
    for (const original of originals) {
      const want = expectPrint(original.sizeMm)[plane]
      const match = parts.find((p) => p.size.every((value, i) => Math.abs(value - want[i]) < 0.1))
      record(`Plakne ${plane}: ${original.name} izmērs ${want.join('×')}`, Boolean(match), { want, got: parts.map((p) => p.size) })
    }
    const axis = axisForPlane[plane]
    const centres = parts.map((p) => p.center[axis]).sort((a, b) => a - b)
    const gaps = [centres[1] - centres[0], centres[2] - centres[1]]
    record(`Plakne ${plane}: daļu centri 100 mm attālumā`, gaps.every((gap) => Math.abs(gap - 100) < 0.1), { gaps, centres })
    const minZ = Math.min(...parts.map((p) => p.min[2]))
    record(`Plakne ${plane}: apakša uz galda (min Z = 0)`, Math.abs(minZ) < 0.05, { minZ })
  }
} catch (error) {
  log('ERROR', error && error.message ? error.message : String(error))
  record('Testa gaita', false, String(error))
} finally {
  try { if (client) client.close() } catch { /* ignore */ }
  killApp(port)
  log('summary', JSON.stringify(results))
  process.exitCode = results.every((item) => item.ok) ? 0 : 1
}
