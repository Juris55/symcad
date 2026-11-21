/**
 * Shapes and pure text builders for "Report a problem".
 *
 * The renderer never sees the destination mailbox: it only sends the typed
 * fields and which attachments to include. The main process writes the bundle
 * and delivers it.
 */

/**
 * Public support group where every problem report can be posted. The link is
 * not a secret: it appears in Settings and in the report dialog, and the user
 * may replace it there (for example when the group is renewed).
 */
export const SUPPORT_WHATSAPP_URL = 'https://chat.whatsapp.com/HkyARxgulJ4IDYx6qpba1Q'

/**
 * Only WhatsApp links may be opened from the report channel. An empty or
 * invalid value falls back to the built-in group, so a typo (or a `file:` /
 * `javascript:` URL) can never redirect the report elsewhere.
 */
export function reportGroupUrl(candidate?: string, fallback = SUPPORT_WHATSAPP_URL): string {
  const value = candidate?.trim()
  if (!value) return fallback
  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase()
    if (url.protocol === 'https:' && (host === 'wa.me' || host === 'whatsapp.com' || host.endsWith('.whatsapp.com'))) return url.toString()
  } catch { /* keep the fallback */ }
  return fallback
}

/** Channel a report was prepared for. */
export type ProblemReportChannel = 'email' | 'whatsapp'

export interface ProblemReportFields {
  /** What went wrong. */
  happened: string
  /** What the user wanted to achieve. */
  expected: string
  /** Steps that reproduce it. */
  steps: string
  /** Optional reply address, typed by the user. */
  contact?: string
}

export interface ProblemReportAttachments {
  /** Window screenshots captured by the main process. */
  screenshots: boolean
  /** Last stored failure from this session. */
  lastFailure: boolean
  /** Current project as a .symcad document. */
  project: boolean
  /** Assembly and machine details (OS, CPU, GPU, memory, versions). */
  machine: boolean
}

export interface ProblemReportRequest {
  fields: ProblemReportFields
  attachments: ProblemReportAttachments
  /** Serialised current project; only used when `attachments.project`. */
  project?: { name: string; contents: string } | null
  /** Last failure text kept by the renderer. */
  lastFailure?: string
  documentName?: string
  appVersion?: string
  language?: string
  /** Form or relay URL from Settings; empty uses the built-in endpoint. */
  endpoint?: string
  /** WhatsApp group link from Settings; empty uses the built-in group. */
  group?: string
  /** `false` writes the bundle only; the default also sends it. */
  send?: boolean
}

export type ProblemReportDelivery =
  /** The relay accepted the message for delivery. */
  | 'sent'
  /** Written to disk only; sending was not requested. */
  | 'saved'
  /** The relay refuses until the mailbox owner confirms activation. */
  | 'activation'
  /** No connection: offline, DNS failure, refused port or timeout. */
  | 'offline'
  /** TLS was intercepted or the certificate could not be verified. */
  | 'blocked'
  /** The relay answered but refused the submission. */
  | 'rejected'
  /** The relay answered with a non-2xx status. */
  | 'http'
  /** The server asked to slow down (HTTP 429); try again later. */
  | 'rate'

export interface ProblemReportResult {
  ok: boolean
  /** Folder holding every collected file. */
  folder?: string
  /** Files written into the folder, relative to it. */
  files?: string[]
  /** How delivery ended; only `sent` means the relay accepted the message. */
  delivery?: ProblemReportDelivery
  /** Extra detail (HTTP status, TLS code, relay message, failure code). */
  detail?: string
  /** Channel the report was prepared for; absent means e-mail. */
  channel?: ProblemReportChannel
  /** WhatsApp group link used by the `whatsapp` channel. */
  group?: string
  /** `true` when the report text was placed on the clipboard. */
  copied?: boolean
  /** `true` when the group was opened in the system browser. */
  opened?: boolean
}

/**
 * Interpret the relay's answer. FormSubmit answers HTTP 200 with
 * `{"success":"false","message":"This form needs Activation…"}` until the
 * mailbox owner confirms the form, so the HTTP status alone proves nothing.
 */
export function classifyDeliveryResponse(status: number, body: unknown): { delivered: boolean; delivery: ProblemReportDelivery; detail?: string } {
  if (status < 200 || status >= 300) return { delivered: false, delivery: 'http', detail: `http-${status}` }
  const record = body && typeof body === 'object' ? body as Record<string, unknown> : null
  // Only the literal string "true" counts: FormSubmit reports refusals as the
  // string "false", which is truthy and must never mean delivered. Other
  // providers answer with a real boolean or `status: "success"`.
  const success = record && typeof record.success === 'string' ? record.success : ''
  const message = record ? String(record.message ?? '') : ''
  if (record?.success === true || success === 'true') return { delivered: true, delivery: 'sent' }
  if (record?.status === 'success' || record?.status === 'ok') return { delivered: true, delivery: 'sent' }
  if (/activat/i.test(message)) return { delivered: false, delivery: 'activation', detail: message.slice(0, 200) }
  return { delivered: false, delivery: 'rejected', detail: message.slice(0, 200) || 'relay-rejected' }
}

