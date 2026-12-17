import { BufferGeometry, Float32BufferAttribute } from 'three'

/**
 * Machined metric thread geometry.
 *
 * A real ISO metric thread is a 60° V with a flat crest and a flat root: the
 * flank occupies 0.354·p axially on each side, the crest 0.125·p and the small
 * remainder is the root flat. The earlier version swept four points with a
 * crest flat of 0.14·p and a root that sat exactly on the shaft surface, which
 * read as a spring wound around a cylinder rather than as a machined thread.
 *
 * Geometry notes:
 * - `rootRadius` is deliberately pushed into the surrounding material (the
 *   shaft on an external thread, the bore wall on an internal one) so the ridge
 *   grows out of the part and no coincident faces z-fight with the body.
 * - The cross-section closes over the root flat, so the helix is a closed tube;
 *   the two ends get caps, otherwise the open ends show as bright slits.
 */

/** ISO 68-1 profile constants, in multiples of the pitch. */
const CREST_HALF = 0.0625
const FLANK_RUN = 0.354
const ROOT_HALF = CREST_HALF + FLANK_RUN
const ROOT_CLOSE = 1 - ROOT_HALF

export interface RidgeOptions {
  /** Outermost radius of the thread (the nominal radius on a bolt). */
  crestRadius: number
  /** Radius the ridge grows from; may be inside the material on purpose. */
  rootRadius: number
  /** Start and end of the helix along its axis. */
  from: number
  to: number
  pitch: number
  /** Segments per revolution. */
  stepsPerTurn?: number
  /** Which way the helix winds; a right-hand thread is the default. */
  rightHand?: boolean
  /**
   * Full depth of the profile as a fraction (1 = crest exactly at
   * `crestRadius`, 0 = buried at `rootRadius`). Values below 1 cut the ridge
   * short, which is how a thread runout looks on a machined part.
   */
  depthScale?: (progress: number) => number
  /**
   * True (default) fills the root band across the whole pitch, so the ridge
   * merges with a core or wall without seams. False keeps an open root band:
   * the tube no longer touches the next turn, which a CSG groove cutter needs.
   */
  fillRoot?: boolean
}

/** Metric thread depth (0.6134·p), kept printable on very small diameters. */
export function threadDepthFor(pitch: number, diameter: number): number {
  return Math.max(0.18, Math.min(pitch * 0.6134, diameter * 0.085))
}

/** One helical thread ridge as a closed, capped surface. */
export function helicalRidge(options: RidgeOptions): BufferGeometry {
  const pitch = Math.max(0.05, options.pitch)
  const crest = options.crestRadius
  const root = options.rootRadius
  const span = Math.max(pitch, options.to - options.from)
  const turns = Math.max(1, span / pitch)
  // Smooth big threads too: 70-80 mm parts used to show visible straight
  // chords with the old fixed 48 steps per turn. The chord stays under ~0.9 mm
  // on any diameter while the step count is capped for the renderer.
  const autoPerTurn = Math.max(64, Math.min(240, Math.round((2 * Math.PI * Math.max(Math.abs(crest), Math.abs(root))) / 0.9)))
  const perTurn = Math.max(24, Math.round(options.stepsPerTurn ?? autoPerTurn))
  const steps = Math.max(24, Math.ceil(turns * perTurn))
  const direction = options.rightHand === false ? -1 : 1
  const depthOf = options.depthScale ?? (() => 1)

  // Cross-section walked around the closed loop: root edge, crest flat, root
  // edge, then along the root band to where the next turn starts. A groove
  // cutter skips the closing root band so its turns never touch each other.
  const profile: Array<[number, number]> = options.fillRoot === false
    ? [
      [root, -ROOT_HALF],
      [crest, -CREST_HALF],
      [crest, CREST_HALF],
      [root, ROOT_HALF],
    ]
    : [
      [root, -ROOT_HALF],
      [crest, -CREST_HALF],
      [crest, CREST_HALF],
      [root, ROOT_HALF],
      [root, ROOT_CLOSE],
    ]

  const positions: number[] = []
  const indices: number[] = []
  for (let step = 0; step <= steps; step += 1) {
    const progress = step / steps
    const angle = direction * progress * turns * Math.PI * 2
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const y = options.from + progress * span
    // The runout (typically the last turn) tapers the ridge into the shaft, so
    // a thread does not end in a file of floating triangles.
    const depth = Math.max(0, Math.min(1, depthOf(progress)))
    for (const [radial, axial] of profile) {
      positions.push(cos * (root + (radial - root) * depth), y + axial * pitch * depth, sin * (root + (radial - root) * depth))
    }
  }

  const count = profile.length
  for (let step = 0; step < steps; step += 1) {
    for (let index = 0; index < count; index += 1) {
      const next = (index + 1) % count
      const a = step * count + index
      const b = step * count + next
      const c = (step + 1) * count + next
      const d = (step + 1) * count + index
      indices.push(a, b, c, a, c, d)
    }
  }

  // Caps: without them the ridge has two open ends that show as slits.
  const last = steps * count
  for (let index = 1; index < count - 1; index += 1) {
    indices.push(0, index + 1, index)
    indices.push(last, last + index, last + index + 1)
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  const flat = geometry.toNonIndexed()
  geometry.dispose()
  // A CSG brush must be wound outward. The helix builder's winding depended on
  // the profile direction, so check the signed volume once and flip it when the
  // tube came out inside-out.
  const flatPosition = flat.getAttribute('position') as Float32BufferAttribute
  const vertex = flatPosition.array as Float32Array
  let volume = 0
  for (let index = 0; index + 8 < vertex.length; index += 9) {
    const ax = vertex[index], ay = vertex[index + 1], az = vertex[index + 2]
    const bx = vertex[index + 3], by = vertex[index + 4], bz = vertex[index + 5]
    const cx = vertex[index + 6], cy = vertex[index + 7], cz = vertex[index + 8]
    volume += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)
  }
  if (volume < 0) {
    for (let index = 0; index + 8 < vertex.length; index += 9) {
      for (let offset = 0; offset < 3; offset += 1) {
        const second = vertex[index + 3 + offset]
        vertex[index + 3 + offset] = vertex[index + 6 + offset]
        vertex[index + 6 + offset] = second
      }
    }
    flatPosition.needsUpdate = true
  }
  flat.computeVertexNormals()
  return flat
}

