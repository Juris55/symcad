import { describe, expect, it } from 'vitest'
import { buildFurnitureProject } from '../src/renderer/features/manufacturing/furnitureProjects'
import {
  buildFurnitureDimensions, dividerLayoutOf, DIMENSION_GROUP_PRIORITY, estimateDimensionLabelWidth, formatDimension,
  patchDividerLayout, patchShelfLayout, placeDimensionLabels, shelfLayoutOf,
  type DimensionGroup, type DimensionLabelAnchor,
} from '../src/renderer/features/manufacturing/furnitureDimensions'
import { buildComposition, defaultCompositionUnit, layoutComposition } from '../src/renderer/features/manufacturing/furnitureComposition'

const wardrobe = () => buildFurnitureProject('wardrobe', { width: 1200, height: 2200, depth: 580, hangingRail: true })

describe('furniture dimension report', () => {
  it('measures the overall piece from the panel envelopes and keeps the editable options', () => {
    const project = wardrobe()
    const report = buildFurnitureDimensions(project)
    // The nominal size the form edits.
    expect(report.overall.optionWidth).toBe(1200)
    expect(report.overall.optionHeight).toBe(2200)
    expect(report.overall.optionDepth).toBe(580)
    // The measured envelope: the nailed back sits 6 mm behind zero and the
    // 18 mm door stands 19 mm in front of the nominal depth.
    expect(report.overall.width).toBe(1200)
    expect(report.overall.height).toBe(2200)
    expect(report.overall.depth).toBe(605)
    expect(report.pieceBottom).toBe(0)
    // The envelope really is the parts' own bounding box.
    const minZ = Math.min(...project.parts.map((part) => part.assembly.position[2]))
    const maxZ = Math.max(...project.parts.map((part) => part.assembly.position[2] + part.assembly.size[2]))
    expect(report.overall.min[2]).toBeCloseTo(minZ, 3)
    expect(report.overall.max[2]).toBeCloseTo(maxZ, 3)
    expect(report.editable).toBe(true)
  })

  it('derives the default shelves from the built panels', () => {
    // A wardrobe without a rail keeps its shelves.
    const project = buildFurnitureProject('wardrobe', {
      width: 1200, height: 2200, depth: 580, hangingRail: false, shelfCount: 4,
    })
    const report = buildFurnitureDimensions(project)
    expect(report.shelves).toHaveLength(4)
    // 80 mm plinth + 18 mm bottom; the four shelves share the clear height.
    expect(report.shelves[0].y).toBeCloseTo(514.8, 1)
    expect(report.shelves[1].y).toBeCloseTo(931.6, 1)
    expect(report.shelves[2].y).toBeCloseTo(1348.4, 1)
    expect(report.shelves[3].y).toBeCloseTo(1765.2, 1)
    for (const shelf of report.shelves) {
      expect(shelf.x).toBe(18)
      expect(shelf.width).toBe(1164)
      // The middle side cuts every shelf into two machined panels.
      expect(shelf.codes).toHaveLength(2)
      expect(shelf.thickness).toBe(18)
    }
    // The rows are the same ones the layout form would seed.
    expect(shelfLayoutOf(project).map((row) => row.y)).toEqual(report.shelves.map((shelf) => shelf.y))
    // With a rod fitted, no shelf is left under it: that room belongs to the
    // long coats the wardrobe is bought for.
    expect(buildFurnitureDimensions(wardrobe()).shelves).toHaveLength(0)
  })

  it('honours an explicit shelf and partition layout', () => {
    const project = buildFurnitureProject('wardrobe', {
      width: 1200, height: 2200, depth: 580,
      shelfLayout: [
        { id: 'shelf-a', y: 400, x: 60, width: 300 },
        { id: 'shelf-b', y: 900, x: 60, width: 300 },
      ],
      dividerLayout: [{ id: 'divider-a', x: 700 }],
    })
    const report = buildFurnitureDimensions(project)
    expect(report.shelves.map((shelf) => ({ y: shelf.y, x: shelf.x, width: shelf.width }))).toEqual([
      { y: 400, x: 60, width: 300 },
      { y: 900, x: 60, width: 300 },
    ])
    expect(report.dividers).toHaveLength(1)
    expect(report.dividers[0].x).toBe(700)
    expect(report.dividers[0].codes).toHaveLength(1)
    const builtShelves = project.parts.filter((part) => part.role === 'shelf')
    expect(builtShelves).toHaveLength(2)
    for (const part of builtShelves) {
      expect(part.assembly.position[0]).toBe(60)
      expect(part.assembly.size[0]).toBe(300)
    }
    expect(dividerLayoutOf(project)).toEqual([{ id: 'divider-a', x: 700 }])
  })

  it('reads the handle, hinge and rail distances off the built joinery', () => {
    const project = buildFurnitureProject('wardrobe', {
      width: 1200, height: 2200, depth: 580, handleType: 'bar', handleOrientation: 'horizontal', hangingRail: true,
    })
    const report = buildFurnitureDimensions(project)
    const door = project.parts.find((part) => part.role === 'doorLeft')!
    const doorTop = door.assembly.position[1] + door.assembly.size[1]
    const holes = door.features.filter((feature) => feature.kind === 'handleHole')
    expect(report.handles).toHaveLength(2)
    const handle = report.handles[0]
    expect(handle.type).toBe('bar')
    // The drilled spacing is clamped by the door width, exactly as machined.
    expect(handle.spacing).toBeCloseTo(Math.abs(holes[1].x - holes[0].x), 1)
    expect(handle.spacing).toBeLessThanOrEqual(160)
    expect(handle.offset).toBeCloseTo(doorTop - Math.max(...holes.map((hole) => hole.y)), 1)
    // A requested handle height is reported in the same place the holes sit.
    const explicit = buildFurnitureProject('wardrobe', {
      width: 1200, height: 2200, depth: 580, handleType: 'bar', handleOffset: 700,
    })
    expect(buildFurnitureDimensions(explicit).handles[0].offset).toBeCloseTo(700, 1)

    // 2108 mm tall doors carry four cups each, 22 mm from the hinged edge.
    expect(report.hinges).toHaveLength(8)
    const cup = door.features.find((feature) => feature.kind === 'hingeCup')!
    expect(report.hinges[0].bottom).toBeCloseTo(doorTop - cup.y, 1)
    expect(report.hinges[0].edge).toBeCloseTo(22, 1)
    expect(report.hinges[0].diameter).toBe(35)
    expect(report.hinges[0].depth).toBe(13)

    // The automatic rail hangs 45 mm under the top panel and mid-depth; the
    // height is counted from the carcass bottom above the 80 mm plinth.
    const top = project.parts.find((part) => part.role === 'top')!
    expect(report.rail).toBeTruthy()
    expect(report.rail!.height).toBeCloseTo(top.assembly.position[1] - 45 - 80, 1)
    expect(report.rail!.depth).toBeCloseTo(290, 1)
    expect(report.rail!.diameter).toBe(25)
    // One rod per half: the middle side interrupts the tube.
    expect(report.rail!.count).toBe(2)
    const requested = buildFurnitureProject('wardrobe', {
      width: 1200, height: 2200, depth: 580, hangingRail: true, hangingRailHeight: 1000, hangingRailDepth: 200,
    })
    expect(buildFurnitureDimensions(requested).rail!.height).toBeCloseTo(1000, 1)
    expect(buildFurnitureDimensions(requested).rail!.depth).toBeCloseTo(200, 1)
  })

  it('reports the plinth and the bought legs, and the whole bill of parts', () => {
    const project = wardrobe()
    const report = buildFurnitureDimensions(project)
    expect(report.plinth.height).toBe(80)
    expect(report.plinth.setback).toBe(50)
    expect(report.legs.height).toBe(80)
    expect(report.legs.count).toBe(4)
    expect(report.parts).toHaveLength(project.parts.length)
    expect(report.parts.map((part) => part.code)).toEqual(project.parts.map((part) => part.code))
    for (const [index, part] of project.parts.entries()) {
      const row = report.parts[index]
      expect(row.role).toBe(part.role)
      expect(row.nameKey).toBe(part.nameKey)
      expect(row.width).toBe(part.width)
      expect(row.height).toBe(part.height)
      expect(row.thickness).toBe(part.thickness)
      expect(row.position).toEqual(part.assembly.position)
    }
    // A table has board legs instead of the bought feet.
    const table = buildFurnitureDimensions(buildFurnitureProject('table'))
    expect(table.legs.height).toBeGreaterThan(0)
    expect(table.legs.count).toBe(4)
  })

  it('puts every measurement in the 3D label list', () => {
    // Two shelves laid out by the shop keep the shelf labels in the list next
    // to the rod of a hanging wardrobe.
    const project = buildFurnitureProject('wardrobe', {
      width: 1200, height: 2200, depth: 580, hangingRail: true,
      shelfLayout: [{ id: 'shelf-a', y: 500, x: 18, width: 300 }, { id: 'shelf-b', y: 931.6, x: 18, width: 300 }],
    })
    const report = buildFurnitureDimensions(project)
    expect(report.labels.length).toBeGreaterThan(10)
    const groups = new Set(report.labels.map((label) => label.group))
    for (const group of ['overall', 'shelf', 'handle', 'hinge', 'rail', 'plinth', 'legs', 'part'] as const) {
      expect(groups.has(group)).toBe(true)
    }
    expect(report.labels.filter((label) => label.group === 'part')).toHaveLength(project.parts.length)
    const shelfLabels = report.labels.filter((label) => label.group === 'shelf')
    expect(shelfLabels).toHaveLength(report.shelves.length)
    expect(shelfLabels.map((label) => label.text).join(' | ')).toContain('931,6')
    for (const label of shelfLabels) expect(label.text).toContain('mm')
    for (const label of report.labels) {
      expect(label.id).toBeTruthy()
      expect(label.text.trim()).not.toBe('')
      for (const value of label.position) expect(Number.isFinite(value)).toBe(true)
    }
    // No duplicate ids: each badge is one annotation.
    expect(new Set(report.labels.map((label) => label.id)).size).toBe(report.labels.length)
    expect(formatDimension(931.6)).toBe('931,6')
    expect(formatDimension(300)).toBe('300')
  })

  it('patches one shelf or partition without losing the others', () => {
    const project = buildFurnitureProject('cabinet', { width: 800, height: 720, depth: 560, shelfCount: 2, doorCount: 2 })
    const rows = shelfLayoutOf(project)
    expect(rows).toHaveLength(2)
    const patched = patchShelfLayout(project, 0, { y: 300 })
    expect(patched).toHaveLength(rows.length)
    expect(patched[0].y).toBe(300)
    expect(patched[0].id).toBe(rows[0].id)
    expect(patched[1]).toEqual(rows[1])
    // The patched layout rebuilds the piece at exactly that height.
    const rebuilt = buildFurnitureProject('cabinet', { ...project.options, shelfLayout: patched })
    expect(buildFurnitureDimensions(rebuilt).shelves[0].y).toBe(300)
    expect(buildFurnitureDimensions(rebuilt).shelves[1].y).toBe(patched[1].y)

    const dividerProject = buildFurnitureProject('wardrobe', {
      width: 1200, height: 2200, depth: 580,
      dividerLayout: [{ id: 'd1', x: 300 }, { id: 'd2', x: 800 }],
    })
    const dividerRows = dividerLayoutOf(dividerProject)
    expect(dividerRows).toHaveLength(2)
    const patchedDividers = patchDividerLayout(dividerProject, 1, { x: 850 })
    expect(patchedDividers[0]).toEqual(dividerRows[0])
    expect(patchedDividers[1]).toEqual({ id: 'd2', x: 850 })
    const rebuiltDivider = buildFurnitureProject('wardrobe', { ...dividerProject.options, dividerLayout: patchedDividers })
    expect(buildFurnitureDimensions(rebuiltDivider).dividers.map((divider) => divider.x)).toEqual([300, 850])
  })

  it('measures a wall unit from its own bottom, not from the floor', () => {
    const wall = buildFurnitureProject('cabinet', {
      width: 800, height: 720, depth: 350, doorCount: 2, mount: 'wall', shelfCount: 1,
    })
    const report = buildFurnitureDimensions(wall)
    expect(report.pieceBottom).toBe(1400)
    expect(report.overall.height).toBe(720)
    for (const shelf of report.shelves) {
      // The layout numbers stay unit-relative even though the 3D body hangs.
      expect(shelf.y).toBeLessThan(720)
      expect(shelf.y).toBeGreaterThan(0)
    }
    expect(report.plinth.height).toBe(0)
    expect(report.legs.height).toBe(0)
  })

  it('keeps a composition read-only while still labelling it', () => {
    const composition = layoutComposition({
      units: [defaultCompositionUnit('cabinet'), { ...defaultCompositionUnit('cabinet'), id: 'unit-2' }],
      worktops: [],
    })
    const run = buildComposition(composition)
    expect(run.composition).toBeTruthy()
    const report = buildFurnitureDimensions(run)
    expect(report.editable).toBe(false)
    expect(report.parts).toHaveLength(run.parts.length)
    expect(report.labels.length).toBeGreaterThan(10)
  })
})

