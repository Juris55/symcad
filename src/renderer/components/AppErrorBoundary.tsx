import { Component, type ErrorInfo, type ReactNode } from 'react'
import i18n from '../i18n'
import { SUPPORT_WHATSAPP_URL } from '../../shared/problemReport'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
  componentStack: string
  copied: boolean
}

/**
 * Last line of defence against a blank window.
 *
 * A renderer exception used to leave only the dark background. Beta builds must
 * explain what happened, keep the autosave, and offer reload + a copyable
 * report, so a crash never looks like lost work.
 */
export default class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null, componentStack: '', copied: false }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.setState({ componentStack: info.componentStack?.slice(0, 4000) ?? '' })
    console.error('SymCad UI crashed', error, info)
    try {
      void window.symcad?.log?.('Renderer UI crashed', {
        message: String(error?.message ?? error).slice(0, 500),
        stack: String(error?.stack ?? '').slice(0, 4000),
      })
    } catch { /* logging is best effort */ }
  }

  private report = () => [
    `SymCad UI error`,
    String(this.state.error?.stack ?? this.state.error?.message ?? this.state.error),
    this.state.componentStack,
    `userAgent: ${navigator.userAgent}`,
  ].filter(Boolean).join('\n\n')

  private copy = () => {
    void navigator.clipboard?.writeText(this.report()).then(() => this.setState({ copied: true })).catch(() => undefined)
  }

  render() {
    if (!this.state.error) return this.props.children
    const t = i18n.t.bind(i18n)
    return (
      <div className="app-crash" role="alert" data-crash="renderer">
        <section className="app-crash-card">
          <h1>{t('ui.crash_title', { defaultValue: 'SymCad hit an unexpected error' })}</h1>
          <p>{t('ui.crash_help', { defaultValue: 'Your latest autosave is kept. Reload the window to continue. If it happens again, copy the details and send them with the log file.' })}</p>
          <pre>{this.report().slice(0, 4000)}</pre>
          <div className="app-crash-actions">
            <button type="button" className="app-crash-primary" onClick={() => window.location.reload()}>
              {t('ui.crash_reload', { defaultValue: 'Reload SymCad' })}
            </button>
            <button type="button" onClick={this.copy}>
              {this.state.copied ? t('ui.crash_copied', { defaultValue: 'Copied' }) : t('ui.crash_copy', { defaultValue: 'Copy details' })}
            </button>
            {!window.symcad?.isWeb && (
              <button type="button" onClick={() => void window.symcad?.openAppFolder?.('userData')}>
                {t('ui.crash_open_logs', { defaultValue: 'Open log folder' })}
              </button>
            )}
            <button type="button" data-crash-whatsapp onClick={() => void window.symcad?.openExternalUrl?.(SUPPORT_WHATSAPP_URL)}>
              {t('ui.crash_whatsapp', { defaultValue: 'Ask in the WhatsApp group' })}
            </button>
          </div>
        </section>
      </div>
    )
  }
}
