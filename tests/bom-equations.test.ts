import { describe, expect, it } from 'vitest'
import { applyBomEquations, evaluateBomExpression, parseBomEquations } from '../src/renderer/features/manufacturing/bomEquations'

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
})
