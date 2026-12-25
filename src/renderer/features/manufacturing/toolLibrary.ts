/**
 * Tool library for furniture CNC work.
 *
 * The set is the one a cabinet shop actually keeps in the changer: a
 * compression bit for melamine, up- and down-cut spirals, a surfacing cutter, a
 * V-bit for engraving and mitres, a slot cutter for Lamello biscuits, the
 * hardware drills (5 mm system holes, 8 mm dowels, 35 mm hinge cups, 3 mm
 * screw holes, 15 mm cam housings, 7 mm confirmat) and a laser head.
 *
 * Every tool carries a T number, a usable rpm range, a chip load and the
 * materials it is meant for, so the CAM layer can pick a tool per operation and
 * write a real tool change into the program.
 */
import { gcodeT } from './gcodeText'

export type ToolKind =
  | 'endmill' | 'compression' | 'vbit' | 'slot' | 'cove' | 'roundover'
  | 'ballnose' | 'drill' | 'hinge' | 'countersink' | 'laser'

export interface ToolSpec {
  id: string
  /** Tool number in the changer, T1… */
  number: number
  name: string
  kind: ToolKind
  /** Cutting diameter, mm. */
  diameter: number
  flutes: number
  /** Reference depth of cut per pass, mm. */
  maxDepth: number
  rpm: [number, number]
  /** Chip load per tooth at the reference material, mm. */
  feedPerTooth: number
  /** Plunge as a fraction of the feed. */
  plungeFactor: number
  /** Material groups the tool is meant for. */
  groups: Array<'wood' | 'panel' | 'plastic' | 'metal'>
  /** Also usable in sheet nesting of that material. */
  notes?: string
}

export const TOOLS: ToolSpec[] = [
  { id: 't1-comp6', number: 1, name: 'Ø6 compression', kind: 'compression', diameter: 6, flutes: 2, maxDepth: 6, rpm: [12000, 24000], feedPerTooth: 0.06, plungeFactor: 0.35, groups: ['panel', 'wood'], notes: 'clean both faces' },
  { id: 't2-up3', number: 2, name: 'Ø3.175 upcut', kind: 'endmill', diameter: 3.175, flutes: 2, maxDepth: 3, rpm: [16000, 24000], feedPerTooth: 0.04, plungeFactor: 0.3, groups: ['panel', 'wood', 'plastic'] },
  { id: 't3-down6', number: 3, name: 'Ø6 downcut', kind: 'endmill', diameter: 6, flutes: 2, maxDepth: 4, rpm: [14000, 24000], feedPerTooth: 0.05, plungeFactor: 0.3, groups: ['panel', 'wood'], notes: 'no tear-out on the top face' },
  { id: 't4-face32', number: 4, name: 'Ø32 surfacing', kind: 'endmill', diameter: 32, flutes: 3, maxDepth: 2, rpm: [9000, 18000], feedPerTooth: 0.08, plungeFactor: 0.4, groups: ['panel', 'wood'] },
  { id: 't5-vbit', number: 5, name: '90° V-bit Ø12.7', kind: 'vbit', diameter: 12.7, flutes: 2, maxDepth: 3, rpm: [14000, 22000], feedPerTooth: 0.05, plungeFactor: 0.25, groups: ['panel', 'wood', 'plastic'], notes: 'engraving, mitres, lettering' },
  { id: 't6-slot4', number: 6, name: 'Ø4 slot (Lamello)', kind: 'slot', diameter: 4, flutes: 2, maxDepth: 14, rpm: [12000, 18000], feedPerTooth: 0.03, plungeFactor: 0.2, groups: ['panel', 'wood'] },
  { id: 't7-cove', number: 7, name: 'Cove Ø12.7', kind: 'cove', diameter: 12.7, flutes: 2, maxDepth: 4, rpm: [12000, 20000], feedPerTooth: 0.05, plungeFactor: 0.25, groups: ['wood', 'panel'] },
  { id: 't8-round3', number: 8, name: 'Round-over R3', kind: 'roundover', diameter: 6, flutes: 2, maxDepth: 3, rpm: [14000, 24000], feedPerTooth: 0.05, plungeFactor: 0.3, groups: ['wood', 'panel', 'plastic'] },
  { id: 't9-ball6', number: 9, name: 'Ball-nose Ø6', kind: 'ballnose', diameter: 6, flutes: 2, maxDepth: 3, rpm: [14000, 22000], feedPerTooth: 0.05, plungeFactor: 0.3, groups: ['wood', 'plastic'] },
  { id: 't10-shelf5', number: 10, name: 'Ø5 shelf pin', kind: 'drill', diameter: 5, flutes: 2, maxDepth: 14, rpm: [6000, 12000], feedPerTooth: 0.05, plungeFactor: 0.5, groups: ['panel', 'wood'], notes: '32 mm system' },
  { id: 't11-dowel8', number: 11, name: 'Ø8 dowel', kind: 'drill', diameter: 8, flutes: 2, maxDepth: 40, rpm: [5000, 10000], feedPerTooth: 0.05, plungeFactor: 0.5, groups: ['panel', 'wood'] },
  { id: 't12-hinge35', number: 12, name: 'Ø35 hinge cup', kind: 'hinge', diameter: 35, flutes: 2, maxDepth: 14, rpm: [6000, 9000], feedPerTooth: 0.06, plungeFactor: 0.35, groups: ['panel', 'wood'], notes: 'cup bore, 13 mm deep' },
  { id: 't13-screw3', number: 13, name: 'Ø3 pilot', kind: 'drill', diameter: 3, flutes: 2, maxDepth: 25, rpm: [8000, 14000], feedPerTooth: 0.05, plungeFactor: 0.5, groups: ['panel', 'wood'] },
  { id: 't14-cam15', number: 14, name: 'Ø15 cam', kind: 'drill', diameter: 15, flutes: 2, maxDepth: 14, rpm: [6000, 10000], feedPerTooth: 0.05, plungeFactor: 0.4, groups: ['panel', 'wood'], notes: 'minifix housing' },
  { id: 't15-confirmat7', number: 15, name: 'Ø7 confirmat', kind: 'drill', diameter: 7, flutes: 2, maxDepth: 50, rpm: [5000, 9000], feedPerTooth: 0.05, plungeFactor: 0.5, groups: ['panel', 'wood'] },
  { id: 't16-countersink', number: 16, name: 'Countersink Ø10/90°', kind: 'countersink', diameter: 10, flutes: 1, maxDepth: 6, rpm: [6000, 12000], feedPerTooth: 0.04, plungeFactor: 0.3, groups: ['panel', 'wood', 'plastic'] },
  { id: 't17-drawer4', number: 17, name: 'Ø4 drawer system', kind: 'drill', diameter: 4, flutes: 2, maxDepth: 20, rpm: [7000, 12000], feedPerTooth: 0.05, plungeFactor: 0.5, groups: ['panel', 'wood'] },
  { id: 't18-hinge3', number: 18, name: 'Ø3 hinge plate', kind: 'drill', diameter: 3, flutes: 2, maxDepth: 14, rpm: [8000, 14000], feedPerTooth: 0.05, plungeFactor: 0.5, groups: ['panel', 'wood'] },
  { id: 't19-engrave2', number: 19, name: 'Ø2 engrave', kind: 'endmill', diameter: 2, flutes: 2, maxDepth: 2, rpm: [18000, 24000], feedPerTooth: 0.03, plungeFactor: 0.25, groups: ['wood', 'panel', 'plastic'] },
  { id: 't20-laser', number: 20, name: 'Laser head', kind: 'laser', diameter: 0.1, flutes: 0, maxDepth: 99, rpm: [0, 0], feedPerTooth: 0, plungeFactor: 0, groups: ['wood', 'panel', 'plastic', 'metal'] },
]

