import { describe, expect, it } from 'vitest'
import { buildFurnitureProject } from '../src/renderer/features/manufacturing/furnitureProjects'
import {
  STANDARD_FEATURES, insertDividerPart, insertShelfParts, nextPartCode, partsOverlap, projectInterior,
  removeFeaturesOfKind, removePartAndSelect, standardFeatureFor, type StandardFeatureKind,
} from '../src/renderer/features/manufacturing/furnitureProjectEdits'

const shelfPositions = (parts: ReturnType<typeof buildFurnitureProject>['parts']) =>
  parts.filter((part) => part.role === 'shelf').map((part) => part.assembly.position[1]).sort((first, second) => first - second)

const hasOverlap = (parts: ReturnType<typeof buildFurnitureProject>['parts']) => {
  for (let first = 0; first < parts.length; first += 1) {
    for (let second = first + 1; second < parts.length; second += 1) {
      if (partsOverlap(parts[first], parts[second])) return `${parts[first].code} ↔ ${parts[second].code}`
    }
  }
  return ''
}

describe('furniture project part edits', () => {
  it('inserts a shelf at the requested height and count', () => {
    const project = buildFurnitureProject('cabinet', { width: 800, height: 720, depth: 560, shelfCount: 0, doorCount: 2 })
    const interior = projectInterior(project)
    const result = insertShelfParts(project, { positionMm: 300, count: 2 })
    expect(result.added).toHaveLength(2)
    expect(result.skipped).toBe(0)
    expect(result.parts).toHaveLength(project.parts.length + 2)
    expect(result.added[0].assembly.position[1]).toBe(300)
    const positions = shelfPositions(result.parts)
    expect(positions[0]).toBe(300)
    expect(positions[1]).toBeGreaterThan(300)
    for (const position of positions) {
      expect(position).toBeGreaterThanOrEqual(interior.floorY)
      expect(position + interior.thickness).toBeLessThanOrEqual(interior.ceilingY + 0.01)
    }
    // Every part keeps its own printed number.
    expect(new Set(result.parts.map((part) => part.code)).size).toBe(result.parts.length)
  })

  it('places shelves automatically in the free height and clamps a wild position', () => {
    const empty = buildFurnitureProject('cabinet', { width: 800, height: 720, depth: 560, shelfCount: 0, doorCount: 2 })
    const interior = projectInterior(empty)
    const auto = insertShelfParts(empty, { count: 3 })
    expect(auto.added).toHaveLength(3)
    for (const part of auto.added) {
      const y = part.assembly.position[1]
      expect(y).toBeGreaterThanOrEqual(interior.floorY)
      expect(y + part.assembly.size[1]).toBeLessThanOrEqual(interior.ceilingY + 0.01)
    }
    expect(hasOverlap(auto.parts)).toBe('')

    const clamped = insertShelfParts(empty, { positionMm: -500 })
    expect(clamped.added[0].assembly.position[1]).toBe(interior.floorY)
    const clampedTop = insertShelfParts(empty, { positionMm: 99999 })
    const topY = clampedTop.added[0].assembly.position[1]
    expect(topY + interior.thickness).toBeLessThanOrEqual(interior.ceilingY + 0.01)
  })

  it('avoids overlapping shelves on a repeated request', () => {
    const project = buildFurnitureProject('cabinet', { width: 800, height: 720, depth: 560, shelfCount: 0, doorCount: 2 })
    const first = insertShelfParts(project, { positionMm: 300 })
    const second = insertShelfParts({ ...project, parts: first.parts }, { positionMm: 300 })
    expect(first.added).toHaveLength(1)
    expect(second.added.length + second.skipped).toBeGreaterThanOrEqual(1)
    if (second.added.length) {
      expect(second.added[0].assembly.position[1]).not.toBe(300)
      // The old shelf and the new one are stacked, never in the same place.
      expect(partsOverlap(first.added[0], second.added[0])).toBe(false)
    }
    expect(hasOverlap(second.parts)).toBe('')
    expect(new Set(second.parts.map((part) => part.code)).size).toBe(second.parts.length)
  })

  it('inserts a partition at a requested X and clamps it to the carcass', () => {
    const project = buildFurnitureProject('cabinet', { width: 800, height: 720, depth: 560, shelfCount: 0, doorCount: 2 })
    const interior = projectInterior(project)
    const middle = insertDividerPart(project, { positionMm: 400 })
    expect(middle.skipped).toBe(false)
    expect(middle.added).toHaveLength(1)
    expect(middle.added[0].role).toBe('divider')
    expect(Math.abs(middle.added[0].assembly.position[0] - 400)).toBeLessThan(1)
    expect(middle.parts).toHaveLength(project.parts.length + 1)

    const right = insertDividerPart(project, { positionMm: 99999 })
    expect(right.skipped).toBe(false)
    const x = right.added[0].assembly.position[0]
    expect(x).toBeGreaterThanOrEqual(interior.minX)
    expect(x + right.added[0].assembly.size[0]).toBeLessThanOrEqual(interior.maxX + 0.01)

    const left = insertDividerPart(project, { positionMm: -400 })
    expect(left.added[0].assembly.position[0]).toBeGreaterThanOrEqual(interior.minX)
  })

  it('splits the shelves a new partition crosses and keeps the bodies apart', () => {
    const project = buildFurnitureProject('cabinet', {
      width: 1800, height: 720, depth: 560, shelfCount: 2, doorCount: 4,
    })
    expect(hasOverlap(project.parts)).toBe('')
    const before = project.parts.length
    const result = insertDividerPart(project, { positionMm: 600 })
    expect(result.skipped).toBe(false)
    expect(result.parts.length).toBeGreaterThan(before)
    const divider = result.added[0]
    expect(divider.role).toBe('divider')
    // The partition cut the old left shelves; no shelf body survives inside it.
    const crossers = result.parts.filter((part) => part.role === 'shelf' && partsOverlap(part, divider))
    expect(crossers).toHaveLength(0)
    expect(hasOverlap(result.parts)).toBe('')
    const dividers = result.parts.filter((part) => part.role === 'divider')
    for (let index = 0; index < dividers.length; index += 1) {
      for (let other = index + 1; other < dividers.length; other += 1) {
        expect(partsOverlap(dividers[index], dividers[other])).toBe(false)
      }
    }
  })

  it('removes a part, keeps the neighbours and unique codes', () => {
    const project = buildFurnitureProject('cabinet', { width: 800, height: 720, depth: 560, shelfCount: 2, doorCount: 2 })
    const target = project.parts[3]
    const result = removePartAndSelect(project.parts, target.code)
    expect(result.removed?.code).toBe(target.code)
    expect(result.parts).toHaveLength(project.parts.length - 1)
    expect(result.parts.some((part) => part.code === target.code)).toBe(false)
    expect(result.parts.some((part) => part.code === result.selectedCode)).toBe(true)
    expect(new Set(result.parts.map((part) => part.code)).size).toBe(result.parts.length)
    // The next inserted part can never reuse a code that is still on a shelf.
    const fresh = nextPartCode(result.parts)
    expect(result.parts.some((part) => part.code === fresh)).toBe(false)

    const unchanged = removePartAndSelect(project.parts, 'SK-99')
    expect(unchanged.removed).toBeNull()
    expect(unchanged.parts).toHaveLength(project.parts.length)
    expect(unchanged.selectedCode).toBe(project.parts[0].code)
  })

  it('builds standard fittings inside the selected part', () => {
    const project = buildFurnitureProject('cabinet', { width: 800, height: 720, depth: 560, shelfCount: 1, doorCount: 2 })
    const door = project.parts.find((part) => part.role === 'doorLeft')!
    const expectedKinds: Record<StandardFeatureKind, string> = {
      hingeCup: 'hingeCup', hingePlate: 'hingePlate', drawerSlide: 'drawerSlide',
      handleHole: 'handleHole', shelfPinRow: 'shelfPin', connector: 'dowel',
    }
    for (const entry of STANDARD_FEATURES) {
      const feature = standardFeatureFor(entry.kind, door)
      expect(STANDARD_FEATURES.some((candidate) => candidate.kind === entry.kind)).toBe(true)
      expect(feature.kind).toBe(expectedKinds[entry.kind])
      expect(feature.x).toBeGreaterThanOrEqual(0)
      expect(feature.x).toBeLessThanOrEqual(door.width)
      expect(feature.y).toBeGreaterThanOrEqual(0)
      expect(feature.y).toBeLessThanOrEqual(door.height)
      expect(feature.id).toContain(door.code)
    }
    // Even a small offcut keeps the fitting on the panel.
    const offcut = { ...door, width: 10, height: 10 }
    for (const entry of STANDARD_FEATURES) {
      const feature = standardFeatureFor(entry.kind, offcut)
      expect(feature.x).toBeGreaterThanOrEqual(0)
      expect(feature.x).toBeLessThanOrEqual(10)
      expect(feature.y).toBeGreaterThanOrEqual(0)
      expect(feature.y).toBeLessThanOrEqual(10)
    }
  })

  it('removes every feature of one kind', () => {
    const project = buildFurnitureProject('cabinet', { width: 800, height: 720, depth: 560, shelfCount: 1, doorCount: 2 })
    const shelf = project.parts.find((part) => part.role === 'shelf')!
    const withCups = {
      ...shelf,
      features: [standardFeatureFor('hingeCup', shelf), standardFeatureFor('hingeCup', shelf), standardFeatureFor('handleHole', shelf)],
    }
    expect(withCups.features.filter((feature) => feature.kind === 'hingeCup')).toHaveLength(2)
    const cleaned = removeFeaturesOfKind(withCups, 'hingeCup')
    expect(cleaned.features.some((feature) => feature.kind === 'hingeCup')).toBe(false)
    expect(cleaned.features.some((feature) => feature.kind === 'handleHole')).toBe(true)
    expect(cleaned.code).toBe(shelf.code)
  })
})
