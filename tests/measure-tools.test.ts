import { describe, expect, it } from 'vitest'
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three'
import { snapMeasurePoint } from '../src/renderer/features/mesh/measureSnap'

function setup() {
  const geometry = new BoxGeometry(10, 10, 10)
  const mesh = new Mesh(geometry, new MeshBasicMaterial())
  mesh.updateMatrixWorld(true)
  const camera = new PerspectiveCamera(45, 800 / 600, 0.1, 100)
  camera.position.set(0, 0, 20)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld(true)
  return { mesh, camera }
}

describe('measure snapping', () => {
  it('snaps a click near a corner to the exact vertex', () => {
    const { mesh, camera } = setup()
    const corner = new Vector3(5, 5, 5)
    const projected = corner.clone().project(camera)
    const x = (projected.x * 0.5 + 0.5) * 800
    const y = (-projected.y * 0.5 + 0.5) * 600
    const snapped = snapMeasurePoint(new Vector3(4.4, 4.4, 5), [mesh], camera, 800, 600, x, y + 2)
    expect(snapped.x).toBeCloseTo(5, 4)
    expect(snapped.y).toBeCloseTo(5, 4)
    expect(snapped.z).toBeCloseTo(5, 4)
  })

  it('keeps the surface point when no vertex is near the pointer', () => {
    const { mesh, camera } = setup()
    const surface = new Vector3(0, 0, 5)
    const snapped = snapMeasurePoint(surface, [mesh], camera, 800, 600, 400, 300, 2)
    expect(snapped.distanceTo(surface)).toBeLessThan(1e-6)
  })
})
