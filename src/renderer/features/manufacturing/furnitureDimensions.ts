import type {
  DividerLayoutEntry, FurnitureProject, HandleOrientation, HandleType, PartRole, ProjectOptions, ProjectPart,
  ShelfLayoutEntry,
} from './furnitureProjects'
import { railSpecs } from './furnitureProjects'

/**
 * Every measurement a finished piece is built from, in one report.
 *
 * The shop looks at the 3D body and asks "at what height is that shelf, how far
 * is the handle from the floor, where does the hinge cup sit". Those numbers
 * live in three different places: the project options (overall size, plinth,
 * rail, handle), the exact shelf/divider layouts, and the joinery features
 * machined into each part. This module reads all three back into one flat,
 * human-readable model, so the 3D review can label the piece and the panel
 * beside it can edit the same numbers without a second source of truth.
 *
 * Distances are measured the way a cabinetmaker measures them: from the outer
 * bottom/left/back of the piece in assembly coordinates, mm. The labels carry
 * positions in the very same coordinate space as `projectBodies`, so a badge in
 * the scene sits exactly on the panel it describes.
 */

export type DimensionGroup =
  | 'overall' | 'shelf' | 'divider' | 'handle' | 'hinge' | 'rail' | 'plinth' | 'legs' | 'part'

/** A formatted annotation for the 3D scene. */
export interface DimensionLabel {
  id: string
  group: DimensionGroup
  /** Already formatted, e.g. `Plaukts 2: 931,6 mm / 300 × 1164`. */
  text: string
  /** Assembly coordinates, the same space as `projectBodies` geometry. */
  position: [number, number, number]
  highlight?: boolean
}

export interface DimensionOverall {
  /** Measured envelope of every panel, mm. */
  width: number
  height: number
  depth: number
  /** The nominal sizes the form edits, mm (the same numbers the options hold). */
  optionWidth: number
  optionHeight: number
  optionDepth: number
  min: [number, number, number]
  max: [number, number, number]
}

export interface DimensionShelf {
  index: number
  /** Panels this shelf level is cut into (a divider splits one shelf in two). */
  codes: string[]
  /** Underside height measured from the piece bottom, mm. */
  y: number
  /** Left edge measured from the outer left side, mm. */
  x: number
  /** Board width, mm. */
  width: number
  thickness: number
  /** Z of the shelf front edge, assembly coordinates. */
  frontZ: number
  /** Board depth (the part's height), mm. */
  depth: number
}

export interface DimensionDivider {
  index: number
  codes: string[]
  /** Left face measured from the outer left side, mm. */
  x: number
  thickness: number
  height: number
  /** Z of the divider front edge, assembly coordinates. */
  frontZ: number
}

export interface DimensionHandle {
  partCode: string
  partNameKey: string
  type: HandleType
  /** Distance from the piece bottom to the reference (lower bar hole, knob centre, pocket lower edge), mm. */
  offset: number
  /** Bar length (hole spacing + posts) or pocket length, mm. */
  length: number
  /** Hole spacing of a bar/bow, mm. */
  spacing: number
  orientation: HandleOrientation
  /** A drawer front always pulls horizontally; its height is set from the front top. */
  drawer: boolean
  /** Distance from the front top to the pull line, mm: the drawer handle distance. */
  drop: number
  /** Assembly position of the handle reference. */
  position: [number, number, number]
  featureIds: string[]
}

export interface DimensionHinge {
  partCode: string
  partNameKey: string
  featureId: string
  /** Distance from the piece bottom to the cup centre, mm. */
  bottom: number
  /** Distance from the hinged edge of the door to the cup centre, mm. */
  edge: number
  diameter: number
  depth: number
  /** Assembly position of the cup centre. */
  position: [number, number, number]
}

export interface DimensionRailBay {
  length: number
  position: [number, number, number]
}

export interface DimensionRail {
  /** Height of the rod centre above the unit bottom, mm. */
  height: number
  /** Depth of the rod centre from the cabinet back, mm. */
  depth: number
  diameter: number
  count: number
  /** Total clear tube length across all bays, mm. */
  length: number
  bays: DimensionRailBay[]
  /** `true` when the options ask for the automatic place (0 in the form). */
  automaticHeight: boolean
  automaticDepth: boolean
}

export interface DimensionPlinth {
  height: number
  count: number
  /** Plinth board set back from the door face, mm. */
  setback: number
}

export interface DimensionLegs {
  /** Height of the bought adjustable leg (or the board leg), mm. */
  height: number
  count: number
}

export interface DimensionPart {
  code: string
  role: PartRole
  nameKey: string
  width: number
  height: number
  thickness: number
  /** Min corner in assembly coordinates, mm. */
  position: [number, number, number]
}

