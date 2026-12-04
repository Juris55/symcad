import { describe, expect, it } from 'vitest'
import { buildFurnitureProject } from '../src/renderer/features/manufacturing/furnitureProjects'
import { FURNITURE_CATALOG, catalogProject } from '../src/renderer/features/manufacturing/furnitureCatalog'
import { hardwareLines } from '../src/renderer/features/manufacturing/furnitureHardware'
import { formatDimension } from '../src/renderer/features/manufacturing/furnitureDimensions'
import {
  FITTING_KINDS, FITTING_MODELS, fittingById, fittingKindName, type FittingKind,
} from '../src/renderer/features/manufacturing/furnitureFittings'
import {
  assembledProjectGroups, hardwareBoxes, splitProjectGeometry,
} from '../src/renderer/features/manufacturing/furnitureProjectGeometry'
import {
  buildComposition, compositionHardwareLines, type CompositionUnit, type FurnitureComposition,
} from '../src/renderer/features/manufacturing/furnitureComposition'
import type { FurnitureProjectKind, ProjectOptions } from '../src/renderer/features/manufacturing/furnitureProjects'

/**
 * Sliding fronts run inside the carcass on grooved guides, not on hinges: the
 * Häfele 404.14.31x plastic guide (12 × 10 mm) is pressed into two grooves in
 * the top and bottom panels, and each leaf carries a vertical recessed pull.
 * These tests check the catalogue rows, the bill quantities, the composition
 * bill and the bodies the 3D look draws for the guides.
 */

const LANGUAGES = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const

const slidingWardrobe = (width = 1600, doorCount = 2) => buildFurnitureProject('wardrobe', {
  width, height: 2200, depth: 600, doorStyle: 'sliding', doorCount, plinthHeight: 0, legHeight: 0,
})

const makeUnit = (
  id: string, row: 'base' | 'upper', kind: FurnitureProjectKind, options: Partial<ProjectOptions>,
): CompositionUnit => ({ id, kind, row, options, x: 0, y: 0 })

describe('sliding-door running gear catalogue', () => {
  it('catalogues the three Häfele articles', () => {
    const expected: Array<{ id: string; kind: FittingKind; model: string; size: string }> = [
      { id: 'hafele-sliding-top-40419320', kind: 'slidingTop', model: '404.19.320', size: 'basic 12 kg · grey' },
      { id: 'hafele-sliding-bottom-40420340', kind: 'slidingBottom', model: '404.20.340', size: 'basic 12 kg · grey' },
      { id: 'hafele-sliding-guide-4041431', kind: 'slidingGuide', model: '404.14.31x', size: '3000 mm · 12 × 10 mm' },
    ]
    for (const entry of expected) {
      const model = fittingById(entry.id)
      expect(model, entry.id).toBeTruthy()
      expect(model!.brand).toBe('Häfele')
      expect(model!.kind).toBe(entry.kind)
      expect(model!.model).toBe(entry.model)
      expect(model!.size).toBe(entry.size)
    }
    expect(FITTING_MODELS.filter((model) => model.kind.startsWith('sliding'))).toHaveLength(3)
  })

  it('names the sliding fitting types in all eight languages', () => {
    for (const kind of ['slidingTop', 'slidingBottom', 'slidingGuide'] as const) {
      expect(FITTING_KINDS).toContain(kind)
      for (const language of LANGUAGES) {
        expect(fittingKindName(kind, language).trim().length, `${kind} ${language}`).toBeGreaterThan(2)
      }
      expect(LANGUAGES.filter((language) => fittingKindName(kind, language) !== fittingKindName(kind, 'en'))).toHaveLength(7)
    }
  })
})

