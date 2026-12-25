import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { calibratePictureWidth, detectDrawingDimensions, traceImageToLines, traceImageToSketch, type RasterImage } from '../src/renderer/features/sketch/sketchExtras'
import { applyDimension, measureDimension } from '../src/renderer/features/sketch/edit'
import { useSketchStore } from '../src/renderer/store/useSketchStore'
import { defaultPart, parseSymCadDocument, serializeSymCadDocument } from '../src/renderer/features/geometry/model'
import type { LineEntity, SavedSketch, SketchDimension, SketchEntity, SketchPicture } from '../src/renderer/features/sketch/types'

function raster(width: number, height: number, isDark: (x: number, y: number) => boolean): RasterImage {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4
      const value = isDark(x, y) ? 0 : 255
      data[index] = value
      data[index + 1] = value
      data[index + 2] = value
      data[index + 3] = 255
    }
  }
  return { width, height, data }
}

describe('Sketch Picture AutoTrace', () => {
  it('traces a hollow square into closed outline and inner lines', () => {
    const picture = raster(16, 16, (x, y) => x === 2 || x === 13 || y === 2 || y === 13)
    const lines = traceImageToLines(picture, { widthMm: 64, minLength: 0.2 })
    expect(lines.length).toBeGreaterThanOrEqual(8)
    expect(lines.every((line) => line.kind === 'line')).toBe(true)
    expect(lines.every((line) => line.id.startsWith('trace-'))).toBe(true)
    const xs = lines.flatMap((line) => [line.a.x, line.b.x])
    const ys = lines.flatMap((line) => [line.a.y, line.b.y])
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(-32)
    expect(Math.max(...xs)).toBeLessThanOrEqual(32)
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(-32)
    expect(Math.max(...ys)).toBeLessThanOrEqual(32)
    // Straight 10-cell runs of the border are 40 mm at 4 mm per cell.
    const lengths = lines.map((line) => Math.hypot(line.b.x - line.a.x, line.b.y - line.a.y))
    expect(lengths.filter((length) => Math.abs(length - 40) < 2).length).toBeGreaterThanOrEqual(4)
    expect(Math.max(...lengths)).toBeGreaterThanOrEqual(40)
  })

  it('returns nothing for a blank picture', () => {
    const blank = raster(24, 24, () => false)
    expect(traceImageToLines(blank)).toHaveLength(0)
  })

  it('honours the line cap', () => {
    const picture = raster(32, 32, (x, y) => x % 4 === 1 || y % 4 === 1)
    expect(traceImageToLines(picture, { maxLines: 5 })).toHaveLength(5)
  })

  it('skips duplicates on a repeated trace and keeps ids unique across images', () => {
    const firstPicture = raster(16, 16, (x, y) => x === 2 || x === 13 || y === 2 || y === 13)
    const first = traceImageToLines(firstPicture, { widthMm: 64, minLength: 0.2 })
    expect(first.length).toBeGreaterThan(0)
    expect(new Set(first.map((line) => line.id)).size).toBe(first.length)

    const repeated = traceImageToLines(firstPicture, { widthMm: 64, minLength: 0.2, existing: first })
    expect(repeated).toHaveLength(0)

    const secondPicture = raster(16, 16, (x, y) => x === 5 || x === 10 || y === 5 || y === 10)
    const second = traceImageToLines(secondPicture, { widthMm: 64, minLength: 0.2, existing: first })
    expect(second.length).toBeGreaterThan(0)
    const allIds = [...first, ...second].map((line) => line.id)
    expect(new Set(allIds).size).toBe(allIds.length)

    const existingLine: LineEntity = { id: 'trace-1', kind: 'line', a: { x: -100, y: 0 }, b: { x: -90, y: 0 } }
    const reserved = traceImageToLines(firstPicture, { widthMm: 64, minLength: 0.2, existing: [existingLine] })
    expect(reserved.length).toBe(first.length)
    expect(reserved.some((line) => line.id === 'trace-1')).toBe(false)
    expect(new Set(reserved.map((line) => line.id)).size).toBe(reserved.length)
  })
})

