import { BufferGeometry } from 'three'
import { SUBTRACTION } from 'three-bvh-csg'
import { brushOf, evaluator, relieveHoleRims } from './features'
import { detectEdges, type MeshEdge } from './edges'
import { repairForExport } from '../mesh/repair'
import { threadHelix, threadDepthFor, mergeTriangles } from '../geometry/thread'
import { buildReplacedThreads, type ThreadReplacePlan } from './threadReplace'
import { threadPitchForDiameter } from '../geometry/standards'
import type { ThreadAxis, ThreadBore } from '../thread/types'

/**
 * Threads on any round surface of a solid.
 *
 * A sketch ring or a turned part is a triangle mesh, so the round surfaces are
 * found from the circular rims between the flat faces and the cylinder wall.
 * The wall normal tells an outer cylinder from a bore; the wall triangles also
 * give the exact axial span of the surface. Outer surfaces get a helical groove
 * cut out (CSG), bores get a helical ridge merged in, so both read as a real
 * 60° metric thread and the part stays the same diameter.
 */

interface Candidate {
  axis: ThreadAxis
  /** Circle centre in the plane perpendicular to the axis, mm. */
  u: number
  v: number
  radius: number
  /** Points on the rim that produced this fit; keeps the cleanest fit. */
  strength: number
}

/** Map a 3D point to the two plane coordinates and axial coordinate. */
function planeOf(point: { x: number; y: number; z: number }, axis: ThreadAxis): { u: number; v: number; axial: number } {
  if (axis === 'x') return { u: point.y, v: point.z, axial: point.x }
  if (axis === 'z') return { u: point.x, v: point.y, axial: point.z }
  return { u: point.x, v: point.z, axial: point.y }
}

/** Least-squares circle through 2D points. */
function fitCircle2D(points: Array<{ u: number; v: number }>): { u: number; v: number; radius: number } | null {
  const count = points.length
  if (count < 6) return null
  let mu = 0
  let mv = 0
  for (const point of points) { mu += point.u; mv += point.v }
  mu /= count
  mv /= count
  let uu = 0; let uv = 0; let vv = 0; let uuq = 0; let uvq = 0
  for (const point of points) {
    const du = point.u - mu
    const dv = point.v - mv
    const q = du * du + dv * dv
    uu += du * du; uv += du * dv; vv += dv * dv; uuq += du * q; uvq += dv * q
  }
  const det = uu * vv - uv * uv
  if (Math.abs(det) < 1e-12) return null
  const cu = mu + (uuq * vv - uvq * uv) / (2 * det)
  const cv = mv + (uvq * uu - uuq * uv) / (2 * det)
  let radius = 0
  let error = 0
  for (const point of points) radius += Math.hypot(point.u - cu, point.v - cv)
  radius /= count
  for (const point of points) error = Math.max(error, Math.abs(Math.hypot(point.u - cu, point.v - cv) - radius))
  if (!(radius > 0.1) || error / radius > 0.08) return null
  return { u: cu, v: cv, radius }
}

