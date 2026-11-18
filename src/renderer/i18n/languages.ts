import type { SupportedLanguage } from './resources'

/** Language picker order: the UI languages the project ships with. */
export const LANGUAGES: { code: SupportedLanguage; label: string }[] = [
  { code: 'lv', label: 'Latviešu' },
  { code: 'ru', label: 'Русский' },
  { code: 'en', label: 'English' },
  { code: 'de', label: 'Deutsch' },
  { code: 'uk', label: 'Українська' },
  { code: 'lt', label: 'Lietuvių' },
  { code: 'et', label: 'Eesti' },
  { code: 'kk', label: 'Қазақша' },
]