describe('Precise AutoTrace key points and sizes', () => {
  it('finds corners, lines and driving width/height of a rectangle drawing', () => {
    const picture = raster(64, 64, (x, y) => ((x === 8 || x === 55) && y >= 8 && y <= 55) || ((y === 8 || y === 55) && x >= 8 && x <= 55))
    const result = traceImageToSketch(picture, { widthMm: 64, minLength: 0.5 })
    expect(result.lines.length).toBeGreaterThanOrEqual(4)
    expect(result.points.length).toBeGreaterThanOrEqual(4)
    expect(result.keyPointCount).toBe(result.points.length)
    expect(result.entities.every((entity) => entity.id.startsWith('trace-'))).toBe(true)
    expect(new Set(result.entities.map((entity) => entity.id)).size).toBe(result.entities.length)
    const linear = result.dimensions.filter((dimension) => dimension.kind === 'linear')
    expect(linear.length).toBeGreaterThanOrEqual(2)
    const values = linear.map((dimension) => dimension.value)
    expect(values.some((value) => Math.abs(value - 47) < 1.5)).toBe(true)
    // Corners exist near the four rectangle corners.
    const xs = result.points.map((point) => point.at.x)
    const ys = result.points.map((point) => point.at.y)
    expect(Math.min(...xs)).toBeLessThan(-20)
    expect(Math.max(...xs)).toBeGreaterThan(20)
    expect(Math.min(...ys)).toBeLessThan(-20)
    expect(Math.max(...ys)).toBeGreaterThan(20)
  })

  it('recognises a round hole, its centre point and its diameter', () => {
    const picture = raster(80, 80, (x, y) => Math.abs(Math.hypot(x - 40, y - 40) - 24) < 1.2)
    const result = traceImageToSketch(picture, { widthMm: 80, minLength: 0.5 })
    expect(result.circles.length).toBeGreaterThanOrEqual(1)
    const circle = result.circles[0]
    expect(Math.abs(circle.center.x)).toBeLessThan(1.2)
    expect(Math.abs(circle.center.y)).toBeLessThan(1.2)
    expect(Math.abs(circle.radius - 24)).toBeLessThan(1.5)
    expect(result.points.some((point) => Math.hypot(point.at.x - circle.center.x, point.at.y - circle.center.y) < 0.05)).toBe(true)
    expect(result.dimensions.some((dimension) => dimension.kind === 'diameter' && Math.abs(dimension.value - 48) < 3)).toBe(true)
    expect(result.entities.some((entity) => entity.kind === 'circle')).toBe(true)
  })

  it('ignores thick line corners and keeps only real holes on a hand-drawn plate', () => {
    // Thick marker strokes, a 90 x 60 mm plate and two 18 mm holes.
    const picture = raster(160, 120, (x, y) => {
      const onCorner = (cx: number, cy: number) => Math.abs(x - cx) <= 1 && Math.abs(y - cy) <= 1
      const vertical = (x >= 19 && x <= 21) && y >= 19 && y <= 101
      const vertical2 = (x >= 139 && x <= 141) && y >= 19 && y <= 101
      const horizontal = (y >= 19 && y <= 21) && x >= 19 && x <= 141
      const horizontal2 = (y >= 99 && y <= 101) && x >= 19 && x <= 141
      const hole = (cx: number, cy: number) => Math.abs(Math.hypot(x - cx, y - cy) - 12) <= 1.6
      return onCorner(20, 20) || onCorner(140, 20) || onCorner(20, 100) || onCorner(140, 100)
        || vertical || vertical2 || horizontal || horizontal2 || hole(50, 60) || hole(110, 60)
    })
    const result = traceImageToSketch(picture, { widthMm: 120, minLength: 0.4 })
    expect(result.circles).toHaveLength(2)
    expect(result.lines).toHaveLength(4)
    expect(result.points).toHaveLength(6)
    const linear = result.dimensions.filter((dimension) => dimension.kind === 'linear').map((dimension) => dimension.value)
    expect(linear.some((value) => Math.abs(value - 90) < 0.5)).toBe(true)
    expect(linear.some((value) => Math.abs(value - 60) < 0.5)).toBe(true)
    const diameters = result.dimensions.filter((dimension) => dimension.kind === 'diameter').map((dimension) => dimension.value)
    expect(diameters).toHaveLength(2)
    expect(diameters.every((value) => Math.abs(value - 18) < 0.5)).toBe(true)
  })

  it('detects small thin-line holes without false corner circles', () => {
    const picture = raster(160, 112, (x, y) => {
      const rect = ((x === 37 || x === 123) && y >= 21 && y <= 82) || ((y === 21 || y === 82) && x >= 37 && x <= 123)
      const hole = (cx: number, cy: number) => Math.abs(Math.hypot(x - cx, y - cy) - 8) <= 0.6
      return rect || hole(56, 51) || hole(104, 51)
    })
    const result = traceImageToSketch(picture, { widthMm: 240, minLength: 0.4 })
    expect(result.circles).toHaveLength(2)
    expect(result.circles.every((circle) => Math.abs(circle.radius * 2 - 24) < 1.5)).toBe(true)
    expect(result.lines).toHaveLength(4)
  })

  it('finds the paper sheet in a photo and drops desk, dimension lines and writing', () => {
    const picture = raster(200, 160, (x, y) => {
      const paper = x >= 20 && x <= 180 && y >= 12 && y <= 148
      if (!paper) return true
      const plate = ((x >= 50 && x <= 52) || (x >= 147 && x <= 149)) && y >= 50 && y <= 118
        || ((y >= 50 && y <= 52) || (y >= 116 && y <= 118)) && x >= 50 && x <= 149
      const hole = (cx: number, cy: number) => Math.abs(Math.hypot(x - cx, y - cy) - 12) <= 2
      // Dimension line above, size line left and handwritten marks outside the part.
      const dimension = (y >= 30 && y <= 32 && x >= 50 && x <= 149)
        || (x >= 25 && x <= 27 && y >= 50 && y <= 118)
        || (y >= 10 && y <= 14 && ((x >= 90 && x <= 98) || (x >= 105 && x <= 112)))
      return plate || hole(80, 84) || hole(120, 84) || dimension
    })
    // The desk is dark gray in a photo; make it clearly darker than white paper.
    for (let i = 0; i < picture.data.length; i += 4) {
      const lum = picture.data[i]
      if (lum === 0) { picture.data[i] = 80; picture.data[i + 1] = 80; picture.data[i + 2] = 80 }
      else { picture.data[i] = 245; picture.data[i + 1] = 245; picture.data[i + 2] = 245 }
    }
    const result = traceImageToSketch(picture, { widthMm: 160, threshold: 140, minLength: 0.4 })
    expect(result.circles).toHaveLength(2)
    expect(result.lines).toHaveLength(4)
    expect(result.points).toHaveLength(6)
    const linear = result.dimensions.filter((dimension) => dimension.kind === 'linear').map((dimension) => dimension.value)
    expect(linear.some((value) => Math.abs(value - 77) < 3)).toBe(true)
    expect(linear.some((value) => Math.abs(value - 52) < 3)).toBe(true)
    expect(result.dimensions.filter((dimension) => dimension.kind === 'diameter')).toHaveLength(2)
  })

  it('adds the exact circle points where a line meets a round outline', () => {
    const picture = raster(96, 96, (x, y) => {
      const ring = Math.abs(Math.hypot(x - 48, y - 48) - 20) <= 1.2
      const edge = Math.abs(y - 48) <= 1 && x >= 8 && x <= 48
      return ring || edge
    })
    const result = traceImageToSketch(picture, { widthMm: 96, minLength: 0.5 })
    expect(result.circles).toHaveLength(1)
    const circle = result.circles[0]
    expect(result.points.some((point) =>
      Math.hypot(point.at.x - (circle.center.x - circle.radius), point.at.y - circle.center.y) < 1.5,
    )).toBe(true)
    expect(result.dimensions.some((dimension) => dimension.kind === 'diameter' && Math.abs(dimension.value - circle.radius * 2) < 0.5)).toBe(true)
  })

  it('calibrates the picture width from a known dimension and retraces 1:1', () => {
    expect(calibratePictureWidth(80, 40, 100)).toBe(200)
    expect(calibratePictureWidth(80, 55, 110)).toBe(160)
    expect(calibratePictureWidth(80, 0, 100)).toBeNull()
    expect(calibratePictureWidth(80, 40, -1)).toBeNull()
    expect(calibratePictureWidth(0, 40, 100)).toBeNull()
    expect(calibratePictureWidth(80, 40, Number.NaN)).toBeNull()
    const picture = raster(64, 64, (x, y) => ((x === 8 || x === 55) && y >= 8 && y <= 55) || ((y === 8 || y === 55) && x >= 8 && x <= 55))
    const first = traceImageToSketch(picture, { widthMm: 64, minLength: 0.5 })
    const widthDimension = first.dimensions.find((dimension) => dimension.kind === 'linear' && dimension.orientLock === 'horizontal')!
    const nextWidth = calibratePictureWidth(64, widthDimension.value, 100)!
    const calibrated = traceImageToSketch(picture, { widthMm: nextWidth, minLength: 0.5 })
    const calibratedWidth = calibrated.dimensions.find((dimension) => dimension.kind === 'linear' && dimension.orientLock === 'horizontal')!
    expect(calibratedWidth.value).toBeCloseTo(100, 1)
    const firstHeight = first.dimensions.find((dimension) => dimension.kind === 'linear' && dimension.orientLock === 'vertical')!
    const calibratedHeight = calibrated.dimensions.find((dimension) => dimension.kind === 'linear' && dimension.orientLock === 'vertical')!
    expect(calibratedHeight.value / firstHeight.value).toBeCloseTo(nextWidth / 64, 3)
  })

  it('returns nothing for a blank picture and skips already traced geometry', () => {
    const blank = raster(24, 24, () => false)
    const empty = traceImageToSketch(blank)
    expect(empty.entities).toHaveLength(0)
    expect(empty.dimensions).toHaveLength(0)
    const picture = raster(64, 64, (x, y) => ((x === 8 || x === 55) && y >= 8 && y <= 55) || ((y === 8 || y === 55) && x >= 8 && x <= 55))
    const first = traceImageToSketch(picture, { widthMm: 64, minLength: 0.5 })
    const repeated = traceImageToSketch(picture, { widthMm: 64, minLength: 0.5, existing: first.entities })
    expect(repeated.entities).toHaveLength(0)
  })
})

