import { BufferGeometry, CylinderGeometry, ExtrudeGeometry, Path, Shape, Vector2 } from 'three'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'

/**
 * A small, real sheet-metal model: a U-channel made from one constant-thickness
 * sheet. The folded view has an inner bend radius; the flat view uses the same
 * K-factor bend allowance that the DXF export writes, so both stay consistent.
 */
export interface SheetMetalParams {
  width: number
  depth: number
  flangeHeight: number
  thickness: number
  bendRadius: number
  holeDiameter: number
  holeCount: number
}

export const SHEET_METAL_DEFAULTS: SheetMetalParams = {
  width: 120,
  depth: 80,
  flangeHeight: 32,
  thickness: 2,
  bendRadius: 2,
  holeDiameter: 6,
  holeCount: 2,
}

/** DIN/ISO-style 90° bend allowance with a neutral K-factor of 0.44. */
export function sheetMetalBendAllowance(radius: number, thickness: number): number {
  return (Math.PI / 2) * (Math.max(0, radius) + 0.44 * Math.max(0.1, thickness))
}

export function sheetMetalFlatSize(params: Partial<SheetMetalParams>) {
  const p = { ...SHEET_METAL_DEFAULTS, ...params }
  const thickness = Math.max(0.2, p.thickness)
  const radius = Math.max(0, p.bendRadius)
  const flange = Math.max(0, p.flangeHeight - thickness - radius)
  const allowance = sheetMetalBendAllowance(radius, thickness)
  return {
    length: Math.max(p.width, 1) + 2 * flange + 2 * allowance,
    depth: Math.max(p.depth, 1),
    thickness,
    flange,
    allowance,
  }
}

export interface SheetMetalHole {
  x: number
  z: number
  radius: number
}

/** Mounting holes in the base, away from the two bends. */
export function sheetMetalHoles(params: Partial<SheetMetalParams>): SheetMetalHole[] {
  const p = { ...SHEET_METAL_DEFAULTS, ...params }
  const radius = Math.max(0.5, p.holeDiameter / 2)
  const count = Math.max(2, Math.min(4, Math.round(p.holeCount / 2) * 2))
  const x = Math.max(1, Math.min(p.width / 4, p.width / 2 - p.thickness - radius - 1))
  const z = Math.max(1, Math.min(p.depth / 4, p.depth / 2 - radius - 1))
  if (count === 2) return [{ x: -x, z: 0, radius }, { x, z: 0, radius }]
  return [
    { x: -x, z: -z, radius }, { x, z: -z, radius },
    { x: -x, z, radius }, { x, z, radius },
  ]
}

const evaluator = new Evaluator()
evaluator.useGroups = false

const asBrush = (geometry: BufferGeometry) => {
  const brush = new Brush(geometry)
  brush.updateMatrixWorld(true)
  return brush
}

function subtractHoles(body: BufferGeometry, holes: SheetMetalHole[], thickness: number): BufferGeometry {
  if (!holes.length) return body
  let brush = asBrush(body)
  for (const hole of holes) {
    const cutter = new CylinderGeometry(hole.radius, hole.radius, thickness + 4, 24)
      .translate(hole.x, thickness / 2, hole.z)
    brush = evaluator.evaluate(brush, asBrush(cutter), SUBTRACTION)
    cutter.dispose()
  }
  const geometry = brush.geometry.clone()
  geometry.deleteAttribute('uv')
  geometry.deleteAttribute('color')
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

/** Folded U-channel with a constant sheet thickness and an inner bend radius. */
function foldedChannel(p: SheetMetalParams): BufferGeometry {
  const width = Math.max(10, p.width)
  const depth = Math.max(10, p.depth)
  const height = Math.max(p.thickness + p.bendRadius + 1, p.flangeHeight)
  const thickness = Math.max(0.2, p.thickness)
  const radius = Math.max(0, Math.min(p.bendRadius, height - thickness - 0.5, width / 2 - thickness - 0.5))
  const half = width / 2
  const inner = Math.max(0.1, half - thickness)
  const shape = new Shape()
  shape.moveTo(-half, 0)
  shape.lineTo(half, 0)
  shape.lineTo(half, height)
  shape.lineTo(inner, height)
  shape.lineTo(inner, thickness + radius)
  shape.quadraticCurveTo(inner, thickness, inner - radius, thickness)
  shape.lineTo(-inner + radius, thickness)
  shape.quadraticCurveTo(-inner, thickness, -inner, thickness + radius)
  shape.lineTo(-inner, height)
  shape.lineTo(-half, height)
  shape.closePath()

  const body = new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 })
  body.translate(0, 0, -depth / 2)
  body.computeVertexNormals()
  return subtractHoles(body, sheetMetalHoles(p), thickness)
}

