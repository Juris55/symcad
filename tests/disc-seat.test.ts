import { describe, expect, it } from 'vitest'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3, type BufferGeometry } from 'three'
import { buildSketchSolid } from '../src/renderer/features/sketch/solid'
import type { SketchEntity } from '../src/renderer/features/sketch/types'
import { applyEdgeFeatures, detectEdges } from '../src/renderer/features/solid/edges'
import { clampSeatRequests, seatHoleRims } from '../src/renderer/features/solid/seats'
import { repairStats } from '../src/renderer/features/mesh/repair'

/** Ø80 disc, 10 mm thick, eight Ø8 holes on a Ø48 bolt circle (the user's part). */
const BOLT = 24
const centres = Array.from({ length: 8 }, (_, index) => {
  const angle = (index / 8) * Math.PI * 2
  return {
    x: +(Math.cos(angle) * BOLT).toFixed(4),
    z: +(Math.sin(angle) * BOLT).toFixed(4),
  }
})
const UNIT = 1 / 25

const disc = (): BufferGeometry => {
  const entities: SketchEntity[] = [
    { id: 'outer', kind: 'circle', center: { x: 0, y: 0 }, radius: 40 },
    ...centres.map((centre, index) => ({ id: `h${index}`, kind: 'circle' as const, center: { x: centre.x, y: centre.z }, radius: 4 })),
  ]
  const result = buildSketchSolid(entities, 'xz', 0, 'extrude', { depth: 10, angle: 0, axis: 'y', symmetric: false })
  expect(result.geometry).toBeDefined()
  const geometry = result.geometry!
  // A sketch at offset 0 now rests on the printer bed, so lift the test part
  // back to Y = 0…10; the seat checks below use absolute heights.
  geometry.computeBoundingBox()
  geometry.translate(0, -(geometry.boundingBox?.min.y ?? 0), 0)
  return geometry
}

/** Height of the cone around one hole, one value per angle. */
const ring = (geometry: BufferGeometry, cx: number, cz: number, radius: number, fromBelow: boolean): number[] => {
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }))
  geometry.computeBoundingBox()
  const box = geometry.boundingBox!
  const values: number[] = []
  for (let step = 0; step < 16; step += 1) {
    const angle = (step / 16) * Math.PI * 2 + 0.11
    const ray = new Raycaster(
      new Vector3(cx + Math.cos(angle) * radius, fromBelow ? box.min.y - 30 : box.max.y + 30, cz + Math.sin(angle) * radius),
      new Vector3(0, fromBelow ? 1 : -1, 0),
    )
    const hit = ray.intersectObject(mesh, false)[0]
    values.push(hit ? hit.point.y : NaN)
  }
  return values
}

