import { describe, expect, it } from 'vitest'
import { buildFurnitureProject, type FurnitureProject } from '../src/renderer/features/manufacturing/furnitureProjects'
import { CONNECTOR_SYSTEMS, NESTED_CONNECTORS, connectorById, hardwareLines, type ConnectorSystem } from '../src/renderer/features/manufacturing/furnitureHardware'
import { allFeatureOps, type FurnitureOp } from '../src/renderer/features/manufacturing/furniture'
import { combinedProjectGcode } from '../src/renderer/features/manufacturing/furnitureProjectGeometry'
import { DEFAULT_MACHINE } from '../src/renderer/features/manufacturing/toolpath'

const projectOf = (system: ConnectorSystem): FurnitureProject => buildFurnitureProject('cabinet', { connectorSystem: system })
const partOf = (system: ConnectorSystem, role: string) => projectOf(system).parts.find((part) => part.role === role)!
const sideOf = (system: ConnectorSystem) => partOf(system, 'sideLeft')
const opsOf = (part: FurnitureProject['parts'][number]): FurnitureOp[] => allFeatureOps(part.features, {
  width: part.width, height: part.height, thickness: part.thickness, material: part.material,
})
const gcodeBlock = (text: string, code: string) => text.split(/^; PART /m).find((chunk) => chunk.startsWith(code)) ?? ''

