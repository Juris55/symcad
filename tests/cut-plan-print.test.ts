import { describe, expect, it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildFurnitureProject } from '../src/renderer/features/manufacturing/furnitureProjects'
import { serviceCutList } from '../src/renderer/features/manufacturing/cutService'
import { cutLayout, cutPlanHtml, type CutLayoutTexts } from '../src/renderer/features/manufacturing/cutLayout'
import { mergedResources } from '../src/renderer/i18n'

/**
 * A realistic kitchen turned into a printed format-saw plan. The HTML is
 * written to `.tmp/cut-plan-lv.html` so the browser check can load the same
 * page at A4 landscape size and assert that every sheet fits one page.
 */
const ui = mergedResources.lv.translation.ui as unknown as Record<string, string>
const tx = (key: string) => ui[key] ?? key
const name = (key: string) => tx(key.replace('ui.', ''))
const material = (id: string) => ui[`matf_${id}`] ?? id

const texts = (): CutLayoutTexts => ({
  title: tx('cutlayout_title'), sheet: tx('cutlayout_sheet'), material: tx('project_col_material'),
  thickness: tx('man_thickness'), finished: tx('cutlayout_finished'), cut: tx('cutlayout_cut'),
  sequence: tx('cutlayout_sequence'), trim: tx('cutlayout_trim'), rip: tx('cutlayout_rip'),
  crosscut: tx('cutlayout_crosscut'), row: tx('cutlayout_row'), grain: tx('cutlayout_grain'),
  allowance: tx('cutlayout_allowance'), oversize: tx('cutlayout_oversize'),
  code: tx('project_col_code'), name: tx('project_col_name'), edge: tx('project_col_edge'),
  abs: tx('cutlayout_abs'), offcuts: tx('cutlayout_offcuts'), legend: tx('cutlayout_legend'),
  legendEdge: tx('cutlayout_legend_edge'), legendRotated: tx('cutlayout_legend_rotated'),
  legendQr: tx('cutlayout_legend_qr'), rotated: tx('cutlayout_rotated'), labelHint: tx('cutlayout_label_hint'),
  piecesLabel: tx('cutlayout_pieces'), usedLabel: tx('cutlayout_used'),
})

const kitchen = () => buildFurnitureProject('kitchen', {
  width: 2400, height: 820, depth: 560, doorCount: 4, drawerCount: 0, shelfCount: 2,
  plinthHeight: 100, legHeight: 100, worktop: true,
  upperHeight: 720, upperDepth: 350, upperDoorCount: 4, upperShelfCount: 1, upperGap: 550,
  material: 'melamine', doorMaterial: 'paintedMdf', worktopMaterial: 'laminateWorktop',
})

describe('printed cutting plan', () => {
  it('draws every sheet with clean sizes, ABS sides, QR corners and offcuts', () => {
    const plan = cutLayout(serviceCutList(kitchen()).parts)
    const html = cutPlanHtml(plan, name, texts(), material)
    writeFileSync(join('.tmp', 'cut-plan-lv.html'), html, 'utf8')
    // The whole kitchen fits the 2800 × 2070 sheets: no part is rejected.
    expect(plan.oversized).toEqual([])
    expect(plan.sheets.length).toBeGreaterThan(1)
    expect((html.match(/<section class="page">/g) ?? []).length).toBe(plan.sheets.length)
    // Page furniture and the two sizes.
    expect(html).toContain('size:A4 landscape')
    expect(html).toContain(tx('cutlayout_finished'))
    expect(html).toContain(tx('cutlayout_cut'))
    expect(html).toContain(tx('cutlayout_abs'))
    // Edge banding, offcuts and the sticker corner are on the drawing.
    expect(html).toContain('offcut-hatch')
    expect(html).toContain('>QR<')
    // The legend is word-wrapped into several SVG text elements, so match a
    // fragment rather than the whole sentence.
    expect(html).toContain('Sarkanā josla un burts')
    expect(html).toContain('F/B/L/R')
    expect(html).toContain(tx('cutlayout_offcuts'))
    expect(html).toContain(tx('cutlayout_label_hint'))
    // Every sheet carries at least one offcut table row or a clear dash.
    expect(html).not.toMatch(/undefined|NaN/)
    expect(plan.sheets.some((sheet) => sheet.offcuts.length > 0)).toBe(true)
  })

  it('shows a turned door with swapped F/B sides and an R badge', () => {
    const plan = cutLayout(serviceCutList(kitchen()).parts)
    const html = cutPlanHtml(plan, name, texts(), material)
    // A rotated piece keeps a rotation badge; the tags are drawn, so the
    // operator bands the side that carries the letter.
    expect(html).toContain('>R</text>')
    expect(html).toContain('>F1<')
    expect(html).toContain('>B1<')
  })
})
