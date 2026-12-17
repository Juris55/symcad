import { cuttingSuggestion, sheetMaterialById } from './materials'
import { toolById } from './toolLibrary'
import { SETUP_NOTES, type FurnitureOp, type FurnitureSetup } from './furniture'
import type { MachineSettings } from './toolpath'
import type { LaserJob } from './laser'
import type { CamJob } from './cam'

/**
 * Machine simulation before the G-code leaves the office.
 *
 * The timeline is the same motion the post-processor writes — rapid moves,
 * plunges, pecks, passes over a groove, the raster of a pocket, the outline of
 * a profile and every laser segment — but kept as data instead of text, so the
 * dialog can step through it at any speed. Nothing is sent to a controller: the
 * operator watches the drill, the cutter or the beam travel over the part and
 * only then exports the program.
 */
export type SimKind = 'setup' | 'tool' | 'rapid' | 'plunge' | 'cut' | 'retract' | 'laser'

export type SimSetup = FurnitureSetup | 'laser' | 'cam'

/** Which machine does the work: a drill, a milling cutter or a laser head. */
export type SimProcess = 'drill' | 'mill' | 'laser'

/** Filter for the process picker; `all` shows the complete program. */
export type SimProcessFilter = SimProcess | 'all'

export interface SimPoint {
  x: number
  y: number
  z: number
}

export interface SimStep {
  index: number
  kind: SimKind
  /** The machine tool that performs this step. */
  process: SimProcess
  setup: SimSetup
  toolId: string
  labelKey: string
  from: SimPoint
  to: SimPoint
  feed: number
  /** Tool / beam diameter, mm. */
  diameter: number
  /** Milliseconds at 1× speed. */
  duration: number
  /** Travelled distance for this step, mm. */
  distance: number
  /** Time from the start of the program at the end of this step, seconds. */
  elapsed: number
  /** Which operation of the setup this step belongs to. */
  opIndex: number
  /** Laser power for the current segment, percent. */
  powerPct?: number
}

export interface SimSetupInfo {
  setup: SimSetup
  rotation: number
  steps: number
  ops: number
}

export interface SimTimeline {
  steps: SimStep[]
  width: number
  height: number
  thickness: number
  minutes: number
  cutLength: number
  rapidLength: number
  setups: SimSetupInfo[]
  toolChanges: number
  warnings: string[]
}

const fmtTime = (distance: number, feed: number) => Math.max(40, Math.min(2500, (distance / Math.max(1, feed)) * 60000))
const rapidTime = (distance: number) => Math.max(70, Math.min(900, distance * 3))

interface Builder {
  steps: SimStep[]
  cutLength: number
  rapidLength: number
  seconds: number
  /** Wall-clock duration including rapids and tool changes, seconds. */
  clock: number
  toolChanges: number
  setups: SimSetupInfo[]
  warnings: string[]
}

const push = (state: Builder, step: Omit<SimStep, 'index' | 'duration' | 'distance' | 'elapsed'> & { duration?: number }): void => {
  const distance = Math.hypot(step.to.x - step.from.x, step.to.y - step.from.y) + Math.abs(step.to.z - step.from.z)
  if (step.kind === 'cut' || step.kind === 'plunge' || step.kind === 'laser') state.cutLength += distance
  else state.rapidLength += distance
  const duration = step.duration ?? (step.kind === 'rapid' || step.kind === 'retract' || step.kind === 'tool' || step.kind === 'setup'
    ? rapidTime(distance)
    : fmtTime(distance, step.feed))
  if (step.kind === 'cut' || step.kind === 'plunge' || step.kind === 'laser') state.seconds += duration / 1000
  state.clock += duration / 1000
  state.steps.push({
    ...step,
    index: state.steps.length,
    duration,
    distance: Math.round(distance * 10) / 10,
    elapsed: Math.round(state.clock * 10) / 10,
  })
}

