import {
  BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Path, Shape, ShapeUtils, Vector2,
} from 'three'
import { ADDITION, Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import { mergeTriangles } from './thread'
import { repairForExport } from '../mesh/repair'

/**
 * Parametric printable zener-diode tester enclosure with a separate lid,
 * modelled after the SolidWorks tutorial (musbench "zener-tester" model):
 * a rounded shell with a sculpted double-wing probe lobe around the left end,
 * two curved probe tunnels, a wire hole in the left wall, a power hole in the
 * right wall, lid screw holes in the front/back walls, and a lid with an inner
 * lip, two clip tabs and a button hole. All dimensions are millimetres and the
 * part is built Y-up (X = length, Y = height, Z = depth).
 */
export type PrintedBoxPart = 'body' | 'lid'

export const PRINTED_BOX_DEFAULTS: Record<string, number> = {
  length: 59, width: 44, height: 24, wall: 3.6, floor: 3.2, cornerRadius: 3, edgeRadius: 3,
  boxLobeExtra: 6, boxLobeLength: 29.5, boxLobeBlend: 8,
  boxLobeEdgeHeight: 9, boxLobeCrown: 3.1, boxLobeBlendHeight: 15,
  boxProbeWidth: 2.2, boxProbeHeight: 3.2, boxProbeInset: 4.2, boxProbeZ: 7.5,
  boxProbeLength: 22, boxProbeBend: 5,
  boxWireHole: 7.7, boxWireHeight: 16,
  boxPowerHole: 3.3, boxPowerOffset: 14, boxPowerHeight: 13,
  boxScrewHole: 2.7, boxScrewHeight: 21,
  // The lid stays 8 mm tall overall (4.4 mm clip/lip drop + 3.6 mm plate).
  // That gives the visible top rim a full 3 mm round and still lines the clip
  // holes up with the body screw holes at y = 21 mm.
  lidThickness: 3.6, lipHeight: 2,
  boxLipInset: 3.8, boxLipThickness: 1.6,
  boxClipWidth: 7, boxClipThickness: 3.5, boxClipDrop: 2.4,
  boxClipHole: 2.2, boxButtonHole: 10, boxButtonInset: 10,
}

export interface PrintedBoxSpec {
  length: number
  width: number
  height: number
  wall: number
  floor: number
  corner: number
  /** Fillet radius of the outer bottom rim (body) and top rim (lid). */
  edgeRadius: number
  lobeExtra: number
  lobeLength: number
  lobeBlend: number
  lobeEdgeHeight: number
  lobeCrown: number
  lobeBlendHeight: number
  probeWidth: number
  probeHeight: number
  probeInset: number
  probeZ: number
  probeLength: number
  probeBend: number
  wireHole: number
  wireHeight: number
  powerHole: number
  powerOffset: number
  powerHeight: number
  screwHole: number
  screwHeight: number
  lidThickness: number
  lipHeight: number
  lipInset: number
  lipThickness: number
  clipWidth: number
  clipThickness: number
  clipDrop: number
  clipHole: number
  clipHoleY: number
  buttonHole: number
  buttonInset: number
}

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback

/** Clean, mutually consistent dimensions for the body and the lid. */
export function printedBoxSpec(params: Record<string, number>): PrintedBoxSpec {
  const p = { ...PRINTED_BOX_DEFAULTS, ...params }
  const length = clamp(p.length, 30, 600, 59)
  const width = clamp(p.width, 20, 400, 44)
  const height = clamp(p.height, 10, 300, 24)
  const wall = clamp(p.wall, 0.8, Math.min(length, width) / 4, 2)
  const floor = clamp(p.floor, 0.8, height / 3, 2)
  const corner = clamp(p.cornerRadius, 0.5, Math.min(length, width) / 3, 3)
  const lobeExtra = clamp(p.boxLobeExtra, 0, width * 0.8, 6)
  const lobeLength = clamp(p.boxLobeLength, 4, length - 4, 29.5)
  let lobeBlend = clamp(p.boxLobeBlend, 1, Math.min(lobeLength, width), 8)
  if (lobeExtra > 0.2) lobeBlend = Math.max(lobeBlend, lobeExtra + 0.4)
  const lobeEdgeHeight = clamp(p.boxLobeEdgeHeight, 1, height - 2, 9)
  const lobeBlendHeight = clamp(p.boxLobeBlendHeight, lobeEdgeHeight + 1, height - 0.5, 15)
  const lobeCrown = clamp(p.boxLobeCrown, 0.5, Math.max(0.5, lobeBlendHeight - lobeEdgeHeight - 0.5), 3.1)
  const probeWidth = clamp(p.boxProbeWidth, 0, Math.min(width * 0.4, 12), 0)
  const probeHeight = clamp(p.boxProbeHeight, 0, Math.min(height * 0.5, 20), 0)
  const probeInset = clamp(p.boxProbeInset, probeWidth / 2 + 0.2, width / 2 + lobeExtra - wall - 1, 4)
  const probeZ = clamp(p.boxProbeZ, probeHeight / 2 + 0.5, height - probeHeight / 2 - 1, 8)
  const probeLength = clamp(p.boxProbeLength, 2, length * 0.75, 22)
  const probeBend = clamp(p.boxProbeBend, 1, Math.min(width * 0.4, 20), 5)
  const wireHole = clamp(p.boxWireHole, 0, Math.min(height, width) * 0.6, 7.7)
  const wireHeight = clamp(p.boxWireHeight, wireHole / 2 + 0.5, height - wireHole / 2 - 0.5, 16)
  const powerHole = clamp(p.boxPowerHole, 0, Math.min(height, width) * 0.5, 3.3)
  const powerOffset = clamp(p.boxPowerOffset, powerHole / 2 + 0.5, width + lobeExtra - powerHole / 2 - 0.5, 14)
  const powerHeight = clamp(p.boxPowerHeight, powerHole / 2 + 0.5, height - powerHole / 2 - 0.5, 13)
  const screwHole = clamp(p.boxScrewHole, 0, Math.min(height, width) * 0.3, 2.7)
  const screwHeight = clamp(p.boxScrewHeight, screwHole / 2 + 0.5, height - screwHole / 2 - 0.5, 21)
  const lidThickness = clamp(p.lidThickness, 0.8, 30, 2)
  const lipHeight = clamp(p.lipHeight, 0.5, height - 1, 2)
  const lipInset = clamp(p.boxLipInset, 0.5, Math.min(length, width) * 0.25, 2.2)
  const lipThickness = clamp(
    p.boxLipThickness, 0.5,
    Math.max(0.5, Math.min(width / 2 - lipInset - 0.5, 8)), 1.6,
  )
  const clipWidth = clamp(p.boxClipWidth, 2, Math.min(length * 0.4, 40), 7)
  const clipThickness = clamp(
    p.boxClipThickness, 1,
    Math.max(1, width / 2 - lipInset - lipThickness - 0.5), 3.5,
  )
  const clipDrop = clamp(p.boxClipDrop, 1, height - 2, 4)
  const clipHole = clamp(p.boxClipHole, 0.5, Math.min(clipWidth * 0.8, clipDrop * 1.5), 2.2)
  const clipHoleY = Math.max(clipHole / 2 + 0.3, clipDrop - 1)
  const buttonHole = clamp(p.boxButtonHole, 0, Math.min(length, width) * 0.6, 10)
  const buttonInset = clamp(p.boxButtonInset, buttonHole / 2 + 1, Math.min(length, width) / 2 - 1, 10)
  // Adjustable outside rim radius (default 3 mm, e.g. 1.5 mm for a crisper
  // edge). Keep it inside the corner radius and a safe bound for thin walls.
  const safeEdge = Math.min(corner + 0.05, floor + wall + Math.sqrt(2 * floor * wall))
  const edgeRadius = Math.max(0.2, Math.min(clamp(p.edgeRadius, 0.2, safeEdge, 3), safeEdge))
  return {
    length, width, height, wall, floor, corner, edgeRadius,
    lobeExtra, lobeLength, lobeBlend, lobeEdgeHeight, lobeCrown, lobeBlendHeight,
    probeWidth, probeHeight, probeInset, probeZ, probeLength, probeBend,
    wireHole, wireHeight, powerHole, powerOffset, powerHeight,
    screwHole, screwHeight,
    lidThickness, lipHeight, lipInset, lipThickness,
    clipWidth, clipThickness, clipDrop, clipHole, clipHoleY,
    buttonHole, buttonInset,
  }
}

/** Lid placement and screw positions in millimetres. */
export function printedBoxMounts(params: Record<string, number>) {
  const spec = printedBoxSpec(params)
  const plateBottom = spec.clipDrop + spec.lipHeight
  // Leave a hairline 0.15 mm assembly gap. Overlapping the two rounded rims
  // produced grazing-angle specks along the seam; a tiny gap keeps both rims
  // clean while staying visually flush.
  const lidOffsetY = spec.height - plateBottom + 0.15
  return {
    spec,
    lidOffsetY,
    lidTop: lidOffsetY + plateBottom + spec.lidThickness,
    screwX: screwAxisX(spec),
    screwY: lidOffsetY + spec.clipHoleY,
    screwHoleZ: spec.width / 2,
  }
}

const evaluator = new Evaluator()
evaluator.useGroups = false

function brush(geometry: BufferGeometry): Brush {
  if (!geometry.getAttribute('uv')) {
    const count = geometry.getAttribute('position').count
    geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array(count * 2), 2))
  }
  const result = new Brush(geometry)
  result.updateMatrixWorld(true)
  return result
}

