import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Group, Mesh, type Object3D } from 'three'
import { fileError } from '../../i18n/fileErrors'

/**
 * Stanford PLY: the format most mesh tools (MeshLab, Blender, slicers) read and
 * write. SymCad could only do STL and OBJ, so a part from a scanner or another
 * CAD package had to be converted before it could be opened. Both ascii and
 * binary little-endian files are supported, and exports are ascii so they stay
 * readable and diffable.
 */

type PlyType = 'char' | 'uchar' | 'short' | 'ushort' | 'int' | 'uint' | 'float' | 'double'

interface PlyProperty {
  name: string
  type: PlyType
  /** Set for `property list <count type> <item type>` (Faces). */
  countType?: PlyType
  itemType?: PlyType
}

interface PlyElement {
  name: string
  count: number
  properties: PlyProperty[]
}

const SIZE: Record<PlyType, number> = {
  char: 1, uchar: 1, short: 2, ushort: 2, int: 4, uint: 4, float: 4, double: 8,
}

const reader = (type: PlyType) => {
  switch (type) {
    case 'char': return (view: DataView, offset: number) => view.getInt8(offset)
    case 'uchar': return (view: DataView, offset: number) => view.getUint8(offset)
    case 'short': return (view: DataView, offset: number) => view.getInt16(offset, true)
    case 'ushort': return (view: DataView, offset: number) => view.getUint16(offset, true)
    case 'int': return (view: DataView, offset: number) => view.getInt32(offset, true)
    case 'uint': return (view: DataView, offset: number) => view.getUint32(offset, true)
    case 'float': return (view: DataView, offset: number) => view.getFloat32(offset, true)
    default: return (view: DataView, offset: number) => view.getFloat64(offset, true)
  }
}

const isPlyType = (value: string): value is PlyType => value in SIZE

export function isPlyFile(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0x70 && bytes[1] === 0x6c && bytes[2] === 0x79
}

/** Parse a PLY file into one non-indexed triangle geometry in file units. */
export function parsePly(bytes: Uint8Array): BufferGeometry {
  const headerEnd = findHeaderEnd(bytes)
  if (headerEnd < 0) throw fileError('file_err_ply_incomplete')
  const header = new TextDecoder().decode(bytes.subarray(0, headerEnd))
  const lines = header.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)

  let format: 'ascii' | 'binary_little_endian' | 'binary_big_endian' = 'ascii'
  const elements: PlyElement[] = []
  for (const line of lines) {
    const parts = line.split(/\s+/)
    if (parts[0] === 'format' && parts[1]) {
      if (parts[1] === 'binary_big_endian') throw fileError('file_err_ply_big_endian')
      format = parts[1] === 'binary_little_endian' ? 'binary_little_endian' : 'ascii'
    } else if (parts[0] === 'element' && parts[1] && parts[2]) {
      elements.push({ name: parts[1], count: Number(parts[2]), properties: [] })
    } else if (parts[0] === 'property' && elements.length) {
      const element = elements[elements.length - 1]
      if (parts[1] === 'list' && parts[2] && parts[3] && parts[4] && isPlyType(parts[2]) && isPlyType(parts[3])) {
        element.properties.push({ name: parts[4], type: parts[3], countType: parts[2], itemType: parts[3] })
      } else if (parts[1] && parts[2] && isPlyType(parts[1])) {
        element.properties.push({ name: parts[2], type: parts[1] })
      }
    }
  }

  const body = bytes.subarray(headerEnd)
  if (format === 'ascii') return parseAscii(body, elements)
  return parseBinary(body, elements)
}

function findHeaderEnd(bytes: Uint8Array): number {
  const marker = 'end_header'
  const limit = Math.min(bytes.length - marker.length, 1 << 16)
  for (let index = 0; index < limit; index += 1) {
    let match = true
    for (let offset = 0; offset < marker.length; offset += 1) {
      if (bytes[index + offset] !== marker.charCodeAt(offset)) { match = false; break }
    }
    if (!match) continue
    let end = index + marker.length
    while (end < bytes.length && bytes[end] !== 0x0a) end += 1
    return Math.min(bytes.length, end + 1)
  }
  return -1
}

