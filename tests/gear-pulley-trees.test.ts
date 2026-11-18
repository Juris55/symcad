import { describe, expect, it } from 'vitest'
import { gearTreeFeatures, pulleyTreeFeatures, rebuildFromFeatures } from '../src/renderer/features/geometry/featureTree'

describe('gear and pulley trees', () => {
  it('all 8 gear trees build', () => {
    for (const kind of ['spur','helical','internal','bevel','worm','planetary','rack','hypoid'] as const) {
      const geometry = rebuildFromFeatures(gearTreeFeatures(kind))
      const count = geometry.getAttribute('position').count
      expect(count, kind).toBeGreaterThan(300)
    }
  }, 60000)
  it('all 3 pulley trees build', () => {
    for (const kind of ['timing40','v3','v5'] as const) {
      const geometry = rebuildFromFeatures(pulleyTreeFeatures(kind))
      expect(geometry.getAttribute('position').count, kind).toBeGreaterThan(1000)
    }
  }, 60000)
})
