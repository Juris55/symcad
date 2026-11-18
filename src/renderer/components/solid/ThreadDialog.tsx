import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, X } from 'lucide-react'
import { useThreadStore } from '../../store/useThreadStore'
import type { ThreadRequest } from '../../features/thread/types'

export type { ThreadBore, ThreadRequest } from '../../features/thread/types'

interface ThreadDialogProps {
  onClose: () => void
  onApply: (request: ThreadRequest) => void
}

const round1 = (value: number) => Math.round(value * 10) / 10

/**
 * Thread a finished part: the command finds the round bores already in the
 * solid and cuts a real thread into the marked ones, with the three styles a
 * tapped hole can have (plain, counterbore, countersink for a screw head).
 *
 * The marks live in `useThreadStore`, so the same yellow circles are clickable
 * in the 3D view and in this list. A second click removes the thread, and the
 * Apply button stays available when the goal is to unthread every hole.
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
  const [style, setStyle] = useState<'simple' | 'counterbore' | 'countersink'>('simple')
  const [pitch, setPitch] = useState('')
  const [through, setThrough] = useState(true)
  const [depth, setDepth] = useState('10')
  const largest = bores.reduce((max, bore) => Math.max(max, bore.radius * 2), 8)
  const [headDiameter, setHeadDiameter] = useState(String(Math.max(6, round1(largest * 1.8))))
  const [headDepth, setHeadDepth] = useState('1.5')
  const picked = bores.filter((bore) => !skipped.includes(bore.id))
  const hadThread = bores.some((bore) => bore.threaded)
  const canApply = picked.length > 0 || hadThread

  const apply = () => {
    if (!canApply) return
    onApply({
      holes: picked,
      style,
      headDiameter: Math.max(0.5, Number(headDiameter) || largest * 1.8),
      headDepth: Math.max(0.05, Number(headDepth) || 1.5),
      pitch: Number(pitch) > 0.05 ? Number(pitch) : 0,
      through,
      depth: Math.max(0.1, Number(depth) || 10),
    })
  }

  return (
    <div className="solid-feature-layer" data-thread-rings={bores.length} data-thread-marked={picked.length}>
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
              <strong>{t('ui.solid_thread_existing', { defaultValue: 'Thread existing holes' })}</strong>
              <small>{t('ui.solid_thread_existing_hint', { defaultValue: 'Pick the holes that get a thread; each hole keeps its own diameter.' })}</small>
            </div>
          </div>
          <button type="button" className="settings-close" onClick={onClose} aria-label={t('ui.pb_cancel')}><X size={16} /></button>
        </header>

        <div className="solid-feature-body">
          <p className="solid-hole-hint">{t('ui.solid_thread_pick_hint', { defaultValue: 'Click a yellow circle in the 3D view or a row below: yellow means the hole gets an internal thread, dim means it stays plain. Click again to switch it back.' })}</p>
          <div className="solid-feature-edges-head">
            <span>{t('ui.solid_bores_found', { defaultValue: 'Holes in this part' })}</span>
            <small>{picked.length} / {bores.length}</small>
          </div>
          <div className="solid-hole-list" data-thread-rows={bores.length}>
            {bores.map((bore, index) => {
              const on = !skipped.includes(bore.id)
              return (
                <div
                  className={`solid-hole-row${on ? ' on' : ''}${hovered === bore.id ? ' hot' : ''}`}
                  key={bore.id}
                  data-thread-row={bore.id}
                  onMouseEnter={() => setHovered(bore.id)}
                  onMouseLeave={() => setHovered(null)}
                >
                  <button
                    type="button"
                    className="solid-hole-main"
                    onClick={() => toggle(bore.id)}
                    aria-pressed={on}
                    title={t('ui.solid_thread_toggle_hole', { defaultValue: 'Thread this hole on or off' })}
                  >
                    <span className={`solid-thread-dot${on ? ' on' : ''}`} aria-hidden="true" />
                    <strong>Ø{round1(bore.radius * 2)}{on ? ` · ${t('ui.solid_hole_thread_short', { defaultValue: 'Thread' })}` : ''}</strong>
                    <small>{index + 1}. @ ({round1(bore.x)}, {round1(bore.z)}){bore.threaded ? ` · ${t('ui.solid_thread_saved', { defaultValue: 'already threaded' })}` : ''}</small>
                  </button>
                  <button
                    type="button"
                    className={`solid-side-toggle ${on ? 'inner' : 'outer'}`}
                    aria-pressed={on}
                    title={t('ui.solid_thread_toggle_hole', { defaultValue: 'Thread this hole on or off' })}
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

          {style !== 'simple' && (
            <div className="solid-ring-grid">
              <label>{t('ui.solid_head_diameter', { defaultValue: 'Head diameter' })}
                <input type="number" min={0.5} step={0.5} value={headDiameter} onChange={(event) => setHeadDiameter(event.currentTarget.value)} />
              </label>
              <label>{t('ui.solid_head_depth', { defaultValue: 'Head depth' })}
                <input type="number" min={0.05} step={0.1} value={headDepth} onChange={(event) => setHeadDepth(event.currentTarget.value)} />
              </label>
            </div>
          )}

          <div className="solid-ring-grid">
            <label>{t('ui.solid_thread_pitch', { defaultValue: 'Pitch (mm, empty = automatic)' })}
              <input type="number" min={0} step={0.05} value={pitch} placeholder="auto" onChange={(event) => setPitch(event.currentTarget.value)} />
            </label>
            {!through && (
              <label>{t('ui.solid_depth', { defaultValue: 'Depth' })}
                <input type="number" min={0.1} step={0.5} value={depth} onChange={(event) => setDepth(event.currentTarget.value)} />
              </label>
            )}
          </div>

          <label className="solid-feature-check">
            <input type="checkbox" checked={through} onChange={(event) => setThrough(event.currentTarget.checked)} />
            {t('ui.solid_through', { defaultValue: 'Through all' })}
          </label>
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
