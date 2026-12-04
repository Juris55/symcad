import { describe, expect, it } from 'vitest'
import {
  COMPOSITION_GAP_TOP, COMPOSITION_GAP_UPPER,
  buildComposition, compositionHardwareLines, compositionUnitProjects, defaultCompositionUnit,
  layoutComposition,
  type CompositionRow, type CompositionUnit, type CompositionWorktop, type FurnitureComposition,
} from '../src/renderer/features/manufacturing/furnitureComposition'
import {
  type FurnitureProjectKind, type ProjectOptions,
} from '../src/renderer/features/manufacturing/furnitureProjects'
import { splitProjectGeometry } from '../src/renderer/features/manufacturing/furnitureProjectGeometry'
import { serviceCutList } from '../src/renderer/features/manufacturing/cutService'

/**
 * A furniture run is assembled from ordinary cabinet sections. These tests walk
 * the run the way the shop builds it: lay the units out, build every unit, merge
 * the bills with unique part codes, span the worktop over the right units, and
 * count the fittings of the whole run.
 */

const makeUnit = (
  id: string, row: CompositionRow, kind: FurnitureProjectKind, options: Partial<ProjectOptions>,
): CompositionUnit => ({ id, kind, row, options, x: 0, y: 0 })

const worktop = (
  id: string, unitIds: string[], thickness = 38, material = 'solidOak',
): CompositionWorktop => ({ id, unitIds, material, thickness })

const kitchenRun = (): FurnitureComposition => ({
  units: [
    makeUnit('b1', 'base', 'cabinet', { width: 600, height: 720, depth: 560, plinthHeight: 0, legHeight: 0, doorCount: 2 }),
    makeUnit('b2', 'base', 'cabinet', { width: 800, height: 720, depth: 560, plinthHeight: 0, legHeight: 0, doorCount: 2 }),
    makeUnit('b3', 'base', 'cabinet', { width: 900, height: 720, depth: 560, plinthHeight: 0, legHeight: 0, doorCount: 2 }),
    makeUnit('u1', 'upper', 'cabinet', { width: 600, height: 600, depth: 320, plinthHeight: 0, legHeight: 0, doorCount: 2 }),
    makeUnit('u2', 'upper', 'cabinet', { width: 800, height: 600, depth: 320, plinthHeight: 0, legHeight: 0, doorCount: 2 }),
    makeUnit('t1', 'top', 'cabinet', { width: 900, height: 400, depth: 320, plinthHeight: 0, legHeight: 0, doorCount: 1 }),
  ],
  worktops: [worktop('wt1', ['b1', 'b2', 'b3'])],
})

