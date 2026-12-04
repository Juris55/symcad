import { formatDimension, roundDimension } from './furnitureDimensions'
import { SETUP_NOTES } from './furniture'
import { contouredOps } from './furnitureProjectGeometry'
import type { FurnitureProject } from './furnitureProjects'
import { nestPro, type NestConfig, type NestPlan } from './nestPro'
import { simulateFurniture, type SimPoint, type SimProcess, type SimSetup, type SimKind } from './simulation'
import type { MachineSettings } from './toolpath'

/**
 * The whole job on the sheet, before the program leaves the office.
 *
 * The part simulation shows one panel turned in the hand; a nested job is made
 * on a 2800 × 2070 sheet with every part lying where the nester put it. This
 * module nests the bill of parts and moves the machining into the sheet's own
 * coordinates, so the operator can watch every pass before exporting the
 * G-code.
 *
 * A joiner runs the sheet twice. The face pass drills and mills on the full
 * sheet, with the panels lying flat; the edge pass turns the same panels on
 * edge for the side setups (`side-front`, `side-back`, `side-left`,
 * `side-right`) — the confirmats, the back-panel screws and any groove cut from
 * an edge. Both passes are kept in one timeline, and `sheetSimPass` picks the
 * one the dialog shows, so nothing in the program is left out of the review.
 */
export type SheetSimPass = 'face' | 'edge'

/** Which panel edge a side setup machines. */
export type SheetSimEdge = 'front' | 'back' | 'left' | 'right'

export interface SheetSimPart {
  code: string
  nameKey: string
  x: number
  y: number
  width: number
  height: number
  rotated: boolean
  /** Part index in the bill of parts, so the label matches the cut list. */
  partIndex: number
  /** Panel thickness, mm: the edge strip is drawn across it. */
  thickness: number
}

export interface SheetSimStep {
  index: number
  sheetIndex: number
  kind: SimKind
  process: SimProcess
  setup: SimSetup
  toolId: string
  labelKey: string
  from: SimPoint
  to: SimPoint
  feed: number
  diameter: number
  duration: number
  part: string
  partIndex: number
  /** Which pass of the sheet the step belongs to. */
  pass: SheetSimPass
  /** The panel edge a side setup machines. */
  edge?: SheetSimEdge
  /** Position along the edge, mm from its left end. */
  along?: number
  /** Position across the panel thickness, mm from the machined face. */
  across?: number
  /** Full length of the machined edge, mm. */
  edgeLength?: number
}

export interface SheetSimSheet {
  index: number
  width: number
  height: number
  parts: SheetSimPart[]
  minutes: number
  cutLength: number
}

/** What one pass costs, so the dialog can show both before the switch. */
export interface SheetSimPassTotal {
  steps: number
  minutes: number
  cutLength: number
}

export interface SheetSimPlan {
  config: NestConfig
  nest: NestPlan
  sheets: SheetSimSheet[]
  steps: SheetSimStep[]
  minutes: number
  cutLength: number
  unplaced: string[]
  /** Steps, time and cut length of each pass of the job. */
  passes: Record<SheetSimPass, SheetSimPassTotal>
}

/** Pieces whose decor grain must follow the sheet, so the nester cannot turn them. */
const GRAIN_BOUND = new Set(['back', 'drawerBottom', 'upperBack'])

const EDGE_OF: Partial<Record<SimSetup, SheetSimEdge>> = {
  'side-front': 'front',
  'side-back': 'back',
  'side-left': 'left',
  'side-right': 'right',
}

const edgeOf = (setup: SimSetup): SheetSimEdge | undefined => EDGE_OF[setup]

/** `ui.`-free label key of a setup, the way the step table expects it. */
const setupLabel = (setup: SimSetup): string =>
  (SETUP_NOTES.find((note) => note.setup === setup)?.labelKey ?? 'ui.furn_setup_top').replace('ui.', '')