function build(positions: number[], indices: number[]): BufferGeometry {
  if (!positions.length) throw fileError('file_err_ply_no_vertices')
  const geometry = new BufferGeometry()
  if (indices.length) {
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setIndex(indices)
    geometry.toNonIndexed()
    const flat = geometry.toNonIndexed()
    flat.computeVertexNormals()
    flat.computeBoundingBox()
    flat.computeBoundingSphere()
    return flat
  }
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

function parseAscii(body: Uint8Array, elements: PlyElement[]): BufferGeometry {
  const tokens = new TextDecoder().decode(body).split(/\s+/).filter(Boolean)
  let cursor = 0
  const positions: number[] = []
  const indices: number[] = []
  for (const element of elements) {
    for (let row = 0; row < element.count; row += 1) {
      const values = new Map<string, number>()
      for (const property of element.properties) {
        if (property.countType) {
          const total = Number(tokens[cursor++])
          const items: number[] = []
          for (let index = 0; index < total; index += 1) items.push(Number(tokens[cursor++]))
          if (element.name === 'face' && items.length >= 3) {
            for (let index = 1; index < items.length - 1; index += 1) indices.push(items[0], items[index], items[index + 1])
          }
        } else {
          values.set(property.name, Number(tokens[cursor++]))
        }
      }
      if (element.name === 'vertex') {
        positions.push(values.get('x') ?? 0, values.get('y') ?? 0, values.get('z') ?? 0)
      }
    }
  }
  return build(positions, indices)
}

function parseBinary(body: Uint8Array, elements: PlyElement[]): BufferGeometry {
  const view = new DataView(body.buffer, body.byteOffset, body.byteLength)
  let offset = 0
  const positions: number[] = []
  const indices: number[] = []
  for (const element of elements) {
    for (let row = 0; row < element.count; row += 1) {
      const values = new Map<string, number>()
      for (const property of element.properties) {
        if (property.countType && property.itemType) {
          const readCount = reader(property.countType)
          const readItem = reader(property.itemType)
          const size = SIZE[property.countType]
          const total = readCount(view, offset)
          offset += size
          const items: number[] = []
          for (let index = 0; index < total; index += 1) {
            items.push(readItem(view, offset))
            offset += SIZE[property.itemType]
          }
          if (element.name === 'face' && items.length >= 3) {
            for (let index = 1; index < items.length - 1; index += 1) indices.push(items[0], items[index], items[index + 1])
          }
        } else {
          const read = reader(property.type)
          values.set(property.name, read(view, offset))
          offset += SIZE[property.type]
        }
      }
      if (element.name === 'vertex') {
        positions.push(values.get('x') ?? 0, values.get('y') ?? 0, values.get('z') ?? 0)
      }
    }
  }
  return build(positions, indices)
}

/** Ascii PLY of everything in the scene, with transforms baked in. */
export function exportPlyText(objects: Object3D[]): string {
  const group = new Group()
  for (const object of objects) group.add(object.clone())
  group.updateMatrixWorld(true)

  const vertices: number[] = []
  const faces: number[][] = []
  group.traverse((child) => {
    if (!(child instanceof Mesh)) return
    const geometry = child.geometry.clone()
    geometry.applyMatrix4(child.matrixWorld)
    const position = geometry.getAttribute('position')
    const index = geometry.getIndex()
    const base = vertices.length / 3
    for (let vertex = 0; vertex < position.count; vertex += 1) {
      vertices.push(position.getX(vertex), position.getY(vertex), position.getZ(vertex))
    }
    if (index) {
      for (let triangle = 0; triangle < index.count; triangle += 3) {
        faces.push([base + index.getX(triangle), base + index.getX(triangle + 1), base + index.getX(triangle + 2)])
      }
    } else {
      for (let triangle = 0; triangle < position.count; triangle += 3) {
        faces.push([base + triangle, base + triangle + 1, base + triangle + 2])
      }
    }
    geometry.dispose()
  })
  if (!vertices.length) throw fileError('file_err_nothing_to_export')

  const out: string[] = [
    'ply',
    'format ascii 1.0',
    'comment SymCad export',
    `element vertex ${vertices.length / 3}`,
    'property float x',
    'property float y',
    'property float z',
    `element face ${faces.length}`,
    'property list uchar int vertex_indices',
    'end_header',
  ]
  for (let index = 0; index < vertices.length; index += 3) {
    out.push(`${vertices[index]} ${vertices[index + 1]} ${vertices[index + 2]}`)
  }
  for (const face of faces) out.push(`${face.length} ${face.join(' ')}`)
  return `${out.join('\n')}\n`
}

/** Keep the attribute layout predictable for the CSG and export paths. */
export const plyAttributes = (geometry: BufferGeometry) => {
  if (!geometry.getAttribute('normal')) geometry.setAttribute('normal', new BufferAttribute(new Float32Array((geometry.getAttribute('position').count) * 3), 3))
  return geometry
}
