import { cuttingSuggestion, sheetMaterialById } from './materials'
import { toolById, toolChangeLines, type ToolChangeMode, type ToolSpec } from './toolLibrary'
import { SETUP_NOTES, type FurnitureOp, type FurnitureSetup } from './furniture'
import { gcodeT } from './gcodeText'

/**
 * Multi-setup, multi-tool G-code writer for furniture operations.
 *
 * A part that needs vertical and horizontal drilling plus a profiled door face
 * cannot be one continuous program on a 3-axis machine: the edge work is a
 * second setup with the part rotated. The writer groups operations per setup,
 * per tool, emits the tool change in the requested mode (automatic M6, manual
 * M0 pause, or none for a single-tool machine) and reports the time per tool
 * and the setups the operator has to run.
 */
export type PostKind = 'grbl' | 'linuxcnc' | 'mach3' | 'fanuc'

export interface MachineSettings {
  post: PostKind
  safeZ: number
  toolChange: ToolChangeMode
  warmup: number
  /** Work offset (G54) or raw machine coordinates. */
  workOffset: boolean
  /** Move to the setup origin before the first cut of each setup. */
  returnHome: boolean
  /**
   * Block the G-code export until the operator has watched the machine
   * simulation. The program itself is identical; it is a shop safety gate.
   */
  requireSimulation: boolean
}

export const DEFAULT_MACHINE: MachineSettings = {
  post: 'grbl', safeZ: 25, toolChange: 'auto', warmup: 6, workOffset: true, returnHome: true,
  requireSimulation: true,
}

export interface ToolUsage {
  toolId: string
  number: number
  name: string
  ops: number
  minutes: number
}

export interface SetupUsage {
  setup: FurnitureSetup
  rotation: number
  ops: number
}

export interface ProgramResult {
  text: string
  minutes: number
  toolChanges: number
  tools: ToolUsage[]
  setups: SetupUsage[]
  warnings: string[]
}

const fmt = (value: number) => (Math.round(value * 1000) / 1000).toFixed(3)

interface Emitter {
  lines: string[]
  cutLength: number
  rapidLength: number
  minutes: number
  x: number
  y: number
  z: number
  feed: number
}

const rapid = (state: Emitter, x: number, y: number, z?: number) => {
  state.rapidLength += Math.hypot(x - state.x, y - state.y) + Math.abs((z ?? state.z) - state.z)
  state.lines.push(`G0 X${fmt(x)} Y${fmt(y)}${z === undefined ? '' : ` Z${fmt(z)}`}`)
  state.x = x; state.y = y; if (z !== undefined) state.z = z
}

const move = (state: Emitter, x: number, y: number, z?: number) => {
  const distance = Math.hypot(x - state.x, y - state.y) + Math.abs((z ?? state.z) - state.z)
  state.cutLength += distance
  state.minutes += distance / Math.max(1, state.feed)
  state.lines.push(`G1 X${fmt(x)} Y${fmt(y)}${z === undefined ? '' : ` F${Math.round(state.feed)} Z${fmt(z)}`}`)
  state.x = x; state.y = y; if (z !== undefined) state.z = z
}

const plunge = (state: Emitter, z: number, feed: number) => {
  state.minutes += Math.abs(z - state.z) / Math.max(1, feed)
  state.lines.push(`G1 Z${fmt(z)} F${Math.round(feed)}`)
  state.z = z
}

