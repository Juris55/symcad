import { describe, expect, it } from 'vitest'
import { BoxGeometry } from 'three'
import {
  evaluateExpression, evaluateParameters, evaluateWithOverrides, makeParameter, parametersToCsv,
  parametersToJson, parseParametersCsv, parseParametersJson, sanitizeParameters, type UserParameter,
} from '../src/renderer/features/parameters/parameters'
import {
  buildMeshWithParameters, editableParamNames, geometryMetrics, sweepMeshParameters, sweepValues,
} from '../src/renderer/features/parameters/apply'
import { sanitizeNamedViews, newNamedView } from '../src/renderer/features/view/views'
import { defaultPart, parseSymCadDocument, serializeSymCadDocument } from '../src/renderer/features/geometry/model'
import { createImportedMesh, meshToSaved, savedToMesh } from '../src/renderer/features/mesh/meshIo'
import type { ImportedMesh } from '../src/renderer/store/useToolStore'
import { newFeature } from '../src/renderer/features/geometry/featureTree'

const param = (name: string, expression: string) => makeParameter({ name, expression })

const boxMesh = (overrides: Partial<ImportedMesh> = {}): ImportedMesh => ({
  id: 'box-1',
  name: 'Box',
  geometry: new BoxGeometry(1, 1, 1),
  visible: true,
  position: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1 / 25, 1 / 25, 1 / 25],
  generator: { kind: 'box', params: { width: 80, height: 20, depth: 60, fillet: 0 }, meta: {} },
  ...overrides,
})

describe('named parameters and expressions', () => {
  it('evaluates arithmetic, functions, references and units', () => {
    expect(evaluateExpression('4+7*2')).toBe(18)
    expect(evaluateExpression('(12+8)/2')).toBe(10)
    expect(evaluateExpression('2,5 * 4')).toBe(10)
    expect(evaluateExpression('sqrt(16) + abs(-3)')).toBe(7)
    expect(evaluateExpression('if(2 > 1, 10, 20)')).toBe(10)
    expect(evaluateExpression('round(3.14159 * 2, 2)')).toBe(6.28)
    expect(evaluateExpression('25 mm + 1 in')).toBeCloseTo(50.4)
    expect(evaluateExpression('pi rad')).toBeCloseTo(180)
    expect(evaluateExpression('180 deg')).toBeCloseTo(180)
    expect(evaluateExpression('60 deg', (name) => (name === 'width' ? 40 : undefined))).toBe(60)
    expect(evaluateExpression('width / 2', (name) => (name === 'width' ? 40 : undefined))).toBe(20)
  })

  it('resolves parameter chains in any order and detects cycles and unknown names', () => {
    const params: UserParameter[] = [
      param('hole', 'diameter / 2'),
      param('diameter', 'width * 0.25'),
      param('width', '120'),
    ]
    const result = evaluateParameters(params)
    expect(result.errors).toEqual({})
    expect(result.values).toEqual({ width: 120, diameter: 30, hole: 15 })

    const bad = evaluateParameters([param('a', 'b + 1'), param('b', 'a + 1'), param('c', 'missing + 1')])
    expect(bad.errors.a).toBe('cycle')
    expect(bad.errors.b).toBe('cycle')
    expect(bad.errors.c).toBe('unknown')
  })

  it('reports invalid, duplicate and reserved names', () => {
    const result = evaluateParameters([
      param('2bad', '1'), param('width', '10'), param('width', '20'), param('mm', '5'), param('empty', ''),
    ])
    expect(result.errors['2bad']).toBe('invalid-name')
    expect(result.errors.width).toBe('duplicate')
    expect(result.errors.mm).toBe('reserved')
    expect(result.errors.empty).toBe('empty')
  })

  it('supports overrides for sweeps', () => {
    const params = [param('width', '60'), param('depth', 'width / 2')]
    const result = evaluateWithOverrides(params, { width: 100 })
    expect(result.values.width).toBe(100)
    expect(result.values.depth).toBe(50)
  })

  it('round-trips JSON and CSV and guards CSV formulas', () => {
    const params = [
      makeParameter({ name: 'width', expression: '120', comment: 'plate, width', favorite: true }),
      makeParameter({ name: 'note', expression: '=1+1' }),
    ]
    const json = parseParametersJson(parametersToJson(params))
    expect(json.map((entry) => entry.name)).toEqual(['width', 'note'])
    expect(json[0].comment).toBe('plate, width')
    expect(json[0].favorite).toBe(true)

    const csv = parametersToCsv(params)
    expect(csv).toContain("'=1+1")
    const parsed = parseParametersCsv(csv)
    expect(parsed).toHaveLength(2)
    expect(parsed[1].expression).toBe('=1+1')

    const simple = parseParametersCsv('name,value\nheight,20\n')
    expect(simple[0]).toMatchObject({ name: 'height', expression: '20' })
    expect(sanitizeParameters([{ name: 'a', expression: '1' }, { name: 'a', expression: '2' }, null])).toHaveLength(1)
  })
})