function finish(geometry: BufferGeometry): BufferGeometry {
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

function subtract(base: BufferGeometry, cutters: BufferGeometry[]): BufferGeometry {
  if (!cutters.length) return base
  const merged = mergeTriangles(cutters)
  for (const cutter of cutters) cutter.dispose()
  const result = evaluator.evaluate(brush(base), brush(merged), SUBTRACTION).geometry
  merged.dispose()
  return finish(result)
}

function unite(base: BufferGeometry, additions: BufferGeometry[]): BufferGeometry {
  let result = base
  // Add one closed solid at a time. Merging overlapping additions into one
  // brush first (ring + clip tabs) makes that brush self-intersecting and
  // leaves a non-manifold seam in the resulting STL.
  for (const addition of additions) {
    result = evaluator.evaluate(brush(result), brush(addition), ADDITION).geometry
    addition.dispose()
  }
  return additions.length ? finish(result) : base
}

type Point2 = [number, number]

function signedArea(points: Point2[]): number {
  let area = 0
  for (let index = 0; index < points.length; index += 1) {
    const [x0, y0] = points[index]
    const [x1, y1] = points[(index + 1) % points.length]
    area += x0 * y1 - x1 * y0
  }
  return area / 2
}

function ensureCCW(points: Point2[]): Point2[] {
  return signedArea(points) < 0 ? [...points].reverse() : points
}

function ensureCW(points: Point2[]): Point2[] {
  return signedArea(points) > 0 ? [...points].reverse() : points
}

function arcPoints(cx: number, cy: number, radius: number, from: number, to: number, steps: number): Point2[] {
  const points: Point2[] = []
  for (let step = 0; step <= steps; step += 1) {
    const angle = from + ((to - from) * step) / steps
    points.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius])
  }
  return points
}

