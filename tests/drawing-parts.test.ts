import { describe, expect, it } from 'vitest'
import { buildDrawingPart, DRAWING_DEFAULTS, DRAWING_PARTS } from '../src/renderer/features/geometry/drawingParts'
import { applyEdgeFeatures, detectEdges } from '../src/renderer/features/solid/edges'
import { repairStats } from '../src/renderer/features/mesh/repair'

/** The library presets must load fast, stay finite and match the drawing envelope. */
describe('drawing parts', () => {
  const sizes: Record<string, { width: number; depth: number; height: number }> = {
    flywheelHousing: { width: 210, depth: 210, height: 95 },
    supportBracket: { width: 65, depth: 50, height: 40 },
    electronicsEnclosure: { width: 160, depth: 100, height: 49.5 },
    vBeltPulley: { width: 69, depth: 69, height: 68 },
    wormPulley: { width: 104.8, depth: 104.8, height: 85 },
  }

  for (const kind of DRAWING_PARTS) {
    it(`${kind} builds a finite solid at the drawing size`, () => {
      const started = performance.now()
      const geometry = buildDrawingPart(kind)
      const ms = performance.now() - started
      const position = geometry.getAttribute('position')
      expect(position.count).toBeGreaterThan(3000)
      let bad = 0
      for (let index = 0; index < position.array.length; index += 1) if (!Number.isFinite(position.array[index])) bad += 1
      expect(bad).toBe(0)
      geometry.computeBoundingBox()
      const box = geometry.boundingBox!
      const expected = sizes[kind]
      const width = box.max.x - box.min.x
      expect(Math.abs(width - expected.width)).toBeLessThan(1)
      expect(Math.abs((box.max.z - box.min.z) - expected.depth)).toBeLessThan(1)
      expect(Math.abs((box.max.y - box.min.y) - expected.height)).toBeLessThan(1)
      expect(ms).toBeLessThan(12000)
    }, 20000)
  }

  /** FHA-4501: 12 tapped holes on Ø145, 8 counterbores on Ø105, Ø120 recess. */
  it('flywheelHousing keeps the tapped circle, counterbores and bearing bore', () => {
    const params = DRAWING_DEFAULTS.flywheelHousing
    const geometry = buildDrawingPart('flywheelHousing', params)
    const position = geometry.getAttribute('position')
    const tapR = params.pcd / 2
    const cbR = params.cbPcd / 2
    const bearingR = params.bearingBore / 2
    let onTapCircle = 0
    let onCbCircle = 0
    let coveredBore = 0
    for (let index = 0; index < position.count; index += 1) {
      const x = position.getX(index)
      const y = position.getY(index)
      const z = position.getZ(index)
      const radius = Math.hypot(x, z)
      if (y < params.flangeThickness && Math.abs(radius - tapR) < params.tapDrill) onTapCircle += 1
      if (y < params.flangeThickness && Math.abs(radius - cbR) < params.cbDrill) onCbCircle += 1
    }
    // A surface inside the Ø65 bore would mean the bore is blocked, so check
    // triangle centres: stray vertices from the boolean carry no area.
    for (let index = 0; index < position.count; index += 3) {
      const cy = (position.getY(index) + position.getY(index + 1) + position.getY(index + 2)) / 3
      const cr = Math.hypot(
        (position.getX(index) + position.getX(index + 1) + position.getX(index + 2)) / 3,
        (position.getZ(index) + position.getZ(index + 1) + position.getZ(index + 2)) / 3,
      )
      if (cy > params.flangeThickness + 2 && cr < bearingR - 1) coveredBore += 1
    }
    expect(onTapCircle).toBeGreaterThan(200)
    expect(onCbCircle).toBeGreaterThan(50)
    expect(coveredBore).toBe(0)
  }, 30000)

  /** The drawing-1 pulley needs its bolt circle, counterbore and open bore. */
  it('wormPulley keeps the 8-hole PCD, counterbore and bore open', () => {
    const params = DRAWING_DEFAULTS.wormPulley
    const geometry = buildDrawingPart('wormPulley', params)
    const position = geometry.getAttribute('position')
    const stepR = params.counterBore / 2
    const pcdR = params.pcd / 2
    let inBore = 0
    let onStep = 0
    let onPcd = 0
    let grooved = 0
    for (let index = 0; index < position.count; index += 1) {
      const x = position.getX(index)
      const y = position.getY(index)
      const z = position.getZ(index)
      const radius = Math.hypot(x, z)
      // Nothing may sit inside the smallest bore, and the Ø18 step must exist
      // in the hub end, above the 65 mm body.
      if (radius < params.crossHole / 2 - 0.4) inBore += 1
      if (y > params.width + 2 && Math.abs(radius - stepR) < 0.5) onStep += 1
      // Flange face carries the bolt circle; the body carries the grooves.
      if (y < params.flangeThickness && Math.abs(radius - pcdR) < params.holeDiameter) onPcd += 1
      if (y > params.flangeThickness + 2 && y < params.width - 2 && radius < params.outerDiameter / 2 - 0.5) grooved += 1
    }
    expect(inBore).toBe(0)
    expect(onStep).toBeGreaterThan(20)
    expect(onPcd).toBeGreaterThan(100)
    expect(grooved).toBeGreaterThan(100)
  }, 20000)

  /** The 8N9 keyway and the R1 groove roots are part of the drawing too. */
  it('wormPulley has the keyway and a rounded groove root', () => {
    const params = DRAWING_DEFAULTS.wormPulley
    const geometry = buildDrawingPart('wormPulley', params)
    const position = geometry.getAttribute('position')
    const boreR = params.bore / 2
    let keywayWalls = 0
    for (let index = 0; index < position.count; index += 1) {
      const x = position.getX(index)
      const y = position.getY(index)
      const z = position.getZ(index)
      // Side walls of the slot run at z = ±keyway/2, outside the bore wall.
      if (y > params.flangeThickness && y < params.width - 1 && x > boreR - 0.5 && Math.abs(Math.abs(z) - params.keyway / 2) < 0.4) keywayWalls += 1
    }
    expect(keywayWalls).toBeGreaterThan(20)

    const rounded = buildDrawingPart('wormPulley', { ...params, grooveFillet: 0 })
    const sharp = rounded.getAttribute('position')
    let differs = position.count !== sharp.count
    if (!differs) {
      for (let index = 0; index < position.count; index += 1) {
        if (Math.abs(position.getY(index) - sharp.getY(index)) > 0.01) { differs = true; break }
      }
    }
    expect(differs).toBe(true)
  }, 20000)

  /** The pulley's grooves and bore must actually be there, not just its envelope. */
  it('vBeltPulley has an open bore and three V-grooves', () => {
    const params = DRAWING_DEFAULTS.vBeltPulley
    const geometry = buildDrawingPart('vBeltPulley', params)
    const position = geometry.getAttribute('position')
    const outerR = params.flangeDiameter / 2
    const rootR = params.rootDiameter / 2
    let inBore = 0
    let deepest = Infinity
    let highest = 0
    for (let index = 0; index < position.count; index += 1) {
      const x = position.getX(index)
      const y = position.getY(index)
      const z = position.getZ(index)
      const radius = Math.hypot(x, z)
      if (radius < params.bore / 2 - 0.5) inBore += 1
      if (y > params.hubLength + 2 && y < params.width - 2) {
        deepest = Math.min(deepest, radius)
        highest = Math.max(highest, radius)
      }
    }
    // Nothing is left inside the bore; the grooves reach the root radius and
    // the lands between them stay at the outer diameter.
    expect(inBore).toBe(0)
    expect(Math.abs(deepest - rootR)).toBeLessThan(0.3)
    expect(Math.abs(highest - outerR)).toBeLessThan(0.3)
  }, 20000)

  /** Rounding all 50 worm pulley edges used to tear the mesh and run for minutes. */
  it('rounds and chamfers all 50 wormPulley edges into a closed shell quickly', () => {
    const base = buildDrawingPart('wormPulley', DRAWING_DEFAULTS.wormPulley)
    const edges = detectEdges(base)
    expect(edges.length).toBe(50)
    for (const kind of ['fillet', 'chamfer'] as const) {
      const started = performance.now()
      const result = applyEdgeFeatures(base, edges, kind, 0.5)
      const elapsed = performance.now() - started
      expect(result.geometry).toBeTruthy()
      expect(result.path).not.toBe('csg')
      const stats = repairStats(result.geometry!, 1e-3)
      expect(stats.boundary).toBe(0)
      expect(stats.degenerate).toBe(0)
      expect(stats.triangles).toBeGreaterThan(10000)
      expect(elapsed).toBeLessThan(25000)
    }
  }, 60000)
})
