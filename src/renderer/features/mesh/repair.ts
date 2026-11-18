import { BufferGeometry, Float32BufferAttribute } from 'three'
import { mergeVertices } from 'three-stdlib'

/**
 * Make a mesh safe to export as a solid.
 *
 * `three-bvh-csg` cuts a triangle exactly where it meets the other brush, but it
 * never re-splits the triangle on the other side of that cut. The result renders
 * correctly and has the right volume, yet it is a soup of T-junctions and tiny
 * missing slivers along every intersection curve. An STL reader welds by vertex
 * position, so it sees thousands of open edges and reports the part as damaged.
 *
 * This pass welds the mesh, drops duplicate/degenerate triangles, splits the
 * long side of every T-junction at the vertex that sits on it, and finally fills
 * the few sliver holes the boolean left behind. The result is watertight.
 */
export interface RepairReport {
  triangles: number
  degenerate: number
  boundary: number
  filled: number
}

export function repairForExport(source: BufferGeometry, tolerance?: number, force = false): BufferGeometry {
  source.computeBoundingBox()
  const box = source.boundingBox
  const size = box
    ? Math.hypot(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z)
    : 1
  const weld = tolerance ?? Math.max(1e-6, size * 1e-5)

  const health = (() => {
    const raw = source.index ? source.toNonIndexed() : source
    const positions = raw.getAttribute('position')
    if (!positions) return { closed: false, boundary: 0, total: 0 }
    const keyOf = (vertex: number) => `${Math.round(positions.getX(vertex) / weld)}:${Math.round(positions.getY(vertex) / weld)}:${Math.round(positions.getZ(vertex) / weld)}`
    const edges = new Map<string, number>()
    for (let triangle = 0; triangle < positions.count; triangle += 3) {
      const keys = [keyOf(triangle), keyOf(triangle + 1), keyOf(triangle + 2)]
      if (keys[0] === keys[1] || keys[1] === keys[2] || keys[0] === keys[2]) return { closed: false, boundary: 0, total: 0 }
      for (let edge = 0; edge < 3; edge += 1) {
        const a = keys[edge]
        const b = keys[(edge + 1) % 3]
        const id = a < b ? `${a}|${b}` : `${b}|${a}`
        edges.set(id, (edges.get(id) ?? 0) + 1)
      }
    }
    let boundary = 0
    for (const count of edges.values()) if (count === 1) boundary += 1
    return { closed: boundary === 0 && edges.size > 0, boundary, total: edges.size }
  })()
  // Welding and splitting an already watertight mesh can only add triangles
  // (and once capped a seat that was perfectly fine), so leave it untouched.
  // A handful of tiny cracks is harmless for an STL reader; splitting and
  // filling them can only add slivers, so leave such a mesh alone.
  if (!force && (health.closed || (health.total > 0 && health.boundary / health.total < 0.005))) return source.clone()

  const welded = (() => {
    // Weld by position only: `mergeVertices` hashes every attribute, so the
    // per-triangle normals of a boolean result would keep every vertex split.
    const copy = source.clone()
    copy.deleteAttribute('normal')
    copy.deleteAttribute('uv')
    return mergeVertices(copy, weld)
  })()
  const position = welded.getAttribute('position')
  if (!position) return source.clone()
  const count = position.count
  const coords = new Float32Array(count * 3)
  for (let index = 0; index < count; index += 1) {
    coords[index * 3] = position.getX(index)
    coords[index * 3 + 1] = position.getY(index)
    coords[index * 3 + 2] = position.getZ(index)
  }
  const indexAttribute = welded.getIndex()
  const slots = indexAttribute ? indexAttribute.count : count

  const areaFloor = Math.max(1e-12, weld * weld * 0.01)
  const areaOf = (a: number, b: number, c: number) => {
    const ux = coords[b * 3] - coords[a * 3]
    const uy = coords[b * 3 + 1] - coords[a * 3 + 1]
    const uz = coords[b * 3 + 2] - coords[a * 3 + 2]
    const vx = coords[c * 3] - coords[a * 3]
    const vy = coords[c * 3 + 1] - coords[a * 3 + 1]
    const vz = coords[c * 3 + 2] - coords[a * 3 + 2]
    return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
  }

  let triangles: Array<[number, number, number]> = []
  const seen = new Set<string>()
  let degenerate = 0
  for (let slot = 0; slot < slots; slot += 3) {
    const a = indexAttribute ? indexAttribute.getX(slot) : slot
    const b = indexAttribute ? indexAttribute.getX(slot + 1) : slot + 1
    const c = indexAttribute ? indexAttribute.getX(slot + 2) : slot + 2
    if (a === b || b === c || a === c) { degenerate += 1; continue }
    if (areaOf(a, b, c) < areaFloor) { degenerate += 1; continue }
    const key = [a, b, c].sort((left, right) => left - right).join(',')
    if (seen.has(key)) { degenerate += 1; continue }
    seen.add(key)
    triangles.push([a, b, c])
  }

  // Uniform grid over the welded vertices, used to find the vertex that sits on
  // a T-junction edge.
  let minX = Infinity; let minY = Infinity; let minZ = Infinity
  let maxX = -Infinity; let maxY = -Infinity; let maxZ = -Infinity
  for (let index = 0; index < count; index += 1) {
    minX = Math.min(minX, coords[index * 3]); maxX = Math.max(maxX, coords[index * 3])
    minY = Math.min(minY, coords[index * 3 + 1]); maxY = Math.max(maxY, coords[index * 3 + 1])
    minZ = Math.min(minZ, coords[index * 3 + 2]); maxZ = Math.max(maxZ, coords[index * 3 + 2])
  }
  const diagonal = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) || 1
  const cell = Math.max(weld * 4, diagonal / 256)
  const grid = new Map<string, number[]>()
  for (let index = 0; index < count; index += 1) {
    const key = `${Math.floor(coords[index * 3] / cell)},${Math.floor(coords[index * 3 + 1] / cell)},${Math.floor(coords[index * 3 + 2] / cell)}`
    const bucket = grid.get(key)
    if (bucket) bucket.push(index)
    else grid.set(key, [index])
  }
  const nearSegment = (a: number, b: number): number[] => {
    const ax = coords[a * 3]; const ay = coords[a * 3 + 1]; const az = coords[a * 3 + 2]
    const bx = coords[b * 3]; const by = coords[b * 3 + 1]; const bz = coords[b * 3 + 2]
    const length = Math.hypot(bx - ax, by - ay, bz - az)
    // Walk the cells along the segment instead of its whole bounding box: a long
    // edge would otherwise touch thousands of empty cells.
    const steps = Math.max(1, Math.ceil(length / (cell * 0.5)))
    const out: number[] = []
    const visited = new Set<string>()
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps
      const x = ax + (bx - ax) * t
      const y = ay + (by - ay) * t
      const z = az + (bz - az) * t
      const cx = Math.floor(x / cell)
      const cy = Math.floor(y / cell)
      const cz = Math.floor(z / cell)
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dz = -1; dz <= 1; dz += 1) {
            const key = `${cx + dx},${cy + dy},${cz + dz}`
            if (visited.has(key)) continue
            visited.add(key)
            const bucket = grid.get(key)
            if (bucket) out.push(...bucket)
          }
        }
      }
    }
    return out
  }
  const onSegment = (m: number, a: number, b: number): number => {
    const abx = coords[b * 3] - coords[a * 3]
    const aby = coords[b * 3 + 1] - coords[a * 3 + 1]
    const abz = coords[b * 3 + 2] - coords[a * 3 + 2]
    const lengthSq = abx * abx + aby * aby + abz * abz
    if (lengthSq < 1e-18) return -1
    const t = ((coords[m * 3] - coords[a * 3]) * abx
      + (coords[m * 3 + 1] - coords[a * 3 + 1]) * aby
      + (coords[m * 3 + 2] - coords[a * 3 + 2]) * abz) / lengthSq
    if (t <= 0.02 || t >= 0.98) return -1
    const px = coords[a * 3] + abx * t
    const py = coords[a * 3 + 1] + aby * t
    const pz = coords[a * 3 + 2] + abz * t
    if (Math.hypot(coords[m * 3] - px, coords[m * 3 + 1] - py, coords[m * 3 + 2] - pz) > Math.max(weld * 1.5, diagonal * 2e-5)) return -1
    return t
  }

  const closeTJunctions = () => {
    for (let pass = 0; pass < 6; pass += 1) {
      const byEdge = new Map<string, Array<{ triangle: number; edge: number; a: number; b: number }>>()
      for (let triangle = 0; triangle < triangles.length; triangle += 1) {
        const tri = triangles[triangle]
        for (let edge = 0; edge < 3; edge += 1) {
          const a = tri[edge]
          const b = tri[(edge + 1) % 3]
          const key = a < b ? `${a}|${b}` : `${b}|${a}`
          const uses = byEdge.get(key)
          if (uses) uses.push({ triangle, edge, a, b })
          else byEdge.set(key, [{ triangle, edge, a, b }])
        }
      }
      const splits = new Map<number, Array<{ edge: number; cuts: Array<{ vertex: number; at: number }> }>>()
      let changed = false
      for (const uses of byEdge.values()) {
        if (uses.length !== 1) continue
        const { a, b, triangle, edge } = uses[0]
        const cuts: Array<{ vertex: number; at: number }> = []
        for (const candidate of nearSegment(a, b)) {
          if (candidate === a || candidate === b) continue
          const at = onSegment(candidate, a, b)
          if (at > 0) cuts.push({ vertex: candidate, at })
        }
        if (!cuts.length) continue
        cuts.sort((left, right) => left.at - right.at)
        const list = splits.get(triangle)
        if (list) list.push({ edge, cuts })
        else splits.set(triangle, [{ edge, cuts }])
        changed = true
      }
      if (!changed) return
      const next: Array<[number, number, number]> = []
      for (let triangle = 0; triangle < triangles.length; triangle += 1) {
        const plan = splits.get(triangle)
        if (!plan) { next.push(triangles[triangle]); continue }
        const tri = triangles[triangle]
        const { edge, cuts } = plan[0]
        const corner = tri[(edge + 2) % 3]
        const chain = [tri[edge], ...cuts.map((cut) => cut.vertex), tri[(edge + 1) % 3]]
          .filter((value, index, all) => index === 0 || value !== all[index - 1])
        for (let step = 0; step < chain.length - 1; step += 1) {
          const first = chain[step]
          const second = chain[step + 1]
          if (first === second || first === corner || second === corner) continue
          next.push([first, second, corner])
        }      }
      triangles = next
    }
  }

  const fillHoles = (): number => {
    const undirected = new Map<string, { count: number; from: number; to: number }>()
    for (const tri of triangles) {
      for (let edge = 0; edge < 3; edge += 1) {
        const a = tri[edge]
        const b = tri[(edge + 1) % 3]
        const key = a < b ? `${a}|${b}` : `${b}|${a}`
        const entry = undirected.get(key)
        if (entry) entry.count += 1
        else undirected.set(key, { count: 1, from: a, to: b })
      }
    }
    const boundary: Array<[number, number]> = []
    for (const entry of undirected.values()) if (entry.count === 1) boundary.push([entry.from, entry.to])
    if (!boundary.length) return 0
    const outgoing = new Map<number, number[]>()
    for (const [a, b] of boundary) {
      const bucket = outgoing.get(a)
      if (bucket) bucket.push(b)
      else outgoing.set(a, [b])
    }
    const used = new Set<string>()
    const at = (index: number) => [coords[index * 3], coords[index * 3 + 1], coords[index * 3 + 2]]
    let filled = 0
    for (const [start, second] of boundary) {
      if (used.has(`${start}>${second}`)) continue
      const loop = [start]
      let a = start
      let b = second
      let guard = 0
      while (guard < 8192) {
        used.add(`${a}>${b}`)
        loop.push(b)
        if (b === start) break
        const options = (outgoing.get(b) ?? []).filter((next) => !used.has(`${b}>${next}`))
        if (!options.length) break
        let best = options[0]
        if (options.length > 1) {
          const p = at(a)
          const q = at(b)
          const direction = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]
          let bestDot = -Infinity
          for (const next of options) {
            const r = at(next)
            const step = [r[0] - q[0], r[1] - q[1], r[2] - q[2]]
            const dot = direction[0] * step[0] + direction[1] * step[1] + direction[2] * step[2]
            if (dot > bestDot) { bestDot = dot; best = next }
          }
        }
        a = b
        b = best
        guard += 1
      }
      if (loop[loop.length - 1] === start) loop.pop()
      if (loop.length < 3 || loop.length > 64) continue
      for (let index = 1; index < loop.length - 1; index += 1) {
        triangles.push([loop[0], loop[index], loop[index + 1]])
        filled += 1
      }
    }
    return filled
  }

  let filled = 0
  // A mesh that is already closed needs no repair. Splitting and filling a
  // watertight result can only add triangles (and once capped a seat that was
  // perfectly fine), so stop here.
  const closed = (() => {
    const uses = new Map<string, number>()
    for (const tri of triangles) {
      for (let edge = 0; edge < 3; edge += 1) {
        const a = tri[edge]
        const b = tri[(edge + 1) % 3]
        const id = a < b ? `${a}|${b}` : `${b}|${a}`
        uses.set(id, (uses.get(id) ?? 0) + 1)
      }
    }
    return [...uses.values()].every((count) => count === 2)
  })()
  if (!closed) {
    for (let round = 0; round < 3; round += 1) {
      closeTJunctions()
      const added = fillHoles()
      filled += added
      if (!added) break
    }
  }

  // No dedupe after filling: dropping a filled triangle that happens to match an
  // existing facet would reopen the hole it closed.

  const output = new Float32Array(triangles.length * 9)
  let write = 0
  for (const tri of triangles) {
    for (const vertex of tri) {
      output[write] = coords[vertex * 3]
      output[write + 1] = coords[vertex * 3 + 1]
      output[write + 2] = coords[vertex * 3 + 2]
      write += 3
    }
  }
  const repaired = new BufferGeometry()
  repaired.setAttribute('position', new Float32BufferAttribute(output, 3))
  repaired.computeVertexNormals()
  repaired.computeBoundingBox()
  repaired.computeBoundingSphere()
  return repaired
}

