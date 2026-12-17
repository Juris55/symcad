import {
  BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, LatheGeometry, Shape, Vector2,
} from 'three'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import { mergeTriangles } from './thread'
import { buildGeneratedPart, GENERATED_DEFAULTS, type GeneratedPartKind } from './standardParts'

/**
 * A real, editable feature tree. Every row is an operation applied to the solid
 * built by the rows above it: a base shape, a shell, bosses, holes, pockets or
 * patterns. Deleting a row rebuilds the part without that operation, and moving
 * a row up or down changes the order in which the booleans are applied.
 */
export type FeatureKind = 'base' | 'shell' | 'boss' | 'hole' | 'pocket' | 'ventPattern'
  | 'plate' | 'boxBoss' | 'pad' | 'ribPattern' | 'holePattern' | 'counterborePattern'
  | 'cylinderBase' | 'groovePattern' | 'gearBase' | 'importedBase' | 'wedge'
  | 'slotBoss' | 'slotPocket'

export interface FeatureOp {
  id: string
  kind: FeatureKind
  params: Record<string, number>
  enabled?: boolean
  /** Registry key of a bundled imported model (importedBase only). */
  model?: string
  /** Optional translation key shown instead of the generic operation name. */
  label?: string
}

export const FEATURE_LABEL_KEYS: Record<FeatureKind, string> = {
  base: 'ui.ft_base',
  shell: 'ui.ft_shell',
  boss: 'ui.ft_boss',
  hole: 'ui.ft_hole',
  pocket: 'ui.ft_pocket',
  ventPattern: 'ui.ft_vent',
  plate: 'ui.ft_plate',
  boxBoss: 'ui.ft_box',
  pad: 'ui.ft_pad',
  ribPattern: 'ui.ft_ribs',
  holePattern: 'ui.ft_holes',
  counterborePattern: 'ui.ft_counterbores',
  cylinderBase: 'ui.ft_cylinder',
  groovePattern: 'ui.ft_grooves',
  gearBase: 'ui.ft_gear_base',
  importedBase: 'ui.ft_imported',
  wedge: 'ui.ft_wedge',
  slotBoss: 'ui.ft_boss',
  slotPocket: 'ui.ft_pocket',
}

export const FEATURE_PARAM_KEYS: Record<FeatureKind, string[]> = {
  base: ['length', 'width', 'height', 'cornerRadius', 'chamfer'],
  shell: ['wall', 'floor'],
  boss: ['diameter', 'height', 'x', 'y', 'z', 'axis'],
  hole: ['diameter', 'depth', 'x', 'z', 'axis'],
  pocket: ['width', 'height', 'depth', 'x', 'y', 'z'],
  ventPattern: ['count', 'width', 'height', 'depth', 'x', 'y', 'z', 'step'],
  plate: ['length', 'width', 'height', 'cornerRadius', 'x', 'y', 'z'],
  boxBoss: ['width', 'height', 'depth', 'x', 'y', 'z'],
  pad: ['size', 'thickness', 'angle', 'x', 'y', 'z'],
  ribPattern: ['count', 'width', 'height', 'depth', 'radius', 'y'],
  holePattern: ['count', 'pcd', 'diameter', 'depth', 'startAngle'],
  counterborePattern: ['count', 'pcd', 'drill', 'diameter', 'depth', 'startAngle'],
  cylinderBase: ['diameter', 'height', 'y'],
  groovePattern: ['count', 'pitch', 'top', 'angle', 'depth', 'outerDiameter', 'startY'],
  gearBase: ['gearType', 'teeth', 'module', 'thickness', 'bore', 'pitch', 'width'],
  importedBase: ['length', 'width', 'height', 'x', 'y', 'z'],
  wedge: ['length', 'height', 'depth', 'x', 'y', 'z', 'flip'],
  slotBoss: ['length', 'width', 'height', 'x', 'y', 'z'],
  slotPocket: ['length', 'width', 'depth', 'x', 'y', 'z'],
}

export const FEATURE_DEFAULTS: Record<FeatureKind, Record<string, number>> = {
  base: { length: 160, width: 100, height: 50, cornerRadius: 10, chamfer: 3 },
  shell: { wall: 2.5, floor: 3 },
  boss: { diameter: 8.5, height: 20, x: 0, y: 0, z: 0, axis: 0 },
  hole: { diameter: 3.4, depth: 8, x: 0, z: 0, axis: 0 },
  pocket: { width: 20, height: 10, depth: 20, x: 0, y: 3, z: 0 },
  ventPattern: { count: 5, width: 3, height: 18, depth: 12, x: 79, y: 16, z: -20, step: 4 },
  plate: { length: 210, width: 210, height: 8, cornerRadius: 28, x: 0, y: 87, z: 0 },
  boxBoss: { width: 12, height: 34, depth: 34, x: 0, y: 6, z: 0 },
  pad: { size: 36, thickness: 6, angle: 45, x: 0, y: 30, z: 0 },
  ribPattern: { count: 12, width: 6, height: 70, depth: 28, radius: 78, y: 12 },
  holePattern: { count: 12, pcd: 145, diameter: 8.5, depth: 999, startAngle: 0 },
  counterborePattern: { count: 8, pcd: 105, drill: 5.8, diameter: 14, depth: 8, startAngle: 0 },
  cylinderBase: { diameter: 55, height: 68, y: 0 },
  groovePattern: { count: 3, pitch: 18, top: 14, angle: 40, depth: 6, outerDiameter: 55, startY: 12 },
  gearBase: { gearType: 0, teeth: 24, module: 2, thickness: 12, bore: 18, pitch: 2, width: 7 },
  importedBase: { length: 0, width: 0, height: 0, x: 0, y: 0, z: 0 },
  wedge: { length: 120, height: 40, depth: 200, x: 0, y: 0, z: 0, flip: 1 },
  slotBoss: { length: 60, width: 50, height: 10, x: 0, y: 20, z: 0 },
  slotPocket: { length: 60, width: 30, depth: 5, x: 0, y: 30, z: 0 },
}

