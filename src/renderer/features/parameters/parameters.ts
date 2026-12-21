/**
 * Named user parameters and expressions, modelled on SolidCraft's parameter
 * table: every value has a name, an expression that can use earlier (or later)
 * parameters, functions and unit suffixes, and an optional comment and group.
 *
 * The evaluator is deliberately small and dependency-free so it can be used by
 * the UI, the parameter sweep and tests without booting the renderer.
 */

export interface UserParameter {
  id: string
  name: string
  expression: string
  /** Display unit: `mm` (length), `deg` (angle) or empty (number). */
  unit?: string
  comment?: string
  group?: string
  favorite?: boolean
}

export interface ParameterEvaluation {
  /** Evaluated numeric value per parameter name. */
  values: Record<string, number>
  /** Machine readable reason per failing parameter name. */
  errors: Record<string, ParameterErrorCode>
}

export type ParameterErrorCode = 'empty' | 'invalid-name' | 'duplicate' | 'reserved' | 'syntax' | 'unknown' | 'cycle' | 'not-finite'

const RESERVED = new Set([
  'pi', 'e', 'tau', 'inf', 'nan',
  'sqrt', 'abs', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2',
  'min', 'max', 'floor', 'ceil', 'round', 'trunc', 'ln', 'log', 'log10',
  'exp', 'pow', 'hypot', 'if', 'sign', 'mod',
  'mm', 'cm', 'm', 'km', 'in', 'inch', 'ft', 'yd', 'um', 'nm', 'deg', 'rad',
])

const NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/

/** Length suffix -> millimetres. Angles are kept in degrees. */
const UNIT_SCALE: Record<string, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  km: 1_000_000,
  um: 0.001,
  nm: 0.000001,
  in: 25.4,
  inch: 25.4,
  ft: 304.8,
  yd: 914.4,
  deg: 1,
  rad: 180 / Math.PI,
}

export function isValidParameterName(name: string): boolean {
  return NAME_RE.test(name)
}

export function parameterNameProblem(name: string): ParameterErrorCode | null {
  const trimmed = name.trim()
  if (!trimmed) return 'empty'
  if (!NAME_RE.test(trimmed)) return 'invalid-name'
  if (RESERVED.has(trimmed.toLowerCase())) return 'reserved'
  return null
}

