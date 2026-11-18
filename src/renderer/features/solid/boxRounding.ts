import { Box3, BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2, Vector3 } from 'three'
import { mergeVertices, RoundedBoxGeometry } from 'three-stdlib'
import { repairForExport } from '../mesh/repair'

/**
 * Rounding all twelve edges of a box is a well-defined solid, so it does not
 * need a boolean at all. A boolean at those corners is exactly where
 * `three-bvh-csg` produced overlapping cutters: the result had duplicate facets
 * and long spikes at every corner. These builders return the exact solid.
 */

/** Exact box with a flat 45° bevel of `size` on every edge and corner. */
export function beveledBoxGeometry(width: number, height: number, depth: number, size: number): BufferGeometry {
  const a = width / 2
  const b = height / 2
  const c = depth / 2
  const t = Math.max(1e-4, Math.min(size, Math.min(a, b, c) * 0.9))
  const planes: Array<{ n: Vector3; d: number }> = []
  const add = (x: number, y: number, z: number, offset: number) => {
    const n = new Vector3(x, y, z).normalize()
    planes.push({ n, d: offset })
  }
  // The six box faces move inward by the bevel.
  add(1, 0, 0, a); add(-1, 0, 0, a)
  add(0, 1, 0, b); add(0, -1, 0, b)
  add(0, 0, 1, c); add(0, 0, -1, c)
  // Twelve edge bevels.
  for (const sx of [1, -1]) for (const sy of [1, -1]) add(sx, sy, 0, (a + b) / Math.SQRT2 - t)
  for (const sx of [1, -1]) for (const sz of [1, -1]) add(sx, 0, sz, (a + c) / Math.SQRT2 - t)
  for (const sy of [1, -1]) for (const sz of [1, -1]) add(0, sy, sz, (b + c) / Math.SQRT2 - t)
  // Eight corner cuts.
  for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) {
    add(sx, sy, sz, (a + b + c - t) / Math.sqrt(3))
  }

  // Vertices are intersections of three planes that satisfy every plane.
  const vertices: Vector3[] = []
  const keys = new Set<string>()
  const planesAt = new Map<number, number[]>()
  for (let i = 0; i < planes.length; i += 1) {
    for (let j = i + 1; j < planes.length; j += 1) {
      for (let k = j + 1; k < planes.length; k += 1) {
        const p = planes[i].n
        const q = planes[j].n
        const r = planes[k].n
        const det = p.x * (q.y * r.z - q.z * r.y) - p.y * (q.x * r.z - q.z * r.x) + p.z * (q.x * r.y - q.y * r.x)
        if (Math.abs(det) < 1e-9) continue
        // Cramer's rule.
        const dx = planes[i].d * (q.y * r.z - q.z * r.y) - p.y * (planes[j].d * r.z - q.z * planes[k].d) + p.z * (planes[j].d * r.y - q.y * planes[k].d)
        const dy = p.x * (planes[j].d * r.z - q.z * planes[k].d) - planes[i].d * (q.x * r.z - q.z * r.x) + p.z * (q.x * planes[k].d - planes[j].d * r.x)
        const dz = p.x * (q.y * planes[k].d - planes[j].d * r.y) - p.y * (q.x * planes[k].d - planes[j].d * r.x) + planes[i].d * (q.x * r.y - q.y * r.x)
        const point = new Vector3(dx / det, dy / det, dz / det)
        let inside = true
        for (let m = 0; m < planes.length; m += 1) {
          if (planes[m].n.dot(point) > planes[m].d + 1e-6) { inside = false; break }
        }
        if (!inside) continue
        const key = `${Math.round(point.x * 1e5)}:${Math.round(point.y * 1e5)}:${Math.round(point.z * 1e5)}`
        if (keys.has(key)) continue
        keys.add(key)
        vertices.push(point)
      }
    }
  }
  for (let m = 0; m < planes.length; m += 1) {
    const plane = planes[m]
    const onPlane: number[] = []
    for (let index = 0; index < vertices.length; index += 1) {
      if (Math.abs(plane.n.dot(vertices[index]) - plane.d) < 1e-5) onPlane.push(index)
    }
    if (onPlane.length >= 3) planesAt.set(m, onPlane)
  }

  const positions: number[] = []
  const push = (point: Vector3) => { positions.push(point.x, point.y, point.z) }
  for (const [planeIndex, ring] of planesAt) {
    const normal = planes[planeIndex].n
    const centre = ring.reduce((sum, index) => sum.add(vertices[index]), new Vector3()).multiplyScalar(1 / ring.length)
    // Order the face polygon around its normal.
    const u = new Vector3(1, 0, 0)
    if (Math.abs(normal.x) > 0.9) u.set(0, 1, 0)
    u.crossVectors(normal, u).normalize()
    const v = new Vector3().crossVectors(normal, u)
    ring.sort((left, right) => {
      const a1 = Math.atan2(vertices[left].clone().sub(centre).dot(v), vertices[left].clone().sub(centre).dot(u))
      const a2 = Math.atan2(vertices[right].clone().sub(centre).dot(v), vertices[right].clone().sub(centre).dot(u))
      return a1 - a2
    })
    for (let index = 1; index < ring.length - 1; index += 1) {
      const a = vertices[ring[0]]
      const b = vertices[ring[index]]
      const d = vertices[ring[index + 1]]
      const cross = b.clone().sub(a).cross(d.clone().sub(a))
      if (cross.dot(normal) >= 0) {
        push(a); push(b); push(d)
      } else {
        push(a); push(d); push(b)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

/** Exact box with a roundover of `radius` on every edge and corner. */
export function roundedBoxGeometry(width: number, height: number, depth: number, radius: number): BufferGeometry {
  const r = Math.max(1e-4, Math.min(radius, Math.min(width, height, depth) * 0.45))
  const geometry = new RoundedBoxGeometry(width, height, depth, 6, r)
  geometry.computeVertexNormals()
  return geometry
}

/**
 * When a command selects exactly the twelve edges of an axis-aligned box, the
 * rounded/chamfered solid is exact and needs no boolean. Returns null for any
 * other selection, so the generic path still runs.
 */
export function analyticBoxRounding(
  edges: Array<{ points: Vector3[]; loop: boolean }>,
  kind: 'fillet' | 'chamfer',
  size: number,
  allow = true,
  treat?: EdgeTreat,
): BufferGeometry | null {
  // The builder only knows the outer box: never hand it a hollow part.
  if (!allow) return null
  if (edges.length !== 12) return null
  const lengths: number[] = []
  const min = new Vector3(Infinity, Infinity, Infinity)
  const max = new Vector3(-Infinity, -Infinity, -Infinity)
  const endpointUse = new Map<string, number>()
  for (const edge of edges) {
    if (edge.loop || edge.points.length !== 2) return null
    const [a, b] = edge.points
    const delta = b.clone().sub(a)
    // Each edge must run along one axis.
    const axes = [Math.abs(delta.x), Math.abs(delta.y), Math.abs(delta.z)]
    if (axes.filter((value) => value > 1e-4).length !== 1) return null
    lengths.push(delta.length())
    for (const point of [a, b]) {
      min.min(point)
      max.max(point)
      const key = `${Math.round(point.x * 1e4)}:${Math.round(point.y * 1e4)}:${Math.round(point.z * 1e4)}`
      endpointUse.set(key, (endpointUse.get(key) ?? 0) + 1)
    }
  }
  // A box corner is shared by exactly three of its twelve edges.
  for (const count of endpointUse.values()) if (count !== 3) return null
  if (endpointUse.size !== 8) return null
  const width = max.x - min.x
  const height = max.y - min.y
  const depth = max.z - min.z
  if (!(width > 0 && height > 0 && depth > 0)) return null
  const dimensions = [width, height, depth].sort((left, right) => left - right)
  const sortedLengths = [...lengths].sort((left, right) => left - right)
  const expected = [dimensions[0], dimensions[0], dimensions[0], dimensions[0],
    dimensions[1], dimensions[1], dimensions[1], dimensions[1],
    dimensions[2], dimensions[2], dimensions[2], dimensions[2]].sort((left, right) => left - right)
  for (let index = 0; index < 12; index += 1) {
    if (Math.abs(sortedLengths[index] - expected[index]) > Math.max(1e-3, expected[index] * 1e-4)) return null
  }
  // A custom blend (variable radius, asymmetric legs, a conic profile, a
  // reduced corner or a chamfer angle) needs the profile-aware loft: the plain
  // rounded/bevelled builders only know one equal-leg 45°/circle case.
  const custom = Boolean(treat && (treat.variable
    || treat.profile && treat.profile !== 'circular'
    || treat.radius2 !== undefined
    || (treat.reduce ?? 0) > 0
    || treat.keepElements
    || kind === 'chamfer' && treat.angle !== undefined && Math.abs(treat.angle - 45) > 0.01))
  const geometry = custom
    ? partialBoxGeometry(width, height, depth, kind, {
      ...roundedBoxSkin(size),
      ...(treat?.radius2 ? { top: [treat.radius2, treat.radius2, treat.radius2, treat.radius2] as BoxSkinEdges['top'] } : {}),
    }, treat)
    : kind === 'fillet'
      ? roundedBoxGeometry(width, height, depth, size)
      : beveledBoxGeometry(width, height, depth, size)
  if (!geometry) return null
  const centre = new Vector3((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2)
  geometry.translate(centre.x, centre.y, centre.z)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

/* ------------------------------------------------------------------------- *
 * Hollow box: exact lofted shell
 * ------------------------------------------------------------------------- */

/**
 * Radii of the twelve edges of one skin of an axis-aligned box. A zero entry
 * leaves that edge sharp, so any single edge or corner can be treated while its
 * neighbours stay untouched.
 */
export interface BoxSkinEdges {
  /** Top rim: `[xMin, xMax, zMin, zMax]` — the edge between the top face and that side wall. */
  top: [number, number, number, number]
  /** Bottom rim, same side order. */
  bottom: [number, number, number, number]
  /** Vertical corners, in quadrant order used by `ringLoopSides`. */
  vertical: [number, number, number, number]
}

/** A skin with every edge sharp. */
export const sharpBoxSkin = (): BoxSkinEdges => ({
  top: [0, 0, 0, 0],
  bottom: [0, 0, 0, 0],
  vertical: [0, 0, 0, 0],
})

/** A skin with every edge rounded/chamfered by `radius`. */
export const roundedBoxSkin = (radius: number): BoxSkinEdges => ({
  top: [radius, radius, radius, radius],
  bottom: [radius, radius, radius, radius],
  vertical: [radius, radius, radius, radius],
})

/** True when at least one edge of the skin is treated. */
export const boxSkinHasEdges = (edges: BoxSkinEdges): boolean =>
  [...edges.top, ...edges.bottom, ...edges.vertical].some((radius) => radius > 1e-9)

/** Clamp every requested radius to what the box can actually carry. */
const clampBoxSkin = (edges: BoxSkinEdges, limit: number): BoxSkinEdges => {
  const clamp = (radius: number) => Math.max(0, Math.min(radius, limit))
  return {
    top: edges.top.map(clamp) as BoxSkinEdges['top'],
    bottom: edges.bottom.map(clamp) as BoxSkinEdges['bottom'],
    vertical: edges.vertical.map(clamp) as BoxSkinEdges['vertical'],
  }
}

export interface ShellBoxOptions {
  width: number
  height: number
  depth: number
  /** Wall thickness. */
  thickness: number
  /** Fillet radius or chamfer distance of the outside (all edges). */
  size: number
  /** Radius of the cavity edges; defaults to `size`. 0 keeps that skin sharp. */
  innerSize?: number
  /** `sharp` keeps every edge straight (the plain hollow box). */
  kind: 'fillet' | 'chamfer' | 'sharp'
  openTop: boolean
  /**
   * Per-edge treatment of the outside. When present it replaces `size`: only
   * the listed edges are rounded, so marking the top rim leaves the vertical
   * corners sharp.
   */
  outerEdges?: BoxSkinEdges
  /** Per-edge treatment of the cavity; replaces `innerSize` in the same way. */
  innerEdges?: BoxSkinEdges
  /** Treat the outside skin as concave coves (the "inner radius" on the outside). */
  outerCove?: boolean
}

/** Stations per quarter (corner) of one cross-section. */
const SHELL_STATIONS = 6

/**
 * One horizontal section of a box skin with per-edge treatment.
 *
 * `xMin`/`xMax`/`zMin`/`zMax` already include any cap roundover: near the top
 * (or bottom) the selected rim edges pull that side in, exactly as a fillet or
 * chamfer of the horizontal edge does. `corners` is the arc/chamfer size of the
 * four vertical corners in quadrant order (+x+z, −x+z, −x−z, +x−z).
 */
interface BoxRingSides {
  xMin: number
  xMax: number
  zMin: number
  zMax: number
  corners: [number, number, number, number]
  /** Semi-axis of each corner arc along X (asymmetric rounds use a second leg). */
  cornerAx: [number, number, number, number]
  /** Semi-axis of each corner arc along Z. */
  cornerAz: [number, number, number, number]
}

/* ------------------------------------------------------------------------- *
 * Edge blend profiles
 * ------------------------------------------------------------------------- */

/** Cross-section of a rounding: circular, conic (rho / radius) or continuous. */
export type EdgeProfileKind = 'circular' | 'conic' | 'conicRadius' | 'continuous'

/**
 * Extra settings for one rounding/chamfer pass.
 *
 * A fillet is not only "a radius": the same command has to answer whether the
 * radius is constant or changes along the part, whether the two legs are equal
 * or asymmetric, which curve the cross-section follows, and how the corner
 * where three treated edges meet is left.
 */
export interface EdgeTreat {
  /** Second radius: the far end of a variable round, or the second (asymmetric) leg. */
  radius2?: number
  /** Radius grows from the edge size at the bottom to `radius2` at the top. */
  variable?: boolean
  profile?: EdgeProfileKind
  /** Conic discriminant 0.02…0.98; 0.41421 traces a circular arc. */
  rho?: number
  /** Conic apex distance from the edge (mm), used by the `conicRadius` profile. */
  conicRadius?: number
  /** Corner setback (mm): shrinks the blend where three treated edges meet. */
  reduce?: number
  /** Keep the corner sharp instead of blending the three treated edges. */
  keepElements?: boolean
  /** Chamfer angle (degrees, 1…89) between the bevel and one face. */
  angle?: number
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value))

/**
 * Exponent of the blend family `u^n + v^n = 1`, measured from the arc centre.
 *
 * `n = 1` is the straight chamfer, `n = 2` the circular arc, and larger values
 * a fuller conic that keeps more material at the corner. This is the family a
 * conic discriminant asks for: 0.5 is the circle, below it flattens toward the
 * chamfer, above it fills out toward the sharp corner.
 */
const blendExponent = (treat: EdgeTreat | undefined, leg = 1): number => {
  const profile = treat?.profile ?? 'circular'
  if (profile === 'continuous') return 2.4
  if (profile === 'conicRadius') {
    const apex = Math.max(0.05, Math.min(0.69, (treat?.conicRadius ?? leg * 0.4142) / Math.max(1e-6, leg)))
    // Distance from the corner to the middle of the curve, in leg lengths.
    const closeness = Math.max(0.02, 1 - apex / Math.SQRT2)
    return Math.max(1.05, Math.min(8, (2 * Math.log(Math.SQRT1_2)) / Math.log(closeness)))
  }
  if (profile === 'conic') {
    const rho = Math.max(0.05, Math.min(0.95, treat?.rho ?? 0.5))
    return rho <= 0.5 ? 1 + 2 * rho : 2 + (rho - 0.5) * 8
  }
  return 2
}

/** Conic discriminant equivalent to an apex distance, measured from the edge. */
export function rhoFromConicRadius(conicRadius: number, leg: number): number {
  if (!(leg > 1e-9)) return 0.5
  const exponent = blendExponent({ profile: 'conicRadius', conicRadius }, leg)
  return exponent <= 2 ? (exponent - 1) / 2 : 0.5 + (exponent - 2) / 8
}

/**
 * Point on the unit corner blend: `(1, 0)` on the first face and `(0, 1)` on
 * the other, measured from the arc centre. Every profile shares those two
 * tangencies, so the loft stays one closed surface whichever curve is picked.
 */
export function edgeProfilePoint(t: number, treat?: EdgeTreat, leg = 1): [number, number] {
  const s = clamp01(t)
  const n = blendExponent(treat, leg)
  if (n === 1) return [1 - s, s]
  const phi = (s * Math.PI) / 2
  return [Math.cos(phi) ** (2 / n), Math.sin(phi) ** (2 / n)]
}

/** First coordinate of the blend at the second coordinate `v`. */
const profileU = (v: number, treat?: EdgeTreat, leg = 1): number => {
  const value = clamp01(v)
  const n = blendExponent(treat, leg)
  if (n === 1) return 1 - value
  return (1 - value ** n) ** (1 / n)
}

/**
 * How far a side is pulled in at `distance` from the cap, for a blend whose two
 * legs are `legDepth` (into the face) and `legFace` (along the face).
 */
export function capInsetProfile(legDepth: number, legFace: number, distance: number, round: boolean, treat?: EdgeTreat): number {
  if (!(legDepth > 1e-9)) return 0
  const d = Math.max(0, Math.min(legDepth, distance))
  if (!round) return Math.max(0, legFace * (1 - d / legDepth))
  return legFace * (1 - profileU(1 - d / legDepth, treat, legDepth))
}

/** How high the blend rises at `distance` from the cap. */
export const capCurve = (radius: number, distance: number, round: boolean, treat?: EdgeTreat): number =>
  radius - capInsetProfile(radius, radius, distance, round, treat)


/**
 * Cross-section contour of a box skin at a given distance from its two caps.
 *
 * The horizontal edge roundover grows as a quarter circle, not linearly: the
 * linear version drew a 45° plane in every vertical section and a "fillet"
 * came out as a chamfer. When all four rim edges of a cap are selected and the
 * vertical corner too, the corner arc shrinks with the cap arc, which is exactly
 * the Minkowski sum of a smaller box and a sphere (a rounded box).
 */
function ringSides(
  edges: BoxSkinEdges,
  halfW: number,
  halfD: number,
  distanceBottom: number,
  distanceTop: number,
  round: boolean,
  treat?: EdgeTreat,
): BoxRingSides {
  const top = edges.top
  const bottom = edges.bottom
  // `variable` grows the rounding from the bottom radius to `radius2` at the
  // top: a section's radius follows its height, and each cap keeps the value
  // that belongs to it.
  const mix = distanceBottom + distanceTop > 1e-9 ? clamp01(distanceBottom / (distanceBottom + distanceTop)) : 0
  const second = treat?.radius2 !== undefined && treat.radius2 > 1e-9 ? treat.radius2 : null
  const effective = (radius: number) => (treat?.variable && second ? radius + (second - radius) * mix : radius)
  // A fillet has equal legs; an asymmetric one runs `radius2` into the face and
  // the edge size along it. A chamfer uses the same pair as its two distances,
  // or derives the second distance from its angle when no distance is given.
  const tanAngle = Math.tan((Math.max(1, Math.min(89, treat?.angle ?? 45)) * Math.PI) / 180)
  const depthOf = (radius: number) => {
    if (second) return effective(second)
    if (!round && treat?.angle !== undefined) return effective(radius) * tanAngle
    return effective(radius)
  }
  const inset = (radius: number, distance: number) => capInsetProfile(depthOf(radius), effective(radius), distance, round, treat)
  const xMin = -halfW + Math.max(inset(top[0], distanceTop), inset(bottom[0], distanceBottom))
  const xMax = halfW - Math.max(inset(top[1], distanceTop), inset(bottom[1], distanceBottom))
  const zMin = -halfD + Math.max(inset(top[2], distanceTop), inset(bottom[2], distanceBottom))
  const zMax = halfD - Math.max(inset(top[3], distanceTop), inset(bottom[3], distanceBottom))
  const allTop = top.every((radius) => radius > 1e-9)
  const allBottom = bottom.every((radius) => radius > 1e-9)
  const topRadius = Math.max(...top)
  const bottomRadius = Math.max(...bottom)
  const capLimit = Math.min(
    allTop && distanceTop < topRadius ? capCurve(depthOf(topRadius), distanceTop, round, treat) : Infinity,
    allBottom && distanceBottom < bottomRadius ? capCurve(depthOf(bottomRadius), distanceBottom, round, treat) : Infinity,
  )
  const corner = (radius: number) => {
    if (!(radius > 1e-9)) return 0
    // A rounded box keeps the vertical arc and the cap arc on one sphere: the
    // corner value shrinks with the cap instead of overshooting the pulled-in
    // side. With only some rim edges selected the full corner radius is valid
    // (the arc stays tangent to the pulled-in side).
    let value = Math.min(effective(radius), capLimit)
    // A reduced rounding keeps a small flat where the cap blend and the corner
    // blend meet, and "keep elements" keeps the original corner point instead.
    if (treat?.keepElements && (allTop || allBottom)) value = 0
    else if ((treat?.reduce ?? 0) > 0) value = Math.max(0, value - treat!.reduce!)
    return Math.max(0, Math.min(value, Math.min(xMax - xMin, zMax - zMin) / 2))
  }
  const cornerAz = (radius: number) => {
    if (!(radius > 1e-9)) return 0
    if (treat?.keepElements && (allTop || allBottom)) return 0
    let value = Math.min(second ? effective(second) : effective(radius) * (!round && treat?.angle !== undefined ? tanAngle : 1), capLimit)
    if ((treat?.reduce ?? 0) > 0) value = Math.max(0, value - treat!.reduce!)
    return Math.max(0, Math.min(value, Math.min(xMax - xMin, zMax - zMin) / 2))
  }
  // +x+z, −x+z, −x−z, +x−z — the order `ringLoopSides` walks.
  const order = [edges.vertical[3], edges.vertical[1], edges.vertical[0], edges.vertical[2]] as const
  return {
    xMin,
    xMax,
    zMin,
    zMax,
    corners: order.map(corner) as BoxRingSides['corners'],
    cornerAx: order.map(corner) as BoxRingSides['cornerAx'],
    cornerAz: order.map(cornerAz) as BoxRingSides['cornerAz'],
  }
}

/** One closed cross-section contour, always with the same number of stations. */
function uniqueLoop(loop: Vector2[]): Vector2[] {
  const points: Vector2[] = []
  for (const point of loop) {
    const previous = points[points.length - 1]
    if (previous && Math.abs(previous.x - point.x) < 1e-6 && Math.abs(previous.y - point.y) < 1e-6) continue
    points.push(point)
  }
  const first = points[0]
  const last = points[points.length - 1]
  if (points.length > 1 && first && last && Math.abs(first.x - last.x) < 1e-6 && Math.abs(first.y - last.y) < 1e-6) points.pop()
  return points
}

/** A plain rectangular section, four points: used for an untouched skin. */
function rectLoop(ring: BoxRingSides): Vector2[] {
  return [
    new Vector2(ring.xMax, ring.zMax),
    new Vector2(ring.xMin, ring.zMax),
    new Vector2(ring.xMin, ring.zMin),
    new Vector2(ring.xMax, ring.zMin),
  ]
}

/**
 * One closed contour, with `steps + 1` stations per corner so every height can
 * be stitched to the next. A sharp corner emits the same point repeatedly; the
 * weld/degenerate pass drops the collapsed quads, which is what lets one skin
 * mix rounded and sharp corners.
 */
function ringLoopSides(ring: BoxRingSides, steps: number, round: boolean, treat?: EdgeTreat): Vector2[] {
  const quadrants = [
    { cx: ring.xMax - ring.cornerAx[0], cz: ring.zMax - ring.cornerAz[0], ax: ring.cornerAx[0], az: ring.cornerAz[0], start: 0 },
    { cx: ring.xMin + ring.cornerAx[1], cz: ring.zMax - ring.cornerAz[1], ax: ring.cornerAx[1], az: ring.cornerAz[1], start: Math.PI / 2 },
    { cx: ring.xMin + ring.cornerAx[2], cz: ring.zMin + ring.cornerAz[2], ax: ring.cornerAx[2], az: ring.cornerAz[2], start: Math.PI },
    { cx: ring.xMax - ring.cornerAx[3], cz: ring.zMin + ring.cornerAz[3], ax: ring.cornerAx[3], az: ring.cornerAz[3], start: (3 * Math.PI) / 2 },
  ]
  const points: Vector2[] = []
  for (const quadrant of quadrants) {
    const { cx, cz, ax, az, start } = quadrant
    const cos = Math.cos(start)
    const sin = Math.sin(start)
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps
      // Circular, conic or continuous curvature: the point runs from the first
      // face to the second along the chosen profile. A chamfer is the straight
      // cut between the same two tangent points.
      const [u, v] = round ? edgeProfilePoint(t, treat, Math.max(ax, az)) : [1 - t, t]
      points.push(new Vector2(cx + u * ax * cos - v * ax * sin, cz + v * az * cos + u * az * sin))
    }
  }
  return points
}

/**
 * Build a hollow, optionally open-top box exactly by lofting its cross-section.
 *
 * `three-bvh-csg` tore this shape apart: with the default wall thickness equal
 * to the rounding radius the cavity wall is exactly tangent to the outer
 * roundover, and the boolean left hundreds of open edges (black spikes and no
 * detectable edge to select). Lofting the two rounded rectangles and stitching
 * them through the top ring is a closed manifold by construction, and every one
 * of the 24 edges stays a clean, pickable line.
 */
export function loftedShellGeometry(options: ShellBoxOptions): BufferGeometry | null {
  const { width, height, depth, thickness, kind, openTop } = options
  if (!(width > 0 && height > 0 && depth > 0) || !(thickness > 1e-4)) return null
  const halfW = width / 2
  const halfD = depth / 2
  const bottom = -height / 2
  const top = height / 2
  const smallest = Math.min(width, height, depth)
  const round = kind === 'fillet'
  const steps = round ? SHELL_STATIONS : 4
  const sharp = kind === 'sharp'
  if (!(width > thickness * 2.05) || !(depth > thickness * 2.05)) return null
  const floor = openTop ? thickness * 2 : thickness
  if (!(height > floor + thickness + 1e-3)) return null
  const innerW = width - thickness * 2
  const innerD = depth - thickness * 2
  const innerBottom = bottom + floor
  // A per-edge selection replaces the old whole-skin radius: only the listed
  // edges are treated, so marking the top rim leaves the vertical corners
  // sharp. `sharp` ignores radii entirely (the plain hollow box).
  const askedOuter = sharp ? 0 : Math.max(0, options.size)
  const askedInner = sharp ? 0 : Math.max(0, options.innerSize ?? askedOuter)
  const coveOuter = !sharp && options.outerCove === true
  const outerLimit = coveOuter
    ? Math.max(1e-4, Math.min(smallest * 0.45, thickness * 0.9))
    : Math.max(1e-4, smallest * 0.45)
  const outerEdges = sharp
    ? sharpBoxSkin()
    : clampBoxSkin(
      options.outerEdges ?? (askedOuter > 1e-6 ? roundedBoxSkin(askedOuter) : sharpBoxSkin()),
      outerLimit,
    )
  const innerEdges = sharp
    ? sharpBoxSkin()
    : clampBoxSkin(
      options.innerEdges ?? (askedInner > 1e-6 ? roundedBoxSkin(askedInner) : sharpBoxSkin()),
      Math.max(1e-4, Math.min(innerW, innerD, top - innerBottom) * 0.45),
    )
  const outerTreated = boxSkinHasEdges(outerEdges)
  const innerTreated = boxSkinHasEdges(innerEdges)
  const outerCove = coveOuter && outerTreated
  // Both skins rounded on the same rim would meet in a knife edge; only then
  // does the cavity run through the top face. A partial rim keeps the top ring.
  const outerTopRadius = Math.max(...outerEdges.top)
  const innerTopRadius = Math.max(...innerEdges.top)
  const rimWidth = thickness - (outerTopRadius + innerTopRadius)
  const innerTopPlane = openTop
    ? (outerEdges.top.every((radius) => radius > 1e-9)
      && innerEdges.top.every((radius) => radius > 1e-9)
      && rimWidth <= 0.05
      ? top + innerTopRadius * 3
      : top)
    : top - thickness
  if (!(innerTopPlane > innerBottom + 1e-3)) return null

  // Sampling heights: both cap roundovers and both cavity transitions must sit
  // on a slice, otherwise the arc would be a single slanted quad.
  const heights: number[] = [bottom, top, innerBottom, innerTopPlane, (bottom + top) / 2]
  const addArc = (from: number, to: number) => {
    for (let step = 0; step <= steps; step += 1) heights.push(from + ((to - from) * step) / steps)
  }
  const addSkinArcs = (mask: BoxSkinEdges, low: number, high: number) => {
    const radii = [...mask.top, ...mask.bottom].filter((radius) => radius > 1e-9)
    const unique = [...new Set(radii.map((radius) => Math.round(radius * 1e5) / 1e5))]
    for (const radius of unique) {
      addArc(low, Math.min(high, low + radius))
      addArc(Math.max(low, high - radius), high)
    }
  }
  addSkinArcs(outerEdges, bottom, top)
  // The cavity's top roundover needs its own slices on an open tray too:
  // without them the arc collapsed to one straight line and a fillet came out
  // as a 45° chamfer (or nothing at all on the inner top edge).
  addSkinArcs(innerEdges, innerBottom, innerTopPlane)
  const seen = new Set<number>()
  const ys: number[] = []
  for (const value of heights.map((y) => Math.min(top, Math.max(bottom, y))).sort((a, b) => a - b)) {
    const key = Math.round(value * 1e5)
    if (seen.has(key)) continue
    seen.add(key)
    ys.push(value)
  }

  const outerLoops: Vector2[][] = []
  const innerLoops: Array<Vector2[] | null> = []
  for (const y of ys) {
    const outerRing = outerCove ? null : ringSides(outerEdges, halfW, halfD, y - bottom, top - y, round)
    const outer = outerCove
      ? coveRing(outerEdges, halfW, halfD, bottom, top, y, round, steps, {
        innerHalfW: innerW / 2,
        innerHalfD: innerD / 2,
      })
      : outerTreated
        ? ringLoopSides(outerRing!, steps, round)
        : rectLoop(outerRing!)
    outerLoops.push(outer)
    if (y < innerBottom - 1e-6 || y > innerTopPlane + 1e-6) {
      innerLoops.push(null)
      continue
    }
    const inner = ringSides(innerEdges, innerW / 2, innerD / 2, y - innerBottom, innerTopPlane - y, round)
    // Thinner-than-radius walls would poke the cavity out through the roundover;
    // keeping the section inside the outer contour keeps the loft a manifold.
    // A coved outer loop only removes material, so the nominal outline is a safe
    // bound for the cavity.
    const bounds = outerRing ?? { xMin: -halfW, xMax: halfW, zMin: -halfD, zMax: halfD }
    const xMin = Math.max(inner.xMin, bounds.xMin)
    const xMax = Math.min(inner.xMax, bounds.xMax)
    const zMin = Math.max(inner.zMin, bounds.zMin)
    const zMax = Math.min(inner.zMax, bounds.zMax)
    if (!(xMax - xMin > 1e-4) || !(zMax - zMin > 1e-4)) return null
    const cornerLimit = Math.min(xMax - xMin, zMax - zMin) / 2
    const clamped: BoxRingSides = {
      xMin,
      xMax,
      zMin,
      zMax,
      corners: inner.corners.map((corner) => Math.min(corner, cornerLimit)) as BoxRingSides['corners'],
      cornerAx: inner.cornerAx.map((corner) => Math.min(corner, cornerLimit)) as BoxRingSides['cornerAx'],
      cornerAz: inner.cornerAz.map((corner) => Math.min(corner, cornerLimit)) as BoxRingSides['cornerAz'],
    }
    innerLoops.push(innerTreated ? ringLoopSides(clamped, steps, round) : rectLoop(clamped))
  }

  const positions: number[] = []
  const push = (point: Vector2, y: number) => { positions.push(point.x, y, point.y) }
  const strip = (low: Vector2[], high: Vector2[], yLow: number, yHigh: number, flip: boolean) => {
    for (let index = 0; index < low.length; index += 1) {
      const next = (index + 1) % low.length
      if (flip) {
        push(low[index], yLow); push(high[next], yHigh); push(high[index], yHigh)
        push(low[index], yLow); push(low[next], yLow); push(high[next], yHigh)
      } else {
        push(low[index], yLow); push(high[index], yHigh); push(high[next], yHigh)
        push(low[index], yLow); push(high[next], yHigh); push(low[next], yLow)
      }
    }
  }
  const fan = (loop: Vector2[], y: number, up: boolean) => {
    const points = uniqueLoop(loop)
    if (points.length < 3) return
    const centre = points.reduce((sum, point) => sum.add(point), new Vector2()).multiplyScalar(1 / points.length)
    for (let index = 0; index < points.length; index += 1) {
      const next = (index + 1) % points.length
      if (up) { push(centre, y); push(points[next], y); push(points[index], y) }
      else { push(centre, y); push(points[index], y); push(points[next], y) }
    }
  }
  const annulus = (outer: Vector2[], inner: Vector2[], y: number, up: boolean) => {
    // A sharp outer contour has its whole side as one edge while the rounded
    // inner one has many stations; stitching them station by station leaves
    // T-junctions. Triangulate the planar ring instead: its boundary matches
    // both loops exactly.
    const outerLoop = uniqueLoop(outer)
    const innerLoop = uniqueLoop(inner)
    if (outerLoop.length < 3 || innerLoop.length < 3) return
    let faces: number[][]
    try {
      faces = ShapeUtils.triangulateShape(outerLoop, [innerLoop]) as number[][]
    } catch {
      return
    }
    const combined = [...outerLoop, ...innerLoop]
    for (const face of faces) {
      const a = combined[face[0]]
      const b = combined[face[1]]
      const c = combined[face[2]]
      if (!a || !b || !c) continue
      const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
      // In the (x, z) plane a positive area is counter-clockwise, which is a
      // downward normal; the rim faces up.
      const same = up ? area < 0 : area > 0
      if (same) { push(a, y); push(b, y); push(c, y) }
      else { push(a, y); push(c, y); push(b, y) }
    }
  }

  const capFace = (loop: Vector2[], y: number, up: boolean) => {
    const points = uniqueLoop(loop)
    if (points.length < 3) return
    let faces: number[][] = []
    try {
      faces = ShapeUtils.triangulateShape(points, []) as number[][]
    } catch {
      return
    }
    for (const face of faces) {
      const a = points[face[0]]
      const b = points[face[1]]
      const c = points[face[2]]
      if (!a || !b || !c) continue
      const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
      const same = up ? area < 0 : area > 0
      if (same) { push(a, y); push(b, y); push(c, y) }
      else { push(a, y); push(c, y); push(b, y) }
    }
  }

  // Outer walls, then the cavity walls with the opposite winding.
  for (let index = 0; index + 1 < ys.length; index += 1) {
    strip(outerLoops[index], outerLoops[index + 1], ys[index], ys[index + 1], false)
    const low = innerLoops[index]
    const high = innerLoops[index + 1]
    if (low && high) strip(low, high, ys[index], ys[index + 1], true)
  }
  // Bottom face of the part. A coved outer contour is concave, so a fan from
  // its centre would cross the notches; triangulate it instead.
  if (outerCove) capFace(outerLoops[0], ys[0], false)
  else fan(outerLoops[0], ys[0], false)
  // Cavity floor: the first slice that carries a cavity section.
  const floorSlice = innerLoops.findIndex((loop) => Boolean(loop))
  if (floorSlice >= 0) fan(innerLoops[floorSlice] as Vector2[], ys[floorSlice], true)
  if (openTop) {
    const last = ys.length - 1
    if (innerLoops[last]) annulus(outerLoops[last], innerLoops[last] as Vector2[], ys[last], true)
  } else {
    // Closed shell: a solid top face and a separate cavity ceiling.
    const last = ys.length - 1
    if (outerCove) capFace(outerLoops[last], ys[last], true)
    else fan(outerLoops[last], ys[last], true)
    let ceiling = -1
    innerLoops.forEach((loop, index) => { if (loop) ceiling = index })
    if (ceiling >= 0) fan(innerLoops[ceiling] as Vector2[], ys[ceiling], false)
  }

  return sealLoft(positions)
}

/** Weld a lofted triangle soup and split T-junctions so it is watertight. */
function sealLoft(positions: number[]): BufferGeometry | null {
  if (positions.length < 9) return null
  const raw = new BufferGeometry()
  raw.setAttribute('position', new Float32BufferAttribute(positions, 3))
  const welded = mergeVertices(raw, 1e-4)
  raw.dispose()
  const index = welded.getIndex()
  const attribute = welded.getAttribute('position')
  if (!index) return null
  const kept: number[] = []
  const at = (slot: number) => new Vector3().fromBufferAttribute(attribute, slot)
  for (let offset = 0; offset < index.count; offset += 3) {
    const a = index.getX(offset)
    const b = index.getX(offset + 1)
    const c = index.getX(offset + 2)
    if (a === b || b === c || a === c) continue
    const normal = at(b).sub(at(a)).cross(at(c).sub(at(a)))
    if (normal.lengthSq() < 1e-10) continue
    kept.push(a, b, c)
  }
  welded.setIndex(kept)
  // When two roundovers meet the rim is a knife edge, so a few edges meet a
  // longer neighbour (T-junction). Splitting those edges is what makes the loft
  // that final bit watertight.
  const sealed = repairForExport(welded, undefined, true)
  welded.dispose()
  sealed.computeVertexNormals()
  sealed.computeBoundingBox()
  sealed.computeBoundingSphere()
  return sealed
}

/**
 * One horizontal section of a box skin with concave coves on the selected
 * edges. `bottom`/`top` are the skin's own caps; a selected rim edge is cut
 * back by the inner law and a selected vertical corner becomes a notch.
 */
function coveRing(
  mask: BoxSkinEdges,
  halfW: number,
  halfD: number,
  bottom: number,
  top: number,
  y: number,
  round: boolean,
  steps: number,
  wall?: { innerHalfW: number; innerHalfD: number },
): Vector2[] {
  const cap = (radius: number, distance: number) => {
    if (!(radius > 1e-9) || distance >= radius) return 0
    const d = Math.max(0, distance)
    return round ? Math.sqrt(Math.max(0, radius * radius - d * d)) : radius - d
  }
  const dt = top - y
  const db = y - bottom
  const wallX = wall ? halfW - wall.innerHalfW : 0
  const wallZ = wall ? halfD - wall.innerHalfD : 0
  const rimX = wall ? Math.max(0.3, wallX * 0.25) : 0
  const rimZ = wall ? Math.max(0.3, wallZ * 0.25) : 0
  const side = (topRadius: number, bottomRadius: number, limit: number) => {
    const inset = Math.max(cap(topRadius, dt), cap(bottomRadius, db))
    // A cove on the outside of a hollow wall must leave a rim: without this
    // limit a 3 mm cove in a 3 mm wall ate the whole top rim and the open tray
    // came out closed.
    return wall ? Math.min(inset, Math.max(0, limit - rimX)) : inset
  }
  const xMin = -halfW + side(mask.top[0], mask.bottom[0], wallX)
  const xMax = halfW - side(mask.top[1], mask.bottom[1], wallX)
  const zMin = -halfD + (wall
    ? Math.min(Math.max(cap(mask.top[2], dt), cap(mask.bottom[2], db)), Math.max(0, wallZ - rimZ))
    : Math.max(cap(mask.top[2], dt), cap(mask.bottom[2], db)))
  const zMax = halfD - (wall
    ? Math.min(Math.max(cap(mask.top[3], dt), cap(mask.bottom[3], db)), Math.max(0, wallZ - rimZ))
    : Math.max(cap(mask.top[3], dt), cap(mask.bottom[3], db)))
  const limit = Math.max(1e-4, Math.min(xMax - xMin, zMax - zMin) * 0.49)
  // Quadrant order matches the other lofts: +x+z, −x+z, −x−z, +x−z.
  const corners = [
    { x: xMax, z: zMax, radius: mask.vertical[3], start: (3 * Math.PI) / 2 },
    { x: xMin, z: zMax, radius: mask.vertical[1], start: 0 },
    { x: xMin, z: zMin, radius: mask.vertical[0], start: Math.PI / 2 },
    { x: xMax, z: zMin, radius: mask.vertical[2], start: Math.PI },
  ]
  const points: Vector2[] = []
  for (const corner of corners) {
    const cavityX = wall ? (corner.x > 0 ? wall.innerHalfW : -wall.innerHalfW) : 0
    const cavityZ = wall ? (corner.z > 0 ? wall.innerHalfD : -wall.innerHalfD) : 0
    // Keep the corner notch out of the cavity wall too.
    const wallLimit = wall
      ? Math.max(0.05, Math.hypot(corner.x - cavityX, corner.z - cavityZ) * 0.8)
      : Infinity
    const c = Math.min(corner.radius, limit, wallLimit)
    if (!(c > 1e-6)) {
      // A sharp corner emits the same point for every station; the weld pass
      // drops the collapsed quads.
      for (let step = 0; step <= steps; step += 1) points.push(new Vector2(corner.x, corner.z))
      continue
    }
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps
      if (round) {
        // Concave arc centred on the corner, sweeping through the material.
        const angle = corner.start - t * (Math.PI / 2)
        points.push(new Vector2(corner.x + Math.cos(angle) * c, corner.z + Math.sin(angle) * c))
      } else {
        const sx = corner.x + Math.cos(corner.start) * c
        const sz = corner.z + Math.sin(corner.start) * c
        const ex = corner.x + Math.cos(corner.start - Math.PI / 2) * c
        const ez = corner.z + Math.sin(corner.start - Math.PI / 2) * c
        points.push(new Vector2(sx + (ex - sx) * t, sz + (ez - sz) * t))
      }
    }
  }
  return points
}

/**
 * A solid box with concave coves on the listed edges — the "inner radius" on a
 * solid part. The top/bottom rims follow the generator's inner law (the face is
 * cut back by the radius and the wall returns to nominal at that depth); a
 * vertical corner becomes a concave notch in every horizontal section. Lofting
 * that section is exact and watertight, unlike twelve overlapping boolean
 * groove cutters (which tore the corner transitions).
 */
export function coveBoxGeometry(
  width: number,
  height: number,
  depth: number,
  kind: 'fillet' | 'chamfer',
  edges: BoxSkinEdges,
): BufferGeometry | null {
  if (!(width > 0 && height > 0 && depth > 0)) return null
  const round = kind === 'fillet'
  const steps = round ? SHELL_STATIONS : 4
  const halfW = width / 2
  const halfD = depth / 2
  const bottom = -height / 2
  const top = height / 2
  const mask = clampBoxSkin(edges, Math.max(1e-4, Math.min(width, height, depth) * 0.45))
  if (!boxSkinHasEdges(mask)) return null

  const section = (y: number) => coveRing(mask, halfW, halfD, bottom, top, y, round, steps)

  const heights: number[] = [bottom, top]
  const addArc = (from: number, to: number) => {
    for (let step = 0; step <= steps; step += 1) heights.push(from + ((to - from) * step) / steps)
  }
  for (const radius of [...new Set([...mask.top, ...mask.bottom].filter((value) => value > 1e-9))]) {
    addArc(bottom, Math.min(top, bottom + radius))
    addArc(Math.max(bottom, top - radius), top)
  }
  const seen = new Set<number>()
  const ys: number[] = []
  for (const value of heights.sort((a, b) => a - b)) {
    const key = Math.round(value * 1e5)
    if (seen.has(key)) continue
    seen.add(key)
    ys.push(value)
  }

  const positions: number[] = []
  const push = (point: Vector2, y: number) => { positions.push(point.x, y, point.y) }
  const loops = ys.map((y) => section(y))
  for (let index = 0; index + 1 < ys.length; index += 1) {
    const low = loops[index]
    const high = loops[index + 1]
    for (let slot = 0; slot < low.length; slot += 1) {
      const next = (slot + 1) % low.length
      push(low[slot], ys[index]); push(high[slot], ys[index + 1]); push(high[next], ys[index + 1])
      push(low[slot], ys[index]); push(high[next], ys[index + 1]); push(low[next], ys[index])
    }
  }
  const capFace = (loop: Vector2[], y: number, up: boolean) => {
    const points = uniqueLoop(loop)
    if (points.length < 3) return
    let faces: number[][] = []
    try {
      faces = ShapeUtils.triangulateShape(points, []) as number[][]
    } catch {
      return
    }
    for (const face of faces) {
      const a = points[face[0]]
      const b = points[face[1]]
      const c = points[face[2]]
      if (!a || !b || !c) continue
      const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
      const same = up ? area < 0 : area > 0
      if (same) { push(a, y); push(b, y); push(c, y) }
      else { push(a, y); push(c, y); push(b, y) }
    }
  }
  capFace(loops[0], ys[0], false)
  capFace(loops[loops.length - 1], ys[ys.length - 1], true)
  return sealLoft(positions)
}
export function partialBoxGeometry(
  width: number,
  height: number,
  depth: number,
  kind: 'fillet' | 'chamfer',
  edges: BoxSkinEdges,
  treat?: EdgeTreat,
): BufferGeometry | null {
  if (!(width > 0 && height > 0 && depth > 0)) return null
  const round = kind === 'fillet'
  const steps = round ? SHELL_STATIONS : 4
  const mask = clampBoxSkin(edges, Math.max(1e-4, Math.min(width, height, depth) * 0.45))
  if (!boxSkinHasEdges(mask)) return null
  const bottom = -height / 2
  const top = height / 2
  const halfW = width / 2
  const halfD = depth / 2

  const heights: number[] = [bottom, top]
  const addArc = (from: number, to: number) => {
    for (let step = 0; step <= steps; step += 1) heights.push(from + ((to - from) * step) / steps)
  }
  for (const radius of [...new Set([...mask.top, ...mask.bottom].filter((value) => value > 1e-9))]) {
    addArc(bottom, Math.min(top, bottom + radius))
    addArc(Math.max(bottom, top - radius), top)
  }
  const seen = new Set<number>()
  const ys: number[] = []
  for (const value of heights.sort((a, b) => a - b)) {
    const key = Math.round(value * 1e5)
    if (seen.has(key)) continue
    seen.add(key)
    ys.push(value)
  }

  const positions: number[] = []
  const push = (point: Vector2, y: number) => { positions.push(point.x, y, point.y) }
  const loops = ys.map((y) => {
    const ring = ringSides(mask, halfW, halfD, y - bottom, top - y, round, treat)
    return ringLoopSides(ring, steps, round, treat)
  })
  for (let index = 0; index + 1 < ys.length; index += 1) {
    const low = loops[index]
    const high = loops[index + 1]
    for (let slot = 0; slot < low.length; slot += 1) {
      const next = (slot + 1) % low.length
      push(low[slot], ys[index]); push(high[slot], ys[index + 1]); push(high[next], ys[index + 1])
      push(low[slot], ys[index]); push(high[next], ys[index + 1]); push(low[next], ys[index])
    }
  }
  const fan = (loop: Vector2[], y: number, up: boolean) => {
    const points = uniqueLoop(loop)
    if (points.length < 3) return
    const centre = points.reduce((sum, point) => sum.add(point), new Vector2()).multiplyScalar(1 / points.length)
    for (let index = 0; index < points.length; index += 1) {
      const next = (index + 1) % points.length
      if (up) { push(centre, y); push(points[next], y); push(points[index], y) }
      else { push(centre, y); push(points[index], y); push(points[next], y) }
    }
  }
  fan(loops[0], ys[0], false)
  fan(loops[loops.length - 1], ys[ys.length - 1], true)
  return sealLoft(positions)
}

/**
 * Bounding box of a solid that is exactly a box (its mesh has only the eight
 * corners). Anything else — a cylinder, a rounded box, an imported part —
 * returns null, so the exact builders are only used where they are exact.
 */
export function plainBoxBounds(geometry: BufferGeometry): { min: Vector3; max: Vector3 } | null {
  const position = geometry.getAttribute('position')
  if (!position || position.count < 8) return null
  geometry.computeBoundingBox()
  const box = geometry.boundingBox
  if (!box) return null
  const tolerance = Math.max(1e-4, box.getSize(new Vector3()).length() * 1e-5)
  const corners = new Set<string>()
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index)
    const y = position.getY(index)
    const z = position.getZ(index)
    const onX = Math.abs(x - box.min.x) < tolerance || Math.abs(x - box.max.x) < tolerance
    const onY = Math.abs(y - box.min.y) < tolerance || Math.abs(y - box.max.y) < tolerance
    const onZ = Math.abs(z - box.min.z) < tolerance || Math.abs(z - box.max.z) < tolerance
    if (!onX || !onY || !onZ) return null
    corners.add(`${Math.round(x * 1e4)}:${Math.round(y * 1e4)}:${Math.round(z * 1e4)}`)
  }
  if (corners.size !== 8) return null
  return { min: box.min.clone(), max: box.max.clone() }
}