describe('furniture composition layout', () => {
  it('runs each row left to right and stacks the rows over the worktop', () => {
    const laid = layoutComposition(kitchenRun())
    const byId = Object.fromEntries(laid.units.map((unit) => [unit.id, unit]))
    // Three base units are placed one after the other, never on top of each other.
    expect([byId.b1.x, byId.b2.x, byId.b3.x]).toEqual([0, 600, 1400])
    for (const id of ['b1', 'b2', 'b3']) expect(byId[id].y).toBe(0)
    // Each row has its own cursor: the wall row starts again at zero.
    expect([byId.u1.x, byId.u2.x]).toEqual([0, 600])
    expect(byId.t1.x).toBe(0)
    // The upper row clears the base top and the worktop by the 550 mm splashback gap.
    const upperY = 720 + 38 + COMPOSITION_GAP_UPPER
    expect(byId.u1.y).toBe(upperY)
    expect(byId.u2.y).toBe(upperY)
    // The antresole clears the highest row by the 100 mm top gap.
    expect(byId.t1.y).toBe(upperY + 600 + COMPOSITION_GAP_TOP)
    // Laying out a composition never mutates the recipe it was given.
    expect(kitchenRun().units[0].x).toBe(0)
  })

  it('takes the gap above the base run from the unit and defaults it to 550', () => {
    const common = { width: 600, height: 720, depth: 560, plinthHeight: 0, legHeight: 0 }
    const composition: FurnitureComposition = {
      units: [
        makeUnit('b', 'base', 'cabinet', common),
        makeUnit('u', 'upper', 'cabinet', { ...common, width: 600, height: 300, depth: 320 }),
        makeUnit('u2', 'upper', 'cabinet', { ...common, width: 600, height: 300, depth: 320, upperGap: 700 }),
      ],
      worktops: [],
    }
    const laid = layoutComposition(composition)
    // The tallest gap on the row wins, so no wall cabinet lands on the worktop.
    expect(laid.units.find((unit) => unit.id === 'u')!.y).toBe(720 + 38 + 700)
    expect(laid.units.find((unit) => unit.id === 'u2')!.y).toBe(720 + 38 + 700)
    // A row with no gap set uses the standard 550 mm splashback allowance.
    const plain = layoutComposition({
      units: [makeUnit('b', 'base', 'cabinet', common), makeUnit('u', 'upper', 'cabinet', { ...common, width: 600, height: 300, depth: 320 })],
      worktops: [],
    })
    expect(plain.units.find((unit) => unit.id === 'u')!.y).toBe(720 + 38 + COMPOSITION_GAP_UPPER)
  })

  it('starts a unit from its kind defaults with a unique id', () => {
    const first = defaultCompositionUnit('kitchen')
    const second = defaultCompositionUnit('kitchen')
    expect(first.id).not.toBe(second.id)
    expect(first.row).toBe('base')
    expect(first.kind).toBe('kitchen')
    expect(first.options.width).toBe(1800)
    expect(first.options.height).toBe(820)
    expect(first.options.depth).toBe(560)
    // The unit is built with the same kind defaults the editor shows.
    const [view] = compositionUnitProjects({ units: [first], worktops: [] })
    expect(view.width).toBe(1800)
    expect(view.project.options.upperHeight).toBe(0)
    expect(view.project.options.worktop).toBe(false)
  })
})

