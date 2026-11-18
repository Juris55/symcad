import { describe, expect, it } from 'vitest'
import {
  SHEET_METAL_DEFAULTS, buildSheetMetalBracket, sheetMetalBendAllowance,
  sheetMetalDxf, sheetMetalFlatSize, sheetMetalHoles,
} from '../src/renderer/features/geometry/sheetMetal'
import { buildGeneratedPart } from '../src/renderer/features/geometry/standardParts'

const volume = (geometry: { getAttribute: (name: string) => { count: number; getX: (i: number) => number; getY: (i: number) => number; getZ: (i: number) => number } | undefined; getIndex: () => { count: number; getX: (i: number) => number } | null }) => {
  const position = geometry.getAttribute('position')!
  const index = geometry.getIndex()
  const count = index ? index.count : position.count
  const at = (i: number) => (index ? index.getX(i) : i)
  let total = 0
  for (let triangle = 0; triangle < count / 3; triangle += 1) {
    const a = at(triangle * 3), b = at(triangle * 3 + 1), c = at(triangle * 3 + 2)
    const ax = position.getX(a), ay = position.getY(a), az = position.getZ(a)
    const bx = position.getX(b), by = position.getY(b), bz = position.getZ(b)
    const cx = position.getX(c), cy = position.getY(c), cz = position.getZ(c)
    total += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6
  }
  return Math.abs(total)
}

describe('sheet metal', () => {
  it('builds a real folded U-channel with thickness and volume', () => {
    const geometry = buildSheetMetalBracket(SHEET_METAL_DEFAULTS)
    const position = geometry.getAttribute('position')
    expect(position?.count ?? 0).toBeGreaterThan(100)
    expect(volume(geometry)).toBeGreaterThan(1000)
  })

  it('unfolds to a longer blank with the correct bend allowance', () => {
    const folded = buildSheetMetalBracket(SHEET_METAL_DEFAULTS)
    const flat = buildSheetMetalBracket(SHEET_METAL_DEFAULTS, { flat: '1' })
    const size = sheetMetalFlatSize(SHEET_METAL_DEFAULTS)
    expect(size.length).toBeGreaterThan(SHEET_METAL_DEFAULTS.width)
    expect(size.length).toBeCloseTo(
      SHEET_METAL_DEFAULTS.width +
        2 * (SHEET_METAL_DEFAULTS.flangeHeight - SHEET_METAL_DEFAULTS.thickness - SHEET_METAL_DEFAULTS.bendRadius) +
        2 * sheetMetalBendAllowance(SHEET_METAL_DEFAULTS.bendRadius, SHEET_METAL_DEFAULTS.thickness),
      3,
    )
    expect(volume(flat)).toBeGreaterThan(0)
    expect(volume(flat)).not.toBe(volume(folded))
  })

  it('places the requested mounting holes', () => {
    expect(sheetMetalHoles({ ...SHEET_METAL_DEFAULTS, holeCount: 2 })).toHaveLength(2)
    expect(sheetMetalHoles({ ...SHEET_METAL_DEFAULTS, holeCount: 4 })).toHaveLength(4)
  })

  it('exports a DXF with outline, bends and holes', () => {
    const dxf = sheetMetalDxf({ ...SHEET_METAL_DEFAULTS, holeCount: 4 }, 'Bracket')
    expect(dxf).toContain('SECTION')
    expect(dxf).toContain('ENTITIES')
    expect(dxf).toContain('LWPOLYLINE')
    expect(dxf).toContain('OUTLINE')
    expect(dxf).toContain('BEND')
    expect((dxf.match(/CIRCLE/g) ?? [])).toHaveLength(4)
    expect(dxf).toContain('EOF')
  })

  it('reaches the generator used by the part builder', () => {
    const geometry = buildGeneratedPart('sheetMetalBracket', { ...SHEET_METAL_DEFAULTS }, { flat: '0' })
    expect(geometry.getAttribute('position')?.count ?? 0).toBeGreaterThan(0)
  })
})
