import i18n from '../../i18n'
import { formatDimension, roundDimension } from './furnitureDimensions'
import type { CutServiceEdge, CutServicePart } from './cutService'
import { edgeMark } from './cutService'

/**
 * A format-saw cutting layout for shops without a CNC.
 *
 * The free cut list names every panel; this module turns the same panels into
 * numbered sheets. Each piece is oversized by a configurable allowance in
 * width and length (10–15 mm by default), so the shop can edge and trim it to
 * the finished size after sawing. Rows are ripped first and then crosscut, the
 * grain direction is drawn on every piece, and the whole plan prints on A4.
 */
export interface CutLayoutOptions {
  /** Sheet width, mm. */
  sheetWidth: number
  /** Sheet height, mm. */
  sheetHeight: number
  /** Extra material on the width of every piece, mm. */
  allowanceWidth: number
  /** Extra material on the length of every piece, mm. */
  allowanceHeight: number
  /** Saw kerf between pieces, mm. */
  kerf: number
  /** Factory edge trimmed off before the layout, mm. */
  trim: number
  /** Draw and keep the grain along the sheet length. */
  grain: boolean
}

export const DEFAULT_CUT_LAYOUT: CutLayoutOptions = {
  sheetWidth: 2800,
  sheetHeight: 2070,
  allowanceWidth: 10,
  allowanceHeight: 10,
  kerf: 4,
  trim: 10,
  grain: true,
}

export interface CutLayoutPiece {
  id: number
  code: string
  nameKey: string
  material: string
  thickness: number
  finishedWidth: number
  finishedHeight: number
  /** Finished size plus the sawing allowance. */
  cutWidth: number
  cutHeight: number
  /** ABS edge banding per side, mm; 0 means a raw edge. */
  edge: CutServiceEdge
  quantity: number
  /** The decor grain must follow the sheet; such a piece is never turned. */
  grain: boolean
}

export interface CutPlacement extends Omit<CutLayoutPiece, 'quantity'> {
  x: number
  y: number
  width: number
  height: number
  row: number
  /** The piece was turned 90° to use the sheet better. */
  rotated: boolean
}

export interface CutRow {
  index: number
  y: number
  height: number
  widths: number[]
}

export interface CutSheetPlan {
  index: number
  material: string
  thickness: number
  width: number
  height: number
  placements: CutPlacement[]
  rows: CutRow[]
  /** Reusable material left on this sheet, as rectangles inside the trim. */
  offcuts: CutOffcut[]
  usedArea: number
  area: number
}

/** A leftover rectangle a shop can put back on the rack and reuse. */
export interface CutOffcut {
  x: number
  y: number
  width: number
  height: number
}

export interface CutLayoutPlan {
  options: CutLayoutOptions
  sheets: CutSheetPlan[]
  pieces: CutLayoutPiece[]
  pieceCount: number
  oversized: CutLayoutPiece[]
  usedArea: number
  area: number
}

/** SVG attribute numbers stay dotted: a comma would break path and viewBox data. */
const fmt = (value: number): string => {
  const value10 = roundDimension(value)
  return Number.isInteger(value10) ? String(value10) : value10.toFixed(1)
}

const xml = (value: string): string => value
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&apos;')

/** Every panel with the sawing allowance; quantities are expanded per piece. */
export function cutLayoutPieces(parts: CutServicePart[], options: CutLayoutOptions): CutLayoutPiece[] {
  const pieces: CutLayoutPiece[] = []
  let id = 0
  parts.forEach((part) => {
    const quantity = Math.max(1, Math.round(part.quantity))
    for (let copy = 0; copy < quantity; copy += 1) {
      id += 1
      pieces.push({
        id,
        code: part.code,
        nameKey: part.nameKey,
        material: part.material,
        thickness: part.thickness,
        finishedWidth: part.width,
        finishedHeight: part.height,
        cutWidth: part.width + options.allowanceWidth,
        cutHeight: part.height + options.allowanceHeight,
        edge: part.edge,
        quantity,
        grain: part.grain ?? true,
      })
    }
  })
  return pieces
}

/**
 * Free rectangles left on a planned sheet: the remainder of every row and the
 * area below the last row. The shop writes these sizes on the offcut and can
 * reuse the piece instead of throwing it away, the way a cutting service lists
 * its "reste" / "обрезки" table.
 */
