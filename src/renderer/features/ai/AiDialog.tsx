import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, CheckCircle2, ImageUp, Settings2, Sparkles, Square, X } from 'lucide-react'
import { useAppStore } from '../../store/useAppStore'
import { usePartStore } from '../../features/geometry/partStore'
import { useAiJobStore } from './useAiJobStore'
import { useMeshStore, useToolStore } from '../../store/useToolStore'
import { rebuildFromFeatures } from '../geometry/featureTree'
import { createMeshFromGeometry } from '../mesh/meshIo'
import type { AiResult } from './aiClient'
import { explainAiError } from './errorHelp'

export type AiDialogMode = 'text' | 'vision'

interface AiDialogProps {
  mode: AiDialogMode
  onClose: () => void
  onOpenAiSettings: () => void
}

/** Longest edge kept when a drawing is attached; huge photos choke providers. */
const MAX_IMAGE_EDGE = 1800
const MAX_IMAGE_BASE64 = 3_000_000

/**
 * Shrink an attached drawing before it is base64-encoded. A phone photo of a
 * drawing used to go out at full resolution (often 6–12 MB), which many
 * providers reject or bill heavily for; 1800 px keeps dimension text readable.
 */
async function prepareImage(dataUrl: string, mime: string): Promise<{ dataUrl: string; base64: string; mime: string }> {
  const comma = dataUrl.indexOf(',')
  if (comma < 0) return { dataUrl, base64: '', mime }
  const base64 = dataUrl.slice(comma + 1)
  if (!mime.startsWith('image/')) return { dataUrl, base64, mime }
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image()
      element.onload = () => resolve(element)
      element.onerror = reject
      element.src = dataUrl
    })
    const longest = Math.max(image.naturalWidth, image.naturalHeight)
    if (longest <= MAX_IMAGE_EDGE && base64.length <= MAX_IMAGE_BASE64) return { dataUrl, base64, mime }
    const scale = Math.min(1, MAX_IMAGE_EDGE / longest)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) return { dataUrl, base64, mime }
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    // Keep PNG line art lossless; photographs go to JPEG at 90 %.
    const outMime = mime === 'image/png' ? 'image/png' : 'image/jpeg'
    const out = canvas.toDataURL(outMime, 0.9)
    return { dataUrl: out, base64: out.slice(out.indexOf(',') + 1), mime: outMime }
  } catch {
    return { dataUrl, base64, mime }
  }
}

