import { describe, expect, it } from 'vitest'
import { BoxGeometry } from 'three'
import {
  importedGeometryFeature,
  rebuildFromFeatures,
  registerImportedModel,
  updateImportedFeatureGeometry,
} from '../src/renderer/features/geometry/featureTree'
import { createMeshFromGeometry, meshToSaved, savedToMesh } from '../src/renderer/features/mesh/meshIo'

const offsetBox = (w: number, h: number, d: number) => {
  const geometry = new BoxGeometry(w, h, d).toNonIndexed()
  // A body whose origin is not its centre, like most real STL files.
  geometry.translate(100, 5, 50)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return geometry
}

const sizeOf = (geometry: ReturnType<typeof offsetBox>) => {
  geometry.computeBoundingBox()
  const box = geometry.boundingBox!
  return {
    x: box.max.x - box.min.x,
    y: box.max.y - box.min.y,
    z: box.max.z - box.min.z,
    cx: (box.min.x + box.max.x) / 2,
    cy: (box.min.y + box.max.y) / 2,
    cz: (box.min.z + box.max.z) / 2,
    minY: box.min.y,
  }
}

describe('imported STL feature tree', () => {
  it('creates a tree step with the exact body size and rebuilds the same geometry', () => {
    const geometry = offsetBox(60, 20, 40)
    registerImportedModel('test-body', geometry)
    const op = importedGeometryFeature('test-body')
    expect(op.kind).toBe('importedBase')
    expect(op.params).toMatchObject({ width: 60, height: 20, length: 40, x: 0, y: 0, z: 0 })
    const rebuilt = rebuildFromFeatures([op])
    expect(rebuilt.getAttribute('position').count).toBe(geometry.getAttribute('position').count)
    expect(sizeOf(rebuilt as unknown as ReturnType<typeof offsetBox>)).toMatchObject({ x: 60, y: 20, z: 40, cx: 100, cz: 50, minY: -5 })
  })

  it('scales each axis from the tree and keeps the body on its place', () => {
    const geometry = offsetBox(60, 20, 40)
    registerImportedModel('test-scale', geometry)
    const op = importedGeometryFeature('test-scale')
    const wider = { ...op, params: { ...op.params, width: 90, height: 30, length: 50 } }
    const rebuilt = rebuildFromFeatures([wider])
    const box = sizeOf(rebuilt as unknown as ReturnType<typeof offsetBox>)
    expect(box.x).toBeCloseTo(90, 3)
    expect(box.y).toBeCloseTo(30, 3)
    expect(box.z).toBeCloseTo(50, 3)
    // The bottom centre stays anchored, so the part does not drift on the bed.
    expect(box.cx).toBeCloseTo(100, 3)
    expect(box.cz).toBeCloseTo(50, 3)
    expect(box.minY).toBeCloseTo(-5, 3)
    expect(box.cy).toBeCloseTo(10, 3)
  })

  it('updates the imported step after another editor rebuilds the body', () => {
    const geometry = offsetBox(60, 20, 40)
    registerImportedModel('test-sync', geometry)
    const ops = [importedGeometryFeature('test-sync')]
    const edited = { ...ops[0], params: { ...ops[0].params, width: 90 } }
    const rebuilt = rebuildFromFeatures([edited])
    const next = updateImportedFeatureGeometry(ops, 'test-sync', rebuilt)!
    expect(next[0].params.width).toBeCloseTo(90, 3)
    expect(next[0].params.height).toBeCloseTo(20, 3)
    expect(next[0].params.length).toBeCloseTo(40, 3)
    const resized = { ...next[0], params: { ...next[0].params, width: 45 } }
    const half = rebuildFromFeatures([resized])
    expect(sizeOf(half as unknown as ReturnType<typeof offsetBox>).x).toBeCloseTo(45, 3)
  })

  it('keeps the editable tree after saving and restoring the document', () => {
    const geometry = offsetBox(60, 20, 40)
    const mesh = { ...createMeshFromGeometry('stl', geometry), features: [importedGeometryFeature('stl-live')] }
    registerImportedModel('stl-live', geometry)
    const restored = savedToMesh(meshToSaved(mesh))
    expect(restored?.features).toHaveLength(1)
    expect(restored?.features?.[0].kind).toBe('importedBase')
    expect(restored?.features?.[0].model).not.toBe('stl-live')
    const op = restored!.features![0]
    const resized = { ...op, params: { ...op.params, length: 80 } }
    const rebuilt = rebuildFromFeatures([resized])
    expect(sizeOf(rebuilt as unknown as ReturnType<typeof offsetBox>).z).toBeCloseTo(80, 3)
  })
})
