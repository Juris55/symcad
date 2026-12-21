import { Vector3 } from 'three'
import type { GeneratedPartKind } from '../features/geometry/standardParts'
import { buildGeneratedPart } from '../features/geometry/standardParts'
import { applyEdgeFeatures, type MeshEdge } from '../features/solid/edges'
import { repairForExport } from '../features/mesh/repair'
import {
  deserializeEdgePreviewGeometry, edgePreviewTransfer, serializeEdgePreviewGeometry,
  type SerializedMeshEdge, type SolidEdgePreviewJob, type SolidEdgePreviewResponse,
} from '../features/solid/edgePreviewProtocol'

const ctx = self as unknown as {
  onmessage: ((event: MessageEvent<{ id: number; job: SolidEdgePreviewJob }>) => void) | null
  postMessage: (message: SolidEdgePreviewResponse, transfer?: Transferable[]) => void
}

function decodeEdge(data: SerializedMeshEdge): MeshEdge {
  return {
    id: data.id,
    label: data.label,
    loop: data.loop,
    convex: data.convex,
    ...(data.inset !== undefined ? { inset: data.inset } : {}),
    length: data.length,
    points: data.points.map(([x, y, z]) => new Vector3(x, y, z)),
    frames: data.frames.map((frame) => ({
      f1: new Vector3(...frame.f1),
      f2: new Vector3(...frame.f2),
    })),
  }
}

ctx.onmessage = (event) => {
  const { id, job } = event.data
  try {
    if (job.kind === 'generated') {
      const geometry = buildGeneratedPart(
        job.generatedKind as GeneratedPartKind,
        job.params as Parameters<typeof buildGeneratedPart>[1],
        job.meta as Parameters<typeof buildGeneratedPart>[2],
      )
      const data = serializeEdgePreviewGeometry(geometry)
      geometry.dispose()
      if (!data) {
        ctx.postMessage({ id, ok: false, error: 'unsupported' })
        return
      }
      ctx.postMessage({ id, ok: true, geometry: data }, edgePreviewTransfer(data))
      return
    }
    const source = deserializeEdgePreviewGeometry(job.geometry)
    const result = applyEdgeFeatures(
      source,
      job.edges.map(decodeEdge),
      job.feature,
      job.size,
      job.sizes,
      job.sides,
      job.angle,
      job.shellContext,
      job.treat,
    )
    source.dispose()
    if (!result.geometry) {
      ctx.postMessage({ id, ok: false, error: result.error ?? 'unsupported' })
      return
    }
    let geometry = result.geometry
    if (result.path === 'csg') {
      const repaired = repairForExport(geometry)
      geometry.dispose()
      geometry = repaired
    }
    const data = serializeEdgePreviewGeometry(geometry)
    geometry.dispose()
    if (!data) {
      ctx.postMessage({ id, ok: false, error: 'unsupported' })
      return
    }
    ctx.postMessage({ id, ok: true, geometry: data, path: result.path }, edgePreviewTransfer(data))
  } catch (error) {
    ctx.postMessage({ id, ok: false, error: error instanceof Error ? error.message : String(error) })
  }
}