let featureSeq = 0
const importedModels = new Map<string, { geometry: BufferGeometry; size: [number, number, number] }>()

/** Register a parsed STL/GLB so an importedBase feature can rebuild it. */
export function registerImportedModel(key: string, geometry: BufferGeometry): void {
  geometry.computeBoundingBox()
  const box = geometry.boundingBox
  const size: [number, number, number] = box
    ? [Math.max(0.1, box.max.x - box.min.x), Math.max(0.1, box.max.y - box.min.y), Math.max(0.1, box.max.z - box.min.z)]
    : [1, 1, 1]
  importedModels.set(key, { geometry, size })
}

const roundImportedSize = (value: number): number => Math.round(value * 1000) / 1000

/** Editable tree step for a registered STL body, with its exact size. */
export function importedGeometryFeature(key: string, label?: string): FeatureOp {
  const entry = importedModels.get(key)
  const feature = newFeature('importedBase', entry
    ? {
      length: roundImportedSize(entry.size[2]),
      width: roundImportedSize(entry.size[0]),
      height: roundImportedSize(entry.size[1]),
      x: 0, y: 0, z: 0,
    }
    : {})
  feature.model = key
  if (label) feature.label = label
  return feature
}

export function importedModelFeature(key: string): FeatureOp {
  return importedGeometryFeature(key)
}

/**
 * Replace the stored base of an imported step after another editor (for
 * example hole recognition) rebuilt the body. The step keeps the new size, so
 * the next tree edit scales from the geometry the user sees.
 */
export function updateImportedFeatureGeometry(
  ops: FeatureOp[] | undefined,
  key: string,
  geometry: BufferGeometry,
): FeatureOp[] | undefined {
  if (!ops?.length) return ops
  registerImportedModel(key, geometry)
  const entry = importedModels.get(key)
  if (!entry) return ops
  const width = roundImportedSize(entry.size[0])
  const height = roundImportedSize(entry.size[1])
  const length = roundImportedSize(entry.size[2])
  return ops.map((op) => op.kind === 'importedBase' && op.model === key
    ? { ...op, params: { ...op.params, width, height, length } }
    : op)
}

export function newFeature(kind: FeatureKind, params: Record<string, number> = {}): FeatureOp {
  featureSeq += 1
  return { id: `ft-${Date.now().toString(36)}-${featureSeq}`, kind, params: { ...FEATURE_DEFAULTS[kind], ...params } }
}

const evaluator = new Evaluator()
evaluator.useGroups = false

function withUv(geometry: BufferGeometry): BufferGeometry {
  if (!geometry.getAttribute('uv')) {
    const count = geometry.getAttribute('position').count
    geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array(count * 2), 2))
  }
  return geometry
}

function subtract(base: BufferGeometry, cutter: BufferGeometry): BufferGeometry {
  const result = evaluator.evaluate(new Brush(withUv(base)), new Brush(withUv(cutter)), SUBTRACTION).geometry
  result.computeVertexNormals()
  result.computeBoundingBox()
  return result
}

function roundedBlock(length: number, width: number, height: number, radius: number, chamfer = 0): BufferGeometry {
  const w = length / 2
  const h = width / 2
  const r = Math.max(0.05, Math.min(radius, Math.min(length, width) / 2 - 0.05))
  const b = Math.max(0, Math.min(chamfer, height * 0.45))
  const shape = new Shape()
  shape.moveTo(-w + r, -h)
  shape.lineTo(w - r, -h)
  shape.quadraticCurveTo(w, -h, w, -h + r)
  shape.lineTo(w, h - r)
  shape.quadraticCurveTo(w, h, w - r, h)
  shape.lineTo(-w + r, h)
  shape.quadraticCurveTo(-w, h, -w, h - r)
  shape.lineTo(-w, -h + r)
  shape.quadraticCurveTo(-w, -h, -w + r, -h)
  shape.closePath()
  const geometry = new ExtrudeGeometry(shape, {
    depth: Math.max(0.1, height - b * 2),
    bevelEnabled: b > 0.05,
    bevelSize: b,
    bevelThickness: b,
    bevelSegments: 1,
    curveSegments: 16,
  })
  geometry.rotateX(-Math.PI / 2)
  if (b > 0.05) geometry.translate(0, b, 0)
  geometry.computeVertexNormals()
  return geometry
}

