import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { useAiJobStore } from '../src/renderer/features/ai/useAiJobStore'
import type { AiSettings } from '../src/renderer/features/ai/aiClient'

const settings: AiSettings = {
  aiEndpoint: 'http://127.0.0.1:9999/v1',
  aiApiKey: '',
  aiModel: 'test-model',
  textToCadEnabled: true,
  visionEnabled: true,
  aiTemperature: 0.2,
  aiMaxTokens: 512,
  aiTimeoutSeconds: 60,
  aiImageTimeoutSeconds: 60,
  aiStream: true,
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

beforeAll(() => {
  ;(globalThis as unknown as { window: unknown }).window = {
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  }
})

afterEach(() => {
  vi.unstubAllGlobals()
  useAiJobStore.getState().reset()
})

describe('AI job store', () => {
  it('Stop aborts the running request and marks it aborted', async () => {
    vi.stubGlobal('fetch', vi.fn((_url: string, init: { signal: AbortSignal }) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true })
    })))
    useAiJobStore.getState().run({
      mode: 'text',
      prompt: 'plate',
      settings,
      unitLabel: 'mm',
      localeInstruction: 'Answer in English.',
    })
    await sleep(20)
    expect(useAiJobStore.getState().kind).toBe('running')
    useAiJobStore.getState().abort()
    for (let attempt = 0; attempt < 40 && useAiJobStore.getState().kind === 'running'; attempt += 1) await sleep(15)
    expect(useAiJobStore.getState().kind).toBe('aborted')
  }, 10000)
})
