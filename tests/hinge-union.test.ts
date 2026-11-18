import { describe, expect, it } from 'vitest'
import type { BufferGeometry } from 'three'
import { buildGeneratedPart } from '../src/renderer/features/geometry/standardParts'
import { booleanMeshes } from '../src/renderer/features/mesh/boolean'
import { meshToSaved, savedToMesh } from '../src/renderer/features/mesh/meshIo'
import type { ImportedMesh } from '../src/renderer/store/useToolStore'

/**
 * A hinge taken from the library has to combine with a box the user built.
 *
 * Two things broke this: the part geometry carries no uv set (the CSG evaluator
 * refuses mismatched attribute layouts), and library parts were added at scale 1
 * while the part builder adds them at 1/25, so a 40 mm hinge came in 25x too big
 * and could not sit on an 80 mm box at all.
 */
const imported = (geometry: BufferGeometry, position: [number, number, number], scale: number): ImportedMesh => ({
  id: 'probe',
  name: 'probe',
  geometry,
  visible: true,
  position,
  rotation: [0, 0, 0],
  scale: [scale, scale, scale],
} as ImportedMesh)

describe('an editable hinge union', () => {
  it('keeps its body through a document round trip', () => {
    const body = buildGeneratedPart('box', { width: 80, height: 20, depth: 60, fillet: 0 })
    const union = imported(body, [0, 0, 0], 1)
    union.generator = { kind: 'hinge', params: { length: 40, screws: 2 }, meta: { type: 'butt' } }
    union.assembly = { base: body, position: [0, 0.4, -1.2], rotation: [0, 0, 0], scale: [0.04, 0.04, 0.04] }

    const reopened = savedToMesh(meshToSaved(union))

    expect(reopened?.generator?.kind).toBe('hinge')
    expect(reopened?.assembly?.position).toEqual([0, 0.4, -1.2])
    expect(reopened?.assembly?.base.getAttribute('position').count).toBe(body.getAttribute('position').count)
  })
})

describe('combining a library hinge with a box', () => {
  it('keeps both bodies on the rear top edge', () => {
    const box = imported(buildGeneratedPart('box', { width: 80, height: 20, depth: 60, fillet: 0 }), [0, -0.4, 0], 0.04)
    const hinge = imported(
      buildGeneratedPart('hinge', { length: 40, plateWidth: 20, thickness: 3, knuckleDiameter: 8, knuckles: 3, pinDiameter: 3.6, screwDiameter: 3.4, screws: 2, gap: 0.4 }, { type: 'butt' }),
      [0, 0.4, -1.2],
      0.04,
    )
    const result = booleanMeshes([box, hinge], 'union')
    expect(result).toBeTruthy()
    result!.computeBoundingBox()
    const bounds = result!.boundingBox!
    // Box: x ±1.6, y -0.4…0.4, z -1.2…1.2. Hinge: overhangs 0.944 past the rear
    // edge and 0.16 above the top, so a real union grows both ways.
    console.log('union vertices', result!.getAttribute('position').count)
    // The welded result must stay lean: the raw CSG output was ~161k vertices.
    expect(result!.getAttribute('position').count).toBeLessThan(60000)
    expect(bounds.min.z).toBeLessThan(-2)
    expect(bounds.max.y).toBeGreaterThan(0.5)
    expect(bounds.max.x).toBeCloseTo(1.6, 3)

    // The leaf top is coplanar with the box top, so the seam runs across a flat
    // face. The seam pass must weld it to one vertex per position whose normal
    // still points up: a split there draws the boolean line the user sees.
    const position = result!.getAttribute('position')
    const normal = result!.getAttribute('normal')
    const seen = new Set<string>()
    let sampled = 0
    for (let vertex = 0; vertex < position.count; vertex += 1) {
      if (Math.abs(position.getY(vertex) - 0.4) > 1e-3) continue
      if (normal.getY(vertex) < 0.5) continue
      sampled += 1
      seen.add(`${position.getX(vertex).toFixed(5)},${position.getZ(vertex).toFixed(5)}`)
      // A normal blended off the top face would point down or sideways there.
      expect(normal.getY(vertex)).toBeGreaterThan(0.5)
    }
    expect(sampled).toBeGreaterThan(10)
    // Essentially one vertex per position: only the few points where the flat
    // face turns onto the knuckle may keep two normals. A raw boolean leaves a
    // ring of doubled vertices along the whole joint instead.
    expect(sampled - seen.size).toBeLessThanOrEqual(Math.max(2, Math.round(sampled * 0.02)))
  }, 120000)
})
