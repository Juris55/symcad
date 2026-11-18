import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { MeshEdge } from '../src/renderer/features/solid/edges'
import { savedToMesh } from '../src/renderer/features/mesh/meshIo'
import { repairStats } from '../src/renderer/features/mesh/repair'
import { applyEdgeFeatures, detectEdges } from '../src/renderer/features/solid/edges'

const FIXTURE = '.tmp/e2e/relief-part.symcad'

/** The eight bore rims of the disc fixture (radius 4 mm, top face). */
const holeRimsOf = (edges: MeshEdge[], midY: number, unit: number): MeshEdge[] => edges.filter((edge) => {
  let sx = 0
  let sy = 0
  let sz = 0
  for (const point of edge.points) { sx += point.x; sy += point.y; sz += point.z }
  const count = edge.points.length
  sx /= count; sy /= count; sz /= count
  if (sy < midY) return false
  let radius = 0
  for (const point of edge.points) radius += Math.hypot(point.x - sx, point.z - sz)
  return Math.abs(radius / count - 4 * unit) < 0.02
})

/**
 * Marking every hole and rounding/chamfering its rim must stay a direct rim
 * rebuild. Two of the sixteen rims arrive as open chains; they used to poison
 * the shared cap rebuild, so all eight mouths fell into the boolean cutter
 * (7–35 s, torn mesh, black wedge). The chain is welded back onto the mouth
 * circle now, and every case is a closed manifold in well under a second.
 */
describe('eight hole rims at once', () => {
  it('rebuilds all eight mouths directly in both directions', () => {
    if (!existsSync(FIXTURE)) return
    const document = JSON.parse(readFileSync(FIXTURE, 'utf8'))
    const base = savedToMesh(document.meshes?.[0])?.edgeFeature?.base
    if (!base) return
    base.computeBoundingBox()
    const box = base.boundingBox!
    const midY = (box.min.y + box.max.y) / 2
    const rims = holeRimsOf(detectEdges(base), midY, 1 / 25)
    expect(rims.length).toBe(8)
    for (const [side, leg] of [['inner', 1 / 25], ['outer', 1 / 25], ['inner', 2 / 25], ['outer', 3 / 25]] as const) {
      const sides = Object.fromEntries(rims.map((edge) => [edge.id, side]))
      const started = Date.now()
      const result = applyEdgeFeatures(base.clone(), rims, 'fillet', leg, {}, sides)
      const elapsed = Date.now() - started
      expect(result.error).toBeUndefined()
      expect(result.geometry).toBeDefined()
      const stats = repairStats(result.geometry!, 1e-3)
      expect({ side, leg, boundary: stats.boundary, degenerate: stats.degenerate }).toEqual({ side, leg, boundary: 0, degenerate: 0 })
      // The direct path is tens of milliseconds; the boolean fallback is seconds.
      expect(elapsed).toBeLessThan(3000)
      expect(result.path).toBe('rims-only')
    }
  }, 300000)

  it('chamfers all eight mouths directly too', () => {
    if (!existsSync(FIXTURE)) return
    const document = JSON.parse(readFileSync(FIXTURE, 'utf8'))
    const base = savedToMesh(document.meshes?.[0])?.edgeFeature?.base
    if (!base) return
    base.computeBoundingBox()
    const box = base.boundingBox!
    const midY = (box.min.y + box.max.y) / 2
    const rims = holeRimsOf(detectEdges(base), midY, 1 / 25)
    const sides = Object.fromEntries(rims.map((edge) => [edge.id, 'outer' as const]))
    const started = Date.now()
    const result = applyEdgeFeatures(base.clone(), rims, 'chamfer', 1 / 25, {}, sides, 45)
    expect(result.error).toBeUndefined()
    const stats = repairStats(result.geometry!, 1e-3)
    expect({ boundary: stats.boundary, degenerate: stats.degenerate }).toEqual({ boundary: 0, degenerate: 0 })
    expect(Date.now() - started).toBeLessThan(3000)
    expect(result.path).toBe('rims-only')
  }, 300000)
})
