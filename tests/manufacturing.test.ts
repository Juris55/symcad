import { describe, expect, it } from 'vitest'
import { BoxGeometry } from 'three'
import { exportStepBrep, recognizeSurfaces } from '../src/renderer/features/manufacturing/brep'
import { parseDxf, polylinesToGeometry, polylinesToSvg } from '../src/renderer/features/manufacturing/dxfImport'
import { DEFAULT_NEST, nestParts, nestToDxf, nestToSvg } from '../src/renderer/features/manufacturing/nesting'
import { bendAllowance, bendDeduction, flatPattern, flatPatternDxf } from '../src/renderer/features/manufacturing/sheetFlat'
import { solveMates } from '../src/renderer/features/manufacturing/mates'
import { bomTotals, explodedOffsets, interferencePairs, obbOf, rollupBom } from '../src/renderer/features/manufacturing/assembly'
import { stackUp, toleranceTable } from '../src/renderer/features/manufacturing/tolerance'
import { estimateQuote, stockMass } from '../src/renderer/features/manufacturing/costing'
import { diffBodies, fingerprint, repairGeometry, snapshotBodies } from '../src/renderer/features/manufacturing/docAudit'
import { feaReportMarkdown } from '../src/renderer/features/manufacturing/feaReport'
import { MacroRecorder, macroToScript, validateMacro } from '../src/renderer/features/manufacturing/macro'
import { planCam, toGcode } from '../src/renderer/features/manufacturing/cam'
import { runScript } from '../src/renderer/features/scripting/scripting'
import { buildDrawingSheet } from '../src/renderer/features/drawings/technical'

const block = (width = 40, height = 20, depth = 30) => new BoxGeometry(width, height, depth)

describe('B-Rep recognition and STEP export', () => {
  it('finds the six planes of a box', () => {
    const report = recognizeSurfaces(block())
    expect(report.counts.plane).toBeGreaterThanOrEqual(6)
    expect(report.analyticRatio).toBeGreaterThan(0.5)
    expect(report.faces.length).toBeGreaterThan(0)
  })

  it('writes a manifold solid B-Rep with faces', () => {
    const step = exportStepBrep([{ name: 'Bracket', geometry: block() }], { name: 'Bracket' })
    expect(step).toContain('MANIFOLD_SOLID_BREP')
    expect(step).toContain('ADVANCED_FACE')
    expect(step).toContain('AUTOMOTIVE_DESIGN')
  })
})

describe('DXF/SVG contours', () => {
  const dxf = [
    '0', 'SECTION', '2', 'ENTITIES',
    '0', 'LWPOLYLINE', '8', 'CUT', '90', '3', '70', '1',
    '10', '0', '20', '0', '10', '10', '20', '0', '10', '10', '20', '8',
    '0', 'ENDSEC', '0', 'EOF',
  ].join('\n')

  it('reads a closed polyline and extrudes it', () => {
    const parsed = parseDxf(dxf)
    expect(parsed.polylines.length).toBe(1)
    expect(parsed.polylines[0].closed).toBe(true)
    const built = polylinesToGeometry(parsed.polylines, 3)
    expect(built.geometry).not.toBeNull()
    expect(built.closed).toBe(1)
    expect(built.geometry?.getAttribute('position').count).toBeGreaterThan(0)
  })

  it('renders a preview of the contours', () => {
    const svg = polylinesToSvg(parseDxf(dxf).polylines)
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('<path')
  })
})

describe('sheet nesting', () => {
  const parts = [{ id: 'a', name: 'A', width: 300, depth: 200, quantity: 3 }]

  it('places every part on a sheet with kerf', () => {
    const result = nestParts(parts, DEFAULT_NEST)
    expect(result.placements.length).toBe(3)
    expect(result.sheets.length).toBe(1)
    expect(result.utilisation).toBeGreaterThan(0)
    expect(result.unplaced).toEqual([])
  })

  it('stacks the parts onto a second sheet when they do not fit', () => {
    const result = nestParts([{ id: 'b', name: 'B', width: 900, depth: 900, quantity: 8 }])
    expect(result.sheets.length).toBeGreaterThan(1)
    expect(result.placements.length).toBe(8)
  })

  it('writes the sheet and the cut contours', () => {
    const result = nestParts(parts)
    expect(nestToDxf(result)).toContain('CUT')
    expect(nestToSvg(result).startsWith('<svg')).toBe(true)
  })
})