/** Rounded rectangle outline in (x, z), counter-clockwise. */
function roundedRectPoints(cx: number, cz: number, width: number, depth: number, radius: number, segments = 16): Point2[] {
  const hw = Math.max(0.2, width / 2)
  const hd = Math.max(0.2, depth / 2)
  const r = Math.max(0.05, Math.min(radius, hw - 0.05, hd - 0.05))
  const points: Point2[] = []
  const corners: Array<[number, number, number]> = [
    [cx + hw - r, cz - hd + r, -Math.PI / 2],
    [cx + hw - r, cz + hd - r, 0],
    [cx - hw + r, cz + hd - r, Math.PI / 2],
    [cx - hw + r, cz - hd + r, Math.PI],
  ]
  for (const [ox, oz, start] of corners) {
    points.push(...arcPoints(ox, oz, r, start, start + Math.PI / 2, segments))
  }
  return ensureCCW(points)
}

function shapeOf(points: Point2[]): Shape {
  return new Shape(points.map(([x, y]) => new Vector2(x, y)))
}

/** Offset a counter-clockwise plan outline inwards by `distance` (mitered). */
function cleanOutline(points: Point2[]): Point2[] {
  const clean: Point2[] = []
  for (const point of points) {
    const last = clean[clean.length - 1]
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > 1e-7) clean.push(point)
  }
  while (clean.length > 1) {
    const first = clean[0]
    const last = clean[clean.length - 1]
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) > 1e-7) break
    clean.pop()
  }
  return clean
}

function offsetPlanPoints(points: Point2[], distance: number): Point2[] {
  const source = cleanOutline(points)
  if (distance <= 1e-4) return source.map(([x, z]) => [x, z] as Point2)
  const count = source.length
  const normals: Point2[] = []
  for (let index = 0; index < count; index += 1) {
    const [x0, z0] = source[index]
    const [x1, z1] = source[(index + 1) % count]
    let ex = x1 - x0
    let ez = z1 - z0
    const length = Math.hypot(ex, ez)
    if (length < 1e-9) {
      ex = 0
      ez = 1
    } else {
      ex /= length
      ez /= length
    }
    // Inward (left) normal of a counter-clockwise outline.
    normals.push([-ez, ex])
  }
  const offset: Point2[] = []
  for (let index = 0; index < count; index += 1) {
    const incoming = normals[(index - 1 + count) % count]
    const outgoing = normals[index]
    const denominator = 1 + incoming[0] * outgoing[0] + incoming[1] * outgoing[1]
    if (denominator < 0.05) {
      offset.push([source[index][0] + outgoing[0] * distance, source[index][1] + outgoing[1] * distance])
      continue
    }
    const miter = Math.min(distance / denominator, distance * 3)
    offset.push([
      source[index][0] + (incoming[0] + outgoing[0]) * miter,
      source[index][1] + (incoming[1] + outgoing[1]) * miter,
    ])
  }
  return offset
}

/**
 * Extrude a plan outline (x, z) from y0 to y1 with a rounded outer rim at the
 * bottom and/or the top. Each height level uses the plan offset inwards by the
 * fillet inset, so the wall stays at its nominal size and the edge is a true
 * quarter round.
 */
