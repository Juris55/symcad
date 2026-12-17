import step1 from './step1'
import step2 from './step2'
import step3 from './step3'
import step4 from './step4'
import type { SelfTestDetailGroup, SelfTestDetailLanguage } from './types'

/**
 * Every measured Run-Tests line, translated. The suite writes Latvian text with
 * numbers inside; a number is replaced by `{n}` so one key covers every run.
 */
const GROUPS: SelfTestDetailGroup[] = [step1, step2, step3, step4]

const ALL: SelfTestDetailGroup = Object.assign({}, ...GROUPS)

const NUMBER = /-?\d+(?:[.,]\d+)?/g

/** Text of a detail line with every number replaced by `{n}`. */
export function selfTestDetailKey(detail: string): string {
  return detail.replace(NUMBER, '{n}')
}

/** True when the line has a translation for at least one language. */
export function hasSelfTestDetail(detail: string): boolean {
  return Boolean(ALL[selfTestDetailKey(detail)])
}

/** Show the measured line in the chosen language, with its numbers kept. */
export function selfTestDetail(language: string, detail: string): string {
  const entryText = ALL[selfTestDetailKey(detail)]
  if (!entryText) return detail
  const code = String(language || 'lv').slice(0, 2) as SelfTestDetailLanguage
  const template = entryText[code] ?? entryText.lv
  const numbers = detail.match(NUMBER) ?? []
  let index = 0
  return template.replace(/\{n\}/g, () => numbers[index++] ?? '')
}

export type { SelfTestDetailLanguage } from './types'
