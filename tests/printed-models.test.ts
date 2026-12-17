import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import { BoxGeometry, BufferGeometry, Mesh, Raycaster, Vector3 } from 'three'
import { buildPrintedBox, printedBoxSpec } from '../src/renderer/features/geometry/printedEnclosure'
import { buildPrintedCap } from '../src/renderer/features/geometry/printedCap'
import { exportStlBase64, geometryToSaved, savedToMesh } from '../src/renderer/features/mesh/meshIo'
import { repairForExport } from '../src/renderer/features/mesh/repair'
import type { SavedMesh } from '../src/renderer/features/geometry/model'

type MeshAudit = {
  triangles: number
  boundary: number
  nonManifold: number
  inconsistent: number
  degenerate: number
  components: number
  size: [number, number, number]
}

/** Exact welded-topology audit of an indexed or non-indexed triangle soup. */
function auditMesh(positions: ArrayLike<number>): MeshAudit {
  const ids = new Map<string, number>()
  const coords: number[] = []
  const triangles: Array<[number, number, number]> = []
  const key = (x: number, y: number, z: number) => `${Math.round(x * 100000)},${Math.round(y * 100000)},${Math.round(z * 100000)}`
  for (let t = 0; t + 2 < positions.length / 3; t += 3) {
    const vertex: number[] = []
    for (let v = 0; v < 3; v++) {
      const i = (t + v) * 3
      const x = positions[i], y = positions[i + 1], z = positions[i + 2]
      const k = key(x, y, z)
      let id = ids.get(k)
      if (id === undefined) { id = coords.length / 3; ids.set(k, id); coords.push(x, y, z) }
      vertex.push(id)
    }
    if (vertex[0] !== vertex[1] && vertex[1] !== vertex[2] && vertex[0] !== vertex[2]) triangles.push(vertex as [number, number, number])
  }
  const edges = new Map<string, { count: number; forward: number; back: number }>()
  let degenerate = 0
  for (const [a, b, c] of triangles) {
    const ax = coords[a * 3], ay = coords[a * 3 + 1], az = coords[a * 3 + 2]
    const bx = coords[b * 3], by = coords[b * 3 + 1], bz = coords[b * 3 + 2]
    const cx = coords[c * 3], cy = coords[c * 3 + 1], cz = coords[c * 3 + 2]
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-10) degenerate++
    for (const [p, q] of [[a, b], [b, c], [c, a]] as const) {
      const lo = Math.min(p, q), hi = Math.max(p, q), k = `${lo}_${hi}`
      const e = edges.get(k) ?? { count: 0, forward: 0, back: 0 }
      e.count++; if (p === lo) e.forward++; else e.back++
      edges.set(k, e)
    }
  }
  let boundary = 0, nonManifold = 0, inconsistent = 0
  for (const e of edges.values()) {
    if (e.count === 1) boundary++
    else if (e.count > 2) nonManifold++
    else if (e.forward !== 1 || e.back !== 1) inconsistent++
  }
  const parent = Array.from({ length: coords.length / 3 }, (_, i) => i)
  const find = (x: number): number => parent[x] === x ? x : (parent[x] = find(parent[x]))
  const union = (a: number, b: number) => { const x = find(a), y = find(b); if (x !== y) parent[x] = y }
  for (const [a, b, c] of triangles) { union(a, b); union(b, c) }
  const roots = new Set(triangles.map(([a]) => find(a)))
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < coords.length; i++) { const axis = i % 3; min[axis] = Math.min(min[axis], coords[i]); max[axis] = Math.max(max[axis], coords[i]) }
  return {
    triangles: triangles.length, boundary, nonManifold, inconsistent, degenerate, components: roots.size,
    size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
  }
}

function rawPositions(geometry: BufferGeometry): Float32Array {
  const p = geometry.getAttribute('position'), index = geometry.getIndex()
  const out = new Float32Array((index ? index.count : p.count) * 3)
  for (let i = 0; i < out.length / 3; i++) {
    const j = index ? index.getX(i) : i
    out[i * 3] = p.getX(j); out[i * 3 + 1] = p.getY(j); out[i * 3 + 2] = p.getZ(j)
  }
  return out
}

