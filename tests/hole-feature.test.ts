import { describe, expect, it } from 'vitest'
import { BoxGeometry } from 'three'
import { createMeshFromGeometry, meshToSaved, savedToMesh } from '../src/renderer/features/mesh/meshIo'

/** Editable holes must survive a save/reopen round trip. */
describe('editable holes', () => {
  it('stores the hole list and its base geometry in the document', () => {
    const mesh = createMeshFromGeometry('plate', new BoxGeometry(120, 20, 80))
    mesh.holeFeature = {
      base: new BoxGeometry(120, 20, 80),
      holes: [
        { id: 'hole-1', x: -30, z: -20, diameter: 8, through: true, threaded: true, pitch: 1.25, holeType: 'simple' },
        { id: 'hole-2', x: 30, z: 20, diameter: 6, through: true, holeType: 'countersink', headDiameter: 12, headDepth: 3 },
      ],
    }
    const reopened = savedToMesh(meshToSaved(mesh))
    expect(reopened).not.toBeNull()
    expect(reopened!.holeFeature?.holes).toHaveLength(2)
    expect(reopened!.holeFeature?.holes[0]).toMatchObject({ x: -30, z: -20, diameter: 8, threaded: true, pitch: 1.25 })
    expect(reopened!.holeFeature?.holes[1]).toMatchObject({ diameter: 6, holeType: 'countersink', headDiameter: 12 })
    const base = reopened!.holeFeature!.base.getAttribute('position')
    expect(base.count).toBeGreaterThan(0)
    expect(Number.isFinite(base.getX(0))).toBe(true)
  })

  it('keeps older documents working without a hole list', () => {
    const mesh = createMeshFromGeometry('plate', new BoxGeometry(40, 8, 30))
    const reopened = savedToMesh(meshToSaved(mesh))
    expect(reopened).not.toBeNull()
    expect(reopened!.holeFeature).toBeUndefined()
  })
})
