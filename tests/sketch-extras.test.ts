import { describe, expect, it } from 'vitest'
import { traceImageToLines, type RasterImage } from '../src/renderer/features/sketch/sketchExtras'
import { applyDimension, measureDimension } from '../src/renderer/features/sketch/edit'
import { useSketchStore } from '../src/renderer/store/useSketchStore'
import { defaultPart, parseSymCadDocument, serializeSymCadDocument } from '../src/renderer/features/geometry/model'
import type { LineEntity, SavedSketch, SketchDimension, SketchEntity, SketchPicture } from '../src/renderer/features/sketch/types'

function raster(width: number, height: number, isDark: (x: number, y: number) => boolean): RasterImage {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4
      const value = isDark(x, y) ? 0 : 255
      data[index] = value
      data[index + 1] = value
      data[index + 2] = value
      data[index + 3] = 255
    }
  }
  return { width, height, data }
}

describe('Sketch Picture AutoTrace', () => {
  it('traces a hollow square into closed outline and inner lines', () => {
    const picture = raster(16, 16, (x, y) => x === 2 || x === 13 || y === 2 || y === 13)
    const lines = traceImageToLines(picture, { widthMm: 64, minLength: 0.2 })
    expect(lines.length).toBeGreaterThanOrEqual(8)
    expect(lines.every((line) => line.kind === 'line')).toBe(true)
    expect(lines.every((line) => line.id.startsWith('trace-'))).toBe(true)
    const xs = lines.flatMap((line) => [line.a.x, line.b.x])
    const ys = lines.flatMap((line) => [line.a.y, line.b.y])
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(-32)
    expect(Math.max(...xs)).toBeLessThanOrEqual(32)
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(-32)
    expect(Math.max(...ys)).toBeLessThanOrEqual(32)
    // Straight 10-cell runs of the border are 40 mm at 4 mm per cell.
    const lengths = lines.map((line) => Math.hypot(line.b.x - line.a.x, line.b.y - line.a.y))
    expect(lengths.filter((length) => Math.abs(length - 40) < 2).length).toBeGreaterThanOrEqual(4)
    expect(Math.max(...lengths)).toBeGreaterThanOrEqual(40)
  })

  it('returns nothing for a blank picture', () => {
    const blank = raster(24, 24, () => false)
    expect(traceImageToLines(blank)).toHaveLength(0)
  })

  it('honours the line cap', () => {
    const picture = raster(32, 32, (x, y) => x % 4 === 1 || y % 4 === 1)
    expect(traceImageToLines(picture, { maxLines: 5 })).toHaveLength(5)
  })

  it('skips duplicates on a repeated trace and keeps ids unique across images', () => {
    const firstPicture = raster(16, 16, (x, y) => x === 2 || x === 13 || y === 2 || y === 13)
    const first = traceImageToLines(firstPicture, { widthMm: 64, minLength: 0.2 })
    expect(first.length).toBeGreaterThan(0)
    expect(new Set(first.map((line) => line.id)).size).toBe(first.length)

    const repeated = traceImageToLines(firstPicture, { widthMm: 64, minLength: 0.2, existing: first })
    expect(repeated).toHaveLength(0)

    const secondPicture = raster(16, 16, (x, y) => x === 5 || x === 10 || y === 5 || y === 10)
    const second = traceImageToLines(secondPicture, { widthMm: 64, minLength: 0.2, existing: first })
    expect(second.length).toBeGreaterThan(0)
    const allIds = [...first, ...second].map((line) => line.id)
    expect(new Set(allIds).size).toBe(allIds.length)

    const existingLine: LineEntity = { id: 'trace-1', kind: 'line', a: { x: -100, y: 0 }, b: { x: -90, y: 0 } }
    const reserved = traceImageToLines(firstPicture, { widthMm: 64, minLength: 0.2, existing: [existingLine] })
    expect(reserved.length).toBe(first.length)
    expect(reserved.some((line) => line.id === 'trace-1')).toBe(false)
    expect(new Set(reserved.map((line) => line.id)).size).toBe(reserved.length)
  })
})