/** A stadium/oval prism: a rectangle capped with semicircles, standing on y. */
function stadiumBlock(length: number, width: number, height: number, x: number, y: number, z: number): BufferGeometry {
  const l = Math.max(0.1, length)
  const w = Math.max(0.1, width)
  const radius = Math.min(w / 2, l / 2)
  const straight = Math.max(0, l / 2 - radius)
  const shape = new Shape()
  shape.moveTo(-straight, -radius)
  shape.lineTo(straight, -radius)
  shape.absarc(straight, 0, radius, -Math.PI / 2, Math.PI / 2, false)
  shape.lineTo(-straight, radius)
  shape.absarc(-straight, 0, radius, Math.PI / 2, (3 * Math.PI) / 2, false)
  shape.closePath()
  const geometry = new ExtrudeGeometry(shape, { depth: Math.max(0.1, height), bevelEnabled: false, curveSegments: 24 })
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(x, y, z)
  geometry.computeVertexNormals()
  return geometry
}

function cylinderAt(radius: number, height: number, x: number, y: number, z: number, axis: number, segments = 48): BufferGeometry {
  const geometry = new CylinderGeometry(radius, radius, height, segments)
  if (axis === 1) geometry.rotateX(Math.PI / 2)
  else if (axis === 2) geometry.rotateZ(Math.PI / 2)
  geometry.translate(x, y + (axis === 0 ? height / 2 : 0), z)
  return geometry
}

