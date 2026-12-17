import { describe, expect, it } from 'vitest'
import { BoxGeometry } from 'three'
import { applyTabAndSlot, cutVent } from '../src/renderer/features/geometry/sheetTools'
import { surfaceBounds } from '../src/renderer/features/geometry/surfaceOps'

const triangles = (geometry: { index: { count: number } | null; getAttribute: (name: string) => { count: number } | undefined }) => (
  geometry.index ? geometry.index.count / 3 : (geometry.getAttribute('position')?.count ?? 0) / 3
)

describe('sheet metal tools', () => {
  it('cuts a row of vent slots through the chosen face', () => {
    const source = new BoxGeometry(20, 10, 30)
    const result = cutVent(source, { axis: 'y', length: 8, width: 12, slats: 4, slotWidth: 1.5 })
    expect(triangles(result)).toBeGreaterThan(triangles(source))
    const before = surfaceBounds(source)
    const after = surfaceBounds(result)
    expect(after.max[1] - after.min[1]).toBeCloseTo(before.max[1] - before.min[1], 1)
    expect(after.max[0] - after.min[0]).toBeCloseTo(before.max[0] - before.min[0], 1)
    expect(after.max[2] - after.min[2]).toBeCloseTo(before.max[2] - before.min[2], 1)
  })

  it('rejects invalid vent sizes', () => {
    const source = new BoxGeometry(20, 10, 30)
    expect(() => cutVent(source, { axis: 'y', length: 0, width: 12, slats: 4, slotWidth: 1.5 })).toThrow()
    expect(() => cutVent(source, { axis: 'y', length: 8, width: 12, slats: 0, slotWidth: 1.5 })).toThrow()
    expect(() => cutVent(source, { axis: 'y', length: 8, width: 12, slats: 4, slotWidth: -1 })).toThrow()
  })

  it('adds tabs to one body and matching slots into the other body', () => {
    const tabSource = new BoxGeometry(20, 10, 30)
    const slotSource = new BoxGeometry(20, 4, 30)
    const frame = { position: [0, 0, 0] as [number, number, number], scale: [1, 1, 1] as [number, number, number] }
    const result = applyTabAndSlot({
      tabGeometry: tabSource,
      tabFrame: frame,
      slotGeometry: slotSource,
      slotFrame: { position: [0, 12, 0], scale: [1, 1, 1] },
      params: { axis: 'y', side: 'positive', targetId: 'slot', count: 3, tabWidth: 4, tabLength: 5, clearance: 0.3 },
    })
    const before = surfaceBounds(tabSource)
    const after = surfaceBounds(result.tab)
    expect(after.max[1]).toBeCloseTo(before.max[1] + 5, 2)
    expect(after.min[1]).toBeCloseTo(before.min[1], 2)
    expect(triangles(result.tab)).toBeGreaterThan(triangles(tabSource))
    expect(result.slot).not.toBeNull()
    expect(triangles(result.slot!)).toBeGreaterThan(triangles(slotSource))
    const slotBounds = surfaceBounds(result.slot!)
    expect(slotBounds.max[1] - slotBounds.min[1]).toBeCloseTo(4, 2)
  })

  it('makes only tabs when there is no target body', () => {
    const tabSource = new BoxGeometry(20, 10, 30)
    const result = applyTabAndSlot({
      tabGeometry: tabSource,
      tabFrame: { position: [0, 0, 0], scale: [1, 1, 1] },
      slotGeometry: null,
      slotFrame: null,
      params: { axis: 'y', side: 'negative', targetId: null, count: 2, tabWidth: 3, tabLength: 4, clearance: 0 },
    })
    expect(result.slot).toBeNull()
    const bounds = surfaceBounds(result.tab)
    expect(bounds.min[1]).toBeCloseTo(surfaceBounds(tabSource).min[1] - 4, 2)
  })

  it('keeps a row of wide tabs inside the body edge', () => {
    const tabSource = new BoxGeometry(20, 10, 30)
    const result = applyTabAndSlot({
      tabGeometry: tabSource,
      tabFrame: { position: [0, 0, 0], scale: [1, 1, 1] },
      slotGeometry: null,
      slotFrame: null,
      params: { axis: 'y', side: 'positive', targetId: null, count: 3, tabWidth: 100, tabLength: 5, clearance: 0 },
    })
    const before = surfaceBounds(tabSource)
    const after = surfaceBounds(result.tab)
    expect(after.min[0]).toBeCloseTo(before.min[0], 1)
    expect(after.max[0]).toBeCloseTo(before.max[0], 1)
    expect(after.min[2]).toBeCloseTo(before.min[2], 1)
    expect(after.max[2]).toBeCloseTo(before.max[2], 1)
  })

  it('rejects invalid tab sizes', () => {
    const tabSource = new BoxGeometry(20, 10, 30)
    const frame = { position: [0, 0, 0] as [number, number, number], scale: [1, 1, 1] as [number, number, number] }
    expect(() => applyTabAndSlot({
      tabGeometry: tabSource, tabFrame: frame, slotGeometry: null, slotFrame: null,
      params: { axis: 'y', side: 'positive', targetId: null, count: 0, tabWidth: 4, tabLength: 5, clearance: 0 },
    })).toThrow()
  })
})
