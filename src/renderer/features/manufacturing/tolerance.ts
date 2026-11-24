import { iso2768 } from '../geometry/fits'

/**
 * Tolerance stack-up for a dimension chain.
 *
 * A drawing states single tolerances; an assembly fails or fits because they
 * add up. Worst case sums every contributor (100 % of tolerance, every part at
 * its limit); RSS adds them statistically, which is what a capable process
 * really produces. Both are reported so the drawing note can state the method.
 */
export type StackMethod = 'worst' | 'rss'

export interface ToleranceContributor {
  name: string
  /** Nominal contribution to the chain, millimetres (signed). */
  nominal: number
  /** Bilateral tolerance, ± millimetres. */
  tolerance: number
}

export interface StackUpResult {
  nominal: number
  min: number
  max: number
  /** Half-width of the resulting tolerance. */
  band: number
  method: StackMethod
  contributors: ToleranceContributor[]
}

export function stackUp(contributors: ToleranceContributor[], method: StackMethod = 'worst'): StackUpResult {
  const nominal = contributors.reduce((sum, entry) => sum + entry.nominal, 0)
  const worst = contributors.reduce((sum, entry) => sum + Math.abs(entry.tolerance), 0)
  const rss = Math.sqrt(contributors.reduce((sum, entry) => sum + entry.tolerance ** 2, 0))
  const band = method === 'rss' ? rss : worst
  return {
    nominal: Math.round(nominal * 1000) / 1000,
    min: Math.round((nominal - band) * 1000) / 1000,
    max: Math.round((nominal + band) * 1000) / 1000,
    band: Math.round(band * 1000) / 1000,
    method,
    contributors: contributors.map((entry) => ({ ...entry })),
  }
}

export interface ToleranceBand { upTo: number; value: number }

const ISO_2768_RANGES: number[] = [0.5, 3, 6, 30, 120, 400, 1000, 2000, 4000]

/** The tabulated ISO 2768 band for a size, for a table in the dialog. */
export function toleranceTable(classification: 'f' | 'm' | 'c' | 'v' = 'm'): ToleranceBand[] {
  const bands: ToleranceBand[] = []
  for (let index = 0; index < ISO_2768_RANGES.length - 1; index += 1) {
    const upTo = ISO_2768_RANGES[index + 1]
    bands.push({ upTo, value: iso2768((ISO_2768_RANGES[index] + upTo) / 2, classification) })
  }
  return bands
}

/** Which ISO 2768 class a wanted ± tolerance corresponds to at this size. */
export function suggestClass(size: number, tolerance: number): 'f' | 'm' | 'c' | 'v' {
  const classes: Array<'f' | 'm' | 'c' | 'v'> = ['f', 'm', 'c', 'v']
  let best: 'f' | 'm' | 'c' | 'v' = 'm'
  let bestDelta = Infinity
  for (const entry of classes) {
    const delta = Math.abs(iso2768(size, entry) - tolerance)
    if (delta < bestDelta) { bestDelta = delta; best = entry }
  }
  return best
}
