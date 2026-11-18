import { describe, expect, it } from 'vitest'
import type { BufferGeometry } from 'three'
import { buildHinge, HINGE_DEFAULTS, type HingeType } from '../src/renderer/features/geometry/hingeParts'
import { applyMeshFeature, type SolidFeatureOptions } from '../src/renderer/features/solid/features'
import { BoxGeometry } from 'three'

const TYPES: HingeType[] = ['butt', 'piano', 'barrel', 'living', 'pivot', 'offset', 'flag']

function volume(geometry: BufferGeometry): number {
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const at = (entry: number) => (index ? index.getX(entry) : entry)
  const triangles = (index ? index.count : position.count) / 3
  let total = 0
  for (let triangle = 0; triangle < triangles; triangle += 1) {
    const a = at(triangle * 3), b = at(triangle * 3 + 1), c = at(triangle * 3 + 2)
    const ax = position.getX(a), ay = position.getY(a), az = position.getZ(a)
    const bx = position.getX(b), by = position.getY(b), bz = position.getZ(b)
    const cx = position.getX(c), cy = position.getY(c), cz = position.getZ(c)
    total += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)
  }
  return total / 6
}

describe('printable hinges', () => {
  it('builds every hinge family as a closed, sized solid', () => {
    for (const type of TYPES) {
      const hinge = buildHinge(HINGE_DEFAULTS, type)
      const position = hinge.getAttribute('position')
      expect(position.count, type).toBeGreaterThan(300)
      hinge.computeBoundingBox()
      const box = hinge.boundingBox!
      const width = box.max.x - box.min.x
      const height = box.max.z - box.min.z
      if (type === 'pivot') {
        // A pivot hinge stands on its pin, so the leaf spread is the long side.
        expect(Math.max(width, height), type).toBeGreaterThan(HINGE_DEFAULTS.plateWidth)
      } else {
        // The pin and its handle may run a millimetre or two past the leaves.
        expect(width, type).toBeGreaterThan(HINGE_DEFAULTS.length - 0.5)
        expect(width, type).toBeLessThan(HINGE_DEFAULTS.length + 6)
      }
      // Two leaves, so the part is noticeably wider than one leaf.
      expect(Math.max(width, height), type).toBeGreaterThan(HINGE_DEFAULTS.plateWidth)
      expect(volume(hinge), type).toBeGreaterThan(100)
    }
  })

  it('cuts no screw holes when screws is 0, and the requested holes otherwise', () => {
    const plain = buildHinge({ ...HINGE_DEFAULTS, screws: 0 }, 'butt')
    const holed = buildHinge(HINGE_DEFAULTS, 'butt')
    const missing = volume(plain) - volume(holed)
    // Two leaves with two 3.4 mm holes each through a 3 mm thick leaf.
    const expected = 2 * 2 * Math.PI * (HINGE_DEFAULTS.screwDiameter / 2) ** 2 * HINGE_DEFAULTS.thickness
    expect(missing).toBeGreaterThan(expected * 0.85)
    expect(missing).toBeLessThan(expected * 1.15)
    // The no-hole hinge keeps both leaves whole, so it is the heavier part.
    expect(volume(plain)).toBeGreaterThan(volume(holed))
    const oneHole = buildHinge({ ...HINGE_DEFAULTS, screws: 1 }, 'butt')
    expect(volume(plain)).toBeGreaterThan(volume(oneHole))
    expect(volume(oneHole)).toBeGreaterThan(volume(holed))
  })
})

describe('hole shapes', () => {
  const base = () => new BoxGeometry(40, 10, 40)
  const options = (extra: Partial<SolidFeatureOptions>): SolidFeatureOptions => ({
    size: 8, angle: 5, through: true, openTop: false, offsetX: 0, offsetZ: 0,
    scope: 'all', side: 'outer', face: 'all', holeType: 'simple',
    headDiameter: 0, headDepth: 3, holeRim: false,
    ...extra,
  } as SolidFeatureOptions)

  const removed = (extra: Partial<SolidFeatureOptions>) => {
    const source = base()
    const before = volume(source)
    const result = applyMeshFeature(source, 'hole', options(extra))
    expect(result.error).toBeUndefined()
    return before - volume(result.geometry!)
  }

  it('cuts a square hole with the requested width and height', () => {
    const cut = removed({ holeShape: 'square', holeWidth: 8, holeHeight: 8 })
    // 8 × 8 through a 10 mm plate.
    expect(cut).toBeGreaterThan(600)
    expect(cut).toBeLessThan(700)
  })

  it('cuts an oval, a D-shape, a hexagon and a slot', () => {
    const oval = removed({ holeShape: 'oval', holeWidth: 12, holeHeight: 6 })
    // π · 6 · 3 · 10 mm³
    expect(oval).toBeGreaterThan(500)
    expect(oval).toBeLessThan(640)

    const dShape = removed({ holeShape: 'halfRound', holeWidth: 6, holeHeight: 8 })
    expect(dShape).toBeGreaterThan(300)

    const hex = removed({ holeShape: 'hex', holeWidth: 10, holeHeight: 10 })
    expect(hex).toBeGreaterThan(600)
    expect(hex).toBeLessThan(900)

    const slot = removed({ holeShape: 'slot', holeWidth: 16, holeHeight: 6 })
    expect(slot).toBeGreaterThan(700)
  })

  it('still cuts a round bore when the shape is round', () => {
    const cut = removed({ holeShape: 'round', size: 8 })
    // π · 4² · 10 = 502.7 mm³
    expect(cut).toBeGreaterThan(470)
    expect(cut).toBeLessThan(540)
  })
})
