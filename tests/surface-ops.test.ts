import { describe, expect, it } from 'vitest'
import { BoxGeometry } from 'three'
import { applySurfaceOp, surfaceBounds, type SurfaceOpParams } from '../src/renderer/features/geometry/surfaceOps'

const box = () => new BoxGeometry(10, 20, 30)
const base: SurfaceOpParams = { axis: 'y', side: 'positive', distance: 5, target: 0, keepSide: 'positive' }
const sizeOf = (geometry: BoxGeometry) => {
  const bounds = surfaceBounds(geometry)
  return [bounds.max[0] - bounds.min[0], bounds.max[1] - bounds.min[1], bounds.max[2] - bounds.min[2]]
}

describe('surface tools', () => {
  it('moves the chosen outer face along its normal', () => {
    const result = applySurfaceOp(box(), 'moveFace', { ...base, distance: 5 })
    expect(sizeOf(result as BoxGeometry)).toEqual([10, 25, 30])
    expect(surfaceBounds(result).max[1]).toBeCloseTo(15)
    expect(surfaceBounds(result).min[1]).toBeCloseTo(-10)
  })

  it('moves the negative face outward and inward', () => {
    const outward = applySurfaceOp(box(), 'moveFace', { ...base, side: 'negative', distance: 3 })
    expect(surfaceBounds(outward).min[1]).toBeCloseTo(-13)
    expect(sizeOf(outward as BoxGeometry)[1]).toBeCloseTo(23)
    const inward = applySurfaceOp(box(), 'moveFace', { ...base, side: 'negative', distance: -3 })
    expect(surfaceBounds(inward).min[1]).toBeCloseTo(-7)
  })

  it('replaces the face with a plane at an absolute position', () => {
    const result = applySurfaceOp(box(), 'replaceFace', { ...base, target: 20 })
    expect(surfaceBounds(result).max[1]).toBeCloseTo(20)
    expect(surfaceBounds(result).min[1]).toBeCloseTo(-10)
  })

  it('rejects a move that crosses the opposite side', () => {
    expect(() => applySurfaceOp(box(), 'moveFace', { ...base, distance: -25 })).toThrow()
    expect(() => applySurfaceOp(box(), 'replaceFace', { ...base, target: -15 })).toThrow()
  })

  it('deletes the chosen outer face and keeps an open surface', () => {
    const source = box()
    const trianglesBefore = (source.index?.count ?? source.getAttribute('position').count) / 3
    const result = applySurfaceOp(source, 'deleteFace', base)
    // BoxGeometry has 12 triangles; one face = 2 triangles, so 10 triangles (30 vertices) remain.
    expect(trianglesBefore).toBe(12)
    expect(result.getAttribute('position').count).toBe(30)
    expect(sizeOf(result as BoxGeometry)).toEqual([10, 20, 30])
  })

  it('trims the surface with a plane and keeps the chosen side', () => {
    const upper = applySurfaceOp(box(), 'trim', { ...base, target: 0, keepSide: 'positive' })
    const upperBounds = surfaceBounds(upper)
    expect(upperBounds.min[1]).toBeCloseTo(0)
    expect(upperBounds.max[1]).toBeCloseTo(10)
    expect(upperBounds.max[0]).toBeCloseTo(5)
    const lower = applySurfaceOp(box(), 'trim', { ...base, target: 0, keepSide: 'negative' })
    const lowerBounds = surfaceBounds(lower)
    expect(lowerBounds.max[1]).toBeCloseTo(0)
    expect(lowerBounds.min[1]).toBeCloseTo(-10)
    expect(() => applySurfaceOp(box(), 'trim', { ...base, target: 50 })).toThrow()
  })

  it('flattens the surface onto a plane perpendicular to the axis', () => {
    const result = applySurfaceOp(box(), 'flatten', base)
    expect(sizeOf(result as BoxGeometry)[1]).toBeCloseTo(0)
    expect(sizeOf(result as BoxGeometry)[0]).toBeCloseTo(10)
    expect(sizeOf(result as BoxGeometry)[2]).toBeCloseTo(30)
  })

  it('works on non-indexed geometry too', () => {
    const source = new BoxGeometry(10, 20, 30).toNonIndexed()
    const result = applySurfaceOp(source, 'deleteFace', base)
    expect(result.getAttribute('position').count).toBe(30)
  })
})
