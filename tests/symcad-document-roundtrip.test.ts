import { describe, expect, it } from 'vitest'
import { BoxGeometry, BufferGeometry } from 'three'
import { detectEdges, applyEdgeFeatures, type MeshEdge } from '../src/renderer/features/solid/edges'
import { applyMeshFeature, type DraftFace } from '../src/renderer/features/solid/features'
import { createMeshFromGeometry, meshToSaved, savedToMesh } from '../src/renderer/features/mesh/meshIo'
import { defaultPart, parseSymCadDocument } from '../src/renderer/features/geometry/model'
import type { ImportedMesh } from '../src/renderer/store/useToolStore'

/** The same shape the ribbon's "Box" command produces: a 40 x 30 x 20 mm solid. */
const boxBase = (): BufferGeometry => new BoxGeometry(40, 30, 20)

const positionsOf = (geometry: BufferGeometry): Float32Array =>
  Float32Array.from(geometry.getAttribute('position').array as ArrayLike<number>)

const pickTwo = (edges: MeshEdge[]): MeshEdge[] => {
  expect(edges.length).toBeGreaterThanOrEqual(2)
  return [edges[0], edges[1]]
}

/** Builds a solid whose two picked edges are rounded with their own sizes. */
function filletedSolid(): { mesh: ImportedMesh; base: BufferGeometry; edges: MeshEdge[]; sizes: Record<string, number> } {
  const base = boxBase()
  const edges = pickTwo(detectEdges(base))
  const sizes = { [edges[0].id]: 8, [edges[1].id]: 5 }
  const result = applyEdgeFeatures(base.clone(), edges, 'fillet', 8, sizes)
  expect(result.error).toBeUndefined()
  expect(result.geometry?.getAttribute('position')).toBeTruthy()

  const mesh = createMeshFromGeometry('Filleted box', result.geometry!)
  mesh.edgeFeature = {
    kind: 'fillet',
    size: 8,
    edges: edges.map((edge) => edge.id),
    sizes,
    sides: { [edges[0].id]: 'inner', [edges[1].id]: 'outer' },
    build: 14,
    base: base.clone(),
  }
  return { mesh, base, edges, sizes }
}

/** Exactly what App.saveDocument writes: JSON with base64 buffers per geometry. */
function saveDocument(mesh: ImportedMesh): string {
  return JSON.stringify(
    {
      format: 'symcad',
      version: 1,
      name: 'Filleted box',
      part: defaultPart,
      sketches: [],
      meshes: [meshToSaved(mesh)],
    },
    null,
    2,
  )
}