describe('parameters driving bodies and parameter sweep', () => {
  it('lists editable inputs and rebuilds a generated box with named values', () => {
    const mesh = boxMesh()
    expect(editableParamNames(mesh)).toEqual(expect.arrayContaining(['width', 'height', 'depth', 'fillet']))
    const result = buildMeshWithParameters(mesh, { width: 40, height: 10, depth: 20, ignored: 5 })
    expect(result).not.toBeNull()
    expect(result!.applied.sort()).toEqual(['depth', 'height', 'width'])
    expect(result!.generator!.params).toMatchObject({ width: 40, height: 10, depth: 20 })
    const metrics = geometryMetrics(result!.geometry)
    expect(metrics.triangles).toBeGreaterThan(0)
    expect(metrics.volumeCm3).toBeCloseTo(8, 0)
  })

  it('rebuilds a feature tree with named values', () => {
    const ops = [newFeature('base', { length: 100, width: 60, height: 10, cornerRadius: 0, chamfer: 0 })]
    const mesh: ImportedMesh = { ...boxMesh(), generator: undefined, features: ops }
    const result = buildMeshWithParameters(mesh, { width: 80 })
    expect(result?.features?.[0].params.width).toBe(80)
    const metrics = geometryMetrics(result!.geometry)
    expect(metrics.sizeMm[2]).toBeCloseTo(80, 0)
  })

  it('sweeps a parameter without modifying the mesh and reports failures', () => {
    const mesh = boxMesh()
    const params = [param('size', '20'), param('width', 'size'), param('height', '8')]
    const values = sweepValues(20, 100, 5)
    expect(values).toEqual([20, 40, 60, 80, 100])
    expect(values).toHaveLength(5)
    const rows = sweepMeshParameters(mesh, params, 'size', values)
    expect(rows.every((row) => row.ok)).toBe(true)
    expect(rows[0].volumeCm3).toBeLessThan(rows[4].volumeCm3!)
    expect(rows.map((row) => row.sizeMm?.[0])).toEqual([20, 40, 60, 80, 100])
    expect(mesh.generator!.params.width).toBe(80)

    const plain: ImportedMesh = { ...boxMesh(), generator: undefined, features: undefined }
    const invalid = sweepMeshParameters(plain, params, 'size', [10])
    expect(invalid[0].ok).toBe(false)
    expect(invalid[0].error).toBe('no-parameter')
  })
})

describe('document persistence for the new professional data', () => {
  it('saves and restores parameters, named views and body opacity', () => {
    const mesh = { ...boxMesh(), opacity: 0.4 }
    const contents = serializeSymCadDocument({
      name: 'Parametric plate',
      part: defaultPart,
      meshes: [meshToSaved(mesh)],
      parameters: [param('width', '120')],
      namedViews: [newNamedView('Front detail', { position: [1, 2, 3], target: [0, 0, 0] })],
    })
    const parsed = parseSymCadDocument(contents)
    expect(parsed.parameters).toHaveLength(1)
    expect(parsed.parameters![0]).toMatchObject({ name: 'width', expression: '120' })
    expect(parsed.namedViews).toHaveLength(1)
    expect(parsed.namedViews![0].name).toBe('Front detail')
    expect(parsed.namedViews![0].pose.position).toEqual([1, 2, 3])
    const restored = savedToMesh(parsed.meshes![0])!
    expect(restored.opacity).toBe(0.4)
    expect(restored.generator?.params.width).toBe(80)
  })

  it('drops malformed views and clamps opacity', () => {
    expect(sanitizeNamedViews([{ id: 'x', name: 'bad', pose: { position: [1, 2], target: [0, 0, 0] } }])).toBeUndefined()
    const geometry = new BoxGeometry(1, 1, 1)
    const mesh = createImportedMesh('part.stl', geometry) as ImportedMesh & { opacity?: number }
    mesh.opacity = 2
    const saved = meshToSaved(mesh)
    expect(saved.opacity).toBeUndefined()
  })
})