export default function AiDialog({ mode, onClose, onOpenAiSettings }: AiDialogProps) {
  const { t, i18n } = useTranslation()
  const unit = useAppStore((state) => state.measurementUnit)
  const aiEndpoint = useAppStore((state) => state.aiEndpoint)
  const aiModel = useAppStore((state) => state.aiModel)
  const textToCadEnabled = useAppStore((state) => state.textToCadEnabled)
  const visionEnabled = useAppStore((state) => state.visionEnabled)
  const setPart = usePartStore((state) => state.setPart)
  const setDocumentName = usePartStore((state) => state.setDocumentName)
  const [prompt, setPrompt] = useState('')
  const [image, setImage] = useState<{ dataBase64: string; mime: string; previewUrl: string } | null>(null)
  const job = useAiJobStore()
  const busy = job.kind === 'running'
  const jobKind = job.kind
  const error = job.kind === 'error' ? job.error : ''
  const result = job.kind === 'done' ? job.result : null
  const imageRef = useRef(image)
  imageRef.current = image
  // The generation lives in the job store, so closing this dialog no longer
  // aborts the request and the HUD keeps the progress visible.
  useEffect(() => () => { if (imageRef.current) URL.revokeObjectURL(imageRef.current.previewUrl) }, [])

  const skillEnabled = mode === 'vision' ? visionEnabled : textToCadEnabled
  const ready = skillEnabled && aiEndpoint.trim() !== ''

  const readFile = (file: File, input?: HTMLInputElement) => {
    if (!file.type.startsWith('image/')) {
      if (input) input.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      void (async () => {
        const dataUrl = String(reader.result)
        const prepared = await prepareImage(dataUrl, file.type)
        setImage({
          dataBase64: prepared.base64,
          mime: prepared.mime,
          previewUrl: prepared.dataUrl,
        })
        // A fresh run must not resurrect the previous error banner.
        useAiJobStore.setState((state) => (state.kind === 'error' || state.kind === 'aborted' ? { kind: 'idle', error: '' } : {}))
      })()
    }
    reader.onerror = () => {
      // A blocked/failing read previously stayed silent: the image chip never
      // appeared and generation ran without any drawing attached.
      useAiJobStore.setState({ kind: 'error', error: 'ai.imageReadFailed' })
    }
    reader.readAsDataURL(file)
    // Resetting the input lets the user re-pick the same file after a failed
    // or cancelled attempt, instead of the change handler never firing again.
    if (input) input.value = ''
  }

  const run = () => {
    // A vision run without a drawing has nothing to analyse; the old button
    // enabled itself as soon as a prompt was typed and sent a text-only image
    // request, which the provider usually rejects.
    if (mode === 'vision' ? !image : !prompt.trim()) return
    const settings = useAppStore.getState()
    useAiJobStore.getState().run({
      mode,
      prompt: prompt.trim(),
      settings,
      unitLabel: unit === 'in' ? 'inch' : 'mm',
      localeInstruction: t('ai.localeInstruction', { defaultValue: 'Answer in English. Round dimensions sensibly.' }),
      imageBase64: mode === 'vision' ? image?.dataBase64 : undefined,
      imageMime: mode === 'vision' ? image?.mime : undefined,
    })
  }

  const stop = () => {
    useAiJobStore.getState().abort()
    useAiJobStore.setState({ kind: 'aborted' })
  }

  // Providers without streaming show the elapsed time budget instead of byte
  // progress; tick so the percentage visibly moves while waiting.
  const [, forceTick] = useState(0)
  useEffect(() => {
    if (!busy || job.streamed) return
    const timer = window.setInterval(() => forceTick((value) => value + 1), 500)
    return () => window.clearInterval(timer)
  }, [busy, job.streamed])

  const apply = () => {
    if (!result) return
    const tools = useToolStore.getState()
    const name = result.part?.name ?? result.schema.partName ?? 'AI part'
    // A drawing analysis returns a real feature tree: build it into a solid
    // body instead of replacing the plate with its plan dimensions. The tree
    // stays in the Feature tree panel, so every step can still be edited.
    if (result.ops?.length) {
      try {
        const mesh = createMeshFromGeometry(name, rebuildFromFeatures(result.ops))
        useMeshStore.getState().addMesh({ ...mesh, features: result.ops })
        tools.setPartVisible(false)
        setDocumentName(name)
      } catch (error) {
        console.error('SymCad AI feature build failed', error)
        useAiJobStore.setState({ kind: 'error', error: 'ai.buildFailed' })
        return
      }
    } else if (result.part) {
      setPart(result.part, { history: true })
      setDocumentName(result.part.name)
      // The real reason "the detail never appeared": new documents start with
      // the parametric part hidden, and only opening an older document turned
      // it on. Applying an AI part must bring it into the scene.
      tools.setPartVisible(true)
    } else {
      return
    }
    tools.requestView('fit')
    useAiJobStore.getState().reset()
    onClose()
  }

  const runningPercent = busy
    ? Math.round(job.streamed ? job.percent : Math.min(95, ((Date.now() - (job.startedAt ?? Date.now())) / (Math.max(5, useAppStore.getState().aiTimeoutSeconds ?? 350) * 1000)) * 100))
    : 100

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="settings-modal ai-modal" onClick={(event) => event.stopPropagation()}>
        <header>
          <div><span className="settings-icon"><Sparkles size={18} /></span><div><strong>{t(mode === 'vision' ? 'ai.visionTitle' : 'ai.textTitle')}</strong><small>{t('ai.dialogHelp')}</small></div></div>
          <button onClick={onClose}><X size={18} /></button>
        </header>
        <div className="settings-body ai-body">
          {!skillEnabled && <div className="settings-note warning"><AlertTriangle size={14} /><span>{t('ai.skillDisabled')}</span></div>}
          {skillEnabled && !ready && <div className="settings-note warning"><AlertTriangle size={14} /><span>{t('ai.requiresEndpoint')}</span><button className="shortcut-button" onClick={onOpenAiSettings}><Settings2 size={13} />{t('ai.openSettings')}</button></div>}
          {ready && <>
            {mode === 'vision' && (
              <label className="ai-image-drop" onDragOver={(event) => { event.preventDefault() }} onDrop={(event) => { event.preventDefault(); const file = event.dataTransfer.files[0]; if (file) readFile(file) }}>
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { const input = event.currentTarget; const file = input.files?.[0]; if (file) readFile(file, input) }} />
                {image ? <img src={image.previewUrl} alt={t('ai.preview')} /> : <span><ImageUp size={20} />{t('ai.imageHint')}</span>}
              </label>
            )}
            {mode === 'vision' && !image && !busy && (
              <div className="settings-note warning"><AlertTriangle size={14} /><span>{t('ai.visionNeedImage')}</span></div>
            )}
            <textarea
              className="ai-prompt"
              rows={4}
              value={prompt}
              disabled={busy}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                  event.preventDefault()
                  run()
                }
              }}
              placeholder={t(mode === 'vision' ? 'ai.visionPlaceholder' : 'ai.textPlaceholder')}
            />
            {busy && (
              <div className="ai-progress" role="status">
                <div className="ai-progress-bar"><span style={{ width: `${runningPercent}%` }} /></div>
                <small>{t('ai.progressTitle', { defaultValue: 'MI strādā' })} · {runningPercent}% · {t('ai.charsReceived', { chars: job.receivedChars + (job.streamed ? '' : '') , defaultValue: `${job.receivedChars} rakstzīmes` })}{job.streamed ? '' : ` · ${t('ai.streamFallback', { defaultValue: 'bez straumēšanas' })}`}</small>
              </div>
            )}
            <div className="ai-actions">
              <button className="ai-generate" onClick={() => void run()} disabled={busy || (mode === 'vision' ? !image : !prompt.trim())}>
                {busy ? <span className="ai-spinner" /> : <Sparkles size={15} />}{busy ? t('ai.working') : t('ai.generate')}
              </button>
              {busy && <button className="ai-stop" onClick={stop}><Square size={13} />{t('ai.cancel', { defaultValue: 'Pārtraukt' })}</button>}
            </div>
            {error && (() => {
              const help = explainAiError(error, i18n.language)
              return (
                <div className="ai-error" data-ai-error-help>
                  <div>{error.startsWith('ai.') && !error.includes(':') ? t(error) : `${t('ai.failed')} ${error.replace('ai.httpError:', 'HTTP ')}`}</div>
                  <div style={{ marginTop: 6, fontWeight: 600 }}>{help.title}</div>
                  <div style={{ marginTop: 2 }}>{help.explanation}</div>
                  <ol style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                    {help.steps.map((step) => <li key={step}>{step}</li>)}
                  </ol>
                </div>
              )
            })()}
            {jobKind === 'aborted' && !busy && <div className="ai-error">{t('ai.cancelled', { defaultValue: 'Pieprasījums pārtraukts.' })}</div>}
            {result && <AiResultView result={result} onApply={apply} />}
          </>}
        </div>
        <footer><span>{aiModel || '—'} · {t('ai.providerHint')}</span><button onClick={onClose}>{t('app.done')}</button></footer>
      </section>
    </div>
  )
}

