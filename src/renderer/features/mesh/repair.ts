import { BufferGeometry, Float32BufferAttribute } from 'three'
import { getMeshKernel, resetMeshKernel, type MeshKernel } from './meshKernel'

/**
 * Make a mesh safe to export as a solid.
 *
 * `three-bvh-csg` cuts a triangle exactly where it meets the other brush, but it
 * never re-splits the triangle on the other side of that cut. The result renders
 * correctly and has the right volume, yet it is a soup of T-junctions along
 * every intersection curve. An STL reader welds by vertex position, so it sees
 * thousands of open edges and reports the part as damaged.
 *
 * This pass welds vertices by position (not by normal, so hard edges stay
 * joined), drops duplicate/degenerate triangles, splits every boundary edge at
 * the vertices that sit on it, and closes the few small holes that remain.
 * Narrow cracks left by coplanar CSG seams are zipped closed so they never turn
 * into overlapping sliver patches.
 */
export interface RepairReport {
  triangles: number
  degenerate: number
  boundary: number
  filled: number
}

type Tri = [number, number, number]

/** Run one WASM kernel call; on failure drop the kernel and return null for the TypeScript fallback. */
function withMeshKernel<T>(label: string, use: (kernel: MeshKernel) => T): T | null {
  const kernel = getMeshKernel()
  if (!kernel) return null
  try {
    return use(kernel)
  } catch (error) {
    console.warn(`SymCad mesh WASM ${label} failed; falling back to the TypeScript path.`, error)
    resetMeshKernel()
    return null
  }
}

const areaOf = (coords: ArrayLike<number>, a: number, b: number, c: number): number => {
  const ux = coords[b * 3] - coords[a * 3]
  const uy = coords[b * 3 + 1] - coords[a * 3 + 1]
  const uz = coords[b * 3 + 2] - coords[a * 3 + 2]
  const vx = coords[c * 3] - coords[a * 3]
  const vy = coords[c * 3 + 1] - coords[a * 3 + 1]
  const vz = coords[c * 3 + 2] - coords[a * 3 + 2]
  return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
}

const edgeKey = (a: number, b: number, count: number): number =>
  a < b ? a * count + b : b * count + a

const distanceBetween = (coords: ArrayLike<number>, a: number, b: number): number =>
  Math.hypot(coords[a * 3] - coords[b * 3], coords[a * 3 + 1] - coords[b * 3 + 1], coords[a * 3 + 2] - coords[b * 3 + 2])

interface WeldResult {
  coords: Float32Array
  triangles: Tri[]
}

/** Weld vertices that share a position, using a spatial hash (no grid-edge splits). */
function weldByPosition(source: BufferGeometry, weld: number, areaFloor: number): WeldResult | null {
  const position = source.getAttribute('position')
  if (!position || position.count === 0) return null
  const count = position.count
  const raw = (position as { array?: unknown }).array
  if (raw instanceof Float32Array && position.itemSize === 3 && raw.length === count * 3) {
    const welded = withMeshKernel('weld', (kernel) => {
      const result = kernel.weldVertices(raw, count, weld)
      return finishWeld(source, result.coords, result.remap, areaFloor)
    })
    if (welded) return welded
  }
  const cell = Math.max(weld, 1e-9)
  const grid = new Map<string, number[]>()
  const reps: number[] = []
  const remap = new Int32Array(count)
  const toleranceSq = weld * weld
  const keyOf = (cx: number, cy: number, cz: number) => `${cx},${cy},${cz}`

  for (let i = 0; i < count; i += 1) {
    const x = position.getX(i)
    const y = position.getY(i)
    const z = position.getZ(i)
    const cx = Math.floor(x / cell)
    const cy = Math.floor(y / cell)
    const cz = Math.floor(z / cell)
    let found = -1
    for (let dx = -1; dx <= 1 && found < 0; dx += 1) {
      for (let dy = -1; dy <= 1 && found < 0; dy += 1) {
        for (let dz = -1; dz <= 1 && found < 0; dz += 1) {
          const bucket = grid.get(keyOf(cx + dx, cy + dy, cz + dz))
          if (!bucket) continue
          for (const candidate of bucket) {
            const ox = reps[candidate * 3] - x
            const oy = reps[candidate * 3 + 1] - y
            const oz = reps[candidate * 3 + 2] - z
            if (ox * ox + oy * oy + oz * oz <= toleranceSq) {
              found = candidate
              break
            }
          }
        }
      }
    }
    if (found < 0) {
      found = reps.length / 3
      reps.push(x, y, z)
      const key = keyOf(cx, cy, cz)
      const bucket = grid.get(key)
      if (bucket) bucket.push(found)
      else grid.set(key, [found])
    }
    remap[i] = found
  }

  return finishWeld(source, new Float32Array(reps), remap, areaFloor)
}

/** Shared tail of both weld paths: drop degenerate/duplicate faces and compact vertices. */
function finishWeld(source: BufferGeometry, coords: Float32Array, remap: Int32Array, areaFloor: number): WeldResult {
  const count = remap.length
  const index = source.getIndex()
  const slots = index ? index.count : count
  const triangles: Tri[] = []
  const seen = new Set<string>()
  for (let slot = 0; slot + 2 < slots; slot += 3) {
    const a = remap[index ? index.getX(slot) : slot]
    const b = remap[index ? index.getX(slot + 1) : slot + 1]
    const c = remap[index ? index.getX(slot + 2) : slot + 2]
    if (a === b || b === c || a === c) continue
    if (areaOf(coords, a, b, c) < areaFloor) continue
    const key = [a, b, c].sort((left, right) => left - right).join(',')
    if (seen.has(key)) continue
    seen.add(key)
    triangles.push([a, b, c])
  }
  // Vertices left without a triangle (their faces were dropped as degenerate)
  // must not survive: the T-junction splitter would treat them as real mesh
  // vertices and split neighbouring edges into fresh zero-area slivers.
  const used = new Map<number, number>()
  const kept: number[] = []
  const compact: Tri[] = []
  const keep = (vertex: number) => {
    let id = used.get(vertex)
    if (id === undefined) {
      id = kept.length / 3
      used.set(vertex, id)
      kept.push(coords[vertex * 3], coords[vertex * 3 + 1], coords[vertex * 3 + 2])
    }
    return id
  }
  for (const [a, b, c] of triangles) compact.push([keep(a), keep(b), keep(c)])
  return { coords: new Float32Array(kept), triangles: compact }
}

