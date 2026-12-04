import { describe, expect, it } from 'vitest'
import {
  FURNITURE_LIBRARY_KEY, loadFurnitureLibrary, refreshStaleSamples, removeFurnitureFromLibrary,
  saveFurnitureToLibrary, type LibraryStorage,
} from '../src/renderer/features/manufacturing/furnitureLibrary'
import { buildFurnitureProject, FURNITURE_PROJECTS, type FurnitureProject } from '../src/renderer/features/manufacturing/furnitureProjects'

const memory = (): LibraryStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value) },
  }
}

const upperDoors = (project: FurnitureProject) => project.parts.filter((part) => part.role === 'upperDoorLeft' || part.role === 'upperDoorRight')

describe('finished furniture library', () => {
  it('saves the whole project, including manually edited parts', () => {
    const store = memory()
    const project = buildFurnitureProject('kitchen', { width: 1600 })
    const edited: FurnitureProject = {
      ...project,
      parts: project.parts.map((part, index) => index === 0
        ? { ...part, features: [...part.features, { id: 'my-hole', kind: 'dowel', x: 12, y: 34, diameter: 8, depth: 14 }], edgeBanding: { ...part.edgeBanding, front: 2 } }
        : part),
    }
    const saved = saveFurnitureToLibrary(edited, 'Virtuve 1600', store)
    expect(saved).toHaveLength(1)
    expect(saved[0].name).toBe('Virtuve 1600')
    expect(saved[0].savedAt).toBeGreaterThan(0)

    const loaded = loadFurnitureLibrary(store)
    expect(loaded).toHaveLength(1)
    expect(loaded[0].parts).toHaveLength(project.parts.length)
    const hole = loaded[0].parts[0].features.find((feature) => feature.id === 'my-hole')!
    expect(hole.diameter).toBe(8)
    expect(loaded[0].parts[0].edgeBanding.front).toBe(2)
    expect(store.data.has(FURNITURE_LIBRARY_KEY)).toBe(true)
  })

  it('updates the same entry when saved again and removes it', () => {
    const store = memory()
    const project = buildFurnitureProject('cabinet')
    const first = saveFurnitureToLibrary(project, 'Skapis', store)
    const id = first[0].id
    const second = saveFurnitureToLibrary({ ...project, options: { ...project.options, width: 900 } }, 'Skapis 900', store, id)
    expect(second).toHaveLength(1)
    expect(second[0].options.width).toBe(900)
    expect(second[0].id).toBe(id)
    expect(removeFurnitureFromLibrary(id, store)).toHaveLength(0)
    expect(loadFurnitureLibrary(store)).toHaveLength(0)
  })

  it('keeps several pieces newest first and survives a corrupt store', () => {
    const store = memory()
    saveFurnitureToLibrary(buildFurnitureProject('cabinet'), 'Pirmais', store)
    saveFurnitureToLibrary(buildFurnitureProject('chest'), 'Otrais', store)
    const list = loadFurnitureLibrary(store)
    expect(list).toHaveLength(2)
    expect(list[0].kind).toBe('chest')
    store.setItem(FURNITURE_LIBRARY_KEY, '{not json')
    expect(loadFurnitureLibrary(store)).toEqual([])
  })
})