describe('sheet-metal flat pattern', () => {
  it('uses the neutral-fibre allowance', () => {
    const allowance = bendAllowance(90, 2, 2, 0.44)
    expect(allowance).toBeCloseTo(Math.PI / 2 * (2 + 0.44 * 2), 6)
    const deduction = bendDeduction(90, 2, 2, 0.44)
    expect(deduction).toBeLessThan(2 * (2 + 2))
  })

  it('shortens the flat length by one deduction per bend', () => {
    const pattern = flatPattern({ profile: 'L', legA: 60, legB: 40, width: 100, thickness: 2, radius: 2, angle: 90, material: 'steel' })
    expect(pattern.bends.length).toBe(1)
    expect(pattern.totalLength).toBeCloseTo(100 - pattern.bendDeduction, 6)
    expect(flatPatternDxf(pattern)).toContain('BEND')
  })
})

describe('assembly mates', () => {
  it('drives the free body to the requested distance', () => {
    const result = solveMates(
      [
        { id: 'base', position: [0, 0, 0], rotation: [0, 0, 0], fixed: true },
        { id: 'arm', position: [10, 0, 0], rotation: [0, 0, 0] },
      ],
      [{ id: 'm1', kind: 'distance', a: 'base', b: 'arm', axis: 'x', value: 25 }],
    )
    const arm = result.parts.find((part) => part.id === 'arm')!
    expect(result.converged).toBe(true)
    expect(arm.position[0]).toBeCloseTo(25, 2)
    expect(result.dof).toBeGreaterThan(0)
  })

  it('reports an unknown body instead of throwing', () => {
    const result = solveMates([{ id: 'a', position: [0, 0, 0], rotation: [0, 0, 0] }], [{ id: 'bad', kind: 'coincident', a: 'a', b: 'missing' }])
    expect(result.warnings).toContain('bad')
  })
})

describe('assembly BOM and interference', () => {
  const items = [
    { id: 'ass', name: 'Frame', material: 'steel', quantity: 2, massKg: 1.5, children: [
      { id: 'plate', name: 'Plate', material: 'steel', quantity: 4, massKg: 0.25 },
    ] },
    { id: 'bolt', name: 'Bolt M8', material: 'steel', quantity: 10, massKg: 0.03 },
  ]

  it('multiplies quantities down the tree', () => {
    const lines = rollupBom(items)
    expect(lines.find((line) => line.id === 'plate')?.quantity).toBe(8)
    expect(bomTotals(lines).quantity).toBe(18)
  })

  it('pushes the parts away from the assembly centre', () => {
    const offsets = explodedOffsets([
      { id: 'a', position: [10, 0, 0] },
      { id: 'b', position: [-10, 0, 0] },
    ], 5)
    expect(offsets[0].offset[0]).toBeCloseTo(5, 6)
    expect(offsets[1].offset[0]).toBeCloseTo(-5, 6)
  })

  it('finds two overlapping boxes and ignores a separated pair', () => {
    const first = obbOf('1', 'One', block(20, 20, 20), [0, 0, 0], [0, 0, 0])!
    const second = obbOf('2', 'Two', block(20, 20, 20), [15, 0, 0], [0, 0, 0])!
    const third = obbOf('3', 'Three', block(20, 20, 20), [100, 0, 0], [0, 0, 0])!
    const pairs = interferencePairs([first, second, third])
    expect(pairs.length).toBe(1)
    expect(pairs[0].depth).toBeCloseTo(5, 3)
  })
})

describe('tolerance stack-up', () => {
  const chain = [
    { name: 'A', nominal: 20, tolerance: 0.1 },
    { name: 'B', nominal: 15, tolerance: 0.05 },
  ]

  it('sums the tolerances in the worst case and by root-sum-square', () => {
    expect(stackUp(chain, 'worst').band).toBeCloseTo(0.15, 6)
    expect(stackUp(chain, 'rss').band).toBeCloseTo(Math.sqrt(0.1 ** 2 + 0.05 ** 2), 3)
    expect(stackUp(chain).nominal).toBe(35)
  })

  it('gives ISO 2768 bands that grow with size', () => {
    const table = toleranceTable('m')
    expect(table.length).toBeGreaterThan(3)
    expect(table[table.length - 1].value).toBeGreaterThan(table[0].value)
  })
})

describe('cost estimate', () => {
  it('splits the cost into lines and totals them', () => {
    const quote = estimateQuote({ material: 'steel', massKg: 1, camMinutes: 60, laserMetres: 0, quantity: 2, setupMinutes: 0 })
    expect(quote.materialCost).toBeGreaterThan(0)
    expect(quote.unitCost).toBeCloseTo(quote.total / 2, 2)
    expect(quote.lines.length).toBe(5)
  })

  it('computes a stock mass from millimetres', () => {
    expect(stockMass(100, 100, 10, 'steel')).toBeCloseTo(0.785, 3)
  })
})

