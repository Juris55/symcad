import { Box3, BufferAttribute, BufferGeometry, Euler, Float32BufferAttribute, Group, Matrix4, Mesh, Quaternion, Vector3, type Object3D } from 'three'
import { GLTFLoader, GLTFExporter, OBJLoader, STLExporter, STLLoader, OBJExporter, ThreeMFLoader } from 'three-stdlib'
import { parsePly } from './ply'
import { removePrintSlivers, repairForExport } from './repair'
import type { Coord3, ImportedMesh } from '../../store/useToolStore'
import type { SavedGeometry, SavedMesh } from '../geometry/model'
import { registerImportedModel } from '../geometry/featureTree'
import { BED_LEVEL } from './ground'

/** Millimetres per scene unit, matching the parametric part's 1/25 scale. */
export const MILLIMETRES_PER_UNIT = 25
export const GROUND_LEVEL = BED_LEVEL

function mergeGroup(group: Object3D): BufferGeometry | null {
  const positions: number[] = []
  const normals: number[] = []
  group.updateMatrixWorld(true)
  group.traverse((child) => {
    if (!(child instanceof Mesh)) return
    const geometry = child.geometry.clone()
    geometry.applyMatrix4(child.matrixWorld)
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
    const position = geometry.getAttribute('position')
    const normal = geometry.getAttribute('normal')
    if (!position || !normal) {
      geometry.dispose()
      return
    }
    for (let index = 0; index < position.count; index += 1) {
      positions.push(position.getX(index), position.getY(index), position.getZ(index))
      normals.push(normal.getX(index), normal.getY(index), normal.getZ(index))
    }
    geometry.dispose()
  })
  if (!positions.length) return null
  const merged = new BufferGeometry()
  merged.setAttribute('position', new Float32BufferAttribute(positions, 3))
  merged.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  merged.computeBoundingBox()
  merged.computeBoundingSphere()
  return merged
}

export function meshFormat(fileName: string): 'stl' | 'obj' | 'ply' | 'glb' | 'gltf' | '3mf' | undefined {
  const extension = fileName.split('.').pop()?.toLowerCase()
  if (extension === 'stl') return 'stl'
  if (extension === 'obj') return 'obj'
  if (extension === 'ply') return 'ply'
  if (extension === 'glb') return 'glb'
  if (extension === 'gltf') return 'gltf'
  if (extension === '3mf') return '3mf'
  return undefined
}

/** Parse an STL or OBJ file into one non-indexed triangle geometry. */
export function parseMeshFile(fileName: string, bytes: Uint8Array): BufferGeometry {
  const format = meshFormat(fileName)
  if (format === 'stl') {
    const copy = bytes.slice()
    const parsed = new STLLoader().parse(copy.buffer as ArrayBuffer)
    const geometry = parsed.getIndex() ? parsed.toNonIndexed() : parsed
    // An STL is a slicer file: Z is up and the numbers are millimetres. The
    // scene is Y-up, so stand the file up when it comes back in. Without this
    // an exported part came back lying on its side.
    geometry.rotateX(-Math.PI / 2)
    const position = geometry.getAttribute('position')
    if (!position || position.count === 0) throw new Error('The STL file contains no triangles.')
    // STL has no smoothing groups and a screw thread is a hard-edged feature.
    // Reusing the file's (often smooth/averaged) normals made threads and
    // chamfers disappear into a plain cylinder; flat per-face normals keep the
    // real shape visible.
    geometry.deleteAttribute('normal')
    geometry.computeVertexNormals()
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    return geometry
  }
  if (format === 'obj') {
    const group = new OBJLoader().parse(new TextDecoder().decode(bytes))
    const merged = mergeGroup(group)
    if (!merged) throw new Error('The OBJ file contains no triangles.')
    return merged
  }
  if (format === 'ply') {
    const geometry = parsePly(bytes)
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
    return geometry
  }
  throw new Error('Only STL, OBJ, PLY, GLB, glTF and 3MF files can be imported.')
}

/**
 * Parse every supported import format. STL/OBJ/PLY are synchronous; glTF/GLB
 * and 3MF are async, so the import command awaits this function.
 */
