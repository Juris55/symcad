import { describe, expect, it } from 'vitest'
import { BoxGeometry } from 'three'
import {
  importSketchFile, parseAirfoilFile, parseDxfSketch, parseSvgSketch,
} from '../src/renderer/features/sketch/importGeometry'
import {
  formatExportName, sanitizeDocumentMetadata,
} from '../src/renderer/features/export/documentMeta'
import { massGrams, meshPhysicalMetrics } from '../src/renderer/features/analysis/meshMetrics'
import { compareMeshVariants, parseVariantLines } from '../src/renderer/features/parameters/apply'
import { makeParameter } from '../src/renderer/features/parameters/parameters'
import { makeCustomMaterial } from '../src/renderer/features/materials/customMaterials'
import { defaultPart, parseSymCadDocument, serializeSymCadDocument } from '../src/renderer/features/geometry/model'
import type { ImportedMesh } from '../src/renderer/store/useToolStore'

describe('sketch import: airfoil, DXF and SVG', () => {
  it('reads a Selig airfoil, scales to chord and closes an open trailing edge', () => {
    const selig = `NACA 0012
1.0000 0.0000
0.5000 0.0600
0.0000 0.0000
0.5000 -0.0600
0.9000 0.0000
`
    const result = parseAirfoilFile(selig, { chord: 100, pivot: 0.25, angle: 0 })
    expect(result.name).toBe('NACA 0012')
    expect(result.entities[0].kind).toBe('spline')
    const spline = result.entities[0] as Extract<typeof result.entities[number], { kind: 'spline' }>
    expect(spline.points).toHaveLength(5)
    // Leading edge at x = 0 sits at -pivot * chord = -25 mm.
    expect(spline.points[2].x).toBeCloseTo(-25)
    expect(spline.points[1].y).toBeCloseTo(6)
    // The trailing edge is open in the data, so a closing line is added.
    expect(result.entities[1]?.kind).toBe('line')
  })

  it('reads a Lednicer airfoil and rotates it', () => {
    const lednicer = `Wing
3 3
0.0 0.0
0.5 0.05
1.0 0.0
0.0 0.0
0.5 -0.05
1.0 0.0
`
    const result = parseAirfoilFile(lednicer, { chord: 100, pivot: 0, angle: 90 })
    const spline = result.entities[0] as Extract<typeof result.entities[number], { kind: 'spline' }>
    expect(spline.points).toHaveLength(5)
    expect(spline.points[0].x).toBeCloseTo(0)
    // 90 degrees turns the chord up along +Y.
    const tip = spline.points[spline.points.length - 1]
    expect(tip.y).toBeCloseTo(100)
  })

  it('imports DXF lines, circles, arcs, lwpolylines and text', () => {
    const dxf = `0
SECTION
2
ENTITIES
0
LINE
8
0
10
0
20
0
11
50
21
0
0
CIRCLE
8
0
10
10
20
20
40
5
0
ARC
8
0
10
0
20
0
40
10
50
0
51
90
0
LWPOLYLINE
8
0
90
3
70
1
10
0
20
0
10
10
20
0
10
10
20
10
0
TEXT
8
0
10
5
20
5
40
3
1
Hello
0
ENDSEC
0
EOF
`
    const result = parseDxfSketch(dxf)
    expect(result.entities.map((entity) => entity.kind)).toEqual(['line', 'circle', 'arc', 'polyline', 'text'])
    const polyline = result.entities[3] as Extract<typeof result.entities[number], { kind: 'polyline' }>
    expect(polyline.closed).toBe(true)
    expect(polyline.points).toHaveLength(3)
    expect(result.skipped).toBe(0)
  })

  it('imports SVG shapes and straight paths with the Y axis flipped', () => {
    const svg = `<svg>
      <line x1="0" y1="0" x2="10" y2="5" />
      <circle cx="20" cy="10" r="4" />
      <rect x="0" y="0" width="10" height="5" />
      <polygon points="0,0 10,0 5,5" />
      <path d="M 0 0 L 10 0 L 10 10 Z" />
      <text x="1" y="2" font-size="4">Hi</text>
    </svg>`
    const result = parseSvgSketch(svg)
    expect(result.entities.map((entity) => entity.kind)).toEqual(['line', 'circle', 'polyline', 'polyline', 'polyline', 'text'])
    const line = result.entities[0] as Extract<typeof result.entities[number], { kind: 'line' }>
    expect(line.b).toEqual({ x: 10, y: -5 })
    const circle = result.entities[1] as Extract<typeof result.entities[number], { kind: 'circle' }>
    expect(circle.center).toEqual({ x: 20, y: -10 })
    const path = result.entities[4] as Extract<typeof result.entities[number], { kind: 'polyline' }>
    expect(path.closed).toBe(true)
    expect(path.points).toHaveLength(3)
  })

  it('dispatches by file extension', () => {
    expect(importSketchFile('wing.dat', 'x\n0 0\n1 0\n', { chord: 50 }).kind).toBe('airfoil')
    expect(importSketchFile('drawing.dxf', '0\nSECTION\n2\nENTITIES\n0\nENDSEC\n').kind).toBe('dxf')
    expect(importSketchFile('drawing.svg', '<svg><line x1="0" y1="0" x2="1" y2="1"/></svg>').kind).toBe('svg')
    expect(() => importSketchFile('file.xyz', '')).toThrow()
  })
})

