/**
 * Anonymous usage statistics.
 *
 * The desktop app reports a few counters to symcad.id.lv so the developer can
 * see how many people use SymCad, which versions and features they use and how
 * long a session lasts. Nothing that identifies a person is collected: the
 * only identifier is a random installation id generated on this machine and
 * stored in `telemetry.json`; the server keeps only a one-way hash of it.
 * No file names, design contents, e-mail address, account or hardware data are
 * sent, and no IP address is stored.
 *
 * Users can switch the reports off in Settings → Privacy. When switched off
 * the counters are cleared and nothing is sent until it is enabled again.
 * Development builds stay silent unless SYMCAD_TELEMETRY_ENDPOINT points them
 * at a test server, so `npm start` runs never inflate the real statistics.
 */
import { app, BrowserWindow, net, powerMonitor } from 'electron'
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { logger } from './utils/logger'

const DEFAULT_ENDPOINT = 'https://symcad.id.lv/api/telemetry'
/** How often the wall-clock and focused-time counters advance. */
const TICK_MS = 30_000
/** Regular report interval while the app runs. */
const FLUSH_MS = 2 * 60 * 1000
/** First report shortly after launch so a short session still counts as active. */
const FIRST_FLUSH_MS = 15_000
/** A single tick never adds more than this, so sleep/hibernate time is not counted. */
const MAX_TICK_SECONDS = 120
/** A report carries at most 12 hours of time; the server accepts up to 24 hours. */
const MAX_PENDING_SECONDS = 12 * 60 * 60
const MAX_PENDING_SESSIONS = 20
const MAX_FEATURE_KEYS = 120
const MAX_FEATURE_COUNT = 100_000
const FEATURE_KEY = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,47}$/
const INSTALL_ID = /^[A-Za-z0-9_-]{16,64}$/
const LANGUAGE = /^[a-z]{2,3}(-[a-z0-9]{2,8})?$/

interface TelemetryPending {
  sessionStarts: number
  durationSec: number
  activeSec: number
  features: Record<string, number>
}

interface TelemetryState {
  version: 1
  /** Random UUID created on this machine; the only identifier sent. */
  installId: string
  /** User choice from Settings → Privacy. */
  enabled: boolean
  /** Counters collected since the last successful report. */
  pending: TelemetryPending
  lastSentAt: string
}

export interface TelemetryOptions {
  /** Folder for telemetry.json (the app's data folder). */
  folder: string
  /** Override the report address (tests and self-hosted mirrors). */
  endpoint?: string
  /** Current interface language, read when a report is built. */
  getLanguage?: () => string
}

let state: TelemetryState | null = null
let stateFile = ''
let endpoint = DEFAULT_ENDPOINT
let getLanguage: () => string = () => 'en'
/** False in unpackaged development runs, where nothing is counted or sent. */
let reportingActive = false
let started = false
let stopped = false
let tickTimer: ReturnType<typeof setInterval> | null = null
let flushTimer: ReturnType<typeof setInterval> | null = null
let firstFlushTimer: ReturnType<typeof setTimeout> | null = null
let lastTick = 0
let dirty = false
let inFlight: Promise<void> | null = null

function emptyPending(): TelemetryPending {
  return { sessionStarts: 0, durationSec: 0, activeSec: 0, features: {} }
}

function bounded(value: unknown, max: number): number {
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return 0
  return Math.min(max, Math.floor(number))
}

function cleanEndpoint(value: string | undefined): string {
  const candidate = String(value ?? '').trim()
  if (!candidate) return DEFAULT_ENDPOINT
  try {
    const url = new URL(candidate)
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.toString()
  } catch { /* fall through to the built-in address */ }
  return DEFAULT_ENDPOINT
}

function loadState(file: string): TelemetryState {
  let raw: Partial<TelemetryState> | null = null
  try {
    raw = JSON.parse(readFileSync(file, 'utf8')) as Partial<TelemetryState>
  } catch {
    raw = null
  }
  const installId = typeof raw?.installId === 'string' && INSTALL_ID.test(raw.installId) ? raw.installId : randomUUID()
  const pending = emptyPending()
  const stored = raw?.pending && typeof raw.pending === 'object' ? raw.pending : null
  if (stored) {
    pending.sessionStarts = bounded(stored.sessionStarts, MAX_PENDING_SESSIONS)
    pending.durationSec = bounded(stored.durationSec, MAX_PENDING_SECONDS)
    pending.activeSec = Math.min(pending.durationSec, bounded(stored.activeSec, MAX_PENDING_SECONDS))
    const features = stored.features && typeof stored.features === 'object' ? stored.features : {}
    for (const [key, value] of Object.entries(features)) {
      if (Object.keys(pending.features).length >= MAX_FEATURE_KEYS) break
      if (!FEATURE_KEY.test(key)) continue
      const count = bounded(value, MAX_FEATURE_COUNT)
      if (count > 0) pending.features[key] = count
    }
  }
  return {
    version: 1,
    installId,
    enabled: raw?.enabled !== false,
    pending,
    lastSentAt: typeof raw?.lastSentAt === 'string' ? raw.lastSentAt : '',
  }
}