export function newParameterId(): string {
  return `param-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export function makeParameter(input: Partial<UserParameter> & { name: string; expression: string }): UserParameter {
  return {
    id: input.id || newParameterId(),
    name: input.name.trim(),
    expression: String(input.expression ?? '').trim(),
    ...(input.unit ? { unit: input.unit } : {}),
    ...(input.comment ? { comment: input.comment } : {}),
    ...(input.group ? { group: input.group } : {}),
    ...(input.favorite ? { favorite: true } : {}),
  }
}

type Token =
  | { type: 'number'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }

function tokenize(source: string): Token[] | null {
  // Normalise full-width digits and operators, and a decimal comma.
  const text = source
    .replace(/[０-９]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .replace(/[，]/g, ',')
    .replace(/．/g, '.')
    .replace(/[×✕·⋅]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/[−–]/g, '-')
    .replace(/(\d)\s*°/g, '$1 deg')
  const tokens: Token[] = []
  let index = 0
  while (index < text.length) {
    const character = text[index]
    if (/\s/.test(character)) { index += 1; continue }
    if (/[0-9.]/.test(character)) {
      let literal = ''
      while (index < text.length && /[0-9.]/.test(text[index])) literal += text[index++]
      const value = Number(literal)
      if (!Number.isFinite(value)) return null
      tokens.push({ type: 'number', value })
      continue
    }
    if (/[A-Za-z_]/.test(character)) {
      let name = ''
      while (index < text.length && /[A-Za-z0-9_]/.test(text[index])) name += text[index++]
      tokens.push({ type: 'ident', value: name })
      continue
    }
    if ('+-*/%^(),'.includes(character)) {
      tokens.push({ type: 'op', value: character })
      index += 1
      continue
    }
    if ('<>!=&|'.includes(character)) {
      const two = text.slice(index, index + 2)
      if (['<=', '>=', '==', '!=', '&&', '||'].includes(two)) {
        tokens.push({ type: 'op', value: two })
        index += 2
        continue
      }
      if (character === '=' || character === '!') return null
      tokens.push({ type: 'op', value: character })
      index += 1
      continue
    }
    return null
  }
  return tokens
}

class EvalError extends Error {
  code: ParameterErrorCode
  constructor(code: ParameterErrorCode, message = code) {
    super(message)
    this.code = code
  }
}

const FUNCTIONS: Record<string, (args: number[]) => number> = {
  sqrt: ([x]) => Math.sqrt(x),
  abs: ([x]) => Math.abs(x),
  sign: ([x]) => Math.sign(x),
  sin: ([x]) => Math.sin((x * Math.PI) / 180),
  cos: ([x]) => Math.cos((x * Math.PI) / 180),
  tan: ([x]) => Math.tan((x * Math.PI) / 180),
  asin: ([x]) => (Math.asin(x) * 180) / Math.PI,
  acos: ([x]) => (Math.acos(x) * 180) / Math.PI,
  atan: ([x]) => (Math.atan(x) * 180) / Math.PI,
  atan2: ([y, x]) => (Math.atan2(y, x) * 180) / Math.PI,
  min: (args) => Math.min(...args),
  max: (args) => Math.max(...args),
  floor: ([x]) => Math.floor(x),
  ceil: ([x]) => Math.ceil(x),
  round: ([x, digits]) => {
    const factor = 10 ** (digits ?? 0)
    return Math.round(x * factor) / factor
  },
  trunc: ([x]) => Math.trunc(x),
  ln: ([x]) => Math.log(x),
  log: ([x]) => Math.log10(x),
  log10: ([x]) => Math.log10(x),
  exp: ([x]) => Math.exp(x),
  pow: ([x, y]) => x ** y,
  hypot: (args) => Math.hypot(...args),
  mod: ([x, y]) => x % y,
  if: ([condition, whenTrue, whenFalse]) => (condition ? whenTrue : whenFalse),
}

/**
 * Evaluate one expression. `resolve` supplies parameter values; unknown names
 * raise an `unknown` error, malformed expressions a `syntax` error.
 */
export function evaluateExpression(
  expression: string,
  resolve: (name: string) => number | undefined = (name) => CONSTANTS[name],
  options: { trig?: 'deg' | 'rad' } = {},
): number {
  const tokens = tokenize(expression)
  if (!tokens || tokens.length === 0) throw new EvalError('syntax')
  let position = 0
  const peek = (): Token | undefined => tokens[position]
  const isOp = (token: Token | undefined, ...values: string[]): boolean =>
    !!token && token.type === 'op' && values.includes(token.value)
  const expectOp = (value: string) => {
    if (!isOp(peek(), value)) throw new EvalError('syntax')
    position += 1
  }

  const parsePrimary = (): number => {
    const token = peek()
    if (!token) throw new EvalError('syntax')
    if (isOp(token, '+', '-')) {
      position += 1
      const value = parsePrimary()
      return token.type === 'op' && token.value === '-' ? -value : value
    }
    if (isOp(token, '(')) {
      position += 1
      const value = parseExpression()
      expectOp(')')
      return value
    }
    if (token.type === 'number') {
      position += 1
      let value = token.value
      // An optional unit directly after the number: "10 mm", "1 in".
      const next = peek()
      if (next && next.type === 'ident') {
        const lower = next.value.toLowerCase()
        if (lower in UNIT_SCALE) {
          position += 1
          value *= UNIT_SCALE[lower]
        }
      }
      return value
    }
    if (token.type === 'ident') {
      position += 1
      const next = peek()
      if (isOp(next, '(')) {
        const lowerName = token.value.toLowerCase()
        const fn = options.trig === 'rad' ? (RAD_FUNCTIONS[lowerName] ?? FUNCTIONS[lowerName]) : FUNCTIONS[lowerName]
        if (!fn) throw new EvalError('unknown')
        position += 1
        const args: number[] = []
        if (!isOp(peek(), ')')) {
          args.push(parseExpression())
          while (isOp(peek(), ',')) {
            position += 1
            args.push(parseExpression())
          }
        }
        expectOp(')')
        const result = fn(args)
        if (!Number.isFinite(result)) throw new EvalError('not-finite')
        return result
      }
      const constant = CONSTANTS[token.value.toLowerCase()]
      if (constant !== undefined) return constant
      const value = resolve(token.value)
      if (value === undefined) throw new EvalError('unknown')
      return value
    }
    throw new EvalError('syntax')
  }

  const parsePower = (): number => {
    let base = parsePrimary()
    // A unit can also follow a parenthesised expression or a constant: pi rad.
    const unit = peek()
    if (unit && unit.type === 'ident' && unit.value.toLowerCase() in UNIT_SCALE) {
      position += 1
      base *= UNIT_SCALE[unit.value.toLowerCase()]
    }
    if (isOp(peek(), '^')) {
      position += 1
      const exponent = parsePower()
      const result = base ** exponent
      if (!Number.isFinite(result)) throw new EvalError('not-finite')
      return result
    }
    return base
  }

  const parseTerm = (): number => {
    let value = parsePower()
    while (isOp(peek(), '*', '/', '%')) {
      const operator = (peek() as { type: 'op'; value: string }).value
      position += 1
      const next = parsePower()
      if (operator === '/' && next === 0) throw new EvalError('not-finite')
      value = operator === '*' ? value * next : operator === '/' ? value / next : value % next
    }
    return value
  }

  function parseExpression(): number {
    let value = parseTerm()
    while (isOp(peek(), '+', '-')) {
      const operator = (peek() as { type: 'op'; value: string }).value
      position += 1
      const next = parseTerm()
      value = operator === '+' ? value + next : value - next
    }
    while (isOp(peek(), '<', '>', '<=', '>=', '==', '!=', '&&', '||')) {
      const operator = (peek() as { type: 'op'; value: string }).value
      position += 1
      const next = parseExpression()
      const left = value
      value = operator === '<' ? (left < next ? 1 : 0)
        : operator === '>' ? (left > next ? 1 : 0)
          : operator === '<=' ? (left <= next ? 1 : 0)
            : operator === '>=' ? (left >= next ? 1 : 0)
              : operator === '==' ? (left === next ? 1 : 0)
                : operator === '!=' ? (left !== next ? 1 : 0)
                  : operator === '&&' ? (left && next ? 1 : 0)
                    : (left || next ? 1 : 0)
    }
    return value
  }

  const result = parseExpression()
  if (position !== tokens.length) throw new EvalError('syntax')
  if (!Number.isFinite(result)) throw new EvalError('not-finite')
  return result
}

const RAD_FUNCTIONS: Record<string, (args: number[]) => number> = {
  sin: ([x]) => Math.sin(x),
  cos: ([x]) => Math.cos(x),
  tan: ([x]) => Math.tan(x),
  asin: ([x]) => Math.asin(x),
  acos: ([x]) => Math.acos(x),
  atan: ([x]) => Math.atan(x),
  atan2: ([y, x]) => Math.atan2(y, x),
}

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
}

/** Evaluate every parameter, resolving references in dependency order. */
export function evaluateParameters(parameters: UserParameter[]): ParameterEvaluation {
  const values: Record<string, number> = {}
  const errors: Record<string, ParameterErrorCode> = {}
  const byName = new Map<string, UserParameter>()
  for (const parameter of parameters) {
    const name = parameter.name.trim()
    const problem = parameterNameProblem(name)
    if (problem) {
      if (name) errors[name] = problem
      continue
    }
    if (byName.has(name)) {
      errors[name] = 'duplicate'
      continue
    }
    byName.set(name, parameter)
  }
  const visiting = new Set<string>()
  const resolved = new Set<string>()

  const resolve = (name: string): number | undefined => {
    if (resolved.has(name)) return values[name]
    const parameter = byName.get(name)
    if (!parameter) return undefined
    if (visiting.has(name)) throw new EvalError('cycle')
    if (errors[name]) throw new EvalError(errors[name])
    const expression = parameter.expression.trim()
    if (!expression) {
      errors[name] = 'empty'
      throw new EvalError('empty')
    }
    visiting.add(name)
    try {
      const value = evaluateExpression(expression, (referenced) => {
        if (byName.has(referenced)) {
          if (visiting.has(referenced)) throw new EvalError('cycle')
          return resolve(referenced)
        }
        return CONSTANTS[referenced.toLowerCase()]
      })
      values[name] = value
      resolved.add(name)
      return value
    } catch (error) {
      const code = error instanceof EvalError ? error.code : 'syntax'
      errors[name] = code
      throw error instanceof EvalError ? error : new EvalError(code)
    } finally {
      visiting.delete(name)
    }
  }

  for (const name of byName.keys()) {
    if (resolved.has(name) || errors[name]) continue
    try {
      resolve(name)
    } catch {
      // The reason is already recorded in `errors`.
    }
  }
  return { values, errors }
}

/** Evaluate with ad-hoc overrides, used by parameter sweep and variants. */
export function evaluateWithOverrides(parameters: UserParameter[], overrides: Record<string, number>): ParameterEvaluation {
  const names = new Set(parameters.map((parameter) => parameter.name))
  const withOverrides = [
    ...parameters.map((parameter) => parameter.name in overrides
      ? { ...parameter, expression: String(overrides[parameter.name]) }
      : parameter),
    ...Object.entries(overrides)
      .filter(([name]) => !names.has(name))
      .map(([name, value]) => makeParameter({ name, expression: String(value) })),
  ]
  const result = evaluateParameters(withOverrides)
  for (const [name, value] of Object.entries(overrides)) {
    if (Number.isFinite(value) && !result.errors[name]) result.values[name] = value
  }
  return result
}

/* ------------------------------------------------------------------ */
/* Import / export                                                     */
/* ------------------------------------------------------------------ */

const CSV_HEADERS = ['name', 'expression', 'unit', 'comment', 'group', 'favorite'] as const

function csvCell(value: string): string {
  // Guard spreadsheet formula injection the same way SolidCraft does.
  const safe = /^[\s']*[=+\-@]/.test(value) && !/^-?\d+(?:[.,]\d+)?$/.test(value.trim()) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function parametersToCsv(parameters: UserParameter[]): string {
  const lines = [CSV_HEADERS.join(',')]
  for (const parameter of parameters) {
    lines.push([
      csvCell(parameter.name),
      csvCell(parameter.expression),
      csvCell(parameter.unit ?? ''),
      csvCell(parameter.comment ?? ''),
      csvCell(parameter.group ?? ''),
      parameter.favorite ? 'true' : 'false',
    ].join(','))
  }
  return `${lines.join('\r\n')}\r\n`
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]
    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') { cell += '"'; index += 1 } else quoted = false
      } else cell += character
      continue
    }
    if (character === '"') { quoted = true; continue }
    if (character === ',') { row.push(cell); cell = ''; continue }
    if (character === '\r') continue
    if (character === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; continue }
    cell += character
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row) }
  return rows.filter((entry) => entry.some((value) => value.trim() !== ''))
}

export function parseParametersCsv(text: string): UserParameter[] {
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ''))
  if (!rows.length) return []
  const header = rows[0].map((cell) => cell.trim().toLowerCase())
  const hasHeader = header.includes('name') && (header.includes('expression') || header.includes('value'))
  const indexOf = (name: string) => header.indexOf(name)
  const nameIndex = hasHeader ? indexOf('name') : 0
  const expressionIndex = hasHeader ? (indexOf('expression') >= 0 ? indexOf('expression') : indexOf('value')) : 1
  const unitIndex = hasHeader ? indexOf('unit') : -1
  const commentIndex = hasHeader ? indexOf('comment') : -1
  const groupIndex = hasHeader ? indexOf('group') : -1
  const favoriteIndex = hasHeader ? indexOf('favorite') : -1
  const result: UserParameter[] = []
  for (const row of rows.slice(hasHeader ? 1 : 0)) {
    const name = (row[nameIndex] ?? '').trim()
    if (!name) continue
    let expression = (row[expressionIndex] ?? '').trim()
    if (expression.startsWith("'")) expression = expression.slice(1)
    result.push(makeParameter({
      name,
      expression,
      unit: unitIndex >= 0 ? (row[unitIndex] ?? '').trim() : undefined,
      comment: commentIndex >= 0 ? (row[commentIndex] ?? '').trim() : undefined,
      group: groupIndex >= 0 ? (row[groupIndex] ?? '').trim() : undefined,
      favorite: favoriteIndex >= 0 ? /^(true|1|yes|y)$/i.test((row[favoriteIndex] ?? '').trim()) : undefined,
    }))
  }
  return result
}

export function parametersToJson(parameters: UserParameter[]): string {
  return JSON.stringify({ format: 'symcad-parameters', version: 1, parameters }, null, 2)
}

export function parseParametersJson(text: string): UserParameter[] {
  const parsed = JSON.parse(text) as unknown
  const list = Array.isArray(parsed) ? parsed : (parsed && typeof parsed === 'object' ? (parsed as { parameters?: unknown }).parameters : null)
  if (!Array.isArray(list)) throw new Error('invalid parameters file')
  return sanitizeParameters(list) ?? []
}

/** Keep only well-formed entries so a broken file cannot crash the table. */
export function sanitizeParameters(input: unknown): UserParameter[] | undefined {
  if (!Array.isArray(input)) return undefined
  const list: UserParameter[] = []
  const seen = new Set<string>()
  for (const entry of input) {
    if (!entry || typeof entry !== 'object') continue
    const value = entry as Partial<UserParameter>
    if (typeof value.name !== 'string' || typeof value.expression !== 'string') continue
    const name = value.name.trim().slice(0, 64)
    if (!name || seen.has(name)) continue
    seen.add(name)
    list.push(makeParameter({
      id: typeof value.id === 'string' && value.id ? value.id.slice(0, 80) : undefined,
      name,
      expression: value.expression.slice(0, 500),
      unit: typeof value.unit === 'string' ? value.unit.slice(0, 16) : undefined,
      comment: typeof value.comment === 'string' ? value.comment.slice(0, 200) : undefined,
      group: typeof value.group === 'string' ? value.group.slice(0, 64) : undefined,
      favorite: value.favorite === true,
    }))
  }
  return list.length ? list : undefined
}