/** Rebuild the solid by replaying the enabled operations from top to bottom. */
export function rebuildFromFeatures(ops: FeatureOp[]): BufferGeometry {
  let solid: BufferGeometry | null = null
  for (const op of ops) {
    if (op.enabled === false) continue
    const p = { ...FEATURE_DEFAULTS[op.kind], ...op.params }
    switch (op.kind) {
      case 'base':
        solid = roundedBlock(p.length, p.width, p.height, p.cornerRadius, p.chamfer)
        break
      case 'shell': {
        if (!solid) break
        solid.computeBoundingBox()
        const box = solid.boundingBox!
        const length = box.max.x - box.min.x
        const width = box.max.z - box.min.z
        const height = box.max.y - box.min.y
        const inner = roundedBlock(
          Math.max(1, length - p.wall * 2),
          Math.max(1, width - p.wall * 2),
          height + 10,
          Math.max(0.5, Math.min(p.cornerRadius ?? 10, 10) - p.wall),
        ).translate(0, p.floor, 0)
        solid = subtract(solid, inner)
        break
      }
      case 'boss':
        if (!solid) break
        solid = mergeTriangles([solid, cylinderAt(p.diameter / 2, p.height, p.x, p.y ?? 0, p.z, Math.round(p.axis ?? 0), 32)])
        break
      case 'plate': {
        if (!solid) break
        const plate = roundedBlock(p.length, p.width, p.height, p.cornerRadius, 0).translate(p.x, p.y, p.z)
        solid = mergeTriangles([solid, plate])
        break
      }
      case 'boxBoss': {
        if (!solid) break
        solid = mergeTriangles([solid, new BoxGeometry(p.width, p.height, p.depth).translate(p.x, p.y + p.height / 2, p.z)])
        break
      }
      case 'slotBoss': {
        if (!solid) break
        solid = mergeTriangles([solid, stadiumBlock(p.length, p.width, p.height, p.x, p.y ?? 0, p.z)])
        break
      }
      case 'slotPocket': {
        if (!solid) break
        // y is the surface the recess is sunk into; the cut goes DOWN from it.
        const depth = Math.max(0.2, p.depth)
        solid = subtract(solid, stadiumBlock(p.length, p.width, depth + 1, p.x, (p.y ?? 0) - depth, p.z))
        break
      }
      case 'pad': {
        if (!solid) break
        const pad = new BoxGeometry(p.size, p.thickness, p.size)
        pad.rotateX(-(p.angle * Math.PI) / 180)
        pad.translate(p.x, p.y, p.z)
        solid = mergeTriangles([solid, pad])
        break
      }
      case 'ribPattern': {
        if (!solid) break
        const ribs: BufferGeometry[] = []
        const count = Math.max(1, Math.round(p.count))
        for (let index = 0; index < count; index += 1) {
          const angle = (index / count) * Math.PI * 2
          const rib = new BoxGeometry(p.width, p.height, p.depth)
          rib.translate(0, p.y + p.height / 2, p.radius)
          rib.rotateY(angle)
          ribs.push(rib)
        }
        solid = mergeTriangles([solid, ...ribs])
        break
      }
      case 'holePattern': {
        if (!solid) break
        solid.computeBoundingBox()
        const box = solid.boundingBox!
        const count = Math.max(1, Math.round(p.count))
        const radius = p.pcd / 2
        for (let index = 0; index < count; index += 1) {
          const angle = ((p.startAngle ?? 0) * Math.PI) / 180 + (index / count) * Math.PI * 2
          const x = Math.cos(angle) * radius
          const z = Math.sin(angle) * radius
          const length = p.depth >= 999 ? (box.max.y - box.min.y) + 10 : p.depth
          const y = p.depth >= 999 ? (box.min.y + box.max.y) / 2 : box.max.y - length / 2
          solid = subtract(solid, cylinderAt(p.diameter / 2, length, x, y, z, 0, 24))
        }
        break
      }
      case 'counterborePattern': {
        if (!solid) break
        solid.computeBoundingBox()
        const box = solid.boundingBox!
        const count = Math.max(1, Math.round(p.count))
        const radius = p.pcd / 2
        for (let index = 0; index < count; index += 1) {
          const angle = ((p.startAngle ?? 0) * Math.PI) / 180 + (index / count) * Math.PI * 2
          const x = Math.cos(angle) * radius
          const z = Math.sin(angle) * radius
          solid = subtract(solid, cylinderAt(p.drill / 2, (box.max.y - box.min.y) + 10, x, (box.min.y + box.max.y) / 2, z, 0, 24))
          solid = subtract(solid, cylinderAt(p.diameter / 2, p.depth, x, box.max.y - p.depth / 2, z, 0, 32))
        }
        break
      }
      case 'cylinderBase': {
        const cylinder = new CylinderGeometry(p.diameter / 2, p.diameter / 2, p.height, 64)
        cylinder.translate(0, p.y + p.height / 2, 0)
        solid = cylinder
        break
      }
      case 'groovePattern': {
        if (!solid) break
        const count = Math.max(1, Math.round(p.count))
        const half = (p.top / 2) + p.depth * Math.tan((p.angle * Math.PI) / 360)
        const outer = p.outerDiameter / 2 + 5
        const inner = Math.max(1, p.outerDiameter / 2 - p.depth)
        const profile = [
          new Vector2(outer, -half),
          new Vector2(inner, 0),
          new Vector2(outer, half),
          new Vector2(outer, -half),
        ]
        for (let index = 0; index < count; index += 1) {
          const ring = new LatheGeometry(profile, 64)
          ring.translate(0, p.startY + index * p.pitch, 0)
          solid = subtract(solid, ring)
        }
        break
      }
      case 'gearBase': {
        const type = Math.round(p.gearType ?? 0)
        const table: { kind: GeneratedPartKind; meta?: Record<string, string> }[] = [
          { kind: 'gear', meta: { type: 'spur' } },
          { kind: 'gear', meta: { type: 'helical' } },
          { kind: 'gear', meta: { type: 'internal' } },
          { kind: 'bevelGear' },
          { kind: 'wormGear' },
          { kind: 'planetaryGear' },
          { kind: 'gear', meta: { type: 'rack' } },
          { kind: 'hypoidGear' },
          { kind: 'pulley', meta: { type: 'timing' } },
        ]
        const entry = table[type] ?? table[0]
        const params = {
          ...GENERATED_DEFAULTS[entry.kind],
          teeth: p.teeth,
          module: p.module,
          thickness: p.thickness,
          bore: p.bore,
          pitch: p.pitch,
          width: p.width,
          wheelTeeth: Math.max(8, Math.round(p.teeth)),
          wheelThickness: p.thickness,
          wheelBore: p.bore,
          ringTeeth: Math.max(12, Math.round(p.teeth)),
          sunTeeth: Math.max(6, Math.round(p.teeth / 2.5)),
          pinionTeeth: Math.max(6, Math.round(p.teeth / 1.6)),
          rim: Math.max(2, p.module * 4),
        }
        solid = buildGeneratedPart(entry.kind, params, entry.meta ?? {})
        break
      }
      case 'importedBase': {
        const entry = op.model ? importedModels.get(op.model) : undefined
        if (!entry) break
        const [baseWidth, baseHeight, baseLength] = entry.size
        const sx = p.width > 0 ? p.width / baseWidth : 1
        const sy = p.height > 0 ? p.height / baseHeight : 1
        const sz = p.length > 0 ? p.length / baseLength : 1
        const clone = entry.geometry.clone()
        if (sx !== 1 || sy !== 1 || sz !== 1) {
          // Scale around the bottom centre: the body keeps its place on the bed
          // and in the scene instead of drifting when a size changes.
          if (!entry.geometry.boundingBox) entry.geometry.computeBoundingBox()
          const box = entry.geometry.boundingBox
          const cx = box ? (box.min.x + box.max.x) / 2 : 0
          const minY = box ? box.min.y : 0
          const cz = box ? (box.min.z + box.max.z) / 2 : 0
          clone.translate(-cx, -minY, -cz)
          clone.scale(sx, sy, sz)
          clone.translate(cx, minY, cz)
        }
        if (p.x || p.y || p.z) clone.translate(p.x ?? 0, p.y ?? 0, p.z ?? 0)
        solid = solid ? mergeTriangles([solid, clone]) : clone
        break
      }
      case 'wedge': {
        const half = p.length / 2
        const shape = new Shape()
        shape.moveTo(-half, 0)
        shape.lineTo(half, 0)
        shape.lineTo(p.flip ? -half : half, p.height)
        shape.closePath()
        const wedge = new ExtrudeGeometry(shape, { depth: p.depth, bevelEnabled: false })
        wedge.translate(0, 0, -p.depth / 2)
        wedge.translate(p.x, p.y, p.z)
        wedge.computeVertexNormals()
        solid = solid ? mergeTriangles([solid, wedge]) : wedge
        break
      }
      case 'hole': {
        if (!solid) break
        solid.computeBoundingBox()
        const box = solid.boundingBox!
        const axis = Math.round(p.axis ?? 0)
        const size = axis === 0 ? box.max.y - box.min.y : axis === 1 ? box.max.z - box.min.z : box.max.x - box.min.x
        let length = p.depth
        let x = p.x
        let y = p.y
        let z = p.z
        if (p.depth >= 999) {
          length = size + 10
          if (axis === 0) y = (box.min.y + box.max.y) / 2
          else if (axis === 1) z = (box.min.z + box.max.z) / 2
          else x = (box.min.x + box.max.x) / 2
        } else if (p.y === undefined && axis === 0) {
          y = box.max.y - length / 2
        }
        solid = subtract(solid, cylinderAt(p.diameter / 2, length, x, y ?? 0, z, axis, 32))
        break
      }
      case 'pocket':
        if (!solid) break
        solid = subtract(solid, new BoxGeometry(p.width, p.height, p.depth).translate(p.x, p.y + p.height / 2, p.z))
        break
      case 'ventPattern': {
        if (!solid) break
        for (let index = 0; index < Math.max(1, Math.round(p.count)); index += 1) {
          const cutter = new BoxGeometry(p.width, p.height, p.depth)
          cutter.translate(p.x, p.y + index * p.step + p.height / 2, p.z)
          solid = subtract(solid, cutter)
        }
        break
      }
    }
  }
  if (!solid) return new BoxGeometry(1, 1, 1)
  solid.computeVertexNormals()
  solid.computeBoundingBox()
  return solid
}

