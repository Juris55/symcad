import { BoxGeometry, CylinderGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { exportStep, importStep } from '../src/renderer/features/exchange/step'
import { exportIges, importIges } from '../src/renderer/features/exchange/iges'
import { fitResult, iso2768, isoLimit, recommendedFits } from '../src/renderer/features/geometry/fits'
import { FASTENERS, fastenerGeometry, fastenersOf } from '../src/renderer/features/geometry/fasteners'
import { solvePoses } from '../src/renderer/features/assembly/kinematics'
import { analyzeStatic } from '../src/renderer/features/analysis/fea'
import { bestPrintOrientation } from '../src/renderer/features/analysis/printability'
import { adaptFeatureTree, baseDimensions, repairFeatureTree } from '../src/renderer/features/geometry/stableFeatures'
import { configurationDiff, designTableCsv, newConfiguration, parseDesignTableCsv } from '../src/renderer/features/geometry/configurations'
import { buildErgonomicHandle } from '../src/renderer/features/geometry/surfacing'
import { EXAMPLE_SCRIPT, runScript } from '../src/renderer/features/scripting/scripting'
import { LocalHistory, compareSnapshots, summarizeDocument } from '../src/renderer/features/versioning/localHistory'
import { runAssistantCommand } from '../src/renderer/features/ai/assistantCommands'
import { buildDrawingSheet, bomToCsv, drawingToDxf, drawingToPdf, drawingToPdfPages, drawingToSvg } from '../src/renderer/features/drawings/technical'
import { encodePdfText, pdfFont } from '../src/renderer/features/drawings/pdfFont'
import { mergedResources } from '../src/renderer/i18n'
import type { FeatureOp } from '../src/renderer/features/geometry/featureTree'
import { APP_VERSION } from '../src/renderer/utils/appVersion'

const box = () => new BoxGeometry(20, 10, 30)

const ops: FeatureOp[] = [
  { id: 'base', kind: 'base', params: { width: 80, height: 20, depth: 50 } },
  { id: 'hole', kind: 'hole', params: { x: 20, z: 0, diameter: 6, depth: 999 } },
]

describe('STEP and IGES exchange', () => {
  it('writes a faceted B-Rep STEP that reads back with triangles', () => {
    const step = exportStep([{ name: 'Box', geometry: box() }], { name: 'Test' })
    expect(step).toContain('FACETED_BREP')
    expect(step).toContain('POLY_LOOP')
    const imported = importStep(step)
    expect(imported.geometry.getAttribute('position').count).toBeGreaterThan(0)
  })

  it('writes IGES type 106 paths that read back', () => {
    const iges = exportIges([{ name: 'Box', geometry: box() }], { name: 'Test' })
    expect(iges).toContain('106')
    expect(iges).toContain('6HSymCad')
    expect(iges).toContain(`14HSymCad ${APP_VERSION}`)
    expect(iges).not.toContain('7HSymCad')
    expect(iges).not.toContain('12HSymCad')
    const imported = importIges(iges)
    expect(imported.geometry.getAttribute('position').count).toBeGreaterThan(0)
  })
})

describe('technical drawings', () => {
  it('builds views, a BOM and exports PDF, DXF and CSV', () => {
    const sheet = buildDrawingSheet([{ name: 'Plate', geometry: box(), material: 'S235' }], {
      title: 'Plate', drawingNumber: 'SC-1', paper: 'A3', projection: 'first',
      sections: true, dimensions: true, bom: true, roughness: 3.2, toleranceClass: 'm',
      welding: false, author: 'SymCad',
    })
    expect(sheet.lines.length).toBeGreaterThan(20)
    expect(sheet.bom[0].mass).toBeGreaterThan(0)
    expect(drawingToPdf(sheet).length).toBeGreaterThan(100)
    expect(drawingToDxf(sheet)).toContain('SECTION')
    expect(bomToCsv(sheet.bom)).toContain('Plate')
  })

  it('embeds Unicode glyphs so Latvian, Russian, Ukrainian and Kazakh text stays readable in PDF', () => {
    const title = 'Kaste — Коробка — Коробка — Қорап: ā č š ģ ķ ļ ņ ū ž ә ғ қ ң ө ұ ү һ і ї є ґ ё Ω ₁₂≤≥⌀'
    const sheet = buildDrawingSheet([{ name: 'Detaļa', geometry: box(), material: 'ABS' }], {
      title, drawingNumber: 'SC-7', paper: 'A3', projection: 'first',
      sections: true, dimensions: true, bom: true, roughness: 3.2, toleranceClass: 'm',
      welding: true, author: 'Лариса Їжак',
      revisions: [{ rev: 'A', date: '2026-12-18', description: 'Примечания: қақпақ әөүұңғһіїєґ', author: 'Әлия' }],
    })
    const bytes = drawingToPdf(sheet)
    const text = Buffer.from(bytes).toString('latin1')
    expect(text.startsWith('%PDF-1.4')).toBe(true)
    expect(text).toContain('/Subtype /Type0')
    expect(text).toContain('/FontFile2')
    expect(text).toContain('/ToUnicode')
    expect(text).not.toContain('/WinAnsiEncoding')
    const cmap = text.match(/begincmap[\s\S]*?endcmap/)?.[0] ?? ''
    const mapped = new Set([...cmap.matchAll(/<([0-9A-F]{4})> <([0-9A-F]{4})>/g)].map((match) => match[2]))
    const missing = [...new Set([...title, ...'Лариса ЇжакПримечания: қақпақ әөүұңғһіїєґӘлияDetaļa'])]
      .filter((character) => (character.codePointAt(0) ?? 0) >= 0x80)
      .filter((character) => !mapped.has((character.codePointAt(0) ?? 0).toString(16).padStart(4, '0').toUpperCase()))
    expect(missing).toEqual([])
  })

  it('keeps every Latvian, Russian and engineering character without a fallback', () => {
    const sample = 'AĀBCČDEĒFGĢHIĪJKĶLĻMNŅOPRSŠTUVŪZŽaābcčdeēfgģhiījkķlļmnņoprsštuvūzž'
      + 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя'
      + 'Ω≤≥≈⌀²³₁₂«»„“”—–·±№'
    const run = encodePdfText(pdfFont(), sample)
    expect(run.chars).toEqual([...sample].map((character) => character.codePointAt(0)))
    expect(run.glyphs.every((glyph) => glyph > 0)).toBe(true)
  })

  it('writes one PDF page per sheet with page numbers', () => {
    const options = {
      drawingNumber: 'SC-9', paper: 'A3' as const, projection: 'first' as const,
      sections: true, dimensions: true, bom: true, roughness: 3.2, toleranceClass: 'm' as const,
      welding: false, author: 'SymCad',
    }
    const parts = [
      { name: 'Korpuss', geometry: box(), material: 'ABS' },
      { name: 'Vāciņš', geometry: box(), material: 'ABS' },
    ]
    const total = parts.length + 1
    const sheets = [
      buildDrawingSheet(parts, { ...options, title: 'Kaste', page: { index: 1, total } }),
      ...parts.map((part, index) => buildDrawingSheet([part], {
        ...options, title: `Kaste — ${part.name}`, page: { index: index + 2, total },
      })),
    ]
    expect(sheets[0].texts.some((text) => text.text.includes('Page 1/3'))).toBe(true)
    expect(sheets[1].texts.some((text) => text.text.includes('Page 2/3'))).toBe(true)
    expect(sheets[2].texts.some((text) => text.text.includes('Page 3/3'))).toBe(true)
    const text = Buffer.from(drawingToPdfPages(sheets)).toString('latin1')
    expect(text).toContain('/Count 3')
    expect(text).toContain('/Kids [3 0 R 5 0 R 7 0 R]')
    expect((text.match(/\/Type \/Page\b/g) ?? []).length).toBe(3)
    expect(text).toContain('/F1 9 0 R')
    expect(text).toContain('/FontFile2 12 0 R')
    expect(text).toContain('/ToUnicode 13 0 R')
  })

  it('supports dimension arrow styles and tolerance formats', () => {
    const base = {
      title: 'Plate', drawingNumber: 'SC-1', paper: 'A3' as const, projection: 'first' as const,
      sections: false, dimensions: true, bom: false, roughness: 3.2, toleranceClass: 'm' as const,
      welding: false, author: 'SymCad',
    }
    const part = [{ name: 'Plate', geometry: box(), material: 'S235' }]
    const filled = buildDrawingSheet(part, { ...base, dimensionStyle: { arrow: 'arrow', tolerance: 'symmetric' } })
    expect(filled.polygons.length).toBeGreaterThan(0)
    expect(filled.texts.some((text) => text.layer === 'dim' && /±\d/.test(text.text))).toBe(true)
    expect(filled.texts.filter((text) => text.layer === 'dim').every((text) => text.text.endsWith(' mm'))).toBe(true)
    expect(drawingToSvg(filled)).toContain('<polygon')
    expect(drawingToDxf(filled)).toContain('SOLID')
    expect(Buffer.from(drawingToPdf(filled)).toString('latin1')).toContain(' f Q')

    const open = buildDrawingSheet(part, { ...base, dimensionStyle: { arrow: 'open', tolerance: 'limits' } })
    expect(open.polygons.length).toBe(0)
    const limitTexts = open.texts.filter((text) => text.layer === 'dim').map((text) => text.text)
    expect(limitTexts.some((text) => /^\d+(\.\d+)?$/.test(text))).toBe(true)
    expect(limitTexts.some((text) => text.includes('±'))).toBe(false)

    const tick = buildDrawingSheet(part, { ...base, dimensionStyle: { arrow: 'tick', tolerance: 'basic' } })
    expect(tick.polygons.length).toBe(0)
    const basicTexts = tick.texts.filter((text) => text.layer === 'dim').map((text) => text.text)
    expect(basicTexts.every((text) => !text.includes('±'))).toBe(true)
  })

  it('keeps the nominal precision in stacked limits (12.3 +- 1 shows 13.3 and 11.3)', () => {
    const sheet = buildDrawingSheet([{ name: 'Thin plate', geometry: new BoxGeometry(12.3, 5, 10), material: 'S235' }], {
      title: 'Plate', drawingNumber: 'SC-1', paper: 'A3', projection: 'first',
      sections: false, dimensions: true, bom: false, roughness: 3.2, toleranceClass: 'v', welding: false, author: 'SymCad',
      dimensionStyle: { arrow: 'arrow', tolerance: 'limits' },
    })
    const texts = sheet.texts.filter((text) => text.layer === 'dim').map((text) => text.text)
    expect(texts).toContain('13.3')
    expect(texts.some((text) => text === '11.3 mm')).toBe(true)
    // The 5 mm height uses the 5 mm tolerance band (0.5), not the 12.3 mm one (1).
    expect(texts).toContain('5.5')
    expect(texts.some((text) => text === '4.5 mm')).toBe(true)
  })

  it('supports A2 paper, company/date and an embedded logo in SVG and PDF', () => {
    const jpeg = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAQDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDkKKKK8U/TD//Z'
    const sheet = buildDrawingSheet([{ name: 'Plate', geometry: box(), material: 'S235' }], {
      title: 'Plate', drawingNumber: 'SC-1', paper: 'A2', projection: 'first',
      sections: true, dimensions: true, bom: true, roughness: 3.2, toleranceClass: 'm', welding: false,
      author: 'Jānis Bērziņš', company: 'SIA Paraugs', date: '2026-12-18',
      logo: { dataUrl: `data:image/jpeg;base64,${jpeg}`, pixelWidth: 4, pixelHeight: 2 },
    })
    expect(sheet.width).toBe(594)
    expect(sheet.height).toBe(420)
    expect(sheet.logo?.width).toBeGreaterThan(0)
    expect(sheet.texts.some((text) => text.text === 'SIA Paraugs')).toBe(true)
    expect(sheet.texts.some((text) => text.text.includes('2026-12-18'))).toBe(true)
    const svg = drawingToSvg(sheet)
    expect(svg).toContain('<image ')
    expect(svg).toContain('data:image/jpeg;base64')
    const pdf = Buffer.from(drawingToPdf(sheet)).toString('latin1')
    expect(pdf).toContain('/Subtype /Image')
    expect(pdf).toContain('/Filter /DCTDecode')
    expect(pdf).toContain('/XObject << /Im1')
    expect(pdf).toContain('/Im1 Do')
  })

  it('places dimensions without overlapping each other, view labels or the title block', () => {
    const parts = [
      { name: 'Korpuss', geometry: box(), material: 'ABS' },
      { name: 'Vāciņš', geometry: new BoxGeometry(30, 5, 20), material: 'ABS' },
    ]
    const sheet = buildDrawingSheet(parts, {
      title: 'Kaste', drawingNumber: 'SC-1', paper: 'A3', projection: 'first',
      sections: true, dimensions: true, bom: true, roughness: 3.2, toleranceClass: 'm', welding: true, author: 'SymCad',
      revisions: [{ rev: 'A', date: '2026-12-18', description: 'Test', author: 'SymCad' }],
    })
    const rectOf = (text: { x: number; y: number; text: string; size: number; align?: string }) => {
      const width = text.text.length * text.size * 0.56
      const x1 = text.align === 'center' ? text.x - width / 2 : text.align === 'right' ? text.x - width : text.x
      return { x1, x2: x1 + width, y1: text.y - text.size * 0.25, y2: text.y + text.size }
    }
    const overlap = (a: { x1: number; y1: number; x2: number; y2: number }, b: { x1: number; y1: number; x2: number; y2: number }) =>
      a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1
    const dimTexts = sheet.texts.filter((text) => text.layer === 'dim')
    expect(dimTexts.length).toBeGreaterThanOrEqual(6)
    const dimRects = dimTexts.map(rectOf)
    for (let first = 0; first < dimRects.length; first += 1) {
      for (let second = first + 1; second < dimRects.length; second += 1) {
        expect(overlap(dimRects[first], dimRects[second])).toBe(false)
      }
    }
    const labels = sheet.texts.filter((text) => text.layer === 'note' && ['Front', 'Top', 'Right', 'Section A–A'].includes(text.text))
    expect(labels.length).toBeGreaterThanOrEqual(3)
    for (const dimRect of dimRects) {
      for (const label of labels) expect(overlap(dimRect, rectOf(label))).toBe(false)
      expect(dimRect.x1).toBeGreaterThanOrEqual(10)
      expect(dimRect.x2).toBeLessThanOrEqual(410)
      expect(dimRect.y1).toBeGreaterThanOrEqual(10)
      expect(dimRect.y2).toBeLessThanOrEqual(287)
    }
    const titleBlock = { x1: 230, y1: 10, x2: 410, y2: 10 + 42 + 8 + 7 * 3 + 8 + 6 * 2 }
    for (const dimRect of dimRects) expect(overlap(dimRect, titleBlock)).toBe(false)
  })

  it('collects dimension obstacles from existing sheet texts and lines', () => {
    const sheet = buildDrawingSheet([{ name: 'Korpuss', geometry: box(), material: 'ABS' }], {
      title: 'Kaste', drawingNumber: 'SC-4', paper: 'A3', projection: 'first',
      sections: true, dimensions: true, bom: true, roughness: 3.2, toleranceClass: 'm', welding: true, author: 'SymCad',
      revisions: [{ rev: 'A', date: '2026-12-18', description: 'Test', author: 'SymCad' }],
    })
    const textRect = (text: { x: number; y: number; text: string; size: number; align?: string; rotate?: number }) => {
      const width = text.text.length * text.size * 0.56
      const anchor = text.align === 'center' ? 0.5 : text.align === 'right' ? 1 : 0
      const left = -width * anchor
      const right = left + width
      const bottom = -text.size * 0.25
      const top = text.size
      if (!text.rotate) return { x1: text.x + left, y1: text.y + bottom, x2: text.x + right, y2: text.y + top }
      const angle = (text.rotate * Math.PI) / 180
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const corners = [[left, bottom], [right, bottom], [left, top], [right, top]]
        .map(([x, y]) => [text.x + x * cos - y * sin, text.y + x * sin + y * cos])
      return {
        x1: Math.min(...corners.map(([x]) => x)), y1: Math.min(...corners.map(([, y]) => y)),
        x2: Math.max(...corners.map(([x]) => x)), y2: Math.max(...corners.map(([, y]) => y)),
      }
    }
    const overlap = (a: { x1: number; y1: number; x2: number; y2: number }, b: { x1: number; y1: number; x2: number; y2: number }) =>
      a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1
    const dimTexts = sheet.texts.filter((text) => text.layer === 'dim')
    expect(dimTexts.length).toBeGreaterThanOrEqual(6)
    // Every dimension avoids the texts that were already on the sheet (labels, notes, title block, tables).
    const otherTexts = sheet.texts.filter((text) => text.layer !== 'dim')
    expect(otherTexts.some((text) => text.text.startsWith('Ra '))).toBe(true)
    expect(otherTexts.some((text) => text.text.startsWith('⊥'))).toBe(true)
    for (const dim of dimTexts) {
      for (const other of otherTexts) expect(overlap(textRect(dim), textRect(other))).toBe(false)
    }
    // Dimensions also stay clear of existing note/table/frame lines.
    const lines = sheet.lines.filter((line) => line.layer === 'note' || line.layer === 'table' || line.layer === 'frame')
    expect(lines.length).toBeGreaterThan(10)
    for (const dim of dimTexts) {
      const rect = textRect(dim)
      for (const line of lines) {
        const lineRect = {
          x1: Math.min(line.x1, line.x2), y1: Math.min(line.y1, line.y2),
          x2: Math.max(line.x1, line.x2), y2: Math.max(line.y1, line.y2),
        }
        expect(overlap(rect, lineRect)).toBe(false)
      }
    }
  })

  it('adds aligned dimensions on inclined edges', () => {
    const geometry = new BoxGeometry(20, 10, 30)
    geometry.rotateZ(Math.PI / 6)
    const sheet = buildDrawingSheet([{ name: 'Wedge', geometry, material: 'S235' }], {
      title: 'Wedge', drawingNumber: 'SC-2', paper: 'A3', projection: 'first',
      sections: false, dimensions: true, bom: false, roughness: 3.2, toleranceClass: 'm', welding: false, author: 'SymCad',
      dimensionStyle: { arrow: 'arrow', tolerance: 'basic' },
    })
    const dimTexts = sheet.texts.filter((text) => text.layer === 'dim').map((text) => text.text)
    expect(dimTexts).toContain('20 mm')
    expect(dimTexts).toContain('10 mm')
    const slanted = sheet.lines.filter((line) => line.layer === 'dim'
      && Math.abs(line.x2 - line.x1) > 1 && Math.abs(line.y2 - line.y1) > 1)
    expect(slanted.length).toBeGreaterThan(0)
    expect(sheet.polygons.some((polygon) => polygon.layer === 'dim')).toBe(true)
    // The slanted dimensions must not collide with the axis-aligned box dimensions.
    const rectOf = (text: { x: number; y: number; text: string; size: number }) => {
      const width = text.text.length * text.size * 0.56
      return { x1: text.x - width / 2, x2: text.x + width / 2, y1: text.y - text.size * 0.25, y2: text.y + text.size }
    }
    const dimRects = sheet.texts.filter((text) => text.layer === 'dim').map(rectOf)
    for (let first = 0; first < dimRects.length; first += 1) {
      for (let second = first + 1; second < dimRects.length; second += 1) {
        const a = dimRects[first]
        const b = dimRects[second]
        expect(a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1).toBe(false)
      }
    }
  })

  it('adds diameter and radius dimensions for round features', () => {
    const base = {
      title: 'Round', drawingNumber: 'SC-3', paper: 'A3' as const, projection: 'first' as const,
      sections: false, dimensions: true, bom: false, roughness: 3.2, toleranceClass: 'm' as const,
      welding: false, author: 'SymCad',
      dimensionStyle: { arrow: 'arrow' as const, tolerance: 'basic' as const },
    }
    const full = buildDrawingSheet([{ name: 'Pin', geometry: new CylinderGeometry(10, 10, 20, 32), material: 'S235' }], base)
    expect(full.texts.filter((text) => text.layer === 'dim').map((text) => text.text)).toContain('Ø20 mm')
    expect(full.polygons.some((polygon) => polygon.layer === 'dim')).toBe(true)

    const half = buildDrawingSheet([{ name: 'Half', geometry: new CylinderGeometry(10, 10, 20, 32, 1, false, 0, Math.PI), material: 'S235' }], base)
    expect(half.texts.filter((text) => text.layer === 'dim').map((text) => text.text)).toContain('R10 mm')

    // The tolerance follows the radius nominal (R20 → ±0.2), not the diameter (40 mm → ±0.3).
    const halfTolerance = buildDrawingSheet([{ name: 'Half', geometry: new CylinderGeometry(20, 20, 20, 32, 1, false, 0, Math.PI), material: 'S235' }], {
      ...base, dimensionStyle: { arrow: 'arrow', tolerance: 'symmetric' },
    })
    expect(halfTolerance.texts.filter((text) => text.layer === 'dim').map((text) => text.text)).toContain('R20 ±0.2 mm')

    const ticks = buildDrawingSheet([{ name: 'Pin', geometry: new CylinderGeometry(10, 10, 20, 32), material: 'S235' }], {
      ...base, dimensionStyle: { arrow: 'tick', tolerance: 'symmetric' },
    })
    expect(ticks.polygons.length).toBe(0)
    expect(ticks.texts.filter((text) => text.layer === 'dim').some((text) => text.text.startsWith('Ø20 ±0.2 mm'))).toBe(true)
  })

  it('places the section view inside the frame without covering view labels', () => {
    const sheet = buildDrawingSheet([{ name: 'Handle', geometry: new BoxGeometry(24, 170, 24), material: 'S235' }], {
      title: 'Handle', drawingNumber: 'SC-9', paper: 'A3', projection: 'first', scale: 1,
      sections: true, dimensions: false, bom: true, roughness: 3.2, toleranceClass: 'm', welding: false, author: 'SymCad',
    })
    const section = sheet.lines.filter((line) => line.layer === 'section' || line.layer === 'hatch')
    expect(section.length).toBeGreaterThan(0)
    for (const line of section) {
      expect(Math.min(line.x1, line.x2)).toBeGreaterThanOrEqual(10)
      expect(Math.max(line.x1, line.x2)).toBeLessThanOrEqual(410)
      expect(Math.min(line.y1, line.y2)).toBeGreaterThanOrEqual(10)
      expect(Math.max(line.y1, line.y2)).toBeLessThanOrEqual(287)
    }
    const label = sheet.texts.find((text) => text.text === 'Section A–A')
    expect(label).toBeDefined()
    const width = (label?.text.length ?? 0) * (label?.size ?? 0) * 0.56
    const labelRect = { x1: (label?.x ?? 0) - width / 2, x2: (label?.x ?? 0) + width / 2, y1: (label?.y ?? 0) - 1, y2: (label?.y ?? 0) + (label?.size ?? 0) }
    expect(labelRect.x1).toBeGreaterThanOrEqual(10)
    expect(labelRect.x2).toBeLessThanOrEqual(410)
    expect(labelRect.y1).toBeGreaterThanOrEqual(10)
    expect(labelRect.y2).toBeLessThanOrEqual(287)
    const rightLabel = sheet.texts.find((text) => text.text === 'Right')
    const rightWidth = (rightLabel?.text.length ?? 0) * (rightLabel?.size ?? 0) * 0.56
    const rightRect = { x1: (rightLabel?.x ?? 0) - rightWidth / 2, x2: (rightLabel?.x ?? 0) + rightWidth / 2, y1: (rightLabel?.y ?? 0) - 1, y2: (rightLabel?.y ?? 0) + (rightLabel?.size ?? 0) }
    const overlaps = (a: { x1: number; y1: number; x2: number; y2: number }, b: { x1: number; y1: number; x2: number; y2: number }) =>
      a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1
    expect(overlaps(labelRect, rightRect)).toBe(false)
    const sectionBounds = {
      x1: Math.min(...section.map((line) => Math.min(line.x1, line.x2))),
      x2: Math.max(...section.map((line) => Math.max(line.x1, line.x2))),
      y1: Math.min(...section.map((line) => Math.min(line.y1, line.y2))),
      y2: Math.max(...section.map((line) => Math.max(line.y1, line.y2))),
    }
    expect(overlaps(sectionBounds, rightRect)).toBe(false)
  })

})

describe('fits and standard parts', () => {
  it('resolves ISO 286 limits and the H7/g6 clearance', () => {
    expect(isoLimit(20, 'H', 7, 'hole')?.tolerance).toBeCloseTo(0.021, 3)
    const fit = fitResult(20, 'H7', 'g6')
    expect(fit?.kind).toBe('clearance')
    expect(fit?.minClearance).toBeGreaterThan(0)
    expect(recommendedFits(20).length).toBeGreaterThan(3)
    expect(iso2768(20, 'm')).toBe(0.2)
  })

  it('offers the ISO/DIN catalogue and builds geometry', () => {
    expect(FASTENERS.length).toBeGreaterThan(40)
    const screws = fastenersOf('ISO 4762')
    expect(screws.length).toBeGreaterThan(3)
    expect(fastenerGeometry(screws[0]).getAttribute('position').count).toBeGreaterThan(0)
  })
})

describe('kinematics and FEA', () => {
  it('drives a gear pair through the joint solver', () => {
    const poses = solvePoses([
      {
        id: 'j1', kind: 'gear', driverId: 'a', drivenId: 'b', axis: 'y',
        speed: 90, ratio: 0.5, min: -180, max: 180, phase: 0,
      },
    ], {
      a: { rotation: [0, 0, 0], position: [0, 0, 0] },
      b: { rotation: [0, 0, 0], position: [0, 0, 0] },
    }, 1)
    expect(poses.get('a')?.rotation[1]).toBeCloseTo(90, 1)
    expect(poses.get('b')?.rotation[1]).toBeCloseTo(-45, 1)
  })

  it('runs a static analysis with stress, displacement and safety factor', () => {
    const result = analyzeStatic(box(), { force: 500, direction: 'down', fixture: 'bottom', resolution: 6, material: 'steel' })
    expect(result.elements).toBeGreaterThan(0)
    expect(result.maxStress).toBeGreaterThan(0)
    expect(result.safetyFactor).toBeGreaterThan(0)
  })

  it('recommends a print orientation', () => {
    const orientation = bestPrintOrientation(box())
    expect(orientation.rotation).toHaveLength(3)
    expect(orientation.overhangFraction).toBeGreaterThanOrEqual(0)
  })
})

describe('stable feature tree and configurations', () => {
  it('repairs a tree and follows a new base size', () => {
    const repaired = repairFeatureTree(ops)
    expect(repaired.ops.length).toBe(2)
    const previous = baseDimensions(ops)
    const adapted = adaptFeatureTree(ops, previous, { ...previous, length: previous.length * 2 })
    expect(adapted.ops.find((op) => op.id === 'hole')?.params.x).toBeCloseTo(40, 3)
  })

  it('stores configurations and round-trips a design table', () => {
    const small = newConfiguration('S', { width: 60 })
    const large = newConfiguration('L', { width: 120 })
    expect(configurationDiff(small, large).length).toBeGreaterThan(0)
    const parsed = parseDesignTableCsv(designTableCsv([small, large]))
    expect(parsed).toHaveLength(2)
    expect(parsed[1].params.width).toBe(120)
  })
})

describe('surfacing, scripting, history and the assistant', () => {
  it('builds a G2 handle', () => {
    const geometry = buildErgonomicHandle({ length: 100, radius: 14 })
    expect(geometry.getAttribute('position').count).toBeGreaterThan(100)
  })

  it('runs the example script', () => {
    const result = runScript(EXAMPLE_SCRIPT)
    expect(result.error).toBeUndefined()
    expect(result.meshes).toHaveLength(3)
    expect(result.files.length).toBeGreaterThan(0)
  })

  it('saves, lists and compares checkpoints', () => {
    const store = new Map<string, string>()
    const history = new LocalHistory('Test', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value) },
      removeItem: (key: string) => { store.delete(key) },
    })
    const contents = JSON.stringify({ name: 'Test', meshes: [], sketches: [], configurations: [] })
    const saved = history.add('First', contents)
    expect(saved).not.toBeNull()
    expect(history.list()).toHaveLength(1)
    const summary = summarizeDocument(contents)
    expect(summary.meshes).toBe(0)
    expect(compareSnapshots(saved!, { ...saved!, contents, summary }).length).toBe(0)
  })

  it('creates a parametric sketch from text', () => {
    const result = runAssistantCommand('Skice: taisnstūris 80x50, augstums 10', { meshes: [] })
    expect(result.kind).toBe('sketch')
  })
})

describe('translations', () => {
  it('has the advanced tools translated in all eight languages', () => {
    for (const language of ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const) {
      const ui = mergedResources[language].translation.ui as Record<string, string>
      expect(ui.adv_title.length).toBeGreaterThan(0)
      expect(ui.adv_tab_history.length).toBeGreaterThan(0)
      expect(ui.adv_fit_use_sliding.length).toBeGreaterThan(0)
    }
  })
})
