import { BufferAttribute, BufferGeometry, Float32BufferAttribute } from 'three'
import type { EdgeFeaturePath, EdgeSide, MeshEdge } from './edges'
import type { EdgeTreat } from './boxRounding'

/** Plain, structured-clone friendly geometry used by the edge preview worker. */
export interface SerializedGeometry {
  position: Float32Array
  normal?: Float32Array
  index?: Uint32Array
}

export interface SerializedMeshEdge {
  id: string
  label: string
  loop: boolean
  convex: boolean
  inset?: boolean
  length: number
  points: Array<[number, number, number]>
  frames: Array<{ f1: [number, number, number]; f2: [number, number, number] }>
}

export interface SerializedShellContext {
  thickness: number
  openTop: boolean
}

export type SolidEdgePreviewJob =
  | {
      kind: 'generated'
      feature: 'fillet' | 'chamfer'
      generatedKind: string
      params: Record<string, unknown>
      meta: Record<string, unknown>
    }
  | {
      kind: 'edges'
      feature: 'fillet' | 'chamfer'
      geometry: SerializedGeometry
      edges: SerializedMeshEdge[]
      size: number
      sizes: Record<string, number>
      sides: Record<string, EdgeSide>
      angle: number
      shellContext?: SerializedShellContext
      treat: EdgeTreat
    }

export interface SolidEdgePreviewResponse {
  id: number
  ok: boolean
  geometry?: SerializedGeometry
  path?: EdgeFeaturePath
  error?: string
}

/** Copy the mesh data the worker needs so the buffers can be transferred. */
export function serializeEdgePreviewGeometry(geometry: BufferGeometry): SerializedGeometry | null {
  const position = geometry.getAttribute('position')
  if (!position || !position.count) return null
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
  const positions = new Float32Array(position.count * 3)
  for (let index = 0; index < position.count; index += 1) {
    positions[index * 3] = position.getX(index)
    positions[index * 3 + 1] = position.getY(index)
    positions[index * 3 + 2] = position.getZ(index)
  }
  const normalAttr = geometry.getAttribute('normal')
  let normals: Float32Array | undefined
  if (normalAttr && normalAttr.count === position.count) {
    normals = new Float32Array(normalAttr.count * 3)
    for (let index = 0; index < normalAttr.count; index += 1) {
      normals[index * 3] = normalAttr.getX(index)
      normals[index * 3 + 1] = normalAttr.getY(index)
      normals[index * 3 + 2] = normalAttr.getZ(index)
    }
  }
  const indexAttr = geometry.getIndex()
  let indices: Uint32Array | undefined
  if (indexAttr && indexAttr.count) {
    indices = new Uint32Array(indexAttr.count)
    for (let index = 0; index < indexAttr.count; index += 1) indices[index] = indexAttr.getX(index)
  }
  return { position: positions, ...(normals ? { normal: normals } : {}), ...(indices ? { index: indices } : {}) }
}

/** Build a geometry from the plain arrays sent by the worker. */
export function deserializeEdgePreviewGeometry(data: SerializedGeometry): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(data.position, 3))
  if (data.normal) geometry.setAttribute('normal', new Float32BufferAttribute(data.normal, 3))
  else geometry.computeVertexNormals()
  if (data.index) geometry.setIndex(new BufferAttribute(data.index, 1))
  geometry.computeBoundingBox()
  return geometry
}

/** Buffers that can be moved to the other thread instead of copied. */
export function edgePreviewTransfer(data: SerializedGeometry): Transferable[] {
  const transfer: Transferable[] = [data.position.buffer]
  if (data.normal) transfer.push(data.normal.buffer)
  if (data.index) transfer.push(data.index.buffer)
  return transfer
}

export function serializeMeshEdge(edge: MeshEdge): SerializedMeshEdge {
  return {
    id: edge.id,
    label: edge.label,
    loop: edge.loop,
    convex: edge.convex,
    ...(edge.inset !== undefined ? { inset: edge.inset } : {}),
    length: edge.length,
    points: edge.points.map((point) => [point.x, point.y, point.z]),
    frames: edge.frames.map((frame) => ({
      f1: [frame.f1.x, frame.f1.y, frame.f1.z],
      f2: [frame.f2.x, frame.f2.y, frame.f2.z],
    })),
  }
}