function stlPositions(base64: string): Float32Array {
  const data = Buffer.from(base64, 'base64')
  const count = data.readUInt32LE(80)
  const out = new Float32Array(count * 9)
  let offset = 84
  for (let i = 0; i < count; i++, offset += 50) {
    for (let v = 0; v < 3; v++) {
      out[i * 9 + v * 3] = data.readFloatLE(offset + 12 + v * 12)
      out[i * 9 + v * 3 + 1] = data.readFloatLE(offset + 16 + v * 12)
      out[i * 9 + v * 3 + 2] = data.readFloatLE(offset + 20 + v * 12)
    }
  }
  return out
}

const cleanExport = (base64: string, expectedComponents = 1) => {
  const audit = auditMesh(stlPositions(base64))
  expect(audit.boundary, 'open STL edges').toBe(0)
  expect(audit.nonManifold, 'non-manifold STL edges').toBe(0)
  expect(audit.inconsistent, 'flipped STL edges').toBe(0)
  expect(audit.degenerate, 'zero-area STL triangles').toBe(0)
  expect(audit.components, 'disconnected STL shells').toBe(expectedComponents)
  return audit
}

describe('printed enclosure and canister cap geometry', () => {
  it('keeps the built-in box shape watertight, export-ready and rounded with R3 outer edges', () => {
    const spec = printedBoxSpec({})
    expect(spec.corner).toBe(3)
    expect(spec.edgeRadius).toBe(3)
    for (const part of ['body', 'lid'] as const) {
      const geometry = buildPrintedBox({}, part)
      const source = auditMesh(rawPositions(geometry))
      expect(source.boundary, `${part} source boundary`).toBe(0)
      expect(source.nonManifold, `${part} source non-manifold`).toBe(0)
      expect(source.inconsistent, `${part} source winding`).toBe(0)
      expect(source.degenerate, `${part} source degenerate`).toBe(0)
      // Both parts are fused into one closed shell (lid plate, lip ring and clips).
      expect(source.components, `${part} source shells`).toBe(1)
      const printable = new Mesh(geometry)
      // The app wraps builder geometry (millimetres) in a 1/25 scene-unit mesh.
      printable.scale.setScalar(1 / 25)
      const exported = cleanExport(exportStlBase64([printable]), 1)
      expect(exported.size[0]).toBeCloseTo(59, 1)
      expect(exported.size[1]).toBeCloseTo(part === 'body' ? 56 : 44, 1)
      expect(exported.size[2]).toBeCloseTo(part === 'body' ? 24 : 8, 1)
      // A real 3 mm round on the outer rim: bottom/top caps are inset 3 mm
      // from the nominal outer footprint instead of ending in a sharp corner.
      const positions = rawPositions(geometry)
      let minY = Infinity, maxY = -Infinity, maxX = -Infinity
      for (let i = 0; i + 2 < positions.length; i += 3) {
        minY = Math.min(minY, positions[i + 1]); maxY = Math.max(maxY, positions[i + 1])
        maxX = Math.max(maxX, Math.abs(positions[i]))
      }
      let capMaxX = 0
      for (let i = 0; i + 2 < positions.length; i += 3) {
        const y = positions[i + 1]
        if (Math.abs(y - minY) < 1e-3 || Math.abs(y - maxY) < 1e-3) capMaxX = Math.max(capMaxX, Math.abs(positions[i]))
      }
      expect(maxX).toBeCloseTo(29.5, 1)
      expect(maxX - capMaxX).toBeGreaterThanOrEqual(2.9)
    }
    // Both probe tunnels must be genuinely open through the widened wings on
    // the left face (their cutters used to be capped by a flipped seam).
    const bodyMesh = new Mesh(buildPrintedBox({}, 'body'))
    bodyMesh.updateMatrixWorld(true)
    for (const z of [-23.8, 23.8]) {
      const hits = new Raycaster(new Vector3(-60, 8, z), new Vector3(1, 0, 0))
        .intersectObject(bodyMesh, false)
      expect(hits.length, `probe tunnel at z=${z}`).toBeGreaterThan(0)
      expect(hits[0].point.x, `probe tunnel hole open at z=${z}`).toBeGreaterThan(-29)
    }
    const wireHits = new Raycaster(new Vector3(-60, 16, 0), new Vector3(1, 0, 0))
      .intersectObject(bodyMesh, false)
    expect(wireHits.every((hit) => hit.point.x > -29), 'wire hole open').toBe(true)
  })

  it('fuses ribs and thread into one cap shell and leaves the slotted support connected', () => {
    for (const part of ['body', 'support'] as const) {
      const geometry = buildPrintedCap({}, part)
      const source = auditMesh(rawPositions(geometry))
      expect(source.boundary, `${part} source boundary`).toBe(0)
      expect(source.nonManifold, `${part} source non-manifold`).toBe(0)
      expect(source.inconsistent, `${part} source winding`).toBe(0)
      expect(source.degenerate, `${part} source degenerate`).toBe(0)
      expect(source.components, `${part} source shells`).toBe(1)
      const printable = new Mesh(geometry)
      printable.scale.setScalar(1 / 25)
      cleanExport(exportStlBase64([printable]))
    }
  })

  it('stores both corrected demo parts as watertight, export-ready shells', () => {
    const expected: Record<string, { count: number; names: string[] }> = {
      'Kastite_ar_vacinu.symcad': { count: 2, names: ['Korpuss', 'Vāciņš'] },
      'Kanistras_vacins_no_skicem.symcad': { count: 2, names: ['Vāciņš', 'Atbalsts'] },
    }
    for (const [file, want] of Object.entries(expected)) {
      const document = JSON.parse(fs.readFileSync(`demo/${file}`, 'utf8'))
      expect(document.meshes, file).toHaveLength(want.count)
      expect(document.meshes.map((mesh: SavedMesh) => mesh.name), file).toEqual(want.names)
      for (const saved of document.meshes as SavedMesh[]) {
        const mesh = savedToMesh(saved)
        expect(mesh, `${file}/${saved.name}`).toBeTruthy()
        const source = auditMesh(rawPositions(mesh!.geometry))
        expect(source.boundary, `${file}/${saved.name} saved boundary`).toBe(0)
        expect(source.nonManifold, `${file}/${saved.name} saved non-manifold`).toBe(0)
        expect(source.inconsistent, `${file}/${saved.name} saved winding`).toBe(0)
        const expectedComponents = 1
        expect(source.components, `${file}/${saved.name} saved shells`).toBe(expectedComponents)
        const exported = cleanExport(exportStlBase64([new Mesh(mesh!.geometry)]), expectedComponents)
        expect(exported.triangles, `${file}/${saved.name} exported triangles`).toBeGreaterThan(1000)
      }
    }
  })

  it('lets the user set the outer rim radius (e.g. 1.5 mm instead of 3 mm)', () => {
    const spec = printedBoxSpec({ edgeRadius: 1.5 })
    expect(spec.edgeRadius).toBe(1.5)
    for (const part of ['body', 'lid'] as const) {
      const geometry = buildPrintedBox({ edgeRadius: 1.5 }, part)
      const source = auditMesh(rawPositions(geometry))
      expect(source.boundary, `${part} 1.5 mm boundary`).toBe(0)
      expect(source.nonManifold, `${part} 1.5 mm non-manifold`).toBe(0)
      const positions = rawPositions(geometry)
      let minY = Infinity, maxY = -Infinity, maxX = 0
      for (let i = 0; i + 2 < positions.length; i += 3) {
        minY = Math.min(minY, positions[i + 1]); maxY = Math.max(maxY, positions[i + 1])
        maxX = Math.max(maxX, Math.abs(positions[i]))
      }
      let capMaxX = 0
      for (let i = 0; i + 2 < positions.length; i += 3) {
        const y = positions[i + 1]
        if (Math.abs(y - minY) < 1e-3 || Math.abs(y - maxY) < 1e-3) capMaxX = Math.max(capMaxX, Math.abs(positions[i]))
      }
      expect(maxX - capMaxX, `${part} rim inset at 1.5 mm`).toBeCloseTo(1.5, 1)
    }
  })

  it('repairs and consistently reorients a flipped-triangle mesh before export', () => {
    const box = new BoxGeometry(10, 10, 10)
    const index = box.getIndex()!
    const flipped = index.getX(0)
    index.setX(0, index.getX(1)); index.setX(1, flipped)
    const repaired = repairForExport(box, undefined, true)
    const audit = auditMesh(rawPositions(repaired))
    expect(audit.boundary).toBe(0)
    expect(audit.nonManifold).toBe(0)
    expect(audit.inconsistent).toBe(0)
    expect(audit.components).toBe(1)
    const saved = geometryToSaved(repaired)
    expect(saved.position.length).toBeGreaterThan(0)
  })
})
