import type { BufferGeometry } from 'three'
import { buildGeneratedPart } from '../geometry/standardParts'
import { sheetMetalDxf } from '../geometry/sheetMetal'
import { buildErgonomicHandle } from '../geometry/surfacing'
import { planCam, toGcode, type CamOptions, type PostKind } from '../manufacturing/cam'
import { flatPattern, flatPatternDxf, type FlatOptions } from '../manufacturing/sheetFlat'
import { DEFAULT_NEST, nestParts, nestToDxf, type NestOptions } from '../manufacturing/nesting'
import { estimateQuote, type QuoteInput } from '../manufacturing/costing'

/**
 * SymCad scripting API.
 *
 * A script is plain JavaScript evaluated in the renderer, with a small `symcad`
 * object that creates geometry, sheet-metal DXF files and CSV files. It is the
 * automation path for "read a table, build fifty variants, save the DXFs"
 * without a separate Python runtime — scripts are trusted local files, so they
 * run with the app's own privileges and are clearly not sandboxed.
 */
export interface ScriptMesh { name: string; geometry: BufferGeometry }
export interface ScriptFile { name: string; contents: string }
export interface ScriptResult {
  meshes: ScriptMesh[]
  files: ScriptFile[]
  logs: string[]
  error?: string
}

const MAX_MESHES = 200

