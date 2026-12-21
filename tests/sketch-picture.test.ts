import { describe, expect, it } from 'vitest'
import { defaultPart, parseSymCadDocument, serializeSymCadDocument } from '../src/renderer/features/geometry/model'
import type { SavedSketch } from '../src/renderer/features/sketch/types'

describe('sketch picture / AutoTrace visibility persistence', () => {
  const picture = {
    dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    width: 100,
    height: 50,
    mmWidth: 80,
  }

  it('saves and restores hidden state and opacity', () => {
    const sketches: SavedSketch[] = [{
      id: 'sk-1', name: 'Sketch 1', plane: 'xz', offset: 0, entities: [], dimensions: [],
      picture: { ...picture, visible: false, opacity: 0.2 },
    }]
    const parsed = parseSymCadDocument(serializeSymCadDocument({ name: 'Part', part: defaultPart, sketches }))
    expect(parsed.sketches?.[0].picture).toMatchObject({ visible: false, opacity: 0.2, mmWidth: 80 })
  })

  it('defaults older pictures to visible with no explicit opacity', () => {
    const sketches: SavedSketch[] = [{
      id: 'sk-1', name: 'Sketch 1', plane: 'xz', offset: 0, entities: [], dimensions: [],
      picture: { ...picture } as SavedSketch['picture'],
    }]
    const parsed = parseSymCadDocument(serializeSymCadDocument({ name: 'Part', part: defaultPart, sketches }))
    expect(parsed.sketches?.[0].picture?.visible).toBeUndefined()
    expect(parsed.sketches?.[0].picture?.opacity).toBeUndefined()
  })

  it('clamps opacity into the visible range', () => {
    const sketches: SavedSketch[] = [{
      id: 'sk-1', name: 'Sketch 1', plane: 'xz', offset: 0, entities: [], dimensions: [],
      picture: { ...picture, opacity: 5 },
    }]
    const parsed = parseSymCadDocument(serializeSymCadDocument({ name: 'Part', part: defaultPart, sketches }))
    expect(parsed.sketches?.[0].picture?.opacity).toBe(1)
  })
})