/** Map a transport failure to the message the interface shows. */
export function classifyDeliveryError(error: unknown): { delivery: ProblemReportDelivery; detail: string } {
  const typed = error as { name?: string; message?: string; cause?: { code?: string; message?: string } } | null
  const text = [typed?.name, typed?.message, typed?.cause?.code, typed?.cause?.message].filter(Boolean).join(' ')
  // A bare "fetch failed" tells the reader nothing; the reason text does.
  const message = typed?.message && typed.message !== 'fetch failed' ? typed.message : 'offline'
  const detail = String(typed?.cause?.code || message).slice(0, 160)
  if (/abort/i.test(text)) return { delivery: 'offline', detail: 'timeout' }
  return /CERT|SSL|TLS|VERIFY|SELF_SIGNED|UNABLE_TO_/i.test(text)
    ? { delivery: 'blocked', detail }
    : { delivery: 'offline', detail }
}

/** Sortable folder name: 2026-11-18_14-05-33. */
export function reportStamp(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`
}

/** Keep a user-supplied project name safe for the report folder. */
export function safeReportFileName(name: string, fallback = 'project.symcad'): string {
  const cleaned = name.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim()
  if (!cleaned) return fallback
  return cleaned.toLowerCase().endsWith('.symcad') ? cleaned : `${cleaned}.symcad`
}

export interface MachineInfoInput {
  osType: string
  osRelease: string
  osVersion: string
  arch: string
  cpus: string[]
  totalMemoryMb: number
  freeMemoryMb: number
  electron: string
  chrome: string
  node: string
  appVersion: string
  locale: string
  timezone: string
  screen: string
  gpu: string
  hostname: string
  userData: string
  packaged: boolean
}

/** Machine and assembly details, one `key: value` per line. */
export function buildMachineInfo(info: MachineInfoInput): string {
  return [
    'SymCad — machine and assembly information',
    `Generated: ${new Date().toISOString()}`,
    '',
    `SymCad version: ${info.appVersion}`,
    `Packaged build: ${info.packaged ? 'yes' : 'no'}`,
    `Operating system: ${info.osType} ${info.osRelease} (${info.osVersion})`,
    `Architecture: ${info.arch}`,
    `Host name: ${info.hostname}`,
    `CPU: ${info.cpus.join(', ') || 'unknown'}`,
    `Memory: ${info.totalMemoryMb} MB total, ${info.freeMemoryMb} MB free`,
    `Screen: ${info.screen}`,
    `GPU: ${info.gpu}`,
    `Electron: ${info.electron}`,
    `Chromium: ${info.chrome}`,
    `Node: ${info.node}`,
    `Locale: ${info.locale}`,
    `Timezone: ${info.timezone}`,
    `Profile folder: ${info.userData}`,
  ].join('\r\n')
}

/**
 * The visible report body. Written to `report.txt` and used as the message body
 * of the sent mail, so it reads on its own without the folder.
 */
export function buildReportText(input: {
  request: ProblemReportRequest
  stamp: string
  files: string[]
  machineInfo?: MachineInfoInput
}): string {
  const { request, stamp, files } = input
  const fields = request.fields
  const yes = (value: boolean) => (value ? 'included' : 'not included')
  const lines = [
    'SymCad — problem report',
    `Report: ${stamp}`,
    '',
    'What happened?',
    fields.happened.trim() || '(not filled in)',
    '',
    'What did you want to do?',
    fields.expected.trim() || '(not filled in)',
    '',
    'How to reproduce it?',
    fields.steps.trim() || '(not filled in)',
    '',
    'Reply address:',
    fields.contact?.trim() || '(not given; reply to the sender address)',
    '',
    'Attachments',
    `- Window screenshots: ${yes(request.attachments.screenshots)}`,
    `- Last failure: ${yes(request.attachments.lastFailure)}`,
    `- Project document: ${yes(request.attachments.project)}`,
    `- Assembly and machine information: ${yes(request.attachments.machine)}`,
    '',
    'Collected files',
    ...(files.length ? files.map((file) => `- ${file}`) : ['- (none)']),
    '',
    'Application',
    `- SymCad ${request.appVersion ?? 'unknown'}`,
    `- Document: ${request.documentName || '(untitled)'}`,
    `- Interface language: ${request.language ?? 'unknown'}`,
    `- Created: ${new Date().toISOString()}`,
  ]
  if (input.machineInfo) {
    lines.push('', '---', buildMachineInfo(input.machineInfo))
  }
  return lines.join('\r\n')
}
