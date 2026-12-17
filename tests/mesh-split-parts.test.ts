import { describe, expect, it } from 'vitest'
import { BoxGeometry, BufferGeometry, Float32BufferAttribute } from 'three'
import { splitGeometryIntoParts } from '../src/renderer/features/mesh/splitParts'
import { splitMeshGeometry } from '../src/renderer/features/mesh/boolean'
import { TAB_GROUPS } from '../src/renderer/components/ribbon/commands'
import type { ImportedMesh } from '../src/renderer/store/useToolStore'

const box = (x: number) => {
  const geometry = new BoxGeometry(10, 20, 10).toNonIndexed()
  geometry.translate(x, 0, 0)
  return geometry
}

const positions = (geometry: BufferGeometry) => geometry.getAttribute('position')

/** Copy several non-indexed geometries into one, like a many-body STL. */
const merge = (...sources: BufferGeometry[]) => {
  const merged = new BufferGeometry()
  const values: number[] = []
  for (const source of sources) {
    const position = positions(source)
    for (let index = 0; index < position.count; index += 1) {
      values.push(position.getX(index), position.getY(index), position.getZ(index))
    }
  }
  merged.setAttribute('position', new Float32BufferAttribute(values, 3))
  merged.computeVertexNormals()
  return merged
}

describe('mesh part split', () => {
  it('returns one part for a single closed body', () => {
    const parts = splitGeometryIntoParts(box(0))
    expect(parts).toHaveLength(1)
    expect(positions(parts[0]).count).toBe(positions(box(0)).count)
  })

  it('separates bodies that do not touch', () => {
    const merged = merge(box(0), box(40))
    const parts = splitGeometryIntoParts(merged)
    expect(parts).toHaveLength(2)
    // No triangle is lost or duplicated on the way.
    const total = parts.reduce((sum, part) => sum + positions(part).count, 0)
    expect(total).toBe(positions(merged).count)
    // The largest body stays first, so it becomes the selection.
    expect(parts[0].boundingBox?.max.x).toBeCloseTo(5, 5)
    expect(parts[1].boundingBox?.min.x).toBeCloseTo(35, 5)
  })

  it('welds repeated STL vertices into one shell', () => {
    // Two triangles of one square: an STL repeats each corner per face.
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute([
      0, 0, 0, 10, 0, 0, 10, 0, 10,
      0, 0, 0, 10, 0, 10, 0, 0, 10,
    ], 3))
    expect(splitGeometryIntoParts(geometry)).toHaveLength(1)
  })

  it('keeps a normal for every vertex of every part', () => {
    const parts = splitGeometryIntoParts(merge(box(0), box(40)))
    for (const part of parts) {
      expect(part.getAttribute('normal')?.count).toBe(positions(part).count)
    }
  })

  it('routes the ribbon Split into parts command to the part splitter', () => {
    const entry = TAB_GROUPS.mesh.flatMap((group) => group.entries).find((item) => item.key === 'splitMeshParts')
    expect(entry?.name).toBe('splitMeshParts')
  })

  it('cuts a connected body on the chosen axis and place', () => {
    const mesh: ImportedMesh = {
      id: 'm', name: 'm', geometry: box(0), visible: true,
      position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
    }
    const halves = splitMeshGeometry(mesh, 'y', 0.25)
    expect(halves).not.toBeNull()
    // A 20 mm tall box spans -10..10; 25% of the height is y = -5.
    expect(halves![0].boundingBox?.max.y).toBeCloseTo(-5, 3)
    expect(halves![1].boundingBox?.min.y).toBeCloseTo(-5, 3)
  })
})
