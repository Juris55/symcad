/**
 * WebAssembly bridge for the Rust mesh kernel (`rust/mesh-core`).
 *
 * Loading and failure fallback are shared in `utils/wasmKernel.ts`.
 */
import { createWasmKernel, withWasmBuffers, type WasmMemoryExports } from '../../utils/wasmKernel'
import { MESH_CORE_WASM_BASE64 } from './meshCoreBinary'

export interface WeldVerticesResult {
  /** Welded vertex positions, 3 floats per vertex. */
  coords: Float32Array
  /** For every source vertex, the index of its welded representative. */
  remap: Int32Array
}

interface MeshExports extends WasmMemoryExports {
  symcad_is_clean(
    positions: number,
    vertexCount: number,
    index: number,
    indexCount: number,
    hasIndex: number,
  ): number
  symcad_weld_vertices(
    positions: number,
    count: number,
    weld: number,
    remap: number,
    reps: number,
    repsCapacity: number,
  ): number
  symcad_split_tjunctions(
    coords: number,
    vertexCount: number,
    triangles: number,
    triangleCount: number,
    weld: number,
    out: number,
    outCapacity: number,
  ): number
  symcad_orient_triangles(
    coords: number,
    vertexCount: number,
    triangles: number,
    triangleCount: number,
    out: number,
  ): number
  symcad_cancel_duplicate_faces(
    triangles: number,
    triangleCount: number,
    out: number,
    outCapacity: number,
  ): number
  symcad_fill_small_holes(
    coords: number,
    vertexCount: number,
    triangles: number,
    triangleCount: number,
    out: number,
    outCapacity: number,
  ): number
  symcad_close_two_edge_slits(
    coords: number,
    vertexCount: number,
    triangles: number,
    triangleCount: number,
    out: number,
    outCapacity: number,
  ): number
}

/** Thin wrapper around the compiled WASM exports. */
export class MeshKernel {
  constructor(private readonly exports: MeshExports) {}

  /** True when the mesh is already closed, manifold and free of duplicate faces. */
  isClean(positions: Float32Array, indices: Uint32Array | null): boolean {
    return withWasmBuffers(this.exports, (alloc) => {
      const positionsPointer = alloc(positions.length * 4)
      const indexCount = indices ? indices.length : 0
      const indexPointer = indices ? alloc(indexCount * 4) : 0
      const buffer = this.exports.memory.buffer
      new Float32Array(buffer, positionsPointer, positions.length).set(positions)
      if (indices) new Uint32Array(buffer, indexPointer, indexCount).set(indices)
      const result = this.exports.symcad_is_clean(
        positionsPointer,
        positions.length / 3,
        indexPointer,
        indexCount,
        indices ? 1 : 0,
      )
      if (result < 0) throw new Error('Mesh kernel rejected its input')
      return result === 1
    })
  }

  weldVertices(positions: Float32Array, count: number, weld: number): WeldVerticesResult {
    return withWasmBuffers(this.exports, (alloc) => {
      const positionsPointer = alloc(positions.length * 4)
      const remapPointer = alloc(count * 4)
      const repsPointer = alloc(count * 3 * 8)
      new Float32Array(this.exports.memory.buffer, positionsPointer, positions.length).set(positions)
      const reps = this.exports.symcad_weld_vertices(positionsPointer, count, weld, remapPointer, repsPointer, count)
      if (reps < 0) throw new Error('Mesh kernel rejected its input')
      const buffer = this.exports.memory.buffer
      const remap = new Int32Array(buffer, remapPointer, count).slice()
      const repsView = new Float64Array(buffer, repsPointer, reps * 3)
      const coords = new Float32Array(reps * 3)
      for (let index = 0; index < coords.length; index += 1) coords[index] = repsView[index]
      return { coords, remap }
    })
  }

  /** Split boundary edges at vertices that sit on them. Returns flat triangle indices. */
  splitTJunctions(coords: Float32Array, triangles: Int32Array, weld: number): Int32Array {
    const triangleCount = triangles.length / 3
    return withWasmBuffers(this.exports, (alloc) => {
      const coordsPointer = alloc(coords.length * 4)
      const trianglesPointer = alloc(triangles.length * 4)
      const vertexCount = coords.length / 3
      let capacity = Math.max(triangleCount * 2, 64)
      for (;;) {
        const outPointer = alloc(capacity * 3 * 4)
        const buffer = this.exports.memory.buffer
        new Float32Array(buffer, coordsPointer, coords.length).set(coords)
        new Int32Array(buffer, trianglesPointer, triangles.length).set(triangles)
        const written = this.exports.symcad_split_tjunctions(
          coordsPointer, vertexCount, trianglesPointer, triangleCount, weld, outPointer, capacity,
        )
        if (written >= 0) return new Int32Array(this.exports.memory.buffer, outPointer, written * 3).slice()
        if (written !== -2) throw new Error('Mesh kernel rejected its input')
        capacity *= 2
      }
    })
  }

