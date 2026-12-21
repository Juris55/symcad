import { describe, expect, it } from 'vitest'
import { BoxGeometry } from 'three'
import { EquationCurveError, evaluateEquationNumber, sampleEquation } from '../src/renderer/features/sketch/equation'
import { sketchToDxf, sketchToSvg } from '../src/renderer/features/sketch/sketchExport'
import type { SketchEntity } from '../src/renderer/features/sketch/types'
import {
  customMaterialsToJson, makeCustomMaterial, parseCustomMaterialsJson, sanitizeCustomMaterials,
} from '../src/renderer/features/materials/customMaterials'
import {
  DEFAULT_SHORTCUTS, matchShortcut, resolveShortcuts, shortcutFromEvent,
} from '../src/renderer/features/shortcuts/shortcuts'
import { defaultPart, parseSymCadDocument, serializeSymCadDocument } from '../src/renderer/features/geometry/model'
import { createImportedMesh, meshToSaved, savedToMesh } from '../src/renderer/features/mesh/meshIo'
import type { ImportedMesh } from '../src/renderer/store/useToolStore'

describe('equation curves', () => {
  it('samples parametric and function curves in radians and with named parameters', () => {
    const circle = sampleEquation({ mode: 'parametric', xExpr: '40 * cos(t)', yExpr: '40 * sin(t)', from: 0, to: 2 * Math.PI, samples: 25 })
    expect(circle).toHaveLength(25)
    expect(circle[0].x).toBeCloseTo(40)
    expect(circle[0].y).toBeCloseTo(0, 6)
    expect(circle[6].y).toBeCloseTo(40)
    for (const point of circle) expect(Math.hypot(point.x, point.y)).toBeCloseTo(40)

    const parabola = sampleEquation({ mode: 'function', xExpr: 'x', yExpr: 'x^2', from: -2, to: 2, samples: 5 })
    expect(parabola.map((point) => point.x)).toEqual([-2, -1, 0, 1, 2])
    expect(parabola.map((point) => point.y)).toEqual([4, 1, 0, 1, 4])

    const scaled = sampleEquation({ mode: 'parametric', xExpr: 'width * cos(t)', yExpr: 'width * sin(t)', from: 0, to: Math.PI / 2, samples: 3 }, { width: 10 })
    expect(scaled[0].x).toBeCloseTo(10)
    expect(scaled[2].y).toBeCloseTo(10)
    expect(evaluateEquationNumber('2 * pi')).toBeCloseTo(2 * Math.PI)
    expect(evaluateEquationNumber('width / 2', { width: 20 })).toBe(10)
  })

  it('reports bad ranges, sample counts and formulas', () => {
    const base = { mode: 'parametric' as const, xExpr: 't', yExpr: 't', from: 0, to: 1, samples: 10 }
    expect(() => sampleEquation({ ...base, from: 1, to: 1 })).toThrow(EquationCurveError)
    expect(() => sampleEquation({ ...base, samples: 1 })).toThrow(EquationCurveError)
    expect(() => sampleEquation({ ...base, xExpr: 'missing + t' })).toThrow(EquationCurveError)
    try {
      sampleEquation({ ...base, yExpr: 'unknown(t)' })
    } catch (error) {
      expect((error as EquationCurveError).code).toBe('bad-expression')
    }
  })
})