/** Motion of one furniture operation, in the setup's own coordinates. */
function emitOperation(
  state: Builder,
  op: FurnitureOp,
  safeZ: number,
  feed: number,
  plunge: number,
  stepdown: number,
  setup: FurnitureSetup,
  process: SimProcess,
): void {
  const tool = toolById(op.toolId)
  const radius = tool.diameter / 2
  const base = { setup, toolId: op.toolId, labelKey: op.labelKey, feed, diameter: op.diameter, opIndex: 0, process }
  let cursor: SimPoint = { x: 0, y: 0, z: safeZ }
  const rapid = (x: number, y: number, z = safeZ) => {
    push(state, { ...base, kind: 'rapid', from: cursor, to: { x, y, z } })
    cursor = { x, y, z }
  }
  const cutTo = (x: number, y: number, z: number) => {
    push(state, { ...base, kind: 'cut', from: cursor, to: { x, y, z } })
    cursor = { x, y, z }
  }
  const plungeTo = (z: number) => {
    push(state, { ...base, kind: 'plunge', feed: plunge, from: cursor, to: { x: cursor.x, y: cursor.y, z } })
    cursor = { ...cursor, z }
  }
  const retract = () => {
    push(state, { ...base, kind: 'retract', from: cursor, to: { x: cursor.x, y: cursor.y, z: safeZ } })
    cursor = { x: cursor.x, y: cursor.y, z: safeZ }
  }

  if (op.kind === 'drill') {
    const pecks = Math.max(1, Math.ceil(op.depth / Math.max(1, tool.maxDepth / 2)))
    rapid(op.x, op.y)
    for (let peck = 1; peck <= pecks; peck += 1) {
      plungeTo(-(op.depth * peck) / pecks)
      if (peck < pecks) rapid(cursor.x, cursor.y, cursor.z + 1)
    }
    retract()
    return
  }

  if (op.kind === 'groove' || op.kind === 'engrave') {
    const length = op.length ?? 100
    const angle = ((op.angle ?? 0) * Math.PI) / 180
    const dx = Math.cos(angle) * length
    const dy = Math.sin(angle) * length
    const passes = Math.max(1, Math.ceil(op.depth / Math.max(0.5, stepdown)))
    for (let pass = 1; pass <= passes; pass += 1) {
      const z = -(op.depth * pass) / passes
      rapid(op.x, op.y)
      plungeTo(z)
      cutTo(op.x + dx, op.y + dy, z)
      cutTo(op.x, op.y, z)
    }
    retract()
    return
  }

  if (op.kind === 'pocket') {
    const width = op.width ?? 100
    const length = op.length ?? 100
    const spacing = Math.max(1, tool.diameter * 0.45)
    const passes = Math.max(1, Math.ceil(op.depth / Math.max(0.5, stepdown)))
    for (let pass = 1; pass <= passes; pass += 1) {
      const z = -(op.depth * pass) / passes
      rapid(op.x + radius, op.y + radius)
      plungeTo(z)
      let flip = false
      for (let y = op.y + radius; y <= op.y + width - radius; y += spacing) {
        cutTo(flip ? op.x + radius : op.x + length - radius, y, z)
        if (y + spacing <= op.y + width - radius) cutTo(flip ? op.x + radius : op.x + length - radius, y + spacing, z)
        flip = !flip
      }
    }
    retract()
    return
  }

  // profile / contour
  const length = Math.max(1, (op.length ?? 200) - tool.diameter)
  const width = Math.max(1, (op.width ?? 100) - tool.diameter)
  const passes = Math.max(1, Math.ceil(op.depth / Math.max(0.5, stepdown)))
  for (let pass = 1; pass <= passes; pass += 1) {
    const z = -(op.depth * pass) / passes
    rapid(op.x + radius, op.y + radius)
    plungeTo(z)
    cutTo(op.x + radius + length, op.y + radius, z)
    cutTo(op.x + radius + length, op.y + radius + width, z)
    cutTo(op.x + radius, op.y + radius + width, z)
    cutTo(op.x + radius, op.y + radius, z)
  }
  retract()
}

export interface SimulateOptions {
  width: number
  height: number
  thickness: number
  materialId: string
  safeZ?: number
}

const processFor = (op: FurnitureOp): SimProcess => (op.kind === 'drill' ? 'drill' : 'mill')