/**
 * The shop can add its own cutter to the library. Custom tools are kept in
 * localStorage, appear in the settings table and are picked up by
 * `toolById`/`toolsFor`, so a saved project that names one keeps working after
 * a restart. They are marked with a `custom-` id so the built-in list is never
 * overwritten.
 */
const CUSTOM_TOOLS_KEY = 'symcad-custom-tools'
let customToolsCache: ToolSpec[] | null = null

const isToolKind = (value: unknown): value is ToolKind =>
  typeof value === 'string' && ['endmill', 'compression', 'vbit', 'slot', 'cove', 'roundover', 'ballnose', 'drill', 'hinge', 'countersink', 'laser'].includes(value)

const isStringArray = (value: unknown): value is Array<'wood' | 'panel' | 'plastic' | 'metal'> =>
  Array.isArray(value) && value.every((entry) => entry === 'wood' || entry === 'panel' || entry === 'plastic' || entry === 'metal')

const isToolSpec = (value: unknown): value is ToolSpec => {
  if (!value || typeof value !== 'object') return false
  const tool = value as Partial<ToolSpec>
  return typeof tool.id === 'string' && tool.id.startsWith('custom-')
    && Number.isFinite(tool.number) && Number(tool.number) >= 1
    && typeof tool.name === 'string' && tool.name.trim().length > 0
    && isToolKind(tool.kind)
    && Number.isFinite(tool.diameter) && Number(tool.diameter) > 0
    && Number.isFinite(tool.flutes) && Number(tool.flutes) >= 0
    && Number.isFinite(tool.maxDepth) && Number(tool.maxDepth) > 0
    && Array.isArray(tool.rpm) && tool.rpm.length === 2 && Number.isFinite(tool.rpm[0]) && Number.isFinite(tool.rpm[1])
    && Number.isFinite(tool.feedPerTooth) && Number(tool.feedPerTooth) >= 0
    && Number.isFinite(tool.plungeFactor)
    && isStringArray(tool.groups) && tool.groups.length > 0
}

