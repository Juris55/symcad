import { BufferGeometry, Float32BufferAttribute } from 'three'
import type { ExchangeMesh } from './step'
import { APP_VERSION } from '../../utils/appVersion'
import { fileError } from '../../i18n/fileErrors'

/**
 * IGES 5.3 exchange.
 *
 * Meshes are written as type 106 copious-data linear paths (one closed path per
 * triangle). That is the wireframe representation every IGES reader supports,
 * and it round-trips back into triangles. Reading also accepts type 110 line
 * entities and chains them into closed loops.
 */
export interface IgesExportOptions {
  name?: string
  author?: string
  organization?: string
  timestamp?: string
}

const fixed = (value: string | number, width = 8): string => String(value).padStart(width, ' ').slice(-width)
const hollerith = (value: string): string => `${value.length}H${value}`

function trianglesOf(geometry: BufferGeometry): number[][] {
  const source = geometry.getIndex() ? geometry.toNonIndexed() : geometry
  const attribute = source.getAttribute('position')
  const triangles: number[][] = []
  for (let index = 0; index + 2 < attribute.count; index += 3) {
    triangles.push([
      attribute.getX(index), attribute.getY(index), attribute.getZ(index),
      attribute.getX(index + 1), attribute.getY(index + 1), attribute.getZ(index + 1),
      attribute.getX(index + 2), attribute.getY(index + 2), attribute.getZ(index + 2),
    ])
  }
  if (source !== geometry) source.dispose()
  return triangles
}

/** Count lines in one IGES section, without the sequence columns. */
function sectionLine(text: string, letter: string, counter: { value: number }): string {
  counter.value += 1
  return `${text.padEnd(72, ' ').slice(0, 72)}${letter}${String(counter.value).padStart(7, ' ')}`
}

export function exportIges(meshes: ExchangeMesh[], options: IgesExportOptions = {}): string {
  const triangles: number[][] = []
  for (const mesh of meshes) triangles.push(...trianglesOf(mesh.geometry))
  if (!triangles.length) throw fileError('file_err_no_solid_to_export')

  const timestamp = (options.timestamp ?? new Date().toISOString()).replace(/\D/g, '').slice(0, 14)
  const date = `${timestamp.slice(0, 8)}.${timestamp.slice(8, 14)}`
  const product = hollerith((options.name ?? 'SymCad part').slice(0, 40).replace(/[,;]/g, ' '))
  const fileName = hollerith(`${(options.name ?? 'symcad').replace(/[,;]/g, ' ').slice(0, 40)}.igs`)
  const globalFields = [
    '1H,,1H;', product, fileName, '6HSymCad', `14HSymCad ${APP_VERSION}`, '32', '38', '6', '308', '15',
    date, '1.0E-06', '1.0', '2HMM', '1', '1.0', hollerith((options.author ?? 'SymCad').slice(0, 30)),
    hollerith((options.organization ?? 'SymCad').slice(0, 30)), '11', '0', date, '6HSymCad', '1.0',
    '15H20260101.000000', '1',
  ]
  const counters = { s: 0, g: 0, d: 0, p: 0 }
  const sLines = [sectionLine('SymCad IGES 5.3 faceted export', 'S', { value: 0 })]
  counters.s = 1
  const globalText = `${globalFields.join(',')};`
  const gLines: string[] = []
  for (let index = 0; index < globalText.length; index += 72) {
    gLines.push(sectionLine(globalText.slice(index, index + 72), 'G', { value: counters.g }))
  }
  const dLines: string[] = []
  const pLines: string[] = []
  let dePointer = 1
  let pSequence = 0
  const pushEntity = (type: number, form: number, parameters: string) => {
    const parameterText = `${type},${parameters};`
    const chunks: string[] = []
    for (let index = 0; index < parameterText.length; index += 64) chunks.push(parameterText.slice(index, index + 64))
    const first = dePointer
    const fieldsOne = [type, first, 0, 0, 0, 0, 0, 0]
    const fieldsTwo = [0, type, 0, 0, chunks.length, form, 0, 0]
    dLines.push(`${fieldsOne.map((value) => fixed(value)).join('')}${' '.repeat(8)}D${String(counters.d + 1).padStart(7, ' ')}`)
    counters.d += 1
    dLines.push(`${fieldsTwo.map((value) => fixed(value)).join('')}${' '.repeat(8)}D${String(counters.d + 1).padStart(7, ' ')}`)
    counters.d += 1
    for (const chunk of chunks) {
      pSequence += 1
      pLines.push(`${chunk.padEnd(64, ' ')}${fixed(dePointer, 8)}P${String(pSequence).padStart(7, ' ')}`)
    }
    counters.p = pSequence
    dePointer += 2
  }
  for (const triangle of triangles) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = triangle
    // Copious data, IP = 2 (3D), four points: the triangle closes on itself.
    pushEntity(106, 12, `2,4,${ax.toFixed(4)},${ay.toFixed(4)},${az.toFixed(4)},${bx.toFixed(4)},${by.toFixed(4)},${bz.toFixed(4)},${cx.toFixed(4)},${cy.toFixed(4)},${cz.toFixed(4)},${ax.toFixed(4)},${ay.toFixed(4)},${az.toFixed(4)}`)
  }
  const terminate = `S${String(counters.s).padStart(7, ' ')}G${String(counters.g).padStart(7, ' ')}D${String(counters.d).padStart(7, ' ')}P${String(counters.p).padStart(7, ' ')}`
  const tLine = `${terminate.padEnd(72, ' ')}T${String(1).padStart(7, ' ')}`
  return [...sLines, ...gLines, ...dLines, ...pLines, tLine, ''].join('\n')
}

