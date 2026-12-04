import { csvTable } from './csv'
import { formatDimension } from './furnitureDimensions'
import { panelMass, sheetMaterialById, sheetPrice, SHEET_MATERIALS } from './materials'

/**
 * Professional sheet nesting.
 *
 * The shelf packer in `nesting.ts` is fine for a few plates; a cabinet job
 * needs more: real sheet sizes (2440×1220, 2800×2070 …), a trim allowance at
 * the edges, a part gap that depends on the bit, grain direction that forbids
 * rotating a veneered door, offcuts worth keeping, and a cut list a shop can
 * take to the saw. This uses the MaxRects best-short-side-fit packer, which
 * fills the end of a sheet far better than shelf rows, and reports utilisation
 * per sheet together with the reusable offcuts.
 */
export interface SheetSize {
  id: string
  labelKey: string
  width: number
  depth: number
}

export const SHEET_SIZES: SheetSize[] = [
  { id: 's2440x1220', labelKey: 'ui.sheet_2440_1220', width: 2440, depth: 1220 },
  { id: 's2500x1250', labelKey: 'ui.sheet_2500_1250', width: 2500, depth: 1250 },
  { id: 's2800x2070', labelKey: 'ui.sheet_2800_2070', width: 2800, depth: 2070 },
  { id: 's3050x1220', labelKey: 'ui.sheet_3050_1220', width: 3050, depth: 1220 },
  { id: 's2070x2800', labelKey: 'ui.sheet_2070_2800', width: 2070, depth: 2800 },
  { id: 's1220x610', labelKey: 'ui.sheet_1220_610', width: 1220, depth: 610 },
]

export interface SheetStock {
  id: string
  /** Display label: a standard size key or the user's own name. */
  label?: string
  labelKey?: string
  width: number
  depth: number
  material: string
  thickness: number
}

export function sheetStock(size: SheetSize, material = 'melamine', thickness = 18): SheetStock {
  return { id: `${size.id}-${material}-${thickness}`, labelKey: size.labelKey, width: size.width, depth: size.depth, material, thickness }
}

export function customSheet(width: number, depth: number, material = 'melamine', thickness = 18, label = ''): SheetStock {
  return {
    id: `custom-${Math.round(width)}x${Math.round(depth)}-${material}-${thickness}`,
    label: label || `${Math.round(width)}×${Math.round(depth)}`,
    width: Math.max(50, width), depth: Math.max(50, depth), material, thickness,
  }
}

export interface NestPartPro {
  id: string
  name: string
  width: number
  depth: number
  quantity: number
  /** Veneered or laminated face: the grain must follow the sheet. */
  grain?: boolean
  /** Edge banding note, carried into the cut list. */
  banding?: string
}

export interface NestConfig {
  sheet: SheetStock
  kerf: number
  /** Space between parts, mm. */
  gap: number
  /** Skip at the sheet edge, mm. */
  margin: number
  /** Extra trim off the factory edge, mm. */
  trim: number
  rotate: boolean
  respectGrain: boolean
  /** Offcuts smaller than this are treated as waste, mm. */
  minOffcut: number
  maxSheets: number
}

export function defaultNestConfig(sheet = sheetStock(SHEET_SIZES[0])): NestConfig {
  const material = sheetMaterialById(sheet.material)
  return {
    sheet, kerf: material.kerf, gap: 10, margin: 10, trim: 5,
    rotate: true, respectGrain: material.grain, minOffcut: 200, maxSheets: 20,
  }
}

export interface NestPlacementPro {
  id: string
  name: string
  sheet: number
  x: number
  y: number
  width: number
  depth: number
  rotated: boolean
  grain: boolean
  banding: string
}

export interface Offcut { x: number; y: number; width: number; depth: number }

export interface SheetPlan {
  index: number
  placements: NestPlacementPro[]
  utilisation: number
  offcuts: Offcut[]
  cutLength: number
  mass: number
  price: number
}

export interface NestPlan {
  sheets: SheetPlan[]
  placements: NestPlacementPro[]
  unplaced: string[]
  utilisation: number
  area: number
  cutLength: number
  mass: number
  price: number
}

interface Rect { x: number; y: number; width: number; depth: number }

const intersects = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.depth && b.y < a.y + a.depth

const contains = (outer: Rect, inner: Rect) =>
  inner.x >= outer.x && inner.y >= outer.y
  && inner.x + inner.width <= outer.x + outer.width
  && inner.y + inner.depth <= outer.y + outer.depth