/** External thread whose crests reach `crestRadius` (the nominal radius). */
export function externalThreadRidge(crestRadius: number, from: number, to: number, pitch: number, diameter: number): BufferGeometry {
  // However deep the ridge, it always reaches the nominal diameter: an M12 bolt
  // has to measure 12 mm across the thread.
  const depth = Math.min(threadDepthFor(pitch, diameter), crestRadius * 0.75)
  const span = Math.max(pitch, to - from)
  // The shank side of the thread runs out over the last three quarters of a
  // turn, the way a real lathe-cut thread fades into the shoulder.
  const ramp = (0.75 * pitch) / span
  return helicalRidge({
    crestRadius,
    // 12 % of the depth buried in the shaft removes the gap at the root.
    rootRadius: crestRadius - depth * 1.12,
    from,
    to,
    pitch,
    depthScale: (progress) => Math.min(1, (1 - progress) / ramp),
  })
}

/** Internal thread cut into a bore of `boreRadius`. */
export function internalThreadRidge(boreRadius: number, from: number, to: number, pitch: number, diameter: number, rampAtEnd = false): BufferGeometry {
  const depth = Math.min(threadDepthFor(pitch, diameter), boreRadius * 0.6)
  const span = Math.max(pitch, to - from)
  // The open mouth fades in over the first turn, like the entry of a tapped hole.
  const ramp = (0.75 * pitch) / span
  return helicalRidge({
    crestRadius: boreRadius - depth,
    rootRadius: boreRadius + depth * 0.12,
    from,
    to,
    pitch,
    // Keep a tapped hole crisp on small and large bores; the step count scales
    // with the radius and stays capped for a plate with several holes.
    stepsPerTurn: Math.max(48, Math.min(240, Math.round((2 * Math.PI * boreRadius) / 1))),
    // A top-drilled hole enters at the `to` end; ramping there keeps the ridge
    // inside the bore instead of laying a raised spiral on the top face.
    depthScale: (progress) => Math.min(1, (rampAtEnd ? 1 - progress : progress) / ramp),
  })
}

/**
 * One helical thread groove/ridge on a cylinder of `radius`.
 *
 * `rootRadius` sits just outside the surface and `crestRadius` cuts `depth`
 * into it. Merged onto a bore wall it reads as an internal thread; subtracted
 * from an outer cylinder it cuts a real external thread with crests at the
 * nominal diameter. Both ends fade out like a machined runout.
 */
export function threadHelix(
  radius: number,
  depth: number,
  from: number,
  to: number,
  pitch: number,
  options: { stepsPerTurn?: number; maxSteps?: number; rightHand?: boolean; rampStart?: boolean; rampEnd?: boolean } = {},
): BufferGeometry {
  const safePitch = Math.max(0.05, pitch)
  const span = Math.max(safePitch, to - from)
  const ramp = Math.min(0.45, (0.75 * safePitch) / span)
  const turns = Math.max(1, span / safePitch)
  const adaptive = Math.max(48, Math.min(240, Math.round((2 * Math.PI * Math.abs(radius)) / 1.1)))
  // Dense threads on long shafts would make the CSG cutter huge; the total
  // step budget keeps the cut interactive while staying smoother than the
  // 48-sided cylinder it cuts into.
  const budgetPerTurn = Math.floor((options.maxSteps ?? 1600) / turns)
  const perTurn = options.stepsPerTurn ?? Math.max(36, Math.min(adaptive, budgetPerTurn))
  return helicalRidge({
    crestRadius: radius - depth,
    rootRadius: radius + depth * 0.1,
    from,
    to,
    pitch: safePitch,
    stepsPerTurn: perTurn,
    rightHand: options.rightHand,
    fillRoot: false,
    depthScale: (progress) => Math.min(
      1,
      options.rampStart === false ? 1 : progress / ramp,
      options.rampEnd === false ? 1 : (1 - progress) / ramp,
    ),
  })
}

/** Concatenate triangles, dropping indices: the scene draws raw positions. */
export function mergeTriangles(geometries: BufferGeometry[]): BufferGeometry {
  const positions: number[] = []
  const scratch: BufferGeometry[] = []
  for (const source of geometries) {
    const geometry = source.getIndex() ? source.toNonIndexed() : source
    if (geometry !== source) scratch.push(geometry)
    const position = geometry.getAttribute('position')
    for (let index = 0; index < position.count; index += 1) {
      positions.push(position.getX(index), position.getY(index), position.getZ(index))
    }
  }
  for (const geometry of scratch) geometry.dispose()
  const merged = new BufferGeometry()
  merged.setAttribute('position', new Float32BufferAttribute(positions, 3))
  merged.computeVertexNormals()
  merged.computeBoundingBox()
  merged.computeBoundingSphere()
  return merged
}
