import {
  BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute,
  LatheGeometry, Matrix4, Shape, Vector2,
} from 'three'
import { ADDITION, Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import { helicalRidge, mergeTriangles } from './thread'

/**
 * Parametric DIY microphone with a pop filter, modelled after the 3D-printed
 * electret microphone from the video (Body, Pop_Filter_Holder, Tripod_Adaptor
 * STLs): a hollow Ø15 mm body with a rounded tail, a narrow Ø11.6 mm nose, a
 * stepped Ø6.5 mm capsule seat and a rear cable hole; a Ø30 mm pop-filter
 * holder with a snap sleeve (longitudinal slit), smooth ogee flare and six
 * rounded windows; a foam plug; a Ø6 mm electret capsule and a snap-on tripod
 * adaptor with a slit sleeve and a 1/4"-20 threaded boss.
 */
export type PrintedMicrophonePart = 'body' | 'popFilter' | 'tripod' | 'foam' | 'capsule'

export const PRINTED_MICROPHONE_DEFAULTS: Record<string, number> = {
  bodyDiameter: 15, bodyLength: 92.5, wall: 4.9,
  bodyNoseLength: 16.8, bodyNoseDiameter: 11.6, tailRadius: 5,
  capsuleDiameter: 6, capsuleDepth: 4.5, capsuleHeight: 3.5,
  cableHole: 3,
  popDiameter: 30, popLength: 38,
  foamDiameter: 25, foamLength: 20,
  popSleeveWall: 2.4, popSlitWidth: 2, windowCorner: 2.5,
  slotCount: 6, slotWidth: 9, slotLength: 18,
  tripodLength: 15, adapterDiameter: 20.5, adapterBore: 14.5,
  bossDiameter: 15, bossLength: 22.9, adapterSlitWidth: 2.5,
  threadDiameter: 6.35, threadDepth: 14, threadPitch: 1.27,
}

export interface PrintedMicrophoneSpec {
  bodyRadius: number
  bodyDiameter: number
  bodyLength: number
  wall: number
  cableRadius: number
  noseRadius: number
  noseLength: number
  tailRadius: number
  capsuleDiameter: number
  capsuleRadius: number
  capsuleDepth: number
  capsuleHeight: number
  cableHole: number
  popRadius: number
  popDiameter: number
  popLength: number
  popOverlap: number
  holderBoreRadius: number
  sleeveRadius: number
  sleeveWall: number
  popFlareStart: number
  popFlareEnd: number
  popRim: number
  popSlitWidth: number
  foamRadius: number
  foamDiameter: number
  foamLength: number
  windowCorner: number
  slotCount: number
  slotWidth: number
  slotLength: number
  slotStart: number
  slotEnd: number
  tripodLength: number
  adapterRadius: number
  adapterBoreRadius: number
  adapterSlitWidth: number
  bossRadius: number
  bossDiameter: number
  bossLength: number
  bossEnd: number
  threadDiameter: number
  threadRadius: number
  threadRootRadius: number
  threadToothDepth: number
  threadDepth: number
  threadPitch: number
}

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(Math.max(min, value), Math.max(min, max)) : fallback

const smootherstep = (t: number) => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * x * (x * (x * 6 - 15) + 10)
}

