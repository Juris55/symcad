import type { TFunction } from 'i18next'

const ERROR_KEYS: Record<string, string> = {
  'no-feed': 'ui.upd_error_no_feed',
  'invalid-feed': 'ui.upd_error_invalid_feed',
  'invalid-json': 'ui.upd_error_invalid_feed',
  'no-version': 'ui.upd_error_invalid_feed',
  'file-missing': 'ui.upd_error_file_missing',
  'timeout': 'ui.upd_error_timeout',
  'The operation was aborted.': 'ui.upd_error_timeout',
  'browser': 'ui.upd_error_browser',
}

/**
 * Show an update check or download error in the interface language.
 * The main process returns short error codes, not translated text.
 */
export function updateErrorText(t: TFunction, error?: string): string {
  if (!error) return t('ui.upd_error_generic')
  if (/^http-\d{3}$/.test(error)) return t('ui.upd_error_http', { status: error.slice(5) })
  return t(ERROR_KEYS[error] ?? 'ui.upd_error_generic')
}
