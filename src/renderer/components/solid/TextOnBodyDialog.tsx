import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Type, X } from 'lucide-react'
import type { TextMode, TextOnBodyOptions, TextPlacement } from '../../features/solid/textOnBody'

/** The dialog works in millimetres; the caller supplies the geometry unit. */
type TextInput = Omit<TextOnBodyOptions, 'unit'>

/**
 * Ask for the words, where they sit on the face and how deep they go, then
 * emboss or engrave them on the selected body. The numbers are millimetres, as
 * everywhere else in the solid tools.
 */
export default function TextOnBodyDialog({ onApply, onClose }: {
  onApply: (options: TextInput) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [text, setText] = useState('SymCad')
  const [height, setHeight] = useState(10)
  const [depth, setDepth] = useState(1)
  const [mode, setMode] = useState<TextMode>('emboss')
  const [placement, setPlacement] = useState<TextPlacement>('top')
  const [offsetX, setOffsetX] = useState(0)
  const [offsetZ, setOffsetZ] = useState(0)
  const [rotation, setRotation] = useState(0)

  const ready = text.trim().length > 0
  const apply = () => {
    if (!ready) return
    onApply({
      text,
      heightMm: height,
      depthMm: depth,
      mode,
      placement,
      offsetXMm: offsetX,
      offsetZMm: offsetZ,
      rotationDeg: rotation,
    })
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="settings-modal text-on-body-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('ui.textonbody_title')}
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <span className="settings-icon"><Type size={18} /></span>
            <div>
              <strong>{t('ui.textonbody_title')}</strong>
              <small>{t('ui.textonbody_note')}</small>
            </div>
          </div>
          <button type="button" aria-label={t('ui.textonbody_cancel')} onClick={onClose}><X size={18} /></button>
        </header>
        <div className="text-on-body-body">
          <label className="solid-feature-field text-on-body-text-field">
            <span>{t('ui.textonbody_text')}</span>
            <textarea
              data-textonbody-text
              autoFocus
              rows={3}
              maxLength={200}
              value={text}
              onChange={(event) => setText(event.currentTarget.value)}
              onKeyDown={(event) => {
                // Enter starts a new line; Ctrl+Enter applies the text.
                if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                  event.preventDefault()
                  apply()
                }
              }}
            />
            <small>{t('ui.textonbody_multiline')}</small>
          </label>
          <div className="text-on-body-sizes">
            <label className="solid-feature-field">
              <span>{t('ui.textonbody_height')}</span>
              <input
                type="number"
                data-textonbody-height
                min={1}
                step={1}
                value={height}
                onChange={(event) => setHeight(Math.max(1, Number(event.currentTarget.value) || 1))}
              />
              <small>mm</small>
            </label>
            <label className="solid-feature-field">
              <span>{t('ui.textonbody_depth')}</span>
              <input
                type="number"
                data-textonbody-depth
                min={0.2}
                step={0.2}
                value={depth}
                onChange={(event) => setDepth(Math.max(0.2, Number(event.currentTarget.value) || 0.2))}
              />
              <small>mm</small>
            </label>
          </div>
          <div className="solid-feature-choice">
            <span>{t('ui.textonbody_mode')}</span>
            <div className="solid-feature-segment">
              {(['emboss', 'engrave'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  data-textonbody-mode={value}
                  className={mode === value ? 'on' : ''}
                  onClick={() => setMode(value)}
                >
                  {t(`ui.textonbody_${value}`)}
                </button>
              ))}
            </div>
          </div>
          <div className="solid-feature-choice">
            <span>{t('ui.textonbody_face')}</span>
            <div className="solid-feature-segment">
              {(['top', 'front', 'right'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  data-textonbody-face={value}
                  className={placement === value ? 'on' : ''}
                  onClick={() => setPlacement(value)}
                >
                  {t(`ui.textonbody_${value}`)}
                </button>
              ))}
            </div>
          </div>
          <div className="text-on-body-sizes text-on-body-place">
            <label className="solid-feature-field">
              <span>{t('ui.textonbody_offset_x')}</span>
              <input
                type="number"
                data-textonbody-offset-x
                step={1}
                value={offsetX}
                onChange={(event) => setOffsetX(Number(event.currentTarget.value) || 0)}
              />
              <small>mm</small>
            </label>
            <label className="solid-feature-field">
              <span>{t('ui.textonbody_offset_z')}</span>
              <input
                type="number"
                data-textonbody-offset-z
                step={1}
                value={offsetZ}
                onChange={(event) => setOffsetZ(Number(event.currentTarget.value) || 0)}
              />
              <small>mm</small>
            </label>
            <label className="solid-feature-field">
              <span>{t('ui.textonbody_rotation')}</span>
              <input
                type="number"
                data-textonbody-rotation
                step={5}
                value={rotation}
                onChange={(event) => setRotation(Number(event.currentTarget.value) || 0)}
              />
              <small>°</small>
            </label>
          </div>
          <small className="text-on-body-hint">{t('ui.textonbody_offset_note')}</small>
        </div>
        <footer>
          <span>SymCad</span>
          <button type="button" onClick={onClose}>{t('ui.textonbody_cancel')}</button>
          <button type="button" className="primary" data-textonbody-apply disabled={!ready} onClick={apply}>{t('ui.textonbody_apply')}</button>
        </footer>
      </section>
    </div>
  )
}
