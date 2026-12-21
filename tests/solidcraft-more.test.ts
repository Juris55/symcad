import { describe, expect, it } from 'vitest'
import { constrainPointOnLine, constrainSymmetry } from '../src/renderer/features/sketch/constraints'
import { buildGeneratedPart, GENERATED_PARAM_KEYS } from '../src/renderer/features/geometry/standardParts'
import { paramResources } from '../src/renderer/i18n/params'
import { commandResources } from '../src/renderer/i18n/commands'
import type { SketchEntity } from '../src/renderer/features/sketch/types'

const languages = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const
const line = (id: string, ax: number, ay: number, bx: number, by: number): SketchEntity =>
  ({ id, kind: 'line', a: { x: ax, y: ay }, b: { x: bx, y: by } })

describe('SolidCraft-style constraints: symmetry and point on line', () => {
  it('mirrors a circle across a vertical axis', () => {
    const circle: SketchEntity = { id: 'c1', kind: 'circle', center: { x: 10, y: 4 }, radius: 3 }
    const target: SketchEntity = { id: 'c2', kind: 'circle', center: { x: 0, y: 0 }, radius: 5 }
    const axis = line('axis', 0, -10, 0, 10)
    const result = constrainSymmetry([circle, target, axis], 'c1', 'c2', 'axis')
    expect(result.error).toBeUndefined()
    const mirrored = result.entities?.find((entity) => entity.id === 'c2')
    expect(mirrored?.kind === 'circle' && mirrored.center).toEqual({ x: -10, y: 4 })
    expect(mirrored?.kind === 'circle' && mirrored.radius).toBe(5)
  })

  it('mirrors a line across a diagonal axis', () => {
    const source = line('l1', 0, 0, 2, 0)
    const target = line('l2', 5, 5, 6, 5)
    const axis = line('axis', 0, 0, 10, 10)
    const result = constrainSymmetry([source, target, axis], 'l1', 'l2', 'axis')
    const mirrored = result.entities?.find((entity) => entity.id === 'l2')
    expect(mirrored?.kind).toBe('line')
    if (mirrored?.kind !== 'line') return
    expect(mirrored.a.x).toBeCloseTo(0, 5)
    expect(mirrored.a.y).toBeCloseTo(0, 5)
    expect(mirrored.b.x).toBeCloseTo(0, 5)
    expect(mirrored.b.y).toBeCloseTo(2, 5)
  })

  it('slides a point and a line endpoint onto a line', () => {
    const point: SketchEntity = { id: 'p1', kind: 'point', at: { x: 4, y: 6 } }
    const axis = line('axis', 0, 0, 10, 0)
    const result = constrainPointOnLine([point, axis], 'p1', 'axis')
    const moved = result.entities?.find((entity) => entity.id === 'p1')
    expect(moved?.kind === 'point' && moved.at).toEqual({ x: 4, y: 0 })

    const result2 = constrainPointOnLine([line('l1', 1, 5, 9, 2), line('axis', 0, 0, 0, 10)], 'l1', 'axis')
    const movedLine = result2.entities?.find((entity) => entity.id === 'l1')
    expect(movedLine?.kind === 'line' && movedLine.a).toEqual({ x: 0, y: 5 })
    expect(movedLine?.kind === 'line' && movedLine.b).toEqual({ x: 9, y: 2 })
    expect(constrainPointOnLine([point, point], 'p1', 'p1').error).toBe('need_lines')
  })
})

describe('SolidCraft-style spline shaft part', () => {
  it('builds a spline shaft with the requested diameter and length', () => {
    expect(GENERATED_PARAM_KEYS.splineShaft).toEqual(['splineTeeth', 'splineMajor', 'splineMinor', 'length'])
    const geometry = buildGeneratedPart('splineShaft', { splineTeeth: 8, splineMajor: 28, splineMinor: 23, length: 40 })
    geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    expect(box.max.y - box.min.y).toBeCloseTo(40, 1)
    expect(box.max.x - box.min.x).toBeCloseTo(28, 0)
    expect(box.max.z - box.min.z).toBeCloseTo(28, 0)
    expect(geometry.getAttribute('position').count).toBeGreaterThan(100)
  })

  it('has translations for every new label in all eight languages', () => {
    for (const language of languages) {
      for (const key of ['constrainSymmetry', 'constrainPointOnLine', 'splineShaft']) {
        expect(commandResources[language][key]?.trim().length, `${language}:${key}`).toBeGreaterThan(1)
      }
      for (const key of ['p_spline_teeth', 'p_spline_major', 'p_spline_minor']) {
        expect(paramResources[language][key]?.trim().length, `${language}:${key}`).toBeGreaterThan(1)
      }
    }
  })
})
