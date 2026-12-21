import { create } from 'zustand'
import type * as THREE from 'three'
import type { FeatureOp } from '../features/geometry/featureTree'
import type { MeshRecognition } from '../features/mesh/recognize'
import type { AssemblyInfo } from '../features/assembly/tools'
import type { CameraPose } from '../features/view/views'

export type ActiveTool = 'orbit' | 'measure'
export type MeasureMode = 'distance' | 'angle' | 'planeAngle' | 'radius' | 'size'
export type ViewKind = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom' | 'isometric' | 'fit' | 'home' | 'zoomIn' | 'zoomOut'
export type ViewportMode = 'shaded' | 'wireframe' | 'ghost' | 'xray' | 'skeleton'
export type Coord3 = [number, number, number]

export interface ImportedMesh {
  id: string
  name: string
  geometry: THREE.BufferGeometry
  visible: boolean
  position: Coord3
  /** Degrees around each axis. */
  rotation: Coord3
  scale: Coord3
  /** Parametric generator, when the mesh was created from the ribbon. */
  generator?: { kind: string; params: Record<string, number>; meta?: Record<string, string> }
  /** Editable feature tree (base, shell, bosses, holes, pockets). */
  features?: FeatureOp[]
  /**
   * A hinge united with a body, kept editable: `base` is the body in world
   * scene units, and the transform is where the hinge sat on it. Changing the
   * hinge parameters rebuilds the union instead of editing dumb triangles.
   */
  assembly?: {
    base: THREE.BufferGeometry
    position: Coord3
    rotation: Coord3
    scale: Coord3
  }
  /**
   * Applied edge feature (fillet/chamfer). `base` keeps the geometry the
   * feature was cut from, so the command can be reopened and changed later.
   */
  edgeFeature?: {
    kind: 'fillet' | 'chamfer'
    /** Default size for the picked edges (mm). */
    size: number
    /** Chamfer angle in degrees (45 for a fillet). */
    angle?: number
    edges: string[]
    /** Per-edge size overrides, keyed by edge id. */
    sizes?: Record<string, number>
    /** Per-edge outer/inner radius choice, keyed by edge id. */
    sides?: Record<string, 'outer' | 'inner'>
    /** Screw-head seat cut into the hole rims together with this edge feature. */
    holeRim?: boolean
    /** 90° countersink for a flat-head screw, or a flat counterbore seat. */
    holeRimType?: 'countersink' | 'counterbore'
    /** Face(s) the seat is cut from. */
    holeRimSide?: 'top' | 'bottom' | 'both'
    /** Flat-seat depth (mm); a 90° countersink derives its depth from the radius. */
    holeRimDepth?: number
    /** Shared seat radius (mm), so editing it later rebuilds the seat. */
    holeRimRadius?: number
    /** Per-hole seat radii (mm), keyed by the same mouth id as the dialog. */
    rims?: Record<string, number>
    /** Hole mouths whose seat is switched off in the dialog. */
    rimOff?: Record<string, boolean>
    /** Geometry build that produced the mesh; an older one is rebuilt on Apply. */
    build?: number
    base: THREE.BufferGeometry
  }
  /** Draft/shell/thicken settings, with the geometry before them, so the
   * command can show the applied values and remove the feature again. */
  solidFeature?: {
    kind: 'draft' | 'shell' | 'thicken'
    options: import('../features/solid/features').SolidFeatureOptions
    base: THREE.BufferGeometry
  }
  /** Appearance: `color` is the rendered colour, `material` a preset id. */
  color?: string
  material?: string
  /** Rendering opacity (0.05–1); below 1 draws the body glass-like. */
  opacity?: number
  /** PBR overrides used by local-library materials. */
  metalness?: number
  roughness?: number
  /** Id of the local-library material last applied to this body. */
  customMaterialId?: string
  /** Assembly tools: subassembly, flexible component and magnetic mate. */
  assemblyInfo?: AssemblyInfo
  /** Editable hole list; `base` is the solid before any hole was cut. */
  holeFeature?: { base: THREE.BufferGeometry; holes: import('../features/solid/features').HoleSpec[] }
  /** Thread feature on round surfaces; `base` is the solid before threading. */
  threadFeature?: {
    base: THREE.BufferGeometry
    surfaces: import('../features/thread/types').ThreadBore[]
    pitch?: number
    standard?: string
  }
  /** Recognized plate, holes and pockets; edits rebuild geometry from `base`. */
  recognition?: MeshRecognition
  /** Built-in part label, re-rendered in every interface language. */
  labelKey?: string
  /** Size/detail suffix kept next to the translated label. */
  detail?: string
  /** Sketch the mesh was extruded from, so its sizes can be edited in place. */
  sketchSource?: { id: string; operation: string; depth?: number; start?: number; angle?: number; axis?: string; symmetric?: boolean }
}