export async function parseMeshFileAsync(fileName: string, bytes: Uint8Array): Promise<BufferGeometry> {
  const format = meshFormat(fileName)
  if (format === 'glb' || format === 'gltf') {
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
    const loader = new GLTFLoader()
    const gltf = await loader.parseAsync(
      format === 'gltf' ? new TextDecoder().decode(bytes) : buffer,
      '',
    )
    const merged = mergeGroup(gltf.scene)
    if (!merged) throw new Error('The glTF file contains no triangles.')
    return merged
  }
  if (format === '3mf') {
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
    const group = new ThreeMFLoader().parse(buffer)
    const merged = mergeGroup(group)
    if (!merged) throw new Error('The 3MF file contains no triangles.')
    return merged
  }
  return parseMeshFile(fileName, bytes)
}

/**
 * Wrap a parsed geometry in the session mesh model, resting on the grid.
 *
 * `keepPlacement` is for a group of bodies that already share one assembly
 * origin (the groups of a furniture project): they must all get the same
 * offset, otherwise every group is grounded on its own and the worktop ends up
 * lying on the floor while the carcass stands beside it.
 *
 * `centerOnBed` is for a user-imported model: a slicer centres the body on the
 * build plate, and an STL whose origin is far from its geometry otherwise lands
 * off to one side of the bed.
 */
export function createImportedMesh(
  fileName: string,
  geometry: BufferGeometry,
  options: { keepPlacement?: boolean; centerOnBed?: boolean } = {},
): ImportedMesh {
  const scale = 1 / MILLIMETRES_PER_UNIT
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const box = geometry.boundingBox
  const minY = (box?.min.y ?? 0) * scale
  const centerX = options.centerOnBed ? (((box?.min.x ?? 0) + (box?.max.x ?? 0)) / 2) * scale : 0
  const centerZ = options.centerOnBed ? (((box?.min.z ?? 0) + (box?.max.z ?? 0)) / 2) * scale : 0
  const position: Coord3 = options.keepPlacement
    ? [0, GROUND_LEVEL, 0]
    : [-centerX, GROUND_LEVEL - minY, -centerZ]
  const baseName = fileName.replace(/\.[^.]+$/, '')
  return {
    id: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `mesh-${Date.now()}`,
    name: baseName || 'Imported mesh',
    geometry,
    visible: true,
    position,
    rotation: [0, 0, 0],
    scale: [scale, scale, scale],
  }
}

/** Wrap geometry that is already in scene units (e.g. a boolean result). */
export function createMeshFromGeometry(name: string, geometry: BufferGeometry): ImportedMesh {
  return {
    id: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `mesh-${Date.now()}`,
    name,
    geometry,
    visible: true,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
  }
}

export function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

export function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
  }
  return btoa(binary)
}

/** Selection outlines and helper objects are not part of the exported solid. */
function isExportHelper(object: Object3D): boolean {
  const kind = object as Object3D & {
    isLine?: boolean
    isLineSegments?: boolean
    isLine2?: boolean
    isLineSegments2?: boolean
    isPoints?: boolean
    isSprite?: boolean
  }
  return Boolean(kind.isLine || kind.isLineSegments || kind.isLine2 || kind.isLineSegments2 || kind.isPoints || kind.isSprite)
}

function cloneAll(objects: Object3D[]): Group {
  const group = new Group()
  for (const object of objects) {
    const clone = object.clone()
    // Selection outlines (Line2/LineSegments2) extend Mesh and would copy
    // their line geometry into the export as a huge junk plane.
    const helpers: Object3D[] = []
    clone.traverse((child) => {
      if (isExportHelper(child)) helpers.push(child)
    })
    for (const helper of helpers) helper.parent?.remove(helper)
    // A boolean result renders correctly but carries T-junctions and sliver
    // holes along every cut. An STL reader welds by position and reports that
    // as a damaged part, so every exported mesh is closed before it is written.
    clone.traverse((child) => {
      if (child instanceof Mesh && child.geometry?.getAttribute('position')) {
        child.geometry = repairForExport(child.geometry)
      }
    })
    group.add(clone)
  }
  group.updateMatrixWorld(true)
  return group
}

