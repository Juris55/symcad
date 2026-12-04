import { describe, expect, it } from 'vitest'
import {
  buildFurnitureProject, defaultProjectOptions, type FurnitureProject, type ProjectOptions,
} from '../src/renderer/features/manufacturing/furnitureProjects'
import { allFeatureOps, featureOps, type FurniturePart } from '../src/renderer/features/manufacturing/furniture'
import { buildFurnitureProgram, DEFAULT_MACHINE } from '../src/renderer/features/manufacturing/toolpath'
import { assembledProjectGroups, hardwareBoxes } from '../src/renderer/features/manufacturing/furnitureProjectGeometry'
import { FITTING_MODELS, handleModelFor } from '../src/renderer/features/manufacturing/furnitureFittings'
import { FURNITURE_CATALOG, catalogProject } from '../src/renderer/features/manufacturing/furnitureCatalog'
import { buildFurnitureDimensions } from '../src/renderer/features/manufacturing/furnitureDimensions'

/**
 * Reachable and parameterised handles.
 *
 * A tall larder door cannot use a routed profile at the far edge — the hand
 * cannot reach it. These tests pin the surface-mounted pull at an exact height
 * above the unit bottom, stack a vertical bar, and check the shaped recessed
 * finger pull from the feature list through the G-code and the 3D hardware.
 */

const shells = (width = 800, height = 720, depth = 560) => ({
  width, height, depth, thickness: 18, plinthHeight: 0, legHeight: 0,
} as const)

const frontOf = (project: FurnitureProject, role = 'doorLeft') => project.parts.find((part) => part.role === role)!
const bodyOf = (project: FurnitureProject): FurniturePart => {
  const door = frontOf(project)
  return { width: door.width, height: door.height, thickness: door.thickness, material: door.material }
}
const holesOf = (project: FurnitureProject) => frontOf(project).features.filter((feature) => feature.kind === 'handleHole')
const pocketOf = (project: FurnitureProject) => frontOf(project).features.find((feature) => feature.kind === 'pocket')!
/** Physical height of a feature point above the unit bottom. */
const heightFromBottom = (project: FurnitureProject, y: number) => {
  const door = frontOf(project)
  return door.assembly.position[1] + door.assembly.size[1] - y
}
const barProject = (extra: Partial<ProjectOptions> = {}) => buildFurnitureProject('cabinet', {
  ...shells(), doorCount: 2, shelfCount: 0, handleType: 'bar', ...extra,
})

