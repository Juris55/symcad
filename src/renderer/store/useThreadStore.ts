import { create } from 'zustand'
import type { ThreadBore } from '../features/thread/types'

/**
 * Shared state of the "Thread" command while its dialog is open.
 *
 * The dialog lists the round surfaces, the viewport draws a yellow circle for
 * every one and a click in either place toggles exactly that surface. Keeping
 * the selection here (instead of inside the dialog) is what lets the 3D view
 * and the list act as two views of the same mark.
 */
interface ThreadState {
  meshId: string | null
  bores: ThreadBore[]
  /** Surfaces explicitly left without a thread. */
  skipped: string[]
  /** Surface the pointer is on, so its circle can be highlighted. */
  hovered: string | null
  /** Chosen standard thread: `auto`, `custom` or `std:M80:6`. */
  standard: string
  /** Pitch field text in millimetres. */
  pitch: string
  open: (meshId: string, bores: ThreadBore[], saved?: { pitch?: number; standard?: string }) => void
  close: () => void
  toggle: (id: string) => void
  selectAll: () => void
  clearAll: () => void
  setHovered: (id: string | null) => void
  setStandard: (standard: string) => void
  setPitch: (pitch: string) => void
}

export const useThreadStore = create<ThreadState>((set) => ({
  meshId: null,
  bores: [],
  skipped: [],
  hovered: null,
  standard: 'auto',
  pitch: '',
  open: (meshId, bores, saved) => set({
    meshId,
    bores,
    // A part that already carries a thread reopens with exactly those surfaces
    // marked; a plain part starts with every round surface marked so a ring
    // can get its bore and outer wall in one Apply. Click a row or circle to
    // leave a surface plain.
    skipped: bores.some((bore) => bore.threaded)
      ? bores.filter((bore) => !bore.threaded).map((bore) => bore.id)
      : [],
    hovered: null,
    standard: saved?.standard ?? 'auto',
    pitch: saved?.pitch && saved.pitch > 0 ? String(saved.pitch) : '',
  }),
  close: () => set({ meshId: null, bores: [], skipped: [], hovered: null, standard: 'auto', pitch: '' }),
  toggle: (id) => set((state) => ({
    skipped: state.skipped.includes(id)
      ? state.skipped.filter((entry) => entry !== id)
      : [...state.skipped, id],
  })),
  selectAll: () => set({ skipped: [] }),
  clearAll: () => set((state) => ({ skipped: state.bores.map((bore) => bore.id) })),
  setHovered: (hovered) => set({ hovered }),
  setStandard: (standard) => set({ standard }),
  setPitch: (pitch) => set({ pitch }),
}))