/** Clean, mutually consistent dimensions in millimetres. */
export function printedMicrophoneSpec(params: Record<string, number>): PrintedMicrophoneSpec {
  const p = { ...PRINTED_MICROPHONE_DEFAULTS, ...params }
  const bodyDiameter = clamp(p.bodyDiameter, 8, 80, 15)
  const bodyRadius = bodyDiameter / 2
  const bodyLength = clamp(p.bodyLength, 30, 300, 92.5)
  const wall = clamp(p.wall, 1, Math.max(1.2, bodyRadius - 1.2), 4.9)
  const cableRadius = Math.max(0.6, bodyRadius - wall)
  const tailRadius = clamp(p.tailRadius, 1, Math.max(1.2, bodyRadius * 0.8), 5)
  const noseLength = clamp(p.bodyNoseLength, 2, bodyLength * 0.45, 16.8)
  const noseDiameter = clamp(p.bodyNoseDiameter, 3, bodyDiameter - 0.4, 11.6)
  const noseRadius = noseDiameter / 2
  const capsuleDiameter = clamp(p.capsuleDiameter, 2, Math.max(2, noseDiameter - 1), 6)
  const capsuleRadius = capsuleDiameter / 2
  const capsuleDepth = clamp(p.capsuleDepth, 1, Math.min(bodyLength * 0.3, bodyRadius * 2), 4.5)
  const capsuleHeight = clamp(p.capsuleHeight, 1, 30, 3.5)
  const cableHole = clamp(p.cableHole, 0.5, Math.max(0.8, bodyDiameter - 2), 3)

  const popDiameter = clamp(p.popDiameter, bodyDiameter + 2, bodyDiameter + 120, 30)
  const popRadius = popDiameter / 2
  const popLength = clamp(p.popLength, 15, 260, 38)
  const popOverlap = clamp(noseLength - 1.4, 2, popLength * 0.45, 15)
  const holderBoreRadius = Math.max(1, noseRadius - 0.1)
  const sleeveWall = clamp(p.popSleeveWall, 1, Math.max(1.2, popRadius * 0.3), 2.4)
  const sleeveRadius = Math.min(popRadius - 1, holderBoreRadius + sleeveWall)
  const popFlareStart = Math.max(1, Math.min(popLength * 0.4, popLength * 0.237), popOverlap * 0.55)
  const popFlareEnd = Math.max(popFlareStart + 2, Math.min(popLength - 4, popLength * 0.484))
  const popRim = Math.max(1.2, Math.min(4, popLength * 0.075))
  const popSlitWidth = clamp(p.popSlitWidth, 0.5, sleeveWall * 2.2, 2)
  const foamDiameter = clamp(p.foamDiameter, 4, Math.max(4, popDiameter - 2.4), 25)
  const foamRadius = foamDiameter / 2
  const foamLength = clamp(p.foamLength, 3, Math.max(3, popLength - 4), 20)
  const windowCorner = clamp(p.windowCorner, 0.05, Math.max(0.05, popRadius * 0.5), 2.5)
  const slotCount = Math.round(clamp(p.slotCount, 0, 24, 6))
  const windowTop = popLength - popRim
  const windowFloor = Math.min(windowTop - 1, popOverlap + 0.8)
  const maxWindowHeight = Math.max(1, windowTop - windowFloor)
  const slotLength = clamp(p.slotLength, 1, maxWindowHeight, 18)
  const slotEnd = windowTop
  const slotStart = slotEnd - slotLength
  const chamberRadius = foamRadius + 0.08
  const pitchRadius = (chamberRadius + popRadius) / 2
  const maxSlotWidth = Math.max(1, (2 * Math.PI * pitchRadius / Math.max(1, slotCount)) * 0.8)
  const slotWidth = clamp(p.slotWidth, 1, maxSlotWidth, 9)

  const tripodLength = clamp(p.tripodLength, 4, 120, 15)
  const adapterDiameter = clamp(p.adapterDiameter, Math.max(8, bodyDiameter + 1), 120, 20.5)
  const adapterRadius = adapterDiameter / 2
  const adapterBore = clamp(p.adapterBore, 4, adapterDiameter - 1.5, 14.5)
  const adapterBoreRadius = adapterBore / 2
  const adapterSlitWidth = clamp(p.adapterSlitWidth, 0.5, Math.max(0.6, adapterDiameter * 0.5), 2.5)
  const threadDiameter = clamp(p.threadDiameter, 2, 20, 6.35)
  const threadRadius = threadDiameter / 2
  const threadPitch = clamp(p.threadPitch, 0.2, 5, 1.27)
  const threadToothDepth = Math.max(0.18, Math.min(threadPitch * 0.6, threadDiameter * 0.11))
  const threadRootRadius = threadRadius + threadToothDepth * 0.32
  const bossDiameter = Math.max(clamp(p.bossDiameter, 4, 80, 15), threadRootRadius * 2 + 1.5)
  const bossRadius = bossDiameter / 2
  const bossLength = clamp(p.bossLength, Math.max(4, adapterRadius + 1.5), 120, 22.9)
  const bossEnd = bossLength
  const threadDepth = clamp(p.threadDepth, 1.5, Math.max(1.5, bossLength - adapterRadius * 0.8), 14)

  return {
    bodyRadius, bodyDiameter, bodyLength, wall, cableRadius, noseRadius, noseLength, tailRadius,
    capsuleDiameter, capsuleRadius, capsuleDepth, capsuleHeight, cableHole,
    popRadius, popDiameter, popLength, popOverlap, holderBoreRadius, sleeveRadius, sleeveWall,
    popFlareStart, popFlareEnd, popRim, popSlitWidth,
    foamRadius, foamDiameter, foamLength, windowCorner,
    slotCount, slotWidth, slotLength, slotStart, slotEnd,
    tripodLength, adapterRadius, adapterBoreRadius, adapterSlitWidth,
    bossRadius, bossDiameter, bossLength, bossEnd,
    threadDiameter, threadRadius, threadRootRadius, threadToothDepth, threadDepth, threadPitch,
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

function add(base: BufferGeometry, extra: BufferGeometry): BufferGeometry {
  const result = evaluator.evaluate(brush(base), brush(extra), ADDITION).geometry
  return finish(result)
}

function subtract(base: BufferGeometry, cutters: BufferGeometry[]): BufferGeometry {
  if (!cutters.length) return base
  const merged = mergeTriangles(cutters)
  for (const cutter of cutters) cutter.dispose()
  const result = evaluator.evaluate(brush(base), brush(merged), SUBTRACTION).geometry
  merged.dispose()
  return finish(result)
}

function cylinder(radius: number, height: number, x = 0, y = 0, z = 0, segments = 56): BufferGeometry {
  const geometry = new CylinderGeometry(radius, radius, height, segments)
  geometry.translate(x, y + height / 2, z)
  return geometry
}

/** Force counter-clockwise triangles from the signed volume. */
function fixWinding(geometry: BufferGeometry): BufferGeometry {
  const position = geometry.getAttribute('position')
  let index = geometry.getIndex()
  if (!index) {
    const sequence = new Uint32Array(position.count)
    for (let entry = 0; entry < position.count; entry += 1) sequence[entry] = entry
    geometry.setIndex(new BufferAttribute(sequence, 1))
    index = geometry.getIndex()!
  }
  let volume = 0
  for (let triangle = 0; triangle < index.count; triangle += 3) {
    const a = index.getX(triangle)
    const b = index.getX(triangle + 1)
    const c = index.getX(triangle + 2)
    volume += (
      position.getX(a) * (position.getY(b) * position.getZ(c) - position.getZ(b) * position.getY(c)) -
      position.getY(a) * (position.getX(b) * position.getZ(c) - position.getZ(b) * position.getX(c)) +
      position.getZ(a) * (position.getX(b) * position.getY(c) - position.getY(b) * position.getX(c))
    )
  }
  if (volume < 0) {
    for (let triangle = 0; triangle < index.count; triangle += 3) {
      const b = index.getX(triangle + 1)
      index.setX(triangle + 1, index.getX(triangle + 2))
      index.setX(triangle + 2, b)
    }
    index.needsUpdate = true
  }
  geometry.computeVertexNormals()
  return geometry
}

/**
 * Solid of revolution of a closed (radius, height) profile that starts and
 * ends on the axis. The winding is fixed from the signed volume so CSG always
 * sees an outward-facing solid.
 */
function revolved(profile: Vector2[], segments = 72): BufferGeometry {
  const geometry = new LatheGeometry(profile, segments)
  return fixWinding(geometry)
}

function buildBody(spec: PrintedMicrophoneSpec): BufferGeometry {
  const R = spec.bodyRadius
  const tail = spec.tailRadius
  const bottomRadius = Math.max(spec.cableHole / 2 + 0.35, R - tail)
  const barrelTop = spec.bodyLength - spec.noseLength
  const profile: Vector2[] = [new Vector2(0, 0), new Vector2(bottomRadius, 0)]
  // Rounded tail: quarter circle centred at (R - tail, tail) with radius tail.
  const steps = 10
  for (let step = 1; step <= steps; step += 1) {
    const angle = (step / steps) * (Math.PI / 2)
    profile.push(new Vector2(
      R - tail + Math.sin(angle) * tail,
      tail - Math.cos(angle) * tail,
    ))
  }
  profile.push(new Vector2(R, Math.max(tail, barrelTop * 0.2)))
  profile.push(new Vector2(R, barrelTop))
  profile.push(new Vector2(spec.noseRadius, barrelTop))
  profile.push(new Vector2(spec.noseRadius, spec.bodyLength))
  profile.push(new Vector2(0, spec.bodyLength))
  let solid = revolved(profile, 72)

  const seatRadius = Math.min(spec.noseRadius - 0.6, spec.capsuleRadius + 0.25)
  const seatBottom = spec.bodyLength - spec.capsuleDepth
  const rearStep = Math.max(1.2, Math.min(6, spec.wall * 0.6))
  const rear = cylinder(spec.cableHole / 2, rearStep + 1, 0, -1, 0, 36)
  const bore = cylinder(spec.cableRadius, Math.max(1, seatBottom - rearStep + 1), 0, rearStep, 0, 48)
  const seat = cylinder(seatRadius, spec.capsuleDepth + 2, 0, seatBottom, 0, 48)
  solid = subtract(solid, [rear, bore, seat])
  return solid
}

function roundedRectPoints(width: number, height: number, radius: number, segments = 6): Vector2[] {
  const hw = width / 2
  const hh = height / 2
  const r = Math.max(0, Math.min(radius, hw - 0.02, hh - 0.02))
  if (r < 0.05) {
    return [new Vector2(-hw, -hh), new Vector2(hw, -hh), new Vector2(hw, hh), new Vector2(-hw, hh)]
  }
  const points: Vector2[] = []
  const corners: Array<[number, number, number]> = [
    [hw - r, hh - r, 0],
    [-hw + r, hh - r, Math.PI / 2],
    [-hw + r, -hh + r, Math.PI],
    [hw - r, -hh + r, (3 * Math.PI) / 2],
  ]
  for (const [cx, cy, start] of corners) {
    for (let step = 0; step <= segments; step += 1) {
      const angle = start + (step / segments) * (Math.PI / 2)
      points.push(new Vector2(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r))
    }
  }
  return points
}

/** Radial prism cutter: rounded rectangle in (tangential, axial) extruded from rInner to rOuter. */
function radialWindowCutter(
  angle: number, rInner: number, rOuter: number,
  width: number, height: number, corner: number, centerY: number,
): BufferGeometry {
  const shape = new Shape(roundedRectPoints(width, height, corner))
  const span = rOuter - rInner
  const geometry = new ExtrudeGeometry(shape, { depth: span, bevelEnabled: false, steps: 1, curveSegments: 4 })
  const dx = Math.cos(angle)
  const dz = Math.sin(angle)
  const tx = -Math.sin(angle)
  const tz = Math.cos(angle)
  const matrix = new Matrix4().set(
    tx, 0, dx * span, dx * rInner,
    0, 1, 0, centerY,
    tz, 0, dz * span, dz * rInner,
    0, 0, 0, 1,
  )
  geometry.applyMatrix4(matrix)
  return fixWinding(geometry)
}

function buildPopFilter(spec: PrintedMicrophoneSpec): BufferGeometry {
  const { popRadius, popLength, sleeveRadius, popFlareStart, popFlareEnd } = spec
  const outerProfile: Vector2[] = [new Vector2(0, 0), new Vector2(sleeveRadius, 0)]
  outerProfile.push(new Vector2(sleeveRadius, popFlareStart))
  const flareSteps = 18
  for (let step = 1; step <= flareSteps; step += 1) {
    const t = step / flareSteps
    outerProfile.push(new Vector2(
      sleeveRadius + (popRadius - sleeveRadius) * smootherstep(t),
      popFlareStart + (popFlareEnd - popFlareStart) * t,
    ))
  }
  outerProfile.push(new Vector2(popRadius, popLength))
  outerProfile.push(new Vector2(0, popLength))
  let solid = revolved(outerProfile, 72)

  const { holderBoreRadius, popOverlap } = spec
  const chamberRadius = spec.foamRadius + 0.08
  const chamberStart = Math.min(popLength - spec.popRim, popOverlap + popLength * 0.105)
  const innerProfile: Vector2[] = [
    new Vector2(0, -1),
    new Vector2(holderBoreRadius, -1),
    new Vector2(holderBoreRadius, popOverlap),
  ]
  const innerSteps = 10
  for (let step = 1; step <= innerSteps; step += 1) {
    const t = step / innerSteps
    innerProfile.push(new Vector2(
      holderBoreRadius + (chamberRadius - holderBoreRadius) * smootherstep(t),
      popOverlap + (chamberStart - popOverlap) * t,
    ))
  }
  innerProfile.push(new Vector2(chamberRadius, popLength + 1))
  innerProfile.push(new Vector2(0, popLength + 1))
  const cavity = revolved(innerProfile, 72)
  solid = subtract(solid, [cavity])

  const cutters: BufferGeometry[] = []
  if (spec.slotCount > 0) {
    const radialInner = Math.max(holderBoreRadius - 0.5, 3)
    const radialOuter = popRadius + 2
    const height = spec.slotEnd - spec.slotStart
    const centerY = (spec.slotStart + spec.slotEnd) / 2
    for (let index = 0; index < spec.slotCount; index += 1) {
      const angle = ((index + 0.5) / spec.slotCount) * Math.PI * 2
      cutters.push(radialWindowCutter(
        angle, radialInner, radialOuter,
        spec.slotWidth, height, spec.windowCorner, centerY,
      ))
    }
  }

  // Longitudinal clamp slit through the snap sleeve, on the +Z side.
  const slitTop = Math.min(popLength * 0.55, popOverlap + 0.4)
  const slitInner = Math.max(holderBoreRadius - 1, 2)
  const slitOuter = popRadius + 2
  const slit = new BoxGeometry(spec.popSlitWidth, slitTop + 1, slitOuter - slitInner)
  slit.translate(0, (slitTop - 1) / 2, (slitOuter + slitInner) / 2)
  cutters.push(slit)

  solid = subtract(solid, cutters)
  return solid
}

function buildTripod(spec: PrintedMicrophoneSpec): BufferGeometry {
  const L = spec.tripodLength
  const outer = cylinder(spec.adapterRadius, L, 0, 0, 0, 72)
  const boss = new CylinderGeometry(spec.bossRadius, spec.bossRadius, spec.bossLength, 56)
  boss.rotateZ(-Math.PI / 2)
  boss.translate(spec.bossLength / 2, L / 2, 0)
  let solid = add(outer, boss)

  // Snap bore through the sleeve, open at the slit on the -X side.
  const bore = cylinder(spec.adapterBoreRadius, L + 2, 0, -1, 0, 72)
  const slit = new BoxGeometry(spec.adapterRadius + 1, L + 2, spec.adapterSlitWidth)
  slit.translate(-(spec.adapterRadius + 1) / 2, L / 2, 0)
  solid = subtract(solid, [bore, slit])

  // Threaded blind hole in the boss (1/4"-20 by default).
  const holeStart = spec.bossLength - spec.threadDepth
  const hole = new CylinderGeometry(spec.threadRootRadius, spec.threadRootRadius, spec.threadDepth + 1.2, 48)
  hole.rotateZ(-Math.PI / 2)
  hole.translate(holeStart + (spec.threadDepth + 1.2) / 2, L / 2, 0)
  solid = subtract(solid, [hole])

  if (spec.threadDepth > 1.4 && spec.threadToothDepth > 0.1) {
    const from = Math.max(0.2, holeStart + spec.threadPitch * 0.55 + 0.1)
    const to = Math.max(from + 0.5, spec.bossLength - spec.threadPitch * 0.55 - 0.1)
    const ridge = helicalRidge({
      crestRadius: spec.threadRootRadius - spec.threadToothDepth,
      rootRadius: spec.threadRootRadius + spec.threadToothDepth * 0.12,
      from,
      to,
      pitch: spec.threadPitch,
      stepsPerTurn: 72,
    })
    ridge.rotateZ(-Math.PI / 2)
    ridge.translate(0, L / 2, 0)
    ridge.computeVertexNormals()
    solid = mergeTriangles([solid, ridge])
    finish(solid)
  }
  return solid
}

function buildFoam(spec: PrintedMicrophoneSpec): BufferGeometry {
  const geometry = new CylinderGeometry(spec.foamRadius, spec.foamRadius, spec.foamLength, 56, 1, false)
  geometry.translate(0, spec.foamLength / 2, 0)
  return geometry
}

function buildCapsule(spec: PrintedMicrophoneSpec): BufferGeometry {
  return cylinder(spec.capsuleRadius, spec.capsuleHeight, 0, 0, 0, 40)
}

/** Build one microphone part in millimetres. */
export function buildPrintedMicrophone(
  params: Record<string, number>,
  part: PrintedMicrophonePart = 'body',
): BufferGeometry {
  const spec = printedMicrophoneSpec(params)
  const geometry = part === 'popFilter'
    ? buildPopFilter(spec)
    : part === 'tripod'
      ? buildTripod(spec)
      : part === 'foam'
        ? buildFoam(spec)
        : part === 'capsule'
          ? buildCapsule(spec)
          : buildBody(spec)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}
