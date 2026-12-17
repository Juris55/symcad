import { describe, expect, it } from 'vitest'
import { buildFurnitureProject } from '../src/renderer/features/manufacturing/furnitureProjects'
import {
  colorAllWood, colorWoodPart, isWoodMaterial, normalizeWoodColor, partWoodColor, resetWoodColors,
  setWoodColorMode, WOOD_COLOR_PRESETS,
} from '../src/renderer/features/manufacturing/furnitureColors'
import { partColor, previewBodyColor, projectGroupStyle } from '../src/renderer/features/manufacturing/furniturePreview'
import { assembledProjectGroups, projectBodies } from '../src/renderer/features/manufacturing/furnitureProjectGeometry'

describe('wood colours for furniture', () => {
  it('treats panel materials as wood and fittings as non-wood', () => {
    expect(isWoodMaterial('melamine')).toBe(true)
    expect(isWoodMaterial('solidOak')).toBe(true)
    expect(isWoodMaterial('mdf')).toBe(true)
    expect(isWoodMaterial('glass')).toBe(false)
    expect(isWoodMaterial('steel')).toBe(false)
    expect(isWoodMaterial('plastic')).toBe(false)
    expect(isWoodMaterial('')).toBe(false)
  })

  it('normalizes hex colours and rejects bad input', () => {
    expect(normalizeWoodColor('#ABC')).toBe('#aabbcc')
    expect(normalizeWoodColor(' #C99A5B ')).toBe('#c99a5b')
    expect(normalizeWoodColor('red')).toBeUndefined()
    expect(normalizeWoodColor(null)).toBeUndefined()
  })

  it('paints every wooden part one colour at once', () => {
    const piece = buildFurnitureProject('cabinet')
    const painted = colorAllWood(piece, '#3f3f46')
    expect(painted.options.woodColorMode).toBe('single')
    for (const part of painted.parts) {
      if (part.material === 'glass') continue
      expect(partColor(part, painted)).toBe('#3f3f46')
    }
    const style = projectGroupStyle(painted)
    expect(style.carcass.color).toBe('#3f3f46')
    expect(style.front.color).toBe('#3f3f46')
    expect(style.plinth.color).toBe('#3f3f46')
    expect(style.metal.color).not.toBe('#3f3f46')
    // The 3D look and the assembled scene groups use the same colour.
    const body = projectBodies(painted).find((entry) => entry.role === 'sideLeft')!
    expect(previewBodyColor(painted, body)).toBe('#3f3f46')
    const groups = assembledProjectGroups(painted)
    expect(groups.filter((group) => group.material === 'wood').every((group) => group.color === '#3f3f46')).toBe(true)
    // The metal group and the black plastic legs keep their own colours.
    expect(groups.find((group) => group.key === 'legs')?.material).toBe('plastic')
    expect(groups.find((group) => group.key === 'hardware')?.material).toBe('steel')
  })

  it('gives each wooden part its own colour', () => {
    const piece = buildFurnitureProject('cabinet')
    const side = piece.parts.find((part) => part.role === 'sideLeft')!
    const door = piece.parts.find((part) => part.role === 'doorLeft')!
    let next = colorWoodPart(piece, side.code, '#e6dfd3')
    next = colorWoodPart(next, door.code, '#7a5230')
    expect(next.options.woodColorMode).toBe('perPart')
    expect(partWoodColor(next.options, side)).toBe('#e6dfd3')
    expect(partWoodColor(next.options, door)).toBe('#7a5230')
    // A part with no chosen colour keeps its material finish.
    const shelf = next.parts.find((part) => part.role === 'top')!
    expect(partWoodColor(next.options, shelf)).toBeUndefined()
    // Two different colours become two groups under the same group key.
    const carcassGroups = assembledProjectGroups(next).filter((group) => group.key === 'carcass')
    expect(carcassGroups.some((group) => group.color === '#e6dfd3')).toBe(true)
    const frontGroups = assembledProjectGroups(next).filter((group) => group.key === 'fronts')
    expect(frontGroups).toHaveLength(2)
    const leftDoor = projectBodies(next).find((body) => body.key === door.code)!
    expect(previewBodyColor(next, leftDoor)).toBe('#7a5230')
  })

  it('switches modes and restores the material colours', () => {
    const piece = buildFurnitureProject('table')
    const single = setWoodColorMode(piece, 'single')
    expect(single.options.woodColor).toBe(WOOD_COLOR_PRESETS[3])
    expect(partColor(single.parts[0], single)).toBe(WOOD_COLOR_PRESETS[3])
    const part = setWoodColorMode(single, 'perPart')
    expect(part.options.woodColorMode).toBe('perPart')
    const reset = resetWoodColors(part)
    expect(reset.options.woodColorMode).toBe('material')
    expect(reset.options.partColors).toEqual({})
    expect(partColor(reset.parts[0], reset)).toBe(partColor(piece.parts[0], piece))
  })

  it('never recolours a non-wood part', () => {
    const kitchen = buildFurnitureProject('kitchen', { worktop: true, glassDoors: true })
    const door = kitchen.parts.find((part) => part.role === 'doorLeft' && part.material === 'glass')
    if (door) {
      const painted = colorAllWood(kitchen, '#1f2937')
      expect(partWoodColor(painted.options, door)).toBeUndefined()
      expect(partColor(door, painted)).not.toBe('#1f2937')
    }
  })
})
