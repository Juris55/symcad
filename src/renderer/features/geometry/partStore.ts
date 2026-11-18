import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { defaultPart, updatePartDimension, type ParametricPart, type PartDimension } from './model'

interface PartState {
  part: ParametricPart
  documentName: string
  past: ParametricPart[]
  future: ParametricPart[]
  canUndo: boolean
  canRedo: boolean
  updateDimension: (field: PartDimension, value: number) => void
  setPart: (part: ParametricPart, options?: { history?: boolean }) => void
  setDocumentName: (name: string) => void
  undo: () => void
  redo: () => void
}

const historyLimit = 60

function withHistory(set: (partial: Partial<PartState>) => void, state: PartState, next: { part: ParametricPart }) {
  set({
    past: [...state.past, state.part].slice(-historyLimit),
    future: [],
    ...next,
    canUndo: true,
    canRedo: false,
  })
}

export const usePartStore = create<PartState>()(persist((set, get) => ({
  part: defaultPart,
  documentName: '',
  past: [],
  future: [],
  canUndo: false,
  canRedo: false,
  updateDimension: (field, value) => {
    const state = get()
    let nextPart: ParametricPart
    try {
      nextPart = updatePartDimension(state.part, field, value)
    } catch {
      return
    }
    if (nextPart === state.part) return
    withHistory(set, state, { part: nextPart })
  },
  setPart: (part, options) => {
    if (options?.history === false) {
      set({ part, past: [], future: [], canUndo: false, canRedo: false })
      return
    }
    withHistory(set, get(), { part })
  },
  setDocumentName: (documentName) => set({ documentName }),
  undo: () => {
    const state = get()
    const previous = state.past[state.past.length - 1]
    if (!previous) return
    set({
      past: state.past.slice(0, -1),
      future: [...state.future, state.part].slice(-historyLimit),
      part: previous,
      canUndo: state.past.length > 1,
      canRedo: true,
    })
  },
  redo: () => {
    const state = get()
    const next = state.future[state.future.length - 1]
    if (!next) return
    set({
      future: state.future.slice(0, -1),
      past: [...state.past, state.part].slice(-historyLimit),
      part: next,
      canUndo: true,
      canRedo: state.future.length > 1,
    })
  },
}), { name: 'symcad-part' }))