/** Full CNC timeline for a furniture program, setup by setup. */
export function simulateFurniture(ops: FurnitureOp[], machine: MachineSettings, part: SimulateOptions): SimTimeline {
  const state: Builder = { steps: [], cutLength: 0, rapidLength: 0, seconds: 0, clock: 0, toolChanges: 0, setups: [], warnings: [] }
  const safeZ = machine.safeZ
  const order: FurnitureSetup[] = ['top', 'side-front', 'side-back', 'side-left', 'side-right']
  const notes = new Map(SETUP_NOTES.map((note) => [note.setup, note]))

  for (const setup of order) {
    const setupOps = ops.filter((op) => op.setup === setup)
    if (!setupOps.length) continue
    const note = notes.get(setup)
    const start = state.steps.length
    const setupProcess: SimProcess = setupOps.some((op) => processFor(op) === 'mill') ? 'mill' : 'drill'
    state.setups.push({ setup, rotation: note?.rotation ?? 0, steps: 0, ops: setupOps.length })

    push(state, {
      kind: 'setup', process: setupProcess, setup, toolId: 'none', labelKey: note?.labelKey ?? 'ui.furn_setup_top',
      from: { x: 0, y: 0, z: safeZ }, to: { x: 0, y: 0, z: safeZ }, feed: 0, diameter: 0, opIndex: 0,
      duration: 700,
    })

    let currentTool = ''
    for (const op of setupOps) {
      const tool = toolById(op.toolId)
      const process = processFor(op)
      if (tool.id !== currentTool) {
        if (currentTool) state.toolChanges += 1
        currentTool = tool.id
        push(state, {
          kind: 'tool', process, setup, toolId: tool.id, labelKey: 'ui.sim_step_tool',
          from: { x: 0, y: 0, z: safeZ }, to: { x: 0, y: 0, z: safeZ }, feed: 0, diameter: tool.diameter, opIndex: 0,
          duration: 600,
        })
      }
      const suggestion = cuttingSuggestion(sheetMaterialById(part.materialId), tool)
      const before = state.steps.length
      emitOperation(state, op, safeZ, suggestion.feed, suggestion.plunge, suggestion.stepdown, setup, process)
      for (let index = before; index < state.steps.length; index += 1) state.steps[index].opIndex = index - before + 1
    }
    const info = state.setups[state.setups.length - 1]
    info.steps = state.steps.length - start
  }

  if (machine.toolChange === 'none' && new Set(ops.map((op) => op.toolId)).size > 1) {
    state.warnings.push('single-tool machine with several tools')
  }
  return {
    steps: state.steps,
    width: part.width,
    height: part.height,
    thickness: part.thickness,
    minutes: Math.round((state.seconds / 60 + machine.warmup / 60) * 10) / 10,
    cutLength: Math.round(state.cutLength),
    rapidLength: Math.round(state.rapidLength),
    setups: state.setups,
    toolChanges: state.toolChanges,
    warnings: state.warnings,
  }
}

