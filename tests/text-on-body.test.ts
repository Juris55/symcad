import { describe, expect, it } from 'vitest'
import { BoxGeometry, Vector3, type BufferGeometry } from 'three'
import { applyTextOnBody, buildTextBlock } from '../src/renderer/features/solid/textOnBody'
import { createMeshFromGeometry, meshToSaved, savedToMesh } from '../src/renderer/features/mesh/meshIo'

const volumeOf = (geometry: BufferGeometry): number => {
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const triangles = (index ? index.count : position.count) / 3
  const a = new Vector3()
  const b = new Vector3()
  const c = new Vector3()
  let volume = 0
  for (let triangle = 0; triangle < triangles; triangle += 1) {
    a.fromBufferAttribute(position, index ? index.getX(triangle * 3) : triangle * 3)
    b.fromBufferAttribute(position, index ? index.getX(triangle * 3 + 1) : triangle * 3 + 1)
    c.fromBufferAttribute(position, index ? index.getX(triangle * 3 + 2) : triangle * 3 + 2)
    volume += a.dot(b.clone().cross(c)) / 6
  }
  return Math.abs(volume)
}

/** 80 x 20 x 60 mm plate, the way the part builder stores it: millimetres. */
const plate = () => new BoxGeometry(80, 20, 60)