function edgeUses(triangles: Tri[], count: number): Map<number, number> {
  const uses = new Map<number, number>()
  for (const tri of triangles) {
    for (let edge = 0; edge < 3; edge += 1) {
      const id = edgeKey(tri[edge], tri[(edge + 1) % 3], count)
      uses.set(id, (uses.get(id) ?? 0) + 1)
    }
  }
  return uses
}

function isManifold(uses: Map<number, number>): boolean {
  if (!uses.size) return false
  for (const count of uses.values()) if (count !== 2) return false
  return true
}

interface UnionFind {
  find: (vertex: number) => number
  union: (a: number, b: number) => boolean
}

function createUnionFind(count: number): UnionFind {
  const parent = new Int32Array(count)
  for (let i = 0; i < count; i += 1) parent[i] = i
  const find = (vertex: number): number => {
    let root = vertex
    while (parent[root] !== root) root = parent[root]
    while (parent[vertex] !== root) {
      const next = parent[vertex]
      parent[vertex] = root
      vertex = next
    }
    return root
  }
  const union = (a: number, b: number): boolean => {
    const rootA = find(a)
    const rootB = find(b)
    if (rootA === rootB) return false
    parent[rootB] = rootA
    return true
  }
  return { find, union }
}

type PlainAttribute = {
  count: number
  itemSize: number
  array?: unknown
  isInterleavedBufferAttribute?: boolean
}

/** Positions and indices in the flat form the WASM clean check reads; null otherwise. */
function cleanCheckInput(source: BufferGeometry): { positions: Float32Array; indices: Uint32Array | null } | null {
  const position = source.getAttribute('position') as PlainAttribute | undefined
  if (!position || position.isInterleavedBufferAttribute || position.itemSize !== 3 || position.count === 0) return null
  const positions = position.array
  if (!(positions instanceof Float32Array) || positions.length !== position.count * 3) return null
  const index = source.getIndex() as PlainAttribute | null
  if (!index) return { positions, indices: null }
  if (index.isInterleavedBufferAttribute || index.itemSize !== 1) return null
  const raw = index.array
  if (raw instanceof Uint32Array) return { positions, indices: raw }
  if (raw instanceof Uint16Array) return { positions, indices: Uint32Array.from(raw) }
  return null
}

/** Fast check for an already clean mesh: exact position keys, no repair needed. */
export function isClean(source: BufferGeometry): boolean {
  const input = cleanCheckInput(source)
  const viaKernel = input
    ? withMeshKernel('clean check', (kernel) => kernel.isClean(input.positions, input.indices))
    : null
  if (viaKernel !== null) return viaKernel
  const indexed = source.getIndex() !== null
  const raw = indexed ? source.toNonIndexed() : source
  try {
    const positions = raw.getAttribute('position')
    if (!positions || positions.count === 0 || positions.count % 3 !== 0) return false
    const keyOf = (vertex: number) => `${positions.getX(vertex)},${positions.getY(vertex)},${positions.getZ(vertex)}`
    const edges = new Map<string, number>()
    const triangles = new Set<string>()
    for (let triangle = 0; triangle < positions.count; triangle += 3) {
      const keys = [keyOf(triangle), keyOf(triangle + 1), keyOf(triangle + 2)]
      if (keys[0] === keys[1] || keys[1] === keys[2] || keys[0] === keys[2]) return false
      const triKey = [...keys].sort().join('|')
      if (triangles.has(triKey)) return false
      triangles.add(triKey)
      for (let edge = 0; edge < 3; edge += 1) {
        const a = keys[edge]
        const b = keys[(edge + 1) % 3]
        const id = a < b ? `${a}|${b}` : `${b}|${a}`
        const next = (edges.get(id) ?? 0) + 1
        if (next > 2) return false
        edges.set(id, next)
      }
    }
    for (const count of edges.values()) if (count !== 2) return false
    return true
  } finally {
    if (indexed) raw.dispose()
  }
}

interface VertexGrid {
  cell: number
  buckets: Map<string, number[]>
  diagonal: number
}

function buildVertexGrid(coords: Float32Array, weld: number): VertexGrid {
  let minX = Infinity; let minY = Infinity; let minZ = Infinity
  let maxX = -Infinity; let maxY = -Infinity; let maxZ = -Infinity
  for (let i = 0; i < coords.length; i += 3) {
    minX = Math.min(minX, coords[i]); maxX = Math.max(maxX, coords[i])
    minY = Math.min(minY, coords[i + 1]); maxY = Math.max(maxY, coords[i + 1])
    minZ = Math.min(minZ, coords[i + 2]); maxZ = Math.max(maxZ, coords[i + 2])
  }
  const diagonal = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) || 1
  const cell = Math.max(weld * 4, diagonal / 32)
  const buckets = new Map<string, number[]>()
  for (let i = 0; i < coords.length; i += 3) {
    const key = `${Math.floor(coords[i] / cell)},${Math.floor(coords[i + 1] / cell)},${Math.floor(coords[i + 2] / cell)}`
    const bucket = buckets.get(key)
    if (bucket) bucket.push(i / 3)
    else buckets.set(key, [i / 3])
  }
  return { cell, buckets, diagonal }
}

/** Vertices strictly inside segment a-b, sorted from a to b. */
function verticesOnSegment(
  coords: Float32Array,
  grid: VertexGrid,
  weld: number,
  a: number,
  b: number,
  skip: (vertex: number) => boolean,
): Array<{ vertex: number; at: number }> {
  const ax = coords[a * 3]; const ay = coords[a * 3 + 1]; const az = coords[a * 3 + 2]
  const bx = coords[b * 3]; const by = coords[b * 3 + 1]; const bz = coords[b * 3 + 2]
  const abx = bx - ax; const aby = by - ay; const abz = bz - az
  const lengthSq = abx * abx + aby * aby + abz * abz
  if (lengthSq < 1e-18) return []
  const length = Math.sqrt(lengthSq)
  const tolerance = Math.max(weld * 0.05, grid.diagonal * 3e-6)
  const toleranceSq = tolerance * tolerance
  const { cell, buckets } = grid
  const steps = Math.max(1, Math.ceil(length / (cell * 0.75)))
  const visited = new Set<string>()
  const cuts: Array<{ vertex: number; at: number }> = []
  const seen = new Set<number>()
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps
    const x = ax + abx * t
    const y = ay + aby * t
    const z = az + abz * t
    const cx = Math.floor(x / cell)
    const cy = Math.floor(y / cell)
    const cz = Math.floor(z / cell)
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          const key = `${cx + dx},${cy + dy},${cz + dz}`
          if (visited.has(key)) continue
          visited.add(key)
          const bucket = buckets.get(key)
          if (!bucket) continue
          for (const candidate of bucket) {
            if (candidate === a || candidate === b || seen.has(candidate) || skip(candidate)) continue
            const px = coords[candidate * 3] - ax
            const py = coords[candidate * 3 + 1] - ay
            const pz = coords[candidate * 3 + 2] - az
            const at = (px * abx + py * aby + pz * abz) / lengthSq
            if (at <= 0 || at >= 1) continue
            const distanceSq = (px - abx * at) ** 2 + (py - aby * at) ** 2 + (pz - abz * at) ** 2
            if (distanceSq > toleranceSq) continue
            seen.add(candidate)
            cuts.push({ vertex: candidate, at })
          }
        }
      }
    }
  }
  cuts.sort((left, right) => left.at - right.at)
  return cuts
}

