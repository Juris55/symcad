import type {
  CircleEntity,
  LineEntity,
  PointEntity,
  Pt,
  SketchDimension,
  SketchEntity,
} from './types'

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

/** Options for the precise AutoTrace that also finds circles, points and dimensions. */
export interface SketchTraceOptions extends TraceOptions {
  /** Upper bound of circles returned. Default 12. */
  maxCircles?: number
  /** Smallest detected circle radius in millimetres. Default 0.4. */
  minCircleRadius?: number
  /** Working raster size for the analysis. Default 160 px on the long side. Use 640 for thin-line CAD drawings. */
  maxGrid?: number
  /** Higher-resolution raster used only for reading dimension labels. Defaults to the traced image. */
  ocrImage?: RasterImage
  /** Read drawing dimension labels for display. OCR never changes the picture scale. Default true. */
  readLabels?: boolean
}

/** A dimension label read from the drawing text (for example "90", "Ø18" or "R5"). */
export interface RecognizedDrawingDimension {
  /** Text as read from the drawing, e.g. "90" or "Ø18". */
  text: string
  /** Numeric value in millimetres (radius for R labels, diameter for Ø labels). */
  value: number
  kind: 'linear' | 'diameter' | 'radius'
  orientation: 'horizontal' | 'vertical'
}

export interface TraceSketchResult {
  /** Lines, circles and key points, ready to add to the sketch in one step. */
  entities: SketchEntity[]
  lines: LineEntity[]
  circles: CircleEntity[]
  /** Endpoints, corners/intersections, circle centres and points where lines meet a circle. */
  points: PointEntity[]
  /** Overall width/height and circle diameters, so the sketch carries real sizes. */
  dimensions: SketchDimension[]
  keyPointCount: number
  /** Dimension labels read from the drawing text for display. They never change the scale. */
  recognizedDimensions: RecognizedDrawingDimension[]
}

/**
 * New picture width so a measured dimension becomes the known real size.
 * Returns null when the inputs cannot give a positive finite width.
 */
export function calibratePictureWidth(currentWidthMm: number, measuredMm: number, knownMm: number): number | null {
  if (![currentWidthMm, measuredMm, knownMm].every((value) => Number.isFinite(value) && value > 0)) return null
  const width = currentWidthMm * (knownMm / measuredMm)
  if (!Number.isFinite(width) || width <= 0) return null
  return Math.round(width * 10000) / 10000
}

/* ------------------------------------------------------------------------- */
/* Drawing dimension OCR: small glyph templates and label grouping. */
/* ------------------------------------------------------------------------- */

interface OcrComponent {
  id: number
  minX: number
  maxX: number
  minY: number
  maxY: number
  area: number
}

interface OcrGlyph {
  char: string
  score: number
  orientation: 0 | 90 | 270
  x0: number
  y0: number
  x1: number
  y1: number
  w: number
  h: number
  cx: number
  cy: number
}

interface OcrBox { x0: number; y0: number; x1: number; y1: number }

interface GlyphTemplate {
  char: string
  values: Float32Array
}

const GLYPH_GRID = 12
const GLYPH_MAX_SCORE = 0.36

/** Build one normalized glyph template from rows of '0'/'1' (cropped tight). */
function makeGlyphTemplate(char: string, rows: string[]): GlyphTemplate | null {
  const height = rows.length
  const width = Math.max(0, ...rows.map((row) => row.length))
  let minX = width; let maxX = -1; let minY = height; let maxY = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      if (rows[y][x] !== '1') continue
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  if (maxX < minX || maxY < minY) return null
  const w = maxX - minX + 1
  const h = maxY - minY + 1
  const binary = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (rows[minY + y]?.[minX + x] === '1') binary[y * w + x] = 1
    }
  }
  return { char, values: blurGlyph(normalizeGlyphBinary(binary, w, h)) }
}

const DIAMETER_ROWS = Array.from({ length: 7 }, (_, y) => Array.from({ length: 9 }, (_, x) => {
  const ring = Math.abs(Math.hypot((x - 4) / 3.1, (y - 3) / 3.2) - 1) < 0.28
  const slash = Math.abs(y - (6 - (6 / 8) * x)) <= 0.65
  return ring || slash ? '1' : '0'
}).join(''))

const GLYPH_TEMPLATES: GlyphTemplate[] = [
  ['0', ['01110', '10001', '10001', '10001', '10001', '10001', '01110']],
  ['1', ['00100', '01100', '00100', '00100', '00100', '00100', '01110']],
  ['1', ['00100', '00100', '00100', '00100', '00100', '00100', '00100']],
  ['2', ['01110', '10001', '00001', '00010', '00100', '01000', '11111']],
  ['3', ['11111', '00010', '00100', '00010', '00001', '10001', '01110']],
  ['4', ['00010', '00110', '01010', '10010', '11111', '00010', '00010']],
  ['5', ['11111', '10000', '11110', '00001', '00001', '10001', '01110']],
  ['6', ['00110', '01000', '10000', '11110', '10001', '10001', '01110']],
  ['7', ['11111', '00001', '00010', '00100', '01000', '01000', '01000']],
  ['8', ['01110', '10001', '10001', '01110', '10001', '10001', '01110']],
  ['9', ['01110', '10001', '10001', '01111', '00001', '00010', '01100']],
  ['Ø', DIAMETER_ROWS],
  ['R', ['11110', '10001', '10001', '11110', '10100', '10010', '10001']],
  ['.', ['00000', '00000', '00000', '00000', '00000', '01100', '01100']],
  [',', ['00000', '00000', '00000', '00000', '00110', '00100', '01000']],
].map(([char, rows]) => makeGlyphTemplate(char as string, rows as string[])).filter((entry): entry is GlyphTemplate => Boolean(entry))

function rotateBinary(binary: Uint8Array, width: number, height: number, turns: number): { data: Uint8Array; width: number; height: number } {
  let data = binary
  let w = width
  let h = height
  for (let turn = 0; turn < turns; turn++) {
    const next = new Uint8Array(w * h)
    const newW = h
    const newH = w
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        next[x * newW + (h - 1 - y)] = data[y * w + x]
      }
    }
    data = next
    w = newW
    h = newH
  }
  return { data, width: w, height: h }
}

/** Scale a binary glyph into a square, preserving its aspect ratio. */
function normalizeGlyphBinary(binary: Uint8Array, width: number, height: number): Float32Array {
  const out = new Float32Array(GLYPH_GRID * GLYPH_GRID)
  const extent = Math.max(1, width, height)
  const offsetX = (extent - width) / 2
  const offsetY = (extent - height) / 2
  const step = extent / GLYPH_GRID
  for (let gy = 0; gy < GLYPH_GRID; gy++) {
    const sy0 = gy * step - offsetY
    const sy1 = (gy + 1) * step - offsetY
    for (let gx = 0; gx < GLYPH_GRID; gx++) {
      const sx0 = gx * step - offsetX
      const sx1 = (gx + 1) * step - offsetX
      let sum = 0
      let weight = 0
      for (let py = Math.max(0, Math.floor(sy0)); py < Math.min(height, Math.ceil(sy1)); py++) {
        const wy = Math.max(0, Math.min(sy1, py + 1) - Math.max(sy0, py))
        if (wy <= 0) continue
        for (let px = Math.max(0, Math.floor(sx0)); px < Math.min(width, Math.ceil(sx1)); px++) {
          const wx = Math.max(0, Math.min(sx1, px + 1) - Math.max(sx0, px))
          if (wx <= 0) continue
          weight += wx * wy
          if (binary[py * width + px]) sum += wx * wy
        }
      }
      out[gy * GLYPH_GRID + gx] = weight > 0 ? sum / weight : 0
    }
  }
  return out
}