/** Which part face lies on the printer plate. */
export type PrintPlane = 'xz' | 'xy' | 'yz'

/** STL has no unit field, so the export writes values in the chosen unit. */
export type StlUnit = 'mm' | 'cm' | 'm' | 'in'

export const STL_UNIT_FACTOR: Record<StlUnit, number> = { mm: 1, cm: 0.1, m: 0.001, in: 1 / 25.4 }

/**
 * Turn scene objects into what a slicer expects: millimetres in printer
 * coordinates (Z up), with the lowest point on the build plate at Z = 0.
 *
 * Before this, the STL held raw scene units (1 unit = 25 mm, Y up). A slicer
 * read 80 mm as 3.2 mm, and the part stood on the plate with the wrong face
 * down, so the print did not match the model.
 */

export function toPrintOrientation(objects: Object3D[], plane: PrintPlane = 'xz', unit: StlUnit = 'mm'): Group {
  const group = cloneAll(objects)
  group.scale.setScalar(MILLIMETRES_PER_UNIT * STL_UNIT_FACTOR[unit])
  // Scene is Y-up. XZ (the base) down keeps the part standing as on screen;
  // XY (the front) down lays it on its back; YZ (the side) down lays it on its
  // side. Each rotation keeps the winding order, so the normals stay outward.
  if (plane === 'xz') group.rotation.set(Math.PI / 2, 0, 0)
  else if (plane === 'yz') group.rotation.set(0, -Math.PI / 2, 0)
  group.updateMatrixWorld(true)
  const box = new Box3().setFromObject(group)
  if (!box.isEmpty()) {
    const centre = box.getCenter(new Vector3())
    group.position.set(-centre.x, -centre.y, -box.min.z)
    group.updateMatrixWorld(true)
  }
  // Bake the millimetre transform into the vertices, then drop zero-area
  // slivers in exactly the float32 values the slicer will read. Each part uses
  // its own size as the reference: a tiny part beside a large one must not get
  // its edges collapsed because the whole scene is big. The group is reset to
  // identity so STLExporter writes the finished coordinates as-is.
  group.traverse((child) => {
    if (child instanceof Mesh && child.geometry?.getAttribute('position')) {
      const geometry = child.geometry.clone()
      geometry.applyMatrix4(child.matrixWorld)
      child.geometry = removePrintSlivers(geometry)
    }
  })
  group.traverse((child) => {
    child.position.set(0, 0, 0)
    child.quaternion.identity()
    child.scale.set(1, 1, 1)
    child.matrix.identity()
    child.matrixWorld.identity()
  })
  group.updateMatrixWorld(true)
  return group
}

/** Binary STL of everything currently in the scene, base64 for the IPC bridge. */
export function exportStlBase64(objects: Object3D[], plane: PrintPlane = 'xz', unit: StlUnit = 'mm'): string {
  const exported = new STLExporter().parse(toPrintOrientation(objects, plane, unit), { binary: true })
  const view = exported instanceof DataView
    ? exported
    : new DataView(new TextEncoder().encode(String(exported)).buffer)
  return toBase64(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength) as ArrayBuffer)
}

export function exportObjText(objects: Object3D[]): string {
  return new OBJExporter().parse(cloneAll(objects))
}

/** Binary glTF (GLB) of the whole scene, base64 for the IPC bridge. */
export async function exportGlbBase64(objects: Object3D[]): Promise<string> {
  const exporter = new GLTFExporter()
  const result = await exporter.parseAsync(cloneAll(objects), { binary: true, onlyVisible: false })
  if (!(result instanceof ArrayBuffer)) throw new Error('GLB export produced no binary data')
  return toBase64(result)
}

/** Binary STL of one imported mesh, with its transform baked in. */
export function meshToBase64(mesh: ImportedMesh): string {
  const geometry = mesh.geometry.clone()
  const euler = new Euler(
    (mesh.rotation[0] * Math.PI) / 180,
    (mesh.rotation[1] * Math.PI) / 180,
    (mesh.rotation[2] * Math.PI) / 180,
  )
  const matrix = new Matrix4().compose(
    new Vector3(...mesh.position),
    new Quaternion().setFromEuler(euler),
    new Vector3(...mesh.scale),
  )
  geometry.applyMatrix4(matrix)
  return exportStlBase64([new Mesh(geometry)])
}

