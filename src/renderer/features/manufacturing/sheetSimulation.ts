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
 * module nests the bill of parts, takes the face operations of each part and
 * moves them into the sheet's own coordinates, so the operator can watch the
 * drill and the cutter travel from part to part and only then export the
 * G-code. Edge drilling is a second pass on a separate setup, so the sheet walk
 * covers the face work that actually happens on the full sheet.
 */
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
}

export interface SheetSimSheet {
  index: number
  width: number
  height: number
  parts: SheetSimPart[]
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
}

/** Pieces whose decor grain must follow the sheet, so the nester cannot turn them. */
const GRAIN_BOUND = new Set(['back', 'drawerBottom', 'upperBack'])

/** A sheet step per face operation of every nested part, in sheet coordinates. */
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
  let minutes = 0
  let cutLength = 0

  for (const placement of nest.placements) {
    const entry = byCode.get(placement.name)
    const sheet = sheets[placement.sheet]
    if (!entry || !sheet) continue
    const { part, index: partIndex } = entry
    sheet.parts.push({
      code: part.code,
      nameKey: part.nameKey,
      x: placement.x,
      y: placement.y,
      width: placement.width,
      height: placement.depth,
      rotated: placement.rotated,
      partIndex,
    })
    // The face work happens on the full sheet; side drilling is a separate setup.
    const ops = contouredOps(part).filter((op) => op.setup === 'top')
    if (!ops.length) continue
    const timeline = simulateFurniture(ops, machine, {
      width: part.width, height: part.height, thickness: part.thickness, materialId: part.material,
    })
    // A quarter turn on the sheet moves the part's own X to the sheet's Y.
    const map = (point: SimPoint): SimPoint => placement.rotated
      ? { x: placement.x + point.y, y: placement.y + (part.width - point.x), z: point.z }
      : { x: placement.x + point.x, y: placement.y + point.y, z: point.z }
    const start = map({ x: 0, y: 0, z: machine.safeZ })
    steps.push({
      index: steps.length, sheetIndex: sheet.index, kind: 'setup', process: 'drill', setup: 'top',
      toolId: 'none', labelKey: 'sheetsim_part_start', from: start, to: start,
      feed: 0, diameter: 0, duration: 400, part: part.code, partIndex,
    })
    for (const step of timeline.steps) {
      // Setup and tool lines belong to the part, not to the sheet walk.
      if (step.kind === 'setup' || step.kind === 'tool') continue
      steps.push({
        ...step,
        index: steps.length,
        sheetIndex: sheet.index,
        from: map(step.from),
        to: map(step.to),
        part: part.code,
        partIndex,
      })
    }
    sheet.minutes = Math.round((sheet.minutes + timeline.minutes) * 10) / 10
    sheet.cutLength += timeline.cutLength
    minutes += timeline.minutes
    cutLength += timeline.cutLength
  }

  return {
    config,
    nest,
    sheets,
    steps,
    minutes: Math.round(minutes * 10) / 10,
    cutLength: Math.round(cutLength),
    unplaced: nest.unplaced,
  }
}

const fmt = (value: number): string => String(Math.round(value * 10) / 10)

const PROCESS_COLOUR: Record<SimProcess, string> = {
  drill: '#38bdf8',
  mill: '#f59e0b',
  laser: '#fb7185',
}

const escape = (value: string): string => value.replace(/[&<>"]/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
}[character] ?? character))

/**
 * One sheet with its parts, the travelled path and the tool head at the
 * current step. Everything is drawn in sheet millimetres, so the picture is the
 * same size the operator has on the machine table.
 */
