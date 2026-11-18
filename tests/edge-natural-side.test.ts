import { beforeEach, describe, expect, it } from 'vitest'
import { useSolidFeatureStore } from '../src/renderer/store/useSolidFeatureStore'

/**
 * Picking an edge sets its natural side (cavity/concave = inner), unless the
 * user pressed the global Ārējā/Iekšējā button first — that is an explicit mode
 * and later picks must inherit it (0.13.59 behaviour).
 */
describe('solid feature edge side defaults', () => {
  beforeEach(() => {
    useSolidFeatureStore.setState({ selected: [], sides: {}, sideOverride: false })
  })

  it('keeps the natural side of a freshly picked edge', () => {
    useSolidFeatureStore.getState().toggleSelected('edge-9', 'inner')
    expect(useSolidFeatureStore.getState().sides).toEqual({ 'edge-9': 'inner' })
    useSolidFeatureStore.getState().toggleSelected('edge-3', 'outer')
    expect(useSolidFeatureStore.getState().sides).toEqual({ 'edge-9': 'inner', 'edge-3': 'outer' })
  })

  it('does not set a side on deselect, so reselecting keeps the choice', () => {
    useSolidFeatureStore.getState().toggleSelected('edge-9', 'inner')
    useSolidFeatureStore.getState().toggleSelected('edge-9', 'outer')
    expect(useSolidFeatureStore.getState().selected).toEqual([])
    expect(useSolidFeatureStore.getState().sides).toEqual({ 'edge-9': 'inner' })
    useSolidFeatureStore.getState().toggleSelected('edge-9', 'inner')
    expect(useSolidFeatureStore.getState().sides).toEqual({ 'edge-9': 'inner' })
  })

  it('lets an explicit global side win for edges picked later', () => {
    useSolidFeatureStore.getState().setSideOverride(true, 'inner')
    useSolidFeatureStore.getState().toggleSelected('edge-3', 'outer')
    expect(useSolidFeatureStore.getState().sides).toEqual({ 'edge-3': 'inner' })
    expect(useSolidFeatureStore.getState().selected).toEqual(['edge-3'])
  })

  it('overrides a saved per-edge side once the global button is pressed', () => {
    useSolidFeatureStore.setState({ selected: [], sides: { 'edge-3': 'outer' }, sideOverride: false, overrideSide: null })
    useSolidFeatureStore.getState().setSideOverride(true, 'inner')
    useSolidFeatureStore.getState().toggleSelected('edge-3', 'outer')
    expect(useSolidFeatureStore.getState().sides).toEqual({ 'edge-3': 'inner' })
  })
})