/** Small blur so thin and bold fonts differ less in template matching. */
function blurGlyph(values: Float32Array): Float32Array {
  const out = new Float32Array(GLYPH_GRID * GLYPH_GRID)
  for (let y = 0; y < GLYPH_GRID; y++) {
    for (let x = 0; x < GLYPH_GRID; x++) {
      let sum = 0
      let count = 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const px = x + dx
          const py = y + dy
          if (px < 0 || py < 0 || px >= GLYPH_GRID || py >= GLYPH_GRID) continue
          sum += values[py * GLYPH_GRID + px]
          count++
        }
      }
      out[y * GLYPH_GRID + x] = count ? sum / count : 0
    }
  }
  return out
}

function matchGlyphTemplate(normalized: Float32Array, template: GlyphTemplate): number {
  let diff = 0
  for (let index = 0; index < normalized.length; index++) diff += Math.abs(normalized[index] - template.values[index])
  return diff / normalized.length
}

function classifyGlyph(binary: Uint8Array, width: number, height: number): { char: string; score: number; orientation: 0 | 90 | 270 } | null {
  let best: { char: string; score: number; orientation: 0 | 90 | 270 } | null = null
  for (const orientation of [0, 90, 270] as const) {
    const turns = orientation === 90 ? 1 : orientation === 270 ? 3 : 0
    const rotated = rotateBinary(binary, width, height, turns)
    const normalized = blurGlyph(normalizeGlyphBinary(rotated.data, rotated.width, rotated.height))
    for (const template of GLYPH_TEMPLATES) {
      // Prefer upright text when a round glyph matches equally in each rotation.
      const score = matchGlyphTemplate(normalized, template) + (orientation === 0 ? 0 : 0.015)
      if (!best || score < best.score) best = { char: template.char, score, orientation }
    }
  }
  if (!best || best.score > GLYPH_MAX_SCORE) return null
  return best
}

function readOcrComponents(image: RasterImage, threshold: number): { labels: Int32Array; components: OcrComponent[] } {
  const width = image.width
  const height = image.height
  const total = width * height
  const ink = new Uint8Array(total)
  for (let pixel = 0, index = 0; pixel < total; pixel++, index += 4) {
    const alpha = (image.data[index + 3] ?? 255) / 255
    if (alpha < 0.35) continue
    const r = image.data[index] ?? 255
    const g = image.data[index + 1] ?? 255
    const b = image.data[index + 2] ?? 255
    if (0.299 * r + 0.587 * g + 0.114 * b < threshold) ink[pixel] = 1
  }
  const labels = new Int32Array(total)
  const stack = new Int32Array(total)
  const components: OcrComponent[] = []
  let nextId = 1
  for (let start = 0; start < total; start++) {
    if (!ink[start] || labels[start]) continue
    const id = nextId++
    labels[start] = id
    let top = 0
    stack[top++] = start
    let minX = width; let maxX = -1; let minY = height; let maxY = -1; let area = 0
    while (top > 0) {
      const index = stack[--top]
      area++
      const x = index % width
      const y = (index - x) / width
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
          const next = ny * width + nx
          if (!ink[next] || labels[next]) continue
          labels[next] = id
          stack[top++] = next
        }
      }
    }
    components.push({ id, minX, maxX, minY, maxY, area })
  }
  return { labels, components }
}

function componentBinary(labels: Int32Array, width: number, component: OcrComponent): Uint8Array {
  const w = component.maxX - component.minX + 1
  const h = component.maxY - component.minY + 1
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (labels[(component.minY + y) * width + component.minX + x] === component.id) out[y * w + x] = 1
    }
  }
  return out
}

function tokenHasPunctuationBetween(first: OcrGlyph, second: OcrGlyph, punctuation: OcrBox[]): boolean {
  const minX = first.x1 - 1
  const maxX = second.x0 + 1
  const bottom = Math.max(first.y1, second.y1)
  const top = Math.min(first.y0, second.y0)
  return punctuation.some((box) => {
    const cx = (box.x0 + box.x1) / 2
    const cy = (box.y0 + box.y1) / 2
    const h = box.y1 - box.y0 + 1
    return cx > minX && cx < maxX && cy > bottom - h - 1 && cy < bottom + Math.max(2, h * 0.5) && cy > top - 1
  })
}

function tokenHasVerticalPunctuationBetween(first: OcrGlyph, second: OcrGlyph, punctuation: OcrBox[], orientation: 90 | 270): boolean {
  const upperY = orientation === 90 ? second.y1 : first.y1
  const lowerY = orientation === 90 ? first.y0 : second.y0
  const minX = Math.min(first.x0, second.x0) - 2
  const maxX = Math.max(first.x1, second.x1) + 2
  return punctuation.some((box) => {
    const cx = (box.x0 + box.x1) / 2
    const cy = (box.y0 + box.y1) / 2
    return cx >= minX && cx <= maxX && cy > upperY - 2 && cy < lowerY + 2
  })
}

