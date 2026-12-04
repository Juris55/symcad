import { describe, expect, it } from 'vitest'
import {
  cutLayout, cutPlanHtml, cutSequence, cutSheetSvg, sheetEdgeSide, sheetOffcuts,
  DEFAULT_CUT_LAYOUT, type CutLayoutTexts,
} from '../src/renderer/features/manufacturing/cutLayout'
import type { CutServicePart } from '../src/renderer/features/manufacturing/cutService'

const part = (code: string, width: number, height: number, quantity = 1, grain = false): CutServicePart => ({
  code,
  nameKey: 'ui.part_shelf',
  width,
  height,
  thickness: 18,
  quantity,
  material: 'melamine',
  edge: { front: 0.6, back: 0.6, left: 0, right: 0 },
  edgeLength: 0,
  area: 0,
  grain,
})

const texts: CutLayoutTexts = {
  title: 'Sheet layout', sheet: 'Sheet', material: 'Material', thickness: 'Thickness',
  finished: 'Finished size', cut: 'Cut size', sequence: 'Cut sequence', trim: 'Trim', rip: 'Rip cut',
  crosscut: 'Crosscut', row: 'Row', grain: 'Grain along the sheet', allowance: 'Allowance',
  oversize: 'Part is larger than the sheet', code: 'Code', name: 'Name',
  edge: 'ABS', abs: 'ABS edges', offcuts: 'Offcuts', legend: 'Legend',
  legendEdge: 'Red strip and letter — band this edge', legendRotated: 'R — the piece is turned',
  legendQr: 'QR — sticker position', rotated: 'Turned', labelHint: 'Apply the QR label in the marked corner.',
  piecesLabel: 'pieces', usedLabel: 'used',
}

const name = () => 'Shelf'

