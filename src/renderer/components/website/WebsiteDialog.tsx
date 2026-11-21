import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Copy, Download, ExternalLink, QrCode, X } from 'lucide-react'
import { SITE_URL, drawSiteQr } from '../../features/website/siteQr'

interface WebsiteDialogProps {
  onClose: () => void
  onNotify: (message: string) => void
}

/**
 * "SymCad website": one button that shows the site's QR code. The code can be
 * copied as an image, saved as a PNG, and the link can be copied or opened.
 */
export default function WebsiteDialog({ onClose, onNotify }: WebsiteDialogProps) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  /** Which action just succeeded, so the pressed button shows a check mark. */
  const [done, setDone] = useState<'' | 'image' | 'link'>('')

  useEffect(() => {
    if (canvasRef.current) drawSiteQr(canvasRef.current, 640)
  }, [])

  const flash = (kind: 'image' | 'link') => {
    setDone(kind)
    window.setTimeout(() => setDone(''), 2000)
  }

  const canvasBlob = () => new Promise<Blob | null>((resolve) => {
    const canvas = canvasRef.current
    if (!canvas) { resolve(null); return }
    canvas.toBlob((blob) => resolve(blob), 'image/png')
  })

  const copyImage = async () => {
    try {
      const blob = await canvasBlob()
      if (!blob) throw new Error('no-image')
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      flash('image')
      onNotify(t('ui.site_image_copied'))
    } catch {
      onNotify(t('ui.site_copy_failed'))
    }
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(SITE_URL)
      flash('link')
      onNotify(t('ui.site_link_copied'))
    } catch {
      onNotify(t('ui.site_copy_failed'))
    }
  }

  const download = async () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const data = canvas.toDataURL('image/png').split(',')[1] ?? ''
    const result = await window.symcad.saveScreenshot({ data, suggestedName: 'symcad-website-qr.png' })
    if (result.canceled) return
    onNotify(result.message || t('ui.site_downloaded'))
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="settings-modal website-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('ui.site_title')}
        data-website-dialog
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <span className="settings-icon"><QrCode size={18} /></span>
            <div>
              <strong>{t('ui.site_title')}</strong>
              <small>{t('ui.site_subtitle')}</small>
            </div>
          </div>
          <button type="button" className="settings-close" onClick={onClose} aria-label={t('ui.site_close')}><X size={16} /></button>
        </header>

        <div className="website-body">
          <div className="website-qr" data-website-qr>
            <canvas ref={canvasRef} aria-label={SITE_URL} />
          </div>
          <p className="su-help">{t('ui.site_scan_hint')}</p>

          <label className="website-link">
            <span>{t('ui.site_link_label')}</span>
            <input readOnly value={SITE_URL} data-website-url onFocus={(event) => event.currentTarget.select()} />
          </label>

          <div className="website-actions">
            <button type="button" className="accent-button" data-website-copy-image onClick={() => void copyImage()}>
              {done === 'image' ? <Check size={14} /> : <Copy size={14} />}
              {t('ui.site_copy_image')}
            </button>
            <button type="button" className="report-secondary" data-website-download onClick={() => void download()}>
              <Download size={14} />{t('ui.site_download')}
            </button>
            <button type="button" className="report-secondary" data-website-copy-link onClick={() => void copyLink()}>
              {done === 'link' ? <Check size={14} /> : <Copy size={14} />}
              {t('ui.site_copy_link')}
            </button>
            <button type="button" className="report-secondary" data-website-open onClick={() => void window.symcad.openExternalUrl(SITE_URL)}>
              <ExternalLink size={14} />{t('ui.site_open')}
            </button>
          </div>
        </div>

        <footer className="report-foot">
          <button type="button" className="report-secondary" onClick={onClose}>{t('ui.site_close')}</button>
        </footer>
      </section>
    </div>
  )
}
