import { describe, expect, it } from 'vitest'
import { buildGearPreset, GEAR_PRESETS } from '../src/renderer/features/geometry/gearParts'

/** Every drive family on the reference sheet must build a usable solid. */
describe('gear presets', () => {
  for (const kind of GEAR_PRESETS) {
    it(`${kind} builds finite geometry`, () => {
      const started = performance.now()
      const geometry = buildGearPreset(kind)
      const ms = performance.now() - started
      const position = geometry.getAttribute('position')
      expect(position.count, kind).toBeGreaterThan(2000)
      let bad = 0
      for (let index = 0; index < position.array.length; index += 1) if (!Number.isFinite(position.array[index])) bad += 1
      expect(bad, kind).toBe(0)
      geometry.computeBoundingBox()
      const box = geometry.boundingBox!
      expect(box.max.y - box.min.y, kind).toBeGreaterThan(4)
      expect(ms, `${kind} build time`).toBeLessThan(3000)
    })
  }
})
