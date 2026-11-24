import type { BufferGeometry } from 'three'
import { analyzeStatic, type FeaResult, type FeaOptions } from '../analysis/fea'

/**
 * Load cases for the quick FEA.
 *
 * One stress number answers one question; a part is checked against a set:
 * the working load, a peak load and the wrong-way load that a fitter might
 * apply. Each case is solved on the same geometry and reported together, so a
 * safety factor can be read against every scenario, and the report is plain
 * Markdown so it can be pasted into a drawing note or a job card.
 */
export interface LoadCase {
  id: string
  labelKey?: string
  force: number
  direction: NonNullable<FeaOptions['direction']>
  fixture: NonNullable<FeaOptions['fixture']>
  material: string
}

export interface CaseResult {
  case: LoadCase
  result?: FeaResult
  /** `too-thin` when the mesh cannot resolve the body, `failed` otherwise. */
  error?: 'too-thin' | 'failed'
}

export const DEFAULT_CASES: LoadCase[] = [
  { id: 'working', labelKey: 'ui.fea_case_working', force: 500, direction: 'down', fixture: 'bottom', material: 'steel' },
  { id: 'peak', labelKey: 'ui.fea_case_peak', force: 1500, direction: 'down', fixture: 'bottom', material: 'steel' },
  { id: 'side', labelKey: 'ui.fea_case_side', force: 500, direction: 'x', fixture: 'bottom', material: 'steel' },
]

export function runLoadCases(geometry: BufferGeometry, cases: LoadCase[], resolution = 10): CaseResult[] {
  return cases.map((entry) => {
    try {
      const result = analyzeStatic(geometry, {
        force: entry.force,
        direction: entry.direction,
        fixture: entry.fixture,
        material: entry.material,
        resolution,
      })
      return { case: entry, result }
    } catch (error) {
      const code = (error as { code?: string }).code
      return { case: entry, error: code === 'too-thin' ? 'too-thin' : 'failed' }
    }
  })
}

export interface ReportMeta {
  partName: string
  labels: {
    title: string
    caseName: string
    force: string
    direction: string
    fixture: string
    material: string
    stress: string
    displacement: string
    safety: string
    elements: string
    mass: string
    failed: string
    tooThin: string
    note: string
    generated: string
  }
}

const directionText = (direction: string) => direction
const round = (value: number, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits

/** Markdown table of every load case, ready for a drawing note or a job card. */
export function feaReportMarkdown(rows: CaseResult[], meta: ReportMeta): string {
  const { labels } = meta
  const lines: string[] = [
    `# ${labels.title} — ${meta.partName}`,
    '',
    `| ${labels.caseName} | ${labels.force} | ${labels.stress} | ${labels.displacement} | ${labels.safety} | ${labels.elements} | ${labels.mass} |`,
    '| --- | --- | --- | --- | --- | --- | --- |',
  ]
  for (const row of rows) {
    const name = row.case.labelKey ? row.case.labelKey.replace(/^ui\./, '') : row.case.id
    if (!row.result) {
      const reason = row.error === 'too-thin' ? labels.tooThin : labels.failed
      lines.push(`| ${name} | ${row.case.force} N (${directionText(row.case.direction)}) | ${reason} | — | — | — | — |`)
      continue
    }
    lines.push(`| ${name} | ${row.case.force} N (${directionText(row.case.direction)}) | ${round(row.result.maxStress, 1)} MPa | ${round(row.result.maxDisplacement, 4)} mm | ${round(row.result.safetyFactor, 2)} | ${row.result.elements} | ${round(row.result.massKg, 3)} kg |`)
  }
  lines.push('', `_${labels.note}_`, '', `${labels.generated}: ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`)
  return lines.join('\n')
}

/** Colour scale for a stress value, blue (low) to red (at the peak). */
export function stressColour(stress: number, peak: number): string {
  const ratio = peak > 0 ? Math.min(1, Math.max(0, stress / peak)) : 0
  const stops: Array<[number, [number, number, number]]> = [
    [0, [56, 189, 248]], [0.5, [74, 222, 128]], [0.75, [250, 204, 21]], [1, [248, 113, 113]],
  ]
  for (let index = 1; index < stops.length; index += 1) {
    const [position, colour] = stops[index]
    const [previousPosition, previousColour] = stops[index - 1]
    if (ratio <= position) {
      const t = (ratio - previousPosition) / (position - previousPosition || 1)
      const mixed = previousColour.map((value, channel) => Math.round(value + (colour[channel] - value) * t))
      return `rgb(${mixed[0]}, ${mixed[1]}, ${mixed[2]})`
    }
  }
  return 'rgb(248, 113, 113)'
}
