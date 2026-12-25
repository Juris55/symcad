import { describe, expect, it } from 'vitest'
import { applyBomEquations, evaluateBomExpression, parseBomEquations, type BomTranslate } from '../src/renderer/features/manufacturing/bomEquations'
import { sheetBomResources } from '../src/renderer/i18n/sheetBom'

const LANGS = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const
const BOM_ERROR_KEYS = [
  'bom_err_line', 'bom_err_missing_equal', 'bom_err_invalid_name', 'bom_err_builtin', 'bom_err_duplicate',
  'bom_err_empty_expression', 'bom_err_invalid_number', 'bom_err_unexpected_char', 'bom_err_unexpected_end',
  'bom_err_unknown_variable', 'bom_err_missing_paren', 'bom_err_unexpected', 'bom_err_division_by_zero',
  'bom_err_extra_input', 'bom_err_not_finite',
]

function translateFor(language: (typeof LANGS)[number]): BomTranslate {
  const dict = sheetBomResources[language] as Record<string, string>
  return (key, params) => {
    let text = dict[key] ?? key
    if (params) for (const [name, value] of Object.entries(params)) text = text.replace(`{{${name}}}`, String(value))
    return text
  }
}

describe('BOM equations', () => {
  it('evaluates arithmetic with precedence, parentheses, power and unary minus', () => {
    const vars = { Qty: 3, Mass: 2.5, Total: 7.5 }
    expect(evaluateBomExpression('Qty * 2 + 1', vars)).toBe(7)
    expect(evaluateBomExpression('(Qty + 1) * Mass', vars)).toBe(10)
    expect(evaluateBomExpression('2 ^ 3 ^ 2', vars)).toBe(512)
    expect(evaluateBomExpression('-Qty + Total', vars)).toBe(4.5)
    expect(evaluateBomExpression('Total / Qty', vars)).toBe(2.5)
  })

  it('reports unknown variables, division by zero and bad input', () => {
    expect(() => evaluateBomExpression('Nope + 1', { Qty: 1, Mass: 1, Total: 1 })).toThrow(/unknown variable/)
    expect(() => evaluateBomExpression('Qty / 0', { Qty: 1, Mass: 1, Total: 1 })).toThrow(/division by zero/)
    expect(() => evaluateBomExpression('Qty +', { Qty: 1, Mass: 1, Total: 1 })).toThrow()
    expect(() => evaluateBomExpression('Qty $ 2', { Qty: 1, Mass: 1, Total: 1 })).toThrow()
    expect(() => evaluateBomExpression('', { Qty: 1, Mass: 1, Total: 1 })).toThrow()
  })

  it('parses equations, ignores comments and reports bad lines', () => {
    const parsed = parseBomEquations([
      '# shop formulas',
      'Double = Qty * 2',
      '',
      'Cost = Double * Mass',
      'Qty = 5',
      'Double = 7',
      'bad line',
      '9bad = Qty',
      'Empty = ',
    ].join('\n'))
    expect(parsed.equations).toEqual([
      { name: 'Double', expression: 'Qty * 2' },
      { name: 'Cost', expression: 'Double * Mass' },
    ])
    expect(parsed.errors).toHaveLength(5)
    expect(parsed.errors[0]).toContain('built-in')
    expect(parsed.errors[1]).toContain('duplicate')
    expect(parsed.errors[2]).toContain('missing "="')
    expect(parsed.errors[3]).toContain('invalid name')
    expect(parsed.errors[4]).toContain('empty expression')
  })

  it('computes each equation column for every BOM row', () => {
    const parsed = parseBomEquations('Double = Qty * 2\nWeight = Double * Mass')
    const result = applyBomEquations(parsed.equations, [
      { Qty: 1, Mass: 2, Total: 2 },
      { Qty: 3, Mass: 0.5, Total: 1.5 },
    ])
    expect(result.errors).toEqual([])
    expect(result.columns).toEqual(['Double', 'Weight'])
    expect(result.rows).toEqual([
      { Double: 2, Weight: 4 },
      { Double: 6, Weight: 3 },
    ])
  })

  it('reports expression errors per equation and keeps other columns', () => {
    const parsed = parseBomEquations('Good = Qty + 1\nBad = Missing * 2\nZero = Qty / 0')
    const result = applyBomEquations(parsed.equations, [{ Qty: 2, Mass: 1, Total: 2 }])
    expect(result.rows[0].Good).toBe(3)
    expect(result.rows[0].Bad).toBeNull()
    expect(result.rows[0].Zero).toBeNull()
    expect(result.errors).toHaveLength(2)
    expect(result.errors[0]).toContain('Bad')
  })

  it('has every BOM equation error key and the placeholder in all 8 languages', () => {
    for (const language of LANGS) {
      const dict = sheetBomResources[language] as Record<string, string>
      for (const key of [...BOM_ERROR_KEYS, 'man_bom_equations_placeholder']) {
        expect(dict[key], `${language}.${key}`).toBeTruthy()
      }
      for (const key of ['bom_err_line', 'bom_err_invalid_name', 'bom_err_unexpected_char', 'bom_err_unexpected']) {
        expect(dict[key], `${language}.${key} placeholder`).toMatch(/\{\{[a-z]+\}\}/)
      }
    }
  })

  it('returns English error messages when no translator is given', () => {
    expect(() => evaluateBomExpression('Nope + 1', { Qty: 1, Mass: 1, Total: 1 })).toThrow('unknown variable "Nope"')
    expect(() => evaluateBomExpression('Qty / 0', { Qty: 1, Mass: 1, Total: 1 })).toThrow('division by zero')
    const parsed = parseBomEquations('bad line\n9bad = Qty')
    expect(parsed.errors[0]).toBe('Line 1: missing "="')
    expect(parsed.errors[1]).toBe('Line 2: invalid name "9bad"')
  })

  it('returns localized error messages in every language', () => {
    for (const language of LANGS) {
      const t = translateFor(language)
      const dict = sheetBomResources[language] as Record<string, string>
      expect(() => evaluateBomExpression('Nope + 1', { Qty: 1, Mass: 1, Total: 1 }, t)).toThrow(t('bom_err_unknown_variable', { name: 'Nope' }))
      expect(() => evaluateBomExpression('Qty / 0', { Qty: 1, Mass: 1, Total: 1 }, t)).toThrow(t('bom_err_division_by_zero'))
      expect(() => evaluateBomExpression('Qty $ 2', { Qty: 1, Mass: 1, Total: 1 }, t)).toThrow(t('bom_err_unexpected_char', { char: '$' }))
      expect(() => evaluateBomExpression('(Qty + 1', { Qty: 1, Mass: 1, Total: 1 }, t)).toThrow(t('bom_err_missing_paren'))
      const parsed = parseBomEquations('bad line\n9bad = Qty\nQty = 2\nX = 1\nX = 2\nEmpty = \nGood = 1 2', t)
      expect(parsed.errors).toEqual([
        t('bom_err_line', { line: 1, message: t('bom_err_missing_equal') }),
        t('bom_err_line', { line: 2, message: t('bom_err_invalid_name', { name: '9bad' }) }),
        t('bom_err_line', { line: 3, message: t('bom_err_builtin', { name: 'Qty' }) }),
        t('bom_err_line', { line: 5, message: t('bom_err_duplicate', { name: 'X' }) }),
        t('bom_err_line', { line: 6, message: t('bom_err_empty_expression') }),
      ])
      const applied = applyBomEquations(parseBomEquations('Bad = Missing * 2', t).equations, [{ Qty: 1, Mass: 1, Total: 1 }], t)
      expect(applied.errors).toEqual([`Bad: ${t('bom_err_unknown_variable', { name: 'Missing' })}`])
      if (language !== 'en') expect(applied.errors[0], `${language} localized`).not.toContain('unknown variable')
      // The localized placeholder is a valid equation and computes a column.
      const sample = parseBomEquations(dict.man_bom_equations_placeholder, t)
      expect(sample.errors, `${language} placeholder parses`).toEqual([])
      expect(sample.equations).toHaveLength(1)
      const result = applyBomEquations(sample.equations, [{ Qty: 2, Mass: 1, Total: 2 }], t)
      expect(result.errors).toEqual([])
      expect(result.rows[0][result.columns[0]]).toBe(4)
    }
    // Non-English messages must differ from English.
    expect(sheetBomResources.lv.bom_err_unknown_variable).not.toBe(sheetBomResources.en.bom_err_unknown_variable)
    expect(sheetBomResources.kk.bom_err_line).not.toBe(sheetBomResources.en.bom_err_line)
  })
})