/** Split one triangle along the cuts on all of its edges, without slivers. */
function triangulateWithCuts(
  coords: Float32Array,
  tri: Tri,
  cuts: Map<number, Array<{ vertex: number; at: number }>>,
): Tri[] {
  let pieces: Tri[] = [tri]
  for (let edgeIndex = 0; edgeIndex < 3; edgeIndex += 1) {
    const list = cuts.get(edgeIndex)
    if (!list || !list.length) continue
    const u = tri[edgeIndex]
    const v = tri[(edgeIndex + 1) % 3]
    const index = pieces.findIndex((piece) => piece.includes(u) && piece.includes(v))
    if (index < 0) continue
    const piece = pieces[index]
    const w = piece.find((vertex) => vertex !== u && vertex !== v)
    if (w === undefined) continue
    const chain = [u, ...list.map((cut) => cut.vertex), v]
    const fan: Tri[] = []
    for (let step = 0; step < chain.length - 1; step += 1) {
      const first = chain[step]
      const second = chain[step + 1]
      if (first === second || first === w || second === w) continue
      if (areaOf(coords, first, second, w) > 1e-18) fan.push([first, second, w])
    }
    if (fan.length) pieces.splice(index, 1, ...fan)
  }
  return pieces
}

/** Merge groups of vertices according to a union-find remap and drop collapsed triangles. */
function compactWelded(
  coords: Float32Array,
  triangles: Tri[],
  find: (x: number) => number,
): { coords: Float32Array; triangles: Tri[] } | null {
  const count = coords.length / 3
  const sums = new Map<number, [number, number, number, number]>()
  for (let i = 0; i < count; i += 1) {
    const root = find(i)
    const entry = sums.get(root)
    if (entry) {
      entry[0] += coords[i * 3]; entry[1] += coords[i * 3 + 1]; entry[2] += coords[i * 3 + 2]; entry[3] += 1
    } else {
      sums.set(root, [coords[i * 3], coords[i * 3 + 1], coords[i * 3 + 2], 1])
    }
  }
  const rootId = new Int32Array(count).fill(-1)
  const nextCoords: number[] = []
  for (let i = 0; i < count; i += 1) {
    if (find(i) !== i) continue
    const entry = sums.get(i)!
    rootId[i] = nextCoords.length / 3
    nextCoords.push(entry[0] / entry[3], entry[1] / entry[3], entry[2] / entry[3])
  }
  const remap = new Int32Array(count)
  for (let i = 0; i < count; i += 1) remap[i] = rootId[find(i)]
  const compact = new Float32Array(nextCoords)
  const nextTris: Tri[] = []
  for (const tri of triangles) {
    const a = remap[tri[0]]; const b = remap[tri[1]]; const c = remap[tri[2]]
    if (a === b || b === c || a === c) continue
    if (areaOf(compact, a, b, c) < 1e-18) continue
    nextTris.push([a, b, c])
  }
  if (!nextTris.length) return null
  return { coords: compact, triangles: nextTris }
}

/** Collapse the short sliver edges around non-manifold seams. */
function collapseShortDefects(
  coords: Float32Array,
  triangles: Tri[],
  limit: number,
): { coords: Float32Array; triangles: Tri[] } | null {
  const count = coords.length / 3
  const uses = edgeUses(triangles, count)
  const { find, union } = createUnionFind(count)
  let merged = 0
  const mergeShortEdge = (a: number, b: number) => {
    if (distanceBetween(coords, a, b) > limit) return
    if (union(a, b)) merged += 1
  }
  for (const tri of triangles) {
    let touchesNonmanifold = false
    for (let edge = 0; edge < 3; edge += 1) {
      if ((uses.get(edgeKey(tri[edge], tri[(edge + 1) % 3], count)) ?? 0) > 2) {
        touchesNonmanifold = true
        break
      }
    }
    if (!touchesNonmanifold) continue
    // Collapse the short sliver edge of any triangle around a nonmanifold seam.
    for (let edge = 0; edge < 3; edge += 1) mergeShortEdge(tri[edge], tri[(edge + 1) % 3])
  }
  if (!merged) return null
  return compactWelded(coords, triangles, find)
}

/** Zip the two sides of a narrow boundary slit together by welding nearby boundary vertices. */
function zipBoundary(
  coords: Float32Array,
  triangles: Tri[],
  limit: number,
): { coords: Float32Array; triangles: Tri[] } | null {
  const count = coords.length / 3
  const uses = edgeUses(triangles, count)
  const boundary = new Set<number>()
  for (const tri of triangles) {
    for (let edge = 0; edge < 3; edge += 1) {
      const a = tri[edge]
      const b = tri[(edge + 1) % 3]
      if ((uses.get(edgeKey(a, b, count)) ?? 0) === 1) {
        boundary.add(a)
        boundary.add(b)
      }
    }
  }
  if (boundary.size < 2) return null
  const cell = Math.max(limit, 1e-9)
  const buckets = new Map<string, number[]>()
  for (const vertex of boundary) {
    const key = `${Math.floor(coords[vertex * 3] / cell)},${Math.floor(coords[vertex * 3 + 1] / cell)},${Math.floor(coords[vertex * 3 + 2] / cell)}`
    const bucket = buckets.get(key)
    if (bucket) bucket.push(vertex)
    else buckets.set(key, [vertex])
  }
  const { find, union } = createUnionFind(count)
  let merged = 0
  for (const vertex of boundary) {
    const cx = Math.floor(coords[vertex * 3] / cell)
    const cy = Math.floor(coords[vertex * 3 + 1] / cell)
    const cz = Math.floor(coords[vertex * 3 + 2] / cell)
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          const bucket = buckets.get(`${cx + dx},${cy + dy},${cz + dz}`)
          if (!bucket) continue
          for (const other of bucket) {
            if (other <= vertex) continue
            if (uses.has(edgeKey(vertex, other, count))) continue
            const ddx = coords[vertex * 3] - coords[other * 3]
            const ddy = coords[vertex * 3 + 1] - coords[other * 3 + 1]
            const ddz = coords[vertex * 3 + 2] - coords[other * 3 + 2]
            if (ddx * ddx + ddy * ddy + ddz * ddz > limit * limit) continue
            if (union(vertex, other)) merged += 1
          }
        }
      }
    }
  }
  if (!merged) return null
  return compactWelded(coords, triangles, find)
}

