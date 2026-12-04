import { describe, expect, it } from 'vitest'
import { buildFurnitureProject } from '../src/renderer/features/manufacturing/furnitureProjects'
import { FURNITURE_PRESETS, furniturePresetById } from '../src/renderer/features/manufacturing/furnitureParts'
import { sheetSimulation } from '../src/renderer/features/manufacturing/sheetSimulation'
import { defaultNestConfig, SHEET_SIZES, sheetStock } from '../src/renderer/features/manufacturing/nestPro'
import { DEFAULT_MACHINE } from '../src/renderer/features/manufacturing/toolpath'

describe('carcass top rails', () => {
  it('closes a base unit with two narrow rails instead of a full top', () => {
    const panel = buildFurnitureProject('kitchen')
    expect(panel.parts.some((part) => part.role === 'top')).toBe(true)

    const rails = buildFurnitureProject('kitchen', { carcassTop: 'rails', railWidth: 80 })
    expect(rails.parts.some((part) => part.role === 'top')).toBe(false)
    const front = rails.parts.find((part) => part.role === 'topRail')!
    const back = rails.parts.find((part) => part.role === 'topRailBack')!
    expect(front.nameKey).toBe('ui.part_rail_front')
    expect(back.nameKey).toBe('ui.part_rail_back')
    expect(front.height).toBe(80)
    expect(front.thickness).toBe(18)
    // The front rail closes the front edge the doors meet, the rear rail the
    // back edge where the back panel is fixed — never the other way round.
    expect(front.assembly.position[2]).toBe(560 - 80)
    expect(front.assembly.position[2] + front.assembly.size[2]).toBe(560)
    expect(back.assembly.position[2]).toBe(0)
    // The worktop screws down into both rails, the back panel into the rear one
    // through its rear edge.
    expect(front.features.some((feature) => feature.kind === 'dowel' && (feature.count ?? 1) > 1)).toBe(true)
    const backScrews = back.features.filter((feature) => feature.kind === 'dowel' && feature.diameter === 3)
    expect(backScrews.length).toBeGreaterThan(1)
    expect(backScrews.every((feature) => feature.setup === 'side-back')).toBe(true)
    expect(front.features.some((feature) => feature.kind === 'dowel' && feature.diameter === 3)).toBe(false)
  })

  it('stands the rails on edge when the shop asks for it', () => {
    const upright = buildFurnitureProject('kitchen', { carcassTop: 'rails', railWidth: 100, railState: 'upright' })
    const front = upright.parts.find((part) => part.role === 'topRail')!
    expect(front.nameKey).toBe('ui.part_rail_front_upright')
    expect(front.assembly.size[1]).toBe(100)
    expect(front.assembly.size[2]).toBe(18)
    // Standing on edge the rail still closes the front edge, 18 mm deep.
    expect(front.assembly.position[2]).toBe(560 - 18)
    // The worktop screws into the top edge of the standing rail, not its face.
    const pilots = front.features.filter((feature) => feature.kind === 'dowel' && feature.diameter === 4)
    expect(pilots.length).toBeGreaterThan(4)
    expect(pilots.every((feature) => feature.setup === 'side-front')).toBe(true)
  })

  it('clears the back panel and the partitions under the rails', () => {
    // A grooved back panel runs 14 mm in from the rear edge: the rear rail has
    // to start in front of it instead of cutting through it.
    const grooved = buildFurnitureProject('kitchen', { carcassTop: 'rails', railWidth: 80, backMount: 'grooved' })
    const rear = grooved.parts.find((part) => part.role === 'topRailBack')!
    const panel = grooved.parts.find((part) => part.role === 'back')!
    expect(rear.assembly.position[2]).toBeGreaterThanOrEqual(panel.assembly.position[2] + panel.assembly.size[2])

    // A standing rail hangs 100 mm under the worktop, so nothing inside the
    // carcass may run past its underside.
    const upright = buildFurnitureProject('kitchen', { carcassTop: 'rails', railWidth: 100, railState: 'upright' })
    const rail = upright.parts.find((part) => part.role === 'topRail')!
    const railBottom = rail.assembly.position[1]
    const divider = upright.parts.find((part) => part.role === 'divider')!
    expect(divider.assembly.position[1] + divider.assembly.size[1]).toBeLessThanOrEqual(railBottom)
    for (const shelf of upright.parts.filter((part) => part.role === 'shelf')) {
      expect(shelf.assembly.position[1] + shelf.assembly.size[1]).toBeLessThanOrEqual(railBottom)
    }
  })

  it('offers both rail blanks as part presets', () => {
    const ids = FURNITURE_PRESETS.map((preset) => preset.id)
    expect(ids).toContain('topRailFlat')
    expect(ids).toContain('topRailUpright')
    const flat = furniturePresetById('topRailFlat')
    expect(flat.height).toBeGreaterThanOrEqual(70)
    expect(flat.height).toBeLessThanOrEqual(100)
    expect(flat.features.some((feature) => feature.kind === 'dowel')).toBe(true)
    expect(furniturePresetById('topRailUpright').height).toBeGreaterThanOrEqual(70)
  })
})

describe('sheet simulation of the whole job', () => {
  it('nests every part on a 2800 × 2070 sheet and walks the tool over it', () => {
    const project = buildFurnitureProject('kitchen')
    const size = SHEET_SIZES.find((entry) => entry.id === 's2800x2070')!
    const config = defaultNestConfig(sheetStock(size, project.options.material, project.options.thickness))
    const plan = sheetSimulation(project, DEFAULT_MACHINE, config)

    expect(plan.sheets.length).toBeGreaterThan(0)
    expect(plan.nest.placements.length).toBeGreaterThan(10)
    expect(plan.steps.length).toBeGreaterThan(10)
    expect(plan.minutes).toBeGreaterThan(0)
    expect(plan.sheets.some((sheet) => sheet.parts.length > 1)).toBe(true)

    // Every step stays on the sheet it belongs to, including a quarter turn.
    for (const step of plan.steps) {
      const sheet = plan.sheets[step.sheetIndex]
      for (const point of [step.from, step.to]) {
        expect(point.x).toBeGreaterThanOrEqual(-1)
        expect(point.x).toBeLessThanOrEqual(sheet.width + 1)
        expect(point.y).toBeGreaterThanOrEqual(-1)
        expect(point.y).toBeLessThanOrEqual(sheet.height + 1)
      }
    }
  })
})