/** One operation, in the setup's own coordinates (0,0 at the part corner). */
function emitOperation(state: Emitter, op: FurnitureOp, tool: ToolSpec, safeZ: number, suggestion: ReturnType<typeof cuttingSuggestion>): void {
  const radius = tool.kind === 'laser' ? 0 : tool.diameter / 2
  state.feed = suggestion.feed
  if (op.kind === 'drill') {
    const pecks = Math.max(1, Math.ceil(op.depth / Math.max(1, tool.maxDepth / 2)))
    rapid(state, op.x, op.y, safeZ)
    for (let peck = 1; peck <= pecks; peck += 1) {
      const z = -(op.depth * peck) / pecks
      state.lines.push(`G1 Z${fmt(z)} F${Math.round(suggestion.plunge)}`)
      state.minutes += Math.abs(z - state.z) / Math.max(1, suggestion.plunge)
      state.z = z
      if (peck < pecks) rapid(state, op.x, op.y, z + 1)
    }
    rapid(state, op.x, op.y, safeZ)
    return
  }
  if (op.kind === 'groove' || op.kind === 'engrave') {
    const length = op.length ?? 100
    const angle = ((op.angle ?? 0) * Math.PI) / 180
    const dx = Math.cos(angle) * length
    const dy = Math.sin(angle) * length
    const passes = Math.max(1, Math.ceil(op.depth / Math.max(0.5, suggestion.stepdown)))
    for (let pass = 1; pass <= passes; pass += 1) {
      const z = -(op.depth * pass) / passes
      rapid(state, op.x, op.y, safeZ)
      plunge(state, z, suggestion.plunge)
      move(state, op.x + dx, op.y + dy, z)
      move(state, op.x, op.y, z)
    }
    rapid(state, op.x, op.y, safeZ)
    return
  }
  if (op.kind === 'pocket') {
    const width = op.width ?? 100
    const length = op.length ?? 100
    const spacing = Math.max(1, tool.diameter * suggestion.stepover)
    const passes = Math.max(1, Math.ceil(op.depth / Math.max(0.5, suggestion.stepdown)))
    const shape = op.shape ?? 'rect'
    if (shape === 'round' || shape === 'oval') {
      // A round finger pull is cut as concentric circles, an oval one as
      // concentric ellipses; both are held inside the pocket by the cutter radius.
      const cx = op.x + length / 2
      const cy = op.y + width / 2
      const radiusX = Math.max(0.5, length / 2 - radius)
      const radiusY = shape === 'round' ? radiusX : Math.max(0.5, width / 2 - radius)
      const rings = Math.max(1, Math.ceil(Math.min(radiusX, radiusY) / spacing))
      const segments = Math.max(16, Math.min(72, Math.round((radiusX + radiusY) * 0.9)))
      for (let pass = 1; pass <= passes; pass += 1) {
        const z = -(op.depth * pass) / passes
        rapid(state, cx, cy, safeZ)
        plunge(state, z, suggestion.plunge)
        for (let ring = 1; ring <= rings; ring += 1) {
          const scale = ring / rings
          for (let step = 0; step <= segments; step += 1) {
            const angle = (step / segments) * Math.PI * 2
            move(state, cx + Math.cos(angle) * radiusX * scale, cy + Math.sin(angle) * radiusY * scale, z)
          }
        }
      }
      rapid(state, op.x, op.y, safeZ)
      return
    }
    for (let pass = 1; pass <= passes; pass += 1) {
      const z = -(op.depth * pass) / passes
      rapid(state, op.x + radius, op.y + radius, safeZ)
      plunge(state, z, suggestion.plunge)
      let flip = false
      for (let y = op.y + radius; y <= op.y + width - radius; y += spacing) {
        move(state, flip ? op.x + radius : op.x + length - radius, y, z)
        if (y + spacing <= op.y + width - radius) move(state, flip ? op.x + radius : op.x + length - radius, y + spacing, z)
        flip = !flip
      }
    }
    rapid(state, op.x, op.y, safeZ)
    return
  }
  // profile / contour: run the rectangle outline at the requested depth.
  const length = (op.length ?? 200) - tool.diameter
  const width = (op.width ?? 100) - tool.diameter
  const passes = Math.max(1, Math.ceil(op.depth / Math.max(0.5, suggestion.stepdown)))
  for (let pass = 1; pass <= passes; pass += 1) {
    const z = -(op.depth * pass) / passes
    rapid(state, op.x + radius, op.y + radius, safeZ)
    plunge(state, z, suggestion.plunge)
    move(state, op.x + radius + length, op.y + radius, z)
    move(state, op.x + radius + length, op.y + radius + width, z)
    move(state, op.x + radius, op.y + radius + width, z)
    move(state, op.x + radius, op.y + radius, z)
  }
  rapid(state, op.x, op.y, safeZ)
}

