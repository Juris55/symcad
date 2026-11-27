import type { FurnitureProject, ProjectPart } from './furnitureProjects'

/**
 * A free cut list for shops without a CNC.
 *
 * Everything is produced inside SymCad: the same bill of parts that drives the
 * 3D body, the G-code and the labels becomes a CSV (or a paste-ready table)
 * with width, height, quantity, material, thickness and the ABS edges. There is
 * no account, subscription or external cutting service involved.
 */
export interface CutServiceEdge {
  front: number
  back: number
  left: number
  right: number
}

export interface CutServicePart {
  code: string
  nameKey: string
  /** Flat panel width, mm. */
  width: number
  /** Flat panel height, mm. */
  height: number
  thickness: number
  quantity: number
  material: string
  /** ABS thickness per side, mm; 0 means a raw edge. */
  edge: CutServiceEdge
  /** The decor grain must stay along the sheet, so the piece cannot turn. */
  grain: boolean
  /** Banded edge length for one piece, mm. */
  edgeLength: number
  /** Area of one piece, m². */
  area: number
}

export interface CutServiceList {
  parts: CutServicePart[]
  /** Distinct panel rows. */
  partCount: number
  /** Physical panels including quantities. */
  pieceCount: number
  /** Total panel area, m². */
  area: number
  /** Total ABS length, mm. */
  edgeLength: number
}

/** Column captions for the exported table; the UI passes them translated. */
export interface CutListHeaders {
  code: string
  name: string
  width: string
  height: string
  quantity: string
  material: string
  thickness: string
  edge: string
}

const clean = (value: number): string => {
  const rounded = Math.round(value * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

const partEdges = (part: ProjectPart): CutServiceEdge => ({
  front: part.edgeBanding.front ?? 0,
  back: part.edgeBanding.back ?? 0,
  left: part.edgeBanding.left ?? 0,
  right: part.edgeBanding.right ?? 0,
})

/** Hidden or non-decor pieces: these may turn to fill the sheet. */
const GRAINLESS_ROLES = new Set(['back', 'upperBack', 'drawerSide', 'drawerBottom', 'drawerBack', 'leg', 'apron'])

/** Banded edge length of one panel: front/back run along width, left/right along height. */
function bandedLength(part: ProjectPart, edge: CutServiceEdge): number {
  return (edge.front > 0 ? part.width : 0)
    + (edge.back > 0 ? part.width : 0)
    + (edge.left > 0 ? part.height : 0)
    + (edge.right > 0 ? part.height : 0)
}

export function serviceCutList(project: FurnitureProject): CutServiceList {
  const parts = project.parts.map((part) => {
    const edge = partEdges(part)
    return {
      code: part.code,
      nameKey: part.nameKey,
      width: part.width,
      height: part.height,
      thickness: part.thickness,
      quantity: part.quantity,
      material: part.material,
      edge,
      grain: !GRAINLESS_ROLES.has(part.role),
      edgeLength: bandedLength(part, edge),
      area: (part.width * part.height) / 1_000_000,
    }
  })
  return {
    parts,
    partCount: parts.length,
    pieceCount: parts.reduce((sum, part) => sum + part.quantity, 0),
    area: parts.reduce((sum, part) => sum + part.area * part.quantity, 0),
    edgeLength: parts.reduce((sum, part) => sum + part.edgeLength * part.quantity, 0),
  }
}

/**
 * Banded sides only, self-explaining on a shop printout: `F1 B0.6 L0.6 R0.6`.
 * F = front, B = back, L = left, R = right.
 */
export function edgeMark(edge: CutServiceEdge): string {
  const marks: string[] = []
  if (edge.front > 0) marks.push(`F${clean(edge.front)}`)
  if (edge.back > 0) marks.push(`B${clean(edge.back)}`)
  if (edge.left > 0) marks.push(`L${clean(edge.left)}`)
  if (edge.right > 0) marks.push(`R${clean(edge.right)}`)
  return marks.length ? marks.join(' ') : '-'
}

const csvCell = (value: string): string => (/[;"\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)

/** One line per part row, with a BOM so Excel opens the file in UTF-8. */
export function cutServiceCsv(
  list: CutServiceList,
  name: (nameKey: string) => string,
  headers: CutListHeaders,
): string {
  const rows: string[][] = [[
    headers.code, headers.name, headers.width, headers.height,
    headers.quantity, headers.material, headers.thickness, headers.edge,
  ]]
  list.parts.forEach((part) => {
    rows.push([
      part.code, name(part.nameKey), clean(part.width), clean(part.height),
      String(part.quantity), part.material, clean(part.thickness), edgeMark(part.edge),
    ])
  })
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`
}

/** The same table as tab-separated text, ready to paste into a spreadsheet. */
export function cutServiceClipboard(
  list: CutServiceList,
  name: (nameKey: string) => string,
  headers: CutListHeaders,
): string {
  const rows = [[
    headers.code, headers.name, headers.width, headers.height,
    headers.quantity, headers.material, headers.thickness, headers.edge,
  ].join('\t')]
  list.parts.forEach((part) => {
    rows.push([
      part.code, name(part.nameKey), clean(part.width), clean(part.height), String(part.quantity),
      part.material, clean(part.thickness), edgeMark(part.edge),
    ].join('\t'))
  })
  return rows.join('\n')
}

/** One-line summary for the project panel. */
export function cutServiceSummary(list: CutServiceList): string {
  const edge = (list.edgeLength / 1000).toFixed(1)
  return `${list.partCount} · ${list.pieceCount} · ${list.area.toFixed(2)} m² · ${edge} m ABS`
}
