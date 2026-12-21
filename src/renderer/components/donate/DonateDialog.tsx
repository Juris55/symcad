import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Copy, HandHeart, X } from 'lucide-react'
import paypalQr from '../../../../assets/donate-paypal-qr.jpg'
import revolutQr from '../../../../assets/donate-revolut-qr.png'

/** Voluntary donations: static PayPal and Revolut QR codes for the developer. */
const DONATE_PAYPAL_EMAIL = 'symcad24@gmail.com'

interface DonateDialogProps {
  onClose: () => void
}

export default function DonateDialog({ onClose }: DonateDialogProps) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(DONATE_PAYPAL_EMAIL)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="settings-modal donate-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('ui.donate_title')}
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <span className="settings-icon"><HandHeart size={18} /></span>
            <div>
              <strong>{t('ui.donate_title')}</strong>
              <small>{t('ui.donate_subtitle')}</small>
            </div>
          </div>
          <button type="button" className="settings-close" onClick={onClose} aria-label={t('ui.shell_done')}><X size={16} /></button>
        </header>

        <div className="donate-body">
          <p className="donate-lead">{t('ui.donate_intro')}</p>
          <p className="donate-voluntary">{t('ui.donate_voluntary')}</p>
          <div className="donate-qr-grid">
            <div className="donate-qr-card">
              <strong>PayPal</strong>
              <div className="donate-qr">
                <img src={paypalQr} alt={t('ui.donate_qr_paypal_alt')} draggable={false} />
              </div>
            </div>
            <div className="donate-qr-card">
              <strong>Revolut</strong>
              <div className="donate-qr">
                <img src={revolutQr} alt={t('ui.donate_qr_revolut_alt')} draggable={false} />
              </div>
            </div>
          </div>
          <p className="su-help">{t('ui.donate_how')}</p>
          <div className="donate-email">
            <input
              readOnly
              aria-label={t('ui.donate_email_label')}
              value={DONATE_PAYPAL_EMAIL}
              onFocus={(event) => event.currentTarget.select()}
            />
            <button type="button" className="donate-copy" onClick={() => void copyEmail()}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? t('ui.donate_copied') : t('ui.donate_copy')}
            </button>
          </div>
          <p className="donate-small">{t('ui.donate_note')}</p>
          <p className="donate-thanks">{t('ui.donate_thanks')}</p>
        </div>

        <footer>
          <span>SymCad</span>
          <button type="button" onClick={onClose}>{t('ui.shell_done')}</button>
        </footer>
      </section>
    </div>
  )
}
