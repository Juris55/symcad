/**
 * ISO 286 limits and fits, and ISO 2768 general tolerances.
 *
 * SymCad is a mesh modeller, so this module only produces the *numbers* a
 * machinist needs: the lower and upper limit of a hole or shaft for a letter
 * and an IT grade, the resulting clearance/interference, and the standard fit
 * recommendations shown in the dimension editor and on drawings.
 *
 * The IT table holds the published ISO 286-1 values for 0–500 mm. Outside that
 * range the standard formula (i = 0.45·D^(1/3) + 0.001·D) is used, which is what
 * the standard itself prescribes above 500 mm.
 */

/** Upper bound of each nominal size range in millimetres. */
const IT_RANGES = [3, 6, 10, 18, 30, 50, 80, 120, 180, 250, 315, 400, 500]

/** IT1…IT18 in micrometres, one row per nominal range. */
const IT_TABLE: number[][] = [
  [0.8, 1.2, 2, 3, 4, 6, 10, 14, 25, 40, 60, 100, 140, 250, 400, 600, 1000, 1400],
  [1, 1.5, 2.5, 4, 5, 8, 12, 18, 30, 48, 75, 120, 180, 300, 480, 750, 1200, 1800],
  [1, 1.5, 2.5, 4, 6, 9, 15, 22, 36, 58, 90, 150, 220, 360, 580, 900, 1500, 2200],
  [1.2, 2, 3, 5, 8, 11, 18, 27, 43, 70, 110, 180, 270, 430, 700, 1100, 1800, 2700],
  [1.5, 2.5, 4, 6, 9, 13, 21, 33, 52, 84, 130, 210, 330, 520, 840, 1300, 2100, 3300],
  [1.5, 2.5, 4, 7, 11, 16, 25, 39, 62, 100, 160, 250, 390, 620, 1000, 1600, 2500, 3900],
  [2, 3, 5, 8, 13, 19, 30, 46, 74, 120, 190, 300, 460, 740, 1200, 1900, 3000, 4600],
  [2.5, 4, 6, 10, 15, 22, 35, 54, 87, 140, 220, 350, 540, 870, 1400, 2200, 3500, 5400],
  [3.5, 5, 8, 12, 18, 25, 40, 63, 100, 160, 250, 400, 630, 1000, 1600, 2500, 4000, 6300],
  [4.5, 7, 10, 14, 20, 29, 46, 72, 115, 185, 290, 460, 720, 1150, 1850, 2900, 4600, 7200],
  [6, 8, 12, 16, 23, 32, 52, 81, 130, 210, 320, 520, 810, 1300, 2100, 3200, 5200, 8100],
  [7, 9, 13, 18, 25, 36, 57, 89, 140, 230, 360, 570, 890, 1400, 2300, 3600, 5700, 8900],
  [8, 10, 15, 20, 27, 40, 63, 97, 155, 250, 400, 630, 970, 1550, 2500, 4000, 6300, 9700],
]

/** Lower deviation `ei` of a shaft in micrometres, for k…u. */
const SHAFT_EI: Record<string, number[]> = {
  k: [0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 4, 5],
  m: [2, 4, 6, 7, 8, 9, 11, 13, 15, 17, 20, 21, 23],
  n: [4, 8, 10, 12, 15, 17, 20, 23, 27, 31, 34, 37, 40],
  p: [6, 12, 15, 18, 22, 26, 32, 37, 43, 50, 56, 62, 68],
  r: [10, 15, 19, 23, 28, 34, 41, 49, 58, 68, 81, 89, 97],
  s: [14, 19, 23, 28, 35, 43, 53, 64, 77, 93, 111, 123, 137],
  t: [Number.NaN, 23, 28, 33, 41, 48, 59, 71, 85, 102, 122, 137, 151],
  u: [18, 28, 34, 41, 48, 60, 72, 87, 104, 124, 148, 166, 184],
}

