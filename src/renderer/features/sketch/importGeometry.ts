import { newId } from './geometry'
import { fileError } from '../../i18n/fileErrors'
import type { Pt, SketchEntity } from './types'

export interface SketchImportResult {
  kind: 'airfoil' | 'dxf' | 'svg'
  name?: string
  entities: SketchEntity[]
  skipped: number
}

export interface AirfoilImportOptions {
  /** Chord length in millimetres. */
  chord?: number
  /** Pivot position along the chord, 0…1 (0.25 = quarter chord). */
  pivot?: number
  /** Rotation in degrees, counter-clockwise. */
  angle?: number
  flip?: boolean
}

const num = (value: string | undefined, fallback = 0): number => {
  const parsed = Number.parseFloat(String(value ?? '').replace(/[a-zA-Z%]+$/, ''))
  return Number.isFinite(parsed) ? parsed : fallback
}

/* -------------------------------------------------------------------------- */
/* Airfoil coordinates (.dat, Selig or Lednicer)                              */
/* -------------------------------------------------------------------------- */

function isNumericPair(line: string): boolean {
  return /^[\s,]*[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?[\s,]+[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?[\s,]*$/.test(line)
}

/**
 * Read a Selig or Lednicer airfoil coordinate file and return the section as
 * one fit-point spline, scaled to the chord with the pivot at the sketch origin.
 * A straight line closes an open trailing edge, as the source data often omits it.
 */
export function parseAirfoilFile(text: string, options: AirfoilImportOptions = {}): SketchImportResult {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.replace(/#.*$/, '').trim()).filter(Boolean)
  if (!lines.length) return { kind: 'airfoil', entities: [], skipped: 0 }
  const name = isNumericPair(lines[0]) ? undefined : lines[0].slice(0, 80)
  let numericLines = lines.filter((line) => isNumericPair(line))
  if (!numericLines.length) return { kind: 'airfoil', name, entities: [], skipped: 0 }
  const points: Pt[] = []

  // Lednicer: second content line holds "countUpper countLower" (integers only).
  const headerLine = lines[1]
  const headerMatch = headerLine ? /^\s*(\d+)\s+(\d+)\s*$/.exec(headerLine) : null
  if (headerMatch) {
    const upperCount = Number(headerMatch[1])
    const lowerCount = Number(headerMatch[2])
    const afterHeader = lines.slice(2).filter((line) => isNumericPair(line))
    if (afterHeader.length >= upperCount + lowerCount && upperCount > 1 && lowerCount > 1) {
      const upper: Pt[] = []
      for (let index = 0; index < upperCount; index += 1) {
        const [x, y] = afterHeader[index].split(/[\s,]+/).map(Number)
        upper.push({ x, y })
      }
      const lower: Pt[] = []
      for (let index = upperCount; index < upperCount + lowerCount; index += 1) {
        const [x, y] = afterHeader[index].split(/[\s,]+/).map(Number)
        lower.push({ x, y })
      }
      // Walk TE → LE along the upper side, then LE → TE along the lower side.
      points.push(...upper.reverse(), ...lower.slice(1))
    }
  }
  if (!points.length) {
    for (const line of numericLines) {
      const [x, y] = line.split(/[\s,]+/).map(Number)
      if (Number.isFinite(x) && Number.isFinite(y)) points.push({ x, y })
    }
  }
  if (points.length < 2) return { kind: 'airfoil', name, entities: [], skipped: 0 }

  const chord = Math.max(1, options.chord ?? 100)
  const pivot = Math.min(1, Math.max(0, options.pivot ?? 0.25))
  const angle = ((options.angle ?? 0) * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const sign = options.flip ? -1 : 1
  const transformed: Pt[] = points.map((point) => {
    const x = (point.x - pivot) * chord
    const y = sign * point.y * chord
    return { x: x * cos - y * sin, y: x * sin + y * cos }
  })

  const entities: SketchEntity[] = [{ id: newId('air'), kind: 'spline', points: transformed, closed: false }]
  const first = transformed[0]
  const last = transformed[transformed.length - 1]
  if (Math.hypot(first.x - last.x, first.y - last.y) > 0.05) {
    entities.push({ id: newId('air'), kind: 'line', a: { ...last }, b: { ...first } })
  }
  return { kind: 'airfoil', name, entities, skipped: 0 }
}

/* -------------------------------------------------------------------------- */
/* DXF (LINE, CIRCLE, ARC, LWPOLYLINE, POLYLINE, POINT, TEXT)                 */
/* -------------------------------------------------------------------------- */

interface DxfPair { code: number; value: string }

function dxfPairs(text: string): DxfPair[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  const pairs: DxfPair[] = []
  for (let index = 0; index + 1 < lines.length; index += 2) {
    const code = Number.parseInt(lines[index].trim(), 10)
    if (!Number.isFinite(code)) continue
    pairs.push({ code, value: lines[index + 1].trim() })
    index += 0
  }
  return pairs
}

/** Read basic entities from an ASCII DXF drawing into sketch geometry. */
export function parseDxfSketch(text: string): SketchImportResult {
  const pairs = dxfPairs(text)
  const entities: SketchEntity[] = []
  let skipped = 0
  let inEntities = false
  let index = 0
  const readNumber = (record: DxfPair[], code: number, fallback = 0) => {
    const found = record.find((pair) => pair.code === code)
    return found ? num(found.value, fallback) : fallback
  }
  const readText = (record: DxfPair[], code: number) => record.find((pair) => pair.code === code)?.value ?? ''

  while (index < pairs.length) {
    const pair = pairs[index]
    if (pair.code === 0 && pair.value === 'SECTION') {
      const next = pairs[index + 1]
      inEntities = Boolean(next && next.code === 2 && next.value === 'ENTITIES')
      index += 2
      continue
    }
    if (pair.code === 0 && pair.value === 'ENDSEC') { inEntities = false; index += 1; continue }
    if (!inEntities) { index += 1; continue }
    if (pair.code !== 0) { index += 1; continue }
    const type = pair.value.toUpperCase()
    const record: DxfPair[] = []
    index += 1
    while (index < pairs.length && pairs[index].code !== 0) { record.push(pairs[index]); index += 1 }
    if (type === 'LINE') {
      const a = { x: readNumber(record, 10), y: readNumber(record, 20) }
      const b = { x: readNumber(record, 11), y: readNumber(record, 21) }
      entities.push({ id: newId('dxf'), kind: 'line', a, b })
    } else if (type === 'CIRCLE') {
      const radius = readNumber(record, 40)
      if (radius > 0) entities.push({ id: newId('dxf'), kind: 'circle', center: { x: readNumber(record, 10), y: readNumber(record, 20) }, radius })
      else skipped += 1
    } else if (type === 'ARC') {
      const radius = readNumber(record, 40)
      if (radius > 0) {
        entities.push({
          id: newId('dxf'), kind: 'arc',
          center: { x: readNumber(record, 10), y: readNumber(record, 20) },
          radius, startAngle: readNumber(record, 50), endAngle: readNumber(record, 51),
        })
      } else skipped += 1
    } else if (type === 'POINT') {
      entities.push({ id: newId('dxf'), kind: 'point', at: { x: readNumber(record, 10), y: readNumber(record, 20) } })
    } else if (type === 'TEXT' || type === 'MTEXT') {
      const content = readText(record, 1)
      if (content) {
        entities.push({
          id: newId('dxf'), kind: 'text',
          at: { x: readNumber(record, 10), y: readNumber(record, 20) },
          text: content.replace(/\\P/g, ' '), height: Math.max(0.5, readNumber(record, 40, 5)),
        })
      } else skipped += 1
    } else if (type === 'LWPOLYLINE') {
      const closed = (Math.round(readNumber(record, 70, 0)) & 1) === 1
      const xs: number[] = []
      const ys: number[] = []
      let pendingX: number | null = null
      for (const entry of record) {
        if (entry.code === 10) { pendingX = num(entry.value); continue }
        if (entry.code === 20 && pendingX !== null) { xs.push(pendingX); ys.push(num(entry.value)); pendingX = null }
      }
      const points = xs.map((x, position) => ({ x, y: ys[position] ?? 0 }))
      if (points.length >= 2) entities.push({ id: newId('dxf'), kind: 'polyline', points, closed })
      else skipped += 1
    } else if (type === 'POLYLINE') {
      const closed = (Math.round(readNumber(record, 70, 0)) & 1) === 1
      const points: Pt[] = []
      while (index < pairs.length) {
        if (pairs[index].code !== 0) { index += 1; continue }
        const kind = pairs[index].value.toUpperCase()
        index += 1
        const vertex: DxfPair[] = []
        while (index < pairs.length && pairs[index].code !== 0) { vertex.push(pairs[index]); index += 1 }
        if (kind === 'VERTEX') points.push({ x: readNumber(vertex, 10), y: readNumber(vertex, 20) })
        else break
      }
      if (points.length >= 2) entities.push({ id: newId('dxf'), kind: 'polyline', points, closed })
      else skipped += 1
    } else if (['VERTEX', 'SEQEND', 'VIEWPORT'].includes(type)) {
      // Consumed with their owner entity, or layout-only.
    } else {
      skipped += 1
    }
  }
  return { kind: 'dxf', entities, skipped }
}

/* -------------------------------------------------------------------------- */
/* SVG (line, circle, ellipse, rect, polygon, polyline, straight-line paths)  */
/* -------------------------------------------------------------------------- */

function parseSvgAttributes(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  const pattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(raw))) attrs[match[1]] = match[2] ?? match[3] ?? ''
  return attrs
}

function parsePointList(raw: string): Pt[] {
  const numbers = (raw.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? []).map(Number)
  const points: Pt[] = []
  for (let index = 0; index + 1 < numbers.length; index += 2) points.push({ x: numbers[index], y: -numbers[index + 1] })
  return points
}

function straightPathPolylines(d: string): Array<{ points: Pt[]; closed: boolean }> {
  const result: Array<{ points: Pt[]; closed: boolean }> = []
  const tokens = d.match(/[MmLlHhVvZzCcSsQqTtAa]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? []
  let index = 0
  let command = ''
  let current: Pt | null = null
  let start: Pt | null = null
  let points: Pt[] = []
  const flush = (closed: boolean) => {
    if (points.length >= 2) result.push({ points, closed })
    points = []
  }
  while (index < tokens.length) {
    const token = tokens[index]
    if (/^[A-Za-z]$/.test(token)) {
      if (token === 'Z' || token === 'z') {
        flush(true)
        current = start ? { x: start.x, y: start.y } : current
        if (start) points = [{ x: start.x, y: start.y }]
        command = ''
        index += 1
        continue
      }
      command = token
      index += 1
      continue
    }
    const read = (): number => Number(tokens[index++])
    if (command === 'M' || command === 'm') {
      const x: number = read()
      const y: number = read()
      flush(false)
      const prevX: number = current ? current.x : 0
      const prevY: number = current ? current.y : 0
      const nx: number = command === 'm' ? prevX + x : x
      const ny: number = command === 'm' ? prevY - y : -y
      current = { x: nx, y: ny }
      start = { x: nx, y: ny }
      points.push({ x: nx, y: ny })
      command = command === 'm' ? 'l' : 'L'
    } else if (command === 'L' || command === 'l') {
      const x: number = read()
      const y: number = read()
      const prevX: number = current ? current.x : 0
      const prevY: number = current ? current.y : 0
      const nx: number = command === 'l' ? prevX + x : x
      const ny: number = command === 'l' ? prevY - y : -y
      current = { x: nx, y: ny }
      points.push({ x: nx, y: ny })
    } else if (command === 'H' || command === 'h') {
      const x: number = read()
      const prevX: number = current ? current.x : 0
      const prevY: number = current ? current.y : 0
      const nx: number = command === 'h' ? prevX + x : x
      current = { x: nx, y: prevY }
      points.push({ x: nx, y: prevY })
    } else if (command === 'V' || command === 'v') {
      const y: number = read()
      const prevX: number = current ? current.x : 0
      const prevY: number = current ? current.y : 0
      const ny: number = command === 'v' ? prevY - y : -y
      current = { x: prevX, y: ny }
      points.push({ x: prevX, y: ny })
    } else if (command === 'Z' || command === 'z') {
      flush(true)
      current = start ? { x: start.x, y: start.y } : current
      if (start) points = [{ x: start.x, y: start.y }]
      command = ''
    } else {
      // Curves (C/S/Q/T/A) are skipped with their numeric arguments.
      if (index < tokens.length && !/^[A-Za-z]$/.test(tokens[index])) index += 1
    }
  }
  flush(false)
  return result
}

/** Read basic SVG shapes and straight-line paths into sketch geometry (SVG Y is flipped). */
export function parseSvgSketch(text: string): SketchImportResult {
  const entities: SketchEntity[] = []
  let skipped = 0
  const tagPattern = /<(line|circle|ellipse|rect|polygon|polyline|path|text)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1\s*>)/gi
  let match: RegExpExecArray | null
  while ((match = tagPattern.exec(text))) {
    const tag = match[1].toLowerCase()
    const attrs = parseSvgAttributes(match[2] ?? '')
    const content = (match[3] ?? '').replace(/<[^>]+>/g, '').trim()
    if (tag === 'line') {
      entities.push({ id: newId('svg'), kind: 'line', a: { x: num(attrs.x1), y: -num(attrs.y1) }, b: { x: num(attrs.x2), y: -num(attrs.y2) } })
    } else if (tag === 'circle') {
      const radius = num(attrs.r)
      if (radius > 0) entities.push({ id: newId('svg'), kind: 'circle', center: { x: num(attrs.cx), y: -num(attrs.cy) }, radius })
      else skipped += 1
    } else if (tag === 'ellipse') {
      const rx = num(attrs.rx)
      const ry = num(attrs.ry)
      if (rx > 0 && ry > 0) entities.push({ id: newId('svg'), kind: 'ellipse', center: { x: num(attrs.cx), y: -num(attrs.cy) }, rx, ry, rotation: 0 })
      else skipped += 1
    } else if (tag === 'rect') {
      const x = num(attrs.x)
      const y = num(attrs.y)
      const width = num(attrs.width)
      const height = num(attrs.height)
      if (width > 0 && height > 0) {
        entities.push({
          id: newId('svg'), kind: 'polyline', closed: true,
          points: [{ x, y: -y }, { x: x + width, y: -y }, { x: x + width, y: -(y + height) }, { x, y: -(y + height) }],
        })
      } else skipped += 1
    } else if (tag === 'polygon' || tag === 'polyline') {
      const points = parsePointList(attrs.points ?? '')
      if (points.length >= 2) entities.push({ id: newId('svg'), kind: 'polyline', points, closed: tag === 'polygon' })
      else skipped += 1
    } else if (tag === 'path') {
      const polylines = straightPathPolylines(attrs.d ?? '')
      if (polylines.length) {
        for (const polyline of polylines) {
          entities.push({ id: newId('svg'), kind: 'polyline', points: polyline.points, closed: polyline.closed })
        }
        if (/[CcSsQqTtAa]/.test(attrs.d ?? '')) skipped += 1
      } else skipped += 1
    } else if (tag === 'text') {
      if (content) {
        const heightMatch = /([\d.]+)/.exec(attrs['font-size'] ?? '')
        entities.push({
          id: newId('svg'), kind: 'text', at: { x: num(attrs.x), y: -num(attrs.y) },
          text: content, height: Math.max(0.5, heightMatch ? Number(heightMatch[1]) : 5),
        })
      }
    }
  }
  return { kind: 'svg', entities, skipped }
}

export function importSketchFile(fileName: string, text: string, options: AirfoilImportOptions = {}): SketchImportResult {
  const extension = fileName.toLowerCase().split('.').pop() ?? ''
  if (extension === 'dxf') return parseDxfSketch(text)
  if (extension === 'svg') return parseSvgSketch(text)
  if (extension === 'dat' || extension === 'airfoil' || extension === 'txt') return parseAirfoilFile(text, options)
  throw fileError('file_err_unsupported_sketch')
}