/** Timeline of an imported or planned CNC milling program. */
export function simulateCam(job: CamJob): SimTimeline {
  const state: Builder = { steps: [], cutLength: 0, rapidLength: 0, seconds: 0, clock: 0, toolChanges: 0, setups: [], warnings: [] }
  const safeZ = job.stock.top + 5
  let cursor: SimPoint = { x: 0, y: 0, z: safeZ }
  state.setups.push({ setup: 'cam', rotation: 0, steps: 0, ops: job.ops.length })
  push(state, {
    kind: 'setup', process: 'mill', setup: 'cam', toolId: 'cam', labelKey: 'ui.furn_setup_top',
    from: cursor, to: cursor, feed: 0, diameter: job.tool.diameter, opIndex: 0, duration: 450,
  })
  if (job.ops.length) {
    state.toolChanges = 1
    push(state, {
      kind: 'tool', process: 'mill', setup: 'cam', toolId: 'cam', labelKey: 'ui.sim_step_tool',
      from: cursor, to: cursor, feed: 0, diameter: job.tool.diameter, opIndex: 0, duration: 500,
    })
  }
  for (const [opIndex, op] of job.ops.entries()) {
    for (const move of op.moves) {
      const kind: SimKind = move.rapid
        ? 'rapid'
        : (Math.abs(move.z - cursor.z) > 1e-6 && Math.hypot(move.x - cursor.x, move.y - cursor.y) < 1e-6 ? 'plunge' : 'cut')
      push(state, {
        kind, process: 'mill', setup: 'cam', toolId: 'cam', labelKey: `ui.sim_step_${kind}`,
        from: cursor, to: { x: move.x, y: move.y, z: move.z },
        feed: job.feed, diameter: job.tool.diameter, opIndex: opIndex + 1,
      })
      cursor = { x: move.x, y: move.y, z: move.z }
    }
  }
  const info = state.setups[0]
  info.steps = state.steps.length
  return {
    steps: state.steps,
    width: job.stock.width,
    height: job.stock.depth,
    thickness: Math.max(0.1, job.stock.top - job.stock.bottom),
    minutes: job.stats.minutes,
    cutLength: Math.round(job.stats.cutLength),
    rapidLength: Math.round(job.stats.rapidLength),
    setups: state.setups,
    toolChanges: job.ops.length ? 1 : 0,
    warnings: [],
  }
}

/** Timeline of a laser job: pierce, cut and engrave segments. */
export function simulateLaser(job: LaserJob): SimTimeline {
  const all = job.ops.flatMap((op) => op.points)
  const width = all.length ? Math.max(...all.map(([x]) => x)) : 100
  const height = all.length ? Math.max(...all.map(([, y]) => y)) : 100
  const state: Builder = { steps: [], cutLength: 0, rapidLength: 0, seconds: 0, clock: 0, toolChanges: 0, setups: [], warnings: [] }
  state.setups.push({ setup: 'laser', rotation: 0, steps: 0, ops: job.ops.length })
  let cursor: SimPoint = { x: 0, y: 0, z: 0 }
  for (const [opIndex, op] of job.ops.entries()) {
    const [firstX, firstY] = op.points[0] ?? [0, 0]
    push(state, {
      kind: 'rapid', process: 'laser', setup: 'laser', toolId: 'laser', labelKey: `ui.laser_mode_${op.mode}`,
      from: cursor, to: { x: firstX, y: firstY, z: 0 }, feed: 0, diameter: 0.3, opIndex: opIndex + 1,
    })
    cursor = { x: firstX, y: firstY, z: 0 }
    push(state, {
      kind: 'setup', process: 'laser', setup: 'laser', toolId: 'laser', labelKey: 'ui.sim_step_pierce',
      from: cursor, to: cursor, feed: 0, diameter: 0.3, opIndex: opIndex + 1, duration: 350,
    })
    for (const [x, y] of op.points.slice(1)) {
      push(state, {
        kind: 'laser', process: 'laser', setup: 'laser', toolId: 'laser', labelKey: `ui.laser_mode_${op.mode}`,
        from: cursor, to: { x, y, z: 0 }, feed: op.speed, diameter: 0.3, opIndex: opIndex + 1, powerPct: op.powerPct,
      })
      cursor = { x, y, z: 0 }
    }
  }
  const info = state.setups[0]
  info.steps = state.steps.length
  return {
    steps: state.steps,
    width,
    height,
    thickness: job.options.thickness,
    minutes: Math.round((state.seconds / 60 + job.ops.length * 0.6 / 60) * 10) / 10,
    cutLength: job.stats.cutLength + job.stats.engraveLength,
    rapidLength: Math.round(state.rapidLength),
    setups: state.setups,
    toolChanges: 0,
    warnings: [],
  }
}

/**
 * Show only the steps of one process. Drilling, milling and laser work are
 * different setups in the shop, so an operator can check each one on its own
 * before the whole program is exported.
 */