/** Encode a geometry's buffers, so a saved document can rebuild it exactly. */
export function geometryToSaved(geometry: BufferGeometry): SavedGeometry {
  const encode = (array: Float32Array | Uint32Array): string => {
    const bytes = new Uint8Array(array.buffer.slice(array.byteOffset, array.byteOffset + array.byteLength) as ArrayBuffer)
    return toBase64(bytes.buffer as ArrayBuffer)
  }
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const index = geometry.getIndex()
  // three uses Uint16Array indices for small meshes. Widen them first, so the
  // decoder can always read 32-bit values instead of mixing the two widths.
  let indices: Uint32Array | null = null
  if (index) {
    indices = new Uint32Array(index.count)
    for (let entry = 0; entry < index.count; entry += 1) indices[entry] = index.getX(entry)
  }
  return {
    position: encode(Float32Array.from(position.array as ArrayLike<number>)),
    ...(normal ? { normal: encode(Float32Array.from(normal.array as ArrayLike<number>)) } : {}),
    ...(indices ? { index: encode(indices) } : {}),
  }
}

const decodeFloat32 = (base64: string): Float32Array => {
  const bytes = fromBase64(base64)
  // Copy into an aligned buffer: a sliced view can start off a float boundary.
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
}

/** Decode an index buffer, trying 32-bit first and falling back to 16-bit. */
const decodeIndex = (base64: string, vertexCount: number): Uint32Array | Uint16Array | null => {
  const bytes = fromBase64(base64)
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  const valid = (array: Uint32Array | Uint16Array) => {
    if (!array.length) return false
    for (let entry = 0; entry < array.length; entry += 1) if (array[entry] >= vertexCount) return false
    return true
  }
  if (buffer.byteLength % 4 === 0) {
    const wide = new Uint32Array(buffer)
    if (valid(wide)) return wide
  }
  if (buffer.byteLength % 2 === 0) {
    const narrow = new Uint16Array(buffer)
    if (valid(narrow)) return narrow
  }
  return null
}

/** Rebuild a saved geometry, or null when its buffers are unusable. */
export function savedToGeometry(saved: SavedGeometry): BufferGeometry | null {
  try {
    const positions = decodeFloat32(saved.position)
    if (!positions.length || positions.length % 3 !== 0) return null
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    if (saved.normal) {
      const normals = decodeFloat32(saved.normal)
      if (normals.length === positions.length) geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3))
    }
    if (saved.index) {
      // A damaged index would break picking and feature detection, so drop it
      // rather than load a geometry whose triangles point nowhere.
      const indices = decodeIndex(saved.index, positions.length / 3)
      if (indices) geometry.setIndex(new BufferAttribute(indices, 1))
    }
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    return geometry
  } catch {
    return null
  }
}

