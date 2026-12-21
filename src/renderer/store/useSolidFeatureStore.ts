import { create } from 'zustand'
import type { BufferGeometry } from 'three'
import type { EdgeSide, MeshEdge } from '../features/solid/edges'
import type { HoleSide, SolidFeatureKind } from '../features/solid/features'

/**
 * State of the solid feature command while its dialog is open: which mesh and
 * edges are being treated and the live result shown in the viewport, so the
 * user sees the rounding/chamfer/draft before applying it.
 */
interface SolidFeatureState {
  kind: SolidFeatureKind | null
  meshId: string | null
  edges: MeshEdge[]
  selected: string[]
  /** Per-edge size override (mm), so one edge can be 10 mm and another 3 mm. */
  sizes: Record<string, number>
  /** Per-edge outer/inner choice, so an outside edge can take an inner cove. */
  sides: Record<string, EdgeSide>
  /**
   * True when the user pressed the global Ārējā/Iekšējā button. Newly picked
   * edges then inherit that choice; otherwise they take their natural side (a
   * cavity mouth is marked inner, an outside edge outer) so a single click on
   * "inner top edge" already carves the cove.
   */
  sideOverride: boolean
  /** Side forced by the last global Ārējā/Iekšējā press, for later picks. */
  overrideSide: EdgeSide | null
  /** True when the command runs on a hollow box; only its natural sides are supported. */
  shellPart: boolean
  /**
   * Chamfer "select through edges": one click picks the whole band the edge
   * belongs to (every rim edge at that height, or all vertical corners) instead
   * of only the segment under the cursor.
   */
  through: boolean
  setThrough: (through: boolean) => void
  /** Hole rim: countersink radius per hole mouth (mm), keyed by mouth id. */
  rims: Record<string, number>
  /** Hole mouths whose seat is switched off, keyed by mouth id. */
  rimOff: Record<string, boolean>
  /** Hole rim rows: every stored hole, or every detected sketch mouth. */
  mouths: Array<{ id: string; label: string; radius?: number; side?: 'top' | 'bottom'; x?: number; z?: number }>
  /** Rim row the cursor is on, so its hole is marked in the viewport. */
  hoveredMouth: string | null
  /** Edge under the cursor while the dialog is picking. */
  hovered: string | null
  /** Draft: picked faces, and a draft angle for each of them. */
  faces: string[]
  faceAngles: Record<string, number>
  preview: BufferGeometry | null
  /** Hole command: point clicked on the solid, in part-local mm from the centre. */
  holePoint: { x: number; z: number; y?: number; side?: HoleSide; from?: 'top' | 'bottom' } | null
  setHolePoint: (point: { x: number; z: number; y?: number; side?: HoleSide; from?: 'top' | 'bottom' } | null) => void
  open: (kind: SolidFeatureKind, meshId: string, edges: MeshEdge[], selected: string[], sizes?: Record<string, number>, sides?: Record<string, EdgeSide>) => void
  close: () => void
  setSelected: (ids: string[]) => void
  toggleSelected: (id: string, naturalSide?: EdgeSide) => void
  setSize: (id: string, size: number) => void
  setSizes: (sizes: Record<string, number>) => void
  setSides: (sides: Record<string, EdgeSide>) => void
  setSideOverride: (on: boolean, side?: EdgeSide) => void
  setSide: (id: string, side: EdgeSide) => void
  toggleSide: (id: string, fallback: EdgeSide) => void
  setRim: (id: string, size: number) => void
  setRims: (sizes: Record<string, number>) => void
  toggleRimOff: (id: string) => void
  setRimOff: (off: Record<string, boolean>) => void
  setHovered: (id: string | null) => void
  setHoveredMouth: (id: string | null) => void
  toggleFace: (face: string) => void
  setFaceAngle: (face: string, angle: number) => void
  setFaceAngles: (angles: Record<string, number>) => void
  setPreview: (geometry: BufferGeometry | null) => void
  /** Bumped when a seat switch asks for one fresh preview. */
  previewRequest: number
  requestPreview: () => void
}

