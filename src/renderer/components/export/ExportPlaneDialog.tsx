import { useTranslation } from 'react-i18next'
import { Box, Layers, X } from 'lucide-react'
import type { PrintPlane, StlUnit } from '../../features/mesh/meshIo'

const planes: { id: PrintPlane; labelKey: string; hintKey: string; Icon: typeof Box }[] = [
  { id: 'xz', labelKey: 'ui.plane_xz', hintKey: 'ui.plane_xz_hint', Icon: Layers },
  { id: 'xy', labelKey: 'ui.plane_xy', hintKey: 'ui.plane_xy_hint', Icon: Box },
  { id: 'yz', labelKey: 'ui.plane_yz', hintKey: 'ui.plane_yz_hint', Icon: Box },
]

/**
 * Asks which side of the part rests on the printer bed before an STL export.
 * The part always stands on the bed; the plane only changes which face is down.
 */
export default function ExportPlaneDialog({ plane, onPick, unit, onPickUnit, onExport, onClose }: {
  plane: PrintPlane
  onPick: (plane: PrintPlane) => void
  unit: StlUnit
  onPickUnit: (unit: StlUnit) => void
  onExport: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="settings-modal export-plane-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('ui.export_plane_title')}
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <span className="settings-icon"><Box size={18} /></span>
            <div>
              <strong>{t('ui.export_plane_title')}</strong>
              <small>{t('ui.export_plane_note')}</small>
            </div>
          </div>
          <button type="button" aria-label={t('ui.shell_done')} onClick={onClose}><X size={18} /></button>
        </header>
        <div className="export-plane-body">
          {planes.map(({ id, labelKey, hintKey, Icon }) => (
            <button
              key={id}
              type="button"
              data-export-plane={id}
              className={`export-plane-card${plane === id ? ' on' : ''}`}
              aria-pressed={plane === id}
              onClick={() => onPick(id)}
            >
              <Icon size={16} />
              <strong>{t(labelKey)}</strong>
              <small>{t(hintKey)}</small>
            </button>
          ))}
        </div>
        <div className="export-plane-units" data-export-units style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px 10px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12 }}>{t('ui.export_plane_unit')}</span>
          {(['mm', 'cm', 'm', 'in'] as StlUnit[]).map((value) => (
            <button
              key={value}
              type="button"
              data-export-unit={value}
              className={unit === value ? 'on' : ''}
              aria-pressed={unit === value}
              onClick={() => onPickUnit(value)}
            >
              {t(`ui.export_plane_unit_${value}`)}
            </button>
          ))}
        </div>
        <footer>
          <span>SymCad</span>
          <button type="button" onClick={onClose}>{t('ui.export_plane_cancel')}</button>
          <button type="button" className="primary" data-export-plane-go onClick={onExport}>{t('ui.export_plane_do')}</button>
        </footer>
      </section>
    </div>
  )
}