export function filterTimeline(timeline: SimTimeline, process: SimProcessFilter): SimTimeline {
  if (process === 'all') return timeline
  const keep = new Array(timeline.steps.length).fill(false)
  for (let index = 0; index < timeline.steps.length; index += 1) {
    if (timeline.steps[index].process === process) keep[index] = true
  }
  // Keep the setup line that heads a block containing the chosen process.
  let block = -1
  for (let index = 0; index < timeline.steps.length; index += 1) {
    if (timeline.steps[index].kind === 'setup') block = index
    if (keep[index] && block >= 0) keep[block] = true
  }
  // Keep a tool change directly before a kept operation.
  for (let index = 0; index < timeline.steps.length - 1; index += 1) {
    if (timeline.steps[index].kind === 'tool' && keep[index + 1]) keep[index] = true
  }

  const steps = timeline.steps
    .filter((_, index) => keep[index])
    .map((step, index) => ({ ...step, index }))
  const setups = timeline.setups
    .map((info) => {
      const own = steps.filter((step) => step.setup === info.setup)
      const ops = new Set(own.filter((step) => step.kind !== 'setup' && step.kind !== 'tool').map((step) => step.opIndex)).size
      return { ...info, steps: own.length, ops }
    })
    .filter((info) => info.steps > 0)
  const cut = steps.filter((step) => step.kind === 'cut' || step.kind === 'plunge' || step.kind === 'laser')
  const rapid = steps.filter((step) => step.kind === 'rapid' || step.kind === 'retract')
  const cutLength = cut.reduce((sum, step) => sum + step.distance, 0)
  const rapidLength = rapid.reduce((sum, step) => sum + step.distance, 0)
  const seconds = cut.reduce((sum, step) => sum + step.duration, 0) / 1000
  return {
    ...timeline,
    steps,
    setups,
    cutLength: Math.round(cutLength),
    rapidLength: Math.round(rapidLength),
    minutes: Math.round((seconds / 60) * 10) / 10,
    toolChanges: steps.filter((step) => step.kind === 'tool').length,
  }
}

/** What the step means, in the operator's language. */
export function stepKindKey(kind: SimKind): string {
  return `sim_kind_${kind}`
}

/** What the current machine is doing, in the operator's language. */
export function processKey(process: SimProcess): string {
  return `sim_process_${process}`
}

const escape = (value: string) => value.replace(/[&<>"]/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
}[character] ?? character))

const PROCESS_COLOUR: Record<SimProcess, string> = {
  drill: '#38bdf8',
  mill: '#f59e0b',
  laser: '#fb7185',
}

/**
 * Top view of the part with the travelled path, the remaining holes and the
 * tool head at the current step. Edge work is drawn on a strip below the face,
 * which is exactly how the operator sees it after flipping the part. A small
 * oblique body and a Z ruler make the depth and the tool position readable.
 */