const readCustomTools = (): ToolSpec[] => {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(CUSTOM_TOOLS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? parsed.filter(isToolSpec) : []
  } catch {
    return []
  }
}

/** The tools the shop added itself. */
export function customTools(): ToolSpec[] {
  if (!customToolsCache) customToolsCache = readCustomTools()
  return customToolsCache
}

/** Read the stored tools again, for example after a language-pack import or a
 *  settings reset changed localStorage outside this module. */
export function refreshCustomTools(): ToolSpec[] {
  customToolsCache = readCustomTools()
  return customToolsCache
}

/** Built-in tools plus the shop's own cutters. */
export function allTools(): ToolSpec[] {
  return [...TOOLS, ...customTools()]
}

export function addCustomTool(tool: ToolSpec): ToolSpec[] {
  const next = [...customTools().filter((entry) => entry.id !== tool.id), tool]
  customToolsCache = next
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(CUSTOM_TOOLS_KEY, JSON.stringify(next))
  } catch { /* the library still works for this session */ }
  return [...TOOLS, ...next]
}

export function removeCustomTool(id: string): ToolSpec[] {
  const next = customTools().filter((entry) => entry.id !== id)
  customToolsCache = next
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(CUSTOM_TOOLS_KEY, JSON.stringify(next))
  } catch { /* ignore */ }
  return [...TOOLS, ...next]
}

export function isCustomTool(id: string): boolean {
  return customTools().some((tool) => tool.id === id)
}

/** Restore the built-in library only (used by tests and a factory reset). */
export function clearCustomTools(): void {
  customToolsCache = []
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(CUSTOM_TOOLS_KEY)
  } catch { /* ignore */ }
}

export function toolById(id: string): ToolSpec {
  return allTools().find((tool) => tool.id === id) ?? TOOLS[0]
}

/** Tools that make sense for a material group, optionally of one kind. */
export function toolsFor(group: 'wood' | 'panel' | 'plastic' | 'metal', kind?: ToolKind): ToolSpec[] {
  return allTools().filter((tool) => tool.groups.includes(group) && (!kind || tool.kind === kind))
}

/** Default tool for a hardware feature, by its nominal hole size. */
export function drillForDiameter(diameter: number): ToolSpec {
  const drills = allTools().filter((tool) => tool.kind === 'drill' || tool.kind === 'hinge')
  let best = drills[0] ?? TOOLS[0]
  let bestDelta = Infinity
  for (const tool of drills) {
    const delta = Math.abs(tool.diameter - diameter)
    if (delta < bestDelta) { bestDelta = delta; best = tool }
  }
  return best
}

export type ToolChangeMode = 'auto' | 'manual' | 'none'

export interface ToolChangeOptions {
  mode: ToolChangeMode
  /** Controller preposition moves before the change. */
  safeZ: number
  /** Seconds of warm-up before the first cut. */
  warmup: number
}

/** G-code lines that switch to a tool, per controller family. */
const spindleRpm = (tool: ToolSpec): number =>
  tool.rpm[1] ? Math.max(tool.rpm[0], Math.min(tool.rpm[1], 16000)) : 0

export function toolChangeLines(tool: ToolSpec, options: ToolChangeOptions, controller: 'grbl' | 'linuxcnc' | 'mach3' | 'fanuc'): string[] {
  if (options.mode === 'none') {
    const lines = [`; ${gcodeT('ui.gcode_tool_stays', { tool: tool.name })}`]
    if (tool.kind !== 'laser') lines.push(`M3 S${Math.round(spindleRpm(tool))}`)
    return lines
  }
  const lines: string[] = [`; --- ${gcodeT('ui.gcode_tool_change_line', { number: tool.number, tool: tool.name })} ---`]
  if (options.mode === 'manual') {
    lines.push('M5', `G0 Z${options.safeZ.toFixed(3)}`)
    lines.push(`M0 (${gcodeT('ui.gcode_load_tool', { number: tool.number, tool: tool.name })})`)
  } else if (controller === 'fanuc') {
    lines.push('M9', `G0 Z${options.safeZ.toFixed(3)}`, 'M5', `T${tool.number} M6`, `G43 H${tool.number}`)
  } else {
    lines.push('M5', `G0 Z${options.safeZ.toFixed(3)}`, `T${tool.number} M6`, `G43 H${tool.number}`)
  }
  if (tool.kind !== 'laser') lines.push(`M3 S${Math.round(spindleRpm(tool))}`)
  return lines
}
