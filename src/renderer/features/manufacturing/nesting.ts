/**
 * Sheet nesting for laser, plasma and waterjet.
 *
 * Parts arrive as rectangular footprints (the bounding box of a body or of an
 * imported contour), are packed onto stock sheets with a shelf algorithm that
 * also tries a 90° rotation, and are written back as a DXF with one layer per
 * operation. Kerf is applied to the cut contour, and the placements are ordered
 * so the head travels as little as possible between parts.
 */
export interface NestPart {
  id: string
  name: string
  width: number
  depth: number
  quantity: number
  /** Rotating by 90° is allowed for this part. */
  allowRotate?: boolean
}

export interface NestOptions {
  sheetWidth: number
  sheetDepth: number
  margin: number
  gap: number
  /** Cut width; the contour is offset by half of it. */
  kerf: number
  allowRotate: boolean
}

export interface NestPlacement {
  id: string
  name: string
  sheet: number
  x: number
  y: number
  width: number
  depth: number
  rotated: boolean
}

export interface NestResult {
  placements: NestPlacement[]
  sheets: NestPlacement[][]
  /** Part area divided by the stock area actually used. */
  utilisation: number
  unplaced: string[]
}

export const DEFAULT_NEST: NestOptions = {
  sheetWidth: 1000, sheetDepth: 2000, margin: 10, gap: 5, kerf: 0.2, allowRotate: true,
}

/** Shelf packing with an optional 90° rotation, first sheet first. */
export function nestParts(parts: NestPart[], options: NestOptions = DEFAULT_NEST): NestResult {
  const queue: Array<NestPart & { instance: number }> = []
  for (const part of parts) {
    for (let instance = 0; instance < Math.max(1, Math.round(part.quantity)); instance += 1) {
      queue.push({ ...part, instance })
    }
  }
  queue.sort((first, second) => second.width * second.depth - first.width * first.depth)

  const placements: NestPlacement[] = []
  const unplaced: string[] = []
  const usableWidth = options.sheetWidth - options.margin * 2
  const usableDepth = options.sheetDepth - options.margin * 2
  let sheet = 0
  let shelfY = 0
  let shelfHeight = 0
  let cursorX = 0

  for (const part of queue) {
    let placed = false
    for (let attempt = 0; attempt < 2 && !placed; attempt += 1) {
      const rotated = attempt === 1 && options.allowRotate && (part.allowRotate ?? true) && part.width !== part.depth
      const width = rotated ? part.depth : part.width
      const depth = rotated ? part.width : part.depth
      if (width > usableWidth || depth > usableDepth) continue
      for (let guard = 0; guard < 400 && !placed; guard += 1) {
        if (cursorX + width > usableWidth) {
          cursorX = 0
          shelfY += shelfHeight + options.gap
          shelfHeight = 0
        }
        if (shelfY + depth > usableDepth) {
          sheet += 1
          shelfY = 0
          shelfHeight = 0
          cursorX = 0
          continue
        }
        if (cursorX === 0 && shelfHeight === 0) shelfHeight = depth
        shelfHeight = Math.max(shelfHeight, depth)
        placements.push({
          id: `${part.id}#${part.instance}`,
          name: part.name,
          sheet,
          x: options.margin + cursorX,
          y: options.margin + shelfY,
          width,
          depth,
          rotated,
        })
        cursorX += width + options.gap
        placed = true
      }
    }
    if (!placed) unplaced.push(part.name)
  }

  const ordered = orderPlacements(placements)
  const sheetCount = ordered.length ? Math.max(...ordered.map((placement) => placement.sheet)) + 1 : 0
  const sheets: NestPlacement[][] = Array.from({ length: sheetCount }, () => [])
  for (const placement of ordered) sheets[placement.sheet].push(placement)
  const usedArea = placements.reduce((sum, placement) => sum + placement.width * placement.depth, 0)
  const stockArea = sheetCount * options.sheetWidth * options.sheetDepth
  return {
    placements: ordered,
    sheets,
    utilisation: stockArea > 0 ? usedArea / stockArea : 0,
    unplaced,
  }
}

/** Nearest-neighbour ordering, so the head does not jump across the sheet. */
function orderPlacements(placements: NestPlacement[]): NestPlacement[] {
  const remaining = placements.map((placement) => ({ ...placement }))
  const ordered: NestPlacement[] = []
  let x = 0
  let y = 0
  while (remaining.length) {
    let best = 0
    let bestDistance = Infinity
    for (let index = 0; index < remaining.length; index += 1) {
      const candidate = remaining[index]
      const distance = Math.hypot(candidate.x - x, candidate.y - y)
      if (distance < bestDistance) { bestDistance = distance; best = index }
    }
    const next = remaining.splice(best, 1)[0]
    ordered.push(next)
    x = next.x + next.width
    y = next.y + next.depth
  }
  return ordered
}

const fmt = (value: number) => value.toFixed(3)

/** DXF with the sheet outline and one layer per part contour. */
export function nestToDxf(result: NestResult, options: NestOptions = DEFAULT_NEST): string {
  const outline = (x: number, y: number, width: number, depth: number, layer: string) => [
    '0', 'LWPOLYLINE', '8', layer, '90', '4', '70', '1',
    '10', fmt(x), '20', fmt(y),
    '10', fmt(x + width), '20', fmt(y),
    '10', fmt(x + width), '20', fmt(y + depth),
    '10', fmt(x), '20', fmt(y + depth),
  ]
  const blocks: string[][] = []
  for (let sheet = 0; sheet < Math.max(1, result.sheets.length); sheet += 1) {
    blocks.push(['0', 'SECTION', '2', 'ENTITIES'])
    blocks.push(outline(0, 0, options.sheetWidth, options.sheetDepth, 'SHEET'))
    const half = options.kerf / 2
    for (const placement of result.sheets[sheet] ?? []) {
      blocks.push(outline(
        placement.x - half,
        placement.y - half,
        placement.width + options.kerf,
        placement.depth + options.kerf,
        placement.rotated ? 'CUT-ROT' : 'CUT',
      ))
    }
    blocks.push(['0', 'ENDSEC', '0', 'EOF'])
  }
  const flat = blocks.flat()
  return `${flat.join('\n')}\n`
}

/** Filled preview: sheet, parts and the hole-free footprint of every part. */
export function nestToSvg(result: NestResult, options: NestOptions = DEFAULT_NEST): string {
  const sheets = result.sheets.length ? result.sheets : [[]]
  const sheetWidth = options.sheetWidth
  const sheetHeight = options.sheetDepth
  const scale = Math.min(1000 / sheetWidth, 1000 / sheetHeight)
  const blocks = sheets.map((placements, sheet) => {
    const originY = sheet * (sheetHeight * scale + 20)
    const rects = placements.map((placement) => {
      const x = placement.x * scale
      const y = originY + (sheetHeight - placement.y - placement.depth) * scale
      return `<g><rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(placement.width * scale).toFixed(2)}" height="${(placement.depth * scale).toFixed(2)}" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" stroke-width="1"/>`
        + `<text x="${(x + 2).toFixed(2)}" y="${(y + 11).toFixed(2)}" fill="#94a3b8" font-family="sans-serif" font-size="9">${placement.name}</text></g>`
    }).join('')
    return `<g><rect x="0" y="${originY.toFixed(2)}" width="${(sheetWidth * scale).toFixed(2)}" height="${(sheetHeight * scale).toFixed(2)}" fill="#0b1220" stroke="#475569"/>${rects}</g>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${(sheetWidth * scale).toFixed(2)} ${(sheets.length * (sheetHeight * scale + 20)).toFixed(2)}">${blocks}</svg>`
}
