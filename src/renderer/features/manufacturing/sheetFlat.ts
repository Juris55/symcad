/**
 * Sheet-metal flat pattern with a real bend allowance.
 *
 * A folded part cannot be cut from its 3D outer dimensions: the neutral fibre
 * stretches by `θ · (R + K·t)` per bend. The K factor depends on the material
 * and the R/t ratio, so the table below carries the usual shop values and the
 * pattern reports the allowance, the deduction and the flat length. The DXF
 * keeps the cut outline on `CUT`, the bend lines on `BEND` and the part edges
 * on `JOIN`, which is what a laser + press-brake workflow expects.
 */
export interface BendMaterial { id: string; labelKey: string; k: number }

export const BEND_MATERIALS: BendMaterial[] = [
  { id: 'steel', labelKey: 'ui.mat_steel', k: 0.44 },
  { id: 'stainless', labelKey: 'ui.mat_stainless', k: 0.45 },
  { id: 'aluminum', labelKey: 'ui.mat_aluminum', k: 0.42 },
  { id: 'brass', labelKey: 'ui.mat_brass', k: 0.4 },
  { id: 'copper', labelKey: 'ui.mat_copper', k: 0.42 },
]

export type FlatProfile = 'L' | 'U' | 'Z'

export interface FlatOptions {
  profile: FlatProfile
  /** Outer leg lengths, millimetres, measured to the outside of the bend. */
  legA: number
  legB: number
  legC?: number
  /** Strip width. */
  width: number
  thickness: number
  /** Inside bend radius. */
  radius: number
  /** Bend angle in degrees (90 is the common case). */
  angle: number
  material: string
  /** Overrides the material table. */
  k?: number
}

export interface BendLine {
  /** Distance from the flat pattern edge, millimetres. */
  position: number
  angle: number
  direction: 'up' | 'down'
  radius: number
}

export interface FlatPattern {
  profile: FlatProfile
  totalLength: number
  width: number
  thickness: number
  k: number
  bendAllowance: number
  bendDeduction: number
  bends: BendLine[]
  /** Outer dimensions as modelled, for the drawing note. */
  outer: { length: number; height: number; depth: number }
}

const RAD = Math.PI / 180

/** Neutral-fibre arc length of one bend, millimetres. */
export function bendAllowance(angle: number, radius: number, thickness: number, k: number): number {
  return Math.abs(angle) * RAD * (radius + k * thickness)
}

/** Setback of the flat length compared with the sum of the outer legs. */
export function bendDeduction(angle: number, radius: number, thickness: number, k: number): number {
  const tangent = Math.abs(angle) / 2 * RAD
  return 2 * (radius + thickness) * Math.tan(tangent) - bendAllowance(angle, radius, thickness, k)
}

const materialById = (id: string) => BEND_MATERIALS.find((entry) => entry.id === id) ?? BEND_MATERIALS[0]

export function flatPattern(options: FlatOptions): FlatPattern {
  const k = options.k ?? materialById(options.material).k
  const thickness = Math.max(0.2, options.thickness)
  const radius = Math.max(0.1, options.radius)
  const angle = Math.min(179, Math.max(1, options.angle))
  const legs = options.profile === 'U'
    ? [options.legA, options.legB, options.legC ?? options.legA]
    : options.profile === 'Z'
      ? [options.legA, options.legB, options.legC ?? options.legB]
      : [options.legA, options.legB]
  const bendsCount = legs.length - 1
  const allowance = bendAllowance(angle, radius, thickness, k)
  const deduction = bendDeduction(angle, radius, thickness, k)
  const totalLength = legs.reduce((sum, value) => sum + value, 0) - deduction * bendsCount

  const bends: BendLine[] = []
  let cursor = 0
  for (let index = 0; index < legs.length; index += 1) {
    cursor += legs[index]
    if (index === legs.length - 1) break
    cursor -= deduction / 2
    bends.push({
      position: Math.max(0, cursor),
      angle,
      direction: options.profile === 'Z' ? (index % 2 === 0 ? 'up' : 'down') : 'up',
      radius,
    })
    cursor -= deduction / 2
    cursor += allowance - allowance
  }

  return {
    profile: options.profile,
    totalLength: Math.max(1, totalLength),
    width: Math.max(1, options.width),
    thickness,
    k,
    bendAllowance: allowance,
    bendDeduction: deduction,
    bends,
    outer: {
      length: legs[0],
      height: options.profile === 'U' ? legs[1] : legs[legs.length - 1],
      depth: options.profile === 'U' ? legs[legs.length - 1] : 0,
    },
  }
}

/** Flat-pattern DXF: CUT outline, BEND lines, JOIN edges. */
export function flatPatternDxf(pattern: FlatPattern): string {
  const fmt = (value: number) => value.toFixed(3)
  const lines: string[] = ['0', 'SECTION', '2', 'ENTITIES']
  lines.push(
    '0', 'LWPOLYLINE', '8', 'CUT', '90', '4', '70', '1',
    '10', fmt(0), '20', fmt(0),
    '10', fmt(pattern.totalLength), '20', fmt(0),
    '10', fmt(pattern.totalLength), '20', fmt(pattern.width),
    '10', fmt(0), '20', fmt(pattern.width),
  )
  for (const bend of pattern.bends) {
    lines.push(
      '0', 'LINE', '8', 'BEND',
      '10', fmt(bend.position), '20', fmt(0), '11', fmt(bend.position), '21', fmt(pattern.width),
      '39', fmt(pattern.thickness),
    )
  }
  lines.push(
    '0', 'LINE', '8', 'JOIN', '10', fmt(0), '20', fmt(0), '11', fmt(0), '21', fmt(pattern.width),
    '0', 'LINE', '8', 'JOIN', '10', fmt(pattern.totalLength), '20', fmt(0), '11', fmt(pattern.totalLength), '21', fmt(pattern.width),
  )
  lines.push('0', 'ENDSEC', '0', 'EOF')
  return `${lines.join('\n')}\n`
}

/** Preview of the flat pattern with its bend lines. */
export function flatPatternSvg(pattern: FlatPattern, light = false): string {
  const pad = Math.max(6, pattern.totalLength * 0.04)
  const fold = pattern.bends.map((bend) => `<line x1="${(bend.position + pad).toFixed(2)}" y1="${pad.toFixed(2)}" x2="${(bend.position + pad).toFixed(2)}" y2="${(pattern.width + pad).toFixed(2)}" stroke="${light ? '#b45309' : '#f59e0b'}" stroke-width="${Math.max(0.4, pattern.width / 120)}" stroke-dasharray="6 4"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${(pattern.totalLength + pad * 2).toFixed(2)} ${(pattern.width + pad * 2).toFixed(2)}" style="background:${light ? '#f8fafc' : '#0b1220'}">`
    + `<rect x="${pad}" y="${pad}" width="${pattern.totalLength.toFixed(2)}" height="${pattern.width.toFixed(2)}" fill="${light ? 'rgba(2,132,199,0.10)' : 'rgba(56,189,248,0.12)'}" stroke="${light ? '#0284c7' : '#38bdf8'}" stroke-width="0.8"/>`
    + fold
    + '</svg>'
}
