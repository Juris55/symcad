import { describe, expect, it } from 'vitest'
import { buildGeneratedPart } from '../src/renderer/features/geometry/standardParts'

/** The internal thread must actually protrude into the bore, not just exist. */
describe('internal thread visibility', () => {
  it('nut and threaded rod carry ridges inside the bore', () => {
    for (const [kind, params] of [
      ['nut', { diameter: 20, height: 16, pitch: 2.5, acrossFlats: 30 }],
      ['threadedRod', { diameter: 20, length: 46, pitch: 2.5, boreDiameter: 6, boreDepth: 14, borePitch: 1 }],
    ] as const) {
      const geometry = buildGeneratedPart(kind, params)
      const position = geometry.getAttribute('position')
      const boreRadius = kind === 'nut' ? 10 : 3
      const from = kind === 'nut' ? 2.2 : 33
      const to = kind === 'nut' ? 13.5 : 45
      let inside = 0
      for (let index = 0; index < position.count; index += 1) {
        const x = position.getX(index)
        const z = position.getZ(index)
        const y = position.getY(index)
        const radius = Math.hypot(x, z)
        if (y > from && y < to && radius < boreRadius - 0.4) inside += 1
      }
      expect(inside, `${kind} ridges inside the bore`).toBeGreaterThan(200)
    }
  })
})
