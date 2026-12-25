import i18n from '../../i18n'

/** Translate one G-code comment in the active interface language. */
export function gcodeT(key: string, options: Record<string, unknown> = {}): string {
  const translate = i18n.t as (key: string, options?: Record<string, unknown>) => string
  return String(translate(key, options))
}
