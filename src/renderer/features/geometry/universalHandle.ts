import {
  BoxGeometry, BufferGeometry, CapsuleGeometry, CylinderGeometry, Float32BufferAttribute,
  LatheGeometry, Vector2,
} from 'three'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import { externalThreadRidge, mergeTriangles, threadDepthFor } from './thread'

/**
 * Printable universal tool handle, modeled after the SolidWorks tutorial
 * "Универсальная ручка" (Mbs Electronics): a body of revolution with a wide
 * round rear flange, a fluted grip, a smooth shoulder, an external thread
 * for a drill chuck, a hex collar and a front boss with a recess and a
 * through bore for the metal mandrel.
 */
export const UNIVERSAL_HANDLE_DEFAULTS: Record<string, number> = {
  gripLength: 90,
  gripDiameter: 36,
  flangeDiameter: 48,
  flangeThickness: 4,
  flutes: 6,
  fluteDepth: 3.2,
  transitionLength: 10,
  threadDiameter: 20,
  threadLength: 14,
  pitch: 2,
  acrossFlats: 28,
  collarLength: 10,
  frontDiameter: 28,
  frontLength: 4,
  recessDiameter: 13,
  recessDepth: 4,
  bore: 8,
}

export interface UniversalHandleSpec {
  gripLength: number
  gripDiameter: number
  gripRadius: number
  flangeDiameter: number
  flangeRadius: number
  flangeThickness: number
  flutes: number
  fluteDepth: number
  transitionLength: number
  threadDiameter: number
  threadRadius: number
  threadLength: number
  pitch: number
  acrossFlats: number
  collarLength: number
  frontDiameter: number
  frontRadius: number
  frontLength: number
  recessDiameter: number
  recessDepth: number
  bore: number
  boreRadius: number
  coreRadius: number
  hexRadius: number
  totalLength: number
  flangeEnd: number
  gripEnd: number
  transitionEnd: number
  threadEnd: number
  collarEnd: number
  frontEnd: number
}

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback

/** Clean, mutually consistent dimensions for the handle. */
export function universalHandleSpec(params: Record<string, number>): UniversalHandleSpec {
  const p = { ...UNIVERSAL_HANDLE_DEFAULTS, ...params }
  const gripDiameter = clamp(p.gripDiameter, 16, 160, 36)
  const gripRadius = gripDiameter / 2
  const flangeDiameter = Math.max(gripDiameter + 2, clamp(p.flangeDiameter, 20, 260, 48))
  const flangeThickness = clamp(p.flangeThickness, 1.5, 25, 4)
  const gripLength = clamp(p.gripLength, 20, 500, 90)
  const transitionLength = clamp(p.transitionLength, 1, 80, 10)
  const pitch = clamp(p.pitch, 0.4, 8, 2)
  const threadDiameter = clamp(p.threadDiameter, 6, Math.max(6, Math.min(100, gripDiameter - 2)), 20)
  const threadRadius = threadDiameter / 2
  const threadLength = clamp(p.threadLength, 4, 160, 14)
  const acrossFlats = Math.max(threadDiameter + 1.5, clamp(p.acrossFlats, 8, 180, 28))
  const collarLength = clamp(p.collarLength, 2, 80, 10)
  const frontDiameter = clamp(p.frontDiameter, 4, acrossFlats * 1.5, 28)
  const frontRadius = frontDiameter / 2
  const frontLength = clamp(p.frontLength, 1, 40, 4)
  const flutes = Math.round(clamp(p.flutes, 0, 16, 6))
  const fluteDepth = clamp(p.fluteDepth, 0, gripRadius * 0.45, 3.2)
  const depth = threadDepthFor(pitch, threadDiameter)
  const maxBore = Math.max(2, threadDiameter - 2 * depth - 1.4)
  const bore = clamp(p.bore, 1.2, maxBore, Math.min(8, maxBore))
  const recessDiameter = clamp(p.recessDiameter, 0, Math.max(0, frontDiameter - 2), 13)
  const recessDepth = clamp(p.recessDepth, 0, Math.max(0, frontLength + collarLength * 0.6 + 2), 4)
  const coreRadius = Math.max(0.8, threadRadius - depth)
  const hexRadius = acrossFlats / Math.sqrt(3)
  const flangeEnd = flangeThickness
  const gripEnd = flangeEnd + gripLength
  const transitionEnd = gripEnd + transitionLength
  const threadEnd = transitionEnd + threadLength
  const collarEnd = threadEnd + collarLength
  const frontEnd = collarEnd + frontLength
  return {
    gripLength, gripDiameter, gripRadius,
    flangeDiameter, flangeRadius: flangeDiameter / 2, flangeThickness,
    flutes, fluteDepth, transitionLength,
    threadDiameter, threadRadius, threadLength, pitch,
    acrossFlats, collarLength,
    frontDiameter, frontRadius, frontLength,
    recessDiameter, recessDepth, bore, boreRadius: bore / 2,
    coreRadius, hexRadius, totalLength: frontEnd,
    flangeEnd, gripEnd, transitionEnd, threadEnd, collarEnd, frontEnd,
  }
}

