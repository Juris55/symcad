/**
 * BOM equations: a small, safe expression evaluator for bill-of-materials
 * columns. A line is `Name = expression`, for example `Double = Qty * 2` or
 * `TotalCost = Qty * Mass * 10`. Variables are the built-in columns Qty, Mass
 * and Total, plus any earlier equation name. No eval() is used.
 * Error messages take an optional translator so the UI can show them in the
 * interface language. Without one, English messages are used.
 */
export interface BomEquation {
  name: string
  expression: string
}

export interface BomEquationRow {
  Qty: number
  Mass: number
  Total: number
}

export interface BomEquationResult {
  columns: string[]
  rows: Array<Record<string, number | null>>
  errors: string[]
}

export type BomTranslate = (key: string, params?: Record<string, string | number>) => string

const EN_MESSAGES: Record<string, string> = {
  bom_err_line: 'Line {{line}}: {{message}}',
  bom_err_missing_equal: 'missing "="',
  bom_err_invalid_name: 'invalid name "{{name}}"',
  bom_err_builtin: '"{{name}}" is a built-in column',
  bom_err_duplicate: 'duplicate name "{{name}}"',
  bom_err_empty_expression: 'empty expression',
  bom_err_invalid_number: 'invalid number',
  bom_err_unexpected_char: 'unexpected character "{{char}}"',
  bom_err_unexpected_end: 'unexpected end',
  bom_err_unknown_variable: 'unknown variable "{{name}}"',
  bom_err_missing_paren: 'missing ")"',
  bom_err_unexpected: 'unexpected "{{value}}"',
  bom_err_division_by_zero: 'division by zero',
  bom_err_extra_input: 'unexpected extra input',
  bom_err_not_finite: 'result is not a finite number',
}

const defaultTranslate: BomTranslate = (key, params) => {
  let text = EN_MESSAGES[key] ?? key
  if (params) {
    for (const [name, value] of Object.entries(params)) text = text.replace(`{{${name}}}`, String(value))
  }
  return text
}

type Token =
  | { kind: 'number'; value: number }
  | { kind: 'name'; value: string }
  | { kind: 'op'; value: string }

const BUILTIN = new Set(['Qty', 'Mass', 'Total'])
const IDENTIFIER = /^[\p{L}_][\p{L}\p{N}]*$/u
const NAME_START = /[\p{L}_]/u
const NAME_TOKEN = /^[\p{L}_][\p{L}\p{N}]*/u

function tokenize(expression: string, translate: BomTranslate): Token[] {
  const tokens: Token[] = []
  const fail = (key: string, params?: Record<string, string | number>): Error => new Error(translate(key, params))
  let index = 0
  while (index < expression.length) {
    const char = expression[index]
    if (/\s/.test(char)) { index += 1; continue }
    if (/[0-9.]/.test(char)) {
      const match = /^[0-9]*\.?[0-9]+/.exec(expression.slice(index))
      if (!match) throw fail('bom_err_invalid_number')
      tokens.push({ kind: 'number', value: Number(match![0]) })
      index += match![0].length
      continue
    }
    if (NAME_START.test(char)) {
      const match = NAME_TOKEN.exec(expression.slice(index))
      if (!match) throw fail('bom_err_invalid_name', { name: char })
      tokens.push({ kind: 'name', value: match![0] })
      index += match![0].length
      continue
    }
    if ('+-*/^()'.includes(char)) {
      tokens.push({ kind: 'op', value: char })
      index += 1
      continue
    }
    throw fail('bom_err_unexpected_char', { char })
  }
  return tokens
}