function buildRawTokens(glyphs: OcrGlyph[], punctuation: OcrBox[]): Array<{ text: string; orientation: 'horizontal' | 'vertical'; box: OcrBox; confidence: number }> {
  const tokens: Array<{ text: string; orientation: 'horizontal' | 'vertical'; box: OcrBox; confidence: number }> = []
  const makeBox = (group: OcrGlyph[]): OcrBox => ({
    x0: Math.min(...group.map((glyph) => glyph.x0)),
    y0: Math.min(...group.map((glyph) => glyph.y0)),
    x1: Math.max(...group.map((glyph) => glyph.x1)),
    y1: Math.max(...group.map((glyph) => glyph.y1)),
  })
  const addToken = (group: OcrGlyph[], orientation: 'horizontal' | 'vertical', hasPunctuation: (first: OcrGlyph, second: OcrGlyph) => boolean) => {
    let text = ''
    for (let index = 0; index < group.length; index++) {
      text += group[index].char
      const next = group[index + 1]
      if (next && hasPunctuation(group[index], next)) text += '.'
    }
    const confidence = 1 - group.reduce((sum, glyph) => sum + glyph.score, 0) / Math.max(1, group.length)
    tokens.push({ text, orientation, box: makeBox(group), confidence })
  }

  // Horizontal labels.
  const horizontal = glyphs.filter((glyph) => glyph.orientation === 0).sort((a, b) => a.x0 - b.x0 || a.y0 - b.y0)
  const horizontalGroups: OcrGlyph[][] = []
  for (const glyph of horizontal) {
    let target: OcrGlyph[] | null = null
    for (let index = horizontalGroups.length - 1; index >= 0; index--) {
      const group = horizontalGroups[index]
      const previous = group[group.length - 1]
      const averageHeight = (previous.h + glyph.h) / 2
      const gap = glyph.x0 - previous.x1
      const punctuationGap = tokenHasPunctuationBetween(previous, glyph, punctuation)
      const sameLine = Math.abs(previous.cy - glyph.cy) <= Math.max(2, averageHeight * 0.42)
      const sameSize = Math.min(previous.h, glyph.h) / Math.max(previous.h, glyph.h) >= 0.52
      const near = gap >= -averageHeight * 0.25 && gap <= averageHeight * (punctuationGap ? 1.25 : 0.68)
      if (sameLine && sameSize && near) { target = group; break }
    }
    if (target) target.push(glyph)
    else horizontalGroups.push([glyph])
  }
  for (const group of horizontalGroups) {
    group.sort((a, b) => a.x0 - b.x0)
    addToken(group, 'horizontal', (first, second) => tokenHasPunctuationBetween(first, second, punctuation))
  }

  // Rotated labels (vertical dimensions).
  for (const orientation of [90, 270] as const) {
    const vertical = glyphs
      .filter((glyph) => glyph.orientation === orientation)
      .sort((a, b) => (orientation === 90 ? b.cy - a.cy : a.cy - b.cy))
    const groups: OcrGlyph[][] = []
    for (const glyph of vertical) {
      let target: OcrGlyph[] | null = null
      for (let index = groups.length - 1; index >= 0; index--) {
        const group = groups[index]
        const previous = group[group.length - 1]
        const averageHeight = (previous.h + glyph.h) / 2
        const averageWidth = (previous.w + glyph.w) / 2
        const gap = orientation === 90 ? previous.y0 - glyph.y1 : glyph.y0 - previous.y1
        const punctuationGap = tokenHasVerticalPunctuationBetween(previous, glyph, punctuation, orientation)
        const sameColumn = Math.abs(previous.cx - glyph.cx) <= Math.max(2, averageWidth * 0.5)
        const sameSize = Math.min(previous.w, glyph.w) / Math.max(previous.w, glyph.w) >= 0.52
        const near = gap >= -averageHeight * 0.3 && gap <= averageHeight * (punctuationGap ? 1.8 : 0.7)
        if (sameColumn && sameSize && near) { target = group; break }
      }
      if (target) target.push(glyph)
      else groups.push([glyph])
    }
    for (const group of groups) {
      addToken(group, 'vertical', (first, second) => tokenHasVerticalPunctuationBetween(first, second, punctuation, orientation))
    }
  }
  return tokens
}

function parseDimensionToken(raw: string): { kind: 'linear' | 'diameter' | 'radius'; value: number } | null {
  const text = raw.trim().replace(/,/g, '.')
  let match = /^Ø(\d+(?:\.\d+)?)$/.exec(text)
  if (match) {
    const value = Number(match[1])
    return Number.isFinite(value) && value > 0 && value <= 1e6 ? { kind: 'diameter', value } : null
  }
  match = /^R(\d+(?:\.\d+)?)$/.exec(text)
  if (match) {
    const value = Number(match[1])
    return Number.isFinite(value) && value > 0 && value <= 1e6 ? { kind: 'radius', value } : null
  }
  match = /^(\d+(?:\.\d+)?)$/.exec(text)
  if (!match) return null
  const value = Number(match[1])
  if (!Number.isFinite(value) || value <= 0 || value > 1e6) return null
  return { kind: 'linear', value }
}

/**
 * Read drawing dimension labels from a raster image. Digits and the diameter /
 * radius prefixes are recognised with small built-in templates and grouped
 * into labels. The labels are for display only; they never change the scale.
 */
export function detectDrawingDimensions(image: RasterImage, options: { threshold?: number } = {}): RecognizedDrawingDimension[] {
  const threshold = options.threshold ?? 128
  const width = image.width
  const height = image.height
  if (width < 8 || height < 8) return []
  const { labels, components } = readOcrComponents(image, threshold)
  const minGlyphHeight = 4
  const maxGlyphHeight = Math.max(20, Math.round(Math.max(width, height) * 0.05))
  const maxGlyphWidth = Math.max(20, Math.round(maxGlyphHeight * 1.5))
  const glyphs: OcrGlyph[] = []
  const punctuation: OcrBox[] = []
  for (const component of components) {
    const w = component.maxX - component.minX + 1
    const h = component.maxY - component.minY + 1
    // Tiny compact marks become decimal separators when they sit between digits.
    if (h < minGlyphHeight) {
      if (h >= 1 && w <= Math.max(4, minGlyphHeight * 2) && w <= maxGlyphWidth && component.area <= Math.max(24, minGlyphHeight * minGlyphHeight) && Math.max(w, h) / Math.max(1, Math.min(w, h)) <= 3) {
        punctuation.push({ x0: component.minX, y0: component.minY, x1: component.maxX, y1: component.maxY })
      }
      continue
    }
    if (h > maxGlyphHeight || w > maxGlyphWidth) continue
    if (Math.max(w, h) / Math.max(1, Math.min(w, h)) > 5) continue
    if (component.area < Math.max(4, h * 0.45)) continue
    const binary = componentBinary(labels, width, component)
    const classified = classifyGlyph(binary, w, h)
    if (!classified) continue
    if (classified.char === '.' || classified.char === ',') {
      punctuation.push({ x0: component.minX, y0: component.minY, x1: component.maxX, y1: component.maxY })
      continue
    }
    glyphs.push({
      char: classified.char, score: classified.score, orientation: classified.orientation,
      x0: component.minX, y0: component.minY, x1: component.maxX, y1: component.maxY,
      w, h, cx: (component.minX + component.maxX) / 2, cy: (component.minY + component.maxY) / 2,
    })
  }
  if (!glyphs.length) return []
  const readings: RecognizedDrawingDimension[] = []
  for (const token of buildRawTokens(glyphs, punctuation)) {
    const parsed = parseDimensionToken(token.text)
    if (!parsed) continue
    const digitCount = (token.text.match(/\d/g) ?? []).length
    const hasPrefix = parsed.kind !== 'linear'
    // A lone digit outside a label is usually a piece of geometry; require a
    // full size such as "90", "12.5", "Ø8" or "R5" to avoid false readings.
    if (!hasPrefix && digitCount < 2 && !token.text.includes('.')) continue
    if (token.confidence < 0.6) continue
    readings.push({
      text: `${parsed.kind === 'diameter' ? 'Ø' : parsed.kind === 'radius' ? 'R' : ''}${token.text.replace(/[^0-9.,]/g, '')}`,
      value: parsed.value,
      kind: parsed.kind,
      orientation: token.orientation,
    })
  }
  return readings
}

const tracePointKey = (point: Pt) => `${Math.round(point.x * 1000)},${Math.round(point.y * 1000)}`

/** Undirected line key, so A→B and B→A count as the same line. */
const traceLineKey = (a: Pt, b: Pt) => {
  const first = tracePointKey(a)
  const second = tracePointKey(b)
  return first <= second ? `${first}|${second}` : `${second}|${first}`
}

