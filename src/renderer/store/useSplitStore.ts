import { create } from 'zustand'
import type { SplitAxis } from '../features/mesh/boolean'

export type SplitOffset = [number, number, number]

/** How far each half moves away from the cut plane by default, in millimetres. */
export const SPLIT_DEFAULT_OFFSET = 5

/** Default offset vector: the chosen cut axis separates the two halves. */
export function splitDefaultOffset(axis: SplitAxis): SplitOffset {
  if (axis === 'x') return [SPLIT_DEFAULT_OFFSET, 0, 0]
  if (axis === 'y') return [0, SPLIT_DEFAULT_OFFSET, 0]
  return [0, 0, SPLIT_DEFAULT_OFFSET]
}

/**
 * The cutting plane the user drags in the viewport. The dialog and the 3D
 * plane both read this store, so moving either one moves the other.
 */
interface SplitState {
  meshId: string | null
  axis: SplitAxis
  /** Where the plane sits between the two ends of the mesh: 0..1. */
  ratio: number
  /** Distance each half moves away from the cut plane, in millimetres. */
  offset: SplitOffset
  open: (meshId: string) => void
  close: () => void
  setAxis: (axis: SplitAxis) => void
  setRatio: (ratio: number) => void
  setOffset: (axis: SplitAxis, value: number) => void
}

export const useSplitStore = create<SplitState>((set) => ({
  meshId: null,
  axis: 'x',
  ratio: 0.5,
  offset: splitDefaultOffset('x'),
  open: (meshId) => set((state) => ({ meshId, ratio: 0.5, offset: splitDefaultOffset(state.axis) })),
  close: () => set({ meshId: null }),
  setAxis: (axis) => set((state) => {
    // Follow the axis with the default offset until the user types their own
    // direction; then keep the typed vector.
    const previousDefault = splitDefaultOffset(state.axis)
    const untouched = state.offset.every((value, index) => Math.abs(value - previousDefault[index]) < 1e-9)
    return { axis, ...(untouched ? { offset: splitDefaultOffset(axis) } : {}) }
  }),
  setRatio: (ratio) => set({ ratio: Math.min(0.98, Math.max(0.02, ratio)) }),
  setOffset: (axis, value) => set((state) => {
    const next: SplitOffset = [...state.offset]
    const index = axis === 'x' ? 0 : axis === 'y' ? 1 : 2
    next[index] = Number.isFinite(value) ? Math.max(-10000, Math.min(10000, value)) : 0
    return { offset: next }
  }),
}))