/** Split free rectangles around a placed part and drop the contained ones. */
function splitFree(free: Rect[], placed: Rect): Rect[] {
  const next: Rect[] = []
  for (const rect of free) {
    if (!intersects(rect, placed)) { next.push(rect); continue }
    if (placed.x > rect.x) next.push({ x: rect.x, y: rect.y, width: placed.x - rect.x, depth: rect.depth })
    if (placed.x + placed.width < rect.x + rect.width) {
      next.push({ x: placed.x + placed.width, y: rect.y, width: rect.x + rect.width - (placed.x + placed.width), depth: rect.depth })
    }
    if (placed.y > rect.y) next.push({ x: rect.x, y: rect.y, width: rect.width, depth: placed.y - rect.y })
    if (placed.y + placed.depth < rect.y + rect.depth) {
      next.push({ x: rect.x, y: placed.y + placed.depth, width: rect.width, depth: rect.y + rect.depth - (placed.y + placed.depth) })
    }
  }
  return next.filter((rect, index) => rect.width > 1 && rect.depth > 1
    && !next.some((other, otherIndex) => otherIndex !== index && contains(other, rect)
      && (other.width !== rect.width || other.depth !== rect.depth || other.x !== rect.x || other.y !== rect.y)))
}

interface Candidate { rect: Rect; width: number; depth: number; rotated: boolean; score: number }

/** Best short side fit over both orientations. */
function findPlacement(free: Rect[], width: number, depth: number, allowRotate: boolean): Candidate | null {
  let best: Candidate | null = null
  for (const rect of free) {
    const orientations: Array<{ width: number; depth: number; rotated: boolean }> = [{ width, depth, rotated: false }]
    if (allowRotate && width !== depth) orientations.push({ width: depth, depth: width, rotated: true })
    for (const orientation of orientations) {
      if (orientation.width > rect.width + 1e-6 || orientation.depth > rect.depth + 1e-6) continue
      const leftoverX = rect.width - orientation.width
      const leftoverY = rect.depth - orientation.depth
      const score = Math.min(leftoverX, leftoverY) * 1000 + Math.max(leftoverX, leftoverY)
      if (!best || score < best.score) best = { rect, ...orientation, score }
    }
  }
  return best
}

/** Nest the part list; extra sheets are added until everything fits. */
export function nestPro(parts: NestPartPro[], config: NestConfig): NestPlan {
  const sheet = config.sheet
  const material = sheetMaterialById(sheet.material)
  const inset = config.margin + config.trim
  const usable: Rect = {
    x: inset, y: inset,
    width: Math.max(1, sheet.width - inset * 2),
    depth: Math.max(1, sheet.depth - inset * 2),
  }
  const instances: Array<NestPartPro & { instance: number }> = []
  for (const part of parts) {
    for (let instance = 0; instance < Math.max(0, Math.round(part.quantity)); instance += 1) {
      instances.push({ ...part, instance })
    }
  }
  // Largest first: MaxRects behaves best when the big pieces go down early.
  instances.sort((first, second) => Math.max(second.width, second.depth) - Math.max(first.width, first.depth))

  const sheets: Array<{ placements: NestPlacementPro[]; free: Rect[] }> = []
  const unplaced: string[] = []

  for (const part of instances) {
    let placed = false
    for (let index = 0; index < sheets.length && !placed; index += 1) {
      const candidate = findPlacement(sheets[index].free, part.width + config.gap, part.depth + config.gap,
        config.rotate && (!config.respectGrain || !part.grain || !material.grain))
      if (!candidate) continue
      const placedRect: Rect = { x: candidate.rect.x, y: candidate.rect.y, width: candidate.width, depth: candidate.depth }
      sheets[index].free = splitFree(sheets[index].free, placedRect)
      sheets[index].placements.push({
        id: `${part.id}#${part.instance}`, name: part.name, sheet: index,
        x: placedRect.x, y: placedRect.y,
        width: candidate.width - config.gap, depth: candidate.depth - config.gap,
        rotated: candidate.rotated, grain: Boolean(part.grain), banding: part.banding ?? '',
      })
      placed = true
    }
    if (placed) continue
    if (sheets.length >= config.maxSheets) { unplaced.push(part.name); continue }
    const free: Rect[] = [usable]
    const index = sheets.length
    const candidate = findPlacement(free, part.width + config.gap, part.depth + config.gap,
      config.rotate && (!config.respectGrain || !part.grain || !material.grain))
    if (!candidate) { unplaced.push(part.name); continue }
    const placedRect: Rect = { x: candidate.rect.x, y: candidate.rect.y, width: candidate.width, depth: candidate.depth }
    sheets.push({ placements: [], free: splitFree(free, placedRect) })
    sheets[index].placements.push({
      id: `${part.id}#${part.instance}`, name: part.name, sheet: index,
      x: placedRect.x, y: placedRect.y,
      width: candidate.width - config.gap, depth: candidate.depth - config.gap,
      rotated: candidate.rotated, grain: Boolean(part.grain), banding: part.banding ?? '',
    })
  }

  const sheetArea = Math.max(1, sheet.width * sheet.depth)
  const plans: SheetPlan[] = sheets.map((entry, index) => {
    const area = entry.placements.reduce((sum, placement) => sum + placement.width * placement.depth, 0)
    const offcuts = entry.free
      .filter((rect) => rect.width >= config.minOffcut && rect.depth >= config.minOffcut)
      .map((rect) => ({ x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), depth: Math.round(rect.depth) }))
      .sort((first, second) => second.width * second.depth - first.width * first.depth)
      .slice(0, 8)
    return {
      index,
      placements: entry.placements,
      utilisation: area / sheetArea,
      offcuts,
      cutLength: entry.placements.reduce((sum, placement) => sum + 2 * (placement.width + placement.depth), 0),
      mass: panelMass(material, sheet.width, sheet.depth, sheet.thickness),
      price: sheetPrice(material, sheet.width, sheet.depth),
    }
  })

  const placements = plans.flatMap((plan) => plan.placements)
  const area = placements.reduce((sum, placement) => sum + placement.width * placement.depth, 0)
  return {
    sheets: plans,
    placements,
    unplaced,
    utilisation: plans.length ? area / (sheetArea * plans.length) : 0,
    area,
    cutLength: plans.reduce((sum, plan) => sum + plan.cutLength, 0),
    mass: plans.reduce((sum, plan) => sum + plan.mass * (plan.placements.length ? 1 : 0), 0),
    price: plans.reduce((sum, plan) => sum + plan.price * (plan.placements.length ? 1 : 0), 0),
  }
}

