import { describe, expect, it } from 'vitest'
import { buildFurnitureProject } from '../src/renderer/features/manufacturing/furnitureProjects'
import { hardwareLines } from '../src/renderer/features/manufacturing/furnitureHardware'
import { hardwareBoxes } from '../src/renderer/features/manufacturing/furnitureProjectGeometry'
import { WALL_BRACKET_MODELS, fittingById } from '../src/renderer/features/manufacturing/furnitureFittings'

/**
 * A wall unit does not stand on the floor: it hangs on a left and a right
 * cabinet hanger. The bill must name both halves with the maker's article, and
 * the 3D look must carry a metal body at each top corner so the shop can see
 * what is missing when a kitchen run is reviewed.
 */
describe('wall-cabinet hanging brackets', () => {
  it('catalogues a Blum left and right hanger', () => {
    expect(WALL_BRACKET_MODELS).toHaveLength(2)
    expect(WALL_BRACKET_MODELS.map((model) => model.brand)).toEqual(['Blum', 'Blum'])
    expect(WALL_BRACKET_MODELS.map((model) => model.model)).toEqual(['48N0510.03', '48N0510.04'])
    expect(WALL_BRACKET_MODELS[0].size).toContain('left')
    expect(WALL_BRACKET_MODELS[1].size).toContain('right')
    expect(new Set(WALL_BRACKET_MODELS.map((model) => model.id)).size).toBe(2)
    for (const model of WALL_BRACKET_MODELS) expect(model.kind).toBe('wallBracket')
  })

  it('orders one left and one right hanger for a kitchen with wall units', () => {
    const kitchen = buildFurnitureProject('kitchen')
    const lines = hardwareLines({ parts: kitchen.parts })
    const left = lines.find((line) => line.key === 'wallBracketLeft')
    const right = lines.find((line) => line.key === 'wallBracketRight')
    expect(left, 'left hanger').toBeTruthy()
    expect(right, 'right hanger').toBeTruthy()
    expect(left!.quantity).toBe(1)
    expect(right!.quantity).toBe(1)
    expect(left!.labelKey).toBe('ui.hw_wall_bracket_left')
    expect(right!.labelKey).toBe('ui.hw_wall_bracket_right')
    expect(fittingById(left!.fittingId!)?.model).toBe('48N0510.03')
    expect(fittingById(right!.fittingId!)?.model).toBe('48N0510.04')
    expect(left!.detail).toContain('130 kg')
  })

  it('adds the pair to a wall-mounted cabinet and not to a floor unit', () => {
    const wall = buildFurnitureProject('cabinet', { mount: 'wall' })
    const wallLines = hardwareLines({ parts: wall.parts, mount: wall.options.mount })
    expect(wallLines.some((line) => line.key === 'wallBracketLeft')).toBe(true)
    expect(wallLines.some((line) => line.key === 'wallBracketRight')).toBe(true)

    const floor = buildFurnitureProject('cabinet', { mount: 'floor' })
    const floorLines = hardwareLines({ parts: floor.parts, mount: floor.options.mount })
    expect(floorLines.some((line) => line.key === 'wallBracketLeft')).toBe(false)
  })

  it('draws the left and right hanger under the top panel', () => {
    const kitchen = buildFurnitureProject('kitchen')
    const boxes = hardwareBoxes(kitchen)
    const left = boxes.find((box) => box.nameKey === 'ui.hw_wall_bracket_left')
    const right = boxes.find((box) => box.nameKey === 'ui.hw_wall_bracket_right')
    expect(left, 'left hanger body').toBeTruthy()
    expect(right, 'right hanger body').toBeTruthy()
    expect(left!.role).toBe('hardware')
    // The hangers sit near the two side panels, inside the upper carcass.
    expect(left!.position[0]).toBeGreaterThanOrEqual(0)
    expect(right!.position[0] + right!.size[0]).toBeLessThanOrEqual(kitchen.options.width + 0.01)
    expect(left!.position[0]).toBeLessThan(right!.position[0])
    const top = kitchen.parts.find((part) => part.role === 'upperTop')!
    const topY = top.assembly.position[1]
    for (const box of [left!, right!]) {
      expect(box.position[1]).toBeLessThan(topY)
      expect(box.position[1] + box.size[1]).toBeGreaterThan(topY - 60)
    }
  })
})
