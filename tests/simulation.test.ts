import { BoxGeometry, ExtrudeGeometry, Shape, type BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { analyzeStatic } from '../src/renderer/features/analysis/fea'
import { analyzeMotion, type MotionBody } from '../src/renderer/features/simulation/motion'
import { simulationResources } from '../src/renderer/i18n/simulation'
import { mergedResources } from '../src/renderer/i18n'

const body = (id: string, x: number, geometry: BufferGeometry = new BoxGeometry(0.4, 0.4, 0.4)): MotionBody => ({
  id,
  name: id,
  geometry,
  position: [x, 0, 0],
  rotation: [0, 0, 0],
})

function lShapeGeometry() {
  const shape = new Shape()
  shape.moveTo(-0.3, -0.4)
  shape.lineTo(0.2, -0.4)
  shape.lineTo(0.2, -0.2)
  shape.lineTo(-0.1, -0.2)
  shape.lineTo(-0.1, 0.4)
  shape.lineTo(-0.3, 0.4)
  shape.closePath()
  const geometry = new ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false })
  geometry.translate(0, 0, -0.1)
  return geometry
}

const LANGS = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const

describe('solid and assembly simulation', () => {
  it('collects a stress and displacement field for the contour plot', () => {
    const result = analyzeStatic(new BoxGeometry(30, 20, 10), {
      force: 500, direction: 'down', fixture: 'bottom', material: 'steel', resolution: 6,
    })
    expect(result.field.length).toBe(result.elements)
    expect(result.field.length).toBeGreaterThan(50)
    expect(result.field.every((point) => Number.isFinite(point.stress) && point.stress >= 0)).toBe(true)
    expect(result.field.every((point) => Number.isFinite(point.displacement) && point.displacement >= 0)).toBe(true)
    expect(result.maxStress).toBeGreaterThan(0)
    expect(result.safetyFactor).toBeGreaterThan(0)
  })

  it('reports clearance for separated bodies and interference for overlapping bodies', () => {
    const clear = analyzeMotion([], [body('a', 0), body('b', 0.8)], { duration: 1, steps: 10 })
    expect(clear.collisions).toHaveLength(0)
    expect(clear.minClearance).toBeCloseTo((0.8 - 0.4) * 25, 3)

    const overlapped = analyzeMotion([], [body('a', 0), body('b', 0.1)], { duration: 1, steps: 10 })
    expect(overlapped.collisions).toHaveLength(1)
    expect(overlapped.collisions[0].maxPenetration).toBeGreaterThan(0)
    expect(overlapped.collisions[0].maxPenetration).toBeLessThanOrEqual((0.4 - 0.1) * 25)
    expect(overlapped.minClearance).toBe(0)

    const touching = analyzeMotion([], [body('a', 0), body('b', 0.4)], { duration: 1, steps: 4 })
    expect(touching.collisions).toHaveLength(0)
    expect(touching.minClearance).toBeCloseTo(0, 3)
  })

  it('uses the real mesh shape instead of the bounding box for interference and clearance', () => {
    const result = analyzeMotion([], [
      body('l', 0, lShapeGeometry()),
      { id: 'b', name: 'b', geometry: new BoxGeometry(0.2, 0.2, 0.2), position: [0.12, 0.1, 0], rotation: [0, 0, 0] },
    ], { duration: 0.1, steps: 2 })
    expect(result.collisions).toHaveLength(0)
    expect(result.minClearance).toBeCloseTo(0.12 * 25, 1)

    const scaled = analyzeMotion([], [
      { ...body('a', 0, new BoxGeometry(0.2, 0.2, 0.2)), scale: [2, 1, 1] },
      body('b', 0.8),
    ], { duration: 0.1, steps: 2 })
    expect(scaled.collisions).toHaveLength(0)
    expect(scaled.minClearance).toBeCloseTo((0.8 - 0.2 - 0.2) * 25, 3)

    const nested = analyzeMotion([], [
      body('outer', 0, new BoxGeometry(1, 1, 1)),
      body('inner', 0, new BoxGeometry(0.2, 0.2, 0.2)),
    ], { duration: 0.1, steps: 2 })
    expect(nested.collisions).toHaveLength(1)
    expect(nested.collisions[0].maxPenetration).toBeGreaterThan(0)
  })

  it('skips jointed pairs as intentional contact and checks other bodies', () => {
    const joint = {
      id: 'j1', kind: 'revolute' as const, driverId: 'a', drivenId: 'b', axis: 'y' as const,
      speed: 30, ratio: 1, min: -90, max: 90, phase: 0,
    }
    const joinedOnly = analyzeMotion([joint], [body('a', 0), body('b', 0.05)], { duration: 1, steps: 8 })
    expect(joinedOnly.collisions).toHaveLength(0)
    expect(joinedOnly.includeJointedPairs).toBe(false)

    const joinedChecked = analyzeMotion([joint], [body('a', 0), body('b', 0.05)], {
      duration: 1, steps: 8, includeJointedPairs: true,
    })
    expect(joinedChecked.collisions).toHaveLength(1)
    expect(joinedChecked.collisions[0].maxPenetration).toBeGreaterThan(0)
    expect(joinedChecked.includeJointedPairs).toBe(true)

    const extra = analyzeMotion([joint], [body('a', 0), body('b', 0.05), body('c', 0)], { duration: 1, steps: 8 })
    expect(extra.collisions.length).toBeGreaterThan(0)
    expect(extra.collisions[0].aId === 'c' || extra.collisions[0].bId === 'c').toBe(true)
  })

  it('measures stroke, speed, acceleration, limit hits and body travel', () => {
    const joint = {
      id: 'slide', kind: 'prismatic' as const, driverId: 'a', drivenId: 'b', axis: 'x' as const,
      speed: 25, ratio: 1, min: -40, max: 30, phase: 0,
    }
    const result = analyzeMotion([joint], [body('a', 0), body('b', 5)], { duration: 2, steps: 40 })
    expect(result.frames).toHaveLength(41)
    expect(result.times[0]).toBe(0)
    expect(result.times[40]).toBeCloseTo(2, 6)
    expect(result.series.slide).toHaveLength(41)
    const metric = result.joints[0]
    expect(metric.stroke).toBeCloseTo(30, 6)
    expect(metric.maxSpeed).toBeCloseTo(25, 6)
    expect(metric.maxAcceleration).toBeGreaterThan(0)
    expect(metric.limitHits).toBeGreaterThan(0)
    const driven = result.bodies.find((entry) => entry.id === 'b')
    expect(driven?.maxTravel).toBeCloseTo(30, 4)
  })

  it('has complete simulation translations in all eight languages', () => {
    const keys = Object.keys(simulationResources.lv).sort()
    for (const lang of LANGS) {
      const dict = simulationResources[lang]
      expect(Object.keys(dict).sort()).toEqual(keys)
      for (const key of keys) {
        expect(dict[key].length).toBeGreaterThan(0)
        expect(dict[key]).not.toBe(key)
      }
      const ui = mergedResources[lang].translation.ui as Record<string, string>
      expect(ui.sim_title).toBe(dict.sim_title)
      expect(ui.adv_tab_simulation.length).toBeGreaterThan(0)
      expect((mergedResources[lang].translation.app as Record<string, string>).simulation.length).toBeGreaterThan(0)
    }
  })
})