function roundedPrism(
  points: Point2[], y0: number, y1: number, radius: number,
  roundBottom: boolean, roundTop: boolean,
  bottomRadius = radius, topRadius = radius,
): BufferGeometry {
  const plan = ensureCCW(points)
  const count = plan.length
  const height = Math.max(0.2, y1 - y0)
  const rBottom = roundBottom ? Math.max(0, Math.min(bottomRadius, height * 0.9)) : 0
  const rTop = roundTop ? Math.max(0, Math.min(topRadius, height * 0.9)) : 0
  const insetAt = (y: number): number => {
    const measure = (distance: number, r: number) => {
      if (!(r > 0.01)) return 0
      if (distance >= r) return 0
      const u = Math.max(0, distance)
      return r - Math.sqrt(Math.max(0, r * r - (r - u) * (r - u)))
    }
    let inset = 0
    inset = Math.max(inset, measure(y - y0, rBottom))
    inset = Math.max(inset, measure(y1 - y, rTop))
    return inset
  }
  const levels = new Set<number>([y0, y1])
  const steps = 16
  if (rBottom > 0.01) {
    for (let step = 0; step <= steps; step += 1) levels.add(Math.min(y1, y0 + (step / steps) * rBottom))
  }
  if (rTop > 0.01) {
    for (let step = 0; step <= steps; step += 1) levels.add(Math.max(y0, y1 - (step / steps) * rTop))
  }
  const sorted = [...levels].map((value) => Math.round(value * 1e6) / 1e6).sort((a, b) => a - b)
  const positions: number[] = []
  const rings: Point2[][] = []
  for (const y of sorted) {
    const ring = offsetPlanPoints(plan, insetAt(y))
    rings.push(ring)
    for (const [x, z] of ring) positions.push(x, y, z)
  }
  const samePoint = (a: Point2, b: Point2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-7
  const indices: number[] = []
  for (let level = 0; level < sorted.length - 1; level += 1) {
    const lower = rings[level]
    const upper = rings[level + 1]
    for (let index = 0; index < count; index += 1) {
      const next = (index + 1) % count
      const a = level * count + index
      const b = level * count + next
      const c = (level + 1) * count + next
      const d = (level + 1) * count + index
      // Where the fillet has fully collapsed a corner arc, adjacent points
      // in one ring coincide; skip only the zero-area triangle that uses that
      // collapsed edge, keep the other half of the quad.
      if (!samePoint(lower[index], lower[next])) indices.push(a, c, b)
      if (!samePoint(upper[index], upper[next])) indices.push(a, d, c)
    }
  }
  const capIndices = (ring: Point2[], base: number, top: boolean) => {
    // Collapse coincident points (a corner arc whose radius equals the inset
    // shrinks to its centre) before earcut; duplicate points make the
    // triangulator fail and fall back to a fan that folds across the outline.
    const unique: number[] = []
    for (let index = 0; index < ring.length; index += 1) {
      if (!unique.length || !samePoint(ring[index], ring[unique[unique.length - 1]])) unique.push(index)
    }
    while (unique.length > 1 && samePoint(ring[unique[0]], ring[unique[unique.length - 1]])) unique.pop()
    const outline = unique.map((index) => new Vector2(ring[index][0], ring[index][1]))
    let faces: number[][] = []
    try {
      faces = ShapeUtils.triangulateShape(outline, []) as number[][]
    } catch {
      faces = []
    }
    if (!faces.length) {
      for (let index = 1; index < unique.length - 1; index += 1) {
        const a = base + unique[0]
        const b = base + unique[index]
        const c = base + unique[index + 1]
        if (top) indices.push(a, c, b)
        else indices.push(a, b, c)
      }
      return
    }
    const area = (face: number[]) => {
      const a = outline[face[0]]
      const b = outline[face[1]]
      const c = outline[face[2]]
      return a && b && c ? (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) : 0
    }
    for (const face of faces) {
      const down = area(face) > 0
      const [a, b, c] = face
      if (top === down) indices.push(base + unique[a], base + unique[c], base + unique[b])
      else indices.push(base + unique[a], base + unique[b], base + unique[c])
    }
  }
  capIndices(rings[0], 0, false)
  capIndices(rings[rings.length - 1], (sorted.length - 1) * count, true)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  return finish(geometry)
}

/** Extrude a plan outline (x, z) upward from y0 to y1. */
function planPrism(points: Point2[], y0: number, y1: number, hole?: Point2[]): BufferGeometry {
  const outer = ensureCCW(points).map(([x, z]) => [x, -z] as Point2)
  const shape = shapeOf(outer)
  if (hole) {
    const inner = ensureCW(hole).map(([x, z]) => [x, -z] as Point2)
    shape.holes.push(new Path(inner.map(([x, y]) => new Vector2(x, y))))
  }
  const geometry = new ExtrudeGeometry(shape, {
    depth: Math.max(0.1, y1 - y0),
    bevelEnabled: false,
    curveSegments: 1,
  })
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0, y0, 0)
  return finish(geometry)
}

/** Extrude a silhouette drawn in (x, y) along Z from z0 to z1. */
function extrudeZ(profile: Point2[], z0: number, z1: number): BufferGeometry {
  const geometry = new ExtrudeGeometry(shapeOf(ensureCCW(profile)), {
    depth: Math.max(0.1, z1 - z0),
    bevelEnabled: false,
    curveSegments: 1,
  })
  geometry.translate(0, 0, z0)
  return finish(geometry)
}

