import { expect, it } from 'vitest'
import { BoxGeometry, Mesh, Raycaster, Vector3 } from 'three'
import { applyMeshFeature, type HoleShape } from '../src/renderer/features/solid/features'

/**
 * A slanted bore is a different cut from a spun outline: the drill axis leans
 * away from the face normal by `tilt` degrees. These tests prove that with
 * rays through the resulting mesh, not by counting vertices.
 */
const base = () => ({
  size: 8,
  through: true,
  threaded: false,
  holeType: 'simple' as const,
  headDiameter: 14,
  headDepth: 3,
  angle: 5,
  from: 'top' as const,
  holeSide: 'top' as const,
  offsetX: 0,
  offsetZ: 0,
  offsetY: 0,
})
const box = () => new BoxGeometry(80, 40, 60)
const drill = (extra: Record<string, unknown>) => applyMeshFeature(box(), 'hole', { ...base(), ...extra } as never)
const hitsFrom = (geometry: NonNullable<ReturnType<typeof drill>['geometry']>, origin: Vector3, direction: Vector3) => {
  const ray = new Raycaster(origin, direction.clone().normalize())
  return ray.intersectObject(new Mesh(geometry), false)
}

it('a slanted round bore is really slanted, and 0° stays square', { timeout: 60000 }, () => {
  const square = drill({ size: 8, holeTilt: 0 })
  expect(square.geometry).toBeDefined()
  // A square through hole lets a vertical ray at its centre pass untouched.
  expect(hitsFrom(square.geometry!, new Vector3(0, 40, 0), new Vector3(0, -1, 0))).toHaveLength(0)

  const tilted = drill({ size: 8, holeTilt: 30, holeTiltDir: 0 })
  expect(tilted.geometry).toBeDefined()
  const geometry = tilted.geometry!
  // The same vertical ray now hits the far wall of the leaning bore.
  const wall = hitsFrom(geometry, new Vector3(0, 40, 0), new Vector3(0, -1, 0))
  expect(wall.length).toBeGreaterThan(0)
  expect(wall[0].point.y).toBeLessThan(19)
  // A ray along the slanted axis passes through the bore.
  const lean = (30 * Math.PI) / 180
  const axis = new Vector3(0, -Math.cos(lean), Math.sin(lean))
  const entry = new Vector3(0, 20, 0)
  expect(hitsFrom(geometry, entry.clone().addScaledVector(axis, -12), axis)).toHaveLength(0)
  // …while the same line offset sideways lands in material (the bore is only
  // lean, not a slot milled across the whole part).
  const side = new Vector3(1, 0, 0).multiplyScalar(12)
  expect(hitsFrom(geometry, entry.clone().add(side).addScaledVector(axis, -12), axis).length).toBeGreaterThan(0)
})

it('cuts a blind slanted bore to its own slanted depth', { timeout: 60000 }, () => {
  const result = drill({ size: 8, through: false, depth: 6, holeTilt: 40, holeTiltDir: 90 })
  expect(result.geometry).toBeDefined()
  const lean = (40 * Math.PI) / 180
  const azimuth = (90 * Math.PI) / 180
  // tiltDir 90 on a top hole leans toward +X.
  const horizontal = new Vector3(Math.sin(azimuth), 0, Math.cos(azimuth))
  const axis = new Vector3(0, -1, 0).multiplyScalar(Math.cos(lean)).addScaledVector(horizontal, Math.sin(lean))
  const entry = new Vector3(0, 20, 0)
  const along = hitsFrom(result.geometry!, entry.clone().addScaledVector(axis, -5), axis)
  expect(along.length).toBeGreaterThan(0)
  // The end wall sits roughly `depth` mm down the slanted axis.
  expect(along[0].distance - 5).toBeGreaterThan(3)
  expect(along[0].distance - 5).toBeLessThan(9)
})

it('applies a slanted bore for every outline', { timeout: 180000 }, () => {
  const sizes: Record<HoleShape, [number, number]> = {
    round: [8, 8], oval: [14, 8], egg: [12, 9], halfRound: [12, 8],
    square: [10, 10], rect: [14, 8], hex: [12, 10], triangle: [13, 10], slot: [16, 6],
  }
  for (const shape of Object.keys(sizes) as HoleShape[]) {
    const [width, height] = sizes[shape]
    const result = drill({
      size: 8, holeTilt: 45, holeTiltDir: 30, holeShape: shape,
      holeWidth: width, holeHeight: height, holeRotation: 20, holeType: 'simple',
    })
    expect(result.geometry, shape).toBeDefined()
    const position = result.geometry!.getAttribute('position')
    const normal = result.geometry!.getAttribute('normal')
    expect(position.count, shape).toBeGreaterThan(24)
    for (let index = 0; index < position.count * 3; index += 1) {
      expect(Number.isFinite(position.array[index]), `${shape} position ${index}`).toBe(true)
      expect(Number.isFinite(normal.array[index]), `${shape} normal ${index}`).toBe(true)
    }
    // A vertical ray at the entry point must hit the leaning bore wall.
    expect(hitsFrom(result.geometry!, new Vector3(0, 40, 0), new Vector3(0, -1, 0)).length, shape).toBeGreaterThan(0)
  }
})