describe('sliding-door hardware bill', () => {
  it('orders the 3 m guide stock and one pull per leaf', () => {
    const wardrobe = slidingWardrobe(1600)
    const lines = hardwareLines({ parts: wardrobe.parts, doorStyle: wardrobe.options.doorStyle, slidingWidth: 1600 })
    const byKey = Object.fromEntries(lines.map((line) => [line.key, line]))
    // Four runs in the top and bottom grooves (2 × 1.56 m) need three 3 m lengths.
    expect(byKey.slidingGuide.quantity).toBe(3)
    expect(byKey.slidingGuide.labelKey).toBe('ui.hw_sliding_guide')
    expect(byKey.slidingGuide.detail).toBe('3000 mm · 12 × 10')
    expect(byKey.slidingGuide.fittingId).toBe('hafele-sliding-guide-4041431')
    expect(byKey.slidingHandle.quantity).toBe(2)
    expect(byKey.slidingHandle.detail).toBe('40 × 300 mm')
    // Two leaves: four top fixators and four bottom rollers, the Häfele basic set.
    expect(byKey.slidingTop.quantity).toBe(4)
    expect(byKey.slidingTop.labelKey).toBe('ui.hw_sliding_top')
    expect(byKey.slidingTop.fittingId).toBe('hafele-sliding-top-40419320')
    expect(byKey.slidingBottom.quantity).toBe(4)
    expect(byKey.slidingBottom.labelKey).toBe('ui.hw_sliding_bottom')
    expect(byKey.slidingBottom.fittingId).toBe('hafele-sliding-bottom-40420340')
  })

  it('orders enough 3 m guides for a wide run and a pull for every leaf', () => {
    const wide = slidingWardrobe(3200)
    const wideLines = hardwareLines({ parts: wide.parts, doorStyle: 'sliding', slidingWidth: 3200 })
    expect(wideLines.find((line) => line.key === 'slidingGuide')!.quantity).toBe(5)
    const wideLeaves = wide.parts.filter((part) => part.role === 'doorLeft' || part.role === 'doorRight')
    expect(wideLeaves.length).toBeGreaterThanOrEqual(4)
    expect(wideLines.find((line) => line.key === 'slidingHandle')!.quantity).toBe(wideLeaves.length)
    const three = slidingWardrobe(2700, 3)
    expect(hardwareLines({ parts: three.parts, doorStyle: 'sliding', slidingWidth: 2700 })
      .find((line) => line.key === 'slidingGuide')!.quantity).toBe(4)
  })

  it('leaves hinged fronts without a sliding line', () => {
    const hinged = buildFurnitureProject('wardrobe', { doorCount: 2 })
    const lines = hardwareLines({ parts: hinged.parts, doorStyle: hinged.options.doorStyle })
    expect(lines.some((line) => line.key.startsWith('sliding'))).toBe(false)
    // A sliding run still orders its ordinary hinges from the wall row only.
    expect(lines.some((line) => line.key === 'hinge')).toBe(true)
  })
})

describe('sliding wall cabinets over a base run', () => {
  const kitchen = () => buildFurnitureProject('kitchen', {
    width: 2400, height: 820, depth: 560,
    doorStyle: 'sliding', upperDoorCount: 2, upperHeight: 720, upperDepth: 350,
    upperGap: 550, upperShelfCount: 1, shelfCount: 1, doorCount: 0,
  })

  it('fills the opening with leaves and keeps its shelves behind them', () => {
    const project = kitchen()
    const leaves = project.parts.filter((part) => part.role.startsWith('upperDoor'))
    expect(leaves.length).toBeGreaterThanOrEqual(2)
    // No face frame or outside rail: the leaves themselves close the carcass.
    expect(project.parts.filter((part) => part.role === 'doorFrame')).toHaveLength(0)
    const depth = project.options.upperDepth!
    const shelf = project.parts.find((part) => part.role === 'upperShelf')!
    const rear = Math.min(...leaves.map((leaf) => leaf.assembly.position[2]))
    expect(shelf.assembly.position[2] + shelf.assembly.size[2]).toBeLessThan(rear)
    for (const leaf of leaves) {
      expect(leaf.assembly.position[2] + leaf.assembly.size[2]).toBeLessThanOrEqual(depth - 1)
      const pull = leaf.features.find((feature) => feature.kind === 'pocket')!
      expect(pull.width!).toBeGreaterThan(pull.length!)
    }
  })

  it('shows a fractional leaf rounded to 0,1 mm but keeps the exact board', () => {
    const project = buildFurnitureProject('wardrobe', { width: 2400, doorStyle: 'sliding', doorCount: 4, depth: 600 })
    const leaf = project.parts.find((part) => part.role === 'doorLeft')!
    expect(Number.isInteger(leaf.width)).toBe(false)
    // One decimal with the shop's comma, whatever the run works out to.
    expect(formatDimension(leaf.width)).toBe(`${(Math.round(leaf.width * 10) / 10).toFixed(1).replace('.', ',')}`)
    expect(formatDimension(leaf.width)).toMatch(/^\d+,\d$/)
    // The board itself keeps every fraction: only the readout is rounded.
    expect(Math.round(leaf.width * 1000) / 1000).not.toBe(Math.round(leaf.width * 10) / 10)
  })

  it('names the middle leaf of a three-leaf row', () => {
    const upper = kitchen()
    const upperLeaves = upper.parts.filter((part) => part.role.startsWith('upperDoor'))
    expect(upperLeaves).toHaveLength(3)
    expect(upperLeaves.map((leaf) => leaf.nameKey)).toEqual([
      'ui.part_upper_door_left', 'ui.part_upper_door_middle', 'ui.part_upper_door_right',
    ])
    const base = buildFurnitureProject('cabinet', { width: 2400, doorStyle: 'sliding', doorCount: 4 })
    const baseLeaves = base.parts.filter((part) => part.role === 'doorLeft' || part.role === 'doorRight')
    expect(baseLeaves.map((leaf) => leaf.nameKey).filter((key) => key === 'ui.part_door_middle')).toHaveLength(1)
  })

  it('closes the opening edge to edge with no gap at the carcase', () => {
    const project = kitchen()
    const leaves = project.parts.filter((part) => part.role.startsWith('upperDoor'))
    const left = Math.min(...leaves.map((leaf) => leaf.assembly.position[0]))
    const right = Math.max(...leaves.map((leaf) => leaf.assembly.position[0] + leaf.width))
    // The run fills the inner width of the cupboard from side to side.
    const t = project.options.thickness
    expect(left).toBeCloseTo(t, 5)
    expect(right).toBeCloseTo(project.options.width - t, 5)
  })
})