const OCR_FONT: Record<string, string[]> = {
  '0': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  'Ø': Array.from({ length: 7 }, (_, y) => Array.from({ length: 9 }, (_, x) => {
    const ring = Math.abs(Math.hypot((x - 4) / 3.1, (y - 3) / 3.2) - 1) < 0.28
    const slash = Math.abs(y - (6 - (6 / 8) * x)) <= 0.65
    return ring || slash ? '1' : '0'
  }).join('')),
  'R': ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '00110', '00100', '01000'],
}

function paintInk(picture: RasterImage, x: number, y: number): void {
  if (x < 0 || y < 0 || x >= picture.width || y >= picture.height) return
  const index = (y * picture.width + x) * 4
  picture.data[index] = 0
  picture.data[index + 1] = 0
  picture.data[index + 2] = 0
  picture.data[index + 3] = 255
}

function paintText(picture: RasterImage, text: string, x0: number, y0: number, scale = 2): void {
  let advance = 0
  for (const char of text) {
    const rows = OCR_FONT[char]
    if (!rows) continue
    const width = Math.max(...rows.map((row) => row.length))
    const height = rows.length
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < rows[y].length; x++) {
        if (rows[y][x] !== '1') continue
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) paintInk(picture, x0 + advance + x * scale + sx, y0 + y * scale + sy)
        }
      }
    }
    advance += (width + 1) * scale
  }
}

