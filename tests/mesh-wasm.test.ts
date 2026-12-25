import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MESH_CORE_SOURCE_HASH } from '../src/renderer/features/mesh/meshCoreBinary'
import { initMeshKernel, resetMeshKernel } from '../src/renderer/features/mesh/meshKernel'
import { savedToMesh } from '../src/renderer/features/mesh/meshIo'
import { cancelDuplicateFaces, closeTwoEdgeSlits, fillSmallHoles, isClean, repairForExport, repairStats } from '../src/renderer/features/mesh/repair'

type Tri = [number, number, number]
const toTriangles = (flat: ArrayLike<number>): Tri[] => {
  const list: Tri[] = []
  for (let index = 0; index + 2 < flat.length; index += 3) list.push([flat[index], flat[index + 1], flat[index + 2]])
  return list
}

describe('Rust mesh kernel (WASM)', () => {
  it('flags rust/mesh-core changes that were not rebuilt into meshCoreBinary.ts', () => {
    // Same hash as scripts/build-wasm.mjs: file name, NUL, file bytes, NUL.
    const hash = createHash('sha256')
    for (const relative of ['Cargo.toml', 'src/lib.rs']) {
      hash.update(relative)
      hash.update('\0')
      hash.update(fs.readFileSync(`rust/mesh-core/${relative}`))
      hash.update('\0')
    }
    expect(MESH_CORE_SOURCE_HASH, 'rust/mesh-core changed, but meshCoreBinary.ts was not rebuilt. Run `npm run build:mesh-wasm`.').toBe(hash.digest('hex'))
  })

  it('matches the TypeScript export repair on a real demo part', async () => {
    const document = JSON.parse(fs.readFileSync('demo/Kastite_ar_vacinu.symcad', 'utf8'))
    const mesh = savedToMesh(document.meshes[0])!
    const geometry = mesh.geometry

    resetMeshKernel()
    expect(await initMeshKernel()).not.toBeNull()
    const wasm = repairForExport(geometry, undefined, true)

    resetMeshKernel()
    const fallback = repairForExport(geometry, undefined, true)

    const wasmPositions = wasm.getAttribute('position').array as Float32Array
    const fallbackPositions = fallback.getAttribute('position').array as Float32Array
    expect(wasmPositions.length).toBe(fallbackPositions.length)
    let maxDelta = 0
    for (let index = 0; index < wasmPositions.length; index += 1) {
      maxDelta = Math.max(maxDelta, Math.abs(wasmPositions[index] - fallbackPositions[index]))
    }
    expect(maxDelta).toBe(0)
    const wasmStats = repairStats(wasm, 1e-3)
    const fallbackStats = repairStats(fallback, 1e-3)
    expect(wasmStats).toEqual(fallbackStats)
    expect(wasmStats.boundary).toBe(0)
  })

  it('matches the TypeScript clean check on demo parts, indexed and non-indexed meshes', async () => {
    const samples: Array<{ name: string; geometry: import('three').BufferGeometry }> = []
    for (const file of ['demo/Kastite_ar_vacinu.symcad', 'demo/Kanistras_vacins_no_skicem.symcad', 'demo/Mikrofons_ar_pop_filtru.symcad']) {
      const document = JSON.parse(fs.readFileSync(file, 'utf8'))
      for (const saved of document.meshes) {
        const mesh = savedToMesh(saved)
        if (mesh) samples.push({ name: `${file}:${saved.name}`, geometry: mesh.geometry })
      }
    }
    // A repaired part is clean; the original demo parts and a triangulated
    // (indexed) copy of one of them exercise the not-clean branches too.
    const repaired = repairForExport(samples[0].geometry, undefined, true)
    samples.push({ name: 'repaired', geometry: repaired })
    const indexed = repaired.clone()
    const position = indexed.getAttribute('position')
    const index = new Uint32Array(position.count)
    for (let vertex = 0; vertex < index.length; vertex += 1) index[vertex] = vertex
    indexed.setIndex(Array.from(index))
    samples.push({ name: 'repaired indexed', geometry: indexed })

    resetMeshKernel()
    const fallbackResult = samples.map((sample) => isClean(sample.geometry))
    expect(await initMeshKernel()).not.toBeNull()
    for (const [positionIndex, sample] of samples.entries()) {
      expect(isClean(sample.geometry), sample.name).toBe(fallbackResult[positionIndex])
    }
    expect(fallbackResult[samples.length - 2]).toBe(true)
    expect(fallbackResult[samples.length - 1]).toBe(true)
  })

  it('matches the TypeScript duplicate-face cancel on a demo part', async () => {
    const document = JSON.parse(fs.readFileSync('demo/Kastite_ar_vacinu.symcad', 'utf8'))
    const saved = document.meshes.find((entry: { name: string }) => entry.name === 'Korpuss')
    const geometry = savedToMesh(saved)!.geometry
    const position = geometry.getAttribute('position')
    const index = geometry.getIndex()
    const slotCount = index ? index.count : position.count
    const triangles: Array<[number, number, number]> = []
    for (let slot = 0; slot + 2 < slotCount; slot += 3) {
      const at = (offset: number) => (index ? index.getX(slot + offset) : slot + offset)
      triangles.push([at(0), at(1), at(2)])
    }
    const sourceCount = triangles.length
    // Add coincident copies with the same and with the opposite winding, so
    // both cancellation branches run on real demo triangles.
    for (let i = 0; i < 200 && i < sourceCount; i += 2) {
      const [a, b, c] = triangles[i]
      triangles.push([a, b, c])
      if (i % 4 === 0) triangles.push([a, c, b])
    }
    const copy = () => triangles.map((tri) => [...tri] as [number, number, number])

    resetMeshKernel()
    const fallback = cancelDuplicateFaces(copy())
    expect(await initMeshKernel()).not.toBeNull()
    const wasm = cancelDuplicateFaces(copy())

    expect(fallback.length).toBeLessThan(triangles.length)
    expect(fallback.length).toBeGreaterThan(sourceCount - 100)
    expect(wasm).toEqual(fallback)
  })

  it('matches the TypeScript T-junction split on a demo part that needs splits', async () => {
    const document = JSON.parse(fs.readFileSync('demo/Mikrofons_ar_pop_filtru.symcad', 'utf8'))
    const saved = document.meshes.find((entry: { name: string }) => entry.name === 'Statīva stiprinājums')
    const geometry = savedToMesh(saved)!.geometry
    const inputTriangles = (geometry.getIndex()?.count ?? geometry.getAttribute('position').count) / 3

    resetMeshKernel()
    const fallback = repairForExport(geometry, undefined, true)
    expect(await initMeshKernel()).not.toBeNull()
    const wasm = repairForExport(geometry, undefined, true)

    const fallbackTriangles = fallback.getIndex()?.count ?? fallback.getAttribute('position').count
    // The split must actually run on this part, otherwise the test proves nothing.
    expect(fallbackTriangles / 3).toBeGreaterThan(inputTriangles)
    expect(wasm.getIndex()?.count ?? wasm.getAttribute('position').count).toBe(fallbackTriangles)
    const wasmPositions = wasm.getAttribute('position').array as Float32Array
    const fallbackPositions = fallback.getAttribute('position').array as Float32Array
    expect(wasmPositions.length).toBe(fallbackPositions.length)
    let maxDelta = 0
    for (let index = 0; index < wasmPositions.length; index += 1) {
      maxDelta = Math.max(maxDelta, Math.abs(wasmPositions[index] - fallbackPositions[index]))
    }
    expect(maxDelta).toBe(0)
    expect(repairStats(wasm, 1e-3)).toEqual(repairStats(fallback, 1e-3))
    expect(repairStats(wasm, 1e-3).boundary).toBe(0)
  })

  it('matches the TypeScript hole fill on a mesh with one missing face', async () => {
    const coords = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1])
    const source: Tri[] = [[0, 3, 1], [0, 2, 3], [1, 3, 2]]
    resetMeshKernel()
    const fallback = source.map((tri) => [...tri] as Tri)
    const fallbackAdded = fillSmallHoles(coords, fallback)
    expect(fallbackAdded).toBe(1)
    expect(fallback.length).toBe(source.length + 1)

    expect(await initMeshKernel()).not.toBeNull()
    const wasm = source.map((tri) => [...tri] as Tri)
    expect(fillSmallHoles(coords, wasm)).toBe(fallbackAdded)
    expect(wasm).toEqual(fallback)
  })

  it('matches the TypeScript two-edge slit close on a V-shaped gap', async () => {
    const coords = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, -1, 0, 0, 1])
    // Boundary edges 1->0 and 0->2 meet at joint 0; edge 1-2 is already shared.
    const source: Tri[] = [[1, 0, 3], [0, 2, 3], [2, 1, 4], [1, 2, 4]]
    resetMeshKernel()
    const fallback = source.map((tri) => [...tri] as Tri)
    const fallbackAdded = closeTwoEdgeSlits(coords, fallback)
    expect(fallbackAdded).toBeGreaterThan(0)
    expect(fallback).toContainEqual([0, 1, 2])

    expect(await initMeshKernel()).not.toBeNull()
    const wasm = source.map((tri) => [...tri] as Tri)
    expect(closeTwoEdgeSlits(coords, wasm)).toBe(fallbackAdded)
    expect(wasm).toEqual(fallback)
  })

  it('keeps fill and slit results identical on demo meshes', async () => {
    const samples: Array<{ name: string; coords: Float32Array; triangles: Int32Array }> = []
    for (const file of ['demo/Kastite_ar_vacinu.symcad', 'demo/Mikrofons_ar_pop_filtru.symcad']) {
      const document = JSON.parse(fs.readFileSync(file, 'utf8'))
      for (const saved of document.meshes) {
        const mesh = savedToMesh(saved)
        if (!mesh) continue
        const position = mesh.geometry.getAttribute('position')
        const index = mesh.geometry.getIndex()
        const coords = Float32Array.from({ length: position.count * 3 }, (_, i) => (position as unknown as { array: Float32Array }).array[i])
        const slots = index ? index.count : position.count
        const flat = new Int32Array(slots)
        for (let slot = 0; slot < slots; slot += 1) flat[slot] = index ? index.getX(slot) : slot
        samples.push({ name: `${file}:${saved.name}`, coords, triangles: flat })
      }
    }
    expect(samples.length).toBeGreaterThan(2)
    const copy = (triangles: Int32Array) => new Int32Array(triangles)
    const run = (fn: typeof fillSmallHoles, coords: Float32Array, triangles: Int32Array) => {
      const list = toTriangles(triangles)
      const added = fn(coords, list)
      return { added, flat: Int32Array.from(list.flat()) }
    }
    resetMeshKernel()
    const fallback = samples.map((sample) => ({
      fill: run(fillSmallHoles, sample.coords, copy(sample.triangles)),
      slit: run(closeTwoEdgeSlits, sample.coords, copy(sample.triangles)),
    }))
    expect(await initMeshKernel()).not.toBeNull()
    for (const [index, sample] of samples.entries()) {
      expect(run(fillSmallHoles, sample.coords, copy(sample.triangles)), `${sample.name} fill`).toEqual(fallback[index].fill)
      expect(run(closeTwoEdgeSlits, sample.coords, copy(sample.triangles)), `${sample.name} slit`).toEqual(fallback[index].slit)
    }
  })

  it('matches the TypeScript hole fill on a demo part with faces removed', async () => {
    const document = JSON.parse(fs.readFileSync('demo/Kastite_ar_vacinu.symcad', 'utf8'))
    const saved = document.meshes.find((entry: { name: string }) => entry.name === 'Korpuss')
    const repaired = repairForExport(savedToMesh(saved)!.geometry, undefined, true)
    const position = repaired.getAttribute('position')
    // Weld the repaired non-indexed output by position so the removed faces
    // create real boundary loops, like the holes fillSmallHoles sees in repair.
    const ids = new Map<string, number>()
    const coordsList: number[] = []
    const triangles: Tri[] = []
    const vertexId = (x: number, y: number, z: number): number => {
      const key = `${x},${y},${z}`
      const existing = ids.get(key)
      if (existing !== undefined) return existing
      const id = coordsList.length / 3
      ids.set(key, id)
      coordsList.push(x, y, z)
      return id
    }
    for (let slot = 0; slot + 2 < position.count; slot += 3) {
      triangles.push([
        vertexId(position.getX(slot), position.getY(slot), position.getZ(slot)),
        vertexId(position.getX(slot + 1), position.getY(slot + 1), position.getZ(slot + 1)),
        vertexId(position.getX(slot + 2), position.getY(slot + 2), position.getZ(slot + 2)),
      ])
    }
    const holeCount = 200
    const removed = new Set<number>()
    for (let index = 0; index < holeCount; index += 1) removed.add(Math.floor((index * triangles.length) / holeCount))
    const holed = triangles.filter((_, index) => !removed.has(index))
    const coords = new Float32Array(coordsList)
    expect(holed.length).toBeGreaterThan(1000)

    resetMeshKernel()
    const fallback = holed.map((tri) => [...tri] as Tri)
    const fallbackAdded = fillSmallHoles(coords, fallback)
    expect(fallbackAdded).toBeGreaterThan(0)

    expect(await initMeshKernel()).not.toBeNull()
    const wasm = holed.map((tri) => [...tri] as Tri)
    const wasmAdded = fillSmallHoles(coords, wasm)
    expect(wasmAdded).toBe(fallbackAdded)
    expect(wasm).toEqual(fallback)
  })
})