describe('format-saw cutting layout', () => {
  it('adds the allowance to width and length and expands quantities', () => {
    const plan = cutLayout([part('A', 560, 720, 2)], { allowanceWidth: 15, allowanceHeight: 15 })
    expect(plan.pieceCount).toBe(2)
    expect(plan.pieces[0].cutWidth).toBe(575)
    expect(plan.pieces[0].cutHeight).toBe(735)
    expect(plan.sheets).toHaveLength(1)
    expect(plan.sheets[0].rows).toHaveLength(1)
    expect(plan.sheets[0].rows[0].widths).toEqual([735, 735])
    expect(plan.sheets[0].rows[0].height).toBe(575)
  })

  it('keeps every piece inside the trimmed sheet without overlaps', () => {
    const plan = cutLayout([
      part('A', 560, 720, 6),
      part('B', 300, 400, 2),
      part('C', 1200, 300, 1),
    ], { sheetWidth: 2440, sheetHeight: 1220, allowanceWidth: 10, allowanceHeight: 10 })
    expect(plan.sheets.length).toBeGreaterThan(1)
    for (const sheet of plan.sheets) {
      const { trim, sheetWidth, sheetHeight } = { trim: plan.options.trim, sheetWidth: sheet.width, sheetHeight: sheet.height }
      for (const piece of sheet.placements) {
        expect(piece.x).toBeGreaterThanOrEqual(trim)
        expect(piece.y).toBeGreaterThanOrEqual(trim)
        expect(piece.x + piece.width).toBeLessThanOrEqual(sheetWidth - trim + 0.001)
        expect(piece.y + piece.height).toBeLessThanOrEqual(sheetHeight - trim + 0.001)
      }
      for (let a = 0; a < sheet.placements.length; a += 1) {
        for (let b = a + 1; b < sheet.placements.length; b += 1) {
          const first = sheet.placements[a]
          const second = sheet.placements[b]
          const overlap = first.x < second.x + second.width && second.x < first.x + first.width
            && first.y < second.y + second.height && second.y < first.y + first.height
          expect(overlap, `${first.code}/${second.code}`).toBe(false)
        }
      }
    }
  })

  it('draws the sheet, rows, grain arrows and both sizes on the SVG', () => {
    const plan = cutLayout([part('A', 560, 720, 1, true)], { allowanceWidth: 10, allowanceHeight: 10 })
    const svg = cutSheetSvg(plan.sheets[0], plan.options, name, texts)
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('720 × 560')
    expect(svg).toContain('730 × 570')
    expect(svg).toContain('l -20 -9')
    expect(svg).toContain('<rect')
    expect(cutSheetSvg(plan.sheets[0], { ...plan.options, grain: false }, name, texts)).not.toContain('l -20 -9')
  })

  it('numbers trim, rip and crosscut steps for the saw', () => {
    const plan = cutLayout([part('A', 560, 720, 2), part('B', 300, 400)], { allowanceWidth: 10, allowanceHeight: 10 })
    const sequence = cutSequence(plan.sheets[0], plan.options, texts)
    expect(sequence[0]).toMatch(/Trim: 10 mm/)
    expect(sequence.some((line) => /Rip cut R1/.test(line))).toBe(true)
    expect(sequence.some((line) => /Crosscut R1: 730 \+ 730 \+ 410 mm/.test(line))).toBe(true)
  })

  it('prints one A4 page per sheet with the drawing, sequence and table', () => {
    const plan = cutLayout([part('A', 560, 720, 2)], { allowanceWidth: 15, allowanceHeight: 15 })
    const html = cutPlanHtml(plan, name, texts)
    expect(html).toContain('@page')
    expect(html).toContain('size:A4')
    expect(html).toContain('<svg')
    expect(html).toContain('Rip cut R1')
    expect(html).toContain('735 × 575')
    expect(html).toContain('720 × 560')
    expect(html).toContain('+15 / +15')
    expect((html.match(/class="page"/g) || []).length).toBe(plan.sheets.length)
  })

  it('reports a part that cannot fit the chosen sheet instead of dropping it silently', () => {
    const plan = cutLayout([part('HUGE', 3000, 500)], { sheetWidth: 2440, sheetHeight: 1220 })
    expect(plan.sheets).toHaveLength(0)
    expect(plan.oversized).toHaveLength(1)
    expect(plan.oversized[0].code).toBe('HUGE')
    expect(cutPlanHtml(plan, name, texts)).toContain('Part is larger than the sheet')
  })

  it('turns free pieces for a better fit but keeps the grain along the sheet length', () => {
    const free = cutLayout([part('FREE', 1200, 200, 1, false)], { allowanceWidth: 10, allowanceHeight: 10 })
    expect(free.sheets[0].placements[0].rotated).toBe(false)
    expect(free.sheets[0].placements[0].width).toBe(1210)
    // A long shelf keeps its long side (the grain) along the sheet length.
    const shelf = cutLayout([part('SHELF', 1200, 200, 1, true)], { allowanceWidth: 10, allowanceHeight: 10 })
    expect(shelf.sheets[0].placements[0].rotated).toBe(false)
    expect(shelf.sheets[0].placements[0].width).toBe(1210)
    expect(shelf.oversized).toHaveLength(0)
    // A tall door turns so its long side (the vertical grain) runs along the sheet.
    const door = cutLayout([part('DOOR', 200, 1200, 1, true)], { allowanceWidth: 10, allowanceHeight: 10 })
    expect(door.sheets[0].placements[0].rotated).toBe(true)
    expect(door.sheets[0].placements[0].width).toBe(1210)
    // With grain checking off, any piece may turn and no grain arrows are drawn.
    const off = cutLayout([part('GRAIN', 1200, 200, 1, true)], { grain: false, allowanceWidth: 10, allowanceHeight: 10 })
    expect(cutSheetSvg(off.sheets[0], off.options, name, texts)).not.toContain('l -20 -9')
  })

  it('uses sensible shop defaults', () => {
    expect(DEFAULT_CUT_LAYOUT.allowanceWidth).toBe(10)
    expect(DEFAULT_CUT_LAYOUT.allowanceHeight).toBe(10)
    expect(DEFAULT_CUT_LAYOUT.kerf).toBe(4)
    expect(DEFAULT_CUT_LAYOUT.trim).toBe(10)
  })

  it('writes the clean size, the cut size and the ABS sides on every part', () => {
    const plan = cutLayout([part('VD-01', 560, 720, 1, true)], { allowanceWidth: 10, allowanceHeight: 10 })
    const svg = cutSheetSvg(plan.sheets[0], plan.options, name, texts, () => 'Melamine')
    // Clean size (what the part must measure after edging) and saw size.
    expect(svg).toContain('720 × 560')
    expect(svg).toContain('Cut size: 730 × 570')
    // Both banded sides are marked with their letter and thickness.
    expect(svg).toContain('>F0,6<')
    expect(svg).toContain('>B0,6<')
    expect(svg).toContain('ABS edges: F0,6 B0,6')
    // The QR label position and the legend are on the page too.
    expect(svg).toContain('>QR<')
    expect(svg).toContain('Legend')
    expect(svg).toContain('Melamine')
  })

  it('lists reusable offcuts inside the trimmed sheet', () => {
    const plan = cutLayout([part('A', 560, 720, 1), part('B', 300, 400, 1)], {
      sheetWidth: 2800, sheetHeight: 2070, allowanceWidth: 0, allowanceHeight: 0,
    })
    const sheet = plan.sheets[0]
    expect(sheet.offcuts.length).toBeGreaterThan(0)
    expect(sheet.offcuts).toEqual(sheetOffcuts(sheet, plan.options))
    for (const offcut of sheet.offcuts) {
      expect(offcut.width).toBeGreaterThanOrEqual(80)
      expect(offcut.height).toBeGreaterThanOrEqual(80)
      expect(offcut.x).toBeGreaterThanOrEqual(plan.options.trim)
      expect(offcut.y).toBeGreaterThanOrEqual(plan.options.trim)
      expect(offcut.x + offcut.width).toBeLessThanOrEqual(plan.options.sheetWidth - plan.options.trim + 0.001)
      expect(offcut.y + offcut.height).toBeLessThanOrEqual(plan.options.sheetHeight - plan.options.trim + 0.001)
      for (const piece of sheet.placements) {
        const overlap = offcut.x < piece.x + piece.width && piece.x < offcut.x + offcut.width
          && offcut.y < piece.y + piece.height && piece.y < offcut.y + offcut.height
        expect(overlap, `${piece.code} overlaps an offcut`).toBe(false)
      }
    }
    const svg = cutSheetSvg(sheet, plan.options, name, texts)
    expect(svg).toContain('Offcuts')
    expect(svg).toContain('offcut-hatch')
    expect(cutPlanHtml(plan, name, texts)).toContain('Offcuts')
  })

  it('moves the ABS letters with a piece that is turned 90°', () => {
    // Upright: front/back are horizontal (top/bottom), left/right vertical.
    expect(sheetEdgeSide({ rotated: false }, 'front')).toBe('top')
    expect(sheetEdgeSide({ rotated: false }, 'back')).toBe('bottom')
    expect(sheetEdgeSide({ rotated: false }, 'left')).toBe('left')
    expect(sheetEdgeSide({ rotated: false }, 'right')).toBe('right')
    // Turned: the edges that ran along the width are now vertical.
    expect(sheetEdgeSide({ rotated: true }, 'front')).toBe('right')
    expect(sheetEdgeSide({ rotated: true }, 'back')).toBe('left')
    expect(sheetEdgeSide({ rotated: true }, 'left')).toBe('top')
    expect(sheetEdgeSide({ rotated: true }, 'right')).toBe('bottom')
    const plan = cutLayout([part('G', 200, 1200, 1, true)], { allowanceWidth: 0, allowanceHeight: 0 })
    expect(plan.sheets[0].placements[0].rotated).toBe(true)
    const svg = cutSheetSvg(plan.sheets[0], plan.options, name, texts)
    expect(svg).toContain('>R<')
    expect(svg).toContain('>F0,6<')
  })

  it('prints a landscape A4 page with legible part data', () => {
    const plan = cutLayout([part('A', 560, 720, 2)], { allowanceWidth: 15, allowanceHeight: 15 })
    const html = cutPlanHtml(plan, name, texts, () => 'Melamine')
    expect(html).toContain('size:A4 landscape')
    expect(html).toContain('Finished size')
    expect(html).toContain('Cut size')
    expect(html).toContain('ABS edges')
    expect(html).toContain('Offcuts')
    expect(html).toContain('Apply the QR label')
  })
})