describe('sliding-door 3D mechanism', () => {
  it('mills the two guide grooves and draws no rail across the opening', () => {
    const wardrobe = slidingWardrobe(1600)
    // The guide is pressed into the panel groove; a closed wardrobe shows no
    // outside rail, roller or fixator block on its face.
    const boxes = hardwareBoxes(wardrobe)
    expect(boxes.filter((box) => box.nameKey.startsWith('ui.hw_sliding_'))).toHaveLength(0)
    for (const role of ['top', 'bottom'] as const) {
      const panel = wardrobe.parts.find((part) => part.role === role)!
      const grooves = panel.features.filter((feature) => feature.kind === 'pocket')
      expect(grooves, role).toHaveLength(2)
      for (const groove of grooves) {
        expect(groove.length).toBe(panel.width)
        expect(groove.width).toBe(12)
        expect(groove.depth).toBe(10)
      }
    }
  })

  it('runs every leaf inside the carcass on a vertical recessed pull', () => {
    const wardrobe = slidingWardrobe(1600)
    const leaves = wardrobe.parts.filter((part) => part.role === 'doorLeft' || part.role === 'doorRight')
    expect(leaves.length).toBeGreaterThanOrEqual(2)
    const depth = wardrobe.options.depth
    for (const leaf of leaves) {
      // The leaf, not a front fixed outside it.
      expect(leaf.assembly.position[2] + leaf.assembly.size[2]).toBeLessThanOrEqual(depth - 1)
      expect(leaf.features.some((feature) => feature.kind === 'handleHole')).toBe(false)
      const pocket = leaf.features.find((feature) => feature.kind === 'pocket')!
      expect(pocket).toBeTruthy()
      expect(pocket.width!).toBeGreaterThan(pocket.length!)
      expect(pocket.length!).toBeLessThanOrEqual(leaf.width / 2)
      expect(pocket.depth!).toBeGreaterThanOrEqual(10)
    }
    // The two pulls sit either side of the middle seam, each wholly on its own
    // leaf, so neither grip is buried under the neighbour.
    const grips = leaves.map((leaf) => {
      const pocket = leaf.features.find((feature) => feature.kind === 'pocket')!
      return {
        start: leaf.assembly.position[0] + pocket.x,
        end: leaf.assembly.position[0] + pocket.x + (pocket.length ?? 0),
        z: leaf.assembly.position[2],
      }
    }).sort((first, second) => first.start - second.start)
    expect(grips[1].start).toBeGreaterThanOrEqual(grips[0].end)
    for (const leaf of leaves) {
      const pocket = leaf.features.find((feature) => feature.kind === 'pocket')!
      const centre = pocket.x + (pocket.length ?? 0) / 2
      // Clear of both edges by at least the pocket width, so the grip stays
      // inside the leaf and does not run into the neighbour.
      expect(centre).toBeGreaterThan((pocket.length ?? 0) / 2)
      expect(centre).toBeLessThan(leaf.width - (pocket.length ?? 0) / 2)
    }
  })

  it('keeps a hinged piece free of the sliding track', () => {
    const hinged = buildFurnitureProject('wardrobe', { doorCount: 2 })
    const boxes = hardwareBoxes(hinged)
    expect(boxes.some((box) => box.nameKey.startsWith('ui.hw_sliding_'))).toBe(false)
  })

  it('shows the recessed pull as the only fitting on the leaf face', () => {
    const wardrobe = slidingWardrobe(1600)
    const boxes = hardwareBoxes(wardrobe)
    const pulls = boxes.filter((box) => box.nameKey === 'ui.hw_handles')
    expect(pulls.length).toBeGreaterThanOrEqual(2)
    for (const pull of pulls) {
      // Narrow and tall: a vertical recessed grip, not a horizontal bar.
      expect(pull.size[1]).toBeGreaterThan(pull.size[0])
      // Milled into the face, so it stands a fraction of a millimetre proud
      // instead of looking like a block screwed onto the leaf.
      expect(pull.size[2]).toBeLessThanOrEqual(2)
    }
    // Leaves are parts, so they still split and cut, and the fronts group holds
    // both of them.
    expect(splitProjectGeometry(wardrobe).some((entry) => entry.part.role === 'doorLeft')).toBe(true)
    const fronts = assembledProjectGroups(wardrobe).find((group) => group.key === 'fronts')
    expect(fronts).toBeTruthy()
  })
})