describe('reachable bar and knob handles', () => {
  it('puts the bar lower hole at the requested height above the floor', () => {
    const project = barProject({ handleOffset: 300 })
    const holes = holesOf(project)
    expect(holes).toHaveLength(2)
    for (const hole of holes) expect(heightFromBottom(project, hole.y)).toBeCloseTo(300, 5)
    // A horizontal pull keeps both holes on the same line.
    expect(holes[0].y).toBeCloseTo(holes[1].y, 5)
  })

  it('puts the knob centre at the requested height', () => {
    const project = buildFurnitureProject('cabinet', {
      ...shells(), doorCount: 2, shelfCount: 0, handleType: 'knob', handleOffset: 300,
    })
    const holes = holesOf(project)
    expect(holes).toHaveLength(1)
    expect(heightFromBottom(project, holes[0].y)).toBeCloseTo(300, 5)
  })

  it('stacks a vertical bar with the requested lower hole and spacing', () => {
    const project = buildFurnitureProject('wardrobe', {
      width: 1200, height: 2200, depth: 580, thickness: 18, plinthHeight: 0, legHeight: 0,
      doorCount: 2, shelfCount: 0, handleType: 'bar', handleSpacing: 480,
      handleOrientation: 'vertical', handleOffset: 1000,
    })
    const holes = holesOf(project)
    expect(holes).toHaveLength(2)
    const sorted = holes.slice().sort((first, second) => second.y - first.y)
    // y counts from the top, so the lower hole has the larger y.
    expect(heightFromBottom(project, sorted[0].y)).toBeCloseTo(1000, 5)
    expect(sorted[0].y - sorted[1].y).toBeCloseTo(480, 5)
    expect(sorted[0].x).toBeCloseTo(sorted[1].x, 5)
  })

  it('clamps the pull inside the front with a 20 mm margin', () => {
    const tooHigh = barProject({ handleOffset: 5000 })
    for (const hole of holesOf(tooHigh)) expect(hole.y).toBeCloseTo(20, 5)
    const vertical = buildFurnitureProject('cabinet', {
      ...shells(), doorCount: 2, shelfCount: 0, handleType: 'bar',
      handleSpacing: 480, handleOrientation: 'vertical', handleOffset: 5000,
    })
    const holes = holesOf(vertical)
    const ys = holes.map((hole) => hole.y).sort((first, second) => first - second)
    expect(ys[0]).toBeCloseTo(20, 5)
    expect(ys[1] - ys[0]).toBeCloseTo(480, 5)
  })

  it('measures a wall-run handle from its own cabinet bottom', () => {
    const project = buildFurnitureProject('kitchen', {
      ...shells(1800, 720), doorCount: 2, upperHeight: 720, upperDepth: 350, upperDoorCount: 2,
      upperGap: 550, handleType: 'knob', handleOffset: 200,
    })
    const upperDoor = project.parts.find((part) => part.role === 'upperDoorLeft')!
    const hole = upperDoor.features.find((feature) => feature.kind === 'handleHole')!
    const upperSide = project.parts.find((part) => part.role === 'upperSideLeft')!
    // The wall cabinet's own bottom is the reference, not the floor.
    const heightAboveUpperBottom = (upperDoor.assembly.position[1] + upperDoor.assembly.size[1])
      - hole.y - upperSide.assembly.position[1]
    expect(heightAboveUpperBottom).toBeCloseTo(200, 5)
  })

  it('keeps the automatic placement exactly when no offset is set', () => {
    const project = barProject()
    const holes = holesOf(project)
    // The classic line: 60 mm below the top edge of a 708 mm base door.
    expect(holes).toHaveLength(2)
    expect(holes[0].y).toBeCloseTo(60, 5)
    expect(holes[1].y).toBeCloseTo(60, 5)
    expect(defaultProjectOptions('cabinet').handleOffset).toBe(0)
    expect(defaultProjectOptions('cabinet').handleOrientation).toBe('horizontal')
  })

  it('draws the bar and the knob where the holes are', () => {
    const bar = barProject({ handleOffset: 300 })
    const barBox = hardwareBoxes(bar).find((box) => box.nameKey === 'ui.hw_handles' && box.key.endsWith('-bar'))!
    expect(barBox.position[1] + 6).toBeCloseTo(300, 5)
    const knobProject = buildFurnitureProject('cabinet', {
      ...shells(), doorCount: 2, shelfCount: 0, handleType: 'knob', handleOffset: 300,
    })
    const knob = hardwareBoxes(knobProject).find((box) => box.nameKey === 'ui.hw_handles')!
    expect(knob.position[1] + 14).toBeCloseTo(300, 5)
  })
})