function cylinderX(radius: number, x0: number, x1: number, y: number, z: number, segments = 24): BufferGeometry {
  const geometry = new CylinderGeometry(radius, radius, Math.max(0.2, x1 - x0), segments)
  geometry.rotateZ(Math.PI / 2)
  geometry.translate((x0 + x1) / 2, y, z)
  return finish(geometry)
}

function cylinderZ(radius: number, z0: number, z1: number, x: number, y: number, segments = 24): BufferGeometry {
  const geometry = new CylinderGeometry(radius, radius, Math.max(0.2, z1 - z0), segments)
  geometry.rotateX(Math.PI / 2)
  geometry.translate(x, y, (z0 + z1) / 2)
  return finish(geometry)
}

function cylinderY(radius: number, y0: number, y1: number, x: number, z: number, segments = 28): BufferGeometry {
  const geometry = new CylinderGeometry(radius, radius, Math.max(0.2, y1 - y0), segments)
  geometry.translate(x, (y0 + y1) / 2, z)
  return finish(geometry)
}

/** Plan outline of the body: rounded box with the double-wing probe lobe on the left. */
function bodyPlan(spec: PrintedBoxSpec): Point2[] {
  const hx = spec.length / 2
  const hz = spec.width / 2
  const extra = spec.lobeExtra
  // Keep a 0.1 mm residual arc when the rim fillet (equal to the corner
  // radius) offsets the outline inwards: a fully collapsed arc creates
  // dozens of coincident vertices that make the boolean kernel emit slivers.
  const planCorner = spec.corner + 0.1
  if (extra <= 0.2) return roundedRectPoints(0, 0, spec.length, spec.width, planCorner)
  const hzd = hz + extra
  const r = Math.min(planCorner, hx - 0.2, hzd - 0.2)
  const xLeft = -hx
  const xRight = hx
  const lobeEndX = -hx + spec.lobeLength
  // Shoulder from the wide lobe edge (z = ±hzd) to the main wall (z = ±hz):
  // two exact 3 mm quarter-rounds joined by tangent straights, so the marked
  // side edges are rounded with the same radius as the rim and have no sharp
  // vertical ridge or sliver where they meet the top/bottom fillets.
  const blendRun = Math.max(1, Math.min(spec.lobeBlend, lobeEndX - (xLeft + r) - 1))
  const shoulderRadius = Math.max(0.2, Math.min(spec.edgeRadius, extra / 2, blendRun / 2))
  const transitionStart = lobeEndX - blendRun
  const arc1CenterX = transitionStart + (blendRun - 2 * shoulderRadius)
  const verticalMiddle = Math.max(0, extra - 2 * shoulderRadius)
  const shoulderPoints = (): Point2[] => {
    const out: Point2[] = []
    // Start with the horizontal tangent straight from the transition start.
    out.push([transitionStart, -hzd])
    if (arc1CenterX > transitionStart + 1e-6) out.push([arc1CenterX, -hzd])
    // First quarter-round: vertical tangent at the lobe edge turns towards +z.
    out.push(...arcPoints(arc1CenterX, -hzd + shoulderRadius, shoulderRadius, -Math.PI / 2, 0, 12).slice(1))
    // Optional straight vertical segment (only when the lobe sticks out more
    // than twice the shoulder radius).
    if (verticalMiddle > 1e-6) {
      const topZ = -hzd + shoulderRadius + verticalMiddle
      out.push([arc1CenterX + shoulderRadius, topZ])
    }
    // Second quarter-round: turns back to horizontal and lands on the wall.
    const arc2CenterZ = -hz - shoulderRadius
    out.push(...arcPoints(lobeEndX, arc2CenterZ, shoulderRadius, Math.PI, Math.PI / 2, 12).slice(1))
    return out
  }
  const frontShoulder = shoulderPoints()
  const points: Point2[] = []
  // Front edge from the left corner along the lobe to the rounded shoulder.
  points.push([xLeft + r, -hzd])
  points.push(...frontShoulder)
  // Main front wall and right corners.
  points.push([xRight - r, -hz])
  points.push(...arcPoints(xRight - r, -hz + r, r, -Math.PI / 2, 0, 16))
  points.push(...arcPoints(xRight - r, hz - r, r, 0, Math.PI / 2, 16))
  // Back shoulder, mirrored, running from the main wall back to the lobe.
  for (let index = frontShoulder.length - 1; index >= 0; index -= 1) {
    const [x, z] = frontShoulder[index]
    points.push([x, -z])
  }
  points.push([xLeft + r, hzd])
  points.push(...arcPoints(xLeft + r, hzd - r, r, Math.PI / 2, Math.PI, 16))
  points.push(...arcPoints(xLeft + r, -hzd + r, r, Math.PI, Math.PI * 1.5, 16))
  return ensureCCW(cleanOutline(points))
}

