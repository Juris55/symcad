import { describe, expect, it } from 'vitest'
import { buildGeneratedPart, defaultSpec } from '../src/renderer/features/geometry/standardParts'

/** Every standard part must build a real, closed-enough mesh, fast. */
describe('threaded standard parts', () => {
  it('bolt, nut and threaded rod build geometry with sane bounds', () => {
    for (const kind of ['bolt', 'nut', 'threadedRod', 'threadedCylinder'] as const) {
      const spec = defaultSpec(kind)
      const started = performance.now()
      const geometry = buildGeneratedPart(spec.kind, spec.params, spec.meta ?? {})
      const ms = performance.now() - started
      const count = geometry.getAttribute('position')?.count ?? 0
      expect(count, kind).toBeGreaterThan(1000)
      geometry.computeBoundingBox()
      const box = geometry.boundingBox!
      expect(Number.isFinite(box.min.x) && Number.isFinite(box.max.y), kind).toBe(true)
      expect(box.min.y, kind).toBeGreaterThanOrEqual(-2)
      expect(ms, `${kind} build time`).toBeLessThan(4000)
      // Non-indexed parts carry their own triangle soup; make sure merging them
      // (what the scene does) yields a finite vertex list.
      const flat = geometry.getIndex() ? geometry.toNonIndexed() : geometry
      expect(Number.isFinite(flat.getAttribute('position')?.count ?? NaN), kind).toBe(true)
    }
  })

  it('big metric sizes still build', () => {
    const nut = buildGeneratedPart('nut', { diameter: 24, height: 18, pitch: 3, acrossFlats: 36 })
    expect(nut.getAttribute('position')?.count ?? 0).toBeGreaterThan(1000)
    const bolt = buildGeneratedPart('bolt', { diameter: 24, length: 60, pitch: 3, acrossFlats: 38, headHeight: 15 }, { head: 'hex' })
    expect(bolt.getAttribute('position')?.count ?? 0).toBeGreaterThan(1000)
  })
})