describe('parameterised recessed handles', () => {
  const recessed = (extra: Partial<ProjectOptions> = {}) => buildFurnitureProject('cabinet', {
    ...shells(), doorCount: 2, shelfCount: 0, handleType: 'recessed', handleOffset: 300, ...extra,
  })

  it('puts the pocket lower edge at the requested height', () => {
    const project = recessed()
    const pocket = pocketOf(project)
    const lowerEdge = project.parts.find((part) => part.role === 'doorLeft')!.assembly.position[1]
      + project.parts.find((part) => part.role === 'doorLeft')!.assembly.size[1]
      - (pocket.y + (pocket.width ?? 42))
    expect(lowerEdge).toBeCloseTo(300, 5)
    expect(pocket.depth).toBe(12)
    expect(pocket.length).toBe(90)
    expect(pocket.width).toBe(42)
  })

  it('honours the recessed width, height, depth, radius and shape', () => {
    const project = recessed({
      recessedShape: 'round', recessedWidth: 120, recessedHeight: 60, recessedDepth: 15, recessedRadius: 0,
    })
    const pocket = pocketOf(project)
    expect(pocket.length).toBe(120)
    expect(pocket.width).toBe(60)
    expect(pocket.depth).toBe(15)
    expect(pocket.shape).toBe('round')
    expect(pocket.radius).toBe(0)
    const lowerEdge = frontOf(project).assembly.position[1] + frontOf(project).assembly.size[1]
      - (pocket.y + 60)
    expect(lowerEdge).toBeCloseTo(300, 5)
    // The 3D inset keeps the real width and height, but it is a milled void:
    // only a shallow shadow strip stands on the face, never a 15 mm block.
    const box = hardwareBoxes(project).find((candidate) => candidate.nameKey === 'ui.hw_handles')!
    expect(box.size[0]).toBeCloseTo(120, 5)
    expect(box.size[1]).toBeCloseTo(60, 5)
    expect(box.size[2]).toBeLessThanOrEqual(2)
    expect(box.position[2]).toBeGreaterThan(frontOf(project).assembly.position[2])
  })

  it('keeps the old 90 × 42 × 12 rectangle at the old place when no offset is set', () => {
    const project = buildFurnitureProject('cabinet', {
      ...shells(), doorCount: 2, shelfCount: 0, handleType: 'recessed',
    })
    const pocket = pocketOf(project)
    expect(pocket.y).toBe(0)
    expect(pocket.length).toBe(Math.min(90, frontOf(project).width - 20))
    expect(pocket.width).toBe(42)
    expect(pocket.depth).toBe(12)
    expect(pocket.shape).toBeUndefined()
    expect(defaultProjectOptions('cabinet').recessedShape).toBe('rect')
    expect(defaultProjectOptions('cabinet').recessedWidth).toBe(90)
    expect(defaultProjectOptions('cabinet').recessedHeight).toBe(42)
    expect(defaultProjectOptions('cabinet').recessedDepth).toBe(12)
    expect(defaultProjectOptions('cabinet').recessedRadius).toBe(8)
  })

  it('cuts a different G-code for a rect, a round and an oval pocket', () => {
    const programs = (['rect', 'round', 'oval'] as const).map((shape) => {
      const project = recessed({ recessedShape: shape, recessedWidth: 120, recessedHeight: 60, recessedRadius: shape === 'rect' ? 8 : 0 })
      const pocket = pocketOf(project)
      const ops = featureOps(pocket, bodyOf(project))
      expect(ops).toHaveLength(1)
      expect(ops[0].shape).toBe(shape)
      return { shape, program: buildFurnitureProgram('door', 'melamine', ops, { ...DEFAULT_MACHINE, requireSimulation: false }) }
    })
    expect(programs[0].program.text).not.toBe(programs[1].program.text)
    expect(programs[0].program.text).not.toBe(programs[2].program.text)
    expect(programs[1].program.text).not.toBe(programs[2].program.text)
    // The shaped pockets are cut as contours, so they make many more moves.
    expect(programs[1].program.text.split('\n').length).toBeGreaterThan(programs[0].program.text.split('\n').length)
  })
})

