import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, Loader2, RefreshCw, X } from 'lucide-react'
import type { UpdateEvent } from '../../../shared/update'
import { updateErrorText } from '../../i18n/updateErrors'

/**
 * Background update notice. The main process checks the public download
 * release on start, every 15 minutes and when the window regains focus, then
 * downloads the file for this machine and reports progress here. A ready
 * update is applied when the user restarts or closes SymCad.
 */
export function UpdateBanner() {
  const { t } = useTranslation()
  const [event, setEvent] = useState<UpdateEvent | null>(null)
  const [hidden, setHidden] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    void window.symcad.getUpdateState()
      .then((state) => { if (active) setEvent(state) })
      .catch(() => undefined)
    const unsubscribe = window.symcad.onUpdateEvent((next) => {
      setEvent(next)
      setHidden(false)
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  if (!event || hidden) return null
  if (event.kind === 'current' || event.kind === 'checking') return null

  const download = async () => {
    setBusy(true)
    try { await window.symcad.downloadUpdate() } finally { setBusy(false) }
  }
  const install = async () => {
    setBusy(true)
    const result = await window.symcad.installUpdate()
    // A refused install (missing file, unsupported package) keeps the notice.
    if (!result.ok) setBusy(false)
  }
  const later = async () => {
    setHidden(true)
    if (event.kind === 'available') await window.symcad.skipUpdate(event.version)
  }
  const openPage = () => {
    const url = event.kind === 'available' || event.kind === 'error' ? event.url : undefined
    if (url) void window.symcad.openExternalUrl(url)
  }

  return (
    <aside className={`update-banner update-${event.kind}`} data-update-banner={event.kind}>
      <span className="update-banner-icon">
        {event.kind === 'downloading' ? <Loader2 size={16} className="update-spin" /> : event.kind === 'ready' ? <Download size={16} /> : <RefreshCw size={16} />}
      </span>
      <div className="update-banner-text">
        {event.kind === 'available' && (
          <>
            <strong>{t('ui.upd_banner_available', { version: event.version })}</strong>
            <small>{t('ui.upd_banner_available_hint')}</small>
          </>
        )}
        {event.kind === 'downloading' && (
          <>
            <strong>{t('ui.upd_banner_downloading', { version: event.version, percent: event.percent })}</strong>
            <span className="update-progress"><i style={{ width: `${event.percent}%` }} /></span>
          </>
        )}
        {event.kind === 'ready' && (
          <>
            <strong>{t('ui.upd_banner_ready', { version: event.version })}</strong>
            <small>{t('ui.upd_banner_ready_hint')}</small>
          </>
        )}
        {event.kind === 'error' && (
          <>
            <strong>{t('ui.upd_banner_failed')}</strong>
            <small>{updateErrorText(t, event.error)}</small>
          </>
        )}
      </div>
      <div className="update-banner-actions">
        {event.kind === 'available' && (
          <button type="button" className="update-primary" disabled={busy} onClick={() => void download()}>
            <Download size={13} />{t('ui.upd_banner_download')}
          </button>
        )}
        {event.kind === 'ready' && (
          <button type="button" className="update-primary" disabled={busy} onClick={() => void install()}>
            <RefreshCw size={13} />{t('ui.upd_banner_install')}
          </button>
        )}
        {(event.kind === 'available' || event.kind === 'error') && event.url && (
          <button type="button" className="update-secondary" onClick={openPage}>{t('ui.upd_banner_open')}</button>
        )}
        <button type="button" className="update-later" onClick={() => void later()} aria-label={t('ui.upd_banner_later')}>
          <X size={14} />
        </button>
      </div>
    </aside>
  )
}

export default UpdateBanner