/** A sheet step per operation of every nested part, both passes, in sheet coordinates. */
export function sheetSimulation(project: FurnitureProject, machine: MachineSettings, config: NestConfig): SheetSimPlan {
  const byCode = new Map(project.parts.map((part, index) => [part.code, { part, index }]))
  const nestParts = project.parts.map((part) => ({
    id: part.code,
    name: part.code,
    width: Math.max(10, Math.round(part.width)),
    depth: Math.max(10, Math.round(part.height)),
    quantity: Math.max(1, Math.round(part.quantity)),
    grain: !GRAIN_BOUND.has(part.role),
    banding: '',
  }))
  const nest = nestPro(nestParts, config)
  const sheets: SheetSimSheet[] = nest.sheets.map((sheet) => ({
    index: sheet.index,
    width: config.sheet.width,
    height: config.sheet.depth,
    parts: [],
    minutes: 0,
    cutLength: 0,
  }))
  const steps: SheetSimStep[] = []
  const passMinutes: Record<SheetSimPass, number> = { face: 0, edge: 0 }
  const passCut: Record<SheetSimPass, number> = { face: 0, edge: 0 }
  let minutes = 0
  let cutLength = 0

  // Every nested part is drawn on its sheet once; the two passes share it, so
  // the operator sees the same sheet turned over in the second run.
  const placed = nest.placements.flatMap((placement) => {
    const entry = byCode.get(placement.name)
    const sheet = sheets[placement.sheet]
    if (!entry || !sheet) return []
    sheet.parts.push({
      code: entry.part.code,
      nameKey: entry.part.nameKey,
      x: placement.x,
      y: placement.y,
      width: placement.width,
      height: placement.depth,
      rotated: placement.rotated,
      partIndex: entry.index,
      thickness: entry.part.thickness,
    })
    return [{ placement, sheet, part: entry.part, partIndex: entry.index }]
  })

  const passes: SheetSimPass[] = ['face', 'edge']
  for (const sheet of sheets) {
    for (const pass of passes) {
      for (const { placement, part, partIndex } of placed.filter((entry) => entry.sheet === sheet)) {
        const ops = contouredOps(part).filter((op) => (pass === 'face' ? op.setup === 'top' : op.setup !== 'top'))
        if (!ops.length) continue
        const timeline = simulateFurniture(ops, machine, {
          width: part.width, height: part.height, thickness: part.thickness, materialId: part.material,
        })
        // A quarter turn on the sheet moves the part's own X to the sheet's Y.
        const map = (point: SimPoint): SimPoint => placement.rotated
          ? { x: placement.x + point.y, y: placement.y + (part.width - point.x), z: point.z }
          : { x: placement.x + point.x, y: placement.y + point.y, z: point.z }
        // A side setup runs along one edge (x) and across the thickness (y), so
        // the point is folded back onto the panel outline on the sheet.
        const onEdge = (point: SimPoint, edge: SheetSimEdge): { point: SimPoint; along: number; across: number } => {
          const along = point.x
          const across = point.y
          const local: SimPoint = edge === 'front' ? { x: along, y: across, z: point.z }
            : edge === 'back' ? { x: along, y: part.height - across, z: point.z }
              : edge === 'left' ? { x: across, y: along, z: point.z }
                : { x: part.width - across, y: along, z: point.z }
          return { point: { ...map(local), z: point.z }, along, across }
        }
        const mapped = timeline.steps
          // Setup and tool lines belong to the part, not to the sheet walk; the
          // pass header below replaces them.
          .filter((step) => step.kind !== 'setup' && step.kind !== 'tool')
          .map((step) => {
            const edge = edgeOf(step.setup)
            if (!edge) return { ...step, pass, from: map(step.from), to: map(step.to) } as unknown as SheetSimStep
            const from = onEdge(step.from, edge)
            const to = onEdge(step.to, edge)
            return {
              ...step, pass, edge,
              from: from.point, to: to.point,
              along: to.along, across: to.across,
              edgeLength: edge === 'front' || edge === 'back' ? part.width : part.height,
            } as unknown as SheetSimStep
          })
        let lastSetup: SimSetup | '' = ''
        for (const step of mapped) {
          if (step.setup !== lastSetup) {
            // One header per setup: the face pass starts at the part, the edge
            // pass names the edge the panel is turned on.
            steps.push({
              ...step,
              index: steps.length,
              sheetIndex: sheet.index,
              part: part.code,
              partIndex,
              kind: 'setup',
              process: 'drill',
              toolId: 'none',
              labelKey: pass === 'face' ? 'sheetsim_part_start' : setupLabel(step.setup),
              from: step.from,
              to: step.from,
              feed: 0,
              diameter: 0,
              duration: 400,
            })
            lastSetup = step.setup
          }
          steps.push({ ...step, index: steps.length, sheetIndex: sheet.index, part: part.code, partIndex })
        }
        sheet.minutes = Math.round((sheet.minutes + timeline.minutes) * 10) / 10
        sheet.cutLength += timeline.cutLength
        minutes += timeline.minutes
        cutLength += timeline.cutLength
        passMinutes[pass] += timeline.minutes
        passCut[pass] += timeline.cutLength
      }
    }
  }

  const passTotal = (pass: SheetSimPass): SheetSimPassTotal => ({
    steps: steps.filter((step) => step.pass === pass).length,
    minutes: Math.round(passMinutes[pass] * 10) / 10,
    cutLength: Math.round(passCut[pass]),
  })

  return {
    config,
    nest,
    sheets,
    steps,
    minutes: Math.round(minutes * 10) / 10,
    cutLength: Math.round(cutLength),
    unplaced: nest.unplaced,
    passes: { face: passTotal('face'), edge: passTotal('edge') },
  }
}

