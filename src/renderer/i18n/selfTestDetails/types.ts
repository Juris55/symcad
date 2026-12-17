/** Detail strings of the Run-Tests rows, translated for display. */
export type SelfTestDetailLanguage = 'lv' | 'ru' | 'en' | 'de' | 'uk' | 'lt' | 'et' | 'kk'

/** One Latvian source line mapped to each language. `{n}` is a number slot. */
export type SelfTestDetailEntry = Record<SelfTestDetailLanguage, string>

export type SelfTestDetailGroup = Record<string, SelfTestDetailEntry>

/** Build one entry: Latvian first, then the other languages. */
export function entry(
  lv: string, en: string, ru: string, de: string,
  uk: string, lt: string, et: string, kk: string,
): SelfTestDetailEntry {
  return { lv, en, ru, de, uk, lt, et, kk }
}
