import { describe, expect, it } from 'vitest'
import { buildFurnitureProject, railBays, railSpecs } from '../src/renderer/features/manufacturing/furnitureProjects'
import { FURNITURE_CATALOG, catalogProject } from '../src/renderer/features/manufacturing/furnitureCatalog'
import { FITTING_KINDS } from '../src/renderer/features/manufacturing/furnitureFittings'
import { fittingGlyph } from '../src/renderer/features/manufacturing/fittingIcons'
import { hardwareLines } from '../src/renderer/features/manufacturing/furnitureHardware'

/**
 * The three shop rules a catalogue of 200+ models has to obey:
 *
 * 1. A carcass 900 mm and wider gets a middle side when it carries shelves or a
 *    rod, because a shelf that wide sags under the plates, the books or the
 *    coats left on it. A plain drawer stack keeps one front per drawer.
 * 2. A wardrobe with a rod has no shelf under it, so a long coat actually
 *    hangs; a bay can carry one rod or two, and a split wardrobe can hang in
 *    one half only.
 * 3. A low unit standing on legs has its door handles vertical at the top,
 *    where the hand reaches, never horizontal at the bottom.
 */
const dividers = (kind: Parameters<typeof buildFurnitureProject>[0], options: Record<string, unknown>) =>
  buildFurnitureProject(kind, options).parts.filter((part) => part.role === 'divider')

describe('a wide carcass gets a middle side', () => {
  it('splits every cabinet 900 mm and wider, and leaves a 600 mm one alone', () => {
    for (const width of [900, 1000, 1200, 1800]) {
      const built = dividers('cabinet', { width, height: 720, depth: 560, doorCount: 2, shelfCount: 2 })
      expect(built, `${width} mm`).toHaveLength(1)
      expect(built[0].assembly.position[0]).toBeCloseTo(width / 2 - 9, 5)
    }
    expect(dividers('cabinet', { width: 600, height: 720, depth: 560, doorCount: 2, shelfCount: 2 })).toHaveLength(0)
    // A plain frame with no shelf, no rod and no drawer holds nothing up: no
    // middle side is added to it.
    expect(dividers('cabinet', { width: 1200, height: 720, depth: 560, shelfCount: 0, doorCount: 0, drawerCount: 0 })).toHaveLength(0)
  })

  it('respects an explicit divider layout, including an empty one', () => {
    const empty = dividers('cabinet', {
      width: 1200, height: 720, depth: 560, shelfCount: 2, dividerLayout: [],
    })
    expect(empty).toHaveLength(0)
    const one = dividers('cabinet', {
      width: 1400, height: 720, depth: 560, shelfCount: 2,
      dividerLayout: [{ id: 'd1', x: 400 }],
    })
    expect(one).toHaveLength(1)
    expect(one[0].assembly.position[0]).toBe(400)
  })

  it('keeps one full-width front per drawer in an ordinary chest', () => {
    const chest = buildFurnitureProject('chest', {
      width: 1400, height: 800, depth: 500, drawerCount: 4, shelfCount: 0,
    })
    const fronts = chest.parts.filter((part) => part.role === 'drawerFront')
    // A chest is ordered by its drawer count: four rows, one front each.
    expect(fronts).toHaveLength(4)
    expect(chest.parts.some((part) => part.role === 'divider')).toBe(false)
    const lines = hardwareLines({ parts: chest.parts, drawerSystem: chest.options.drawerSystem, handleType: chest.options.handleType })
    expect(lines.find((line) => line.key === 'drawerSystem')!.quantity).toBe(4)
    // One 1400 mm carcass splits into two columns only when the shop asks for it.
    const split = buildFurnitureProject('chest', {
      width: 1400, height: 800, depth: 500, drawerCount: 4, shelfCount: 0, columns: 2,
    })
    expect(split.parts.filter((part) => part.role === 'drawerFront')).toHaveLength(8)
    const middle = split.parts.find((part) => part.role === 'divider')!
    // Both faces of the middle side carry a row of runner screws.
    const slides = middle.features.filter((feature) => feature.kind === 'drawerSlide')
    expect(slides.map((feature) => feature.setup).sort()).toEqual(['side-left', 'side-right'])
    for (const front of split.parts.filter((part) => part.role === 'drawerFront')) expect(front.width).toBeLessThan(720)
  })
})