function paintTextRotatedCCW(picture: RasterImage, text: string, cx: number, cy: number, scale = 2): void {
  const advance = 6 * scale
  const uprightWidth = text.length * advance - scale
  const uprightHeight = 7 * scale
  const cols = uprightHeight
  const rows = uprightWidth
  const left = Math.round(cx - cols / 2)
  const top = Math.round(cy - rows / 2)
  const uprightInk = (x: number, y: number): boolean => {
    if (x < 0 || x >= uprightWidth || y < 0 || y >= uprightHeight) return false
    const charIndex = Math.floor(x / advance)
    const localX = x - charIndex * advance
    if (localX >= 5 * scale) return false
    const char = text[charIndex]
    const pattern = OCR_FONT[char]
    if (!pattern) return false
    const gx = Math.floor(localX / scale)
    const gy = Math.floor(y / scale)
    return pattern[gy]?.[gx] === '1'
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      // CCW rotation: upright column goes to bottom-up rows.
      if (uprightInk(uprightWidth - 1 - row, col)) paintInk(picture, left + col, top + row)
    }
  }
}

describe('AutoTrace drawing dimensions (OCR)', () => {
  it('reads 100 and 60 labels but keeps the picture width until manual calibration', () => {
    // Image 400 × 300, rectangle 240 × 144 px = 100 × 60 drawn at 0.6 scale.
    const picture = raster(400, 300, (x, y) => {
      const vertical = (x >= 78 && x <= 82 && y >= 98 && y <= 246) || (x >= 318 && x <= 322 && y >= 98 && y <= 246)
      const horizontal = (y >= 98 && y <= 102 && x >= 78 && x <= 322) || (y >= 242 && y <= 246 && x >= 78 && x <= 322)
      return vertical || horizontal
    })
    paintText(picture, '100', 171, 62, 2)
    paintTextRotatedCCW(picture, '60', 46, 172, 2)
    const result = traceImageToSketch(picture, { widthMm: 80, threshold: 140, minLength: 0.4 })
    expect(result.recognizedDimensions.map((entry) => entry.text)).toEqual(expect.arrayContaining(['100', '60']))
    const horizontal = result.recognizedDimensions.find((entry) => entry.text === '100')
    const vertical = result.recognizedDimensions.find((entry) => entry.text === '60')
    expect(horizontal?.kind).toBe('linear')
    expect(horizontal?.orientation).toBe('horizontal')
    expect(vertical?.kind).toBe('linear')
    expect(vertical?.orientation).toBe('vertical')
    const measuredWidth = result.dimensions.find((dimension) => dimension.kind === 'linear' && dimension.orientLock === 'horizontal')!
    expect(measuredWidth.value).toBeCloseTo(48, 1)
    // Manual calibration with a known size still sets the sketch 1:1.
    const manualWidth = calibratePictureWidth(80, measuredWidth.value, 100)!
    expect(manualWidth).toBeGreaterThan(155)
    expect(manualWidth).toBeLessThan(180)
    const calibrated = traceImageToSketch(picture, {
      widthMm: manualWidth, threshold: 140, minLength: 0.4, readLabels: false,
    })
    expect(calibrated.recognizedDimensions).toHaveLength(0)
    const widths = calibrated.dimensions.filter((dimension) => dimension.kind === 'linear' && dimension.orientLock === 'horizontal')
    const heights = calibrated.dimensions.filter((dimension) => dimension.kind === 'linear' && dimension.orientLock === 'vertical')
    expect(widths.some((dimension) => Math.abs(dimension.value - 100) < 1)).toBe(true)
    expect(heights.some((dimension) => Math.abs(dimension.value - 60) < 1)).toBe(true)
  })

  it('reads a Ø20 label but leaves manual calibration to set the circle 1:1', () => {
    const picture = raster(400, 300, (x, y) => Math.abs(Math.hypot(x - 200, y - 150) - 40) <= 1.5)
    paintText(picture, 'Ø20', 185, 76, 2)
    const result = traceImageToSketch(picture, { widthMm: 80, threshold: 140, minLength: 0.4 })
    const diameter = result.recognizedDimensions.find((entry) => entry.kind === 'diameter')
    expect(diameter?.text).toBe('Ø20')
    expect(diameter?.value).toBe(20)
    expect(result.circles.length).toBeGreaterThanOrEqual(1)
    const measured = result.dimensions.find((dimension) => dimension.kind === 'diameter')!
    const manualWidth = calibratePictureWidth(80, measured.value, 20)!
    const calibrated = traceImageToSketch(picture, {
      widthMm: manualWidth, threshold: 140, minLength: 0.4, readLabels: false,
    })
    const diameters = calibrated.dimensions.filter((dimension) => dimension.kind === 'diameter')
    expect(diameters.some((dimension) => Math.abs(dimension.value - 20) < 1)).toBe(true)
  })

  it('reads vertical labels with a decimal dot or comma', () => {
    const picture = raster(280, 220, () => false)
    paintTextRotatedCCW(picture, '12.5', 56, 110, 2)
    paintTextRotatedCCW(picture, '34,5', 200, 110, 2)
    const readings = detectDrawingDimensions(picture, { threshold: 140 })
    const dot = readings.find((entry) => entry.value === 12.5)
    const comma = readings.find((entry) => entry.value === 34.5)
    expect(dot?.text).toBe('12.5')
    expect(dot?.orientation).toBe('vertical')
    expect(comma?.text).toBe('34.5')
    expect(comma?.orientation).toBe('vertical')
  })

  it('reads no dimensions for blank or text-free geometry and ignores a lone digit', () => {
    const blank = raster(120, 90, () => false)
    const blankResult = traceImageToSketch(blank)
    expect(blankResult.recognizedDimensions).toHaveLength(0)
    const plate = raster(400, 300, (x, y) => {
      const vertical = (x >= 78 && x <= 82 && y >= 98 && y <= 246) || (x >= 318 && x <= 322 && y >= 98 && y <= 246)
      const horizontal = (y >= 98 && y <= 102 && x >= 78 && x <= 322) || (y >= 242 && y <= 246 && x >= 78 && x <= 322)
      return vertical || horizontal
    })
    paintText(plate, '5', 340, 170, 2)
    const result = traceImageToSketch(plate, { widthMm: 80, threshold: 140, minLength: 0.4 })
    expect(result.recognizedDimensions).toHaveLength(0)
    expect(result.lines.length).toBeGreaterThanOrEqual(4)
  })
})

