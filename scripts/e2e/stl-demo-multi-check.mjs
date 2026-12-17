import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

/**
 * Real-app check: take every demo design, move its parts apart so their STL
 * shells do not touch, open that copy in the app, export the whole scene as
 * STL and compare every part's printed bounding box with the original model.
 */
const port = Number(process.argv[2] ?? 9533)
const tag = `stl-demo-${Date.now()}`
const exportDir = join(root, '.tmp', 'e2e', `exports-${tag}`)
const fixtureDir = join(root, '.tmp', 'e2e', `fixtures-${tag}`)
mkdirSync(exportDir, { recursive: true })
mkdirSync(fixtureDir, { recursive: true })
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
  if (!hit) return false
  hit.click()
  return true
})()`)
const clickExact = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => re.test((b.getAttribute('aria-label') || b.getAttribute('title') || '').trim()))
  if (!hit || hit.disabled) return false
  hit.click()
  return true
})()`)

const decodeFloat32 = (base64) => {
  const bytes = Buffer.from(base64, 'base64')
  const copy = new Uint8Array(bytes)
  return new Float32Array(copy.buffer, 0, copy.byteLength / 4)
}
const decodeUint32 = (base64) => {
  const bytes = Buffer.from(base64, 'base64')
  const copy = new Uint8Array(bytes)
  return new Uint32Array(copy.buffer, 0, copy.byteLength / 4)
}

/** Printed XZ bounding box (mm) of one saved mesh before the scene is centred. */
function printedBounds(mesh) {
  const positions = decodeFloat32(mesh.geometry.position)
  const indices = mesh.geometry.index ? decodeUint32(mesh.geometry.index) : null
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
  const count = indices ? indices.length : positions.length / 3
  const seen = new Set()
  for (let i = 0; i < count; i += 1) {
    const vertex = indices ? indices[i] : i
    if (indices) {
      if (seen.has(vertex)) continue
      seen.add(vertex)
    }
    point.set(positions[vertex * 3], positions[vertex * 3 + 1], positions[vertex * 3 + 2]).applyMatrix4(matrix)
    // Print orientation: millimetres, then XZ lies on the plate (X, -Z, Y).
    const printed = [point.x * 25, -point.z * 25, point.y * 25]
    for (let axis = 0; axis < 3; axis += 1) {
      min[axis] = Math.min(min[axis], printed[axis])
      max[axis] = Math.max(max[axis], printed[axis])
    }
  }
  return { min, max }
}

function stlTriangles(bytes) {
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
  return triangles
}