/**
 * The overlay draws dimension boxes in two margin columns. The shop complained
 * that the old badges piled up on the model, so the layout is the part that has
 * to be proven: no overlaps, nothing outside the canvas, and graceful dropping
 * of the densest groups when a margin cannot hold everything.
 */
describe('screen-space dimension label layout', () => {
  const canvas = { width: 720, height: 540 }
  const groups: DimensionGroup[] = [
    'overall', 'shelf', 'divider', 'handle', 'hinge', 'rail', 'plinth', 'legs', 'part',
  ]
  const crowded = (count: number): DimensionLabelAnchor[] => Array.from({ length: count }, (_, index) => {
    const group = groups[index % groups.length]
    return {
      id: `${group}-${index}`,
      group,
      text: `${group} ${index + 1}: ${930 + index * 7} mm / 1164 × 580`,
      // Pseudo-random spread so the two columns get both sparse and dense areas.
      x: 80 + ((index * 137) % 560),
      y: 20 + ((index * 53) % 500),
    }
  })

  const overlaps = (layout: ReturnType<typeof placeDimensionLabels>): string[] => {
    const problems: string[] = []
    const labels = layout.labels
    for (let first = 0; first < labels.length; first += 1) {
      for (let second = first + 1; second < labels.length; second += 1) {
        const a = labels[first]
        const b = labels[second]
        const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y
        if (!apart) problems.push(`${a.id} overlaps ${b.id}`)
      }
    }
    return problems
  }

  it('never overlaps two boxes and never leaves the canvas on a crowded wardrobe', () => {
    const anchors = crowded(48)
    const layout = placeDimensionLabels(anchors, canvas, 14)
    // Every anchor is either drawn or reported hidden — nothing silently lost.
    expect(layout.labels.length + layout.hidden.length).toBe(anchors.length)
    expect(overlaps(layout)).toEqual([])
    for (const label of layout.labels) {
      expect(label.x).toBeGreaterThanOrEqual(0)
      expect(label.y).toBeGreaterThanOrEqual(0)
      expect(label.x + label.width).toBeLessThanOrEqual(canvas.width)
      expect(label.y + label.height).toBeLessThanOrEqual(canvas.height)
    }
    // The common sizes must survive; the dense part/hinge labels give way first.
    expect(layout.hidden.length).toBeGreaterThan(0)
    expect(layout.labels.some((label) => label.group === 'overall')).toBe(true)
    const lowestVisible = Math.min(...layout.labels.map((label) => DIMENSION_GROUP_PRIORITY[label.group]))
    const highestHidden = Math.max(...layout.hidden.map((label) => DIMENSION_GROUP_PRIORITY[label.group]))
    expect(highestHidden).toBeGreaterThanOrEqual(lowestVisible)
  })

  it('spreads labels anchored at the same height with the minimum gap', () => {
    const anchors: DimensionLabelAnchor[] = Array.from({ length: 6 }, (_, index) => ({
      id: `shelf-${index}`,
      group: 'shelf',
      text: `Plaukts ${index + 1}: ${400 + index * 100} mm / 1164 × 580`,
      x: 360,
      y: 250,
    }))
    const layout = placeDimensionLabels(anchors, canvas)
    expect(layout.hidden).toHaveLength(0)
    const sorted = [...layout.labels].sort((first, second) => first.y - second.y)
    for (let index = 1; index < sorted.length; index += 1) {
      const gap = sorted[index].y - (sorted[index - 1].y + sorted[index - 1].height)
      expect(gap).toBeGreaterThanOrEqual(14.99)
    }
  })

  it('right-aligns left labels at the left margin and left-aligns right ones', () => {
    const anchors: DimensionLabelAnchor[] = [
      { id: 'left-1', group: 'overall', text: 'Platums: 1200 mm', x: 120, y: 120 },
      { id: 'left-2', group: 'shelf', text: 'Plaukts 1: 514,8 mm / 1164 × 580', x: 200, y: 300 },
      { id: 'right-1', group: 'overall', text: 'Augstums: 2200 mm', x: 640, y: 200 },
      { id: 'right-2', group: 'handle', text: 'Rokturis: 600 mm / 160', x: 560, y: 400 },
    ]
    const layout = placeDimensionLabels(anchors, { width: 800, height: 500 }, 15)
    expect(layout.hidden).toHaveLength(0)
    for (const label of layout.labels.filter((box) => box.side === 'left')) {
      expect(label.x + label.width).toBe(layout.margins.left)
    }
    for (const label of layout.labels.filter((box) => box.side === 'right')) {
      expect(label.x).toBe(800 - layout.margins.right)
    }
  })

  it('drops labels instead of overflowing a tiny canvas', () => {
    const layout = placeDimensionLabels(crowded(24), { width: 300, height: 120 }, 15)
    expect(layout.hidden.length).toBeGreaterThan(0)
    for (const label of layout.labels) {
      expect(label.y).toBeGreaterThanOrEqual(0)
      expect(label.y + label.height).toBeLessThanOrEqual(120)
      // The two columns never meet in the middle, so a wide box cannot cover
      // the model or the other column.
      if (label.side === 'left') expect(label.x + label.width).toBeLessThanOrEqual(150)
      else expect(label.x).toBeGreaterThanOrEqual(150)
    }
    expect(overlaps(layout)).toEqual([])
  })

  it('sizes a box from the text so a long callout gets the room it needs', () => {
    const short = estimateDimensionLabelWidth('Kopā')
    const long = estimateDimensionLabelWidth('Plaukts 2: 931,6 mm / 1164 × 580')
    expect(long).toBeGreaterThan(short)
    expect(long).toBeLessThan(720 / 2)
  })
})