/** Column captions for the exported table; the UI passes them translated. */
export interface CutListCsvHeaders {
  sheet: string
  pos: string
  part: string
  length: string
  width: string
  rotated: string
  grain: string
  banding: string
  material: string
  thickness: string
  yes: string
  no: string
}

/**
 * Cut list for the shop: one header line and one line per placed part, in the
 * shared CSV dialect, so Excel reads the sizes as numbers and the part names
 * keep their Latvian letters. X and Y are the same in every language, and the
 * material is passed through `materialName`: the shop reads "Melamīns", not the
 * internal id `melamine`.
 *
 * Every line has the same 12 fields. Sheet count, utilisation and price stay in
 * the panel: a short trailing summary row made table-aware parsers reject the
 * file, so the CSV is only the table.
 */
export function cutListCsv(
  plan: NestPlan,
  config: NestConfig,
  headers: CutListCsvHeaders,
  materialName: (id: string) => string,
): string {
  return csvTable([
    [
      headers.sheet, headers.pos, headers.part, headers.length, headers.width, headers.rotated,
      headers.grain, headers.banding, headers.material, headers.thickness, 'X', 'Y',
    ],
    ...plan.placements.map((placement, index) => [
      String(placement.sheet + 1), String(index + 1), placement.name,
      formatDimension(Math.max(placement.width, placement.depth)),
      formatDimension(Math.min(placement.width, placement.depth)),
      placement.rotated ? headers.yes : headers.no, placement.grain ? headers.yes : headers.no, placement.banding,
      materialName(config.sheet.material), formatDimension(config.sheet.thickness),
      formatDimension(placement.x), formatDimension(placement.y),
    ]),
  ])
}

const fmt = (value: number) => value.toFixed(3)

