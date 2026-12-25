import { describe, expect, it } from 'vitest'
import i18n from '../src/renderer/i18n'
import {
  buildComposition, compositionHardwareLines, type FurnitureComposition,
} from '../src/renderer/features/manufacturing/furnitureComposition'
import {
  buildFurnitureProject, defaultProjectOptions, railAxis, railBays, railSpecs,
  type FurnitureProject, type ProjectPart,
} from '../src/renderer/features/manufacturing/furnitureProjects'
import { hardwareLines } from '../src/renderer/features/manufacturing/furnitureHardware'
import {
  FITTING_MODELS, fittingById, fittingKindName, type FittingKind,
} from '../src/renderer/features/manufacturing/furnitureFittings'
import {
  assembledProjectGroups, projectPrograms, railHolderGeometries, railHolderPlacements,
} from '../src/renderer/features/manufacturing/furnitureProjectGeometry'
import { DEFAULT_MACHINE } from '../src/renderer/features/manufacturing/toolpath'
import { FEATURE_CATALOG, featureOps } from '../src/renderer/features/manufacturing/furniture'

/**
 * Adjustable wardrobe rails and the real GTV 25 mm pipe holder (art. F466).
 *
 * The shop complained that the rail height and depth were fixed: it sits 45 mm
 * under the top, in the middle of the cabinet, and there was no fitting to
 * order. These tests keep the old place as the default, check the new height
 * and depth against the carcass, and walk the holder from the catalogue to the
 * 3D body, the bill and the three Ø3 × 8 mm pilot holes on the CNC.
 */

const LANGUAGES = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const

const wardrobe = (extra: Record<string, unknown> = {}): FurnitureProject =>
  buildFurnitureProject('wardrobe', {
    width: 1200, height: 2200, depth: 580, thickness: 18, hangingRail: true, ...extra,
  })

/** A door-front cabinet lifts its carcass on an 80 mm plinth + legs. */
const UNIT_BOTTOM = 80
const BODY_HEIGHT = 2200 - UNIT_BOTTOM

const holderHoles = (part: ProjectPart) => part.features.filter((feature) => feature.kind === 'railHolderHole')

/** Convert a pilot hole on a side/divider face back into assembly coordinates. */
const holeAt = (part: ProjectPart, feature: { x: number; y: number }) => ({
  y: part.assembly.position[1] + part.assembly.size[1] - feature.y,
  z: part.assembly.position[2] + feature.x,
})

describe('adjustable wardrobe rails', () => {
  it('keeps the automatic rail under the top panel, exactly as before', () => {
    const project = wardrobe()
    const rails = railSpecs(project)
    // A 1200 mm wardrobe is split by its middle side, so the tube is cut in
    // two: one rod in each half, both 45 mm under the top panel.
    expect(rails).toHaveLength(2)
    const top = project.parts.find((part) => part.role === 'top')!
    for (const rail of rails) expect(rail.position[1]).toBeCloseTo(top.assembly.position[1] - 45, 5)
    expect(rails[0].position[2]).toBeCloseTo(290, 5)
    expect(rails[0].length).toBeCloseTo(563, 5)
    expect(rails[1].position[0]).toBeGreaterThan(rails[0].position[0] + 500)
    // 0 is the documented "automatic" value, never a rail on the floor.
    expect(project.options.hangingRailHeight).toBe(0)
    expect(project.options.hangingRailDepth).toBe(0)
  })

  it('puts the rail centre at the requested height from the unit bottom', () => {
    const project = wardrobe({ hangingRailHeight: 1000 })
    const rail = railSpecs(project)[0]
    expect(rail.position[1]).toBeCloseTo(UNIT_BOTTOM + 1000, 5)
    // A wall unit is measured from its own bottom, not from the floor.
    const wall = wardrobe({ mount: 'wall', hangingRailHeight: 1000 })
    expect(railSpecs(wall)[0].position[1]).toBeCloseTo(1400 + 1000, 5)
  })

  it('puts the rail centre at the requested depth from the cabinet back', () => {
    const project = wardrobe({ hangingRailDepth: 200 })
    expect(railSpecs(project)[0].position[2]).toBeCloseTo(200, 5)
  })

  it('clamps the requested height and depth inside the carcass', () => {
    const t = defaultProjectOptions('wardrobe').thickness
    const low = wardrobe({ hangingRailHeight: 1, hangingRailDepth: 1 })
    // 40 mm above the bottom panel, 20 mm behind the front edge.
    expect(railSpecs(low)[0].position[1]).toBeCloseTo(UNIT_BOTTOM + t + 40, 5)
    expect(railSpecs(low)[0].position[2]).toBeCloseTo(t + 20, 5)

    const high = wardrobe({ hangingRailHeight: 5000, hangingRailDepth: 5000 })
    expect(railSpecs(high)[0].position[1]).toBeCloseTo(UNIT_BOTTOM + BODY_HEIGHT - t - 20, 5)
    expect(railSpecs(high)[0].position[2]).toBeCloseTo(580 - 20, 5)

    // The axis helper is the one place both the 3D rod and the panel holes read.
    const top = buildFurnitureProject('wardrobe', { hangingRail: true })
    const topPanel = top.parts.find((part) => part.role === 'top')!
    expect(railAxis(top.options, topPanel.assembly.position[1]).y).toBeCloseTo(railSpecs(top)[0].position[1], 5)
  })

  it('keeps one rail per bay and splits it at every partition', () => {
    const project = wardrobe({ width: 1800, doorCount: 4 })
    expect(railBays(project)).toHaveLength(2)
    expect(railSpecs(project)).toHaveLength(2)
  })
})

