/** Design properties and the export file-name template (SolidCraft-style). */

export interface DocumentMetadata {
  partNumber?: string
  revision?: string
  author?: string
  organization?: string
  description?: string
  license?: string
}

const LIMITS: Record<keyof DocumentMetadata, number> = {
  partNumber: 80, revision: 40, author: 120, organization: 160, description: 500, license: 120,
}

const KEYS: (keyof DocumentMetadata)[] = ['partNumber', 'revision', 'author', 'organization', 'description', 'license']

export function sanitizeDocumentMetadata(input: unknown): DocumentMetadata | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined
  const raw = input as Record<string, unknown>
  const result: DocumentMetadata = {}
  for (const key of KEYS) {
    const value = raw[key]
    if (typeof value === 'string' && value.trim()) result[key] = value.trim().slice(0, LIMITS[key])
  }
  return Object.keys(result).length ? result : undefined
}

export interface ExportNameContext {
  design?: string
  body?: string
  source?: string
  metadata?: DocumentMetadata
}

const RESERVED_DEVICE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i

/**
 * Expand an export file-name template. Unknown braces stay as typed; a design
 * property that is not set is left out. The result is safe on every system.
 */
export function formatExportName(template: string | undefined, context: ExportNameContext): string {
  const meta = context.metadata ?? {}
  const values: Record<string, string> = {
    design: context.design ?? '',
    body: context.body ?? '',
    source: context.source ?? '',
    part_number: meta.partNumber ?? '',
    revision: meta.revision ?? '',
    author: meta.author ?? '',
    organization: meta.organization ?? '',
    description: meta.description ?? '',
    license: meta.license ?? '',
  }
  const source = (template ?? '').trim() || '{design}'
  let name = source.replace(/\{([a-z_]+)\}/g, (whole, key: string) => (key in values ? values[key] : whole))
  name = name
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/_+/g, '_')
    .replace(/^[\s._-]+|[\s.]+$/g, '')
  if (RESERVED_DEVICE.test(name)) name = `_${name}`
  if (name.length > 200) name = name.slice(0, 200).replace(/[\s.]+$/g, '')
  if (!name) name = context.design || context.body || 'symcad'
  return name
}

/** Values shown in the settings help for the template placeholders. */
export const EXPORT_NAME_PLACEHOLDERS = [
  '{design}', '{body}', '{source}', '{part_number}', '{revision}', '{author}', '{organization}', '{description}', '{license}',
]