/** Parse a small CSV table into row objects (numbers when they look numeric). */
export function parseTable(csv: string): Array<Record<string, string | number>> {
  const lines = csv.replace(/\r/g, '').split('\n').filter((line) => line.trim())
  if (!lines.length) return []
  const split = (line: string) => {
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
  return lines.slice(1).map((line) => {
    const values = split(line)
    const row: Record<string, string | number> = {}
    header.forEach((key, index) => {
      const raw = values[index] ?? ''
      const numeric = Number(raw.replace(',', '.'))
      row[key] = raw !== '' && Number.isFinite(numeric) ? numeric : raw
    })
    return row
  })
}

export const EXAMPLE_SCRIPT = `// Bracket family from a table — writes one DXF per row.
const rows = symcad.table(\`name,width,height,thickness
Bracket S,60,40,2
Bracket M,90,55,3
Bracket L,120,70,4\`)

for (const row of rows) {
  const params = {
    width: row.width,
    depth: 40,
    flangeHeight: row.height,
    thickness: row.thickness,
  }
  symcad.bracket(row.name, params)
  symcad.dxf(row.name, params)
}

symcad.log('Built ' + rows.length + ' brackets')
`

/** Ready-made scripts shown in the script library. */
export const SCRIPT_EXAMPLES: { id: string; titleKey: string; code: string }[] = [
  { id: 'brackets', titleKey: 'adv_script_example_1', code: EXAMPLE_SCRIPT },
  {
    id: 'bolts',
    titleKey: 'adv_script_example_2',
    code: `// Bolt set from a table — one body per size.
const rows = symcad.table(\`name,diameter,length
M6x20,6,20
M8x30,8,30
M10x40,10,40\`)

for (const row of rows) {
  symcad.bolt(row.name, { diameter: row.diameter, length: row.length })
}

symcad.log('Built ' + rows.length + ' bolts')
`,
  },
  {
    id: 'plates',
    titleKey: 'adv_script_example_3',
    code: `// Grid of plates — 3 columns and 2 rows.
for (let column = 0; column < 3; column += 1) {
  for (let row = 0; row < 2; row += 1) {
    symcad.box('Plate ' + (column + 1) + '-' + (row + 1), { width: 60, height: 8, depth: 40 })
  }
}

symcad.log('Built 6 plates')
`,
  },
  {
    id: 'nesting',
    titleKey: 'adv_script_example_4',
    code: `// Flat pattern of a folded strip and a nesting plan for two plates.
const flatLength = symcad.flat('Bracket', { profile: 'U', legA: 60, legB: 40, width: 200, thickness: 2 })
const placed = symcad.nest('Nest', \`name,width,depth,qty
Plate,120,80,4
Cover,90,60,2\`, { sheetWidth: 1000, sheetDepth: 500 })

symcad.log('Flat length: ' + flatLength + ' mm, placed: ' + placed)
`,
  },
]

/** Run one script and collect its meshes and files. */
export function runScript(code: string): ScriptResult {
  const meshes: ScriptMesh[] = []
  const files: ScriptFile[] = []
  const logs: string[] = []
  const add = (name: string, geometry: BufferGeometry) => {
    if (meshes.length >= MAX_MESHES) throw new Error(`The script tried to create more than ${MAX_MESHES} bodies.`)
    meshes.push({ name: String(name).slice(0, 120) || 'Scripted body', geometry })
    return meshes.length
  }
  const api = {
    log: (...values: unknown[]) => { logs.push(values.map((value) => String(value)).join(' ')) },
    table: (csv: string) => parseTable(String(csv)),
    box: (name: string, params: Record<string, number> = {}) => add(name, buildGeneratedPart('box', params)),
    cylinder: (name: string, params: Record<string, number> = {}) => add(name, buildGeneratedPart('cylinder', params)),
    sphere: (name: string, params: Record<string, number> = {}) => add(name, buildGeneratedPart('sphere', params)),
    bolt: (name: string, params: Record<string, number> = {}) => add(name, buildGeneratedPart('bolt', params, { head: 'hex' })),
    gear: (name: string, params: Record<string, number> = {}) => add(name, buildGeneratedPart('gear', params, { type: 'spur' })),
    bracket: (name: string, params: Record<string, number> = {}) => add(name, buildGeneratedPart('sheetMetalBracket', params)),
    handle: (name: string, params: Record<string, number> = {}) => add(name, buildErgonomicHandle(params)),
    dxf: (name: string, params: Record<string, number> = {}) => {
      files.push({ name: `${name}.dxf`, contents: sheetMetalDxf(params, name) })
      return name
    },
    file: (name: string, contents: string) => {
      files.push({ name: String(name), contents: String(contents) })
      return name
    },
    /** Flat pattern of a folded strip; writes the DXF and returns the flat length. */
    flat: (name: string, params: Partial<FlatOptions> = {}) => {
      const pattern = flatPattern({
        profile: 'U', legA: 60, legB: 40, width: 200, thickness: 2, radius: 2, angle: 90, material: 'steel', ...params,
      } as FlatOptions)
      files.push({ name: `${name}-flat.dxf`, contents: flatPatternDxf(pattern) })
      return pattern.totalLength
    },
    /** Nest a parts table onto sheets; writes the nesting DXF and returns the placement count. */
    nest: (name: string, csv: string, params: Partial<NestOptions> = {}) => {
      const options: NestOptions = { ...DEFAULT_NEST, ...params }
      const parts = parseTable(csv).map((row, index) => ({
        id: `part-${index + 1}`,
        name: String(row.name ?? `Part ${index + 1}`),
        width: Number(row.width) || 10,
        depth: Number(row.depth) || 10,
        quantity: Number(row.qty) || 1,
      }))
      const result = nestParts(parts, options)
      files.push({ name: `${name}.dxf`, contents: nestToDxf(result, options) })
      return result.placements.length
    },
    /** 2.5D program of a rectangular blank; writes the G-code file and returns its minutes. */
    cam: (name: string, params: Record<string, number> = {}, options: Partial<CamOptions> = {}) => {
      const geometry = buildGeneratedPart('box', params)
      const job = planCam([{ name, geometry }], {
        toolId: 'd6', materialId: 'aluminum', post: 'grbl', stepdown: 1.5, stepover: 0.45,
        ...options,
        stock: options.stock ?? { width: 100, depth: 100, top: 0, bottom: -10 },
        ops: options.ops ?? { face: true, contour: true, drill: true },
      })
      const post: PostKind = options.post ?? 'grbl'
      files.push({ name: `${name}.nc`, contents: toGcode(job, post, name).text })
      return job.stats.minutes
    },
    /** Cost estimate for a part, using the same model as the Cost tab. */
    quote: (params: Partial<QuoteInput> = {}) => estimateQuote({
      material: 'steel', massKg: 1, camMinutes: 10, laserMetres: 1, quantity: 1, setupMinutes: 15, ...params,
    }),
  }
  try {
    // Deliberately not sandboxed: scripts are local trusted automation.
    const runner = new Function('symcad', `'use strict';\n${code}`)
    runner(api)
    return { meshes, files, logs }
  } catch (error) {
    return { meshes, files, logs, error: error instanceof Error ? error.message : String(error) }
  }
}
