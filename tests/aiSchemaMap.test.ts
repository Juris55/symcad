import { describe, expect, it } from 'vitest'
import { partFromSchema, type DrawingSchema } from '../src/renderer/features/ai/aiClient'
import { validatePart, defaultPart } from '../src/renderer/features/geometry/model'
import { buildMountingPlate } from '../src/renderer/features/geometry/operations'
import { rebuildFromFeatures } from '../src/renderer/features/geometry/featureTree'

describe('AI schema mapper', () => {
  it('maps localized dimension names', () => {
    const schema: DrawingSchema = {
      partName: 'Skavas plāksne',
      dimensions: [
        { name: 'garums', value: 120 },
        { name: 'platums', value: 45 },
        { name: 'biezums', value: 8 },
        { name: 'caurums', value: 9 },
        { name: 'attālums', value: 70 },
      ],
    }
    const result = partFromSchema(schema, defaultPart)
    expect(result.part!.width).toBe(120)
    expect(result.part!.depth).toBe(45)
    expect(result.part!.height).toBe(8)
    expect(result.part!.holeDiameter).toBe(9)
    expect(result.part!.holeSpacing).toBe(70)
    expect(result.warnings).toContain('ai.warnWidthMapped')
  })

  it('maps Cyrillic names', () => {
    const schema: DrawingSchema = {
      dimensions: [
        { name: 'ширина', value: 100 },
        { name: 'глубина', value: 50 },
        { name: 'толщина', value: 6 },
        { name: 'диаметр отверстия', value: 10 },
      ],
    }
    const result = partFromSchema(schema, defaultPart)
    expect(result.part!.width).toBe(100)
    expect(result.part!.depth).toBe(50)
    expect(result.part!.height).toBe(6)
    expect(result.part!.holeDiameter).toBe(10)
  })

  it('falls back to garums/length for the width with a warning', () => {
    const schema: DrawingSchema = {
      dimensions: [{ name: 'garums', value: 90 }],
    }
    const result = partFromSchema(schema, defaultPart)
    expect(result.part!.width).toBe(90)
    expect(result.warnings).toContain('ai.warnWidthMapped')
  })

  it('takes holes with real positions from features and cuts them', () => {
    const schema: DrawingSchema = {
      dimensions: [
        { name: 'width', value: 120 },
        { name: 'depth', value: 50 },
        { name: 'height', value: 8 },
      ],
      features: [
        { type: 'hole', params: { diameter: 9, x: -40, z: 0, through: true } },
        { type: 'hole', params: { diameter: 9, x: 40, z: 0, through: true } },
        { type: 'hole', params: { diameter: 6, boltCircleDiameter: 30, count: 4, startAngle: 45 } },
      ],
    }
    const result = partFromSchema(schema, defaultPart)
    expect(result.part!.holes?.length).toBe(6)
    expect(result.part!.holes?.[0]).toEqual({ x: -40, z: 0, diameter: 9 })
    const plate = buildMountingPlate(result.part!)
    expect(plate.children.length).toBe(1)
  })

  it('builds the clamp-plate drawing as a real feature-tree solid', () => {
    const schema: DrawingSchema = {
      partName: 'Skavas tipa plāksne',
      units: 'mm',
      dimensions: [
        { name: 'length', value: 120 },
        { name: 'width', value: 80 },
        { name: 'height', value: 40 },
        { name: 'hole diameter', value: 30 },
      ],
      design: [
        { op: 'base', length: 120, width: 80, height: 20 },
        { op: 'boxBoss', width: 100, depth: 50, height: 20, x: 0, y: 20, z: -15 },
        { op: 'slotBoss', length: 60, width: 50, height: 20, x: 0, y: 20, z: -15 },
        { op: 'hole', diameter: 30, x: 0, z: -15, depth: 999 },
        { op: 'slotPocket', length: 60, width: 30, depth: 5, x: 0, z: -15, y: 40 },
        { op: 'boxBoss', width: 30, depth: 30, height: 25, x: -20, y: 0, z: 25 },
        { op: 'boxBoss', width: 30, depth: 30, height: 25, x: 20, y: 0, z: 25 },
      ],
      confidence: 0.7,
    }
    const result = partFromSchema(schema, defaultPart)
    expect(result.ops?.length).toBe(7)
    expect(result.ops?.[0].kind).toBe('base')
    expect(result.part!.width).toBe(120)
    expect(result.part!.depth).toBe(80)
    expect(result.part!.height).toBe(20)
    expect(result.warnings.some((warning) => warning.startsWith('ai.warnKept'))).toBe(false)
    const geometry = rebuildFromFeatures(result.ops!)
    const box = geometry.boundingBox!
    expect(box.max.x - box.min.x).toBeCloseTo(120, 0)
    expect(box.max.z - box.min.z).toBeCloseTo(80, 0)
    expect(box.max.y - box.min.y).toBeCloseTo(40, 0)
    expect(geometry.getAttribute('position').count).toBeGreaterThan(1000)
  }, 30000)

  it('maps legacy extrude/cut features onto the tree', () => {
    const schema: DrawingSchema = {
      units: 'mm',
      features: [
        { type: 'extrude', params: { name: 'pamatplāksne', width: 120, depth: 80, height: 20 } },
        { type: 'extrude', params: { name: 'pacelts_bloks', width: 100, depth: 50, height: 20, y: 20, z: -15 } },
        { type: 'hole', params: { diameter: 30, x: 0, z: -15 } },
        { type: 'cut', params: { name: 'ovāla_rieva', shape: 'stadium', length: 60, width: 30, depth: 5, y: 40 } },
      ],
    }
    const result = partFromSchema(schema, defaultPart)
    expect(result.ops?.map((op) => op.kind)).toEqual(['base', 'boxBoss', 'hole', 'slotPocket'])
    // width/depth naming of an extrude must not collapse both plan sizes.
    expect(result.ops?.[0].params).toMatchObject({ length: 120, width: 80, height: 20 })
    expect(result.ops?.[1].params.depth).toBe(50)
  })

  it('skips ops instead of inventing a size from another field', () => {
    const schema: DrawingSchema = {
      design: [
        { op: 'base', length: 100, width: 60, height: 10 },
        { op: 'boss', width: 20, height: 15 },
        { op: 'hole', size: 8, x: 0, z: 0 },
        { op: 'boxBoss', length: 40, height: 10 },
        { op: 'slotPocket', length: 20, width: 10 },
      ],
    }
    const result = partFromSchema(schema, defaultPart)
    expect(result.ops?.map((op) => op.kind)).toEqual(['base'])
    expect(result.skipped).toEqual([
      { op: 'boss', missing: ['diameter'] },
      { op: 'hole', missing: ['diameter'] },
      { op: 'boxBoss', missing: ['width', 'depth'] },
      { op: 'slotPocket', missing: ['depth'] },
    ])
  })

  it('reports a model operation that was skipped for missing sizes', () => {
    const schema: DrawingSchema = {
      units: 'mm',
      design: [
        { op: 'base', length: 120, width: 80, height: 20 },
        { op: 'boxBoss', width: 100, depth: 50 },
        { op: 'hole', x: 0, z: 0 },
      ],
    }
    const result = partFromSchema(schema, defaultPart)
    expect(result.ops?.length).toBe(1)
    expect(result.skipped).toEqual([
      { op: 'boxBoss', missing: ['height'] },
      { op: 'hole', missing: ['diameter'] },
    ])
  })

  it('converts inches only when the model states them', () => {
    const explicit: DrawingSchema = {
      units: 'inch',
      dimensions: [
        { name: 'width', value: 12 },
        { name: 'depth', value: 8 },
        { name: 'height', value: 1 },
      ],
      design: [{ op: 'base', length: 12, width: 8, height: 1 }],
    }
    const converted = partFromSchema(explicit, defaultPart)
    expect(converted.part!.width).toBeCloseTo(304.8, 3)
    expect(converted.ops?.[0].params.length).toBeCloseTo(304.8, 3)

    const silent: DrawingSchema = {
      dimensions: [
        { name: 'width', value: 12 },
        { name: 'depth', value: 8 },
        { name: 'height', value: 1 },
      ],
      design: [{ op: 'base', length: 12, width: 8, height: 1 }],
    }
    const asWritten = partFromSchema(silent, defaultPart)
    expect(asWritten.part!.width).toBe(12)
    expect(asWritten.ops?.[0].params.length).toBe(12)
  })

  it('drops out-of-plate holes instead of failing', () => {
    const bad = { name: 'pl', width: 40, depth: 30, height: 5, holeDiameter: 4, holeSpacing: 10, material: 'steel', color: '#8d97a3', holes: [{ x: 500, z: 0, diameter: 8 }, { x: 5, z: 0, diameter: 2 }] }
    const part = validatePart(bad)
    expect(part.holes?.length).toBe(1)
  })
})
