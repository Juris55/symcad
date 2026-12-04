import { BufferGeometry, ExtrudeGeometry, Shape, Vector2 } from 'three'

/**
 * 2D exchange for laser and CAM work.
 *
 * SymCad already exported DXF; shops live the other way around, so this reads
 * DXF back in: LINE, LWPOLYLINE, POLYLINE/VERTEX and CIRCLE/ARC, with the layer
 * of every contour kept so a laser job can map layers to operations. SVG is
 * read too, because artwork arrives that way. Closed contours can be extruded
 * into a sheet body, which is what makes an imported profile usable in 3D.
 */
export type Point2 = [number, number]

export interface Polyline2 {
  points: Point2[]
  closed: boolean
  layer: string
}

export interface DxfImport {
  polylines: Polyline2[]
  layers: string[]
  /** `$INSUNITS` when present: 4 = mm, 1 = inches. */
  units: 'mm' | 'in' | 'unknown'
  skipped: number
}

const RAD = Math.PI / 180

function arcPoints(cx: number, cy: number, radius: number, start: number, end: number, segments = 48): Point2[] {
  let sweep = end - start
  if (sweep <= 0) sweep += 360
  const steps = Math.max(6, Math.ceil((segments * Math.abs(sweep)) / 360))
  const points: Point2[] = []
  for (let index = 0; index <= steps; index += 1) {
    const angle = (start + (sweep * index) / steps) * RAD
    points.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)])
  }
  return points
}

interface DxfPair { code: number; value: string }

function pairs(text: string): DxfPair[] {
  const lines = text.replace(/\r/g, '').split('\n')
  const out: DxfPair[] = []
  for (let index = 0; index + 1 < lines.length; index += 2) {
    const code = Number(lines[index].trim())
    if (!Number.isFinite(code)) { index -= 1; continue }
    out.push({ code, value: lines[index + 1] ?? '' })
  }
  return out
}

/** Parse the entities of a DXF file into polylines in drawing units. */
export function parseDxf(text: string): DxfImport {
  const all = pairs(text)
  const polylines: Polyline2[] = []
  const layers = new Set<string>()
  let units: DxfImport['units'] = 'unknown'
  let skipped = 0
  for (let index = 0; index < all.length; index += 1) {
    if (all[index].code === 9 && all[index].value === '$INSUNITS') {
      const value = Number(all[index + 1]?.value)
      if (value === 4) units = 'mm'
      if (value === 1) units = 'in'
    }
  }

  let index = 0
  while (index < all.length) {
    const pair = all[index]
    if (pair.code !== 0) { index += 1; continue }
    const entity = pair.value.toUpperCase()
    if (!['LINE', 'LWPOLYLINE', 'CIRCLE', 'ARC', 'POLYLINE'].includes(entity)) { index += 1; continue }
    const fields: Array<{ code: number; value: string }> = []
    index += 1
    while (index < all.length && all[index].code !== 0) { fields.push(all[index]); index += 1 }
    const layer = fields.find((field) => field.code === 8)?.value ?? '0'
    layers.add(layer)
    const numbers = (code: number) => fields.filter((field) => field.code === code).map((field) => Number(field.value))
    const first = (code: number, fallback = 0) => numbers(code)[0] ?? fallback

    if (entity === 'LINE') {
      polylines.push({ points: [[first(10), first(20)], [first(11), first(21)]], closed: false, layer })
      continue
    }
    if (entity === 'CIRCLE') {
      const radius = first(40)
      if (radius <= 0) { skipped += 1; continue }
      polylines.push({ points: arcPoints(first(10), first(20), radius, 0, 360).slice(0, -1), closed: true, layer })
      continue
    }
    if (entity === 'ARC') {
      const radius = first(40)
      if (radius <= 0) { skipped += 1; continue }
      polylines.push({ points: arcPoints(first(10), first(20), radius, first(50), first(51)), closed: false, layer })
      continue
    }
    if (entity === 'LWPOLYLINE') {
      const xs = numbers(10)
      const ys = numbers(20)
      const points: Point2[] = xs.map((x, position) => [x, ys[position] ?? 0])
      const closed = (first(70) & 1) === 1
      if (points.length === 2) { skipped += 1; continue }
      polylines.push({ points, closed, layer })
      continue
    }
    // Legacy POLYLINE: its vertices are separate VERTEX entities.
    const xs: number[] = []
    const ys: number[] = []
    while (index < all.length) {
      if (all[index].code === 0 && all[index].value.toUpperCase() === 'VERTEX') {
        const vertex: DxfPair[] = []
        index += 1
        while (index < all.length && all[index].code !== 0) { vertex.push(all[index]); index += 1 }
        xs.push(Number(vertex.find((entry) => entry.code === 10)?.value ?? 0))
        ys.push(Number(vertex.find((entry) => entry.code === 20)?.value ?? 0))
        continue
      }
      if (all[index].code === 0 && all[index].value.toUpperCase() === 'SEQEND') {
        index += 1
        while (index < all.length && all[index].code !== 0) index += 1
      }
      break
    }
    if (xs.length >= 2) polylines.push({ points: xs.map((x, position) => [x, ys[position] ?? 0]), closed: (first(70) & 1) === 1, layer })
    else skipped += 1
  }

  return { polylines, layers: [...layers], units, skipped }
}

