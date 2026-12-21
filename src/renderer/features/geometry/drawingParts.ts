import {
  BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, LatheGeometry, Shape, Vector2,
} from 'three'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import { internalThreadRidge, mergeTriangles } from './thread'
import { repairForExport } from '../mesh/repair'

/**
 * Parametric versions of the three detail drawings. Every dimension the
 * drawing shows is a parameter, so the part can be edited in the Part builder
 * and the Properties panel exactly like a box or a cylinder.
 */
export type DrawingPartKind = 'flywheelHousing' | 'supportBracket' | 'electronicsEnclosure' | 'vBeltPulley' | 'wormPulley'

export const DRAWING_PARTS: DrawingPartKind[] = ['flywheelHousing', 'supportBracket', 'electronicsEnclosure', 'vBeltPulley', 'wormPulley']

export type DrawingParams = Record<string, number>

export const DRAWING_DEFAULTS: Record<DrawingPartKind, DrawingParams> = {
  // FHA-4501 flywheel housing, every number read off the drawing.
  flywheelHousing: {
    size: 210, cornerRadius: 28, flangeThickness: 12, height: 95, wall: 3.5,
    bodyDiameter: 170, bore: 120, bearingBore: 65, bearingDepth: 12,
    ribs: 12, ribThickness: 6, bossRadius: 20,
    pcd: 145, tapCount: 12, tapDrill: 8.5, tapPitch: 1.5,
    cbPcd: 105, cbCount: 8, cbDrill: 8.5, cbDiameter: 14, cbDepth: 8,
  },
  supportBracket: {
    length: 65, width: 50, baseHeight: 6, height: 40, cornerRadius: 5,
    padSize: 36, bossDiameter: 26, bore: 20, armAngle: 45,
  },
  electronicsEnclosure: {
    length: 160, width: 100, height: 50, wall: 2.5, floor: 3,
    cornerRadius: 10, chamfer: 3,
  },
  // V-belt pulley from the second detail drawing: a stepped cone. Ø30 × 12
  // hub with a radial M6 hole, Ø35 × 4 shoulder, then lands Ø45 (14 wide),
  // Ø55 (6) and Ø69 (6) with three V-grooves down to Ø25, Ø37 and Ø49, and a
  // 2 mm rim in front of the Ø69 end face. 68 long, Ø18 bore. The axial
  // widths add up to the drawing's 12 + 56 = 68 and 68 − 12 = 56.
  vBeltPulley: {
    width: 68, hubDiameter: 30, hubLength: 12, shoulderDiameter: 35, shoulderLength: 4,
    outerDiameter: 45, landStep: 10, flangeDiameter: 69,
    rootDiameter: 25, rootStep: 12,
    groovePitch: 14, landWidth: 6, rimWidth: 2, grooveAngle: 40,
    bore: 18, crossHole: 6, chamfer: 2,
  },
  // Worm / trapezoid pulley of the first drawing, every number taken from it.
  wormPulley: {
    outerDiameter: 104.8, rootDiameter: 74, width: 65, grooves: 4, groovePitch: 19,
    grooveTop: 14, grooveAngle: 34, hubDiameter: 45, hubLength: 20,
    bore: 28, counterBore: 18, counterDepth: 9, crossHole: 6, chamfer: 2,
    flangeDiameter: 74, flangeThickness: 9, pcd: 60, holeCount: 8, holeDiameter: 12,
    keyway: 8, keywayDepth: 3.3, grooveFillet: 1,
  },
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

function subtract(base: BufferGeometry, cutters: BufferGeometry[]): BufferGeometry {
  if (!cutters.length) return base
  const merged = mergeTriangles(cutters)
  for (const cutter of cutters) cutter.dispose()
  const result = evaluator.evaluate(brush(base), brush(merged), SUBTRACTION).geometry
  merged.dispose()
  result.computeVertexNormals()
  result.computeBoundingBox()
  return result
}

/** Rounded rectangle extruded upwards, base sitting on y = 0. */
function roundedBlock(width: number, depth: number, height: number, radius: number, bevel = 0): BufferGeometry {
  const w = width / 2
  const h = depth / 2
  const r = Math.max(0.05, Math.min(radius, Math.min(width, depth) / 2 - 0.05))
  const b = Math.max(0, Math.min(bevel, height * 0.45))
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

const cylinder = (radius: number, height: number, x = 0, y = 0, z = 0, segments = 64): BufferGeometry => {
  const geometry = new CylinderGeometry(radius, radius, height, segments)
  geometry.translate(x, y + height / 2, z)
  return geometry
}

const box = (width: number, height: number, depth: number, x = 0, y = 0, z = 0): BufferGeometry => {
  const geometry = new BoxGeometry(width, height, depth)
  geometry.translate(x, y + height / 2, z)
  return geometry
}

/**
 * Solid of revolution of a closed (radius, height) profile that starts and ends
 * on the axis. The winding is fixed from the signed volume so the CSG always
 * sees an outward-facing solid, whatever direction the profile was listed in.
 */
function revolved(profile: Vector2[], segments = 72): BufferGeometry {
  const geometry = new LatheGeometry(profile, segments)
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  if (index) {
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
  }
  geometry.computeVertexNormals()
  return geometry
}

/* -------------------------------------------------------------------------- */
/* Flywheel housing (FHA-4501)                                                */
/* -------------------------------------------------------------------------- */

/**
 * Flywheel housing of drawing FHA-4501: 210 × 210 lobed flange, cylindrical
 * body 95 high with 3.5 mm walls, Ø120 H7 pocket 12 deep over a Ø65 H8 bearing
 * seat, 12 × M10×1.5 tapped holes on the Ø145 circle, and 8 × Ø8.5 holes with
 * Ø14 × 8 counterbores.
 */
function flywheelHousing(p: DrawingParams): BufferGeometry {
  const size = Math.max(60, p.size)
  const thk = Math.max(3, p.flangeThickness)
  const total = Math.max(thk + 15, p.height)
  const wall = Math.max(1.5, Math.min(p.wall, size * 0.05))
  const bodyR = Math.max(10, Math.min(p.bodyDiameter / 2, size * 0.42))
  const boreR = Math.max(4, Math.min(p.bore / 2, bodyR - wall - 1))
  const bearingR = Math.max(2, Math.min(p.bearingBore / 2, boreR - 1))
  const bearingDepth = Math.max(2, Math.min(p.bearingDepth, total * 0.4))
  const corner = Math.max(1, p.cornerRadius)
  const bossR = Math.max(4, Math.min(p.bossRadius, size * 0.12))
  // The bosses must stay inside the flange even when the flange is made small.
  const tapR = Math.max(2, Math.min(p.pcd / 2, size / 2 - bossR))
  const cbR = Math.max(2, Math.min(p.cbPcd / 2, size / 2 - p.cbDiameter))
  // The Ø120 H7 pocket is cut from the front face and the Ø65 H8 seat behind
  // it forms the end plate that closes the drum.
  const cavityR = Math.max(bearingR + 2, bodyR - wall)
  // The cavity starts above the tapped holes so no cutter reaches into it.
  const cavityBottom = Math.max(bearingDepth + 1, thk + 3.5)
  const recessDepth = Math.max(2, Math.min(p.bearingDepth, total * 0.22))
  const seatDepth = Math.max(4, recessDepth * 0.66)
  const seatBottom = Math.max(Math.max(bearingDepth + 1, thk + 3.5) + 8, total - recessDepth - seatDepth)
  const recessFloor = Math.max(seatBottom + 3, total - recessDepth)
  const rearSeatR = Math.min(bearingR + 0.5, cavityR - 1)
  const ribH = Math.max(3, seatBottom - thk - 2)

  // Flange: a rounded square plate with a round boss around every tapped hole,
  // which gives the lobed outline of the drawing instead of a plain square.
  const parts: BufferGeometry[] = [roundedBlock(size, size, thk, corner)]
  const tapCount = Math.max(0, Math.round(p.tapCount))
  const tapStep = tapCount > 0 ? (Math.PI * 2) / tapCount : Math.PI * 2
  for (let index = 0; index < tapCount; index += 1) {
    const angle = index * tapStep + Math.PI / Math.max(1, tapCount)
    parts.push(cylinder(bossR, thk, Math.cos(angle) * tapR, 0, Math.sin(angle) * tapR, 24))
  }
  // Body drum as a solid billet: the revolved cutter below turns it into a
  // wall, the end plate, the Ø65 H8 seat and the Ø120 H7 pocket.
  parts.push(cylinder(bodyR, Math.max(2, total - thk), 0, thk, 0, 48))
  // Radial ribs stiffening the drum.
  const ribCount = Math.max(0, Math.round(p.ribs))
  for (let index = 0; index < ribCount; index += 1) {
    const angle = (index / Math.max(1, ribCount)) * Math.PI * 2
    const rib = new BoxGeometry(Math.max(3, p.ribThickness ?? 6), ribH, Math.max(4, wall + bodyR * 0.2))
    rib.translate(bodyR - 1, thk + ribH / 2, 0)
    rib.rotateY(angle)
    parts.push(rib)
  }
  const body = mergeTriangles(parts)

  const cutters: BufferGeometry[] = []
  // One revolved profile hollows the drum, the Ø65 H8 bearing bore and the
  // Ø120 H7 pocket. A single closed cutter (instead of nested cylinders) is
  // both faster and exact: nested cutters left a stray Ø65 shell hanging
  // inside the pocket.
  cutters.push(revolved([
    new Vector2(0, -1),
    new Vector2(rearSeatR, -1),
    new Vector2(rearSeatR, bearingDepth),
    new Vector2(bearingR, bearingDepth),
    new Vector2(bearingR, cavityBottom),
    new Vector2(cavityR, cavityBottom),
    new Vector2(cavityR, seatBottom),
    new Vector2(bearingR, seatBottom),
    new Vector2(bearingR, recessFloor),
    new Vector2(boreR, recessFloor),
    new Vector2(boreR, total + 1),
    new Vector2(0, total + 1),
  ], 56))

  // 12 × M10×1.5 tapped holes on the Ø145 pitch circle, threaded through the flange.
  const tapped: BufferGeometry[] = []
  const tapDrill = Math.max(1, p.tapDrill)
  const tapPitch = Math.max(0.2, p.tapPitch)
  for (let index = 0; index < tapCount; index += 1) {
    const angle = index * tapStep + Math.PI / Math.max(1, tapCount)
    const x = Math.cos(angle) * tapR
    const z = Math.sin(angle) * tapR
    cutters.push(cylinder(tapDrill / 2, thk + 3, x, -1, z, 12))
    const ridge = internalThreadRidge(tapDrill / 2, 0.6, thk - 0.6, tapPitch, tapDrill)
    ridge.translate(x, 0, z)
    tapped.push(ridge)
  }

  // 8 × Ø8.5 through holes with Ø14 × 8 counterbores on their own circle.
  const cbCount = Math.max(0, Math.round(p.cbCount))
  const cbStep = cbCount > 0 ? (Math.PI * 2) / cbCount : Math.PI * 2
  for (let index = 0; index < cbCount; index += 1) {
    const angle = index * cbStep
    const x = Math.cos(angle) * cbR
    const z = Math.sin(angle) * cbR
    cutters.push(cylinder(p.cbDrill / 2, thk + 3, x, -1, z, 12))
    cutters.push(cylinder(p.cbDiameter / 2, Math.min(p.cbDepth, thk * 0.8), x, thk - Math.min(p.cbDepth, thk * 0.8), z, 16))
  }

  return mergeTriangles([subtract(body, cutters), ...tapped])
}

/* -------------------------------------------------------------------------- */
/* Support bracket                                                            */
/* -------------------------------------------------------------------------- */

function supportBracket(p: DrawingParams): BufferGeometry {
  const length = Math.max(20, p.length)
  const width = Math.max(15, p.width)
  const baseHeight = Math.max(2, p.baseHeight)
  const height = Math.max(baseHeight + 10, p.height)
  const corner = Math.max(1, p.cornerRadius)
  const padSize = Math.max(10, Math.min(p.padSize, length * 0.7))
  const bossD = Math.max(4, p.bossDiameter)
  const boreR = Math.max(1, p.bore / 2)
  const padY = Math.max(baseHeight + padSize * 0.5, height * 0.62)

  const parts: BufferGeometry[] = [
    roundedBlock(length, width, baseHeight, corner),
    box(length * 0.18, height - baseHeight, width * 0.64, -length * 0.31, baseHeight, 0.2),
    box(length * 0.34, 6, width * 0.4, -length * 0.12, height - 8, 0),
  ]
  // The pad leans by the arm angle from the drawing (45° by default).
  const arm = Math.max(5, Math.min(90, p.armAngle))
  const pad = new BoxGeometry(padSize, 6, padSize)
  pad.rotateX(-(arm * Math.PI) / 180)
  pad.translate(length * 0.18, padY, 0)
  parts.push(pad)
  // Bosses around the two Ø20 bores.
  parts.push(cylinder(bossD / 2, Math.max(6, height * 0.28), length * 0.18, padY - 4, 0, 48))
  parts.push(cylinder(bossD / 2, Math.max(6, baseHeight + 9), length * 0.05, baseHeight, 0, 48))
  const body = mergeTriangles(parts)

  const cutters: BufferGeometry[] = []
  cutters.push(cylinder(boreR, height + 10, length * 0.18, -2, 0, 48))
  cutters.push(cylinder(boreR, baseHeight + 16, length * 0.05, -2, 0, 48))
  // Ø4 holes in the base.
  for (const [x, z] of [[-length * 0.42, width * 0.36], [-length * 0.42, -width * 0.36], [length * 0.42, width * 0.36], [length * 0.42, -width * 0.36]]) {
    cutters.push(cylinder(2, baseHeight + 4, x, -1, z, 24))
  }
  // Slot in the base.
  cutters.push(box(length * 0.22, baseHeight + 4, width * 0.14, -length * 0.02, -1, 0))
  return subtract(body, cutters)
}

/* -------------------------------------------------------------------------- */
/* Electronics enclosure                                                      */
/* -------------------------------------------------------------------------- */

function electronicsEnclosure(p: DrawingParams): BufferGeometry {
  const length = Math.max(40, p.length)
  const width = Math.max(30, p.width)
  const height = Math.max(15, p.height)
  const wall = Math.max(1, Math.min(p.wall, Math.min(length, width) / 6))
  const floor = Math.max(1, Math.min(p.floor, height / 3))
  const corner = Math.max(1, Math.min(p.cornerRadius, Math.min(length, width) / 4))
  const chamfer = Math.max(0, Math.min(p.chamfer, height * 0.15))

  const outer = roundedBlock(length - chamfer * 2, width - chamfer * 2, height, Math.max(1, corner - chamfer), chamfer)
  const cavity = roundedBlock(length - wall * 2, width - wall * 2, height + 10, Math.max(1, corner - wall)).translate(0, floor, 0)
  const body = subtract(outer, [cavity])

  const extras: BufferGeometry[] = []
  const postHeight = Math.min(20, height * 0.42)
  const postInsetX = length / 2 - wall - 4.25
  const postInsetZ = width / 2 - wall - 4.25
  const posts: [number, number][] = [[-postInsetX, -postInsetZ], [postInsetX, -postInsetZ], [-postInsetX, postInsetZ], [postInsetX, postInsetZ]]
  for (const [x, z] of posts) extras.push(cylinder(4.25, postHeight, x, floor, z, 32))
  const m3Height = Math.min(15, height * 0.32)
  for (const [x, z] of [[-length * 0.19, 0], [length * 0.19, 0]]) extras.push(cylinder(3, m3Height, x, floor, z, 32))
  const shell = mergeTriangles([body, ...extras])

  const cutters: BufferGeometry[] = []
  // Tapped M4 and M3 holes in the posts.
  for (const [x, z] of posts) cutters.push(cylinder(1.7, 8.4, x, floor + postHeight - 8, z, 24))
  for (const [x, z] of [[-length * 0.19, 0], [length * 0.19, 0]]) cutters.push(cylinder(1.25, 6.4, x, floor + m3Height - 6, z, 24))
  // Front panel connector holes, spread across the length.
  const panel: [number, number][] = [
    [-0.36, 10], [-0.21, 8], [-0.07, 6], [0.05, 5], [0.16, 2.5], [0.25, 2.5], [0.33, 2],
  ]
  for (const [fraction, radius] of panel) {
    const hole = new CylinderGeometry(radius, radius, wall * 4 + 6, 40)
    hole.rotateX(Math.PI / 2)
    hole.translate(length * fraction, height * 0.5, width / 2)
    cutters.push(hole)
  }
  // Side ventilation slots.
  const slotCount = 5
  for (let index = 0; index < slotCount; index += 1) {
    cutters.push(box(3, height * 0.36, 12, length / 2 - 1, height * 0.3 + index * 4, -width * 0.2))
  }
  return subtract(shell, cutters)
}

/* -------------------------------------------------------------------------- */
/* Grooved pulleys (detail drawings 1 and 2)                                  */
/* -------------------------------------------------------------------------- */

/**
 * Profile points of one V-groove between two lands, appended in lathe order.
 * A non-zero fillet rounds the two root corners (R1 on the drawing), which is
 * approximated with a 45° shoulder because the lathe profile stays monotone.
 */
function pushGroove(points: Vector2[], centre: number, outerR: number, rootR: number, halfTop: number, halfRoot: number, fillet = 0): void {
  const f = Math.max(0, Math.min(fillet, halfRoot * 0.45, (outerR - rootR) * 0.4))
  points.push(new Vector2(outerR, centre - halfTop))
  if (f > 0.05) {
    points.push(new Vector2(rootR + f, centre - halfRoot))
    points.push(new Vector2(rootR, centre - halfRoot + f))
    points.push(new Vector2(rootR, centre + halfRoot - f))
    points.push(new Vector2(rootR + f, centre + halfRoot))
  } else {
    points.push(new Vector2(rootR, centre - halfRoot))
    points.push(new Vector2(rootR, centre + halfRoot))
  }
  points.push(new Vector2(outerR, centre + halfTop))
}

/**
 * Stepped-cone V pulley of drawing 2: Ø30 × 12 hub with a radial M6 hole,
 * Ø35 × 4 shoulder, then the stepped lands Ø45, Ø55 and Ø69 with V-grooves
 * cut down to their root diameters (Ø25 + n × rootStep) and a 2 mm rim in
 * front of the Ø69 end face. Total length 68, Ø18 bore with 2×45° entries.
 * Each groove keeps a small flat at its root and 40° flanks where the width
 * allows it, as the drawing's «40°» marks the largest valley.
 */
function vBeltPulley(p: DrawingParams): BufferGeometry {
  const width = Math.max(20, p.width)
  const hubR = Math.max(3, p.hubDiameter / 2)
  const hubLength = Math.max(2, Math.min(p.hubLength, width * 0.5))
  const shoulderR = Math.max(hubR, Math.min(p.shoulderDiameter / 2, hubR + 15))
  const shoulderLength = Math.max(0.5, Math.min(p.shoulderLength, (width - hubLength) / 2))
  const land1R = Math.max(shoulderR, p.outerDiameter / 2)
  const landStep = Math.max(0.5, p.landStep)
  const land2R = Math.max(land1R, Math.min(p.flangeDiameter / 2, land1R + landStep))
  const flangeR = Math.max(land2R, Math.min(p.flangeDiameter / 2, land1R + 2 * landStep + 8))
  const boreR = Math.max(1, Math.min(p.bore / 2, flangeR / 2))
  const root1R = Math.max(boreR + 1, Math.min(p.rootDiameter / 2, land1R - 0.5))
  const rootStep = Math.max(0.5, p.rootStep)
  const root2R = Math.max(root1R, Math.min(land2R - 0.5, root1R + rootStep))
  const root3R = Math.max(root2R, Math.min(flangeR - 0.5, root2R + rootStep))
  const pitch = Math.max(3, p.groovePitch)
  const landWidth = Math.max(1, Math.min(p.landWidth, pitch - 1))
  const rimWidth = Math.max(0.5, Math.min(p.rimWidth, pitch - 1))
  const crossHole = Math.max(0, Math.min(p.crossHole, hubR - boreR - 0.5))
  const chamfer = Math.max(0, Math.min(p.chamfer, (root1R - boreR) * 0.4))
  // The three groove widths take whatever room the lands leave: with the
  // drawing numbers that is exactly 8 mm (14 pitch − 6 land).
  const groove = Math.max(1.5, (width - hubLength - shoulderLength - pitch - landWidth * 2 - rimWidth) / 3)

  const points: Vector2[] = [new Vector2(boreR + chamfer, 0), new Vector2(hubR, 0)]
  points.push(new Vector2(hubR, hubLength))
  const yLand1 = hubLength + shoulderLength
  points.push(new Vector2(shoulderR, hubLength))
  points.push(new Vector2(shoulderR, yLand1))

  /** Valley of one groove: 40° flanks with a small root flat between them. */
  const pushValley = (profile: Vector2[], yStart: number, w: number, rootR: number, leftR: number, rightR: number): void => {
    const lean = Math.tan((Math.max(5, Math.min(120, p.grooveAngle)) / 2) * (Math.PI / 180))
    const flankLeft = Math.min((leftR - rootR) * lean, w * 0.45)
    const flankRight = Math.min((rightR - rootR) * lean, w * 0.45)
    const flat = w - flankLeft - flankRight
    if (flat >= 0.3) {
      profile.push(new Vector2(rootR, yStart + flankLeft))
      profile.push(new Vector2(rootR, yStart + flankLeft + flat))
    } else {
      // Asymmetric deep valley: apex mid-groove, both flanks steeper than
      // 40° so the labelled root diameter is still kept.
      profile.push(new Vector2(rootR, yStart + w / 2))
    }
  }

  // Land 1 (entrance land, one pitch wide), then three grooves and lands.
  points.push(new Vector2(land1R, yLand1))
  let y = yLand1 + pitch
  const valleys: [number, number, number][] = [[root1R, land1R, land2R], [root2R, land2R, flangeR], [root3R, flangeR, flangeR]]
  for (const [rootR, leftR, rightR] of valleys) {
    pushValley(points, y, groove, rootR, leftR, rightR)
    points.push(new Vector2(rightR, y + groove))
    if (y + groove < width - rimWidth) points.push(new Vector2(rightR, y + groove + landWidth))
    y += groove
    if (y < width - rimWidth) y += landWidth
  }

  points.push(new Vector2(flangeR, y))
  points.push(new Vector2(flangeR, width))
  points.push(new Vector2(boreR + chamfer, width))
  if (chamfer > 0.05) {
    // Chamfered bore entry at both ends, as on the drawing (2×45°).
    points.push(new Vector2(boreR, width - chamfer))
    points.push(new Vector2(boreR, chamfer))
  }
  points.push(new Vector2(boreR + chamfer, 0))

  const body = new LatheGeometry(points, 128)
  body.computeVertexNormals()

  const cutters: BufferGeometry[] = []
  if (crossHole > 0.2) {
    // Radial M6 hole through the small hub end, drilled across the axis.
    const drill = new CylinderGeometry(crossHole / 2, crossHole / 2, hubR * 2 + 4, 24)
    drill.rotateX(Math.PI / 2)
    drill.translate(0, Math.min(width - 1, Math.max(0.5, hubLength / 2)), 0)
    cutters.push(drill)
  }
  if (!cutters.length) return body
  return subtract(body, cutters)
}

/**
 * Round or chamfer every corner of a closed lathe cross-section profile.
 * The profile is a polygon in (radius, height); moving each vertex back along
 * both edges and bridging with an arc gives the same fillet on outer and
 * inner corners.
 */
function treatedLatheProfile(input: Vector2[], size: number, round: boolean): Vector2[] {
  const pts = input.filter((point, index) => index === 0 || point.distanceTo(input[index - 1]) > 1e-6)
  if (pts.length > 2 && pts[0].distanceTo(pts[pts.length - 1]) < 1e-6) pts.pop()
  const count = pts.length
  if (count < 3) return input.map((point) => point.clone())
  const out: Vector2[] = []
  for (let index = 0; index < count; index += 1) {
    const prev = pts[(index + count - 1) % count]
    const point = pts[index]
    const next = pts[(index + 1) % count]
    const r1 = new Vector2().subVectors(prev, point)
    const r2 = new Vector2().subVectors(next, point)
    const len1 = r1.length()
    const len2 = r2.length()
    if (len1 < 1e-6 || len2 < 1e-6) { out.push(point.clone()); continue }
    r1.multiplyScalar(1 / len1)
    r2.multiplyScalar(1 / len2)
    const dot = Math.max(-1, Math.min(1, r1.dot(r2)))
    const theta = Math.PI - Math.acos(dot)
    if (theta < 0.08 || Math.cos(theta / 2) < 0.08) { out.push(point.clone()); continue }
    const minLen = Math.min(len1, len2)
    if (!round) {
      const t = Math.min(size, minLen * 0.45)
      out.push(point.clone().addScaledVector(r1, t))
      out.push(point.clone().addScaledVector(r2, t))
      continue
    }
    const tanHalf = Math.tan(theta / 2)
    const radius = Math.min(size, (minLen * 0.45) / Math.max(tanHalf, 1e-3))
    if (radius < 1e-4) { out.push(point.clone()); continue }
    const t = radius * tanHalf
    const centre = point.clone().addScaledVector(r1.clone().add(r2).normalize(), radius / Math.cos(theta / 2))
    const q1 = point.clone().addScaledVector(r1, t)
    const q2 = point.clone().addScaledVector(r2, t)
    const u1 = q1.clone().sub(centre)
    const u2 = q2.clone().sub(centre)
    const delta = Math.atan2(u1.x * u2.y - u1.y * u2.x, u1.x * u2.x + u1.y * u2.y)
    const steps = Math.max(4, Math.min(6, Math.ceil(Math.sqrt(Math.max(0.1, size)) * 5)))
    for (let step = 0; step <= steps; step += 1) {
      const angle = (delta * step) / steps
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      out.push(new Vector2(
        centre.x + u1.x * cos - u1.y * sin,
        centre.y + u1.x * sin + u1.y * cos,
      ))
    }
  }
  if (out.length) out.push(out[0].clone())
  return out
}

/**
 * Trapezoid-groove wheel of drawing 1 (СПА.13032019.000.002): Ø104.8 outside,
 * grooves on a 19 mm pitch with 34° flanks, Ø74 root, 65 wide body, Ø45 × 20
 * hub, Ø28 H8 bore with an Ø18 counterbore, and 8 × Ø12 holes on a Ø60 PCD.
 */
function wormPulley(p: DrawingParams): BufferGeometry {
  const width = Math.max(10, p.width)
  const outerR = Math.max(8, p.outerDiameter / 2)
  const hubR = Math.max(3, Math.min(p.hubDiameter / 2, outerR - 2))
  const hubLength = Math.max(3, Math.min(p.hubLength, width))
  // The lathe is built on the smallest bore (Ø6 through the hub end); the Ø28
  // and Ø18 sections are cut afterwards, which keeps both a real step and a
  // live "counterbore" parameter instead of a hole hidden inside a bigger one.
  const smallBoreR = Math.max(1, Math.min(p.crossHole, p.bore - 2) / 2)
  const boreR = smallBoreR
  const chamfer = Math.max(0, Math.min(p.chamfer, hubR - boreR - 0.5, width * 0.1))
  const rootR = Math.max(hubR + 0.5, Math.min(p.rootDiameter / 2, outerR - 0.5))
  const depth = outerR - rootR
  const flangeR = Math.max(hubR + 1, Math.min(p.flangeDiameter / 2, outerR))
  const flangeThickness = Math.max(1, Math.min(p.flangeThickness, width * 0.4))
  const total = width + hubLength
  const count = Math.max(1, Math.round(p.grooves))
  const halfTop = Math.max(0.5, p.grooveTop / 2)
  const lean = Math.tan((Math.max(5, Math.min(120, p.grooveAngle)) / 2) * (Math.PI / 180))
  const halfRoot = Math.max(0.25, halfTop - depth * lean)

  let points: Vector2[] = [new Vector2(boreR + chamfer, 0), new Vector2(flangeR, 0), new Vector2(flangeR, flangeThickness)]
  points.push(new Vector2(outerR, flangeThickness))

  // Grooves fill the body; when they would overlap, the pitch is widened to fit.
  const edgeRequested = Math.max(0, Number(p.edge) || 0) > 0.01
  const pitch = Math.max(p.groovePitch, 2 * halfTop + 0.5)
  const span = (count - 1) * pitch
  const start = flangeThickness + Math.max(halfTop, (width - flangeThickness - span) / 2)
  const fillet = Math.max(0, Number(p.grooveFillet) || 0)
  for (let index = 0; index < count; index += 1) {
    const centre = Math.min(width - halfTop, start + index * pitch)
    pushGroove(points, centre, outerR, rootR, halfTop, halfRoot, fillet)
  }

  points.push(new Vector2(outerR, width))
  points.push(new Vector2(hubR, width))
  points.push(new Vector2(hubR, total))
  points.push(new Vector2(boreR + chamfer, total))
  if (chamfer > 0.05) points.push(new Vector2(boreR, total - chamfer))
  points.push(new Vector2(boreR, chamfer))
  points.push(new Vector2(boreR + chamfer, 0))

  const edgeSize = Math.max(0, Number(p.edge) || 0)
  if (edgeSize > 0.01) points = treatedLatheProfile(points, edgeSize, Number(p.edgeRound ?? 1) !== 0)
  const body = new LatheGeometry(points, edgeRequested ? 80 : 160)
  body.computeVertexNormals()

  const cutters: BufferGeometry[] = []
  // Ø28 H8 bore through the flange and body side.
  const mainBoreR = Math.max(1, Math.min(p.bore / 2, hubR - 1))
  cutters.push(cylinder(mainBoreR, width + 2, 0, -1, 0, 64))
  // Ø18 bore from the hub end, reaching counterDepth into the body.
  if (p.counterBore > 0.5) {
    const stepR = Math.max(1.2, Math.min(p.counterBore / 2, mainBoreR - 0.5))
    const depth = Math.max(1, Math.min(p.counterDepth, width * 0.8))
    cutters.push(cylinder(stepR, hubLength + depth + 2, 0, width - depth, 0, 48))
  }
  // 8 × Ø12 through the flange on the Ø60 pitch circle.
  const holeCount = Math.max(0, Math.round(p.holeCount))
  const holeR = Math.max(0.5, p.holeDiameter / 2)
  const pcdR = Math.max(holeR + boreR + 0.5, Math.min(p.pcd / 2, flangeR - holeR - 0.5))
  for (let index = 0; index < holeCount; index += 1) {
    const angle = (index / Math.max(1, holeCount)) * Math.PI * 2 + Math.PI / Math.max(1, holeCount)
    cutters.push(cylinder(holeR, flangeThickness + 4, Math.cos(angle) * pcdR, -1, Math.sin(angle) * pcdR, 28))
  }
  // 8N9 keyway in the Ø28 H8 bore, cut as a slot on the +X side.
  const keyway = Math.max(0, Number(p.keyway) || 0)
  if (keyway > 0.4) {
    const keyDepth = Math.max(0.5, Math.min(Number(p.keywayDepth) || 3.3, mainBoreR * 0.6))
    cutters.push(box(mainBoreR + keyDepth + 1, total + 4, keyway, (mainBoreR + keyDepth) / 2, -1, 0))
  }
  // Ø6 radial hole in the hub, as on the drawing's section.
  if (p.crossHole > 0.2) {
    const drill = new CylinderGeometry(p.crossHole / 2, p.crossHole / 2, edgeRequested ? hubR * 2 + 4 : outerR * 4, 24)
    drill.rotateX(Math.PI / 2)
    drill.translate(0, width + hubLength * 0.5, 0)
    cutters.push(drill)
  }
  if (edgeRequested) {
    // A merged cutter soup leaves open T-junctions where the bore, the keyway
    // and the hub end meet; one cutter per boolean keeps the shell closed.
    let result: BufferGeometry = body
    for (const cutter of cutters) result = subtract(result, [cutter])
    // Weld the last fraction of a millimetre so the closed result also passes
    // the default export repair without leaving sliver triangles behind.
    const sealed = repairForExport(result, Math.max(0.001, Math.min(0.01, edgeSize * 0.004)))
    result.dispose()
    return sealed
  }
  return subtract(body, cutters)
}

export function buildDrawingPart(kind: DrawingPartKind, params: DrawingParams = {}): BufferGeometry {
  const p = { ...DRAWING_DEFAULTS[kind], ...params }
  const geometry = kind === 'flywheelHousing' ? flywheelHousing(p)
    : kind === 'supportBracket' ? supportBracket(p)
      : kind === 'electronicsEnclosure' ? electronicsEnclosure(p)
        : kind === 'vBeltPulley' ? vBeltPulley(p)
          : wormPulley(p)
  geometry.userData.drawingPart = { kind, params: p }
  return geometry
}