/** Read an image data URL into pixels, downscaled so AutoTrace stays fast. */
export async function readImagePixels(dataUrl: string, maxSize = 160): Promise<RasterImage> {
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

/* ------------------------------------------------------------------------- */
/* Precise AutoTrace: skeleton, Hough lines and circles, key points, sizes.   */
/* ------------------------------------------------------------------------- */

interface PixelPoint {
  x: number
  y: number
}

interface PixelLine {
  a: PixelPoint
  b: PixelPoint
}

interface PixelCircle {
  cx: number
  cy: number
  r: number
}

interface InkGrid {
  gw: number
  gh: number
  ink: Uint8Array[]
  skeleton: Uint8Array[]
  points: PixelPoint[]
  /** Full image grid size and crop offset, so coordinates stay under the picture. */
  fullGw: number
  fullGh: number
  offsetX: number
  offsetY: number
}

const roundMm = (value: number) => Math.round(value * 10000) / 10000

/** Otsu split between dark background and bright paper. */
function otsuLevel(values: Float32Array): number {
  const histogram = new Uint32Array(256)
  let sum = 0
  for (const value of values) {
    const level = Math.max(0, Math.min(255, Math.round(value)))
    histogram[level]++
    sum += level
  }
  const total = values.length
  let sumDark = 0
  let dark = 0
  let best = 0
  let bestVariance = -1
  for (let level = 0; level < 256; level++) {
    dark += histogram[level]
    if (!dark) continue
    const bright = total - dark
    if (!bright) break
    sumDark += level * histogram[level]
    const meanDark = sumDark / dark
    const meanBright = (sum - sumDark) / bright
    const variance = dark * bright * (meanDark - meanBright) ** 2
    if (variance > bestVariance) { bestVariance = variance; best = level }
  }
  return best
}

/**
 * Find the paper sheet in a photo and mask out the desk/background around it.
 * Interior ink stays part of the paper mask; cells cut off by the crop are
 * returned so coordinates still line up with the picture underlay.
 */
function paperRegion(levels: Float32Array, gw: number, gh: number, threshold: number): {
  mask: Uint8Array
  minX: number
  maxX: number
  minY: number
  maxY: number
} {
  const total = gw * gh
  const paperLevel = Math.min(245, Math.max(threshold + 15, otsuLevel(levels) + 1))
  const seed = new Uint8Array(total)
  let seedCount = 0
  for (let index = 0; index < total; index++) {
    if (levels[index] >= paperLevel) { seed[index] = 1; seedCount++ }
  }
  const full = { mask: new Uint8Array(total).fill(1), minX: 0, maxX: gw - 1, minY: 0, maxY: gh - 1 }
  if (seedCount === total) return full

  // Largest connected bright area: the paper sheet in a photographed sketch.
  const seen = new Uint8Array(total)
  let best: number[] = []
  const stack: number[] = []
  for (let start = 0; start < total; start++) {
    if (!seed[start] || seen[start]) continue
    const component: number[] = []
    seen[start] = 1
    stack.push(start)
    while (stack.length) {
      const index = stack.pop()!
      component.push(index)
      const x = index % gw
      const y = (index - x) / gw
      if (x > 0) { const next = index - 1; if (seed[next] && !seen[next]) { seen[next] = 1; stack.push(next) } }
      if (x + 1 < gw) { const next = index + 1; if (seed[next] && !seen[next]) { seen[next] = 1; stack.push(next) } }
      if (y > 0) { const next = index - gw; if (seed[next] && !seen[next]) { seen[next] = 1; stack.push(next) } }
      if (y + 1 < gh) { const next = index + gw; if (seed[next] && !seen[next]) { seen[next] = 1; stack.push(next) } }
    }
    if (component.length > best.length) best = component
  }
  // Dark or tiny images: keep the whole raster instead of guessing a sheet.
  if (best.length < total * 0.05) return full

  const outside = new Uint8Array(total)
  for (let x = 0; x < gw; x++) {
    for (const index of [x, (gh - 1) * gw + x]) {
      if (!seed[index] && !outside[index]) { outside[index] = 1; stack.push(index) }
    }
  }
  for (let y = 0; y < gh; y++) {
    for (const index of [y * gw, y * gw + gw - 1]) {
      if (!seed[index] && !outside[index]) { outside[index] = 1; stack.push(index) }
    }
  }
  while (stack.length) {
    const index = stack.pop()!
    const x = index % gw
    const y = (index - x) / gw
    if (x > 0) { const next = index - 1; if (!seed[next] && !outside[next]) { outside[next] = 1; stack.push(next) } }
    if (x + 1 < gw) { const next = index + 1; if (!seed[next] && !outside[next]) { outside[next] = 1; stack.push(next) } }
    if (y > 0) { const next = index - gw; if (!seed[next] && !outside[next]) { outside[next] = 1; stack.push(next) } }
    if (y + 1 < gh) { const next = index + gw; if (!seed[next] && !outside[next]) { outside[next] = 1; stack.push(next) } }
  }

  const mask = new Uint8Array(total)
  let minX = gw
  let maxX = -1
  let minY = gh
  let maxY = -1
  for (let index = 0; index < total; index++) {
    if (!seed[index] && outside[index]) continue
    mask[index] = 1
    const x = index % gw
    const y = (index - x) / gw
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  if (maxX < minX || maxY < minY) return full
  return { mask, minX, maxX, minY, maxY }
}

/** Downsample the raster into a binary ink grid and thin it to one-pixel strokes. */
function buildInkGrid(image: RasterImage, maxGrid: number, threshold: number): InkGrid {
  const scale = Math.min(1, maxGrid / Math.max(1, image.width, image.height))
  const gw = Math.max(2, Math.min(maxGrid, Math.round(image.width * scale)))
  const gh = Math.max(2, Math.min(maxGrid, Math.round(image.height * scale)))
  const cellX = image.width / gw
  const cellY = image.height / gh
  const levels = new Float32Array(gw * gh).fill(255)
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const x0 = Math.floor(gx * cellX)
      const x1 = Math.max(x0 + 1, Math.min(image.width, Math.floor((gx + 1) * cellX)))
      const y0 = Math.floor(gy * cellY)
      const y1 = Math.max(y0 + 1, Math.min(image.height, Math.floor((gy + 1) * cellY)))
      let sum = 0
      let count = 0
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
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
      if (count > 0) levels[gy * gw + gx] = sum / count
    }
  }
  const region = paperRegion(levels, gw, gh, threshold)
  const cw = region.maxX - region.minX + 1
  const ch = region.maxY - region.minY + 1
  const cropped = cw !== gw || ch !== gh
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < gw && y < gh ? region.mask[y * gw + x] : 0)
  const ink: Uint8Array[] = Array.from({ length: ch }, () => new Uint8Array(cw))
  for (let cy = 0; cy < ch; cy++) {
    const gy = region.minY + cy
    for (let cx = 0; cx < cw; cx++) {
      const gx = region.minX + cx
      // On a cropped photo skip the one-cell paper edge: its shadow reads as ink.
      if (cropped && (!at(gx - 1, gy) || !at(gx + 1, gy) || !at(gx, gy - 1) || !at(gx, gy + 1))) continue
      if (levels[gy * gw + gx] < threshold) ink[cy][cx] = 1
    }
  }
  const skeleton = thinInk(ink, cw, ch)
  const points: PixelPoint[] = []
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      if (skeleton[y][x]) points.push({ x, y })
    }
  }
  return {
    gw: cw, gh: ch, ink, skeleton, points,
    fullGw: gw, fullGh: gh, offsetX: region.minX, offsetY: region.minY,
  }
}

