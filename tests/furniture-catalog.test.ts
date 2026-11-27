import { describe, expect, it } from 'vitest'
import { CATALOG_SECTIONS, FURNITURE_CATALOG, catalogCounts, catalogProject, catalogSection } from '../src/renderer/features/manufacturing/furnitureCatalog'
import { FURNITURE_PROJECTS } from '../src/renderer/features/manufacturing/furnitureProjects'

describe('furniture catalogue', () => {
  it('holds a full workshop range in ten trade sections', () => {
    expect(FURNITURE_CATALOG.length).toBeGreaterThanOrEqual(150)
    expect(CATALOG_SECTIONS).toHaveLength(10)
    const counts = catalogCounts()
    expect(Object.values(counts).reduce((sum, count) => sum + count, 0)).toBe(FURNITURE_CATALOG.length)
    for (const section of CATALOG_SECTIONS) {
      expect(catalogSection(section)).toHaveLength(counts[section])
      expect(counts[section]).toBeGreaterThan(0)
    }
    expect(new Set(FURNITURE_CATALOG.map((entry) => entry.id)).size).toBe(FURNITURE_CATALOG.length)
    expect(new Set(FURNITURE_CATALOG.map((entry) => entry.name)).size).toBe(FURNITURE_CATALOG.length)
    // Every model carries the real finish it is meant to be built in.
    expect(FURNITURE_CATALOG.filter((entry) => !entry.finish || !entry.options.material).map((entry) => entry.id)).toEqual([])
  })

  it('covers the whole kitchen cabinet programme', () => {
    const kitchen = catalogSection('kitchen')
    expect(kitchen.length).toBeGreaterThanOrEqual(60)
    const ids = new Set(kitchen.map((entry) => entry.id))
    // Base units in the standard widths, drawers, sink, hob, corners, wall and
    // tall units, appliance housings, islands and material variants.
    for (const required of [
      'base-cabinet-300', 'base-cabinet-400', 'base-cabinet-450', 'base-cabinet-500',
      'base-cabinet', 'base-cabinet-700', 'base-cabinet-800', 'base-cabinet-900',
      'base-cabinet-1000', 'base-cabinet-1200',
      'drawer-base-cabinet', 'base-cabinet-with-drawer', 'waste-sorting-cabinet',
      'sink-base-cabinet', 'sink-base-cabinet-900', 'hob-base-cabinet', 'dishwasher-cabinet',
      'blind-corner-cabinet-900', 'kitchen-island', 'kitchen-peninsula', 'breakfast-bar-cabinet',
      'base-cabinet-on-legs', 'tall-pantry-cabinet', 'tall-larder-cabinet', 'tall-broom-cabinet',
      'oven-housing', 'oven-and-microwave-housing', 'fridge-housing',
      'wall-cabinet', 'wall-cabinet-300', 'wall-cabinet-1200', 'wall-cabinet-glass-doors',
      'wall-cabinet-lift-up-door', 'open-wall-cabinet', 'wall-plate-rack', 'wall-corner-cabinet',
      'kitchen-run-white', 'kitchen-run-oak', 'kitchen-run-classic',
    ]) {
      expect(ids.has(required), required).toBe(true)
    }
    // More than one finish is on offer for the everyday units.
    const finishes = new Set(kitchen.map((entry) => entry.finish))
    expect(finishes.size).toBeGreaterThanOrEqual(4)
  })

  it('offers no upholstered furniture or chairs', () => {
    const names = FURNITURE_CATALOG.map((entry) => entry.name.toLowerCase())
    expect(names.some((name) => /dīvān|atpūtas krēsl|krēsl|ķebur|soft|sofa|chair/i.test(name))).toBe(false)
  })

  it('keeps the kitchen ranges separate: base and tall units carry no wall row', () => {
    const offenders = FURNITURE_CATALOG
      .filter((entry) => entry.kind === 'kitchen')
      .filter((entry) => /pamatkorpus|izlietnes|plīts|atvilkt|atkritumu|stūra|sala|pussala|brokastu|augstais|vīna|cepeškrāsns|ledusskapja|trauku|pieliekamais|slotu/i.test(entry.name))
      .filter((entry) => {
        const project = catalogProject(entry)
        return project.options.upperHeight > 0
      })
      .map((entry) => entry.id)
    expect(offenders).toEqual([])
  })

  it('only uses project kinds the project tab can build', () => {
    const kinds = new Set(FURNITURE_PROJECTS.map((entry) => entry.id))
    expect(FURNITURE_CATALOG.every((entry) => kinds.has(entry.kind))).toBe(true)
  })

  it('builds every model into a real, editable bill of parts', () => {
    for (const entry of FURNITURE_CATALOG) {
      const project = catalogProject(entry)
      expect(project.kind, entry.id).toBe(entry.kind)
      expect(project.parts.length, entry.id).toBeGreaterThan(0)
      expect(new Set(project.parts.map((part) => part.code)).size, entry.id).toBe(project.parts.length)
      expect(project.parts.every((part) => part.width > 0 && part.height > 0 && part.quantity >= 1), entry.id).toBe(true)
      expect(project.options.width, entry.id).toBeGreaterThan(200)
      expect(project.options.height, entry.id).toBeGreaterThan(200)
      expect(project.options.depth, entry.id).toBeGreaterThan(100)
    }
  })

  it('mounts wall units on the wall and leaves the floor clear', () => {
    const wallUnit = FURNITURE_CATALOG.find((entry) => entry.id === 'wall-cabinet')!
    expect(wallUnit).toBeTruthy()
    const project = catalogProject(wallUnit)
    expect(project.options.mount).toBe('wall')
    expect(project.options.plinthHeight).toBe(0)
    expect(project.parts.some((part) => part.role === 'plinth')).toBe(false)
    const body = project.parts.find((part) => part.role === 'sideLeft')!
    expect(body.assembly.position[1]).toBe(1400)
  })

  it('gives beds a headboard and benches a lower shelf where asked', () => {
    const bed = FURNITURE_CATALOG.find((entry) => entry.id === 'bunk-bed')!
    const bedParts = catalogProject(bed).parts
    expect(bedParts.some((part) => part.role === 'headboard')).toBe(true)
    // Four square corner posts; the ladder stiles also carry the bedPost role.
    expect(bedParts.filter((part) => part.role === 'bedPost' && part.assembly.size[0] === part.assembly.size[2])).toHaveLength(4)
    expect(bedParts.some((part) => part.nameKey === 'ui.part_guard')).toBe(true)
    const bench = FURNITURE_CATALOG.find((entry) => entry.id === 'workbench')!
    expect(catalogProject(bench).parts.some((part) => part.role === 'shelf')).toBe(true)
  })
})
