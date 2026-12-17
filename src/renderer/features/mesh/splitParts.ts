import { BufferGeometry, Float32BufferAttribute } from 'three'

/**
 * Split one triangle soup into its separate, shell-connected parts.
 *
 * An STL often holds a whole set: a forest of trees, a plate with its screws,
 * every body of an assembly. The importer turns that into one mesh, so the
 * parts cannot be moved or changed one by one. A part here is a group of
 * triangles that share welded vertices: two bodies count as separate when they
 * do not touch. Vertices are welded on a fine grid, because an STL repeats a
 * position once per triangle and a plain index comparison would call every
 * triangle its own part.
 *
 * Geometry stays in its own local space; the caller keeps the mesh transform,
 * so every part lands exactly where it was in the scene.
 */
export function splitGeometryIntoParts(geometry: BufferGeometry): BufferGeometry[] {
  const position = geometry.getAttribute('position')
  if (!position || position.count === 0) return []
  const index = geometry.getIndex()
  const corners = index ? index.count : position.count
  if (corners < 3) return []

  const vertexAt = (corner: number) => (index ? index.getX(corner) : corner)
  const parent: number[] = []
  const find = (start: number): number => {
    let root = start
    while (parent[root] !== root) root = parent[root]
    // Path compression keeps a long chain of shared vertices cheap.
    let walk = start
    while (parent[walk] !== walk) {
      const next = parent[walk]
      parent[walk] = root
      walk = next
    }
    return root
  }
  const union = (a: number, b: number): void => {
    const rootA = find(a)
    const rootB = find(b)
    if (rootA !== rootB) parent[rootB] = rootA
  }

  // Weld by position: a shape that repeats a vertex per triangle must still
  // form one shell.
  const welded = new Map<string, number>()
  const vertexPart: number[] = new Array(corners)
  for (let corner = 0; corner < corners; corner += 1) {
    const vertex = vertexAt(corner)
    const x = position.getX(vertex)
    const y = position.getY(vertex)
    const z = position.getZ(vertex)
    const key = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`
    let id = welded.get(key)
    if (id === undefined) {
      id = parent.length
      parent.push(id)
      welded.set(key, id)
    }
    vertexPart[corner] = id
  }

  for (let corner = 0; corner + 2 < corners; corner += 3) {
    union(vertexPart[corner], vertexPart[corner + 1])
    union(vertexPart[corner], vertexPart[corner + 2])
  }

  // Collect the triangles of every shell in one pass.
  const trianglesByPart = new Map<number, number[]>()
  for (let corner = 0; corner + 2 < corners; corner += 3) {
    const root = find(vertexPart[corner])
    const list = trianglesByPart.get(root)
    if (list) list.push(corner)
    else trianglesByPart.set(root, [corner])
  }

  // Big parts first: the largest shell is the one the user sees and wants to
  // pick, so it becomes the first mesh and the current selection.
  const groups = [...trianglesByPart.values()].sort((a, b) => b.length - a.length)
  const normal = geometry.getAttribute('normal')
  return groups.map((starts) => {
    const part = new BufferGeometry()
    const positions = new Float32Array(starts.length * 9)
    const normals = normal ? new Float32Array(starts.length * 9) : null
    let at = 0
    for (const start of starts) {
      for (let step = 0; step < 3; step += 1) {
        const vertex = vertexAt(start + step)
        positions[at] = position.getX(vertex)
        positions[at + 1] = position.getY(vertex)
        positions[at + 2] = position.getZ(vertex)
        if (normals && normal) {
          normals[at] = normal.getX(vertex)
          normals[at + 1] = normal.getY(vertex)
          normals[at + 2] = normal.getZ(vertex)
        }
        at += 3
      }
    }
    part.setAttribute('position', new Float32BufferAttribute(positions, 3))
    if (normals) part.setAttribute('normal', new Float32BufferAttribute(normals, 3))
    else part.computeVertexNormals()
    part.computeBoundingBox()
    part.computeBoundingSphere()
    return part
  })
}
