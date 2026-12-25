import { BufferGeometry } from 'three'
import { getFeaKernel, resetFeaKernel, type FeaKernel, type FeaVoxelGrid } from './feaKernel'
import { fileError } from '../../i18n/fileErrors'

/**
 * Simplified linear-elastic FEA on a voxel mesh.
 *
 * The part is voxelised from its triangles, meshed with 8-node hexahedra and
 * solved with a Jacobi-preconditioned conjugate gradient. That is deliberately
 * a *coarse* analysis: it answers "will this part survive this load?" with a
 * displacement, a peak von Mises stress and a safety factor, not a certified
 * simulation. The voxel size is reported so the result is never mistaken for a
 * converged mesh.
 */
export interface FeaMaterial {
  id: string
  labelKey: string
  /** Young's modulus, MPa. */
  modulus: number
  /** Poisson ratio. */
  poisson: number
  /** Yield strength, MPa. */
  yieldStrength: number
  /** Density, g/cm³ (for the mass readout and the BOM). */
  density: number
}

export const FEA_MATERIALS: FeaMaterial[] = [
  { id: 'steel', labelKey: 'ui.mat_steel', modulus: 210000, poisson: 0.3, yieldStrength: 235, density: 7.85 },
  { id: 'stainless', labelKey: 'ui.mat_stainless', modulus: 193000, poisson: 0.29, yieldStrength: 205, density: 7.9 },
  { id: 'aluminum', labelKey: 'ui.mat_aluminum', modulus: 69000, poisson: 0.33, yieldStrength: 110, density: 2.7 },
  { id: 'titanium', labelKey: 'ui.mat_titanium', modulus: 114000, poisson: 0.34, yieldStrength: 830, density: 4.43 },
  { id: 'brass', labelKey: 'ui.mat_brass', modulus: 100000, poisson: 0.33, yieldStrength: 200, density: 8.5 },
  { id: 'plastic', labelKey: 'ui.mat_plastic', modulus: 2600, poisson: 0.4, yieldStrength: 50, density: 1.2 },
]

export type LoadDirection = 'down' | 'up' | 'x' | 'z'

export interface FeaOptions {
  /** Cells along the longest axis, 6–16. */
  resolution?: number
  /** Total force in newtons. */
  force?: number
  direction?: LoadDirection
  material?: string
  /** Which face is held: the bottom (default), left or right. */
  fixture?: 'bottom' | 'left' | 'right'
}

export interface FeaHotspot { x: number; y: number; z: number; stress: number }

export interface FeaFieldPoint { x: number; y: number; z: number; stress: number; displacement: number }

export interface FeaResult {
  elements: number
  nodes: number
  /** Largest displacement in millimetres. */
  maxDisplacement: number
  /** Peak von Mises stress in MPa. */
  maxStress: number
  /** Yield stress divided by peak stress. */
  safetyFactor: number
  material: FeaMaterial
  volumeMm3: number
  massKg: number
  hotspots: FeaHotspot[]
  /** Element-centre stress and displacement samples for the contour plot. */
  field: FeaFieldPoint[]
  converged: boolean
  iterations: number
  /** Voxel size in millimetres. */
  gridSize: number
  cells: [number, number, number]
  load: number
}

/** Thrown when the part is thinner than the voxel budget can resolve. */
export class FeaTooThinError extends Error {
  readonly code = 'too-thin'
  constructor() {
    super('The body is too thin to voxelise at this resolution.')
    this.name = 'FeaTooThinError'
  }
}

/** Flat triangle list (9 floats per triangle) used by both the Rust and TypeScript path. */
function triangleData(geometry: BufferGeometry): Float64Array {
  const attribute = geometry.getAttribute('position')
  const index = geometry.getIndex()
  if (!attribute) return new Float64Array(0)
  const triangles = Math.floor((index ? index.count : attribute.count) / 3)
  const data = new Float64Array(triangles * 9)
  let cursor = 0
  for (let corner = 0; corner < triangles * 3; corner += 1) {
    const vertex = index ? index.getX(corner) : corner
    data[cursor] = attribute.getX(vertex)
    data[cursor + 1] = attribute.getY(vertex)
    data[cursor + 2] = attribute.getZ(vertex)
    cursor += 3
  }
  return data
}