function persist(): void {
  if (!state || !reportingActive || !stateFile) return
  try {
    mkdirSync(dirname(stateFile), { recursive: true })
    writeFileSync(stateFile, JSON.stringify(state), 'utf8')
    dirty = false
  } catch (error) {
    logger.warn('Could not persist telemetry state', error)
  }
}

/** True when the SymCad window is focused, visible and the user was not idle for a minute. */
function isUserActive(): boolean {
  let win: BrowserWindow | null = null
  try {
    win = BrowserWindow.getFocusedWindow()
  } catch {
    return false
  }
  if (!win || win.isDestroyed() || win.isMinimized() || !win.isVisible()) return false
  try {
    if (powerMonitor.getSystemIdleTime() >= 60) return false
  } catch { /* powerMonitor is unavailable before ready; treat as active then */ }
  return true
}

/** Adds the time since the last tick to the pending counters. */
function tick(): void {
  const now = Date.now()
  const delta = lastTick ? Math.min(MAX_TICK_SECONDS, Math.max(0, (now - lastTick) / 1000)) : 0
  lastTick = now
  if (!state || !reportingActive || !state.enabled) return
  if (delta > 0) {
    const pending = state.pending
    pending.durationSec = Math.min(MAX_PENDING_SECONDS, pending.durationSec + delta)
    if (isUserActive()) pending.activeSec = Math.min(pending.durationSec, pending.activeSec + delta)
    dirty = true
  }
  if (dirty) persist()
}

function restorePending(snapshot: TelemetryPending): void {
  if (!state) return
  const pending = state.pending
  pending.sessionStarts = Math.min(MAX_PENDING_SESSIONS, pending.sessionStarts + snapshot.sessionStarts)
  pending.durationSec = Math.min(MAX_PENDING_SECONDS, pending.durationSec + snapshot.durationSec)
  pending.activeSec = Math.min(pending.durationSec, pending.activeSec + snapshot.activeSec)
  for (const [key, count] of Object.entries(snapshot.features)) {
    const current = pending.features[key]
    if (current === undefined) {
      if (Object.keys(pending.features).length >= MAX_FEATURE_KEYS) continue
      pending.features[key] = Math.min(MAX_FEATURE_COUNT, count)
    } else {
      pending.features[key] = Math.min(MAX_FEATURE_COUNT, current + count)
    }
  }
}

function takePending(): TelemetryPending {
  const pending = state!.pending
  const snapshot: TelemetryPending = {
    sessionStarts: Math.round(pending.sessionStarts),
    durationSec: Math.round(pending.durationSec),
    activeSec: Math.min(Math.round(pending.durationSec), Math.round(pending.activeSec)),
    features: { ...pending.features },
  }
  state!.pending = emptyPending()
  dirty = true
  return snapshot
}

function hasData(snapshot: TelemetryPending): boolean {
  return snapshot.sessionStarts > 0 || snapshot.durationSec > 0 || snapshot.activeSec > 0 || Object.keys(snapshot.features).length > 0
}

/** Returns the HTTP status, or null when neither Chromium's net stack nor Node's fetch answered. */
async function post(payload: unknown, timeoutMs: number): Promise<number | null> {
  const send = async (fetcher: (url: string, init: RequestInit) => Promise<Response>): Promise<number> => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const response = await fetcher(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      })
      await response.text().catch(() => '')
      return response.status
    } finally {
      clearTimeout(timer)
    }
  }
  try {
    return await send((url, init) => net.fetch(url, init) as unknown as Promise<Response>)
  } catch {
    try {
      return await send((url, init) => fetch(url, init))
    } catch {
      return null
    }
  }
}

