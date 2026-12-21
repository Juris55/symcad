import type { EquationCurveSpec, Pt } from './types'
import { evaluateExpression } from '../parameters/parameters'

export type EquationError = 'bad-range' | 'bad-samples' | 'bad-expression' | 'empty'

export class EquationCurveError extends Error {
  code: EquationError
  constructor(code: EquationError) {
    super(code)
    this.code = code
  }
}

/** Evaluate a range input such as `0`, `2*pi` or `width / 2`. */
export function evaluateEquationNumber(text: string, scope: Record<string, number> = {}): number {
  try {
    return evaluateExpression(text, (name) => (name in scope ? scope[name] : undefined), { trig: 'rad' })
  } catch {
    throw new EquationCurveError('bad-expression')
  }
}

/**
 * Sample an equation curve. `parametric` evaluates x(t) and y(t) over `from…to`;
 * `function` evaluates y(x) for x in `from…to`. Trigonometric functions use
 * radians here, the way graph formulas are normally written, and named design
 * parameters are available in both expressions.
 */
export function sampleEquation(spec: EquationCurveSpec, scope: Record<string, number> = {}): Pt[] {
  if (!Number.isFinite(spec.from) || !Number.isFinite(spec.to) || spec.from === spec.to) {
    throw new EquationCurveError('bad-range')
  }
  const samples = Math.round(spec.samples)
  if (!Number.isFinite(samples) || samples < 2 || samples > 2000) throw new EquationCurveError('bad-samples')
  const start = Math.min(spec.from, spec.to)
  const end = Math.max(spec.from, spec.to)
  const points: Pt[] = []
  const resolve = (variable: string, value: number) => (name: string): number | undefined => {
    if (name === variable) return value
    if (variable === 't' && name === 'theta') return value
    return scope[name]
  }
  try {
    for (let index = 0; index < samples; index += 1) {
      const t = start + ((end - start) * index) / (samples - 1)
      if (spec.mode === 'parametric') {
        const x = evaluateExpression(spec.xExpr, resolve('t', t), { trig: 'rad' })
        const y = evaluateExpression(spec.yExpr, resolve('t', t), { trig: 'rad' })
        if (!Number.isFinite(x) || !Number.isFinite(y)) throw new EquationCurveError('bad-expression')
        points.push({ x, y })
      } else {
        const y = evaluateExpression(spec.yExpr, resolve('x', t), { trig: 'rad' })
        if (!Number.isFinite(t) || !Number.isFinite(y)) throw new EquationCurveError('bad-expression')
        points.push({ x: t, y })
      }
    }
  } catch (error) {
    if (error instanceof EquationCurveError) throw error
    throw new EquationCurveError('bad-expression')
  }
  // Drop consecutive duplicates (e.g. a curve that stands still at t = 0).
  const clean = points.filter((point, index) => index === 0 || Math.hypot(point.x - points[index - 1].x, point.y - points[index - 1].y) > 1e-9)
  if (clean.length < 2) throw new EquationCurveError('empty')
  return clean
}