export function sheetOffcuts(sheet: CutSheetPlan, options: CutLayoutOptions): CutOffcut[] {
  const offcuts: CutOffcut[] = []
  const right = options.sheetWidth - options.trim
  const bottom = options.sheetHeight - options.trim
  for (const row of sheet.rows) {
    const pieceEnd = options.trim
      + row.widths.reduce((sum, width) => sum + width, 0)
      + options.kerf * Math.max(0, row.widths.length - 1)
    const start = pieceEnd + options.kerf
    const width = right - start
    if (width >= 80) offcuts.push({ x: start, y: row.y, width, height: row.height })
  }
  const lastBottom = sheet.rows.reduce((max, row) => Math.max(max, row.y + row.height), options.trim)
  const start = lastBottom + options.kerf
  const height = bottom - start
  if (height >= 80) offcuts.push({ x: options.trim, y: start, width: right - options.trim, height })
  return offcuts
}

/**
 * Shelf layout: pieces are grouped by material and thickness, sorted by cut
 * height, ripped into rows and crosscut left to right. Every sheet gets a
 * numbered row list, which is the cut sequence printed on paper.
 */
export function cutLayout(parts: CutServicePart[], input: Partial<CutLayoutOptions> = {}): CutLayoutPlan {
  const options: CutLayoutOptions = {
    ...DEFAULT_CUT_LAYOUT,
    ...input,
    sheetWidth: Math.max(100, input.sheetWidth ?? DEFAULT_CUT_LAYOUT.sheetWidth),
    sheetHeight: Math.max(100, input.sheetHeight ?? DEFAULT_CUT_LAYOUT.sheetHeight),
    allowanceWidth: Math.max(0, input.allowanceWidth ?? DEFAULT_CUT_LAYOUT.allowanceWidth),
    allowanceHeight: Math.max(0, input.allowanceHeight ?? DEFAULT_CUT_LAYOUT.allowanceHeight),
    kerf: Math.max(0, input.kerf ?? DEFAULT_CUT_LAYOUT.kerf),
    trim: Math.max(0, input.trim ?? DEFAULT_CUT_LAYOUT.trim),
  }
  const pieces = cutLayoutPieces(parts, options)
  const groups = new Map<string, CutLayoutPiece[]>()
  pieces.forEach((piece) => {
    const key = `${piece.material}\u0000${piece.thickness}`
    const list = groups.get(key)
    if (list) list.push(piece)
    else groups.set(key, [piece])
  })

  const sheets: CutSheetPlan[] = []
  const oversized: CutLayoutPiece[] = []
  const usableWidth = options.sheetWidth - options.trim * 2
  const usableHeight = options.sheetHeight - options.trim * 2

  interface Choice {
    width: number
    height: number
    rotated: boolean
    finishedWidth: number
    finishedHeight: number
  }

  groups.forEach((group) => {
    const sorted = [...group].sort((a, b) => (Math.max(b.cutWidth, b.cutHeight) - Math.max(a.cutWidth, a.cutHeight))
      || (b.cutWidth * b.cutHeight - a.cutWidth * a.cutHeight) || (a.id - b.id))
    let sheet: CutSheetPlan | null = null
    let row: CutRow | null = null

    const orientations = (piece: CutLayoutPiece): Choice[] => {
      const straight: Choice = {
        width: piece.cutWidth, height: piece.cutHeight, rotated: false,
        finishedWidth: piece.finishedWidth, finishedHeight: piece.finishedHeight,
      }
      const turned: Choice = {
        width: piece.cutHeight, height: piece.cutWidth, rotated: true,
        finishedWidth: piece.finishedHeight, finishedHeight: piece.finishedWidth,
      }
      if (!options.grain || !piece.grain) return [straight, turned]
      // The sheet grain runs along its length (X). Keep the piece's own long
      // side — the direction the decor grain follows — on that axis. A tall
      // door turns, a long shelf or plinth stays straight: forcing every grain
      // piece into the turned orientation made a 2374 × 570 shelf "too large
      // for the sheet" although it fits easily.
      return piece.cutWidth >= piece.cutHeight ? [straight] : [turned]
    }

    const startSheet = () => {
      sheet = {
        index: sheets.length + 1,
        material: sorted[0].material,
        thickness: sorted[0].thickness,
        width: options.sheetWidth,
        height: options.sheetHeight,
        placements: [],
        rows: [],
        offcuts: [],
        usedArea: 0,
        area: (options.sheetWidth * options.sheetHeight) / 1_000_000,
      }
      sheets.push(sheet)
      row = null
    }

    sorted.forEach((piece) => {
      const fits = orientations(piece).filter((choice) => choice.width <= usableWidth && choice.height <= usableHeight)
      if (!fits.length) {
        oversized.push(piece)
        return
      }
      if (!sheet) startSheet()
      const rowWidth = row ? row.widths.reduce((sum, width) => sum + width, 0) + options.kerf * row.widths.length : 0
      const remaining = usableWidth - rowWidth
      const rowChoices = row
        ? fits.filter((choice) => choice.width <= remaining
          && row!.y + Math.max(row!.height, choice.height) <= options.trim + usableHeight)
        : []
      let choice: Choice
      if (rowChoices.length) {
        // Keep the row height, then add the least height, then use the widest piece.
        rowChoices.sort((a, b) => ((a.height <= row!.height ? 0 : 1) - (b.height <= row!.height ? 0 : 1))
          || (a.height - b.height) || (b.width - a.width))
        choice = rowChoices[0]
      } else {
        // A new strip: pick the shortest orientation, which costs the least sheet height.
        const newRow = [...fits].sort((a, b) => (a.height - b.height) || (b.width - a.width))
        choice = newRow[0]
        const nextY = row ? row.y + row.height + options.kerf : options.trim
        if (row && nextY + choice.height > options.trim + usableHeight) {
          startSheet()
          row = { index: 0, y: options.trim, height: choice.height, widths: [] }
        } else if (!row) {
          row = { index: 0, y: options.trim, height: choice.height, widths: [] }
        } else {
          row = { index: sheet!.rows.length, y: nextY, height: choice.height, widths: [] }
        }
        sheet!.rows.push(row)
      }
      const strip: CutRow = row!
      const x = options.trim + strip.widths.reduce((sum, width) => sum + width, 0) + options.kerf * strip.widths.length
      const placement: CutPlacement = {
        ...piece,
        x,
        y: strip.y,
        width: choice.width,
        height: choice.height,
        row: strip.index,
        rotated: choice.rotated,
        finishedWidth: choice.finishedWidth,
        finishedHeight: choice.finishedHeight,
      }
      sheet!.placements.push(placement)
      sheet!.usedArea += (choice.width * choice.height) / 1_000_000
      strip.widths.push(choice.width)
      strip.height = Math.max(strip.height, choice.height)
    })
  })

  const usedArea = sheets.reduce((sum, sheet) => sum + sheet.usedArea, 0)
  for (const sheet of sheets) sheet.offcuts = sheetOffcuts(sheet, options)
  return {
    options,
    sheets,
    pieces,
    pieceCount: pieces.length,
    oversized,
    usedArea,
    area: sheets.reduce((sum, sheet) => sum + sheet.area, 0),
  }
}