try {
  const app = await launch(port, tag)
  client = app.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(600)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')

  const demos = readdirSync(join(root, 'demo')).filter((name) => name.endsWith('.symcad'))
  for (const demo of demos) {
    const doc = JSON.parse(readFileSync(join(root, 'demo', demo), 'utf8'))
    const meshes = doc.meshes ?? []
    if (meshes.length < 2) continue
    // 150 mm between the parts: wider than any single demo part.
    const spaced = {
      ...doc,
      name: `${doc.name} spaced`,
      partVisible: false,
      meshes: meshes.map((mesh, index) => ({
        ...mesh,
        position: [mesh.position[0] + index * 6, mesh.position[1], mesh.position[2]],
      })),
    }
    const fixturePath = join(fixtureDir, demo)
    writeFileSync(fixturePath, JSON.stringify(spaced))
    const expected = spaced.meshes.map((mesh) => ({ name: mesh.name, ...printedBounds(mesh) }))
    const expectedAll = {
      min: [0, 1, 2].map((axis) => Math.min(...expected.map((part) => part.min[axis]))),
      max: [0, 1, 2].map((axis) => Math.max(...expected.map((part) => part.max[axis]))),
    }

    await client.send('Runtime.evaluate', {
      expression: `window.symcadDebugOpen(${JSON.stringify(fixturePath.replace(/\\/g, '/'))})`,
      awaitPromise: false,
      returnByValue: false,
    })
    await waitFor(async () => {
      const state = await client.evaluate('window.symcadDebugState?.()')
      return Array.isArray(state) && state.length === meshes.length
    }, `${demo} opened`, 25000)
    await sleep(1200)

    const before = readdirSync(exportDir).filter((name) => name.toLowerCase().endsWith('.stl')).length
    await clickText('.workspace-tab', 'Tīkls')
    await sleep(300)
    const opened = await clickExact('^Eksportēt STL$')
    if (!opened) { record(`${demo}: eksporta poga`, false); continue }
    await waitFor(async () => client.evaluate("!!document.querySelector('.export-plane-modal')"), `${demo} plane dialog`, 6000)
    await client.evaluate("(() => { document.querySelector('[data-export-plane=\"xz\"]')?.click(); document.querySelector('[data-export-plane-go]')?.click(); return true })()")
    await waitFor(() => readdirSync(exportDir).filter((name) => name.toLowerCase().endsWith('.stl')).length > before, `${demo} file`, 30000).catch(() => null)
    const files = readdirSync(exportDir).filter((name) => name.toLowerCase().endsWith('.stl'))
      .map((name) => ({ name, time: statSync(join(exportDir, name)).mtimeMs }))
      .sort((a, b) => b.time - a.time)
    if (files.length <= before) { record(`${demo}: STL fails`, false); continue }
    const triangles = stlTriangles(readFileSync(join(exportDir, files[0].name)))

    // Find the global print shift from the whole-scene bounds.
    const actualAll = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }
    for (const tri of triangles) for (const p of tri) for (let axis = 0; axis < 3; axis += 1) {
      actualAll.min[axis] = Math.min(actualAll.min[axis], p[axis])
      actualAll.max[axis] = Math.max(actualAll.max[axis], p[axis])
    }
    const shift = [actualAll.min[0] - expectedAll.min[0], actualAll.min[1] - expectedAll.min[1], -expectedAll.min[2]]
    const allSize = actualAll.max.map((value, i) => value - actualAll.min[i])
    const wantAllSize = expectedAll.max.map((value, i) => value - expectedAll.min[i])
    record(
      `${demo}: visas ainas izmērs ${wantAllSize.map((v) => v.toFixed(2)).join('×')}`,
      allSize.every((value, i) => Math.abs(value - wantAllSize[i]) < 0.1) && Math.abs(actualAll.min[2]) < 0.05,
      { want: wantAllSize.map((v) => +v.toFixed(3)), got: allSize.map((v) => +v.toFixed(3)), minZ: +actualAll.min[2].toFixed(3) },
    )

    // Every triangle must belong to a part by its shifted X position.
    const partBounds = expected.map(() => ({ min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], triangles: 0 }))
    const ranges = expected.map((part) => [part.min[0] + shift[0] - 0.2, part.max[0] + shift[0] + 0.2])
    let unassigned = 0
    for (const tri of triangles) {
      const x = (tri[0][0] + tri[1][0] + tri[2][0]) / 3
      const index = ranges.findIndex(([min, max]) => x >= min && x <= max)
      if (index < 0) { unassigned += 1; continue }
      const box = partBounds[index]
      box.triangles += 1
      for (const p of tri) for (let axis = 0; axis < 3; axis += 1) {
        box.min[axis] = Math.min(box.min[axis], p[axis])
        box.max[axis] = Math.max(box.max[axis], p[axis])
      }
    }
    record(`${demo}: visi trijstūri pieder kādai daļai`, unassigned === 0, { unassigned, triangles: triangles.length })
    for (let index = 0; index < expected.length; index += 1) {
      const part = expected[index]
      const box = partBounds[index]
      const want = part.max.map((value, axis) => value - part.min[axis])
      const got = box.max.map((value, axis) => value - box.min[axis])
      const ok = box.triangles > 0 && got.every((value, axis) => Math.abs(value - want[axis]) < 0.1)
      record(`${demo}: ${part.name} ${want.map((v) => v.toFixed(2)).join('×')}`, ok, { want: want.map((v) => +v.toFixed(3)), got: got.map((v) => +v.toFixed(3)), triangles: box.triangles })
    }
  }
} catch (error) {
  log('ERROR', error && error.message ? error.message : String(error))
  record('Testa gaita', false, String(error))
} finally {
  try { if (client) await client.close() } catch { /* ignore */ }
  killApp(port)
  log('summary', JSON.stringify(results))
  process.exitCode = results.every((item) => item.ok) ? 0 : 1
}