describe('hanging rails in a split wardrobe', () => {
  it('hangs one rod per bay by default and two rows when asked', () => {
    const single = buildFurnitureProject('wardrobe', { width: 1200, height: 2200, depth: 580, hangingRail: true })
    expect(railBays(single)).toHaveLength(2)
    expect(railSpecs(single)).toHaveLength(2)

    const twoRows = buildFurnitureProject('wardrobe', {
      width: 1200, height: 2200, depth: 580, hangingRail: true, hangingRailRows: 2,
    })
    const rails = railSpecs(twoRows)
    expect(rails).toHaveLength(4)
    const rows = rails.map((rail) => rail.row)
    expect(rows.filter((row) => row === 0)).toHaveLength(2)
    expect(rows.filter((row) => row === 1)).toHaveLength(2)
    // The lower rod hangs between the carcass bottom and the top rod, so both
    // rows take coats of the same length.
    const upper = rails.find((rail) => rail.row === 0)!.position[1]
    const lower = rails.find((rail) => rail.row === 1)!.position[1]
    expect(lower).toBeGreaterThan(80)
    expect(lower).toBeLessThan(upper - 600)
    // Every rod is a bought tube: four segments, eight flanges.
    const lines = hardwareLines({ parts: twoRows.parts, hangingRailLength: 2000, hangingRailSegments: rails.length })
    expect(lines.find((line) => line.key === 'hangingRail')!.quantity).toBe(4)
    expect(lines.find((line) => line.key === 'railHolder')!.quantity).toBe(8)
  })

  it('hangs in the half that needs it', () => {
    const project = buildFurnitureProject('wardrobe', {
      width: 1200, height: 2200, depth: 580, hangingRail: true, hangingRailBays: [1],
    })
    const rails = railSpecs(project)
    expect(rails).toHaveLength(1)
    expect(rails[0].bay).toBe(1)
    // The rod sits in the right-hand half, past the middle side.
    expect(rails[0].position[0]).toBeGreaterThan(591)
    const holes = project.parts.filter((part) => part.role === 'divider')
      .flatMap((part) => part.features.filter((feature) => feature.kind === 'railHolderHole'))
    // Three pilot holes on the right face of the middle side, none on the left.
    expect(holes).toHaveLength(3)
    // A full cabinet without a middle side hangs its rod across the whole span.
    const whole = buildFurnitureProject('wardrobe', { width: 600, height: 2200, depth: 580, hangingRail: true })
    expect(railSpecs(whole)).toHaveLength(1)
    expect(railSpecs(whole)[0].length).toBeGreaterThan(540)
  })

  it('takes the shelves out from under the rod', () => {
    const hanging = buildFurnitureProject('wardrobe', { width: 1200, height: 2200, depth: 580, hangingRail: true, shelfCount: 4 })
    expect(hanging.parts.filter((part) => part.role === 'shelf')).toHaveLength(0)
    // The same wardrobe without a rod keeps its four shelves.
    const shelved = buildFurnitureProject('wardrobe', { width: 1200, height: 2200, depth: 580, hangingRail: false, shelfCount: 4 })
    expect(shelved.parts.filter((part) => part.role === 'shelf')).toHaveLength(8)
  })
})

describe('handles on a low unit standing on legs', () => {
  it('puts a vertical pair at the top of a 750 mm unit on 150 mm legs', () => {
    const low = buildFurnitureProject('cabinet', {
      width: 1400, height: 750, depth: 450, doorCount: 3, plinthHeight: 0, legHeight: 150,
      handleType: 'bar', handleOrientation: 'vertical', handleOffset: 690, handleSpacing: 160,
    })
    const door = low.parts.find((part) => part.role === 'doorLeft')!
    const holes = door.features.filter((feature) => feature.kind === 'handleHole')
    expect(holes).toHaveLength(2)
    // Two holes one above the other — a vertical bar, not a horizontal one.
    expect(Math.abs(holes[0].x - holes[1].x)).toBeLessThan(0.01)
    expect(Math.abs(holes[0].y - holes[1].y)).toBeCloseTo(160, 5)
    // Both near the top of the front, where the hand finds them.
    for (const hole of holes) expect(hole.y).toBeLessThan(200)
  })

  it('keeps a plinth-standing kitchen door horizontal', () => {
    const base = buildFurnitureProject('kitchen', {
      width: 600, height: 820, depth: 560, doorCount: 1, plinthHeight: 100, legHeight: 100, shelfCount: 1,
      handleType: 'bar', longLowerHandle: false,
    })
    const door = base.parts.find((part) => part.role === 'doorLeft')!
    const holes = door.features.filter((feature) => feature.kind === 'handleHole')
    expect(holes).toHaveLength(2)
    expect(Math.abs(holes[0].y - holes[1].y)).toBeLessThan(0.01)
  })

  it('ships the catalogue models the same way', () => {
    const lowOnLegs = FURNITURE_CATALOG.filter((entry) => {
      const project = catalogProject(entry)
      const legs = Number(project.options.legHeight ?? 0)
      const plinth = Number(project.options.plinthHeight ?? 0)
      return legs > 0 && plinth === 0 && project.options.height <= 1000 && project.options.doorCount > 0
    })
    expect(lowOnLegs.length).toBeGreaterThan(3)
    for (const entry of lowOnLegs) {
      const project = catalogProject(entry)
      // The pulls are asked for a hand's width under the top of a low unit.
      expect(project.options.handleOffset, entry.id).toBeGreaterThanOrEqual(project.options.height - 60)
      const front = project.parts.find((part) => part.role === 'doorLeft' || part.role === 'doorRight')
      if (!front) continue
      const holes = front.features.filter((feature) => feature.kind === 'handleHole')
      if (!holes.length) continue
      // Both holes sit in the top half of the front, one above the other.
      for (const hole of holes) expect(hole.y, entry.id).toBeLessThan(front.height / 2)
      expect(Math.abs(holes[0].x - holes[1].x), entry.id).toBeLessThan(0.01)
    }
  })
})

describe('hardware list pictures', () => {
  it('draws every fitting type, and names the type of every line', () => {
    for (const kind of FITTING_KINDS) {
      const glyph = fittingGlyph(kind)
      expect(glyph.startsWith('<svg'), kind).toBe(true)
      expect(glyph).toContain('</svg>')
      expect(glyph.length, kind).toBeGreaterThan(120)
    }
    const kitchen = buildFurnitureProject('kitchen', { carcassTop: 'rails', railWidth: 80 })
    const lines = hardwareLines({
      parts: kitchen.parts,
      handleType: kitchen.options.handleType,
      hingeSystem: kitchen.options.hingeSystem,
      drawerSystem: kitchen.options.drawerSystem,
      connectorSystem: kitchen.options.connectorSystem,
      legHeight: kitchen.options.legHeight,
      plinthHeight: kitchen.options.plinthHeight,
    })
    expect(lines.length).toBeGreaterThan(4)
    for (const line of lines) {
      expect(line.kind, line.key).toBeTruthy()
      expect(fittingGlyph(line.kind)).toContain('<svg')
    }
  })
})
