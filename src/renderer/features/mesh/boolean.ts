import { Box3, BoxGeometry, BufferGeometry, Euler, Float32BufferAttribute, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three'
import { ADDITION, Brush, Evaluator, INTERSECTION, SUBTRACTION } from 'three-bvh-csg'
import type { ImportedMesh } from '../../store/useToolStore'

export type BooleanMode = 'union' | 'cut' | 'intersect'

/** Bake a mesh's position/rotation/scale into one geometry in scene units. */
export function bakeGeometry(mesh: ImportedMesh): BufferGeometry {
  const geometry = mesh.geometry.clone()
  const matrix = new Matrix4().compose(
    new Vector3(...mesh.position),
    new Quaternion().setFromEuler(new Euler(
      (mesh.rotation[0] * Math.PI) / 180,
      (mesh.rotation[1] * Math.PI) / 180,
      (mesh.rotation[2] * Math.PI) / 180,
    )),
    new Vector3(...mesh.scale),
  )
  geometry.applyMatrix4(matrix)
  return geometry
}

/** Bake a mesh into a brush, with the attribute set the evaluator expects. */
function toBrush(mesh: ImportedMesh): Brush {
  const geometry = bakeGeometry(mesh)
  // The evaluator copies the attribute layout of the first brush onto the rest
  // and throws when one of them lacks it. Library parts (hinges, gears) and
  // merged soups carry position and normal only, so they get a flat uv set here
  // instead of failing the whole Combine.
  const count = geometry.getAttribute('position')?.count ?? 0
  if (!geometry.getAttribute('uv')) geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array(count * 2), 2))
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
  const brush = new Brush(geometry, new MeshStandardMaterial())
  brush.updateMatrixWorld(true)
  return brush
}

/**
 * Weld and smooth a boolean result.
 *
 * The evaluator splits every triangle it touches, so a plain box plus one hinge
 * arrives with ~160k vertices where only a fraction are unique. Welding alone
 * still leaves the joint as a visible crease: the two bodies meet on a seam of
 * duplicate vertices whose normals never agree, which reads as "raw boolean".
 *
 * Faces are therefore averaged per position, but only where the surface really
 * continues: a corner keeps its own normal and stays crisp (the classic crease
 * angle), while a coplanar joint between the two bodies gets one shared normal
 * and the line disappears. Vertices merge on position plus final normal, so the
 * result stays indexed and compact.
 */
function weldGeometry(source: BufferGeometry, creaseDegrees = 35): BufferGeometry {
  const position = source.getAttribute('position')
  const index = source.getIndex()
  const count = index ? index.count : position.count
  const corner = (at: number) => (index ? index.getX(at) : at)
  const point = (at: number) => new Vector3(position.getX(at), position.getY(at), position.getZ(at))
  const keyOf = (point: Vector3) => `${point.x.toFixed(5)},${point.y.toFixed(5)},${point.z.toFixed(5)}`

  // Area-weighted normal per position: the direction the surface leaves in.
  const sums = new Map<string, Vector3>()
  const faceNormals: Vector3[] = []
  for (let at = 0; at + 2 < count; at += 3) {
    const a = corner(at)
    const b = corner(at + 1)
    const c = corner(at + 2)
    const pa = point(a)
    const normal = new Vector3().subVectors(point(b), pa).cross(new Vector3().subVectors(point(c), pa))
    faceNormals.push(normal.clone().normalize())
    for (const vertex of [a, b, c]) {
      const key = keyOf(point(vertex))
      const sum = sums.get(key) ?? new Vector3()
      sum.add(normal)
      sums.set(key, sum)
    }
  }

  const crease = Math.cos((Math.max(0, Math.min(89, creaseDegrees)) * Math.PI) / 180)
  const seen = new Map<string, number>()
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []
  for (let at = 0, face = 0; at + 2 < count; at += 3, face += 1) {
    const faceNormal = faceNormals[face]
    for (let step = 0; step < 3; step += 1) {
      const here = point(corner(at + step))
      const hereKey = keyOf(here)
      const sum = sums.get(hereKey)
      const average = sum && sum.lengthSq() > 1e-12 ? sum.clone().normalize() : faceNormal
      // Only continue the surface across shallow joins; a real edge keeps the
      // face normal so a box still looks like a box.
      const normal = average.dot(faceNormal) >= crease ? average : faceNormal
      const key = `${hereKey}|${normal.x.toFixed(3)},${normal.y.toFixed(3)},${normal.z.toFixed(3)}`
      const found = seen.get(key)
      if (found !== undefined) {
        indices.push(found)
        continue
      }
      seen.set(key, positions.length / 3)
      positions.push(here.x, here.y, here.z)
      normals.push(normal.x, normal.y, normal.z)
      indices.push(positions.length / 3 - 1)
    }
  }

  const welded = new BufferGeometry()
  welded.setAttribute('position', new Float32BufferAttribute(positions, 3))
  welded.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  welded.setIndex(indices)
  return welded
}