/** Convert a stored generator recipe into the equivalent editable tree. */
export function featureTreeForGenerator(kind: string, params: Record<string, number>, meta: Record<string, string> = {}): FeatureOp[] | null {
  if (kind === 'flywheelHousing') return housingFeatures()
  if (kind === 'supportBracket') return bracketFeatures()
  if (kind === 'electronicsEnclosure') return enclosureFeatures()
  if (kind === 'vBeltPulley') return pulleyTreeFeatures('v3')
  if (kind === 'wormPulley') return pulleyTreeFeatures('v5')
  const bore = params.bore ?? 0
  const teeth = params.teeth ?? 24
  const moduleSize = params.module ?? 2
  const thickness = params.thickness ?? 12
  if (kind === 'gear') {
    const type = meta.type ?? 'spur'
    const map: Record<string, number> = { spur: 0, helical: 1, internal: 2, rack: 6 }
    return [newFeature('gearBase', { gearType: map[type] ?? 0, teeth, module: moduleSize, thickness, bore })]
  }
  const gearTypes: Record<string, number> = { bevelGear: 3, wormGear: 4, planetaryGear: 5, hypoidGear: 7 }
  if (kind in gearTypes) return [newFeature('gearBase', { gearType: gearTypes[kind], teeth, module: moduleSize, thickness, bore })]
  if (kind === 'pulley') {
    const type = meta.type ?? 'v'
    if (type === 'timing') {
      return [newFeature('gearBase', { gearType: 8, teeth, module: params.pitch ?? 2, thickness: params.width ?? 7, bore, pitch: params.pitch ?? 2, width: params.width ?? 7 })]
    }
    const diameter = params.diameter ?? 60
    const width = params.width ?? 20
    const count = type === 'multi' ? Math.max(1, Math.round(params.grooves ?? 1)) : type === 'flat' ? 0 : 1
    const ops: FeatureOp[] = [newFeature('cylinderBase', { diameter, height: width, y: 0 })]
    if (count > 0) {
      ops.push(newFeature('groovePattern', {
        count, pitch: width / count, top: params.groove ?? 8, angle: 40, depth: (params.groove ?? 8) * 0.8,
        outerDiameter: diameter, startY: width / (count * 2),
      }))
    }
    ops.push(newFeature('hole', { diameter: bore, depth: 999, x: 0, z: 0, axis: 0 }))
    return ops
  }
  return null
}

/** A stylised sports car as an editable tree: body, cabin, wheels, lights. */
export function carFeatures(): FeatureOp[] {
  const wheels: [number, number][] = [[1450, 950], [1450, -950], [-1450, 950], [-1450, -950]]
  const ops: FeatureOp[] = [
    newFeature('base', { length: 4500, width: 1900, height: 650, cornerRadius: 260, chamfer: 80 }),
    newFeature('plate', { length: 2400, width: 1600, height: 520, cornerRadius: 220, x: -150, y: 600, z: 0 }),
    newFeature('plate', { length: 950, width: 1800, height: 180, cornerRadius: 100, x: 1250, y: 600, z: 0 }),
    newFeature('plate', { length: 750, width: 1800, height: 180, cornerRadius: 100, x: -1500, y: 600, z: 0 }),
  ]
  for (const [x, z] of wheels) {
    ops.push(newFeature('hole', { diameter: 780, depth: 380, x, y: 340, z, axis: 1 }))
  }
  for (const [x, z] of wheels) {
    ops.push(newFeature('boss', { diameter: 680, height: 300, x, y: 340, z, axis: 1 }))
  }
  ops.push(
    newFeature('pocket', { width: 200, height: 220, depth: 800, x: 2160, y: 280, z: 0 }),
    newFeature('pocket', { width: 140, height: 110, depth: 360, x: 2100, y: 540, z: 620 }),
    newFeature('pocket', { width: 140, height: 110, depth: 360, x: 2100, y: 540, z: -620 }),
    newFeature('pocket', { width: 1500, height: 300, depth: 60, x: -200, y: 800, z: 805 }),
    newFeature('pocket', { width: 1500, height: 300, depth: 60, x: -200, y: 800, z: -805 }),
    newFeature('boxBoss', { width: 110, height: 60, depth: 220, x: 450, y: 820, z: 980 }),
    newFeature('boxBoss', { width: 110, height: 60, depth: 220, x: 450, y: 820, z: -980 }),
  )
  return ops
}

