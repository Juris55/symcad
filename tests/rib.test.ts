import { describe, expect, it } from 'vitest'
import { buildGeneratedPart, GENERATED_DEFAULTS, GENERATED_PARAM_KEYS, PARAM_LABEL_KEYS } from '../src/renderer/features/geometry/standardParts'
import { commandResources } from '../src/renderer/i18n/commands'
import { paramResources } from '../src/renderer/i18n/params'

const languages = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const

describe('SolidCraft-style Rib feature', () => {
  it('builds a triangular rib with the requested length, height and thickness', () => {
    expect(GENERATED_DEFAULTS.rib).toEqual({ ribLength: 30, ribHeight: 25, thickness: 6 })
    expect(GENERATED_PARAM_KEYS.rib).toEqual(['ribLength', 'ribHeight', 'thickness'])
    expect(PARAM_LABEL_KEYS.ribLength).toBe('ui.p_rib_length')
    expect(PARAM_LABEL_KEYS.ribHeight).toBe('ui.p_rib_height')
    const geometry = buildGeneratedPart('rib', { ribLength: 30, ribHeight: 25, thickness: 6 })
    geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    expect(box.max.x - box.min.x).toBeCloseTo(30, 4)
    expect(box.max.y - box.min.y).toBeCloseTo(25, 4)
    expect(box.max.z - box.min.z).toBeCloseTo(6, 4)
    expect(box.min.y).toBeCloseTo(0, 4)
    expect(box.max.z).toBeCloseTo(3, 4)
    expect(box.min.z).toBeCloseTo(-3, 4)
    expect(geometry.getAttribute('position').count).toBeGreaterThan(10)
  })

  it('keeps the rib standing on the bed and centred in thickness', () => {
    const geometry = buildGeneratedPart('rib', { ribLength: 12, ribHeight: 18, thickness: 4 })
    geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    expect(box.min.y).toBeCloseTo(0, 4)
    expect(box.min.z).toBeCloseTo(-2, 4)
    expect(box.max.z).toBeCloseTo(2, 4)
    // The triangle is thinner at the top: the top vertices do not reach the far end.
    const position = geometry.getAttribute('position')
    let topMaxX = 0
    for (let index = 0; index < position.count; index += 1) {
      if (position.getY(index) > 17) topMaxX = Math.max(topMaxX, position.getX(index))
    }
    expect(topMaxX).toBeLessThan(12)
  })

  it('has Rib name and parameter labels in all eight languages', () => {
    for (const language of languages) {
      expect(commandResources[language].rib?.trim().length, language).toBeGreaterThan(1)
      expect(paramResources[language].p_rib_length?.trim().length, language).toBeGreaterThan(1)
      expect(paramResources[language].p_rib_height?.trim().length, language).toBeGreaterThan(1)
    }
    expect(commandResources.lv.rib).toBe('Riba')
    expect(commandResources.en.rib).toBe('Rib')
  })
})
