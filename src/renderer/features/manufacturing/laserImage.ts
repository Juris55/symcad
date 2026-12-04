import type { LaserMode, LaserOp, Point2 } from './laser'

/**
 * Engraving and marking a picture with the laser.
 *
 * A laser cannot follow a photograph as vectors, so the picture is turned into
 * a raster: every scan line becomes a row of short burns, and the darkness of
 * the pixel decides the power of that burn. Light pixels are skipped, so a logo
 * on a light background costs only the ink it actually has. The module is pure
 * (it takes a grayscale buffer), so the conversion can be tested without a
 * browser and the caller only has to decode the file.
 */
export type LaserImageMode = Extract<LaserMode, 'engrave' | 'mark'>

export interface LaserImageOptions {
  /** Width of the picture on the sheet, millimetres. */
  widthMm: number
  /** Height on the sheet; the caller keeps the aspect ratio. */
  heightMm: number
  /** Distance between scan lines, millimetres. */
  lineSpacing: number
  /** Pixels darker than this (0–255) are burned. */
  threshold: number
  /** Burn the light pixels instead of the dark ones (white artwork). */
  invert?: boolean
  mode?: LaserImageMode
  /** Power for the darkest pixel, percent. */
  powerPct: number
  /** Power for a pixel right at the threshold, percent. */
  minPowerPct?: number
  speed: number
  passes?: number
  /** Lower-left corner of the picture on the sheet, millimetres. */
  originX?: number
  originY?: number
  /** Guard against a picture that is too detailed to be useful. */
  maxRows?: number
  maxRuns?: number
}

export interface LaserImageResult {
  ops: LaserOp[]
  rows: number
  runs: number
  widthMm: number
  heightMm: number
  /** True when the picture was so busy that the last runs were dropped. */
  clipped: boolean
}

/** Luminance from RGBA, the same weights a camera and a laser preview use. */
export function grayscaleFromRgba(rgba: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const gray = new Uint8Array(Math.max(0, width * height))
  const pixels = Math.min(width * height, Math.floor(rgba.length / 4))
  for (let index = 0; index < pixels; index += 1) {
    const offset = index * 4
    const alpha = rgba[offset + 3] / 255
    // Transparent pixels are paper, not black.
    const value = 0.2126 * rgba[offset] + 0.7152 * rgba[offset + 1] + 0.0722 * rgba[offset + 2]
    gray[index] = Math.round(255 + (value - 255) * alpha)
  }
  return gray
}

/**
 * Turn a grayscale picture into laser operations. Rows run top-down in the
 * image but bottom-up in machine coordinates, so the result appears the right
 * way up on the sheet.
 */
export function imageToLaserOps(
  gray: Uint8Array,
  width: number,
  height: number,
  options: LaserImageOptions,
): LaserImageResult {
  const widthMm = Math.max(1, options.widthMm)
  const heightMm = Math.max(1, options.heightMm)
  const lineSpacing = Math.max(0.05, options.lineSpacing)
  const threshold = Math.min(255, Math.max(1, options.threshold))
  const invert = options.invert ?? false
  const mode: LaserImageMode = options.mode ?? 'engrave'
  const maxPower = Math.min(100, Math.max(1, options.powerPct))
  const minPower = Math.min(maxPower, Math.max(1, options.minPowerPct ?? maxPower * 0.35))
  const speed = Math.max(1, options.speed)
  const passes = Math.max(1, options.passes ?? 1)
  const originX = options.originX ?? 0
  const originY = options.originY ?? 0
  const maxRows = Math.max(1, options.maxRows ?? 1600)
  const maxRuns = Math.max(1, options.maxRuns ?? 16000)

  if (!width || !height || gray.length < width * height) {
    return { ops: [], rows: 0, runs: 0, widthMm, heightMm, clipped: false }
  }

  const rows = Math.max(1, Math.min(maxRows, Math.round(heightMm / lineSpacing)))
  const rowStep = heightMm / rows
  const pixelStep = widthMm / width
  const ops: LaserOp[] = []
  let runs = 0
  let clipped = false

  const burn = (index: number): number => {
    const value = invert ? 255 - gray[index] : gray[index]
    if (value > threshold) return 0
    return Math.max(0.02, Math.min(1, (threshold - value) / threshold))
  }

  for (let row = 0; row < rows && !clipped; row += 1) {
    const py = Math.min(height - 1, Math.floor(((row + 0.5) * height) / rows))
    // Machine Y grows upward: the first image row is the top of the picture.
    const y = originY + heightMm - (row + 0.5) * rowStep
    let start = -1
    let strength = 0
    let count = 0
    const flush = (end: number) => {
      if (start < 0 || count === 0) return
      if (runs >= maxRuns) { clipped = true; return }
      const from = originX + start * pixelStep
      const to = originX + Math.min(width, end + 1) * pixelStep
      if (to - from < 0.01) return
      const points: Point2[] = [[from, y], [to, y]]
      ops.push({
        mode,
        points,
        closed: false,
        powerPct: Math.round(minPower + (maxPower - minPower) * (strength / count)),
        speed,
        passes,
      })
      runs += 1
    }
    for (let x = 0; x < width; x += 1) {
      const value = burn(py * width + x)
      if (value > 0) {
        if (start < 0) { start = x; strength = 0; count = 0 }
        strength += value
        count += 1
      } else if (start >= 0) {
        flush(x - 1)
        start = -1
        strength = 0
        count = 0
        if (clipped) break
      }
    }
    if (!clipped && start >= 0) flush(width - 1)
  }

  return { ops, rows, runs, widthMm, heightMm, clipped }
}