export interface FurnitureDimensions {
  /** Assembly Y of the piece bottom (the wall mount height for a wall unit). */
  pieceBottom: number
  overall: DimensionOverall
  /** The options the panel edits, unchanged from the project. */
  options: ProjectOptions
  shelves: DimensionShelf[]
  dividers: DimensionDivider[]
  handles: DimensionHandle[]
  hinges: DimensionHinge[]
  rail: DimensionRail | null
  plinth: DimensionPlinth
  legs: DimensionLegs
  parts: DimensionPart[]
  labels: DimensionLabel[]
  /** A composition is a whole run: its synthetic options are shown read-only. */
  editable: boolean
}

/** Fallback wording for the report's own labels; the UI passes `tx` instead. */
const DEFAULT_LABELS: Record<string, string> = {
  dimension_overall: 'Kopā',
  dimension_width: 'Platums',
  dimension_height: 'Augstums',
  dimension_depth: 'Dziļums',
  dimension_shelf: 'Plaukts',
  dimension_divider: 'Starpsiena',
  dimension_handle: 'Rokturis',
  dimension_hinge: 'Eņģe',
  dimension_rail: 'Štanga',
  dimension_plinth: 'Cokols',
  dimension_legs: 'Kājas',
}

const defaultTranslate = (key: string): string => DEFAULT_LABELS[key] ?? key

/** The 0,1 mm the shop measures with; rounding for display never moves geometry. */
export const roundDimension = (value: number): number => Math.round(value * 10) / 10

/** A dimension the way a Latvian shop writes it: 931,6 mm and not 931.6. */
export function formatDimension(value: number): string {
  if (!Number.isFinite(value)) return '—'
  const rounded = roundDimension(value)
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',')
}

// ── Screen-space label layout ───────────────────────────────────────────────
// The 3D badges used to sit on top of the model and, in a 340 px preview, piled
// up into an unreadable heap. The labels now live in two vertical margin
// columns beside the model: the caller projects each anchor to the canvas, and
// this pure layout decides where every box goes, guaranteeing that no two boxes
// overlap and that none leaves the canvas.

export type DimensionLabelSide = 'left' | 'right'

/** One projected anchor handed to the screen-space layout. */
export interface DimensionLabelAnchor {
  id: string
  group: DimensionGroup
  text: string
  /** Anchor position inside the overlay, in CSS pixels. */
  x: number
  y: number
  /** Which margin the label belongs in; defaults to the nearer half. */
  side?: DimensionLabelSide
  /** Box width/height; derived from the text and the 10.5 px type when omitted. */
  width?: number
  height?: number
  /** Lower numbers survive longest when a margin runs out of room. */
  priority?: number
}

/** A label box that fitted in a margin, with its leader-line anchor. */
export interface DimensionLabelBox {
  id: string
  group: DimensionGroup
  text: string
  side: DimensionLabelSide
  /** Anchor point in overlay pixels (clamped into the canvas). */
  anchorX: number
  anchorY: number
  /** Top-left corner of the box in overlay pixels. */
  x: number
  y: number
  width: number
  height: number
}

/** A label the layout had to leave out when its margin overflowed. */
export interface DimensionHiddenLabel {
  id: string
  group: DimensionGroup
  text: string
}

export interface DimensionLabelLayout {
  labels: DimensionLabelBox[]
  hidden: DimensionHiddenLabel[]
  /** X of the two margin lines: left labels end here, right labels start here. */
  margins: { left: number; right: number }
}

/**
 * Which measurement survives when a margin is full: the overall size first,
 * then the fittings a shop checks most, and the individual parts last — they
 * are the densest group and the panel table lists them in full anyway.
 */
export const DIMENSION_GROUP_PRIORITY: Record<DimensionGroup, number> = {
  overall: 1, rail: 2, plinth: 3, legs: 4, shelf: 5, divider: 6, handle: 7, hinge: 8, part: 9,
}

const LABEL_HEIGHT = 18
const LABEL_MIN_WIDTH = 56
/** Monospace 10.5 px advance (up to 0.6 em), plus a little breathing room. */
const LABEL_CHAR_WIDTH = 6.4
const LABEL_TEXT_PADDING = 12
const LABEL_GAP = 15
const CANVAS_PADDING = 7

/** Width of a label box for its text, in CSS pixels. */
export function estimateDimensionLabelWidth(text: string): number {
  return Math.max(LABEL_MIN_WIDTH, Math.ceil([...text].length * LABEL_CHAR_WIDTH + LABEL_TEXT_PADDING))
}

interface ColumnItem {
  anchor: DimensionLabelAnchor
  width: number
  height: number
  side: DimensionLabelSide
  anchorX: number
  anchorY: number
  desiredY: number
  priority: number
}