export interface CutLayoutTexts {
  title: string
  sheet: string
  material: string
  thickness: string
  /** Clean size the part must have after edging and trimming. */
  finished: string
  /** Size to saw, including the allowance. */
  cut: string
  sequence: string
  trim: string
  rip: string
  crosscut: string
  row: string
  grain: string
  allowance: string
  oversize: string
  code: string
  name: string
  /** Column caption for the ABS edge banding. Optional; defaults to 'ABS'. */
  edge?: string
  /** Heading for the ABS edge legend and the edge list inside a piece. */
  abs?: string
  /** Heading for the offcut table. */
  offcuts?: string
  legend?: string
  legendEdge?: string
  legendRotated?: string
  legendQr?: string
  rotated?: string
  labelHint?: string
  /** Optional captions for the right-hand sheet panel. */
  piecesLabel?: string
  usedLabel?: string
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value))

/** Lightweight, colour-blind-safe tints so neighbouring parts separate on paper. */
const PIECE_TINTS = ['#dbeafe', '#dcfce7', '#fef3c7', '#fae8ff', '#e0f2fe', '#fee2e2', '#ecfccb', '#f3e8ff']
const tintFor = (code: string): string => {
  let hash = 0
  for (let index = 0; index < code.length; index += 1) hash = (hash * 31 + code.charCodeAt(index)) % 997
  return PIECE_TINTS[hash % PIECE_TINTS.length]
}

/**
 * Which side of the drawn rectangle a part edge lands on. A piece turned 90°
 * on the sheet has its F/B edges on the vertical sides, so the letters follow
 * the rotation instead of lying about the edge to be banded.
 */
export const sheetEdgeSide = (placement: Pick<CutPlacement, 'rotated'>, edge: 'front' | 'back' | 'left' | 'right'): 'top' | 'bottom' | 'left' | 'right' => {
  if (!placement.rotated) {
    return edge === 'front' ? 'top' : edge === 'back' ? 'bottom' : edge === 'left' ? 'left' : 'right'
  }
  return edge === 'front' ? 'right' : edge === 'back' ? 'left' : edge === 'left' ? 'top' : 'bottom'
}

const grainArrows = (placement: CutPlacement): string => {
  const x1 = placement.x + placement.width * 0.06
  const x2 = placement.x + placement.width * 0.94
  const lines = [0.24, 0.5, 0.76].map((fraction) => {
    const y = placement.y + placement.height * fraction
    return `<line x1="${fmt(x1)}" y1="${fmt(y)}" x2="${fmt(x2 - 18)}" y2="${fmt(y)}"/>`
      + `<path d="M ${fmt(x2)} ${fmt(y)} l -20 -9 l 0 18 z"/>`
  })
  return `<g fill="#94a3b8" stroke="#94a3b8" stroke-width="1.5" opacity="0.55">${lines.join('')}</g>`
}