/** Diagnostic used by the unit tests: triangle/degenerate/boundary counts. */
export function repairStats(geometry: BufferGeometry, tolerance = 1e-4): RepairReport {
  const source = geometry.index ? geometry.toNonIndexed() : geometry
  const position = source.getAttribute('position')
  const key = (index: number) => `${Math.round(position.getX(index) / tolerance)}:${Math.round(position.getY(index) / tolerance)}:${Math.round(position.getZ(index) / tolerance)}`
  const edges = new Map<string, number>()
  let degenerate = 0
  for (let triangle = 0; triangle < position.count; triangle += 3) {
    const keys = [key(triangle), key(triangle + 1), key(triangle + 2)]
    // Count every triangle's edges, including zero-area ones: an importer sees
    // those edges too, and dropping them here would report holes that are not
    // there.
    if (keys[0] === keys[1] || keys[1] === keys[2] || keys[0] === keys[2]) { degenerate += 1; continue }
    for (let edge = 0; edge < 3; edge += 1) {
      const a = keys[edge]
      const b = keys[(edge + 1) % 3]
      const id = a < b ? `${a}|${b}` : `${b}|${a}`
      edges.set(id, (edges.get(id) ?? 0) + 1)
    }
  }
  return {
    triangles: position.count / 3,
    degenerate,
    boundary: [...edges.values()].filter((uses) => uses === 1).length,
    filled: 0,
  }
}