/** Every round cylinder face (bore and outer wall) in millimetres. */
export function detectThreadBores(base: BufferGeometry, unit = 1): ThreadBore[] {
  const factor = unit > 1e-9 ? 1 / unit : 1
  const working = Math.abs(factor - 1) > 1e-6 ? base.clone().scale(factor, factor, factor) : base
  if (!working.boundingBox) working.computeBoundingBox()
  const box = working.boundingBox
  if (!box) return []
  const boxCenter = {
    x: (box.min.x + box.max.x) / 2,
    y: (box.min.y + box.max.y) / 2,
    z: (box.min.z + box.max.z) / 2,
  }
  const collectCandidates = (geometry: BufferGeometry): Map<string, Candidate> => {
    const found = new Map<string, Candidate>()
    for (const edge of detectEdges(geometry) as MeshEdge[]) {
      if (edge.points.length < 6) continue
      // A circular rim lies in one plane; the missing direction is the cylinder axis.
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity
      for (const point of edge.points) {
        minX = Math.min(minX, point.x); maxX = Math.max(maxX, point.x)
        minY = Math.min(minY, point.y); maxY = Math.max(maxY, point.y)
        minZ = Math.min(minZ, point.z); maxZ = Math.max(maxZ, point.z)
      }
      const spanX = maxX - minX
      const spanY = maxY - minY
      const spanZ = maxZ - minZ
      const widest = Math.max(spanX, spanY, spanZ)
      const thinnest = Math.min(spanX, spanY, spanZ)
      if (!(widest > 0.4) || thinnest > Math.max(0.1, widest * 0.05)) continue
      // Pick the axis whose coordinate is (nearly) constant on the rim.
      const axis: ThreadAxis = thinnest === spanY ? 'y' : thinnest === spanX ? 'x' : 'z'
      const projected = edge.points.map((point) => {
        const mapped = planeOf(point, axis)
        return { u: mapped.u, v: mapped.v }
      })
      const fit = fitCircle2D(projected)
      if (!fit) continue
      // The same rim can arrive as several partial chains with slightly
      // different fits; merge them into one cylinder and keep the longest run.
      const strength = edge.points.length
      let merged = false
      for (const existing of found.values()) {
        if (existing.axis !== axis) continue
        const tolerance = Math.max(0.35, Math.max(existing.radius, fit.radius) * 0.12)
        if (Math.hypot(existing.u - fit.u, existing.v - fit.v) <= tolerance
          && Math.abs(existing.radius - fit.radius) <= tolerance) {
          if (strength > existing.strength) {
            existing.u = fit.u
            existing.v = fit.v
            existing.radius = fit.radius
            existing.strength = strength
          }
          merged = true
          break
        }
      }
      if (!merged) {
        const key = `${axis}|${Math.round(fit.u * 100)}|${Math.round(fit.v * 100)}|${Math.round(fit.radius * 100)}|${found.size}`
        found.set(key, { axis, u: fit.u, v: fit.v, radius: fit.radius, strength })
      }
    }
    return found
  }
  let candidates = collectCandidates(working)
  if (!candidates.size) {
    // A CSG result carries T-junctions along every cut rim, so the edge walker
    // cannot pair the two neighbouring triangles. Repair a copy and scan again;
    // this finds bore and boss rims on parts that already have holes.
    const positionGuess = working.getAttribute('position')
    const maxTriangles = 40000
    if (positionGuess && Math.floor(positionGuess.count / 3) < maxTriangles) {
      try {
        const repaired = repairForExport(working.clone())
        candidates = collectCandidates(repaired)
        repaired.dispose()
      } catch { /* scan stays empty; the caller falls back to stored holes */ }
    }
  }
  if (!candidates.size) {
    if (working !== base) working.dispose()
    return []
  }

  // Scan the wall triangles once: they decide outer vs inner from the normal
  // direction and give the true axial span of every cylinder face.
  const position = working.getAttribute('position')
  if (!position) {
    if (working !== base) working.dispose()
    return []
  }
  const index = working.getIndex()
  const triangleCount = index ? Math.floor(index.count / 3) : Math.floor(position.count / 3)
  const slot = (offset: number) => (index ? index.getX(offset) : offset)
  const results: ThreadBore[] = []
  for (const candidate of candidates.values()) {
    const tol = Math.max(0.05, candidate.radius * 0.025)
    let score = 0
    let minAxial = Infinity
    let maxAxial = -Infinity
    let walls = 0
    let radialSum = 0
    let radialCount = 0
    for (let triangle = 0; triangle < triangleCount; triangle += 1) {
      const ia = slot(triangle * 3)
      const ib = slot(triangle * 3 + 1)
      const ic = slot(triangle * 3 + 2)
      const ax = position.getX(ia), ay = position.getY(ia), az = position.getZ(ia)
      const bx = position.getX(ib), by = position.getY(ib), bz = position.getZ(ib)
      const cx = position.getX(ic), cy = position.getY(ic), cz = position.getZ(ic)
      const pa = planeOf({ x: ax, y: ay, z: az }, candidate.axis)
      const pb = planeOf({ x: bx, y: by, z: bz }, candidate.axis)
      const pc = planeOf({ x: cx, y: cy, z: cz }, candidate.axis)
      const ra = Math.hypot(pa.u - candidate.u, pa.v - candidate.v)
      const rb = Math.hypot(pb.u - candidate.u, pb.v - candidate.v)
      const rc = Math.hypot(pc.u - candidate.u, pc.v - candidate.v)
      if (Math.abs(ra - candidate.radius) > tol || Math.abs(rb - candidate.radius) > tol || Math.abs(rc - candidate.radius) > tol) continue
      // Triangle normal and radial direction at its centre.
      const e1x = bx - ax, e1y = by - ay, e1z = bz - az
      const e2x = cx - ax, e2y = cy - ay, e2z = cz - az
      const nx = e1y * e2z - e1z * e2y
      const ny = e1z * e2x - e1x * e2z
      const nz = e1x * e2y - e1y * e2x
      const nLen = Math.hypot(nx, ny, nz)
      if (!(nLen > 1e-9)) continue
      const cu = (pa.u + pb.u + pc.u) / 3
      const cv = (pa.v + pb.v + pc.v) / 3
      let ru = cu - candidate.u
      let rv = cv - candidate.v
      const rLen = Math.hypot(ru, rv)
      if (!(rLen > 1e-9)) continue
      ru /= rLen
      rv /= rLen
      let nu: number, nv: number, nAxial: number
      if (candidate.axis === 'x') { nu = ny; nv = nz; nAxial = nx }
      else if (candidate.axis === 'z') { nu = nx; nv = ny; nAxial = nz }
      else { nu = nx; nv = nz; nAxial = ny }
      // Side-wall triangles only: their normal points mostly radial, not along the axis.
      if (Math.abs(nAxial / nLen) > 0.35) continue
      const radialDot = (nu * ru + nv * rv) / nLen
      if (Math.abs(radialDot) < 0.5) continue
      score += radialDot * nLen
      minAxial = Math.min(minAxial, pa.axial, pb.axial, pc.axial)
      maxAxial = Math.max(maxAxial, pa.axial, pb.axial, pc.axial)
      radialSum += ra + rb + rc
      radialCount += 3
      walls += 1
    }
    if (!walls || !Number.isFinite(minAxial) || !Number.isFinite(maxAxial)) continue
    const length = maxAxial - minAxial
    if (!(length > 0.25)) continue
    // The wall vertices lie exactly on the cylinder, so their mean radius is
    // more accurate than a fit from a short partial rim chain.
    if (radialCount > 0) candidate.radius = radialSum / radialCount
    const kind: 'internal' | 'external' = score >= 0 ? 'external' : 'internal'
    const midAxial = (minAxial + maxAxial) / 2
    let point3: { x: number; y: number; z: number }
    if (candidate.axis === 'x') point3 = { x: midAxial, y: candidate.u, z: candidate.v }
    else if (candidate.axis === 'z') point3 = { x: candidate.u, y: candidate.v, z: midAxial }
    else point3 = { x: candidate.u, y: midAxial, z: candidate.v }
    const x = point3.x - boxCenter.x
    const y = point3.y - boxCenter.y
    const z = point3.z - boxCenter.z
    const id = `round-${kind}-${candidate.axis}-${Math.round(x * 100)}-${Math.round(y * 100)}-${Math.round(z * 100)}-${Math.round(candidate.radius * 100)}`
    results.push({
      id,
      x: Math.round(x * 1000) / 1000,
      y: Math.round(y * 1000) / 1000,
      z: Math.round(z * 1000) / 1000,
      radius: Math.round(candidate.radius * 1000) / 1000,
      kind,
      axis: candidate.axis,
      length: Math.round(length * 1000) / 1000,
      threaded: false,
    })
  }
  if (working !== base) working.dispose()
  // Internal bores first, then outer cylinders, both small to large.
  results.sort((left, right) => {
    if (left.kind !== right.kind) return left.kind === 'internal' ? -1 : 1
    return left.radius - right.radius
  })
  return results
}

