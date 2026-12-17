import { describe, expect, it } from 'vitest'
import { applyDimension, entityFieldValue, measureDimension, setEntityField } from '../src/renderer/features/sketch/edit'
import { dimensionLabel } from '../src/renderer/features/sketch/geometry'
import type { SketchDimension, SketchEntity } from '../src/renderer/features/sketch/types'
import {
  entityAnchor,
  entityLength,
  linearPatternCopies,
  scaleEntityLength,
  virtualSharp,
} from '../src/renderer/features/sketch/videoTools'

const line = (id: string, ax: number, ay: number, bx: number, by: number): SketchEntity => ({
  id, kind: 'line', a: { x: ax, y: ay }, b: { x: bx, y: by },
})

describe('sketch video tools', () => {
  it('measures path length for lines, circles, arcs and polylines', () => {
    expect(entityLength(line('l', 0, 0, 3, 4))).toBeCloseTo(5)
    expect(entityLength({ id: 'c', kind: 'circle', center: { x: 0, y: 0 }, radius: 10 })).toBeCloseTo(2 * Math.PI * 10)
    expect(entityLength({ id: 'a', kind: 'arc', center: { x: 0, y: 0 }, radius: 10, startAngle: 0, endAngle: 90 })).toBeCloseTo(Math.PI * 5)
    // A CCW arc that wraps through 0° is a 20° arc, not 340°.
    expect(entityLength({ id: 'aw', kind: 'arc', center: { x: 0, y: 0 }, radius: 10, startAngle: 170, endAngle: -170 })).toBeCloseTo(10 * (20 * Math.PI / 180))
    expect(entityLength({ id: 'p', kind: 'polyline', closed: false, points: [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 4 }] })).toBeCloseTo(7)
  })

  it('scales an entity so its path length matches the typed value', () => {
    const scaled = scaleEntityLength(line('l', 0, 0, 3, 4), 10)
    expect(scaled?.kind).toBe('line')
    if (scaled?.kind === 'line') expect(entityLength(scaled)).toBeCloseTo(10)
    const circle = scaleEntityLength({ id: 'c', kind: 'circle', center: { x: 0, y: 0 }, radius: 10 }, 2 * Math.PI * 25)
    expect(circle?.kind === 'circle' && circle.radius).toBeCloseTo(25)
    const wrapped = scaleEntityLength(
      { id: 'aw', kind: 'arc', center: { x: 0, y: 0 }, radius: 10, startAngle: 170, endAngle: -170 },
      20 * (20 * Math.PI / 180),
    )
    expect(wrapped?.kind === 'arc' && wrapped.radius).toBeCloseTo(20)
    expect(scaleEntityLength(line('l', 0, 0, 3, 4), 0)).toBeNull()
  })

  it('reports and applies a wrapped arc sweep counter-clockwise', () => {
    const arc: SketchEntity = { id: 'aw', kind: 'arc', center: { x: 0, y: 0 }, radius: 10, startAngle: 170, endAngle: -170 }
    expect(entityFieldValue(arc, 'angle')).toBeCloseTo(20)
    const widened = setEntityField(arc, 'angle', 90)
    expect(widened?.kind === 'arc' && entityFieldValue(widened, 'angle')).toBeCloseTo(90)
  })

  it('applies and re-measures a path length dimension', () => {
    const entities = [line('l', 0, 0, 30, 40)]
    const dimension: SketchDimension = {
      id: 'd', kind: 'path', points: [entityAnchor(entities[0])], value: 50,
      refs: [{ entity: 'l', anchor: 'edge' }],
    }
    const applied = applyDimension(entities, dimension, 100)
    const updated = applied.entities[0]
    expect(updated.kind === 'line' && entityLength(updated)).toBeCloseTo(100)
    const measured = measureDimension(applied.dimension, applied.entities)
    expect(measured.value).toBeCloseTo(100)
    expect(dimensionLabel({ ...measured, value: 100 }, 2, 'mm')).toBe('L 100.00 mm')
  })

  it('finds virtual sharp points for line-line, line-circle and circle-circle', () => {
    const a = line('a', 0, 0, 10, 0)
    const b = line('b', 10, 10, 10, 20)
    expect(virtualSharp([a, b], 'a', 'b', { x: 10, y: 0 })).toEqual({ x: 10, y: 0 })
    const circle: SketchEntity = { id: 'c', kind: 'circle', center: { x: 0, y: 0 }, radius: 5 }
    const tangent = line('t', -10, 5, 10, 5)
    const hit = virtualSharp([circle, tangent], 'c', 't', { x: 0, y: 5 })
    expect(hit?.x).toBeCloseTo(0)
    expect(hit?.y).toBeCloseTo(5)
    const c2: SketchEntity = { id: 'c2', kind: 'circle', center: { x: 8, y: 0 }, radius: 5 }
    const cross = virtualSharp([circle, c2], 'c', 'c2', { x: 4, y: 3 })
    expect(cross?.x).toBeCloseTo(4)
    expect(Math.abs(cross?.y ?? 0)).toBeCloseTo(3)
    expect(virtualSharp([line('p', 0, 0, 10, 0), line('q', 0, 5, 10, 5)], 'p', 'q', { x: 0, y: 0 })).toBeNull()
  })

  it('creates linear pattern copies at the requested spacing', () => {
    const source = line('l', 0, 0, 5, 0)
    const copies = linearPatternCopies([source], { x: 0, y: 0 }, { x: 10, y: 0 }, 4, 20)
    expect(copies).toHaveLength(3)
    const xs = copies.map((copy) => (copy.kind === 'line' ? copy.a.x : NaN))
    expect(xs).toEqual([20, 40, 60])
    expect(new Set(copies.map((copy) => copy.id)).size).toBe(3)
    expect(linearPatternCopies([source], { x: 0, y: 0 }, { x: 0, y: 0 }, 4, 20)).toEqual([])
  })

  it('dimensions the angle of a line to the horizontal axis, with a doubled option', () => {
    const entities = [line('l', 0, 0, 10, 0)]
    const dimension: SketchDimension = {
      id: 'd', kind: 'angle', points: [{ x: 10, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 }],
      value: 0, refs: [{ entity: 'l', anchor: 'edge' }], doubled: true,
    }
    const applied = applyDimension(entities, dimension, 30)
    const rotated = applied.entities[0]
    const angle = rotated.kind === 'line' ? Math.atan2(rotated.b.y - rotated.a.y, rotated.b.x - rotated.a.x) * (180 / Math.PI) : NaN
    expect(angle).toBeCloseTo(30)
    const measured = measureDimension(applied.dimension, applied.entities)
    expect(measured.value).toBeCloseTo(30)
    expect(dimensionLabel(measured, 2, 'mm')).toBe('2× 30.0°')
  })
})
