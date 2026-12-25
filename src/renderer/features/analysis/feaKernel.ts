/**
 * WebAssembly bridge for the Rust FEA kernel (`rust/fea-core`).
 *
 * Loading and failure fallback are shared in `utils/wasmKernel.ts`.
 */
import { createWasmKernel, withWasmBuffers, type WasmMemoryExports } from '../../utils/wasmKernel'
import { FEA_CORE_WASM_BASE64 } from './feaCoreBinary'
import { fileError } from '../../i18n/fileErrors'

export interface FeaSolveInput {
  /** 8 node indices per element, row-major. */
  elements: Int32Array
  nodeCount: number
  /** Element edge length in millimetres. */
  h: number
  modulus: number
  poisson: number
  /** Global degrees of freedom that are not fixed. */
  free: Int32Array
  forces: Float64Array
  dof: number
  tolerance: number
  maxIterations: number
}

export interface FeaSolveSolution {
  displacement: Float64Array
  iterations: number
  converged: boolean
}

export interface FeaVoxelGrid {
  cells: [number, number, number]
  /** Size of one voxel in millimetres. */
  size: number
  /** Grid origin in millimetres. */
  origin: number[]
  occupied: Uint8Array
  /** Lowest and highest occupied layer along Y. */
  minLayer: number
  maxLayer: number
}

interface FeaExports extends WasmMemoryExports {
  symcad_voxelize(
    triangles: number,
    triangleCount: number,
    resolution: number,
    occupied: number,
    occupiedCapacity: number,
    meta: number,
  ): number
  symcad_solve_static(
    elements: number,
    elementCount: number,
    nodeCount: number,
    h: number,
    modulus: number,
    poisson: number,
    free: number,
    freeCount: number,
    forces: number,
    dof: number,
    tolerance: number,
    maxIterations: number,
    displacement: number,
    stats: number,
  ): number
}

/** Thin wrapper around the compiled WASM exports. */
export class FeaKernel {
  constructor(private readonly exports: FeaExports) {}

  solveStatic(input: FeaSolveInput): FeaSolveSolution {
    const elementCount = Math.floor(input.elements.length / 8)
    if (input.dof !== input.nodeCount * 3 || input.forces.length < input.dof) {
      throw fileError('fea_err_invalid_input')
    }
    return withWasmBuffers(this.exports, (alloc) => {
      const elementsPointer = alloc(input.elements.length * 4)
      const freePointer = alloc(input.free.length * 4)
      const forcesPointer = alloc(input.forces.length * 8)
      const displacementPointer = alloc(input.dof * 8)
      const statsPointer = alloc(16)
      const memory = this.exports.memory.buffer
      if (input.elements.length) new Int32Array(memory, elementsPointer, input.elements.length).set(input.elements)
      if (input.free.length) new Int32Array(memory, freePointer, input.free.length).set(input.free)
      new Float64Array(memory, forcesPointer, input.forces.length).set(input.forces)
      const code = this.exports.symcad_solve_static(
        elementsPointer, elementCount, input.nodeCount, input.h, input.modulus, input.poisson,
        freePointer, input.free.length, forcesPointer, input.dof, input.tolerance, input.maxIterations,
        displacementPointer, statsPointer,
      )
      if (code !== 0) throw fileError('fea_err_rejected', { code })
      const buffer = this.exports.memory.buffer
      const displacement = new Float64Array(buffer, displacementPointer, input.dof).slice()
      const stats = new Float64Array(buffer, statsPointer, 2)
      return { displacement, iterations: stats[0], converged: stats[1] > 0.5 }
    })
  }

  /** Voxelise a triangle mesh (9 f64 per triangle) with the Rust kernel. */
  voxelize(triangles: Float64Array, triangleCount: number, resolution: number): FeaVoxelGrid {
    return withWasmBuffers(this.exports, (alloc) => {
      // The grid is capped at 24000 cells on both sides, so this always fits.
      const capacity = 24000
      const trianglesPointer = alloc(triangles.length * 8)
      const occupiedPointer = alloc(capacity)
      const metaPointer = alloc(9 * 8)
      new Float64Array(this.exports.memory.buffer, trianglesPointer, triangles.length).set(triangles)
      const code = this.exports.symcad_voxelize(
        trianglesPointer, triangleCount, resolution, occupiedPointer, capacity, metaPointer,
      )
      if (code !== 0) throw fileError('fea_err_voxelise', { code })
      const buffer = this.exports.memory.buffer
      const meta = new Float64Array(buffer, metaPointer, 9)
      const nx = Math.round(meta[6])
      const ny = Math.round(meta[7])
      const nz = Math.round(meta[8])
      const occupied = new Uint8Array(buffer, occupiedPointer, nx * ny * nz).slice()
      return {
        cells: [nx, ny, nz],
        size: meta[0],
        origin: [meta[1], meta[2], meta[3]],
        occupied,
        minLayer: Math.max(0, meta[4]),
        maxLayer: Math.max(0, meta[5]),
      }
    })
  }
}

const handle = createWasmKernel(
  'SymCad FEA WASM kernel',
  FEA_CORE_WASM_BASE64,
  (exports) => new FeaKernel(exports as unknown as FeaExports),
)

/** Compile the WASM module once. Resolves to null when WASM is unavailable. */
export const initFeaKernel: () => Promise<FeaKernel | null> = handle.init

/** The kernel if `initFeaKernel` has finished, otherwise null. */
export const getFeaKernel: () => FeaKernel | null = handle.get

/** Drop the active kernel so the next solve uses the TypeScript reference path. */
export const resetFeaKernel: () => void = handle.reset