describe('sliding door in a composition', () => {
  const composition = (): FurnitureComposition => ({
    units: [
      makeUnit('w', 'base', 'wardrobe', {
        width: 1600, height: 2200, depth: 600, plinthHeight: 80, legHeight: 80, doorCount: 2, doorStyle: 'sliding',
      }),
      // The upper wall unit is open (no doors) so the sliding-leaf assertion
      // below counts only the two sliding leaves of the base run.
      makeUnit('u', 'upper', 'cabinet', { width: 800, height: 600, depth: 320, plinthHeight: 0, legHeight: 0, doorCount: 0 }),
    ],
    worktops: [],
  })

  it('counts the sliding unit with its own grooves in the combined bill', () => {
    const build = buildComposition(composition())
    expect(build.parts.filter((part) => part.role === 'doorLeft' || part.role === 'doorRight')).toHaveLength(2)
    // The combined project's synthetic options carry no doors, so the run bill
    // comes from the composition layer, unit by unit.
    const lines = compositionHardwareLines(composition())
    expect(lines.find((line) => line.key === 'slidingGuide')!.quantity).toBe(3)
    expect(lines.find((line) => line.key === 'slidingHandle')!.quantity).toBe(2)
    expect(lines.find((line) => line.key === 'slidingTop')!.quantity).toBe(4)
    expect(lines.find((line) => line.key === 'slidingBottom')!.quantity).toBe(4)
  })

  it('draws no rails or fixators on a sliding composition but keeps legs and hangers', () => {
    const build = buildComposition(composition())
    const boxes = hardwareBoxes(build)
    expect(boxes.filter((box) => box.nameKey.startsWith('ui.hw_sliding_'))).toHaveLength(0)
    expect(boxes.filter((box) => box.nameKey === 'ui.hw_legs').length).toBeGreaterThan(0)
    expect(boxes.some((box) => box.nameKey === 'ui.hw_wall_bracket_left')).toBe(true)
    expect(boxes.some((box) => box.nameKey === 'ui.hw_handles')).toBe(true)
  })
})