function voxelize(data: Float64Array, resolution: number): FeaVoxelGrid {
  const triangleCount = Math.floor(data.length / 9)
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let triangle = 0; triangle < triangleCount; triangle += 1) {
    const base = triangle * 9
    for (let corner = 0; corner < 3; corner += 1) {
      const offset = base + corner * 3
      for (let axis = 0; axis < 3; axis += 1) {
        const value = data[offset + axis]
        min[axis] = Math.min(min[axis], value)
        max[axis] = Math.max(max[axis], value)
      }
    }
  }
  if (!Number.isFinite(min[0])) throw fileError('fea_err_no_geometry')
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]]
  const longest = Math.max(size[0], size[1], size[2], 0.001)
  const steps = Math.max(6, Math.min(16, Math.round(resolution)))
  const thinnest = Math.min(longest, ...size.filter((value) => value > 1e-6))
  // The requested resolution sets the target, but a wall that ends up between
  // two voxel centres disappears, so the cell may never be coarser than about a
  // third of the thinnest direction. A whole part still has to stay solvable, so
  // the grid is coarsened until it fits the cell budget instead of cutting the
  // body off at a fixed 24 cells per axis (which used to drop most of the part).
  let cell = Math.max(0.2, Math.min(longest / steps, thinnest / 2.5))
  const measure = (value: number): [number, number, number] => [
    Math.max(3, Math.ceil(size[0] / value)),
    Math.max(3, Math.ceil(size[1] / value)),
    Math.max(3, Math.ceil(size[2] / value)),
  ]
  let cells = measure(cell)
  while (cells[0] * cells[1] * cells[2] > 24000 && cell < longest) {
    cell *= 1.2
    cells = measure(cell)
  }
  if (Math.min(...cells) < 2) throw new FeaTooThinError()
  const origin = [min[0] - 0.001, min[1] - 0.001, min[2] - 0.001]
  const occupied = new Uint8Array(cells[0] * cells[1] * cells[2])
  const crossings: number[][] = Array.from({ length: cells[0] * cells[2] }, () => [])
  for (let triangle = 0; triangle < triangleCount; triangle += 1) {
    const base = triangle * 9
    const ax = data[base], ay = data[base + 1], az = data[base + 2]
    const bx = data[base + 3], by = data[base + 4], bz = data[base + 5]
    const cx = data[base + 6], cy = data[base + 7], cz = data[base + 8]
    const normal = [
      (by - ay) * (cz - az) - (bz - az) * (cy - ay),
      (bz - az) * (cx - ax) - (bx - ax) * (cz - az),
      (bx - ax) * (cy - ay) - (by - ay) * (cx - ax),
    ]
    if (Math.abs(normal[1]) < 1e-9) continue
    const minX = Math.min(ax, bx, cx)
    const maxX = Math.max(ax, bx, cx)
    const minZ = Math.min(az, bz, cz)
    const maxZ = Math.max(az, bz, cz)
    const fromX = Math.max(0, Math.floor((minX - origin[0]) / cell))
    const toX = Math.min(cells[0] - 1, Math.floor((maxX - origin[0]) / cell))
    const fromZ = Math.max(0, Math.floor((minZ - origin[2]) / cell))
    const toZ = Math.min(cells[2] - 1, Math.floor((maxZ - origin[2]) / cell))
    for (let ix = fromX; ix <= toX; ix += 1) {
      for (let iz = fromZ; iz <= toZ; iz += 1) {
        const x = origin[0] + (ix + 0.5) * cell
        const z = origin[2] + (iz + 0.5) * cell
        // Barycentric test in the XZ projection.
        const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
        if (Math.abs(det) < 1e-12) continue
        const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det
        const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det
        const l3 = 1 - l1 - l2
        if (l1 < 0 || l2 < 0 || l3 < 0) continue
        const y = ay - (normal[0] * (x - ax) + normal[2] * (z - az)) / normal[1]
        crossings[ix * cells[2] + iz].push(y)
      }
    }
  }
  let minLayer = cells[1]
  let maxLayer = -1
  for (let ix = 0; ix < cells[0]; ix += 1) {
    for (let iz = 0; iz < cells[2]; iz += 1) {
      const list = crossings[ix * cells[2] + iz].sort((first, second) => first - second)
      for (let index = 0; index + 1 < list.length; index += 2) {
        const fromY = Math.max(0, Math.ceil((list[index] - origin[1]) / cell - 0.5))
        const toY = Math.min(cells[1] - 1, Math.floor((list[index + 1] - origin[1]) / cell - 0.5))
        if (fromY > toY) {
          // The wall is thinner than one voxel. Keep the single layer that holds
          // its middle instead of dropping the material entirely.
          const middle = Math.max(0, Math.min(cells[1] - 1, Math.round(((list[index] + list[index + 1]) / 2 - origin[1]) / cell - 0.5)))
          occupied[(middle * cells[2] + iz) * cells[0] + ix] = 1
          minLayer = Math.min(minLayer, middle)
          maxLayer = Math.max(maxLayer, middle)
          continue
        }
        for (let iy = fromY; iy <= toY; iy += 1) {
          occupied[(iy * cells[2] + iz) * cells[0] + ix] = 1
          minLayer = Math.min(minLayer, iy)
          maxLayer = Math.max(maxLayer, iy)
        }
      }
    }
  }
  return { cells, size: cell, origin, occupied, minLayer: Math.max(0, minLayer), maxLayer: Math.max(0, maxLayer) }
}

