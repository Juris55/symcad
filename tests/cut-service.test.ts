import { describe, expect, it } from 'vitest'
import {
  cutServiceClipboard, cutServiceCsv, cutServiceSummary, edgeMark, serviceCutList, type CutListHeaders,
} from '../src/renderer/features/manufacturing/cutService'
import { formatDimension } from '../src/renderer/features/manufacturing/furnitureDimensions'
import { buildFurnitureProject, defaultProjectOptions } from '../src/renderer/features/manufacturing/furnitureProjects'
import { profileById } from '../src/renderer/features/manufacturing/furnitureHardware'

const headers: CutListHeaders = {
  code: 'Nr.', name: 'Daļa', width: 'Platums', height: 'Augstums',
  quantity: 'Skaits', material: 'Materiāls', thickness: 'Biezums', edge: 'ABS',
}

const kitchen = () => buildFurnitureProject('kitchen', {
  width: 1800, height: 720, depth: 560, doorCount: 4, drawerCount: 0,
  longLowerHandle: true, handleType: 'profile', handleProfile: 'l49', edgeThickness: 1,
})

describe('cut list for a service without a CNC', () => {
  it('lists every part with quantities and areas', () => {
    const project = kitchen()
    const list = serviceCutList(project)
    expect(list.partCount).toBe(project.parts.length)
    expect(list.pieceCount).toBe(project.parts.reduce((sum, part) => sum + part.quantity, 0))
    expect(list.area).toBeGreaterThan(0.5)
    expect(list.parts.some((part) => part.material === 'melamine')).toBe(true)
    expect(list.parts[0].code).toBe(project.parts[0].code)
  })

  it('reads the ABS layout from the part edges', () => {
    const project = kitchen()
    const side = project.parts.find((part) => part.role === 'sideLeft')!
    const row = serviceCutList(project).parts.find((part) => part.code === side.code)!
    expect(row.edge.front).toBe(1)
    expect(row.edge.back).toBe(0.6)
    const mark = edgeMark(row.edge)
    expect(mark).toContain('F1')
    expect(mark).toContain('B0,6')
    expect(mark).toContain('L0,6')
    expect(mark).toContain('R0,6')
    // Front and back run along the width, the two sides along the height.
    expect(row.edgeLength).toBeCloseTo(side.width * 2 + side.height * 2, 5)
  })

  it('keeps a row per shelf and totals every panel', () => {
    const project = buildFurnitureProject('cabinet', { shelfCount: 3, doorCount: 2, edgeThickness: 1 })
    const list = serviceCutList(project)
    const shelves = list.parts.filter((part) => part.nameKey === 'ui.part_shelf')
    expect(shelves).toHaveLength(3)
    expect(list.pieceCount).toBe(list.parts.reduce((sum, part) => sum + part.quantity, 0))
    expect(list.edgeLength).toBeCloseTo(list.parts.reduce((sum, part) => sum + part.edgeLength * part.quantity, 0), 3)
    expect(list.parts.every((part) => part.quantity >= 1 && part.area > 0)).toBe(true)
  })

  it('writes a free in-app CSV with translated columns and F/B/L/R edges', () => {
    const list = serviceCutList(kitchen())
    const csv = cutServiceCsv(list, (key) => key.replace('ui.part_', ''), headers)
    const lines = csv.trim().split('\r\n')
    expect(csv.startsWith('\uFEFF')).toBe(true)
    // A clean data table: no `sep=` hint row, which LibreOffice would import as data.
    expect(lines[0]).toBe('Nr.;Daļa;Platums;Augstums;Skaits;Materiāls;Biezums;ABS')
    expect(csv).not.toContain('sep=')
    expect(lines).toHaveLength(list.parts.length + 1)
    const first = list.parts[0]
    expect(lines[1]).toContain(`${first.code};`)
    expect(lines[1]).toContain(`;${formatDimension(first.width)};${formatDimension(first.height)};${first.quantity};`)
    expect(lines[1]).toContain(';F1')
    expect(csv).not.toMatch(/smartcut/i)
  })

  it('writes a decimal comma, so a Latvian Excel reads the size as a number', () => {
    const list = serviceCutList(kitchen())
    const csv = cutServiceCsv(list, (key) => key.replace('ui.part_', ''), headers)
    const rows = csv.trim().split('\r\n').slice(1)
    const fraction = list.parts.find((part) => !Number.isInteger(part.width))
    if (fraction) {
      const row = rows.find((line) => line.startsWith(`${fraction.code};`)) ?? ''
      expect(row).toContain(`${formatDimension(fraction.width)};`)
    }
    // Not a single dimension may carry a dot decimal in the exported table.
    expect(csv).not.toMatch(/;\d+\.\d+[;\r]/)
  })

  it('keeps a paste-ready tab table and a one-line summary', () => {
    const list = serviceCutList(kitchen())
    const rows = cutServiceClipboard(list, (key) => key.replace('ui.part_', ''), headers).split('\n')
    expect(rows).toHaveLength(list.parts.length + 1)
    expect(rows[0].split('\t')).toHaveLength(8)
    expect(rows[1].split('\t')[7]).toMatch(/[FBLR]/)
    expect(cutServiceSummary(list)).toMatch(/m² · \d+\.\d m ABS/)
  })

  it('defaults to a CNC program', () => {
    expect(defaultProjectOptions('cabinet').output).toBe('cnc')
    expect(buildFurnitureProject('kitchen', { output: 'cutService' }).options.output).toBe('cutService')
  })
})

describe('routed long handle strip', () => {
  const profile = profileById('l49')

  it('keeps the base sides plain; the rail alone covers the front reveal', () => {
    const project = kitchen()
    const sides = project.parts.filter((part) => part.role === 'sideLeft' || part.role === 'sideRight')
    expect(sides).toHaveLength(2)
    for (const side of sides) {
      // The L profile is a rail under the worktop, not a rebate down the sides.
      const rebates = side.features.filter((feature) => feature.kind === 'groove' && feature.angle === 90)
      expect(rebates).toHaveLength(0)
    }
    const door = project.parts.find((part) => part.role === 'doorLeft')!
    expect(door.features.some((feature) => feature.kind === 'groove' && feature.angle === 0 && feature.depth === profile.grooveDepth)).toBe(true)
  })

  it('mills the strip above drawer fronts', () => {
    const project = buildFurnitureProject('kitchen', {
      width: 900, height: 720, drawerCount: 3, doorCount: 0, handleType: 'profile', handleProfile: 'l49',
    })
    const fronts = project.parts.filter((part) => part.role === 'drawerFront')
    expect(fronts.length).toBeGreaterThan(0)
    for (const front of fronts) {
      const band = front.features.filter((feature) => feature.kind === 'groove' && feature.angle === 0 && feature.depth === profile.grooveDepth)
      expect(band.length).toBeGreaterThan(0)
      for (const groove of band) {
        expect(groove.y).toBeLessThan(profile.grooveWidth)
        expect(groove.length).toBe(front.width)
      }
    }
  })

  it('leaves the panels plain when the handle is off', () => {
    const project = buildFurnitureProject('cabinet', { handleType: 'none', longLowerHandle: false, doorCount: 2 })
    const side = project.parts.find((part) => part.role === 'sideLeft')!
    expect(side.features.some((feature) => feature.kind === 'groove' && feature.angle === 90)).toBe(false)
  })
})