async function flushOnce(final: boolean): Promise<void> {
  if (!state || !reportingActive) return
  tick()
  if (!state.enabled) return
  const snapshot = takePending()
  persist()
  if (!hasData(snapshot)) return
  const language = String(getLanguage()).toLowerCase()
  const payload = {
    v: 1,
    installId: state.installId,
    appVersion: app.getVersion(),
    os: process.platform,
    arch: process.arch,
    language: LANGUAGE.test(language) ? language : 'en',
    sessionStarts: snapshot.sessionStarts,
    durationSec: snapshot.durationSec,
    activeSec: snapshot.activeSec,
    features: snapshot.features,
  }
  const status = await post(payload, final ? 3500 : 10_000)
  if (status !== null && status >= 200 && status < 300) {
    state.lastSentAt = new Date().toISOString()
    persist()
    return
  }
  // A refused payload (400/413) would fail again; only network errors, 429 and
  // server errors are worth keeping for the next report.
  if (status !== null && status >= 400 && status < 500 && status !== 429) return
  if (!state || !state.enabled) return
  restorePending(snapshot)
  persist()
}

/** Send the pending counters now. Safe to call at any time; failures are kept for the next try. */
export function flushTelemetry(final = false): Promise<void> {
  if (!state || !reportingActive) return Promise.resolve()
  if (inFlight) {
    return final ? inFlight.then(() => flushTelemetry(true)) : inFlight
  }
  inFlight = flushOnce(final)
    .catch(() => undefined)
    .finally(() => { inFlight = null })
  return inFlight
}

/** Start counting: load telemetry.json, count this session and schedule reports. */
export function startTelemetry(options: TelemetryOptions): void {
  if (started) return
  started = true
  stopped = false
  stateFile = join(options.folder, 'telemetry.json')
  endpoint = cleanEndpoint(options.endpoint ?? process.env.SYMCAD_TELEMETRY_ENDPOINT)
  if (options.getLanguage) getLanguage = options.getLanguage
  const envEndpoint = Boolean(process.env.SYMCAD_TELEMETRY_ENDPOINT?.trim())
  reportingActive = (app.isPackaged || envEndpoint || process.env.SYMCAD_TELEMETRY_FORCE === '1') && process.env.SYMCAD_NO_TELEMETRY !== '1'
  state = loadState(stateFile)
  if (!reportingActive) return
  if (state.enabled) state.pending.sessionStarts = Math.min(MAX_PENDING_SESSIONS, state.pending.sessionStarts + 1)
  lastTick = Date.now()
  dirty = true
  persist()
  tickTimer = setInterval(() => tick(), TICK_MS)
  firstFlushTimer = setTimeout(() => { void flushTelemetry() }, FIRST_FLUSH_MS)
  flushTimer = setInterval(() => { void flushTelemetry() }, FLUSH_MS)
}

/** Stop the timers and send the last counters (used while quitting). */
export async function stopTelemetry(): Promise<void> {
  if (stopped) return
  stopped = true
  if (tickTimer) { clearInterval(tickTimer); tickTimer = null }
  if (flushTimer) { clearInterval(flushTimer); flushTimer = null }
  if (firstFlushTimer) { clearTimeout(firstFlushTimer); firstFlushTimer = null }
  await flushTelemetry(true)
}

/** Whether anonymous statistics are currently enabled (true before startTelemetry). */
export function getTelemetryEnabled(): boolean {
  return state ? state.enabled : true
}

/** Turn anonymous statistics on or off. Disabling clears whatever was collected but not sent yet. */
export function setTelemetryEnabled(enabled: boolean): void {
  if (!state) return
  const next = Boolean(enabled)
  const changed = state.enabled !== next
  state.enabled = next
  lastTick = Date.now()
  if (changed) {
    state.pending = emptyPending()
    // Enabling mid-session starts counting from now; the current session counts once.
    if (next && reportingActive) state.pending.sessionStarts = 1
    dirty = true
  }
  if (reportingActive) persist()
}

/** Count one command/feature use. Only a short fixed key is accepted; nothing else is sent. */
export function trackTelemetryFeature(key: unknown): void {
  if (!state || !reportingActive || !state.enabled) return
  if (typeof key !== 'string' || !FEATURE_KEY.test(key)) return
  const features = state.pending.features
  const current = features[key]
  if (current === undefined) {
    if (Object.keys(features).length >= MAX_FEATURE_KEYS) return
    features[key] = 1
  } else {
    features[key] = Math.min(MAX_FEATURE_COUNT, current + 1)
  }
  dirty = true
}
