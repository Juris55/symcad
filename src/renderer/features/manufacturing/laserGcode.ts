import { polylineLength, type LaserJob, type LaserMode, type LaserOp, type LaserPost, type Point2 } from './laser'
import { laserPresetFor, sheetMaterialById } from './materials'

/**
 * Read an existing CNC laser program back into the same job model the planner
 * produces. The dialog can then draw it, count the path and play it in the
 * machine simulation before the file is sent to the controller.
 *
 * Supported: G0/G1 moves, G2/G3 arcs (linearised), G20/G21 units, G90/G91
 * positioning, M3/M4 beam on, M5 off, S power, F feed, and comments. Everything
 * the laser needs is kept; spindle and coolant commands are ignored.
 */
export interface ParsedLaserProgram {
  job: LaserJob
  /** Non-empty source lines that contained a command. */
  lines: number
  /** Cutting and rapid moves found in the file. */
  motions: number
}

export interface LaserGcodeOptions {
  material: string
  thickness: number
  post?: LaserPost
  powerScale?: 255 | 1000
  kerf?: number
}

const TOKEN = /([A-Z])([-+]?(?:\d+\.?\d*|\.\d+))/g

/** Centre of an arc from its start/end point and the I/J offsets. */
function arcCentre(
  start: Point2,
  end: Point2,
  i: number,
  j: number,
  clockwise: boolean,
): { cx: number; cy: number; radius: number; startAngle: number; endAngle: number } | null {
  const cx = start[0] + i
  const cy = start[1] + j
  const radius = Math.hypot(start[0] - cx, start[1] - cy)
  if (radius < 1e-6) return null
  const startAngle = Math.atan2(start[1] - cy, start[0] - cx)
  let endAngle = Math.atan2(end[1] - cy, end[0] - cx)
  if (clockwise && endAngle >= startAngle) endAngle -= Math.PI * 2
  if (!clockwise && endAngle <= startAngle) endAngle += Math.PI * 2
  return { cx, cy, radius, startAngle, endAngle }
}

export function parseLaserGcode(text: string, options: LaserGcodeOptions): ParsedLaserProgram | null {
  const material = sheetMaterialById(options.material)
  const preset = laserPresetFor(material.id, options.thickness, 'cut')
  const powerScale = options.powerScale ?? 1000
  const source = text.split(/\r?\n/)
  const ops: LaserOp[] = []
  let points: Point2[] = []
  let x = 0
  let y = 0
  let absolute = true
  let unitScale = 1
  let laserOn = false
  let power = 0
  let feed = preset.speed
  let motion = -1
  let commands = 0
  let motions = 0

  const flush = () => {
    if (points.length < 2) { points = []; return }
    const first = points[0]
    const last = points[points.length - 1]
    const closed = Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.05
    if (closed && points.length > 2) points.pop()
    ops.push({
      mode: 'cut' as LaserMode,
      points,
      closed,
      powerPct: Math.max(1, Math.min(100, power)),
      speed: Math.max(1, Math.round(feed)),
      passes: 1,
    })
    points = []
  }

  const startPath = () => {
    if (!points.length) points.push([x, y])
  }

  for (const raw of source) {
    const line = raw.replace(/\([^)]*\)/g, '').replace(/;.*$/, '').trim()
    if (!line) continue
    commands += 1
    const words: Record<string, number> = {}
    for (const match of line.matchAll(TOKEN)) words[match[1]] = Number(match[2])
    // One line may carry several G words ("G21 G90"), so read all of them.
    for (const match of line.matchAll(/(?:^|\s)G(\d+(?:\.\d+)?)/g)) {
      const code = Math.round(Number(match[1]) * 10) / 10
      if (code === 20) unitScale = 25.4
      else if (code === 21) unitScale = 1
      else if (code === 90) absolute = true
      else if (code === 91) absolute = false
      else if (code === 0 || code === 1 || code === 2 || code === 3) motion = code
    }
    if (words.M !== undefined) {
      const code = Math.round(words.M)
      if (code === 3 || code === 4) laserOn = true
      else if (code === 5) { flush(); laserOn = false }
    }
    if (words.S !== undefined) power = (words.S / powerScale) * 100
    if (words.F !== undefined) feed = Math.max(1, words.F * unitScale)

    if (motion < 0 || (words.X === undefined && words.Y === undefined)) continue
    const nx = words.X !== undefined ? (absolute ? words.X * unitScale : x + words.X * unitScale) : x
    const ny = words.Y !== undefined ? (absolute ? words.Y * unitScale : y + words.Y * unitScale) : y
    const distance = Math.hypot(nx - x, ny - y)
    if (distance < 1e-6 && !(motion === 2 || motion === 3)) continue
    motions += 1

    if (motion === 0 || !laserOn) {
      flush()
      x = nx
      y = ny
      continue
    }
    if (motion === 1) {
      startPath()
      points.push([nx, ny])
      x = nx
      y = ny
      continue
    }

    // G2/G3 arc: I/J are offsets from the start in the same units.
    const arc = arcCentre([x, y], [nx, ny], (words.I ?? 0) * unitScale, (words.J ?? 0) * unitScale, motion === 2)
    if (!arc) continue
    startPath()
    const steps = Math.max(8, Math.min(180, Math.ceil(Math.abs(arc.endAngle - arc.startAngle) * 12)))
    for (let step = 1; step <= steps; step += 1) {
      const angle = arc.startAngle + ((arc.endAngle - arc.startAngle) * step) / steps
      points.push([
        arc.cx + Math.cos(angle) * arc.radius,
        arc.cy + Math.sin(angle) * arc.radius,
      ])
    }
    points.pop()
    points.push([nx, ny])
    x = nx
    y = ny
  }
  flush()

  if (!ops.length) return null
  const cutLength = ops.reduce((sum, op) => sum + polylineLength(op.points, op.closed), 0)
  const minutes = ops.reduce((sum, op) => sum + polylineLength(op.points, op.closed) / Math.max(1, op.speed), 0)
  const averagePower = Math.round(ops.reduce((sum, op) => sum + op.powerPct, 0) / ops.length)
  const job: LaserJob = {
    ops,
    material,
    stats: {
      cutLength: Math.round(cutLength),
      engraveLength: 0,
      minutes: Math.round((minutes + ops.length * 0.6 / 60) * 10) / 10,
      pierces: ops.length,
      kerf: options.kerf ?? material.kerf,
      powerPct: averagePower,
      speed: Math.round(feed),
      passes: 1,
      focus: preset.focus,
    },
    options: {
      material: material.id,
      thickness: options.thickness,
      mode: 'cut',
      kerf: options.kerf ?? material.kerf,
      tabs: 0,
      tabWidth: 3,
      leadIn: 0,
      powerScale,
      post: options.post ?? 'grbl',
      hatchSpacing: 0.9,
      hatchAngle: 45,
      powerPct: averagePower,
      speed: Math.round(feed),
      passes: 1,
      focus: preset.focus,
    },
  }
  return { job, lines: commands, motions }
}
