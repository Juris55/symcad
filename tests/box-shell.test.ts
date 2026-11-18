import { describe, expect, it } from 'vitest'
import { Box3, BoxGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3, type BufferGeometry } from 'three'
import { applyMeshFeature } from '../src/renderer/features/solid/features'
import { applyEdgeFeatures, detectEdges } from '../src/renderer/features/solid/edges'
import { inferHollowBox } from '../src/renderer/features/solid/boxRounding'
import { repairStats } from '../src/renderer/features/mesh/repair'

/**
 * An 80 × 20 × 60 tray with 3 mm walls — the default hollow box. The wall
 * thickness equals the rounding radius, which is the case where the boolean
 * shell used to fall apart, so every case here is run against that.
 */
const OUTER = new Box3(new Vector3(-40, -10, -30), new Vector3(40, 10, 30))

const shellOptions = (openTop: boolean, size = 3) => ({
  size,
  openTop,
  angle: 5,
  through: true,
  offsetX: 0,
  offsetZ: 0,
  scope: 'all',
  side: 'outer',
  face: 'all',
  holeType: 'simple',
  headDiameter: 12,
  headDepth: 3,
  holeRim: false,
  centers: [],
  threaded: false,
} as never)

const hollowTray = (openTop: boolean): BufferGeometry => {
  const result = applyMeshFeature(new BoxGeometry(80, 20, 60), 'shell', shellOptions(openTop))
  expect(result.geometry).toBeDefined()
  return result.geometry!
}

const expectOuterBox = (geometry: BufferGeometry): void => {
  geometry.computeBoundingBox()
  const box = geometry.boundingBox!
  for (const axis of ['x', 'y', 'z'] as const) {
    expect(box.min[axis]).toBeCloseTo(OUTER.min[axis], 2)
    expect(box.max[axis]).toBeCloseTo(OUTER.max[axis], 2)
  }
}

const volume = (geometry: BufferGeometry): number => {
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const at = (slot: number) => (index ? index.getX(slot) : slot)
  const triangles = (index ? index.count : position.count) / 3
  let total = 0
  for (let triangle = 0; triangle < triangles; triangle += 1) {
    const a = at(triangle * 3)
    const b = at(triangle * 3 + 1)
    const c = at(triangle * 3 + 2)
    const ax = position.getX(a)
    const ay = position.getY(a)
    const az = position.getZ(a)
    const bx = position.getX(b)
    const by = position.getY(b)
    const bz = position.getZ(b)
    const cx = position.getX(c)
    const cy = position.getY(c)
    const cz = position.getZ(c)
    total += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6
  }
  return total
}

