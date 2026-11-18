import { describe, expect, it } from 'vitest'
import { useSolidFeatureStore } from '../src/renderer/store/useSolidFeatureStore'

/**
 * The yellow seat circle must switch a mouth off and back on. The same mouth can
 * be stored under a slightly different id (a re-detection rounds its centre a
 * hair else) and seatSkipped matches the nearest record, so a leftover "off"
 * record kept the seat off after switching it on.
 */
describe('per-hole seat switch', () => {
  const toggle = (id: string) => useSolidFeatureStore.getState().toggleRimOff(id)

  it('clears every record for the mouth when switched back on', () => {
    useSolidFeatureStore.setState({ rimOff: {} })
    toggle('mouth-1000:2000:top')
    expect(useSolidFeatureStore.getState().rimOff).toEqual({ 'mouth-1000:2000:top': true })
    toggle('mouth-1000:2000:top')
    // Switched on: the map is empty, not { id: false } (which still matched).
    expect(useSolidFeatureStore.getState().rimOff).toEqual({})
  })

  it('heals records stored under a slightly different id', () => {
    useSolidFeatureStore.setState({ rimOff: { 'mouth-1000:2000:top': true } })
    // A re-detection produced 1006:2003 for the same mouth; switching it on must
    // drop the stale record too, or the seat never comes back.
    toggle('mouth-1006:2003:top')
    expect(useSolidFeatureStore.getState().rimOff).toEqual({})
  })

  it('keeps other holes and the other face untouched', () => {
    useSolidFeatureStore.setState({ rimOff: {
      'mouth-1000:2000:top': true,
      'mouth-1000:2000:bottom': true,
      'mouth-25000:0:top': true,
    } })
    toggle('mouth-1006:2003:top')
    expect(useSolidFeatureStore.getState().rimOff).toEqual({
      'mouth-1000:2000:bottom': true,
      'mouth-25000:0:top': true,
    })
  })

  it('keeps only switched-off mouths when the whole map is replaced', () => {
    useSolidFeatureStore.setState({ rimOff: { 'mouth-1:2:top': true } })
    useSolidFeatureStore.getState().setRimOff({ 'mouth-1:2:top': false, 'mouth-3:4:top': true })
    expect(useSolidFeatureStore.getState().rimOff).toEqual({ 'mouth-3:4:top': true })
  })
})