/** Lay one margin column out top to bottom; `fits` is false when it overflows. */
function layoutColumn(
  items: ColumnItem[],
  side: DimensionLabelSide,
  canvas: { width: number; height: number; padding: number },
  gap: number,
  margin: number,
): { labels: DimensionLabelBox[]; fits: boolean } {
  const { width, height, padding } = canvas
  const minY = padding
  const maxY = height - padding
  const sorted = [...items].sort((first, second) => (
    first.desiredY - second.desiredY || first.anchorY - second.anchorY || first.anchorX - second.anchorX
  ))
  const boxes = sorted.map((item) => ({
    item,
    y: Math.min(Math.max(item.desiredY, minY), Math.max(minY, maxY - item.height)),
  }))
  // Push down whatever would overlap the label above it.
  for (let index = 1; index < boxes.length; index += 1) {
    const previous = boxes[index - 1]
    const current = boxes[index]
    const lowest = previous.y + previous.item.height + gap
    if (current.y < lowest) current.y = lowest
  }
  // If the column ran off the bottom, push the whole stack back up.
  const last = boxes[boxes.length - 1]
  if (last && last.y + last.item.height > maxY) {
    for (let index = boxes.length - 1; index >= 0; index -= 1) {
      const box = boxes[index]
      const ceiling = index === boxes.length - 1
        ? maxY - box.item.height
        : boxes[index + 1].y - gap - box.item.height
      if (box.y > ceiling) box.y = ceiling
    }
  }
  const fits = boxes.every((box) => box.y >= minY - 0.01 && box.y + box.item.height <= maxY + 0.01)
  const labels = boxes.map((box) => {
    // Left labels end at the left margin line; right labels start at the right
    // one. A narrow canvas can push a long label inwards, but never off-canvas.
    const rawX = side === 'left' ? margin - box.item.width : width - margin
    const x = Math.min(Math.max(rawX, padding), Math.max(padding, width - padding - box.item.width))
    return {
      id: box.item.anchor.id,
      group: box.item.anchor.group,
      text: box.item.anchor.text,
      side,
      anchorX: box.item.anchorX,
      anchorY: box.item.anchorY,
      x,
      y: Math.min(Math.max(box.y, minY), Math.max(minY, maxY - box.item.height)),
      width: box.item.width,
      height: box.item.height,
    }
  })
  return { labels, fits }
}

/**
 * Place projected dimension labels in the two margin columns of an overlay.
 *
 * Every anchor keeps its leader-line origin; the boxes are sorted by anchor
 * height, spread with a minimum gap, clamped inside the canvas, and — when a
 * margin still cannot hold them — the lowest-priority labels are dropped and
 * reported in `hidden` (they are all still in the panel table).
 */
export function placeDimensionLabels(
  anchors: readonly DimensionLabelAnchor[],
  size: { width: number; height: number },
  gap = LABEL_GAP,
): DimensionLabelLayout {
  const width = Math.max(1, Math.round(size.width))
  const height = Math.max(1, Math.round(size.height))
  const padding = Math.min(CANVAS_PADDING, Math.max(1, Math.floor(height / 12)))
  const prepared: ColumnItem[] = []
  for (const anchor of anchors) {
    if (!Number.isFinite(anchor.x) || !Number.isFinite(anchor.y)) continue
    const boxWidth = Math.max(24, Math.round(anchor.width ?? estimateDimensionLabelWidth(anchor.text)))
    const boxHeight = Math.max(10, Math.round(anchor.height ?? LABEL_HEIGHT))
    const anchorX = Math.min(width - padding, Math.max(padding, anchor.x))
    const anchorY = Math.min(height - padding, Math.max(padding, anchor.y))
    prepared.push({
      anchor,
      width: boxWidth,
      height: boxHeight,
      side: anchor.side ?? (anchor.x <= width / 2 ? 'left' : 'right'),
      anchorX,
      anchorY,
      desiredY: Math.min(Math.max(anchorY - boxHeight / 2, padding), Math.max(padding, height - padding - boxHeight)),
      priority: anchor.priority ?? DIMENSION_GROUP_PRIORITY[anchor.group],
    })
  }
  // A label wider than its margin would cross the middle of the model, where
  // it would cover the piece; it cannot be drawn in a side column, so report it
  // hidden and let the panel table carry the number.
  const columnLimit = Math.max(24, Math.floor(width / 2) - padding)
  const hidden: DimensionHiddenLabel[] = []
  const fittable: ColumnItem[] = []
  for (const item of prepared) {
    if (item.width > columnLimit) {
      hidden.push({ id: item.anchor.id, group: item.anchor.group, text: item.anchor.text })
    } else {
      fittable.push(item)
    }
  }
  // A wide label needs a wider margin; the cap keeps the model visible.
  const widest = fittable.reduce((widestBox, item) => Math.max(widestBox, item.width), LABEL_MIN_WIDTH)
  const margin = Math.max(24, Math.min(
    widest + 18,
    Math.max(LABEL_MIN_WIDTH + 8, Math.round(width * 0.42)),
    columnLimit,
  ))

  const labels: DimensionLabelBox[] = []
  for (const side of ['left', 'right'] as const) {
    let items = fittable.filter((item) => item.side === side)
    while (items.length) {
      const attempt = layoutColumn(items, side, { width, height, padding }, Math.max(6, gap), margin)
      if (attempt.fits) {
        labels.push(...attempt.labels)
        break
      }
      // Drop the least important label of this margin and try again. Ties go to
      // the label sitting lowest, which is the one most likely to overflow.
      let drop = 0
      for (let index = 1; index < items.length; index += 1) {
        const candidate = items[index]
        const worst = items[drop]
        if (candidate.priority > worst.priority
          || (candidate.priority === worst.priority && candidate.desiredY >= worst.desiredY)) drop = index
      }
      hidden.push({ id: items[drop].anchor.id, group: items[drop].anchor.group, text: items[drop].anchor.text })
      items = items.filter((_, index) => index !== drop)
    }
  }
  return { labels, hidden, margins: { left: margin, right: margin } }
}

