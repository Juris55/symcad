import { useTranslation } from 'react-i18next'
import { Scissors, X } from 'lucide-react'
import { useSplitStore } from '../../store/useSplitStore'
import type { SplitAxis } from '../../features/mesh/boolean'

/**
 * Ask where to cut an imported mesh. The plane is visible in the viewport and
 * can be dragged there; the slider here moves the same plane. The offset moves
 * each half away from the cut plane in any direction, so the split is visible.
 */
export default function SplitMeshDialog({ onApply, onClose }: {
  onApply: (axis: SplitAxis, ratio: number) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const axis = useSplitStore((state) => state.axis)
  const ratio = useSplitStore((state) => state.ratio)
  const offset = useSplitStore((state) => state.offset)
  const setAxis = useSplitStore((state) => state.setAxis)
  const setRatio = useSplitStore((state) => state.setRatio)
  const setOffset = useSplitStore((state) => state.setOffset)
  const position = Math.round(ratio * 100)

  return (
    <div className="modal-backdrop split-mesh-layer">
      <section
        className="settings-modal text-on-body-modal split-mesh-modal"
        role="dialog"
        aria-label={t('ui.split_title', { defaultValue: 'Split body' })}
      >
        <header>
          <div>
            <span className="settings-icon"><Scissors size={18} /></span>
            <div>
              <strong>{t('ui.split_title', { defaultValue: 'Split body' })}</strong>
              <small>{t('ui.split_note', { defaultValue: 'The model is one connected body. Choose an axis and where to cut it.' })}</small>
            </div>
          </div>
          <button type="button" aria-label={t('ui.split_cancel', { defaultValue: 'Cancel' })} onClick={onClose}><X size={18} /></button>
        </header>
        <div className="text-on-body-body">
          <div className="solid-feature-choice">
            <span>{t('ui.split_axis', { defaultValue: 'Axis' })}</span>
            <div className="solid-feature-segment">
              {(['x', 'y', 'z'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  data-split-axis={value}
                  className={axis === value ? 'on' : ''}
                  onClick={() => setAxis(value)}
                >
                  {value.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <label className="solid-feature-field">
            <span>{t('ui.split_position', { defaultValue: 'Cut position' })}</span>
            <input
              type="range"
              data-split-position
              min={2}
              max={98}
              step={1}
              value={position}
              onChange={(event) => setRatio(Number(event.currentTarget.value) / 100)}
            />
            <small>{position}%</small>
          </label>
          <div className="split-offset-block">
            <span>{t('ui.split_offset', { defaultValue: 'Offset from centre' })}</span>
            <div className="split-offset-grid">
              {(['x', 'y', 'z'] as const).map((value, index) => (
                <label key={value} className="solid-feature-field">
                  <span>{value.toUpperCase()}</span>
                  <input
                    type="number"
                    data-split-offset={value}
                    step={1}
                    value={offset[index]}
                    onChange={(event) => setOffset(value, Number(event.currentTarget.value))}
                  />
                  <small>mm</small>
                </label>
              ))}
            </div>
            <small className="text-on-body-hint">
              {t('ui.split_offset_hint', { defaultValue: 'Each half moves this distance from the cut plane. X, Y and Z give any direction.' })}
            </small>
          </div>
          <small className="text-on-body-hint" data-split-drag-note>
            {t('ui.split_drag_note', { defaultValue: 'Drag the plane in the 3D view to move it.' })}
          </small>
          <div className="split-preview-key" data-split-preview-key>
            <span><i className="split-dot split-dot-a" />A</span>
            <span><i className="split-dot split-dot-b" />B</span>
            <small>{t('ui.split_preview_note')}</small>
          </div>
        </div>
        <footer>
          <span>SymCad</span>
          <button type="button" onClick={onClose}>{t('ui.split_cancel', { defaultValue: 'Cancel' })}</button>
          <button type="button" className="primary" data-split-apply onClick={() => onApply(axis, ratio)}>
            {t('ui.split_apply', { defaultValue: 'Cut' })}
          </button>
        </footer>
      </section>
    </div>
  )
}
