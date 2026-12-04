import { featureSpec, type FurnitureFeature, type FurnitureKind } from './furniture'
import { WALL_MOUNT_HEIGHT, type FurnitureProject, type PartRole, type ProjectPart } from './furnitureProjects'

/**
 * Manual edits to a finished furniture project: insert one more shelf or
 * partition, delete a part, and add or clear a single machining feature.
 *
 * These functions are pure — they take the project (or its part list) and give
 * back a new one — so the React tab only wires buttons to them and the rules
 * (carcass clamping, collision avoidance, unique part codes) can be unit-tested
 * without a browser.
 */

/** Quick-add fitting a shop drops on the selected part with one click. */
export type StandardFeatureKind = 'hingeCup' | 'hingePlate' | 'drawerSlide' | 'handleHole' | 'shelfPinRow' | 'connector'

/** The quick-add buttons, in the order the tab shows them. */
export const STANDARD_FEATURES: Array<{ kind: StandardFeatureKind; labelKey: string }> = [
  { kind: 'hingeCup', labelKey: 'project_quick_hinge_cup' },
  { kind: 'hingePlate', labelKey: 'project_quick_hinge_plate' },
  { kind: 'drawerSlide', labelKey: 'project_quick_drawer_slide' },
  { kind: 'handleHole', labelKey: 'project_quick_handle_hole' },
  { kind: 'shelfPinRow', labelKey: 'project_quick_shelf_pin' },
  { kind: 'connector', labelKey: 'project_quick_connector' },
]

/** The clear inside of the carcass, in assembly coordinates (mm, Y up). */
export interface PartInterior {
  minX: number
  maxX: number
  floorY: number
  ceilingY: number
  /** Usable shelf/partition depth and where it starts from the front face. */
  depth: number
  depthStart: number
  thickness: number
  material: string
  edgeThickness: number
}

export interface PartBox {
  position: [number, number, number]
  size: [number, number, number]
}

export interface InsertPartsResult {
  parts: ProjectPart[]
  added: ProjectPart[]
  skipped: number
}

export interface InsertDividerResult {
  parts: ProjectPart[]
  added: ProjectPart[]
  skipped: boolean
}

export interface InsertShelfOptions {
  /** Shelf height from the floor, mm. `null`/missing places it automatically. */
  positionMm?: number | null
  /** How many shelves to insert in one go, 1–6. */
  count?: number
}

