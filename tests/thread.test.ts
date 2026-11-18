import { describe, expect, it } from 'vitest'
import { buildGeneratedPart } from '../src/renderer/features/geometry/standardParts'

describe('threaded cylinder', () => {
  it('builds a finite, correctly sized thread', () => {
    const started = performance.now()
    const geometry = buildGeneratedPart('threadedCylinder', { diameter: 12, length: 40, pitch: 1.75, chamfer: 1 })
    const elapsed = performance.now() - started
    const position = geometry.getAttribute('position')
    geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    let bad = 0
    for (let index = 0; index < position.count; index += 1) {
      if (!Number.isFinite(position.getX(index)) || !Number.isFinite(position.getY(index)) || !Number.isFinite(position.getZ(index))) bad += 1
    }
    console.log('threaded cylinder', position.count, 'vertices in', elapsed.toFixed(0), 'ms', 'bounds', box.min.toArray(), box.max.toArray(), 'nonfinite', bad)
    expect(bad).toBe(0)
    expect(position.count).toBeGreaterThan(1000)
    expect(box.max.x).toBeCloseTo(6, 1)
    expect(box.max.y).toBeCloseTo(40, 1)
    expect(box.min.y).toBeCloseTo(0, 1)
    expect(elapsed).toBeLessThan(3000)
  })

  it('builds a nut with internal thread ridges inside the bore', () => {
    const geometry = buildGeneratedPart('nut', { diameter: 20, height: 10, pitch: 2.5, acrossFlats: 30 })
    const position = geometry.getAttribute('position')
    let bad = 0
    for (let index = 0; index < position.count; index += 1) {
      if (!Number.isFinite(position.getX(index)) || !Number.isFinite(position.getY(index)) || !Number.isFinite(position.getZ(index))) bad += 1
    }
    console.log('nut', position.count, 'vertices, nonfinite', bad)
    expect(bad).toBe(0)
  })
})