/** Rotate a Y-built helix onto X or Z, matching the cylinder axis. */
function orientHelix(geometry: BufferGeometry, axis: ThreadAxis): void {
  if (axis === 'x') geometry.rotateZ(-Math.PI / 2)
  else if (axis === 'z') geometry.rotateX(Math.PI / 2)
}

export interface ThreadApplyOptions {
  /** Screw-head seat cut into the bore mouths. */
  style?: 'simple' | 'counterbore' | 'countersink'
  headDiameterMm?: number
  headDepthMm?: number
}

/**
 * Build the threaded solid from the plain base.
 *
 * `selected` are the marked surfaces (mm, relative to the bounding-box centre).
 * `peers` are all detected surfaces, used to see how much wall is available so
 * two threads on a thin ring never cut through each other.
 */
export function applyThreadSurfaces(
  base: BufferGeometry,
  unit: number,
  selected: ThreadBore[],
  pitchMm: number,
  options: ThreadApplyOptions = {},
  peers: ThreadBore[] = [],
): { geometry?: BufferGeometry; error?: string } {
  if (!selected.length) return { geometry: base.clone() }
  const box = base.boundingBox ?? (base.computeBoundingBox(), base.boundingBox)
  if (!box) return { error: 'empty' }
  const center = {
    x: (box.min.x + box.max.x) / 2,
    y: (box.min.y + box.max.y) / 2,
    z: (box.min.z + box.max.z) / 2,
  }
  interface Planned {
    bore: ThreadBore
    axis: ThreadAxis
    cx: number
    cy: number
    cz: number
    from: number
    to: number
    radius: number
    pitch: number
    depth: number
    kind: 'internal' | 'external'
  }
  const planned: Planned[] = selected.map((bore) => {
    const axis = bore.axis ?? 'y'
    const kind = bore.kind ?? 'internal'
    const radiusMm = bore.radius
    const diameterMm = radiusMm * 2
    const usePitchMm = pitchMm > 0.05 ? pitchMm : threadPitchForDiameter(diameterMm)
    const depthMm = threadDepthFor(usePitchMm, diameterMm)
    const radiusG = radiusMm * unit
    const pitchG = usePitchMm * unit
    const depthG = depthMm * unit
    const cx = center.x + bore.x * unit
    const cy = center.y + (bore.y ?? 0) * unit
    const cz = center.z + bore.z * unit
    const half = Math.max(0, (bore.length ?? 0) * unit) / 2
    let from: number
    let to: number
    if (axis === 'x') { from = cx - half; to = cx + half }
    else if (axis === 'z') { from = cz - half; to = cz + half }
    else { from = cy - half; to = cy + half }
    return { bore, axis, cx, cy, cz, from, to, radius: radiusG, pitch: pitchG, depth: Math.min(depthG, radiusG * 0.8), kind }
  })
  // Thin rings: an outer groove stops short of the inner bore and its ridge.
  const internalDepthFor = (surface: ThreadBore): number => {
    const radiusMm = surface.radius
    const usePitchMm = pitchMm > 0.05 ? pitchMm : threadPitchForDiameter(radiusMm * 2)
    return threadDepthFor(usePitchMm, radiusMm * 2)
  }
  for (const plan of planned) {
    if (plan.kind !== 'external') continue
    const partner = peers.find((peer) => (peer.kind ?? 'internal') === 'internal'
      && (peer.axis ?? 'y') === plan.axis
      && Math.hypot(peer.x - plan.bore.x, (peer.y ?? 0) - (plan.bore.y ?? 0), peer.z - plan.bore.z) < 0.5
      && peer.radius < plan.bore.radius - 0.05)
    if (!partner) continue
    const wallMm = plan.bore.radius - partner.radius
    const partnerSelected = selected.some((entry) => (entry.kind ?? 'internal') === 'internal'
      && (entry.axis ?? 'y') === plan.axis
      && Math.hypot(entry.x - partner.x, (entry.y ?? 0) - (partner.y ?? 0), entry.z - partner.z) < 0.5)
    const reserveMm = (partnerSelected ? 0.12 * internalDepthFor(partner) : 0) + 0.4
    const maxDepthMm = Math.max(0.15, wallMm - reserveMm)
    plan.depth = Math.min(plan.depth, maxDepthMm * unit)
  }

  // Fast, clean path: replace each cylindrical wall with a directly generated
  // helical surface. It is smooth for any pitch and exports as one manifold
  // STL surface instead of a dense CSG triangle soup.
  const directPlans: ThreadReplacePlan[] = planned.map((plan) => ({
    axis: plan.axis, cx: plan.cx, cy: plan.cy, cz: plan.cz,
    from: plan.from, to: plan.to, radius: plan.radius,
    pitch: plan.pitch, depth: plan.depth, kind: plan.kind,
  }))
  const direct = buildReplacedThreads(base, unit, directPlans)
  if (direct) {
    const style = options.style ?? 'simple'
    let current = direct
    if (style !== 'simple' && (options.headDiameterMm ?? 0) > 0.05) {
      const requests = planned
        .filter((plan) => plan.kind === 'internal' && plan.axis === 'y')
        .map((plan) => ({
          x: plan.cx,
          z: plan.cz,
          radius: plan.radius,
          headRadius: Math.max(plan.radius + 0.02, (options.headDiameterMm! / 2) * unit),
          depth: Math.max(0.05, (options.headDepthMm ?? 1.5) * unit),
          from: 'top' as const,
        }))
      if (requests.length) {
        const relieved = relieveHoleRims(current, requests, style)
        if (relieved.geometry) current = relieved.geometry
      }
    }
    current.computeVertexNormals()
    current.computeBoundingBox()
    current.computeBoundingSphere()
    return { geometry: current }
  }

  let current = base.clone()
  const ridges: BufferGeometry[] = []
  const cut = (plan: Planned): string | null => {
    const cutter = threadHelix(plan.radius, plan.depth, plan.from, plan.to, plan.pitch, { rampStart: true, rampEnd: true, maxSteps: 700 })
    orientHelix(cutter, plan.axis)
    if (plan.axis === 'x') cutter.translate(0, plan.cy, plan.cz)
    else if (plan.axis === 'z') cutter.translate(plan.cx, plan.cy, 0)
    else cutter.translate(plan.cx, 0, plan.cz)
    try {
      const result = evaluator.evaluate(brushOf(current), brushOf(cutter), SUBTRACTION)
      cutter.dispose()
      if (!result?.geometry) return 'thread_failed'
      current = result.geometry
      current.computeVertexNormals()
      current.computeBoundingBox()
      current.computeBoundingSphere()
      return null
    } catch {
      cutter.dispose()
      return 'thread_failed'
    }
  }

  // Outer surfaces first: subtract the helical groove from the plain solid.
  for (const plan of planned) {
    if (plan.kind !== 'external') continue
    const failure = cut(plan)
    if (failure) return { error: failure }
  }

  // Optional screw-head seats open the bore mouth before the ridge goes in.
  const style = options.style ?? 'simple'
  if (style !== 'simple' && (options.headDiameterMm ?? 0) > 0.05) {
    const requests = planned
      .filter((plan) => plan.kind === 'internal' && plan.axis === 'y')
      .map((plan) => ({
        x: plan.cx,
        z: plan.cz,
        radius: plan.radius,
        headRadius: Math.max(plan.radius + 0.02, (options.headDiameterMm! / 2) * unit),
        depth: Math.max(0.05, (options.headDepthMm ?? 1.5) * unit),
        from: 'top' as const,
      }))
    if (requests.length) {
      const relieved = relieveHoleRims(current, requests, style)
      if (relieved.geometry) {
        current = relieved.geometry
        current.computeVertexNormals()
        current.computeBoundingBox()
      }
    }
  }

  // Inner surfaces are closed helical ridges merged after the CSG passes.
  for (const plan of planned) {
    if (plan.kind !== 'internal') continue
    const ridge = threadHelix(plan.radius, plan.depth, plan.from, plan.to, plan.pitch, { rampStart: true, rampEnd: true })
    orientHelix(ridge, plan.axis)
    if (plan.axis === 'x') ridge.translate(0, plan.cy, plan.cz)
    else if (plan.axis === 'z') ridge.translate(plan.cx, plan.cy, 0)
    else ridge.translate(plan.cx, 0, plan.cz)
    ridges.push(ridge)
  }
  if (ridges.length) {
    const merged = mergeTriangles([current, ...ridges])
    current.dispose()
    for (const ridge of ridges) ridge.dispose()
    current = merged
  }
  current.computeVertexNormals()
  current.computeBoundingBox()
  current.computeBoundingSphere()
  return { geometry: current }
}
