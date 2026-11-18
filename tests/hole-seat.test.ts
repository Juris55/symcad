import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3, type BufferGeometry } from 'three'
import { exportStlBase64, fromBase64, meshToSaved, parseMeshFile, savedToMesh } from '../src/renderer/features/mesh/meshIo'
import { repairForExport, repairStats } from '../src/renderer/features/mesh/repair'
import { applyEdgeFeatures, detectEdges } from '../src/renderer/features/solid/edges'
import { cappedSeats, clampSeatRequests, seatHoleRims, seatSkipped } from '../src/renderer/features/solid/seats'

const FIXTURE = '.tmp/e2e/relief-part.symcad'

/** Height of the face at `radius` from a hole centre, sampled from above/below. */
const faceAt = (geometry: BufferGeometry, x: number, z: number, radius: number, fromBelow = false): number => {
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }))
  const values: number[] = []
  for (let step = 0; step < 12; step += 1) {
    const angle = (step / 12) * Math.PI * 2 + 0.13
    const ray = new Raycaster(
      new Vector3(x + Math.cos(angle) * radius, fromBelow ? -60 : 60, z + Math.sin(angle) * radius),
      new Vector3(0, fromBelow ? 1 : -1, 0),
    )
    const hit = ray.intersectObject(mesh, false)[0]
    if (hit) values.push(hit.point.y)
  }
  values.sort((left, right) => left - right)
  return values[Math.floor(values.length / 2)]
}

