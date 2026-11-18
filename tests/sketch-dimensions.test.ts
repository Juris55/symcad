import { describe, expect, it } from 'vitest'
import { applyDimension, alignEdgeReference, measureDimension, pickReference, refPoint } from '../src/renderer/features/sketch/edit'
import { mirrorEntity, mirrorPoint } from '../src/renderer/features/sketch/geometry'
import { makeEntity } from '../src/renderer/features/sketch/operations'
import type { SketchDimension, SketchEntity } from '../src/renderer/features/sketch/types'

const rect = (cx: number, cy: number, w: number, h: number): SketchEntity => ({
  id: 'rect',
  kind: 'polyline',
  closed: true,
  points: [
    { x: cx - w / 2, y: cy - h / 2 },
    { x: cx + w / 2, y: cy - h / 2 },
    { x: cx + w / 2, y: cy + h / 2 },
    { x: cx - w / 2, y: cy + h / 2 },
  ],
})

const circle = (cx: number, cy: number, r: number): SketchEntity => ({ id: 'circle', kind: 'circle', center: { x: cx, y: cy }, radius: r })

const centreOfRect = (entity: SketchEntity) => {
  if (entity.kind !== 'polyline') throw new Error('not polyline')
  const xs = entity.points.map((point) => point.x)
  const ys = entity.points.map((point) => point.y)
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
}

describe('sketch dimensions on a centred rectangle', () => {
  it('moves the circle, not the rectangle, when the distance is driven', () => {
    let entities = [rect(0, 0, 80, 60), circle(0, 0, 5)]
    // Distance from the right edge of the rectangle to the circle centre.
    const first = pickReference(entities, { x: 40, y: 0 }, 0.5)
    const second = pickReference(entities, { x: 0, y: 0 }, 0.5)
    expect(first).not.toBeNull()
    expect(second).not.toBeNull()
    const dimension: SketchDimension = {
      id: 'dim', kind: 'linear', points: [{ x: 40, y: 0 }, { x: 0, y: 0 }], value: 40,
      refs: [first!, second!],
    }
    const applied = applyDimension(entities, dimension, 45)
    entities = applied.entities
    const rectangle = entities.find((entity) => entity.id === 'rect')!
    const movedCircle = entities.find((entity) => entity.id === 'circle')!
    // The rectangle keeps its centre exactly at the origin.
    expect(centreOfRect(rectangle).x).toBeCloseTo(0, 6)
    expect(centreOfRect(rectangle).y).toBeCloseTo(0, 6)
    // The circle slid along the measured axis to the new distance.
    if (movedCircle.kind !== 'circle') throw new Error('circle lost')
    expect(movedCircle.center.y).toBeCloseTo(0, 6)
    expect(Math.abs(movedCircle.center.x - 40)).toBeCloseTo(45, 6)
    // The label follows the geometry.
    expect(measureDimension(applied.dimension, entities).value).toBeCloseTo(45, 6)
  })

  it('measures from a rectangle side perpendicular to a circle centre', () => {
    const entities = [rect(0, 0, 80, 60), circle(0, -5, 4)]
    const raw = pickReference(entities, { x: 40, y: 20 }, 1)!
    const aligned = alignEdgeReference(entities, raw, { x: 0, y: -5 })
    const foot = refPoint(entities, aligned)!
    expect(foot.x).toBeCloseTo(40, 6)
    expect(foot.y).toBeCloseTo(-5, 6)
    const dimension: SketchDimension = {
      id: 'dim-side', kind: 'linear', points: [{ x: 40, y: -5 }, { x: 0, y: -5 }], value: 40,
      refs: [aligned, { entity: 'circle', anchor: 'center' }],
    }
    const applied = applyDimension(entities, dimension, 15)
    const moved = applied.entities.find((entity) => entity.id === 'circle')!
    if (moved.kind !== 'circle') throw new Error('circle lost')
    // 15 mm from the right side, still on the same horizontal line.
    expect(moved.center.x).toBeCloseTo(25, 6)
    expect(moved.center.y).toBeCloseTo(-5, 6)
    expect(measureDimension(applied.dimension, applied.entities).value).toBeCloseTo(15, 6)
  })

  it('keeps a rectangle made from its centre centred when its width is typed', () => {
    const options = { sides: 6, teeth: 20, text: 'T', textHeight: 8 }
    const rectangle = makeEntity('rectCenter', [{ x: 0, y: 0 }, { x: 40, y: 30 }], options)!
    let entities = [rectangle, circle(0, 0, 4)]
    const startEdge = pickReference(entities, { x: -40, y: 0 }, 1)!
    const endEdge = pickReference(entities, { x: 40, y: 0 }, 1)!
    const dimension: SketchDimension = {
      id: 'dim-width', kind: 'linear', points: [{ x: -40, y: 0 }, { x: 40, y: 0 }], value: 80,
      refs: [startEdge, endEdge],
    }
    const applied = applyDimension(entities, dimension, 100)
    entities = applied.entities
    const updated = entities.find((entity) => entity.kind === 'polyline')!
    if (updated.kind !== 'polyline') throw new Error('rectangle lost')
    const xs = updated.points.map((point) => point.x)
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(100, 6)
    // The centre stays exactly on the sketch origin.
    expect(centreOfRect(updated).x).toBeCloseTo(0, 6)
    expect(centreOfRect(updated).y).toBeCloseTo(0, 6)
    expect(updated.centered).toBe(true)
  })

  it('binds a click on the rim to the circle, not a nearby edge', () => {
    const entities = [rect(0, 0, 80, 60), circle(0, 0, 5)]
    const ref = pickReference(entities, { x: 4.9, y: 0 }, 1)
    expect(ref?.entity).toBe('circle')
    expect(ref?.anchor).toBe('center')
  })

  it('keeps a mirrored circle at exactly the same size', () => {
    const source = circle(20, 5, 7.5)
    const copy = mirrorEntity(source, { x: 0, y: -50 }, { x: 0, y: 50 })
    if (copy.kind !== 'circle' || source.kind !== 'circle') throw new Error('not circle')
    expect(copy.radius).toBe(source.radius)
    expect(copy.id).not.toBe(source.id)
    expect(copy.center.x).toBeCloseTo(-20, 6)
    expect(copy.center.y).toBeCloseTo(5, 6)
  })

  it('mirrors dimension anchors so labels stay on the mirrored part', () => {
    const point = mirrorPoint({ x: 12, y: 4 }, { x: 0, y: 0 }, { x: 0, y: 10 })
    expect(point.x).toBeCloseTo(-12, 6)
    expect(point.y).toBeCloseTo(4, 6)
  })
})