describe('long surface-mounted handle families', () => {
  it('offers long reachable pulls for tall doors', () => {
    const longBars = FITTING_MODELS.filter((model) => model.kind === 'handleBar'
      && (model.lengths ?? []).some((entry) => entry.spacing >= 480))
    expect(longBars.length).toBeGreaterThanOrEqual(2)
    const spacings = new Set(longBars.flatMap((model) => (model.lengths ?? []).map((entry) => entry.spacing)))
    for (const spacing of [480, 600, 640]) expect(spacings.has(spacing), `spacing ${spacing}`).toBe(true)
    // The pulls carry a matching overall length so the shop orders the right article.
    const withLengths = longBars.flatMap((model) => (model.lengths ?? [])
      .filter((entry) => entry.spacing >= 480 && entry.length !== undefined))
    expect(withLengths.length).toBeGreaterThanOrEqual(6)
    for (const entry of withLengths) expect(entry.length!).toBeGreaterThan(entry.spacing)
    for (const spacing of [480, 600, 640]) {
      expect(withLengths.some((entry) => entry.spacing === spacing), `length for spacing ${spacing}`).toBe(true)
    }
    expect(handleModelFor('bar', 'hafele-boros-xl')?.kind).toBe('handleBar')
    expect(handleModelFor('bar', 'gtv-g1-xl')?.brand).toBe('GTV')
    // Existing families stay in the catalogue.
    expect(handleModelFor('bar', 'gtv-b311')?.id).toBe('gtv-b311')
  })

  it('keeps the automatic handle features for every door family without an offset', () => {
    const cabinet = barProject()
    const door = frontOf(cabinet)
    const body = bodyOf(cabinet)
    const ops = allFeatureOps(door.features, body)
    const handleOps = ops.filter((op) => op.labelKey === 'ui.furn_handle_hole')
    expect(handleOps).toHaveLength(2)
    for (const op of handleOps) expect(op.y).toBeCloseTo(60, 5)
  })

  it('starts catalogue bars vertical and puts kitchen pulls on the reachable edge', () => {
    // Every catalogue model with a bar handle opens with a vertical pull; the
    // shop can still switch it to horizontal after opening the model.
    const catalogBar = FURNITURE_CATALOG.find((entry) => entry.options.handleType === 'bar')
    expect(catalogBar).toBeTruthy()
    const catalog = catalogProject(catalogBar!)
    expect(catalog.options.handleOrientation).toBe('vertical')

    const kitchen = buildFurnitureProject('kitchen', {
      ...shells(1800, 820), doorCount: 2, upperHeight: 720, upperDepth: 350, upperDoorCount: 2,
      upperGap: 550, handleType: 'bar', handleOffset: 0,
    })
    const baseHoles = frontOf(kitchen).features.filter((feature) => feature.kind === 'handleHole')
    const upper = kitchen.parts.find((part) => part.role === 'upperDoorLeft')!
    const upperHoles = upper.features.filter((feature) => feature.kind === 'handleHole')
    // Base doors: 60 mm below the top edge. Wall doors: 60 mm above the bottom.
    for (const hole of baseHoles) expect(hole.y).toBeCloseTo(60, 5)
    for (const hole of upperHoles) expect(hole.y).toBeCloseTo(upper.height - 60, 5)
  })

  it('puts every drawer pull horizontally on a set line below the front top', () => {
    // Chest, kitchen drawer unit and bedside table: a drawer always pulls from
    // its middle with a horizontal bar, even when the doors use vertical pulls.
    for (const build of [
      () => buildFurnitureProject('chest', {
        width: 900, height: 900, depth: 480, drawerCount: 3, handleType: 'bar',
        handleOrientation: 'vertical', handleSpacing: 160,
      }),
      () => buildFurnitureProject('kitchen', {
        ...shells(1800, 820), doorCount: 0, drawerCount: 3, handleType: 'bar',
        handleOrientation: 'vertical', handleSpacing: 160, longLowerHandle: false,
      }),
      () => buildFurnitureProject('bedside', {
        width: 450, height: 550, depth: 420, drawerCount: 2, handleType: 'bar',
        handleOrientation: 'vertical', handleSpacing: 128,
      }),
    ]) {
      const project = build()
      const fronts = project.parts.filter((part) => part.role === 'drawerFront')
      expect(fronts.length).toBeGreaterThan(0)
      for (const front of fronts) {
        const holes = front.features.filter((feature) => feature.kind === 'handleHole')
        expect(holes).toHaveLength(2)
        // The same line, 40 mm below the top edge by default, symmetric about
        // the centre of the front; the vertical door setting is ignored.
        expect(holes[0].y).toBeCloseTo(40, 5)
        expect(holes[1].y).toBeCloseTo(40, 5)
        expect((holes[0].x + holes[1].x) / 2).toBeCloseTo(front.width / 2, 5)
        expect(holes[1].x).toBeGreaterThan(holes[0].x)
      }
    }
    expect(defaultProjectOptions('chest').drawerHandleDrop).toBe(40)
    expect(defaultProjectOptions('chest').handleOrientation).toBe('horizontal')

    // A knob model still pulls its drawers with a horizontal bar: two bores on
    // one line, centred on the front, whatever the doors carry.
    const knobChest = buildFurnitureProject('chest', {
      width: 900, height: 900, depth: 480, drawerCount: 2, handleType: 'knob', handleOrientation: 'vertical',
    })
    const knobFront = knobChest.parts.find((part) => part.role === 'drawerFront')!
    const knobBores = knobFront.features.filter((feature) => feature.kind === 'handleHole')
    expect(knobBores).toHaveLength(2)
    expect((knobBores[0].x + knobBores[1].x) / 2).toBeCloseTo(knobFront.width / 2, 5)
    expect(knobBores[0].y).toBeCloseTo(40, 5)
    expect(knobBores[1].y).toBeCloseTo(40, 5)

    const recessedChest = buildFurnitureProject('chest', {
      width: 900, height: 900, depth: 480, drawerCount: 2, handleType: 'recessed',
      recessedWidth: 120, recessedHeight: 60,
    })
    const recessedFront = recessedChest.parts.find((part) => part.role === 'drawerFront')!
    const pocket = recessedFront.features.find((feature) => feature.kind === 'pocket')!
    expect(pocket.x).toBeCloseTo((recessedFront.width - 120) / 2, 5)
    // The pocket centre sits on the same 40 mm line.
    expect(pocket.y + 30).toBeCloseTo(40, 5)
  })

  it('moves the whole drawer pull with the requested top distance', () => {
    const project = buildFurnitureProject('chest', {
      width: 900, height: 900, depth: 480, drawerCount: 3, handleType: 'bar', drawerHandleDrop: 25,
    })
    const fronts = project.parts.filter((part) => part.role === 'drawerFront')
    for (const front of fronts) {
      for (const hole of front.features.filter((feature) => feature.kind === 'handleHole')) {
        expect(hole.y).toBeCloseTo(25, 5)
      }
    }
    // An impossible value stays clear of both edges instead of leaving the front.
    const clamped = buildFurnitureProject('chest', {
      width: 900, height: 900, depth: 480, drawerCount: 1, handleType: 'bar', drawerHandleDrop: 5000,
    })
    const front = clamped.parts.find((part) => part.role === 'drawerFront')!
    for (const hole of front.features.filter((feature) => feature.kind === 'handleHole')) {
      expect(hole.y).toBeCloseTo(front.height - 14, 5)
    }
  })

  it('keeps kitchen drawer pulls when the doors use a long profile', () => {
    const project = buildFurnitureProject('kitchen', {
      ...shells(1800, 820), doorCount: 2, drawerCount: 3, handleType: 'bar',
      longLowerHandle: true, handleSpacing: 160,
    })
    const fronts = project.parts.filter((part) => part.role === 'drawerFront')
    expect(fronts.length).toBeGreaterThan(0)
    for (const front of fronts) {
      const holes = front.features.filter((feature) => feature.kind === 'handleHole')
      expect(holes).toHaveLength(2)
      expect(holes[0].y).toBeCloseTo(40, 5)
      expect((holes[0].x + holes[1].x) / 2).toBeCloseTo(front.width / 2, 5)
    }
  })

  it('offers short and long bar families beyond 158–222 mm', () => {
    const handleKinds = new Set(['handleBar', 'handleBow'])
    const bars = FITTING_MODELS.filter((model) => handleKinds.has(model.kind))
    const short = bars.filter((model) => (model.lengths ?? []).some((entry) => entry.length !== undefined && entry.length < 158))
    const long = bars.filter((model) => (model.lengths ?? []).some((entry) => entry.length !== undefined && entry.length > 222))
    expect(short.length).toBeGreaterThanOrEqual(4)
    expect(long.length).toBeGreaterThanOrEqual(8)
    for (const id of ['hafele-como', 'hafele-cora', 'gtv-vega', 'gtv-nova']) {
      expect(handleModelFor('bar', id)?.id).toBe(id)
      expect((handleModelFor('bar', id)?.lengths ?? []).some((entry) => (entry.length ?? Infinity) < 158)).toBe(true)
    }
    for (const id of ['hafele-atrio', 'hafele-linio', 'gtv-largo', 'gtv-tess']) {
      expect(handleModelFor('bar', id)?.id).toBe(id)
      expect((handleModelFor('bar', id)?.lengths ?? []).some((entry) => (entry.length ?? 0) > 222)).toBe(true)
    }
  })

  it('gives every catalogue drawer a horizontal pull centred on the front', () => {
    const entries = FURNITURE_CATALOG.filter((entry) => {
      const type = entry.options.handleType ?? 'bar'
      return (entry.options.drawerCount ?? 0) > 0 && (type === 'bar' || type === 'knob')
    })
    expect(entries.length).toBeGreaterThanOrEqual(10)
    let checked = 0
    for (const entry of entries) {
      const project = catalogProject(entry)
      for (const front of project.parts.filter((part) => part.role === 'drawerFront')) {
        const holes = front.features.filter((feature) => feature.kind === 'handleHole')
        // A drawer always carries the horizontal bar, knob models included.
        {
          expect(holes, entry.id).toHaveLength(2)
          for (const hole of holes) expect(hole.y, entry.id).toBeCloseTo(40, 5)
          expect((holes[0].x + holes[1].x) / 2, entry.id).toBeCloseTo(front.width / 2, 5)
          expect(holes[1].x, entry.id).toBeGreaterThan(holes[0].x)
        }
        checked += 1
      }
      // The 2D catalogue thumbnail reads the same holes: every drawn pull must
      // sit on the centre line of its own front, not at a side edge.
      const fronts = project.parts.filter((part) => part.role === 'drawerFront')
      const pulls = hardwareBoxes(project).filter((box) => box.nameKey === 'ui.hw_handles')
      for (const front of fronts) {
        const pull = pulls.find((box) => box.key.startsWith(`fitting-${front.code}`))
        expect(pull, `${entry.id} ${front.code}`).toBeTruthy()
        expect(pull!.position[0] + pull!.size[0] / 2, `${entry.id} ${front.code}`)
          .toBeCloseTo(front.assembly.position[0] + front.width / 2, 5)
      }
      expect(pulls.length).toBeGreaterThanOrEqual(fronts.length)
    }
    expect(checked).toBeGreaterThanOrEqual(10)
  })

  it('screws an under-bed drawer pull to the turned front, not inside the bed', () => {
    // An under-bed front is cut as a wide panel and installed turned 90°: its
    // 18 mm edge faces out along X. The pull must sit on that face, so the metal
    // of the 3D look may not reach past the outer side by more than the pull's
    // own stand-off, and it must reach that side at all.
    const bed = buildFurnitureProject('bed', {
      width: 1600, height: 1000, depth: 2050, underbedDrawers: 2, handleType: 'knob',
    })
    const hardware = assembledProjectGroups(bed).find((group) => group.key === 'hardware')
    expect(hardware).toBeTruthy()
    hardware!.geometry.computeBoundingBox()
    const box = hardware!.geometry.boundingBox!
    expect(box.max.x).toBeGreaterThanOrEqual(bed.options.width)
    expect(box.max.x).toBeLessThanOrEqual(bed.options.width + 40)
  })

  it('measures a door pull from the side the shop chooses', () => {
    const base = { width: 500, height: 720, depth: 560, doorCount: 2, handleType: 'bar' as const, handleSpacing: 160 }
    // A vertical bar 45 mm in from the left edge of every front.
    const left = buildFurnitureProject('cabinet', { ...base, handleOrientation: 'vertical', handleSide: 'left', handleSideOffset: 45 })
    const leftDoor = frontOf(left)
    const leftHoles = holesOf(left)
    expect(leftHoles).toHaveLength(2)
    for (const hole of leftHoles) expect(hole.x).toBeCloseTo(45, 5)
    expect(Math.abs(leftHoles[0].y - leftHoles[1].y)).toBeGreaterThan(60)
    expect(leftDoor.width).toBeGreaterThan(45)
    // The same bar measured from the right edge of the right-hand door.
    const right = buildFurnitureProject('cabinet', { ...base, handleOrientation: 'vertical', handleSide: 'right', handleSideOffset: 70 })
    const rightDoor = right.parts.find((part) => part.role === 'doorRight')!
    for (const hole of rightDoor.features.filter((feature) => feature.kind === 'handleHole')) {
      expect(hole.x).toBeCloseTo(rightDoor.width - 70, 5)
    }
    // A horizontal pull measures to the near end of the bar, so the first bore
    // stands at the requested distance and the bar runs from there.
    const horizontal = buildFurnitureProject('cabinet', { ...base, handleOrientation: 'horizontal', handleSide: 'left', handleSideOffset: 30 })
    const horizontalHoles = horizontal.parts.find((part) => part.role === 'doorLeft')!.features.filter((feature) => feature.kind === 'handleHole')
    expect(Math.min(horizontalHoles[0].x, horizontalHoles[1].x)).toBeCloseTo(30, 5)
    expect((horizontalHoles[0].x + horizontalHoles[1].x) / 2).toBeCloseTo(30 + base.handleSpacing / 2, 5)
    expect(horizontalHoles[0].y).toBeCloseTo(horizontalHoles[1].y, 5)
    // Right-hand doors measure the same bar from their right side.
    const horizontalRight = buildFurnitureProject('cabinet', { ...base, handleOrientation: 'horizontal', handleSide: 'right', handleSideOffset: 30 })
    const rightDoor2 = horizontalRight.parts.find((part) => part.role === 'doorRight')!
    const rightHoles = rightDoor2.features.filter((feature) => feature.kind === 'handleHole')
    expect(Math.max(rightHoles[0].x, rightHoles[1].x)).toBeCloseTo(rightDoor2.width - 30, 5)
    // A recessed pocket measures to its near edge, and its own width counts.
    const recessed = buildFurnitureProject('cabinet', {
      ...base, handleType: 'recessed', handleSide: 'right', handleSideOffset: 60,
      recessedWidth: 80, recessedHeight: 40, handleOrientation: 'vertical',
    })
    const recessedDoor = recessed.parts.find((part) => part.role === 'doorRight')!
    const pocket = recessedDoor.features.find((feature) => feature.kind === 'pocket')!
    expect(pocket.x + (pocket.length ?? 0)).toBeCloseTo(recessedDoor.width - 60, 5)
    // A knob follows the same rule.
    const knob = buildFurnitureProject('cabinet', { ...base, handleType: 'knob', handleSide: 'right', handleSideOffset: 50 })
    const knobDoor = frontOf(knob)
    expect(knobDoor.features.find((feature) => feature.kind === 'handleHole')!.x).toBeCloseTo(knobDoor.width - 50, 5)
    // A drawer front stays centred: the side setting is a door setting.
    const chest = buildFurnitureProject('chest', {
      width: 900, height: 900, depth: 480, drawerCount: 3, handleType: 'bar', handleSide: 'left', handleSideOffset: 40,
    })
    for (const front of chest.parts.filter((part) => part.role === 'drawerFront')) {
      const holes = front.features.filter((feature) => feature.kind === 'handleHole')
      expect((holes[0].x + holes[1].x) / 2).toBeCloseTo(front.width / 2, 5)
    }
    // A distance that would push a bore off the front is clamped to the edge.
    const clamped = buildFurnitureProject('cabinet', { ...base, handleSide: 'left', handleSideOffset: 3 })
    for (const hole of clamped.parts.find((part) => part.role === 'doorLeft')!.features.filter((feature) => feature.kind === 'handleHole')) {
      expect(hole.x).toBeGreaterThanOrEqual(10)
    }
  })
})