/** X position of the front/back lid screws and clip tabs (mm). */
function screwAxisX(spec: PrintedBoxSpec): number {
  return Math.max(0, Math.min(4, spec.length / 2 - 8))
}

/** Extrude a profile drawn in (z, y) along X from x0 to x1. */
function prismX(profile: Point2[], x0: number, x1: number): BufferGeometry {
  const points = ensureCCW(profile)
  const geometry = new ExtrudeGeometry(shapeOf(points), {
    depth: Math.max(0.1, x1 - x0),
    bevelEnabled: false,
    curveSegments: 1,
  })
  geometry.rotateY(-Math.PI / 2)
  geometry.translate(x1, 0, 0)
  return finish(geometry)
}

/** Ogee profile of the lobe from the outer edge (z = -hzd) to the wall (z = -hz). */
function ogeeProfile(spec: PrintedBoxSpec): Point2[] {
  const hz = spec.width / 2
  const hzd = hz + spec.lobeExtra
  const extra = spec.lobeExtra
  const shoulder = extra * 0.6
  const cove = extra - shoulder
  const top = spec.lobeEdgeHeight + spec.lobeCrown
  const points: Point2[] = []
  for (let step = 0; step <= 16; step += 1) {
    const angle = (step / 16) * (Math.PI / 2)
    points.push([
      -hzd + shoulder * (1 - Math.cos(angle)),
      spec.lobeEdgeHeight + spec.lobeCrown * Math.sin(angle),
    ])
  }
  for (let step = 1; step <= 16; step += 1) {
    const angle = (step / 16) * (Math.PI / 2)
    points.push([
      -hzd + shoulder + cove * Math.sin(angle),
      top + (spec.lobeBlendHeight - top) * (1 - Math.cos(angle)),
    ])
  }
  return points
}

/**
 * Closed profile for the air cut above one wing. The ogee is tangent to the
 * outer wall, so the cutter outline is extended outward past the wall instead
 * of folding its closing edge back along that tangent (which used to produce
 * zero-angle vertices, long sliver triangles and crack-like seams).
 */
function wingAirProfile(ogee: Point2[], hz: number, hzd: number, top: number): Point2[] {
  const ext = 0.6
  return [...ogee, [-hz, top], [-hzd - ext, top], [-hzd - ext, ogee[0][1]]]
}

/** Closed loft of the obround probe tunnel: straight lead-in plus the bend into the cavity. */
function probeTunnel(spec: PrintedBoxSpec, side: -1 | 1): BufferGeometry {
  const hx = spec.length / 2
  const hzd = spec.width / 2 + spec.lobeExtra
  const z0 = side * (hzd - spec.probeInset)
  const straightEndX = -hx + spec.probeLength
  const radius = spec.probeBend
  const arcCenterZ = z0 - side * radius
  const xStart = -hx - 1
  const halfW = spec.probeWidth / 2
  const halfH = spec.probeHeight / 2

  // Obround cross-section in local (u, v), counter-clockwise, with no
  // duplicated closing point (a duplicate made degenerate quads and flipped
  // the cutter winding, so the boolean left the probe holes capped).
  const section: Point2[] = []
  if (halfW >= halfH) {
    const r = halfH
    const s = halfW - r
    section.push([-s, -r])
    section.push(...arcPoints(s, 0, r, -Math.PI / 2, Math.PI / 2, 10))
    section.push([-s, r])
    section.push(...arcPoints(-s, 0, r, Math.PI / 2, Math.PI * 1.5, 10).slice(1, -1))
  } else {
    const r = halfW
    const s = halfH - r
    section.push([r, -s])
    section.push(...arcPoints(0, s, r, 0, Math.PI, 10))
    section.push([-r, -s])
    section.push(...arcPoints(0, -s, r, Math.PI, Math.PI * 2, 10).slice(1, -1))
  }

  interface Frame { x: number; z: number; ux: number; uz: number }
  const frames: Frame[] = []
  frames.push({ x: xStart, z: z0, ux: 0, uz: side })
  frames.push({ x: straightEndX, z: z0, ux: 0, uz: side })
  const arcSteps = 16
  for (let step = 1; step <= arcSteps; step += 1) {
    const angle = (step / arcSteps) * (Math.PI / 2)
    frames.push({
      x: straightEndX + radius * Math.sin(angle),
      z: arcCenterZ + side * radius * Math.cos(angle),
      ux: Math.sin(angle),
      uz: side * Math.cos(angle),
    })
  }

  const positions: number[] = []
  const vertex = (frame: Frame, [u, v]: Point2): [number, number, number] => [
    frame.x + frame.ux * u,
    spec.probeZ + v,
    frame.z + frame.uz * u,
  ]
  const pushTriangle = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
    positions.push(...a, ...b, ...c)
  }
  for (let i = 0; i < frames.length - 1; i += 1) {
    for (let j = 0; j < section.length; j += 1) {
      const next = (j + 1) % section.length
      const a = vertex(frames[i], section[j])
      const b = vertex(frames[i + 1], section[j])
      const c = vertex(frames[i + 1], section[next])
      const d = vertex(frames[i], section[next])
      pushTriangle(a, b, c)
      pushTriangle(a, c, d)
    }
  }
  const startCenter: [number, number, number] = [frames[0].x, spec.probeZ, frames[0].z]
  const endFrame = frames[frames.length - 1]
  const endCenter: [number, number, number] = [endFrame.x, spec.probeZ, endFrame.z]
  for (let j = 0; j < section.length; j += 1) {
    const next = (j + 1) % section.length
    pushTriangle(startCenter, vertex(frames[0], section[j]), vertex(frames[0], section[next]))
    pushTriangle(endCenter, vertex(endFrame, section[next]), vertex(endFrame, section[j]))
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  // Make sure the closed mesh faces outward for CSG.
  const pos = geometry.getAttribute('position')
  let volume = 0
  for (let i = 0; i < pos.count; i += 3) {
    const ax = pos.getX(i), ay = pos.getY(i), az = pos.getZ(i)
    const bx = pos.getX(i + 1), by = pos.getY(i + 1), bz = pos.getZ(i + 1)
    const cx = pos.getX(i + 2), cy = pos.getY(i + 2), cz = pos.getZ(i + 2)
    volume += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)
  }
  if (volume < 0) {
    for (let i = 0; i < pos.count; i += 3) {
      const bx = pos.getX(i + 1), by = pos.getY(i + 1), bz = pos.getZ(i + 1)
      const cx = pos.getX(i + 2), cy = pos.getY(i + 2), cz = pos.getZ(i + 2)
      pos.setXYZ(i + 1, cx, cy, cz)
      pos.setXYZ(i + 2, bx, by, bz)
    }
    pos.needsUpdate = true
  }
  return finish(geometry)
}

