/**
 * Local, Git-style document history.
 *
 * SymCad is local-first, so revisions live in the browser profile of the app
 * (same place as the settings), not in a cloud. A snapshot is the saved
 * `.symcad` text plus a label; comparing two snapshots lists what changed, and
 * restoring writes the old text back. Large documents are pruned by total size
 * so the store cannot fill its quota silently.
 */
export interface SnapshotSummary {
  name: string
  meshes: number
  triangles: number
  sketches: number
  configurations: number
  bytes: number
  part: Record<string, number>
}

export interface HistorySnapshot {
  id: string
  label: string
  savedAt: string
  contents: string
  summary: SnapshotSummary
}

const MAX_TOTAL_BYTES = 3_500_000
const MAX_SNAPSHOTS = 20
const PART_DIMENSION_KEYS = ['width', 'depth', 'height', 'holeDiameter', 'holeSpacing'] as const

function trianglesOfBuffer(base64?: string): number {
  if (!base64) return 0
  // A position buffer is 3 floats per vertex, three vertices per triangle.
  const bytes = Math.floor((base64.length * 3) / 4)
  return Math.max(0, Math.round(bytes / 36))
}

export function summarizeDocument(contents: string): SnapshotSummary {
  try {
    const document = JSON.parse(contents) as {
      name?: string
      part?: Record<string, unknown>
      sketches?: unknown[]
      configurations?: unknown[]
      meshes?: Array<{ geometry?: { position?: string } }>
    }
    const meshes = document.meshes ?? []
    const triangles = meshes.reduce((total, mesh) => total + trianglesOfBuffer(mesh.geometry?.position), 0)
    const part: Record<string, number> = {}
    for (const key of PART_DIMENSION_KEYS) {
      const value = document.part?.[key]
      if (typeof value === 'number' && Number.isFinite(value)) part[key] = value
    }
    return {
      name: String(document.name ?? 'SymCad'),
      meshes: meshes.length,
      triangles,
      sketches: Array.isArray(document.sketches) ? document.sketches.length : 0,
      configurations: Array.isArray(document.configurations) ? document.configurations.length : 0,
      bytes: contents.length,
      part,
    }
  } catch {
    return { name: 'SymCad', meshes: 0, triangles: 0, sketches: 0, configurations: 0, bytes: contents.length, part: {} }
  }
}

export type SnapshotChangeKind = 'meshes' | 'triangles' | 'sketches' | 'configurations' | 'part' | 'geometry'

export interface SnapshotChange {
  kind: SnapshotChangeKind
  key?: string
  before?: string
  after?: string
}

/** Serialized documents carry a save timestamp; it must not count as a geometry change. */
function comparableContents(contents: string): string {
  try {
    const parsed = JSON.parse(contents) as Record<string, unknown>
    if (parsed && typeof parsed === 'object') {
      delete parsed.savedAt
      return JSON.stringify(parsed)
    }
  } catch { /* older or foreign text is compared as-is */ }
  return contents
}

/** Structured differences between two snapshots, ready for localized labels. */
export function compareSnapshotChanges(first: HistorySnapshot, second: HistorySnapshot): SnapshotChange[] {
  const changes: SnapshotChange[] = []
  const a = first.summary
  const b = second.summary
  const counts: Array<['meshes' | 'triangles' | 'sketches' | 'configurations', number, number]> = [
    ['meshes', a.meshes, b.meshes],
    ['triangles', a.triangles, b.triangles],
    ['sketches', a.sketches, b.sketches],
    ['configurations', a.configurations, b.configurations],
  ]
  for (const [kind, before, after] of counts) {
    if (before !== after) changes.push({ kind, before: String(before), after: String(after) })
  }
  const dimensionKeys = new Set<string>(PART_DIMENSION_KEYS)
  const keys = new Set([...Object.keys(a.part), ...Object.keys(b.part)].filter((key) => dimensionKeys.has(key)))
  for (const key of keys) {
    const before = a.part[key]
    const after = b.part[key]
    if (before !== after) changes.push({ kind: 'part', key, before: before === undefined ? '—' : String(before), after: after === undefined ? '—' : String(after) })
  }
  if (!changes.length && comparableContents(first.contents) !== comparableContents(second.contents)) changes.push({ kind: 'geometry' })
  return changes
}

/** Human-readable changes between two snapshots, in English for logs and tests. */
export function compareSnapshots(first: HistorySnapshot, second: HistorySnapshot): string[] {
  return compareSnapshotChanges(first, second).map((change) => {
    switch (change.kind) {
      case 'meshes': return `meshes: ${change.before} → ${change.after}`
      case 'triangles': return `triangles: ${change.before} → ${change.after}`
      case 'sketches': return `sketches: ${change.before} → ${change.after}`
      case 'configurations': return `configurations: ${change.before} → ${change.after}`
      case 'part': return `${change.key}: ${change.before} → ${change.after}`
      default: return 'geometry updated, sizes unchanged'
    }
  })
}

interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

/** Snapshot store for one document key. */
export class LocalHistory {
  private key: string
  private storage: StorageLike | null

  constructor(documentName: string, storage: StorageLike | null = defaultStorage()) {
    this.key = `symcad-history:${encodeURIComponent(documentName.slice(0, 120))}`
    this.storage = storage
  }

  list(): HistorySnapshot[] {
    if (!this.storage) return []
    try {
      const parsed = JSON.parse(this.storage.getItem(this.key) ?? '[]') as HistorySnapshot[]
      return Array.isArray(parsed) ? parsed.filter((entry) => typeof entry?.contents === 'string') : []
    } catch {
      return []
    }
  }

  /** Save a labelled checkpoint; identical content is not stored twice. */
  add(label: string, contents: string): HistorySnapshot | null {
    if (!this.storage) return null
    const snapshots = this.list()
    if (snapshots[0] && snapshots[0].contents === contents) return snapshots[0]
    const snapshot: HistorySnapshot = {
      id: `rev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      label: label.trim().slice(0, 60) || 'Checkpoint',
      savedAt: new Date().toISOString(),
      contents,
      summary: summarizeDocument(contents),
    }
    const next = prune([snapshot, ...snapshots])
    if (!this.write(next)) return null
    return snapshot
  }

  remove(id: string): HistorySnapshot[] {
    const next = this.list().filter((snapshot) => snapshot.id !== id)
    this.write(next)
    return next
  }

  restore(id: string): HistorySnapshot | null {
    return this.list().find((snapshot) => snapshot.id === id) ?? null
  }

  private write(snapshots: HistorySnapshot[]): boolean {
    if (!this.storage) return false
    try {
      this.storage.setItem(this.key, JSON.stringify(snapshots))
      return true
    } catch {
      // Quota exceeded: keep only the newest few and try once more.
      try {
        this.storage.setItem(this.key, JSON.stringify(snapshots.slice(0, 3)))
        return true
      } catch {
        return false
      }
    }
  }
}

/** Drop the oldest snapshots until both the count and byte limits fit. */
export function prune(snapshots: HistorySnapshot[]): HistorySnapshot[] {
  const list = snapshots.slice(0, MAX_SNAPSHOTS)
  let total = list.reduce((sum, snapshot) => sum + snapshot.contents.length, 0)
  while (list.length > 1 && total > MAX_TOTAL_BYTES) {
    const removed = list.pop()
    total -= removed?.contents.length ?? 0
  }
  return list
}
