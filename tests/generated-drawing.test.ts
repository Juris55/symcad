import { describe, expect, it } from 'vitest'
import { buildGeneratedPart } from '../src/renderer/features/geometry/standardParts'

/** The drawing parts must respond to the same parameter edits as a box. */
describe('parametric drawing parts', () => {
  const width = (kind: Parameters<typeof buildGeneratedPart>[0], params: Record<string, number>) => {
    const geometry = buildGeneratedPart(kind, params)
    geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    return box.max.x - box.min.x
  }

  it('enclosure length is a parameter', () => {
    expect(width('electronicsEnclosure', {})).toBeGreaterThan(158)
    expect(width('electronicsEnclosure', { length: 200 })).toBeGreaterThan(198)
    expect(width('electronicsEnclosure', { length: 120 })).toBeLessThan(122)
  }, 20000)

  it('housing flange size is a parameter', () => {
    expect(width('flywheelHousing', { size: 240 })).toBeGreaterThan(238)
    expect(width('flywheelHousing', { size: 160 })).toBeLessThan(162)
  }, 30000)

  it('bracket length and height are parameters', () => {
    const geometry = buildGeneratedPart('supportBracket', { length: 90, height: 55 })
    geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    expect(box.max.x - box.min.x).toBeGreaterThan(80)
    expect(box.max.y - box.min.y).toBeGreaterThan(45)
  }, 20000)
})