/** Zhang-Suen thinning: turns thick marker strokes into one-pixel centre lines. */
function thinInk(ink: Uint8Array[], gw: number, gh: number): Uint8Array[] {
  const grid = ink.map((row) => new Uint8Array(row))
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < gw && y < gh ? grid[y][x] : 0)
  let changed = true
  let guard = 0
  while (changed && guard++ < 40) {
    changed = false
    for (let pass = 0; pass < 2; pass++) {
      const remove: Array<[number, number]> = []
      for (let y = 0; y < gh; y++) {
        for (let x = 0; x < gw; x++) {
          if (!grid[y][x]) continue
          const p2 = at(x, y - 1)
          const p3 = at(x + 1, y - 1)
          const p4 = at(x + 1, y)
          const p5 = at(x + 1, y + 1)
          const p6 = at(x, y + 1)
          const p7 = at(x - 1, y + 1)
          const p8 = at(x - 1, y)
          const p9 = at(x - 1, y - 1)
          const neighbours = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9
          if (neighbours < 2 || neighbours > 6) continue
          const transitions = (p2 === 0 && p3 === 1 ? 1 : 0)
            + (p3 === 0 && p4 === 1 ? 1 : 0)
            + (p4 === 0 && p5 === 1 ? 1 : 0)
            + (p5 === 0 && p6 === 1 ? 1 : 0)
            + (p6 === 0 && p7 === 1 ? 1 : 0)
            + (p7 === 0 && p8 === 1 ? 1 : 0)
            + (p8 === 0 && p9 === 1 ? 1 : 0)
            + (p9 === 0 && p2 === 1 ? 1 : 0)
          if (transitions !== 1) continue
          if (pass === 0) {
            if (p2 * p4 * p6 !== 0 || p4 * p6 * p8 !== 0) continue
          } else if (p2 * p4 * p8 !== 0 || p2 * p6 * p8 !== 0) continue
          remove.push([x, y])
        }
      }
      if (remove.length) {
        changed = true
        for (const [x, y] of remove) grid[y][x] = 0
      }
    }
  }
  return grid
}

/** Any pixel of the thinned stroke within `tolerance` of a real-valued point. */
function hasSkeletonNear(grid: InkGrid, x: number, y: number, tolerance: number): boolean {
  const reach = Math.ceil(tolerance) + 1
  const cx = Math.round(x)
  const cy = Math.round(y)
  for (let gy = cy - reach; gy <= cy + reach; gy++) {
    for (let gx = cx - reach; gx <= cx + reach; gx++) {
      if (gx < 0 || gy < 0 || gx >= grid.gw || gy >= grid.gh) continue
      // Use the one-pixel skeleton, not the thick ink band: a square frame has
      // ink near an inscribed circle at its edge midpoints, but no stroke along
      // the arcs between them.
      if (!grid.skeleton[gy][gx]) continue
      if (Math.hypot(gx - x, gy - y) <= tolerance) return true
    }
  }
  return false
}

/** Find round outlines with a radius/centre Hough vote and circumference check. */
function findPixelCircles(grid: InkGrid, minRadiusPx: number, maxCircles: number): PixelCircle[] {
  const minR = Math.max(2, Math.round(minRadiusPx))
  const maxR = Math.floor(Math.min(grid.gw, grid.gh) / 2) - 1
  if (maxCircles <= 0 || maxR < minR || grid.points.length < 8) return []
  const radii = maxR - minR + 1
  const counts = new Uint16Array(grid.gw * grid.gh * radii)
  const indexOf = (cx: number, cy: number, r: number) => ((r - minR) * grid.gh + cy) * grid.gw + cx

  // Vote for centres along 96 directions for every possible radius.
  const directions = 96
  const dirCos = Array.from({ length: directions }, (_, k) => Math.cos((k / directions) * Math.PI * 2))
  const dirSin = Array.from({ length: directions }, (_, k) => Math.sin((k / directions) * Math.PI * 2))
  for (const point of grid.points) {
    for (let r = minR; r <= maxR; r++) {
      for (let k = 0; k < directions; k++) {
        const cx = Math.round(point.x + r * dirCos[k])
        const cy = Math.round(point.y + r * dirSin[k])
        if (cx < 0 || cy < 0 || cx >= grid.gw || cy >= grid.gh) continue
        counts[indexOf(cx, cy, r)]++
      }
    }
  }

  const candidates: Array<PixelCircle & { score: number }> = []
  for (let r = minR; r <= maxR; r++) {
    const expected = 2 * Math.PI * r
    const threshold = Math.max(6, expected * 0.2)
    for (let cy = 0; cy < grid.gh; cy++) {
      for (let cx = 0; cx < grid.gw; cx++) {
        const count = counts[indexOf(cx, cy, r)]
        if (count < threshold) continue
        // Check how much of the circumference really carries ink, in every
        // quadrant. A corner of two lines can fit a small circle, but it has
        // a blank quadrant outside the corner; a true hole is closed all round.
        const samplesPerQuadrant = Math.max(6, Math.ceil(expected / 4))
        // Thin raster rings are pixelated: at radius 8 the outline can sit
        // most of a pixel away from a perfect circle, so allow a little slack.
        const tolerance = Math.max(0.85, Math.min(1.2, r * 0.08))
        let covered = 0
        let closed = true
        for (let quadrant = 0; quadrant < 4; quadrant++) {
          let inQuadrant = 0
          for (let s = 0; s < samplesPerQuadrant; s++) {
            const angle = ((quadrant * samplesPerQuadrant + s) / (samplesPerQuadrant * 4)) * Math.PI * 2
            if (hasSkeletonNear(grid, cx + r * Math.cos(angle), cy + r * Math.sin(angle), tolerance)) inQuadrant++
          }
          covered += inQuadrant
          if (inQuadrant / samplesPerQuadrant < 0.45) { closed = false; break }
        }
        if (!closed) continue
        const coverage = covered / (samplesPerQuadrant * 4)
        if (coverage < 0.62) continue
        // A round hole is empty inside (a thin centre line is fine). A corner
        // of a thick stroke can also fit a small circle, but its inside is ink.
        const inner = Math.max(1, r * 0.6)
        let innerInk = 0
        let innerTotal = 0
        for (let y = Math.max(0, Math.floor(cy - inner)); y <= Math.min(grid.gh - 1, Math.ceil(cy + inner)); y++) {
          for (let x = Math.max(0, Math.floor(cx - inner)); x <= Math.min(grid.gw - 1, Math.ceil(cx + inner)); x++) {
            if (Math.hypot(x - cx, y - cy) > inner) continue
            innerTotal++
            if (grid.ink[y][x]) innerInk++
          }
        }
        if (innerTotal > 0 && innerInk / innerTotal > 0.4) continue
        // A thick square frame can carry ink all around an inscribed circle,
        // because its corners are close to the arc. Real round strokes stay
        // within tolerance of the radius; square edges run away to the corners.
        const outerReach = r + Math.max(4, r * 0.5)
        let outerPoints = 0
        let ringPoints = 0
        for (const point of grid.points) {
          const distance = Math.hypot(point.x - cx, point.y - cy)
          if (distance < r - tolerance || distance > outerReach) continue
          outerPoints++
          if (Math.abs(distance - r) <= tolerance) ringPoints++
        }
        if (outerPoints < 8 || ringPoints / outerPoints < 0.72) continue
        candidates.push({ cx, cy, r, score: count * coverage })
      }
    }
  }
  candidates.sort((first, second) => second.score - first.score)
  const accepted: PixelCircle[] = []
  for (const candidate of candidates) {
    if (accepted.length >= maxCircles) break
    const duplicate = accepted.some((circle) =>
      Math.hypot(candidate.cx - circle.cx, candidate.cy - circle.cy) < Math.max(2, circle.r * 0.3)
      && Math.abs(candidate.r - circle.r) < Math.max(2, circle.r * 0.25))
    if (!duplicate) accepted.push({ cx: candidate.cx, cy: candidate.cy, r: candidate.r })
  }
  return accepted
}

