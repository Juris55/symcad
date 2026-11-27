import { describe, expect, it } from 'vitest'
import { buildFurnitureProject } from '../src/renderer/features/manufacturing/furnitureProjects'
import { hardwareBoxes, projectHardwareBodies } from '../src/renderer/features/manufacturing/furnitureProjectGeometry'
import { HIDDEN_HARDWARE_COLOR, furnitureIsoSvg, previewBoxes, previewInfo } from '../src/renderer/features/manufacturing/furniturePreview'
import { hardwareLines } from '../src/renderer/features/manufacturing/furnitureHardware'
import {
  attachFitting, attachedQuantity, loadFittingModels, removeAttachedFitting, removeFittingModel, saveFittingModel,
  type FittingModelStorage,
} from '../src/renderer/features/manufacturing/customFittings'

/** A localStorage stand-in, so the shop's list can be checked without a browser. */
function memoryStore(): FittingModelStorage {
  let value: string | null = null
  return {
    getItem: () => value,
    setItem: (_key: string, next: string) => { value = next },
  }
}

describe('fittings in the piece and in the shop catalogue', () => {
  it('places the hidden joinery and the handle as their own bodies', () => {
    const cabinet = buildFurnitureProject('cabinet', {
      width: 800, height: 720, depth: 560, doorCount: 2, shelfCount: 2, handleType: 'bar',
    })
    const boxes = hardwareBoxes(cabinet)
    // Hinge cups and plates are inside the door and the side panel.
    expect(boxes.some((box) => box.role === 'hardwareHidden' && box.nameKey === 'ui.hw_hinges')).toBe(true)
    expect(boxes.some((box) => box.role === 'hardwareHidden' && box.nameKey === 'ui.hw_plates')).toBe(true)
    // A handle is what the shop sees on the front.
    expect(boxes.some((box) => box.role === 'hardware' && box.nameKey === 'ui.hw_handles')).toBe(true)
    for (const box of boxes) {
      expect(box.size.every((value) => Number.isFinite(value) && value > 0)).toBe(true)
      expect(box.position.every((value) => Number.isFinite(value))).toBe(true)
    }

    const bodies = projectHardwareBodies(cabinet)
    expect(bodies.map((body) => body.role).sort()).toEqual(['hardware', 'hardwareHidden'])
    const hidden = bodies.find((body) => body.role === 'hardwareHidden')!
    expect(previewInfo(hidden, cabinet).note).toBe('ui.preview_hidden_note')
    expect(previewInfo(bodies.find((body) => body.role === 'hardware')!, cabinet).note).toBe('ui.preview_hardware_note')
    // A piece with no fronts and no legs still has hidden joinery to look at.
    const shelf = buildFurnitureProject('bookcase')
    expect(projectHardwareBodies(shelf).some((body) => body.role === 'hardwareHidden')).toBe(true)
  })

  it('draws the fittings in the catalogue and library picture', () => {
    const wardrobe = buildFurnitureProject('wardrobe', { hangingRail: true })
    const drawn = previewBoxes(wardrobe).filter((box) => box.role === 'hardware' || box.role === 'hardwareHidden')
    expect(drawn.length).toBeGreaterThan(0)
    // The hidden ones are marked, so the drawing paints them over the panel.
    const hidden = drawn.filter((box) => box.hidden)
    expect(hidden.length).toBeGreaterThan(0)
    expect(hidden.every((box) => box.role === 'hardwareHidden')).toBe(true)
    // The drawn picture paints the hidden fittings, so a catalogue or library
    // thumbnail shows them too, not only the 3D look.
    expect(furnitureIsoSvg(wardrobe, { width: 120, height: 90 })).toContain(HIDDEN_HARDWARE_COLOR)
  })

  it('adds a maker the app never shipped, with a photo, and orders it with a piece', () => {
    const store = memoryStore()
    const models = saveFittingModel({
      brand: 'Hettich', model: 'Sensys 8645i', kind: 'hingeSoft', size: 'Ø35 × 12.5 · 110°',
      image: 'data:image/jpeg;base64,AAAA',
    }, store)
    expect(models).toHaveLength(1)
    expect(models[0].id.startsWith('own-')).toBe(true)
    expect(loadFittingModels(store)[0].image).toBe('data:image/jpeg;base64,AAAA')

    const once = attachFitting(undefined, models[0])
    const twice = attachFitting(once, models[0])
    expect(attachedQuantity(twice, models[0].id)).toBe(2)

    const project = buildFurnitureProject('cabinet', { customFittings: twice })
    const line = hardwareLines({
      parts: project.parts,
      customFittings: project.options.customFittings,
    }).find((entry) => entry.key === `custom-${models[0].id}`)
    expect(line?.quantity).toBe(2)
    expect(line?.detail).toBe('Ø35 × 12.5 · 110°')
    // The order keeps the maker and the model, not only a catalogue id.
    expect(line?.fittingId).toBe(models[0].id)
    expect(twice[0]).toMatchObject({ brand: 'Hettich', model: 'Sensys 8645i' })

    expect(removeAttachedFitting(twice, models[0].id)).toHaveLength(0)
    expect(removeFittingModel(models[0].id, store)).toHaveLength(0)
  })

  it('keeps a model without a size usable', () => {
    const store = memoryStore()
    const [model] = saveFittingModel({ brand: 'Local', model: 'Custom hinge', kind: 'hinge', size: '' }, store)
    expect(model.size).toBe('')
    const project = buildFurnitureProject('cabinet', { customFittings: attachFitting(undefined, model) })
    const line = hardwareLines({ parts: project.parts, customFittings: project.options.customFittings })
      .find((entry) => entry.key === `custom-${model.id}`)
    expect(line?.quantity).toBe(1)
    expect(line?.detail).toBe('')
  })
})
