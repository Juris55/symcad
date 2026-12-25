import { offsetPolygon } from './cam'
import { laserPresetFor, sheetMaterialById, type SheetMaterial } from './materials'
import { gcodeT } from './gcodeText'

/**
 * Laser cutting and engraving.
 *
 * The professional difference is in the details: the contour is offset by half
 * the kerf so the part comes out at size, holes are cut before the outline so
 * the sheet cannot shift, small parts keep holding tabs, every cut starts with
 * a pierce and a lead-in instead of plunging on the finished edge, and the
 * engraving is a real hatch fill rather than a single line. Power and speed
 * follow the material and thickness preset, and the mode decides whether the
 * beam is cutting through or only marking the surface.
 */
export type LaserMode = 'cut' | 'engrave' | 'mark'
export type LaserPost = 'grbl' | 'grbl-m3' | 'generic'
export type Point2 = [number, number]

export interface LaserOptions {
  material: string
  thickness: number
  mode: LaserMode
  /** Overrides the material preset. */
  powerPct?: number
  speed?: number
  passes?: number
  focus?: number
  airAssist?: boolean
  /** Half of this is taken off each side of the cut. */
  kerf?: number
  /** Holding tabs on closed cuts for small parts. */
  tabs?: number
  tabWidth?: number
  leadIn?: number
  /** Controller power resolution. */
  powerScale?: 255 | 1000
  post?: LaserPost
  /** Hatch spacing for engraving, mm. */
  hatchSpacing?: number
  hatchAngle?: number
}

export const LASER_POSTS: Array<{ id: LaserPost; labelKey: string }> = [
  { id: 'grbl', labelKey: 'ui.laser_post_grbl' },
  { id: 'grbl-m3', labelKey: 'ui.laser_post_grbl_m3' },
  { id: 'generic', labelKey: 'ui.laser_post_generic' },
]

export interface LaserShape {
  outer: Point2[]
  holes?: Point2[][]
}

export interface LaserOp {
  mode: LaserMode
  /** Polyline in machine coordinates, already kerf-compensated. */
  points: Point2[]
  closed: boolean
  powerPct: number
  speed: number
  passes: number
}

export interface LaserStats {
  cutLength: number
  engraveLength: number
  minutes: number
  pierces: number
  kerf: number
  powerPct: number
  speed: number
  passes: number
  focus: number
}

export interface LaserJob {
  ops: LaserOp[]
  stats: LaserStats
  material: SheetMaterial
  options: Required<Pick<LaserOptions, 'kerf' | 'tabs' | 'tabWidth' | 'leadIn' | 'powerScale' | 'hatchSpacing' | 'hatchAngle'>> & LaserOptions
}

const signedArea = (points: Point2[]): number =>
  points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length]
    return sum + point[0] * next[1] - next[0] * point[1]
  }, 0) / 2

/** Offset outward for an outer contour, inward for a hole. */
function offsetContour(points: Point2[], distance: number, outward: boolean): Point2[] {
  if (points.length < 3 || Math.abs(distance) < 1e-6) return points.map((point) => [...point] as Point2)
  // offsetPolygon moves inward for a CCW polygon with a positive distance.
  const ccw = signedArea(points) >= 0
  const magnitude = outward ? -distance : distance
  return offsetPolygon(points, ccw ? magnitude : -magnitude)
}

export function polylineLength(points: Point2[], closed = false): number {
  let length = 0
  for (let index = 1; index < points.length; index += 1) {
    length += Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1])
  }
  if (closed && points.length > 2) {
    const first = points[0]
    const last = points[points.length - 1]
    length += Math.hypot(first[0] - last[0], first[1] - last[1])
  }
  return length
}