describe('every sliding leaf runs inside the carcass with a reachable pull', () => {
  it('keeps a leaf no wider than 900 mm so one hand reaches its pull', () => {
    for (const width of [1200, 1600, 1800, 2400, 3200]) {
      const project = slidingWardrobe(width, 2)
      const leaves = project.parts.filter((part) => part.role === 'doorLeft' || part.role === 'doorRight')
      expect(leaves.length, String(width)).toBeGreaterThanOrEqual(2)
      for (const leaf of leaves) expect(leaf.width, `${width} mm`).toBeLessThanOrEqual(900.01)
    }
  })

  it('puts each grip on a leading edge, clear of the neighbour in front', () => {
    const two = slidingWardrobe(1600, 2)
    const leaves = [...two.parts]
      .filter((part) => part.role === 'doorLeft' || part.role === 'doorRight')
      .sort((first, second) => first.assembly.position[0] - second.assembly.position[0])
    const pocketOf = (leaf: (typeof leaves)[number]) => leaf.features.find((feature) => feature.kind === 'pocket')!
    // The first leaf opens by sliding right, so it pulls from its right edge;
    // the last pulls from its left edge, past the 40 mm overlap. Both grips
    // therefore meet at the middle seam and each stays fully on its own leaf.
    const first = leaves[0]
    const firstPocket = pocketOf(first)
    expect(firstPocket.x + (firstPocket.length ?? 0)).toBeGreaterThan(first.width - 40)
    const last = leaves[leaves.length - 1]
    const lastPocket = pocketOf(last)
    expect(lastPocket.x).toBeGreaterThanOrEqual(40)
    const firstEnd = first.assembly.position[0] + firstPocket.x + (firstPocket.length ?? 0)
    const lastStart = last.assembly.position[0] + lastPocket.x
    // The back leaf's grip starts beyond the front leaf's trailing edge: it is
    // not buried under the overlap and can be gripped.
    expect(lastStart).toBeGreaterThanOrEqual(first.assembly.position[0] + first.width)
    expect(lastStart).toBeGreaterThanOrEqual(firstEnd)

    // A three-leaf run puts the middle leaf's pull in the middle of its face,
    // clear of both overlaps, and the outer leaves pull from their inside edges.
    const three = slidingWardrobe(2400, 3)
    const threeLeaves = [...three.parts]
      .filter((part) => part.role === 'doorLeft' || part.role === 'doorRight')
      .sort((a, b) => a.assembly.position[0] - b.assembly.position[0])
    const middle = threeLeaves[Math.floor(threeLeaves.length / 2)]
    const middlePocket = pocketOf(middle)
    expect(Math.abs(middlePocket.x + (middlePocket.length ?? 0) / 2 - middle.width / 2)).toBeLessThan(2)
    const firstThree = pocketOf(threeLeaves[0])
    expect(firstThree.x + (firstThree.length ?? 0)).toBeGreaterThan(threeLeaves[0].width - 40)
    const endLeaf = threeLeaves[threeLeaves.length - 1]
    const endPocket = pocketOf(endLeaf)
    expect(endPocket.x).toBeLessThan(40)
  })

  it('still builds sliding leaves when the front would otherwise split into bands', () => {
    const project = buildFurnitureProject('wardrobe', {
      width: 1600, height: 2200, depth: 600, doorStyle: 'sliding', doorCount: 2,
      plinthHeight: 0, legHeight: 0, topCabinetHeight: 600,
    })
    const leaves = project.parts.filter((part) => part.role === 'doorLeft' || part.role === 'doorRight')
    expect(leaves.length).toBeGreaterThanOrEqual(2)
    // One full-height set of leaves, not a hinged pair per band.
    for (const leaf of leaves) expect(leaf.height).toBeGreaterThan(1500)
  })

  it('runs the catalogue sliding cabinets on two tracks inside the carcass', () => {
    for (const id of ['sliding-door-cabinet', 'sliding-wardrobe', 'sliding-wardrobe-2400']) {
      const entry = FURNITURE_CATALOG.find((item) => item.id === id)!
      const project = catalogProject(entry)
      const depth = project.options.depth
      const thickness = project.options.thickness
      const leaves = project.parts.filter((part) => part.role === 'doorLeft' || part.role === 'doorRight')
      expect(leaves.length, id).toBeGreaterThanOrEqual(2)
      for (const leaf of leaves) {
        expect(leaf.assembly.position[2], id).toBeGreaterThanOrEqual(thickness)
        expect(leaf.assembly.position[2] + leaf.assembly.size[2], id).toBeLessThanOrEqual(depth - 1)
        expect(leaf.width, id).toBeLessThanOrEqual(900.01)
        const pocket = leaf.features.find((feature) => feature.kind === 'pocket')!
        expect(pocket.width!, id).toBeGreaterThan(pocket.length!)
        expect(pocket.depth!, id).toBeGreaterThanOrEqual(10)
      }
      // Two Z tracks, so a leaf always passes the next one instead of hitting it.
      expect(new Set(leaves.map((leaf) => Math.round(leaf.assembly.position[2]))).size, id).toBe(2)
      // Both top and bottom panels carry the two milled grooves.
      for (const role of ['top', 'bottom']) {
        const panel = project.parts.find((part) => part.role === role)!
        expect(panel.features.filter((feature) => feature.kind === 'pocket').length, `${id} ${role}`).toBe(2)
      }
    }
  })
})