/** Shaft letters whose upper deviation `es` is negative (or zero for h). */
const SHAFT_ES_LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const

export const HOLE_LETTERS = ['H', 'D', 'E', 'F', 'G', 'JS', 'K', 'M', 'N', 'P', 'R', 'S', 'T', 'U'] as const
export const SHAFT_LETTERS = ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a', 'js', 'k', 'm', 'n', 'p', 'r', 's', 't', 'u'] as const
export const IT_GRADES = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14] as const

export type HoleLetter = (typeof HOLE_LETTERS)[number]
export type ShaftLetter = (typeof SHAFT_LETTERS)[number]

export interface IsoLimit {
  nominal: number
  kind: 'hole' | 'shaft'
  letter: string
  grade: number
  designation: string
  /** Lower limit in millimetres. */
  lower: number
  /** Upper limit in millimetres. */
  upper: number
  /** Tolerance width in millimetres. */
  tolerance: number
}

/** Index of the nominal range that contains `nominal`, or -1. */
export function nominalRangeIndex(nominal: number): number {
  if (!(nominal > 0)) return -1
  for (let index = 0; index < IT_RANGES.length; index += 1) {
    if (nominal <= IT_RANGES[index]) return index
  }
  return -1
}

/** Geometrical mean size of the nominal range (ISO 286 uses it in formulas). */
function rangeMean(nominal: number): number {
  if (nominal <= 3) return Math.sqrt(1 * 3)
  let lower = 0
  for (const upper of IT_RANGES) {
    if (nominal <= upper) return Math.sqrt(lower * upper)
    lower = upper
  }
  return nominal
}

/** IT tolerance in micrometres for a nominal size and grade. */
export function itMicrons(nominal: number, grade: number): number {
  const safeGrade = Math.max(1, Math.min(18, Math.round(grade)))
  const range = nominalRangeIndex(nominal)
  if (range >= 0) return IT_TABLE[range][safeGrade - 1]
  // Above 500 mm: the standard tolerance factor i, then the grade multiplier.
  const i = 0.45 * Math.cbrt(nominal) + 0.001 * nominal
  const factors: Record<number, number> = {
    1: 0.6, 2: 0.8, 3: 1, 4: 2, 5: 7, 6: 10, 7: 16, 8: 25, 9: 40, 10: 64, 11: 100, 12: 160,
    13: 250, 14: 400, 15: 640, 16: 1000, 17: 1600, 18: 2500,
  }
  return i * (factors[safeGrade] ?? 16)
}

/** Fundamental deviation of a shaft in micrometres (signed). */
function shaftDeviation(nominal: number, letter: string): number | null {
  const key = letter.toLowerCase()
  const mean = rangeMean(nominal)
  if (SHAFT_ES_LETTERS.includes(key as (typeof SHAFT_ES_LETTERS)[number])) {
    switch (key) {
      case 'a': return -(265 + 1.3 * mean)
      case 'b': return -(140 + 0.85 * mean)
      case 'c': return -52 * Math.pow(mean, 0.2)
      case 'd': return -16 * Math.pow(mean, 0.44)
      case 'e': return -11 * Math.pow(mean, 0.41)
      case 'f': return -5.5 * Math.pow(mean, 0.41)
      case 'g': return -2.5 * Math.pow(mean, 0.34)
      case 'h': return 0
    }
  }
  if (key === 'js') return 0
  const row = SHAFT_EI[key]
  const range = nominalRangeIndex(nominal)
  if (!row || range < 0) return null
  const value = row[range]
  return Number.isFinite(value) ? value : null
}