/** A thick band along one inside edge, plus its letter and ABS thickness. */
const edgeBand = (
  placement: CutPlacement,
  side: 'top' | 'bottom' | 'left' | 'right',
  letter: string,
  millimetres: number,
  tagFont: number,
): string => {
  const { x, y, width, height } = placement
  const inset = 4
  const line = side === 'top'
    ? `<line x1="${fmt(x + inset)}" y1="${fmt(y + inset)}" x2="${fmt(x + width - inset)}" y2="${fmt(y + inset)}" stroke="#dc2626" stroke-width="9"/>`
    : side === 'bottom'
      ? `<line x1="${fmt(x + inset)}" y1="${fmt(y + height - inset)}" x2="${fmt(x + width - inset)}" y2="${fmt(y + height - inset)}" stroke="#dc2626" stroke-width="9"/>`
      : side === 'left'
        ? `<line x1="${fmt(x + inset)}" y1="${fmt(y + inset)}" x2="${fmt(x + inset)}" y2="${fmt(y + height - inset)}" stroke="#dc2626" stroke-width="9"/>`
        : `<line x1="${fmt(x + width - inset)}" y1="${fmt(y + inset)}" x2="${fmt(x + width - inset)}" y2="${fmt(y + height - inset)}" stroke="#dc2626" stroke-width="9"/>`
  const text = `${letter}${formatDimension(millimetres)}`
  const tag = side === 'top'
    ? `<text x="${fmt(x + width / 2)}" y="${fmt(y + tagFont + 8)}" text-anchor="middle" font-family="sans-serif" font-size="${tagFont}" font-weight="700" fill="#b91c1c">${xml(text)}</text>`
    : side === 'bottom'
      ? `<text x="${fmt(x + width / 2)}" y="${fmt(y + height - 8)}" text-anchor="middle" font-family="sans-serif" font-size="${tagFont}" font-weight="700" fill="#b91c1c">${xml(text)}</text>`
      : side === 'left'
        ? `<text x="${fmt(x + tagFont / 2 + 8)}" y="${fmt(y + height * 0.22)}" text-anchor="middle" font-family="sans-serif" font-size="${tagFont}" font-weight="700" fill="#b91c1c">${xml(text)}</text>`
        : `<text x="${fmt(x + width - tagFont / 2 - 8)}" y="${fmt(y + height * 0.78)}" text-anchor="middle" font-family="sans-serif" font-size="${tagFont}" font-weight="700" fill="#b91c1c">${xml(text)}</text>`
  return line + tag
}