/** Remove skeleton pixels that belong to detected circles before finding lines. */
function skeletonWithoutCircles(grid: InkGrid, circles: PixelCircle[]): PixelPoint[] {
  if (!circles.length) return grid.points
  return grid.points.filter((point) => !circles.some((circle) => {
    const distance = Math.hypot(point.x - circle.cx, point.y - circle.cy)
    return Math.abs(distance - circle.r) <= 1.8
  }))
}

/**
 * Keep the main drawing and the details that overlap it, drop small stray ink
 * around it. A photographed sketch often has text and dimension arrows that
 * are separate components outside the part outline. Do not crop to the largest
 * enclosed area: in a multi-view CAD drawing that can be one small detail and
 * would cut off the main outline.
 */
function mainDrawingPoints(grid: InkGrid, points: PixelPoint[]): PixelPoint[] {
  if (points.length < 8) return points
  const key = (x: number, y: number) => y * grid.gw + x
  const allowed = new Uint8Array(grid.gw * grid.gh)
  for (const point of points) allowed[key(point.x, point.y)] = 1
  const seen = new Uint8Array(grid.gw * grid.gh)
  const components: Array<{ points: PixelPoint[]; minX: number; maxX: number; minY: number; maxY: number }> = []
  const stack: PixelPoint[] = []
  for (const start of points) {
    const startKey = key(start.x, start.y)
    if (seen[startKey]) continue
    const component: PixelPoint[] = []
    let minX = start.x
    let maxX = start.x
    let minY = start.y
    let maxY = start.y
    seen[startKey] = 1
    stack.push(start)
    while (stack.length) {
      const point = stack.pop()!
      component.push(point)
      if (point.x < minX) minX = point.x
      if (point.x > maxX) maxX = point.x
      if (point.y < minY) minY = point.y
      if (point.y > maxY) maxY = point.y
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue
          const x = point.x + dx
          const y = point.y + dy
          if (x < 0 || y < 0 || x >= grid.gw || y >= grid.gh) continue
          const index = key(x, y)
          if (!allowed[index] || seen[index]) continue
          seen[index] = 1
          stack.push({ x, y })
        }
      }
    }
    components.push({ points: component, minX, maxX, minY, maxY })
  }
  if (components.length < 2) return points
  let main = components[0]
  for (const component of components) {
    const span = Math.max(component.maxX - component.minX, component.maxY - component.minY)
    const mainSpan = Math.max(main.maxX - main.minX, main.maxY - main.minY)
    if (span > mainSpan || (span === mainSpan && component.points.length > main.points.length)) main = component
  }
  const mainSpan = Math.max(main.maxX - main.minX, main.maxY - main.minY)
  if (main.points.length < 12 || mainSpan < Math.min(grid.gw, grid.gh) * 0.15) return points
  const kept: PixelPoint[] = []
  for (const component of components) {
    const overlaps = component.minX <= main.maxX + 1 && component.maxX >= main.minX - 1
      && component.minY <= main.maxY + 1 && component.maxY >= main.minY - 1
    if (component === main || overlaps || component.points.length >= main.points.length * 0.5) {
      kept.push(...component.points)
    }
  }
  return kept
}

/** Straight segments from the thinned image with a Hough vote. */
function findPixelLines(
  grid: InkGrid,
  points: PixelPoint[],
  minLengthPx: number,
  maxLines: number,
): PixelLine[] {
  if (points.length < 2) return []
  const thetas = 180
  const rhoMax = Math.ceil(Math.hypot(grid.gw, grid.gh))
  const rhoCount = rhoMax * 2 + 1
  const votes = new Uint16Array(thetas * rhoCount)
  const cosines = new Float64Array(thetas)
  const sines = new Float64Array(thetas)
  for (let t = 0; t < thetas; t++) {
    const angle = (t * Math.PI) / 180
    cosines[t] = Math.cos(angle)
    sines[t] = Math.sin(angle)
  }
  for (const point of points) {
    for (let t = 0; t < thetas; t++) {
      const rho = Math.round(point.x * cosines[t] + point.y * sines[t]) + rhoMax
      if (rho >= 0 && rho < rhoCount) votes[t * rhoCount + rho]++
    }
  }
  const minimumVotes = Math.max(8, Math.floor(Math.max(3, minLengthPx) * 0.7))
  const peaks: Array<{ theta: number; rho: number; votes: number }> = []
  for (let t = 0; t < thetas; t++) {
    for (let r = 0; r < rhoCount; r++) {
      const count = votes[t * rhoCount + r]
      if (count < minimumVotes) continue
      // Local maximum in the 3×3 Hough neighbourhood.
      let local = true
      for (let dt = -1; dt <= 1 && local; dt++) {
        for (let dr = -1; dr <= 1; dr++) {
          if (dt === 0 && dr === 0) continue
          const nt = t + dt
          const nr = r + dr
          if (nt < 0 || nt >= thetas || nr < 0 || nr >= rhoCount) continue
          if (votes[nt * rhoCount + nr] > count) { local = false; break }
        }
      }
      if (local) peaks.push({ theta: t, rho: r - rhoMax, votes: count })
    }
  }
  peaks.sort((first, second) => second.votes - first.votes)

  const accepted: PixelLine[] = []
  for (const peak of peaks) {
    if (accepted.length >= maxLines) break
    const cos = cosines[peak.theta]
    const sin = sines[peak.theta]
    const projections: number[] = []
    for (const point of points) {
      const perpendicular = point.x * cos + point.y * sin - peak.rho
      if (Math.abs(perpendicular) > 1.15) continue
      projections.push(-point.x * sin + point.y * cos)
    }
    if (projections.length < 2) continue
    projections.sort((first, second) => first - second)
    // Split into continuous runs when there is a big gap.
    const runs: Array<[number, number]> = []
    let start = projections[0]
    let previous = projections[0]
    for (let index = 1; index < projections.length; index++) {
      const value = projections[index]
      if (value - previous > Math.max(3, minLengthPx * 0.2)) {
        runs.push([start, previous])
        start = value
      }
      previous = value
    }
    runs.push([start, previous])
    for (const [from, to] of runs) {
      const length = to - from
      if (length < minLengthPx) continue
      let a: PixelPoint = { x: peak.rho * cos - from * sin, y: peak.rho * sin + from * cos }
      let b: PixelPoint = { x: peak.rho * cos - to * sin, y: peak.rho * sin + to * cos }
      // Engineering drawings mostly use horizontal/vertical edges: snap nearly axis-aligned lines.
      // theta is the normal angle: 90° is a horizontal line, 0°/180° is vertical.
      const angleDeg = peak.theta
      const nearHorizontal = Math.abs(angleDeg - 90) <= 2
      const nearVertical = angleDeg <= 2 || angleDeg >= 178
      if (nearHorizontal) {
        const y = (a.y + b.y) / 2
        a = { x: a.x, y }
        b = { x: b.x, y }
      } else if (nearVertical) {
        const x = (a.x + b.x) / 2
        a = { x, y: a.y }
        b = { x, y: b.y }
      }
      if (Math.hypot(b.x - a.x, b.y - a.y) < minLengthPx) continue
      // Skip segments that repeat or lie on an already accepted line. A wobbly
      // hand-drawn stroke leaves short diagonal pieces next to its straight
      // Hough line; they are within the stroke width, so angle does not matter.
      const duplicate = accepted.some((line) => {
        const lineAngle = Math.atan2(line.b.y - line.a.y, line.b.x - line.a.x)
        const distance = (point: PixelPoint) => Math.abs(
          (point.x - line.a.x) * Math.sin(lineAngle) - (point.y - line.a.y) * Math.cos(lineAngle))
        if (Math.max(distance(a), distance(b)) > 2.4) return false
        const direction = { x: Math.cos(lineAngle), y: Math.sin(lineAngle) }
        const project = (point: PixelPoint) => (point.x - line.a.x) * direction.x + (point.y - line.a.y) * direction.y
        const lineEnd = Math.hypot(line.b.x - line.a.x, line.b.y - line.a.y)
        const start1 = Math.min(project(a), project(b))
        const end1 = Math.max(project(a), project(b))
        const overlap = Math.min(end1, lineEnd) - Math.max(start1, 0)
        return overlap > Math.min(end1 - start1, lineEnd) * 0.65
      })
      if (duplicate) continue
      accepted.push({ a, b })
    }
  }
  return accepted
}