/** Evaluate one arithmetic expression with the given variables. */
export function evaluateBomExpression(expression: string, variables: Record<string, number>, translate: BomTranslate = defaultTranslate): number {
  const tokens = tokenize(expression, translate)
  const fail = (key: string, params?: Record<string, string | number>): Error => new Error(translate(key, params))
  if (!tokens.length) throw fail('bom_err_empty_expression')
  let cursor = 0
  const peek = () => tokens[cursor]
  const take = () => tokens[cursor++]
  const takeOp = (value: string) => {
    const token = peek()
    if (token && token.kind === 'op' && token.value === value) { cursor += 1; return true }
    return false
  }

  const parsePrimary = (): number => {
    const token = take()
    if (!token) throw fail('bom_err_unexpected_end')
    if (token!.kind === 'number') return token!.value
    if (token!.kind === 'name') {
      if (!(token!.value in variables) || !Number.isFinite(variables[token!.value])) throw fail('bom_err_unknown_variable', { name: token!.value })
      return variables[token!.value]
    }
    if (token!.value === '(') {
      const value = parseExpression()
      if (!takeOp(')')) throw fail('bom_err_missing_paren')
      return value
    }
    throw fail('bom_err_unexpected', { value: token!.value })
  }

  const parseUnary = (): number => {
    if (takeOp('+')) return parseUnary()
    if (takeOp('-')) return -parseUnary()
    return parsePrimary()
  }

  const parsePower = (): number => {
    const base = parseUnary()
    if (takeOp('^')) return base ** parsePower()
    return base
  }

  const parseTerm = (): number => {
    let value = parsePower()
    while (true) {
      if (takeOp('*')) value *= parsePower()
      else if (takeOp('/')) {
        const divisor = parsePower()
        if (divisor === 0) throw fail('bom_err_division_by_zero')
        value /= divisor
      } else break
    }
    return value
  }

  const parseExpression = (): number => {
    let value = parseTerm()
    while (true) {
      if (takeOp('+')) value += parseTerm()
      else if (takeOp('-')) value -= parseTerm()
      else break
    }
    return value
  }

  const result = parseExpression()
  if (cursor < tokens.length) throw fail('bom_err_extra_input')
  if (!Number.isFinite(result)) throw fail('bom_err_not_finite')
  return result
}

/** Parse the textarea text into equations; bad lines become error messages. */
export function parseBomEquations(text: string, translate: BomTranslate = defaultTranslate): { equations: BomEquation[]; errors: string[] } {
  const equations: BomEquation[] = []
  const errors: string[] = []
  const seen = new Set<string>()
  const lineError = (lineIndex: number, key: string, params?: Record<string, string | number>) => {
    errors.push(translate('bom_err_line', { line: lineIndex + 1, message: translate(key, params) }))
  }
  text.split(/\r?\n/).forEach((raw, lineIndex) => {
    const line = raw.trim()
    if (!line || line.startsWith('#') || line.startsWith('//')) return
    const equals = line.indexOf('=')
    if (equals < 0) { lineError(lineIndex, 'bom_err_missing_equal'); return }
    const name = line.slice(0, equals).trim()
    const expression = line.slice(equals + 1).trim()
    if (!IDENTIFIER.test(name)) { lineError(lineIndex, 'bom_err_invalid_name', { name }); return }
    if (BUILTIN.has(name)) { lineError(lineIndex, 'bom_err_builtin', { name }); return }
    if (seen.has(name)) { lineError(lineIndex, 'bom_err_duplicate', { name }); return }
    if (!expression) { lineError(lineIndex, 'bom_err_empty_expression'); return }
    seen.add(name)
    equations.push({ name, expression })
  })
  return { equations, errors }
}

/** Compute every equation column for every BOM line. */
export function applyBomEquations(equations: BomEquation[], rows: BomEquationRow[], translate: BomTranslate = defaultTranslate): BomEquationResult {
  const columns = equations.map((equation) => equation.name)
  const errors: string[] = []
  const computedRows = rows.map((row) => {
    const context: Record<string, number> = { Qty: row.Qty, Mass: row.Mass, Total: row.Total }
    const values: Record<string, number | null> = {}
    for (const equation of equations) {
      try {
        const value = evaluateBomExpression(equation.expression, context, translate)
        context[equation.name] = value
        values[equation.name] = value
      } catch (error) {
        values[equation.name] = null
        const message = `${equation.name}: ${error instanceof Error ? error.message : String(error)}`
        if (!errors.includes(message)) errors.push(message)
      }
    }
    return values
  })
  return { columns, rows: computedRows, errors }
}
