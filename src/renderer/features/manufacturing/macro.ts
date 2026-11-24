/**
 * Macro recorder.
 *
 * The scripting API exists, but writing a script by hand means reading the API
 * while modelling. The recorder turns the commands a user already ran into the
 * matching `symcad.*` calls, so a repeated batch ("these five parts, every
 * week") becomes a script that can be edited and kept with the project.
 */
export interface MacroStep {
  command: string
  args?: Record<string, unknown>
}

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/

const literal = (value: unknown): string => {
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (value === null || value === undefined) return 'undefined'
  if (Array.isArray(value)) return `[${value.map(literal).join(', ')}]`
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, inner]) => inner !== undefined)
    .map(([key, inner]) => `${IDENTIFIER.test(key) ? key : literal(key)}: ${literal(inner)}`)
  return `{ ${entries.join(', ')} }`
}

export class MacroRecorder {
  private steps: MacroStep[] = []

  record(command: string, args?: Record<string, unknown>): void {
    if (!command.trim()) return
    this.steps.push({ command: command.trim(), args })
  }

  get length(): number { return this.steps.length }
  get list(): MacroStep[] { return this.steps.map((step) => ({ ...step })) }
  clear(): void { this.steps = [] }
  pop(): MacroStep | undefined { return this.steps.pop() }

  /** Script source, ready to paste into the Scripting tab. */
  toScript(header = '// Recorded by SymCad'): string {
    const body = this.steps.map((step) => `symcad.${step.command}(${step.args ? literal(step.args) : ''})`)
    return [header, ...body, ''].join('\n')
  }
}

export function macroToScript(steps: MacroStep[]): string {
  const recorder = new MacroRecorder()
  for (const step of steps) recorder.record(step.command, step.args)
  return recorder.toScript()
}

/** Rough syntax check so a recorded script is not saved broken. */
export function validateMacro(script: string): { ok: boolean; message?: string } {
  const open = (script.match(/\{/g) ?? []).length
  const close = (script.match(/\}/g) ?? []).length
  const parens = (script.match(/\(/g) ?? []).length
  const closes = (script.match(/\)/g) ?? []).length
  if (open !== close) return { ok: false, message: 'braces' }
  if (parens !== closes) return { ok: false, message: 'parentheses' }
  if (!script.includes('symcad.')) return { ok: false, message: 'empty' }
  return { ok: true }
}
