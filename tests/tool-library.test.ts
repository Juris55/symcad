import { afterEach, describe, expect, it, vi } from 'vitest'
import { allCamTools, camToolFromSpec } from '../src/renderer/features/manufacturing/cam'
import {
  addCustomTool, clearCustomTools, customTools, refreshCustomTools,
  drillForDiameter, isCustomTool, removeCustomTool, toolById, toolsFor,
  type ToolSpec,
} from '../src/renderer/features/manufacturing/toolLibrary'

const custom = (overrides: Partial<ToolSpec> = {}): ToolSpec => ({
  id: 'custom-21-test',
  number: 21,
  name: 'Ø10 spiral',
  kind: 'endmill',
  diameter: 10,
  flutes: 3,
  maxDepth: 8,
  rpm: [12000, 22000],
  feedPerTooth: 0.06,
  plungeFactor: 0.3,
  groups: ['panel', 'wood'],
  ...overrides,
})

afterEach(() => {
  clearCustomTools()
  vi.unstubAllGlobals()
})

describe('shop tool library', () => {
  it('adds a cutter and finds it by id', () => {
    addCustomTool(custom())
    expect(customTools()).toHaveLength(1)
    expect(isCustomTool('custom-21-test')).toBe(true)
    expect(toolById('custom-21-test').name).toBe('Ø10 spiral')
  })

  it('offers the custom cutter for a material and its kind', () => {
    addCustomTool(custom())
    const endmills = toolsFor('panel', 'endmill')
    expect(endmills.some((tool) => tool.id === 'custom-21-test')).toBe(true)
  })

  it('picks a custom drill for a matching hole', () => {
    addCustomTool(custom({ id: 'custom-30-drill10', number: 30, name: 'Ø10 brad point', kind: 'drill', diameter: 10 }))
    expect(drillForDiameter(10).id).toBe('custom-30-drill10')
  })

  it('removes only the shop tool and keeps the built-in library', () => {
    addCustomTool(custom())
    removeCustomTool('custom-21-test')
    expect(customTools()).toHaveLength(0)
    expect(isCustomTool('custom-21-test')).toBe(false)
    expect(toolById('custom-21-test').id).toBe('t1-comp6')
  })

  it('presents a shop cutter in the CAM tool list', () => {
    addCustomTool(custom())
    const cam = allCamTools()
    expect(cam.some((tool) => tool.id === 'custom-21-test')).toBe(true)
    expect(camToolFromSpec(custom({ kind: 'drill' })).kind).toBe('drill')
    expect(camToolFromSpec(custom()).kind).toBe('flat')
    expect(camToolFromSpec(custom({ kind: 'ballnose' })).kind).toBe('ball')
  })

  it('reloads the saved cutters from storage after a restart', () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, String(value)) },
      removeItem: (key: string) => { store.delete(key) },
    })
    clearCustomTools()
    addCustomTool(custom())
    // A fresh process reads localStorage again; the cache is dropped.
    refreshCustomTools()
    expect(customTools()).toHaveLength(1)
    expect(toolById('custom-21-test').name).toBe('Ø10 spiral')
    removeCustomTool('custom-21-test')
    expect(customTools()).toHaveLength(0)
  })
})