describe('text on body', () => {
  it('embosses raised letters on the top face', () => {
    const base = plate()
    const result = applyTextOnBody(base, { text: 'SymCad', heightMm: 8, depthMm: 1, mode: 'emboss', placement: 'top', unit: 1 })
    expect(result.geometry).toBeDefined()
    result.geometry!.computeBoundingBox()
    const box = result.geometry!.boundingBox!
    // The letters stand one millimetre above the plate's own top face, minus
    // the half-millimetre overlap that joins them to it.
    expect(box.max.y).toBeGreaterThan(10.4)
    expect(box.max.y).toBeLessThan(11.1)
    expect(volumeOf(result.geometry!)).toBeGreaterThan(volumeOf(base))
    const positions = result.geometry!.getAttribute('position')
    for (let index = 0; index < positions.count * 3; index += 1) {
      expect(Number.isFinite(positions.array[index])).toBe(true)
    }
  }, 60000)

  it('engraves the letters into the front face without growing the body', () => {
    const base = plate()
    const result = applyTextOnBody(base, { text: 'OK', heightMm: 6, depthMm: 1, mode: 'engrave', placement: 'front', unit: 1 })
    expect(result.geometry).toBeDefined()
    result.geometry!.computeBoundingBox()
    const box = result.geometry!.boundingBox!
    expect(box.max.z).toBeLessThanOrEqual(30 + 0.001)
    expect(volumeOf(result.geometry!)).toBeLessThan(volumeOf(base))
  }, 60000)

  it('cuts an engrave almost as deep as the requested depth', () => {
    const block = buildTextBlock(plate(), {
      text: 'A', heightMm: 8, depthMm: 1, mode: 'engrave', placement: 'top', unit: 1,
    })!
    block.computeBoundingBox()
    const box = block.boundingBox!
    // The block starts just below the face and ends just above it, so the
    // boolean removes one millimetre of material, not half of it.
    expect(box.min.y).toBeGreaterThan(8.9)
    expect(box.min.y).toBeLessThan(9.1)
    expect(box.max.y).toBeGreaterThan(9.95)
    expect(box.max.y).toBeLessThan(10.1)
  })

  it('keeps the letters after a save and reopen', () => {
    const base = plate()
    const mesh = createMeshFromGeometry('plate', base)
    mesh.geometry = applyTextOnBody(base, { text: 'A1', heightMm: 8, depthMm: 1, mode: 'emboss', placement: 'top', unit: 1 }).geometry!
    const reopened = savedToMesh(meshToSaved(mesh))
    expect(reopened).not.toBeNull()
    const before = mesh.geometry.getAttribute('position')
    const after = reopened!.geometry.getAttribute('position')
    expect(after.count).toBe(before.count)
    reopened!.geometry.computeBoundingBox()
    expect(reopened!.geometry.boundingBox!.max.y).toBeGreaterThan(10.8)
    expect(reopened!.geometry.boundingBox!.max.y).toBeLessThan(11.05)
  }, 60000)

  it('puts more than one line under each other', () => {
    const one = buildTextBlock(plate(), {
      text: 'AB', heightMm: 8, depthMm: 1, mode: 'emboss', placement: 'top', unit: 1,
    })!
    const two = buildTextBlock(plate(), {
      text: 'AB\nCD', heightMm: 8, depthMm: 1, mode: 'emboss', placement: 'top', unit: 1,
    })!
    one.computeBoundingBox()
    two.computeBoundingBox()
    const oneBox = one.boundingBox!
    const twoBox = two.boundingBox!
    // The top face lies in X/Z, so a second line adds height along Z.
    expect(twoBox.max.z - twoBox.min.z).toBeGreaterThan(oneBox.max.z - oneBox.min.z + 6)
    expect(twoBox.max.x - twoBox.min.x).toBeCloseTo(oneBox.max.x - oneBox.min.x, 1)
  })

  it('moves the text across and up the chosen face', () => {
    const block = buildTextBlock(plate(), {
      text: 'A', heightMm: 8, depthMm: 1, mode: 'emboss', placement: 'top', unit: 1,
      offsetXMm: 20, offsetZMm: -10,
    })!
    block.computeBoundingBox()
    const centre = block.boundingBox!.getCenter(new Vector3())
    expect(centre.x).toBeCloseTo(20, 1)
    expect(centre.z).toBeCloseTo(-10, 1)
  })

  it('turns the text in the face plane', () => {
    const base = { text: 'MMMM', heightMm: 8, depthMm: 1, mode: 'emboss' as const, placement: 'top' as const, unit: 1 }
    const flat = buildTextBlock(plate(), base)!
    const turned = buildTextBlock(plate(), { ...base, rotationDeg: 90 })!
    flat.computeBoundingBox()
    turned.computeBoundingBox()
    const flatSize = flat.boundingBox!.getSize(new Vector3())
    const turnedSize = turned.boundingBox!.getSize(new Vector3())
    expect(flatSize.x).toBeGreaterThan(flatSize.z)
    expect(turnedSize.z).toBeGreaterThan(turnedSize.x)
    // A quarter turn swaps the two lengths.
    expect(turnedSize.z).toBeCloseTo(flatSize.x, 1)
  })

  it('maps the offsets onto the front face', () => {
    const block = buildTextBlock(plate(), {
      text: 'A', heightMm: 8, depthMm: 1, mode: 'emboss', placement: 'front', unit: 1,
      offsetXMm: 10, offsetZMm: 5,
    })!
    block.computeBoundingBox()
    const centre = block.boundingBox!.getCenter(new Vector3())
    expect(centre.x).toBeCloseTo(10, 1)
    expect(centre.y).toBeCloseTo(5, 1)
  })

  it('keeps millimetre sizes on a sketch solid (1/25 scene units)', () => {
    const block = buildTextBlock(new BoxGeometry(4, 1, 4), {
      text: 'A', heightMm: 1, depthMm: 0.2, mode: 'emboss', placement: 'top', unit: 1 / 25,
    })!
    block.computeBoundingBox()
    const size = block.boundingBox!.getSize(new Vector3())
    // 1 mm letter in scene units, not the old 5 mm floor.
    expect(size.z).toBeGreaterThan(0.03)
    expect(size.z).toBeLessThan(0.05)
    expect(size.y).toBeCloseTo(0.2 / 25, 3)
  })

  it('refuses an empty text', () => {
    expect(applyTextOnBody(plate(), { text: '   ', heightMm: 8, depthMm: 1, mode: 'emboss', placement: 'top', unit: 1 }).error).toBe('empty')
  })
})