describe('furniture composition bill of parts', () => {
  it('merges every unit with a unique unit-prefixed part code', () => {
    const composition: FurnitureComposition = {
      units: [
        makeUnit('b1', 'base', 'cabinet', { width: 800, height: 720, depth: 560, plinthHeight: 0, legHeight: 0, doorCount: 2 }),
        makeUnit('b2', 'base', 'cabinet', { width: 800, height: 720, depth: 560, plinthHeight: 0, legHeight: 0, doorCount: 2 }),
        makeUnit('u1', 'upper', 'cabinet', { width: 800, height: 600, depth: 320, plinthHeight: 0, legHeight: 0, doorCount: 2 }),
      ],
      worktops: [worktop('wt1', ['b1', 'b2'])],
    }
    const project = buildComposition(composition)
    const codes = project.parts.map((part) => part.code)
    expect(new Set(codes).size).toBe(codes.length)
    expect(codes.some((code) => code.startsWith('S1-SK-'))).toBe(true)
    expect(codes.some((code) => code.startsWith('S2-SK-'))).toBe(true)
    expect(codes.some((code) => code.startsWith('S3-SK-'))).toBe(true)
    // The second unit's side panel really moved 800 mm to the right.
    const secondSide = project.parts.find((part) => part.code === 'S2-SK-01')!
    expect(secondSide.role).toBe('sideLeft')
    expect(secondSide.assembly.position[0]).toBe(800)
    // The wall row is built wall-mounted, then placed over the base run.
    const upperSide = project.parts.find((part) => part.code === 'S3-SK-01')!
    expect(upperSide.assembly.position[1]).toBe(720 + 38 + 550)
    // The whole run is one synthetic project envelope, not a single cabinet.
    expect(project.options.width).toBe(1600)
    expect(project.options.height).toBe(720 + 38 + 550 + 600)
    expect(project.options.depth).toBe(560)
    expect(project.options.worktop).toBe(false)
    expect(project.options.plinthHeight).toBe(0)
    expect(project.options.legHeight).toBe(0)
    expect(project.options.doorCount).toBe(0)
    expect(project.options.drawerCount).toBe(0)
    expect(project.options.upperHeight).toBe(0)
  })

  it('adds one worktop part per span, over the right units', () => {
    const composition: FurnitureComposition = {
      units: [
        makeUnit('b1', 'base', 'cabinet', { width: 600, height: 720, depth: 560, plinthHeight: 0, legHeight: 0 }),
        makeUnit('b2', 'base', 'cabinet', { width: 800, height: 720, depth: 600, plinthHeight: 0, legHeight: 0 }),
        makeUnit('b3', 'base', 'cabinet', { width: 900, height: 720, depth: 580, plinthHeight: 0, legHeight: 0 }),
      ],
      worktops: [worktop('wt1', ['b1', 'b2', 'b3']), worktop('wt2', ['b2'], 25, 'quartz')],
    }
    const project = buildComposition(composition)
    const worktops = project.parts.filter((part) => part.role === 'worktop')
    expect(worktops).toHaveLength(2)
    // Widest first: the long run worktop, then the short board over b2.
    const [long, short] = worktops.sort((first, second) => second.width - first.width)
    // The short worktop covers only the middle unit.
    expect(short.code).toBe('WT-02')
    expect(short.assembly.position[0]).toBe(600)
    expect(short.width).toBe(800)
    expect(short.thickness).toBe(25)
    expect(short.material).toBe('quartz')
    // The long worktop spans from the first unit to the last, at the base top.
    expect(long.code).toBe('WT-01')
    expect(long.assembly.position[0]).toBe(0)
    expect(long.width).toBe(2300)
    expect(long.assembly.position[1]).toBe(720)
    expect(long.thickness).toBe(38)
    expect(long.nameKey).toBe('ui.part_worktop')
    // The overhang is cut into the depth only, never into the length.
    expect(long.height).toBe(600 + 20)
    expect(long.assembly.size).toEqual([2300, 38, 620])
    // A worktop is one bought board, never a quantity of loose panels.
    expect(long.quantity).toBe(1)
  })

  it('stands an antresole on top of a tall unit', () => {
    const composition: FurnitureComposition = {
      units: [
        makeUnit('tall', 'base', 'wardrobe', { width: 1000, height: 2200, depth: 600, plinthHeight: 80, legHeight: 80, doorCount: 2 }),
        makeUnit('top', 'top', 'cabinet', { width: 1000, height: 400, depth: 320, plinthHeight: 0, legHeight: 0, doorCount: 2 }),
      ],
      worktops: [],
    }
    const project = buildComposition(composition)
    const topSide = project.parts.find((part) => part.code === 'S2-SK-01')!
    expect(topSide.assembly.position[1]).toBe(2200 + COMPOSITION_GAP_TOP)
    const lowestTop = Math.min(...project.parts
      .filter((part) => part.code.startsWith('S2-'))
      .map((part) => part.assembly.position[1]))
    expect(lowestTop).toBeGreaterThanOrEqual(2200 + COMPOSITION_GAP_TOP)
  })

  it('splits the run into machined parts and a cut list without losing a code', () => {
    const project = buildComposition(kitchenRun())
    const split = splitProjectGeometry(project)
    expect(split).toHaveLength(project.parts.length)
    expect(new Set(split.map((entry) => entry.part.code)).size).toBe(project.parts.length)
    for (const entry of split) {
      entry.geometry.computeBoundingBox()
      expect(entry.geometry.boundingBox, entry.part.code).toBeTruthy()
      entry.geometry.dispose()
    }
    const cutList = serviceCutList(project)
    expect(cutList.parts.length).toBe(project.parts.length)
    expect(cutList.parts.map((part) => part.code)).toContain('WT-01')
    expect(cutList.pieceCount).toBe(project.parts.reduce((sum, part) => sum + part.quantity, 0))
    expect(cutList.area).toBeGreaterThan(0)
    // The composition travel on the saved project, so the recipe survives.
    const saved = JSON.parse(JSON.stringify(project)) as typeof project
    expect(saved.composition?.units).toHaveLength(project.composition!.units.length)
    expect(saved.composition?.worktops[0].unitIds).toEqual(['b1', 'b2', 'b3'])
  })
})