const FRONT_ROLES: ReadonlySet<PartRole> = new Set<PartRole>([
  'doorLeft', 'doorRight', 'drawerFront', 'upperDoorLeft', 'upperDoorRight',
])
const DOOR_ROLES: ReadonlySet<PartRole> = new Set<PartRole>([
  'doorLeft', 'doorRight', 'upperDoorLeft', 'upperDoorRight',
])
const PLINTH_ROLES: ReadonlySet<PartRole> = new Set<PartRole>(['plinth'])

const isDoor = (part: ProjectPart): boolean => DOOR_ROLES.has(part.role)
const isFront = (part: ProjectPart): boolean => FRONT_ROLES.has(part.role)
const leftHinged = (part: ProjectPart): boolean => part.role.endsWith('Left')
const partTop = (part: ProjectPart): number => part.assembly.position[1] + part.assembly.size[1]
const partFrontZ = (part: ProjectPart): number => part.assembly.position[2] + part.assembly.size[2]

/**
 * The assembly Y the piece stands on. A wall unit is drawn hanging at the wall
 * mount height; its own bottom is the lowest panel, not the floor.
 */
export function pieceBottomOf(project: FurnitureProject): number {
  if (!project.parts.length) return 0
  if (project.options.mount !== 'wall') return 0
  return Math.min(...project.parts.map((part) => part.assembly.position[1]))
}

function envelopeOf(project: FurnitureProject): { min: [number, number, number]; max: [number, number, number] } {
  if (!project.parts.length) return { min: [0, 0, 0], max: [0, 0, 0] }
  const min: [number, number, number] = [Infinity, Infinity, Infinity]
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  for (const part of project.parts) {
    for (let axis = 0; axis < 3; axis += 1) {
      min[axis] = Math.min(min[axis], part.assembly.position[axis])
      max[axis] = Math.max(max[axis], part.assembly.position[axis] + part.assembly.size[axis])
    }
  }
  // A unit standing on bought legs has no bottom panel down at the floor: the
  // piece still reaches the floor, so the envelope starts there.
  min[1] = Math.min(min[1], pieceBottomOf(project))
  return { min, max }
}

/** Shelf panels only: an upper-row shelf belongs to another section. */
const shelfParts = (project: FurnitureProject): ProjectPart[] =>
  project.parts.filter((part) => part.role === 'shelf')

/** A partition of the main carcass, never the upper kitchen row's divider. */
function mainDividerParts(project: FurnitureProject): ProjectPart[] {
  const pieceBottom = pieceBottomOf(project)
  const height = project.options.height
  return project.parts.filter((part) => part.role === 'divider'
    && part.assembly.position[1] - pieceBottom <= height + 1)
}

const shelfDepthOf = (part: ProjectPart): number => part.height

/**
 * The exact shelves the piece would be built from, as editable rows. When the
 * shop already set a layout, those rows are the source; otherwise the rows are
 * seeded from the built panels, grouped by height so a shelf cut at a divider
 * is one editable shelf and not two.
 */