function windingSign(sorted: readonly number[], tri: Tri): number {
  const perm = [sorted.indexOf(tri[0]), sorted.indexOf(tri[1]), sorted.indexOf(tri[2])]
  const inversions = (perm[0] > perm[1] ? 1 : 0) + (perm[0] > perm[2] ? 1 : 0) + (perm[1] > perm[2] ? 1 : 0)
  return inversions % 2 === 0 ? 1 : -1
}

/** Cancel coincident duplicate faces: opposite-winding copies annihilate, same-winding leaves one. */
export function cancelDuplicateFaces(triangles: Tri[]): Tri[] {
  const viaKernel = withMeshKernel('duplicate-face cancel', (kernel) =>
    unflattenTriangles(kernel.cancelDuplicateFaces(flattenTriangles(triangles))))
  if (viaKernel) return viaKernel
  const groups = new Map<string, { triangles: Tri[]; net: number }>()
  for (const tri of triangles) {
    const [a, b, c] = tri
    if (a === b || b === c || a === c) continue
    const sorted = [a, b, c].sort((left, right) => left - right)
    const key = sorted.join(',')
    const sign = windingSign(sorted, tri)
    const group = groups.get(key)
    if (group) {
      group.triangles.push(tri)
      group.net += sign
    } else {
      groups.set(key, { triangles: [tri], net: sign })
    }
  }
  const kept: Tri[] = []
  for (const group of groups.values()) {
    if (group.triangles.length === 1) {
      kept.push(group.triangles[0])
      continue
    }
    if (group.net === 0) continue
    const wantedSign = group.net > 0 ? 1 : -1
    const pick = group.triangles.find((tri) =>
      windingSign([tri[0], tri[1], tri[2]].sort((left, right) => left - right), tri) === wantedSign)
    if (pick) kept.push(pick)
  }
  return kept
}

function flattenTriangles(triangles: Tri[]): Int32Array {
  const flat = new Int32Array(triangles.length * 3)
  for (let index = 0; index < triangles.length; index += 1) {
    const tri = triangles[index]
    flat[index * 3] = tri[0]
    flat[index * 3 + 1] = tri[1]
    flat[index * 3 + 2] = tri[2]
  }
  return flat
}

function unflattenTriangles(flat: Int32Array): Tri[] {
  const triangles: Tri[] = []
  for (let index = 0; index < flat.length; index += 3) triangles.push([flat[index], flat[index + 1], flat[index + 2]])
  return triangles
}

/** Split every boundary long edge at the vertices that sit on it. */
function splitTJunctions(coords: Float32Array, triangles: Tri[], weld: number): Tri[] {
  const viaKernel = withMeshKernel('T-junction split', (kernel) =>
    unflattenTriangles(kernel.splitTJunctions(coords, flattenTriangles(triangles), weld)))
  if (viaKernel) return viaKernel
  const count = coords.length / 3
  const grid = buildVertexGrid(coords, weld)
  let current = triangles
  for (let pass = 0; pass < 6; pass += 1) {
    const uses = edgeUses(current, count)
    const plans = new Map<number, Map<number, Array<{ vertex: number; at: number }>>>()
    let changed = false
    for (let ti = 0; ti < current.length; ti += 1) {
      const tri = current[ti]
      for (let edge = 0; edge < 3; edge += 1) {
        const a = tri[edge]
        const b = tri[(edge + 1) % 3]
        if (uses.get(edgeKey(a, b, count)) !== 1) continue
        const cuts = verticesOnSegment(coords, grid, weld, a, b, (vertex) => vertex === tri[0] || vertex === tri[1] || vertex === tri[2])
        if (!cuts.length) continue
        let plan = plans.get(ti)
        if (!plan) {
          plan = new Map()
          plans.set(ti, plan)
        }
        plan.set(edge, cuts)
        changed = true
      }
    }
    if (!changed) break
    const next: Tri[] = []
    for (let ti = 0; ti < current.length; ti += 1) {
      const tri = current[ti]
      const plan = plans.get(ti)
      if (!plan) {
        next.push(tri)
        continue
      }
      const pieces = triangulateWithCuts(coords, tri, plan)
      if (pieces.length) next.push(...pieces)
      else next.push(tri)
    }
    current = next
  }
  return current
}