/** Exact intersection of two pixel lines when it lies on both segments (with a small tolerance). */
function segmentIntersection(first: PixelLine, second: PixelLine, tolerance: number): PixelPoint | null {
  const r = { x: first.b.x - first.a.x, y: first.b.y - first.a.y }
  const s = { x: second.b.x - second.a.x, y: second.b.y - second.a.y }
  const cross = r.x * s.y - r.y * s.x
  if (Math.abs(cross) < 1e-6) return null
  const qp = { x: second.a.x - first.a.x, y: second.a.y - first.a.y }
  const t = (qp.x * s.y - qp.y * s.x) / cross
  const u = (qp.x * r.y - qp.y * r.x) / cross
  const lengthFirst = Math.hypot(r.x, r.y)
  const lengthSecond = Math.hypot(s.x, s.y)
  const slackFirst = tolerance / Math.max(1, lengthFirst)
  const slackSecond = tolerance / Math.max(1, lengthSecond)
  if (t < -slackFirst || t > 1 + slackFirst || u < -slackSecond || u > 1 + slackSecond) return null
  return { x: first.a.x + t * r.x, y: first.a.y + t * r.y }
}

function addUniquePoint(points: PixelPoint[], point: PixelPoint, tolerance: number): void {
  if (points.some((existing) => Math.hypot(existing.x - point.x, existing.y - point.y) <= tolerance)) return
  points.push(point)
}

/**
 * Precise AutoTrace: find lines, round holes, all important corner/end/centre
 * points and the main driving dimensions of the attached drawing.
 *
 * `recognizedDimensions` lists the dimension labels read from the drawing text
 * for display. The 5×7 OCR never changes the picture scale; the user calibrates
 * manually with a known size. Pass `readLabels: false` to trace without
 * reading text again.
 *
 * Coordinates match the picture underlay in the sketch, so the generated
 * geometry stays exactly on top of the image at the chosen picture width.
 */
