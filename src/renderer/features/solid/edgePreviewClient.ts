import type { BufferGeometry } from 'three'
import type { EdgeFeaturePath } from './edges'
import {
  deserializeEdgePreviewGeometry, edgePreviewTransfer,
  type SolidEdgePreviewJob, type SolidEdgePreviewResponse,
} from './edgePreviewProtocol'

export interface EdgePreviewResult {
  geometry: BufferGeometry | null
  path?: EdgeFeaturePath
  error?: string
}

interface ActiveJob {
  id: number
  resolve: (result: EdgePreviewResult) => void
  reject: (error: Error) => void
}

let worker: Worker | null = null
let active: ActiveJob | null = null
let nextId = 1

function releaseWorker(): void {
  if (worker) {
    worker.terminate()
    worker = null
  }
}

/**
 * True when a preview promise ended because a newer preview replaced it or the
 * dialog closed. Callers must not start a synchronous fallback in that case.
 */
export function isEdgePreviewCancelled(error: unknown): boolean {
  return error instanceof Error && error.name === 'EdgePreviewCancelled'
}

function cancelledError(): Error {
  const error = new Error('Edge preview cancelled')
  error.name = 'EdgePreviewCancelled'
  return error
}

function failActive(message: string): void {
  const pending = active
  active = null
  pending?.reject(new Error(message))
}

function ensureWorker(): Worker {
  if (worker) return worker
  const created = new Worker(new URL('../../workers/edgePreview.worker.ts', import.meta.url), { type: 'module' })
  created.onmessage = (event: MessageEvent<SolidEdgePreviewResponse>) => {
    const response = event.data
    if (!active || active.id !== response.id) return
    const pending = active
    active = null
    if (!response.ok || !response.geometry) {
      pending.resolve({ geometry: null, path: response.path, error: response.error })
      return
    }
    try {
      pending.resolve({ geometry: deserializeEdgePreviewGeometry(response.geometry), path: response.path })
    } catch (error) {
      pending.reject(error instanceof Error ? error : new Error(String(error)))
    }
  }
  created.onerror = (event) => {
    if (worker === created) {
      releaseWorker()
      failActive(event.message || 'Edge preview worker failed')
    }
  }
  created.onmessageerror = () => {
    if (worker === created) {
      releaseWorker()
      failActive('Edge preview worker message failed')
    }
  }
  worker = created
  return created
}

/** Stop a running preview job (for example when the dialog closes). */
export function cancelEdgePreview(): void {
  const pending = active
  active = null
  releaseWorker()
  pending?.reject(cancelledError())
}

/** Run one fillet/chamfer preview job in a Web Worker. */
export function runEdgePreviewJob(job: SolidEdgePreviewJob): Promise<EdgePreviewResult> {
  // A newer request replaces the old one: stop the old worker so a 4-second
  // boolean does not keep the CPU busy in the background.
  if (active) cancelEdgePreview()
  const target = ensureWorker()
  const id = nextId
  nextId += 1
  const transfer = job.kind === 'edges' ? edgePreviewTransfer(job.geometry) : []
  return new Promise<EdgePreviewResult>((resolve, reject) => {
    active = { id, resolve, reject }
    try {
      target.postMessage({ id, job }, transfer)
    } catch (error) {
      active = null
      releaseWorker()
      reject(error instanceof Error ? error : new Error(String(error)))
    }
  })
}
