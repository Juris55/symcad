import { describe, expect, it } from 'vitest'
import { prismFromPlan, prismPlan, treatPrismPlan } from '../src/renderer/features/geometry/standardParts'
import { repairForExport, repairStats } from '../src/renderer/features/mesh/repair'

/**
 * Prism side edges are polygon corners. Treating them in the plan is exact for
 * every side count, while overlapping 3D cutters tore square and octagonal
 * prisms (and the side-only path had open edges even on a hexagon).
 */
describe('prism plan edge treatment', () => {
  it('treats one vertical edge and mixed sides without opening the mesh', () => {
    const plan = prismPlan(24, 6)
    const single = plan.map((_, index) => (index === 2 ? { radius: 5, side: 'inner' as const } : null))
    for (const round of [true, false]) {
      const treated = treatPrismPlan(plan, single, round)
      const only = repairForExport(prismFromPlan(treated, 40, 0, false, 'all', 'outer'))
      expect(repairStats(only, 1e-3)).toMatchObject({ boundary: 0, filled: 0 })
      const all = repairForExport(prismFromPlan(treated, 40, 4, round, 'all', 'outer'))
      expect(repairStats(all, 1e-3)).toMatchObject({ boundary: 0, filled: 0 })
    }
    const mixed = plan.map((_, index) => ({ radius: 5, side: index % 2 === 0 ? 'inner' as const : 'outer' as const }))
    const treated = treatPrismPlan(plan, mixed, true)
    const all = repairForExport(prismFromPlan(treated, 40, 4, true, 'all', 'inner'))
    expect(repairStats(all, 1e-3)).toMatchObject({ boundary: 0, filled: 0 })
  })

  for (const sides of [3, 4, 6, 8]) {
    for (const kind of ['fillet', 'chamfer'] as const) {
      for (const side of ['outer', 'inner'] as const) {
        it(`${sides}-sided ${kind} ${side}: side-only and all-edge are closed`, () => {
          const plan = prismPlan(24, sides)
          const round = kind === 'fillet'
          const treatments = plan.map(() => ({ radius: 3, side }))
          const treated = treatPrismPlan(plan, treatments, round)
          const only = repairForExport(prismFromPlan(treated, 40, 0, false, 'all', 'outer'))
          expect(repairStats(only, 1e-3)).toMatchObject({ boundary: 0, filled: 0 })
          const all = repairForExport(prismFromPlan(treated, 40, 3, round, 'all', side))
          expect(repairStats(all, 1e-3)).toMatchObject({ boundary: 0, filled: 0 })
        })
      }
    }
  }
})
