import type { SavedSketch, SketchPicture, SketchPlane } from '../sketch/types'
import type { RecognizedFeature, RecognizedPlate } from '../mesh/recognize'
import type { PartConfiguration } from './configurations'
import type { AssemblyInfo } from '../assembly/tools'
import { sanitizeParameters, type UserParameter } from '../parameters/parameters'
import { sanitizeNamedViews, type NamedView } from '../view/views'
import { sanitizeDocumentMetadata, type DocumentMetadata } from '../export/documentMeta'

/** One drilled hole, millimetres from the part centre (x → width, z → depth). */
export interface PartHole {
  x: number
  z: number
  diameter: number
}

export interface ParametricPart {
  name: string
  width: number
  depth: number
  height: number
  holeDiameter: number
  holeSpacing: number
  material: string
  color: string
  /** Exact hole positions (from an AI drawing analysis or the builder);
   *  when present they replace the simple holeDiameter/holeSpacing pattern. */
  holes?: PartHole[]
}

export type PartDimension = 'width' | 'depth' | 'height' | 'holeDiameter' | 'holeSpacing'

export const defaultPart: ParametricPart = {
  name: 'Mounting plate',
  width: 84,
  depth: 62,
  height: 12,
  holeDiameter: 8,
  holeSpacing: 34,
  material: 'titanium',
  color: '#8d97a3',
}

const holeEdgeMargin = 1.5

/** Keep only plausible holes entirely inside the plate; impossible ones are
 *  dropped so a bad AI transcription can never make the part invalid. */
function sanitizeHoles(input: unknown, width: number, depth: number): PartHole[] {
  if (!Array.isArray(input)) return []
  const holes: PartHole[] = []
  for (const entry of input) {
    if (!entry || typeof entry !== 'object') continue
    const value = entry as Partial<PartHole>
    const x = typeof value.x === 'number' && Number.isFinite(value.x) ? value.x : 0
    const z = typeof value.z === 'number' && Number.isFinite(value.z) ? value.z : 0
    const diameter = typeof value.diameter === 'number' && Number.isFinite(value.diameter) ? value.diameter : 0
    if (diameter <= 0.05) continue
    const radius = diameter / 2
    if (diameter >= Math.min(width, depth) - holeEdgeMargin * 2) continue
    const maxX = width / 2 - radius - holeEdgeMargin
    const maxZ = depth / 2 - radius - holeEdgeMargin
    if (Math.abs(x) > maxX || Math.abs(z) > maxZ) continue
    holes.push({ x, z, diameter })
  }
  return holes
}

export function validatePart(input: unknown): ParametricPart {
  if (!input || typeof input !== 'object') throw new Error('Document has no valid part model.')
  const value = input as Partial<ParametricPart>
  const fields: PartDimension[] = ['width', 'depth', 'height', 'holeDiameter', 'holeSpacing']
  for (const field of fields) {
    if (typeof value[field] !== 'number' || !Number.isFinite(value[field]) || value[field]! <= 0 || value[field]! > 10000) {
      throw new Error(`Invalid part dimension: ${field}`)
    }
  }
  if (typeof value.name !== 'string' || typeof value.material !== 'string') {
    throw new Error('Part name or material is invalid.')
  }
  const holes = sanitizeHoles(value.holes, value.width!, value.depth!)
  // The simple two-hole pattern rule only applies when no exact hole list can
  // describe the plate; with holes the list itself is the geometry and a bad
  // transcription may not fail the whole AI result.
  if (holes.length === 0) {
    if (value.holeDiameter! >= Math.min(value.width!, value.depth!)) {
      throw new Error('Hole diameter must be smaller than the plate width and depth.')
    }
    if (value.holeSpacing! + value.holeDiameter! >= value.width!) {
      throw new Error('Hole spacing and diameter must fit within the plate width.')
    }
  }
  return {
    name: value.name.slice(0, 120),
    width: value.width!,
    depth: value.depth!,
    height: value.height!,
    holeDiameter: value.holeDiameter!,
    holeSpacing: value.holeSpacing!,
    material: value.material.slice(0, 120),
    color: typeof value.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color) ? value.color : '#8d97a3',
    ...(holes.length ? { holes } : {}),
  }
}