export function simulationSvg(timeline: SimTimeline, stepIndex: number, tx: (key: string) => string, light = false): string {
  const width = Math.max(20, timeline.width)
  const height = Math.max(20, timeline.height)
  const strip = Math.max(14, timeline.thickness)
  const pad = Math.max(14, Math.max(width, height) * 0.045)
  const depth = Math.min(30, Math.max(10, timeline.thickness * 1.5))
  const legend = 26
  const viewWidth = width + pad * 2 + depth
  const viewHeight = height + strip * 4 + pad * 3 + depth + legend
  const topY = pad
  const stripY = height + pad * 2 + depth
  const scale = Math.min(1, 900 / viewWidth)
  const steps = timeline.steps.slice(0, Math.max(0, Math.min(stepIndex + 1, timeline.steps.length)))
  const edge = steps.filter((step) => step.setup !== 'top' && step.setup !== 'laser' && step.setup !== 'cam')
  const face = steps.filter((step) => step.setup === 'top' || step.setup === 'laser' || step.setup === 'cam')
  const current = timeline.steps[Math.min(stepIndex, Math.max(0, timeline.steps.length - 1))]
  const total = Math.max(1, timeline.steps.length)
  const progress = Math.max(0, Math.min(1, (stepIndex + 1) / total))

  const toFace = (point: SimPoint) => ({ x: point.x + pad, y: topY + height - point.y })
  const toEdge = (point: SimPoint) => ({ x: point.x + pad, y: stripY + strip * 4 - point.y * 4 })

  const path = (list: SimStep[], mapper: (point: SimPoint) => { x: number; y: number }, colour: string, dash: string, strokeWidth: number) =>
    list
      .filter((step) => step.kind !== 'setup' && step.kind !== 'tool')
      .map((step) => {
        const from = mapper(step.from)
        const to = mapper(step.to)
        return `<line x1="${from.x.toFixed(2)}" y1="${from.y.toFixed(2)}" x2="${to.x.toFixed(2)}" y2="${to.y.toFixed(2)}" stroke="${colour}" stroke-width="${strokeWidth.toFixed(2)}" stroke-dasharray="${dash}" stroke-linecap="round" opacity="0.9"/>`
      })
      .join('')

  const processPath = (list: SimStep[], mapper: (point: SimPoint) => { x: number; y: number }) => (['drill', 'mill', 'laser'] as SimProcess[])
    .map((process) => path(list.filter((step) => step.process === process && step.kind !== 'rapid' && step.kind !== 'retract'), mapper, PROCESS_COLOUR[process], '0', Math.max(0.6, width / 700)))
    .join('')

  const rapidPath = path(face.filter((step) => step.kind === 'rapid' || step.kind === 'retract'), toFace, '#475569', '2 4', Math.max(0.35, width / 1400))

  const holes = face
    .filter((step) => step.kind === 'plunge')
    .map((step) => {
      const point = toFace(step.to)
      return `<circle cx="${point.x.toFixed(2)}" cy="${point.y.toFixed(2)}" r="${Math.max(1, step.diameter / 2).toFixed(2)}" fill="${light ? '#ffffff' : '#0b1220'}" stroke="${PROCESS_COLOUR[step.process]}" stroke-width="0.9"/>`
    })
    .join('')

  const head = (() => {
    if (!current || current.kind === 'setup' || current.kind === 'tool') return ''
    const onFace = current.setup === 'top' || current.setup === 'laser' || current.setup === 'cam'
    const point = onFace ? toFace(current.to) : toEdge(current.to)
    const colour = PROCESS_COLOUR[current.process]
    const radius = Math.max(2.2, current.diameter / 2)
    const z = onFace ? Math.max(0, -current.to.z) : 0
    const lift = Math.min(34, 12 + z * 1.7)
    const bit = current.process === 'laser'
      ? `<line x1="${point.x.toFixed(2)}" y1="${(point.y - lift).toFixed(2)}" x2="${point.x.toFixed(2)}" y2="${point.y.toFixed(2)}" stroke="${colour}" stroke-width="2.2" opacity="0.95"/>
         <circle cx="${point.x.toFixed(2)}" cy="${point.y.toFixed(2)}" r="${(radius + 1.6).toFixed(2)}" fill="none" stroke="${colour}" stroke-width="1.1" opacity="0.9"/>
         <circle cx="${point.x.toFixed(2)}" cy="${point.y.toFixed(2)}" r="1.4" fill="#fff7ed"/>`
      : current.process === 'drill'
        ? `<line x1="${point.x.toFixed(2)}" y1="${(point.y - lift).toFixed(2)}" x2="${point.x.toFixed(2)}" y2="${point.y.toFixed(2)}" stroke="#64748b" stroke-width="2" stroke-dasharray="2 2"/>
           <circle cx="${point.x.toFixed(2)}" cy="${point.y.toFixed(2)}" r="${radius.toFixed(2)}" fill="rgba(56,189,248,0.16)" stroke="${colour}" stroke-width="1.5"/>
           <path d="M ${(point.x - radius * 0.8).toFixed(2)} ${point.y.toFixed(2)} L ${point.x.toFixed(2)} ${(point.y + radius * 1.2).toFixed(2)} L ${(point.x + radius * 0.8).toFixed(2)} ${point.y.toFixed(2)} Z" fill="${colour}" opacity="0.85"/>`
        : `<line x1="${point.x.toFixed(2)}" y1="${(point.y - lift).toFixed(2)}" x2="${point.x.toFixed(2)}" y2="${point.y.toFixed(2)}" stroke="#64748b" stroke-width="2" stroke-dasharray="2 2"/>
           <circle cx="${point.x.toFixed(2)}" cy="${point.y.toFixed(2)}" r="${radius.toFixed(2)}" fill="rgba(245,158,11,0.15)" stroke="${colour}" stroke-width="1.5"/>
           <circle cx="${point.x.toFixed(2)}" cy="${point.y.toFixed(2)}" r="${Math.max(0.8, radius * 0.35).toFixed(2)}" fill="none" stroke="${colour}" stroke-width="1"/>
           <path d="M ${(point.x - radius).toFixed(2)} ${point.y.toFixed(2)} L ${(point.x + radius).toFixed(2)} ${point.y.toFixed(2)}" stroke="${colour}" stroke-width="0.8" opacity="0.8"/>
           <path d="M ${point.x.toFixed(2)} ${(point.y - radius).toFixed(2)} L ${point.x.toFixed(2)} ${(point.y + radius).toFixed(2)}" stroke="${colour}" stroke-width="0.8" opacity="0.8"/>`
    return `<g data-sim-head="${current.process}">${bit}</g>`
  })()

  // A small oblique body so the panel reads as a real panel, not a rectangle.
  const body = `<path d="M ${pad.toFixed(2)} ${(topY + height).toFixed(2)} L ${(pad + width).toFixed(2)} ${(topY + height).toFixed(2)} L ${(pad + width + depth).toFixed(2)} ${(topY + height - depth).toFixed(2)} L ${(pad + depth).toFixed(2)} ${(topY + height - depth).toFixed(2)} Z" fill="${light ? '#e2e8f0' : '#0e1a2d'}" stroke="${light ? '#94a3b8' : '#334155'}" stroke-width="0.8"/>
    <path d="M ${(pad + width).toFixed(2)} ${topY.toFixed(2)} L ${(pad + width + depth).toFixed(2)} ${(topY - depth).toFixed(2)} L ${(pad + width + depth).toFixed(2)} ${(topY + height - depth).toFixed(2)} L ${(pad + width).toFixed(2)} ${(topY + height).toFixed(2)} Z" fill="${light ? '#cbd5e1' : '#14243c'}" stroke="${light ? '#94a3b8' : '#334155'}" stroke-width="0.8"/>`

  const grid = Array.from({ length: 9 }, (_, index) => {
    const fraction = (index + 1) / 10
    const x = pad + width * fraction
    const y = topY + height * fraction
    return `<line x1="${x.toFixed(2)}" y1="${topY}" x2="${x.toFixed(2)}" y2="${(topY + height).toFixed(2)}" stroke="${light ? '#dbe3ee' : '#1e3a5f'}" stroke-width="0.3"/>
      <line x1="${pad}" y1="${y.toFixed(2)}" x2="${(pad + width).toFixed(2)}" y2="${y.toFixed(2)}" stroke="${light ? '#dbe3ee' : '#1e3a5f'}" stroke-width="0.3"/>`
  }).join('')

  const ruler = (() => {
    const x = pad + width + depth * 0.45
    const y = topY + height - Math.min(height * 0.55, 130)
    const length = Math.min(height * 0.55, 130)
    return `<line x1="${x.toFixed(2)}" y1="${(y + length).toFixed(2)}" x2="${x.toFixed(2)}" y2="${y.toFixed(2)}" stroke="${light ? '#64748b' : '#64748b'}" stroke-width="1"/>
      <text x="${(x + 4).toFixed(2)}" y="${(y + 8).toFixed(2)}" fill="${light ? '#475569' : '#94a3b8'}" font-size="${Math.max(6, 9 * scale)}" font-family="Segoe UI, Arial">Z 0</text>
      <text x="${(x + 4).toFixed(2)}" y="${(y + length).toFixed(2)}" fill="${light ? '#475569' : '#94a3b8'}" font-size="${Math.max(6, 9 * scale)}" font-family="Segoe UI, Arial">Z −${timeline.thickness}</text>`
  })()

  const legendItems = [
    { colour: PROCESS_COLOUR.drill, label: tx('sim_process_drill') },
    { colour: PROCESS_COLOUR.mill, label: tx('sim_process_mill') },
    { colour: PROCESS_COLOUR.laser, label: tx('sim_process_laser') },
    { colour: '#475569', label: tx('sim_legend_rapid') },
  ]
  const legendSvg = legendItems.map((item, index) => {
    const x = pad + index * Math.max(90, width / 5)
    return `<line x1="${x.toFixed(2)}" y1="${(viewHeight - 12).toFixed(2)}" x2="${(x + 16).toFixed(2)}" y2="${(viewHeight - 12).toFixed(2)}" stroke="${item.colour}" stroke-width="3" stroke-linecap="round"/>
      <text x="${(x + 21).toFixed(2)}" y="${(viewHeight - 8).toFixed(2)}" fill="${light ? '#475569' : '#94a3b8'}" font-size="${Math.max(6, 9 * scale)}" font-family="Segoe UI, Arial">${escape(item.label)}</text>`
  }).join('')

  const currentText = current
    ? `${escape(tx(`sim_process_${current.process}`))} · X ${current.to.x.toFixed(1)} · Y ${current.to.y.toFixed(1)} · Z ${current.to.z.toFixed(1)}`
    : tx('sim_empty')

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewWidth.toFixed(2)} ${viewHeight.toFixed(2)}" width="100%" style="max-height:360px;background:${light ? '#f8fafc' : '#0b1220'};border-radius:7px">
    <defs>
      <linearGradient id="sim-face" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${light ? '#ffffff' : '#1b2f4d'}"/>
        <stop offset="1" stop-color="${light ? '#eef2f7' : '#122138'}"/>
      </linearGradient>
      <linearGradient id="sim-beam" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="rgba(251,113,133,0.1)"/>
        <stop offset="1" stop-color="rgba(251,113,133,0.85)"/>
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="${viewWidth.toFixed(2)}" height="${viewHeight.toFixed(2)}" fill="${light ? '#f8fafc' : '#0b1220'}"/>
    <rect x="0" y="0" width="${viewWidth.toFixed(2)}" height="4" fill="${light ? '#e2e8f0' : '#1e293b'}"/>
    <rect x="0" y="0" width="${(viewWidth * progress).toFixed(2)}" height="4" fill="#38bdf8"/>
    <text x="${pad}" y="${(pad - 4).toFixed(2)}" fill="${light ? '#0f172a' : '#e2e8f0'}" font-size="${Math.max(8, 11 * scale)}" font-family="Segoe UI, Arial" font-weight="600">${escape(tx('sim_face_top'))} · ${width} × ${height} × ${timeline.thickness} mm</text>
    ${body}
    <rect x="${pad}" y="${topY}" width="${width}" height="${height}" fill="url(#sim-face)" stroke="${light ? '#94a3b8' : '#64748b'}" stroke-width="1"/>
    ${grid}
    ${rapidPath}
    ${path(face, toFace, light ? '#cbd5e1' : '#334155', '2 3', Math.max(0.35, width / 1200))}
    ${processPath(face, toFace)}
    ${holes}
    ${head}
    ${ruler}
    <rect x="${pad}" y="${stripY}" width="${width}" height="${strip * 4}" fill="${light ? '#eef2f7' : '#122138'}" stroke="${light ? '#94a3b8' : '#64748b'}" stroke-width="1"/>
    <text x="${pad + 4}" y="${stripY + 11}" fill="${light ? '#475569' : '#94a3b8'}" font-size="${Math.max(6, 9 * scale)}" font-family="Segoe UI, Arial">${escape(tx('sim_face_edge'))} · ${width} × ${timeline.thickness} mm</text>
    ${path(edge, toEdge, '#f59e0b', '0', 1.4)}
    ${path(edge, toEdge, light ? '#cbd5e1' : '#334155', '2 3', 0.5)}
    <text x="${pad}" y="${(stripY + strip * 4 + 15).toFixed(2)}" fill="${light ? '#334155' : '#cbd5e1'}" font-size="${Math.max(7, 10 * scale)}" font-family="Segoe UI, Arial">${escape(tx('sim_current'))}: ${stepIndex + 1} / ${timeline.steps.length} · ${escape(currentText)}</text>
    ${legendSvg}
  </svg>`
}
