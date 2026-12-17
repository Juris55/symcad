import { Vector3, type Camera, type Mesh, type Object3D } from 'three'

/**
 * A measurement is only as good as its pick. A raw surface point moves with
 * the pixel under the cursor, so corner-to-corner numbers never repeat. Snap to
 * the nearest visible vertex when one is close to the pointer; otherwise keep
 * the exact surface point the ray hit.
 *
 * The search is in screen space, like the edge picker: a fixed millimetre
 * tolerance is wrong for both a 6 m casting and a 6 mm washer.
 */
export function snapMeasurePoint(
  surface: Vector3,
  objects: Object3D[],
  camera: Camera,
  width: number,
  height: number,
  pointerX: number,
  pointerY: number,
  thresholdPixels = 12,
): Vector3 {
  if (width <= 0 || height <= 0) return surface
  let best: Vector3 | null = null
  let bestDistance = thresholdPixels
  const candidate = new Vector3()
  const projected = new Vector3()

  for (const object of objects) {
    if (!object.visible) continue
    object.updateWorldMatrix(true, true)
    object.traverse((child) => {
      const mesh = child as Mesh
      if (!mesh.isMesh || !mesh.visible) return
      const position = mesh.geometry?.getAttribute('position')
      if (!position) return
      for (let index = 0; index < position.count; index += 1) {
        candidate.fromBufferAttribute(position, index).applyMatrix4(mesh.matrixWorld)
        projected.copy(candidate).project(camera)
        if (projected.z < -1 || projected.z > 1) continue
        const x = (projected.x * 0.5 + 0.5) * width
        const y = (-projected.y * 0.5 + 0.5) * height
        const distance = Math.hypot(x - pointerX, y - pointerY)
        if (distance > bestDistance) continue
        bestDistance = distance
        best = candidate.clone()
      }
    })
  }
  return best ?? surface
}