/** ISO 286 limit of a hole or shaft, in millimetres, or null. */
export function isoLimit(nominal: number, letter: string, grade: number, kind: 'hole' | 'shaft'): IsoLimit | null {
  if (!(nominal > 0) || !Number.isFinite(nominal)) return null
  const tolerance = itMicrons(nominal, grade) / 1000
  const upperLetter = letter.toUpperCase()
  const lowerLetter = letter.toLowerCase()
  if (kind === 'shaft') {
    if (!SHAFT_LETTERS.includes(lowerLetter as ShaftLetter)) return null
    let upper: number
    let lower: number
    if (lowerLetter === 'js') {
      upper = tolerance / 2
      lower = -tolerance / 2
    } else {
      const deviation = shaftDeviation(nominal, lowerLetter)
      if (deviation === null) return null
      if (SHAFT_ES_LETTERS.includes(lowerLetter as (typeof SHAFT_ES_LETTERS)[number])) {
        upper = deviation / 1000
        lower = upper - tolerance
      } else {
        lower = deviation / 1000
        upper = lower + tolerance
      }
    }
    return {
      nominal, kind, letter: lowerLetter, grade, designation: `${lowerLetter}${grade}`,
      lower: round(lower), upper: round(upper), tolerance: round(tolerance),
    }
  }
  if (!HOLE_LETTERS.includes(upperLetter as HoleLetter)) return null
  if (upperLetter === 'H') {
    return { nominal, kind, letter: upperLetter, grade, designation: `H${grade}`, lower: 0, upper: round(tolerance), tolerance: round(tolerance) }
  }
  if (upperLetter === 'JS') {
    return { nominal, kind, letter: upperLetter, grade, designation: `JS${grade}`, lower: round(-tolerance / 2), upper: round(tolerance / 2), tolerance: round(tolerance) }
  }
  if (['D', 'E', 'F', 'G'].includes(upperLetter)) {
    const deviation = shaftDeviation(nominal, upperLetter.toLowerCase())
    if (deviation === null) return null
    const lower = -deviation / 1000
    return { nominal, kind, letter: upperLetter, grade, designation: `${upperLetter}${grade}`, lower: round(lower), upper: round(lower + tolerance), tolerance: round(tolerance) }
  }
  const deviation = shaftDeviation(nominal, upperLetter.toLowerCase())
  if (deviation === null) return null
  let upper: number
  if (['K', 'M', 'N'].includes(upperLetter)) {
    // The hole deviation is mirrored from the shaft plus the range step Δ.
    const delta = grade <= 8 ? (itMicrons(nominal, grade) - itMicrons(nominal, grade - 1)) / 1000 : 0
    upper = -deviation / 1000 + delta
  } else {
    upper = -deviation / 1000
  }
  return { nominal, kind, letter: upperLetter, grade, designation: `${upperLetter}${grade}`, lower: round(upper - tolerance), upper: round(upper), tolerance: round(tolerance) }
}

const round = (value: number) => Math.round(value * 10000) / 10000

export interface FitResult {
  hole: IsoLimit
  shaft: IsoLimit
  /** Minimum clearance (negative means interference), millimetres. */
  minClearance: number
  maxClearance: number
  kind: 'clearance' | 'transition' | 'interference'
  designation: string
}

/** Clearance or interference of a hole/shaft pair. */
export function fitResult(nominal: number, holeDesignation: string, shaftDesignation: string): FitResult | null {
  const hole = parseDesignation(holeDesignation)
  const shaft = parseDesignation(shaftDesignation)
  if (!hole || !shaft) return null
  const holeLimit = isoLimit(nominal, hole.letter, hole.grade, 'hole')
  const shaftLimit = isoLimit(nominal, shaft.letter, shaft.grade, 'shaft')
  if (!holeLimit || !shaftLimit) return null
  const minClearance = round(holeLimit.lower - shaftLimit.upper)
  const maxClearance = round(holeLimit.upper - shaftLimit.lower)
  const kind = minClearance >= 0 ? 'clearance' : maxClearance <= 0 ? 'interference' : 'transition'
  return {
    hole: holeLimit,
    shaft: shaftLimit,
    minClearance,
    maxClearance,
    kind,
    designation: `${holeDesignation}/${shaftDesignation}`,
  }
}

