import { app } from 'electron'
import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { LogLevelName } from '../../shared/ipc'

const order: Record<LogLevelName, number> = { error: 0, warn: 1, info: 2, debug: 3 }
let currentLevel: LogLevelName = 'info'

export function setLogLevel(level: LogLevelName) {
  currentLevel = level
  write('info', `Log level set to ${level}`)
}

function describe(details: unknown): string {
  if (details === undefined) return ''
  if (typeof details === 'string') return ` ${details}`
  if (details instanceof Error) return ` ${details.message}`
  try {
    return ` ${JSON.stringify(details)}`
  } catch {
    return ` ${String(details)}`
  }
}

function write(level: LogLevelName, message: string, details?: unknown) {
  if (order[level] > order[currentLevel]) return
  const line = `${new Date().toISOString()} [${level.toUpperCase()}] ${message}${describe(details)}\n`
  if (level === 'error') console.error(line.trimEnd())
  else if (level === 'warn') console.warn(line.trimEnd())
  else if (level === 'debug') console.debug(line.trimEnd())
  else console.info(line.trimEnd())
  const directory = app.getPath('userData')
  // `symcad.log` is blocked on this profile (EPERM on open, even for a fresh
  // file), while other names in the same folder write fine.
  const target = join(directory, 'symcad-app.log')
  try {
    mkdirSync(directory, { recursive: true })
    // Windows returns EPERM while another handle (a second instance, an
    // antivirus scan) still holds the file, so a short retry is worth it.
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        appendFileSync(target, line, 'utf8')
        return
      } catch (error) {
        if (attempt === 3) throw error
        const until = Date.now() + 25 * (attempt + 1)
        while (Date.now() < until) { /* wait for the other handle to close */ }
      }
    }
  } catch (error) {
    // A read-only profile must never take the app down: keep the console copy.
    console.error('Unable to persist SymCad log entry:', error)
  }
}

export const logger = {
  info: (message: string, details?: unknown) => write('info', message, details),
  warn: (message: string, details?: unknown) => write('warn', message, details),
  error: (message: string, details?: unknown) => write('error', message, details),
  debug: (message: string, details?: unknown) => write('debug', message, details),
}