/** Free GPU memory for a replaced preview after React has swapped the mesh. */
const disposePreviewLater = (geometry: BufferGeometry | null) => {
  if (!geometry) return
  window.setTimeout(() => { try { geometry.dispose() } catch { /* already disposed */ } }, 0)
}

/**
 * True when a mouth's seat is switched off. Records are keyed by the mouth's
 * rounded centre, so the same hole can be stored under a slightly different id
 * between sessions; anything within half a millimetre on the same face counts.
 */
export const rimOffFor = (rimOff: Record<string, boolean>, id: string): boolean => {
  if (rimOff[id]) return true
  const match = /^mouth-(-?\d+):(-?\d+)(?::(top|bottom))?$/.exec(id)
  if (!match) return false
  const x = Number(match[1]) / 1e3
  const z = Number(match[2]) / 1e3
  const side = match[3] ?? 'top'
  return Object.entries(rimOff).some(([key, value]) => {
    if (!value) return false
    const other = /^mouth-(-?\d+):(-?\d+)(?::(top|bottom))?$/.exec(key)
    return Boolean(other)
      && (other![3] ?? 'top') === side
      && Math.hypot(Number(other![1]) / 1e3 - x, Number(other![2]) / 1e3 - z) < 0.5
  })
}

export const useSolidFeatureStore = create<SolidFeatureState>((set) => ({
  kind: null,
  meshId: null,
  edges: [],
  selected: [],
  sizes: {},
  sides: {},
  sideOverride: false,
  overrideSide: null,
  shellPart: false,
  through: false,
  setThrough: (through) => set({ through }),
  rims: {},
  rimOff: {},
  mouths: [],
  hoveredMouth: null,
  hovered: null,
  faces: [],
  faceAngles: {},
  preview: null,
  previewRequest: 0,
  holePoint: null,
  setHolePoint: (holePoint) => set({ holePoint }),
  requestPreview: () => set((state) => ({ previewRequest: state.previewRequest + 1 })),
  open: (kind, meshId, edges, selected, sizes = {}, sides = {}) =>
    set((state) => {
      disposePreviewLater(state.preview)
      return {
        kind,
        meshId,
        edges,
        selected,
        sizes,
        sides,
        sideOverride: false,
        overrideSide: null,
        shellPart: false,
        through: false,
        rims: {},
        rimOff: {},
        mouths: [],
        hoveredMouth: null,
        hovered: null,
        // A draft starts on the whole part, so the first preview is never empty.
        faces: kind === 'draft' ? ['all'] : [],
        faceAngles: {},
        holePoint: null,
        preview: null,
      }
    }),
  close: () => set((state) => {
    disposePreviewLater(state.preview)
    return { kind: null, meshId: null, edges: [], selected: [], sizes: {}, sides: {}, sideOverride: false, overrideSide: null, shellPart: false, through: false, rims: {}, rimOff: {}, mouths: [], hoveredMouth: null, hovered: null, faces: [], faceAngles: {}, holePoint: null, preview: null }
  }),
  setSelected: (selected) => set({ selected }),
  toggleSelected: (id, naturalSide) => set((state) => {
    if (state.through) {
      const edge = state.edges.find((entry) => entry.id === id)
      if (edge) {
        // One band = a rim at one height, or all four vertical corners. A
        // second click on the same band clears it.
        const ys = edge.points.map((point) => point.y)
        const spread = Math.max(...ys) - Math.min(...ys)
        const mean = ys.reduce((sum, value) => sum + value, 0) / ys.length
        const band = state.edges.filter((other) => {
          const oys = other.points.map((point) => point.y)
          const ospread = Math.max(...oys) - Math.min(...oys)
          const omean = oys.reduce((sum, value) => sum + value, 0) / oys.length
          return spread > 1e-3 ? ospread > 1e-3 : ospread < 1e-3 && Math.abs(omean - mean) < 0.5
        }).map((entry) => entry.id)
        const allOn = band.length > 0 && band.every((entry) => state.selected.includes(entry))
        const selected = allOn
          ? state.selected.filter((entry) => !band.includes(entry))
          : [...new Set([...state.selected, ...band])]
        const sides = { ...state.sides }
        if (!allOn) {
          for (const entry of band) {
            if (sides[entry] === undefined) sides[entry] = naturalSide ?? (state.sideOverride && state.overrideSide ? state.overrideSide : 'outer')
          }
        }
        return { selected, sides }
      }
    }
    if (state.selected.includes(id)) return { selected: state.selected.filter((entry) => entry !== id) }
    // An explicit global side wins (including over a saved per-edge side);
    // otherwise a fresh edge keeps its natural side, so clicking the cavity
    // mouth directly carves the inner cove.
    const sides = state.sideOverride && state.overrideSide
      ? { ...state.sides, [id]: state.overrideSide }
      : naturalSide && state.sides[id] === undefined
        ? { ...state.sides, [id]: naturalSide }
        : state.sides
    return { selected: [...state.selected, id], sides }
  }),
  setSize: (id, size) => set((state) => ({ sizes: { ...state.sizes, [id]: size } })),
  setSizes: (sizes) => set({ sizes }),
  setSides: (sides) => set({ sides }),
  setSideOverride: (sideOverride, side) => set({
    sideOverride,
    ...(sideOverride && side ? { overrideSide: side } : { overrideSide: null }),
  }),
  setSide: (id, side) => set((state) => ({ sides: { ...state.sides, [id]: side } })),
  toggleSide: (id, fallback) => set((state) => ({ sides: { ...state.sides, [id]: (state.sides[id] ?? fallback) === 'outer' ? 'inner' : 'outer' } })),
  setRim: (id, size) => set((state) => ({ rims: { ...state.rims, [id]: size } })),
  setRims: (rims) => set({ rims }),
  /**
   * Switch one hole's seat circle.
   *
   * The same mouth can be stored under a slightly different id (a re-detection
   * rounds its centre a hair else) and `seatSkipped` matches the nearest record.
   * So the click decides from the *effective* state of the mouth — any record
   * within half a millimetre on the same face — and switching the seat back on
   * drops every such record instead of adding another "off" one. Without this a
   * stale record kept the seat off and the yellow circle seemed not to work.
   */
  toggleRimOff: (id) => set((state) => {
    const next: Record<string, boolean> = { ...state.rimOff }
    const match = /^mouth-(-?\d+):(-?\d+)(?::(top|bottom))?$/.exec(id)
    const side = match ? (match[3] ?? 'top') : null
    const x = match ? Number(match[1]) / 1e3 : 0
    const z = match ? Number(match[2]) / 1e3 : 0
    if (rimOffFor(next, id)) {
      // Switching ON: clear this mouth entirely (any id within half a mm).
      delete next[id]
      if (match) {
        for (const [key, value] of Object.entries(next)) {
          if (!value) { delete next[key]; continue }
          const other = /^mouth-(-?\d+):(-?\d+)(?::(top|bottom))?$/.exec(key)
          if (!other) continue
          if ((other[3] ?? 'top') !== side) continue
          if (Math.hypot(Number(other[1]) / 1e3 - x, Number(other[2]) / 1e3 - z) < 0.5) delete next[key]
        }
      }
    } else {
      next[id] = true
    }
    return { rimOff: next }
  }),
  setRimOff: (rimOff) => set({ rimOff: Object.fromEntries(Object.entries(rimOff).filter(([, off]) => off)) }),
  setHovered: (hovered) => set((state) => (state.hovered === hovered ? state : { hovered })),
  setHoveredMouth: (hoveredMouth) => set({ hoveredMouth }),
  toggleFace: (face) => set((state) => {
    const on = state.faces.includes(face)
    // "Whole part" is an alternative to picking single faces, not a companion.
    if (face === 'all') return { faces: on ? [] : ['all'] }
    const rest = state.faces.filter((entry) => entry !== face && entry !== 'all')
    return { faces: on ? rest : [...rest, face] }
  }),
  setFaceAngle: (face, angle) => set((state) => ({ faceAngles: { ...state.faceAngles, [face]: angle } })),
  setFaceAngles: (angles) => set({ faceAngles: angles }),
  setPreview: (preview) => set((state) => {
    if (state.preview && state.preview !== preview) disposePreviewLater(state.preview)
    return { preview }
  }),
}))