/** The finished schema with token usage and the apply button. */
function AiResultView({ result, onApply }: { result: AiResult; onApply: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="ai-result">
      <div className="ai-result-head"><CheckCircle2 size={15} /><strong>{result.part?.name ?? result.schema.partName ?? t('ai.result', { defaultValue: 'AI result' })}</strong><span className="ai-confidence">{t('ai.confidence')}: {Math.round((result.schema.confidence ?? 0.6) * 100)}%</span></div>
      {/* What the model understood before it touches the document: every
          transcribed dimension and feature, so the user can reject a wrong
          reading without applying it first. */}
      {(result.schema.dimensions?.length || result.schema.features?.length || result.schema.design?.length) ? (
        <div className="ai-summary">
          {(result.schema.dimensions ?? []).filter((item) => item.name && typeof item.value === 'number').slice(0, 10).map((item, index) => (
            <span className="ai-chip" key={`dim-${item.name}-${index}`}><b>{item.name}</b>{item.value} {item.unit ?? result.schema.units ?? 'mm'}</span>
          ))}
          {(result.schema.design ?? []).map((entry, index) => {
            const detail = Object.entries(entry)
              .filter(([key, value]) => key !== 'op' && typeof value === 'number')
              .slice(0, 3)
              .map(([key, value]) => `${key} ${String(value)}`)
              .join(' · ')
            return (
              <span className="ai-chip feature" key={`design-${entry.op ?? 'op'}-${index}`}>
                <b>{entry.op ?? entry.type ?? t('ai.feature', { defaultValue: 'Feature' })}</b>{detail}
              </span>
            )
          })}
          {(result.schema.features ?? []).map((feature, index) => {
            const params = Object.entries(feature.params ?? {}).filter(([, value]) => value !== null && value !== undefined && value !== '')
            const detail = params.slice(0, 3).map(([key, value]) => `${key} ${String(value)}`).join(' · ')
            return (
              <span className="ai-chip feature" key={`feature-${feature.type ?? 'feature'}-${index}`}>
                <b>{feature.type ?? t('ai.feature', { defaultValue: 'Feature' })}</b>{detail}
              </span>
            )
          })}
        </div>
      ) : null}
      {result.schema.notes && <div className="ai-notes"><b>{t('ai.notes', { defaultValue: 'Notes' })}</b>{result.schema.notes}</div>}
      {result.usage && (
        <div className="ai-usage">
          {t('ai.tokensCompletion', { completion: result.usage.completionTokens, defaultValue: `Atbilde: ${result.usage.completionTokens} tokenu` })}
          {result.usage.promptTokens > 0 && ` · ${t('ai.tokensPrompt', { prompt: result.usage.promptTokens, defaultValue: `Pieprasījums: ${result.usage.promptTokens} tokenu` })}`}
          {result.elapsedMs !== undefined && ` · ${t('ai.elapsedSeconds', { seconds: Math.round(result.elapsedMs / 100) / 10, defaultValue: `${Math.round(result.elapsedMs / 100) / 10} s` })}`}
        </div>
      )}
      {(result.warnings.length > 0 || (result.skipped?.length ?? 0) > 0) && (
        <div className="ai-warnings">
          {result.warnings.map((warning) => (
            <div key={warning}><AlertTriangle size={12} />{t(warning, { defaultValue: warning })}</div>
          ))}
          {(result.skipped ?? []).map((feature, index) => (
            <div key={`${feature.op}-${feature.missing.join('-')}-${index}`}>
              <AlertTriangle size={12} />
              {t('ai.warnFeatureSkipped', {
                op: feature.op,
                fields: feature.missing.join(', '),
                defaultValue: `${feature.op}: ${feature.missing.join(', ')}`,
              })}
            </div>
          ))}
        </div>
      )}
      <details><summary>{t('ai.showJson')}</summary><pre>{JSON.stringify(result.schema, null, 2)}</pre></details>
      <button className="ai-apply" onClick={onApply}>{t('ai.apply')}</button>
    </div>
  )
}