export function updatePartDimension(part: ParametricPart, field: PartDimension, value: number): ParametricPart {
  return validatePart({ ...part, [field]: value })
}

/** Raw attribute buffers of a geometry, base64 so a document stays JSON. */
export interface SavedGeometry {
  position: string
  normal?: string
  index?: string
}

/** A solid in the scene, including the geometry its edge feature was cut from. */
export interface SavedMesh {
  id: string
  name: string
  visible: boolean
  position: [number, number, number]
  rotation: [number, number, number]
  scale: [number, number, number]
  geometry: SavedGeometry
  color?: string
  material?: string
  /** Rendering opacity (0.05–1); values below 1 turn the body glass-like. */
  opacity?: number
  metalness?: number
  roughness?: number
  customMaterialId?: string
  generator?: { kind: string; params: Record<string, number>; meta?: Record<string, string> }
  features?: { id: string; kind: string; params: Record<string, number>; enabled?: boolean; model?: string }[]
  /** Built-in part label, re-rendered in every interface language. */
  labelKey?: string
  detail?: string
  /** Assembly tools: subassembly, flexible component and magnetic mate. */
  assemblyInfo?: AssemblyInfo
  /** Editable hole list; base geometry is saved so holes can be re-cut. */
  holeFeature?: { base: SavedGeometry; holes: import('../solid/features').HoleSpec[] }
  /** Thread feature on round surfaces, with the solid before the thread. */
  threadFeature?: {
    base: SavedGeometry
    surfaces: import('../thread/types').ThreadBore[]
    pitch?: number
    standard?: string
  }
  /** Recognized parametric features and the geometry they were measured from. */
  recognition?: { plate: RecognizedPlate; features: RecognizedFeature[]; base: SavedGeometry }
  /** A hinge united with a body: the body and where the hinge sat on it. */
  assembly?: {
    base: SavedGeometry
    position: [number, number, number]
    rotation: [number, number, number]
    scale: [number, number, number]
  }
  /** Sketch id + solid options, so an extruded part can be re-edited in place. */
  sketchSource?: { id: string; operation: string; depth?: number; start?: number; angle?: number; axis?: string; symmetric?: boolean }
  edgeFeature?: {
    kind: 'fillet' | 'chamfer'
    size: number
    angle?: number
    edges: string[]
    sizes?: Record<string, number>
    /** Per-edge outer/inner radius choice, keyed by edge id. */
    sides?: Record<string, 'outer' | 'inner'>
    /** Screw-head seat cut into the hole rims together with the edge feature. */
    holeRim?: boolean
    holeRimType?: 'countersink' | 'counterbore'
    holeRimSide?: 'top' | 'bottom' | 'both'
    holeRimDepth?: number
    /** Shared screw-head seat radius in millimetres. */
    holeRimRadius?: number
    rims?: Record<string, number>
    /** Hole mouths whose seat is switched off in the dialog, keyed by mouth id. */
    rimOff?: Record<string, boolean>
    /**
     * Geometry build that produced the mesh. A part saved by an older build is
     * rebuilt on Apply even when the settings look unchanged — otherwise a fix
     * to the seat/fillet geometry could never reach an already-applied part.
     */
    build?: number
    /** Original geometry, so the feature can be edited after reopening. */
    base: SavedGeometry
  }
  /** Draft/shell/thicken settings and the geometry before them, so they can be
   *  reopened and removed instead of disappearing after Apply. */
  solidFeature?: {
    kind: 'draft' | 'shell' | 'thicken'
    options: import('../solid/features').SolidFeatureOptions
    base: SavedGeometry
  }
}

export const SYMCAD_FORMAT_VERSION = 2

