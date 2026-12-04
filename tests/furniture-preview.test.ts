import { describe, expect, it } from 'vitest'
import { buildFurnitureProject } from '../src/renderer/features/manufacturing/furnitureProjects'
import { furnitureIsoSvg, libraryThumbnail, partGroup, previewBoxes, previewInfo } from '../src/renderer/features/manufacturing/furniturePreview'
import { sampleEntries } from '../src/renderer/features/manufacturing/furnitureLibrary'
import { assembledProjectGroups, assembledProjectSceneGroups, hardwareBoxes, projectBodies } from '../src/renderer/features/manufacturing/furnitureProjectGeometry'
import { hardwareLines } from '../src/renderer/features/manufacturing/furnitureHardware'
import { createImportedMesh, GROUND_LEVEL } from '../src/renderer/features/mesh/meshIo'

describe('furniture preview and inspection', () => {
  it('draws a library thumbnail from the piece itself', () => {
    const wardrobe = buildFurnitureProject('wardrobe')
    const svg = furnitureIsoSvg(wardrobe, { width: 84, height: 64 })
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('viewBox="0 0 84 64"')
    const polygons = svg.match(/<polygon /g) ?? []
    expect(polygons.length).toBeGreaterThanOrEqual(wardrobe.parts.length * 2)
    expect(svg).not.toMatch(/NaN|Infinity/)
    // Different pieces get different drawings.
    expect(furnitureIsoSvg(buildFurnitureProject('table'))).not.toBe(furnitureIsoSvg(wardrobe))
  })

  it('keeps a library drawing until the saved piece changes', () => {
    const height = 300
    const size = { width: 84, height: 64 }
    const entry = sampleEntries()[0]
    const drawing = libraryThumbnail(entry, size)
    // The project tab redraws its rows on every keystroke; a copy of the same
    // saved piece must hit the kept drawing instead of building it again.
    expect(libraryThumbnail({ ...entry }, size)).toBe(drawing)
    // Saving over a piece keeps its id but moves savedAt, so an edited cabinet
    // can never stay on the shelf looking like its old self.
    const resaved = {
      ...entry,
      savedAt: entry.savedAt + 1,
      parts: entry.parts.map((part) => ({
        ...part,
        assembly: {
          ...part.assembly,
          position: [part.assembly.position[0], part.assembly.position[1] + height, part.assembly.position[2]] as [number, number, number],
        },
      })),
    }
    expect(libraryThumbnail(resaved, size)).not.toBe(drawing)
    expect(libraryThumbnail(resaved, size)).toBe(furnitureIsoSvg(resaved, size))
    // A shipped sample rebuilt in place keeps its save time, so only its builder
    // generation tells the kept drawing that the shape moved.
    const rebuiltInPlace = { ...resaved, savedAt: entry.savedAt, version: (entry.version ?? 0) + 1 }
    expect(libraryThumbnail(rebuiltInPlace, size)).not.toBe(drawing)
  })

  it('shows the wardrobe rail as hardware, never as a panel', () => {
    const wardrobe = buildFurnitureProject('wardrobe', { width: 1200, height: 2200, depth: 580, hangingRail: true })
    const railBox = previewBoxes(wardrobe).find((box) => box.role === 'rail')
    expect(railBox).toBeTruthy()
    // The middle side cuts the tube: the first rod spans one half only.
    expect(railBox!.size[0]).toBe(591 - 18 - 10)
    const hardware = assembledProjectGroups(wardrobe).find((group) => group.key === 'hardware')!
    hardware.geometry.computeBoundingBox()
    expect(hardware.geometry.boundingBox!.max.y).toBeGreaterThan(2000)
    // The rail is not a part, so the cut list never sees a 25 mm "panel".
    expect(wardrobe.parts.some((part) => String(part.role) === 'rail')).toBe(false)
    expect(previewBoxes(buildFurnitureProject('cabinet')).some((box) => box.role === 'rail')).toBe(false)
    const lines = hardwareLines({ parts: wardrobe.parts, hangingRailLength: railBox!.size[0] })
    expect(lines.some((line) => line.key === 'hangingRail')).toBe(true)
    expect(lines.find((line) => line.key === 'hangingRail')!.detail).toContain('Ø25')
  })

  it('keeps removable shelves on pins and fixed shelves screwed down', () => {
    const pins = buildFurnitureProject('cabinet', {
      width: 800, height: 720, depth: 560, shelfCount: 2, doorCount: 2, shelfSupport: 'pins',
    })
    const pinShelf = pins.parts.find((part) => part.role === 'shelf')!
    expect(pinShelf.features.some((feature) => feature.kind === 'dowel')).toBe(false)
    expect(pins.parts.find((part) => part.role === 'sideLeft')!.features.some((feature) => feature.kind === 'shelfPin')).toBe(true)
    expect(previewInfo(pinShelf, pins).note).toBe('ui.preview_shelf_pins')

    const fixed = buildFurnitureProject('cabinet', {
      width: 800, height: 720, depth: 560, shelfCount: 2, doorCount: 2, shelfSupport: 'fixed',
    })
    const fixedShelf = fixed.parts.find((part) => part.role === 'shelf')!
    expect(fixedShelf.features.some((feature) => feature.kind === 'dowel')).toBe(true)
    expect(fixed.parts.find((part) => part.role === 'sideLeft')!.features.some((feature) => feature.kind === 'shelfPin')).toBe(false)
    expect(previewInfo(fixedShelf, fixed).note).toBe('ui.preview_shelf_fixed')

    // The sample wardrobe keeps its shelves removable.
    expect(buildFurnitureProject('wardrobe').options.shelfSupport).toBe('pins')
    expect(buildFurnitureProject('builtIn').options.shelfSupport).toBe('fixed')
  })

  it('draws the L profile in the reveal of the 3D look', () => {
    const kitchen = buildFurnitureProject('kitchen', {
      width: 1800, height: 720, depth: 560, doorCount: 4,
      handleType: 'profile', handleProfile: 'l49', longLowerHandle: true,
    })
    const profile = projectBodies(kitchen).filter((body) => body.role === 'profile')
    // The stock strip under the base run and the strip under the wall doors.
    expect(profile.length).toBeGreaterThanOrEqual(2)
    const boxes = profile.map((body) => {
      body.geometry.computeBoundingBox()
      return body.geometry.boundingBox!
    })
    for (const box of boxes) {
      // Never down or past the side panels.
      expect(box.min.x).toBeGreaterThanOrEqual(-0.01)
      expect(box.max.x).toBeLessThanOrEqual(1800.01)
    }
    // One strip closes the 14 mm reveal at the top of the lower run.
    const base = boxes.find((box) => box.max.y <= 720)!
    expect(base).toBeTruthy()
    expect(base.max.y).toBeGreaterThan(680)
    expect(base.max.y - base.min.y).toBeGreaterThan(8)
    expect(base.max.x - base.min.x).toBeGreaterThan(1700)
    // The other one sits at the bottom of the wall doors.
    expect(boxes.some((box) => box.min.y > 1000)).toBe(true)
    for (const body of profile) {
      expect(partGroup(body.role)).toBe('metal')
      expect(previewInfo(body, kitchen).note).toBe('ui.preview_profile')
    }
    const plain = buildFurnitureProject('kitchen', {
      width: 1800, height: 720, depth: 560, doorCount: 4, handleType: 'bar', longLowerHandle: false,
    })
    expect(projectBodies(plain).some((body) => body.role === 'profile')).toBe(false)
  })

  it('explains drawers, doors and the rail in the 3D look', () => {
    const chest = buildFurnitureProject('chest', { drawerCount: 4 })
    const front = chest.parts.find((part) => part.role === 'drawerFront')!
    expect(previewInfo(front, chest).note).toBe('ui.preview_drawer_front')
    const box = chest.parts.find((part) => part.role === 'drawerSide')!
    expect(previewInfo(box, chest).note).toBe('ui.preview_drawer_box')

    const cabinet = buildFurnitureProject('cabinet', { width: 800, height: 720, depth: 560, doorCount: 2, shelfCount: 1 })
    const door = cabinet.parts.find((part) => part.role === 'doorLeft')!
    expect(previewInfo(door, cabinet).note).toBe('ui.preview_door')
    const top = cabinet.parts.find((part) => part.role === 'top')!
    expect(previewInfo(top, cabinet).note).toBe('ui.preview_carcass')
    expect(previewInfo({ role: 'rail', nameKey: 'ui.hw_hanging_rail' }, cabinet).title).toBe('ui.hw_hanging_rail')
  })

  it('stands every group of a created piece on the same floor', () => {
    const kitchen = buildFurnitureProject('kitchen', {
      width: 1800, height: 820, depth: 560, doorCount: 4, worktop: true, plinthHeight: 100, legHeight: 100,
      upperHeight: 720, upperDepth: 350, upperDoorCount: 4, upperGap: 550,
    })
    const groups = assembledProjectSceneGroups(kitchen)
    expect(groups.length).toBeGreaterThanOrEqual(3)
    // Every group is shifted by the same amount, so the assembly is intact and
    // the lowest panel is on the scene floor.
    let lowest = Number.POSITIVE_INFINITY
    for (const group of groups) {
      group.geometry.computeBoundingBox()
      lowest = Math.min(lowest, group.geometry.boundingBox!.min.y)
    }
    expect(Math.abs(lowest)).toBeLessThan(0.01)
    // The worktop still sits above the base carcass after the shift (the
    // carcass group also carries the wall row, so it reaches above the top).
    const worktop = groups.find((group) => group.key === 'worktop')!
    worktop.geometry.computeBoundingBox()
    expect(worktop.geometry.boundingBox!.min.y).toBeGreaterThan(780)
    expect(worktop.geometry.boundingBox!.min.y).toBeLessThan(900)

    // The scene mesh keeps the assembly's own placement instead of grounding
    // each group on its own, which was the "legs in the air" bug.
    const placed = groups.map((group) => createImportedMesh(`group-${group.key}`, group.geometry, { keepPlacement: true }))
    expect(placed.every((mesh) => Math.abs(mesh.position[1] - GROUND_LEVEL) < 1e-9)).toBe(true)
    const grounded = groups.map((group) => createImportedMesh(`group-${group.key}`, group.geometry.clone()))
    expect(new Set(grounded.map((mesh) => mesh.position[1].toFixed(3))).size).toBeGreaterThan(1)
  })

  it('shows the black adjustable legs, plinth corners and hinge arms', () => {
    const kitchen = buildFurnitureProject('kitchen', {
      width: 1800, height: 820, depth: 560, doorCount: 4, worktop: true, plinthHeight: 100, legHeight: 100,
      upperHeight: 720, upperDepth: 350, upperDoorCount: 4, upperGap: 550,
    })
    // One black plastic leg body, built from the real round Ø30 fitting.
    const legs = projectBodies(kitchen).filter((body) => body.role === 'leg')
    expect(legs).toHaveLength(1)
    expect(legs[0].material).toBe('plastic')
    const legBoxes = hardwareBoxes(kitchen).filter((box) => box.nameKey === 'ui.hw_legs')
    expect(legBoxes).toHaveLength(6)
    expect(legBoxes.every((box) => box.shape === 'round' && box.size[0] === 50)).toBe(true)
    // The plinth boards meet in a clipped corner, not a bare butt joint.
    const corners = hardwareBoxes(kitchen).filter((box) => box.nameKey === 'ui.hw_plinth_corner')
    expect(corners.length).toBeGreaterThanOrEqual(4)
    expect(corners.every((box) => box.role === 'hardware')).toBe(true)
    // A door shows a hinge arm, not only a 5 mm screw hole.
    const arms = hardwareBoxes(kitchen).filter((box) => box.nameKey === 'ui.hw_hinges' && box.role === 'hardware')
    expect(arms.length).toBeGreaterThan(0)
    // Drawer runners are visible on the drawer side, not hidden in the panel.
    const chest = buildFurnitureProject('chest', { drawerCount: 3 })
    expect(hardwareBoxes(chest).some((box) => box.nameKey === 'ui.hw_slides' && box.role === 'hardware')).toBe(true)
  })
})
