import { describe, expect, it } from 'vitest'
import { makeEntity, nearestPolylineCorner, treatPolylineCorners } from '../src/renderer/features/sketch/operations'

const options = { sides: 6, teeth: 20, text: 'T', textHeight: 8 }
const rectangle = () => makeEntity('rectCenter', [{ x: 0, y: 0 }, { x: 40, y: 30 }], options)!

const bounds = (entity: ReturnType<typeof rectangle>) => {
  if (entity.kind !== 'polyline') throw new Error('not a polyline')
  const xs = entity.points.map((point) => point.x)
  const ys = entity.points.map((point) => point.y)
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys), count: entity.points.length }
}

describe('sketch corner tools', () => {
  it('chamfers every corner of a rectangle at once', () => {
    const source = rectangle()
    const result = treatPolylineCorners(source, 6, 'chamfer', [0, 1, 2, 3])
    expect(result.entity?.kind).toBe('polyline')
    const box = bounds(result.entity as ReturnType<typeof rectangle>)
    // Each corner contributes two tangent points instead of one.
    expect(box.count).toBe(8)
    // The profile keeps its outer size.
    expect(box.minX).toBeCloseTo(-40, 4)
    expect(box.maxX).toBeCloseTo(40, 4)
    expect(box.minY).toBeCloseTo(-30, 4)
    expect(box.maxY).toBeCloseTo(30, 4)
  })

  it('rounds every corner and adds arc points', () => {
    const source = rectangle()
    const result = treatPolylineCorners(source, 6, 'fillet', [0, 1, 2, 3])
    const box = bounds(result.entity as ReturnType<typeof rectangle>)
    expect(box.count).toBeGreaterThan(8)
    expect(box.maxX).toBeCloseTo(40, 4)
    expect(box.maxY).toBeCloseTo(30, 4)
  })

  it('treats only the clicked corner when asked', () => {
    const source = rectangle()
    const corner = nearestPolylineCorner(source, { x: 40, y: 30 })
    expect(corner).toBeGreaterThanOrEqual(0)
    const result = treatPolylineCorners(source, 6, 'chamfer', [corner])
    const updated = result.entity as ReturnType<typeof rectangle>
    expect(bounds(updated).count).toBe(5)
  })
})
