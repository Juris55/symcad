/**
 * Standard component tables used by the part builder, the thread, gear and
 * pulley generators. Keeping the numbers here means the dialog, the geometry
 * and the properties panel always agree.
 */

export interface MetricThreadSize {
  /** Nominal size label, e.g. "M8". */
  size: string
  /** Nominal outside diameter in millimetres. */
  diameter: number
  /** ISO 261 coarse pitch. */
  coarse: number
  /** Common fine pitches (ISO 261). */
  fine: number[]
  /** ISO 4017 hex head width across flats. */
  headAcrossFlats: number
  /** ISO 4017 hex head height. */
  headHeight: number
  /** ISO 4032 hex nut height. */
  nutHeight: number
}

export const METRIC_THREADS: MetricThreadSize[] = [
  { size: 'M3', diameter: 3, coarse: 0.5, fine: [], headAcrossFlats: 5.5, headHeight: 2, nutHeight: 2.4 },
  { size: 'M4', diameter: 4, coarse: 0.7, fine: [], headAcrossFlats: 7, headHeight: 2.8, nutHeight: 3.2 },
  { size: 'M5', diameter: 5, coarse: 0.8, fine: [0.5], headAcrossFlats: 8, headHeight: 3.5, nutHeight: 4 },
  { size: 'M6', diameter: 6, coarse: 1, fine: [0.75], headAcrossFlats: 10, headHeight: 4, nutHeight: 5 },
  { size: 'M8', diameter: 8, coarse: 1.25, fine: [1, 0.75], headAcrossFlats: 13, headHeight: 5.3, nutHeight: 6.5 },
  { size: 'M10', diameter: 10, coarse: 1.5, fine: [1.25, 1, 0.75], headAcrossFlats: 16, headHeight: 6.4, nutHeight: 8 },
  { size: 'M12', diameter: 12, coarse: 1.75, fine: [1.5, 1.25, 1], headAcrossFlats: 18, headHeight: 7.5, nutHeight: 10 },
  { size: 'M14', diameter: 14, coarse: 2, fine: [1.5, 1.25], headAcrossFlats: 21, headHeight: 8.8, nutHeight: 11 },
  { size: 'M16', diameter: 16, coarse: 2, fine: [1.5, 1], headAcrossFlats: 24, headHeight: 10, nutHeight: 13 },
  { size: 'M20', diameter: 20, coarse: 2.5, fine: [2, 1.5], headAcrossFlats: 30, headHeight: 12.5, nutHeight: 16 },
  { size: 'M24', diameter: 24, coarse: 3, fine: [2, 1.5], headAcrossFlats: 36, headHeight: 15, nutHeight: 19 },
  { size: 'M30', diameter: 30, coarse: 3.5, fine: [2, 1.5], headAcrossFlats: 46, headHeight: 18.7, nutHeight: 24 },
  { size: 'M36', diameter: 36, coarse: 4, fine: [3, 2], headAcrossFlats: 55, headHeight: 22.5, nutHeight: 29 },
  { size: 'M39', diameter: 39, coarse: 4, fine: [3, 2, 1.5], headAcrossFlats: 60, headHeight: 24.5, nutHeight: 31 },
  { size: 'M42', diameter: 42, coarse: 4.5, fine: [3, 2, 1.5], headAcrossFlats: 65, headHeight: 26, nutHeight: 34 },
  { size: 'M45', diameter: 45, coarse: 4.5, fine: [3, 2, 1.5], headAcrossFlats: 70, headHeight: 28, nutHeight: 36 },
  { size: 'M48', diameter: 48, coarse: 5, fine: [3, 2, 1.5], headAcrossFlats: 75, headHeight: 30, nutHeight: 38 },
  { size: 'M52', diameter: 52, coarse: 5, fine: [4, 3, 2, 1.5], headAcrossFlats: 80, headHeight: 33, nutHeight: 42 },
  { size: 'M56', diameter: 56, coarse: 5.5, fine: [4, 3, 2, 1.5], headAcrossFlats: 85, headHeight: 35, nutHeight: 45 },
  { size: 'M60', diameter: 60, coarse: 5.5, fine: [4, 3, 2, 1.5], headAcrossFlats: 90, headHeight: 38, nutHeight: 48 },
  { size: 'M64', diameter: 64, coarse: 6, fine: [4, 3, 2, 1.5], headAcrossFlats: 95, headHeight: 40, nutHeight: 52 },
  { size: 'M68', diameter: 68, coarse: 6, fine: [4, 3, 2, 1.5], headAcrossFlats: 100, headHeight: 43, nutHeight: 56 },
  { size: 'M72', diameter: 72, coarse: 6, fine: [4, 3, 2, 1.5], headAcrossFlats: 105, headHeight: 45, nutHeight: 60 },
  { size: 'M76', diameter: 76, coarse: 6, fine: [4, 3, 2, 1.5], headAcrossFlats: 110, headHeight: 48, nutHeight: 62 },
  { size: 'M80', diameter: 80, coarse: 6, fine: [4, 3, 2, 1.5], headAcrossFlats: 115, headHeight: 50, nutHeight: 64 },
  { size: 'M85', diameter: 85, coarse: 6, fine: [4, 3, 2, 1.5], headAcrossFlats: 120, headHeight: 53, nutHeight: 68 },
  { size: 'M90', diameter: 90, coarse: 6, fine: [4, 3, 2, 1.5], headAcrossFlats: 130, headHeight: 56, nutHeight: 72 },
  { size: 'M95', diameter: 95, coarse: 6, fine: [4, 3, 2, 1.5], headAcrossFlats: 135, headHeight: 59, nutHeight: 76 },
  { size: 'M100', diameter: 100, coarse: 6, fine: [4, 3, 2, 1.5], headAcrossFlats: 145, headHeight: 62, nutHeight: 80 },
]