/** Complete program for a part, ordered top face first and edges afterwards. */
export function buildFurnitureProgram(
  name: string,
  materialId: string,
  ops: FurnitureOp[],
  settings: MachineSettings = DEFAULT_MACHINE,
): ProgramResult {
  const material = sheetMaterialById(materialId)
  const warnings: string[] = []
  const lines: string[] = [
    `; ${gcodeT('ui.gcode_program_furniture', { name })}`,
    `; ${gcodeT('ui.gcode_material_label')}: ${gcodeT(material.labelKey)}, ${gcodeT(`ui.tool_group_${material.group}`)}, ${ops.length} ${gcodeT('ui.gcode_operations')}`,
    `; ${gcodeT('ui.gcode_post')}: ${gcodeT(`ui.cam_post_${settings.post}`)}, ${gcodeT('ui.gcode_tool_change')}: ${gcodeT(`ui.furn_change_${settings.toolChange}`)}`,
    'G21', 'G90', 'G94', 'G17',
  ]
  if (settings.workOffset) lines.push('G54')
  if (settings.post === 'fanuc') lines.push('G40 G49 G80')
  lines.push('M5', `G0 Z${fmt(settings.safeZ)}`)

  const state: Emitter = { lines, cutLength: 0, rapidLength: 0, minutes: settings.warmup / 60, x: 0, y: 0, z: settings.safeZ, feed: 1000 }
  const usage = new Map<string, ToolUsage>()
  const setups = new Map<FurnitureSetup, SetupUsage>()
  let toolChanges = 0
  let currentTool = ''

  const notes = new Map(SETUP_NOTES.map((note) => [note.setup, note]))
  const order: FurnitureSetup[] = ['top', 'side-front', 'side-back', 'side-left', 'side-right']

  for (const setup of order) {
    const setupOps = ops.filter((op) => op.setup === setup)
    if (!setupOps.length) continue
    const note = notes.get(setup)
    setups.set(setup, { setup, rotation: note?.rotation ?? 0, ops: setupOps.length })
    lines.push('', `; ===== ${gcodeT('ui.gcode_setup')}: ${gcodeT(note?.labelKey ?? 'ui.furn_setup_top')} (${(note?.rotation ?? 0)}°) =====`)
    if (setup !== 'top') {
      lines.push(`; ${gcodeT('ui.gcode_rotate_part', { angle: Math.abs(note?.rotation ?? 0) })}`)
      lines.push(`; ${gcodeT('ui.gcode_horizontal_holes', { count: setupOps.filter((op) => op.orientation === 'horizontal').length })}`)
    }
    if (settings.returnHome) lines.push('G0 X0 Y0', `G0 Z${fmt(settings.safeZ)}`)

    const toolsInSetup = [...new Set(setupOps.map((op) => op.toolId))]
    for (const toolId of toolsInSetup) {
      const tool = toolById(toolId)
      const toolOps = setupOps.filter((op) => op.toolId === toolId)
      if (currentTool !== toolId) {
        for (const line of toolChangeLines(tool, { mode: settings.toolChange, safeZ: settings.safeZ, warmup: settings.warmup }, settings.post)) lines.push(line)
        if (settings.toolChange !== 'none') toolChanges += 1
        currentTool = toolId
      }
      const suggestion = cuttingSuggestion(material, tool)
      const before = state.minutes
      for (const op of toolOps) emitOperation(state, op, tool, settings.safeZ, suggestion)
      const used = usage.get(toolId) ?? { toolId, number: tool.number, name: tool.name, ops: 0, minutes: 0 }
      used.ops += toolOps.length
      used.minutes += state.minutes - before
      usage.set(toolId, used)
    }
  }

  lines.push('', 'M5', `G0 Z${fmt(settings.safeZ)}`, 'G0 X0 Y0', 'M30')

  const toolList = [...usage.values()].sort((first, second) => first.number - second.number)
  if (settings.toolChange === 'auto' && toolList.length > 1) {
    warnings.push(`${toolList.length} tools`)
  }
  if (settings.toolChange === 'none' && toolList.length > 1) {
    warnings.push('single-tool machine with several tools')
  }
  return {
    text: `${lines.join('\n')}\n`,
    minutes: Math.round(state.minutes * 10) / 10,
    toolChanges,
    tools: toolList,
    setups: [...setups.values()],
    warnings,
  }
}

/** Compact human-readable summary under the preview. */
export function programSummary(result: ProgramResult): string {
  return `${result.tools.length} tools · ${result.toolChanges} changes · ${result.minutes} min · ${result.setups.length} setups`
}