const evaluator = new Evaluator()
evaluator.useGroups = false

function asBrush(geometry: BufferGeometry): Brush {
  if (!geometry.getAttribute('uv')) {
    const count = geometry.getAttribute('position').count
    geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array(count * 2), 2))
  }
  const result = new Brush(geometry)
  result.updateMatrixWorld(true)
  return result
}

/** Subtract one clean cutter from a solid; the result can be cut again. */
function cutOnce(base: BufferGeometry, cutter: BufferGeometry): BufferGeometry {
  const result = evaluator.evaluate(asBrush(base), asBrush(cutter), SUBTRACTION).geometry
  cutter.dispose()
  result.computeVertexNormals()
  return result
}

/** Smooth S-curve transition from the grip diameter to the threaded neck. */
function shoulderRadius(spec: UniversalHandleSpec, t: number): number {
  const smooth = t * t * (3 - 2 * t)
  return spec.gripRadius + (spec.coreRadius - spec.gripRadius) * smooth
}

/** Outer silhouette of the whole handle as one body of revolution. */
function latheProfile(spec: UniversalHandleSpec): Vector2[] {
  const points: Vector2[] = []
  const {
    flangeRadius: fr, flangeThickness: ft, gripRadius: gr, gripEnd, transitionLength, transitionEnd,
    coreRadius, threadEnd, hexRadius, collarEnd, frontRadius, frontEnd,
  } = spec
  const edge = Math.min(1.4, ft * 0.3, fr * 0.1)
  const pushArc = (cx: number, cy: number, radius: number, from: number, to: number, steps = 5) => {
    for (let i = 1; i <= steps; i += 1) {
      const angle = from + ((to - from) * i) / steps
      points.push(new Vector2(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius))
    }
  }
  // Rear face, rounded flange rim, flange top, grip, shoulder, thread core,
  // hex collar blank, front boss and front face. A through bore is cut later.
  points.push(new Vector2(0.01, 0))
  points.push(new Vector2(Math.max(0.02, fr - edge), 0))
  pushArc(fr - edge, edge, edge, -Math.PI / 2, 0)
  points.push(new Vector2(fr, Math.max(edge, ft - edge)))
  pushArc(fr - edge, ft - edge, edge, 0, Math.PI / 2)
  points.push(new Vector2(gr, ft))
  points.push(new Vector2(gr, gripEnd))
  const shoulderSteps = 12
  for (let i = 1; i <= shoulderSteps; i += 1) {
    const t = i / shoulderSteps
    points.push(new Vector2(shoulderRadius(spec, t), gripEnd + t * transitionLength))
  }
  points.push(new Vector2(coreRadius, threadEnd))
  points.push(new Vector2(hexRadius, threadEnd))
  points.push(new Vector2(hexRadius, collarEnd))
  points.push(new Vector2(Math.max(0.5, frontRadius), collarEnd))
  points.push(new Vector2(Math.max(0.5, frontRadius), frontEnd))
  points.push(new Vector2(0.01, frontEnd))
  void transitionEnd
  return points
}

