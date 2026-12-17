import { describe, expect, it } from 'vitest'
import { BoxGeometry, Vector3, type BufferGeometry } from 'three'
import { splitMeshGeometry, worldBoundsOf } from '../src/renderer/features/mesh/boolean'
import { MILLIMETRES_PER_UNIT, createImportedMesh, createMeshFromGeometry } from '../src/renderer/features/mesh/meshIo'
import { SPLIT_DEFAULT_OFFSET, useSplitStore } from '../src/renderer/store/useSplitStore'
import { mergedResources } from '../src/renderer/i18n'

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
  it('puts the cut exactly where the plane bounds say', () => {
    const mesh = createMeshFromGeometry('box', new BoxGeometry(80, 20, 60))
    mesh.position = [5, 3, -2]
    mesh.rotation = [0, 37, 25]
    const bounds = worldBoundsOf(mesh)!
    const expected = bounds.min.x + (bounds.max.x - bounds.min.x) * 0.3
    const halves = splitMeshGeometry(mesh, 'x', 0.3)
    expect(halves).not.toBeNull()
    expect(halves![0].boundingBox?.max.x).toBeCloseTo(expected, 2)
    expect(halves![1].boundingBox?.min.x).toBeCloseTo(expected, 2)
  })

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

  it('splits a Part Builder 80x20x60 box into two 40x20x60 mm halves', () => {
    // The box command builds geometry in millimetres and puts it on the bed with
    // a 1/25 scale. The cut must still report real world sizes for both halves.
    const geometry = new BoxGeometry(80, 20, 60).translate(0, 10, 0)
    const mesh = createImportedMesh('Kaste.stl', geometry)
    const halves = splitMeshGeometry(mesh, 'x', 0.5)
    expect(halves).not.toBeNull()
    for (const half of halves!) {
      half.computeBoundingBox()
      const size = half.boundingBox!.getSize(new Vector3())
      expect(size.x * MILLIMETRES_PER_UNIT).toBeCloseTo(40, 2)
      expect(size.y * MILLIMETRES_PER_UNIT).toBeCloseTo(20, 2)
      expect(size.z * MILLIMETRES_PER_UNIT).toBeCloseTo(60, 2)
    }
  })

  it('keeps a default offset along the cut axis and follows the axis until edited', () => {
    const store = useSplitStore.getState()
    store.open('mesh-1')
    expect(useSplitStore.getState().ratio).toBe(0.5)
    expect(useSplitStore.getState().offset).toEqual([SPLIT_DEFAULT_OFFSET, 0, 0])
    store.setAxis('y')
    expect(useSplitStore.getState().offset).toEqual([0, SPLIT_DEFAULT_OFFSET, 0])
    store.setOffset('z', 12)
    expect(useSplitStore.getState().offset).toEqual([0, SPLIT_DEFAULT_OFFSET, 12])
    store.setAxis('x')
    // A typed direction is kept when the axis changes.
    expect(useSplitStore.getState().offset).toEqual([0, SPLIT_DEFAULT_OFFSET, 12])
    store.close()
  })

  it('translates the split offset controls in all eight languages', () => {
    const languages = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const
    const english = (mergedResources.en.translation.ui as Record<string, string>)
    for (const language of languages) {
      const ui = mergedResources[language].translation.ui as Record<string, string>
      expect(ui.split_offset?.trim().length, language).toBeGreaterThan(0)
      expect(ui.split_offset_hint?.trim().length, language).toBeGreaterThan(0)
      if (language !== 'en') {
        expect(ui.split_offset, language).not.toBe(english.split_offset)
        expect(ui.split_offset_hint, language).not.toBe(english.split_offset_hint)
      }
    }
  })
})
