import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { savedToMesh } from '../src/renderer/features/mesh/meshIo'
import { repairForExport, repairStats } from '../src/renderer/features/mesh/repair'
import { applyEdgeFeatures, detectEdges } from '../src/renderer/features/solid/edges'

const FIXTURE = '.tmp/e2e/relief-part.symcad'

/**
 * An "inner" radius on the disc outline is a quarter-round groove cut into the
 * corner. It used to be rejected by the direct rim rebuild and left to the
 * boolean cutter, which tore the disc apart (open black wedges, hundreds of
 * boundary edges). The rim rebuild now revolves the groove surface directly.
 */
describe('inner radius (groove) on a circular outline', () => {
  it('revolves the groove directly and keeps the disc closed', () => {
    if (!existsSync(FIXTURE)) return
    const document = JSON.parse(readFileSync(FIXTURE, 'utf8'))
    const base = savedToMesh(document.meshes?.[0])?.edgeFeature?.base
    if (!base) return
    base.computeBoundingBox()
    const box = base.boundingBox!
    const radius = Math.max(box.max.x - (box.min.x + box.max.x) / 2, box.max.z - (box.min.z + box.max.z) / 2)
    const leg = 3 / 25
    const picked = detectEdges(base).filter((edge) => edge.loop && edge.length > 6)
    expect(picked).toHaveLength(2)
    const sides = Object.fromEntries(picked.map((edge) => [edge.id, 'inner' as const]))
    const result = applyEdgeFeatures(base.clone(), picked, 'fillet', leg, {}, sides)
    expect(result.error).toBeUndefined()
    expect(result.geometry).toBeDefined()
    const geometry = result.geometry!
    // The rim path must have handled it: the boolean fallback returned a torn
    // mesh with hundreds of open edges.
    expect(repairStats(repairForExport(geometry.clone()), 1e-3).boundary).toBeLessThanOrEqual(8)

    // Depth of the quarter-round: deepest on the rim, meeting the face one leg
    // inwards. At half a leg inwards the surface sits leg·sin(60°) below it.
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }))
    const faceAt = (surfaceRadius: number, fromBelow: boolean): number => {
      const values: number[] = []
      for (let step = 0; step < 16; step += 1) {
        const angle = (step / 16) * Math.PI * 2 + 0.27
        const ray = new Raycaster(
          new Vector3(Math.cos(angle) * surfaceRadius, fromBelow ? box.min.y - 60 : box.max.y + 60, Math.sin(angle) * surfaceRadius),
          new Vector3(0, fromBelow ? 1 : -1, 0),
        )
        const hit = ray.intersectObject(mesh, false)[0]
        if (hit) values.push(hit.point.y)
      }
      values.sort((left, right) => left - right)
      return values[Math.floor(values.length / 2)]
    }
    const drop = leg * Math.sin(Math.PI / 3)
    expect(faceAt(radius - leg * 0.5, false)).toBeCloseTo(box.max.y - drop, 2)
    expect(faceAt(radius - leg * 0.5, true)).toBeCloseTo(box.min.y + drop, 2)
    // One and a half legs inwards is beyond the groove: the face is untouched.
    expect(faceAt(radius - leg * 1.5, false)).toBeCloseTo(box.max.y, 2)
    expect(faceAt(radius - leg * 1.5, true)).toBeCloseTo(box.min.y, 2)
  }, 300000)

  it('chamfers the same rim directly instead of falling into the boolean', () => {
    if (!existsSync(FIXTURE)) return
    const document = JSON.parse(readFileSync(FIXTURE, 'utf8'))
    const base = savedToMesh(document.meshes?.[0])?.edgeFeature?.base
    if (!base) return
    base.computeBoundingBox()
    const box = base.boundingBox!
    const radius = Math.max(box.max.x - (box.min.x + box.max.x) / 2, box.max.z - (box.min.z + box.max.z) / 2)
    const leg = 3 / 25
    const picked = detectEdges(base).filter((edge) => edge.loop && edge.length > 6)
    const sides = Object.fromEntries(picked.map((edge) => [edge.id, 'inner' as const]))
    const result = applyEdgeFeatures(base.clone(), picked, 'chamfer', leg, {}, sides, 45)
    expect(result.error).toBeUndefined()
    expect(result.geometry).toBeDefined()
    const geometry = result.geometry!
    expect(repairStats(repairForExport(geometry.clone()), 1e-3).boundary).toBeLessThanOrEqual(8)
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }))
    const faceAt = (surfaceRadius: number): number => {
      const values: number[] = []
      for (let step = 0; step < 16; step += 1) {
        const angle = (step / 16) * Math.PI * 2 + 0.27
        const ray = new Raycaster(
          new Vector3(Math.cos(angle) * surfaceRadius, box.max.y + 60, Math.sin(angle) * surfaceRadius),
          new Vector3(0, -1, 0),
        )
        const hit = ray.intersectObject(mesh, false)[0]
        if (hit) values.push(hit.point.y)
      }
      values.sort((left, right) => left - right)
      return values[Math.floor(values.length / 2)]
    }
    // A 45° bevel: half a leg inwards the surface sits half a leg below.
    expect(faceAt(radius - leg * 0.5)).toBeCloseTo(box.max.y - leg * 0.5, 2)
    expect(faceAt(radius - leg * 1.5)).toBeCloseTo(box.max.y, 2)
  }, 300000)
})