/** Parse SVG `<path>`, `<circle>`, `<rect>`, `<polygon>` and `<polyline>`. */
export function parseSvg(text: string): Polyline2[] {
  const polylines: Polyline2[] = []
  const number = (value: string | undefined, fallback = 0) => {
    const parsed = Number((value ?? '').replace(/[a-z%]+$/i, ''))
    return Number.isFinite(parsed) ? parsed : fallback
  }
  for (const match of text.matchAll(/<circle\b([^>]*)\/>/gi)) {
    const attrs = match[1]
    const cx = number(/cx="([^"]+)"/i.exec(attrs)?.[1])
    const cy = number(/cy="([^"]+)"/i.exec(attrs)?.[1])
    const radius = number(/r="([^"]+)"/i.exec(attrs)?.[1])
    if (radius > 0) polylines.push({ points: arcPoints(cx, cy, radius, 0, 360).slice(0, -1), closed: true, layer: '0' })
  }
  for (const match of text.matchAll(/<rect\b([^>]*)\/>/gi)) {
    const attrs = match[1]
    const x = number(/x="([^"]+)"/i.exec(attrs)?.[1])
    const y = number(/y="([^"]+)"/i.exec(attrs)?.[1])
    const width = number(/width="([^"]+)"/i.exec(attrs)?.[1])
    const height = number(/height="([^"]+)"/i.exec(attrs)?.[1])
    if (width > 0 && height > 0) {
      polylines.push({ points: [[x, y], [x + width, y], [x + width, y + height], [x, y + height]], closed: true, layer: '0' })
    }
  }
  for (const match of text.matchAll(/<(polygon|polyline)\b([^>]*)\/?>/gi)) {
    const points = /points="([^"]+)"/i.exec(match[2])?.[1] ?? ''
    const values = points.trim().split(/[\s,]+/).map(Number).filter((value) => Number.isFinite(value))
    if (values.length >= 4) {
      const list: Point2[] = []
      for (let index = 0; index + 1 < values.length; index += 2) list.push([values[index], values[index + 1]])
      polylines.push({ points: list, closed: match[1].toLowerCase() === 'polygon', layer: '0' })
    }
  }
  for (const match of text.matchAll(/<path\b([^>]*)\/?>/gi)) {
    const data = /d="([^"]+)"/i.exec(match[1])?.[1] ?? ''
    const tokens = data.match(/[MLHVZmlhvz]|-?\d*\.?\d+/g) ?? []
    const points: Point2[] = []
    let cursor: Point2 = [0, 0]
    let start: Point2 = [0, 0]
    let command = 'M'
    let buffer: number[] = []
    const flush = () => {
      if (command === 'M' || command === 'L') {
        for (let index = 0; index + 1 < buffer.length; index += 2) {
          cursor = [buffer[index], buffer[index + 1]]
          if (index === 0 && command === 'M') start = cursor
          points.push(cursor)
        }
      } else if (command === 'C') {
        for (let index = 0; index + 5 < buffer.length; index += 6) {
          const [c1x, c1y, c2x, c2y, x, y] = buffer.slice(index, index + 6)
          for (let step = 1; step <= 12; step += 1) {
            const t = step / 12
            const mt = 1 - t
            points.push([
              mt ** 3 * cursor[0] + 3 * mt ** 2 * t * c1x + 3 * mt * t ** 2 * c2x + t ** 3 * x,
              mt ** 3 * cursor[1] + 3 * mt ** 2 * t * c1y + 3 * mt * t ** 2 * c2y + t ** 3 * y,
            ])
          }
          cursor = [x, y]
        }
      }
      buffer = []
    }
    for (const token of tokens) {
      if (/[A-Za-z]/.test(token)) {
        flush()
        command = token.toUpperCase()
        if (command === 'Z') {
          if (points.length >= 3) polylines.push({ points: [...points], closed: true, layer: '0' })
          points.length = 0
          cursor = start
        }
        continue
      }
      buffer.push(Number(token))
    }
    flush()
    if (points.length >= 3) polylines.push({ points: [...points], closed: false, layer: '0' })
  }
  return polylines
}

/** Extrude closed contours into a sheet body; open contours are only counted. */
export function polylinesToGeometry(polylines: Polyline2[], thickness = 2): {
  geometry: BufferGeometry | null
  closed: number
  open: number
} {
  const closed = polylines.filter((line) => line.closed && line.points.length >= 3)
  if (!closed.length) return { geometry: null, closed: 0, open: polylines.length }
  const shapes = closed.map((line) => new Shape(line.points.map(([x, y]) => new Vector2(x, y))))
  const geometry = new ExtrudeGeometry(shapes, { depth: Math.max(0.1, thickness), bevelEnabled: false })
  geometry.rotateX(-Math.PI / 2)
  geometry.computeVertexNormals()
  return { geometry, closed: closed.length, open: polylines.length - closed.length }
}

/** Filled preview of the contours, so an import can be checked before use. */
export function polylinesToSvg(polylines: Polyline2[], light = false): string {
  if (!polylines.length) return ''
  const xs = polylines.flatMap((line) => line.points.map(([x]) => x))
  const ys = polylines.flatMap((line) => line.points.map(([, y]) => y))
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const width = Math.max(1, maxX - minX)
  const height = Math.max(1, maxY - minY)
  const paths = polylines.map((line) => {
    const d = line.points.map(([x, y], position) => `${position === 0 ? 'M' : 'L'}${(x - minX).toFixed(2)} ${(maxY - y).toFixed(2)}`).join(' ')
    return `<path d="${d}${line.closed ? ' Z' : ''}" fill="none" stroke="${light ? '#0284c7' : '#0ea5e9'}" stroke-width="${Math.max(0.3, width / 400)}"/>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width.toFixed(2)} ${height.toFixed(2)}" style="background:${light ? '#f8fafc' : '#0b1220'}">${paths}</svg>`
}