/** A parametric armoured truck: every panel, hole, wheel and antenna is a step. */
export function militaryTruckFeatures(): FeatureOp[] {
  const wheels: [number, number][] = [[190, 120], [190, -120], [-190, 120], [-190, -120]]
  const ops: FeatureOp[] = [
    newFeature('base', { length: 620, width: 240, height: 80, cornerRadius: 20, chamfer: 6 }),
    newFeature('plate', { length: 170, width: 230, height: 55, cornerRadius: 25, x: 215, y: 75, z: 0 }),
    // Sloped hood and raked windshield: the two surfaces that make an armoured
    // truck read as a truck instead of a stack of boxes.
    newFeature('wedge', { length: 170, height: 22, depth: 230, x: 215, y: 108, z: 0, flip: 1 }),
    newFeature('wedge', { length: 70, height: 55, depth: 220, x: 125, y: 170, z: 0, flip: 1 }),
    newFeature('plate', { length: 330, width: 235, height: 150, cornerRadius: 35, x: -40, y: 80, z: 0 }),
    newFeature('plate', { length: 350, width: 225, height: 12, cornerRadius: 25, x: -40, y: 228, z: 0 }),
    newFeature('boxBoss', { width: 30, height: 25, depth: 230, x: 305, y: 35, z: 0 }),
    newFeature('boxBoss', { width: 25, height: 20, depth: 230, x: -306, y: 35, z: 0 }),
    newFeature('boxBoss', { width: 130, height: 18, depth: 40, x: 190, y: 80, z: 120 }),
    newFeature('boxBoss', { width: 130, height: 18, depth: 40, x: 190, y: 80, z: -120 }),
    newFeature('boxBoss', { width: 130, height: 18, depth: 40, x: -190, y: 80, z: 120 }),
    newFeature('boxBoss', { width: 130, height: 18, depth: 40, x: -190, y: 80, z: -120 }),
  ]
  ops[0].label = 'ui.ft_truck_body'
  for (const [x, z] of wheels) {
    ops.push(newFeature('hole', { diameter: 150, depth: 70, x, y: 60, z, axis: 1 }))
  }
  for (const [x, z] of wheels) {
    ops.push(newFeature('boss', { diameter: 140, height: 55, x, y: 60, z: z + 5, axis: 1 }))
  }
  for (const [x, z] of wheels) {
    const rim = newFeature('boss', { diameter: 68, height: 62, x, y: 60, z: z + 6, axis: 1 })
    rim.label = 'ui.ft_truck_wheel'
    ops.push(rim)
  }
  // Grille: five vertical slots in the nose.
  for (let index = -2; index <= 2; index += 1) {
    ops.push(newFeature('pocket', { width: 10, height: 45, depth: 26, x: 303, y: 55, z: index * 34 }))
  }
  ops.push(
    newFeature('pocket', { width: 10, height: 18, depth: 30, x: 298, y: 75, z: 80 }),
    newFeature('pocket', { width: 10, height: 18, depth: 30, x: 298, y: 75, z: -80 }),
    newFeature('pocket', { width: 10, height: 60, depth: 180, x: 120, y: 170, z: 0 }),
    newFeature('pocket', { width: 250, height: 50, depth: 6, x: -40, y: 175, z: 118 }),
    newFeature('pocket', { width: 250, height: 50, depth: 6, x: -40, y: 175, z: -118 }),
    newFeature('pocket', { width: 150, height: 95, depth: 3, x: -60, y: 92, z: 119 }),
    newFeature('pocket', { width: 150, height: 95, depth: 3, x: -60, y: 92, z: -119 }),
    newFeature('boxBoss', { width: 10, height: 12, depth: 30, x: 110, y: 160, z: 135 }),
    newFeature('boxBoss', { width: 10, height: 12, depth: 30, x: 110, y: 160, z: -135 }),
    newFeature('boxBoss', { width: 8, height: 80, depth: 8, x: 60, y: 140, z: 110 }),
    newFeature('plate', { length: 55, width: 55, height: 6, cornerRadius: 8, x: -80, y: 240, z: 0 }),
    newFeature('boss', { diameter: 14, height: 26, x: 320, y: 45, z: 0, axis: 1 }),
  )
  for (const z of [60, -60]) {
    const antenna = newFeature('boss', { diameter: 1.5, height: 90, x: -150, y: 240, z, axis: 0 })
    antenna.label = 'ui.ft_truck_antennas'
    ops.push(antenna)
  }
  return ops
}

