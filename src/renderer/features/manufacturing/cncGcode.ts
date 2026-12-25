import {
  CAM_MATERIALS, CAM_TOOLS, allCamTools, cuttingData, type CamJob, type CamMove, type CamOp, type CamStats,
  type CamStock, type PostKind,
} from './cam'
import type { SheetStock } from './nestPro'
import { gcodeT } from './gcodeText'

/**
 * Read and write CNC milling programs.
 *
 * The reader accepts the common controller dialect — G0/G1 moves, G2/G3 arcs,
 * G20/G21 units, G90/G91 positioning, M3/M4 spindle on, M5 off, T/M6 tool
 * changes, S and F — and turns it into the same `CamJob` that the CAM planner
 * produces. The backplot and the machine simulator then work on a program made
 * somewhere else without a second viewer.
 */
export interface ParsedCncProgram {
  job: CamJob
  /** Command lines found in the file. */
  lines: number
  /** Cutting and rapid moves found in the file. */
  moves: number
}

export interface CncGcodeOptions {
  toolId?: string
  materialId?: string
  post?: PostKind
}

const TOKEN = /([A-Z])([-+]?(?:\d+\.?\d*|\.\d+))/g

const toolOf = (id?: string) => allCamTools().find((tool) => tool.id === id) ?? CAM_TOOLS[1]
const materialOf = (id?: string) => CAM_MATERIALS.find((entry) => entry.id === id) ?? CAM_MATERIALS[0]

function statsFor(ops: CamOp[], feed: number, plunge: number): CamStats {
  let cutLength = 0
  let rapidLength = 0
  let minutes = 0
  let plungeCount = 0
  for (const op of ops) {
    for (let index = 1; index < op.moves.length; index += 1) {
      const from = op.moves[index - 1]
      const to = op.moves[index]
      const distance = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z)
      if (to.rapid) { rapidLength += distance; minutes += distance / 6000; continue }
      cutLength += distance
      const vertical = Math.abs(to.z - from.z) > 1e-6 && Math.abs(to.x - from.x) < 1e-6 && Math.abs(to.y - from.y) < 1e-6
      if (vertical) { minutes += distance / plunge; plungeCount += 1 }
      else minutes += distance / feed
    }
  }
  return { cutLength, rapidLength, minutes: Math.round(minutes * 100) / 100, plungeCount }
}

export function parseCncGcode(text: string, options: CncGcodeOptions = {}): ParsedCncProgram | null {
  const source = text.split(/\r?\n/)
  const tool = toolOf(options.toolId)
  const data = cuttingData(tool, materialOf(options.materialId))
  const ops: CamOp[] = []
  let moves: CamMove[] = []
  let x = 0
  let y = 0
  let z = 0
  let absolute = true
  let unitScale = 1
  let motion = -1
  let feed = data.feed
  let spindle = 0
  let spindleRpm = 0
  let spindleSeen = false
  let commands = 0
  let motionCount = 0
  const points: Array<{ x: number; y: number; z: number; rapid: boolean }> = []

  const flush = () => {
    if (moves.length >= 2) {
      ops.push({ kind: 'contour', label: `${gcodeT('ui.man_gcode')} ${ops.length + 1}`, layer: 'CUT', moves })
    }
    moves = []
  }

  const pushMove = (nx: number, ny: number, nz: number, rapid: boolean) => {
    const move: CamMove = { x: nx, y: ny, z: nz }
    if (rapid) move.rapid = true
    moves.push(move)
    points.push({ x: nx, y: ny, z: nz, rapid })
    x = nx
    y = ny
    z = nz
  }

  for (const raw of source) {
    const line = raw.replace(/\([^)]*\)/g, '').replace(/;.*$/, '').trim()
    if (!line) continue
    commands += 1
    if (/^(M30|M2|%)/i.test(line)) break

    const words: Record<string, number> = {}
    for (const match of line.matchAll(TOKEN)) words[match[1]] = Number(match[2])
    for (const match of line.matchAll(/(?:^|\s)G(\d+(?:\.\d+)?)/g)) {
      const code = Math.round(Number(match[1]) * 10) / 10
      if (code === 20) unitScale = 25.4
      else if (code === 21) unitScale = 1
      else if (code === 90) absolute = true
      else if (code === 91) absolute = false
      else if (code === 0 || code === 1 || code === 2 || code === 3) motion = code
    }
    for (const match of line.matchAll(/(?:^|\s)M(\d+)(?:\s|$)/g)) {
      const code = Number(match[1])
      if (code === 3 || code === 4) { spindle = words.S ?? 0; spindleSeen = true }
      else if (code === 5) { spindleSeen = true; spindle = 0 }
      else if (code === 6) flush()
    }
    if (words.S !== undefined) { spindle = words.S; spindleRpm = Math.max(spindleRpm, words.S); spindleSeen = true }
    if (words.F !== undefined) feed = Math.max(1, words.F * unitScale)
    if (words.T !== undefined) flush()

    if (motion < 0 || (words.X === undefined && words.Y === undefined && words.Z === undefined)) continue
    // G2/G3 with only X/Y/Z still needs the arc plane; the reader keeps Z.
    const nx = words.X !== undefined ? (absolute ? words.X * unitScale : x + words.X * unitScale) : x
    const ny = words.Y !== undefined ? (absolute ? words.Y * unitScale : y + words.Y * unitScale) : y
    const nz = words.Z !== undefined ? (absolute ? words.Z * unitScale : z + words.Z * unitScale) : z
    motionCount += 1
    const cutting = motion !== 0 && (spindleSeen ? spindle > 0 : true)

    if (motion === 1 || motion === 0) {
      pushMove(nx, ny, nz, !cutting)
      continue
    }

    // G2/G3 arc in the XY plane; I/J are offsets from the current point.
    const cx = x + (words.I ?? 0) * unitScale
    const cy = y + (words.J ?? 0) * unitScale
    const radius = Math.hypot(x - cx, y - cy)
    if (radius < 1e-6) { pushMove(nx, ny, nz, !cutting); continue }
    const start = Math.atan2(y - cy, x - cx)
    let end = Math.atan2(ny - cy, nx - cx)
    if (motion === 2 && end >= start) end -= Math.PI * 2
    if (motion === 3 && end <= start) end += Math.PI * 2
    const steps = Math.max(8, Math.min(180, Math.ceil(Math.abs(end - start) * 12)))
    for (let step = 1; step <= steps; step += 1) {
      const angle = start + ((end - start) * step) / steps
      pushMove(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, nz, !cutting)
    }
  }
  flush()

  if (!ops.length || motionCount < 2) return null
  const cut = statsFor(ops, feed, Math.max(1, feed * 0.35))
  const bounds = points.reduce((box, point) => ({
    minX: Math.min(box.minX, point.x), maxX: Math.max(box.maxX, point.x),
    minY: Math.min(box.minY, point.y), maxY: Math.max(box.maxY, point.y),
    minZ: Math.min(box.minZ, point.z), maxZ: Math.max(box.maxZ, point.z),
  }), { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity })
  const stock: CamStock = {
    width: Math.max(1, bounds.maxX - bounds.minX + 10),
    depth: Math.max(1, bounds.maxY - bounds.minY + 10),
    // Z0 is the top of the stock in most shop programs; rapids sit above it.
    top: bounds.minZ < 0 ? 0 : bounds.maxZ,
    bottom: bounds.minZ === bounds.maxZ ? bounds.minZ - 1 : bounds.minZ,
  }
  const job: CamJob = {
    ops,
    stock,
    tool,
    rpm: spindleRpm > 0 ? Math.round(spindleRpm) : data.rpm,
    feed: Math.round(feed),
    plunge: Math.max(1, Math.round(feed * 0.35)),
    stats: cut,
    holes: 0,
  }
  return { job, lines: commands, moves: motionCount }
}

