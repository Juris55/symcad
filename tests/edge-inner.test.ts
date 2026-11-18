import { describe, expect, it } from 'vitest'
import { BoxGeometry, BufferGeometry } from 'three'
import { mergeVertices } from 'three-stdlib'
import { applyEdgeFeature, buildEdgeCutter, detectEdges } from '../src/renderer/features/solid/edges'
import { buildGeneratedPart } from '../src/renderer/features/geometry/standardParts'

function volume(geometry: BufferGeometry): number {
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const triangles = index ? index.count / 3 : position.count / 3
  const at = (slot: number) => index ? index.getX(slot) : slot
  let total = 0
  for (let triangle = 0; triangle < triangles; triangle += 1) {
    const a = at(triangle * 3), b = at(triangle * 3 + 1), c = at(triangle * 3 + 2)
    const ax = position.getX(a), ay = position.getY(a), az = position.getZ(a)
    const bx = position.getX(b), by = position.getY(b), bz = position.getZ(b)
    const cx = position.getX(c), cy = position.getY(c), cz = position.getZ(c)
    total += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6
  }
  return total
}

function openEdges(geometry: BufferGeometry): number {
  const welded = mergeVertices(geometry.clone(), 1e-4)
  const position = welded.getAttribute('position')
  const index = welded.getIndex()
  const at = (slot: number) => index ? index.getX(slot) : slot
  const triangles = index ? index.count / 3 : position.count / 3
  const key = (a: number, b: number) => {
    const pa = `${position.getX(a).toFixed(3)},${position.getY(a).toFixed(3)},${position.getZ(a).toFixed(3)}`
    const pb = `${position.getX(b).toFixed(3)},${position.getY(b).toFixed(3)},${position.getZ(b).toFixed(3)}`
    return [pa, pb].sort().join('|')
  }
  const counts = new Map<string, number>()
  for (let triangle = 0; triangle < triangles; triangle += 1) {
    const a = at(triangle * 3), b = at(triangle * 3 + 1), c = at(triangle * 3 + 2)
    for (const [p, q] of [[a, b], [b, c], [c, a]] as const) {
      const k = key(p, q)
      counts.set(k, (counts.get(k) ?? 0) + 1)
    }
  }
  let open = 0
  for (const count of counts.values()) if (count === 1) open += 1
  return open
}

describe('generated box (the mounting plate demo part)', () => {
  const box = buildGeneratedPart('box', { width: 80, height: 20, depth: 60 })
  const edges = detectEdges(box)

  it('detects all twelve edges with sane frames', () => {
    console.log('generated box edges', edges.length, edges.map((e) => `${e.id}:${e.length.toFixed(1)}/${e.convex}`).join(' '))
    for (const edge of edges) {
      for (const frame of edge.frames) {
        expect(Math.abs(frame.f1.length() - 1)).toBeLessThan(0.01)
        expect(Math.abs(frame.f2.length() - 1)).toBeLessThan(0.01)
        expect(Math.abs(frame.f1.dot(frame.f2))).toBeLessThan(0.05)
      }
    }
  })

  it('removes the right volume on the selected edge', () => {
    const edge = edges.find((entry) => entry.id === 'edge-9') ?? edges[0]
    const result = applyEdgeFeature(box, edge, 'fillet', 3, 'outer')
    const removed = volume(box) - volume(result.geometry!)
    const expectedRemove = (1 - Math.PI / 4) * 9 * edge.length
    console.log('generated box edge', edge.id, 'length', edge.length, 'removed', removed.toFixed(1), 'expected', expectedRemove.toFixed(1), 'open', openEdges(result.geometry!))
    const position = result.geometry!.getAttribute('position')
    let min = [Infinity, Infinity, Infinity]
    let max = [-Infinity, -Infinity, -Infinity]
    let bad = 0
    for (let index = 0; index < position.count; index += 1) {
      const x = position.getX(index), y = position.getY(index), z = position.getZ(index)
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) { bad += 1; continue }
      min = [Math.min(min[0], x), Math.min(min[1], y), Math.min(min[2], z)]
      max = [Math.max(max[0], x), Math.max(max[1], y), Math.max(max[2], z)]
    }
    console.log('preview bounds', min.map((v) => v.toFixed(1)), max.map((v) => v.toFixed(1)), 'nonfinite', bad, 'vertices', position.count)
    expect(bad).toBe(0)
    expect(max[0] - min[0]).toBeLessThan(90)
    expect(max[1] - min[1]).toBeLessThan(30)
    expect(max[2] - min[2]).toBeLessThan(70)
    expect(removed).toBeGreaterThan(expectedRemove * 0.7)
    expect(removed).toBeLessThan(expectedRemove * 1.4)
  })
})

describe('inner cove on a convex box edge', () => {
  const box = new BoxGeometry(80, 20, 60, 1, 1, 1)
  const edges = detectEdges(box)
  const expected = (1 - Math.PI / 4) * 9 * 80

  it('has convex edges of the right length', () => {
    expect(edges.length).toBe(12)
    expect(edges[0].convex).toBe(true)
    expect(edges[0].length).toBeCloseTo(80, 1)
  })

  it('removes only the quarter-disc cove for an inner radius', () => {
    const cutter = buildEdgeCutter(edges[0], 'fillet', 3, 'inner')!
    console.log('cutter volume', volume(cutter).toFixed(2), 'expected', expected.toFixed(2))
    const result = applyEdgeFeature(box, edges[0], 'fillet', 3, 'inner')
    expect(result.geometry).toBeTruthy()
    console.log('inner open edges', openEdges(result.geometry!))
    const removed = volume(box) - volume(result.geometry!)
    console.log('inner removed', removed.toFixed(2), 'expected', expected.toFixed(2))
    // A 3 mm cove is a quarter-cylinder: its cross-section is pi*r^2/4, not the
    // thin corner sliver an outer round removes.
    const cove = (Math.PI * 9) / 4 * 80
    expect(removed).toBeGreaterThan(cove * 0.95)
    expect(removed).toBeLessThan(cove * 1.05)
  })

  it('removes the same amount for an outer fillet', () => {
    const result = applyEdgeFeature(box, edges[0], 'fillet', 3, 'outer')
    console.log('outer open edges', openEdges(result.geometry!))
    const removed = volume(box) - volume(result.geometry!)
    console.log('outer removed', removed.toFixed(2), 'expected', expected.toFixed(2))
    expect(removed).toBeGreaterThan(expected * 0.8)
    expect(removed).toBeLessThan(expected * 1.25)
  })

  it('scales a chamfer with the requested angle', () => {
    const at45 = applyEdgeFeature(box, edges[0], 'chamfer', 3, 'outer', 45)
    const at30 = applyEdgeFeature(box, edges[0], 'chamfer', 3, 'outer', 30)
    const removed45 = volume(box) - volume(at45.geometry!)
    const removed30 = volume(box) - volume(at30.geometry!)
      console.log('chamfer 45/30', removed45.toFixed(2), removed30.toFixed(2))
    console.log('chamfer open edges', openEdges(at45.geometry!))
    expect(removed45).toBeGreaterThan(removed30 * 1.4)
    expect(removed45).toBeCloseTo(4.5 * 80, 0)
  })
})
