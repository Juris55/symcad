import { describe, expect, it } from 'vitest'
import {
  constrainCollinear, constrainConcentric, constrainFix, constrainMidpoint,
} from '../src/renderer/features/sketch/constraints'
import { translateEntity } from '../src/renderer/features/sketch/geometry'
import { buildGeneratedPart, GENERATED_PARAM_KEYS } from '../src/renderer/features/geometry/standardParts'
import { paramResources } from '../src/renderer/i18n/params'
import { commandResources } from '../src/renderer/i18n/commands'
import { partResources } from '../src/renderer/i18n/parts'
import type { SketchEntity } from '../src/renderer/features/sketch/types'

const languages = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const
const line = (id: string, ax: number, ay: number, bx: number, by: number): SketchEntity =>
  ({ id, kind: 'line', a: { x: ax, y: ay }, b: { x: bx, y: by } })
const circle = (id: string, x: number, y: number, r: number): SketchEntity =>
  ({ id, kind: 'circle', center: { x, y }, radius: r })

describe('SolidCraft-style sketch constraints', () => {
  it('makes two circles concentric', () => {
    const result = constrainConcentric([circle('c1', 5, 7, 10), circle('c2', 20, -3, 4)], 'c1', 'c2')
    expect(result.error).toBeUndefined()
    const second = result.entities?.find((entity) => entity.id === 'c2')
    expect(second?.kind === 'circle' && second.center).toEqual({ x: 5, y: 7 })
    expect(second?.kind === 'circle' && second.radius).toBe(4)
    expect(constrainConcentric([line('l1', 0, 0, 5, 0), circle('c1', 0, 0, 2)], 'l1', 'c1').error).toBe('need_circles')
  })

  it('puts a second line on the same infinite line', () => {
    const result = constrainCollinear([line('l1', 0, 0, 10, 10), line('l2', 20, 25, 26, 28)], 'l1', 'l2')
    const second = result.entities?.find((entity) => entity.id === 'l2')
    expect(second?.kind).toBe('line')
    if (second?.kind !== 'line') return
    // Both endpoints lie on y = x.
    expect(second.a.y).toBeCloseTo(second.a.x, 6)
    expect(second.b.y).toBeCloseTo(second.b.x, 6)
    const original = 6.7082
    expect(Math.hypot(second.b.x - second.a.x, second.b.y - second.a.y)).toBeCloseTo(original, 2)
  })

  it('moves a point onto the midpoint of a line', () => {
    const point: SketchEntity = { id: 'p1', kind: 'point', at: { x: 0, y: 0 } }
    const result = constrainMidpoint([point, line('l1', 10, 20, 30, 40)], 'p1', 'l1')
    const moved = result.entities?.find((entity) => entity.id === 'p1')
    expect(moved?.kind === 'point' && moved.at).toEqual({ x: 20, y: 30 })
    // A line first moves by its midpoint, keeping length and direction.
    const result2 = constrainMidpoint([line('l2', 0, 0, 2, 0), line('l1', 10, 0, 20, 0)], 'l2', 'l1')
    const movedLine = result2.entities?.find((entity) => entity.id === 'l2')
    expect(movedLine?.kind === 'line' && movedLine.a).toEqual({ x: 14, y: 0 })
    expect(movedLine?.kind === 'line' && movedLine.b).toEqual({ x: 16, y: 0 })
  })

  it('fixes an entity so translation leaves it in place', () => {
    const result = constrainFix([line('l1', 0, 0, 10, 0)], 'l1')
    const fixed = result.entities?.[0]
    expect(fixed?.fixed).toBe(true)
    const translated = translateEntity(fixed!, { x: 5, y: 5 })
    expect(translated.kind === 'line' && translated.a).toEqual({ x: 0, y: 0 })
  })
})

describe('SolidCraft-style coil spring part', () => {
  it('builds a helical spring with the requested bounds', () => {
    expect(GENERATED_PARAM_KEYS.coil).toEqual(['coilDiameter', 'wire', 'length', 'turns'])
    const geometry = buildGeneratedPart('coil', { coilDiameter: 20, wire: 2, length: 40, turns: 8 })
    geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    expect(box.max.y - box.min.y).toBeCloseTo(40, 1)
    expect((box.max.x - box.min.x) / 2).toBeLessThanOrEqual(10.001)
    expect((box.max.z - box.min.z) / 2).toBeLessThanOrEqual(10.001)
    expect(geometry.getAttribute('position').count).toBeGreaterThan(100)
  })

  it('has translations for every new label in all eight languages', () => {
    for (const language of languages) {
      for (const key of ['constrainConcentric', 'constrainCollinear', 'constrainMidpoint', 'constrainFix', 'coil']) {
        expect(commandResources[language][key]?.trim().length, `${language}:${key}`).toBeGreaterThan(1)
      }
      for (const key of ['p_coil_diameter', 'p_wire_diameter', 'p_turns']) {
        expect(paramResources[language][key]?.trim().length, `${language}:${key}`).toBeGreaterThan(1)
      }
      expect(partResources[language].sk_constraint_need_circles?.trim().length, language).toBeGreaterThan(5)
    }
  })
})
