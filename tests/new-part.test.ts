import { describe, expect, it } from 'vitest'
import { defaultPart, parseSymCadDocument } from '../src/renderer/features/geometry/model'

const document = (extra: Record<string, unknown>) => JSON.stringify({
  format: 'symcad',
  version: 1,
  name: 'Jauna detaļa',
  part: defaultPart,
  meshes: [],
  sketches: [],
  ...extra,
})

describe('new part document', () => {
  it('remembers that a new part has no demo body', () => {
    expect(parseSymCadDocument(document({ partVisible: false })).partVisible).toBe(false)
  })

  it('keeps old documents compatible and shows their saved body', () => {
    expect(parseSymCadDocument(document({})).partVisible).toBe(true)
  })
})