describe('Sketch Picture is saved with the sketch', () => {
  const picture: SketchPicture = { dataUrl: 'data:image/png;base64,AAAA', width: 8, height: 6, mmWidth: 50 }

  it('keeps the picture when the sketch is closed and reopened', () => {
    const store = useSketchStore
    store.getState().clearAll()
    store.getState().open('select', 'xz')
    store.getState().addEntities([{ id: 'l1', kind: 'line', construction: false, a: { x: 0, y: 0 }, b: { x: 10, y: 0 } }])
    store.getState().setPicture(picture)
    store.getState().close()
    const id = store.getState().saved[0]?.id
    expect(id).toBeTruthy()
    expect(store.getState().saved[0].picture).toEqual(picture)
    expect(store.getState().picture).toBeNull()

    store.getState().openSaved(id!)
    expect(store.getState().picture).toEqual(picture)
    expect(store.getState().entities).toHaveLength(1)

    // Removing the picture before closing clears it from the saved sketch.
    store.getState().setPicture(null)
    store.getState().close()
    expect(store.getState().saved[0].picture).toBeUndefined()
    store.getState().clearAll()
  })

  it('saves a sketch that only holds a picture', () => {
    const store = useSketchStore
    store.getState().clearAll()
    store.getState().open('select', 'xz')
    store.getState().setPicture(picture)
    store.getState().close()
    expect(store.getState().saved).toHaveLength(1)
    expect(store.getState().saved[0].picture).toEqual(picture)
    store.getState().clearAll()
  })

  it('writes the picture into the document and restores it on read', () => {
    const saved = [{ id: 'sk-1', name: 'Sketch 1', plane: 'xz' as const, offset: 0, entities: [], dimensions: [], picture }]
    const text = serializeSymCadDocument({ name: 'With picture', part: defaultPart, sketches: saved })
    const parsed = parseSymCadDocument(text)
    expect(parsed.sketches?.[0].picture).toEqual(picture)
  })

  it('drops a broken picture instead of failing the document', () => {
    const bad: SavedSketch[] = [{ id: 'sk-1', name: 'Sketch 1', plane: 'xz', offset: 0, entities: [], dimensions: [], picture: { dataUrl: 'javascript:alert(1)', width: -1, height: 0, mmWidth: 0 } }]
    const text = serializeSymCadDocument({ name: 'Bad picture', part: defaultPart, sketches: bad })
    const parsed = parseSymCadDocument(text)
    expect(parsed.sketches?.[0].picture).toBeUndefined()
  })
})

describe('dimension orientation lock', () => {
  const line: LineEntity = { id: 'l1', kind: 'line', a: { x: 0, y: 0 }, b: { x: 30, y: 40 } }
  const dimension: SketchDimension = {
    id: 'd1', kind: 'linear', points: [{ x: 0, y: 0 }, { x: 30, y: 40 }], value: 50,
    refs: [{ entity: 'l1', anchor: 'a' }, { entity: 'l1', anchor: 'b' }],
  }

  it('measures only the locked axis', () => {
    const horizontal = measureDimension({ ...dimension, orientLock: 'horizontal' }, [line])
    expect(horizontal.value).toBeCloseTo(30)
    expect(horizontal.points[1]).toEqual({ x: 30, y: 0 })
    const vertical = measureDimension({ ...dimension, orientLock: 'vertical' }, [line])
    expect(vertical.value).toBeCloseTo(40)
    expect(vertical.points[1]).toEqual({ x: 0, y: 40 })
  })

  it('stretches geometry along the locked axis when the value changes', () => {
    const entities: SketchEntity[] = [line]
    const horizontal = applyDimension(entities, { ...dimension, orientLock: 'horizontal' }, 60)
    const changed = horizontal.entities[0] as LineEntity
    expect(changed.a).toEqual({ x: 0, y: 0 })
    expect(changed.b.x).toBeCloseTo(60)
    expect(changed.b.y).toBeCloseTo(40)
    expect(horizontal.dimension.value).toBeCloseTo(60)
    const vertical = applyDimension(entities, { ...dimension, orientLock: 'vertical' }, 25)
    const verticalLine = vertical.entities[0] as LineEntity
    expect(verticalLine.b.x).toBeCloseTo(30)
    expect(verticalLine.b.y).toBeCloseTo(25)
  })
})
