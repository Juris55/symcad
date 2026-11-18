/**
 * Tiny calculator for sketch dimensions.
 *
 * Users type arithmetic instead of a final number: `2-5`, `4+7`, `6x8`, `7:3`,
 * `(12+8)/2`, `2.5*4`. A comma is accepted as the decimal separator, and the
 * usual `×`, `÷`, `·` characters are normalised to `*` and `/`.
 */

const normalise = (input: string): string => input
  .replace(/,/g, '.')
  .replace(/[×✕·⋅]/g, '*')
  .replace(/[÷]/g, '/')
  .replace(/:/g, '/')
  .replace(/[xX]/g, '*')
  .replace(/\s+/g, '')
  // A typed unit is not part of the calculation: "50 mm" and "30°" are sizes.
  .replace(/(mm|cm|in|°|")/gi, '')

/** Tokens: numbers, operators, parentheses. */
type Token = { type: 'number'; value: number } | { type: 'op'; value: string }

function tokenize(source: string): Token[] | null {
  const tokens: Token[] = []
  let index = 0
  while (index < source.length) {
    const character = source[index]
    if (/[0-9.]/.test(character)) {
      let literal = ''
      while (index < source.length && /[0-9.]/.test(source[index])) literal += source[index++]
      const value = Number(literal)
      if (!Number.isFinite(value)) return null
      tokens.push({ type: 'number', value })
      continue
    }
    if ('+-*/()'.includes(character)) {
      tokens.push({ type: 'op', value: character })
      index += 1
      continue
    }
    // A leading sign is handled by the parser, everything else is invalid.
    return null
  }
  return tokens
}

/** Recursive-descent parser: expression → term → factor. */
export function evaluateExpression(input: string): number | null {
  const source = normalise(input)
  if (!source) return null
  const tokens = tokenize(source)
  if (!tokens || !tokens.length) return null

  let position = 0
  const peek = (): Token | undefined => tokens[position]
  const isOp = (token: Token | undefined, ...values: string[]) =>
    !!token && token.type === 'op' && values.includes(token.value)

  const parseFactor = (): number | null => {
    const token = peek()
    if (!token) return null
    if (isOp(token, '-', '+')) {
      position += 1
      const value = parseFactor()
      if (value === null) return null
      return token.type === 'op' && token.value === '-' ? -value : value
    }
    if (isOp(token, '(')) {
      position += 1
      const value = parseExpression()
      if (value === null || !isOp(peek(), ')')) return null
      position += 1
      return value
    }
    if (token.type === 'number') {
      position += 1
      return token.value
    }
    return null
  }

  const parseTerm = (): number | null => {
    let value = parseFactor()
    if (value === null) return null
    while (isOp(peek(), '*', '/')) {
      const operator = (peek() as { type: 'op'; value: string }).value
      position += 1
      const next = parseFactor()
      if (next === null) return null
      value = operator === '*' ? value * next : next === 0 ? NaN : value / next
    }
    return value
  }

  const parseExpression = (): number | null => {
    let value = parseTerm()
    if (value === null) return null
    while (isOp(peek(), '+', '-')) {
      const operator = (peek() as { type: 'op'; value: string }).value
      position += 1
      const next = parseTerm()
      if (next === null) return null
      value = operator === '+' ? value + next : value - next
    }
    return value
  }

  const result = parseExpression()
  if (result === null || position !== tokens.length || !Number.isFinite(result)) return null
  return result
}

/** Parse a value; an empty or invalid expression falls back to `fallback`. */
export function evaluateOrDefault(input: string, fallback: number): number {
  const value = evaluateExpression(input)
  return value === null ? fallback : value
}
