import { describe, expect, it } from 'vitest'
import {
  CONNECTOR_SYSTEMS, DRAWER_SYSTEMS, HINGE_SYSTEMS, LIFT_SYSTEMS, PROFILE_HANDLES,
  hardwareLines, hingeById,
} from '../src/renderer/features/manufacturing/furnitureHardware'
import { FITTING_MODELS, HANDLE_BAR_MODELS, HANDLE_KNOB_MODELS, defaultHandleModel, fittingById, fittingFor, fittingKindName, handleModelFor, plateModelFor } from '../src/renderer/features/manufacturing/furnitureFittings'
import { FURNITURE_CATALOG, catalogProject } from '../src/renderer/features/manufacturing/furnitureCatalog'
import { buildFurnitureProject } from '../src/renderer/features/manufacturing/furnitureProjects'

const LANGUAGES = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const

describe('branded fittings catalogue', () => {
  it('names every fitting type in all eight languages', () => {
    const kinds = [...new Set(FITTING_MODELS.map((model) => model.kind))]
    expect(kinds.length).toBeGreaterThan(10)
    for (const kind of kinds) {
      for (const language of LANGUAGES) {
        expect(fittingKindName(kind, language).trim().length).toBeGreaterThan(2)
      }
      // A type is copy, not a model name: it cannot stay English everywhere.
      expect(LANGUAGES.filter((language) => fittingKindName(kind, language) !== fittingKindName(kind, 'en')).length).toBe(7)
    }
  })

  it('gives every selectable hardware option a branded model', () => {
    for (const entry of HINGE_SYSTEMS.filter((system) => system.id !== 'none')) {
      expect(fittingFor('hinge', entry.id)?.brand, entry.id).toBeTruthy()
    }
    for (const entry of DRAWER_SYSTEMS) expect(fittingFor('drawer', entry.id)?.brand, entry.id).toBeTruthy()
    for (const entry of LIFT_SYSTEMS.filter((system) => system.id !== 'none')) {
      expect(fittingFor('lift', entry.id)?.brand, entry.id).toBeTruthy()
    }
    for (const entry of CONNECTOR_SYSTEMS) expect(fittingFor('connector', entry.id)?.brand, entry.id).toBeTruthy()
    for (const entry of PROFILE_HANDLES) expect(fittingFor('profile', entry.id)?.brand, entry.id).toBeTruthy()
  })

  it('orders the mounting plate with the hinge family', () => {
    const plateBrand: Record<string, string> = {
      clipTop110: 'Blum', clipTop71B: 'Blum', mini26: 'Blum', angled45: 'Blum',
      metalla510: 'Häfele', gtvEchc09: 'GTV',
    }
    for (const entry of HINGE_SYSTEMS.filter((system) => system.id !== 'none')) {
      const project = buildFurnitureProject('cabinet', { hingeSystem: entry.id })
      const line = hardwareLines({ parts: project.parts, hingeSystem: project.options.hingeSystem })
        .find((candidate) => candidate.key === 'plate')
      expect(line, entry.id).toBeTruthy()
      const model = fittingById(line!.fittingId!)
      expect(model?.kind, entry.id).toBe('hingePlate')
      expect(model?.brand, entry.id).toBe(plateBrand[entry.id])
      expect(model?.model.trim().length, entry.id).toBeGreaterThan(2)
      // The row names the maker and still tells the shop the size.
      expect(line?.detail || model?.size, entry.id).toBeTruthy()
    }
    // A project without a hinge choice still orders the plate of the default Blum hinge.
    expect(plateModelFor('clipTop110')?.brand).toBe('Blum')
    expect(plateModelFor('none')).toBeUndefined()
  })

  it('shows the maker behind a hinge, a runner and a leg in the bill', () => {
    const cabinet = buildFurnitureProject('cabinet', { hingeSystem: 'metalla510' })
    const cabinetLines = hardwareLines({ parts: cabinet.parts, hingeSystem: cabinet.options.hingeSystem })
    expect(fittingById(cabinetLines.find((line) => line.key === 'hinge')!.fittingId!)?.brand).toBe('Häfele')

    const chest = buildFurnitureProject('chest', { drawerSystem: 'matrixBoxP' })
    const chestLines = hardwareLines({ parts: chest.parts, drawerSystem: chest.options.drawerSystem })
    expect(chestLines.find((line) => line.key === 'drawerSystem')?.labelKey).toBe('ui.hw_drawer_matrixboxp')
    expect(fittingById(chestLines.find((line) => line.key === 'drawerSystem')!.fittingId!)?.brand).toBe('Häfele')

    const gtv = buildFurnitureProject('cabinet', { hingeSystem: 'gtvEchc09' })
    const gtvLines = hardwareLines({ parts: gtv.parts, hingeSystem: gtv.options.hingeSystem })
    expect(fittingById(gtvLines.find((line) => line.key === 'hinge')!.fittingId!)?.brand).toBe('GTV')

    const onLegs = buildFurnitureProject('kitchen', { legHeight: 100 })
    const leg = hardwareLines({ parts: onLegs.parts, legHeight: onLegs.options.legHeight }).find((line) => line.key === 'leg')
    expect(leg?.quantity).toBeGreaterThan(0)
    expect(leg?.detail).toBe('100 mm')
    expect(fittingById(leg!.fittingId!)?.kind).toBe('leg')
    // A wooden table leg is a cut part, not a bought fitting.
    const table = buildFurnitureProject('table')
    expect(hardwareLines({ parts: table.parts, legHeight: table.options.legHeight }).some((line) => line.key === 'leg')).toBe(false)
  })

  it('sells a bar handle in several lengths and names it in the bill', () => {
    expect(HANDLE_BAR_MODELS.length + HANDLE_KNOB_MODELS.length).toBeGreaterThan(10)
    for (const model of HANDLE_BAR_MODELS) {
      expect(model.brand).toBeTruthy()
      expect(model.lengths?.length, model.id).toBeGreaterThan(0)
    }
    // The families with published overall lengths offer a real choice.
    expect(fittingById('hafele-boros')?.lengths?.map((entry) => entry.spacing)).toEqual([128, 160, 192, 256])
    expect(fittingById('hafele-boros')?.lengths?.[1].length).toBe(202)

    const project = buildFurnitureProject('cabinet', { handleType: 'bar', handleModel: 'hafele-boros', handleSpacing: 160, handleLength: 202 })
    const line = hardwareLines({
      parts: project.parts,
      handleType: project.options.handleType,
      handleModel: project.options.handleModel,
      handleSpacing: project.options.handleSpacing,
      handleLength: project.options.handleLength,
    }).find((entry) => entry.key === 'handle')
    expect(fittingById(line!.fittingId!)?.model).toBe('Boros')
    expect(line?.detail).toBe('C 160 · L 202 mm')

    // A handle family without a published overall length still gives the centres.
    expect(fittingById(defaultHandleModel())?.brand).toBe('Häfele')
  })

  it('names a knob with its maker and size, and the catalogue shows it', () => {
    expect(HANDLE_KNOB_MODELS.length).toBeGreaterThan(3)
    for (const knob of HANDLE_KNOB_MODELS) expect(knob.size).toMatch(/Ø/)

    const withKnobs = buildFurnitureProject('cabinet', { handleType: 'knob', handleModel: 'gtv-terni' })
    const line = hardwareLines({ parts: withKnobs.parts, handleType: withKnobs.options.handleType, handleModel: withKnobs.options.handleModel })
      .find((entry) => entry.key === 'handle')
    expect(fittingById(line!.fittingId!)?.brand).toBe('GTV')
    expect(line?.detail).toBe('Ø30 × 29 · GZ-TERNI-1-05')

    // A family saved for the other type never leaks into the bill.
    expect(handleModelFor('bar', 'gtv-terni')?.kind).toBe('handleBar')
    expect(handleModelFor('knob', 'hafele-bayswater')?.kind).toBe('handleKnob')

    // Classic catalogue models carry a branded knob, not an empty cell.
    const project = catalogProject(FURNITURE_CATALOG.find((item) => item.id === 'chest-classic')!)
    const catalogLine = hardwareLines({
      parts: project.parts,
      handleType: project.options.handleType,
      handleModel: project.options.handleModel,
      handleSpacing: project.options.handleSpacing,
      handleLength: project.options.handleLength,
    }).find((entry) => entry.key === 'handle')
    expect(fittingById(catalogLine!.fittingId!)?.brand).toBe('Häfele')
  })

  it('keeps the sizes language neutral and every select resolvable', () => {
    for (const model of FITTING_MODELS) {
      // The size is read next to a model code, so it uses the same decimal point.
      if (model.size) expect(model.size, model.id).not.toMatch(/\d,\d/)
      if (model.select) expect(fittingFor(model.select.kind, model.select.id)?.id).toBe(model.id)
    }
  })

  it('drills the cup the new branded hinge asks for', () => {
    // The editor writes these two values when the shop picks the model.
    expect(hingeById('metalla510')).toMatchObject({ cupDiameter: 35, cupDepth: 12.5 })
    expect(hingeById('gtvEchc09')).toMatchObject({ cupDiameter: 35, cupDepth: 12 })
    const door = buildFurnitureProject('cabinet', { hingeSystem: 'gtvEchc09' }).parts.find((part) => part.role === 'doorLeft')!
    expect(door.features.filter((feature) => feature.kind === 'hingeCup')).toHaveLength(2)
  })
})
