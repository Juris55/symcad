import { describe, expect, it } from 'vitest'
import {
  buildFurnitureProject, defaultProjectOptions, type ProjectPart,
} from '../src/renderer/features/manufacturing/furnitureProjects'

/**
 * Custom shelf and divider layout.
 *
 * A cabinetmaker measures a shelf from the floor to its underside and from the
 * left side to its edge, and measures a middle divider (vidējais sāns) from the
 * same left side. The builder has to place the boards exactly there, cut them
 * around the dividers and still keep the automatic distribution untouched when
 * no layout is given.
 */

const shells = (width: number, height = 720) => ({
  width, height, depth: 560, thickness: 18, plinthHeight: 0, legHeight: 0,
} as const)

const shelvesOf = (project: ReturnType<typeof buildFurnitureProject>) => project.parts.filter((part) => part.role === 'shelf')
const dividersOf = (project: ReturnType<typeof buildFurnitureProject>) => project.parts.filter((part) => part.role === 'divider')

const overlap = (first: ProjectPart, second: ProjectPart): boolean => {
  const [ax, ay] = first.assembly.position
  const [bx, by] = second.assembly.position
  const [aw, ah] = first.assembly.size
  const [bw, bh] = second.assembly.size
  return ax < bx + bw && bx < ax + aw && ay < by + bh && by < ay + ah
}

describe('custom shelf layout', () => {
  it('puts a shelf at the exact requested height, left edge and width', () => {
    const project = buildFurnitureProject('cabinet', {
      ...shells(800), doorCount: 0, shelfCount: 0,
      shelfLayout: [{ id: 's1', y: 300, x: 100, width: 300 }],
    })
    const shelves = shelvesOf(project)
    expect(shelves).toHaveLength(1)
    expect(shelves[0].assembly.position[0]).toBeCloseTo(100, 5)
    expect(shelves[0].assembly.position[1]).toBeCloseTo(300, 5)
    expect(shelves[0].assembly.size[0]).toBeCloseTo(300, 5)
    // The measured distances are what the shop typed in.
    expect(shelves[0].assembly.position[0] + shelves[0].assembly.size[0]).toBeLessThanOrEqual(800 - 18 + 0.001)
  })

  it('uses the full inner width when the requested width is 0', () => {
    const project = buildFurnitureProject('cabinet', {
      ...shells(800), doorCount: 0, shelfLayout: [{ id: 's1', y: 350, x: 18, width: 0 }],
    })
    const shelf = shelvesOf(project)[0]
    expect(shelf.assembly.size[0]).toBeCloseTo(800 - 18 - 18, 5)
  })

  it('places several shelves sorted by height and mirrors the shelfCount default', () => {
    const byLayout = buildFurnitureProject('cabinet', {
      ...shells(800), doorCount: 0,
      shelfLayout: [
        { id: 'top', y: 500, x: 18, width: 0 },
        { id: 'low', y: 200, x: 18, width: 0 },
      ],
    })
    const ys = shelvesOf(byLayout).map((part) => part.assembly.position[1])
    expect(ys).toEqual([200, 500])

    // Without the layout the even distribution from shelfCount is unchanged.
    const even = buildFurnitureProject('cabinet', { ...shells(800), doorCount: 0, shelfCount: 2 })
    const evenYs = shelvesOf(even).map((part) => part.assembly.position[1])
    const bodyH = even.options.height
    const ceiling = bodyH - even.options.thickness
    const span = ceiling - (0 + even.options.thickness)
    expect(evenYs[0]).toBeCloseTo(0 + 18 + span / 3, 5)
    expect(evenYs[1]).toBeCloseTo(0 + 18 + (span * 2) / 3, 5)
    // Default options did not grow new layout fields for old projects.
    expect(defaultProjectOptions('cabinet').shelfLayout).toBeUndefined()
    expect(defaultProjectOptions('cabinet').dividerLayout).toBeUndefined()
  })

  it('clamps out-of-range shelf heights and widths inside the carcass', () => {
    const project = buildFurnitureProject('cabinet', {
      ...shells(800), doorCount: 0,
      shelfLayout: [
        { id: 'too-low', y: -500, x: -100, width: 0 },
        { id: 'too-high', y: 5000, x: 5000, width: 99999 },
      ],
    })
    const shelves = shelvesOf(project)
    expect(shelves.length).toBeGreaterThanOrEqual(1)
    for (const shelf of shelves) {
      const [x, y] = shelf.assembly.position
      const width = shelf.assembly.size[0]
      expect(x).toBeGreaterThanOrEqual(18 - 0.001)
      expect(x + width).toBeLessThanOrEqual(800 - 18 + 0.001)
      expect(y).toBeGreaterThanOrEqual(18 - 0.001)
      expect(y).toBeLessThanOrEqual(720 - 18 - 18 + 0.001)
    }
    // -500 and 5000 clamp onto the extreme slots; both ends are still inside.
    expect(shelves.some((shelf) => Math.abs(shelf.assembly.position[1] - 18) < 0.001)).toBe(true)
  })

  it('splits the requested span around the custom dividers and never overlaps', () => {
    const project = buildFurnitureProject('cabinet', {
      ...shells(1000), doorCount: 0,
      dividerLayout: [{ id: 'd1', x: 400 }],
      shelfLayout: [{ id: 's1', y: 400, x: 18, width: 0 }],
    })
    const shelves = shelvesOf(project)
    expect(shelves).toHaveLength(2)
    const [first, second] = shelves.slice().sort((a, b) => a.assembly.position[0] - b.assembly.position[0])
    expect(first.assembly.position[0]).toBeCloseTo(18, 5)
    expect(first.assembly.position[0] + first.assembly.size[0]).toBeCloseTo(400, 5)
    expect(second.assembly.position[0]).toBeCloseTo(400 + 18, 5)
    expect(second.assembly.position[0] + second.assembly.size[0]).toBeCloseTo(1000 - 18, 5)
    for (let a = 0; a < shelves.length; a += 1) {
      for (let b = a + 1; b < shelves.length; b += 1) expect(overlap(shelves[a], shelves[b])).toBe(false)
    }
  })

  it('removes every middle shelf with an empty shelf layout', () => {
    const project = buildFurnitureProject('cabinet', {
      ...shells(800), doorCount: 0, shelfCount: 3, shelfLayout: [],
    })
    expect(shelvesOf(project)).toHaveLength(0)
  })
})