interface IgesPoint { x: number; y: number; z: number }

function fanTriangles(points: IgesPoint[]): number[][] {
  if (points.length < 3) return []
  const list = points.slice()
  const first = list[0]
  const last = list[list.length - 1]
  if (list.length > 3 && Math.hypot(first.x - last.x, first.y - last.y, first.z - last.z) < 1e-5) list.pop()
  if (list.length === 3) return [[list[0].x, list[0].y, list[0].z, list[1].x, list[1].y, list[1].z, list[2].x, list[2].y, list[2].z]]
  const triangles: number[][] = []
  for (let index = 1; index < list.length - 1; index += 1) {
    const a = list[0]
    const b = list[index]
    const c = list[index + 1]
    triangles.push([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z])
  }
  return triangles
}

export interface IgesImportResult {
  name: string
  geometry: BufferGeometry
}

export function importIges(text: string): IgesImportResult {
  const lines = text.split(/\r?\n/).filter((line) => line.length >= 73)
  if (!lines.length) throw fileError('file_err_iges_empty')
  const parameters: string[] = []
  for (const line of lines) {
    const section = line[72]?.toUpperCase()
    if (section !== 'P') continue
    parameters.push(line.slice(0, 64))
  }
  if (!parameters.length) throw fileError('file_err_iges_no_params')
  const records = parameters.join('').split(';').map((record) => record.trim()).filter(Boolean)
  const triangles: number[][] = []
  const segments: Array<[IgesPoint, IgesPoint]> = []
  for (const record of records) {
    const fields = record.split(',').map((field) => field.trim())
    const type = Number(fields[0])
    if (!Number.isFinite(type)) continue
    if (type === 106) {
      const interpretation = Number(fields[1]) || 1
      const count = Number(fields[2]) || 0
      const values = fields.slice(3).map(Number).filter((value) => Number.isFinite(value))
      const stride = interpretation === 2 ? 3 : interpretation === 1 ? 2 : 6
      const points: IgesPoint[] = []
      for (let index = 0; index + stride - 1 < values.length && points.length < Math.max(count, 0); index += stride) {
        points.push({ x: values[index], y: values[index + 1], z: stride === 2 ? 0 : values[index + 2] })
      }
      triangles.push(...fanTriangles(points))
    } else if (type === 110) {
      const values = fields.slice(1).map(Number).filter((value) => Number.isFinite(value))
      if (values.length >= 6) {
        segments.push([
          { x: values[0], y: values[1], z: values[2] },
          { x: values[3], y: values[4], z: values[5] },
        ])
      }
    }
  }
  if (!triangles.length && segments.length) {
    // Chain the line segments into closed loops, then fan-triangulate each loop.
    const key = (point: IgesPoint) => `${Math.round(point.x * 1000)},${Math.round(point.y * 1000)},${Math.round(point.z * 1000)}`
    const byStart = new Map<string, Array<[IgesPoint, IgesPoint]>>()
    for (const segment of segments) {
      const list = byStart.get(key(segment[0])) ?? []
      list.push(segment)
      byStart.set(key(segment[0]), list)
    }
    const used = new Set<[IgesPoint, IgesPoint]>()
    for (const segment of segments) {
      if (used.has(segment)) continue
      const loop: IgesPoint[] = [segment[0]]
      let current = segment
      used.add(current)
      for (let guard = 0; guard < 500; guard += 1) {
        loop.push(current[1])
        if (key(current[1]) === key(loop[0])) break
        const candidates = byStart.get(key(current[1])) ?? []
        const next = candidates.find((entry) => !used.has(entry))
        if (!next) break
        used.add(next)
        current = next
      }
      if (loop.length >= 4 && key(loop[loop.length - 1]) === key(loop[0])) {
        loop.pop()
        triangles.push(...fanTriangles(loop))
      }
    }
  }
  if (!triangles.length) throw fileError('file_err_iges_no_paths')
  const positions = new Float32Array(triangles.length * 9)
  let cursor = 0
  for (const triangle of triangles) for (const value of triangle) { positions[cursor] = value; cursor += 1 }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return { name: 'IGES import', geometry }
}