export function sheetSimulationSvg(
  plan: SheetSimPlan,
  sheetIndex: number,
  stepIndex: number,
  tx: (key: string) => string,
): string {
  const sheet = plan.sheets[Math.max(0, Math.min(sheetIndex, plan.sheets.length - 1))]
  if (!sheet) return ''
  const width = Math.max(50, sheet.width)
  const height = Math.max(50, sheet.height)
  const pad = Math.max(40, Math.max(width, height) * 0.035)
  const padTop = pad * 2.4
  const legend = 70
  const viewWidth = width + pad * 2
  const viewHeight = height + padTop + pad + legend
  const font = Math.max(28, Math.min(width, height) / 34)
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
    .map((step) => `<line x1="${fmt(step.from.x)}" y1="${fmt(step.from.y)}" x2="${fmt(step.to.x)}" y2="${fmt(step.to.y)}" stroke="${PROCESS_COLOUR[process]}" stroke-width="${fmt(1.6 * scale)}" stroke-linecap="round" opacity="0.95"/>`)
    .join('')).join('')

  const drills = path
    .filter((step) => step.kind === 'plunge')
    .map((step) => `<circle cx="${fmt(step.to.x)}" cy="${fmt(step.to.y)}" r="${fmt(Math.max(1.2, step.diameter / 2))}" fill="#0b1220" stroke="${PROCESS_COLOUR.drill}" stroke-width="${fmt(0.8 * scale)}"/>`)
    .join('')

  const headMark = head && head.kind !== 'setup'
    ? `<g data-sheetsim-head="${head.process}">`
      + `<circle cx="${fmt(head.to.x)}" cy="${fmt(head.to.y)}" r="${fmt(Math.max(6, head.diameter / 2 + 8))}" fill="rgba(245,158,11,0.18)" stroke="#f59e0b" stroke-width="${fmt(1.6 * scale)}"/>`
      + `<circle cx="${fmt(head.to.x)}" cy="${fmt(head.to.y)}" r="${fmt(Math.max(4, head.diameter / 2))}" fill="${PROCESS_COLOUR[head.process]}" stroke="#0b1220" stroke-width="${fmt(0.8 * scale)}"/></g>`
    : ''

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
    const y = padTop + height + pad * 0.9 + legend * 0.55
    return `<line x1="${fmt(x)}" y1="${fmt(y)}" x2="${fmt(x + 36)}" y2="${fmt(y)}" stroke="${item.colour}" stroke-width="${fmt(3 * scale)}" stroke-linecap="round"/>`
      + `<text x="${fmt(x + 46)}" y="${fmt(y + font * 0.4)}" font-family="Segoe UI, Arial" font-size="${fmt(font * 0.9)}" fill="#475569">${escape(item.label)}</text>`
  }).join('')

  const status = head
    ? `${tx('sheetsim_current')}: ${escape(head.part)} · ${tx(`sim_process_${head.process}`)} · X ${fmt(head.to.x)} · Y ${fmt(head.to.y)} · Z ${fmt(head.to.z)}`
    : tx('sheetsim_empty')

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fmt(viewWidth)} ${fmt(viewHeight)}" width="100%" style="max-height:520px;background:#ffffff;border-radius:6px" data-sheetsim-svg="${sheet.index}">`
    + `<rect x="0" y="0" width="${fmt(viewWidth)}" height="${fmt(viewHeight)}" fill="#ffffff"/>`
    + `<rect x="0" y="0" width="${fmt(viewWidth * progress)}" height="6" fill="#0ea5e9"/>`
    + `<text x="${fmt(pad)}" y="${fmt(pad * 0.85)}" font-family="Segoe UI, Arial" font-size="${fmt(font * 1.05)}" font-weight="700" fill="#0f172a">${escape(`${tx('sheetsim_sheet')} ${sheet.index + 1} · ${fmt(width)} × ${fmt(height)} mm`)}</text>`
    + `<text x="${fmt(pad)}" y="${fmt(pad * 0.85 + font * 1.35)}" font-family="Segoe UI, Arial" font-size="${fmt(font * 0.92)}" fill="#0f172a" font-weight="600">${escape(status)}</text>`
    + `<g transform="translate(${fmt(pad)} ${fmt(padTop)})">`
    + `<rect x="0" y="0" width="${fmt(width)}" height="${fmt(height)}" fill="#fffdf5" stroke="#0f172a" stroke-width="${fmt(2 * scale)}"/>`
    + grid + parts + paths + drills + headMark
    + '</g>'
    + legendSvg
    + '</svg>'
}