describe('a saved sliding piece', () => {
  const slidingLeaves = (project: FurnitureProject) => project.parts
    .filter((part) => ['doorLeft', 'doorRight', 'upperDoorLeft', 'upperDoorRight'].includes(part.role))

  it('is rebuilt from its own options when it was saved with old leaves', () => {
    const store = memory()
    const project = buildFurnitureProject('cabinet', {
      doorStyle: 'sliding', doorCount: 2, width: 1200, height: 750, depth: 478,
    })
    const saved = saveFurnitureToLibrary(project, 'Skapis 1200 — bīdāmās durvis', store)
    const id = saved[0].id
    // A piece from a build that hung its leaves on hinges and never milled a
    // guide groove: exactly what the library kept and no drawing change repaired.
    const stale = saved.map((entry) => ({
      ...entry,
      parts: entry.parts.map((part) => ({ ...part, features: part.features.filter((feature) => feature.kind !== 'pocket') })),
    }))
    store.setItem(FURNITURE_LIBRARY_KEY, JSON.stringify(stale))

    const repaired = refreshStaleSamples(store)
    expect(repaired).toHaveLength(1)
    expect(repaired[0].id).toBe(id)
    expect(repaired[0].name).toBe('Skapis 1200 — bīdāmās durvis')
    const leaves = slidingLeaves(repaired[0])
    expect(leaves.length).toBeGreaterThanOrEqual(2)
    for (const leaf of leaves) {
      expect(leaf.features.some((feature) => feature.kind === 'hingeCup')).toBe(false)
      const pull = leaf.features.find((feature) => feature.kind === 'pocket')
      expect(pull, leaf.code).toBeTruthy()
      expect(pull!.width!).toBeGreaterThan(pull!.length!)
    }
    const top = repaired[0].parts.find((part) => part.role === 'top')!
    expect(top.features.filter((feature) => feature.kind === 'pocket' && feature.width === 12 && feature.depth === 10)).toHaveLength(2)
    // The repair is written back once, so the shop does not pay for it again.
    expect(loadFurnitureLibrary(store)[0].parts.some((part) => part.role === 'doorLeft')).toBe(true)
    expect(refreshStaleSamples(store)[0].savedAt).toBe(repaired[0].savedAt)
  })

  it('is rebuilt when its leaves were saved with the old face frame', () => {
    const store = memory()
    const project = buildFurnitureProject('cabinet', {
      doorStyle: 'sliding', doorCount: 2, width: 1200, height: 750, depth: 478,
    })
    const saved = saveFurnitureToLibrary(project, 'Skapis 1200 — bīdāmās durvis', store)
    // The leaves themselves are current, but the piece was saved by a builder
    // that still fixed four boards in front of them.
    const framed = saved.map((entry) => ({
      ...entry,
      parts: [
        ...entry.parts,
        {
          ...entry.parts[0],
          code: 'FRAME-1',
          nameKey: 'ui.part_door_frame',
          role: 'doorFrame' as const,
        },
      ],
    }))
    store.setItem(FURNITURE_LIBRARY_KEY, JSON.stringify(framed))

    const repaired = refreshStaleSamples(store)
    expect(repaired[0].parts.filter((part) => part.role === 'doorFrame')).toHaveLength(0)
    expect(refreshStaleSamples(store)[0].parts).toEqual(repaired[0].parts)
  })

  it('is rebuilt when a stored middle leaf was still named by its track', () => {
    const store = memory()
    const project = buildFurnitureProject('cabinet', {
      doorStyle: 'sliding', doorCount: 4, width: 2400, height: 2000, depth: 600,
    })
    const saved = saveFurnitureToLibrary(project, 'Skapis 2400 — bīdāmās durvis', store)
    // Everything else is current; only the middle leaf still carries the left
    // leaf's name, exactly as a piece stored before the row was named by place.
    const misnamed = saved.map((entry) => ({
      ...entry,
      parts: entry.parts.map((part) => (part.nameKey === 'ui.part_door_middle'
        ? { ...part, nameKey: 'ui.part_door_left' }
        : part)),
    }))
    store.setItem(FURNITURE_LIBRARY_KEY, JSON.stringify(misnamed))

    const repaired = refreshStaleSamples(store)
    expect(slidingLeaves(repaired[0]).map((leaf) => leaf.nameKey)).toEqual([
      'ui.part_door_left', 'ui.part_door_middle', 'ui.part_door_right',
    ])
    // Written back once: the next load has nothing to repair.
    expect(refreshStaleSamples(store)[0].parts).toEqual(repaired[0].parts)
  })

  it('leaves a hinged piece untouched', () => {
    const store = memory()
    saveFurnitureToLibrary(buildFurnitureProject('cabinet', { doorCount: 2 }), 'Skapis 800', store)
    const before = loadFurnitureLibrary(store)
    const after = refreshStaleSamples(store)
    expect(after[0].parts).toEqual(before[0].parts)
  })
})

describe('finished furniture presets', () => {
  it('includes hallway, shoe and coffee table samples', () => {
    for (const kind of ['hallway', 'shoe', 'coffee'] as const) {
      expect(FURNITURE_PROJECTS.some((entry) => entry.id === kind)).toBe(true)
      const project = buildFurnitureProject(kind)
      expect(project.parts.length).toBeGreaterThan(3)
      expect(new Set(project.parts.map((part) => part.code)).size).toBe(project.parts.length)
    }
    const coffee = buildFurnitureProject('coffee')
    expect(coffee.parts.some((part) => part.role === 'worktop')).toBe(true)
    expect(coffee.parts.filter((part) => part.role === 'leg')).toHaveLength(4)
    expect(coffee.parts.some((part) => part.role === 'shelf')).toBe(true)
  })
})

describe('handle-less wall cabinet overhang', () => {
  it('hangs the door 16 or 18 mm below the carcass', () => {
    const plain = buildFurnitureProject('kitchen', { handleType: 'none', upperOverhang: 0 })
    const over16 = buildFurnitureProject('kitchen', { handleType: 'none', upperOverhang: 16 })
    const over18 = buildFurnitureProject('kitchen', { handleType: 'none', upperOverhang: 18 })
    const base = upperDoors(plain)[0]
    const door16 = upperDoors(over16)[0]
    const door18 = upperDoors(over18)[0]
    expect(door16.height).toBeCloseTo(base.height + 16, 5)
    expect(door16.assembly.position[1]).toBeCloseTo(base.assembly.position[1] - 16, 5)
    expect(door18.height).toBeCloseTo(base.height + 18, 5)
  })

  it('ignores the overhang when the cabinet has handles', () => {
    const withBar = buildFurnitureProject('kitchen', { handleType: 'bar', upperOverhang: 18 })
    const plain = buildFurnitureProject('kitchen', { handleType: 'bar', upperOverhang: 0 })
    expect(upperDoors(withBar)[0].height).toBeCloseTo(upperDoors(plain)[0].height, 5)
  })
})