/** 3D-printable universal handle, axis along +Y, rear flange at y = 0. */
export function buildUniversalHandle(params: Record<string, number>): BufferGeometry {
  const spec = universalHandleSpec(params)
  const lathe = new LatheGeometry(latheProfile(spec), 64)
  lathe.computeVertexNormals()
  let body: BufferGeometry = lathe

  // Longitudinal flutes: capsules parallel to the axis cut the rounded groove
  // pattern from the tutorial (six circles patterned around the grip).
  if (spec.flutes > 0 && spec.fluteDepth > 0.2) {
    const depth = spec.fluteDepth
    const cutterRadius = Math.max(1.4, depth * 1.6)
    const centreDistance = spec.gripRadius - depth + cutterRadius
    const bottom = spec.flangeEnd + 0.35
    const top = spec.gripEnd + spec.transitionLength * 0.5
    const middle = Math.max(0.2, top - bottom - 2 * cutterRadius)
    const centreY = bottom + cutterRadius + middle / 2
    const cutters: BufferGeometry[] = []
    for (let i = 0; i < spec.flutes; i += 1) {
      const angle = (i / spec.flutes) * Math.PI * 2 + Math.PI / spec.flutes
      const capsule = new CapsuleGeometry(cutterRadius, middle, 6, 20)
      capsule.translate(Math.cos(angle) * centreDistance, centreY, Math.sin(angle) * centreDistance)
      cutters.push(capsule)
    }
    const merged = mergeTriangles(cutters)
    for (const cutter of cutters) cutter.dispose()
    const next = cutOnce(body, merged)
    body.dispose()
    body = next
  }

  // Hex collar: cut six flats from the round blank, one half-space each so
  // every cutter stays a clean solid for the boolean operation.
  const hexThickness = Math.max(spec.acrossFlats * 1.2, spec.gripDiameter)
  const hexBottom = spec.threadEnd - 0.5
  const hexHeight = Math.max(0.5, spec.collarEnd - hexBottom)
  const apothem = spec.acrossFlats / 2
  for (let i = 0; i < 6; i += 1) {
    const cutter = new BoxGeometry(hexThickness, hexHeight, Math.max(spec.acrossFlats * 3, 60))
    cutter.translate(apothem + hexThickness / 2, (hexBottom + spec.collarEnd) / 2, 0)
    cutter.rotateY((i * Math.PI) / 3)
    const next = cutOnce(body, cutter)
    body.dispose()
    body = next
  }

  // Through bore for the metal mandrel.
  const boreCutter = new CylinderGeometry(spec.boreRadius, spec.boreRadius, spec.totalLength + 4, 40)
  boreCutter.translate(0, spec.totalLength / 2, 0)
  const withBore = cutOnce(body, boreCutter)
  body.dispose()
  body = withBore

  // Front recess with a small chamfered mouth.
  if (spec.recessDiameter > 1 && spec.recessDepth > 0.3) {
    const recessRadius = Math.min(spec.recessDiameter / 2, Math.max(0.8, spec.frontRadius - 0.7))
    const depth = Math.min(spec.recessDepth, spec.totalLength - 1)
    const recessCutter = new CylinderGeometry(recessRadius, recessRadius, depth + 1.5, 48)
    recessCutter.translate(0, spec.frontEnd - depth + (depth + 1.5) / 2, 0)
    const withRecess = cutOnce(body, recessCutter)
    body.dispose()
    body = withRecess
    const bevel = Math.min(1.4, Math.max(0.2, spec.frontRadius - recessRadius - 0.15), depth * 0.4)
    if (bevel > 0.15) {
      const mouth = new CylinderGeometry(recessRadius + bevel, recessRadius, bevel * 1.6, 48)
      mouth.translate(0, spec.frontEnd + 1 - (bevel * 1.6) / 2, 0)
      const withMouth = cutOnce(body, mouth)
      body.dispose()
      body = withMouth
    }
  }

  // Real external thread on the neck, crests reaching the nominal diameter.
  const from = spec.transitionEnd + Math.min(1.2, spec.pitch * 0.35)
  const to = spec.threadEnd - Math.min(0.8, spec.pitch * 0.25)
  if (to > from + spec.pitch * 0.5) {
    const ridge = externalThreadRidge(spec.threadRadius, from, to, spec.pitch, spec.threadDiameter)
    const merged = mergeTriangles([body, ridge])
    body.dispose()
    ridge.dispose()
    body = merged
  }

  body.computeVertexNormals()
  body.computeBoundingBox()
  body.computeBoundingSphere()
  return body
}