/**
 * Boolean combine of imported meshes. Every mesh is baked into world space, so
 * the result can be stored with an identity transform.
 */
export function booleanMeshes(meshes: ImportedMesh[], mode: BooleanMode): BufferGeometry | null {
  if (meshes.length < 2) return null
  const evaluator = new Evaluator()
  evaluator.useGroups = false
  const operation = mode === 'union' ? ADDITION : mode === 'cut' ? SUBTRACTION : INTERSECTION
  let result = toBrush(meshes[0])
  for (const mesh of meshes.slice(1)) {
    result = evaluator.evaluate(result, toBrush(mesh), operation)
  }
  if (!result.geometry.getAttribute('position')?.count) return null
  const geometry = weldGeometry(result.geometry)
  if (!geometry.getAttribute('position').count) return null
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

export type SplitAxis = 'x' | 'y' | 'z'

/** Exact world-space bounds, baked the same way as the split itself. */
export function worldBoundsOf(mesh: ImportedMesh): Box3 | null {
  const geometry = bakeGeometry(mesh)
  geometry.computeBoundingBox()
  const box = geometry.boundingBox?.clone() ?? null
  geometry.dispose()
  return box
}

/**
 * Split a mesh into two halves at a ratio along the chosen world axis. Both
 * halves are returned in world space, so they can be stored with an identity
 * transform exactly like the boolean results.
 */
export function splitMeshGeometry(mesh: ImportedMesh, axis: SplitAxis = 'x', ratio = 0.5): [BufferGeometry, BufferGeometry] | null {
  const source = toBrush(mesh).geometry
  source.computeBoundingBox()
  const bounds = source.boundingBox
  if (!bounds) return null
  // The caller can cut anywhere along the body. Keep the plane clear of the
  // outer faces, otherwise one half is empty and the cut looks like a failure.
  const at = Math.min(0.98, Math.max(0.02, ratio))
  const plane = axis === 'x'
    ? bounds.min.x + (bounds.max.x - bounds.min.x) * at
    : axis === 'y'
      ? bounds.min.y + (bounds.max.y - bounds.min.y) * at
      : bounds.min.z + (bounds.max.z - bounds.min.z) * at
  const evaluator = new Evaluator()
  evaluator.useGroups = false
  const material = new MeshStandardMaterial()
  // Bake the mesh once; both halves reuse it instead of transforming the
  // dense geometry again for each cut.
  const sourceBrush = () => {
    const brush = new Brush(source.clone(), material)
    brush.updateMatrixWorld(true)
    return brush
  }

  const half = (positive: boolean): Brush => {
    const min = bounds.min.clone()
    const max = bounds.max.clone()
    if (axis === 'x') { if (positive) min.x = plane; else max.x = plane }
    else if (axis === 'y') { if (positive) min.y = plane; else max.y = plane }
    else { if (positive) min.z = plane; else max.z = plane }
    const size = new Vector3(
      Math.max(0.001, max.x - min.x),
      Math.max(0.001, max.y - min.y),
      Math.max(0.001, max.z - min.z),
    )
    const box = new BoxGeometry(size.x, size.y, size.z)
    box.translate((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2)
    const brush = new Brush(box, material)
    brush.updateMatrixWorld(true)
    return brush
  }

  const result = (positive: boolean): BufferGeometry | null => {
    const brush = evaluator.evaluate(sourceBrush(), half(positive), INTERSECTION)
    const geometry = brush.geometry.clone()
    const position = geometry.getAttribute('position')
    if (!position || position.count === 0) return null
    geometry.deleteAttribute('uv')
    geometry.computeVertexNormals()
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    return geometry
  }

  const positive = result(true)
  const negative = result(false)
  if (!positive || !negative) return null
  return [negative, positive]
}