describe('hollow box shell', () => {
  it('is watertight and exposes all 24 edges', () => {
    for (const openTop of [true, false]) {
      const geometry = hollowTray(openTop)
      expect(repairStats(geometry, 1e-4)).toMatchObject({ boundary: 0, filled: 0 })
      const edges = detectEdges(geometry)
      expect(edges).toHaveLength(24)
      // An open tray has 8 cavity edges (4 floor + 4 vertical); its top inner
      // rim is a convex step. A closed shell also has the four ceiling corners.
      expect(edges.filter((edge) => !edge.convex)).toHaveLength(openTop ? 8 : 12)
      // 80 × 20 × 60 outside, 74 × 14 × 54 cavity.
      expect(volume(geometry)).toBeCloseTo(80 * 20 * 60 - 74 * 14 * 54, 0)
      expectOuterBox(geometry)
    }
  }, 120000)

  for (const kind of ['fillet', 'chamfer'] as const) {
    for (const openTop of [true, false]) {
      it(`rounds all 24 edges with a ${kind} (${openTop ? 'open' : 'closed'} top)`, () => {
        const geometry = hollowTray(openTop)
        const edges = detectEdges(geometry)
        const result = applyEdgeFeatures(geometry, edges, kind, 3, {}, {}, 45, { thickness: 3, openTop })
        expect(result.error).toBeUndefined()
        const treated = result.geometry!
        // Exact loft, not twelve cutters: no open edges, no corner spikes.
        expect(repairStats(treated, 1e-4)).toMatchObject({ boundary: 0, filled: 0 })
        expectOuterBox(treated)
        // Rounding takes material off the outside and adds it to the cavity.
        const before = volume(geometry)
        const after = volume(treated)
        expect(after).toBeLessThan(before)
        expect(before - after).toBeLessThan(4000)
      }, 120000)
    }
  }

  it('rounds the cavity with a real arc, not a 45° chamfer', () => {
    const geometry = hollowTray(true)
    const edges = detectEdges(geometry)
    const result = applyEdgeFeatures(geometry, edges, 'fillet', 3, {}, {}, 45, { thickness: 3, openTop: true })
    const filleted = result.geometry!
    const mesh = new Mesh(filleted, new MeshBasicMaterial({ side: DoubleSide }))
    // Cavity floor at y = -4, cavity wall at x = -37, fillet r = 3: one
    // millimetre up the wall the arc sits 3 - √(9−4) = 0.764 mm in.
    const hits = new Raycaster(new Vector3(-60, -3, 0), new Vector3(1, 0, 0)).intersectObject(mesh, false)
    const wall = hits.map((hit) => hit.point.x).filter((x) => x < -30 && x > -40).sort((a, b) => a - b)[0]
    expect(wall).toBeCloseTo(-(34 + Math.sqrt(5)), 1)
    // A chamfer would put it at -35; a missing treatment at -37.
    expect(Math.abs(wall - -35)).toBeGreaterThan(0.5)
    // The outer wall must stay at the nominal 40 away from the roundover.
    const outer = new Raycaster(new Vector3(-60, 0, 0), new Vector3(1, 0, 0))
      .intersectObject(mesh, false).map((hit) => hit.point.x).sort((a, b) => a - b)[0]
    expect(outer).toBeCloseTo(-40, 1)
  }, 120000)

  it('rounds only the inner corners when only they are picked', () => {
    // A 6 mm wall leaves a rim face, so the inner and outer roundovers are
    // independent: picking the cavity edges must not touch the outside.
    const shell = applyMeshFeature(new BoxGeometry(80, 20, 60), 'shell', shellOptions(true, 6)).geometry!
    // The wall thickness tags the cavity skin (bottom rim, vertical corners and
    // the mouth); marking the cavity must not mark the outer edges.
    const edges = detectEdges(shell, 220, 6)
    const inner = edges.filter((edge) => edge.inset === true)
    expect(inner).toHaveLength(12)
    const result = applyEdgeFeatures(shell, inner, 'fillet', 3, {}, { ...Object.fromEntries(inner.map((edge) => [edge.id, 'inner' as const])) }, 45, { thickness: 6, openTop: true })
    const treated = result.geometry!
    expect(repairStats(treated, 1e-4)).toMatchObject({ boundary: 0, filled: 0 })
    const mesh = new Mesh(treated, new MeshBasicMaterial({ side: DoubleSide }))
    const section = (y: number) => new Raycaster(new Vector3(-60, y, 0), new Vector3(1, 0, 0))
      .intersectObject(mesh, false).map((hit) => hit.point.x).sort((a, b) => a - b)
    // The outside stays a sharp 40 mm wall (the tray is centred on the origin).
    expect(section(9.5)[0]).toBeCloseTo(-40, 1)
    expect(section(0)[0]).toBeCloseTo(-40, 1)
    // The cavity rim is rounded: at the face it ends 3 mm in, and half a
    // millimetre down the arc sits at 34 − (3 − √(9 − 2.5²)).
    const cavityAt = (y: number) => section(y).filter((x) => x < -20 && x > -36)[0]
    expect(cavityAt(9.99)).toBeCloseTo(-31, 1)
    expect(cavityAt(9.5)).toBeCloseTo(-(31 + Math.sqrt(9 - 2.5 * 2.5)), 1)
  }, 120000)

  it('rounds only the outside when only the outer edges are picked', () => {
    const shell = applyMeshFeature(new BoxGeometry(80, 20, 60), 'shell', shellOptions(true, 6)).geometry!
    const edges = detectEdges(shell, 220, 6)
    const outer = edges.filter((edge) => edge.inset !== true)
    expect(outer).toHaveLength(12)
    const result = applyEdgeFeatures(shell, outer, 'fillet', 3, {}, { ...Object.fromEntries(outer.map((edge) => [edge.id, 'outer' as const])) }, 45, { thickness: 6, openTop: true })
    const treated = result.geometry!
    expect(repairStats(treated, 1e-4)).toMatchObject({ boundary: 0, filled: 0 })
    const mesh = new Mesh(treated, new MeshBasicMaterial({ side: DoubleSide }))
    const section = (y: number) => new Raycaster(new Vector3(-60, y, 0), new Vector3(1, 0, 0))
      .intersectObject(mesh, false).map((hit) => hit.point.x).sort((a, b) => a - b)
    // Outer arc: 40 − 3 + √(9 − 2.5²) at half a millimetre below the face.
    expect(section(9.5)[0]).toBeCloseTo(-(37 + Math.sqrt(9 - 2.5 * 2.5)), 1)
    // The cavity wall stays sharp at 34.
    const cavity = section(9.5).filter((x) => x < -20 && x > -36)
    expect(cavity[0]).toBeCloseTo(-34, 1)
  }, 120000)

  it('works in sketch units, where the app builds a sketch solid at 1/25', () => {    const unit = 1 / 25
    const shell = applyMeshFeature(
      new BoxGeometry(80 * unit, 20 * unit, 60 * unit),
      'shell',
      shellOptions(true, 3 * unit),
    ).geometry!
    const edges = detectEdges(shell)
    expect(edges).toHaveLength(24)
    const result = applyEdgeFeatures(shell, edges, 'fillet', 3 * unit, {}, {}, 45, { thickness: 3 * unit, openTop: true })
    expect(result.error).toBeUndefined()
    // Back to millimetres for the checks: the same part either way.
    const treated = result.geometry!.clone().scale(1 / unit, 1 / unit, 1 / unit)
    expect(repairStats(treated, 1e-3)).toMatchObject({ boundary: 0, filled: 0 })
    expectOuterBox(treated)
  }, 120000)

  /**
   * One edge per click, exactly what the dialog marks yellow: a rim set must
   * not drag the vertical corners in, and a corner must not round the rim.
   */
  it('treats only the marked top rim and leaves the vertical corners sharp', () => {
    const geometry = hollowTray(true)
    const edges = detectEdges(geometry, 220, 3)
    const picked = edges.filter((edge) => edge.inset !== true
      && edge.points.every((point) => Math.abs(point.y - 10) < 1e-3)
      && !(edge.points.every((point) => Math.abs(point.x - edge.points[0].x) < 1e-3 && Math.abs(point.z - edge.points[0].z) < 1e-3)))
    expect(picked).toHaveLength(4)
    const sides = Object.fromEntries(picked.map((edge) => [edge.id, 'outer' as const]))
    const treated = applyEdgeFeatures(geometry, picked, 'fillet', 3, {}, sides, 45, { thickness: 3, openTop: true }).geometry!
    expect(repairStats(treated, 1e-4)).toMatchObject({ boundary: 0, filled: 0 })
    const mesh = new Mesh(treated, new MeshBasicMaterial({ side: DoubleSide }))
    const wall = (x: number, y: number, z: number) => new Raycaster(new Vector3(x, y, z), new Vector3(1, 0, 0))
      .intersectObject(mesh, false).map((hit) => hit.point.x).sort((a, b) => a - b)[0]
    // Half a millimetre below the face the top rim arc sits 1.34 mm in.
    expect(wall(-60, 9.5, 0)).toBeCloseTo(-(40 - (3 - Math.sqrt(9 - 2.5 * 2.5))), 1)
    // At mid height near the corner the side is still the straight 40 mm wall.
    expect(wall(-60, 0, -29.5)).toBeCloseTo(-40, 1)
  }, 120000)

  it('treats only the marked corner and leaves the top rim sharp', () => {
    const geometry = hollowTray(true)
    const edges = detectEdges(geometry, 220, 3)
    const corner = edges.filter((edge) => edge.inset !== true
      && edge.points.every((point) => Math.abs(point.x - edge.points[0].x) < 1e-3 && Math.abs(point.z - edge.points[0].z) < 1e-3)
      && edge.points.every((point) => Math.abs(point.x + 40) < 1e-3 && Math.abs(point.z + 30) < 1e-3)).slice(0, 1)
    expect(corner).toHaveLength(1)
    const sides = Object.fromEntries(corner.map((edge) => [edge.id, 'outer' as const]))
    const treated = applyEdgeFeatures(geometry, corner, 'fillet', 3, {}, sides, 45, { thickness: 3, openTop: true }).geometry!
    expect(repairStats(treated, 1e-4)).toMatchObject({ boundary: 0, filled: 0 })
    const mesh = new Mesh(treated, new MeshBasicMaterial({ side: DoubleSide }))
    const wall = (x: number, y: number, z: number) => new Raycaster(new Vector3(x, y, z), new Vector3(1, 0, 0))
      .intersectObject(mesh, false).map((hit) => hit.point.x).sort((a, b) => a - b)[0]
    // The treated corner is an arc: 37 − √(9 − 2.5²) at 2.5 mm from the corner.
    expect(wall(-60, 0, -29.5)).toBeCloseTo(-(37 + Math.sqrt(9 - 2.5 * 2.5)), 1)
    // The top rim away from the corner is untouched.
    expect(wall(-60, 9.5, 0)).toBeCloseTo(-40, 1)
  }, 120000)

  it('keeps the tray open when every outer edge takes a full-depth inner cove', () => {
    // The reported 13-edge save: all 12 outside edges + one cavity floor edge,
    // inner side, radius 3 on a 3 mm wall. The cove used to eat the whole top
    // rim and the open tray came out with a closed lid.
    const geometry = hollowTray(true)
    const edges = detectEdges(geometry, 220, 3)
    const picked = [
      ...edges.filter((edge) => edge.inset !== true),
      ...edges.filter((edge) => edge.inset === true && edge.points.every((point) => point.y < 0)).slice(0, 1),
    ]
    expect(picked).toHaveLength(13)
    const sides = Object.fromEntries(picked.map((edge) => [edge.id, 'inner' as const]))
    const result = applyEdgeFeatures(geometry, picked, 'fillet', 3, {}, sides, 45, { thickness: 3, openTop: true })
    expect(result.error).toBeUndefined()
    const treated = result.geometry!
    expect(repairStats(treated, 1e-4)).toMatchObject({ boundary: 0, filled: 0 })
    const mesh = new Mesh(treated, new MeshBasicMaterial({ side: DoubleSide }))
    const hits = new Raycaster(new Vector3(0, 30, 0), new Vector3(0, -1, 0)).intersectObject(mesh, false)
    const highest = Math.max(...hits.map((hit) => hit.point.y))
    // The centre ray reaches the cavity floor (y = -4); a lid at y = 10 would
    // be the highest hit.
    expect(highest).toBeLessThan(0)
  }, 120000)

  it('carves an inner cove on a marked OUTER edge without a boolean', () => {
    const geometry = hollowTray(true)
    const edges = detectEdges(geometry, 220, 3)
    const outerTop = edges.filter((edge) => edge.inset !== true
      && edge.points.every((point) => Math.abs(point.y - 10) < 1e-3)
      && edge.points.every((point) => Math.abs(point.z - edge.points[0].z) < 1e-3)).slice(0, 1)
    expect(outerTop).toHaveLength(1)
    const sides = Object.fromEntries(outerTop.map((edge) => [edge.id, 'inner' as const]))
    const result = applyEdgeFeatures(geometry, outerTop, 'fillet', 2, {}, sides, 45, { thickness: 3, openTop: true })
    expect(result.error).toBeUndefined()
    expect(result.path).toBe('exact-shell')
    expect(repairStats(result.geometry!, 1e-4)).toMatchObject({ boundary: 0, filled: 0 })
  }, 120000)

  it('carves every edge inward, including the outside skin', () => {
    const geometry = hollowTray(true)
    const edges = detectEdges(geometry, 220, 3)
    const sides = Object.fromEntries(edges.map((edge) => [edge.id, 'inner' as const]))
    const result = applyEdgeFeatures(geometry, edges, 'fillet', 2, {}, sides, 45, { thickness: 3, openTop: true })
    expect(result.error).toBeUndefined()
    expect(result.path).toBe('exact-shell')
    expect(repairStats(result.geometry!, 1e-4)).toMatchObject({ boundary: 0, filled: 0 })
    expect(result.geometry!.getAttribute('position').count).toBeGreaterThan(2000)
  }, 120000)

  it('recognises a hollow box from the mesh alone and treats all 24 natural sides', () => {
    for (const openTop of [true, false]) {
      const geometry = hollowTray(openTop)
      const inferred = inferHollowBox(geometry)
      expect(inferred).toBeTruthy()
      expect(inferred!.thickness).toBeCloseTo(3, 2)
      expect(inferred!.openTop).toBe(openTop)
      const edges = detectEdges(geometry, 220, inferred!.thickness)
      expect(edges).toHaveLength(24)
      expect(edges.filter((edge) => edge.inset)).toHaveLength(12)
      const sides = Object.fromEntries(edges.map((edge) => [edge.id, edge.inset ? 'inner' as const : 'outer' as const]))
      const result = applyEdgeFeatures(geometry, edges, 'fillet', 3, {}, sides, 45, {
        thickness: inferred!.thickness,
        openTop: inferred!.openTop,
      })
      expect(result.error).toBeUndefined()
      const treated = result.geometry!
      expect(repairStats(treated, 1e-4)).toMatchObject({ boundary: 0, filled: 0 })
      expect(treated.getAttribute('position').count).toBeGreaterThan(1000)
      expectOuterBox(treated)
    }
  }, 120000)

  it('carves the marked inner top mouth as a cove', () => {    const geometry = hollowTray(true)
    const edges = detectEdges(geometry, 220, 3)
    const mouth = edges.filter((edge) => edge.inset === true && edge.points.every((point) => Math.abs(point.y - 10) < 1e-3))
    expect(mouth).toHaveLength(4)
    const sides = Object.fromEntries(mouth.map((edge) => [edge.id, 'inner' as const]))
    const treated = applyEdgeFeatures(geometry, mouth, 'fillet', 3, {}, sides, 45, { thickness: 3, openTop: true }).geometry!
    expect(repairStats(treated, 1e-4)).toMatchObject({ boundary: 0, filled: 0 })
    const mesh = new Mesh(treated, new MeshBasicMaterial({ side: DoubleSide }))
    // Ray from inside the cavity outwards: the mouth cove narrows the top.
    const cavity = (y: number) => new Raycaster(new Vector3(-20, y, 0), new Vector3(-1, 0, 0))
      .intersectObject(mesh, false).map((hit) => hit.point.x).sort((a, b) => b - a)[0]
    expect(cavity(9.5)).toBeCloseTo(-(37 - (3 - Math.sqrt(9 - 2.5 * 2.5))), 1)
    expect(cavity(0)).toBeCloseTo(-37, 1)
  }, 120000)
})
