import { arcSweep, entityBounds, sampleEntity } from './geometry'
import type { Pt, SketchEntity, SketchPlane } from './types'

export interface SketchExportSource {
  name: string
  plane: SketchPlane
  offset: number
  entities: SketchEntity[]
}

type ExportEntity = Exclude<SketchEntity, { kind: 'text' }> | Extract<SketchEntity, { kind: 'text' }>

/** Entities that take part in the exported drawing (construction is left out). */
function visibleEntities(entities: SketchEntity[]): SketchEntity[] {
  return entities.filter((entity) => !entity.construction)
}

function boundsOf(entities: SketchEntity[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const entity of entities) {
    const box = entityBounds(entity)
    minX = Math.min(minX, box.minX)
    minY = Math.min(minY, box.minY)
    maxX = Math.max(maxX, box.maxX)
    maxY = Math.max(maxY, box.maxY)
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 100, maxY: 100 }
  return { minX, minY, maxX, maxY }
}

const escapeXml = (text: string) => text
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')

const fmt = (value: number) => Number(value.toFixed(4))

/** Write the sketch as a millimetre SVG file, ready for browsers or laser tools. */
export function sketchToSvg(sketch: SketchExportSource): string {
  const entities = visibleEntities(sketch.entities)
  if (!entities.length) return ''
  const box = boundsOf(entities)
  const pad = Math.max(2, Math.max(box.maxX - box.minX, box.maxY - box.minY) * 0.05)
  const minX = box.minX - pad
  const maxY = box.maxY + pad
  const width = Math.max(1, box.maxX - box.minX + pad * 2)
  const height = Math.max(1, box.maxY - box.minY + pad * 2)
  const X = (x: number) => fmt(x - minX)
  const Y = (y: number) => fmt(maxY - y)
  const parts: string[] = []
  for (const entity of entities) {
    if (entity.kind === 'text') {
      const size = Math.max(0.5, entity.height)
      parts.push(`<text x="${X(entity.at.x)}" y="${Y(entity.at.y)}" font-size="${fmt(size)}" font-family="sans-serif" fill="currentColor">${escapeXml(entity.text)}</text>`)
      continue
    }
    if (entity.kind === 'line') {
      parts.push(`<line x1="${X(entity.a.x)}" y1="${Y(entity.a.y)}" x2="${X(entity.b.x)}" y2="${Y(entity.b.y)}"/>`)
      continue
    }
    if (entity.kind === 'circle') {
      parts.push(`<circle cx="${X(entity.center.x)}" cy="${Y(entity.center.y)}" r="${fmt(entity.radius)}"/>`)
      continue
    }
    if (entity.kind === 'arc') {
      const sweep = arcSweep(entity.startAngle, entity.endAngle)
      const start = {
        x: entity.center.x + Math.cos((entity.startAngle * Math.PI) / 180) * entity.radius,
        y: entity.center.y + Math.sin((entity.startAngle * Math.PI) / 180) * entity.radius,
      }
      const end = {
        x: entity.center.x + Math.cos((entity.endAngle * Math.PI) / 180) * entity.radius,
        y: entity.center.y + Math.sin((entity.endAngle * Math.PI) / 180) * entity.radius,
      }
      const large = sweep > 180 ? 1 : 0
      // Screen Y is flipped, so a counter-clockwise sketch arc is sweep-flag 0.
      parts.push(`<path d="M ${X(start.x)} ${Y(start.y)} A ${fmt(entity.radius)} ${fmt(entity.radius)} 0 ${large} 0 ${X(end.x)} ${Y(end.y)}"/>`)
      continue
    }
    if (entity.kind === 'ellipse') {
      const points = sampleEntity(entity)
      const list = points.map((point) => `${X(point.x)},${Y(point.y)}`).join(' ')
      parts.push(`<polygon points="${list}"/>`)
      continue
    }
    if (entity.kind === 'point') {
      parts.push(`<circle cx="${X(entity.at.x)}" cy="${Y(entity.at.y)}" r="0.7" fill="currentColor" stroke="none"/>`)
      continue
    }
    // Polyline and spline (splines sampled so the SVG matches what the sketch shows).
    const points = sampleEntity(entity)
    if (!points.length) continue
    const list = points.map((point) => `${X(point.x)},${Y(point.y)}`).join(' ')
    const closed = entity.kind === 'polyline' || entity.kind === 'spline' ? entity.closed : false
    parts.push(closed ? `<polygon points="${list}"/>` : `<polyline points="${list}"/>`)
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(width)}mm" height="${fmt(height)}mm" viewBox="0 0 ${fmt(width)} ${fmt(height)}">
<title>${escapeXml(sketch.name)}</title>
<g fill="none" stroke="currentColor" stroke-width="0.25" stroke-linecap="round" stroke-linejoin="round">
${parts.join('\n')}
</g>
</svg>
`
}

function dxfPair(code: number, value: string | number): string {
  return `${code}\n${value}\n`
}

/** Write the sketch as an AutoCAD R12-style DXF with real lines, arcs and circles. */
export function sketchToDxf(sketch: SketchExportSource): string {
  const entities = visibleEntities(sketch.entities)
  if (!entities.length) return ''
  let out = ''
  const layer = (name: string) => dxfPair(8, name)
  for (const entity of entities as ExportEntity[]) {
    if (entity.kind === 'line') {
      out += dxfPair(0, 'LINE') + layer('0')
        + dxfPair(10, fmt(entity.a.x)) + dxfPair(20, fmt(entity.a.y)) + dxfPair(30, 0)
        + dxfPair(11, fmt(entity.b.x)) + dxfPair(21, fmt(entity.b.y)) + dxfPair(31, 0)
    } else if (entity.kind === 'circle') {
      out += dxfPair(0, 'CIRCLE') + layer('0')
        + dxfPair(10, fmt(entity.center.x)) + dxfPair(20, fmt(entity.center.y)) + dxfPair(30, 0)
        + dxfPair(40, fmt(entity.radius))
    } else if (entity.kind === 'arc') {
      const sweep = arcSweep(entity.startAngle, entity.endAngle)
      out += dxfPair(0, 'ARC') + layer('0')
        + dxfPair(10, fmt(entity.center.x)) + dxfPair(20, fmt(entity.center.y)) + dxfPair(30, 0)
        + dxfPair(40, fmt(entity.radius))
        + dxfPair(50, fmt(entity.startAngle)) + dxfPair(51, fmt(entity.startAngle + sweep))
    } else if (entity.kind === 'point') {
      out += dxfPair(0, 'POINT') + layer('0')
        + dxfPair(10, fmt(entity.at.x)) + dxfPair(20, fmt(entity.at.y)) + dxfPair(30, 0)
    } else if (entity.kind === 'text') {
      out += dxfPair(0, 'TEXT') + layer('0')
        + dxfPair(10, fmt(entity.at.x)) + dxfPair(20, fmt(entity.at.y)) + dxfPair(30, 0)
        + dxfPair(40, fmt(Math.max(0.5, entity.height)))
        + dxfPair(1, entity.text.replace(/[\r\n]+/g, ' '))
    } else {
      const points: Pt[] = entity.kind === 'ellipse' || entity.kind === 'spline' ? sampleEntity(entity) : entity.points
      if (points.length < 2) continue
      const closed = entity.kind === 'polyline' || entity.kind === 'spline' ? entity.closed : entity.kind === 'ellipse'
      out += dxfPair(0, 'POLYLINE') + layer('0')
        + dxfPair(66, 1) + dxfPair(70, closed ? 1 : 0)
      for (const point of points) {
        out += dxfPair(0, 'VERTEX') + layer('0') + dxfPair(10, fmt(point.x)) + dxfPair(20, fmt(point.y)) + dxfPair(30, 0)
      }
      out += dxfPair(0, 'SEQEND') + layer('0')
    }
  }
  const box = boundsOf(entities)
  const width = (box.maxX - box.minX) / 1000
  const height = (box.maxY - box.minY) / 1000
  return dxfPair(0, 'SECTION') + dxfPair(2, 'HEADER')
    + dxfPair(9, '$ACADVER') + dxfPair(1, 'AC1009')
    + dxfPair(9, '$INSUNITS') + dxfPair(70, 4)
    + dxfPair(9, '$EXTMIN') + dxfPair(10, fmt(box.minX)) + dxfPair(20, fmt(box.minY)) + dxfPair(30, 0)
    + dxfPair(9, '$EXTMAX') + dxfPair(10, fmt(box.maxX)) + dxfPair(20, fmt(box.maxY)) + dxfPair(30, 0)
    + dxfPair(9, '$LIMMIN') + dxfPair(10, 0) + dxfPair(20, 0)
    + dxfPair(9, '$LIMMAX') + dxfPair(10, fmt(width)) + dxfPair(20, fmt(height))
    + dxfPair(0, 'ENDSEC')
    + dxfPair(0, 'SECTION') + dxfPair(2, 'ENTITIES')
    + out
    + dxfPair(0, 'ENDSEC') + dxfPair(0, 'EOF')
}