/** One DXF with every sheet, its parts, the kerf contour and the sheet label. */
export function nestProDxf(plan: NestPlan, config: NestConfig): string {
  const lines: string[] = ['0', 'SECTION', '2', 'ENTITIES']
  const rectangle = (x: number, y: number, width: number, depth: number, layer: string) => {
    lines.push(
      '0', 'LWPOLYLINE', '8', layer, '90', '4', '70', '1',
      '10', fmt(x), '20', fmt(y), '10', fmt(x + width), '20', fmt(y),
      '10', fmt(x + width), '20', fmt(y + depth), '10', fmt(x), '20', fmt(y + depth),
    )
  }
  const label = (x: number, y: number, text: string) => {
    lines.push('0', 'TEXT', '8', 'LABEL', '10', fmt(x), '20', fmt(y), '30', '0', '40', '12', '1', text.replace(/[^\x20-\x7E]/g, '?'))
  }
  const sheetHeight = config.sheet.depth
  plan.sheets.forEach((sheet, index) => {
    const offsetY = index * (sheetHeight + 100)
    rectangle(0, offsetY, config.sheet.width, sheetHeight, 'SHEET')
    label(10, offsetY + sheetHeight - 20, `Sheet ${index + 1} ${config.sheet.width}x${sheetHeight} ${config.sheet.material} ${config.sheet.thickness}mm`)
    const half = config.kerf / 2
    for (const placement of sheet.placements) {
      rectangle(placement.x - half, offsetY + placement.y - half,
        placement.width + config.kerf, placement.depth + config.kerf, placement.rotated ? 'CUT-ROT' : 'CUT')
      label(placement.x + 3, offsetY + placement.y + 12, placement.name)
    }
    for (const offcut of sheet.offcuts) {
      lines.push('0', 'LWPOLYLINE', '8', 'OFFCUT', '90', '4', '70', '0',
        '10', fmt(offcut.x), '20', fmt(offsetY + offcut.y), '10', fmt(offcut.x + offcut.width), '20', fmt(offsetY + offcut.y),
        '10', fmt(offcut.x + offcut.width), '20', fmt(offsetY + offcut.y + offcut.depth), '10', fmt(offcut.x), '20', fmt(offsetY + offcut.y + offcut.depth))
    }
  })
  lines.push('0', 'ENDSEC', '0', 'EOF')
  return `${lines.join('\n')}\n`
}

/** Visual plan, one frame per sheet, with offcuts dashed. */
export function nestProSvg(plan: NestPlan, config: NestConfig, light = false): string {
  const sheet = config.sheet
  const scale = Math.min(820 / sheet.width, 620 / sheet.depth)
  const width = sheet.width * scale
  const height = sheet.depth * scale
  const gap = 26
  const sheets = plan.sheets.length ? plan.sheets : [{ index: 0, placements: [], offcuts: [], utilisation: 0, cutLength: 0, mass: 0, price: 0 }]
  const frames = sheets.map((entry, index) => {
    const originY = index * (height + gap)
    const parts = entry.placements.map((placement) => {
      const x = placement.x * scale
      const y = originY + (sheet.depth - placement.y - placement.depth) * scale
      return `<g><rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(placement.width * scale).toFixed(2)}" height="${(placement.depth * scale).toFixed(2)}" fill="${light ? 'rgba(2,132,199,0.12)' : 'rgba(56,189,248,0.18)'}" stroke="${light ? '#0284c7' : '#38bdf8'}"/>`
        + `<text x="${(x + 2).toFixed(2)}" y="${(y + 11).toFixed(2)}" fill="${light ? '#0f172a' : '#e2e8f0'}" font-family="sans-serif" font-size="9">${placement.name}</text></g>`
    }).join('')
    const offcuts = entry.offcuts.map((offcut) => {
      const x = offcut.x * scale
      const y = originY + (sheet.depth - offcut.y - offcut.depth) * scale
      return `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(offcut.width * scale).toFixed(2)}" height="${(offcut.depth * scale).toFixed(2)}" fill="none" stroke="${light ? '#15803d' : '#4ade80'}" stroke-dasharray="4 3"/>`
    }).join('')
    return `<g><rect x="0" y="${originY.toFixed(2)}" width="${width.toFixed(2)}" height="${height.toFixed(2)}" fill="${light ? '#ffffff' : '#0f172a'}" stroke="${light ? '#94a3b8' : '#64748b'}"/>${offcuts}${parts}`
      + `<text x="4" y="${(originY + 12).toFixed(2)}" fill="${light ? '#475569' : '#94a3b8'}" font-family="sans-serif" font-size="9">#${index + 1} · ${(entry.utilisation * 100).toFixed(1)}%</text></g>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width.toFixed(2)} ${(sheets.length * (height + gap)).toFixed(2)}">${frames}</svg>`
}

/** Parts for nesting straight from the current scene bodies, in millimetres. */
export function partsFromFootprints(
  bodies: Array<{ id: string; name: string; width: number; depth: number }>,
  quantities: Record<string, number>,
  grainIds: string[] = [],
): NestPartPro[] {
  return bodies.map((body) => ({
    id: body.id,
    name: body.name,
    width: Math.max(1, Math.ceil(body.width)),
    depth: Math.max(1, Math.ceil(body.depth)),
    quantity: Math.max(1, quantities[body.id] ?? 1),
    grain: grainIds.includes(body.id),
  }))
}

/** Standard stock for a material, filtered to the listed thicknesses. */
export function sheetsForMaterial(materialId: string): SheetStock[] {
  const material = SHEET_MATERIALS.find((entry) => entry.id === materialId) ?? SHEET_MATERIALS[0]
  const thickness = material.thicknesses[Math.min(2, material.thicknesses.length - 1)]
  return SHEET_SIZES.map((size) => sheetStock(size, material.id, thickness))
}
