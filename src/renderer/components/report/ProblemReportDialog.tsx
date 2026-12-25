import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bug, CheckCircle2, FolderOpen, Loader2, Mail, MessageCircle, Send, X } from 'lucide-react'
import { reportGroupUrl, SUPPORT_WHATSAPP_URL, type ProblemReportAttachments, type ProblemReportResult } from '../../../shared/problemReport'
import { useAppStore } from '../../store/useAppStore'
import { isWebBuild } from '../../utils/platform'

interface ProblemReportDialogProps {
  documentName: string
  /** Serialised project snapshot taken when the dialog opened. */
  projectContents: string | null
  /** Last error message kept by the app, empty when nothing failed. */
  lastFailure: string
  appVersion: string
  onClose: () => void
  onNotify: (message: string) => void
}

/**
 * "Report a problem": the user describes what happened, ticks what to attach
 * and either collects the bundle or sends it. The destination address is never
 * part of the renderer, so it cannot leak into the interface.
 */
export function ProblemReportDialog({ documentName, projectContents, lastFailure, appVersion, onClose, onNotify }: ProblemReportDialogProps) {
  const { t, i18n } = useTranslation()
  const web = isWebBuild()
  const [happened, setHappened] = useState('')
  const [expected, setExpected] = useState('')
  const [steps, setSteps] = useState('')
  const [contact, setContact] = useState('')
  const [attachments, setAttachments] = useState<ProblemReportAttachments>({
    screenshots: true,
    lastFailure: Boolean(lastFailure),
    project: Boolean(projectContents),
    machine: true,
  })
  const [status, setStatus] = useState<'idle' | 'collecting' | 'sending' | 'whatsapp'>('idle')
  const [result, setResult] = useState<ProblemReportResult | null>(null)
  const [error, setError] = useState('')
  const supportWhatsapp = useAppStore((state) => state.supportWhatsapp)

  const busy = status !== 'idle'
  const groupLink = reportGroupUrl(supportWhatsapp, SUPPORT_WHATSAPP_URL)
  const toggle = (key: keyof ProblemReportAttachments) =>
    setAttachments((current) => ({ ...current, [key]: !current[key] }))

  const submit = async (mode: 'collect' | 'email' | 'whatsapp') => {
    if (busy) return
    if (!happened.trim()) {
      setError(t('ui.report_required'))
      return
    }
    setError('')
    setResult(null)
    setStatus(mode === 'collect' ? 'collecting' : mode === 'email' ? 'sending' : 'whatsapp')
    try {
      const request = {
        fields: { happened, expected, steps, contact },
        attachments,
        project: attachments.project && projectContents ? { name: documentName, contents: projectContents } : null,
        lastFailure: attachments.lastFailure ? lastFailure : '',
        documentName,
        appVersion,
        language: i18n.language,
        endpoint: useAppStore.getState().reportEndpoint,
        group: supportWhatsapp.trim(),
        send: mode === 'email',
      }
      const response = mode === 'whatsapp'
        ? await window.symcad.submitProblemReportToWhatsApp(request)
        : await window.symcad.submitProblemReport(request)
      setResult(response)
      if (!response.ok) {
        setError(reportErrorText(response))
      } else if (response.channel === 'whatsapp') {
        onNotify(t('ui.report_whatsapp_ready'))
      } else if (response.delivery === 'sent') {
        onNotify(t('ui.report_sent'))
      } else if (mode === 'email') {
        // A send that did not reach the relay is never reported as delivered.
        onNotify(t('ui.report_unsent_title'))
      } else {
        onNotify(t('ui.report_saved'))
      }
    } catch (cause) {
      console.error('Submitting the problem report failed', cause)
      setError(t('ui.report_error_generic'))
    } finally {
      setStatus('idle')
    }
  }

  const openFolder = async () => {
    if (!result?.folder) return
    await window.symcad.openProblemReportFolder(result.folder)
  }
  const openGroup = () => { void window.symcad.openExternalUrl(result?.group || groupLink) }

  /** Why the relay did not take the message, in the reader's language. */
  const REASONS = ['activation', 'offline', 'blocked', 'rejected', 'http', 'rate']
  const reasonKey = (delivery?: string) =>
    REASONS.includes(delivery ?? '') ? `ui.report_reason_${delivery}` : 'ui.report_reason_rejected'
  /** Translate a failed response or a technical error code for the error box. */
  const reportErrorText = (response: ProblemReportResult) => {
    if (response.delivery && REASONS.includes(response.delivery)) return t(`ui.report_reason_${response.delivery}`)
    const detail = response.detail ?? ''
    if (/^rate-limited/.test(detail)) return t('ui.report_reason_rate')
    if (/^http-/.test(detail)) return t('ui.report_reason_http')
    if (detail === 'empty') return t('ui.report_error_empty')
    if (detail === 'folder' || detail === 'write') return t('ui.report_error_files')
    return t('ui.report_error_generic')
  }

  // One state per outcome; "sent" is the only one that claims delivery.
  const delivery = result?.delivery
  const whatsapp = result?.channel === 'whatsapp'
  const delivered = delivery === 'sent'
  const collectedOnly = !whatsapp && delivery === 'saved'
  const unsent = Boolean(result?.ok) && !delivered && !collectedOnly && !whatsapp

  const attachmentRows: { key: keyof ProblemReportAttachments; label: string; hint: string; disabled?: boolean }[] = [
    { key: 'screenshots', label: t('ui.report_att_screens'), hint: t('ui.report_att_screens_hint') },
    { key: 'lastFailure', label: t('ui.report_att_failure'), hint: lastFailure ? t('ui.report_att_failure_hint') : t('ui.report_no_failure'), disabled: !lastFailure },
    { key: 'project', label: t('ui.report_att_project'), hint: projectContents ? t('ui.report_att_project_hint') : t('ui.report_no_project'), disabled: !projectContents },
    { key: 'machine', label: t('ui.report_att_machine'), hint: t('ui.report_att_machine_hint') },
  ]

  return (
    <div className="modal-backdrop report-backdrop" onClick={onClose}>
      <section
        className="settings-modal report-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('ui.report_title')}
        data-report-dialog
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <span className="settings-icon"><Bug size={18} /></span>
            <div>
              <strong>{t('ui.report_title')}</strong>
              <small>{t('ui.report_subtitle')}</small>
            </div>
          </div>
          <button type="button" className="settings-close" onClick={onClose} aria-label={t('ui.report_close')}><X size={16} /></button>
        </header>

        <div className="report-body">
          {web && <p className="report-privacy" data-web-note>{t('ui.web_desktop_only')}</p>}
          <label className="report-field">
            <span>{t('ui.report_happened')} <b>*</b></span>
            <textarea
              data-field="happened"
              value={happened}
              placeholder={t('ui.report_happened_ph')}
              onChange={(event) => setHappened(event.target.value)}
              rows={3}
            />
          </label>
          <label className="report-field">
            <span>{t('ui.report_expected')}</span>
            <textarea
              data-field="expected"
              value={expected}
              placeholder={t('ui.report_expected_ph')}
              onChange={(event) => setExpected(event.target.value)}
              rows={2}
            />
          </label>
          <label className="report-field">
            <span>{t('ui.report_steps')}</span>
            <textarea
              data-field="steps"
              value={steps}
              placeholder={t('ui.report_steps_ph')}
              onChange={(event) => setSteps(event.target.value)}
              rows={3}
            />
          </label>
          <label className="report-field">
            <span>{t('ui.report_contact')}</span>
            <input
              data-field="contact"
              type="email"
              value={contact}
              placeholder={t('ui.report_contact_ph')}
              onChange={(event) => setContact(event.target.value)}
            />
          </label>

          <div className="report-attachments">
            <div className="report-attachments-head">{t('ui.report_attachments')}</div>
            {attachmentRows.map((row) => (
              <label className={`report-attachment${row.disabled ? ' disabled' : ''}`} key={row.key}>
                <input
                  type="checkbox"
                  data-att={row.key}
                  checked={Boolean(attachments[row.key])}
                  disabled={row.disabled || busy}
                  onChange={() => toggle(row.key)}
                />
                <span>
                  <b>{row.label}</b>
                  <small>{row.hint}</small>
                </span>
              </label>
            ))}
          </div>

          <div className="report-channels">
            <div className="report-channel accent" data-report-channel="whatsapp">
              <span className="report-channel-icon"><MessageCircle size={17} /></span>
              <div>
                <b>{t('ui.report_whatsapp')}</b>
                <small>{t('ui.report_whatsapp_hint')}</small>
              </div>
              <button type="button" className="accent-button" data-report-whatsapp disabled={busy || web} onClick={() => void submit('whatsapp')}>
                {status === 'whatsapp' ? <Loader2 size={14} className="report-spin" /> : <Send size={14} />}
                {status === 'whatsapp' ? t('ui.report_sending') : t('ui.report_whatsapp_send')}
              </button>
            </div>
            <div className="report-channel" data-report-channel="email">
              <span className="report-channel-icon"><Mail size={17} /></span>
              <div>
                <b>{t('ui.report_email')}</b>
                <small>{t('ui.report_email_hint')}</small>
              </div>
              <button type="button" className="report-secondary" data-report-send disabled={busy || web} onClick={() => void submit('email')}>
                {status === 'sending' ? <Loader2 size={14} className="report-spin" /> : <Send size={14} />}
                {status === 'sending' ? t('ui.report_sending') : t('ui.report_send_email')}
              </button>
            </div>
          </div>

          <p className="report-privacy">{t('ui.report_privacy')}</p>

          {error && <div className="report-error" data-report-error>{t('ui.report_failed', { error: `${error.trim().replace(/[.!?]+$/, '')}.` })}</div>}

          {result?.ok && (
            <div
              className={`report-result ${whatsapp ? 'whatsapp' : delivered ? 'sent' : collectedOnly ? 'saved' : 'unsent'}`}
              data-report-result={whatsapp ? 'whatsapp' : delivered ? 'sent' : collectedOnly ? 'saved' : 'unsent'}
              data-delivery={delivery}
              data-channel={result.channel ?? 'email'}
            >
              <strong>{whatsapp ? t('ui.report_whatsapp_result') : delivered ? t('ui.report_sent') : collectedOnly ? t('ui.report_saved') : t('ui.report_unsent_title')}</strong>
              <small>{whatsapp ? t('ui.report_whatsapp_result_hint') : delivered ? t('ui.report_privacy') : collectedOnly ? t('ui.report_saved_hint') : t('ui.report_unsent_hint')}</small>
              {whatsapp && <p className="report-reason" data-report-copied={result.copied ? 'yes' : 'no'}>{result.copied ? t('ui.report_whatsapp_copied') : t('ui.report_whatsapp_not_copied')}</p>}
              {unsent && <p className="report-reason">{t(reasonKey(delivery))}</p>}
              {delivered && result.detail && <small className="report-detail" data-report-reference>{result.detail}</small>}
              {result.folder && (
                <div className="report-result-actions">
                  <code>{result.folder}</code>
                  <button type="button" className="report-secondary" onClick={() => void openFolder()}>
                    <FolderOpen size={14} />{t('ui.report_open_folder')}
                  </button>
                  {whatsapp && (
                    <button type="button" className="report-secondary" data-report-open-group onClick={openGroup}>
                      <MessageCircle size={14} />{t('ui.report_whatsapp_open')}
                    </button>
                  )}
                  {unsent && (
                    <button type="button" className="report-secondary" data-report-retry disabled={busy || web} onClick={() => void submit('email')}>
                      <Send size={14} />{t('ui.report_retry')}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <footer className="report-foot">
          <button type="button" className="report-secondary" onClick={onClose}>{t('ui.report_close')}</button>
          <div className="report-foot-actions">
            <button type="button" className="report-secondary" data-report-collect disabled={busy || web} onClick={() => void submit('collect')}>
              {status === 'collecting' ? <Loader2 size={14} className="report-spin" /> : <CheckCircle2 size={14} />}
              {status === 'collecting' ? t('ui.report_collecting') : t('ui.report_collect')}
            </button>
          </div>
        </footer>
      </section>
    </div>
  )
}

export default ProblemReportDialog