describe('the drawer pull the catalogue and the dimension panel report', () => {
  it('opens a drawer-only catalogue model with its real horizontal pull', () => {
    const chest = FURNITURE_CATALOG.find((entry) => entry.kind === 'chest'
      && Number(entry.options.doorCount ?? 0) === 0 && Number(entry.options.drawerCount) >= 3)!
    expect(chest).toBeTruthy()
    const project = catalogProject(chest)
    // No doors means no vertical setting to inherit: the drawers pull sideways.
    expect(project.options.handleOrientation).toBe('horizontal')
    const fronts = project.parts.filter((part) => part.role === 'drawerFront')
    expect(fronts.length).toBeGreaterThan(0)
    for (const front of fronts) {
      const holes = front.features.filter((feature) => feature.kind === 'handleHole')
      expect(holes).toHaveLength(2)
      for (const hole of holes) expect(hole.y).toBeCloseTo(project.options.drawerHandleDrop, 5)
      expect((holes[0].x + holes[1].x) / 2).toBeCloseTo(front.width / 2, 5)
    }
  })

  it('measures a drawer pull from the front top and a door pull from the unit bottom', () => {
    const chest = buildFurnitureProject('chest', {
      width: 800, height: 900, depth: 480, drawerCount: 3, handleType: 'bar', drawerHandleDrop: 30,
    })
    const drawerHandle = buildFurnitureDimensions(chest).handles.find((handle) => handle.drawer)!
    expect(drawerHandle.orientation).toBe('horizontal')
    expect(drawerHandle.drop).toBeCloseTo(30, 5)

    const doorHandle = buildFurnitureDimensions(barProject()).handles[0]
    expect(doorHandle.drawer).toBe(false)
    expect(doorHandle.drop).toBeCloseTo(60, 5)
  })
})