export function threadSizeFor(diameter: number): MetricThreadSize | undefined {
  return METRIC_THREADS.find((entry) => Math.abs(entry.diameter - diameter) < 0.01)
}

/** Coarse ISO pitch for a diameter; nearest standard size covers big parts. */
export function threadPitchForDiameter(diameter: number): number {
  if (!(diameter > 0)) return 1
  const exact = threadSizeFor(diameter)
  if (exact) return exact.coarse
  let best: MetricThreadSize | undefined
  for (const entry of METRIC_THREADS) {
    if (!best || Math.abs(entry.diameter - diameter) < Math.abs(best.diameter - diameter)) best = entry
  }
  // A diameter far outside the table (very small or huge) falls back to the
  // old 0.13·d rule, capped like a hand tap.
  if (!best || Math.abs(best.diameter - diameter) > Math.max(best.diameter * 0.25, 4)) {
    return Math.max(0.2, Math.min(6, Number((diameter * 0.13).toFixed(2)) || 1))
  }
  return best.coarse
}

/** Flat list of standard ISO metric threads for the Thread dialog. */
export interface StandardThreadChoice {
  key: string
  size: string
  diameter: number
  pitch: number
  coarse: boolean
}

export function standardThreadChoices(): StandardThreadChoice[] {
  const choices: StandardThreadChoice[] = []
  for (const entry of METRIC_THREADS) {
    choices.push({ key: `std:${entry.size}:${entry.coarse}`, size: entry.size, diameter: entry.diameter, pitch: entry.coarse, coarse: true })
    for (const fine of entry.fine) {
      choices.push({ key: `std:${entry.size}:${fine}`, size: entry.size, diameter: entry.diameter, pitch: fine, coarse: false })
    }
  }
  return choices
}

/** Standard module series (ISO 54 / DIN 780). */
export const GEAR_MODULES = [0.4, 0.5, 0.6, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]

/** Catalogue tooth counts for quick picks. */
export const GEAR_TEETH_PRESETS = [8, 10, 12, 15, 18, 20, 24, 30, 36, 40, 48, 60, 72, 90, 120]

export type GearType = 'spur' | 'helical' | 'internal' | 'rack'

export const GEAR_TYPES: GearType[] = ['spur', 'helical', 'internal', 'rack']

export interface VProfile {
  id: string
  /** Top width of the V-groove in millimetres. */
  topWidth: number
  /** Groove depth in millimetres. */
  depth: number
  /** Included groove angle in degrees. */
  angle: number
}

export const V_PROFILES: VProfile[] = [
  { id: 'SPZ', topWidth: 9.7, depth: 8, angle: 34 },
  { id: 'SPA', topWidth: 12.7, depth: 11, angle: 34 },
  { id: 'SPB', topWidth: 16.3, depth: 14, angle: 34 },
  { id: 'SPC', topWidth: 22, depth: 19, angle: 34 },
]

/** Timing-belt pitch (mm) for common profiles. */
export const TIMING_PITCHES: Record<string, number> = { GT2: 2, GT3: 3, '3M': 3, '5M': 5, '8M': 8, T5: 5, T10: 10 }

export type PulleyType = 'v' | 'timing' | 'flat' | 'multi'

export const PULLEY_TYPES: PulleyType[] = ['v', 'timing', 'flat', 'multi']

export type SketchPlane = 'xy' | 'xz' | 'yz'
export type SketchProfile = 'rect' | 'square' | 'circle' | 'arc' | 'polygon' | 'slot' | 'ellipse'

export const SKETCH_PROFILES: SketchProfile[] = ['rect', 'square', 'circle', 'arc', 'polygon', 'slot', 'ellipse']

/** Recommended pilot hole for a thread size (75 % engagement). */
export function tapDrillFor(diameter: number, pitch: number): number {
  return Math.max(0.5, diameter - pitch)
}
