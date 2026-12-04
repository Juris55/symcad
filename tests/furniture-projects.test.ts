import { describe, expect, it } from 'vitest'
import {
  EDGE_THICKNESSES, buildFurnitureProject, defaultProjectOptions, projectArea, railSpecs,
} from '../src/renderer/features/manufacturing/furnitureProjects'
import {
  assembledProjectGeometry, assembledProjectGroups, combinedProjectGcode, splitProjectGeometry,
} from '../src/renderer/features/manufacturing/furnitureProjectGeometry'
import { labelSheetHtml, partMachining, partQrPayload, type LabelTexts } from '../src/renderer/features/manufacturing/partLabels'
import { formatDimension } from '../src/renderer/features/manufacturing/furnitureDimensions'
import { DEFAULT_MACHINE } from '../src/renderer/features/manufacturing/toolpath'
import { hardwareLines, PROFILE_REVEAL } from '../src/renderer/features/manufacturing/furnitureHardware'

const texts: LabelTexts = {
  projectTitle: 'Cabinet', part: 'Part', size: 'Size', material: 'Material',
  edgeBanding: 'ABS edges', holes: 'Holes', milling: 'Milling',
  qrHint: 'Scan the QR code.', quantity: 'Qty', abs: 'ABS',
  edges: { front: 'Front', back: 'Back', left: 'Left', right: 'Right' },
}

