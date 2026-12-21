import { PDF_FONT_BASE64 } from './pdfFontData'

/**
 * Minimal reader for the bundled DejaVu Sans subset used by vector PDF
 * drawings. PDF viewers map two-byte CIDs to glyph ids through /CIDToGIDMap,
 * so the sheet text only needs the glyph id and advance width for each
 * character. This avoids the WinAnsi limit of the standard PDF fonts and
 * keeps Latvian, Russian, Ukrainian and Kazakh text intact.
 */
export interface PdfFont {
  data: Uint8Array
  name: string
  unitsPerEm: number
  ascent: number
  descent: number
  capHeight: number
  bbox: [number, number, number, number]
  glyphFor(codePoint: number): number
  advance(glyphId: number): number
}

interface TableRecord {
  offset: number
  length: number
}

function parseFont(): PdfFont {
  const binary = atob(PDF_FONT_BASE64)
  const data = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) data[index] = binary.charCodeAt(index)
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const u16 = (offset: number) => view.getUint16(offset)
  const i16 = (offset: number) => view.getInt16(offset)
  const u32 = (offset: number) => view.getUint32(offset)

  const tables = new Map<string, TableRecord>()
  const tableCount = u16(4)
  for (let index = 0; index < tableCount; index += 1) {
    const record = 12 + index * 16
    let tag = ''
    for (let letter = 0; letter < 4; letter += 1) tag += String.fromCharCode(data[record + letter])
    tables.set(tag, { offset: u32(record + 8), length: u32(record + 12) })
  }
  const table = (tag: string) => {
    const found = tables.get(tag)
    if (!found) throw new Error(`PDF font table missing: ${tag}`)
    return found
  }

  const head = table('head')
  const hhea = table('hhea')
  const maxp = table('maxp')
  const hmtx = table('hmtx')
  const cmap = table('cmap')
  const unitsPerEm = u16(head.offset + 18)
  const bbox: [number, number, number, number] = [
    i16(head.offset + 36), i16(head.offset + 38), i16(head.offset + 40), i16(head.offset + 42),
  ]
  const ascent = i16(hhea.offset + 4)
  const descent = i16(hhea.offset + 6)
  const metricCount = u16(hhea.offset + 34)
  const maxGlyphs = u16(maxp.offset + 4)

  const advance = (glyphId: number) => {
    if (glyphId >= maxGlyphs) return 0
    return u16(hmtx.offset + Math.min(glyphId, metricCount - 1) * 4)
  }

  // Prefer a full Unicode (format 12) subtable, otherwise the BMP format 4.
  let subtable: { offset: number; format: number } | null = null
  const cmapCount = u16(cmap.offset + 2)
  for (let index = 0; index < cmapCount; index += 1) {
    const record = cmap.offset + 4 + index * 8
    const platform = u16(record)
    const encoding = u16(record + 2)
    const offset = cmap.offset + u32(record + 4)
    const format = u16(offset)
    if (format === 12 && ((platform === 3 && encoding === 10) || platform === 0)) {
      subtable = { offset, format }
      break
    }
    if (format === 4 && !subtable && ((platform === 3 && encoding === 1) || platform === 0)) {
      subtable = { offset, format }
    }
  }
  if (!subtable) throw new Error('PDF font has no usable cmap')

  const glyphFor = (codePoint: number): number => {
    if (subtable!.format === 12) {
      const groups = u32(subtable!.offset + 12)
      for (let index = 0; index < groups; index += 1) {
        const pos = subtable!.offset + 16 + index * 12
        const start = u32(pos)
        const end = u32(pos + 4)
        if (codePoint >= start && codePoint <= end) return u32(pos + 8) + (codePoint - start)
      }
      return 0
    }
    if (codePoint > 0xffff) return 0
    const segmentCount = u16(subtable!.offset + 6) / 2
    const endCodes = subtable!.offset + 14
    const startCodes = endCodes + segmentCount * 2 + 2
    const deltas = startCodes + segmentCount * 2
    const rangeOffsets = deltas + segmentCount * 2
    for (let index = 0; index < segmentCount; index += 1) {
      const end = u16(endCodes + index * 2)
      if (codePoint > end) continue
      const start = u16(startCodes + index * 2)
      if (codePoint < start) return 0
      const delta = i16(deltas + index * 2)
      const range = u16(rangeOffsets + index * 2)
      if (range === 0) return (codePoint + delta) & 0xffff
      const address = rangeOffsets + index * 2 + range + (codePoint - start) * 2
      const glyph = u16(address)
      return glyph === 0 ? 0 : (glyph + delta) & 0xffff
    }
    return 0
  }

  return {
    data, name: 'DejaVuSans', unitsPerEm, ascent, descent,
    capHeight: Math.round(unitsPerEm * 0.729), bbox, glyphFor, advance,
  }
}

let cached: PdfFont | null = null

export function pdfFont(): PdfFont {
  if (!cached) cached = parseFont()
  return cached
}

/** Two-byte big-endian glyph ids and width in font units for one text run. */
export function encodePdfText(font: PdfFont, text: string): { hex: string; width: number; glyphs: number[]; chars: number[] } {
  const glyphs: number[] = []
  const chars: number[] = []
  let hex = ''
  let width = 0
  for (const character of text) {
    let codePoint = character.codePointAt(0) ?? 32
    if (codePoint === 10 || codePoint === 13) codePoint = 32
    let glyphId = font.glyphFor(codePoint)
    if (!glyphId && codePoint !== 32) {
      codePoint = 63 // '?': the bundled subset does not contain this character
      glyphId = font.glyphFor(codePoint)
    }
    glyphs.push(glyphId)
    chars.push(codePoint)
    width += font.advance(glyphId)
    hex += glyphId.toString(16).padStart(4, '0').toUpperCase()
  }
  return { hex, width, glyphs, chars }
}