/**
 * One pass of the same job, with its own step numbering, time and cut length:
 * the dialog can walk the face work and the edge setups separately without
 * building the plan twice.
 */
export function sheetSimPass(plan: SheetSimPlan, pass: SheetSimPass): SheetSimPlan {
  const steps = plan.steps.filter((step) => step.pass === pass).map((step, index) => ({ ...step, index }))
  return {
    ...plan,
    steps,
    minutes: plan.passes[pass].minutes,
    cutLength: plan.passes[pass].cutLength,
  }
}

/** SVG attribute numbers stay dotted, so a comma cannot break the drawing. */
const fmt = (value: number): string => String(roundDimension(value))

const PROCESS_COLOUR: Record<SimProcess, string> = {
  drill: '#38bdf8',
  mill: '#f59e0b',
  laser: '#fb7185',
}

const escape = (value: string): string => value.replace(/[&<>\"]/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
}[character] ?? character))

/**
 * One sheet with its parts, the travelled path and the tool head at the
 * current step. Everything is drawn in sheet millimetres, so the picture is the
 * same size the operator has on the machine table.
 *
 * On the edge pass the sheet keeps the tool position, and the edge being
 * machined is unrolled into a full-width strip under it: edge work is invisible
 * in a flat view, and the strip shows the bores and grooves at a size the
 * operator can check before the panel is turned.
 */