export interface InsertDividerOptions {
  /** Partition X (its left face), mm. `null`/missing places it automatically. */
  positionMm?: number | null
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

/** Panels that live outside the usable interior, so they never block a shelf. */
const OUTSIDE_INTERIOR: ReadonlySet<PartRole> = new Set<PartRole>([
  'back', 'upperBack', 'doorLeft', 'doorRight', 'upperDoorLeft', 'upperDoorRight',
  'drawerFront', 'worktop', 'plinth', 'filler',
])

/** Parts a new partition cannot cut through: another partition or a drawer box. */
const PARTITION_BLOCKERS: ReadonlySet<PartRole> = new Set<PartRole>([
  'divider', 'drawerSide', 'drawerBottom', 'drawerBack',
])

export const partBox = (part: ProjectPart): PartBox => ({
  position: [part.assembly.position[0], part.assembly.position[1], part.assembly.position[2]],
  size: [part.assembly.size[0], part.assembly.size[1], part.assembly.size[2]],
})

/** True when two part bodies share more than a touching face, in mm. */
export function boxesOverlap(first: PartBox, second: PartBox, slack = 0.5): boolean {
  return first.position[0] < second.position[0] + second.size[0] - slack
    && first.position[0] + first.size[0] > second.position[0] + slack
    && first.position[1] < second.position[1] + second.size[1] - slack
    && first.position[1] + first.size[1] > second.position[1] + slack
    && first.position[2] < second.position[2] + second.size[2] - slack
    && first.position[2] + first.size[2] > second.position[2] + slack
}

export const partsOverlap = (first: ProjectPart, second: ProjectPart, slack = 0.5): boolean =>
  boxesOverlap(partBox(first), partBox(second), slack)

/** The next free printed part number for the project's own prefix (SK-07, VD-12…). */
function nextCodeWith(used: Set<string>, prefix: string): string {
  let highest = 0
  for (const code of used) {
    const match = /^([A-Za-z]+)-(\d+)$/.exec(code)
    if (match && match[1] === prefix) highest = Math.max(highest, Number(match[2]))
  }
  let index = highest + 1
  let code = `${prefix}-${String(index).padStart(2, '0')}`
  while (used.has(code)) {
    index += 1
    code = `${prefix}-${String(index).padStart(2, '0')}`
  }
  used.add(code)
  return code
}

/** The next free code, without touching real part codes. */
export function nextPartCode(parts: ProjectPart[], prefix?: string): string {
  const chosen = prefix ?? parts[0]?.code.split('-')[0] ?? 'SK'
  return nextCodeWith(new Set(parts.map((part) => part.code)), chosen)
}

const prefixOf = (parts: ProjectPart[]) => parts[0]?.code.split('-')[0] ?? 'SK'

/**
 * The real interior, measured from the built side, bottom and top panels when
 * they are present; only an exotic piece without them falls back to the
 * nominal options.
 */
export function projectInterior(project: FurnitureProject): PartInterior {
  const { options, parts } = project
  const thickness = options.thickness
  const sideLeft = parts.find((part) => part.role === 'sideLeft')
  const sideRight = parts.find((part) => part.role === 'sideRight')
  const bottom = parts.find((part) => part.role === 'bottom')
  const top = parts.find((part) => part.role === 'top')
  const height = options.height
  const wallShift = options.mount === 'wall' ? WALL_MOUNT_HEIGHT : 0
  let minX: number
  let maxX: number
  let floorY: number
  let ceilingY: number
  let rawDepth: number
  if (sideLeft && sideRight) {
    minX = sideLeft.assembly.position[0] + sideLeft.assembly.size[0]
    maxX = sideRight.assembly.position[0]
    floorY = bottom ? bottom.assembly.position[1] + bottom.assembly.size[1] : sideLeft.assembly.position[1] + thickness
    ceilingY = top ? top.assembly.position[1] : sideLeft.assembly.position[1] + sideLeft.assembly.size[1] - thickness
    rawDepth = top ? top.assembly.size[2] : Math.max(options.depth, sideLeft.assembly.size[2])
  } else {
    const plinth = options.mount === 'wall' ? 0 : Math.max(0, Math.min(options.plinthHeight, height / 4))
    const legHeight = options.mount === 'wall' ? 0 : Math.max(0, Math.min(options.legHeight ?? 0, height / 4))
    const lift = Math.max(plinth, legHeight)
    minX = thickness
    maxX = options.width - thickness
    floorY = wallShift + lift + thickness
    ceilingY = wallShift + lift + Math.max(150, height - lift) - thickness
    rawDepth = options.depth
  }
  if (maxX < minX + 60) maxX = minX + 60
  return {
    minX, maxX, floorY, ceilingY,
    depth: Math.max(80, rawDepth - 20),
    depthStart: 10,
    thickness,
    material: options.material,
    edgeThickness: options.edgeThickness,
  }
}

const boxCollides = (box: PartBox, parts: ProjectPart[]): boolean =>
  parts.some((part) => !OUTSIDE_INTERIOR.has(part.role) && boxesOverlap(box, partBox(part)))

/** A panel crosses the horizontal band [y, y + thickness] of a shelf slot. */
const spansHeight = (part: ProjectPart, y: number, thickness: number): boolean =>
  part.assembly.position[1] < y + thickness - 0.5
  && part.assembly.position[1] + part.assembly.size[1] > y + 0.5

const spansDepth = (part: ProjectPart, interior: PartInterior): boolean =>
  part.assembly.position[2] < interior.depthStart + interior.depth - 0.5
  && part.assembly.position[2] + part.assembly.size[2] > interior.depthStart + 0.5

/** Usable width pieces between the partitions that cross the given height. */
function baySegments(parts: ProjectPart[], interior: PartInterior, y: number): Array<[number, number]> {
  const thickness = interior.thickness
  const dividerXs = [...new Set(parts
    .filter((part) => part.role === 'divider' && spansHeight(part, y, thickness) && spansDepth(part, interior))
    .map((part) => part.assembly.position[0])
    .filter((x) => x >= interior.minX - 0.5 && x <= interior.maxX - thickness + 0.5))]
    .sort((first, second) => first - second)
  const segments: Array<[number, number]> = []
  let start = interior.minX
  for (const x of dividerXs) {
    if (x - start > 40) segments.push([start, x])
    start = Math.max(start, x + thickness)
  }
  if (interior.maxX - start > 40) segments.push([start, interior.maxX])
  if (!segments.length) segments.push([interior.minX, interior.maxX])
  return segments
}

const shelfBox = (interior: PartInterior, start: number, y: number, width: number): PartBox => ({
  position: [start, y, interior.depthStart],
  size: [Math.max(1, width), interior.thickness, interior.depth],
})

function shelfSiteFree(parts: ProjectPart[], interior: PartInterior, y: number): boolean {
  const segments = baySegments(parts, interior, y).filter(([start, end]) => end - start >= 40)
  if (!segments.length) return false
  return segments.every(([start, end]) => !boxCollides(shelfBox(interior, start, y, end - start), parts))
}

/** Nearest free shelf height to the wish, moved in 28 mm steps; null means full. */
function resolveShelfY(parts: ProjectPart[], interior: PartInterior, preferred: number): number | null {
  const thickness = interior.thickness
  const minY = interior.floorY
  const maxY = Math.max(minY, interior.ceilingY - thickness)
  const base = clamp(preferred, minY, maxY)
  const step = thickness + 10
  const candidates = [base]
  for (let index = 1; index <= 80; index += 1) {
    candidates.push(base + index * step, base - index * step)
  }
  for (const candidate of candidates) {
    if (candidate < minY - 0.001 || candidate > maxY + 0.001) continue
    if (shelfSiteFree(parts, interior, candidate)) return candidate
  }
  return null
}

/** Auto placement: spread the new shelves over the free height between old ones. */
function freeShelfSlots(parts: ProjectPart[], interior: PartInterior, count: number): number[] {
  const thickness = interior.thickness
  const minY = interior.floorY
  const maxY = Math.max(minY, interior.ceilingY - thickness)
  const bands = parts
    .filter((part) => (part.role === 'shelf' || part.role === 'upperShelf') && spansDepth(part, interior))
    .map((part) => [part.assembly.position[1], part.assembly.position[1] + part.assembly.size[1]] as [number, number])
    .filter(([start, end]) => end > minY - thickness && start < maxY + thickness)
    .sort((first, second) => first[0] - second[0])
  const merged: Array<[number, number]> = []
  for (const [start, end] of bands) {
    const last = merged[merged.length - 1]
    if (last && start <= last[1] + 1) last[1] = Math.max(last[1], end)
    else merged.push([start, end])
  }
  const gaps: Array<[number, number]> = []
  let cursor = minY
  for (const [start, end] of merged) {
    const gapEnd = Math.min(start, maxY) - thickness
    if (gapEnd - cursor >= thickness + 10) gaps.push([cursor, gapEnd])
    cursor = Math.max(cursor, end)
  }
  if (maxY - cursor >= thickness + 10) gaps.push([cursor, maxY])
  if (!gaps.length) {
    return Array.from({ length: count }, (_, index) => clamp(minY + ((maxY - minY) * (index + 1)) / (count + 1), minY, maxY))
  }
  const total = gaps.reduce((sum, [start, end]) => sum + (end - start), 0)
  const slots: number[] = []
  for (let index = 0; index < count; index += 1) {
    let offset = (total * (index + 1)) / (count + 1)
    let placed = gaps[gaps.length - 1][0]
    for (const [start, end] of gaps) {
      const length = end - start
      if (offset <= length) { placed = start + offset; break }
      offset -= length
      placed = start + length
    }
    slots.push(clamp(placed, minY, maxY))
  }
  return slots
}

/**
 * Insert 1–6 shelves, one piece per bay. Without a position they go into the
 * free space; with one they respect the typed height and are nudged or skipped
 * when an old shelf or a drawer body already fills that line.
 */
export function insertShelfParts(project: FurnitureProject, request: InsertShelfOptions = {}): InsertPartsResult {
  const interior = projectInterior(project)
  const thickness = interior.thickness
  const count = clamp(Math.round(request.count ?? 1), 1, 6)
  const minY = interior.floorY
  const maxY = Math.max(minY, interior.ceilingY - thickness)
  const parts = [...project.parts]
  const added: ProjectPart[] = []
  const used = new Set(parts.map((part) => part.code))
  const prefix = prefixOf(parts)
  const requested = typeof request.positionMm === 'number' && Number.isFinite(request.positionMm) ? request.positionMm : null
  let targets: number[]
  if (requested === null) {
    targets = freeShelfSlots(parts, interior, count)
  } else {
    const base = clamp(requested, minY, maxY)
    if (count === 1) {
      targets = [base]
    } else {
      const step = (maxY - base) / count
      targets = Array.from({ length: count }, (_, index) => clamp(base + step * index, minY, maxY))
    }
  }
  let skipped = 0
  for (const target of targets) {
    const y = resolveShelfY(parts, interior, target)
    if (y === null) { skipped += 1; continue }
    let placedHere = 0
    for (const [start, end] of baySegments(parts, interior, y)) {
      const width = end - start
      if (width < 40) continue
      if (boxCollides(shelfBox(interior, start, y, width), parts)) continue
      const code = nextCodeWith(used, prefix)
      const part: ProjectPart = {
        id: code, code, nameKey: 'ui.part_shelf', role: 'shelf',
        width, height: interior.depth, thickness, material: interior.material, quantity: 1,
        features: [],
        edgeBanding: { front: interior.edgeThickness, back: 0.6, left: 0.6, right: 0.6 },
        assembly: { position: [start, y, interior.depthStart], size: [width, thickness, interior.depth] },
      }
      parts.push(part)
      added.push(part)
      placedHere += 1
    }
    if (!placedHere) skipped += 1
  }
  return { parts, added, skipped }
}

const dividerBox = (interior: PartInterior, x: number, height: number): PartBox => ({
  position: [x, interior.floorY, interior.depthStart],
  size: [interior.thickness, height, interior.depth],
})

const dividerBlocked = (parts: ProjectPart[], interior: PartInterior, x: number, height: number): boolean => {
  const box = dividerBox(interior, x, height)
  return parts.some((part) => PARTITION_BLOCKERS.has(part.role) && boxesOverlap(box, partBox(part)))
}

/** Keep a feature inside the new narrower shelf after a split. */
const shiftFeatures = (features: FurnitureFeature[], offset: number, width: number, suffix: string): FurnitureFeature[] =>
  features
    .map((feature) => ({ ...feature, id: `${feature.id}${suffix}`, x: feature.x - offset }))
    .filter((feature) => feature.x >= -1 && feature.x <= width + 1)
    .map((feature) => ({ ...feature, x: clamp(feature.x, 0, width) }))

/** Cut a shelf in two where the new partition stands, so no bodies overlap. */
function splitShelfForDivider(
  part: ProjectPart, interior: PartInterior, dividerX: number, dividerHeight: number,
  used: Set<string>, prefix: string,
): { left: ProjectPart | null; right: ProjectPart | null } | null {
  if (part.role !== 'shelf' && part.role !== 'upperShelf') return null
  if (!spansHeight(part, interior.floorY, dividerHeight) || !spansDepth(part, interior)) return null
  const thickness = interior.thickness
  const [x, y, z] = part.assembly.position
  const [, sizeY, sizeZ] = part.assembly.size
  const width = part.assembly.size[0]
  if (x + width <= dividerX + 0.5 || x >= dividerX + thickness - 0.5) return null
  const leftWidth = dividerX - x
  const rightStart = dividerX + thickness
  const rightWidth = x + width - rightStart
  const left = leftWidth >= 60
    ? {
      ...part,
      width: leftWidth,
      features: shiftFeatures(part.features, 0, leftWidth, '-l'),
      assembly: { position: [x, y, z] as [number, number, number], size: [leftWidth, sizeY, sizeZ] as [number, number, number] },
    }
    : null
  let right: ProjectPart | null = null
  if (rightWidth >= 60) {
    const code = nextCodeWith(used, prefix)
    right = {
      ...part,
      id: code,
      code,
      width: rightWidth,
      features: shiftFeatures(part.features, rightStart - x, rightWidth, '-r'),
      assembly: { position: [rightStart, y, z] as [number, number, number], size: [rightWidth, sizeY, sizeZ] as [number, number, number] },
    }
  }
  return { left, right }
}

/**
 * Insert one vertical partition. A typed X is clamped to the interior and
 * nudged away from another partition or a drawer box; a partition that
 * crosses an existing shelf splits that shelf into two machined pieces, so the
 * part list never contains two bodies in the same place.
 */
export function insertDividerPart(project: FurnitureProject, request: InsertDividerOptions = {}): InsertDividerResult {
  const interior = projectInterior(project)
  const thickness = interior.thickness
  const height = Math.max(100, interior.ceilingY - interior.floorY)
  const minX = interior.minX
  const maxX = Math.max(minX + 60, interior.maxX - thickness)
  const clear = Math.min(40, Math.max(0, (maxX - minX) / 4))
  const xMin = clamp(minX + clear, minX, maxX)
  const xMax = clamp(maxX - clear, xMin, maxX)
  const requested = typeof request.positionMm === 'number' && Number.isFinite(request.positionMm) ? request.positionMm : null
  const desired = requested === null ? null : clamp(requested, xMin, xMax)
  const span = xMax - xMin
  const candidates: number[] = []
  if (desired !== null) candidates.push(desired)
  for (const fraction of [0.5, 1 / 3, 2 / 3, 0.25, 0.75]) candidates.push(xMin + span * fraction)
  const step = Math.max(20, thickness)
  if (desired !== null) {
    for (let index = 1; index <= 10; index += 1) candidates.push(desired + index * step, desired - index * step)
  }
  for (let x = xMin; x <= xMax + 0.01; x += step) candidates.push(x)
  let chosenX: number | null = null
  for (const candidate of candidates) {
    const x = clamp(candidate, xMin, xMax)
    if (!dividerBlocked(project.parts, interior, x, height)) { chosenX = x; break }
  }
  if (chosenX === null) return { parts: project.parts, added: [], skipped: true }

  const used = new Set(project.parts.map((part) => part.code))
  const prefix = prefixOf(project.parts)
  const parts: ProjectPart[] = []
  for (const part of project.parts) {
    const split = splitShelfForDivider(part, interior, chosenX, height, used, prefix)
    if (!split) { parts.push(part); continue }
    if (split.left) parts.push(split.left)
    if (split.right) parts.push(split.right)
  }
  const code = nextCodeWith(used, prefix)
  const divider: ProjectPart = {
    id: code, code, nameKey: 'ui.part_divider', role: 'divider',
    width: interior.depth, height, thickness, material: interior.material, quantity: 1,
    features: [{ id: `${code}-dowel`, kind: 'dowel', x: 60, y: 40, count: 2, spacing: Math.max(80, interior.depth - 100) }],
    edgeBanding: { front: interior.edgeThickness, back: 0.6, left: 0.6, right: 0.6 },
    assembly: { position: [chosenX, interior.floorY, interior.depthStart], size: [thickness, height, interior.depth] },
  }
  parts.push(divider)
  return { parts, added: [divider], skipped: false }
}

/**
 * Delete one part and pick a sensible neighbour to stay selected. Part codes
 * are not part indices and no feature points at another part, so nothing else
 * has to be rewritten; the codes that remain are still unique.
 */
export function removePartAndSelect(parts: ProjectPart[], code: string): { parts: ProjectPart[]; selectedCode: string; removed: ProjectPart | null } {
  const index = parts.findIndex((part) => part.code === code)
  if (index < 0) return { parts, selectedCode: parts[0]?.code ?? '', removed: null }
  const removed = parts[index]
  const remaining = parts.filter((_, partIndex) => partIndex !== index)
  const selectedCode = remaining[Math.min(index, remaining.length - 1)]?.code ?? ''
  return { parts: remaining, selectedCode, removed }
}

/** Clear every feature of one kind from a part ("remove all hinge cups"). */
export function removeFeaturesOfKind(part: ProjectPart, kind: FurnitureKind): ProjectPart {
  return { ...part, features: part.features.filter((feature) => feature.kind !== kind) }
}

/** A standard fitting at a sensible place, always inside the selected part. */
export function standardFeatureFor(kind: StandardFeatureKind, part: ProjectPart): FurnitureFeature {
  const width = Math.max(1, part.width)
  const height = Math.max(1, part.height)
  const insideX = (value: number) => clamp(value, 0, width)
  const insideY = (value: number) => clamp(value, 0, height)
  const id = `std-${kind}-${part.code}-${part.features.length}`
  switch (kind) {
    case 'hingeCup': {
      const spec = featureSpec('hingeCup')
      return { id, kind: 'hingeCup', x: insideX(Math.min(22, width / 2)), y: insideY(height / 2), diameter: spec.diameter, depth: spec.depth, setup: spec.setup }
    }
    case 'hingePlate': {
      const spec = featureSpec('hingePlate')
      return { id, kind: 'hingePlate', x: insideX(37), y: insideY(height / 2), diameter: spec.diameter, depth: spec.depth, setup: spec.setup }
    }
    case 'drawerSlide': {
      const spec = featureSpec('drawerSlide')
      const count = Math.max(2, Math.min(4, Math.round((height - 120) / 96)))
      return { id, kind: 'drawerSlide', x: insideX(Math.min(37, width / 2)), y: insideY(100), count, spacing: 96, diameter: spec.diameter, depth: spec.depth, setup: spec.setup }
    }
    case 'handleHole': {
      const spec = featureSpec('handleHole')
      return { id, kind: 'handleHole', x: insideX(width / 2), y: insideY(Math.max(0, height - 60)), diameter: spec.diameter, depth: spec.depth, setup: spec.setup }
    }
    case 'shelfPinRow': {
      const spec = featureSpec('shelfPin')
      const count = Math.max(3, Math.min(12, Math.floor((height - 160) / 32)))
      return { id, kind: 'shelfPin', x: insideX(Math.min(37, width / 2)), y: insideY(100), count, spacing: 32, diameter: spec.diameter, depth: spec.depth, setup: spec.setup }
    }
    case 'connector':
    default: {
      const spec = featureSpec('dowel')
      return { id, kind: 'dowel', x: insideX(Math.min(60, width / 2)), y: insideY(Math.min(40, height)), count: 2, spacing: 32, diameter: spec.diameter, depth: spec.depth, setup: spec.setup }
    }
  }
}
