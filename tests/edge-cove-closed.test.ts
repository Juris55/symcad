import { describe, expect, it } from 'vitest'
import { BoxGeometry } from 'three'
import { repairForExport, repairStats } from '../src/renderer/features/mesh/repair'
import { applyEdgeFeature, detectEdges } from '../src/renderer/features/solid/edges'

/**
 * A picked edge of a box gets its cove from the boolean cutter, which leaves
 * T-junctions (177 open edges on a 80x20x60 box). The app welds and fills that
 * result before showing/applying it; without that the command refused the part
 * as "torn" and one-edge inner radii looked dead.
 *
 * A whole-box inner treatment is routed through the part builder by the app
 * (clean rim coves): twelve sequential/merged boolean coves under-cut badly, so
 * the generic path is only used for partial picks.
 */
describe('box edge coves', () => {
  it('weld the boolean result of one edge into a closed solid', () => {
    const box = new BoxGeometry(80, 20, 60, 1, 1, 1)
    const edges = detectEdges(box)
    const result = applyEdgeFeature(box, edges[0], 'fillet', 3, 'inner')
    expect(result.geometry).toBeTruthy()
    // The cutter is a real groove (quarter-cylinder), not a thin sliver.
    expect(repairStats(result.geometry!, 1e-3).triangles).toBeGreaterThan(50)
    const repaired = repairForExport(result.geometry!)
    expect(repairStats(repaired, 1e-3)).toMatchObject({ boundary: 0, degenerate: 0 })
  }, 120000)
})
