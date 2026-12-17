import { BoxGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { exportStep, importStep } from '../src/renderer/features/exchange/step'
import { exportIges, importIges } from '../src/renderer/features/exchange/iges'
import { fitResult, iso2768, isoLimit, recommendedFits } from '../src/renderer/features/geometry/fits'
import { FASTENERS, fastenerGeometry, fastenersOf } from '../src/renderer/features/geometry/fasteners'
import { solvePoses } from '../src/renderer/features/assembly/kinematics'
import { analyzeStatic } from '../src/renderer/features/analysis/fea'
import { bestPrintOrientation } from '../src/renderer/features/analysis/printability'
import { adaptFeatureTree, baseDimensions, repairFeatureTree } from '../src/renderer/features/geometry/stableFeatures'
import { configurationDiff, designTableCsv, newConfiguration, parseDesignTableCsv } from '../src/renderer/features/geometry/configurations'
import { buildErgonomicHandle } from '../src/renderer/features/geometry/surfacing'
import { EXAMPLE_SCRIPT, runScript } from '../src/renderer/features/scripting/scripting'
import { LocalHistory, compareSnapshots, summarizeDocument } from '../src/renderer/features/versioning/localHistory'
import { runAssistantCommand } from '../src/renderer/features/ai/assistantCommands'
import { buildDrawingSheet, bomToCsv, drawingToDxf, drawingToPdf } from '../src/renderer/features/drawings/technical'
import { mergedResources } from '../src/renderer/i18n'
import type { FeatureOp } from '../src/renderer/features/geometry/featureTree'

const box = () => new BoxGeometry(20, 10, 30)

const ops: FeatureOp[] = [
  { id: 'base', kind: 'base', params: { width: 80, height: 20, depth: 50 } },
  { id: 'hole', kind: 'hole', params: { x: 20, z: 0, diameter: 6, depth: 999 } },
]

describe('STEP and IGES exchange', () => {
  it('writes a faceted B-Rep STEP that reads back with triangles', () => {
    const step = exportStep([{ name: 'Box', geometry: box() }], { name: 'Test' })
    expect(step).toContain('FACETED_BREP')
    expect(step).toContain('POLY_LOOP')
    const imported = importStep(step)
    expect(imported.geometry.getAttribute('position').count).toBeGreaterThan(0)
  })

  it('writes IGES type 106 paths that read back', () => {
    const iges = exportIges([{ name: 'Box', geometry: box() }], { name: 'Test' })
    expect(iges).toContain('106')
    expect(iges).toContain('6HSymCad')
    expect(iges).toContain('14HSymCad 0.13.75')
    expect(iges).not.toContain('7HSymCad')
    expect(iges).not.toContain('12HSymCad')
    const imported = importIges(iges)
    expect(imported.geometry.getAttribute('position').count).toBeGreaterThan(0)
  })
})

describe('technical drawings', () => {
  it('builds views, a BOM and exports PDF, DXF and CSV', () => {
    const sheet = buildDrawingSheet([{ name: 'Plate', geometry: box(), material: 'S235' }], {
      title: 'Plate', drawingNumber: 'SC-1', paper: 'A3', projection: 'first',
      sections: true, dimensions: true, bom: true, roughness: 3.2, toleranceClass: 'm',
      welding: false, author: 'SymCad',
    })
    expect(sheet.lines.length).toBeGreaterThan(20)
    expect(sheet.bom[0].mass).toBeGreaterThan(0)
    expect(drawingToPdf(sheet).length).toBeGreaterThan(100)
    expect(drawingToDxf(sheet)).toContain('SECTION')
    expect(bomToCsv(sheet.bom)).toContain('Plate')
  })
})

describe('fits and standard parts', () => {
  it('resolves ISO 286 limits and the H7/g6 clearance', () => {
    expect(isoLimit(20, 'H', 7, 'hole')?.tolerance).toBeCloseTo(0.021, 3)
    const fit = fitResult(20, 'H7', 'g6')
    expect(fit?.kind).toBe('clearance')
    expect(fit?.minClearance).toBeGreaterThan(0)
    expect(recommendedFits(20).length).toBeGreaterThan(3)
    expect(iso2768(20, 'm')).toBe(0.2)
  })

  it('offers the ISO/DIN catalogue and builds geometry', () => {
    expect(FASTENERS.length).toBeGreaterThan(40)
    const screws = fastenersOf('ISO 4762')
    expect(screws.length).toBeGreaterThan(3)
    expect(fastenerGeometry(screws[0]).getAttribute('position').count).toBeGreaterThan(0)
  })
})

describe('kinematics and FEA', () => {
  it('drives a gear pair through the joint solver', () => {
    const poses = solvePoses([
      {
        id: 'j1', kind: 'gear', driverId: 'a', drivenId: 'b', axis: 'y',
        speed: 90, ratio: 0.5, min: -180, max: 180, phase: 0,
      },
    ], {
      a: { rotation: [0, 0, 0], position: [0, 0, 0] },
      b: { rotation: [0, 0, 0], position: [0, 0, 0] },
    }, 1)
    expect(poses.get('a')?.rotation[1]).toBeCloseTo(90, 1)
    expect(poses.get('b')?.rotation[1]).toBeCloseTo(-45, 1)
  })

  it('runs a static analysis with stress, displacement and safety factor', () => {
    const result = analyzeStatic(box(), { force: 500, direction: 'down', fixture: 'bottom', resolution: 6, material: 'steel' })
    expect(result.elements).toBeGreaterThan(0)
    expect(result.maxStress).toBeGreaterThan(0)
    expect(result.safetyFactor).toBeGreaterThan(0)
  })

  it('recommends a print orientation', () => {
    const orientation = bestPrintOrientation(box())
    expect(orientation.rotation).toHaveLength(3)
    expect(orientation.overhangFraction).toBeGreaterThanOrEqual(0)
  })
})

describe('stable feature tree and configurations', () => {
  it('repairs a tree and follows a new base size', () => {
    const repaired = repairFeatureTree(ops)
    expect(repaired.ops.length).toBe(2)
    const previous = baseDimensions(ops)
    const adapted = adaptFeatureTree(ops, previous, { ...previous, length: previous.length * 2 })
    expect(adapted.ops.find((op) => op.id === 'hole')?.params.x).toBeCloseTo(40, 3)
  })

  it('stores configurations and round-trips a design table', () => {
    const small = newConfiguration('S', { width: 60 })
    const large = newConfiguration('L', { width: 120 })
    expect(configurationDiff(small, large).length).toBeGreaterThan(0)
    const parsed = parseDesignTableCsv(designTableCsv([small, large]))
    expect(parsed).toHaveLength(2)
    expect(parsed[1].params.width).toBe(120)
  })
})

describe('surfacing, scripting, history and the assistant', () => {
  it('builds a G2 handle', () => {
    const geometry = buildErgonomicHandle({ length: 100, radius: 14 })
    expect(geometry.getAttribute('position').count).toBeGreaterThan(100)
  })

  it('runs the example script', () => {
    const result = runScript(EXAMPLE_SCRIPT)
    expect(result.error).toBeUndefined()
    expect(result.meshes).toHaveLength(3)
    expect(result.files.length).toBeGreaterThan(0)
  })

  it('saves, lists and compares checkpoints', () => {
    const store = new Map<string, string>()
    const history = new LocalHistory('Test', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value) },
      removeItem: (key: string) => { store.delete(key) },
    })
    const contents = JSON.stringify({ name: 'Test', meshes: [], sketches: [], configurations: [] })
    const saved = history.add('First', contents)
    expect(saved).not.toBeNull()
    expect(history.list()).toHaveLength(1)
    const summary = summarizeDocument(contents)
    expect(summary.meshes).toBe(0)
    expect(compareSnapshots(saved!, { ...saved!, contents, summary }).length).toBe(0)
  })

  it('creates a parametric sketch from text', () => {
    const result = runAssistantCommand('Skice: taisnstūris 80x50, augstums 10', { meshes: [] })
    expect(result.kind).toBe('sketch')
  })
})

describe('translations', () => {
  it('has the advanced tools translated in all eight languages', () => {
    for (const language of ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const) {
      const ui = mergedResources[language].translation.ui as Record<string, string>
      expect(ui.adv_title.length).toBeGreaterThan(0)
      expect(ui.adv_tab_history.length).toBeGreaterThan(0)
      expect(ui.adv_fit_use_sliding.length).toBeGreaterThan(0)
    }
  })
})