/** One part on the sheet: clean size first, cut size and ABS sides below it. */
const drawPiece = (placement: CutPlacement, texts: CutLayoutTexts, showGrain: boolean): string => {
  const { x, y, width, height } = placement
  const clip = `cp-${placement.id}-${Math.round(x)}-${Math.round(y)}`
  const tint = tintFor(placement.code)
  const finish = `${formatDimension(placement.finishedWidth)} × ${formatDimension(placement.finishedHeight)}`
  const cut = `${formatDimension(placement.width)} × ${formatDimension(placement.height)}`
  const allowance = Math.abs(placement.width - placement.finishedWidth) > 0.01
    || Math.abs(placement.height - placement.finishedHeight) > 0.01
  const mark = edgeMark(placement.edge)
  const rotated = placement.rotated
  const tagFont = clamp(Math.min(width, height) / 11, 15, 28)

  // Three label layouts: a normal panel, a long flat strip (plinth, rail) and a
  // narrow tall strip (filler). The strip cases turn or single-line the label
  // instead of shrinking it into an unreadable blob.
  const wideFlat = height < 170 && width > height * 2.2
  const tallNarrow = width < 170 && height > width * 1.8
  let text = ''
  if (wideFlat) {
    const label = `${placement.code}   ${finish}`
    const flatFont = clamp(Math.min(width / Math.max(8, label.length) * 1.5, height * 0.52), 18, 62)
    text = `<text x="${fmt(x + width / 2)}" y="${fmt(y + height / 2 + flatFont * 0.35)}" text-anchor="middle" font-family="sans-serif" font-size="${flatFont}" font-weight="700" fill="#0f172a">${xml(label)}</text>`
  } else if (tallNarrow) {
    const narrowLines = [
      { text: placement.code, weight: 700, color: '#0f172a' },
      { text: finish, weight: 700, color: '#0f172a' },
      ...(height > width * 3 && allowance ? [{ text: `${texts.cut}: ${cut}`, weight: 400, color: '#475569' }] : []),
    ]
    const longest = Math.max(...narrowLines.map((line) => line.text.length))
    const narrowFont = clamp(Math.min(width / 1.2, height / (longest * 0.62), height / (narrowLines.length * 1.5)), 16, 46)
    const totalNarrow = narrowLines.length * narrowFont * 1.24
    let narrowBase = -totalNarrow / 2
    const inner = narrowLines.map((line) => {
      narrowBase += narrowFont
      return `<text x="0" y="${fmt(narrowBase)}" text-anchor="middle" font-family="sans-serif" font-size="${narrowFont}" font-weight="${line.weight}" fill="${line.color}">${xml(line.text)}</text>`
    }).join('')
    text = `<g transform="translate(${fmt(x + width / 2)} ${fmt(y + height / 2)}) rotate(-90)">${inner}</g>`
  } else {
    let font = clamp(Math.min(width / 4.9, height / 4.2), 26, 76)
    const lines: Array<{ text: string; size: number; color: string; weight: number }> = [
      { text: placement.code, size: font, color: '#0f172a', weight: 700 },
      // The clean size is the number the joiner reads first: it is what the
      // part must measure after sawing, edge banding and trimming.
      { text: finish, size: font, color: '#0f172a', weight: 700 },
    ]
    if (allowance) lines.push({ text: `${texts.cut}: ${cut}`, size: font * 0.62, color: '#475569', weight: 400 })
    if (mark !== '-') lines.push({ text: `${texts.abs ?? texts.edge ?? 'ABS'}: ${mark}`, size: font * 0.62, color: '#b91c1c', weight: 700 })
    let total = lines.reduce((sum, line) => sum + line.size * 1.24, 0)
    const room = height * 0.82
    // On a low panel only the code and the clean size fit; the edge bands are
    // still drawn on the sides, so nothing important is lost.
    while (total > room && lines.length > 2) {
      lines.pop()
      total = lines.reduce((sum, line) => sum + line.size * 1.24, 0)
    }
    if (total > room) {
      const factor = room / total
      for (const line of lines) line.size *= factor
      total = room
    }
    let baseline = y + height / 2 - total / 2
    text = lines.map((line) => {
      baseline += line.size
      return `<text x="${fmt(x + width / 2)}" y="${fmt(baseline)}" text-anchor="middle" font-family="sans-serif" font-size="${line.size}" font-weight="${line.weight}" fill="${line.color}">${xml(line.text)}</text>`
    }).join('')
  }

  const bands = (['front', 'back', 'left', 'right'] as const)
    .map((edge) => placement.edge[edge] > 0
      ? edgeBand(placement, sheetEdgeSide(placement, edge), edge[0].toUpperCase(), placement.edge[edge], tagFont)
      : '')
    .join('')

  const rotatedBadge = rotated
    ? `<g><circle cx="${fmt(x + tagFont + 8)}" cy="${fmt(y + tagFont + 8)}" r="${fmt(tagFont * 0.95)}" fill="#0f172a"/>`
      + `<text x="${fmt(x + tagFont + 8)}" y="${fmt(y + tagFont + 14)}" text-anchor="middle" font-family="sans-serif" font-size="${fmt(tagFont * 1.1)}" font-weight="700" fill="#ffffff">R</text></g>`
    : ''

  // A dashed corner shows where the QR label goes. The label is printed
  // separately; this mark saves the shop from guessing the corner.
  const qr = width >= 170 && height >= 130
    ? `<g><rect x="${fmt(x + width - 70)}" y="${fmt(y + 10)}" width="60" height="60" rx="4" fill="none" stroke="#0f766e" stroke-width="3" stroke-dasharray="8 6"/>`
      + `<text x="${fmt(x + width - 40)}" y="${fmt(y + 49)}" text-anchor="middle" font-family="sans-serif" font-size="24" font-weight="700" fill="#0f766e">QR</text></g>`
    : ''

  return `<g><clipPath id="${clip}"><rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(width)}" height="${fmt(height)}"/></clipPath>`
    + `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(width)}" height="${fmt(height)}" fill="${tint}" stroke="#1d4ed8" stroke-width="2.5"/>`
    + (showGrain && placement.grain && rotated ? grainArrows(placement) : '')
    + bands
    + `<g clip-path="url(#${clip})">${text}</g>`
    + rotatedBadge
    + qr
    + '</g>'
}

