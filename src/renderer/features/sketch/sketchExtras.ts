import type { LineEntity, Pt, SketchEntity } from './types'

/** Raster pixels used by Sketch Picture AutoTrace. */
export interface RasterImage {
  width: number
  height: number
  data: Uint8ClampedArray | number[]
}

export interface TraceOptions {
  /** Real-world width of the picture in sketch units (mm). Default 80. */
  widthMm?: number
  /** Luminance below this value counts as ink (0..255). Default 128. */
  threshold?: number
  /** Shortest kept line in millimetres. Default 0.3. */
  minLength?: number
  /** Upper bound of lines returned. Default 300. */
  maxLines?: number
  /** Entities already in the sketch: traced duplicates are skipped and their ids stay unique. */
  existing?: readonly SketchEntity[]
}

const tracePointKey = (point: Pt) => `${Math.round(point.x * 1000)},${Math.round(point.y * 1000)}`

/** Undirected line key, so A→B and B→A count as the same line. */
const traceLineKey = (a: Pt, b: Pt) => {
  const first = tracePointKey(a)
  const second = tracePointKey(b)
  return first <= second ? `${first}|${second}` : `${second}|${first}`
}

/** Read an image data URL into pixels, downscaled so AutoTrace stays fast. */
export async function readImagePixels(dataUrl: string, maxSize = 64): Promise<RasterImage> {
  const image = new Image()
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve()
    image.onerror = () => reject(new Error('image load failed'))
    image.src = dataUrl
  })
  const scale = Math.min(1, maxSize / Math.max(image.naturalWidth || 1, image.naturalHeight || 1))
  const width = Math.max(1, Math.round((image.naturalWidth || 1) * scale))
  const height = Math.max(1, Math.round((image.naturalHeight || 1) * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('canvas unavailable')
  context.drawImage(image, 0, 0, width, height)
  const pixels = context.getImageData(0, 0, width, height)
  return { width, height, data: pixels.data }
}

/**
 * Trace dark-on-light outlines of a picture into straight sketch lines.
 * Boundaries between ink and paper cells become horizontal and vertical runs.
 */
export function traceImageToLines(image: RasterImage, options: TraceOptions = {}): LineEntity[] {
  const widthMm = Math.max(1, options.widthMm ?? 80)
  const threshold = options.threshold ?? 128
  const minLength = Math.max(0, options.minLength ?? 0.3)
  const maxLines = Math.max(1, options.maxLines ?? 300)
  const gw = Math.max(2, Math.min(64, image.width))
  const gh = Math.max(2, Math.min(64, Math.round(gw * image.height / Math.max(1, image.width))))
  const pixelsPerCellX = image.width / gw
  const pixelsPerCellY = image.height / gh
  const heightMm = widthMm * image.height / Math.max(1, image.width)

  const ink: boolean[][] = Array.from({ length: gh }, () => new Array<boolean>(gw).fill(false))
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const x0 = Math.floor(gx * pixelsPerCellX)
      const x1 = Math.max(x0 + 1, Math.min(image.width, Math.floor((gx + 1) * pixelsPerCellX)))
      const y0 = Math.floor(gy * pixelsPerCellY)
      const y1 = Math.max(y0 + 1, Math.min(image.height, Math.floor((gy + 1) * pixelsPerCellY)))
      let sum = 0
      let count = 0
      const stepX = Math.max(1, Math.floor((x1 - x0) / 4))
      const stepY = Math.max(1, Math.floor((y1 - y0) / 4))
      for (let py = y0; py < y1; py += stepY) {
        for (let px = x0; px < x1; px += stepX) {
          const index = (py * image.width + px) * 4
          const r = image.data[index] ?? 255
          const g = image.data[index + 1] ?? 255
          const b = image.data[index + 2] ?? 255
          const a = (image.data[index + 3] ?? 255) / 255
          if (a < 0.35) continue
          sum += 0.299 * r + 0.587 * g + 0.114 * b
          count++
        }
      }
      ink[gy][gx] = count > 0 && sum / count < threshold
    }
  }

  const xMm = (gridX: number) => (gridX / gw - 0.5) * widthMm
  const yMm = (gridY: number) => (0.5 - gridY / gh) * heightMm
  const lines: LineEntity[] = []

  // Keep ids unique across the whole sketch and skip lines that already exist.
  const usedIds = new Set<string>()
  const seenLines = new Set<string>()
  for (const entity of options.existing ?? []) {
    usedIds.add(entity.id)
    if (entity.kind === 'line') seenLines.add(traceLineKey(entity.a, entity.b))
  }
  let nextId = 1

  const pushLine = (a: Pt, b: Pt) => {
    if (lines.length >= maxLines) return
    if (Math.hypot(b.x - a.x, b.y - a.y) < minLength) return
    const key = traceLineKey(a, b)
    if (seenLines.has(key)) return
    seenLines.add(key)
    let id = `trace-${nextId++}`
    while (usedIds.has(id)) id = `trace-${nextId++}`
    usedIds.add(id)
    lines.push({
      id,
      kind: 'line',
      construction: false,
      a,
      b,
    } as LineEntity)
  }

  // Horizontal boundaries: y = 0..gh, runs along x.
  for (let gy = 0; gy <= gh; gy++) {
    let runStart = -1
    for (let gx = 0; gx <= gw; gx++) {
      const above = gy > 0 && gx < gw ? ink[gy - 1][gx] : false
      const below = gy < gh && gx < gw ? ink[gy][gx] : false
      const edge = gx < gw && above !== below
      if (edge && runStart < 0) runStart = gx
      if (!edge && runStart >= 0) {
        const y = yMm(gy)
        pushLine({ x: xMm(runStart), y }, { x: xMm(gx), y })
        runStart = -1
      }
    }
  }

  // Vertical boundaries: x = 0..gw, runs along y.
  for (let gx = 0; gx <= gw; gx++) {
    let runStart = -1
    for (let gy = 0; gy <= gh; gy++) {
      const left = gx > 0 && gy < gh ? ink[gy][gx - 1] : false
      const right = gx < gw && gy < gh ? ink[gy][gx] : false
      const edge = gy < gh && left !== right
      if (edge && runStart < 0) runStart = gy
      if (!edge && runStart >= 0) {
        const x = xMm(gx)
        pushLine({ x, y: yMm(runStart) }, { x, y: yMm(gy) })
        runStart = -1
      }
    }
  }

  return lines
}
