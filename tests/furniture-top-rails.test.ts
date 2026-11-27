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
    // The rails sit at the front and the rear edge of the carcass.
    expect(front.assembly.position[2]).toBe(0)
    expect(back.assembly.position[2]).toBe(560 - 80)
    // The worktop screws down into the front rail, the back panel into the rear one.
    expect(front.features.some((feature) => feature.kind === 'dowel' && (feature.count ?? 1) > 1)).toBe(true)
    expect(back.features.some((feature) => feature.kind === 'dowel' && feature.diameter === 3)).toBe(true)
  })

  it('stands the rails on edge when the shop asks for it', () => {
    const upright = buildFurnitureProject('kitchen', { carcassTop: 'rails', railWidth: 100, railState: 'upright' })
    const front = upright.parts.find((part) => part.role === 'topRail')!
    expect(front.nameKey).toBe('ui.part_rail_front_upright')
    expect(front.assembly.size[1]).toBe(100)
    expect(front.assembly.size[2]).toBe(18)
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
