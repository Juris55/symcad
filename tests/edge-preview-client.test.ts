import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cancelEdgePreview, isEdgePreviewCancelled, runEdgePreviewJob } from '../src/renderer/features/solid/edgePreviewClient'
import type { SolidEdgePreviewJob, SolidEdgePreviewResponse } from '../src/renderer/features/solid/edgePreviewProtocol'

class FakeWorker {
  static instances: FakeWorker[] = []
  onmessage: ((event: MessageEvent<SolidEdgePreviewResponse>) => void) | null = null
  onerror: ((event: ErrorEvent) => void) | null = null
  onmessageerror: (() => void) | null = null
  terminated = false
  posted: Array<{ id: number; job: SolidEdgePreviewJob; transfer?: Transferable[] }> = []

  constructor(_url: URL, _options?: WorkerOptions) {
    FakeWorker.instances.push(this)
  }

  postMessage(message: { id: number; job: SolidEdgePreviewJob }, transfer?: Transferable[]): void {
    this.posted.push({ ...message, ...(transfer ? { transfer } : {}) })
  }

  terminate(): void {
    this.terminated = true
  }

  respond(response: SolidEdgePreviewResponse): void {
    this.onmessage?.({ data: response } as MessageEvent<SolidEdgePreviewResponse>)
  }

  fail(message: string): void {
    this.onerror?.({ message } as ErrorEvent)
  }
}

function job(): SolidEdgePreviewJob {
  return { kind: 'generated', feature: 'fillet', generatedKind: 'box', params: {}, meta: {} }
}

function response(id: number): SolidEdgePreviewResponse {
  return {
    id,
    ok: true,
    geometry: { position: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]) },
  }
}

describe('edge preview worker client', () => {
  beforeEach(() => {
    FakeWorker.instances = []
    vi.stubGlobal('Worker', FakeWorker)
  })

  afterEach(() => {
    cancelEdgePreview()
    vi.unstubAllGlobals()
  })

  it('decodes the worker result and ignores stale responses', async () => {
    const pending = runEdgePreviewJob(job())
    const worker = FakeWorker.instances[0]
    const id = worker.posted[0].id

    worker.respond(response(id + 1))
    worker.respond(response(id))

    const result = await pending
    expect(result.geometry?.getAttribute('position').count).toBe(3)
    expect(result.geometry?.getAttribute('normal').count).toBe(3)
  })

  it('cancels the old job and terminates its worker when a newer job starts', async () => {
    const first = runEdgePreviewJob(job())
    const oldWorker = FakeWorker.instances[0]

    const second = runEdgePreviewJob(job())
    const newWorker = FakeWorker.instances[1]
    expect(oldWorker.terminated).toBe(true)
    await expect(first).rejects.toSatisfy(isEdgePreviewCancelled)

    newWorker.respond(response(newWorker.posted[0].id))
    expect((await second).geometry).not.toBeNull()
    expect(newWorker.terminated).toBe(false)
  })

  it('rejects a pending job on cancel and starts a fresh worker next time', async () => {
    const pending = runEdgePreviewJob(job())
    const firstWorker = FakeWorker.instances[0]

    cancelEdgePreview()
    await expect(pending).rejects.toSatisfy(isEdgePreviewCancelled)
    expect(firstWorker.terminated).toBe(true)

    const next = runEdgePreviewJob(job())
    const nextWorker = FakeWorker.instances[1]
    nextWorker.respond(response(nextWorker.posted[0].id))
    expect((await next).geometry).not.toBeNull()
  })

  it('resolves worker-reported errors without throwing and rejects worker crashes', async () => {
    const failed = runEdgePreviewJob(job())
    const worker = FakeWorker.instances[0]
    worker.respond({ id: worker.posted[0].id, ok: false, error: 'unsupported' })
    await expect(failed).resolves.toMatchObject({ geometry: null, error: 'unsupported' })

    const crashed = runEdgePreviewJob(job())
    worker.fail('worker crashed')
    await expect(crashed).rejects.toThrow('worker crashed')
    expect(worker.terminated).toBe(true)
  })
})
