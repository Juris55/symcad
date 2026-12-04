import { describe, expect, it } from 'vitest'
import { FURNITURE_PROJECTS } from '../src/renderer/features/manufacturing/furnitureProjects'
import { FURNITURE_SAMPLES, sampleProject } from '../src/renderer/features/manufacturing/furnitureSamples'
import {
  addFurnitureSamples, FURNITURE_SAMPLE_VERSION, loadFurnitureLibrary, sampleEntries, seedFurnitureLibrary, type LibraryStorage,
} from '../src/renderer/features/manufacturing/furnitureLibrary'

function memoryStore(initial?: string): LibraryStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  if (initial !== undefined) data.set('symcad.furnitureLibrary.v1', initial)
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value) },
  }
}

describe('furniture library samples', () => {
  it('ships one sample for every furniture category', () => {
    const kinds = FURNITURE_SAMPLES.map((sample) => sample.kind)
    expect(new Set(kinds).size).toBe(FURNITURE_PROJECTS.length)
    expect([...new Set(kinds)].sort()).toEqual(FURNITURE_PROJECTS.map((entry) => entry.id).sort())
    expect(kinds).toHaveLength(FURNITURE_PROJECTS.length + 2)
    expect(new Set(FURNITURE_SAMPLES.map((sample) => sample.id)).size).toBe(FURNITURE_SAMPLES.length)
    expect(new Set(FURNITURE_SAMPLES.map((sample) => sample.name)).size).toBe(FURNITURE_SAMPLES.length)
  })

  it('builds every sample into a real bill of parts', () => {
    for (const sample of FURNITURE_SAMPLES) {
      const project = sampleProject(sample)
      expect(project.parts.length).toBeGreaterThan(0)
      expect(project.parts.every((part) => part.width > 0 && part.height > 0 && part.quantity >= 1)).toBe(true)
      expect(new Set(project.parts.map((part) => part.code)).size).toBe(project.parts.length)
    }
  })

  it('offers the kitchen with bar handles and with the L profile', () => {
    const kitchens = FURNITURE_SAMPLES.filter((sample) => sample.kind === 'kitchen')
    expect(kitchens).toHaveLength(3)
    const bar = kitchens.find((sample) => sample.options.handleType === 'bar' && sample.options.width === 1800)!
    const profile = kitchens.find((sample) => sample.options.handleType === 'profile')!
    expect(bar).toBeTruthy()
    expect(profile.options.handleProfile).toBe('l49')
    expect(profile.options.longLowerHandle).toBe(true)
    // The L profile is a rail in the reveal under the worktop: the base fronts
    // stop 30 mm short of it and no rebate runs down the side panels.
    const fronts = (sample: typeof profile) => sampleProject(sample).parts
      .filter((part) => part.role === 'doorLeft' || part.role === 'doorRight')
    expect(fronts(profile)).toHaveLength(4)
    expect(fronts(bar)).toHaveLength(4)
    expect(fronts(bar)[0].height - fronts(profile)[0].height).toBe(12)
    const sides = sampleProject(profile).parts.filter((part) => part.role === 'sideLeft' || part.role === 'sideRight')
    expect(sides).toHaveLength(2)
    expect(sides.every((side) => side.features.every((feature) => feature.angle !== 90))).toBe(true)
  })

  it('seeds a first-run library once and never duplicates samples', () => {
    const store = memoryStore()
    const seeded = seedFurnitureLibrary(store)
    expect(seeded).toHaveLength(FURNITURE_SAMPLES.length)
    expect(loadFurnitureLibrary(store)).toHaveLength(FURNITURE_SAMPLES.length)
    seedFurnitureLibrary(store)
    expect(loadFurnitureLibrary(store)).toHaveLength(FURNITURE_SAMPLES.length)
    expect(addFurnitureSamples(store)).toHaveLength(FURNITURE_SAMPLES.length)
  })

  it('upgrades a sample saved before the wardrobe rail existed', () => {
    const store = memoryStore()
    const seeded = seedFurnitureLibrary(store)
    const wardrobe = seeded.find((entry) => entry.id === 'sample-wardrobe')!
    expect(wardrobe.options.hangingRail).toBe(true)
    // A library written by an older build has no hangingRail key at all.
    const stale = { ...wardrobe, options: { ...wardrobe.options, hangingRail: undefined } }
    store.setItem('symcad.furnitureLibrary.v1', JSON.stringify([stale]))
    const refreshed = seedFurnitureLibrary(store)
    expect(refreshed).toHaveLength(1)
    expect(refreshed[0].options.hangingRail).toBe(true)
    expect(refreshed[0].name).toBe(wardrobe.name)
  })

  it('keeps deleted samples deleted and adds only the missing ones', () => {
    const store = memoryStore('[]')
    expect(seedFurnitureLibrary(store)).toHaveLength(0)
    const first = sampleEntries()[0]
    store.setItem('symcad.furnitureLibrary.v1', JSON.stringify([first]))
    const merged = addFurnitureSamples(store)
    expect(merged).toHaveLength(FURNITURE_SAMPLES.length)
    expect(merged.filter((entry) => entry.id === first.id)).toHaveLength(1)
  })

  it('rebuilds a sample saved by an older builder generation', () => {
    const store = memoryStore()
    const seeded = seedFurnitureLibrary(store)
    const cabinet = seeded.find((entry) => entry.id === 'sample-cabinet')!
    // A row written by an older build carries the old builder generation and
    // the part list that generation produced.
    const stale = { ...cabinet, version: 1, parts: cabinet.parts.slice(0, 2) }
    store.setItem('symcad.furnitureLibrary.v1', JSON.stringify([stale]))
    const refreshed = seedFurnitureLibrary(store)
    expect(refreshed).toHaveLength(1)
    expect(refreshed[0].version).toBe(FURNITURE_SAMPLE_VERSION)
    expect(refreshed[0].parts.length).toBeGreaterThan(stale.parts.length)
    expect(refreshed[0].name).toBe(cabinet.name)
  })
})