export function sheetSimulationSvg(
  plan: SheetSimPlan,
  sheetIndex: number,
  stepIndex: number,
  tx: (key: string) => string,
  pass: SheetSimPass = 'face',
): string {
  const sheet = plan.sheets[Math.max(0, Math.min(sheetIndex, plan.sheets.length - 1))]
  if (!sheet) return ''
  const width = Math.max(50, sheet.width)
  const height = Math.max(50, sheet.height)
  const pad = Math.max(40, Math.max(width, height) * 0.035)
  const padTop = pad * 2.4
  const legend = 70
  const font = Math.max(28, Math.min(width, height) / 34)
  // The edge strip is a detail view under the sheet, so it gets its own room
  // and never pushes into the legend.
  const stripRoom = pass === 'edge' ? 210 + font * 1.3 : 0
  const viewWidth = width + pad * 2
  const viewHeight = height + padTop + pad + legend + stripRoom
  const own = plan.steps.filter((step) => step.sheetIndex === sheet.index)
  const path = own.filter((step) => step.index <= stepIndex)
  const current = plan.steps[stepIndex]
  const head = current && current.sheetIndex === sheet.index ? current : undefined
  const total = Math.max(1, plan.steps.length)
  const progress = Math.max(0, Math.min(1, (stepIndex + 1) / total))
  const scale = Math.max(1, width / 700)

  const parts = sheet.parts.map((part) => {
    const active = head?.part === part.code
    const fill = active ? '#fde68a' : '#f8fafc'
    return `<g><rect x="${fmt(part.x)}" y="${fmt(part.y)}" width="${fmt(part.width)}" height="${fmt(part.height)}" fill="${fill}" stroke="${active ? '#b45309' : '#334155'}" stroke-width="${(active ? 3 : 1.6) * scale}"/>`
      + `<text x="${fmt(part.x + part.width / 2)}" y="${fmt(part.y + part.height / 2 + font * 0.35)}" text-anchor="middle" font-family="Segoe UI, Arial" font-size="${fmt(Math.min(font, Math.max(14, Math.min(part.width, part.height) / 5)))}" font-weight="700" fill="#0f172a">${escape(part.code)}</text></g>`
  }).join('')

  const paths = (['drill', 'mill'] as SimProcess[]).map((process) => path
    .filter((step) => step.process === process && (step.kind === 'cut' || step.kind === 'plunge'))
    .map((step) => `<line x1="${fmt(step.from.x)}" y1="${fmt(step.from.y)}" x2="${fmt(step.to.x)}" y2="${fmt(step.to.y)}" stroke="${PROCESS_COLOUR[process]}" stroke-width="${fmt((pass === 'edge' ? 2.4 : 1.6) * scale)}" stroke-linecap="round" opacity="0.95"/>`)
    .join('')).join('')

  const drills = path
    .filter((step) => step.kind === 'plunge')
    .map((step) => `<circle cx="${fmt(step.to.x)}" cy="${fmt(step.to.y)}" r="${fmt(Math.max(pass === 'edge' ? 3 : 1.2, step.diameter / 2))}" fill="#0b1220" stroke="${PROCESS_COLOUR.drill}" stroke-width="${fmt(0.8 * scale)}"/>`)
    .join('')

  const headMark = head && head.kind !== 'setup'
    ? `<g data-sheetsim-head="${head.process}">`
      + `<circle cx="${fmt(head.to.x)}" cy="${fmt(head.to.y)}" r="${fmt(Math.max(6, head.diameter / 2 + 8))}" fill="rgba(245,158,11,0.18)" stroke="#f59e0b" stroke-width="${fmt(1.6 * scale)}"/>`
      + `<circle cx="${fmt(head.to.x)}" cy="${fmt(head.to.y)}" r="${fmt(Math.max(4, head.diameter / 2))}" fill="${PROCESS_COLOUR[head.process]}" stroke="#0b1220" stroke-width="${fmt(0.8 * scale)}"/></g>`
    : ''

  // The edge pass: the edge under the tool, unrolled under the sheet. Thickness
  // is drawn five times larger than life so a Ø3 pilot is still a dot.
  const strip = (() => {
    if (pass !== 'edge' || !head || head.pass !== 'edge') return ''
    const edge = head.edge ?? 'front'
    const edgeLength = Math.max(1, head.edgeLength ?? width)
    // The strip is a detail view: a 350 mm panel edge fills the same width as a
    // 2800 mm sheet edge, so a Ø3 pilot still reads as a dot.
    const stripScale = Math.min(6, Math.max(1, (width * 0.98) / edgeLength))
    const panel = sheet.parts.find((part) => part.code === head.part)
    const thickness = Math.max(4, panel?.thickness ?? 18)
    // Thickness is drawn tall enough to read a pilot hole, so the strip gets
    // its own scale across the edge.
    const acrossScale = 200 / thickness
    const band = thickness * acrossScale
    const stripTop = padTop + height + pad * 0.5 + font * 1.3
    const toStrip = (step: { along?: number; across?: number }) => ({
      x: pad + (step.along ?? 0) * stripScale,
      y: stripTop + (step.across ?? 0) * acrossScale,
    })
    const edgeSteps = plan.steps.filter((step) => step.index <= stepIndex && step.pass === 'edge'
      && step.part === head.part && step.setup === head.setup)
    // The strip is one line of travel: each move runs from the previous point,
    // exactly as the head walks the edge on the machine.
    let previous: { x: number; y: number } | null = null
    const moves = edgeSteps
      .filter((step) => step.kind === 'cut' || step.kind === 'rapid' || step.kind === 'retract')
      .map((step) => {
        const point = toStrip(step)
        const line = previous
          ? `<line x1="${fmt(previous.x)}" y1="${fmt(previous.y)}" x2="${fmt(point.x)}" y2="${fmt(point.y)}" stroke="${step.kind === 'cut' ? PROCESS_COLOUR[step.process] : '#64748b'}" stroke-width="${fmt(step.kind === 'cut' ? 3 : 1)}" stroke-dasharray="${step.kind === 'cut' ? '0' : '3 4'}" stroke-linecap="round"/>`
          : ''
        previous = point
        return line
      }).join('')
    const bores = edgeSteps
      .filter((step) => step.kind === 'plunge')
      .map((step) => {
        const point = toStrip(step)
        return `<ellipse cx="${fmt(point.x)}" cy="${fmt(point.y)}" rx="${fmt(Math.max(4, (step.diameter / 2) * stripScale))}" ry="${fmt(Math.max(5, (step.diameter / 2) * acrossScale))}" fill="#0b1220" stroke="${PROCESS_COLOUR.drill}" stroke-width="${fmt(1.2 * scale)}"/>`
      }).join('')
    const tip = head.kind === 'setup' ? '' : (() => {
      const point = toStrip(head)
      return `<g data-sheetsim-edge-head="${head.process}"><ellipse cx="${fmt(point.x)}" cy="${fmt(point.y)}" rx="${fmt(Math.max(9, (head.diameter / 2 + 2) * stripScale))}" ry="${fmt(Math.max(11, (head.diameter / 2 + 2) * acrossScale))}" fill="rgba(245,158,11,0.2)" stroke="#f59e0b" stroke-width="2"/>`
        + `<ellipse cx="${fmt(point.x)}" cy="${fmt(point.y)}" rx="${fmt(Math.max(4, (head.diameter / 2) * stripScale))}" ry="${fmt(Math.max(5, (head.diameter / 2) * acrossScale))}" fill="${PROCESS_COLOUR[head.process]}" stroke="#0b1220"/></g>`
    })()
    const setupName = tx(setupLabel(head.setup))
    return `<g data-sheetsim-edge="${edge}">`
      + `<text x="${fmt(pad)}" y="${fmt(stripTop - font * 0.45)}" font-family="Segoe UI, Arial" font-size="${fmt(font * 0.95)}" font-weight="700" fill="#0f172a">${escape(`${tx('sheetsim_edge_strip')} · ${head.part} · ${setupName} · ${formatDimension(edgeLength)} × ${formatDimension(thickness)} mm`)}</text>`
      + `<rect x="${fmt(pad)}" y="${fmt(stripTop)}" width="${fmt(edgeLength * stripScale)}" height="${fmt(band)}" fill="#f1f5f9" stroke="#334155" stroke-width="${fmt(1.4 * scale)}"/>`
      + `<line x1="${fmt(pad)}" y1="${fmt(stripTop)}" x2="${fmt(pad + edgeLength * stripScale)}" y2="${fmt(stripTop)}" stroke="#94a3b8" stroke-width="${fmt(1.2 * scale)}"/>`
      + `<line x1="${fmt(pad)}" y1="${fmt(stripTop + band)}" x2="${fmt(pad + edgeLength * stripScale)}" y2="${fmt(stripTop + band)}" stroke="#94a3b8" stroke-width="${fmt(1.2 * scale)}"/>`
      + moves + bores + tip
      + '</g>'
  })()

  const grid = Array.from({ length: 5 }, (_, index) => {
    const fraction = (index + 1) / 6
    return `<line x1="${fmt(width * fraction)}" y1="0" x2="${fmt(width * fraction)}" y2="${fmt(height)}" stroke="#e2e8f0" stroke-width="${fmt(0.8 * scale)}"/>`
      + `<line x1="0" y1="${fmt(height * fraction)}" x2="${fmt(width)}" y2="${fmt(height * fraction)}" stroke="#e2e8f0" stroke-width="${fmt(0.8 * scale)}"/>`
  }).join('')

  const legendItems = [
    { colour: PROCESS_COLOUR.drill, label: tx('sim_process_drill') },
    { colour: PROCESS_COLOUR.mill, label: tx('sim_process_mill') },
    { colour: '#94a3b8', label: tx('sheetsim_offcut') },
  ]
  const legendSvg = legendItems.map((item, index) => {
    const x = pad + index * Math.max(width / 4, 220)
    const y = viewHeight - legend * 0.45
    return `<line x1="${fmt(x)}" y1="${fmt(y)}" x2="${fmt(x + 36)}" y2="${fmt(y)}" stroke="${item.colour}" stroke-width="${fmt(3 * scale)}" stroke-linecap="round"/>`
      + `<text x="${fmt(x + 46)}" y="${fmt(y + font * 0.4)}" font-family="Segoe UI, Arial" font-size="${fmt(font * 0.9)}" fill="#475569">${escape(item.label)}</text>`
  }).join('')

  const setupName = head && head.setup !== 'top' ? ` · ${tx(setupLabel(head.setup))}` : ''
  const status = head
    ? `${tx(pass === 'edge' ? 'sheetsim_pass_edge' : 'sheetsim_pass_face')}${setupName}: ${escape(head.part)} · ${tx(`sim_process_${head.process}`)} · X ${fmt(head.to.x)} · Y ${fmt(head.to.y)} · Z ${fmt(head.to.z)}`
    : tx('sheetsim_empty')

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fmt(viewWidth)} ${fmt(viewHeight)}" width="100%" style="max-height:520px;background:#ffffff;border-radius:6px" data-sheetsim-svg="${sheet.index}" data-sheetsim-pass="${pass}">`
    + `<rect x="0" y="0" width="${fmt(viewWidth)}" height="${fmt(viewHeight)}" fill="#ffffff"/>`
    + `<rect x="0" y="0" width="${fmt(viewWidth * progress)}" height="6" fill="#0ea5e9"/>`
    + `<text x="${fmt(pad)}" y="${fmt(pad * 0.85)}" font-family="Segoe UI, Arial" font-size="${fmt(font * 1.05)}" font-weight="700" fill="#0f172a">${escape(`${tx('sheetsim_sheet')} ${sheet.index + 1} · ${fmt(width)} × ${fmt(height)} mm`)}</text>`
    + `<text x="${fmt(pad)}" y="${fmt(pad * 0.85 + font * 1.35)}" font-family="Segoe UI, Arial" font-size="${fmt(font * 0.92)}" fill="#0f172a" font-weight="600">${escape(status)}</text>`
    + `<g transform="translate(${fmt(pad)} ${fmt(padTop)})">`
    + `<rect x="0" y="0" width="${fmt(width)}" height="${fmt(height)}" fill="#fffdf5" stroke="#0f172a" stroke-width="${fmt(2 * scale)}"/>`
    + grid + parts + paths + drills + headMark
    + '</g>'
    + strip
    + legendSvg
    + '</svg>'
}
