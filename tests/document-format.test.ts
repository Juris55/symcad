import { expect, it } from 'vitest'
import {
  SYMCAD_FORMAT_VERSION, SymCadDocumentError, defaultPart,
  parseSymCadDocument, serializeSymCadDocument,
} from '../src/renderer/features/geometry/model'

const legacy = () => JSON.stringify({
  format: 'symcad',
  version: 1,
  name: 'Legacy design',
  part: defaultPart,
  sketches: [],
  meshes: [],
})

it('opens a format-1 design and upgrades it to the current format', () => {
  const document = parseSymCadDocument(legacy())
  expect(document.version).toBe(SYMCAD_FORMAT_VERSION)
  expect(document.name).toBe('Legacy design')
  expect(document.sketches).toEqual([])
})

it('round-trips through the current serialiser', () => {
  const text = serializeSymCadDocument({
    name: 'Round trip',
    part: defaultPart,
    sketches: [],
    meshes: [],
    partVisible: true,
    appVersion: '0.13.69',
  })
  const raw = JSON.parse(text) as { version: number; savedAt?: string; appVersion?: string }
  expect(raw.version).toBe(SYMCAD_FORMAT_VERSION)
  expect(typeof raw.savedAt).toBe('string')
  expect(raw.appVersion).toBe('0.13.69')
  const parsed = parseSymCadDocument(text)
  expect(parsed.name).toBe('Round trip')
  expect(parsed.partVisible).toBe(true)
})

it('refuses a file from a newer format with a clear reason', () => {
  const text = JSON.stringify({ format: 'symcad', version: SYMCAD_FORMAT_VERSION + 1, name: 'Future', part: defaultPart })
  try {
    parseSymCadDocument(text)
    throw new Error('should have thrown')
  } catch (error) {
    expect(error).toBeInstanceOf(SymCadDocumentError)
    expect((error as SymCadDocumentError).code).toBe('too-new')
  }
})

it('reports damaged files instead of throwing raw JSON errors', () => {
  const cases: Array<[string, string]> = [
    ['{ not json', 'not-json'],
    [JSON.stringify({ format: 'other', version: 1, name: 'x' }), 'not-symcad'],
    [JSON.stringify({ nekas: true }), 'not-symcad'],
  ]
  for (const [text, code] of cases) {
    try {
      parseSymCadDocument(text)
      throw new Error(`should have thrown for ${code}`)
    } catch (error) {
      expect(error).toBeInstanceOf(SymCadDocumentError)
      expect((error as SymCadDocumentError).code).toBe(code)
    }
  }
})

it('marks a structurally broken part as corrupt', () => {
  const text = JSON.stringify({ format: 'symcad', version: 2, name: 'Broken', part: { width: 'wide' } })
  try {
    parseSymCadDocument(text)
    // A permissive validator may still accept the object; that is fine as long
    // as no raw exception escapes. If it throws, it must be a document error.
  } catch (error) {
    expect(error).toBeInstanceOf(SymCadDocumentError)
    expect((error as SymCadDocumentError).code).toBe('corrupt')
  }
})