export interface SymCadDocument {
  format: 'symcad'
  version: typeof SYMCAD_FORMAT_VERSION
  name: string
  part: ParametricPart
  /** Sketches stored in the tree (optional for older documents). */
  sketches?: SavedSketch[]
  /** Solids in the scene (optional for older documents). */
  meshes?: SavedMesh[]
  /** False for a new document that starts with no demo body. */
  partVisible?: boolean
  /** ISO timestamp of the save (format 2). */
  savedAt?: string
  /** Build that wrote the file, for support and migrations (format 2). */
  appVersion?: string
  /** Part variations stored in the same file (optional). */
  configurations?: PartConfiguration[]
  /** Document-level display units and decimals (optional). */
  units?: { measurementUnit?: string; decimals?: number; angleDecimals?: number }
  /** Named user parameters driving generators and feature trees (optional). */
  parameters?: UserParameter[]
  /** Saved camera views (optional). */
  namedViews?: NamedView[]
  /** Design properties: part number, revision, author, organization, description, license. */
  metadata?: DocumentMetadata
}

/**
 * A document that cannot be opened, with a machine-readable reason so the UI
 * can explain it in the reader's language instead of showing raw JSON fields.
 */
export class SymCadDocumentError extends Error {
  code: 'not-json' | 'not-symcad' | 'too-new' | 'corrupt'
  constructor(code: SymCadDocumentError['code'], message: string) {
    super(message)
    this.name = 'SymCadDocumentError'
    this.code = code
  }
}

const SKETCH_PLANES: SketchPlane[] = ['xy', 'xz', 'yz']
const MAX_PICTURE_CHARS = 8_000_000

/** Keep a sketch picture only when it is a valid image data URL with sizes. */
function sanitizeSketchPicture(input: unknown): SketchPicture | undefined {
  if (!input || typeof input !== 'object') return undefined
  const value = input as Partial<SketchPicture>
  if (typeof value.dataUrl !== 'string' || !value.dataUrl.startsWith('data:image/') || value.dataUrl.length > MAX_PICTURE_CHARS) return undefined
  const width = Number(value.width)
  const height = Number(value.height)
  const mmWidth = Number(value.mmWidth)
  if (!(width > 0) || !(height > 0) || !Number.isFinite(mmWidth) || mmWidth <= 0) return undefined
  const opacity = typeof value.opacity === 'number' && Number.isFinite(value.opacity)
    ? Math.min(1, Math.max(0.05, value.opacity))
    : undefined
  return {
    dataUrl: value.dataUrl, width, height, mmWidth,
    ...(value.visible === false ? { visible: false } : {}),
    ...(opacity !== undefined ? { opacity } : {}),
  }
}

/** Keep only well-formed sketch entries so a broken file cannot crash the tree. */
function sanitizeSketches(input: unknown): SavedSketch[] {
  if (!Array.isArray(input)) return []
  const sketches: SavedSketch[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const value = item as Partial<SavedSketch>
    if (typeof value.id !== 'string' || typeof value.name !== 'string' || !Array.isArray(value.entities)) continue
    const picture = sanitizeSketchPicture(value.picture)
    sketches.push({
      id: value.id.slice(0, 80),
      name: value.name.slice(0, 80),
      plane: SKETCH_PLANES.includes(value.plane as SketchPlane) ? (value.plane as SketchPlane) : 'xz',
      offset: typeof value.offset === 'number' && Number.isFinite(value.offset) ? value.offset : 0,
      entities: value.entities as SavedSketch['entities'],
      dimensions: Array.isArray(value.dimensions) ? (value.dimensions as SavedSketch['dimensions']) : [],
      ...(picture ? { picture } : {}),
    })
  }
  return sketches
}