/**
 * CNC program for a finished nest: every placed part becomes a profile cut in
 * as many Z passes as the sheet thickness needs. The sheet material and the
 * cutter come from the CAM tab, so steel, aluminium, wood, plywood and panels
 * all use their own feed and stepdown.
 */
export function nestContourJob(
  placements: Array<{ x: number; y: number; width: number; depth: number; name?: string }>,
  sheet: SheetStock,
  options: { toolId: string; materialId: string; post: PostKind; stepdown: number },
): CamJob {
  const tool = toolOf(options.toolId)
  const camMaterial = CAM_MATERIALS.find((entry) => entry.id === options.materialId)
    ?? (sheet.material === 'steel' || sheet.material === 'stainless'
      ? CAM_MATERIALS.find((entry) => entry.id === 'steel')
      : sheet.material === 'aluminium'
        ? CAM_MATERIALS.find((entry) => entry.id === 'aluminum')
        : CAM_MATERIALS.find((entry) => entry.id === 'wood'))
    ?? CAM_MATERIALS[0]
  const data = cuttingData(tool, camMaterial)
  const safeZ = 5
  const thickness = Math.max(0.5, sheet.thickness)
  const stepdown = Math.max(0.2, options.stepdown)
  const passes = Math.max(1, Math.ceil(thickness / stepdown))
  const ops: CamOp[] = []

  for (const [index, placement] of placements.entries()) {
    const corners: Array<[number, number]> = [
      [placement.x, placement.y],
      [placement.x + placement.width, placement.y],
      [placement.x + placement.width, placement.y + placement.depth],
      [placement.x, placement.y + placement.depth],
      [placement.x, placement.y],
    ]
    const moves: CamMove[] = []
    for (let pass = 0; pass < passes; pass += 1) {
      const zCut = -Math.min(thickness, stepdown * (pass + 1))
      moves.push({ x: corners[0][0], y: corners[0][1], z: safeZ, rapid: true })
      moves.push({ x: corners[0][0], y: corners[0][1], z: zCut })
      for (const [x, y] of corners.slice(1)) moves.push({ x, y, z: zCut })
    }
    moves.push({ x: corners[0][0], y: corners[0][1], z: safeZ, rapid: true })
    ops.push({
      kind: 'contour',
      label: placement.name ?? gcodeT('ui.gcode_part', { number: index + 1 }),
      layer: 'CUT',
      moves,
    })
  }

  return {
    ops,
    stock: { width: sheet.width, depth: sheet.depth, top: 0, bottom: -thickness },
    tool,
    rpm: data.rpm,
    feed: data.feed,
    plunge: data.plunge,
    stats: statsFor(ops, data.feed, data.plunge),
    holes: 0,
  }
}