describe('screw-head seats on a sketch plate', () => {
  const centres = [[0, 26], [-18.38, 18.38], [-26, 0], [-18.38, -18.38], [0, -26], [18.38, -18.38], [26, 0], [18.38, 18.38]]

  it('matches per-hole seat switches to the nearest detected mouth', () => {
    // Direct id hit.
    expect(seatSkipped(
      { id: 'mouth-0:-25000:top', x: 0, z: -25, side: 'top' },
      { 'mouth-0:-25000:top': true },
    )).toBe(true)
    // Same hole redetected a hair away still matches its stored switch, and
    // only on the face the switch was made on.
    expect(seatSkipped(
      { id: 'mouth-40:-25010:top', x: 0.004, z: -25.01, side: 'top' },
      { 'mouth-0:-25000:top': true },
    )).toBe(true)
    expect(seatSkipped(
      { id: 'mouth-0:-25000:bottom', x: 0, z: -25, side: 'bottom' },
      { 'mouth-0:-25000:top': true },
    )).toBe(false)
    // A distant hole on the same face never inherits the switch, and an empty
    // switch map disables nothing.
    expect(seatSkipped(
      { id: 'mouth-25000:0:top', x: 25, z: 0, side: 'top' },
      { 'mouth-0:-25000:top': true },
    )).toBe(false)
    expect(seatSkipped(
      { id: 'mouth-0:-25000:top', x: 0, z: -25, side: 'top' },
      { 'mouth-0:-25000:top': false },
    )).toBe(false)
    expect(seatSkipped({ id: 'mouth-0:-25000:top', x: 0, z: -25, side: 'top' })).toBe(false)
  })

  it('cuts every mouth on both faces and stays watertight', () => {
    if (!existsSync(FIXTURE)) return
    const document = JSON.parse(readFileSync(FIXTURE, 'utf8'))
    const source = document.meshes?.[0]
    const base = savedToMesh(source)?.edgeFeature?.base
    if (!base) return
    // Work in millimetres, exactly like the command does for a sketch solid.
    const millimetres = base.clone().scale(25, 25, 25)
    const heads = [5.5, 6, 6.5, 5.8, 6.2, 7, 5.4, 6.8]
    const seats = centres.flatMap(([x, z], index) => ([
      { x, z, radius: 4, headRadius: heads[index], depth: heads[index] - 4, from: 'top' as const },
      { x, z, radius: 4, headRadius: heads[index], depth: heads[index] - 4, from: 'bottom' as const },
    ]))
    const seated = seatHoleRims(millimetres, seats)
    expect(seated).not.toBeNull()
    const repaired = repairForExport(seated!)
    const report = repairStats(repaired, 1e-3)
    expect(report.boundary).toBeLessThanOrEqual(8)
    const scene = repaired.clone().scale(1 / 25, 1 / 25, 1 / 25)
    const face = 10 / 25
    for (let index = 0; index < centres.length; index += 1) {
      const [x, z] = centres[index]
      // The cone at the midpoint between bore and head radius is half the depth in.
      const mid = 4 + (heads[index] - 4) / 2
      const drop = (heads[index] - 4) / 2 / 25
      expect(faceAt(scene, x / 25, z / 25, mid / 25)).toBeCloseTo(face - drop, 2)
      expect(faceAt(scene, x / 25, z / 25, mid / 25, true)).toBeCloseTo(drop, 2)
    }
  }, 300000)

  it('keeps every seat after the plate rim is filleted and exported', () => {
    if (!existsSync(FIXTURE)) return
    const document = JSON.parse(readFileSync(FIXTURE, 'utf8'))
    const base = savedToMesh(document.meshes?.[0])?.edgeFeature?.base
    if (!base) return
    const millimetres = base.clone().scale(25, 25, 25)
    const heads = [5.5, 6, 6.5, 5.8, 6.2, 7, 5.4, 6.8]
    const seats = centres.flatMap(([x, z], index) => ([
      { x, z, radius: 4, headRadius: heads[index], depth: heads[index] - 4, from: 'top' as const },
      { x, z, radius: 4, headRadius: heads[index], depth: heads[index] - 4, from: 'bottom' as const },
    ]))
    const seated = seatHoleRims(millimetres, seats)
    expect(seated).not.toBeNull()
    // Exactly the app order: seats first, then the plate outline is filleted.
    // The eight hole rims are excluded (the seat replaces their rounding), so
    // only the outline loops are picked — in scene units, like the dialog does.
    const picked = detectEdges(base).filter((edge) => edge.loop && edge.length > 6)
    expect(picked).toHaveLength(2)
    const scene = seated!.clone().scale(1 / 25, 1 / 25, 1 / 25)
    const filleted = applyEdgeFeatures(scene, picked, 'fillet', 3 / 25).geometry
    expect(filleted).toBeDefined()
    const filletedMm = filleted!.clone().scale(25, 25, 25)
    // No mouth may be covered by the boolean any more, so no seat needs a recut.
    expect(cappedSeats(filletedMm.clone(), seats)).toEqual([])
    const sealed = repairForExport(filletedMm)
    expect(sealed.getAttribute('position').count).toBeGreaterThan(0)
    // The STL round-trip welds by position exactly, which is what a slicer does;
    // it must not read the part back as damaged.
    const imported = parseMeshFile('part.stl', fromBase64(exportStlBase64([new Mesh(sealed)])))
    expect(repairStats(imported, 1e-4)).toMatchObject({ boundary: 0, filled: 0 })
    // Every hole still reads as a clean 90° countersink on both faces.
    const probe = new Mesh(imported, new MeshBasicMaterial({ side: DoubleSide }))
    const heightAt = (x: number, z: number, radius: number, fromBelow: boolean): number[] => {
      const values: number[] = []
      for (let step = 0; step < 48; step += 1) {
        const angle = (step / 48) * Math.PI * 2
        const ray = new Raycaster(
          new Vector3(x + Math.cos(angle) * radius, fromBelow ? -40 : 40, z + Math.sin(angle) * radius),
          new Vector3(0, fromBelow ? 1 : -1, 0),
        )
        const hit = ray.intersectObject(probe, false)[0]
        if (hit) values.push(hit.point.y)
      }
      return values
    }
    for (let index = 0; index < centres.length; index += 1) {
      const [x, z] = centres[index]
      for (const [fromBelow, face] of [[false, 10], [true, 0]] as const) {
        const values = heightAt(x, z, 5, fromBelow)
        expect(values.length).toBe(48)
        // A 45° cone from the Ø8 bore to the Ø2·head radius: at r = 5 the
        // surface sits (head - 5) mm below the face, one value per hole.
        const drop = heads[index] - 5
        const expected = fromBelow ? face + drop : face - drop
        const worst = Math.max(...values.map((value) => Math.abs(value - expected)))
        expect(worst).toBeLessThan(0.05)
      }
    }
  }, 600000)

  it('builds a flat counterbore pocket without a boolean', () => {
    if (!existsSync(FIXTURE)) return
    const document = JSON.parse(readFileSync(FIXTURE, 'utf8'))
    const base = savedToMesh(document.meshes?.[0])?.edgeFeature?.base
    if (!base) return
    const millimetres = base.clone().scale(25, 25, 25)
    const asked = centres.flatMap(([x, z]) => ([
      { x, z, radius: 4, headRadius: 8, depth: 3, type: 'counterbore' as const, from: 'top' as const },
      { x, z, radius: 4, headRadius: 8, depth: 3, type: 'counterbore' as const, from: 'bottom' as const },
    ]))
    const seated = seatHoleRims(millimetres, clampSeatRequests(asked, 10))
    expect(seated).not.toBeNull()
    expect(repairStats(seated!, 1e-3)).toMatchObject({ boundary: 0, degenerate: 0 })
    // A flat floor at 3 mm and a vertical wall to the head radius on both faces.
    expect(faceAt(seated!, 26, 0, 6)).toBeCloseTo(7, 1)
    expect(faceAt(seated!, 26, 0, 6, true)).toBeCloseTo(3, 1)
    expect(faceAt(seated!, 26, 0, 7.9)).toBeCloseTo(7, 1)
    expect(faceAt(seated!, 26, 0, 8.2)).toBeCloseTo(10, 1)
  }, 300000)

  it('keeps the counterbore through save and reload', () => {
    if (!existsSync(FIXTURE)) return
    const document = JSON.parse(readFileSync(FIXTURE, 'utf8'))
    const mesh = savedToMesh(document.meshes?.[0])
    const base = mesh?.edgeFeature?.base
    if (!mesh || !base) return
    const millimetres = base.clone().scale(25, 25, 25)
    const asked = centres.flatMap(([x, z]) => ([
      { x, z, radius: 4, headRadius: 8, depth: 3, type: 'counterbore' as const, from: 'top' as const },
      { x, z, radius: 4, headRadius: 8, depth: 3, type: 'counterbore' as const, from: 'bottom' as const },
    ]))
    const seated = seatHoleRims(millimetres, clampSeatRequests(asked, 10))!
    const scene = seated.clone().scale(1 / 25, 1 / 25, 1 / 25)
    const picked = detectEdges(scene).filter((edge) => edge.loop && edge.length > 6)
    const built = applyEdgeFeatures(scene, picked, 'fillet', 3 / 25).geometry!
    const finished = repairForExport(built.clone().scale(25, 25, 25))
    // Exactly what the app writes into the document, then reads back.
    const saved = meshToSaved({
      ...mesh,
      geometry: finished,
      edgeFeature: {
        ...mesh.edgeFeature!,
        edges: picked.map((edge) => edge.id),
        sizes: {},
        sides: {},
        base: base.clone(),
        build: 4,
        holeRim: true,
        holeRimType: 'counterbore' as const,
        holeRimSide: 'both' as const,
        holeRimRadius: 8,
        holeRimDepth: 3,
        rims: {},
      },
    })
    const reloaded = savedToMesh(saved)
    expect(reloaded?.geometry).toBeDefined()
    expect(repairStats(reloaded!.geometry, 1e-3)).toMatchObject({ boundary: 0 })
    // The flat floor is still there after the round-trip.
    expect(faceAt(reloaded!.geometry, 26, 0, 6)).toBeCloseTo(7, 1)
    expect(faceAt(reloaded!.geometry, 26, 0, 6, true)).toBeCloseTo(3, 1)
    expect(reloaded!.edgeFeature?.holeRimType).toBe('counterbore')
  }, 300000)

  it('turns two opposite pockets that meet into one through pocket', () => {
    if (!existsSync(FIXTURE)) return
    const document = JSON.parse(readFileSync(FIXTURE, 'utf8'))
    const base = savedToMesh(document.meshes?.[0])?.edgeFeature?.base
    if (!base) return
    const millimetres = base.clone().scale(25, 25, 25)
    // 6.7 + 6.7 on a 10 mm plate: the floors cannot both exist, so the pair is
    // one Ø16 through pocket. Nothing of the old bore wall may be left inside.
    const asked = centres.flatMap(([x, z]) => ([
      { x, z, radius: 4, headRadius: 8, depth: 6.7, type: 'counterbore' as const, from: 'top' as const },
      { x, z, radius: 4, headRadius: 8, depth: 6.7, type: 'counterbore' as const, from: 'bottom' as const },
    ]))
    const seats = clampSeatRequests(asked, 10)
    const seated = seatHoleRims(millimetres, seats)
    expect(seated).not.toBeNull()
    expect(repairStats(seated!, 1e-3)).toMatchObject({ boundary: 0, degenerate: 0 })
    const mesh = new Mesh(seated!, new MeshBasicMaterial({ side: DoubleSide }))
    // A ray down the pocket at r = 6 goes straight through the part.
    const through = new Raycaster(new Vector3(26, 40, 0), new Vector3(0, -1, 0)).intersectObject(mesh, false)
    expect(through).toHaveLength(0)
    // Outside the pocket the plate is still there (top face first).
    const solid = new Raycaster(new Vector3(26, 40, 9), new Vector3(0, -1, 0)).intersectObject(mesh, false)
    expect(solid.length).toBeGreaterThanOrEqual(1)
    expect(solid[0].point.y).toBeCloseTo(10, 1)
  }, 300000)

  it('trims a countersink that would meet in the middle of the plate', () => {
    if (!existsSync(FIXTURE)) return
    const document = JSON.parse(readFileSync(FIXTURE, 'utf8'))
    const base = savedToMesh(document.meshes?.[0])?.edgeFeature?.base
    if (!base) return
    // The plate is 10 mm thick; a 12 mm head radius means an 8 mm deep cone on
    // each face, so the two cones meet and the rebuilt face folds into itself.
    const millimetres = base.clone().scale(25, 25, 25)
    const asked = centres.flatMap(([x, z]) => ([
      { x, z, radius: 4, headRadius: 12, depth: 8, from: 'top' as const },
      { x, z, radius: 4, headRadius: 12, depth: 8, from: 'bottom' as const },
    ]))
    const clamped = clampSeatRequests(asked, 10)
    expect(clamped).toHaveLength(16)
    for (const seat of clamped) {
      expect(seat.depth).toBeLessThanOrEqual(4.5 + 1e-6)
      expect(seat.headRadius).toBeLessThanOrEqual(8.5 + 1e-6)
    }
    const seated = seatHoleRims(millimetres, clamped)
    expect(seated).not.toBeNull()
    expect(repairStats(seated!, 1e-3)).toMatchObject({ degenerate: 0, boundary: 0 })
    // Beyond the trimmed cone the face is untouched, not a crater.
    expect(faceAt(seated!, 26, 0, 9.4)).toBeCloseTo(10, 1)
    // And the trimmed cone is still a real 45° seat: at r = 6 the face has
    // dropped by head − r = 2.5 mm.
    expect(faceAt(seated!, 26, 0, 6)).toBeCloseTo(7.5, 1)
    expect(faceAt(seated!, 26, 0, 6, true)).toBeCloseTo(2.5, 1)
  }, 300000)
})
