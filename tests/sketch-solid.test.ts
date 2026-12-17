import { describe, expect, it } from 'vitest'
import { buildSketchSolid } from '../src/renderer/features/sketch/solid'
import { sketchResources } from '../src/renderer/i18n/sketch'
import type { SketchEntity } from '../src/renderer/features/sketch/types'

const options = { depth: 20, angle: 360, axis: 'y' as const, symmetric: false }

const rect = (id: string, x0: number, y0: number, x1: number, y1: number): SketchEntity => ({
  id,
  kind: 'polyline',
  points: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }],
  closed: true,
})

const path = (): SketchEntity => ({ id: 'path', kind: 'line', a: { x: -80, y: -60 }, b: { x: 80, y: -60 } })

const vertices = (result: ReturnType<typeof buildSketchSolid>) => result.geometry!.getAttribute('position').count

const circle = (count: number): SketchEntity => ({
  id: 'dense',
  kind: 'polyline',
  points: Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2
    return { x: Math.cos(angle) * 20, y: Math.sin(angle) * 20 }
  }),
  closed: true,
})

describe('sketch solids: sweep, revolve, loft', () => {
  it('builds a sweep along an open line', () => {
    const result = buildSketchSolid([rect('r', -10, 0, 10, 20), path()], 'xz', 0, 'sweep', options)
    expect(result.error).toBeUndefined()
    expect(vertices(result)).toBeGreaterThan(100)
    const box = result.geometry!.boundingBox!
    expect(box.max.x - box.min.x).toBeGreaterThan(20 / 25)
  })

  it('builds a revolve of a profile beside the axis', () => {
    const result = buildSketchSolid([rect('r', 10, 0, 30, 20)], 'xz', 0, 'revolve', options)
    expect(result.error).toBeUndefined()
    const box = result.geometry!.boundingBox!
    expect(box.max.x).toBeCloseTo(30 / 25, 3)
    expect(box.min.x).toBeCloseTo(-30 / 25, 3)
  })

  it('builds a revolve cut profile with the same shape as revolve', () => {
    const result = buildSketchSolid([rect('r', 10, 0, 30, 20)], 'xz', 0, 'revolveCut', options)
    expect(result.error).toBeUndefined()
    const box = result.geometry!.boundingBox!
    expect(box.max.x).toBeCloseTo(30 / 25, 3)
    expect(box.min.x).toBeCloseTo(-30 / 25, 3)
  })

  it('builds a loft between two profiles', () => {
    const result = buildSketchSolid([rect('a', -40, -40, -20, -20), rect('b', 20, 20, 40, 40)], 'xz', 0, 'loft', options)
    expect(result.error).toBeUndefined()
    expect(vertices(result)).toBeGreaterThan(500)
  })

  it('reports a missing profile, path and second loop with their own codes', () => {
    expect(buildSketchSolid([], 'xz', 0, 'sweep', options).error).toBe('no_profile')
    expect(buildSketchSolid([rect('r', 0, 0, 10, 10)], 'xz', 0, 'sweep', options).error).toBe('sweep_path')
    expect(buildSketchSolid([rect('r', 0, 0, 10, 10)], 'xz', 0, 'loft', options).error).toBe('loft_loops')
  })

  it('refuses a revolve profile that crosses the axis', () => {
    expect(buildSketchSolid([rect('r', -20, 0, 20, 20)], 'xz', 0, 'revolve', options).error).toBe('axis_cross')
  })

  it('keeps a dense sweep bounded and fast', () => {
    const started = Date.now()
    const result = buildSketchSolid([circle(3000), path()], 'xz', 0, 'sweep', options)
    const elapsed = Date.now() - started
    expect(result.error).toBeUndefined()
    expect(elapsed).toBeLessThan(3000)
    expect(vertices(result)).toBeLessThan(450000)
  })
})

describe('sketch solid errors in all eight languages', () => {
  const keys = [
    'sk_no_profile', 'sk_sweep_path', 'sk_loft_loops', 'sk_construction_only',
    'sk_axis_cross', 'sk_build_failed', 'sk_solid_failed',
    'sk_err_detail_no_profile', 'sk_err_detail_construction_only', 'sk_err_detail_sweep_path',
    'sk_err_detail_loft_loops', 'sk_err_detail_axis_cross', 'sk_err_detail_build_failed',
  ] as const
  const languages = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const

  it('has every message in every language', () => {
    for (const language of languages) {
      const dictionary = sketchResources[language] as Record<string, string>
      for (const key of keys) {
        expect(dictionary[key], `${language}.${key}`).toBeTruthy()
      }
    }
  })

  it('does not fall back to English for the error texts', () => {
    for (const language of languages.filter((entry) => entry !== 'en')) {
      const dictionary = sketchResources[language] as Record<string, string>
      for (const key of ['sk_axis_cross', 'sk_build_failed', 'sk_solid_failed', 'sk_err_detail_axis_cross']) {
        expect(dictionary[key], `${language}.${key}`).not.toBe(sketchResources.en[key as keyof typeof sketchResources.en])
      }
    }
  })
})