describe('AutoTrace on the real drawing Detaļa.png', () => {
  it('finds key points, lines and overall sizes without changing the scale from OCR', async () => {
    const decoded = await sharp(readFileSync('tests/fixtures/Detala.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const picture: RasterImage = {
      width: decoded.info.width,
      height: decoded.info.height,
      data: new Uint8ClampedArray(decoded.data),
    }
    expect(picture.width).toBe(680)
    expect(picture.height).toBe(468)

    const traced = traceImageToSketch(picture, { widthMm: 80, threshold: 140, minLength: 0.4 })
    // The isometric part outline gives many straight edges and key points.
    expect(traced.lines.length).toBeGreaterThanOrEqual(30)
    expect(traced.keyPointCount).toBeGreaterThanOrEqual(30)
    expect(traced.points.length).toBe(traced.keyPointCount)
    expect(traced.entities.every((entity) => entity.id.startsWith('trace-'))).toBe(true)
    expect(new Set(traced.entities.map((entity) => entity.id)).size).toBe(traced.entities.length)
    // Overall width and height dimensions are created for the sketch.
    const linear = traced.dimensions.filter((dimension) => dimension.kind === 'linear')
    expect(linear.length).toBeGreaterThanOrEqual(2)
    const horizontal = linear.find((dimension) => dimension.orientLock === 'horizontal')
    const vertical = linear.find((dimension) => dimension.orientLock === 'vertical')
    expect(horizontal).toBeTruthy()
    expect(vertical).toBeTruthy()
    expect(horizontal!.value).toBeGreaterThan(0)
    expect(vertical!.value).toBeGreaterThan(0)

    // OCR reads this hand-drawn label wrongly as "11". The same trace without
    // OCR must have identical geometry, so the wrong reading cannot change scale.
    expect(traced.recognizedDimensions.some((entry) => entry.text === '11')).toBe(true)
    const withoutOcr = traceImageToSketch(picture, { widthMm: 80, threshold: 140, minLength: 0.4, readLabels: false })
    expect(withoutOcr.recognizedDimensions).toHaveLength(0)
    expect(traced.lines).toHaveLength(withoutOcr.lines.length)
    expect(traced.circles).toHaveLength(withoutOcr.circles.length)
    expect(traced.keyPointCount).toBe(withoutOcr.keyPointCount)
    const withoutOcrLinear = withoutOcr.dimensions
      .filter((dimension) => dimension.kind === 'linear')
      .map((dimension) => [dimension.orientLock, dimension.value])
    expect(linear.map((dimension) => [dimension.orientLock, dimension.value])).toEqual(withoutOcrLinear)
    // Detala stays at its entered 80 mm width. The main part is no longer
    // cropped to a small enclosed interior, so the width spans the main outline.
    // OCR must not move it to the old wrong 65.39 mm width.
    expect(horizontal!.value).toBeCloseTo(55.5, 0)

    // Manual calibration with a known size still gives a 1:1 sketch.
    const manualWidth = calibratePictureWidth(80, horizontal!.value, 110)!
    expect(manualWidth).toBeGreaterThan(1)
    const calibrated = traceImageToSketch(picture, { widthMm: manualWidth, threshold: 140, minLength: 0.4, readLabels: false })
    expect(calibrated.recognizedDimensions).toHaveLength(0)
    const calibratedHorizontal = calibrated.dimensions.find((dimension) => dimension.kind === 'linear' && dimension.orientLock === 'horizontal')!
    expect(calibratedHorizontal.value).toBeCloseTo(110, 0)
  })
})

describe('High-detail CAD AutoTrace', () => {
  it('uses a high grid for thin lines and keeps an open main outline beside a closed detail', () => {
    // Thin-line CAD drawing: a 560 px wide main outline with a gap in the top
    // edge, and a small closed window inside it. Only the window is enclosed;
    // cropping to the largest enclosed area would drop the main outline.
    const picture = raster(640, 360, (x, y) => {
      const top = y >= 49 && y <= 50 && x >= 40 && x <= 600 && (x < 280 || x > 300)
      const bottom = y >= 299 && y <= 300 && x >= 40 && x <= 600
      const sides = (x >= 39 && x <= 40 || x >= 599 && x <= 600) && y >= 49 && y <= 300
      const window = (y >= 129 && y <= 130 || y >= 229 && y <= 230) && x >= 240 && x <= 380
        || (x >= 239 && x <= 240 || x >= 379 && x <= 380) && y >= 129 && y <= 230
      return top || bottom || sides || window
    })
    const result = traceImageToSketch(picture, {
      widthMm: 80, maxGrid: 640, threshold: 140, minLength: 0.4, readLabels: false, maxCircles: 0,
    })
    const horizontals = result.lines.filter((line) => Math.abs(line.a.y - line.b.y) < 0.05)
    const longest = Math.max(...horizontals.map((line) => Math.abs(line.b.x - line.a.x)))
    // The main outline is 560 of 640 px, i.e. 70 mm at the 80 mm picture width.
    expect(longest).toBeGreaterThan(65)
    // The gap splits the top edge, so both pieces and the closed window remain.
    expect(horizontals.some((line) => Math.abs(line.b.x - line.a.x) > 15 && Math.abs(line.a.y - line.b.y) < 0.05)).toBe(true)
    expect(result.lines.length).toBeGreaterThanOrEqual(6)
  })
})

describe('Sketch Picture is saved with the sketch', () => {
  const picture: SketchPicture = { dataUrl: 'data:image/png;base64,AAAA', width: 8, height: 6, mmWidth: 50 }

  it('keeps the picture when the sketch is closed and reopened', () => {
    const store = useSketchStore
    store.getState().clearAll()
    store.getState().open('select', 'xz')
    store.getState().addEntities([{ id: 'l1', kind: 'line', construction: false, a: { x: 0, y: 0 }, b: { x: 10, y: 0 } }])
    store.getState().setPicture(picture)
    store.getState().close()
    const id = store.getState().saved[0]?.id
    expect(id).toBeTruthy()
    expect(store.getState().saved[0].picture).toEqual(picture)
    expect(store.getState().picture).toBeNull()

    store.getState().openSaved(id!)
    expect(store.getState().picture).toEqual(picture)
    expect(store.getState().entities).toHaveLength(1)

    // Removing the picture before closing clears it from the saved sketch.
    store.getState().setPicture(null)
    store.getState().close()
    expect(store.getState().saved[0].picture).toBeUndefined()
    store.getState().clearAll()
  })

  it('saves a sketch that only holds a picture', () => {
    const store = useSketchStore
    store.getState().clearAll()
    store.getState().open('select', 'xz')
    store.getState().setPicture(picture)
    store.getState().close()
    expect(store.getState().saved).toHaveLength(1)
    expect(store.getState().saved[0].picture).toEqual(picture)
    store.getState().clearAll()
  })

  it('writes the picture into the document and restores it on read', () => {
    const saved = [{ id: 'sk-1', name: 'Sketch 1', plane: 'xz' as const, offset: 0, entities: [], dimensions: [], picture }]
    const text = serializeSymCadDocument({ name: 'With picture', part: defaultPart, sketches: saved })
    const parsed = parseSymCadDocument(text)
    expect(parsed.sketches?.[0].picture).toEqual(picture)
  })

  it('drops a broken picture instead of failing the document', () => {
    const bad: SavedSketch[] = [{ id: 'sk-1', name: 'Sketch 1', plane: 'xz', offset: 0, entities: [], dimensions: [], picture: { dataUrl: 'javascript:alert(1)', width: -1, height: 0, mmWidth: 0 } }]
    const text = serializeSymCadDocument({ name: 'Bad picture', part: defaultPart, sketches: bad })
    const parsed = parseSymCadDocument(text)
    expect(parsed.sketches?.[0].picture).toBeUndefined()
  })
})

describe('dimension orientation lock', () => {
  const line: LineEntity = { id: 'l1', kind: 'line', a: { x: 0, y: 0 }, b: { x: 30, y: 40 } }
  const dimension: SketchDimension = {
    id: 'd1', kind: 'linear', points: [{ x: 0, y: 0 }, { x: 30, y: 40 }], value: 50,
    refs: [{ entity: 'l1', anchor: 'a' }, { entity: 'l1', anchor: 'b' }],
  }

  it('measures only the locked axis', () => {
    const horizontal = measureDimension({ ...dimension, orientLock: 'horizontal' }, [line])
    expect(horizontal.value).toBeCloseTo(30)
    expect(horizontal.points[1]).toEqual({ x: 30, y: 0 })
    const vertical = measureDimension({ ...dimension, orientLock: 'vertical' }, [line])
    expect(vertical.value).toBeCloseTo(40)
    expect(vertical.points[1]).toEqual({ x: 0, y: 40 })
  })

  it('stretches geometry along the locked axis when the value changes', () => {
    const entities: SketchEntity[] = [line]
    const horizontal = applyDimension(entities, { ...dimension, orientLock: 'horizontal' }, 60)
    const changed = horizontal.entities[0] as LineEntity
    expect(changed.a).toEqual({ x: 0, y: 0 })
    expect(changed.b.x).toBeCloseTo(60)
    expect(changed.b.y).toBeCloseTo(40)
    expect(horizontal.dimension.value).toBeCloseTo(60)
    const vertical = applyDimension(entities, { ...dimension, orientLock: 'vertical' }, 25)
    const verticalLine = vertical.entities[0] as LineEntity
    expect(verticalLine.b.x).toBeCloseTo(30)
    expect(verticalLine.b.y).toBeCloseTo(25)
  })
})
