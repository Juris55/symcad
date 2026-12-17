import type { FeatureOp } from './featureTree'

/**
 * Configurations and design tables.
 *
 * One document can hold several variations of the same part. A configuration
 * stores generator parameters (and optional per-feature overrides, keyed by the
 * stable feature id rather than an index), so switching is one click and does
 * not duplicate the file. A design table is the same data as CSV.
 */
export interface PartConfiguration {
  id: string
  name: string
  params: Record<string, number>
  meta?: Record<string, string>
  /** Per-feature parameter overrides, keyed by FeatureOp.id. */
  features?: Record<string, Record<string, number>>
  notes?: string
}

const cleanName = (name: string) => name.trim().slice(0, 60) || 'Configuration'

export function newConfiguration(
  name: string,
  params: Record<string, number>,
  meta: Record<string, string> = {},
  features: Record<string, Record<string, number>> = {},
): PartConfiguration {
  return {
    id: `cfg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName(name),
    params: { ...params },
    ...(Object.keys(meta).length ? { meta: { ...meta } } : {}),
    ...(Object.keys(features).length ? { features: structuredClone(features) } : {}),
  }
}

/** Apply a configuration's feature overrides to a feature tree. */
export function configurationOps(ops: FeatureOp[], configuration: PartConfiguration): FeatureOp[] {
  if (!configuration.features) return ops.map((op) => ({ ...op, params: { ...op.params } }))
  return ops.map((op) => {
    const override = configuration.features?.[op.id]
    return override ? { ...op, params: { ...op.params, ...override } } : { ...op, params: { ...op.params } }
  })
}

export interface ConfigurationDiff { key: string; from: string; to: string }

/** What differs between two configurations, for the compare row. */
export function configurationDiff(first: PartConfiguration, second: PartConfiguration): ConfigurationDiff[] {
  const keys = new Set([...Object.keys(first.params), ...Object.keys(second.params), ...Object.keys(first.meta ?? {}), ...Object.keys(second.meta ?? {})])
  const differences: ConfigurationDiff[] = []
  for (const key of keys) {
    const a = first.params[key] ?? first.meta?.[key]
    const b = second.params[key] ?? second.meta?.[key]
    if (String(a ?? '—') !== String(b ?? '—')) differences.push({ key, from: String(a ?? '—'), to: String(b ?? '—') })
  }
  if (first.name !== second.name) differences.unshift({ key: 'name', from: first.name, to: second.name })
  return differences
}

/** CSV design table; numbers use a dot so any spreadsheet can read it back. */
export function designTableCsv(configurations: PartConfiguration[], nameHeader = 'name'): string {
  const keys = [...new Set(configurations.flatMap((configuration) => Object.keys(configuration.params)))].sort()
  const header = [nameHeader, ...keys].join(',')
  const rows = configurations.map((configuration) => [
    `"${configuration.name.replace(/"/g, '""')}"`,
    ...keys.map((key) => String(configuration.params[key] ?? '')),
  ].join(','))
  return [header, ...rows, ''].join('\r\n')
}

/** Parse a design table back into configurations. */
export function parseDesignTableCsv(csv: string): PartConfiguration[] {
  const lines = csv.replace(/\r/g, '').split('\n').map((line) => line.trim()).filter(Boolean)
  if (lines.length < 2) return []
  const split = (line: string): string[] => {
    const values: string[] = []
    let current = ''
    let quoted = false
    for (const character of line) {
      if (character === '"') quoted = !quoted
      else if (character === ',' && !quoted) { values.push(current); current = '' }
      else current += character
    }
    values.push(current)
    return values.map((value) => value.trim())
  }
  const header = split(lines[0])
  const configurations: PartConfiguration[] = []
  for (const line of lines.slice(1)) {
    const values = split(line)
    const params: Record<string, number> = {}
    for (let index = 1; index < header.length; index += 1) {
      const value = Number(values[index])
      if (Number.isFinite(value) && values[index] !== '') params[header[index]] = value
    }
    configurations.push(newConfiguration(values[0] || `Variant ${configurations.length + 1}`, params))
  }
  return configurations
}
