import { csvTable } from './csv'
import { formatDimension } from './furnitureDimensions'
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
  if (edge.front > 0) marks.push(`F${formatDimension(edge.front)}`)
  if (edge.back > 0) marks.push(`B${formatDimension(edge.back)}`)
  if (edge.left > 0) marks.push(`L${formatDimension(edge.left)}`)
  if (edge.right > 0) marks.push(`R${formatDimension(edge.right)}`)
  return marks.length ? marks.join(' ') : '-'
}

/** The part table as rows of cells, shared by the CSV and the paste version. */
function cutListRows(
  list: CutServiceList,
  name: (nameKey: string) => string,
  headers: CutListHeaders,
): string[][] {
  return [
    [
      headers.code, headers.name, headers.width, headers.height,
      headers.quantity, headers.material, headers.thickness, headers.edge,
    ],
    ...list.parts.map((part) => [
      part.code, name(part.nameKey), formatDimension(part.width), formatDimension(part.height),
      String(part.quantity), part.material, formatDimension(part.thickness), edgeMark(part.edge),
    ]),
  ]
}

/**
 * One line per part row in the shared CSV dialect: a `,` in the decimal place
 * so `814,7` lands as a number and not as text. No `sep=;` hint: Excel
 * understands it, but LibreOffice and most parsers read it as a first data row.
 */
export function cutServiceCsv(
  list: CutServiceList,
  name: (nameKey: string) => string,
  headers: CutListHeaders,
): string {
  return csvTable(cutListRows(list, name, headers))
}

/** The same table as tab-separated text, ready to paste into a spreadsheet. */
export function cutServiceClipboard(
  list: CutServiceList,
  name: (nameKey: string) => string,
  headers: CutListHeaders,
): string {
  return cutListRows(list, name, headers).map((row) => row.join('\t')).join('\n')
}

/** One-line summary for the project panel. */
export function cutServiceSummary(list: CutServiceList): string {
  const edge = (list.edgeLength / 1000).toFixed(1)
  return `${list.partCount} · ${list.pieceCount} · ${list.area.toFixed(2)} m² · ${edge} m ABS`
}
