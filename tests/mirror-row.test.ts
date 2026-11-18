import { describe, expect, it } from 'vitest'
import { Box3, Vector3 } from 'three'
import { mirrorRowCentres, worldXBounds } from '../src/renderer/features/mesh/transforms'

const box = new Box3(new Vector3(-40, 0, -30), new Vector3(40, 20, 30))

describe('mirror row placement', () => {
  it('keeps the gap for an unrotated part', () => {
    const extent = worldXBounds(box, [1, 1, 1], [0, 0, 0], [0, 0, 0])
    expect(extent.min).toBeCloseTo(-40)
    expect(extent.max).toBeCloseTo(40)
    const centres = mirrorRowCentres(extent.min, extent.max, 0, 4)
    expect(centres.map((v) => Number(v.toFixed(3)))).toEqual([-82, -164, -246])
  })

  it('measures the wider footprint of a rotated part', () => {
    const extent = worldXBounds(box, [1, 1, 1], [0, 45, 0], [0, 0, 0])
    // 40·cos45 + 30·sin45 = 49.497
    expect(extent.min).toBeCloseTo(-49.497, 2)
    expect(extent.max).toBeCloseTo(49.497, 2)
    const centres = mirrorRowCentres(extent.min, extent.max, 0, 4)
    const width = extent.max - extent.min
    for (let index = 1; index < centres.length; index += 1) {
      expect(centres[index - 1] - centres[index]).toBeCloseTo(width + 2, 3)
    }
    // The first copy starts 2 mm left of the original.
    expect(centres[0] + extent.max).toBeCloseTo(extent.min - 2, 3)
  })

  it('respects an offset pivot and a swapped box on 90°', () => {
    const rotated = worldXBounds(box, [1, 1, 1], [0, 90, 0], [30, 0, 0])
    expect(rotated.min).toBeCloseTo(0)
    expect(rotated.max).toBeCloseTo(60)
    const centres = mirrorRowCentres(rotated.min, rotated.max, 30, 3)
    // Reflected copy right edge = old left edge - 2.
    expect(centres[0] + 30).toBeCloseTo(rotated.min - 2, 3)
    expect(centres[0]).toBeCloseTo(-32, 3)
  })

  it('handles a mirrored source scale', () => {
    const extent = worldXBounds(box, [-1, 1, 1], [0, 0, 0], [0, 0, 0])
    expect(extent.min).toBeCloseTo(-40)
    expect(extent.max).toBeCloseTo(40)
  })
})