describe('custom divider layout', () => {
  it('places the requested dividers at the exact distance from the left side', () => {
    const project = buildFurnitureProject('cabinet', {
      ...shells(1200), doorCount: 2, shelfCount: 1,
      dividerLayout: [{ id: 'd1', x: 300 }, { id: 'd2', x: 700 }],
    })
    const xs = dividersOf(project).map((part) => part.assembly.position[0]).sort((a, b) => a - b)
    expect(xs).toHaveLength(2)
    expect(xs[0]).toBeCloseTo(300, 5)
    expect(xs[1]).toBeCloseTo(700, 5)
    // The bay segmentation follows the dividers: shelves stop at each panel.
    const shelves = shelvesOf(project)
    expect(shelves.length).toBe(3)
    const sorted = shelves.slice().sort((a, b) => a.assembly.position[0] - b.assembly.position[0])
    expect(sorted[0].assembly.position[0] + sorted[0].assembly.size[0]).toBeCloseTo(300, 5)
    expect(sorted[1].assembly.position[0]).toBeCloseTo(318, 5)
    expect(sorted[1].assembly.position[0] + sorted[1].assembly.size[0]).toBeCloseTo(700, 5)
  })

  it('clamps divider positions to the carcass and removes them when the list is empty', () => {
    const clamped = buildFurnitureProject('cabinet', {
      ...shells(800), doorCount: 0,
      dividerLayout: [{ id: 'left', x: -400 }, { id: 'right', x: 5000 }],
    })
    const xs = dividersOf(clamped).map((part) => part.assembly.position[0])
    expect(xs).toContain(38)
    expect(xs).toContain(800 - 18 - 20)

    const empty = buildFurnitureProject('cabinet', {
      ...shells(1800), doorCount: 4, dividerLayout: [],
    })
    expect(dividersOf(empty)).toHaveLength(0)
  })

  it('leaves the automatic divider count and position unchanged without a layout', () => {
    // A 1200 mm carcass carries a middle side whatever the door split says.
    const two = buildFurnitureProject('cabinet', { ...shells(1200), doorCount: 2 })
    expect(dividersOf(two)).toHaveLength(1)
    expect(dividersOf(two)[0].assembly.position[0]).toBeCloseTo(591, 5)
    // A 600 mm unit is narrow enough to keep its bay whole.
    expect(dividersOf(buildFurnitureProject('cabinet', { ...shells(600), doorCount: 1 }))).toHaveLength(0)
    const four = buildFurnitureProject('cabinet', { ...shells(1800), doorCount: 4 })
    const dividers = dividersOf(four)
    expect(dividers).toHaveLength(1)
    expect(dividers[0].assembly.position[0]).toBeCloseTo(891, 5)
    // Columns still drive the automatic partitions.
    const columns = buildFurnitureProject('cabinet', {
      ...shells(1200), doorCount: 0, columns: 3,
    })
    expect(dividersOf(columns)).toHaveLength(2)
  })
})
