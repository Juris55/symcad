import { describe, expect, it } from 'vitest'
import {
  HARDWARE_LIBRARY_KEY, fittingFeatures, loadHardwareLibrary, removeFitting, saveFitting,
  type FittingStorage,
} from '../src/renderer/features/manufacturing/hardwareLibrary'

const memory = (): FittingStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value) },
  }
}

describe('custom hardware library', () => {
  it('saves a fitting with the shop sizes and reloads it', () => {
    const store = memory()
    saveFitting({ name: 'Vadotnes skrūves', kind: 'drawerSlide', diameter: 4, depth: 12, count: 3, spacing: 96 }, store)
    const list = loadHardwareLibrary(store)
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ name: 'Vadotnes skrūves', diameter: 4, depth: 12, count: 3, spacing: 96 })
    expect(store.data.has(HARDWARE_LIBRARY_KEY)).toBe(true)
  })

  it('overwrites by id and removes', () => {
    const store = memory()
    const list = saveFitting({ name: 'Rafix', kind: 'minifix', diameter: 20, depth: 12.5, count: 1, spacing: 32 }, store)
    const id = list[0].id
    const updated = saveFitting({ id, name: 'Rafix 20', kind: 'minifix', diameter: 20, depth: 13, count: 1, spacing: 32 }, store)
    expect(updated).toHaveLength(1)
    expect(updated[0].depth).toBe(13)
    expect(removeFitting(id, store)).toHaveLength(0)
  })

  it('turns a fitting into spaced holes or one milling', () => {
    const holes = fittingFeatures({ id: 'f1', name: 'Padas', kind: 'shelfPin', diameter: 5, depth: 10, count: 4, spacing: 32 }, 37, 120)
    expect(holes).toHaveLength(4)
    expect(holes.map((hole) => hole.x)).toEqual([37, 69, 101, 133])
    expect(holes.every((hole) => hole.diameter === 5 && hole.depth === 10 && hole.y === 120)).toBe(true)

    const groove = fittingFeatures({ id: 'f2', name: 'Rieva', kind: 'groove', diameter: 6, depth: 8, count: 1, spacing: 32, length: 500, width: 6 }, 0, 40)
    expect(groove).toHaveLength(1)
    expect(groove[0]).toMatchObject({ kind: 'groove', x: 0, y: 40, length: 500, width: 6, depth: 8 })
  })

  it('reads an empty or broken store as no fittings', () => {
    const store = memory()
    expect(loadHardwareLibrary(store)).toEqual([])
    store.setItem(HARDWARE_LIBRARY_KEY, '[]broken')
    expect(loadHardwareLibrary(store)).toEqual([])
  })
})