export function parseSymCadDocument(contents: string): SymCadDocument {
  let parsed: unknown
  try {
    parsed = JSON.parse(contents)
  } catch {
    throw new SymCadDocumentError('not-json', 'The file is not valid JSON.')
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new SymCadDocumentError('not-symcad', 'This file is not a SymCad document.')
  }
  const document = parsed as Partial<SymCadDocument> & { version?: unknown }
  if (document.format !== 'symcad' || typeof document.name !== 'string') {
    throw new SymCadDocumentError('not-symcad', 'Unsupported SymCad document format.')
  }
  const version = Number(document.version)
  if (!Number.isFinite(version) || version < 1) {
    throw new SymCadDocumentError('not-symcad', 'Unsupported SymCad document format.')
  }
  if (version > SYMCAD_FORMAT_VERSION) {
    throw new SymCadDocumentError('too-new', `The file was written by a newer SymCad (format ${version}).`)
  }
  try {
    // Format 1 stored the same fields without `savedAt`/`appVersion`; reading it
    // through this normaliser is the whole migration, so old designs keep opening.
    return {
      format: 'symcad',
      version: SYMCAD_FORMAT_VERSION,
      name: document.name.slice(0, 120),
      part: validatePart(document.part),
      sketches: sanitizeSketches(document.sketches),
      meshes: sanitizeMeshes(document.meshes),
      partVisible: document.partVisible !== false,
      savedAt: typeof document.savedAt === 'string' ? document.savedAt : undefined,
      appVersion: typeof document.appVersion === 'string' ? document.appVersion : undefined,
      configurations: sanitizeConfigurations(document.configurations),
      units: sanitizeUnits(document.units),
      parameters: sanitizeParameters(document.parameters),
      namedViews: sanitizeNamedViews(document.namedViews),
      metadata: sanitizeDocumentMetadata(document.metadata),
    }
  } catch (error) {
    if (error instanceof SymCadDocumentError) throw error
    throw new SymCadDocumentError('corrupt', String((error as Error)?.message ?? error))
  }
}

function sanitizeUnits(input: unknown): SymCadDocument['units'] | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined
  const raw = input as Record<string, unknown>
  const units: NonNullable<SymCadDocument['units']> = {}
  if (raw.measurementUnit === 'mm' || raw.measurementUnit === 'cm' || raw.measurementUnit === 'm' || raw.measurementUnit === 'in') units.measurementUnit = raw.measurementUnit
  if (typeof raw.decimals === 'number' && Number.isFinite(raw.decimals) && raw.decimals >= 0 && raw.decimals <= 6) units.decimals = Math.round(raw.decimals)
  if (typeof raw.angleDecimals === 'number' && Number.isFinite(raw.angleDecimals) && raw.angleDecimals >= 0 && raw.angleDecimals <= 4) units.angleDecimals = Math.round(raw.angleDecimals)
  return Object.keys(units).length ? units : undefined
}

/** Serialises a document in the current format (used by Save and autosave). */
export function serializeSymCadDocument(document: {
  name: string
  part: ParametricPart
  sketches?: SavedSketch[]
  meshes?: SavedMesh[]
  partVisible?: boolean
  appVersion?: string
  configurations?: PartConfiguration[]
  units?: SymCadDocument['units']
  parameters?: UserParameter[]
  namedViews?: NamedView[]
  metadata?: DocumentMetadata
}): string {
  const payload: SymCadDocument = {
    format: 'symcad',
    version: SYMCAD_FORMAT_VERSION,
    name: document.name,
    part: document.part,
    sketches: document.sketches,
    meshes: document.meshes,
    partVisible: document.partVisible,
    savedAt: new Date().toISOString(),
    appVersion: document.appVersion,
    configurations: document.configurations?.length ? document.configurations : undefined,
    units: document.units,
    parameters: document.parameters?.length ? document.parameters : undefined,
    namedViews: document.namedViews?.length ? document.namedViews : undefined,
    metadata: sanitizeDocumentMetadata(document.metadata),
  }
  return JSON.stringify(payload)
}

const isNumberTriple = (value: unknown): value is [number, number, number] =>
  Array.isArray(value) && value.length === 3 && value.every((entry) => typeof entry === 'number' && Number.isFinite(entry))

const isSavedGeometry = (value: unknown): value is { position: string; normal?: string; index?: string } => {
  if (!value || typeof value !== 'object') return false
  const geometry = value as { position?: unknown; normal?: unknown; index?: unknown }
  if (typeof geometry.position !== 'string' || !geometry.position) return false
  if (geometry.normal !== undefined && typeof geometry.normal !== 'string') return false
  if (geometry.index !== undefined && typeof geometry.index !== 'string') return false
  return true
}