/** Triangulate one closed boundary loop in 3D with the winding opposite the loop. */
function triangulateLoop(coords: Float32Array, loop: number[]): Tri[] {
  const n = loop.length
  if (n < 3) return []
  let nx = 0; let ny = 0; let nz = 0
  for (let i = 0; i < n; i += 1) {
    const a = loop[i] * 3
    const b = loop[(i + 1) % n] * 3
    nx += (coords[a + 1] - coords[b + 1]) * (coords[a + 2] + coords[b + 2])
    ny += (coords[a + 2] - coords[b + 2]) * (coords[a] + coords[b])
    nz += (coords[a] - coords[b]) * (coords[a + 1] + coords[b + 1])
  }
  if (Math.hypot(nx, ny, nz) < 1e-18) return []
  const ax = Math.abs(nx); const ay = Math.abs(ny); const az = Math.abs(nz)
  const project = (vertex: number): [number, number] => {
    const i = vertex * 3
    if (ax >= ay && ax >= az) return [coords[i + 1], coords[i + 2]]
    if (ay >= az) return [coords[i], coords[i + 2]]
    return [coords[i], coords[i + 1]]
  }
  const pts2 = loop.map(project)
  const area2 = (a: [number, number], b: [number, number], c: [number, number]) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  let signed = 0
  for (let i = 0; i < n; i += 1) signed += pts2[i][0] * pts2[(i + 1) % n][1] - pts2[(i + 1) % n][0] * pts2[i][1]
  const order = Array.from({ length: n }, (_, i) => i)
  if (signed < 0) order.reverse()
  const inside = (q: [number, number], a: [number, number], b: [number, number], c: [number, number]) => {
    const eps = 1e-12
    return area2(a, b, q) > eps && area2(b, c, q) > eps && area2(c, a, q) > eps
  }
  const out: Tri[] = []
  const emit = (ia: number, ib: number, ic: number) => {
    const a = loop[ia]; const b = loop[ib]; const c = loop[ic]
    if (a === b || b === c || a === c) return
    if (areaOf(coords, a, b, c) < 1e-18) return
    const pa = [coords[a * 3], coords[a * 3 + 1], coords[a * 3 + 2]]
    const pb = [coords[b * 3], coords[b * 3 + 1], coords[b * 3 + 2]]
    const pc = [coords[c * 3], coords[c * 3 + 1], coords[c * 3 + 2]]
    const ux = pb[0] - pa[0]; const uy = pb[1] - pa[1]; const uz = pb[2] - pa[2]
    const vx = pc[0] - pa[0]; const vy = pc[1] - pa[1]; const vz = pc[2] - pa[2]
    const tx = uy * vz - uz * vy; const ty = uz * vx - ux * vz; const tz = ux * vy - uy * vx
    if (tx * nx + ty * ny + tz * nz > 0) out.push([a, c, b])
    else out.push([a, b, c])
  }
  let remaining = order
  let guard = 0
  while (remaining.length > 3 && guard < n * n + 16) {
    guard += 1
    let clipped = false
    for (let i = 0; i < remaining.length; i += 1) {
      const ia = remaining[(i + remaining.length - 1) % remaining.length]
      const ib = remaining[i]
      const ic = remaining[(i + 1) % remaining.length]
      const a2 = pts2[ia]; const b2 = pts2[ib]; const c2 = pts2[ic]
      if (area2(a2, b2, c2) <= 1e-14) continue
      let blocked = false
      for (let j = 0; j < remaining.length; j += 1) {
        const ij = remaining[j]
        if (ij === ia || ij === ib || ij === ic) continue
        if (inside(pts2[ij], a2, b2, c2)) { blocked = true; break }
      }
      if (blocked) continue
      emit(ia, ib, ic)
      remaining = [...remaining.slice(0, i), ...remaining.slice(i + 1)]
      clipped = true
      break
    }
    if (!clipped) break
  }
  if (remaining.length === 3) emit(remaining[0], remaining[1], remaining[2])
  return out
}

/** Close small boundary loops left behind; the fill uses the opposite winding. */
export function fillSmallHoles(coords: Float32Array, triangles: Tri[]): number {
  const viaKernel = withMeshKernel('hole fill', (kernel) => {
    const result = kernel.fillSmallHoles(coords, flattenTriangles(triangles))
    const added = unflattenTriangles(result.slice(triangles.length * 3))
    if (added.length) triangles.push(...added)
    return added.length
  })
  if (viaKernel !== null) return viaKernel
  const count = coords.length / 3
  const uses = edgeUses(triangles, count)
  const outgoing = new Map<number, number[]>()
  for (const tri of triangles) {
    for (let edge = 0; edge < 3; edge += 1) {
      const a = tri[edge]
      const b = tri[(edge + 1) % 3]
      if (uses.get(edgeKey(a, b, count)) !== 1) continue
      const bucket = outgoing.get(a)
      if (bucket) bucket.push(b)
      else outgoing.set(a, [b])
    }
  }
  if (!outgoing.size) return 0
  const used = new Set<string>()
  const point = (vertex: number): [number, number, number] => [
    coords[vertex * 3], coords[vertex * 3 + 1], coords[vertex * 3 + 2],
  ]
  let filled = 0
  for (const [start, endpoints] of outgoing) {
    for (const second of endpoints) {
      if (used.has(`${start}>${second}`)) continue
      const loop = [start]
      let a = start
      let b = second
      let guard = 0
      const seen = new Set<number>([start])
      while (guard < 8192) {
        used.add(`${a}>${b}`)
        loop.push(b)
        if (b === start) break
        if (seen.has(b)) break
        seen.add(b)
        const options = (outgoing.get(b) ?? []).filter((next) => !used.has(`${b}>${next}`))
        if (!options.length) break
        let best = options[0]
        if (options.length > 1) {
          const p0 = point(a)
          const p1 = point(b)
          const direction = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]
          let bestDot = -Infinity
          for (const next of options) {
            const p2 = point(next)
            const step = [p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]]
            const dot = direction[0] * step[0] + direction[1] * step[1] + direction[2] * step[2]
            if (dot > bestDot) { bestDot = dot; best = next }
          }
        }
        a = b
        b = best
        guard += 1
      }
      if (loop[loop.length - 1] === start) loop.pop()
      if (loop.length < 3 || loop.length > 1024) continue
      const fill = triangulateLoop(coords, loop)
      if (fill.length) {
        triangles.push(...fill)
        filled += fill.length
      }
    }
  }
  return filled
}

/**
 * Close a slit made of two boundary edges that meet at one vertex and whose
 * other two vertices already share a manifold edge. CSG occasionally leaves
 * this V-shaped pair (for example where a lip re-enters a rounded lid); it is
 * not a closed hole loop, so fillSmallHoles cannot traverse it. Adding the one
 * missing triangle with the winding opposite to both boundary edges closes it
 * without touching neighbouring faces.
 */