describe('sketch SVG and DXF export', () => {
  const entities: SketchEntity[] = [
    { id: 'l1', kind: 'line', a: { x: 0, y: 0 }, b: { x: 40, y: 0 } },
    { id: 'l2', kind: 'line', a: { x: 0, y: 0 }, b: { x: 0, y: 100 }, construction: true },
    { id: 'c1', kind: 'circle', center: { x: 20, y: 20 }, radius: 8 },
    { id: 'a1', kind: 'arc', center: { x: 0, y: 0 }, radius: 10, startAngle: 0, endAngle: 90 },
    { id: 'p1', kind: 'polyline', points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], closed: true },
    { id: 't1', kind: 'text', at: { x: 5, y: 5 }, text: 'A&B', height: 5 },
  ]

  it('writes an SVG with shapes, text and without construction geometry', () => {
    const svg = sketchToSvg({ name: 'Bracket', plane: 'xz', offset: 0, entities })
    expect(svg).toContain('<svg')
    expect(svg).toContain('width="')
    expect(svg).toContain('<line')
    expect(svg).toContain('<circle')
    expect(svg).toContain('<path')
    expect(svg).toContain('<polygon')
    expect(svg).toContain('A&amp;B')
    // The construction line is vertical at x = 0; no SVG element should use the primitives-only fallback.
    expect(sketchToSvg({ name: 'Empty', plane: 'xz', offset: 0, entities: [] })).toBe('')
    expect(sketchToSvg({ name: 'Only construction', plane: 'xz', offset: 0, entities: [entities[1]] })).toBe('')
  })

  it('writes a DXF with real lines, circles, arcs, polylines and text', () => {
    const dxf = sketchToDxf({ name: 'Bracket', plane: 'xz', offset: 0, entities })
    expect(dxf).toContain('$ACADVER')
    expect(dxf).toContain('AC1009')
    expect(dxf).toContain('\nLINE\n')
    expect(dxf).toContain('\nCIRCLE\n')
    expect(dxf).toContain('\nARC\n')
    expect(dxf).toContain('\nPOLYLINE\n')
    expect(dxf).toContain('\nTEXT\n')
    expect(dxf).toContain('A&B')
    // Construction line at y = 100 must not be exported.
    expect(dxf).not.toMatch(/131\n100\n/)
    expect(sketchToDxf({ name: 'Empty', plane: 'xz', offset: 0, entities: [] })).toBe('')
  })
})

describe('local material library', () => {
  it('clamps values and round-trips JSON', () => {
    const material = makeCustomMaterial({ name: 'Anodised red', color: '#cc3333', metalness: 2, roughness: -1, opacity: 0 })
    expect(material.metalness).toBe(1)
    expect(material.roughness).toBe(0)
    expect(material.opacity).toBe(0.05)
    const parsed = parseCustomMaterialsJson(customMaterialsToJson([material, makeCustomMaterial({ name: 'Glass', color: '#aaeeff', opacity: 0.3 })]))
    expect(parsed).toHaveLength(2)
    expect(parsed[0].name).toBe('Anodised red')
    expect(parsed[1].opacity).toBe(0.3)
    expect(sanitizeCustomMaterials([{ name: 'A' }, { name: 'A' }, null, { color: '#fff' }])).toHaveLength(1)
    expect(() => parseCustomMaterialsJson('{"materials": "bad"}')).toThrow()
  })

  it('stores custom material fields in the document', () => {
    const geometry = new BoxGeometry(10, 10, 10)
    const mesh: ImportedMesh = {
      ...createImportedMesh('part.stl', geometry),
      customMaterialId: 'mat-1', color: '#cc3333', metalness: 0.8, roughness: 0.2, opacity: 0.5,
    }
    const parsed = parseSymCadDocument(serializeSymCadDocument({ name: 'Part', part: defaultPart, meshes: [meshToSaved(mesh)] }))
    const restored = savedToMesh(parsed.meshes![0])!
    expect(restored.customMaterialId).toBe('mat-1')
    expect(restored.metalness).toBe(0.8)
    expect(restored.roughness).toBe(0.2)
    expect(restored.opacity).toBe(0.5)
  })
})

describe('rebindable keyboard shortcuts', () => {
  it('records and matches combinations', () => {
    expect(shortcutFromEvent({ key: 'k', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false })).toBe('Ctrl+K')
    expect(shortcutFromEvent({ key: 'B', ctrlKey: true, metaKey: false, altKey: false, shiftKey: true })).toBe('Ctrl+Shift+B')
    expect(shortcutFromEvent({ key: '?', ctrlKey: false, metaKey: false, altKey: false, shiftKey: true })).toBe('?')
    expect(shortcutFromEvent({ key: 'Control', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false })).toBeNull()

    expect(matchShortcut({ key: 'k', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }, 'Ctrl+K')).toBe(true)
    expect(matchShortcut({ key: 'k', ctrlKey: true, metaKey: false, altKey: false, shiftKey: true }, 'Ctrl+K')).toBe(false)
    expect(matchShortcut({ key: '?', ctrlKey: false, metaKey: false, altKey: false, shiftKey: true }, '?')).toBe(true)
    expect(matchShortcut({ key: 'f', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }, 'F')).toBe(true)
    expect(matchShortcut({ key: 'f', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }, 'F')).toBe(false)
  })

  it('merges custom bindings over defaults', () => {
    const resolved = resolveShortcuts({ palette: 'Ctrl+P', unknown: 'X' })
    expect(resolved.palette).toBe('Ctrl+P')
    expect(resolved.save).toBe(DEFAULT_SHORTCUTS.save)
    expect('unknown' in resolved).toBe(false)
  })
})