describe('disc with eight screw-head seats', () => {
  const seated = (): BufferGeometry => {
    const millimetres = disc().scale(1 / UNIT, 1 / UNIT, 1 / UNIT)
    const seats = clampSeatRequests(centres.flatMap(({ x, z }) => ([
      { x, z, radius: 4, headRadius: 6, depth: 2, from: 'top' as const },
      { x, z, radius: 4, headRadius: 6, depth: 2, from: 'bottom' as const },
    ])), 10)
    const result = seatHoleRims(millimetres, seats)
    expect(result).not.toBeNull()
    return result!
  }

  it('cuts a clean 45° cone on both faces of every hole', () => {
    const geometry = seated()
    expect(repairStats(geometry, 1e-4)).toMatchObject({ boundary: 0, degenerate: 0 })
    for (const { x, z } of centres) {
      for (const fromBelow of [false, true]) {
        // r = 5 is halfway down the cone: 1 mm below the face, all the way round.
        const values = ring(geometry, x, z, 5, fromBelow)
        expect(values.filter((value) => Number.isFinite(value))).toHaveLength(16)
        const expected = fromBelow ? 1 : 9
        expect(Math.max(...values.map((value) => Math.abs(value - expected)))).toBeLessThan(0.02)
      }
    }
  }, 600000)

  it('winds every cone triangle out of the material', () => {
    const geometry = seated()
    const position = geometry.getAttribute('position')
    const index = geometry.getIndex()
    const at = (slot: number) => (index ? index.getX(slot) : slot)
    const triangles = (index ? index.count : position.count) / 3
    const { x: cx, z: cz } = centres[0]
    let checked = 0
    for (let triangle = 0; triangle < triangles; triangle += 1) {
      const a = at(triangle * 3)
      const b = at(triangle * 3 + 1)
      const c = at(triangle * 3 + 2)
      const ax = position.getX(a); const ay = position.getY(a); const az = position.getZ(a)
      const bx = position.getX(b); const by = position.getY(b); const bz = position.getZ(b)
      const gx = position.getX(c); const gy = position.getY(c); const gz = position.getZ(c)
      const mx = (ax + bx + gx) / 3
      const my = (ay + by + gy) / 3
      const mz = (az + bz + gz) / 3
      const radial = Math.hypot(mx - cx, mz - cz)
      if (radial < 4.3 || radial > 5.7) continue
      const nx = (by - ay) * (gz - az) - (bz - az) * (gy - ay)
      const ny = (bz - az) * (gx - ax) - (bx - ax) * (gz - az)
      const nz = (bx - ax) * (gy - ay) - (by - ay) * (gx - ax)
      const along = ((mx - cx) * nx + (mz - cz) * nz) / radial
      // Top face: the cone faces up and toward the axis. Bottom: down and in.
      if (my > 5) expect(ny).toBeGreaterThan(0)
      else expect(ny).toBeLessThan(0)
      expect(along).toBeLessThan(0)
      checked += 1
    }
    expect(checked).toBeGreaterThan(100)
  }, 600000)

  it('keeps the entered seat depth in sketch units', () => {
    // The seat is built on the millimetre copy of a 1/25 sketch part; scaling
    // the depth by `unit` there made a 3 mm pocket 0.12 mm deep.
    const millimetres = disc().scale(1 / UNIT, 1 / UNIT, 1 / UNIT)
    const seats = clampSeatRequests(centres.flatMap(({ x, z }) => ([
      { x, z, radius: 4, headRadius: 8, depth: 3, type: 'counterbore' as const, from: 'top' as const },
    ])), 10)
    const seated = seatHoleRims(millimetres, seats)
    expect(seated).not.toBeNull()
    const values = ring(seated!, centres[0].x, centres[0].z, 6, false)
    expect(values.filter((value) => Number.isFinite(value))).toHaveLength(16)
    for (const value of values) expect(value).toBeCloseTo(7, 1)
  }, 600000)

  it('still rounds the disc outline around the seats', () => {
    const geometry = seated().scale(UNIT, UNIT, UNIT)
    const edges = detectEdges(geometry)
    const picked = edges.filter((edge) => edge.loop && edge.length > 6)
    expect(picked.length).toBe(2)
    const result = applyEdgeFeatures(geometry, picked, 'fillet', 4 * UNIT)
    expect(result.error).toBeUndefined()
    const treated = result.geometry!.clone().scale(1 / UNIT, 1 / UNIT, 1 / UNIT)
    expect(repairStats(treated, 1e-4)).toMatchObject({ boundary: 0 })
    // The rim is rounded, and every seat survived the boolean untouched.
    expect(ring(treated, centres[0].x, centres[0].z, 5, false)[0]).toBeCloseTo(9, 1)
    treated.computeBoundingBox()
    expect(treated.boundingBox!.min.x).toBeCloseTo(-40, 1)
    expect(treated.boundingBox!.max.x).toBeCloseTo(40, 1)
    // At the top face the roundover pulls the outline in by the 4 mm radius.
    const mesh = new Mesh(treated, new MeshBasicMaterial({ side: DoubleSide }))
    const outline = new Raycaster(new Vector3(-60, 10, 0), new Vector3(1, 0, 0))
      .intersectObject(mesh, false).map((hit) => hit.point.x).sort((a, b) => a - b)
    expect(outline[0]).toBeCloseTo(-36, 1)
  }, 600000)
})