describe('.symcad save and open cycle', () => {
  it('restores a filleted solid with the same geometry', () => {
    const { mesh } = filletedSolid()
    const saved = parseSymCadDocument(saveDocument(mesh))
    expect(saved.format).toBe('symcad')
    expect(saved.meshes).toHaveLength(1)

    const reopened = savedToMesh(saved.meshes![0])
    expect(reopened).not.toBeNull()
    const before = positionsOf(mesh.geometry)
    const after = positionsOf(reopened!.geometry)
    expect(after.length).toBe(before.length)
    expect(Array.from(after)).toEqual(Array.from(before))

    const finite = Array.from(after).every((value) => Number.isFinite(value))
    expect(finite).toBe(true)
    expect(reopened!.geometry.boundingBox).not.toBeNull()
  })

  it('keeps the edge list, the per-edge sizes and the base geometry', () => {
    const { mesh, base, edges, sizes } = filletedSolid()
    const reopened = savedToMesh(parseSymCadDocument(saveDocument(mesh)).meshes![0])

    expect(reopened!.edgeFeature?.kind).toBe('fillet')
    expect(reopened!.edgeFeature?.edges).toEqual(edges.map((edge) => edge.id))
    expect(reopened!.edgeFeature?.sizes).toEqual(sizes)
    expect(reopened!.edgeFeature?.sizes![edges[0].id]).toBe(8)
    expect(reopened!.edgeFeature?.sizes![edges[1].id]).toBe(5)
    // The build stamp decides whether the heal trusts the stored sides; losing
    // it made every reopened part look like an old save.
    expect(reopened!.edgeFeature?.build).toBe(14)
    expect(reopened!.edgeFeature?.sides).toEqual({ [edges[0].id]: 'inner', [edges[1].id]: 'outer' })

    // The pre-fillet geometry travels with the document, so reopening the
    // command edits the original solid instead of stacking a second fillet.
    const basePositions = positionsOf(base)
    const restoredBase = positionsOf(reopened!.edgeFeature!.base)
    expect(restoredBase.length).toBe(basePositions.length)
    expect(Array.from(restoredBase)).toEqual(Array.from(basePositions))
  })

  it('rebuilds the feature from the restored base after opening', () => {
    const { mesh, base } = filletedSolid()
    const reopened = savedToMesh(parseSymCadDocument(saveDocument(mesh)).meshes![0])!
    const restoredEdges = detectEdges(reopened.edgeFeature!.base)
    const picked = restoredEdges.filter((edge) => reopened.edgeFeature!.edges.includes(edge.id))
    expect(picked).toHaveLength(2)

    // Change one edge to 12 mm and leave the other alone, exactly like the
    // command does when it is reopened on a loaded document.
    const sizes = { ...reopened.edgeFeature!.sizes, [picked[0].id]: 12 }
    const edited = applyEdgeFeatures(reopened.edgeFeature!.base.clone(), picked, 'fillet', 8, sizes)
    const direct = applyEdgeFeatures(base.clone(), picked, 'fillet', 8, sizes)

    expect(edited.error).toBeUndefined()
    expect(edited.geometry?.getAttribute('position')).toBeTruthy()
    expect(positionsOf(edited.geometry!).length).toBe(positionsOf(direct.geometry!).length)
    // The rebuilt part has the same topology for any radius, so compare the
    // coordinates, not the vertex count: editing the radius must move them.
    expect(Array.from(positionsOf(edited.geometry!))).not.toEqual(Array.from(positionsOf(reopened.geometry)))
  })

  it('rounds an outside edge inward when the edge is set to inner', () => {
    const base = boxBase()
    const edge = detectEdges(base)[0]
    const outer = applyEdgeFeatures(base.clone(), [edge], 'fillet', 6)
    const inner = applyEdgeFeatures(base.clone(), [edge], 'fillet', 6, {}, { [edge.id]: 'inner' })

    expect(outer.error).toBeUndefined()
    expect(inner.error).toBeUndefined()
    const outerPositions = Array.from(positionsOf(outer.geometry!))
    const innerPositions = Array.from(positionsOf(inner.geometry!))
    expect(innerPositions.length).toBeGreaterThan(0)
    expect(innerPositions).not.toEqual(outerPositions)
    expect(innerPositions.every((value) => Number.isFinite(value))).toBe(true)

    // A cove eats into the material, so the part never grows past the box.
    inner.geometry!.computeBoundingBox()
    const bounds = inner.geometry!.boundingBox!
    expect(bounds.max.x).toBeLessThanOrEqual(20.001)
    expect(bounds.min.x).toBeGreaterThanOrEqual(-20.001)
    expect(bounds.max.y).toBeLessThanOrEqual(15.001)
    expect(bounds.min.y).toBeGreaterThanOrEqual(-15.001)
  })

  it('restores the per-edge direction of a filleted document', () => {
    const base = boxBase()
    const edge = detectEdges(base)[0]
    const inner = applyEdgeFeatures(base.clone(), [edge], 'fillet', 6, {}, { [edge.id]: 'inner' })
    const mesh = createMeshFromGeometry('Coved box', inner.geometry!)
    mesh.edgeFeature = {
      kind: 'fillet',
      size: 6,
      edges: [edge.id],
      sizes: { [edge.id]: 6 },
      sides: { [edge.id]: 'inner' },
      base: base.clone(),
    }

    const reopened = savedToMesh(parseSymCadDocument(saveDocument(mesh)).meshes![0])!
    expect(reopened.edgeFeature?.sides).toEqual({ [edge.id]: 'inner' })
  })

  it('keeps a chamfer with per-edge sizes and direction', () => {
    const base = boxBase()
    const edges = pickTwo(detectEdges(base))
    const sizes = { [edges[0].id]: 4, [edges[1].id]: 2 }
    const sides = { [edges[1].id]: 'inner' as const }
    const chamfered = applyEdgeFeatures(base.clone(), edges, 'chamfer', 4, sizes, sides)
    expect(chamfered.error).toBeUndefined()

    const mesh = createMeshFromGeometry('Chamfered box', chamfered.geometry!)
    mesh.edgeFeature = { kind: 'chamfer', size: 4, edges: edges.map((edge) => edge.id), sizes, sides, base: base.clone() }
    const reopened = savedToMesh(parseSymCadDocument(saveDocument(mesh)).meshes![0])!

    expect(reopened.edgeFeature?.kind).toBe('chamfer')
    expect(reopened.edgeFeature?.sizes).toEqual(sizes)
    expect(reopened.edgeFeature?.sides).toEqual(sides)
    expect(Array.from(positionsOf(reopened.geometry))).toEqual(Array.from(positionsOf(chamfered.geometry!)))

    // A chamfer cuts a flat bevel, so it must differ from the round fillet.
    const fillet = applyEdgeFeatures(base.clone(), edges, 'fillet', 4, sizes, sides)
    expect(Array.from(positionsOf(fillet.geometry!))).not.toEqual(Array.from(positionsOf(chamfered.geometry!)))
  })

  it('keeps a drafted solid through save and open', () => {
    const base = boxBase()
    const draft = applyMeshFeature(base.clone(), 'draft', {
      size: 0,
      angle: 4,
      through: true,
      openTop: false,
      offsetX: 0,
      offsetZ: 0,
      scope: 'all',
      side: 'outer',
      face: 'all' as DraftFace,
      draftFaces: ['all'] as DraftFace[],
      draftAngles: { all: 4 },
      holeType: 'simple',
      headDiameter: 12,
      headDepth: 3,
      holeRim: false,
    })
    expect(draft.error).toBeUndefined()
    expect(Array.from(positionsOf(draft.geometry!))).not.toEqual(Array.from(positionsOf(base)))

    // A draft is baked into the geometry, so the document only has to carry it.
    const mesh = createMeshFromGeometry('Drafted box', draft.geometry!)
    const reopened = savedToMesh(parseSymCadDocument(saveDocument(mesh)).meshes![0])!
    expect(reopened.edgeFeature).toBeUndefined()
    expect(Array.from(positionsOf(reopened.geometry))).toEqual(Array.from(positionsOf(draft.geometry!)))
  })

  it('keeps the sketch unit link and the screw-head seat settings', () => {
    const base = new BoxGeometry(3.2, 0.4, 3.2)
    const mesh = createMeshFromGeometry('Extruded disc', base.clone())
    mesh.labelKey = 'ui.sk_op_extrude'
    mesh.sketchSource = { id: 'sk-disc', operation: 'extrude', depth: 10 }
    mesh.edgeFeature = {
      kind: 'fillet',
      size: 3,
      angle: 45,
      edges: ['edge-1', 'edge-2'],
      sizes: { 'edge-1': 2 },
      holeRim: true,
      holeRimType: 'counterbore',
      holeRimSide: 'both',
      holeRimDepth: 2.5,
      rims: { 'mouth-1000:2000': 4.5 },
      base: base.clone(),
    }
    const reopened = savedToMesh(parseSymCadDocument(saveDocument(mesh)).meshes![0])!
    expect(reopened.sketchSource).toEqual(mesh.sketchSource)
    expect(reopened.edgeFeature).toMatchObject({
      kind: 'fillet',
      size: 3,
      angle: 45,
      holeRim: true,
      holeRimType: 'counterbore',
      holeRimSide: 'both',
      holeRimDepth: 2.5,
      rims: { 'mouth-1000:2000': 4.5 },
    })
  })

  it('keeps the thread feature and recognition data through save and open', () => {
    const base = boxBase()
    const mesh = createMeshFromGeometry('Threaded box', base.clone())
    mesh.threadFeature = {
      base: base.clone(),
      surfaces: [
        { id: 'round-internal-y-0', x: 0, y: 0, z: 0, radius: 4, kind: 'internal', axis: 'y', length: 20, threaded: true },
        { id: 'round-internal-y-1', x: 12, y: 0, z: 0, radius: 4, kind: 'internal', axis: 'y', length: 20, threaded: false },
      ],
      pitch: 1.25,
      standard: 'auto',
    }
    mesh.recognition = {
      plate: {
        width: 40, depth: 60, thickness: 20, baseWidth: 40, baseDepth: 60, baseThickness: 20,
        top: 20, minY: 0, minX: -20, maxX: 20, minZ: -30, maxZ: 30,
      },
      features: [],
      base: base.clone(),
    }
    const saved = parseSymCadDocument(saveDocument(mesh))
    const reopened = savedToMesh(saved.meshes![0])!
    expect(saved.meshes![0].threadFeature?.surfaces).toHaveLength(2)
    expect(reopened.threadFeature?.pitch).toBe(1.25)
    expect(reopened.threadFeature?.standard).toBe('auto')
    expect(reopened.threadFeature?.surfaces.filter((surface) => surface.threaded)).toHaveLength(1)
    expect(positionsOf(reopened.threadFeature!.base)).toEqual(positionsOf(base))
    expect(reopened.recognition?.plate.top).toBe(20)
    expect(positionsOf(reopened.recognition!.base)).toEqual(positionsOf(base))
  })

  it('survives a second save and open without stacking the fillet', () => {
    const { mesh } = filletedSolid()
    const first = savedToMesh(parseSymCadDocument(saveDocument(mesh)).meshes![0])!
    const second = savedToMesh(parseSymCadDocument(saveDocument(first)).meshes![0])!
    expect(positionsOf(second.geometry).length).toBe(positionsOf(first.geometry).length)
    expect(positionsOf(second.edgeFeature!.base).length).toBe(
      positionsOf(first.edgeFeature!.base).length,
    )
    expect(second.edgeFeature?.sizes).toEqual(first.edgeFeature?.sizes)
    expect(second.edgeFeature?.sides).toEqual(first.edgeFeature?.sides)
  })
})