describe('whole furniture projects', () => {
  it('builds a cabinet with the whole carcass, fronts, shelves and plinth', () => {
    const project = buildFurnitureProject('cabinet', { width: 800, height: 720, depth: 560, shelfCount: 2, doorCount: 2, plinthHeight: 80 })
    const roles = project.parts.map((part) => part.role)
    for (const role of ['sideLeft', 'sideRight', 'top', 'bottom', 'back', 'shelf', 'doorLeft', 'doorRight', 'plinth']) {
      expect(roles, role).toContain(role as never)
    }
    expect(project.parts.filter((part) => part.role === 'shelf')).toHaveLength(2)
    expect(project.parts.filter((part) => part.role === 'doorLeft' || part.role === 'doorRight')).toHaveLength(2)
    expect(projectArea(project)).toBeGreaterThan(2)
    for (const part of project.parts) {
      expect(part.code).toMatch(/^SK-\d{2}$/)
    }
  })

  it('puts a partition behind every pair of inner doors', () => {
    const dividerXs = (doors: number, width = doors === 2 ? 1200 : 1800) => buildFurnitureProject('cabinet', {
      width, height: 720, depth: 560, doorCount: doors, shelfCount: 1, drawerCount: 0,
    }).parts.filter((part) => part.role === 'divider').map((part) => part.assembly.position[0] + part.assembly.size[0] / 2)
    // Two doors hinge on the outer sides: no partition between them. A carcass
    // 900 mm and wider still gets its middle side, because a shelf that wide
    // sags under what is put on it; a 600 mm unit needs none.
    expect(dividerXs(2, 600)).toHaveLength(0)
    expect(dividerXs(2)).toHaveLength(1)
    // Four doors: the two middle doors meet on one centre partition.
    const four = dividerXs(4)
    expect(four).toHaveLength(1)
    expect(Math.abs(four[0] - 900)).toBeLessThan(6)
    // Six doors: two partitions, one per pair.
    expect(dividerXs(6)).toHaveLength(2)
    // The shelves stop at the partition instead of passing through it.
    const project = buildFurnitureProject('cabinet', {
      width: 1800, height: 720, depth: 560, doorCount: 4, shelfCount: 1,
    })
    const shelves = project.parts.filter((part) => part.role === 'shelf')
    expect(shelves).toHaveLength(2)
    expect(shelves.every((part) => part.assembly.size[0] < 880)).toBe(true)
    // A four-door wardrobe has one partition and a rail in each bay, so no
    // tube runs through the panel.
    const wardrobe = buildFurnitureProject('wardrobe', { width: 1800, height: 2200, doorCount: 4, hangingRail: true })
    const divider = wardrobe.parts.find((part) => part.role === 'divider')!
    const dividerCentre = divider.assembly.position[0] + divider.assembly.size[0] / 2
    const rails = railSpecs(wardrobe)
    expect(rails).toHaveLength(2)
    expect(rails[0].position[0] + rails[0].length).toBeLessThan(dividerCentre)
    expect(rails[1].position[0]).toBeGreaterThan(dividerCentre)
  })

  it('puts a centre partition in a four-door wall run', () => {
    const kitchen = buildFurnitureProject('kitchen', {
      width: 2400, height: 820, depth: 560, doorCount: 4, upperHeight: 720, upperDepth: 350,
      upperDoorCount: 4, upperShelfCount: 1,
    })
    const upperDividers = kitchen.parts.filter((part) => part.role === 'divider' && part.code.startsWith('VG-'))
    expect(upperDividers.length).toBeGreaterThanOrEqual(1)
  })

  it('builds a table with a worktop, four legs and aprons', () => {
    const project = buildFurnitureProject('table', { width: 1400, height: 750, depth: 800 })
    const roles = project.parts.map((part) => part.role)
    expect(roles.filter((role) => role === 'leg')).toHaveLength(4)
    expect(roles).toContain('worktop')
    expect(roles).toContain('apron')
    expect(project.parts.every((part) => part.code.startsWith('GA-'))).toBe(true)
  })

  it('offers the five ABS thicknesses on every part', () => {
    expect([...EDGE_THICKNESSES]).toEqual([0.6, 0.8, 1, 1.5, 2])
    const project = buildFurnitureProject('wardrobe', defaultProjectOptions('wardrobe'))
    const door = project.parts.find((part) => part.role === 'doorLeft')!
    expect(door.edgeBanding.front).toBeGreaterThanOrEqual(1)
    expect(door.edgeBanding.left).toBeGreaterThanOrEqual(1.5)
  })

  it('builds a kitchen with upper and lower cabinets and one worktop', () => {
    const project = buildFurnitureProject('kitchen', {
      width: 1800, height: 720, depth: 560, upperHeight: 720, upperDepth: 350,
      upperDoorCount: 4, upperShelfCount: 1, upperGap: 550, longLowerHandle: true,
    })
    const upper = project.parts.filter((part) => part.role.startsWith('upper'))
    expect(upper.length).toBeGreaterThan(6)
    expect(project.parts.filter((part) => part.role === 'worktop')).toHaveLength(1)
    expect(project.parts.filter((part) => part.role === 'plinth')).toHaveLength(1)
    // The worktop is a lower part; no upper cabinet may carry one.
    for (const part of upper) {
      expect(part.role).not.toContain('worktop')
      expect(part.assembly.position[1]).toBeGreaterThan(project.options.height)
    }
    // Upper cabinets are shallower and set back against the wall.
    for (const part of upper) {
      expect(part.assembly.position[2] + part.assembly.size[2]).toBeLessThan(project.options.depth)
    }
  })

  it('puts the selected handle system into the door joinery', () => {
    const base = { width: 800, height: 720, depth: 560, doorCount: 2 }
    const bars = buildFurnitureProject('cabinet', { ...base, handleType: 'bar', handleLength: 160 })
    const barDoor = bars.parts.find((part) => part.role === 'doorLeft')!
    expect(barDoor.features.filter((feature) => feature.kind === 'handleHole')).toHaveLength(2)

    const recessed = buildFurnitureProject('cabinet', { ...base, handleType: 'recessed' })
    expect(recessed.parts.find((part) => part.role === 'doorLeft')!.features.some((feature) => feature.kind === 'pocket')).toBe(true)

    const profile = buildFurnitureProject('kitchen', { ...base, width: 1800, doorCount: 4, longLowerHandle: true })
    const lowerDoor = profile.parts.find((part) => part.role === 'doorLeft')!
    expect(lowerDoor.features.some((feature) => feature.kind === 'groove')).toBe(true)
    expect(lowerDoor.features.some((feature) => feature.kind === 'handleHole')).toBe(false)

    const knob = buildFurnitureProject('cabinet', { ...base, handleType: 'knob' })
    expect(knob.parts.find((part) => part.role === 'doorLeft')!.features.filter((feature) => feature.kind === 'handleHole')).toHaveLength(1)

    const recessedKitchen = buildFurnitureProject('kitchen', {
      ...base, width: 1800, doorCount: 2, upperHeight: 720, upperDepth: 350, upperDoorCount: 2, handleType: 'recessed', longLowerHandle: false,
    })
    const lowerPocket = recessedKitchen.parts.find((part) => part.role === 'doorLeft')!.features.find((feature) => feature.kind === 'pocket')!
    const upperPocket = recessedKitchen.parts.find((part) => part.role === 'upperDoorLeft')!.features.find((feature) => feature.kind === 'pocket')!
    // Base doors are pulled at the top edge, wall doors at the bottom edge.
    expect(lowerPocket.y).toBe(0)
    expect(upperPocket.y).toBeGreaterThan(100)
  })

  it('mills the routed handle profile into the grip edge of every front', () => {
    const base = {
      width: 1800, height: 720, depth: 560,
      upperHeight: 720, upperDepth: 350, upperDoorCount: 2, upperGap: 550,
      handleType: 'profile' as const, handleProfile: 'l53' as const,
    }
    const doors = buildFurnitureProject('kitchen', { ...base, doorCount: 2, drawerCount: 0, longLowerHandle: false })
    const find = (role: string) => doors.parts.find((part) => part.role === role)!
    const band = (role: string, depth: number) => find(role).features
      .filter((feature) => feature.kind === 'groove' && Math.abs((feature.depth ?? 0) - depth) < 0.01)

    // The profile is a rail under the worktop, so the side panels stay plain.
    for (const role of ['sideLeft', 'sideRight']) {
      const side = find(role)
      expect(band(role, 2.7)).toHaveLength(0)
      expect(side.features.some((feature) => feature.angle === 90)).toBe(false)
    }
    // The fronts stop short of the top so the profile has a reveal to fill.
    const plain = buildFurnitureProject('kitchen', {
      ...base, doorCount: 2, drawerCount: 0, handleType: 'bar', longLowerHandle: false,
    })
    expect(plain.parts.find((part) => part.role === 'doorLeft')!.height - find('doorLeft').height).toBe(PROFILE_REVEAL)
    // Base doors take the rebate along the top edge.
    for (const role of ['doorLeft', 'doorRight']) {
      const part = find(role)
      const lines = band(role, 2.7)
      expect(lines.length, role).toBeGreaterThanOrEqual(5)
      for (const line of lines) {
        expect(line.y, role).toBeLessThan(23)
        expect(line.length).toBe(part.width)
      }
    }
    // Wall doors take it along the bottom edge.
    for (const role of ['upperDoorLeft', 'upperDoorRight']) {
      const part = find(role)
      const lines = band(role, 2.7)
      expect(lines.length, role).toBeGreaterThanOrEqual(5)
      for (const line of lines) expect(line.y, role).toBeGreaterThanOrEqual(part.height - 23)
    }

    const profileLine = hardwareLines({
      parts: doors.parts,
      handleType: doors.options.handleType,
      handleProfile: doors.options.handleProfile,
      longLowerHandle: doors.options.longLowerHandle,
      liftSystem: doors.options.liftSystem,
      drawerSystem: doors.options.drawerSystem,
    }).find((line) => line.key === 'handleProfile')!
    expect(profileLine).toBeTruthy()
    expect(profileLine.quantity).toBeGreaterThanOrEqual(1)
    expect(profileLine.detail).toMatch(/L 23 × 50\.8 · \d+ mm/)

    // Drawers replace the base doors and each front carries its own profile.
    const drawers = buildFurnitureProject('kitchen', { ...base, doorCount: 2, drawerCount: 2, longLowerHandle: true })
    expect(drawers.parts.some((part) => part.role === 'doorLeft' || part.role === 'doorRight')).toBe(false)
    const fronts = drawers.parts.filter((part) => part.role === 'drawerFront')
    // Two rows over a middle side: a drawer 1800 mm wide would sag, so the
    // stack is split into two columns of two drawers.
    expect(fronts.length).toBe(4)
    for (const front of fronts) {
      const lines = front.features.filter((feature) => feature.kind === 'groove' && Math.abs((feature.depth ?? 0) - 2.7) < 0.01)
      expect(lines.length).toBeGreaterThanOrEqual(5)
      for (const line of lines) {
        expect(line.y).toBeLessThan(23)
        expect(line.length).toBe(front.width)
      }
    }
    const drawerProfile = hardwareLines({
      parts: drawers.parts, handleType: 'profile', handleProfile: 'l53', longLowerHandle: true,
    }).find((line) => line.key === 'handleProfile')!
    expect(drawerProfile.detail).toMatch(/L 23 × 50\.8/)

    const cProfile = buildFurnitureProject('kitchen', {
      width: 1800, height: 720, depth: 560, doorCount: 2, handleType: 'profile', handleProfile: 'c70', longLowerHandle: false,
    })
    const cLine = hardwareLines({ parts: cProfile.parts, handleType: 'profile', handleProfile: 'c70', longLowerHandle: false })
      .find((line) => line.key === 'handleProfile')!
    expect(cLine.detail).toMatch(/C 23 × 70/)
    const cDoor = cProfile.parts.find((part) => part.role === 'doorLeft')!
    expect(cDoor.features.some((feature) => feature.kind === 'groove' && Math.abs((feature.depth ?? 0) - 3) < 0.01)).toBe(true)

    // Selecting “no handles” must not leave a profile rebate behind.
    const none = buildFurnitureProject('kitchen', {
      width: 1800, height: 720, depth: 560, doorCount: 2, handleType: 'none', longLowerHandle: true,
    })
    const noneDoor = none.parts.find((part) => part.role === 'doorLeft')!
    expect(noneDoor.features.some((feature) => feature.kind === 'groove')).toBe(false)
    expect(hardwareLines({ parts: none.parts, handleType: 'none', longLowerHandle: true })
      .some((line) => line.key === 'handleProfile')).toBe(false)
  })

  it('recesses the wall bottom panel and leaves an 18 mm lip under the upper doors', () => {
    const project = buildFurnitureProject('kitchen', {
      width: 1800, height: 720, depth: 560, doorCount: 2, drawerCount: 0,
      upperHeight: 720, upperDepth: 350, upperDoorCount: 2, upperGap: 550,
      handleType: 'profile', handleProfile: 'l49', longLowerHandle: true,
    })
    const bottom = project.parts.find((part) => part.role === 'upperBottom')!
    expect(bottom.width).toBe(project.options.width - project.options.thickness * 2 - 20)
    expect(bottom.assembly.position[0]).toBe(project.options.thickness + 10)
    const side = project.parts.find((part) => part.role === 'upperSideLeft')!
    const door = project.parts.find((part) => part.role === 'upperDoorLeft')!
    const lip = door.assembly.position[1] - side.assembly.position[1]
    expect(lip).toBeGreaterThanOrEqual(16)
    expect(lip).toBeLessThanOrEqual(20)
    // The wall side panels stay plain too; the strip is mounted under the unit.
    for (const role of ['upperSideLeft', 'upperSideRight']) {
      const part = project.parts.find((entry) => entry.role === role)!
      expect(part.features.filter((feature) => feature.kind === 'groove' && feature.angle === 90)).toHaveLength(0)
    }
  })

  it('puts the long L profile in the reveal between the worktop and the fronts', () => {
    const project = buildFurnitureProject('cabinet', {
      width: 1200, height: 720, depth: 560, doorCount: 2, drawerCount: 0,
      handleType: 'profile', handleProfile: 'l49', longLowerHandle: true,
    })
    const hardware = assembledProjectGroups(project).find((group) => group.key === 'hardware')!
    hardware.geometry.computeBoundingBox()
    const box = hardware.geometry.boundingBox!
    const face = project.options.depth + 1 + project.options.doorThickness
    // Flush with the door faces, never proud of them like a screwed-on bar.
    expect(box.max.z).toBeLessThanOrEqual(face + 0.01)
    // The 23 mm second leg of the L runs back into the carcass.
    expect(box.min.z).toBeLessThanOrEqual(face - 20)
    // It fills the reveal at the top of the run and stays inside the height.
    expect(box.max.y).toBeLessThanOrEqual(project.options.height + 0.01)
    expect(box.min.y).toBeGreaterThanOrEqual(0)
    // A horizontal rail only: it never runs down or past the side panels.
    expect(box.min.x).toBeGreaterThanOrEqual(-0.01)
    expect(box.max.x).toBeLessThanOrEqual(project.options.width + 0.01)
  })

  it('honours the hinge cup diameter and depth in both door families', () => {
    const project = buildFurnitureProject('kitchen', {
      width: 1800, height: 720, depth: 560, doorCount: 2, upperHeight: 720,
      upperDepth: 350, upperDoorCount: 2, hingeCupDiameter: 26, hingeCupDepth: 12.5,
    })
    const doors = project.parts.filter((part) => part.role === 'doorLeft' || part.role === 'doorRight'
      || part.role === 'upperDoorLeft' || part.role === 'upperDoorRight')
    expect(doors.length).toBeGreaterThan(0)
    for (const door of doors) {
      const cup = door.features.find((feature) => feature.kind === 'hingeCup')!
      expect(cup.diameter).toBe(26)
      expect(cup.depth).toBe(12.5)
    }
  })

  it('uses the hardware catalogue for hinges, runners, lifts and connectors', () => {
    const kitchen = buildFurnitureProject('kitchen', {
      width: 1800, height: 720, depth: 560, doorCount: 2, upperHeight: 720,
      upperDepth: 350, upperDoorCount: 2, hingeSystem: 'mini26', hingeCupDiameter: 26, hingeCupDepth: 12.5,
      liftSystem: 'aventosHF', connectorSystem: 'minifix', drawerSystem: 'legrabox',
    })
    const lowerDoor = kitchen.parts.find((part) => part.role === 'doorLeft')!
    expect(lowerDoor.features.find((feature) => feature.kind === 'hingeCup')?.diameter).toBe(26)
    const upperDoor = kitchen.parts.find((part) => part.role === 'upperDoorLeft')!
    // A lift-up front has no side hinges; it carries the lift bracket holes.
    expect(upperDoor.features.some((feature) => feature.kind === 'hingeCup')).toBe(false)
    expect(upperDoor.features.filter((feature) => feature.kind === 'dowel').length).toBeGreaterThanOrEqual(2)
    const side = kitchen.parts.find((part) => part.role === 'sideLeft')!
    expect(side.features.some((feature) => feature.kind === 'minifix')).toBe(true)

    const chest = buildFurnitureProject('chest', { width: 900, height: 900, depth: 480, drawerCount: 3, drawerSystem: 'legrabox' })
    const drawerSide = chest.parts.find((part) => part.role === 'drawerSide')!
    expect(drawerSide.features.filter((feature) => feature.kind === 'drawerSlide')).toHaveLength(3)
    expect(drawerSide.features.some((feature) => feature.kind === 'groove')).toBe(true)
  })

  it('lists the hardware quantities for the project', () => {
    const project = buildFurnitureProject('kitchen', {
      width: 1800, height: 720, depth: 560, doorCount: 2, upperHeight: 720,
      upperDepth: 350, upperDoorCount: 2, handleType: 'bar', liftSystem: 'aventosHF',
    })
    const lines = hardwareLines({
      parts: project.parts,
      handleType: project.options.handleType,
      longLowerHandle: project.options.longLowerHandle,
      liftSystem: project.options.liftSystem,
    })
    const byKey = Object.fromEntries(lines.map((line) => [line.key, line.quantity]))
    expect(byKey.hinge).toBeGreaterThan(0)
    expect(byKey.plate).toBeGreaterThan(0)
    expect(byKey.handle).toBeGreaterThan(0)
    expect(byKey.shelfPin).toBeGreaterThan(0)
    expect(byKey.lift).toBe(1)
  })

  it('builds modern drawer boxes with a back panel and system holes', () => {
    const chest = buildFurnitureProject('chest', { width: 900, height: 900, depth: 480, drawerCount: 2, drawerSystem: 'legrabox' })
    const back = chest.parts.find((part) => part.role === 'drawerBack')
    expect(back).toBeTruthy()
    expect(back!.width).toBeGreaterThan(100)
    const front = chest.parts.find((part) => part.role === 'drawerFront')!
    expect(front.features.filter((feature) => feature.kind === 'dowel').length).toBeGreaterThanOrEqual(4)
    const lines = hardwareLines({ parts: chest.parts, drawerSystem: chest.options.drawerSystem, handleType: chest.options.handleType })
    const byKey = Object.fromEntries(lines.map((line) => [line.key, line.quantity]))
    // Two drawers, one front each: two boxes are ordered, each with its own
    // pair of runners.
    expect(byKey.drawerSystem).toBe(2)
    expect(byKey.slide).toBeGreaterThan(0)
  })

  it('computes the assembled body and the split machined parts', () => {
    const project = buildFurnitureProject('cabinet', { width: 800, height: 720, depth: 560, shelfCount: 1, doorCount: 2 })
    const assembled = assembledProjectGeometry(project)
    assembled.computeBoundingBox()
    const box = assembled.boundingBox!
    expect(box.max.x - box.min.x).toBeGreaterThan(798)
    expect(box.max.x - box.min.x).toBeLessThan(801)
    // The handles sit proud of the doors, so the depth is a little over 560 mm.
    expect(box.max.z - box.min.z).toBeGreaterThanOrEqual(560)
    expect(box.max.z - box.min.z).toBeLessThan(620)
    const split = splitProjectGeometry(project)
    expect(split.length).toBe(project.parts.length)
    for (const entry of split) {
      entry.geometry.computeBoundingBox()
      expect(entry.geometry.boundingBox, entry.part.code).toBeTruthy()
      entry.geometry.dispose()
    }
    assembled.dispose()
  })

  it('writes one G-code file with a pause between parts', () => {
    const project = buildFurnitureProject('bedside', { width: 450, height: 550, depth: 420, drawerCount: 2 })
    const run = combinedProjectGcode(project, { ...DEFAULT_MACHINE, requireSimulation: false })
    expect(run.programs.length).toBe(project.parts.reduce((sum, part) => sum + part.quantity, 0))
    expect(run.text).toContain('PART NB-01')
    expect(run.text).toMatch(/edge banding/)
    expect(run.text).toContain('M0')
    expect(run.text).toContain('M30')
    expect(run.text).toContain('G21')
  })

  it('puts the part number, size, edge banding and machining into the QR payload', () => {
    const project = buildFurnitureProject('cabinet', { width: 800, height: 720, depth: 560, doorCount: 2 })
    // A door carries the hinge and handle holes; a removable shelf no longer
    // carries any, so the label is checked on the drilled part.
    const door = project.parts.find((part) => part.role === 'doorLeft')!
    const payload = partQrPayload(door, 'Door', texts)
    expect(payload).toContain('SYMCAD')
    expect(payload).toContain(door.code)
    expect(payload).toContain(`${formatDimension(door.width)} x ${formatDimension(door.height)} x ${formatDimension(door.thickness)}`)
    expect(payload).toContain('ABS')
    expect(payload).toMatch(/Holes: \d+/)
    expect(payload).toContain('Ø')
    expect(partMachining(door).holes).toBeGreaterThan(0)
  })

  it('exports a printable A4 label sheet with a real QR code per part', async () => {
    const project = buildFurnitureProject('cabinet', { width: 800, height: 720, depth: 560, doorCount: 2 })
    const names = Object.fromEntries(project.parts.map((part) => [part.code, 'Part']))
    const html = await labelSheetHtml(project, names, texts)
    expect(html).toContain('@page')
    expect(html).toContain('SK-01')
    expect(html).toContain('shape-rendering="crispEdges"')
    // One edge diagram and one QR code for every label in the cabinet.
    expect((html.match(/<svg/g) || []).length).toBeGreaterThanOrEqual(project.parts.length * 2)
  })
})
