import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { requestAiSchema, type AiSettings } from '../src/renderer/features/ai/aiClient'

const settings = (overrides: Partial<AiSettings> = {}): AiSettings => ({
  aiEndpoint: 'http://127.0.0.1:9999/v1',
  aiApiKey: '',
  aiModel: 'test-model',
  textToCadEnabled: true,
  visionEnabled: true,
  aiTemperature: 0.2,
  aiMaxTokens: 512,
  aiTimeoutSeconds: 5,
  aiImageTimeoutSeconds: 5,
  aiStream: false,
  ...overrides,
})

const jsonResponse = (body: unknown) => ({
  ok: true,
  status: 200,
  headers: new Headers({ 'content-type': 'application/json' }),
  json: async () => body,
  body: null,
})

beforeAll(() => {
  // The client uses window.setTimeout for its abort timer; node environment
  // has no window object.
  ;(globalThis as unknown as { window: unknown }).window = {
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  }
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('AI response parsing', () => {
  it('accepts message.content as an array of text parts', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({
      choices: [{
        message: {
          content: [{ type: 'text', text: '{"partName":"Array part","design":[{"op":"base","length":40,"width":20,"height":10}]}' }],
        },
      }],
      usage: { prompt_tokens: 12, completion_tokens: 20 },
    })))
    const result = await requestAiSchema({
      settings: settings(),
      prompt: 'plate 40x20x10',
      unitLabel: 'mm',
      localeInstruction: 'Answer in English.',
    })
    expect(result.schema.partName).toBe('Array part')
    expect(result.part?.name).toBe('Array part')
    expect(result.usage?.completionTokens).toBe(20)
  }, 30000)

  it('retries once without stream_options when a gateway rejects it', async () => {
    const calls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: { body: string }) => {
      calls.push(init.body)
      if (calls.length === 1) {
        return { ok: false, status: 400, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ error: 'unknown field' }), body: null }
      }
      return jsonResponse({ choices: [{ message: { content: '{"partName":"Retry part","design":[{"op":"base","length":20,"width":20,"height":5}]}' } }] })
    }))
    const result = await requestAiSchema({
      settings: settings({ aiStream: true }),
      prompt: 'small plate',
      unitLabel: 'mm',
      localeInstruction: 'Answer in English.',
    })
    expect(result.part?.name).toBe('Retry part')
    expect(calls).toHaveLength(2)
    expect(calls[0]).toContain('stream_options')
    expect(calls[1]).not.toContain('stream_options')
  }, 30000)

  it('reports a timeout as ai.timeout, not as a cancellation', async () => {
    vi.stubGlobal('fetch', vi.fn((_url: string, init: { signal: AbortSignal }) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true })
    })))
    const started = Date.now()
    await expect(requestAiSchema({
      settings: settings({ aiTimeoutSeconds: 5 }),
      prompt: 'anything',
      unitLabel: 'mm',
      localeInstruction: 'Answer in English.',
    })).rejects.toThrow('ai.timeout')
    // The timeout floor is 5 s in the client.
    expect(Date.now() - started).toBeGreaterThanOrEqual(4800)
  }, 15000)
})