function angleAtVertex(first: Coord3, vertex: Coord3, third: Coord3): number {
  const ax = first[0] - vertex[0]
  const ay = first[1] - vertex[1]
  const az = first[2] - vertex[2]
  const bx = third[0] - vertex[0]
  const by = third[1] - vertex[1]
  const bz = third[2] - vertex[2]
  const lengths = Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz)
  if (lengths === 0) return 0
  const cosine = (ax * bx + ay * by + az * bz) / lengths
  return (Math.acos(Math.min(1, Math.max(-1, cosine))) * 180) / Math.PI
}

/** Radius of the circle through three points (0 when they are collinear). */
function radiusThroughPoints(a: Coord3, b: Coord3, c: Coord3): number {
  const ab = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  const bc = Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2])
  const ca = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2])
  const s = (ab + bc + ca) / 2
  const areaSquared = s * (s - ab) * (s - bc) * (s - ca)
  if (areaSquared <= 1e-12) return 0
  return (ab * bc * ca) / (4 * Math.sqrt(areaSquared))
}

interface ToolState {
  tool: ActiveTool
  setTool: (tool: ActiveTool) => void
  measureMode: MeasureMode
  setMeasureMode: (mode: MeasureMode) => void
  coords: Coord3 | null
  setCoords: (coords: Coord3 | null) => void
  /** Picked points in the persistent (measure) mode. */
  measurePoints: Coord3[]
  measureDistance: number | null
  measureAngle: number | null
  /** Face normals picked in planeAngle mode. */
  measureNormals: Coord3[]
  /** Point on the last picked face, so the plane-angle badge sits on the part. */
  measureAnchor: Coord3 | null
  addMeasureNormal: (normal: Coord3, point: Coord3) => void
  measureRadius: number | null
  addMeasurePoint: (point: Coord3) => void
  clearMeasure: () => void
  /** Viewport action requests, consumed by the Viewport component. */
  viewRequest: { kind: ViewKind | 'pose'; n: number; pose?: CameraPose } | null
  requestView: (kind: ViewKind) => void
  requestPose: (pose: CameraPose) => void
  /** Scale bar readout computed by the viewport camera tracker. */
  scaleBar: { label: string; pixels: number } | null
  setScaleBar: (scaleBar: { label: string; pixels: number } | null) => void
  /** Camera angle readout (yaw, pitch, roll in degrees). */
  viewAngles: { yaw: number; pitch: number; roll: number } | null
  setViewAngles: (viewAngles: { yaw: number; pitch: number; roll: number } | null) => void
  viewportMode: ViewportMode
  setViewportMode: (mode: ViewportMode) => void
  /** Session-only: whether the generated parametric part is in the scene. */
  partVisible: boolean
  setPartVisible: (visible: boolean) => void
  referenceImage: string | null
  referenceOpacity: number
  referenceScale: number
  referenceVisible: boolean
  setReferenceImage: (image: string | null) => void
  setReferenceOpacity: (opacity: number) => void
  setReferenceScale: (scale: number) => void
  toggleReference: () => void
  /** Rendered frames per second, reported by the viewport. */
  fps: number
  setFps: (fps: number) => void
  /** 3D objects exposed by the viewport for export / fitting. */
  sceneObjects: THREE.Object3D[]
  registerSceneObject: (object: THREE.Object3D) => () => void
  viewportCanvas: HTMLCanvasElement | null
  setViewportCanvas: (canvas: HTMLCanvasElement | null) => void
  /** Magnetic mate mode: Alt hides the hovered or selected component's face. */
  mateMode: boolean
  setMateMode: (on: boolean) => void
  hoveredMeshId: string | null
  lastHoveredMeshId: string | null
  setHoveredMeshId: (id: string | null) => void
  altHidden: string[]
  hideAltFace: (id: string) => void
  showAltFace: (id: string) => void
  clearAltHidden: () => void
  /** Break view: an opaque band hides the middle of the model. */
  breakViewEnabled: boolean
  breakViewAxis: 'x' | 'y'
  setBreakViewEnabled: (enabled: boolean) => void
  setBreakViewAxis: (axis: 'x' | 'y') => void
}