/** One scene solid in its document form. */
export function meshToSaved(mesh: ImportedMesh): SavedMesh {
  return {
    id: mesh.id,
    name: mesh.name,
    visible: mesh.visible,
    position: [...mesh.position],
    rotation: [...mesh.rotation],
    scale: [...mesh.scale],
    geometry: geometryToSaved(mesh.geometry),
    ...(mesh.color ? { color: mesh.color } : {}),
    ...(mesh.material ? { material: mesh.material } : {}),
    ...(mesh.opacity !== undefined && mesh.opacity < 1 ? { opacity: Math.min(1, Math.max(0.05, mesh.opacity)) } : {}),
    ...(mesh.metalness !== undefined ? { metalness: mesh.metalness } : {}),
    ...(mesh.roughness !== undefined ? { roughness: mesh.roughness } : {}),
    ...(mesh.customMaterialId ? { customMaterialId: mesh.customMaterialId } : {}),
    ...(mesh.generator ? { generator: mesh.generator } : {}),
    ...(mesh.assembly
      ? {
        assembly: {
          base: geometryToSaved(mesh.assembly.base),
          position: [...mesh.assembly.position],
          rotation: [...mesh.assembly.rotation],
          scale: [...mesh.assembly.scale],
        },
      }
      : {}),
    ...(mesh.sketchSource ? { sketchSource: { ...mesh.sketchSource } } : {}),
    ...(mesh.labelKey ? { labelKey: mesh.labelKey } : {}),
    ...(mesh.detail ? { detail: mesh.detail } : {}),
    ...(mesh.assemblyInfo ? { assemblyInfo: mesh.assemblyInfo } : {}),
    ...(mesh.holeFeature
      ? { holeFeature: { base: geometryToSaved(mesh.holeFeature.base), holes: mesh.holeFeature.holes.map((hole) => ({ ...hole })) } }
      : {}),
    ...(mesh.threadFeature
      ? {
        threadFeature: {
          base: geometryToSaved(mesh.threadFeature.base),
          surfaces: mesh.threadFeature.surfaces.map((surface) => ({ ...surface })),
          ...(mesh.threadFeature.pitch !== undefined ? { pitch: mesh.threadFeature.pitch } : {}),
          ...(mesh.threadFeature.standard ? { standard: mesh.threadFeature.standard } : {}),
        },
      }
      : {}),
    ...(mesh.recognition
      ? {
        recognition: {
          plate: { ...mesh.recognition.plate },
          features: mesh.recognition.features.map((feature) => ({ ...feature })),
          base: geometryToSaved(mesh.recognition.base),
        },
      }
      : {}),
    ...(mesh.features ? { features: mesh.features.map((feature) => ({ id: feature.id, kind: feature.kind, params: { ...feature.params }, ...(feature.enabled === false ? { enabled: false } : {}), ...(feature.model ? { model: feature.model } : {}) })) } : {}),
    ...(mesh.edgeFeature
      ? {
        edgeFeature: {
          kind: mesh.edgeFeature.kind,
          size: mesh.edgeFeature.size,
          ...(mesh.edgeFeature.angle !== undefined ? { angle: mesh.edgeFeature.angle } : {}),
          edges: [...mesh.edgeFeature.edges],
          ...(mesh.edgeFeature.sizes ? { sizes: { ...mesh.edgeFeature.sizes } } : {}),
          ...(mesh.edgeFeature.sides ? { sides: { ...mesh.edgeFeature.sides } } : {}),
          ...(mesh.edgeFeature.build !== undefined ? { build: mesh.edgeFeature.build } : {}),
          ...(mesh.edgeFeature.holeRim ? {
            holeRim: true,
            holeRimType: mesh.edgeFeature.holeRimType ?? 'countersink',
            holeRimSide: mesh.edgeFeature.holeRimSide ?? 'top',
            holeRimDepth: mesh.edgeFeature.holeRimDepth,
            holeRimRadius: mesh.edgeFeature.holeRimRadius,
            rims: { ...(mesh.edgeFeature.rims ?? {}) },
            rimOff: { ...(mesh.edgeFeature.rimOff ?? {}) },
          } : {}),
          base: geometryToSaved(mesh.edgeFeature.base),
        },
      }
      : {}),
    ...(mesh.solidFeature
      ? {
        solidFeature: {
          kind: mesh.solidFeature.kind,
          options: { ...mesh.solidFeature.options },
          base: geometryToSaved(mesh.solidFeature.base),
        },
      }
      : {}),
  }
}