/** Break a closed contour around holding tabs. */
export function withTabs(points: Point2[], tabs: number, tabWidth: number): Point2[][] {
  if (tabs <= 0 || points.length < 4) return [points]
  const perimeter = polylineLength(points, true)
  if (perimeter < tabs * tabWidth * 2.5) return [points]
  const segments: Point2[][] = []
  const step = perimeter / tabs
  const cutAt = new Set<number>()
  for (let index = 0; index < tabs; index += 1) {
    cutAt.add(Math.min(points.length - 1, Math.round(((step * index + step / 2) / perimeter) * points.length)))
  }
  let current: Point2[] = []
  for (let index = 0; index < points.length; index += 1) {
    current.push(points[index])
    if (cutAt.has(index)) {
      if (current.length >= 2) segments.push(current)
      current = [points[index]]
    }
  }
  if (current.length >= 2) segments.push(current)
  return segments.length ? segments : [points]
}

/** Scanline hatch fill of a closed polygon, used for engraving. */
export function hatchFill(points: Point2[], spacing: number, angle = 0): Point2[][] {
  if (points.length < 3 || spacing <= 0) return []
  const radians = (angle * Math.PI) / 180
  const cos = Math.cos(-radians)
  const sin = Math.sin(-radians)
  const rotated = points.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos] as Point2)
  const ys = rotated.map((point) => point[1])
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const lines: Point2[][] = []
  for (let y = minY + spacing / 2; y < maxY; y += spacing) {
    const crossings: number[] = []
    for (let index = 0; index < rotated.length; index += 1) {
      const a = rotated[index]
      const b = rotated[(index + 1) % rotated.length]
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        crossings.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]))
      }
    }
    crossings.sort((first, second) => first - second)
    for (let index = 0; index + 1 < crossings.length; index += 2) {
      const from = crossings[index]
      const to = crossings[index + 1]
      if (to - from < 0.5) continue
      // Rotate back into machine coordinates.
      const back = (x: number): Point2 => [x * Math.cos(radians) - y * Math.sin(radians), x * Math.sin(radians) + y * Math.cos(radians)]
      lines.push([back(from), back(to)])
    }
  }
  return lines
}

/** Build the job: holes first, then outlines; engraving is hatched. */
export function planLaser(shapes: LaserShape[], options: LaserOptions): LaserJob {
  const material = sheetMaterialById(options.material)
  const preset = laserPresetFor(options.material, options.thickness, options.mode === 'engrave' ? 'engrave' : 'cut')
  const powerPct = options.powerPct ?? preset.powerPct
  const speed = options.speed ?? preset.speed
  const passes = Math.max(1, options.passes ?? preset.passes)
  const kerf = Math.max(0, options.kerf ?? material.kerf)
  const tabs = Math.max(0, options.tabs ?? 0)
  const tabWidth = Math.max(0.5, options.tabWidth ?? 3)
  const leadIn = Math.max(0, options.leadIn ?? 2)
  const hatchSpacing = Math.max(0.4, options.hatchSpacing ?? 0.9)
  const hatchAngle = options.hatchAngle ?? 45

  const ops: LaserOp[] = []
  const push = (mode: LaserMode, path: Point2[], closed: boolean) => {
    ops.push({ mode, points: path, closed, powerPct, speed, passes })
  }

  for (const shape of shapes) {
    for (const hole of shape.holes ?? []) {
      if (options.mode === 'cut') {
        const compensated = offsetContour(hole, kerf / 2, false)
        for (const segment of withTabs([...compensated, compensated[0]], tabs, tabWidth)) push('cut', segment, false)
      } else if (options.mode === 'engrave') {
        for (const line of hatchFill(hole, hatchSpacing, hatchAngle)) push('engrave', line, false)
      }
    }
    if (options.mode === 'cut') {
      const compensated = offsetContour(shape.outer, kerf / 2, true)
      const lead = leadIn > 0 && compensated.length > 1 ? [compensated[0]] : []
      for (const segment of withTabs([...compensated, compensated[0]], tabs, tabWidth)) {
        push('cut', [...lead, ...segment], false)
      }
    } else {
      for (const line of hatchFill(shape.outer, hatchSpacing, hatchAngle)) push(options.mode, line, false)
    }
  }

  const cutLength = ops.filter((op) => op.mode === 'cut').reduce((sum, op) => sum + polylineLength(op.points), 0)
  const engraveLength = ops.filter((op) => op.mode !== 'cut').reduce((sum, op) => sum + polylineLength(op.points), 0)
  const minutes = (cutLength / Math.max(1, speed)) * passes + engraveLength / Math.max(1, speed)
  return {
    ops,
    material,
    stats: {
      cutLength: Math.round(cutLength), engraveLength: Math.round(engraveLength),
      minutes: Math.round((minutes + ops.length * 0.6 / 60) * 10) / 10,
      pierces: ops.length, kerf, powerPct, speed, passes, focus: preset.focus,
    },
    options: {
      ...options, material: options.material, thickness: options.thickness, mode: options.mode,
      kerf, tabs, tabWidth, leadIn, powerScale: options.powerScale ?? 1000,
      hatchSpacing, hatchAngle,
    },
  }
}