export function shelfLayoutOf(project: FurnitureProject): ShelfLayoutEntry[] {
  const options = project.options
  const pieceBottom = pieceBottomOf(project)
  if (options.shelfLayout) {
    return options.shelfLayout.map((entry) => ({
      id: entry.id,
      y: roundDimension(Number(entry.y)),
      x: roundDimension(Number(entry.x)),
      width: entry.width > 0 ? roundDimension(Number(entry.width)) : roundDimension(options.width - options.thickness - Number(entry.x)),
    }))
  }
  const groups = new Map<number, ProjectPart[]>()
  for (const part of shelfParts(project)) {
    const y = roundDimension(part.assembly.position[1] - pieceBottom)
    const group = groups.get(y) ?? []
    group.push(part)
    groups.set(y, group)
  }
  return [...groups.entries()]
    .sort(([first], [second]) => first - second)
    .map(([y, group]) => {
      const x = Math.min(...group.map((part) => part.assembly.position[0]))
      const end = Math.max(...group.map((part) => part.assembly.position[0] + part.assembly.size[0]))
      return { id: group[0].code, y, x: roundDimension(x), width: roundDimension(end - x) }
    })
}

/** The exact middle partitions of the main carcass, as editable rows. */
export function dividerLayoutOf(project: FurnitureProject): DividerLayoutEntry[] {
  if (project.options.dividerLayout) {
    return project.options.dividerLayout.map((entry) => ({ id: entry.id, x: roundDimension(Number(entry.x)) }))
  }
  const groups = new Map<number, ProjectPart[]>()
  for (const part of mainDividerParts(project)) {
    const x = roundDimension(part.assembly.position[0])
    const group = groups.get(x) ?? []
    group.push(part)
    groups.set(x, group)
  }
  return [...groups.entries()]
    .sort(([first], [second]) => first - second)
    .map(([x, group]) => ({ id: group[0].code, x }))
}

/** One edited shelf row, with every other row kept exactly as it was. */
export function patchShelfLayout(
  project: FurnitureProject, index: number, patch: Partial<ShelfLayoutEntry>,
): ShelfLayoutEntry[] {
  return shelfLayoutOf(project).map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row))
}

/** One edited partition row, with every other row kept exactly as it was. */
export function patchDividerLayout(
  project: FurnitureProject, index: number, patch: Partial<DividerLayoutEntry>,
): DividerLayoutEntry[] {
  return dividerLayoutOf(project).map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row))
}

function buildShelves(project: FurnitureProject, pieceBottom: number): DimensionShelf[] {
  const options = project.options
  const layout = options.shelfLayout
  const parts = shelfParts(project)
  const partAt = (y: number, x: number, width: number): ProjectPart[] => parts.filter((part) => (
    Math.abs(part.assembly.position[1] - pieceBottom - y) < 1.01
    && part.assembly.position[0] >= x - 1.01
    && part.assembly.position[0] + part.assembly.size[0] <= x + width + 1.01
  ))
  const rows = shelfLayoutOf(project)
  return rows.map((row, index) => {
    const matched = layout ? partAt(row.y, row.x, row.width) : parts.filter((part) => (
      Math.abs(part.assembly.position[1] - pieceBottom - row.y) < 0.51
      && part.assembly.position[0] >= row.x - 0.51
      && part.assembly.position[0] + part.assembly.size[0] <= row.x + row.width + 0.51
    ))
    return {
      index,
      codes: matched.map((part) => part.code),
      y: row.y,
      x: row.x,
      width: row.width,
      thickness: matched[0]?.thickness ?? options.thickness,
      frontZ: matched.length ? Math.max(...matched.map(partFrontZ)) : options.depth,
      depth: matched[0] ? shelfDepthOf(matched[0]) : Math.max(80, options.depth - 20),
    }
  })
}

function buildDividers(project: FurnitureProject): DimensionDivider[] {
  const options = project.options
  const parts = mainDividerParts(project)
  const rows = dividerLayoutOf(project)
  const layout = options.dividerLayout
  return rows.map((row, index) => {
    const matched = layout
      ? parts.filter((part) => Math.abs(part.assembly.position[0] - row.x) < 1.01)
      : parts.filter((part) => Math.abs(part.assembly.position[0] - row.x) < 0.51)
    return {
      index,
      codes: matched.map((part) => part.code),
      x: row.x,
      thickness: matched[0]?.thickness ?? options.thickness,
      height: matched[0]?.assembly.size[1] ?? Math.max(100, options.height - options.thickness * 2),
      frontZ: matched.length ? Math.max(...matched.map(partFrontZ)) : options.depth,
    }
  })
}