/** Split "H7" or "g6" into a letter and a grade. */
export function parseDesignation(designation: string): { letter: string; grade: number } | null {
  const match = /^([A-Za-z]{1,2})\s*(\d{1,2})$/.exec(designation.trim())
  if (!match) return null
  const grade = Number(match[2])
  if (!Number.isFinite(grade) || grade < 1 || grade > 18) return null
  return { letter: match[1], grade }
}

export interface FitRecommendation {
  hole: string
  shaft: string
  /** Translation key describing where the fit is used. */
  useKey: string
}

/**
 * The fits a mechanical designer reaches for first. ISO 286-1 recommends the
 * H7 hole basis and these shaft letters for the everyday cases.
 */
export const FIT_RECOMMENDATIONS: FitRecommendation[] = [
  { hole: 'H7', shaft: 'g6', useKey: 'ui.adv_fit_use_sliding' },
  { hole: 'H7', shaft: 'h6', useKey: 'ui.adv_fit_use_location' },
  { hole: 'H7', shaft: 'k6', useKey: 'ui.adv_fit_use_transition' },
  { hole: 'H7', shaft: 'p6', useKey: 'ui.adv_fit_use_press' },
  { hole: 'H8', shaft: 'f7', useKey: 'ui.adv_fit_use_running' },
  { hole: 'H11', shaft: 'h11', useKey: 'ui.adv_fit_use_coarse' },
  { hole: 'H7', shaft: 's6', useKey: 'ui.adv_fit_use_shrink' },
]

/** Every recommendation resolved for a nominal size. */
export function recommendedFits(nominal: number): Array<FitRecommendation & { result: FitResult }> {
  const list: Array<FitRecommendation & { result: FitResult }> = []
  for (const entry of FIT_RECOMMENDATIONS) {
    const result = fitResult(nominal, entry.hole, entry.shaft)
    if (result) list.push({ ...entry, result })
  }
  return list
}

/** ISO 2768-1 linear general tolerances in millimetres. */
export function iso2768(nominal: number, toleranceClass: 'f' | 'm' | 'c' | 'v' = 'm'): number {
  const size = Math.abs(nominal)
  const table: Record<'f' | 'm' | 'c' | 'v', Array<[number, number]>> = {
    f: [[3, 0.05], [6, 0.05], [30, 0.1], [120, 0.15], [400, 0.2], [1000, 0.3]],
    m: [[3, 0.1], [6, 0.1], [30, 0.2], [120, 0.3], [400, 0.5], [1000, 0.8]],
    c: [[3, 0.2], [6, 0.3], [30, 0.5], [120, 0.8], [400, 1.2], [1000, 2]],
    v: [[3, 0.5], [6, 0.5], [30, 1], [120, 1.5], [400, 2.5], [1000, 4]],
  }
  const rows = table[toleranceClass]
  for (const [limit, value] of rows) if (size <= limit) return value
  return rows[rows.length - 1][1]
}

/** "Ø20 H7 +0.021 / 0" plus the micrometre figures, for a tooltip or label. */
export function formatLimit(limit: IsoLimit, decimals = 3): string {
  const sign = (value: number) => `${value >= 0 ? '+' : ''}${value.toFixed(decimals)}`
  return `${limit.designation} ${sign(limit.upper)} / ${sign(limit.lower)}`
}

/** Plain numbers of a fit, for drawing notes and the dimension editor. */
export function fitSummary(result: FitResult, decimals = 3): string {
  const clearance = result.maxClearance < 0
    ? `${result.minClearance.toFixed(decimals)}…${result.maxClearance.toFixed(decimals)}`
    : `${Math.max(0, result.minClearance).toFixed(decimals)}…${result.maxClearance.toFixed(decimals)}`
  return `${result.designation} · ${clearance} mm`
}