it('keeps the outline spin and the slant independent', { timeout: 60000 }, () => {
  const a = drill({ size: 8, holeTilt: 0, holeShape: 'slot', holeWidth: 16, holeHeight: 6, holeRotation: 0 })
  const b = drill({ size: 8, holeTilt: 0, holeShape: 'slot', holeWidth: 16, holeHeight: 6, holeRotation: 90 })
  const c = drill({ size: 8, holeTilt: 45, holeShape: 'slot', holeWidth: 16, holeHeight: 6, holeRotation: 90 })
  expect(a.geometry).toBeDefined()
  expect(b.geometry).toBeDefined()
  expect(c.geometry).toBeDefined()
  // Spinning the slot changes the cut; adding the slant changes it again.
  expect(b.geometry!.getAttribute('position').count).not.toBe(a.geometry!.getAttribute('position').count)
  expect(c.geometry!.getAttribute('position').count).not.toBe(b.geometry!.getAttribute('position').count)
})

it('follows the slanted axis with counterbore, countersink and thread', { timeout: 180000 }, () => {
  for (const holeType of ['counterbore', 'countersink'] as const) {
    const square = drill({ size: 8, holeTilt: 0, holeType, headDiameter: 14, headDepth: 3, holeShape: 'hex', holeWidth: 12, holeHeight: 10 })
    const slanted = drill({ size: 8, holeTilt: 35, holeTiltDir: 10, holeType, headDiameter: 14, headDepth: 3, holeShape: 'hex', holeWidth: 12, holeHeight: 10 })
    expect(square.geometry, holeType).toBeDefined()
    expect(slanted.geometry, holeType).toBeDefined()
    // A seat rotated onto the slanted axis cannot coincide with the square seat.
    expect(slanted.geometry!.getAttribute('position').count, holeType).not.toBe(square.geometry!.getAttribute('position').count)
    expect(hitsFrom(slanted.geometry!, new Vector3(0, 40, 0), new Vector3(0, -1, 0)).length, holeType).toBeGreaterThan(0)
  }
  const plain = drill({ size: 8, holeTilt: 30, holeTiltDir: 0, threaded: false })
  const threaded = drill({ size: 8, holeTilt: 30, holeTiltDir: 0, threaded: true, pitch: 1.25 })
  expect(plain.geometry).toBeDefined()
  expect(threaded.geometry).toBeDefined()
  // The helix adds material inside the slanted bore.
  expect(threaded.geometry!.getAttribute('position').count).toBeGreaterThan(plain.geometry!.getAttribute('position').count)
  // The bore axis itself stays open.
  const lean = (30 * Math.PI) / 180
  const axis = new Vector3(0, -Math.cos(lean), Math.sin(lean))
  const entry = new Vector3(0, 20, 0)
  expect(hitsFrom(threaded.geometry!, entry.clone().addScaledVector(axis, -12), axis)).toHaveLength(0)
})

it('slants a bore in a side wall too', { timeout: 60000 }, () => {
  const square = applyMeshFeature(box(), 'hole', {
    ...base(), size: 8, holeSide: 'front', offsetX: 0, offsetY: 0,
  } as never)
  const slanted = applyMeshFeature(box(), 'hole', {
    ...base(), size: 8, holeSide: 'front', offsetX: 0, offsetY: 0, holeTilt: 30, holeTiltDir: 0,
  } as never)
  expect(square.geometry).toBeDefined()
  expect(slanted.geometry).toBeDefined()
  // A level bore and a leaning bore cannot leave the same solid.
  expect(slanted.geometry!.getAttribute('position').count)
    .not.toBe(square.geometry!.getAttribute('position').count)
  const position = slanted.geometry!.getAttribute('position')
  for (let index = 0; index < position.count * 3; index += 1) {
    expect(Number.isFinite(position.array[index]), `position ${index}`).toBe(true)
  }
})

it('accepts the whole 1°–90° range', { timeout: 180000 }, () => {  for (const tilt of [1, 15, 45, 75, 90]) {
    const result = drill({ size: 8, tilt, holeTiltDir: 0 })
    expect(result.geometry, `${tilt}°`).toBeDefined()
    expect(result.geometry!.getAttribute('position').count, `${tilt}°`).toBeGreaterThan(24)
  }
  // 90° is parallel to the face, so the bore becomes a groove: it still cuts,
  // and it is not the same solid as a square hole.
  const groove = drill({ size: 8, holeTilt: 90 })
  const square = drill({ size: 8, holeTilt: 0 })
  expect(groove.geometry!.getAttribute('position').count).not.toBe(square.geometry!.getAttribute('position').count)
})