function buildBody(spec: PrintedBoxSpec): BufferGeometry {
  const hx = spec.length / 2
  const hz = spec.width / 2
  const hzd = hz + spec.lobeExtra
  const innerPlan = roundedRectPoints(
    0, 0,
    Math.max(1, spec.length - 2 * spec.wall),
    Math.max(1, spec.width - 2 * spec.wall),
    Math.max(0.2, spec.corner - spec.wall),
  )
  // A complete rounded main box (same outline and 3 mm rim as the lid seat)
  // fused with the lower probe wings. The wide prism is clipped to the lobe
  // length, so its right side does not duplicate the main box walls.
  const mainBox = roundedPrism(
    roundedRectPoints(0, 0, spec.length, spec.width, spec.corner + 0.1),
    0, spec.height, spec.edgeRadius, true, true,
  )
  let outer = mainBox
  const cavityCutters: BufferGeometry[] = [planPrism(innerPlan, spec.floor, spec.height + 2)]
  if (spec.lobeExtra > 0.2) {
    const lobeTop = Math.min(
      spec.height - 0.5,
      Math.max(spec.lobeBlendHeight + 0.5, spec.lobeEdgeHeight + spec.lobeCrown + 1),
    )
    let wing = roundedPrism(bodyPlan(spec), 0, lobeTop, spec.edgeRadius, true, false)
    const ogee = ogeeProfile(spec)
    const top = Math.max(lobeTop + 1, spec.height + 2)
    const airFront = wingAirProfile(ogee, hz, hzd, top)
    const airBack = airFront.map(([z, y]) => [-z, y] as Point2)
    const x0 = -hx - 1
    const x1 = -hx + spec.lobeLength + 1
    wing = subtract(wing, [prismX(airFront, x0, x1), prismX(airBack, x0, x1)])
    const lobeEndX = -hx + spec.lobeLength
    const span = Math.max(spec.length, spec.width, spec.height) + 40
    const clip = new BoxGeometry(hx + span - lobeEndX, spec.height + 40, hzd * 2 + span * 2)
      .translate((lobeEndX + hx + span) / 2, spec.height / 2, 0)
    wing = subtract(wing, [clip])
    outer = unite(mainBox, [wing])
  }
  let body = subtract(outer, cavityCutters)

  const cutters: BufferGeometry[] = []
  if (spec.probeWidth > 0.4 && spec.probeHeight > 0.4) {
    // Subtract the two probe tunnels one at a time: a merged brush holding two
    // disjoint cutter shells was silently ignored by the boolean kernel, which
    // left the two probe holes in the widened wings completely closed.
    for (const side of [-1, 1] as const) {
      const tunnel = probeTunnel(spec, side)
      body = subtract(body, [tunnel])
      tunnel.dispose()
    }
  }
  if (spec.wireHole > 0.6) {
    cutters.push(cylinderX(spec.wireHole / 2, -hx - 1, -hx + spec.wall + 1, spec.wireHeight, 0, 64))
  }
  if (spec.powerHole > 0.6) {
    const z = -hzd + spec.powerOffset
    cutters.push(cylinderX(spec.powerHole / 2, hx - spec.wall - 1, hx + 1, spec.powerHeight, z, 48))
  }
  if (spec.screwHole > 0.6) {
    cutters.push(cylinderZ(spec.screwHole / 2, -hz - 1, hz + 1, screwAxisX(spec), spec.screwHeight, 40))
  }
  return subtract(body, cutters)
}