/** Flat blank, laid on the XZ plane so it can be measured and exported. */
function flatBlank(p: SheetMetalParams): BufferGeometry {
  const size = sheetMetalFlatSize(p)
  const shape = new Shape()
  shape.moveTo(-size.length / 2, -size.depth / 2)
  shape.lineTo(size.length / 2, -size.depth / 2)
  shape.lineTo(size.length / 2, size.depth / 2)
  shape.lineTo(-size.length / 2, size.depth / 2)
  shape.closePath()
  const holes = sheetMetalHoles(p)
  for (const hole of holes) {
    const path = new Path()
    path.absarc(hole.x, hole.z, hole.radius, 0, Math.PI * 2, false)
    shape.holes.push(path)
  }
  const geometry = new ExtrudeGeometry(shape, { depth: size.thickness, bevelEnabled: false, curveSegments: 24 })
  // Shape lives in X/Y and extrudes along Z; turn it so thickness is Y.
  geometry.rotateX(-Math.PI / 2)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

export function buildSheetMetalBracket(params: Partial<SheetMetalParams> = {}, meta: Record<string, string> = {}): BufferGeometry {
  const p = { ...SHEET_METAL_DEFAULTS, ...params }
  return meta.flat === '1' ? flatBlank(p) : foldedChannel(p)
}

export interface SheetMetalFlatData {
  length: number
  depth: number
  thickness: number
  flange: number
  allowance: number
  bendLines: number[]
  holes: SheetMetalHole[]
}

export function sheetMetalFlatData(params: Partial<SheetMetalParams> = {}): SheetMetalFlatData {
  const p = { ...SHEET_METAL_DEFAULTS, ...params }
  const size = sheetMetalFlatSize(p)
  const bendLines = [size.flange + size.allowance, size.length - size.flange - size.allowance]
  return { ...size, bendLines, holes: sheetMetalHoles(p) }
}

/** Minimal ASCII DXF with the flat outline, two bend lines and every hole. */
export function sheetMetalDxf(params: Partial<SheetMetalParams> = {}, partName = 'SymCad sheet metal'): string {
  const data = sheetMetalFlatData(params)
  const line = (code: number, value: string | number) => `${code}\n${value}`
  const rows: string[] = [
    line(0, 'SECTION'), line(2, 'HEADER'),
    line(9, '$ACADVER'), line(1, 'AC1009'),
    line(9, '$INSUNITS'), line(70, 4),
    line(0, 'ENDSEC'),
    line(0, 'SECTION'), line(2, 'ENTITIES'),
    line(0, 'TEXT'), line(8, 'NOTES'), line(10, 0), line(20, data.depth + 8), line(40, 3), line(1, partName.replace(/\n/g, ' ')),
    line(0, 'LWPOLYLINE'), line(8, 'OUTLINE'), line(90, 4), line(70, 1),
    line(10, 0), line(20, 0), line(10, data.length), line(20, 0),
    line(10, data.length), line(20, data.depth), line(10, 0), line(20, data.depth),
  ]
  for (const x of data.bendLines) {
    rows.push(line(0, 'LINE'), line(8, 'BEND'), line(10, x), line(20, 0), line(11, x), line(21, data.depth))
  }
  for (const hole of data.holes) {
    rows.push(line(0, 'CIRCLE'), line(8, 'HOLES'), line(10, hole.x + data.length / 2), line(20, hole.z + data.depth / 2), line(40, hole.radius))
  }
  rows.push(line(0, 'ENDSEC'), line(0, 'EOF'))
  return rows.join('\n')
}

/** Flat outline as X/Z points, useful for viewers and tests. */
export function sheetMetalOutline(params: Partial<SheetMetalParams> = {}): Vector2[] {
  const data = sheetMetalFlatData(params)
  return [
    new Vector2(-data.length / 2, -data.depth / 2),
    new Vector2(data.length / 2, -data.depth / 2),
    new Vector2(data.length / 2, data.depth / 2),
    new Vector2(-data.length / 2, data.depth / 2),
  ]
}