describe('design properties and export file names', () => {
  it('expands placeholders, keeps unknown braces and omits unset properties', () => {
    const metadata = { partNumber: 'RV-102', revision: 'C', author: 'Jānis', organization: 'SymCad', description: 'Bracket', license: 'GPL-3.0' }
    expect(formatExportName('{part_number}_rev{revision}', { design: 'Bracket', body: 'Base', metadata })).toBe('RV-102_revC')
    expect(formatExportName('{design}-{body}', { design: 'Bracket', body: 'Base', metadata })).toBe('Bracket-Base')
    expect(formatExportName('{part_number}-{author}', { design: 'Part', metadata: { partNumber: 'P-1' } })).toBe('P-1-')
    expect(formatExportName('{unknown}-{design}', { design: 'Part' })).toBe('{unknown}-Part')
    expect(formatExportName('', { design: 'Part' })).toBe('Part')
  })

  it('sanitises characters, device names and length', () => {
    expect(formatExportName('a/b:c*d?e"f<g>h|i', { design: 'x' })).toBe('a_b_c_d_e_f_g_h_i')
    expect(formatExportName('CON', { design: 'x' })).toBe('_CON')
    expect(formatExportName('x'.repeat(260), { design: 'Part' })).toHaveLength(200)
    expect(formatExportName('  ...  ', { design: 'Part' })).toBe('Part')
  })

  it('stores metadata in the document and drops malformed fields', () => {
    const parsed = parseSymCadDocument(serializeSymCadDocument({
      name: 'Bracket', part: defaultPart, metadata: { partNumber: '  P-7  ', revision: 'B', author: '', bogus: 1 } as never,
    }))
    expect(parsed.metadata).toEqual({ partNumber: 'P-7', revision: 'B' })
    expect(sanitizeDocumentMetadata(null)).toBeUndefined()
    expect(sanitizeDocumentMetadata({ author: '   ' })).toBeUndefined()
  })
})

describe('physical measurements and material density', () => {
  it('computes volume and surface area in real units', () => {
    const geometry = new BoxGeometry(10, 10, 10)
    const metrics = meshPhysicalMetrics(geometry, [1, 1, 1], 1)
    expect(metrics.triangles).toBe(12)
    expect(metrics.volumeCm3).toBeCloseTo(1)
    expect(metrics.areaCm2).toBeCloseTo(6)
    // Same box stored in millimetres with the 1/25 scene scale.
    const scene = meshPhysicalMetrics(geometry, [1 / 25, 1 / 25, 1 / 25], 25)
    expect(scene.volumeCm3).toBeCloseTo(1)
    expect(scene.areaCm2).toBeCloseTo(6)
    expect(massGrams(0.001, 7.85)).toBeCloseTo(0.00785)
    expect(massGrams(1, undefined)).toBeUndefined()
  })

  it('keeps density in custom materials and preset metals', () => {
    const custom = makeCustomMaterial({ name: 'Resin', density: 1.25 })
    expect(custom.density).toBe(1.25)
    expect(makeCustomMaterial({ name: 'Heavy', density: 99 }).density).toBe(30)
  })
})

describe('parameter variant comparison', () => {
  const boxMesh = (): ImportedMesh => ({
    id: 'box-1', name: 'Box', geometry: new BoxGeometry(1, 1, 1), visible: true,
    position: [0, 0, 0], rotation: [0, 0, 0], scale: [1 / 25, 1 / 25, 1 / 25],
    generator: { kind: 'box', params: { width: 60, height: 10, depth: 20, fillet: 0 }, meta: {} },
  })

  it('parses variant lines', () => {
    const variants = parseVariantLines('Compact: width=40, height=6\nWide: width=90; height=8\n\nbad line\nThird: depth=30')
    expect(variants).toEqual([
      { name: 'Compact', set: { width: 40, height: 6 } },
      { name: 'Wide', set: { width: 90, height: 8 } },
      { name: 'Third', set: { depth: 30 } },
    ])
  })

  it('rebuilds each variant and compares volume against the current design', () => {
    const params = [makeParameter({ name: 'width', expression: '60' }), makeParameter({ name: 'height', expression: '10' })]
    const { baseline, rows } = compareMeshVariants(boxMesh(), params, [
      { name: 'Compact', set: { width: 30, height: 5 } },
      { name: 'Tall', set: { width: 60, height: 20 } },
      { name: 'Broken', set: { width: 60, missing: 1 } },
    ])
    expect(baseline?.volumeCm3).toBeCloseTo(12)
    expect(rows[0].ok).toBe(true)
    expect(rows[0].deltaPct).toBeCloseTo(-75, 0)
    expect(rows[1].deltaPct).toBeCloseTo(100, 0)
    expect(rows[2]).toMatchObject({ name: 'Broken', ok: false, error: 'unknown' })
  })
})