describe('document audit', () => {
  it('fingerprints a body and spots a change', () => {
    const before = snapshotBodies([{ id: 'a', name: 'Bracket', geometry: block(40, 20, 30) }])
    expect(before[0].fingerprint.volume).toBeCloseTo(24000, 0)
    const after = snapshotBodies([{ id: 'a', name: 'Bracket', geometry: block(40, 25, 30) }])
    const changes = diffBodies(before, after)
    expect(changes.length).toBe(1)
    expect(changes[0].kind).toBe('changed')
    expect(fingerprint(block(10, 10, 10)).triangles).toBe(12)
  })

  it('welds split vertices and keeps the triangles', () => {
    const soup = block(10, 10, 10).toNonIndexed()
    const repaired = repairGeometry(soup)
    expect(repaired.welded).toBeGreaterThan(0)
    expect(repaired.geometry.getAttribute('position').count).toBe(8)
    expect(repaired.geometry.getIndex()?.count).toBe(36)
  })
})

describe('CAM planning', () => {
  it('plans facing and contour passes and writes G-code', () => {
    const job = planCam([{ name: 'Plate', geometry: block(60, 10, 40) }], {
      toolId: 'd6', materialId: 'aluminum', post: 'grbl',
      stock: { width: 70, depth: 50, top: 5, bottom: -5 },
      stepdown: 2, stepover: 0.45,
      ops: { face: true, contour: true, drill: false },
    })
    expect(job.ops.length).toBeGreaterThanOrEqual(2)
    expect(job.stats.minutes).toBeGreaterThan(0)
    expect(job.feed).toBeGreaterThan(0)
    const gcode = toGcode(job, 'grbl', 'PLATE')
    expect(gcode.text).toContain('G1')
    expect(gcode.text).toContain('PLATE')
  })
})

describe('load-case report', () => {
  it('marks a case the solver could not resolve', () => {
    const labels = {
      title: 'Report', caseName: 'Case', force: 'Force', direction: 'Direction', fixture: 'Fixture',
      material: 'Material', stress: 'Stress', displacement: 'Move', safety: 'Safety', elements: 'Elements',
      mass: 'Mass', failed: 'failed', tooThin: 'too thin', note: 'note', generated: 'generated',
    }
    const markdown = feaReportMarkdown([
      { case: { id: 'working', labelKey: 'ui.fea_case_working', force: 500, direction: 'down', fixture: 'bottom', material: 'steel' }, error: 'too-thin' },
    ], { partName: 'Plate', labels })
    expect(markdown).toContain('# Report — Plate')
    expect(markdown).toContain('too thin')
  })
})

describe('drawing revisions', () => {
  it('draws the revision table on the sheet', () => {
    const sheet = buildDrawingSheet([{ name: 'Plate', geometry: block(), material: 'steel' }], {
      title: 'Plate', author: 'SymCad', drawingNumber: 'SC-1', paper: 'A3', projection: 'first',
      scale: 1, sections: true, dimensions: true, bom: true, roughness: 3.2, toleranceClass: 'm', welding: false,
      revisions: [{ rev: 'B', date: '2026-01-01', description: 'Changed hole', author: 'JS' }],
    })
    expect(sheet.revisions.length).toBe(1)
    expect(sheet.texts.some((entry) => entry.text === 'Changed hole')).toBe(true)
    expect(sheet.texts.some((entry) => entry.text === 'Rev')).toBe(true)
  })
})

describe('scripting API', () => {
  it('writes flat, nesting and G-code files', () => {
    const result = runScript([
      "symcad.flat('Bracket', { width: 120 })",
      "symcad.nest('Nest', 'name,width,depth,qty\\nPlate,100,50,3')",
      "symcad.cam('Plate', { width: 60, height: 10, depth: 40 })",
      'symcad.log(symcad.quote({ massKg: 2 }).unitCost)',
    ].join('\n'))
    expect(result.error).toBeUndefined()
    const names = result.files.map((file) => file.name)
    expect(names).toContain('Bracket-flat.dxf')
    expect(names).toContain('Nest.dxf')
    expect(names).toContain('Plate.nc')
    expect(result.files.find((file) => file.name === 'Plate.nc')?.contents).toContain('G1')
    expect(Number(result.logs[0])).toBeGreaterThan(0)
  })
})

describe('macro recorder', () => {
  it('records commands as symcad calls', () => {
    const recorder = new MacroRecorder()
    recorder.record('box', { name: 'Plate', width: 80 })
    const script = recorder.toScript()
    expect(script).toContain('symcad.box({ name: "Plate", width: 80 })')
    expect(validateMacro(script).ok).toBe(true)
    expect(macroToScript([{ command: 'log', args: {} }])).toContain('symcad.log')
  })

  it('rejects an unbalanced script', () => {
    expect(validateMacro('symcad.box({').ok).toBe(false)
    expect(validateMacro('console.log(1)').ok).toBe(false)
  })
})
