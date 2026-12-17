import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, X } from 'lucide-react'
import { useThreadStore } from '../../store/useThreadStore'
import { standardThreadChoices, threadPitchForDiameter } from '../../features/geometry/standards'
import type { ThreadRequest } from '../../features/thread/types'

export type { ThreadBore, ThreadRequest } from '../../features/thread/types'

interface ThreadDialogProps {
  onClose: () => void
  onApply: (request: ThreadRequest) => void
}

const round1 = (value: number) => Math.round(value * 10) / 10
const STANDARD_CHOICES = standardThreadChoices()

/**
 * Thread round surfaces of a finished part.
 *
 * Inner bores get an internal thread and outer cylinders get an external one;
 * every surface is detected from the mesh, so a ring extruded from two sketch
 * circles can carry both threads at once. The pitch comes from a standard ISO
 * metric thread or from the user's own value.
 */
export function ThreadDialog({ onClose, onApply }: ThreadDialogProps) {
  const { t } = useTranslation()
  const bores = useThreadStore((state) => state.bores)
  const skipped = useThreadStore((state) => state.skipped)
  const hovered = useThreadStore((state) => state.hovered)
  const toggle = useThreadStore((state) => state.toggle)
  const selectAll = useThreadStore((state) => state.selectAll)
  const clearAll = useThreadStore((state) => state.clearAll)
  const setHovered = useThreadStore((state) => state.setHovered)
  const standard = useThreadStore((state) => state.standard)
  const pitchText = useThreadStore((state) => state.pitch)
  const setStandard = useThreadStore((state) => state.setStandard)
  const setPitch = useThreadStore((state) => state.setPitch)
  const [style, setStyle] = useState<'simple' | 'counterbore' | 'countersink'>('simple')
  const largest = bores.reduce((max, bore) => Math.max(max, bore.radius * 2), 8)
  const [headDiameter, setHeadDiameter] = useState(String(Math.max(6, round1(largest * 1.8))))
  const [headDepth, setHeadDepth] = useState('1.5')
  const picked = bores.filter((bore) => !skipped.includes(bore.id))
  const hadThread = bores.some((bore) => bore.threaded)
  const canApply = picked.length > 0 || hadThread
  const chosenStandard = STANDARD_CHOICES.find((choice) => choice.key === standard)
  const customPitch = Number(pitchText)
  const hasCustomPitch = standard === 'custom' && customPitch > 0.05
  const pitchFor = (bore: { radius: number }): number => {
    if (hasCustomPitch) return customPitch
    if (chosenStandard) return chosenStandard.pitch
    return threadPitchForDiameter(bore.radius * 2)
  }

  const chooseStandard = (value: string) => {
    setStandard(value)
    if (value === 'auto') { setPitch(''); return }
    if (value === 'custom') return
    const choice = STANDARD_CHOICES.find((entry) => entry.key === value)
    if (choice) setPitch(String(choice.pitch))
  }

  const apply = () => {
    if (!canApply) return
    const pitch = standard === 'auto' ? 0 : (Number(pitchText) > 0.05 ? Number(pitchText) : 0)
    onApply({
      holes: picked,
      style,
      headDiameter: Math.max(0.5, Number(headDiameter) || largest * 1.8),
      headDepth: Math.max(0.05, Number(headDepth) || 1.5),
      pitch,
      standard,
    })
  }

  return (
    <div className="solid-feature-layer" data-thread-rings={bores.length} data-thread-marked={picked.length} data-thread-standard={standard} data-thread-pitch={standard === 'auto' ? '' : pitchText}>
      <section
        className="settings-modal solid-feature-modal solid-feature-dock"
        role="dialog"
        aria-modal="false"
        aria-label={t('app.thread', { defaultValue: 'Thread' })}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="settings-head">
          <div className="settings-title">
            <span className="settings-icon"><Check size={18} /></span>
            <div>
              <strong>{t('ui.solid_thread_existing', { defaultValue: 'Thread round surfaces' })}</strong>
              <small>{t('ui.solid_thread_existing_hint', { defaultValue: 'Pick the inner bores and outer cylinders that get a thread; each surface keeps its own diameter.' })}</small>
            </div>
          </div>
          <button type="button" className="settings-close" onClick={onClose} aria-label={t('ui.pb_cancel')}><X size={16} /></button>
        </header>

        <div className="solid-feature-body">
          <p className="solid-hole-hint">{t('ui.solid_thread_pick_hint', { defaultValue: 'Click a yellow circle in the 3D view or a row below: yellow means the surface gets a thread, dim means it stays plain. Click again to switch it back.' })}</p>
          <div className="solid-feature-edges-head">
            <span>{t('ui.solid_bores_found', { defaultValue: 'Round surfaces in this part' })}</span>
            <small>{picked.length} / {bores.length}</small>
          </div>
          <div className="solid-hole-list" data-thread-rows={bores.length}>
            {bores.map((bore, index) => {
              const on = !skipped.includes(bore.id)
              const kind = bore.kind ?? 'internal'
              const pitch = pitchFor(bore)
              return (
                <div
                  className={`solid-hole-row${on ? ' on' : ''}${hovered === bore.id ? ' hot' : ''}`}
                  key={bore.id}
                  data-thread-row={bore.id}
                  data-thread-kind={kind}
                  onMouseEnter={() => setHovered(bore.id)}
                  onMouseLeave={() => setHovered(null)}
                >
                  <button
                    type="button"
                    className="solid-hole-main"
                    onClick={() => toggle(bore.id)}
                    aria-pressed={on}
                    title={t('ui.solid_thread_toggle_hole', { defaultValue: 'Thread this surface on or off' })}
                  >
                    <span className={`solid-thread-dot${on ? ' on' : ''}`} aria-hidden="true" />
                    <strong>
                      Ø{round1(bore.radius * 2)} · {t(kind === 'external' ? 'ui.solid_thread_external' : 'ui.solid_thread_internal', { defaultValue: kind === 'external' ? 'External' : 'Internal' })}
                      {on ? ` · ${t('ui.solid_hole_thread_short', { defaultValue: 'Thread' })}` : ''}
                    </strong>
                    <small>
                      {index + 1}. @ ({round1(bore.x)}, {round1(bore.z)})
                      {pitch > 0 ? ` · ${t('ui.solid_thread_pitch_value', { pitch: round1(pitch * 100) / 100, defaultValue: 'Pitch {{pitch}} mm' })}` : ''}
                      {bore.threaded ? ` · ${t('ui.solid_thread_saved', { defaultValue: 'already threaded' })}` : ''}
                    </small>
                  </button>
                  <button
                    type="button"
                    className={`solid-side-toggle ${on ? 'inner' : 'outer'}`}
                    aria-pressed={on}
                    title={t('ui.solid_thread_toggle_hole', { defaultValue: 'Thread this surface on or off' })}
                    onClick={() => toggle(bore.id)}
                  >
                    {on ? t('ui.solid_thread_on', { defaultValue: 'Thread' }) : t('ui.solid_thread_off', { defaultValue: 'Plain' })}
                  </button>
                </div>
              )
            })}
            {!bores.length && <small className="solid-feature-edge-empty">{t('ui.solid_edges_empty')}</small>}
          </div>
          <div className="solid-feature-choice">
            <button type="button" className="sf-btn" onClick={selectAll}>{t('ui.solid_thread_select_all', { defaultValue: 'Mark all' })}</button>
            <button type="button" className="sf-btn" onClick={clearAll}>{t('ui.solid_thread_clear_all', { defaultValue: 'Clear all marks' })}</button>
          </div>

          <label className="solid-feature-field solid-thread-standard">
            <span>{t('ui.solid_thread_standard', { defaultValue: 'Standard thread' })}</span>
            <select value={standard} onChange={(event) => chooseStandard(event.currentTarget.value)}>
              <option value="auto">{t('ui.solid_thread_standard_auto', { defaultValue: 'Automatic (ISO coarse by diameter)' })}</option>
              <option value="custom">{t('ui.solid_thread_standard_custom', { defaultValue: 'Own pitch' })}</option>
              {STANDARD_CHOICES.map((choice) => (
                <option key={choice.key} value={choice.key}>
                  {`${choice.size} × ${choice.pitch} ${choice.coarse ? t('ui.pb_coarse') : t('ui.pb_fine')}`}
                </option>
              ))}
            </select>
          </label>

          <div className="solid-ring-grid">
            <label>{t('ui.solid_thread_pitch', { defaultValue: 'Pitch (mm, empty = automatic)' })}
              <input
                type="number"
                min={0}
                step={0.05}
                value={standard === 'auto' ? '' : pitchText}
                placeholder={t('ui.solid_thread_standard_auto_short', { defaultValue: 'auto' })}
                onChange={(event) => { setStandard('custom'); setPitch(event.currentTarget.value) }}
              />
            </label>
            {style !== 'simple' && (
              <>
                <label>{t('ui.solid_head_diameter', { defaultValue: 'Head diameter' })}
                  <input type="number" min={0.5} step={0.5} value={headDiameter} onChange={(event) => setHeadDiameter(event.currentTarget.value)} />
                </label>
                <label>{t('ui.solid_head_depth', { defaultValue: 'Head depth' })}
                  <input type="number" min={0.05} step={0.1} value={headDepth} onChange={(event) => setHeadDepth(event.currentTarget.value)} />
                </label>
              </>
            )}
          </div>

          <div className="solid-feature-choice">
            <span>{t('ui.solid_thread_style', { defaultValue: 'Thread style' })}</span>
            <div className="solid-feature-segment">
              {(['simple', 'counterbore', 'countersink'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  className={style === value ? 'on' : ''}
                  onClick={() => setStyle(value)}
                >
                  {t(`ui.solid_hole_${value}`, { defaultValue: value })}
                </button>
              ))}
            </div>
          </div>
        </div>

        <footer className="solid-feature-foot">
          <button type="button" className="sf-btn" onClick={onClose}>{t('ui.pb_cancel')}</button>
          <button type="button" className="sf-btn accent" onClick={apply} disabled={!canApply}>
            <Check size={14} />{t('ui.solid_apply', { defaultValue: 'Apply' })}
          </button>
        </footer>
      </section>
    </div>
  )
}