export const useToolStore = create<ToolState>((set) => ({
  tool: 'orbit',
  setTool: (tool) => set({ tool, measurePoints: [], measureNormals: [], measureAnchor: null, measureDistance: null, measureAngle: null, measureRadius: null }),
  measureMode: 'distance',
  setMeasureMode: (measureMode) => set({ measureMode, tool: 'measure', measurePoints: [], measureNormals: [], measureAnchor: null, measureDistance: null, measureAngle: null, measureRadius: null }),
  coords: null,
  setCoords: (coords) => set({ coords }),
  measurePoints: [],
  measureDistance: null,
  measureAngle: null,
  measureRadius: null,
  measureNormals: [],
  measureAnchor: null,
  addMeasureNormal: (normal, point) => set((state) => {
    const next = [...state.measureNormals, normal]
    if (next.length > 2) return { measureNormals: [normal], measureAnchor: point, measureAngle: null }
    if (next.length === 2) {
      const [a, b] = next
      const lengthA = Math.hypot(a[0], a[1], a[2]) || 1
      const lengthB = Math.hypot(b[0], b[1], b[2]) || 1
      const dot = Math.abs((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (lengthA * lengthB))
      return { measureNormals: next, measureAnchor: point, measureAngle: Math.acos(Math.min(1, Math.max(-1, dot))) * 180 / Math.PI }
    }
    return { measureNormals: next, measureAnchor: point, measureAngle: null }
  }),
  addMeasurePoint: (point) => set((state) => {
    if (state.measureMode === 'planeAngle') return {}
    const next = [...state.measurePoints, point]
    if (state.measureMode === 'angle') {
      if (next.length > 3) return { measurePoints: [point], measureAngle: null }
      if (next.length === 3) return { measurePoints: next, measureAngle: angleAtVertex(next[0], next[1], next[2]) }
      return { measurePoints: next, measureAngle: null }
    }
    if (state.measureMode === 'radius') {
      if (next.length > 3) return { measurePoints: [point], measureRadius: null }
      if (next.length === 3) return { measurePoints: next, measureRadius: radiusThroughPoints(next[0], next[1], next[2]) }
      return { measurePoints: next, measureRadius: null }
    }
    // Size mode reads the bounding box of the selected body or the whole
    // assembly; a point pick has nothing to add.
    if (state.measureMode === 'size') return {}
    if (next.length > 2) return { measurePoints: [point], measureDistance: null }
    if (next.length === 2) {
      const [a, b] = next
      return { measurePoints: next, measureDistance: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) }
    }
    return { measurePoints: next }
  }),
  clearMeasure: () => set({ measurePoints: [], measureNormals: [], measureAnchor: null, measureDistance: null, measureAngle: null, measureRadius: null }),
  viewRequest: null,
  requestView: (kind) => set((state) => ({ viewRequest: { kind, n: (state.viewRequest?.n ?? 0) + 1 } })),
  requestPose: (pose) => set((state) => ({ viewRequest: { kind: 'pose', n: (state.viewRequest?.n ?? 0) + 1, pose } })),
  scaleBar: null,
  setScaleBar: (scaleBar) => set({ scaleBar }),
  viewAngles: null,
  setViewAngles: (viewAngles) => set({ viewAngles }),
  viewportMode: 'shaded',
  setViewportMode: (viewportMode) => set({ viewportMode }),
  partVisible: false,
  setPartVisible: (partVisible) => set({ partVisible }),
  referenceImage: null,
  referenceOpacity: 0.45,
  referenceScale: 1,
  referenceVisible: true,
  setReferenceImage: (referenceImage) => set({ referenceImage, referenceVisible: true }),
  setReferenceOpacity: (referenceOpacity) => set({ referenceOpacity }),
  setReferenceScale: (referenceScale) => set({ referenceScale }),
  toggleReference: () => set((state) => ({ referenceVisible: !state.referenceVisible })),
  fps: 0,
  setFps: (fps) => set({ fps }),
  sceneObjects: [],
  registerSceneObject: (object) => {
    set((state) => ({ sceneObjects: [...state.sceneObjects.filter((existing) => existing !== object), object] }))
    return () => set((state) => ({ sceneObjects: state.sceneObjects.filter((existing) => existing !== object) }))
  },
  viewportCanvas: null,
  setViewportCanvas: (viewportCanvas) => set({ viewportCanvas }),
  mateMode: false,
  setMateMode: (mateMode) => set(mateMode ? { mateMode } : { mateMode, hoveredMeshId: null, altHidden: [] }),
  hoveredMeshId: null,
  lastHoveredMeshId: null,
  setHoveredMeshId: (hoveredMeshId) => set(hoveredMeshId ? { hoveredMeshId, lastHoveredMeshId: hoveredMeshId } : { hoveredMeshId }),
  altHidden: [],
  hideAltFace: (id) => set((state) => ({ altHidden: state.altHidden.includes(id) ? state.altHidden : [...state.altHidden, id] })),
  showAltFace: (id) => set((state) => ({ altHidden: state.altHidden.filter((entry) => entry !== id) })),
  clearAltHidden: () => set({ altHidden: [] }),
  breakViewEnabled: false,
  breakViewAxis: 'x',
  setBreakViewEnabled: (breakViewEnabled) => set({ breakViewEnabled }),
  setBreakViewAxis: (breakViewAxis) => set({ breakViewAxis }),
}))

