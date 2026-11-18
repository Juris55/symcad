import { create } from 'zustand'
import { requestAiSchema, type AiResult, type AiSettings } from './aiClient'
import type { AiDialogMode } from './AiDialog'

/**
 * One AI generation job at a time, held in a global store so the run outlives
 * its dialog: closing "Teksts uz CAD" or "Rasējuma analīze" no longer aborts
 * the work and a small HUD keeps showing the live percentage, characters and
 * token usage. Reopening the dialog shows the same job — finished results wait
 * there with an "Apply to model" button.
 *
 * Non-streaming providers cannot report received characters, so their progress
 * is the honest time budget: elapsed / allowed seconds.
 */
interface AiJobState {
  kind: 'idle' | 'running' | 'done' | 'error' | 'aborted'
  mode: AiDialogMode
  /** Percentage 0–100; for non-streaming runs it is the time budget used. */
  percent: number
  receivedChars: number
  streamed: boolean
  startedAt: number | null
  finishedAt: number | null
  elapsedMs: number
  result: AiResult | null
  error: string
  run: (options: {
    mode: AiDialogMode
    prompt: string
    settings: AiSettings
    unitLabel: 'mm' | 'inch'
    localeInstruction: string
    imageBase64?: string
    imageMime?: string
  }) => void
  abort: () => void
  reset: () => void
}

let controller: AbortController | null = null

/**
 * State-transition listener: fires once when a job leaves the `running` state,
 * so the app can raise a toast even when its dialog is already closed.
 */
export const subscribeAiJob = (listener: (kind: AiJobState['kind'], previous: AiJobState['kind']) => void): (() => void) => {
  let previous = useAiJobStore.getState().kind
  return useAiJobStore.subscribe((state) => {
    if (state.kind === previous) return
    const last = previous
    previous = state.kind
    listener(state.kind, last)
  })
}

export const useAiJobStore = create<AiJobState>((set, get) => {
  return {
    kind: 'idle',
    mode: 'text',
    percent: 0,
    receivedChars: 0,
    streamed: false,
    startedAt: null,
    finishedAt: null,
    elapsedMs: 0,
    result: null,
    error: '',

    run: ({ mode, prompt, settings, unitLabel, localeInstruction, imageBase64, imageMime }) => {
      controller?.abort()
      // Keep this run's controller locally. The old code read the module-level
      // `controller` in catch/finally, so a second run made the first one clear
      // the new controller and Stop stopped working.
      const own = new AbortController()
      controller = own
      const startedAt = Date.now()
      set({ kind: 'running', mode, percent: 0, receivedChars: 0, streamed: false, startedAt, finishedAt: null, elapsedMs: 0, result: null, error: '' })
      requestAiSchema({
        settings,
        prompt,
        unitLabel,
        localeInstruction,
        imageBase64,
        imageMime,
        signal: own.signal,
        onProgress: (progress) => {
          if (get().startedAt !== startedAt) return
          // A stale progress frame from an aborted request must not repaint.
          set((state) => state.kind === 'running' ? {
            percent: progress.percent,
            receivedChars: progress.receivedChars,
            streamed: progress.streamed,
            elapsedMs: progress.elapsedMs,
          } : {})
        },
      })
        .then((result) => {
          if (get().startedAt !== startedAt) return
          set({ kind: 'done', percent: 100, result, error: '', startedAt, finishedAt: Date.now(), elapsedMs: result.elapsedMs ?? Date.now() - startedAt })
        })
        .catch((caught) => {
          if (get().startedAt !== startedAt) return
          const message = caught instanceof Error ? caught.message : String(caught)
          // A timeout aborts the same signal as Stop; the client marks it with
          // ai.timeout so it stays an error instead of a fake cancellation.
          if (message !== 'ai.timeout' && own.signal.aborted) {
            set({ kind: 'aborted', finishedAt: Date.now(), elapsedMs: Date.now() - startedAt })
            return
          }
          set({ kind: 'error', error: message, finishedAt: Date.now(), elapsedMs: Date.now() - startedAt })
        })
        .finally(() => { if (controller === own) controller = null })
    },

    abort: () => {
      controller?.abort()
    },

    reset: () => {
      controller?.abort()
      controller = null
      set({ kind: 'idle', percent: 0, receivedChars: 0, streamed: false, startedAt: null, finishedAt: null, elapsedMs: 0, result: null, error: '' })
    },
  }
})
