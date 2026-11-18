import { describe, expect, it } from 'vitest'
import { BoxGeometry, Mesh, Raycaster, Vector3, type BufferGeometry } from 'three'
import { applyMeshFeature, relieveHoleRim, relieveHoleRims } from '../src/renderer/features/solid/features'

/** A 40×20×40 block with an Ø8 through bore. */
const boredBlock = (): BufferGeometry => {
  const holed = applyMeshFeature(new BoxGeometry(40, 20, 40), 'hole', {
    size: 8,
    angle: 5,
    through: true,
    depth: 20,
    from: 'top',
    openTop: false,
    offsetX: 0,
    offsetZ: 0,
    scope: 'all',
    side: 'outer',
    face: 'all',
    holeType: 'simple',
    headDiameter: 16,
    headDepth: 4,
    holeRim: false,
    centers: [{ x: 0, z: 0 }],
    threaded: false,
  } as never)
  expect(holed.geometry).toBeDefined()
  return holed.geometry!
}

/** Height of the top surface at a radius around the bore, sampled from above. */
const topAt = (geometry: BufferGeometry, radius: number): number => {
  const mesh = new Mesh(geometry)
  const values: number[] = []
  for (let step = 0; step < 12; step += 1) {
    const angle = (step / 12) * Math.PI * 2 + 0.13
    const ray = new Raycaster(
      new Vector3(Math.cos(angle) * radius, 60, Math.sin(angle) * radius),
      new Vector3(0, -1, 0),
    )
    const hit = ray.intersectObject(mesh, false)[0]
    if (hit) values.push(hit.point.y)
  }
  values.sort((a, b) => a - b)
  return values[Math.floor(values.length / 2)]
}

/** Height of the bottom surface, sampled from below (the 20 mm block is at ±10). */
const bottomAt = (geometry: BufferGeometry, radius: number): number => {
  const mesh = new Mesh(geometry)
  const values: number[] = []
  for (let step = 0; step < 12; step += 1) {
    const angle = (step / 12) * Math.PI * 2 + 0.13
    const ray = new Raycaster(
      new Vector3(Math.cos(angle) * radius, -60, Math.sin(angle) * radius),
      new Vector3(0, 1, 0),
    )
    const hit = ray.intersectObject(mesh, false)[0]
    if (hit) values.push(hit.point.y)
  }
  values.sort((a, b) => a - b)
  return values[Math.floor(values.length / 2)]
}

describe('screw-head rim seats', () => {
  it('cuts a true 90° countersink from the bore radius to the head radius', () => {
    const base = boredBlock()
    const result = relieveHoleRims(base, [{ x: 0, z: 0, radius: 4, headRadius: 6, depth: 4 }], 'countersink')
    expect(result.geometry).toBeDefined()
    const seat = result.geometry!
    // A 90° seat: the wall lies on y = top − (r − 4), so at r=5 it is 1 mm down.
    expect(topAt(seat, 4.5)).toBeCloseTo(8.5, 1)
    expect(topAt(seat, 5)).toBeCloseTo(9, 1)
    expect(topAt(seat, 5.5)).toBeCloseTo(9.5, 1)
    // Outside the head radius the flat face is untouched.
    expect(topAt(seat, 6.5)).toBeCloseTo(10, 1)
  }, 60000)

  it('cuts a flat counterbore with a sharp floor at the requested depth', () => {
    const base = boredBlock()
    const result = relieveHoleRims(base, [{ x: 0, z: 0, radius: 4, headRadius: 6, depth: 3 }], 'counterbore')
    expect(result.geometry).toBeDefined()
    const seat = result.geometry!
    for (const radius of [4.5, 5, 5.5, 5.9]) expect(topAt(seat, radius)).toBeCloseTo(7, 1)
    expect(topAt(seat, 6.5)).toBeCloseTo(10, 1)
  }, 60000)

  it('cuts the same 90° seat from the bottom face', () => {
    const base = boredBlock()
    const result = relieveHoleRims(base, [{ x: 0, z: 0, radius: 4, headRadius: 6, depth: 4, from: 'bottom' }], 'countersink')
    expect(result.geometry).toBeDefined()
    const seat = result.geometry!
    // Bottom face is y = -10; the 90° wall is y = -10 + (6 - r).
    expect(bottomAt(seat, 4.5)).toBeCloseTo(-8.5, 1)
    expect(bottomAt(seat, 5)).toBeCloseTo(-9, 1)
    expect(bottomAt(seat, 5.5)).toBeCloseTo(-9.5, 1)
    expect(bottomAt(seat, 6.5)).toBeCloseTo(-10, 1)
    // The top face is untouched by a bottom-only seat.
    expect(topAt(seat, 5)).toBeCloseTo(10, 1)
  }, 60000)

  it('cuts top and bottom seats together in one pass', () => {
    const base = boredBlock()
    const result = relieveHoleRims(base, [
      { x: 0, z: 0, radius: 4, headRadius: 6, depth: 4, from: 'top' },
      { x: 0, z: 0, radius: 4, headRadius: 6, depth: 4, from: 'bottom' },
    ], 'countersink')
    expect(result.geometry).toBeDefined()
    const seat = result.geometry!
    expect(topAt(seat, 5)).toBeCloseTo(9, 1)
    expect(bottomAt(seat, 5)).toBeCloseTo(-9, 1)
    // Outside the seat both faces remain flat.
    expect(topAt(seat, 6.5)).toBeCloseTo(10, 1)
    expect(bottomAt(seat, 6.5)).toBeCloseTo(-10, 1)
  }, 60000)

  it('the single-hole relief honours holeRimSide bottom', () => {
    const base = boredBlock()
    const result = relieveHoleRim(base, {
      size: 8,
      angle: 5,
      through: true,
      openTop: false,
      offsetX: 0,
      offsetZ: 0,
      scope: 'all',
      side: 'outer',
      face: 'all',
      holeType: 'countersink',
      headDiameter: 12,
      headDepth: 3,
      holeRim: true,
      holeRimRadius: 6,
      holeRimDepth: 2,
      holeRimSide: 'bottom',
    }, 'countersink')
    expect(result.geometry).toBeDefined()
    expect(bottomAt(result.geometry!, 5)).toBeCloseTo(-9, 1)
  }, 60000)

  it('the single-hole relief honours the counterbore type and depth', () => {
    const base = boredBlock()
    const result = relieveHoleRim(base, {
      size: 8,
      angle: 5,
      through: true,
      openTop: false,
      offsetX: 0,
      offsetZ: 0,
      scope: 'all',
      side: 'outer',
      face: 'all',
      holeType: 'counterbore',
      headDiameter: 12,
      headDepth: 3,
      holeRim: true,
      holeRimRadius: 6,
      holeRimDepth: 2,
    }, 'counterbore')
    expect(result.geometry).toBeDefined()
    expect(topAt(result.geometry!, 5)).toBeCloseTo(8, 1)
    expect(topAt(result.geometry!, 6.5)).toBeCloseTo(10, 1)
  }, 60000)
})