/** The bar/bow, knob or finger-pull a front carries, read from its own joinery. */
function buildHandles(project: FurnitureProject, pieceBottom: number): DimensionHandle[] {
  const options = project.options
  const rows: DimensionHandle[] = []
  for (const part of project.parts) {
    if (!isFront(part)) continue
    const top = partTop(part)
    const holes = part.features.filter((feature) => feature.kind === 'handleHole')
    const pocket = part.features.find((feature) => feature.kind === 'pocket'
      && feature.length !== undefined && feature.width !== undefined)
    // A routed profile is a band of grooves across the whole front, not a hole.
    const bands = part.features.filter((feature) => feature.kind === 'groove'
      && feature.length !== undefined && feature.width !== undefined
      && Math.abs((feature.length ?? 0) - part.width) < 1)
    const drawer = part.role === 'drawerFront'
    // A sliding leaf always carries a vertical recessed pull, whatever the
    // handle orientation set for the hinged doors. This holds for a full-height
    // leaf and for an upper leaf over a worktop.
    const sliding = options.doorStyle === 'sliding'
      && /^(upper)?door(Left|Right)$/.test(part.role)
    const base = {
      partCode: part.code,
      partNameKey: part.nameKey,
      // A drawer always pulls horizontally from its centre, whatever the doors
      // were set to; only a door follows the chosen orientation.
      orientation: drawer ? 'horizontal' as const : sliding ? 'vertical' as const : options.handleOrientation,
      drawer,
    }
    if (holes.length >= 2) {
      const [first, second] = holes
      const dx = Math.abs(second.x - first.x)
      const dy = Math.abs(second.y - first.y)
      const horizontal = dx >= dy
      const spacing = horizontal ? dx : dy
      const referenceY = horizontal ? first.y : Math.max(first.y, second.y)
      rows.push({
        ...base,
        type: 'bar',
        offset: roundDimension(top - referenceY - pieceBottom),
        drop: roundDimension(referenceY),
        length: roundDimension(Math.max(60, spacing + 40)),
        spacing: roundDimension(spacing),
        position: [part.assembly.position[0] + (first.x + second.x) / 2, top - referenceY, partFrontZ(part)],
        featureIds: [first.id, second.id],
      })
      continue
    }
    if (holes.length === 1) {
      rows.push({
        ...base,
        type: 'knob',
        offset: roundDimension(top - holes[0].y - pieceBottom),
        drop: roundDimension(holes[0].y),
        length: 0,
        spacing: 0,
        position: [part.assembly.position[0] + holes[0].x, top - holes[0].y, partFrontZ(part)],
        featureIds: [holes[0].id],
      })
      continue
    }
    if (pocket) {
      const height = Math.max(10, pocket.width ?? 42)
      const referenceY = (pocket.y ?? 0) + height
      rows.push({
        ...base,
        type: 'recessed',
        offset: roundDimension(top - referenceY - pieceBottom),
        // A drawer pocket is centred on the pull line, so the line is its middle.
        drop: roundDimension((pocket.y ?? 0) + height / 2),
        length: roundDimension(Math.max(20, pocket.length ?? 90)),
        spacing: roundDimension(height),
        position: [part.assembly.position[0] + (pocket.x ?? 0) + Math.max(20, pocket.length ?? 90) / 2, top - referenceY + height / 2, partFrontZ(part)],
        featureIds: [pocket.id],
      })
      continue
    }
    if (bands.length) {
      const centres = bands.map((band) => (band.y ?? 0) + (band.width ?? 0) / 2)
      const referenceY = centres.reduce((sum, value) => sum + value, 0) / centres.length
      const length = Math.max(...bands.map((band) => band.length ?? part.width))
      rows.push({
        ...base,
        type: 'profile',
        offset: roundDimension(top - referenceY - pieceBottom),
        drop: roundDimension(referenceY),
        length: roundDimension(length),
        spacing: 0,
        position: [part.assembly.position[0] + part.width / 2, top - referenceY, partFrontZ(part)],
        featureIds: bands.map((band) => band.id),
      })
      continue
    }
    // The continuous base-run profile replaces the separate pulls, so a run
    // whose strip is drawn as one hardware body still reports the fronts.
    const profileRun = (options.longLowerHandle && options.handleType !== 'none')
      || options.handleType === 'profile'
    if (profileRun && (part.role === 'doorLeft' || part.role === 'doorRight' || part.role === 'drawerFront')) {
      const height = part.assembly.size[1]
      const reference = options.handleOrientation === 'vertical' ? height / 2 : Math.min(60, height / 2)
      rows.push({
        ...base,
        type: 'profile',
        offset: roundDimension(top - reference - pieceBottom),
        drop: roundDimension(reference),
        length: roundDimension(part.width),
        spacing: 0,
        position: [part.assembly.position[0] + part.width / 2, top - reference, partFrontZ(part)],
        featureIds: [],
      })
    }
  }
  return rows
}