/**
 * Append extra operations (for example an engraved picture) to a planned job
 * and recompute the lengths, time and pierce count, so the statistics and the
 * simulation describe the whole program rather than only the cut contours.
 */
export function addLaserOps(job: LaserJob, extra: LaserOp[]): LaserJob {
  if (!extra.length) return job
  const ops = [...job.ops, ...extra]
  let cutLength = 0
  let engraveLength = 0
  let minutes = 0
  for (const op of ops) {
    const length = polylineLength(op.points)
    const passes = Math.max(1, op.passes)
    if (op.mode === 'cut') {
      cutLength += length
      minutes += (length / Math.max(1, op.speed)) * passes
    } else {
      engraveLength += length
      minutes += length / Math.max(1, op.speed)
    }
  }
  return {
    ...job,
    ops,
    stats: {
      ...job.stats,
      cutLength: Math.round(cutLength),
      engraveLength: Math.round(engraveLength),
      minutes: Math.round((minutes + ops.length * 0.6 / 60) * 10) / 10,
      pierces: ops.length,
    },
  }
}

const fmt = (value: number) => (Math.round(value * 1000) / 1000).toFixed(3)

/** G-code for the laser, with the power scaled to the controller range. */
export function laserGcode(job: LaserJob, name: string, post: LaserPost = 'grbl'): { text: string; minutes: number } {
  const scale = job.options.powerScale
  const s = (pct: number) => Math.max(1, Math.round((Math.min(100, Math.max(1, pct)) / 100) * scale))
  const lines: string[] = [
    `; ${gcodeT('ui.gcode_program_laser', { name })}`,
    `; ${gcodeT(job.material.labelKey)} ${job.options.thickness} mm · ${gcodeT(`ui.laser_mode_${job.options.mode}`)} · ${gcodeT('ui.gcode_kerf')} ${job.options.kerf} mm · ${job.stats.powerPct} % / ${job.stats.speed} mm/min × ${job.stats.passes}`,
    'G21', 'G90', 'G17', 'M5',
    `G0 Z${fmt(job.stats.focus === 0 ? 0 : -job.stats.focus)}`,
  ]
  let currentMode: LaserMode | null = null
  for (const op of job.ops) {
    lines.push('M5')
    const start = op.points[0]
    lines.push(`G0 X${fmt(start[0])} Y${fmt(start[1])}`)
    const power = s(op.powerPct)
    const beam = post === 'grbl-m3' || post === 'generic' ? 'M3' : 'M4'
    if (currentMode !== op.mode) {
      lines.push(`; ${gcodeT('ui.gcode_layer')}: ${gcodeT(`ui.laser_mode_${op.mode}`)}`)
      currentMode = op.mode
    }
    lines.push(`${beam} S${power}`)
    for (let pass = 0; pass < op.passes; pass += 1) {
      for (const [x, y] of op.points.slice(1)) lines.push(`G1 X${fmt(x)} Y${fmt(y)} F${Math.round(op.speed)}`)
      if (op.closed) {
        const end = op.points[op.points.length - 1]
        lines.push(`G1 X${fmt(op.points[0][0])} Y${fmt(op.points[0][1])} F${Math.round(op.speed)}`)
        void end
      }
    }
    lines.push('M5')
  }
  lines.push('M5', 'G0 X0 Y0', 'M30')
  return { text: `${lines.join('\n')}\n`, minutes: job.stats.minutes }
}