describe('furniture composition hardware', () => {
  it('adds the fittings of every unit and keeps different sizes apart', () => {
    const composition: FurnitureComposition = {
      units: [
        makeUnit('b1', 'base', 'kitchen', {
          width: 900, height: 820, depth: 560, plinthHeight: 100, legHeight: 100, doorCount: 2, handleType: 'bar',
        }),
        makeUnit('b2', 'base', 'cabinet', {
          width: 800, height: 720, depth: 560, plinthHeight: 0, legHeight: 80, doorCount: 2, handleType: 'bar',
        }),
        makeUnit('u1', 'upper', 'cabinet', {
          width: 800, height: 600, depth: 320, plinthHeight: 0, legHeight: 0, doorCount: 2, handleType: 'bar',
        }),
      ],
      worktops: [],
    }
    const lines = compositionHardwareLines(composition)
    const legs = lines.filter((line) => line.key === 'leg')
    // Four adjustable feet under each base unit; two different lengths are two order rows.
    expect(legs).toHaveLength(2)
    expect(legs.find((line) => line.detail === '100 mm')?.quantity).toBe(4)
    expect(legs.find((line) => line.detail === '80 mm')?.quantity).toBe(4)
    // The wall unit hangs on a left and a right hanger pair.
    expect(lines.find((line) => line.key === 'wallBracketLeft')?.quantity).toBe(1)
    expect(lines.find((line) => line.key === 'wallBracketRight')?.quantity).toBe(1)
    // Doors still order their hinges and handles from every unit.
    expect(lines.find((line) => line.key === 'hinge')!.quantity).toBeGreaterThan(0)
    expect(lines.find((line) => line.key === 'handle')!.quantity).toBeGreaterThan(0)
  })

  it('counts a sliding unit of the run with its own track set', () => {
    const composition: FurnitureComposition = {
      units: [
        makeUnit('w', 'base', 'wardrobe', {
          width: 1600, height: 2200, depth: 600, plinthHeight: 80, legHeight: 80, doorCount: 2, doorStyle: 'sliding',
        }),
        makeUnit('u', 'upper', 'cabinet', { width: 800, height: 600, depth: 320, plinthHeight: 0, legHeight: 0, doorCount: 2 }),
      ],
      worktops: [],
    }
    const lines = compositionHardwareLines(composition)
    // Two leaves: four top fixators, four bottom rollers, and the four groove
    // runs (top front/back, bottom front/back) cut from three 3 m guide lengths.
    expect(lines.find((line) => line.key === 'slidingTop')?.quantity).toBe(4)
    expect(lines.find((line) => line.key === 'slidingBottom')?.quantity).toBe(4)
    expect(lines.find((line) => line.key === 'slidingGuide')?.quantity).toBe(3)
  })

  it('shows the run as unit projects with the same dimensions it builds', () => {
    const views = compositionUnitProjects(kitchenRun())
    expect(views).toHaveLength(6)
    const base = views.find((view) => view.unit.id === 'b2')!
    expect(base.width).toBe(800)
    expect(base.height).toBe(720)
    expect(base.depth).toBe(560)
    expect(base.x).toBe(600)
    expect(base.y).toBe(0)
    // A wall unit's own bill starts at zero so the layout can place the row.
    const upper = views.find((view) => view.unit.id === 'u1')!
    expect(upper.project.parts.every((part) => part.assembly.position[1] >= 0)).toBe(true)
    expect(Math.min(...upper.project.parts.map((part) => part.assembly.position[1]))).toBeLessThan(100)
    expect(upper.y).toBe(720 + 38 + 550)
  })
})
