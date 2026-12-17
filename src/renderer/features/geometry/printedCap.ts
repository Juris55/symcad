import {
  BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, LatheGeometry, Vector2,
} from 'three'
import { ADDITION, Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import { mergeTriangles } from './thread'
import { repairForExport } from '../mesh/repair'

/**
 * Parametric 3D-printed canister cap modelled after the SolidWorks tutorial:
 * a Ø63 × 22 mm cup with a 4 mm wall and a 3 mm closed floor, 13 vertical
 * Ø4 mm grip ribs on the outside, a coarse right-triangle internal thread
 * (pitch 5 mm, ridge 1.5 × 2 mm) on the Ø55 mm bore, a Ø13 mm centring boss
 * with a 1.5 mm wall inside the floor, and a breakaway support ring around
 * the boss with 8 slots so it can be snapped off after printing.
 */
export type PrintedCapPart = 'body' | 'support'

export const PRINTED_CAP_DEFAULTS: Record<string, number> = {
  capDiameter: 63,
  capHeight: 22,
  capWall: 4,
  capFloor: 3,
  threadPitch: 5,
  threadLength: 20,
  threadDepth: 1.5,
  capThreadWidth: 2,
  capRibs: 13,
  capRibDiameter: 4,
  capBossDiameter: 13,
  capBossWall: 1.5,
  capBossHeight: 6,
  capSupportWall: 0.75,
  capSupportSlots: 8,
  capSupportSlotWidth: 2,
}

export interface PrintedCapSpec {
  diameter: number
  radius: number
  height: number
  wall: number
  floor: number
  innerRadius: number
  threadPitch: number
  threadLength: number
  threadDepth: number
  threadWidth: number
  threadStart: number
  threadEnd: number
  ribCount: number
  ribDiameter: number
  ribRadius: number
  bossDiameter: number
  bossRadius: number
  bossWall: number
  bossInnerRadius: number
  bossHeight: number
  bossTop: number
  supportWall: number
  supportInnerRadius: number
  supportOuterRadius: number
  supportBottom: number
  supportTop: number
  supportHeight: number
  supportSlots: number
  supportSlotWidth: number
}

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(Math.max(min, value), Math.max(min, max)) : fallback

/** Clean, mutually consistent dimensions in millimetres. */
export function printedCapSpec(params: Record<string, number>): PrintedCapSpec {
  const p = { ...PRINTED_CAP_DEFAULTS, ...params }
  const diameter = clamp(p.capDiameter, 24, 180, 63)
  const radius = diameter / 2
  const height = clamp(p.capHeight, 10, 120, 22)
  const wall = clamp(p.capWall, 1.4, Math.min(radius * 0.35, 30), 4)
  const floor = clamp(p.capFloor, 1, Math.min(height * 0.5, 20), 3)
  const innerRadius = Math.max(1.5, radius - wall)

  const threadPitch = clamp(p.threadPitch, 1, 15, 5)
  const threadWidth = clamp(p.capThreadWidth, 0.4, Math.min(threadPitch * 0.85, 10), 2)
  const threadLength = clamp(p.threadLength, 0, Math.max(0.5, height - 0.5), 20)
  const threadDepth = clamp(p.threadDepth, 0.3, Math.min(wall * 0.85, innerRadius * 0.45, 6), 1.5)
  const threadStart = Math.max(0.05, height - threadLength)
  const threadEnd = Math.max(threadStart + 0.05, height - 0.15)

  const ribCount = Math.round(clamp(p.capRibs, 0, 36, 13))
  const maxRib = Math.max(0.5, Math.min(radius * 0.35, 10))
  const ribDiameter = clamp(p.capRibDiameter, 0, maxRib, 4)
  const ribRadius = ribDiameter / 2

  const bossDiameter = clamp(p.capBossDiameter, 4, Math.max(4.5, innerRadius * 1.7), 13)
  const bossRadius = bossDiameter / 2
  const bossWall = clamp(p.capBossWall, 0.4, Math.max(0.5, bossRadius - 0.5), 1.5)
  const bossInnerRadius = Math.max(0.4, bossRadius - bossWall)
  const bossHeight = clamp(p.capBossHeight, 1, Math.max(1, height - floor - 1), 6)
  const bossTop = floor + bossHeight

  const supportWall = clamp(p.capSupportWall, 0.3, 5, 0.75)
  // A 0.15 mm clearance keeps the breakaway support a separate printable
  // shell instead of coincident faces touching the boss wall.
  const supportInnerRadius = bossRadius + 0.15
  const supportOuterRadius = bossRadius + supportWall
  const supportBottom = bossTop
  const supportTop = height
  const supportHeight = Math.max(0.2, supportTop - supportBottom)
  const supportSlots = Math.round(clamp(p.capSupportSlots, 0, 16, 8))
  const supportSlotWidth = clamp(p.capSupportSlotWidth, 0.3, Math.min(bossRadius * 0.9, 8), 2)

  return {
    diameter, radius, height, wall, floor, innerRadius,
    threadPitch, threadLength, threadDepth, threadWidth, threadStart, threadEnd,
    ribCount, ribDiameter, ribRadius,
    bossDiameter, bossRadius, bossWall, bossInnerRadius, bossHeight, bossTop,
    supportWall, supportInnerRadius, supportOuterRadius,
    supportBottom, supportTop, supportHeight, supportSlots, supportSlotWidth,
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

/** Solid of revolution of a closed (radius, height) profile, outward-wound. */
function revolved(profile: Vector2[], segments = 96): BufferGeometry {
  const solid = new LatheGeometry(profile, segments)
  const position = solid.getAttribute('position')
  const index = solid.getIndex()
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
  solid.computeVertexNormals()
  return solid
}

function subtract(base: BufferGeometry, cutters: BufferGeometry[]): BufferGeometry {
  if (!cutters.length) return base
  const merged = mergeTriangles(cutters)
  for (const cutter of cutters) cutter.dispose()
  const result = evaluator.evaluate(brush(base), brush(merged), SUBTRACTION).geometry
  merged.dispose()
  result.computeVertexNormals()
  result.computeBoundingBox()
  result.computeBoundingSphere()
  return result
}

function unite(base: BufferGeometry, additions: BufferGeometry[]): BufferGeometry {
  if (!additions.length) return base
  let result = base
  // Union one addition at a time so no single brush contains overlapping
  // shells of its own (which would leave internal seams in the STL).
  for (const addition of additions) {
    result = evaluator.evaluate(brush(result), brush(addition), ADDITION).geometry
    addition.dispose()
  }
  result.computeVertexNormals()
  result.computeBoundingBox()
  result.computeBoundingSphere()
  return result
}

/**
 * Sweeps a closed profile (radial offset, axial offset) around a helix.
 * The triangle profile (-depth, 0), (+depth, 0), (+depth, -width) gives the
 * coarse sawtooth ridge on the video: 1.5 mm into the bore and a 2 mm wide
 * vertical flank. Vertices are clamped to the cap height so the thread never
 * pokes through the floor or above the open rim.
 */
export function helicalRidgeFromProfile(
  profile: Array<[number, number]>,
  options: {
    helixRadius: number
    from: number
    to: number
    pitch: number
    minY?: number
    maxY?: number
    stepsPerTurn?: number
  },
): BufferGeometry {
  const { helixRadius, from, to, pitch } = options
  const minY = options.minY ?? 0.02
  const maxY = options.maxY ?? 1e6
  const perTurn = options.stepsPerTurn ?? 72
  const span = Math.max(0.05, to - from)
  const turns = Math.max(0.08, span / Math.max(0.2, pitch))
  const steps = Math.max(12, Math.ceil(turns * perTurn))
  const count = profile.length
  const ringPoints: number[][] = []

  for (let step = 0; step <= steps; step += 1) {
    const progress = step / steps
    const angle = progress * turns * Math.PI * 2
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const y = from + progress * span
    for (const [dr, dy] of profile) {
      const r = Math.max(0.2, helixRadius + dr)
      const py = Math.min(maxY, Math.max(minY, y + dy))
      ringPoints.push([cos * r, py, sin * r])
    }
  }

  const triangles: number[][][] = []
  for (let step = 0; step < steps; step += 1) {
    for (let edge = 0; edge < count; edge += 1) {
      const next = (edge + 1) % count
      const a = ringPoints[step * count + edge]
      const b = ringPoints[step * count + next]
      const c = ringPoints[(step + 1) * count + next]
      const d = ringPoints[(step + 1) * count + edge]
      triangles.push([a, b, c], [a, c, d])
    }
  }
  const startRing = ringPoints.slice(0, count)
  const endRing = ringPoints.slice(steps * count, steps * count + count)
  for (let i = 1; i < count - 1; i += 1) {
    triangles.push([startRing[0], startRing[i + 1], startRing[i]])
    triangles.push([endRing[0], endRing[i], endRing[i + 1]])
  }

  let volume = 0
  for (const [a, b, c] of triangles) {
    volume += (
      a[0] * (b[1] * c[2] - b[2] * c[1]) -
      a[1] * (b[0] * c[2] - b[2] * c[0]) +
      a[2] * (b[0] * c[1] - b[1] * c[0])
    )
  }
  const positions = new Float32Array(triangles.length * 9)
  triangles.forEach((triangle, triIndex) => {
    const order = volume < 0 ? [triangle[0], triangle[2], triangle[1]] : triangle
    for (let v = 0; v < 3; v += 1) {
      positions[(triIndex * 3 + v) * 3] = order[v][0]
      positions[(triIndex * 3 + v) * 3 + 1] = order[v][1]
      positions[(triIndex * 3 + v) * 3 + 2] = order[v][2]
    }
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

/** Internal thread ridge of the cap, ready to sit on the Ø55 mm bore. */
export function buildCapThread(params: Record<string, number>): BufferGeometry {
  const s = printedCapSpec(params)
  const depth = s.threadDepth
  const width = s.threadWidth
  return helicalRidgeFromProfile(
    [[-depth, 0], [depth, 0], [depth, -width]],
    {
      helixRadius: s.innerRadius,
      from: s.threadStart,
      to: s.threadEnd,
      pitch: s.threadPitch,
      minY: 0.02,
      maxY: s.height - 0.02,
    },
  )
}

function buildCapBody(s: PrintedCapSpec): BufferGeometry {
  const axis = 0.001
  const profile: Vector2[] = [
    new Vector2(axis, 0),
    new Vector2(s.radius, 0),
    new Vector2(s.radius, s.height),
    new Vector2(s.innerRadius, s.height),
    new Vector2(s.innerRadius, s.floor),
    new Vector2(s.bossRadius, s.floor),
    new Vector2(s.bossRadius, s.bossTop),
    new Vector2(s.bossInnerRadius, s.bossTop),
    new Vector2(s.bossInnerRadius, s.floor),
    new Vector2(axis, s.floor),
    new Vector2(axis, 0),
  ]
  let body = revolved(profile, 112)

  const additions: BufferGeometry[] = []
  if (s.ribCount > 0 && s.ribRadius > 0.05) {
    const ribHeight = Math.max(0.1, s.height - 0.04)
    for (let i = 0; i < s.ribCount; i += 1) {
      const angle = (i / s.ribCount) * Math.PI * 2
      const rib = new CylinderGeometry(s.ribRadius, s.ribRadius, ribHeight, 20)
      rib.translate(Math.cos(angle) * s.radius, s.height / 2, Math.sin(angle) * s.radius)
      additions.push(rib)
    }
  }

  if (s.threadLength > 0.2 && s.threadDepth > 0.05) {
    // The ridge overlaps the bore wall on purpose, so union gives one closed
    // printable shell. Merging it as a second overlapping shell left hidden
    // faces inside the cap and made slicers report the STL as damaged.
    additions.push(buildCapThread({
      capDiameter: s.diameter,
      capHeight: s.height,
      capWall: s.wall,
      capFloor: s.floor,
      threadPitch: s.threadPitch,
      threadLength: s.threadLength,
      threadDepth: s.threadDepth,
      capThreadWidth: s.threadWidth,
      capBossDiameter: s.bossDiameter,
      capBossWall: s.bossWall,
      capBossHeight: s.bossHeight,
    }))
  }
  if (additions.length) body = unite(body, additions)
  body.computeVertexNormals()
  body.computeBoundingBox()
  body.computeBoundingSphere()
  return body
}

function buildSupportRing(s: PrintedCapSpec): BufferGeometry {
  const y0 = s.supportBottom
  const y1 = s.supportTop
  const ring = revolved([
    new Vector2(s.supportInnerRadius, y0),
    new Vector2(s.supportOuterRadius, y0),
    new Vector2(s.supportOuterRadius, y1),
    new Vector2(s.supportInnerRadius, y1),
    new Vector2(s.supportInnerRadius, y0),
  ], 96)
  if (s.supportSlots <= 0) return ring

  const cutters: BufferGeometry[] = []
  const margin = Math.max(0.6, s.supportWall)
  const radialLength = (s.supportOuterRadius - s.supportInnerRadius) + margin * 2
  const centerRadius = (s.supportOuterRadius + s.supportInnerRadius) / 2
  // Leave a thin sacrificial membrane at the bottom so the eight breakaway
  // segments still form one connected mesh for STL export and handling.
  const bridge = Math.min(0.35, Math.max(0.15, s.supportHeight * 0.12))
  const cutBottom = y0 + bridge
  const height = y1 + 1 - cutBottom
  const cutCenterY = (cutBottom + y1 + 1) / 2
  for (let i = 0; i < s.supportSlots; i += 1) {
    const angle = ((i + 0.5) / s.supportSlots) * Math.PI * 2
    const cutter = new BoxGeometry(radialLength, height, s.supportSlotWidth)
    cutter.rotateY(-angle)
    cutter.translate(Math.cos(angle) * centerRadius, cutCenterY, -Math.sin(angle) * centerRadius)
    cutters.push(cutter)
  }
  return subtract(ring, cutters)
}

export function buildPrintedCap(params: Record<string, number>, part: PrintedCapPart = 'body'): BufferGeometry {
  const s = printedCapSpec(params)
  const geometry = repairForExport(part === 'support' ? buildSupportRing(s) : buildCapBody(s))
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}
