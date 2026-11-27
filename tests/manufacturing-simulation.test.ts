import { describe, expect, it } from 'vitest'
import { allFeatureOps } from '../src/renderer/features/manufacturing/furniture'
import { FURNITURE_PRESET_GROUPS, FURNITURE_PRESETS, furniturePresetById, presetPart } from '../src/renderer/features/manufacturing/furnitureParts'
import { buildFurnitureGeometry } from '../src/renderer/features/manufacturing/furnitureGeometry'
import { filterTimeline, simulateFurniture, simulateLaser } from '../src/renderer/features/manufacturing/simulation'
import { furnitureLaserHoles, matchesFurniturePart } from '../src/renderer/features/manufacturing/laserHoles'
import { DEFAULT_MACHINE } from '../src/renderer/features/manufacturing/toolpath'
import { planLaser } from '../src/renderer/features/manufacturing/laser'

describe('furniture part presets', () => {
  it('offers the whole cabinet family in four groups', () => {
    const ids = FURNITURE_PRESETS.map((preset) => preset.id)
    for (const id of [
      'plinth', 'sideLeft', 'sideRight', 'sideMiddle',
      'doorLeft', 'doorRight', 'shelfTop', 'shelfMiddle', 'shelfBottom',
    ]) expect(ids, id).toContain(id)
    expect(FURNITURE_PRESET_GROUPS.map((group) => group.id)).toEqual(['carcass', 'doors', 'shelves', 'other'])
    for (const preset of FURNITURE_PRESETS) {
      expect(preset.height, preset.id).toBeGreaterThan(0)
      expect(preset.thickness, preset.id).toBeGreaterThan(0)
      expect(preset.features.length, preset.id).toBeGreaterThan(0)
    }
  })

  it('mirrors the left and right doors by hinge and handle side', () => {
    const left = furniturePresetById('doorLeft')
    const right = furniturePresetById('doorRight')
    const handle = (preset: typeof left) => preset.features.find((feature) => feature.kind === 'handleHole')!
    const cup = (preset: typeof left) => preset.features.find((feature) => feature.kind === 'hingeCup')!
    // Hinges sit at the left edge of the left door and the right edge of the
    // right door; the handle is always on the opposite side.
    expect(cup(left).x).toBeLessThan(left.width / 2)
    expect(cup(right).x).toBeGreaterThan(right.width / 2)
    expect(handle(left).x).toBeGreaterThan(left.width / 2)
    expect(handle(right).x).toBeLessThan(right.width / 2)
  })
})

describe('machined 3D part', () => {
  it('cuts real bores and grooves into the panel instead of a plain box', () => {
    const shelf = furniturePresetById('shelfTop')
    const geometry = buildFurnitureGeometry(shelf.features, presetPart(shelf))
    const positions = geometry.getAttribute('position').count
    // A 560 × 500 × 18 box has 24 vertices; the cutters add rims and walls.
    expect(positions).toBeGreaterThan(200)
    geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    expect(box.max.x - box.min.x).toBeCloseTo(shelf.width, 0)
    expect(box.max.z - box.min.z).toBeCloseTo(shelf.height, 0)
    geometry.dispose()
  })
})

describe('CNC simulation timeline', () => {
  const door = furniturePresetById('door')
  const part = presetPart(door)
  const timeline = simulateFurniture(allFeatureOps(door.features, part), DEFAULT_MACHINE, {
    width: part.width, height: part.height, thickness: part.thickness, materialId: part.material,
  })

  it('walks the whole program and labels every step with its process', () => {
    expect(timeline.steps.length).toBeGreaterThan(40)
    expect(timeline.setups.length).toBeGreaterThan(1)
    const processes = new Set(timeline.steps.map((step) => step.process))
    expect(processes.has('drill')).toBe(true)
    expect(processes.has('mill')).toBe(true)
    for (const step of timeline.steps) {
      expect(['drill', 'mill', 'laser'], step.kind).toContain(step.process)
      expect(step.distance).toBeGreaterThanOrEqual(0)
      expect(step.elapsed).toBeGreaterThanOrEqual(0)
    }
  })

  it('filters drilling and milling into separate operator views', () => {
    const drilling = filterTimeline(timeline, 'drill')
    const milling = filterTimeline(timeline, 'mill')
    expect(drilling.steps.length).toBeGreaterThan(0)
    expect(milling.steps.length).toBeGreaterThan(0)
    // Each view drops the other process; the shared setup/tool lines stay.
    expect(drilling.steps.length).toBeLessThan(timeline.steps.length)
    expect(milling.steps.length).toBeLessThan(timeline.steps.length)
    expect(drilling.steps.every((step) => step.process === 'drill' || step.kind === 'setup' || step.kind === 'tool')).toBe(true)
    expect(milling.steps.every((step) => step.process === 'mill' || step.kind === 'setup' || step.kind === 'tool')).toBe(true)
    expect(filterTimeline(timeline, 'all')).toBe(timeline)
  })

  it('projects the furniture joinery onto the laser plan', () => {
    const shelf = furniturePresetById('shelfTop')
    const part = presetPart(shelf)
    const placement = {
      id: 'shelf', name: 'Shelf', sheet: 0, x: 20, y: 30,
      width: part.width, depth: part.height, rotated: false, grain: false, banding: '',
    }
    expect(matchesFurniturePart(placement, part)).toBe(true)
    const holes = furnitureLaserHoles(shelf.features, part, placement)
    // The top shelf has dowels, a back groove and minifix cams.
    expect(holes.length).toBeGreaterThan(3)
    for (const hole of holes) {
      expect(hole.length).toBeGreaterThanOrEqual(3)
      for (const [x, y] of hole) {
        expect(x).toBeGreaterThanOrEqual(placement.x - part.width)
        expect(y).toBeGreaterThanOrEqual(placement.y - part.height)
      }
    }
    // A quarter turn changes the footprint, but the matching size stays true.
    const turned = { ...placement, width: part.height, depth: part.width, rotated: true }
    expect(matchesFurniturePart(turned, part)).toBe(true)
    expect(furnitureLaserHoles(shelf.features, part, turned).length).toBe(holes.length)
  })

  it('simulates every laser segment as its own step', () => {
    const job = planLaser([{ outer: [[0, 0], [100, 0], [100, 80], [0, 80]], holes: [] }], {
      material: 'plywood', thickness: 6, mode: 'cut', tabs: 0, kerf: 0.2,
    })
    const laser = simulateLaser(job)
    expect(laser.steps.length).toBeGreaterThan(3)
    expect(laser.steps.every((step) => step.process === 'laser')).toBe(true)
    const cutting = filterTimeline(laser, 'laser')
    expect(cutting.steps.length).toBeGreaterThan(0)
  })
})