interface MeshState {
  meshes: ImportedMesh[]
  /** Snapshots of the meshes stack for undo/redo (geometry-changing steps). */
  past: ImportedMesh[][]
  future: ImportedMesh[][]
  addMesh: (mesh: ImportedMesh) => void
  updateMesh: (id: string, patch: Partial<Omit<ImportedMesh, 'id'>>) => void
  removeMesh: (id: string) => void
  setMeshes: (meshes: ImportedMesh[]) => void
  undo: () => ImportedMesh[] | null
  redo: () => ImportedMesh[] | null
  canUndo: () => boolean
  canRedo: () => boolean
  /** Drop both stacks: used right after a document is loaded into the scene. */
  clearHistory: () => void
}

const MESH_HISTORY_LIMIT = 40

/**
 * Import results live for the current session only (not persisted).
 *
 * Every geometry-changing step also snapshots the whole meshes stack, so a
 * solid feature, boolean or pattern can be undone with Ctrl+Z straight back to
 * the state the part was in before the command — which is what the undo row in
 * the part store already does for its own dimensions.
 */
export const useMeshStore = create<MeshState>((set, get) => ({
  meshes: [],
  past: [],
  future: [],
  addMesh: (mesh) => set((state) => ({
    past: [...state.past, state.meshes].slice(-MESH_HISTORY_LIMIT),
    future: [],
    meshes: [...state.meshes.filter((existing) => existing.id !== mesh.id), mesh],
  })),
  updateMesh: (id, patch) => {
    const structural = 'geometry' in patch
    // Any geometry change that is not a recognized-feature rebuild invalidates
    // the saved base: the panel would otherwise undo the edit it was built on.
    const keepRecognition = !structural || 'recognition' in patch
    set((state) => {
      const next = state.meshes.map((mesh) => (mesh.id === id
        ? { ...mesh, ...patch, ...(keepRecognition ? {} : { recognition: undefined }) }
        : mesh))
      return structural
        ? { past: [...state.past, state.meshes].slice(-MESH_HISTORY_LIMIT), future: [], meshes: next }
        : { meshes: next }
    })
  },
  removeMesh: (id) => set((state) => ({
    past: [...state.past, state.meshes].slice(-MESH_HISTORY_LIMIT),
    future: [],
    meshes: state.meshes.filter((mesh) => mesh.id !== id),
  })),
  setMeshes: (meshes) => set((state) => ({
    past: [...state.past, state.meshes].slice(-MESH_HISTORY_LIMIT),
    future: [],
    meshes,
  })),
  undo: () => {
    const { past, meshes, future } = get()
    if (!past.length) return null
    const previous = past[past.length - 1]
    set({
      past: past.slice(0, -1),
      future: [...future, meshes].slice(-MESH_HISTORY_LIMIT),
      meshes: previous,
    })
    return previous
  },
  redo: () => {
    const { past, meshes, future } = get()
    if (!future.length) return null
    const next = future[future.length - 1]
    set({
      future: future.slice(0, -1),
      past: [...past, meshes].slice(-MESH_HISTORY_LIMIT),
      meshes: next,
    })
    return next
  },
  canUndo: () => get().past.length > 0,
  canRedo: () => get().future.length > 0,
  clearHistory: () => set({ past: [], future: [] }),
}))
