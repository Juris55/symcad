import { create } from 'zustand'
import type { ThreadBore } from '../features/thread/types'

/**
 * Shared state of the "Thread" command while its dialog is open.
 *
 * The dialog lists the bores, the viewport draws a yellow circle for every one
 * and a click in either place toggles exactly that bore. Keeping the selection
 * here (instead of inside the dialog) is what lets the 3D view and the list act
 * as two views of the same mark.
 */
interface ThreadState {
  meshId: string | null
  bores: ThreadBore[]
  /** Bores explicitly left without a thread. */
  skipped: string[]
  /** Bore the pointer is on, so its circle can be highlighted. */
  hovered: string | null
  open: (meshId: string, bores: ThreadBore[]) => void
  close: () => void
  toggle: (id: string) => void
  selectAll: () => void
  clearAll: () => void
  setHovered: (id: string | null) => void
}

export const useThreadStore = create<ThreadState>((set) => ({
  meshId: null,
  bores: [],
  skipped: [],
  hovered: null,
  open: (meshId, bores) => set({
    meshId,
    bores,
    // A part that already carries a thread reopens with those holes marked;
    // a plain part opens with every circle off, so the user marks the holes
    // that need a thread instead of accidentally threading all of them.
    skipped: bores.filter((bore) => !bore.threaded).map((bore) => bore.id),
    hovered: null,
  }),
  close: () => set({ meshId: null, bores: [], skipped: [], hovered: null }),
  toggle: (id) => set((state) => ({
    skipped: state.skipped.includes(id)
      ? state.skipped.filter((entry) => entry !== id)
      : [...state.skipped, id],
  })),
  selectAll: () => set({ skipped: [] }),
  clearAll: () => set((state) => ({ skipped: state.bores.map((bore) => bore.id) })),
  setHovered: (hovered) => set({ hovered }),
}))