/** Keep only well-formed solids, so a broken file cannot crash the scene. */
/** Configurations are optional data; drop anything that is not a usable entry. */
function sanitizeConfigurations(input: unknown): PartConfiguration[] | undefined {
  if (!Array.isArray(input)) return undefined
  const list: PartConfiguration[] = []
  for (const entry of input) {
    if (!entry || typeof entry !== 'object') continue
    const item = entry as Partial<PartConfiguration>
    if (typeof item.id !== 'string' || typeof item.name !== 'string' || !item.params || typeof item.params !== 'object') continue
    const params: Record<string, number> = {}
    for (const [key, value] of Object.entries(item.params)) {
      if (typeof value === 'number' && Number.isFinite(value)) params[key] = value
    }
    list.push({
      id: item.id,
      name: item.name.slice(0, 60),
      params,
      ...(item.meta && typeof item.meta === 'object' ? { meta: item.meta as Record<string, string> } : {}),
      ...(item.features && typeof item.features === 'object' ? { features: item.features } : {}),
      ...(typeof item.notes === 'string' ? { notes: item.notes } : {}),
    })
  }
  return list.length ? list : undefined
}

function sanitizeMeshes(input: unknown): SavedMesh[] {
  if (!Array.isArray(input)) return []
  const meshes: SavedMesh[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const value = item as Record<string, unknown>
    if (typeof value.id !== 'string' || typeof value.name !== 'string' || !isSavedGeometry(value.geometry)) continue
    const edge = value.edgeFeature as Record<string, unknown> | undefined
    const validEdge = edge && (edge.kind === 'fillet' || edge.kind === 'chamfer') && isSavedGeometry(edge.base)
    const solid = value.solidFeature as Record<string, unknown> | undefined
    const validSolid = solid
      && (solid.kind === 'draft' || solid.kind === 'shell' || solid.kind === 'thicken')
      && isSavedGeometry(solid.base)
      && solid.options && typeof solid.options === 'object'
    const hole = value.holeFeature as Record<string, unknown> | undefined
    const validHole = hole && isSavedGeometry(hole.base) && Array.isArray(hole.holes)
    const thread = value.threadFeature as Record<string, unknown> | undefined
    const validThread = thread && isSavedGeometry(thread.base) && Array.isArray(thread.surfaces)
    const recognition = value.recognition as Record<string, unknown> | undefined
    const validRecognition = recognition && isSavedGeometry(recognition.base)
      && recognition.plate && typeof recognition.plate === 'object'
      && Array.isArray(recognition.features)
    // A hinge united with a body keeps the body and where the hinge sat on it,
    // so the joint can still be rebuilt after the document is reopened.
    const assembly = value.assembly as Record<string, unknown> | undefined
    const validAssembly = assembly && isSavedGeometry(assembly.base)
      && isNumberTriple(assembly.position) && isNumberTriple(assembly.rotation) && isNumberTriple(assembly.scale)
    meshes.push({
      id: value.id.slice(0, 80),
      name: value.name.slice(0, 120),
      visible: value.visible !== false,
      position: isNumberTriple(value.position) ? value.position : [0, 0, 0],
      rotation: isNumberTriple(value.rotation) ? value.rotation : [0, 0, 0],
      scale: isNumberTriple(value.scale) ? value.scale : [1, 1, 1],
      geometry: value.geometry,
      color: typeof value.color === 'string' ? value.color : undefined,
      material: typeof value.material === 'string' ? value.material : undefined,
      opacity: typeof value.opacity === 'number' && Number.isFinite(value.opacity)
        ? Math.min(1, Math.max(0.05, value.opacity))
        : undefined,
      metalness: typeof value.metalness === 'number' && Number.isFinite(value.metalness)
        ? Math.min(1, Math.max(0, value.metalness))
        : undefined,
      roughness: typeof value.roughness === 'number' && Number.isFinite(value.roughness)
        ? Math.min(1, Math.max(0, value.roughness))
        : undefined,
      customMaterialId: typeof value.customMaterialId === 'string' ? value.customMaterialId.slice(0, 80) : undefined,
      generator: value.generator && typeof value.generator === 'object'
        ? value.generator as SavedMesh['generator']
        : undefined,
      edgeFeature: validEdge
        ? {
          kind: edge.kind as 'fillet' | 'chamfer',
          size: typeof edge.size === 'number' && Number.isFinite(edge.size) ? edge.size : 2,
          ...(typeof edge.angle === 'number' && Number.isFinite(edge.angle) ? { angle: edge.angle } : {}),
          edges: Array.isArray(edge.edges) ? edge.edges.filter((id): id is string => typeof id === 'string') : [],
          sizes: edge.sizes && typeof edge.sizes === 'object' ? edge.sizes as Record<string, number> : undefined,
          sides: edge.sides && typeof edge.sides === 'object' ? edge.sides as Record<string, 'outer' | 'inner'> : undefined,
          ...(edge.holeRim === true ? { holeRim: true } : {}),
          ...(edge.holeRimType === 'counterbore' || edge.holeRimType === 'countersink'
            ? { holeRimType: edge.holeRimType as 'counterbore' | 'countersink' }
            : {}),
          ...(edge.holeRimSide === 'bottom' || edge.holeRimSide === 'top' || edge.holeRimSide === 'both'
            ? { holeRimSide: edge.holeRimSide as 'top' | 'bottom' | 'both' }
            : {}),
          ...(typeof edge.holeRimDepth === 'number' && Number.isFinite(edge.holeRimDepth) ? { holeRimDepth: edge.holeRimDepth } : {}),
          ...(typeof edge.holeRimRadius === 'number' && Number.isFinite(edge.holeRimRadius) ? { holeRimRadius: edge.holeRimRadius } : {}),
          ...(edge.rims && typeof edge.rims === 'object' ? { rims: edge.rims as Record<string, number> } : {}),
          ...(edge.rimOff && typeof edge.rimOff === 'object' ? { rimOff: edge.rimOff as Record<string, boolean> } : {}),
          // The build stamp decides whether the heal may trust the stored per-edge
          // sides. Dropping it made every reopened part look like an old save:
          // outer "inner" choices were discarded and the tray rebuilt wrongly.
          ...(typeof edge.build === 'number' && Number.isFinite(edge.build) ? { build: edge.build } : {}),
          base: edge.base as SavedMesh['geometry'],
        }
        : undefined,
      solidFeature: validSolid
        ? {
          kind: solid.kind as 'draft' | 'shell' | 'thicken',
          options: solid.options as import('../solid/features').SolidFeatureOptions,
          base: solid.base as SavedMesh['geometry'],
        }
        : undefined,
      holeFeature: validHole
        ? {
          base: hole.base as SavedMesh['geometry'],
          holes: (hole.holes as import('../solid/features').HoleSpec[]).filter((entry) => entry && typeof entry === 'object'),
        }
        : undefined,
      threadFeature: validThread
        ? {
          base: thread.base as SavedMesh['geometry'],
          surfaces: (thread.surfaces as import('../thread/types').ThreadBore[]).filter((entry) => entry && typeof entry === 'object'),
          ...(typeof thread.pitch === 'number' && Number.isFinite(thread.pitch) ? { pitch: thread.pitch } : {}),
          ...(typeof thread.standard === 'string' ? { standard: thread.standard } : {}),
        }
        : undefined,
      recognition: validRecognition
        ? {
          plate: recognition.plate as RecognizedPlate,
          features: (recognition.features as RecognizedFeature[]).filter((entry) => entry && typeof entry === 'object'),
          base: recognition.base as SavedMesh['geometry'],
        }
        : undefined,
      assembly: validAssembly
        ? {
          base: assembly!.base as SavedMesh['geometry'],
          position: assembly!.position as [number, number, number],
          rotation: assembly!.rotation as [number, number, number],
          scale: assembly!.scale as [number, number, number],
        }
        : undefined,
      sketchSource: value.sketchSource && typeof value.sketchSource === 'object'
        ? value.sketchSource as SavedMesh['sketchSource']
        : undefined,
      features: Array.isArray(value.features) ? value.features as SavedMesh['features'] : undefined,
      labelKey: typeof value.labelKey === 'string' ? value.labelKey : undefined,
      detail: typeof value.detail === 'string' ? value.detail : undefined,
      assemblyInfo: value.assemblyInfo && typeof value.assemblyInfo === 'object'
        ? value.assemblyInfo as AssemblyInfo
        : undefined,
    })
  }
  return meshes
}
