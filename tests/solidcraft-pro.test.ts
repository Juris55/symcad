import { BoxGeometry, CylinderGeometry, SphereGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { bodyMetrics, compareBodies, draftAnalysis, surfaceAnalysis } from '../src/renderer/features/analysis/inspect'
import { buildGeneratedPart, GENERATED_DEFAULTS, GENERATED_PARAM_KEYS, PARAM_LABEL_KEYS } from '../src/renderer/features/geometry/standardParts'
import { commandResources } from '../src/renderer/i18n/commands'
import { advancedCommandResources } from '../src/renderer/i18n/advancedCommands'
import { advancedCoreResources } from '../src/renderer/i18n/advancedCore'
import { uiResources } from '../src/renderer/i18n/ui'

const languages = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const

describe('body inspection', () => {
  it('measures volume, area, centre of mass and bounding box', () => {
    const metrics = bodyMetrics(new BoxGeometry(20, 10, 30))
    expect(metrics.triangles).toBe(12)
    expect(metrics.volumeCm3).toBeCloseTo(6, 4)
    expect(metrics.areaCm2).toBeCloseTo(22, 4)
    expect(metrics.centerOfMass[0]).toBeCloseTo(0, 4)
    expect(metrics.centerOfMass[1]).toBeCloseTo(0, 4)
    expect(metrics.centerOfMass[2]).toBeCloseTo(0, 4)
    expect(metrics.bboxSize[0]).toBeCloseTo(20, 4)
    expect(metrics.bboxSize[1]).toBeCloseTo(10, 4)
    expect(metrics.bboxSize[2]).toBeCloseTo(30, 4)

    const moved = new BoxGeometry(20, 10, 30).translate(10, 5, -2)
    const movedMetrics = bodyMetrics(moved)
    expect(movedMetrics.centerOfMass[0]).toBeCloseTo(10, 4)
    expect(movedMetrics.centerOfMass[1]).toBeCloseTo(5, 4)
    expect(movedMetrics.centerOfMass[2]).toBeCloseTo(-2, 4)
  })

  it('classifies draft faces against the pull direction', () => {
    const cube = draftAnalysis(new BoxGeometry(20, 20, 20), 'y', 1)
    expect(cube.capAreaCm2).toBeCloseTo(8, 4)
    expect(cube.counts.cap).toBe(4) // 2 triangles per cap
    expect(cube.insufficientPct).toBeCloseTo(100, 4)
    expect(cube.positiveAreaCm2).toBeCloseTo(0, 6)
    expect(cube.undercutAreaCm2).toBeCloseTo(0, 6)

    // A cone that narrows upward has a positive draft on every side face.
    const cone = draftAnalysis(new CylinderGeometry(10, 20, 20, 48), 'y', 1)
    expect(cone.positivePct).toBeCloseTo(100, 1)
    expect(cone.undercutPct).toBeCloseTo(0, 1)
    expect(cone.maxDraftDeg).toBeCloseTo(26.565, 1)
  })

  it('compares two bodies and reports differences', () => {
    const same = compareBodies({ geometry: new BoxGeometry(20, 10, 30) }, { geometry: new BoxGeometry(20, 10, 30) })
    expect(same.identical).toBe(true)
    expect(same.deltaVolumeCm3).toBeCloseTo(0, 6)
    expect(same.deltaCenterMm).toBeCloseTo(0, 6)

    const different = compareBodies({ geometry: new BoxGeometry(20, 10, 30) }, { geometry: new BoxGeometry(20, 10, 31) })
    expect(different.identical).toBe(false)
    expect(different.deltaBboxMm).toBeCloseTo(1, 4)
    expect(different.deltaVolumeCm3).toBeCloseTo(0.2, 3)
  })

  it('recognises planar faces, curved regions and sharp edges', () => {
    const box = surfaceAnalysis(new BoxGeometry(20, 10, 30))
    expect(box.planarFaces).toBe(6)
    expect(box.curvedRegions).toBe(0)
    expect(box.curvedTriangles).toBe(0)
    expect(box.sharpEdges).toBe(12)
    // Each rectangular face is two coplanar triangles sharing one smooth diagonal.
    expect(box.smoothEdges).toBe(6)

    const cylinder = surfaceAnalysis(new CylinderGeometry(10, 10, 20, 32))
    expect(cylinder.planarFaces).toBe(2)
    expect(cylinder.curvedRegions).toBe(1)
    expect(cylinder.curvedTriangles).toBeGreaterThan(0)
    expect(cylinder.sharpEdges).toBeGreaterThan(0)
    expect(cylinder.smoothEdges).toBeGreaterThan(0)

    const sphere = surfaceAnalysis(new SphereGeometry(10, 16, 8))
    expect(sphere.planarFaces).toBe(0)
    expect(sphere.curvedRegions).toBeGreaterThanOrEqual(1)
  })
})

describe('SolidCraft-style pipe part', () => {
  it('builds a hollow pipe standing on the bed', () => {
    expect(GENERATED_DEFAULTS.pipe).toEqual({ outerDiameter: 30, wall: 3, length: 60 })
    expect(GENERATED_PARAM_KEYS.pipe).toEqual(['outerDiameter', 'wall', 'length'])
    expect(PARAM_LABEL_KEYS.outerDiameter).toBe('ui.p_outer_diameter')
    expect(PARAM_LABEL_KEYS.wall).toBe('ui.p_wall')
    expect(PARAM_LABEL_KEYS.length).toBe('ui.p_length')
    const geometry = buildGeneratedPart('pipe', { outerDiameter: 30, wall: 3, length: 60 })
    geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    expect(box.max.x - box.min.x).toBeCloseTo(30, 2)
    expect(box.max.y - box.min.y).toBeCloseTo(60, 2)
    expect(box.max.z - box.min.z).toBeCloseTo(30, 2)
    expect(box.min.y).toBeCloseTo(0, 4)
    const metrics = bodyMetrics(geometry)
    // pi * (15^2 - 12^2) * 60 = 15.27 cm3
    expect(metrics.volumeCm3).toBeGreaterThan(14.5)
    expect(metrics.volumeCm3).toBeLessThan(16)
    const position = geometry.getAttribute('position')
    let innerRadiusSeen = false
    for (let index = 0; index < position.count; index += 1) {
      const radius = Math.hypot(position.getX(index), position.getZ(index))
      if (Math.abs(radius - 12) < 0.05) innerRadiusSeen = true
    }
    expect(innerRadiusSeen).toBe(true)
  })
})

describe('SolidCraft professional UI text in eight languages', () => {
  it('has the pipe part, inspect body command, inspect tab and sketch setting translated', () => {
    for (const language of languages) {
      expect(commandResources[language].pipe?.trim().length, language).toBeGreaterThan(1)
      expect(advancedCommandResources[language].bodyInspect?.trim().length, language).toBeGreaterThan(1)
      expect(advancedCoreResources[language].adv_tab_inspect?.trim().length, language).toBeGreaterThan(1)
      expect(advancedCoreResources[language].adv_insp_help?.trim().length, language).toBeGreaterThan(10)
      expect(advancedCoreResources[language].adv_insp_volume?.trim().length, language).toBeGreaterThan(1)
      expect(advancedCoreResources[language].adv_insp_identical?.trim().length, language).toBeGreaterThan(1)
      expect(advancedCoreResources[language].adv_insp_planar_faces?.trim().length, language).toBeGreaterThan(1)
      expect(uiResources[language].geometry_construction?.trim().length, language).toBeGreaterThan(1)
      expect(uiResources[language].geometry_construction_help?.trim().length, language).toBeGreaterThan(5)
    }
    expect(commandResources.lv.pipe).toBe('Caurule')
    expect(advancedCoreResources.lv.adv_tab_inspect).toBe('Pārbaude')
    expect(advancedCoreResources.en.adv_tab_inspect).toBe('Inspect')
  })
})
