import { describe, expect, it } from 'vitest'
import { BoxGeometry, type BufferGeometry } from 'three'
import { splitMeshGeometry } from '../src/renderer/features/mesh/boolean'
import { createMeshFromGeometry } from '../src/renderer/features/mesh/meshIo'

/** Volume of a closed triangle soup, used to prove both halves kept material. */
function volume(geometry: BufferGeometry): number {
  geometry.computeBoundingBox()
  const position = geometry.getAttribute('position')
  if (!position) return 0
  let total = 0
  for (let index = 0; index < position.count; index += 3) {
    const ax = position.getX(index), ay = position.getY(index), az = position.getZ(index)
    const bx = position.getX(index + 1), by = position.getY(index + 1), bz = position.getZ(index + 1)
    const cx = position.getX(index + 2), cy = position.getY(index + 2), cz = position.getZ(index + 2)
    total += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6
  }
  return Math.abs(total)
}

describe('split body', () => {
  it('splits a box into two solid halves with matching volume', () => {
    const mesh = createMeshFromGeometry('box', new BoxGeometry(80, 20, 60))
    const halves = splitMeshGeometry(mesh, 'x')
    expect(halves).not.toBeNull()
    const [left, right] = halves!
    const total = volume(left) + volume(right)
    expect(total).toBeGreaterThan(80 * 20 * 60 * 0.98)
    expect(total).toBeLessThan(80 * 20 * 60 * 1.02)
    // The cut runs through the centre, so each half carries roughly half.
    expect(volume(left)).toBeGreaterThan(80 * 20 * 60 * 0.4)
    expect(volume(right)).toBeGreaterThan(80 * 20 * 60 * 0.4)
  })
})