/** One sheet as a printable SVG; coordinates are millimetres from the top-left. */
export function cutSheetSvg(
  sheet: CutSheetPlan,
  options: CutLayoutOptions,
  _name: (key: string) => string,
  texts: CutLayoutTexts,
  material: (id: string) => string = (id) => id,
): string {
  const W = sheet.width
  const H = sheet.height
  const pad = 130
  const rightPad = 820
  const bottomPad = 120
  const font = clamp(Math.min(W, H) / 44, 42, 60)
  const small = Math.round(font * 0.78)
  const percent = sheet.area > 0 ? Math.round((sheet.usedArea / sheet.area) * 100) : 0

  const pieces = sheet.placements.map((placement) => drawPiece(placement, texts, options.grain)).join('')

  const offcutRects = sheet.offcuts.map((offcut) => {
    const label = offcut.width >= 210 && offcut.height >= 90
      ? `<text x="${fmt(offcut.x + offcut.width / 2)}" y="${fmt(offcut.y + offcut.height / 2)}" text-anchor="middle" font-family="sans-serif" font-size="${Math.round(small * 0.85)}" fill="#475569">${formatDimension(offcut.width)} × ${formatDimension(offcut.height)}</text>`
      : ''
    return `<rect x="${fmt(offcut.x)}" y="${fmt(offcut.y)}" width="${fmt(offcut.width)}" height="${fmt(offcut.height)}" fill="url(#offcut-hatch)" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="8 6"/>${label}`
  }).join('')

  const ripLines = sheet.rows.map((row) => {
    const y = row.y + row.height + options.kerf / 2
    return `<line x1="${fmt(options.trim)}" y1="${fmt(y)}" x2="${fmt(W - options.trim)}" y2="${fmt(y)}" stroke="#ef4444" stroke-width="2" stroke-dasharray="18 10"/>`
      + `<text x="${fmt(W - options.trim - 12)}" y="${fmt(y + small * 0.7)}" text-anchor="end" font-family="sans-serif" font-size="${small}" fill="#b91c1c">R${row.index + 1} · ${formatDimension(row.height)}</text>`
  }).join('')

  // Right-hand panel: sheet data, legend and the offcut list, so a printed
  // page is self-explanatory even when the table below it is lost.
  const columnX = W + 60
  const lineHeight = Math.round(font * 0.86)
  let cursor = -pad + font * 2.2
  const col: string[] = []
  const write = (content: string, size = small, color = '#0f172a', weight = 400) => {
    col.push(`<text x="${fmt(columnX)}" y="${fmt(cursor)}" font-family="sans-serif" font-size="${size}" font-weight="${weight}" fill="${color}">${xml(content)}</text>`)
    cursor += lineHeight
  }
  /** Wrap a legend sentence inside the right-hand column. */
  const writeWrapped = (content: string, size = small, color = '#475569', indent = 0) => {
    const maxChars = Math.max(10, Math.floor((rightPad - 90 - indent) / (size * 0.52)))
    let line = ''
    const flush = () => {
      if (!line) return
      col.push(`<text x="${fmt(columnX + indent)}" y="${fmt(cursor)}" font-family="sans-serif" font-size="${size}" fill="${color}">${xml(line)}</text>`)
      cursor += lineHeight
      line = ''
    }
    for (const word of content.split(' ')) {
      if ((line + ' ' + word).trim().length > maxChars && line) {
        flush()
        line = word
      } else line = `${line} ${word}`.trim()
    }
    flush()
  }
  write(`${texts.sheet} ${sheet.index}`, Math.round(font * 1.1), '#0f172a', 700)
  write(`${formatDimension(W)} × ${formatDimension(H)} mm`)
  write(`${material(sheet.material)} · ${formatDimension(sheet.thickness)} mm`)
  write(`${sheet.placements.length} ${texts.piecesLabel ?? 'pcs'} · ${percent}% ${texts.usedLabel ?? ''}`.trim(), small, '#475569')
  cursor += lineHeight * 0.5
  write(texts.legend ?? 'Legend', small, '#0f172a', 700)
  col.push(`<line x1="${fmt(columnX)}" y1="${fmt(cursor - 8)}" x2="${fmt(columnX + 46)}" y2="${fmt(cursor - 8)}" stroke="#dc2626" stroke-width="9"/>`)
  writeWrapped(texts.legendEdge ?? '', small * 0.92, '#475569', 60)
  col.push(`<g><circle cx="${fmt(columnX + 16)}" cy="${fmt(cursor - 10)}" r="${fmt(small * 0.62)}" fill="#0f172a"/>`
    + `<text x="${fmt(columnX + 16)}" y="${fmt(cursor - 4)}" text-anchor="middle" font-family="sans-serif" font-size="${fmt(small * 0.72)}" font-weight="700" fill="#ffffff">R</text></g>`)
  writeWrapped(texts.legendRotated ?? '', small * 0.92, '#475569', 60)
  col.push(`<rect x="${fmt(columnX)}" y="${fmt(cursor - 24)}" width="${fmt(small * 1.4)}" height="${fmt(small * 1.4)}" rx="2" fill="none" stroke="#0f766e" stroke-width="2" stroke-dasharray="6 4"/>`
    + `<text x="${fmt(columnX + small * 0.7)}" y="${fmt(cursor - 10)}" text-anchor="middle" font-family="sans-serif" font-size="${fmt(small * 0.5)}" font-weight="700" fill="#0f766e">QR</text>`)
  writeWrapped(texts.legendQr ?? '', small * 0.92, '#475569', 60)
  col.push(`<line x1="${fmt(columnX)}" y1="${fmt(cursor - 8)}" x2="${fmt(columnX + 46)}" y2="${fmt(cursor - 8)}" stroke="#94a3b8" stroke-width="3"/>`)
  writeWrapped(texts.grain, small * 0.92, '#475569', 60)
  col.push(`<rect x="${fmt(columnX)}" y="${fmt(cursor - 24)}" width="${fmt(small * 1.4)}" height="${fmt(small * 1.4)}" fill="none" stroke="#f59e0b" stroke-width="2" stroke-dasharray="6 4"/>`)
  writeWrapped(texts.trim, small * 0.92, '#475569', 60)
  cursor += lineHeight * 0.6
  write(`${texts.offcuts ?? 'Offcuts'}: ${sheet.offcuts.length}`, small, '#0f172a', 700)
  sheet.offcuts.forEach((offcut, index) => {
    write(`${index + 1}. ${formatDimension(offcut.width)} × ${formatDimension(offcut.height)} mm`, small * 0.92, '#475569')
  })
  if (texts.labelHint) {
    cursor += lineHeight * 0.4
    writeWrapped(texts.labelHint, small * 0.88)
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${W + pad + rightPad} ${H + pad + bottomPad}" width="100%" style="background:#f8fafc">`
    + `<defs><pattern id="offcut-hatch" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">`
    + `<rect width="16" height="16" fill="#f1f5f9"/><line x1="0" y1="0" x2="0" y2="16" stroke="#cbd5e1" stroke-width="4"/></pattern></defs>`
    + `<text x="0" y="${fmt(-pad + font * 1.6)}" font-family="sans-serif" font-size="${Math.round(font * 1.35)}" font-weight="700" fill="#0f172a">${xml(`${texts.sheet} ${sheet.index} · ${formatDimension(W)} × ${formatDimension(H)} mm`)}</text>`
    + `<rect x="0" y="0" width="${fmt(W)}" height="${fmt(H)}" fill="#ffffff" stroke="#0f172a" stroke-width="4"/>`
    + `<rect x="${fmt(options.trim)}" y="${fmt(options.trim)}" width="${fmt(W - options.trim * 2)}" height="${fmt(H - options.trim * 2)}" fill="none" stroke="#f59e0b" stroke-width="2" stroke-dasharray="16 10"/>`
    + offcutRects
    + `<g>${ripLines}</g>${pieces}`
    + `<line x1="0" y1="${-pad / 2}" x2="${fmt(W)}" y2="${-pad / 2}" stroke="#64748b" stroke-width="2"/>`
    + `<text x="${fmt(W / 2)}" y="${-pad / 2 - 12}" text-anchor="middle" font-family="sans-serif" font-size="${font}" fill="#0f172a">${formatDimension(W)} mm</text>`
    + `<text x="${-pad / 2}" y="${fmt(H / 2)}" transform="rotate(-90 ${-pad / 2} ${fmt(H / 2)})" text-anchor="middle" font-family="sans-serif" font-size="${font}" fill="#0f172a">${formatDimension(H)} mm</text>`
    + `<text x="0" y="${fmt(H + bottomPad * 0.55)}" font-family="sans-serif" font-size="${small}" fill="#475569">${xml(`${texts.allowance}: +${formatDimension(options.allowanceWidth)} / +${formatDimension(options.allowanceHeight)} mm · ${texts.trim}: ${formatDimension(options.trim)} mm · kerf ${formatDimension(options.kerf)} mm`)}</text>`
    + col.join('')
    + `</svg>`
}

/** Numbered cuts for one sheet: trim, rip every row, then crosscut it. */
export function cutSequence(sheet: CutSheetPlan, options: CutLayoutOptions, texts: CutLayoutTexts): string[] {
  const sequence = [`${texts.trim}: ${formatDimension(options.trim)} mm`]
  sheet.rows.forEach((row) => sequence.push(`${texts.rip} R${row.index + 1}: ${formatDimension(row.height)} mm`))
  sheet.rows.forEach((row) => {
    sequence.push(`${texts.crosscut} R${row.index + 1}: ${row.widths.map(formatDimension).join(' + ')} mm`)
  })
  return sequence
}

/** A4 landscape printout: one page per sheet, drawing, sequence, offcuts and the piece table. */
export function cutPlanHtml(
  plan: CutLayoutPlan,
  name: (key: string) => string,
  texts: CutLayoutTexts,
  material: (id: string) => string = (id) => id,
): string {
  if (!plan.sheets.length) {
    return `<!doctype html><html lang="${i18n.language || 'en'}"><head><meta charset="utf-8"><title>${xml(texts.title)}</title></head><body><h1>${xml(texts.title)}</h1><p>${xml(texts.oversize)}</p></body></html>`
  }
  const absHead = texts.abs ?? texts.edge ?? 'ABS'
  const pages = plan.sheets.map((sheet) => {
    const rows = sheet.placements.map((placement) => `<tr><td>${xml(placement.code)}</td><td>${xml(name(placement.nameKey))}</td>`
      + `<td><strong>${formatDimension(placement.finishedWidth)} × ${formatDimension(placement.finishedHeight)}</strong></td>`
      + `<td>${formatDimension(placement.width)} × ${formatDimension(placement.height)}</td>`
      + `<td>${xml(edgeMark(placement.edge))}</td>`
      + `<td>${placement.row + 1}</td></tr>`).join('')
    const sequence = cutSequence(sheet, plan.options, texts).map((line) => `<li>${xml(line)}</li>`).join('')
    const offcuts = sheet.offcuts.map((offcut, index) => `<tr><td>${index + 1}</td><td>${formatDimension(offcut.width)} × ${formatDimension(offcut.height)}</td>`
      + `<td>${(offcut.width * offcut.height / 1_000_000).toFixed(2)}</td></tr>`).join('')
    const percent = sheet.area > 0 ? Math.round((sheet.usedArea / sheet.area) * 100) : 0
    // A crowded sheet gets a slightly smaller drawing so the part table still
    // fits on the same A4 landscape page instead of spilling to a second one.
    const compact = sheet.placements.length > 6
    return `<section class="page">`
      + `<h1>${xml(texts.title)} · ${xml(texts.sheet)} ${sheet.index}</h1>`
      + `<p class="meta">${formatDimension(sheet.width)} × ${formatDimension(sheet.height)} mm · ${xml(material(sheet.material))} · ${formatDimension(sheet.thickness)} mm · `
      + `${sheet.placements.length} ${xml(texts.piecesLabel ?? '')} · ${percent}% ${xml(texts.usedLabel ?? '')}</p>`
      + `<div class="draw${compact ? ' compact' : ''}">${cutSheetSvg(sheet, plan.options, name, texts, material)}</div>`
      + `<div class="cols"><div>`
      + `<h2>${xml(texts.sequence)}</h2><ol>${sequence}</ol>`
      + `</div><div>`
      + `<h2>${xml(texts.offcuts ?? 'Offcuts')}</h2>`
      + (offcuts
        ? `<table class="mini"><thead><tr><th>#</th><th>mm</th><th>m²</th></tr></thead><tbody>${offcuts}</tbody></table>`
        : `<p>—</p>`)
      + (texts.labelHint ? `<p class="hint">${xml(texts.labelHint)}</p>` : '')
      + (plan.oversized.length ? `<p class="warn">${xml(texts.oversize)}: ${plan.oversized.map((piece) => piece.code).join(', ')}</p>` : '')
      + `</div></div>`
      + `<table><thead><tr><th>${xml(texts.code)}</th><th>${xml(texts.name)}</th>`
      + `<th>${xml(texts.finished)}</th><th>${xml(texts.cut)}</th><th>${xml(absHead)}</th><th>${xml(texts.row)}</th></tr></thead><tbody>${rows}</tbody></table>`
      + `</section>`
  }).join('')

  return `<!doctype html><html lang="${i18n.language || 'en'}"><head><meta charset="utf-8"><title>${xml(texts.title)}</title><style>`
    + `@page{size:A4 landscape;margin:7mm}html,body{background:#fff;color:#0f172a}`
    + `body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}`
    + `h1{font-size:12pt;margin:0 0 1mm}h2{font-size:8.5pt;margin:1mm 0}p{font-size:7.5pt;margin:0.4mm 0}`
    + `.page{page-break-after:always}.page:last-child{page-break-after:auto}.meta{color:#475569}`
    + `.draw{text-align:center}.draw svg{height:116mm;width:auto;max-width:100%;margin:1mm 0}.draw.compact svg{height:102mm}`
    + `.cols{display:flex;gap:6mm}.cols>div{flex:1}`
    + `ol{margin:0;padding-left:4mm;font-size:7pt;line-height:1.25;columns:2}`
    + `table{width:100%;border-collapse:collapse;font-size:7pt;margin-top:1mm}`
    + `table.mini{width:auto}`
    + `th,td{border:0.3mm solid #94a3b8;padding:0.5mm 1mm;text-align:left}th{background:#e2e8f0}`
    + `.warn{color:#b91c1c;font-weight:600}.hint{color:#0f766e;font-size:7pt}`
    + `</style></head><body>${pages}</body></html>`
}