/** A hollow box recognised from the mesh itself, without its shell feature. */
export interface InferredShellBox {
  outer: Box3
  thickness: number
  openTop: boolean
}

/**
 * Recognise a plain hollow box from its surface alone.
 *
 * A saved document can lose the shell feature (or come from an older build),
 * but the mesh still has four x and four z coordinates — the outside and the
 * cavity — and a cavity floor one or two walls above the bottom. Without this
 * inference the cavity mouth edges were treated as outside edges and "all
 * edges + inner" fell back to a boolean that tore the tray.
 */
export function inferHollowBox(geometry: BufferGeometry): InferredShellBox | null {
  const position = geometry.getAttribute('position')
  if (!position || position.count < 16) return null
  geometry.computeBoundingBox()
  const box = geometry.boundingBox
  if (!box) return null
  const tolerance = Math.max(1e-4, box.getSize(new Vector3()).length() * 1e-5)
  const unique = (axis: 'x' | 'y' | 'z') => {
    const set = new Set<number>()
    for (let index = 0; index < position.count; index += 1) {
      const value = axis === 'x' ? position.getX(index) : axis === 'y' ? position.getY(index) : position.getZ(index)
      set.add(Math.round(value * 1e4))
    }
    return [...set].sort((first, second) => first - second).map((value) => value / 1e4)
  }
  const xs = unique('x')
  const ys = unique('y')
  const zs = unique('z')
  // A solid box has two coordinates per axis; a hollow one has the outside and
  // the cavity. A cap fan adds the centre coordinate too, so take the innermost
  // pair that sits one wall inside the outline rather than counting values.
  const innerXs = xs.filter((value) => value > box.min.x + tolerance && value < box.max.x - tolerance)
  const innerZs = zs.filter((value) => value > box.min.z + tolerance && value < box.max.z - tolerance)
  if (innerXs.length < 2 || innerZs.length < 2 || ys.length < 3) return null
  const innerMinX = innerXs[0]
  const innerMaxX = innerXs[innerXs.length - 1]
  const innerMinZ = innerZs[0]
  const innerMaxZ = innerZs[innerZs.length - 1]
  const near = (value: number, target: number) => Math.abs(value - target) < tolerance
  const tXMin = innerMinX - box.min.x
  const tXMax = box.max.x - innerMaxX
  const tZMin = innerMinZ - box.min.z
  const tZMax = box.max.z - innerMaxZ
  if (!(tXMin > 0.05) || !(tXMax > 0.05) || !(tZMin > 0.05) || !(tZMax > 0.05)) return null
  if (Math.abs(tXMin - tXMax) > tolerance * 2 || Math.abs(tZMin - tZMax) > tolerance * 2) return null
  const thickness = (tXMin + tXMax + tZMin + tZMax) / 4
  if (Math.abs((tXMin + tXMax) / 2 - (tZMin + tZMax) / 2) > tolerance * 2) return null
  const openBottom = box.min.y + thickness * 2
  const closedBottom = box.min.y + thickness
  const hasOpenFloor = ys.some((value) => near(value, openBottom))
  const hasClosedFloor = ys.some((value) => near(value, closedBottom))
  const openTop = hasOpenFloor || !hasClosedFloor
  const innerBottom = openTop ? openBottom : closedBottom
  const innerTop = openTop ? box.max.y : box.max.y - thickness
  if (!(innerTop > innerBottom + tolerance)) return null
  let innerVertices = 0
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index)
    const y = position.getY(index)
    const z = position.getZ(index)
    const onOuter = near(x, box.min.x) || near(x, box.max.x)
      || near(z, box.min.z) || near(z, box.max.z)
      || near(y, box.min.y) || near(y, box.max.y)
    const withinInner = x >= box.min.x + thickness - tolerance
      && x <= box.max.x - thickness + tolerance
      && z >= box.min.z + thickness - tolerance
      && z <= box.max.z - thickness + tolerance
      && y >= innerBottom - tolerance
      && y <= innerTop + tolerance
    const onInner = withinInner && (near(x, box.min.x + thickness)
      || near(x, box.max.x - thickness)
      || near(z, box.min.z + thickness)
      || near(z, box.max.z - thickness)
      || near(y, innerBottom)
      || (!openTop && near(y, innerTop)))
    if (!onOuter && !onInner) return null
    if (onInner) innerVertices += 1
  }
  if (!innerVertices) return null
  return { outer: new Box3(box.min.clone(), box.max.clone()), thickness, openTop }
}
