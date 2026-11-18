import { describe, expect, it } from 'vitest'
import { BoxGeometry, Mesh, Vector3 } from 'three'
import { exportGlbBase64, fromBase64, parseMeshFileAsync } from '../src/renderer/features/mesh/meshIo'

describe('standard 3D file exchange', () => {
  it('round-trips a GLB through the exporter and loader', async () => {
    const mesh = new Mesh(new BoxGeometry(20, 10, 30))
    const base64 = await exportGlbBase64([mesh])
    const bytes = fromBase64(base64)
    expect(bytes.length).toBeGreaterThan(100)
    // GLB magic: "glTF"
    expect(String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3])).toBe('glTF')
    const geometry = await parseMeshFileAsync('part.glb', bytes)
    const position = geometry.getAttribute('position')
    expect(position.count).toBeGreaterThan(0)
    geometry.computeBoundingBox()
    const size = geometry.boundingBox!.getSize(new Vector3())
    console.log('GLB round-trip', bytes.length, 'bytes,', position.count, 'vertices, size', size)
    expect(size.x).toBeCloseTo(20, 0)
    expect(size.y).toBeCloseTo(10, 0)
    expect(size.z).toBeCloseTo(30, 0)
  })
})