describe('connector systems', () => {
  it('offers dowel + Minifix, Genifix and Cabineo', () => {
    const ids = CONNECTOR_SYSTEMS.map((entry) => entry.id)
    expect(ids).toEqual(expect.arrayContaining(['dowelMinifix', 'genifix', 'cabineo']))
    expect(connectorById('dowelMinifix').labelKey).toBe('ui.hw_connector_dowel_minifix')
    expect(connectorById('genifix').labelKey).toBe('ui.hw_connector_genifix')
    expect(connectorById('cabineo').labelKey).toBe('ui.hw_connector_cabineo')
  })

  it('puts a dowel beside every Minifix cam, never in the same hole', () => {
    const part = sideOf('dowelMinifix')
    const cams = part.features.filter((feature) => feature.kind === 'minifix')
    const dowels = part.features.filter((feature) => feature.kind === 'dowel' && feature.depth === 30)
    expect(cams).toHaveLength(3)
    expect(dowels).toHaveLength(3)
    for (const cam of cams) {
      expect(dowels.some((dowel) => Math.abs(dowel.x - Math.max(20, cam.x - 40)) < 0.01)).toBe(true)
      expect(dowels.every((dowel) => dowel.x !== cam.x)).toBe(true)
    }
  })

  it('gives the Genifix housing panel the groove and the mating panel only the cam', () => {
    const housing = sideOf('genifix')
    const mating = partOf('genifix', 'top')
    const groove = housing.features.find((feature) => feature.kind === 'groove' && feature.width === 12 && feature.depth === 10)
    expect(groove).toMatchObject({ angle: 90, length: 60 })
    expect(housing.features.some((feature) => feature.kind === 'minifix' && feature.depth === 13.5)).toBe(false)

    const cam = mating.features.find((feature) => feature.kind === 'minifix' && feature.depth === 13.5)
    expect(cam).toMatchObject({ pin: false, diameter: 15 })
    expect(Math.abs((cam!.y ?? 0) - 55)).toBeLessThan(0.01)
    expect(mating.features.some((feature) => feature.kind === 'groove' && feature.width === 12)).toBe(false)
  })

  it('gives the Cabineo housing panel the pocket and the mating panel only the Ø5 pilot', () => {
    const housing = sideOf('cabineo')
    const mating = partOf('cabineo', 'top')
    const pocket = housing.features.find((feature) => feature.kind === 'groove' && feature.width === 17)
    expect(pocket).toMatchObject({ depth: 11, length: 34, angle: 90 })
    expect(housing.features.some((feature) => feature.kind === 'dowel' && feature.diameter === 5 && feature.depth === 12)).toBe(false)

    const pilot = mating.features.find((feature) => feature.kind === 'dowel' && feature.diameter === 5 && feature.depth === 12)
    expect(pilot).toBeTruthy()
    expect(Math.abs((pilot!.y ?? 0) - 25)).toBeLessThan(0.01)
    expect(mating.features.some((feature) => feature.kind === 'groove' && feature.width === 17)).toBe(false)
  })

  it('writes the split into the CNC program: pocket on one part, cam on the other', () => {
    const genifix = projectOf('genifix')
    const housing = genifix.parts.find((part) => part.role === 'sideLeft')!
    const mating = genifix.parts.find((part) => part.role === 'top')!
    expect(opsOf(housing).some((op) => op.kind === 'groove' && op.width === 12)).toBe(true)
    expect(opsOf(mating).some((op) => op.kind === 'drill' && op.diameter === 15 && op.depth === 13.5)).toBe(true)
    expect(opsOf(mating).some((op) => op.kind === 'groove' && op.width === 12)).toBe(false)

    const text = combinedProjectGcode(genifix, DEFAULT_MACHINE).text
    expect(gcodeBlock(text, mating.code)).toContain('T14')
    expect(gcodeBlock(text, housing.code)).not.toContain('T14')

    const cabineo = projectOf('cabineo')
    const shoe = cabineo.parts.find((part) => part.role === 'sideLeft')!
    const cover = cabineo.parts.find((part) => part.role === 'top')!
    expect(opsOf(shoe).some((op) => op.kind === 'groove' && op.width === 17)).toBe(true)
    expect(opsOf(cover).some((op) => op.kind === 'drill' && op.diameter === 5 && op.depth === 12)).toBe(true)
    const cabineoText = combinedProjectGcode(cabineo, DEFAULT_MACHINE).text
    expect(gcodeBlock(cabineoText, cover.code)).toContain('X120.000 Y25.000')
    expect(gcodeBlock(cabineoText, shoe.code)).not.toContain('X120.000 Y25.000')
  })

  it('counts the connectors in the hardware list', () => {
    const combined = hardwareLines({ parts: projectOf('dowelMinifix').parts, connectorSystem: 'dowelMinifix' })
    expect(combined.find((line) => line.key === 'minifix')?.quantity ?? 0).toBeGreaterThan(0)
    expect(combined.find((line) => line.key === 'dowel')?.quantity ?? 0).toBeGreaterThan(0)

    const genifix = hardwareLines({ parts: projectOf('genifix').parts, connectorSystem: 'genifix' })
    expect(genifix.find((line) => line.key === 'genifix')).toBeTruthy()
    expect(genifix.find((line) => line.key === 'minifix')).toBeUndefined()

    const cabineo = hardwareLines({ parts: projectOf('cabineo').parts, connectorSystem: 'cabineo' })
    expect(cabineo.find((line) => line.key === 'cabineo')?.quantity ?? 0).toBeGreaterThan(0)
  })

  it('drives features and hardware count from the one editable specification', () => {
    expect(NESTED_CONNECTORS.genifix.pocket).toEqual({ length: 60, width: 12, depth: 10 })
    expect(NESTED_CONNECTORS.genifix.cam).toEqual({ diameter: 15, depth: 13.5 })
    expect(NESTED_CONNECTORS.cabineo.pocket).toEqual({ length: 34, width: 17, depth: 11 })
    expect(NESTED_CONNECTORS.cabineo.pilot).toEqual({ diameter: 5, depth: 12 })

    const genifix = buildFurnitureProject('cabinet', {
      connectorSystem: 'genifix', genifixPocketLength: 70, genifixPocketWidth: 14, genifixCamDiameter: 16, genifixCamDepth: 12,
    })
    const housing = genifix.parts.find((part) => part.role === 'sideLeft')!
    const mating = genifix.parts.find((part) => part.role === 'top')!
    expect(housing.features.find((feature) => feature.tag === 'genifix-pocket')).toMatchObject({ width: 14, length: 70 })
    expect(mating.features.find((feature) => feature.tag === 'genifix')).toMatchObject({ diameter: 16, depth: 12 })
    expect(opsOf(mating).some((op) => op.kind === 'drill' && op.diameter === 16 && op.depth === 12)).toBe(true)
    expect(hardwareLines({ parts: genifix.parts, connectorSystem: 'genifix' }).find((line) => line.key === 'genifix')?.detail).toBe('Ø16')

    const cabineo = buildFurnitureProject('cabinet', {
      connectorSystem: 'cabineo', cabineoPocketLength: 40, cabineoPocketWidth: 18, cabineoPocketDepth: 9, cabineoPilotDiameter: 6, cabineoPilotDepth: 14,
    })
    const cover = cabineo.parts.find((part) => part.role === 'top')!
    expect(cover.features.find((feature) => feature.tag === 'cabineo-pilot')).toMatchObject({ diameter: 6, depth: 14 })
    expect(opsOf(cover).some((op) => op.kind === 'drill' && op.diameter === 6 && op.depth === 14)).toBe(true)
    const cabLines = hardwareLines({ parts: cabineo.parts, connectorSystem: 'cabineo' })
    expect(cabLines.find((line) => line.key === 'cabineo')?.detail).toBe('40 × 18 × 9')
    // The pilot is part of Cabineo and must not inflate the dowel count.
    const realDowels = cabineo.parts.reduce((sum, part) => sum + part.features
      .filter((feature) => feature.kind === 'dowel' && feature.tag !== 'cabineo-pilot')
      .reduce((count, feature) => count + (feature.count ?? 1), 0) * part.quantity, 0)
    expect(cover.features.filter((feature) => feature.tag === 'cabineo-pilot')).toHaveLength(3)
    expect(cabLines.find((line) => line.key === 'dowel')?.quantity).toBe(realDowels)
  })
})