describe('GTV F466 holders on the panels', () => {
  it('drills three Ø3 × 8 mm pilot holes per holder on the sides and partitions', () => {
    const project = wardrobe({ width: 1800, doorCount: 4, hangingRailHeight: 1000, hangingRailDepth: 200 })
    const rails = railSpecs(project)
    const sideLeft = project.parts.find((part) => part.role === 'sideLeft')!
    const sideRight = project.parts.find((part) => part.role === 'sideRight')!
    const divider = project.parts.find((part) => part.role === 'divider')!
    // Two bays: each outer side carries one holder, the partition both of them.
    expect(holderHoles(sideLeft)).toHaveLength(3)
    expect(holderHoles(sideRight)).toHaveLength(3)
    expect(holderHoles(divider)).toHaveLength(6)
    for (const part of [sideLeft, sideRight, divider]) {
      for (const hole of holderHoles(part)) {
        expect(hole.diameter).toBe(3)
        expect(hole.depth).toBe(8)
        expect(hole.setup).toBe('top')
      }
    }
    // The pilot holes follow the requested rail: the three holes of a holder
    // have the rod centre as their centroid, at the rail height and depth.
    const firstHolder = holderHoles(sideLeft).slice(0, 3)
    const centre = firstHolder.reduce((sum, hole) => {
      const point = holeAt(sideLeft, hole)
      return { y: sum.y + point.y / 3, z: sum.z + point.z / 3 }
    }, { y: 0, z: 0 })
    expect(centre.y).toBeCloseTo(rails[0].position[1], 5)
    expect(centre.z).toBeCloseTo(rails[0].position[2], 5)
    // All three sit on the 14 mm screw circle of the real flange.
    for (const hole of firstHolder) {
      const point = holeAt(sideLeft, hole)
      expect(Math.hypot(point.y - rails[0].position[1], point.z - rails[0].position[2])).toBeCloseTo(14, 5)
    }
  })

  it('drills the pilot holes in the CNC program with the Ø3 hinge tool', () => {
    const project = wardrobe({ hangingRailHeight: 1000, hangingRailDepth: 200 })
    const programs = projectPrograms(project, DEFAULT_MACHINE)
    const side = programs.find((entry) => entry.part.role === 'sideLeft')!
    const text = side.result.text
    // Three pilot holes at the rail axis; the CNC drills them 8 mm deep.
    expect(text).toContain('X200.000 Y1134.000')
    expect(text).toContain('Z-8.000')
    expect(text).toContain(String(i18n.t('ui.furn_setup_top')))
    // The catalogue entry says the same size the machine cuts.
    const spec = FEATURE_CATALOG.find((entry) => entry.kind === 'railHolderHole')!
    expect(spec.diameter).toBe(3)
    expect(spec.depth).toBe(8)
    expect(spec.setup).toBe('top')
    const part = { width: 580, height: BODY_HEIGHT, thickness: 18, material: 'melamine' }
    const ops = featureOps({ id: 'pilot', kind: 'railHolderHole', x: 200, y: 1120 }, part)
    expect(ops).toHaveLength(1)
    expect(ops[0]).toMatchObject({ diameter: 3, depth: 8, setup: 'top', toolId: 't18-hinge3' })
  })

  it('leaves panels without a rail untouched', () => {
    const plain = wardrobe({ hangingRail: false })
    expect(railSpecs(plain)).toHaveLength(0)
    expect(plain.parts.every((part) => holderHoles(part).length === 0)).toBe(true)
  })
})

