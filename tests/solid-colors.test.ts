import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SOLID_COLOR,
  SOLID_COLOR_PRESETS,
  solidColorOf,
} from '../src/renderer/features/geometry/solidColors'

describe('solid part colors', () => {
  it('uses the chosen colour, or the default colour when none is chosen', () => {
    expect(solidColorOf({ color: '#e05a5a' })).toBe('#e05a5a')
    expect(solidColorOf({})).toBe(DEFAULT_SOLID_COLOR)
  })

  it('offers a palette with material colours and extra swatches, without duplicates', () => {
    expect(SOLID_COLOR_PRESETS.length).toBeGreaterThan(10)
    expect(new Set(SOLID_COLOR_PRESETS).size).toBe(SOLID_COLOR_PRESETS.length)
    expect(SOLID_COLOR_PRESETS).toContain('#e05a5a')
    expect(SOLID_COLOR_PRESETS).toContain('#9aa4b2')
  })
})