function buildHinges(project: FurnitureProject, pieceBottom: number): DimensionHinge[] {
  const rows: DimensionHinge[] = []
  for (const part of project.parts) {
    if (!isDoor(part)) continue
    const top = partTop(part)
    for (const cup of part.features.filter((feature) => feature.kind === 'hingeCup')) {
      const cupY = top - cup.y
      rows.push({
        partCode: part.code,
        partNameKey: part.nameKey,
        featureId: cup.id,
        bottom: roundDimension(cupY - pieceBottom),
        edge: roundDimension(leftHinged(part) ? cup.x : part.width - cup.x),
        diameter: cup.diameter ?? project.options.hingeCupDiameter,
        depth: cup.depth ?? project.options.hingeCupDepth,
        position: [part.assembly.position[0] + cup.x, cupY, partFrontZ(part)],
      })
    }
  }
  return rows
}

/**
 * The height of the carcass bottom above the floor: the plinth or the legs.
 * Rail heights are counted from this line, exactly as the options and the
 * wardrobe form describe them.
 */
function unitLiftOf(project: FurnitureProject): number {
  const options = project.options
  if (options.mount === 'wall' || options.niche === 'washer') return 0
  const plinth = Math.max(0, Math.min(options.plinthHeight, options.height / 4))
  const legs = Math.max(0, Math.min(options.legHeight ?? 0, options.height / 4))
  return Math.max(plinth, legs)
}

function buildRail(project: FurnitureProject, pieceBottom: number): DimensionRail | null {
  const specs = railSpecs(project)
  if (!specs.length) return null
  const first = specs[0]
  const unitBottom = pieceBottom + unitLiftOf(project)
  return {
    height: roundDimension(first.position[1] - unitBottom),
    depth: roundDimension(first.position[2]),
    diameter: first.diameter,
    count: specs.length,
    length: roundDimension(specs.reduce((sum, rail) => sum + rail.length, 0)),
    bays: specs.map((rail) => ({
      length: roundDimension(rail.length),
      position: [rail.position[0] + rail.length / 2, rail.position[1], rail.position[2]],
    })),
    automaticHeight: !(Number(project.options.hangingRailHeight) > 0),
    automaticDepth: !(Number(project.options.hangingRailDepth) > 0),
  }
}

function buildPlinth(project: FurnitureProject): DimensionPlinth {
  const options = project.options
  const boards = project.parts.filter((part) => PLINTH_ROLES.has(part.role))
  const height = options.mount === 'wall' ? 0 : Math.max(0, Math.min(options.plinthHeight, options.height / 4))
  return {
    height: roundDimension(height),
    count: boards.reduce((sum, part) => sum + Math.max(1, part.quantity), 0),
    setback: options.plinthSetback,
  }
}

function buildLegs(project: FurnitureProject): DimensionLegs {
  const options = project.options
  const boardLegs = project.parts.filter((part) => part.role === 'leg')
  if (boardLegs.length) {
    return {
      height: roundDimension(Math.max(...boardLegs.map((part) => part.assembly.size[1]))),
      count: boardLegs.reduce((sum, part) => sum + Math.max(1, part.quantity), 0),
    }
  }
  if (options.mount === 'wall') return { height: 0, count: 0 }
  const height = Math.max(
    Math.max(0, Math.min(options.plinthHeight, options.height / 4)),
    Math.max(0, Math.min(options.legHeight ?? 0, options.height / 4)),
  )
  if (height <= 0) return { height: 0, count: 0 }
  const columns = options.width > 1200 ? 3 : 2
  return { height: roundDimension(height), count: columns * 2 }
}

