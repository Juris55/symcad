import { describe, expect, it } from 'vitest'
import { BoxGeometry } from 'three'
import { partTopMillimetres } from '../src/renderer/features/sketch/plane'
import { buildSketchSolid } from '../src/renderer/features/sketch/solid'
import { BED_LEVEL } from '../src/renderer/features/mesh/ground'
import type { SketchEntity } from '../src/renderer/features/sketch/types'

const rect = (width: number, depth: number): SketchEntity[] => [
  {
    id: 'r1',
    kind: 'polyline',
    points: [
      { x: -width / 2, y: -depth / 2 },
      { x: width / 2, y: -depth / 2 },
      { x: width / 2, y: depth / 2 },
      { x: -width / 2, y: depth / 2 },
    ],
    closed: true,
  },
]

describe('sketch plane on the printer bed', () => {
  it('offset 0 starts on the bed', () => {
    const result = buildSketchSolid(rect(40, 30), 'xz', 0, 'extrude', { depth: 10, angle: 0, axis: 'y', symmetric: false })
    const box = result.geometry!.boundingBox
    expect(box!.min.y).toBeCloseTo(BED_LEVEL, 4)
    expect(box!.max.y).toBeCloseTo(BED_LEVEL + 10 / 25, 4)
  })

  it('a raised plane starts 10 mm above the bed', () => {
    const result = buildSketchSolid(rect(40, 30), 'xz', 10, 'extrude', { depth: 10, angle: 0, axis: 'y', symmetric: false })
    const box = result.geometry!.boundingBox
    expect(box!.min.y).toBeCloseTo(BED_LEVEL + 10 / 25, 4)
    expect(box!.max.y).toBeCloseTo(BED_LEVEL + 20 / 25, 4)
  })

  it('reads the top of a generated part in millimetres above the bed', () => {
    // Geometry in mm, mesh scale 1/25, resting on the bed.
    const geometry = new BoxGeometry(40, 20, 30).translate(0, 10, 0)
    expect(partTopMillimetres({ geometry, scale: [0.04, 0.04, 0.04], position: [0, BED_LEVEL, 0] })).toBeCloseTo(20, 2)
  })

  it('reads the top of a sketch solid in millimetres above the bed', () => {
    // Geometry already in scene units, mesh scale 1.
    const geometry = new BoxGeometry(40, 20, 30).translate(0, 10, 0).scale(1 / 25, 1 / 25, 1 / 25)
    expect(partTopMillimetres({ geometry, scale: [1, 1, 1], position: [0, BED_LEVEL, 0] })).toBeCloseTo(20, 2)
  })
})
