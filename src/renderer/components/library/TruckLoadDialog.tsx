import { useTranslation } from 'react-i18next'
import { Download, RefreshCw, X } from 'lucide-react'

interface TruckLoadDialogProps {
  /** Number of parts that are already loaded. */
  loaded: number
  total: number
  /** Download or parse error; null while the load is running. */
  error: string | null
  onRetry: () => void
  onClose: () => void
}

/**
 * Progress window for the downloadable tutorial model. It shows the part
 * counter and a progress bar while loading, and turns into an error state with
 * a "Try again" button when a part cannot be downloaded.
 */
export default function TruckLoadDialog({ loaded, total, error, onRetry, onClose }: TruckLoadDialogProps) {
  const { t } = useTranslation()
  const busy = error === null
  const current = Math.min(loaded + 1, total)
  const done = busy ? current : loaded
  const percent = total > 0 ? Math.round((Math.min(done, total) / total) * 100) : 0
  const loadingLabel = `${t('ui.ft_loading')} ${current}/${total}`
  return (
    <div className="truck-load-backdrop" data-truck-load>
      <section
        className="truck-load-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t('ui.ft_preset_truck')}
      >
        <header>
          <span className="settings-icon">{busy ? <Download size={18} /> : <X size={18} />}</span>
          <div>
            <strong>{t('ui.ft_preset_truck')}</strong>
            <small>{busy ? loadingLabel : t('ui.toast_import_failed')}</small>
          </div>
          {!busy && (
            <button type="button" aria-label={t('ui.asm_tools_close')} onClick={onClose}>
              <X size={18} />
            </button>
          )}
        </header>
        <div className="truck-load-body">
          {!busy && (
            <p className="truck-load-error" role="alert" data-truck-error>{error}</p>
          )}
          <div className="truck-load-track" aria-hidden="true">
            <div className="truck-load-fill" style={{ width: `${percent}%` }} />
          </div>
          <div className="truck-load-meta">
            <span>{busy ? loadingLabel : `${loaded}/${total}`}</span>
            <span data-truck-progress={percent}>{percent}%</span>
          </div>
          {!busy && (
            <div className="truck-load-actions">
              <button type="button" className="truck-load-primary" data-truck-retry onClick={onRetry}>
                <RefreshCw size={14} />
                {t('ui.viewport_retry')}
              </button>
              <button type="button" data-truck-close onClick={onClose}>
                {t('ui.asm_tools_close')}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
