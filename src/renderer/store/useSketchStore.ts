import { create } from 'zustand'
import i18n from '../i18n'
import type { SavedSketch, SketchDimension, SketchEntity, SketchPicture, SketchPlane, SketchSolidOperation, SketchTool } from '../features/sketch/types'

export interface SketchOptions {
  /** Polygon side count. */
  sides: number
  /** Gear profile tooth count. */
  teeth: number
  text: string
  textHeight: number
  /** Offset tool distance (mm). */
  offsetDistance: number
  /** Sketch fillet radius (mm). */
  filletRadius: number
  /** Round an outer (convex) or inner (concave) corner. */
  filletSide: 'outer' | 'inner'
  /** Apply a sketch fillet/chamfer to every corner of a profile. */
  allCorners: boolean
  /** Copies of the circular sketch pattern (including the original). */
  patternCount: number
  /** Spacing between copies of the linear sketch pattern (mm). */
  patternSpacing: number
  /** Mirror: how many selected holes to mirror; 0 mirrors the whole selection. */
  mirrorCount: number
  /** Extrude depth (mm). */
  depth: number
  /** Height above the sketch plane where the extrusion starts (mm). */
  start: number
  /** Revolve angle (degrees). */
  angle: number
  axis: 'x' | 'y'
  symmetric: boolean
  gridStep: number
  snapGrid: boolean
  snapEntity: boolean
}

interface Snapshot {
  entities: SketchEntity[]
  dimensions: SketchDimension[]
}

interface SketchState extends SketchOptions {
  active: boolean
  plane: SketchPlane
  /** Distance of the sketch plane from the origin along its normal, in mm. */
  offset: number
  tool: SketchTool
  entities: SketchEntity[]
  dimensions: SketchDimension[]
  /** Reference picture under the open sketch; saved with the sketch. */
  picture: SketchPicture | null
  selection: string[]
  /** When set, new entities become construction geometry. */
  construction: boolean
  solidOp: SketchSolidOperation | null
  past: Snapshot[]
  future: Snapshot[]
  /** Sketches kept in the document tree, reopenable for editing. */
  saved: SavedSketch[]
  /** The tree entry currently open in the workspace, if any. */
  activeId: string | null

  open: (tool?: SketchTool, plane?: SketchPlane) => void
  close: () => void
  /** Store the open sketch in the tree (create or update). */
  saveActive: () => void
  openSaved: (id: string) => void
  deleteSaved: (id: string) => void
  setSavedSketches: (list: SavedSketch[]) => void
  setTool: (tool: SketchTool) => void
  setPicture: (picture: SketchPicture | null) => void
  setPlane: (plane: SketchPlane) => void
  setOffset: (offset: number) => void
  setOption: <Key extends keyof SketchOptions>(key: Key, value: SketchOptions[Key]) => void
  addEntities: (entities: SketchEntity[], dimensions?: SketchDimension[]) => void
  replaceEntities: (entities: SketchEntity[]) => void
  /** Replace geometry and dimensions in one undo step (dimension driving). */
  replaceAll: (entities: SketchEntity[], dimensions: SketchDimension[]) => void
  setDimensions: (dimensions: SketchDimension[]) => void
  updateEntities: (ids: string[], update: (entity: SketchEntity) => SketchEntity) => void
  removeEntities: (ids: string[]) => void
  removeDimension: (id: string) => void
  select: (ids: string[]) => void
  toggleConstruction: () => void
  undo: () => void
  redo: () => void
  clearSketch: () => void
  /** Delete every saved sketch and discard the open sketch without saving it. */
  clearAll: () => void
  openSolid: (operation: SketchSolidOperation) => void
  closeSolid: () => void
  /** Monotonic zoom request counter: +1 zoom in, -1 zoom out. */
  zoomTicks: number
  /** Routed from the ribbon's zoom commands while a sketch is open. */
  zoomAction: (direction: 1 | -1) => void
  /** The mesh a reopened sketch should update when a solid is rebuilt. */
  solidLink: { meshId: string; operation: SketchSolidOperation } | null
}

const initialOptions: SketchOptions = {
  sides: 6,
  teeth: 20,
  text: 'TEXT',
  textHeight: 8,
  offsetDistance: 5,
  filletRadius: 4,
  filletSide: 'outer',
  allCorners: false,
  patternCount: 6,
  patternSpacing: 20,
  mirrorCount: 0,
  depth: 20,
  start: 0,
  angle: 360,
  axis: 'y',
  symmetric: false,
  gridStep: 1,
  snapGrid: true,
  snapEntity: true,
}

const snapshotOf = (state: SketchState): Snapshot => ({
  entities: state.entities.map((entity) => ({ ...entity })),
  dimensions: state.dimensions.map((dimension) => ({ ...dimension })),
})

const HISTORY_LIMIT = 60