/** Restore a scene solid, keeping the base geometry of its edge feature. */
export function savedToMesh(saved: SavedMesh): ImportedMesh | null {
  const geometry = savedToGeometry(saved.geometry)
  if (!geometry) return null
  // An imported-base feature rebuilds from the saved mesh; register it under a
  // key unique to this mesh, so duplicated bodies and reopened documents each
  // keep their own base geometry.
  const features = saved.features?.map((feature) => {
    if (feature.kind !== 'importedBase' || !feature.model) return feature
    const key = `${feature.model}::${saved.id}`
    registerImportedModel(key, geometry)
    return { ...feature, model: key }
  })
  const base = saved.edgeFeature ? savedToGeometry(saved.edgeFeature.base) : null
  return {
    id: saved.id,
    name: saved.name,
    geometry,
    visible: saved.visible,
    position: [...saved.position],
    rotation: [...saved.rotation],
    scale: [...saved.scale],
    ...(saved.color ? { color: saved.color } : {}),
    ...(saved.material ? { material: saved.material } : {}),
    ...(saved.opacity !== undefined ? { opacity: saved.opacity } : {}),
    ...(saved.metalness !== undefined ? { metalness: saved.metalness } : {}),
    ...(saved.roughness !== undefined ? { roughness: saved.roughness } : {}),
    ...(saved.customMaterialId ? { customMaterialId: saved.customMaterialId } : {}),
    ...(saved.generator ? { generator: saved.generator } : {}),
    ...(saved.assembly
      ? (() => {
        const body = savedToGeometry(saved.assembly.base)
        return body
          ? {
            assembly: {
              base: body,
              position: [...saved.assembly.position],
              rotation: [...saved.assembly.rotation],
              scale: [...saved.assembly.scale],
            },
          }
          : {}
      })()
      : {}),
    ...(saved.labelKey ? { labelKey: saved.labelKey } : {}),
    ...(saved.detail ? { detail: saved.detail } : {}),
    ...(saved.assemblyInfo ? { assemblyInfo: saved.assemblyInfo } : {}),
    ...(saved.holeFeature
      ? (() => {
        const base = savedToGeometry(saved.holeFeature.base)
        return base ? { holeFeature: { base, holes: saved.holeFeature.holes.map((hole) => ({ ...hole })) } } : {}
      })()
      : {}),
    ...(saved.threadFeature
      ? (() => {
        const base = savedToGeometry(saved.threadFeature.base)
        return base
          ? {
            threadFeature: {
              base,
              surfaces: saved.threadFeature.surfaces.map((surface) => ({ ...surface })),
              ...(saved.threadFeature.pitch !== undefined ? { pitch: saved.threadFeature.pitch } : {}),
              ...(saved.threadFeature.standard ? { standard: saved.threadFeature.standard } : {}),
            },
          }
          : {}
      })()
      : {}),
    ...(saved.recognition
      ? (() => {
        const base = savedToGeometry(saved.recognition.base)
        return base
          ? { recognition: { plate: { ...saved.recognition.plate }, features: saved.recognition.features.map((feature) => ({ ...feature })), base } }
          : {}
      })()
      : {}),
    ...(saved.sketchSource ? { sketchSource: saved.sketchSource } : {}),
    ...(features ? { features: features as ImportedMesh['features'] } : {}),
    ...(saved.edgeFeature && base
      ? {
        edgeFeature: {
          kind: saved.edgeFeature.kind,
          size: saved.edgeFeature.size,
          ...(saved.edgeFeature.angle !== undefined ? { angle: saved.edgeFeature.angle } : {}),
          edges: [...saved.edgeFeature.edges],
          ...(saved.edgeFeature.sizes ? { sizes: { ...saved.edgeFeature.sizes } } : {}),
          ...(saved.edgeFeature.sides ? { sides: { ...saved.edgeFeature.sides } } : {}),
          ...(saved.edgeFeature.build !== undefined ? { build: saved.edgeFeature.build } : {}),
          ...(saved.edgeFeature.holeRim ? {
            holeRim: true,
            holeRimType: saved.edgeFeature.holeRimType ?? 'countersink',
            holeRimSide: saved.edgeFeature.holeRimSide ?? 'top',
            holeRimDepth: saved.edgeFeature.holeRimDepth,
            holeRimRadius: saved.edgeFeature.holeRimRadius,
            rims: { ...(saved.edgeFeature.rims ?? {}) },
            rimOff: { ...(saved.edgeFeature.rimOff ?? {}) },
          } : {}),
          base,
        },
      }
      : {}),
    ...(saved.solidFeature
      ? (() => {
        const solidBase = savedToGeometry(saved.solidFeature.base)
        return solidBase
          ? { solidFeature: { kind: saved.solidFeature.kind, options: { ...saved.solidFeature.options }, base: solidBase } }
          : {}
      })()
      : {}),
  }
}

export function vertexCount(mesh: ImportedMesh): number {
  return mesh.geometry.getAttribute('position')?.count ?? 0
}