export function closeTwoEdgeSlits(coords: Float32Array, triangles: Tri[]): number {
  const viaKernel = withMeshKernel('slit close', (kernel) => {
    const result = kernel.closeTwoEdgeSlits(coords, flattenTriangles(triangles))
    const added = unflattenTriangles(result.slice(triangles.length * 3))
    if (added.length) triangles.push(...added)
    return added.length
  })
  if (viaKernel !== null) return viaKernel
  const count = coords.length / 3
  const uses = edgeUses(triangles, count)
  const boundary: Array<{ a: number; b: number }> = []
  for (const tri of triangles) {
    for (let edge = 0; edge < 3; edge += 1) {
      const a = tri[edge]
      const b = tri[(edge + 1) % 3]
      if (uses.get(edgeKey(a, b, count)) === 1) boundary.push({ a, b })
    }
  }
  const byVertex = new Map<number, number[]>()
  boundary.forEach((edge, index) => {
    for (const vertex of [edge.a, edge.b]) {
      const list = byVertex.get(vertex)
      if (list) list.push(index)
      else byVertex.set(vertex, [index])
    }
  })
  const faceKeys = new Set(triangles.map((tri) => [...tri].sort((x, y) => x - y).join('_')))
  const added: Tri[] = []
  const used = new Set<number>()
  for (const [joint, near] of byVertex) {
    if (near.length < 2 || near.length > 8) continue
    for (let i = 0; i < near.length; i += 1) {
      for (let j = i + 1; j < near.length; j += 1) {
        if (used.has(near[i]) || used.has(near[j])) continue
        const first = boundary[near[i]]
        const second = boundary[near[j]]
        const a = first.a === joint ? first.b : first.a
        const c = second.a === joint ? second.b : second.a
        if (a === c || a === joint || c === joint) continue
        const thirdUses = uses.get(edgeKey(a, c, count)) ?? 0
        if (thirdUses < 2) continue
        const key = [a, joint, c].sort((x, y) => x - y).join('_')
        if (faceKeys.has(key)) continue
        // The new face must traverse both boundary edges in the opposite
        // direction to the existing triangle that owns each boundary edge.
        const candidates: Tri[] = [[joint, a, c], [joint, c, a]]
        const fill = candidates.find((tri) => {
          const directed = new Set([`${tri[0]}>${tri[1]}`, `${tri[1]}>${tri[2]}`, `${tri[2]}>${tri[0]}`])
          return directed.has(`${first.b}>${first.a}`) && directed.has(`${second.b}>${second.a}`) &&
            areaOf(coords, tri[0], tri[1], tri[2]) > 1e-10
        })
        if (!fill) continue
        added.push(fill)
        faceKeys.add(key)
        used.add(near[i]); used.add(near[j])
      }
    }
  }
  if (added.length) triangles.push(...added)
  return added.length
}

function geometryDiagonal(geometry: BufferGeometry): number {
  const position = geometry.getAttribute('position')
  if (!position || position.count === 0) return 0
  let minX = Infinity; let minY = Infinity; let minZ = Infinity
  let maxX = -Infinity; let maxY = -Infinity; let maxZ = -Infinity
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i); const y = position.getY(i); const z = position.getZ(i)
    minX = Math.min(minX, x); maxX = Math.max(maxX, x)
    minY = Math.min(minY, y); maxY = Math.max(maxY, y)
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z)
  }
  return Math.hypot(maxX - minX, maxY - minY, maxZ - minZ)
}