/** Vector preview coloured by layer. `light` follows the day theme. */
export function laserPreviewSvg(job: LaserJob, light = false): string {
  const all = job.ops.flatMap((op) => op.points)
  if (!all.length) return ''
  const xs = all.map(([x]) => x)
  const ys = all.map(([, y]) => y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const width = Math.max(1, maxX - minX)
  const height = Math.max(1, maxY - minY)
  // A margin keeps the outer contour off the edge; without it the cut outline
  // sat exactly on the SVG border and read as an empty dark panel.
  const pad = Math.max(8, Math.max(width, height) * 0.05)
  const frame = 1.2
  const colour: Record<LaserMode, string> = light
    ? { cut: '#dc2626', engrave: '#0369a1', mark: '#b45309' }
    : { cut: '#f87171', engrave: '#38bdf8', mark: '#facc15' }
  const paths = job.ops.map((op) => {
    const d = op.points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${(x - minX + pad).toFixed(2)} ${(maxY - y + pad).toFixed(2)}`).join(' ')
    const strokeWidth = Math.max(1.6, width / 160)
    return `<path d="${d}" fill="none" stroke="${colour[op.mode]}" stroke-width="${(strokeWidth * 3).toFixed(2)}" stroke-linejoin="round" stroke-linecap="round" opacity="0.18"/>`
      + `<path d="${d}" fill="none" stroke="${colour[op.mode]}" stroke-width="${strokeWidth.toFixed(2)}" stroke-linejoin="round" stroke-linecap="round"/>`
  }).join('')
  const grid = Array.from({ length: 9 }, (_, index) => {
    const fx = pad + (width * (index + 1)) / 10
    const fy = pad + (height * (index + 1)) / 10
    return `<line x1="${fx.toFixed(2)}" y1="${pad}" x2="${fx.toFixed(2)}" y2="${(pad + height).toFixed(2)}" stroke="${light ? '#dbe3ee' : '#1e3a5f'}" stroke-width="0.4"/>`
      + `<line x1="${pad}" y1="${fy.toFixed(2)}" x2="${(pad + width).toFixed(2)}" y2="${fy.toFixed(2)}" stroke="${light ? '#dbe3ee' : '#1e3a5f'}" stroke-width="0.4"/>`
  }).join('')
  const legend = [
    { colour: colour.cut, label: gcodeT('ui.laser_mode_cut') },
    { colour: colour.engrave, label: gcodeT('ui.laser_mode_engrave') },
    { colour: colour.mark, label: gcodeT('ui.laser_mode_mark') },
  ].map((item, index) => `<line x1="${(pad + index * 90).toFixed(2)}" y1="${(pad + height + 22).toFixed(2)}" x2="${(pad + index * 90 + 18).toFixed(2)}" y2="${(pad + height + 22).toFixed(2)}" stroke="${item.colour}" stroke-width="3" stroke-linecap="round"/>`
    + `<text x="${(pad + index * 90 + 24).toFixed(2)}" y="${(pad + height + 26).toFixed(2)}" fill="${light ? '#475569' : '#94a3b8'}" font-size="${Math.max(7, width / 70)}" font-family="Segoe UI, Arial">${item.label}</text>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${(width + pad * 2).toFixed(2)} ${(height + pad * 2 + 34).toFixed(2)}" width="100%" style="width:100%;height:auto;max-height:320px;display:block;background:${light ? '#f8fafc' : '#0b1220'};border-radius:6px">
    <rect x="${pad.toFixed(2)}" y="${pad.toFixed(2)}" width="${width.toFixed(2)}" height="${height.toFixed(2)}" fill="${light ? '#ffffff' : '#16273f'}" stroke="${light ? '#94a3b8' : '#334155'}" stroke-width="${frame}"/>
    ${grid}
    ${paths}
    ${legend}
  </svg>`
}