/** The flywheel housing as an editable tree. */
export function housingFeatures(): FeatureOp[] {
  return [
    newFeature('base', { length: 210, width: 210, height: 12, cornerRadius: 28, chamfer: 0 }),
    newFeature('plate', { length: 210, width: 210, height: 8, cornerRadius: 28, x: 0, y: 87, z: 0 }),
    newFeature('boss', { diameter: 160, height: 80, x: 0, y: 11, z: 0 }),
    newFeature('ribPattern', { count: 12, width: 6, height: 68, depth: 28, radius: 78, y: 12 }),
    newFeature('hole', { diameter: 65, depth: 999, x: 0, z: 0, axis: 0 }),
    newFeature('hole', { diameter: 120, depth: 58, x: 0, z: 0, axis: 0 }),
    newFeature('holePattern', { count: 12, pcd: 145, diameter: 8.5, depth: 999, startAngle: 15 }),
    newFeature('counterborePattern', { count: 8, pcd: 105, drill: 5.8, diameter: 14, depth: 8, startAngle: 0 }),
  ]
}

/** The support bracket as an editable tree. */
export function bracketFeatures(): FeatureOp[] {
  return [
    newFeature('base', { length: 65, width: 50, height: 6, cornerRadius: 5, chamfer: 0 }),
    newFeature('boxBoss', { width: 12, height: 34, depth: 34, x: -20, y: 6, z: 0 }),
    newFeature('boxBoss', { width: 24, height: 7, depth: 24, x: -8, y: 33, z: 0 }),
    newFeature('pad', { size: 36, thickness: 6, angle: 45, x: 14, y: 25, z: 0 }),
    newFeature('boss', { diameter: 26, height: 14, x: 14, y: 24, z: 0 }),
    newFeature('boss', { diameter: 26, height: 15, x: 12, y: 6, z: 0 }),
    newFeature('hole', { diameter: 20, depth: 40, x: 14, z: 0, axis: 0 }),
    newFeature('hole', { diameter: 20, depth: 30, x: 12, z: 0, axis: 0 }),
    newFeature('hole', { diameter: 4, depth: 10, x: -28, z: 18, axis: 0 }),
    newFeature('hole', { diameter: 4, depth: 10, x: -28, z: -18, axis: 0 }),
    newFeature('hole', { diameter: 4, depth: 10, x: 28, z: 18, axis: 0 }),
    newFeature('hole', { diameter: 4, depth: 10, x: 28, z: -18, axis: 0 }),
  ]
}

/**
 * Clamp-type plate from the drawing: 120 × 80 × 40 base, a raised 100 × 50
 * block, a Ø30 through hole with an oval 60 × 30 × 5 slot, and two 30 × 30
 * blocks with a 30 mm gap on the front ledge.
 */
export function clampPlateFeatures(): FeatureOp[] {
  return [
    newFeature('base', { length: 120, width: 80, height: 20, cornerRadius: 0, chamfer: 0 }),
    newFeature('boxBoss', { width: 100, depth: 50, height: 20, x: 0, y: 20, z: -15 }),
    newFeature('slotPocket', { length: 60, width: 30, depth: 5, x: 0, y: 40, z: -15 }),
    newFeature('hole', { diameter: 30, depth: 999, x: 0, z: -15, axis: 0 }),
    newFeature('boxBoss', { width: 30, depth: 30, height: 25, x: -30, y: 0, z: 25 }),
    newFeature('boxBoss', { width: 30, depth: 30, height: 25, x: 30, y: 0, z: 25 }),
  ]
}

export type FeatureTreePreset = 'clampPlate' | 'enclosure' | 'housing' | 'bracket' | 'car' | 'truckParam'

export const FEATURE_TREE_PRESETS: { kind: FeatureTreePreset; labelKey: string; noteKey: string; build: () => FeatureOp[] }[] = [
  { kind: 'clampPlate', labelKey: 'ui.ft_preset_clamp', noteKey: 'ui.ft_preset_clamp_note', build: clampPlateFeatures },
  { kind: 'housing', labelKey: 'ui.ft_preset_housing', noteKey: 'ui.ft_preset_housing_note', build: housingFeatures },
  { kind: 'bracket', labelKey: 'ui.ft_preset_bracket', noteKey: 'ui.ft_preset_bracket_note', build: bracketFeatures },
  { kind: 'enclosure', labelKey: 'ui.ft_preset_name', noteKey: 'ui.ft_preset_note', build: enclosureFeatures },
  { kind: 'car', labelKey: 'ui.ft_preset_car', noteKey: 'ui.ft_preset_car_note', build: carFeatures },
  { kind: 'truckParam', labelKey: 'ui.ft_preset_truck_param', noteKey: 'ui.ft_preset_truck_param_note', build: militaryTruckFeatures },
]

/** Every gear on the reference sheet as an editable tree. */
export type GearTreeKind = 'spur' | 'helical' | 'internal' | 'bevel' | 'worm' | 'planetary' | 'rack' | 'hypoid'

const GEAR_TREE_TYPES: Record<GearTreeKind, { type: number; teeth: number; module: number; thickness: number; bore: number }> = {
  spur: { type: 0, teeth: 24, module: 2, thickness: 12, bore: 18 },
  helical: { type: 1, teeth: 24, module: 2, thickness: 12, bore: 18 },
  internal: { type: 2, teeth: 40, module: 2, thickness: 12, bore: 0 },
  bevel: { type: 3, teeth: 26, module: 2.5, thickness: 16, bore: 18 },
  worm: { type: 4, teeth: 30, module: 2.5, thickness: 14, bore: 20 },
  planetary: { type: 5, teeth: 48, module: 2, thickness: 12, bore: 10 },
  rack: { type: 6, teeth: 12, module: 2, thickness: 12, bore: 8 },
  hypoid: { type: 7, teeth: 26, module: 2.5, thickness: 16, bore: 18 },
}