export const useSketchStore = create<SketchState>((set, get) => ({
  ...initialOptions,
  active: false,
  plane: 'xz',
  offset: 0,
  tool: 'select',
  entities: [],
  dimensions: [],
  picture: null,
  selection: [],
  construction: false,
  solidOp: null,
  past: [],
  future: [],
  saved: [],
  activeId: null,

  zoomTicks: 0,
  zoomAction: (direction) => set((state) => ({ zoomTicks: state.zoomTicks + direction })),
  solidLink: null,

  open: (tool = 'select', plane) => set((state) => ({
    active: true,
    tool,
    plane: plane ?? state.plane,
    selection: [],
    picture: null,
    // A new sketch starts on its own plane and on the bed; the last part's
    // start height and plane offset must not silently lift the next body.
    start: 0,
    offset: 0,
  })),
  close: () => {
    get().saveActive()
    set({
      active: false, tool: 'select', selection: [], solidOp: null, solidLink: null,
      entities: [], dimensions: [], picture: null, activeId: null, past: [], future: [],
    })
  },

  saveActive: () => {
    const state = get()
    if (!state.entities.length && !state.dimensions.length && !state.picture) return
    const snapshot = {
      plane: state.plane,
      offset: state.offset,
      entities: state.entities.map((entity) => ({ ...entity })),
      dimensions: state.dimensions.map((dimension) => ({ ...dimension })),
      ...(state.picture ? { picture: { ...state.picture } } : {}),
    }
    if (state.activeId && state.saved.some((entry) => entry.id === state.activeId)) {
      set({ saved: state.saved.map((entry) => (entry.id === state.activeId ? { ...entry, ...snapshot, picture: snapshot.picture } : entry)) })
      return
    }
    const id = `sk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
    const number = state.saved.length + 1
    const name = i18n.t('ui.sketch_default_name', { n: number, defaultValue: `Sketch ${number}` })
    set({
      saved: [...state.saved, { id, name, ...snapshot }],
      activeId: id,
    })
  },

  openSaved: (id) => {
    const entry = get().saved.find((item) => item.id === id)
    if (!entry) return
    set({
      active: true,
      activeId: id,
      plane: entry.plane,
      offset: entry.offset,
      entities: entry.entities.map((entity) => ({ ...entity })),
      dimensions: entry.dimensions.map((dimension) => ({ ...dimension })),
      picture: entry.picture ? { ...entry.picture } : null,
      tool: 'select',
      selection: [],
      solidOp: null,
      past: [],
      future: [],
    })
  },

  deleteSaved: (id) => set((state) => ({
    saved: state.saved.filter((entry) => entry.id !== id),
    activeId: state.activeId === id ? null : state.activeId,
  })),

  setSavedSketches: (list) => set({ saved: list, activeId: null }),
  // Keep the selection: modify tools act on what was picked with Select.
  setTool: (tool) => set({ tool }),
  setPicture: (picture) => set({ picture }),
  setPlane: (plane) => set({ plane }),
  setOffset: (offset) => set({ offset }),
  setOption: (key, value) => set({ [key]: value } as Pick<SketchState, typeof key>),

  addEntities: (entities, dimensions = []) => set((state) => ({
    entities: [...state.entities, ...entities],
    dimensions: [...state.dimensions, ...dimensions],
    selection: entities.length ? entities.map((entity) => entity.id) : state.selection,
    past: [...state.past, snapshotOf(state)].slice(-HISTORY_LIMIT),
    future: [],
  })),

  replaceEntities: (entities) => set((state) => ({
    entities,
    past: [...state.past, snapshotOf(state)].slice(-HISTORY_LIMIT),
    future: [],
    selection: state.selection.filter((id) => entities.some((entity) => entity.id === id)),
  })),

  replaceAll: (entities, dimensions) => set((state) => ({
    entities,
    dimensions,
    selection: state.selection.filter((id) => entities.some((entity) => entity.id === id)),
    past: [...state.past, snapshotOf(state)].slice(-HISTORY_LIMIT),
    future: [],
  })),

  setDimensions: (dimensions) => set((state) => ({
    dimensions,
    past: [...state.past, snapshotOf(state)].slice(-HISTORY_LIMIT),
    future: [],
  })),

  updateEntities: (ids, update) => set((state) => ({
    entities: state.entities.map((entity) => (ids.includes(entity.id) ? update(entity) : entity)),
    past: [...state.past, snapshotOf(state)].slice(-HISTORY_LIMIT),
    future: [],
  })),

  removeEntities: (ids) => set((state) => ({
    entities: state.entities.filter((entity) => !ids.includes(entity.id)),
    // A dimension that lost its geometry is removed with it.
    dimensions: state.dimensions.filter((dimension) => !dimension.refs?.some((ref) => ids.includes(ref.entity))),
    selection: state.selection.filter((id) => !ids.includes(id)),
    past: [...state.past, snapshotOf(state)].slice(-HISTORY_LIMIT),
    future: [],
  })),

  removeDimension: (id) => set((state) => ({
    dimensions: state.dimensions.filter((dimension) => dimension.id !== id),
    past: [...state.past, snapshotOf(state)].slice(-HISTORY_LIMIT),
    future: [],
  })),

  select: (selection) => set({ selection }),
  toggleConstruction: () => set((state) => ({ construction: !state.construction })),

  undo: () => {
    const state = get()
    const previous = state.past[state.past.length - 1]
    if (!previous) return
    set({
      entities: previous.entities,
      dimensions: previous.dimensions,
      past: state.past.slice(0, -1),
      future: [...state.future, snapshotOf(state)].slice(-HISTORY_LIMIT),
      selection: [],
    })
  },

  redo: () => {
    const state = get()
    const next = state.future[state.future.length - 1]
    if (!next) return
    set({
      entities: next.entities,
      dimensions: next.dimensions,
      past: [...state.past, snapshotOf(state)].slice(-HISTORY_LIMIT),
      future: state.future.slice(0, -1),
      selection: [],
    })
  },

  clearSketch: () => set((state) => ({
    entities: [],
    dimensions: [],
    selection: [],
    past: [...state.past, snapshotOf(state)].slice(-HISTORY_LIMIT),
    future: [],
  })),

  clearAll: () => set({
    active: false,
    activeId: null,
    tool: 'select',
    selection: [],
    construction: false,
    solidOp: null,
    solidLink: null,
    entities: [],
    dimensions: [],
    picture: null,
    saved: [],
    past: [],
    future: [],
  }),

  openSolid: (operation) => set({ active: true, solidOp: operation }),
  closeSolid: () => set({ solidOp: null }),
}))