  /** Cancel coincident duplicate faces. Returns the kept flat triangle indices. */
  cancelDuplicateFaces(triangles: Int32Array): Int32Array {
    const triangleCount = triangles.length / 3
    return withWasmBuffers(this.exports, (alloc) => {
      const trianglesPointer = alloc(triangles.length * 4)
      const outPointer = alloc(triangles.length * 4)
      new Int32Array(this.exports.memory.buffer, trianglesPointer, triangles.length).set(triangles)
      const written = this.exports.symcad_cancel_duplicate_faces(
        trianglesPointer, triangleCount, outPointer, triangleCount,
      )
      if (written === -2) throw new Error('Mesh kernel output buffer is too small')
      if (written < 0) throw new Error('Mesh kernel rejected its input')
      return new Int32Array(this.exports.memory.buffer, outPointer, written * 3).slice()
    })
  }

  /** Close small boundary loops. Returns input triangles plus the new fill triangles. */
  fillSmallHoles(coords: Float32Array, triangles: Int32Array): Int32Array {
    return this.growTriangles('symcad_fill_small_holes', coords, triangles)
  }

  /** Close two-edge V slits. Returns input triangles plus the new triangles. */
  closeTwoEdgeSlits(coords: Float32Array, triangles: Int32Array): Int32Array {
    return this.growTriangles('symcad_close_two_edge_slits', coords, triangles)
  }

  private growTriangles(
    name: 'symcad_fill_small_holes' | 'symcad_close_two_edge_slits',
    coords: Float32Array,
    triangles: Int32Array,
  ): Int32Array {
    const triangleCount = triangles.length / 3
    return withWasmBuffers(this.exports, (alloc) => {
      const coordsPointer = alloc(coords.length * 4)
      const trianglesPointer = alloc(triangles.length * 4)
      const vertexCount = coords.length / 3
      let capacity = Math.max(triangleCount + 512, 1024)
      for (;;) {
        const outPointer = alloc(capacity * 3 * 4)
        const buffer = this.exports.memory.buffer
        new Float32Array(buffer, coordsPointer, coords.length).set(coords)
        new Int32Array(buffer, trianglesPointer, triangles.length).set(triangles)
        const written = this.exports[name](
          coordsPointer, vertexCount, trianglesPointer, triangleCount, outPointer, capacity,
        )
        if (written >= 0) return new Int32Array(this.exports.memory.buffer, outPointer, written * 3).slice()
        if (written !== -2) throw new Error('Mesh kernel rejected its input')
        capacity *= 2
      }
    })
  }

  /** Give every shell one consistent winding. Returns flat triangle indices. */
  orientTriangles(coords: Float32Array, triangles: Int32Array): Int32Array {
    const triangleCount = triangles.length / 3
    return withWasmBuffers(this.exports, (alloc) => {
      const coordsPointer = alloc(coords.length * 4)
      const trianglesPointer = alloc(triangles.length * 4)
      const outPointer = alloc(triangles.length * 4)
      const buffer = this.exports.memory.buffer
      new Float32Array(buffer, coordsPointer, coords.length).set(coords)
      new Int32Array(buffer, trianglesPointer, triangles.length).set(triangles)
      const written = this.exports.symcad_orient_triangles(
        coordsPointer, coords.length / 3, trianglesPointer, triangleCount, outPointer,
      )
      if (written !== triangleCount) throw new Error('Mesh kernel rejected its input')
      return new Int32Array(this.exports.memory.buffer, outPointer, written * 3).slice()
    })
  }
}

const handle = createWasmKernel(
  'SymCad mesh WASM kernel',
  MESH_CORE_WASM_BASE64,
  (exports) => new MeshKernel(exports as unknown as MeshExports),
)

/** Compile the WASM module once. Resolves to null when WASM is unavailable. */
export const initMeshKernel: () => Promise<MeshKernel | null> = handle.init

/** The kernel if `initMeshKernel` has finished, otherwise null. */
export const getMeshKernel: () => MeshKernel | null = handle.get

/** Drop the active kernel so the next weld uses the TypeScript reference path. */
export const resetMeshKernel: () => void = handle.reset