export function gearTreeFeatures(kind: GearTreeKind): FeatureOp[] {
  const spec = GEAR_TREE_TYPES[kind]
  return [newFeature('gearBase', { gearType: spec.type, teeth: spec.teeth, module: spec.module, thickness: spec.thickness, bore: spec.bore })]
}

export type PulleyTreeKind = 'timing40' | 'v3' | 'v5'

export function pulleyTreeFeatures(kind: PulleyTreeKind): FeatureOp[] {
  if (kind === 'timing40') {
    return [newFeature('gearBase', { gearType: 8, teeth: 40, module: 7, thickness: 16.9, bore: 8, pitch: 2, width: 7 })]
  }
  if (kind === 'v3') {
    // Stepped cone of drawing 2: hub Ø30 × 12 with M6, shoulder Ø35 × 4, lands
    // Ø45 (14), Ø55 (6) and Ø69 (6) and root sleeves Ø25/Ø37/Ø49 in the three
    // 8 mm valleys, plus the 2 mm rim. Ribbed sleeve bosses keep the valleys
    // connected; the V flanks of the drawing are approximated by the steps.
    return [
      newFeature('cylinderBase', { diameter: 25, height: 68, y: 0 }),
      newFeature('boss', { diameter: 30, height: 12, x: 0, y: 0, z: 0 }),
      newFeature('boss', { diameter: 35, height: 4, x: 0, y: 12, z: 0 }),
      newFeature('boss', { diameter: 45, height: 14, x: 0, y: 16, z: 0 }),
      newFeature('boss', { diameter: 55, height: 6, x: 0, y: 38, z: 0 }),
      newFeature('boss', { diameter: 69, height: 16, x: 0, y: 52, z: 0 }),
      newFeature('boss', { diameter: 37, height: 8, x: 0, y: 44, z: 0 }),
      newFeature('boss', { diameter: 49, height: 8, x: 0, y: 58, z: 0 }),
      newFeature('hole', { diameter: 18, depth: 999, x: 0, z: 0, axis: 0 }),
      newFeature('hole', { diameter: 6, depth: 40, x: 0, y: 6, z: 0, axis: 1 }),
    ]
  }
  return [
    newFeature('cylinderBase', { diameter: 104.8, height: 65, y: 0 }),
    newFeature('groovePattern', {
      count: 4,
      pitch: 19,
      top: 14,
      angle: 34,
      depth: 9,
      outerDiameter: 104.8,
      startY: 8,
    }),
    newFeature('boss', { diameter: 45, height: 20, x: 0, y: 45, z: 0 }),
    newFeature('hole', { diameter: 28, depth: 999, x: 0, z: 0, axis: 0 }),
    newFeature('hole', { diameter: 6, depth: 40, x: 0, y: 55, z: 0, axis: 1 }),
  ]
}

/** The enclosure tree: every operation the drawing needs, in build order. */
export function enclosureFeatures(): FeatureOp[] {
  return [
    newFeature('base', { length: 160, width: 100, height: 50, cornerRadius: 10, chamfer: 3 }),
    newFeature('shell', { wall: 2.5, floor: 3 }),
    newFeature('boss', { diameter: 8.5, height: 20, x: -66, z: -38 }),
    newFeature('boss', { diameter: 8.5, height: 20, x: 66, z: -38 }),
    newFeature('boss', { diameter: 8.5, height: 20, x: -66, z: 38 }),
    newFeature('boss', { diameter: 8.5, height: 20, x: 66, z: 38 }),
    newFeature('boss', { diameter: 6, height: 15, x: -30, z: 0 }),
    newFeature('boss', { diameter: 6, height: 15, x: 30, z: 0 }),
    newFeature('hole', { diameter: 3.4, depth: 8, x: -66, z: -38, y: 19 }),
    newFeature('hole', { diameter: 3.4, depth: 8, x: 66, z: -38, y: 19 }),
    newFeature('hole', { diameter: 3.4, depth: 8, x: -66, z: 38, y: 19 }),
    newFeature('hole', { diameter: 3.4, depth: 8, x: 66, z: 38, y: 19 }),
    newFeature('hole', { diameter: 2.5, depth: 6, x: -30, z: 0, y: 15 }),
    newFeature('hole', { diameter: 2.5, depth: 6, x: 30, z: 0, y: 15 }),
    newFeature('hole', { diameter: 20, depth: 22, x: -58, y: 25, z: 50, axis: 1 }),
    newFeature('hole', { diameter: 16, depth: 22, x: -34, y: 25, z: 50, axis: 1 }),
    newFeature('hole', { diameter: 12, depth: 22, x: -12, y: 25, z: 50, axis: 1 }),
    newFeature('hole', { diameter: 10, depth: 22, x: 8, y: 25, z: 50, axis: 1 }),
    newFeature('ventPattern', { count: 5, width: 3, height: 18, depth: 12, x: 79, y: 16, z: -20, step: 4 }),
  ]
}
