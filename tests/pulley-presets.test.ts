import { describe, expect, it } from 'vitest'
import { PULLEY_PRESETS, pulleyPresetGenerator } from '../src/renderer/features/geometry/pulleyPresets'
import { buildGeneratedPart } from '../src/renderer/features/geometry/standardParts'

describe('pulley presets', () => {
  for (const kind of PULLEY_PRESETS) {
    it(`${kind} builds an editable pulley`, () => {
      const spec = pulleyPresetGenerator(kind)
      const geometry = buildGeneratedPart(spec.kind, spec.params, spec.meta)
      const position = geometry.getAttribute('position')
      expect(position.count).toBeGreaterThan(1000)
      let bad = 0
      for (let index = 0; index < position.array.length; index += 1) if (!Number.isFinite(position.array[index])) bad += 1
      expect(bad).toBe(0)
      geometry.computeBoundingBox()
      expect(geometry.boundingBox!.max.y - geometry.boundingBox!.min.y).toBeGreaterThan(2)
    }, 15000)
  }
})
