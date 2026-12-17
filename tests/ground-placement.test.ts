import { Box3, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { groundPlacement } from '../src/renderer/features/mesh/transforms'
import { BED_LEVEL } from '../src/renderer/features/mesh/ground'

const box = (min: [number, number, number], max: [number, number, number]) => new Box3(new Vector3(...min), new Vector3(...max))

describe('groundPlacement', () => {
  it('centres a symmetric body and drops its lowest point onto the bed', () => {
    const next = groundPlacement(box([-10, -5, -10], [10, 5, 10]), [2, 1, 2], [5, 3, 0])
    expect(next).toEqual([0, 5 + BED_LEVEL, 0])
  })

  it('moves an off-centre body onto the origin in X/Z', () => {
    const next = groundPlacement(box([10, 0, 20], [20, 10, 30]), [1, 1, 1], [0, 4, 0])
    expect(next).toEqual([-15, BED_LEVEL, -25])
  })

  it('accounts for negative and non-uniform scale', () => {
    const next = groundPlacement(box([-4, -2, -6], [4, 2, 6]), [-2, 3, 1], [1, 10, 2])
    expect(next).toEqual([0, 6 + BED_LEVEL, 0])
  })
})