/** Build a non-indexed geometry from welded coordinates and triangles. */
function geometryFromTriangles(coords: ArrayLike<number>, triangles: Iterable<Tri | null>): BufferGeometry {
  const kept: Tri[] = []
  for (const tri of triangles) if (tri) kept.push(tri)
  const output = new Float32Array(kept.length * 9)
  let write = 0
  for (const tri of kept) {
    for (const vertex of tri) {
      output[write] = coords[vertex * 3]
      output[write + 1] = coords[vertex * 3 + 1]
      output[write + 2] = coords[vertex * 3 + 2]
      write += 3
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(output, 3))
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

/**
 * Give every connected shell one consistent winding, then point its closed
 * volume outward. A closed, consistently wound shell is what STL viewers need
 * for stable normals; a few triangles left flipped by hole filling or face
 * cancellation otherwise show up as black/inside-out patches in Flash Studio
 * and other slicers even when the edge count is watertight.
 */
function orientTrianglesConsistently(coords: ArrayLike<number>, triangles: Tri[]): Tri[] {
  const viaKernel = coords instanceof Float32Array
    ? withMeshKernel('orientation', (kernel) =>
      unflattenTriangles(kernel.orientTriangles(coords, flattenTriangles(triangles))))
    : null
  if (viaKernel) return viaKernel
  const count = coords.length / 3
  const oriented = triangles.map((tri) => [...tri] as Tri)
  const edges = new Map<number, Array<{ tri: number; forward: boolean }>>()
  for (let index = 0; index < oriented.length; index += 1) {
    const tri = oriented[index]
    for (let edge = 0; edge < 3; edge += 1) {
      const from = tri[edge]
      const to = tri[(edge + 1) % 3]
      const key = edgeKey(from, to, count)
      const list = edges.get(key)
      const use = { tri: index, forward: from < to }
      if (list) list.push(use)
      else edges.set(key, [use])
    }
  }
  const flip = new Uint8Array(oriented.length)
  const visited = new Uint8Array(oriented.length)
  for (let seed = 0; seed < oriented.length; seed += 1) {
    if (visited[seed]) continue
    visited[seed] = 1
    const queue = [seed]
    for (let head = 0; head < queue.length; head += 1) {
      const current = queue[head]
      const tri = oriented[current]
      for (let edge = 0; edge < 3; edge += 1) {
        const from = tri[edge]
        const to = tri[(edge + 1) % 3]
        const uses = edges.get(edgeKey(from, to, count))
        if (!uses || uses.length !== 2) continue
        const here = uses[0].tri === current ? uses[0] : uses[1]
        const other = uses[0].tri === current ? uses[1] : uses[0]
        if (visited[other.tri]) continue
        visited[other.tri] = 1
        flip[other.tri] = flip[current] ^ (here.forward === other.forward ? 1 : 0)
        queue.push(other.tri)
      }
    }
  }
  // Flip the whole mesh only when its total signed volume is inward. Do not
  // flip individual nested components: the wall of a cavity is a separate
  // closed shell whose correct winding is intentionally opposite to the outer
  // skin of the same hollow solid.
  let volume = 0
  for (let index = 0; index < oriented.length; index += 1) {
    const [a, b0, c0] = oriented[index]
    const b = flip[index] ? c0 : b0
    const c = flip[index] ? b0 : c0
    const ax = coords[a * 3], ay = coords[a * 3 + 1], az = coords[a * 3 + 2]
    const bx = coords[b * 3], by = coords[b * 3 + 1], bz = coords[b * 3 + 2]
    const cx = coords[c * 3], cy = coords[c * 3 + 1], cz = coords[c * 3 + 2]
    volume += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)
  }
  if (volume < 0) for (let index = 0; index < flip.length; index += 1) flip[index] ^= 1
  return oriented.map((tri, index) => flip[index] ? [tri[0], tri[2], tri[1]] : tri)
}

export function repairForExport(source: BufferGeometry, tolerance?: number, force = false): BufferGeometry {
  if (!force && isClean(source)) return source.clone()
  const size = geometryDiagonal(source)
  const weld = tolerance ?? Math.max(1e-6, size * 5e-6)
  const areaFloor = Math.max(1e-14, weld * weld * 0.001)
  const welded = weldByPosition(source, weld, areaFloor)
  if (!welded) return source.clone()
  let { coords, triangles } = welded
  if (triangles.length === 0) return source.clone()

  const shortLimit = Math.max(weld * 4, size * 0.04)
  for (let cycle = 0; cycle < 4; cycle += 1) {
    let uses = edgeUses(triangles, coords.length / 3)
    if (isManifold(uses)) break
    for (let round = 0; round < 8; round += 1) {
      const split = splitTJunctions(coords, triangles, weld)
      const didSplit = split !== triangles
      triangles = split
      uses = edgeUses(triangles, coords.length / 3)
      if (isManifold(uses)) break
      const collapsed = collapseShortDefects(coords, triangles, shortLimit)
      if (collapsed) {
        coords = collapsed.coords
        triangles = collapsed.triangles
        uses = edgeUses(triangles, coords.length / 3)
        if (isManifold(uses)) break
        continue
      }
      const zipped = zipBoundary(coords, triangles, Math.max(weld * 4, size * 0.002))
      if (zipped) {
        coords = zipped.coords
        triangles = zipped.triangles
        uses = edgeUses(triangles, coords.length / 3)
        if (isManifold(uses)) break
      } else if (!didSplit) {
        break
      }
    }
    uses = edgeUses(triangles, coords.length / 3)
    if (!isManifold(uses)) {
      if (closeTwoEdgeSlits(coords, triangles)) {
        uses = edgeUses(triangles, coords.length / 3)
      }
      for (let round = 0; round < 3; round += 1) {
        const added = fillSmallHoles(coords, triangles)
        if (!added) break
      }
    }
    const cancelled = cancelDuplicateFaces(triangles)
    if (cancelled.length === triangles.length) break
    // Cancelling a coincident face pair must not reopen the shell. In rare
    // tangent unions the cancelled pair shares edges with two different
    // neighbours, which leaves a two-edge gap that cannot be filled as a loop.
    // Keep the closed mesh in that case instead of trading manifold for holes.
    const openBefore = countOpenEdges(triangles, coords.length / 3)
    const openAfter = countOpenEdges(cancelled, coords.length / 3)
    if (openAfter > openBefore) break
    triangles = cancelled
  }

  return geometryFromTriangles(coords, orientTrianglesConsistently(coords, triangles))
}

function countOpenEdges(triangles: Tri[], vertexCount: number): number {
  let open = 0
  for (const uses of edgeUses(triangles, vertexCount).values()) if (uses === 1) open += 1
  return open
}

/**
 * Strip zero-area sliver triangles from a mesh already in print millimetres.
 *
 * Boolean cuts and T-junction splits leave needles whose middle vertex sits on
 * (or nanometres from) the opposite edge. They are watertight but strict
 * slicers treat them as zero-area facets. A sliver is collapsed along its
 * short leg when the link condition keeps the surface closed, or flipped
 * across its long edge into its neighbour, which keeps every boundary edge.
 */
export function removePrintSlivers(geometry: BufferGeometry, referenceSize?: number): BufferGeometry {
  const position = geometry.getAttribute('position')
  if (!position || position.count < 3) return geometry
  const diagonal = referenceSize ?? (geometryDiagonal(geometry) || 1)
  // A triangle whose altitude is under 10 nanometres is a zero-area facet in
  // float32 millimetres; its vertices are collinear at print precision.
  const heightLimit = 1e-5
  const collapseLimit = Math.min(Math.max(diagonal * 0.002, 1e-4), 0.25)
  const index = geometry.getIndex()
  const slots = index ? index.count : position.count
  const vertexIds = new Map<string, number>()
  const coordList: number[] = []
  const vertexKey = (x: number, y: number, z: number) => `${x === 0 ? 0 : x},${y === 0 ? 0 : y},${z === 0 ? 0 : z}`
  const vertexId = (x: number, y: number, z: number): number => {
    const key = vertexKey(x, y, z)
    let id = vertexIds.get(key)
    if (id === undefined) {
      id = coordList.length / 3
      vertexIds.set(key, id)
      coordList.push(x, y, z)
    }
    return id
  }
  const rawTriangles: Tri[] = []
  for (let slot = 0; slot + 2 < slots; slot += 3) {
    const ia = index ? index.getX(slot) : slot
    const ib = index ? index.getX(slot + 1) : slot + 1
    const ic = index ? index.getX(slot + 2) : slot + 2
    const a = vertexId(position.getX(ia), position.getY(ia), position.getZ(ia))
    const b = vertexId(position.getX(ib), position.getY(ib), position.getZ(ib))
    const c = vertexId(position.getX(ic), position.getY(ic), position.getZ(ic))
    if (a === b || b === c || a === c) continue
    rawTriangles.push([a, b, c])
  }
  const coords = new Float64Array(coordList)
  const count = coords.length / 3
  const heightOf = (tri: Tri): number => {
    const longest = Math.max(distanceBetween(coords, tri[0], tri[1]), distanceBetween(coords, tri[1], tri[2]), distanceBetween(coords, tri[2], tri[0]))
    return longest > 0 ? 2 * areaOf(coords, tri[0], tri[1], tri[2]) / longest : 0
  }
  /** Rotate the triangle so its longest edge is p1 -> p0 and m is the middle vertex. */
  const longEdgeForm = (tri: Tri): Tri => {
    const lengths = [distanceBetween(coords, tri[0], tri[1]), distanceBetween(coords, tri[1], tri[2]), distanceBetween(coords, tri[2], tri[0])]
    let edge = 0
    if (lengths[1] > lengths[edge]) edge = 1
    if (lengths[2] > lengths[edge]) edge = 2
    return [tri[(edge + 1) % 3], tri[(edge + 2) % 3], tri[edge]]
  }
  const key = (a: number, b: number): number => (a < b ? a * count + b : b * count + a)
  const tris: Array<Tri | null> = rawTriangles.slice()
  const edgeMap = new Map<number, Set<number>>()
  const vertexTris: Array<Set<number>> = Array.from({ length: count }, () => new Set<number>())
  const addTri = (id: number) => {
    const tri = tris[id]
    if (!tri) return
    for (let edge = 0; edge < 3; edge += 1) {
      const a = tri[edge]
      const b = tri[(edge + 1) % 3]
      const edgeId = key(a, b)
      let users = edgeMap.get(edgeId)
      if (!users) {
        users = new Set<number>()
        edgeMap.set(edgeId, users)
      }
      users.add(id)
      vertexTris[a].add(id)
    }
  }
  const removeTri = (id: number) => {
    const tri = tris[id]
    if (!tri) return
    for (let edge = 0; edge < 3; edge += 1) {
      const a = tri[edge]
      const b = tri[(edge + 1) % 3]
      const edgeId = key(a, b)
      const users = edgeMap.get(edgeId)
      if (users) {
        users.delete(id)
        if (!users.size) edgeMap.delete(edgeId)
      }
      vertexTris[a].delete(id)
    }
    tris[id] = null
  }
  for (let id = 0; id < tris.length; id += 1) addTri(id)

  /** Merge v into u, only when the link condition keeps the surface closed. */
  const collapseEdge = (u: number, v: number): boolean => {
    const shared = edgeMap.get(key(u, v))
    if (!shared || shared.size !== 2) return false
    const sharedIds = [...shared]
    const opposite = new Set<number>()
    for (const id of sharedIds) {
      const tri = tris[id]
      if (!tri) return false
      const other = tri.find((vertex) => vertex !== u && vertex !== v)
      if (other !== undefined) opposite.add(other)
    }
    if (opposite.size !== 2) return false
    const neighbours = new Set<number>()
    for (const id of vertexTris[u]) {
      const tri = tris[id]
      if (tri) for (const vertex of tri) if (vertex !== u) neighbours.add(vertex)
    }
    for (const id of vertexTris[v]) {
      const tri = tris[id]
      if (!tri) continue
      for (const vertex of tri) {
        if (vertex === u || vertex === v) continue
        if (neighbours.has(vertex) && !opposite.has(vertex)) return false
      }
    }
    const affected = new Set<number>([...vertexTris[v], ...sharedIds])
    const copies: Array<[number, Tri]> = []
    for (const id of affected) {
      const tri = tris[id]
      if (tri) copies.push([id, tri.slice() as Tri])
    }
    const sharedSet = new Set(sharedIds)
    for (const [id, tri] of copies) {
      if (sharedSet.has(id)) continue
      const next = tri.map((vertex) => (vertex === v ? u : vertex)) as Tri
      if (next[0] === next[1] || next[1] === next[2] || next[0] === next[2]) return false
      if (!(areaOf(coords, next[0], next[1], next[2]) > 0)) return false
    }
    for (const id of affected) removeTri(id)
    for (const [id, tri] of copies) {
      const next = tri.map((vertex) => (vertex === v ? u : vertex)) as Tri
      if (next[0] === next[1] || next[1] === next[2] || next[0] === next[2]) continue
      if (!(areaOf(coords, next[0], next[1], next[2]) > 0)) continue
      tris[id] = next
      addTri(id)
    }
    return true
  }

  /** Flip a sliver's long edge into the neighbour triangle, splitting it at the middle vertex. */
  const flipLongEdge = (id: number): boolean => {
    const tri = tris[id]
    if (!tri) return false
    const [p0, m, p1] = longEdgeForm(tri)
    const users = edgeMap.get(key(p0, p1))
    if (!users || users.size !== 2) return false
    let otherId = -1
    for (const user of users) if (user !== id) otherId = user
    if (otherId < 0) return false
    const neighbour = tris[otherId]
    if (!neighbour) return false
    const d = neighbour.find((vertex) => vertex !== p0 && vertex !== p1)
    if (d === undefined || d === m) return false
    const diagonal = edgeMap.get(key(m, d))
    if (diagonal && [...diagonal].some((user) => user !== id && user !== otherId)) return false
    const first: Tri = [p0, m, d]
    const second: Tri = [m, p1, d]
    if (heightOf(first) <= heightLimit || heightOf(second) <= heightLimit) return false
    removeTri(id)
    removeTri(otherId)
    tris[id] = first
    addTri(id)
    tris[otherId] = second
    addTri(otherId)
    return true
  }

  let changed = 0
  for (let pass = 0; pass < 40; pass += 1) {
    let round = false
    for (let id = 0; id < tris.length; id += 1) {
      const tri = tris[id]
      if (!tri) continue
      if (heightOf(tri) > heightLimit) continue
      const [p0, m, p1] = longEdgeForm(tri)
      const leg0 = distanceBetween(coords, p0, m)
      const leg1 = distanceBetween(coords, m, p1)
      const legs: Array<[number, number]> = leg0 <= leg1 ? [[leg0, p0], [leg1, p1]] : [[leg1, p1], [leg0, p0]]
      let collapsed = false
      for (const [length, keep] of legs) {
        if (length > collapseLimit) break
        if (collapseEdge(keep, m)) {
          changed += 1
          round = true
          collapsed = true
          break
        }
      }
      if (collapsed) continue
      if (flipLongEdge(id)) {
        changed += 1
        round = true
      }
    }
    if (!round) break
  }
  if (!changed) return geometry

  const cleaned = geometryFromTriangles(coords, tris)
  geometry.dispose()
  return cleaned
}

/** Diagnostic used by the unit tests: triangle/degenerate/boundary counts. */
export function repairStats(geometry: BufferGeometry, tolerance = 1e-4): RepairReport {
  const indexed = geometry.index !== null
  const source = indexed ? geometry.toNonIndexed() : geometry
  try {
    const position = source.getAttribute('position')
    if (!position || position.count < 3) return { triangles: 0, degenerate: 0, boundary: 0, filled: 0 }
    const cell = tolerance > 0 ? tolerance : 1e-4
    const key = (index: number) => `${Math.round(position.getX(index) / cell)}:${Math.round(position.getY(index) / cell)}:${Math.round(position.getZ(index) / cell)}`
    const edges = new Map<string, number>()
    let degenerate = 0
    for (let triangle = 0; triangle + 2 < position.count; triangle += 3) {
      const keys = [key(triangle), key(triangle + 1), key(triangle + 2)]
      if (keys[0] === keys[1] || keys[1] === keys[2] || keys[0] === keys[2]) { degenerate += 1; continue }
      for (let edge = 0; edge < 3; edge += 1) {
        const a = keys[edge]
        const b = keys[(edge + 1) % 3]
        const id = a < b ? `${a}|${b}` : `${b}|${a}`
        edges.set(id, (edges.get(id) ?? 0) + 1)
      }
    }
    return {
      triangles: Math.floor(position.count / 3),
      degenerate,
      boundary: [...edges.values()].filter((uses) => uses === 1).length,
      filled: 0,
    }
  } finally {
    if (indexed) source.dispose()
  }
}