function buildLid(spec: PrintedBoxSpec): BufferGeometry {
  const hx = spec.length / 2
  const hz = spec.width / 2
  const plateBottom = spec.clipDrop + spec.lipHeight
  const plateTop = plateBottom + spec.lidThickness
  // Ring and clip tabs sit against the plate bottom. Extend them a little into
  // the plate so the boolean union overlaps real volume instead of relying on
  // coplanar contact, which leaves coincident face pairs in an STL.
  const overlap = Math.min(0.6, Math.max(0.2, spec.lidThickness * 0.25))
  // The plate's top rim gets the full 3 mm round; the bottom rim uses the
  // remaining plate thickness so the two arcs never eat into each other.
  const lidTopRadius = Math.min(spec.edgeRadius, spec.lidThickness * 0.9)
  const lidBottomRadius = Math.max(0, Math.min(spec.edgeRadius, spec.lidThickness - lidTopRadius))
  const plate = roundedPrism(
    roundedRectPoints(0, 0, spec.length, spec.width, spec.corner + 0.1),
    plateBottom, plateTop, spec.edgeRadius, true, true, lidBottomRadius, lidTopRadius,
  )

  const lipOuter = roundedRectPoints(
    0, 0,
    Math.max(1, spec.length - 2 * spec.lipInset),
    Math.max(1, spec.width - 2 * spec.lipInset),
    Math.max(0.2, spec.corner - spec.lipInset),
    8,
  )
  const lipInner = roundedRectPoints(
    0, 0,
    Math.max(0.5, spec.length - 2 * spec.lipInset - 2 * spec.lipThickness),
    Math.max(0.5, spec.width - 2 * spec.lipInset - 2 * spec.lipThickness),
    Math.max(0.1, spec.corner - spec.lipInset - spec.lipThickness),
    8,
  )
  const ring = planPrism(lipOuter, spec.clipDrop, plateBottom + overlap, lipInner)

  const halfBase = spec.clipWidth / 2
  const halfTop = halfBase + Math.min(2.2, spec.clipWidth * 0.3)
  const bottomR = Math.min(halfBase * 0.45, spec.clipDrop * 0.35)
  const shoulderY = spec.clipDrop * 0.55
  const tabX = screwAxisX(spec)
  const tabProfile: Point2[] = [
    [-halfBase + bottomR, 0],
    [halfBase - bottomR, 0],
    ...arcPoints(halfBase - bottomR, bottomR, bottomR, -Math.PI / 2, 0, 8),
    [halfBase, shoulderY],
    [halfTop, plateBottom + overlap],
    [-halfTop, plateBottom + overlap],
    [-halfBase, shoulderY],
    ...arcPoints(-halfBase + bottomR, bottomR, bottomR, Math.PI, Math.PI * 1.5, 8),
  ].map(([x, y]) => [x + tabX, y] as Point2)
  const lipFaceZ = hz - spec.lipInset - spec.lipThickness
  const tabFront = extrudeZ(tabProfile, -lipFaceZ, -lipFaceZ + spec.clipThickness)
  const tabBack = extrudeZ(tabProfile, lipFaceZ - spec.clipThickness, lipFaceZ)
  const lid = unite(plate, [tabFront, tabBack, ring])

  const cutters: BufferGeometry[] = []
  if (spec.clipHole > 0.3) {
    cutters.push(cylinderZ(spec.clipHole / 2, -hz - 2, hz + 2, tabX, spec.clipHoleY, 32))
  }
  if (spec.buttonHole > 0.6) {
    cutters.push(cylinderY(
      spec.buttonHole / 2, plateBottom - 1, plateTop + 1,
      hx - spec.buttonInset, hz - spec.buttonInset, 64,
    ))
  }
  return subtract(lid, cutters)
}

/** Build the body or the lid of the printable enclosure, in millimetres. */
export function buildPrintedBox(params: Record<string, number>, part: PrintedBoxPart = 'body'): BufferGeometry {
  const spec = printedBoxSpec(params)
  // Always build the smooth parametric solid with true 3 mm outer edge
  // rounds and vertical corners. The baked original mesh had sharp horizontal
  // rims and a coarse probe lobe, which looked chipped in STL viewers.
  // CSG leaves T-junctions along every cut. Weld and close them before the
  // geometry reaches the viewport or the STL exporter, so both show the same
  // clean, watertight surface without shading cracks.
  let geometry = repairForExport(part === 'lid' ? buildLid(spec) : buildBody(spec))
  // A second pass closes the last few T-junction cracks left by nested unions.
  geometry = repairForExport(geometry, undefined, true)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}
