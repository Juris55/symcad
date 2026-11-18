import { describe, expect, it } from 'vitest'
import { BoxGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3, type BufferGeometry } from 'three'
import { applyEdgeFeatures, detectEdges, looksLikePlainBox } from '../src/renderer/features/solid/edges'
import { applyMeshFeature } from '../src/renderer/features/solid/features'
import { repairStats } from '../src/renderer/features/mesh/repair'

const box = () => new BoxGeometry(80, 20, 60)

function volume(geometry: BufferGeometry): number {
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const triangles = index ? index.count : position.count
  const at = (i: number) => (index ? index.getX(i) : i)
  let total = 0
  for (let i = 0; i < triangles; i += 3) {
    const a = at(i), b = at(i + 1), c = at(i + 2)
    const ax = position.getX(a), ay = position.getY(a), az = position.getZ(a)
    const bx = position.getX(b), by = position.getY(b), bz = position.getZ(b)
    const cx = position.getX(c), cy = position.getY(c), cz = position.getZ(c)
    total += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)
  }
  return total / 6
}

describe('exact box rounding', () => {
  it('rounds a plain box without leaving corner tabs', () => {
    const source = box()
    expect(looksLikePlainBox(source)).toBe(true)
    const edges = detectEdges(source)
    expect(edges.length).toBe(12)
    const result = applyEdgeFeatures(source, edges, 'fillet', 3)
    expect(result.error).toBeUndefined()
    const geometry = result.geometry!
    geometry.computeBoundingBox()
    const bounds = geometry.boundingBox!
    expect(bounds.min.x).toBeCloseTo(-40, 3)
    expect(bounds.max.x).toBeCloseTo(40, 3)
    expect(bounds.min.y).toBeCloseTo(-10, 3)
    expect(bounds.max.y).toBeCloseTo(10, 3)
    expect(bounds.min.z).toBeCloseTo(-30, 3)
    expect(bounds.max.z).toBeCloseTo(30, 3)
    // A rounded 80x20x60 block with r=3 keeps about 94 800 mm³.
    expect(volume(geometry)).toBeGreaterThan(94000)
    expect(volume(geometry)).toBeLessThan(96000)
  })

  it('treats only the marked top edges and leaves the corners sharp', () => {
    const source = box()
    const edges = detectEdges(source)
    // The two long top edges (z = ±30) only. The other top pair and the four
    // vertical corners stay as they are.
    const picked = edges.filter((edge) => edge.points.every((point) => Math.abs(point.y - 10) < 1e-3)
      && edge.points.every((point) => Math.abs(point.z - edge.points[0].z) < 1e-3)
      && Math.abs(Math.abs(edge.points[0].z) - 30) < 1e-3)
    expect(picked).toHaveLength(2)
    const sides = Object.fromEntries(picked.map((edge) => [edge.id, 'outer' as const]))
    const result = applyEdgeFeatures(source, picked, 'fillet', 3, {}, sides)
    expect(result.error).toBeUndefined()
    const geometry = result.geometry!
    expect(repairStats(geometry, 1e-4)).toMatchObject({ boundary: 0, filled: 0 })
    // Two 80 mm roundovers remove ~2 * 80 * 3² * (1 − π/4) = 309 mm³.
    const removed = 96000 - volume(geometry)
    expect(removed).toBeGreaterThan(200)
    expect(removed).toBeLessThan(450)
    // The vertical corner is still the sharp 40 mm wall.
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }))
    const wall = new Raycaster(new Vector3(-60, 0, -29.5), new Vector3(1, 0, 0)).intersectObject(mesh, false)
      .map((hit) => hit.point.x).sort((a, b) => a - b)[0]
    expect(wall).toBeCloseTo(-40, 1)
  }, 120000)

  it('chamfers a single marked edge exactly', () => {
    const source = box()
    const edges = detectEdges(source)
    const picked = edges.slice(0, 1)
    const result = applyEdgeFeatures(source, picked, 'chamfer', 3)
    expect(result.error).toBeUndefined()
    const geometry = result.geometry!
    expect(repairStats(geometry, 1e-4)).toMatchObject({ boundary: 0, filled: 0 })
    // A 45° chamfer of leg 3 removes half a 3×3 square per millimetre.
    const removed = 96000 - volume(geometry)
    expect(removed).toBeGreaterThan(300)
    expect(removed).toBeLessThan(420)
  }, 120000)

  for (const kind of ['fillet', 'chamfer'] as const) {
    it(`covers every edge of a solid box with an inner ${kind}`, () => {
      const source = box()
      const edges = detectEdges(source)
      expect(edges).toHaveLength(12)
      const sides = Object.fromEntries(edges.map((edge) => [edge.id, 'inner' as const]))
      const result = applyEdgeFeatures(source, edges, kind, 3, {}, sides)
      expect(result.error).toBeUndefined()
      const geometry = result.geometry!
      // Exact loft, not twelve boolean grooves: a closed manifold by construction.
      expect(repairStats(geometry, 1e-4)).toMatchObject({ boundary: 0, filled: 0 })
      geometry.computeBoundingBox()
      expect(geometry.boundingBox!.min.x).toBeCloseTo(-40, 2)
      expect(geometry.boundingBox!.max.x).toBeCloseTo(40, 2)
      expect(geometry.boundingBox!.min.y).toBeCloseTo(-10, 2)
      expect(geometry.boundingBox!.max.y).toBeCloseTo(10, 2)
      // Coves remove material; the part is still a box, not a hole.
      const after = volume(geometry)
      expect(after).toBeGreaterThan(80000)
      expect(after).toBeLessThan(95900)
    }, 120000)
  }

  it('rounds a shelled box and keeps the cavity', () => {
    const shelled = applyMeshFeature(box(), 'shell', {
      size: 2,
      openTop: true,
      angle: 45,
      through: true,
      depth: 20,
      from: 'top',
      offsetX: 0,
      offsetZ: 0,
      scope: 'all',
      side: 'outer',
      face: 'all',
      holeType: 'simple',
      headDiameter: 6,
      headDepth: 2,
      holeRim: false,
      centers: [],
      threaded: false,
    } as never)
    expect(shelled.geometry).toBeDefined()
    const shellGeometry = shelled.geometry!
    expect(looksLikePlainBox(shellGeometry)).toBe(false)
    const before = volume(shellGeometry)
    const edges = detectEdges(shellGeometry)
    expect(edges.length).toBeGreaterThanOrEqual(16)
    const result = applyEdgeFeatures(
      shellGeometry,
      edges,
      'fillet',
      3,
      {},
      {},
      45,
      { thickness: 2, openTop: true },
    )
    expect(result.error).toBeUndefined()
    const geometry = result.geometry!
    geometry.computeBoundingBox()
    expect(geometry.boundingBox!.max.x).toBeCloseTo(40, 2)
    // The rim itself is rounded, so the very top sinks a hair below the box.
    expect(geometry.boundingBox!.max.y).toBeGreaterThan(9.9)
    expect(geometry.boundingBox!.max.y).toBeLessThanOrEqual(10.001)
    expect(geometry.boundingBox!.max.z).toBeCloseTo(30, 2)
    // Still hollow: the rounded shell is far lighter than a solid block.
    const after = volume(geometry)
    expect(after).toBeLessThan(96000 * 0.7)
    expect(after).toBeGreaterThan(before * 0.5)
  })
})