function buildLabels(
  tx: (key: string) => string,
  report: Omit<FurnitureDimensions, 'labels'>,
): DimensionLabel[] {
  const labels: DimensionLabel[] = []
  const { overall, pieceBottom } = report
  const frontZ = overall.max[2]
  const backZ = overall.min[2]
  const midX = (overall.min[0] + overall.max[0]) / 2
  labels.push({
    id: 'overall-width', group: 'overall',
    text: `${tx('dimension_width')}: ${formatDimension(overall.optionWidth)} mm`,
    position: [midX, pieceBottom - 28, frontZ + 40],
  })
  labels.push({
    id: 'overall-height', group: 'overall',
    text: `${tx('dimension_height')}: ${formatDimension(overall.optionHeight)} mm`,
    position: [overall.max[0] + 48, pieceBottom + overall.optionHeight / 2, frontZ + 40],
  })
  labels.push({
    id: 'overall-depth', group: 'overall',
    text: `${tx('dimension_depth')}: ${formatDimension(overall.optionDepth)} mm`,
    position: [midX, pieceBottom - 28, backZ - 40],
  })
  for (const shelf of report.shelves) {
    labels.push({
      id: `shelf-${shelf.index}`, group: 'shelf',
      text: `${tx('dimension_shelf')} ${shelf.index + 1}: ${formatDimension(shelf.y)} mm / `
        + `${formatDimension(shelf.width)} × ${formatDimension(shelf.depth)}`,
      position: [shelf.x + shelf.width / 2, pieceBottom + shelf.y + shelf.thickness / 2, shelf.frontZ + 24],
    })
  }
  for (const divider of report.dividers) {
    labels.push({
      id: `divider-${divider.index}`, group: 'divider',
      text: `${tx('dimension_divider')} ${divider.index + 1}: X ${formatDimension(divider.x)} mm`,
      position: [divider.x + divider.thickness / 2, pieceBottom + divider.height / 2, divider.frontZ + 24],
    })
  }
  for (const [index, handle] of report.handles.entries()) {
    labels.push({
      id: `handle-${index}`, group: 'handle',
      text: `${tx('dimension_handle')}: ${formatDimension(handle.offset)} mm / ${formatDimension(handle.length)}`,
      position: [handle.position[0], handle.position[1], handle.position[2] + 46],
    })
  }
  for (const [index, hinge] of report.hinges.entries()) {
    labels.push({
      id: `hinge-${index}`, group: 'hinge',
      text: `${tx('dimension_hinge')}: ${formatDimension(hinge.bottom)} / ${formatDimension(hinge.edge)}`,
      position: [hinge.position[0], hinge.position[1], hinge.position[2] + 26],
    })
  }
  if (report.rail) {
    const bay = report.rail.bays[0]
    labels.push({
      id: 'rail-0', group: 'rail',
      text: `${tx('dimension_rail')}: ${formatDimension(report.rail.height)} / ${formatDimension(report.rail.depth)}`,
      position: [midX, bay?.position[1] ?? pieceBottom + report.rail.height, Math.min(frontZ + 20, (bay?.position[2] ?? report.rail.depth) + 90)],
    })
  }
  if (report.plinth.height > 0) {
    labels.push({
      id: 'plinth-0', group: 'plinth',
      text: `${tx('dimension_plinth')}: ${formatDimension(report.plinth.height)} mm`,
      position: [overall.min[0] + 60, pieceBottom + report.plinth.height / 2, frontZ + 24],
    })
  }
  if (report.legs.height > 0) {
    labels.push({
      id: 'legs-0', group: 'legs',
      text: `${tx('dimension_legs')}: ${formatDimension(report.legs.height)} mm`,
      position: [overall.max[0] - 60, pieceBottom + report.legs.height / 2, frontZ + 24],
    })
  }
  for (const part of report.parts) {
    labels.push({
      id: `part-${part.code}`, group: 'part',
      text: `${part.code} · ${formatDimension(part.width)}×${formatDimension(part.height)}×${formatDimension(part.thickness)}`,
      position: [
        part.position[0] + part.width / 2,
        part.position[1] + part.height / 2,
        part.position[2] + part.thickness + 6,
      ],
    })
  }
  return labels
}

/**
 * The complete dimension report of a piece: overall sizes, every shelf,
 * divider, handle, hinge, the rail, the plinth and the legs, the whole bill of
 * parts, and the 3D labels that put those numbers next to the model.
 */
export function buildFurnitureDimensions(
  project: FurnitureProject,
  tx: (key: string) => string = defaultTranslate,
): FurnitureDimensions {
  const options = project.options
  const pieceBottom = pieceBottomOf(project)
  const { min, max } = envelopeOf(project)
  const overall: DimensionOverall = {
    width: roundDimension(max[0] - min[0]),
    height: roundDimension(max[1] - min[1]),
    depth: roundDimension(max[2] - min[2]),
    optionWidth: options.width,
    optionHeight: options.height,
    optionDepth: options.depth,
    min,
    max,
  }
  const parts: DimensionPart[] = project.parts.map((part) => ({
    code: part.code,
    role: part.role,
    nameKey: part.nameKey,
    width: part.width,
    height: part.height,
    thickness: part.thickness,
    position: [...part.assembly.position] as [number, number, number],
  }))
  const base: Omit<FurnitureDimensions, 'labels'> = {
    pieceBottom,
    overall,
    options,
    shelves: buildShelves(project, pieceBottom),
    dividers: buildDividers(project),
    handles: buildHandles(project, pieceBottom),
    hinges: buildHinges(project, pieceBottom),
    rail: buildRail(project, pieceBottom),
    plinth: buildPlinth(project),
    legs: buildLegs(project),
    parts,
    editable: !project.composition,
  }
  return { ...base, labels: buildLabels(tx, base) }
}