export function traceImageToSketch(image: RasterImage, options: SketchTraceOptions = {}): TraceSketchResult {
  const widthMm = Math.max(1, options.widthMm ?? 80)
  const threshold = options.threshold ?? 128
  const minLengthMm = Math.max(0.05, options.minLength ?? 0.3)
  const maxLines = Math.max(1, options.maxLines ?? 300)
  const maxCircles = Math.max(0, options.maxCircles ?? 12)
  const maxGrid = Math.max(16, options.maxGrid ?? 160)
  const grid = buildInkGrid(image, maxGrid, threshold)
  const mmPerPxX = widthMm / grid.fullGw
  const heightMm = widthMm * image.height / Math.max(1, image.width)
  const mmPerPxY = heightMm / grid.fullGh
  const mmPerPx = (mmPerPxX + mmPerPxY) / 2
  const xMm = (x: number) => roundMm((((grid.offsetX + x + 0.5) / grid.fullGw) - 0.5) * widthMm)
  const yMm = (y: number) => roundMm((0.5 - ((grid.offsetY + y + 0.5) / grid.fullGh)) * heightMm)

  const minLengthPx = Math.max(3, minLengthMm / Math.max(0.001, mmPerPx))
  // Circle search is the slow step. On a high-detail grid, find circles on a
  // 320 px grid first and map them back to the line grid.
  let circlesPx: PixelCircle[]
  if (maxGrid > 320) {
    const circleGrid = buildInkGrid(image, 320, threshold)
    const circleMmPerPx = (widthMm / circleGrid.fullGw + heightMm / circleGrid.fullGh) / 2
    const found = findPixelCircles(circleGrid, Math.max(2, (options.minCircleRadius ?? 0.4) / Math.max(0.001, circleMmPerPx)), maxCircles)
    const scaleX = grid.fullGw / circleGrid.fullGw
    const scaleY = grid.fullGh / circleGrid.fullGh
    const scaleR = (scaleX + scaleY) / 2
    circlesPx = found.map((circle) => ({
      cx: ((circleGrid.offsetX + circle.cx + 0.5) / circleGrid.fullGw) * grid.fullGw - grid.offsetX - 0.5,
      cy: ((circleGrid.offsetY + circle.cy + 0.5) / circleGrid.fullGh) * grid.fullGh - grid.offsetY - 0.5,
      r: circle.r * scaleR,
    }))
  } else {
    circlesPx = findPixelCircles(grid, Math.max(2, (options.minCircleRadius ?? 0.4) / Math.max(0.001, mmPerPx)), maxCircles)
  }
  const linePoints = mainDrawingPoints(grid, skeletonWithoutCircles(grid, circlesPx))
  const linesPx = findPixelLines(grid, linePoints, minLengthPx, maxLines)

  // Important points: line ends, real corners/intersections and circle centres.
  const keyPointsPx: PixelPoint[] = []
  const intersectionTolerance = 3
  const pointTolerance = 2.4
  // Corners and centres first: a wobbly hand-drawn line can overshoot its
  // corner, and its end must snap to the corner instead of adding a second
  // near-duplicate point.
  for (let first = 0; first < linesPx.length; first++) {
    for (let second = first + 1; second < linesPx.length; second++) {
      const hit = segmentIntersection(linesPx[first], linesPx[second], intersectionTolerance)
      if (hit) addUniquePoint(keyPointsPx, hit, pointTolerance)
    }
  }
  for (const circle of circlesPx) addUniquePoint(keyPointsPx, { x: circle.cx, y: circle.cy }, pointTolerance)
  // Where a line ends on or near a round outline, the exact point on that
  // circle is a key point (slot ends, tangent edges, holes touching a contour).
  for (const line of linesPx) {
    for (const end of [line.a, line.b]) {
      for (const circle of circlesPx) {
        const dx = end.x - circle.cx
        const dy = end.y - circle.cy
        const distance = Math.hypot(dx, dy)
        if (distance < 1e-6 || Math.abs(distance - circle.r) > 4.5) continue
        addUniquePoint(keyPointsPx, {
          x: circle.cx + (dx / distance) * circle.r,
          y: circle.cy + (dy / distance) * circle.r,
        }, pointTolerance)
      }
    }
  }

  // Snap line ends to the exact corner/intersection point where one exists.
  for (const line of linesPx) {
    for (const end of [line.a, line.b]) {
      let best: PixelPoint | null = null
      let bestDistance = 4.2
      for (const keyPoint of keyPointsPx) {
        const distance = Math.hypot(keyPoint.x - end.x, keyPoint.y - end.y)
        if (distance < bestDistance) { bestDistance = distance; best = keyPoint }
      }
      if (best) { end.x = best.x; end.y = best.y }
    }
  }
  for (const line of linesPx) {
    addUniquePoint(keyPointsPx, line.a, pointTolerance)
    addUniquePoint(keyPointsPx, line.b, pointTolerance)
  }

  const existing = options.existing ?? []
  const usedIds = new Set(existing.map((entity) => entity.id))
  const seenLines = new Set<string>()
  const seenPoints = new Set<string>()
  const seenCircles: Array<{ center: Pt; radius: number }> = []
  for (const entity of existing) {
    if (entity.kind === 'line') seenLines.add(traceLineKey(entity.a, entity.b))
    if (entity.kind === 'point') seenPoints.add(tracePointKey(entity.at))
    if (entity.kind === 'circle') seenCircles.push({ center: entity.center, radius: entity.radius })
  }
  const counters: Record<string, number> = { l: 0, c: 0, p: 0, d: 0 }
  const nextId = (prefix: string) => {
    let id: string
    do {
      counters[prefix] = (counters[prefix] ?? 0) + 1
      id = `trace-${prefix}-${counters[prefix]}`
    } while (usedIds.has(id))
    usedIds.add(id)
    return id
  }

  const lines: LineEntity[] = []
  for (const line of linesPx) {
    const a = { x: xMm(line.a.x), y: yMm(line.a.y) }
    const b = { x: xMm(line.b.x), y: yMm(line.b.y) }
    if (Math.hypot(b.x - a.x, b.y - a.y) < minLengthMm) continue
    const key = traceLineKey(a, b)
    if (seenLines.has(key)) continue
    seenLines.add(key)
    lines.push({ id: nextId('l'), kind: 'line', construction: false, a, b } as LineEntity)
  }

  const circles: CircleEntity[] = []
  for (const circle of circlesPx) {
    const center = { x: xMm(circle.cx), y: yMm(circle.cy) }
    const radius = roundMm(circle.r * mmPerPx)
    if (radius < minLengthMm / 2) continue
    const duplicate = seenCircles.some((existingCircle) =>
      Math.hypot(existingCircle.center.x - center.x, existingCircle.center.y - center.y) < 0.3
      && Math.abs(existingCircle.radius - radius) < 0.3)
    if (duplicate) continue
    seenCircles.push({ center, radius })
    circles.push({ id: nextId('c'), kind: 'circle', construction: false, center, radius } as CircleEntity)
  }

  const points: PointEntity[] = []
  for (const point of keyPointsPx) {
    const at = { x: xMm(point.x), y: yMm(point.y) }
    const key = tracePointKey(at)
    if (seenPoints.has(key)) continue
    seenPoints.add(key)
    points.push({ id: nextId('p'), kind: 'point', at } as PointEntity)
  }

  // Driving sizes: overall width and height plus every detected hole diameter.
  const dimensions: SketchDimension[] = []
  const bounds: Array<{ x: number; y: number }> = []
  for (const line of lines) bounds.push(line.a, line.b)
  for (const circle of circles) {
    bounds.push(
      { x: circle.center.x - circle.radius, y: circle.center.y - circle.radius },
      { x: circle.center.x + circle.radius, y: circle.center.y + circle.radius },
    )
  }
  if (bounds.length) {
    const minX = Math.min(...bounds.map((point) => point.x))
    const maxX = Math.max(...bounds.map((point) => point.x))
    const minY = Math.min(...bounds.map((point) => point.y))
    const maxY = Math.max(...bounds.map((point) => point.y))
    const findReference = (axis: 'x' | 'y', target: number) => {
      let best: { ref: { entity: string; anchor: 'a' | 'b' }; point: Pt } | null = null
      let bestDelta = Infinity
      for (const line of lines) {
        for (const [anchor, point] of [['a', line.a], ['b', line.b]] as const) {
          const delta = Math.abs(point[axis] - target)
          if (delta > 0.05) continue
          if (delta < bestDelta) {
            bestDelta = delta
            best = { ref: { entity: line.id, anchor }, point }
          }
        }
      }
      return best
    }
    const width = roundMm(maxX - minX)
    const height = roundMm(maxY - minY)
    if (width >= minLengthMm) {
      const left = findReference('x', minX)
      const right = findReference('x', maxX)
      dimensions.push({
        id: nextId('d'), kind: 'linear', orientLock: 'horizontal',
        points: [{ x: minX, y: maxY }, { x: maxX, y: maxY }],
        value: width,
        ...(left && right ? { refs: [left.ref, right.ref] } : {}),
      })
    }
    if (height >= minLengthMm) {
      const bottom = findReference('y', minY)
      const top = findReference('y', maxY)
      dimensions.push({
        id: nextId('d'), kind: 'linear', orientLock: 'vertical',
        points: [{ x: maxX, y: minY }, { x: maxX, y: maxY }],
        value: height,
        ...(bottom && top ? { refs: [bottom.ref, top.ref] } : {}),
      })
    }
  }
  for (const circle of circles) {
    dimensions.push({
      id: nextId('d'), kind: 'diameter',
      points: [{ ...circle.center }, { x: circle.center.x + circle.radius, y: circle.center.y }],
      value: roundMm(circle.radius * 2),
      refs: [{ entity: circle.id, anchor: 'center' }],
    })
  }

  const entities: SketchEntity[] = [...lines, ...circles, ...points]
  const recognizedDimensions = options.readLabels === false
    ? []
    : detectDrawingDimensions(options.ocrImage ?? image, { threshold: options.threshold ?? 140 })
  return { entities, lines, circles, points, dimensions, keyPointCount: points.length, recognizedDimensions }
}