describe('GTV F466 holder in the bill and the 3D body', () => {
  it('orders one tube per segment and two F466 holders per segment', () => {
    const project = wardrobe({ width: 1800, doorCount: 4 })
    const rails = railSpecs(project)
    const lines = hardwareLines({
      parts: project.parts,
      hangingRailLength: rails.reduce((sum, rail) => sum + rail.length, 0),
      hangingRailSegments: rails.length,
    })
    const rail = lines.find((line) => line.key === 'hangingRail')!
    const holders = lines.find((line) => line.key === 'railHolder')!
    expect(rail.quantity).toBe(2)
    expect(rail.detail).toContain('Ø25')
    expect(holders.quantity).toBe(4)
    expect(holders.detail).toBe('25 mm')
    expect(holders.fittingId).toBe('gtv-rail-holder-f466')
    expect(fittingById('gtv-rail-holder-f466')).toMatchObject({
      brand: 'GTV', kind: 'railHolder', model: 'F466', size: '25 mm · chrome',
    })
    // Older callers without the segment count still order one tube and a pair.
    const legacy = hardwareLines({ parts: project.parts, hangingRailLength: 1000 })
    expect(legacy.find((line) => line.key === 'hangingRail')!.quantity).toBe(1)
    expect(legacy.find((line) => line.key === 'railHolder')!.quantity).toBe(2)
  })

  it('names the holder type in all eight languages', () => {
    const kindInCatalog: FittingKind[] = FITTING_MODELS.map((model) => model.kind)
    expect(kindInCatalog.filter((kind) => kind === 'railHolder').length).toBe(1)
    const english = fittingKindName('railHolder', 'en')
    for (const language of LANGUAGES) {
      expect(fittingKindName('railHolder', language).trim().length).toBeGreaterThan(2)
    }
    // A type is copy, not a model name: it is translated everywhere else too.
    expect(LANGUAGES.filter((language) => fittingKindName('railHolder', language) !== english)).toHaveLength(7)
  })

  it('draws the rod with two chrome holders per segment', () => {
    const project = wardrobe({ width: 1800, doorCount: 4, hangingRailHeight: 1000, hangingRailDepth: 200 })
    const rails = railSpecs(project)
    for (const rail of rails) expect(railHolderGeometries(rail)).toHaveLength(2)
    const placements = railHolderPlacements(project)
    expect(placements).toHaveLength(rails.length * 2)
    expect(placements.every((placement) => placement.nameKey === 'ui.hw_rail_holder')).toBe(true)
    // The holder face is the panel face, and its collar wraps the rod end.
    for (const [index, rail] of rails.entries()) {
      const left = placements.find((placement) => placement.key === `rail-holder-${index}-left`)!
      expect(left.position[1]).toBeCloseTo(rail.position[1], 5)
      expect(left.position[2]).toBeCloseTo(rail.position[2], 5)
      expect(left.position[0]).toBeCloseTo(rail.position[0] - 5, 5)
    }
    const hardware = assembledProjectGroups(project).find((group) => group.key === 'hardware')!
    hardware.geometry.computeBoundingBox()
    const box = hardware.geometry.boundingBox!
    // The holders are wider than the rod: 45 mm flanges stick out around it.
    expect(box.max.y).toBeGreaterThan(rails[0].position[1] + 20)
    expect(box.min.y).toBeLessThan(rails[0].position[1] - 20)
    expect(box.min.x).toBeLessThanOrEqual(rails[0].position[0] - 5)
    expect(box.max.x).toBeGreaterThanOrEqual(rails[1].position[0] + rails[1].length + 5)
  })

  it('draws the holders per unit on a composition as well', () => {
    const composition: FurnitureComposition = {
      units: [
        { id: 'w1', kind: 'wardrobe', row: 'base', options: { width: 1200, height: 2200, depth: 580, hangingRail: true }, x: 0, y: 0 },
        { id: 'w2', kind: 'wardrobe', row: 'base', options: { width: 1200, height: 2200, depth: 580, hangingRail: true }, x: 0, y: 0 },
      ],
      worktops: [],
    }
    const built = buildComposition(composition)
    const hardware = assembledProjectGroups(built).find((group) => group.key === 'hardware')!
    hardware.geometry.computeBoundingBox()
    // Two rails side by side: the hardware spans both units, not just one.
    expect(hardware.geometry.boundingBox!.max.x - hardware.geometry.boundingBox!.min.x).toBeGreaterThan(2000)
    const lines = compositionHardwareLines(composition)
    const holders = lines.find((line) => line.key === 'railHolder')!
    // Two rods per unit (a middle side splits each wardrobe in half), two
    // flanges per rod, two units.
    expect(holders.quantity).toBe(8)
    expect(holders.fittingId).toBe('gtv-rail-holder-f466')
  })
})
