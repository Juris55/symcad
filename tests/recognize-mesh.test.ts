import { beforeAll, describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { STLLoader } from 'three-stdlib'
import { recognizeMesh, rebuildRecognized } from '../src/renderer/features/mesh/recognize'
import { createMeshFromGeometry, meshToSaved, savedToMesh } from '../src/renderer/features/mesh/meshIo'

const cutterUrl = new URL('../Pudeļu griezējs.STL', import.meta.url)
const hasCutter = existsSync(cutterUrl)

const loadCutter = () => {
  const bytes = readFileSync(cutterUrl)
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  const geometry = new STLLoader().parse(buffer)
  geometry.rotateX(-Math.PI / 2)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return geometry
}

// The cutter is a user-supplied fixture and is not part of the repository.
// Skip the suite when it is absent instead of failing every test run.
describe.skipIf(!hasCutter)('recognized bottle cutter', () => {
  let geometry: ReturnType<typeof loadCutter>
  let recognition: NonNullable<ReturnType<typeof recognizeMesh>>

  beforeAll(() => {
    geometry = loadCutter()
    recognition = recognizeMesh(geometry)!
  })

  it('finds the plate and its 8 holes and pockets', () => {
    expect(recognition).not.toBeNull()
    expect(recognition.plate.width).toBeCloseTo(55, 1)
    expect(recognition.plate.depth).toBeCloseTo(45, 1)
    expect(recognition.plate.thickness).toBeCloseTo(8.5, 1)
    expect(recognition.features).toHaveLength(8)
    expect(recognition.features.filter((feature) => feature.kind === 'hole')).toHaveLength(6)
    expect(recognition.features.filter((feature) => feature.kind === 'pocket')).toHaveLength(2)
    const plateHole = recognition.features.find((feature) => Math.abs(feature.x - 4) < 0.5 && Math.abs(feature.z + 9) < 0.5)
    expect(plateHole?.diameter).toBeCloseTo(5.8, 1)
    expect(plateHole?.through).toBe(true)
    expect(plateHole?.depth).toBeCloseTo(9, 1)
  })

  it('resizes one hole and keeps the plate bounds', () => {
    const hole = recognition.features.find((feature) => Math.abs(feature.x - 4) < 0.5 && Math.abs(feature.z + 9) < 0.5)!
    const bigger = {
      ...recognition,
      plate: { ...recognition.plate },
      features: recognition.features.map((feature) => feature.id === hole.id
        ? { ...feature, diameter: feature.diameter + 2 }
        : { ...feature }),
    }
    const rebuilt = rebuildRecognized(bigger)
    const base = recognition.base.getAttribute('position')
    const next = rebuilt.getAttribute('position')
    let checked = 0
    for (let index = 0; index < base.count; index += 1) {
      const bx = base.getX(index)
      const by = base.getY(index)
      const bz = base.getZ(index)
      if (by < 0 || by > 9.2) continue
      const radius = Math.hypot(bx - hole.x, bz - hole.z)
      if (radius < hole.maxRadius * 0.9 || radius > hole.maxRadius * 1.1) continue
      const scaled = Math.hypot(next.getX(index) - hole.x, next.getZ(index) - hole.z)
      expect(scaled).toBeGreaterThan(radius + 0.5)
      checked += 1
    }
    expect(checked).toBeGreaterThan(20)
    expect(rebuilt.boundingBox!.max.x - rebuilt.boundingBox!.min.x).toBeCloseTo(55, 1)
    // No outer wall may be dragged along by the bore edit.
    expect(rebuilt.boundingBox!.max.z - rebuilt.boundingBox!.min.z).toBeCloseTo(45, 1)
  })

  it('keeps the recognized features in a saved document', () => {
    const mesh = { ...createMeshFromGeometry('cutter', recognition.base.clone()), recognition }
    const restored = savedToMesh(meshToSaved(mesh))
    expect(restored?.recognition?.features).toHaveLength(8)
    expect(restored?.recognition?.plate.width).toBeCloseTo(55, 1)
    const rebuilt = rebuildRecognized(restored!.recognition!)
    expect(rebuilt.getAttribute('position').count).toBe(recognition.base.getAttribute('position').count)
  })

  it('grows the plate and deepens a pocket from the same base', () => {
    const wider = {
      ...recognition,
      plate: { ...recognition.plate, width: recognition.plate.width + 6 },
      features: recognition.features.map((feature) => ({ ...feature })),
    }
    const widened = rebuildRecognized(wider)
    expect(widened.boundingBox!.max.x - widened.boundingBox!.min.x).toBeCloseTo(61, 1)

    const pocket = recognition.features.find((feature) => feature.kind === 'pocket')!
    const deeper = {
      ...recognition,
      plate: { ...recognition.plate },
      features: recognition.features.map((feature) => feature.id === pocket.id
        ? { ...feature, depth: feature.depth + 3 }
        : { ...feature }),
    }
    const rebuilt = rebuildRecognized(deeper)
    const base = recognition.base.getAttribute('position')
    const next = rebuilt.getAttribute('position')
    let floorVertices = 0
    for (let index = 0; index < base.count; index += 1) {
      const radius = Math.hypot(base.getX(index) - pocket.x, base.getZ(index) - pocket.z)
      if (radius > pocket.maxRadius || Math.abs(base.getY(index) - pocket.floor) > 0.2) continue
      // A deeper pocket moves its floor down by the added depth.
      expect(next.getY(index)).toBeLessThan(base.getY(index) - 2)
      floorVertices += 1
    }
    expect(floorVertices).toBeGreaterThan(10)
  })
})
