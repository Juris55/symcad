/**
 * BOM equations: a small, safe expression evaluator for bill-of-materials
 * columns. A line is `Name = expression`, for example `Double = Qty * 2` or
 * `TotalCost = Qty * Mass * 10`. Variables are the built-in columns Qty, Mass
 * and Total, plus any earlier equation name. No eval() is used.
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

type Token =
  | { kind: 'number'; value: number }
  | { kind: 'name'; value: string }
  | { kind: 'op'; value: string }

const BUILTIN = new Set(['Qty', 'Mass', 'Total'])
const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/

function tokenize(expression: string): Token[] {
  const tokens: Token[] = []
  let index = 0
  while (index < expression.length) {
    const char = expression[index]
    if (/\s/.test(char)) { index += 1; continue }
    if (/[0-9.]/.test(char)) {
      const match = /^[0-9]*\.?[0-9]+/.exec(expression.slice(index))
      if (!match) throw new Error('invalid number')
      tokens.push({ kind: 'number', value: Number(match[0]) })
      index += match[0].length
      continue
    }
    if (/[A-Za-z_]/.test(char)) {
      const match = /^[A-Za-z_][A-Za-z0-9_]*/.exec(expression.slice(index))
      if (!match) throw new Error('invalid name')
      tokens.push({ kind: 'name', value: match[0] })
      index += match[0].length
      continue
    }
    if ('+-*/^()'.includes(char)) {
      tokens.push({ kind: 'op', value: char })
      index += 1
      continue
    }
    throw new Error(`unexpected character "${char}"`)
  }
  return tokens
}

/** Evaluate one arithmetic expression with the given variables. */
export function evaluateBomExpression(expression: string, variables: Record<string, number>): number {
  const tokens = tokenize(expression)
  if (!tokens.length) throw new Error('empty expression')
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
    if (!token) throw new Error('unexpected end')
    if (token.kind === 'number') return token.value
    if (token.kind === 'name') {
      if (!(token.value in variables) || !Number.isFinite(variables[token.value])) throw new Error(`unknown variable "${token.value}"`)
      return variables[token.value]
    }
    if (token.value === '(') {
      const value = parseExpression()
      if (!takeOp(')')) throw new Error('missing ")"')
      return value
    }
    throw new Error(`unexpected "${token.value}"`)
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
        if (divisor === 0) throw new Error('division by zero')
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
  if (cursor < tokens.length) throw new Error('unexpected extra input')
  if (!Number.isFinite(result)) throw new Error('result is not a finite number')
  return result
}

/** Parse the textarea text into equations; bad lines become error messages. */
export function parseBomEquations(text: string): { equations: BomEquation[]; errors: string[] } {
  const equations: BomEquation[] = []
  const errors: string[] = []
  const seen = new Set<string>()
  text.split(/\r?\n/).forEach((raw, lineIndex) => {
    const line = raw.trim()
    if (!line || line.startsWith('#') || line.startsWith('//')) return
    const equals = line.indexOf('=')
    if (equals < 0) { errors.push(`Line ${lineIndex + 1}: missing "="`); return }
    const name = line.slice(0, equals).trim()
    const expression = line.slice(equals + 1).trim()
    if (!IDENTIFIER.test(name)) { errors.push(`Line ${lineIndex + 1}: invalid name "${name}"`); return }
    if (BUILTIN.has(name)) { errors.push(`Line ${lineIndex + 1}: "${name}" is a built-in column`); return }
    if (seen.has(name)) { errors.push(`Line ${lineIndex + 1}: duplicate name "${name}"`); return }
    if (!expression) { errors.push(`Line ${lineIndex + 1}: empty expression`); return }
    seen.add(name)
    equations.push({ name, expression })
  })
  return { equations, errors }
}

/** Compute every equation column for every BOM line. */
export function applyBomEquations(equations: BomEquation[], rows: BomEquationRow[]): BomEquationResult {
  const columns = equations.map((equation) => equation.name)
  const errors: string[] = []
  const computedRows = rows.map((row) => {
    const context: Record<string, number> = { Qty: row.Qty, Mass: row.Mass, Total: row.Total }
    const values: Record<string, number | null> = {}
    for (const equation of equations) {
      try {
        const value = evaluateBomExpression(equation.expression, context)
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