function voxelizeWithKernel(kernel: FeaKernel, geometry: BufferGeometry, resolution: number): FeaVoxelGrid {
  const data = triangleData(geometry)
  if (!data.length) throw fileError('fea_err_no_triangles')
  return kernel.voxelize(data, Math.floor(data.length / 9), resolution)
}

interface SparseMatrix { values: Float64Array; columns: Int32Array; rowStart: Int32Array }

function buildMatrix(elements: number[][], nodeCount: number, hx: number, hy: number, hz: number, material: FeaMaterial): SparseMatrix {
  const dof = nodeCount * 3
  const rows: Array<Map<number, number>> = Array.from({ length: dof }, () => new Map())
  const nu = material.poisson
  const scale = material.modulus / ((1 + nu) * (1 - 2 * nu))
  const D = [
    [1 - nu, nu, nu, 0, 0, 0],
    [nu, 1 - nu, nu, 0, 0, 0],
    [nu, nu, 1 - nu, 0, 0, 0],
    [0, 0, 0, (1 - 2 * nu) / 2, 0, 0],
    [0, 0, 0, 0, (1 - 2 * nu) / 2, 0],
    [0, 0, 0, 0, 0, (1 - 2 * nu) / 2],
  ].map((row) => row.map((value) => value * scale))
  const signs = [
    [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
    [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
  ]
  const detJ = (hx * hy * hz) / 8
  const gauss = [-1 / Math.sqrt(3), 1 / Math.sqrt(3)]
  // Every voxel element has the same size and the same material, so the
  // element stiffness matrix is the same for all of them: build it once.
  const Ke = new Float64Array(24 * 24)
  for (const xi of gauss) {
    for (const eta of gauss) {
      for (const zeta of gauss) {
        const B: number[][] = Array.from({ length: 6 }, () => new Array(24).fill(0))
        for (let node = 0; node < 8; node += 1) {
          const [sx, sy, sz] = signs[node]
          const dXi = (sx * (1 + sy * eta) * (1 + sz * zeta)) / 8
          const dEta = (sy * (1 + sx * xi) * (1 + sz * zeta)) / 8
          const dZeta = (sz * (1 + sx * xi) * (1 + sy * eta)) / 8
          const dx = dXi * (2 / hx)
          const dy = dEta * (2 / hy)
          const dz = dZeta * (2 / hz)
          const column = node * 3
          B[0][column] = dx
          B[1][column + 1] = dy
          B[2][column + 2] = dz
          B[3][column] = dy; B[3][column + 1] = dx
          B[4][column + 1] = dz; B[4][column + 2] = dy
          B[5][column] = dz; B[5][column + 2] = dx
        }
        // DB = D · B, then Ke += Bᵀ · DB · detJ
        const DB: number[][] = Array.from({ length: 6 }, () => new Array(24).fill(0))
        for (let row = 0; row < 6; row += 1) {
          for (let column = 0; column < 24; column += 1) {
            let sum = 0
            for (let inner = 0; inner < 6; inner += 1) sum += D[row][inner] * B[inner][column]
            DB[row][column] = sum
          }
        }
        for (let row = 0; row < 24; row += 1) {
          for (let column = 0; column < 24; column += 1) {
            let sum = 0
            for (let inner = 0; inner < 6; inner += 1) sum += B[inner][row] * DB[inner][column]
            Ke[row * 24 + column] += sum * detJ
          }
        }
      }
    }
  }
  for (const element of elements) {
    for (let row = 0; row < 24; row += 1) {
      const globalRow = element[Math.floor(row / 3)] * 3 + (row % 3)
      const target = rows[globalRow]
      for (let column = 0; column < 24; column += 1) {
        const value = Ke[row * 24 + column]
        if (Math.abs(value) < 1e-12) continue
        const globalColumn = element[Math.floor(column / 3)] * 3 + (column % 3)
        target.set(globalColumn, (target.get(globalColumn) ?? 0) + value)
      }
    }
  }
  let entries = 0
  for (const row of rows) entries += row.size
  const values = new Float64Array(entries)
  const columns = new Int32Array(entries)
  const rowStart = new Int32Array(dof + 1)
  let cursor = 0
  for (let row = 0; row < dof; row += 1) {
    rowStart[row] = cursor
    const sorted = [...rows[row].entries()].sort((first, second) => first[0] - second[0])
    for (const [column, value] of sorted) {
      columns[cursor] = column
      values[cursor] = value
      cursor += 1
    }
  }
  rowStart[dof] = cursor
  return { values, columns, rowStart }
}

/** Jacobi-preconditioned conjugate gradient on the free degrees of freedom. */
function conjugateGradient(
  matrix: SparseMatrix,
  free: number[],
  forces: Float64Array,
  dof: number,
  tolerance = 1e-8,
  maxIterations = 600,
): { displacement: Float64Array; iterations: number; converged: boolean } {
  const count = free.length
  const displacement = new Float64Array(dof)
  if (!count) return { displacement, iterations: 0, converged: false }
  const index = new Int32Array(dof).fill(-1)
  free.forEach((dofIndex, position) => { index[dofIndex] = position })
  const b = new Float64Array(count)
  const diagonal = new Float64Array(count)
  for (let row = 0; row < count; row += 1) {
    const globalRow = free[row]
    b[row] = forces[globalRow]
    for (let entry = matrix.rowStart[globalRow]; entry < matrix.rowStart[globalRow + 1]; entry += 1) {
      if (matrix.columns[entry] === globalRow) diagonal[row] = matrix.values[entry] || 1
    }
    if (!diagonal[row]) diagonal[row] = 1
  }
  const apply = (vector: Float64Array, out: Float64Array) => {
    out.fill(0)
    for (let row = 0; row < count; row += 1) {
      const globalRow = free[row]
      let sum = 0
      for (let entry = matrix.rowStart[globalRow]; entry < matrix.rowStart[globalRow + 1]; entry += 1) {
        const position = index[matrix.columns[entry]]
        if (position >= 0) sum += matrix.values[entry] * vector[position]
      }
      out[row] = sum
    }
  }
  const x = new Float64Array(count)
  const r = new Float64Array(count)
  const z = new Float64Array(count)
  const p = new Float64Array(count)
  const Ap = new Float64Array(count)
  r.set(b)
  for (let row = 0; row < count; row += 1) z[row] = r[row] / diagonal[row]
  p.set(z)
  let rz = 0
  for (let row = 0; row < count; row += 1) rz += r[row] * z[row]
  let norm = 0
  for (let row = 0; row < count; row += 1) norm += b[row] * b[row]
  norm = Math.sqrt(norm) || 1
  let iterations = 0
  let converged = false
  for (; iterations < maxIterations; iterations += 1) {
    apply(p, Ap)
    let pAp = 0
    for (let row = 0; row < count; row += 1) pAp += p[row] * Ap[row]
    if (!Number.isFinite(pAp) || Math.abs(pAp) < 1e-20) break
    const alpha = rz / pAp
    let residual = 0
    for (let row = 0; row < count; row += 1) {
      x[row] += alpha * p[row]
      r[row] -= alpha * Ap[row]
      residual += r[row] * r[row]
    }
    if (Math.sqrt(residual) / norm < tolerance) { converged = true; iterations += 1; break }
    for (let row = 0; row < count; row += 1) z[row] = r[row] / diagonal[row]
    let next = 0
    for (let row = 0; row < count; row += 1) next += r[row] * z[row]
    const beta = next / rz
    rz = next
    for (let row = 0; row < count; row += 1) p[row] = z[row] + beta * p[row]
  }
  for (let row = 0; row < count; row += 1) displacement[free[row]] = x[row]
  return { displacement, iterations, converged }
}

/** Solve the assembled system: Rust/WASM when the kernel is loaded, TypeScript otherwise. */
function solveSystem(
  elementNodes: number[][],
  nodeCount: number,
  h: number,
  material: FeaMaterial,
  free: number[],
  forces: Float64Array,
  dof: number,
): { displacement: Float64Array; iterations: number; converged: boolean } {
  const kernel = getFeaKernel()
  if (kernel) {
    try {
      const elements = new Int32Array(elementNodes.length * 8)
      for (let index = 0; index < elementNodes.length; index += 1) {
        const nodes = elementNodes[index]
        for (let node = 0; node < 8; node += 1) elements[index * 8 + node] = nodes[node]
      }
      return kernel.solveStatic({
        elements,
        nodeCount,
        h,
        modulus: material.modulus,
        poisson: material.poisson,
        free: Int32Array.from(free),
        forces,
        dof,
        tolerance: 1e-8,
        maxIterations: 600,
      })
    } catch (error) {
      console.warn('SymCad FEA WASM solve failed; falling back to the TypeScript solver.', error)
      resetFeaKernel()
    }
  }
  const matrix = buildMatrix(elementNodes, nodeCount, h, h, h, material)
  return conjugateGradient(matrix, free, forces, dof)
}

/** Run a static linear analysis and report stress, deflection and safety. */
export function analyzeStatic(geometry: BufferGeometry, options: FeaOptions = {}): FeaResult {
  const material = FEA_MATERIALS.find((entry) => entry.id === options.material) ?? FEA_MATERIALS[0]
  const resolution = options.resolution ?? 10
  let grid: FeaVoxelGrid | null = null
  const kernel = getFeaKernel()
  if (kernel) {
    try {
      grid = voxelizeWithKernel(kernel, geometry, resolution)
    } catch (error) {
      console.warn('SymCad FEA WASM voxelizer failed; falling back to the TypeScript solver.', error)
      resetFeaKernel()
    }
  }
  if (!grid) {
    const data = triangleData(geometry)
    if (!data.length) throw fileError('fea_err_no_triangles')
    grid = voxelize(data, resolution)
  }
  // One occupied layer means the fixture and the load sit on the same nodes:
  // the solve would report 0 MPa and an infinite safety factor, which reads as
  // a working analysis.
  if (grid.minLayer >= grid.maxLayer) throw new FeaTooThinError()
  const [nx, ny, nz] = grid.cells
  const layer = (ix: number, iy: number, iz: number) => (iy * nz + iz) * nx + ix
  const nodeIndex = new Map<number, number>()
  const elementNodes: number[][] = []
  const nodeKey = (ix: number, iy: number, iz: number) => ((iy * (nz + 1) + iz) * (nx + 1) + ix)
  const nodePosition = (key: number): number[] => {
    const ix = key % (nx + 1)
    const iz = Math.floor(key / (nx + 1)) % (nz + 1)
    const iy = Math.floor(key / ((nx + 1) * (nz + 1)))
    return [grid.origin[0] + ix * grid.size, grid.origin[1] + iy * grid.size, grid.origin[2] + iz * grid.size]
  }
  for (let iy = 0; iy < ny; iy += 1) {
    for (let iz = 0; iz < nz; iz += 1) {
      for (let ix = 0; ix < nx; ix += 1) {
        if (!grid.occupied[layer(ix, iy, iz)]) continue
        const nodes: number[] = []
        for (const [dx, dy, dz] of [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], [0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]]) {
          const key = nodeKey(ix + dx, iy + dy, iz + dz)
          const existing = nodeIndex.get(key)
          if (existing === undefined) {
            const next = nodeIndex.size
            nodeIndex.set(key, next)
            nodes.push(next)
          } else nodes.push(existing)
        }
        elementNodes.push(nodes)
      }
    }
  }
  if (!elementNodes.length) throw new FeaTooThinError()
  const nodeCount = nodeIndex.size
  const dof = nodeCount * 3
  const hx = grid.size, hy = grid.size, hz = grid.size
  const positions = [...nodeIndex.keys()].map(nodePosition)
  const fixture = options.fixture ?? 'bottom'
  const fixed: boolean[] = new Array(dof).fill(false)
  for (const [key] of nodeIndex) {
    const ix = key % (nx + 1)
    const iy = Math.floor(key / ((nx + 1) * (nz + 1)))
    const isFixed = fixture === 'bottom' ? iy === grid.minLayer : fixture === 'left' ? ix === 0 : ix === nx
    if (!isFixed) continue
    const node = nodeIndex.get(key)!
    fixed[node * 3] = true
    fixed[node * 3 + 1] = true
    fixed[node * 3 + 2] = true
  }
  // Every node held means a single-voxel-thick model: the solve would report
  // 0 MPa and an infinite safety factor, which reads as a working analysis.
  if (!fixed.some((value) => !value)) throw new FeaTooThinError()
  const force = Math.max(0, options.force ?? 500)
  const direction = options.direction ?? 'down'
  const loadedKeys = [...nodeIndex.keys()].filter((key) => {
    const ix = key % (nx + 1)
    const iz = Math.floor(key / (nx + 1)) % (nz + 1)
    const iy = Math.floor(key / ((nx + 1) * (nz + 1)))
    if (direction === 'x') return ix === nx
    if (direction === 'z') return iz === nz
    return iy === grid.maxLayer
  })
  const forces = new Float64Array(dof)
  if (loadedKeys.length && force > 0) {
    const share = force / loadedKeys.length
    const component = direction === 'x' ? 0 : direction === 'z' ? 2 : direction === 'up' ? 1 : 1
    const sign = direction === 'up' ? 1 : -1
    for (const key of loadedKeys) {
      const node = nodeIndex.get(key)!
      if (fixed[node * 3 + component]) continue
      forces[node * 3 + component] += share * sign
    }
  }
  const free: number[] = []
  for (let index = 0; index < dof; index += 1) if (!fixed[index]) free.push(index)
  const solution = solveSystem(elementNodes, nodeCount, grid.size, material, free, forces, dof)
  const displacement = solution.displacement
  let maxDisplacement = 0
  for (let node = 0; node < nodeCount; node += 1) {
    const magnitude = Math.hypot(displacement[node * 3], displacement[node * 3 + 1], displacement[node * 3 + 2])
    maxDisplacement = Math.max(maxDisplacement, magnitude)
  }
  const nu = material.poisson
  const scale = material.modulus / ((1 + nu) * (1 - 2 * nu))
  const D = [
    [1 - nu, nu, nu, 0, 0, 0],
    [nu, 1 - nu, nu, 0, 0, 0],
    [nu, nu, 1 - nu, 0, 0, 0],
    [0, 0, 0, (1 - 2 * nu) / 2, 0, 0],
    [0, 0, 0, 0, (1 - 2 * nu) / 2, 0],
    [0, 0, 0, 0, 0, (1 - 2 * nu) / 2],
  ].map((row) => row.map((value) => value * scale))
  const signs = [
    [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
    [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
  ]
  const B: number[][] = Array.from({ length: 6 }, () => new Array(24).fill(0))
  for (let node = 0; node < 8; node += 1) {
    const [sx, sy, sz] = signs[node]
    const column = node * 3
    const dx = (sx / 8) * (2 / hx)
    const dy = (sy / 8) * (2 / hy)
    const dz = (sz / 8) * (2 / hz)
    B[0][column] = dx
    B[1][column + 1] = dy
    B[2][column + 2] = dz
    B[3][column] = dy; B[3][column + 1] = dx
    B[4][column + 1] = dz; B[4][column + 2] = dy
    B[5][column] = dz; B[5][column + 2] = dx
  }
  const hotspots: FeaHotspot[] = []
  const field: FeaFieldPoint[] = []
  let maxStress = 0
  for (const element of elementNodes) {
    const local = new Array(24)
    for (let node = 0; node < 8; node += 1) {
      local[node * 3] = displacement[element[node] * 3]
      local[node * 3 + 1] = displacement[element[node] * 3 + 1]
      local[node * 3 + 2] = displacement[element[node] * 3 + 2]
    }
    const strain = new Array(6).fill(0)
    for (let row = 0; row < 6; row += 1) {
      let sum = 0
      for (let column = 0; column < 24; column += 1) sum += B[row][column] * local[column]
      strain[row] = sum
    }
    const stress = new Array(6).fill(0)
    for (let row = 0; row < 6; row += 1) {
      let sum = 0
      for (let column = 0; column < 6; column += 1) sum += D[row][column] * strain[column]
      stress[row] = sum
    }
    const vonMises = Math.sqrt(0.5 * (
      (stress[0] - stress[1]) ** 2 + (stress[1] - stress[2]) ** 2 + (stress[2] - stress[0]) ** 2
      + 6 * (stress[3] ** 2 + stress[4] ** 2 + stress[5] ** 2)
    ))
    if (!Number.isFinite(vonMises)) continue
    maxStress = Math.max(maxStress, vonMises)
    const centre = element.reduce((sum, node) => [sum[0] + positions[node][0], sum[1] + positions[node][1], sum[2] + positions[node][2]], [0, 0, 0])
      .map((value) => value / 8)
    let sumX = 0, sumY = 0, sumZ = 0
    for (let node = 0; node < 8; node += 1) {
      sumX += local[node * 3]
      sumY += local[node * 3 + 1]
      sumZ += local[node * 3 + 2]
    }
    field.push({
      x: centre[0], y: centre[1], z: centre[2], stress: vonMises,
      displacement: Math.hypot(sumX / 8, sumY / 8, sumZ / 8),
    })
    if (hotspots.length < 5 || vonMises > hotspots[hotspots.length - 1].stress) {
      hotspots.push({ x: centre[0], y: centre[1], z: centre[2], stress: vonMises })
      hotspots.sort((first, second) => second.stress - first.stress)
      if (hotspots.length > 5) hotspots.pop()
    }
  }
  const volumeMm3 = elementNodes.length * hx * hy * hz
  return {
    elements: elementNodes.length,
    nodes: nodeCount,
    maxDisplacement,
    maxStress,
    safetyFactor: maxStress > 1e-9 ? material.yieldStrength / maxStress : Infinity,
    material,
    volumeMm3,
    massKg: (volumeMm3 / 1000) * (material.density / 1000),
    hotspots,
    field,
    converged: solution.converged,
    iterations: solution.iterations,
    gridSize: grid.size,
    cells: grid.cells,
    load: force,
  }
}
