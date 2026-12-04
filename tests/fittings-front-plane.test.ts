import { describe, expect, it } from 'vitest'
import { FURNITURE_CATALOG, catalogProject } from '../src/renderer/features/manufacturing/furnitureCatalog'
import { hardwareBoxes } from '../src/renderer/features/manufacturing/furnitureProjectGeometry'

/**
 * Nothing but a pull may stand in front of the fronts.
 *
 * The shop kept seeing small blocks floating at the top and bottom of a sliding
 * cabinet - the running gear drawn as boxes on the face instead of hidden in the
 * panel grooves - and a pull at the wrong place looks the same. This walks every
 * catalogue model and reports any fitting whose body reaches beyond the front
 * face of the piece, apart from the handles, which stand off by design.
 */
describe('fittings never stand in front of the fronts', () => {
  it('keeps every box behind the front plane, handles excepted', () => {
    const problems: string[] = []
    for (const entry of FURNITURE_CATALOG) {
      const project = catalogProject(entry)
      // An under-bed drawer front is cut sideways and installed turned 90°, so
      // its face runs along X and does not describe the front plane in Z.
      const fronts = project.parts.filter((part) => ['doorLeft', 'doorRight', 'upperDoorLeft', 'upperDoorRight', 'drawerFront'].includes(part.role)
        && part.assembly.size[0] > 24)
      if (!fronts.length) continue
      const frontPlane = Math.max(...fronts.map((part) => part.assembly.position[2] + part.assembly.size[2]))
      for (const box of hardwareBoxes(project)) {
        if (box.nameKey === 'ui.hw_handles' || box.nameKey === 'ui.hw_hanging_rail') continue
        const reach = box.position[2] + box.size[2]
        if (reach > frontPlane + 0.5) {
          problems.push(`${entry.id} ${box.key} ${box.nameKey} reaches ${reach.toFixed(1)} past the front ${frontPlane.toFixed(1)}`)
        }
      }
    }
    expect([...new Set(problems)]).toEqual([])
  })
})
