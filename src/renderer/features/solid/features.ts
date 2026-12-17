import { Box3, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Mesh, Quaternion, Raycaster, Shape, Vector3 } from 'three'
import { mergeVertices } from 'three-stdlib'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import { internalThreadRidge, mergeTriangles } from '../geometry/thread'
import { METRIC_THREADS } from '../geometry/standards'
import { repairForExport } from '../mesh/repair'
import { plainBoxBounds, loftedShellGeometry } from './boxRounding'

/**
 * Mesh-level solid features.
 *
 * SymCad builds triangle meshes rather than B-Rep solids, so these features are
 * constructive: holes and shells are CSG subtractions, draft and thicken move
 * vertices. Chamfer and fillet are applied by rebuilding a parametric part with
 * a bevel (see `features/geometry/standardParts`), because a generic triangle
 * mesh cannot be filleted reliably.
 */
export type SolidFeatureKind = 'fillet' | 'chamfer' | 'shell' | 'hole' | 'draft' | 'thicken'

/** Which face a hole is drilled from. */
export type HoleSide = 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right'

/** One hole position, in part coordinates (mm from the part centre). */
export interface HoleCenter {
  x: number
  z: number
  /** Own diameter (a sketch circle already says how big its hole is). */
  diameter?: number
  /** Own thread setting; falls back to the command-wide toggle. */
  threaded?: boolean
  /** Face to drill from, for a hole on a side wall. */
  side?: HoleSide
  /** Height above the part centre (mm), used by side holes. */
  offsetY?: number
  /** Own through/blind choice, outline and head relief, so one cut can carry
   *  several different holes. */
  through?: boolean
  holeShape?: HoleShape
  holeWidth?: number
  holeHeight?: number
  holeRotation?: number
  holeType?: 'simple' | 'counterbore' | 'countersink'
  headDiameter?: number
  headDepth?: number
  /** Slant of the bore axis off the face normal, degrees (0 = square to the face). */
  tilt?: number
  /** Azimuth of the slant, degrees (0 leans toward +Z/front, 90 toward +X). */
  tiltDir?: number
}

/** One editable hole stored on a solid, with its own size, thread and relief. */
export interface HoleSpec {
  id: string
  /** Offset from the part centre (mm). */
  x: number
  z: number
  diameter: number
  through: boolean
  /** Blind hole depth from the chosen face (mm). */
  depth?: number
  /** Cut from the top or the bottom face. */
  from?: 'top' | 'bottom'
  /** Cut from a side face instead; takes precedence over `from`. */
  side?: HoleSide
  /** Height above the part centre (mm) for a side hole. */
  offsetY?: number
  threaded?: boolean
  pitch?: number
  holeType?: 'simple' | 'counterbore' | 'countersink'
  headDiameter?: number
  headDepth?: number
  /** Own outline, so one part can carry a round, hex and square hole at once. */
  holeShape?: HoleShape
  /** Outline width/height in mm (the bore is the outline, not a circle). */
  holeWidth?: number
  holeHeight?: number
  /** Outline rotation about the hole axis, in degrees. */
  holeRotation?: number
  /** Slant of the bore axis off the face normal, degrees (0 = square to the face). */
  tilt?: number
  /** Azimuth of the slant, degrees (0 leans toward +Z/front, 90 toward +X). */
  tiltDir?: number
}

/** Which wall/face a draft acts on, instead of tapering the whole part. */
export type DraftFace = 'all' | 'top' | 'bottom' | 'left' | 'right' | 'front' | 'back'

export interface SolidFeatureOptions {
  /** Fillet/chamfer size, wall thickness, hole diameter, draft or thicken amount (mm). */
  size: number
  /** Per-edge override, so each picked edge can have its own fillet/chamfer size. */
  edgeSizes?: Record<string, number>
  /** Draft angle in degrees. */
  angle: number
  /** Hole: cut all the way through instead of a blind pocket. */
  through: boolean
  /** Hole: blind depth from the chosen face (mm). */
  depth?: number
  /** Hole: drill from the top or the bottom face. */
  from?: 'top' | 'bottom'
  /** Hole: drill from one of the six faces (side walls included). */
  holeSide?: HoleSide
  /** Hole: height above the part centre for a side hole (mm). */
  offsetY?: number
  /** Shell: leave the top open. */
  openTop: boolean
  /** Hole position offset from the part centre (mm). */
  offsetX: number
  offsetZ: number
  /** Hole: full editable list; each hole carries its own size and thread. */
  holes?: HoleSpec[]
  /** Fillet/chamfer: which end of the part is treated. */
  scope: 'all' | 'top' | 'bottom'
  /** Fillet/chamfer: round the rim off, or carve a concave rounding into it. */
  side: 'outer' | 'inner'
  /** Draft: taper only one wall/face, or the whole body. */
  face: DraftFace
  /** Draft: several faces at once, each with its own angle below. */
  draftFaces?: DraftFace[]
  /** Draft: per-face angle override (degrees). */
  draftAngles?: Record<string, number>
  /** Hole: a plain hole, a flat counterbore, or a conical countersink for a screw head. */
  holeType: 'simple' | 'counterbore' | 'countersink'
  /** Hole: screw head diameter (mm). */
  headDiameter: number
  /** Hole: counterbore depth / countersink depth (mm). */
  headDepth: number
  /** Fillet/chamfer: also cut a screw-head seat into every hole rim. */
  holeRim: boolean
  /** Fillet/chamfer: 90° conical seat (flat-head screw) or flat counterbore. */
  holeRimType?: HoleReliefType
  /** Fillet/chamfer: face(s) the seat is cut from. */
  holeRimSide?: 'top' | 'bottom' | 'both'
  /** Fillet/chamfer: flat-seat depth for the counterbore type (mm). */
  holeRimDepth?: number
  /** Fillet/chamfer: countersink radius for the detected/stored holes (mm). */
  holeRimRadius?: number
  /** Fillet/chamfer: countersink radius per hole mouth (mm), keyed by mouth id.
   *  Lets the eight small holes take a 3 mm relief while the big circle keeps 2. */
  holeRimSizes?: Record<string, number>
  /** Fillet/chamfer: hole mouths whose seat is switched off, keyed by mouth id. */
  holeRimSkip?: Record<string, boolean>
  /** Hole: every position to drill, so a sketch's holes are cut in one command. */
  centers?: HoleCenter[]
  /** Hole: outline of the bore (a circle, an oval, an egg, a D, a square…). */
  holeShape?: HoleShape
  /** Hole: outline width across X (mm) for the non-round shapes. */
  holeWidth?: number
  /** Hole: outline height across Z (mm) for the non-round shapes. */
  holeHeight?: number
  /** Hole: spin the outline around the bore axis (degrees). */
  holeRotation?: number
  /** Hole: slant the bore axis off the face normal (degrees, 0 = square). */
  holeTilt?: number
  /** Hole: azimuth of the slant (degrees, 0 leans toward +Z/front, 90 toward +X). */
  holeTiltDir?: number
  /** Hole: cut a real internal thread into the bore. */
  threaded?: boolean
  /** Hole: the bore already exists (retapping a finished part), so the probe
   *  ray finds nothing down the hole. Take the faces from the bounds instead. */
  boreExists?: boolean
  /** Hole: thread pitch (mm); the coarse pitch of the diameter when omitted. */
  pitch?: number
  /** Fillet: constant radius, a radius that changes along the part, a plain
   *  edge round or a full round that takes the whole adjacent face. */
  filletType?: FilletType
  /** Second radius (mm): the far end of a variable round, or the second leg of
   *  an asymmetric one. */
  radius2?: number
  /** Equal legs (symmetric) or two different radii (asymmetric). */
  symmetric?: boolean
  /** Cross-section of the rounding. */
  filletProfile?: FilletProfileKind
  /** Conic discriminant 0.02…0.98 (≈0.414 is a circular arc). */
  conicRho?: number
  /** Conic apex distance from the edge (mm), for the `conicRadius` profile. */
  conicRadius?: number
  /** Corner setback (mm) that shrinks the blend where three edges meet. */
  reduce?: number
  /** Chamfer: which pair of distances defines the bevel. */
  chamferType?: ChamferType
  /** Chamfer: the second distance (mm) for distance–distance / edge–edge. */
  chamferDistance2?: number
  /** Chamfer: keep the original corner point instead of blending it away. */
  keepElements?: boolean
  /** Chamfer: clicking an edge also picks the whole tangent chain. */
  throughEdges?: boolean
}

/** Rounding styles offered by the Noapaļot command. */
export type FilletType = 'constant' | 'variable' | 'edges' | 'fullRound'

/** Cross-section shapes of a rounding (mirrors the geometry builder). */
export type FilletProfileKind = 'circular' | 'conic' | 'conicRadius' | 'continuous'

/** Chamfer styles offered by the Šķautņot command. */
export type ChamferType = 'angleDistance' | 'distanceDistance' | 'vertex' | 'edgeOffset' | 'edgeEdge'

/** True when the edge options need the profile-aware build (not the plain builder). */
export function customEdgeOptions(options: SolidFeatureOptions): boolean {
  return options.filletType === 'variable'
    || options.filletType === 'fullRound'
    || (options.filletProfile !== undefined && options.filletProfile !== 'circular')
    || options.symmetric === false
    || (options.reduce ?? 0) > 0
    || options.keepElements === true
    || (options.chamferType !== undefined
      && options.chamferType !== 'angleDistance'
      && options.chamferType !== 'vertex')
}

export type SolidFeatureError = 'empty' | 'too_small' | 'unsupported'

export interface SolidFeatureResult {
  geometry?: BufferGeometry
  error?: SolidFeatureError
}

export const evaluator = new Evaluator()
evaluator.useGroups = false
// Both brushes carry an empty UV set; interpolating it through every triangle
// only costs time. Position + normal is all the cuts need.
evaluator.attributes = ['position', 'normal']

export const brushOf = (geometry: BufferGeometry): Brush => {
  // three-bvh-csg reads every attribute of both brushes. A sketch solid may
  // carry only positions/normals, so add the empty UV set instead of failing
  // with "Cannot read properties of undefined (reading 'array')".
  // Weld coincident vertices. Saved sketch solids can carry split vertices on
  // the hole walls; three-bvh-csg treats such a brush as non-manifold and can
  // remove a whole hole column instead of only the seat.
  const source = mergeVertices(geometry.clone(), 1e-4)
  const count = source.getAttribute('position')?.count ?? 0
  if (!source.getAttribute('uv')) source.setAttribute('uv', new Float32BufferAttribute(new Float32Array(count * 2), 2))
  if (!source.getAttribute('normal')) source.computeVertexNormals()
  // Welding vertices at 1e-4 can collapse sliver triangles into exactly zero
  // area. The evaluator raycasts each brush when it classifies triangles and
  // interpolating a normal on such a triangle returns null, which used to throw
  // ("Cannot read properties of null (reading 'dot')") and fail the whole
  // feature — a slanted counterbore was the first case to hit it.
  const brush = new Brush(cleanDegenerates(source))
  brush.updateMatrixWorld(true)
  return brush
}

const boundsOf = (geometry: BufferGeometry): Box3 => {
  geometry.computeBoundingBox()
  return geometry.boundingBox?.clone() ?? new Box3(new Vector3(), new Vector3())
}

/** Map a face name to the axis it is drilled along and the drill direction. */
function holeSideAxis(side: HoleSide): { axis: 'x' | 'y' | 'z'; dir: 1 | -1 } {
  switch (side) {
    case 'bottom': return { axis: 'y', dir: 1 }
    case 'front': return { axis: 'z', dir: -1 }
    case 'back': return { axis: 'z', dir: 1 }
    case 'right': return { axis: 'x', dir: -1 }
    case 'left': return { axis: 'x', dir: 1 }
    default: return { axis: 'y', dir: -1 }
  }
}

/** Rotate a Y-aligned cylinder or thread ridge onto X or Z. */
function orientAlongAxis(geometry: BufferGeometry, axis: 'x' | 'y' | 'z'): void {
  if (axis === 'x') geometry.rotateZ(-Math.PI / 2)
  else if (axis === 'z') geometry.rotateX(Math.PI / 2)
}

/**
 * The drill direction for a slanted bore: the face-normal drilling direction
 * leans away by `tilt` degrees toward the `tiltDir` azimuth (0 = +Z/front,
 * 90 = +X for a top or bottom hole; on a side wall the lean lives in the
 * wall's own plane).
 */
function slantDirection(axis: 'x' | 'y' | 'z', dir: 1 | -1, tilt: number, tiltDir: number): Vector3 {
  const base = axis === 'x'
    ? new Vector3(dir, 0, 0)
    : axis === 'y'
      ? new Vector3(0, dir, 0)
      : new Vector3(0, 0, dir)
  if (!(tilt > 0.01)) return base
  const azimuth = (tiltDir * Math.PI) / 180
  // Exactly 90° puts the cutter axis in the face plane: the tangent cylinder
  // makes the boolean produce slivers. A tenth of a degree short is invisible
  // but keeps the intersection well defined.
  const lean = (Math.min(89.9, Math.max(0, tilt)) * Math.PI) / 180
  const basis = axis === 'y'
    ? [new Vector3(0, 0, 1), new Vector3(1, 0, 0)]
    : axis === 'x'
      ? [new Vector3(0, 1, 0), new Vector3(0, 0, 1)]
      : [new Vector3(0, 1, 0), new Vector3(1, 0, 0)]
  const horiz = basis[0].clone().multiplyScalar(Math.cos(azimuth)).addScaledVector(basis[1], Math.sin(azimuth))
  return base.multiplyScalar(Math.cos(lean)).addScaledVector(horiz, Math.sin(lean)).normalize()
}

/**
 * Remove zero-area and non-finite triangles after a boolean.
 *
 * A shallow slanted cut leaves slivers along the face it grazes. The CSG
 * evaluator raycasts the current brush when it classifies the next cutter, and
 * a degenerate triangle makes its interpolation return null — the whole
 * feature then throws. Dropping the slivers keeps the next pass stable.
 */
function cleanDegenerates(geometry: BufferGeometry): BufferGeometry {
  const position = geometry.getAttribute('position')
  if (!position) return geometry
  const index = geometry.getIndex()
  const count = index ? index.count : position.count
  const kept: number[] = []
  const a = new Vector3()
  const b = new Vector3()
  const c = new Vector3()
  const ab = new Vector3()
  const ac = new Vector3()
  for (let i = 0; i + 2 < count; i += 3) {
    const ia = index ? index.getX(i) : i
    const ib = index ? index.getX(i + 1) : i + 1
    const ic = index ? index.getX(i + 2) : i + 2
    a.fromBufferAttribute(position, ia)
    b.fromBufferAttribute(position, ib)
    c.fromBufferAttribute(position, ic)
    ab.subVectors(b, a)
    ac.subVectors(c, a)
    const area = ab.cross(ac).length()
    if (Number.isFinite(area) && area > 1e-9) kept.push(ia, ib, ic)
  }
  if (kept.length === count || !kept.length) return geometry
  // Only the index changes: the attributes (and their welded vertices) stay
  // untouched, so the brush is still a welded, fast CSG operand.
  const cleaned = geometry.clone()
  cleaned.setIndex(kept)
  return cleaned
}

/** A screw-head relief along one hole's own axis (top, bottom or a side). */
function relieveHoleAt(
  geometry: BufferGeometry,
  entry: { x: number; y: number; z: number; axis: 'x' | 'y' | 'z'; dir: 1 | -1; face: number; diameter: number; drillDir?: Vector3 },
  options: SolidFeatureOptions,
): SolidFeatureResult {
  const holeRadius = entry.diameter / 2
  const headRadius = options.headDiameter / 2
  if (!(headRadius > holeRadius + 0.01)) return { error: 'too_small' }
  const depth = Math.max(0.1, options.headDepth)
  const over = 0.1
  const height = depth * 2 + over
  const direction = new Vector3(
    entry.axis === 'x' ? entry.dir : 0,
    entry.axis === 'y' ? entry.dir : 0,
    entry.axis === 'z' ? entry.dir : 0,
  )
  const head = options.holeType === 'counterbore'
    ? new CylinderGeometry(headRadius, headRadius, height, 48)
    // Cone with its wide base on +Y and apex on -Y: orient +Y outward, so the
    // base finishes just outside the face and the apex points into the part.
    : new CylinderGeometry(headRadius, 0, height, 48, 1, false)
  if (options.holeType === 'counterbore') {
    orientAlongAxis(head, entry.axis)
  } else {
    head.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.clone().negate()))
  }
  // A slanted bore takes its relief along the same slanted axis: rotate the
  // finished head onto the bore direction, then step the same distance in.
  const slantQ = entry.drillDir && entry.drillDir.distanceToSquared(direction) > 1e-9
    ? new Quaternion().setFromUnitVectors(direction, entry.drillDir)
    : null
  if (slantQ) head.applyQuaternion(slantQ)
  const step = options.holeType === 'counterbore'
    ? depth / 2 - over / 2
    // The countersink's wide base must sit at the face; its apex is 2×depth in.
    : depth - over / 2
  const at = new Vector3(entry.x, entry.y, entry.z)
  at.setComponent(entry.axis === 'x' ? 0 : entry.axis === 'y' ? 1 : 2, entry.face)
  at.addScaledVector(slantQ ? entry.drillDir! : direction, step)
  head.translate(at.x, at.y, at.z)
  const result = evaluator.evaluate(brushOf(geometry), brushOf(head), SUBTRACTION)
  result.geometry = cleanDegenerates(result.geometry)
  result.geometry.computeVertexNormals()
  result.geometry.computeBoundingBox()
  return { geometry: result.geometry }
}

/**
 * Outline of a drilled hole. Round is the familiar bore; the rest are the
 * printable cuts a part needs (cable slots, oval screw holes, D-holes for
 * shafts, square nuts and so on), all cut along the same probe as a bore.
 */
export type HoleShape = 'round' | 'oval' | 'egg' | 'halfRound' | 'square' | 'rect' | 'hex' | 'triangle' | 'slot'

export const HOLE_SHAPES: HoleShape[] = ['round', 'oval', 'egg', 'halfRound', 'square', 'rect', 'hex', 'triangle', 'slot']

/** 2D outline of a non-round hole, in the plane the cutter is extruded from. */
function holeShapeOutline(shape: Exclude<HoleShape, 'round'>, width: number, height: number): Shape {
  const halfW = Math.max(0.05, width / 2)
  const halfH = Math.max(0.05, height / 2)
  const outline = new Shape()
  switch (shape) {
    case 'oval':
      outline.absellipse(0, 0, halfW, halfH, 0, Math.PI * 2, false, 0)
      break
    case 'egg': {
      // Wide, round bottom and a narrower, higher shoulder.
      outline.moveTo(0, halfH)
      outline.bezierCurveTo(halfW * 1.12, halfH * 0.5, halfW * 1.02, -halfH * 0.66, 0, -halfH)
      outline.bezierCurveTo(-halfW * 1.02, -halfH * 0.66, -halfW * 1.12, halfH * 0.5, 0, halfH)
      outline.closePath()
      break
    }
    case 'halfRound':
      // D-shape: a semicircular side and one flat wall.
      outline.moveTo(0, halfH)
      outline.absarc(0, 0, halfH, Math.PI / 2, Math.PI * 1.5, false)
      outline.lineTo(halfW, -halfH)
      outline.lineTo(halfW, halfH)
      outline.closePath()
      break
    // A square is a rectangle whose two sides happen to be equal; both keep
    // their own name in the picker, the outline is the same.
    case 'square':
    case 'rect':
      outline.moveTo(-halfW, -halfH)
      outline.lineTo(halfW, -halfH)
      outline.lineTo(halfW, halfH)
      outline.lineTo(-halfW, halfH)
      outline.closePath()
      break
    case 'hex': {
      for (let corner = 0; corner < 6; corner += 1) {
        const angle = Math.PI / 2 + (corner * Math.PI) / 3
        const x = Math.cos(angle) * halfW
        const z = Math.sin(angle) * halfH
        if (corner === 0) outline.moveTo(x, z)
        else outline.lineTo(x, z)
      }
      outline.closePath()
      break
    }
    case 'triangle': {
      // Equilateral-looking triangle with a flat base: width is the base,
      // height is the distance from the base to the top corner. A bolt head
      // or a keyway that must not turn needs this corner.
      outline.moveTo(0, halfH)
      outline.lineTo(halfW, -halfH)
      outline.lineTo(-halfW, -halfH)
      outline.closePath()
      break
    }
    case 'slot': {
      // Stadium/rounded slot: the short side sets the end radius.
      const endRadius = Math.min(halfW, halfH)
      const horizontal = halfW >= halfH
      if (horizontal) {
        outline.moveTo(-halfW + endRadius, halfH)
        outline.lineTo(halfW - endRadius, halfH)
        outline.absarc(halfW - endRadius, 0, endRadius, Math.PI / 2, -Math.PI / 2, true)
        outline.lineTo(-halfW + endRadius, -halfH)
        outline.absarc(-halfW + endRadius, 0, endRadius, -Math.PI / 2, Math.PI / 2, true)
      } else {
        outline.moveTo(halfW, -halfH + endRadius)
        outline.lineTo(halfW, halfH - endRadius)
        outline.absarc(0, halfH - endRadius, endRadius, 0, Math.PI, false)
        outline.lineTo(-halfW, -halfH + endRadius)
        outline.absarc(0, -halfH + endRadius, endRadius, Math.PI, Math.PI * 2, false)
      }
      outline.closePath()
      break
    }
  }
  return outline
}

/**
 * How far the bore reaches from its centre. A screw-head seat has to cover the
 * whole outline: a round counterbore over a square hole leaves the corners
 * standing proud, so the seat is only added when the head circle is wider than
 * the shape itself.
 */
function holeOutlineReach(shape: Exclude<HoleShape, 'round'>, width: number, height: number): number {
  const halfW = Math.max(0.05, width / 2)
  const halfH = Math.max(0.05, height / 2)
  switch (shape) {
    case 'hex': {
      let reach = 0
      for (let corner = 0; corner < 6; corner += 1) {
        const angle = Math.PI / 2 + (corner * Math.PI) / 3
        reach = Math.max(reach, Math.hypot(Math.cos(angle) * halfW, Math.sin(angle) * halfH))
      }
      return reach
    }
    case 'oval':
    case 'halfRound':
      return Math.max(halfW, halfH)
    case 'egg':
      // The bezier shoulder overshoots the nominal half width slightly.
      return Math.max(halfW * 1.12, halfH)
    case 'square':
    case 'rect':
    case 'triangle':
    case 'slot':
    default:
      return Math.hypot(halfW, halfH)
  }
}

/** Extrude a hole outline into a cutter of `length` along +Y. */
function holeShapeCutter(shape: Exclude<HoleShape, 'round'>, width: number, height: number, rotation: number, length: number): BufferGeometry {
  const outline = holeShapeOutline(shape, width, height)
  const cutter = new ExtrudeGeometry(outline, { depth: length, bevelEnabled: false, curveSegments: 40, steps: 1 })
  cutter.translate(0, 0, -length / 2)
  // The shape lives in XY; the bore runs along Y, so lay it down.
  cutter.rotateX(-Math.PI / 2)
  if (Math.abs(rotation) > 1e-6) cutter.rotateY((rotation * Math.PI) / 180)
  return cutter
}

/**
 * A hole drilled along the face normal: top/bottom or any side wall, either
 * through the whole part or as a blind pocket.
 *
 * Every hole is probed against the real surface before it is cut. That is what
 * keeps a bolt circle whose radius lies outside the part from leaving a ring of
 * floating thread ridges behind: a hole with no material under it is skipped.
 */
function hole(geometry: BufferGeometry, options: SolidFeatureOptions): SolidFeatureResult {
  const box = boundsOf(geometry)
  const size = box.getSize(new Vector3())
  const centre = box.getCenter(new Vector3())
  const centers: HoleCenter[] = options.centers?.length
    ? options.centers
    : [{ x: options.offsetX, z: options.offsetZ }]
  const blindDepth = Math.max(0.1, options.depth ?? size.y / 2)
  let current = geometry
  // Counts the bores that survived the surface probe; `redundant` marks bores
  // that landed on an existing void instead of fresh material.
  let cut = 0
  let redundant = false

  // Thread ridges are merged after the CSG pass: the evaluator needs the same
  // attribute layout on both brushes, and a merged triangle soup has no uv set.
  const ridges: BufferGeometry[] = []
  // One cutter solid for every centre, so four holes cost one CSG pass instead
  // of four passes over an ever-growing result (that used to crash the renderer).
  const cutters: BufferGeometry[] = []
  // Slanted cutters stay apart: they are long and often overlap a neighbour at
  // the face, and merging them into the shared brush produced a self-
  // intersecting cutter that the evaluator turned into broken geometry.
  const slantedCutters: BufferGeometry[] = []
  // Keys of the bores already prepared this pass, for the duplicate check below.
  const seen = new Set<string>()
  // Screw-head reliefs are cut after the bores, along each hole's own axis, so
  // a side hole can also take a counterbore or countersink.
  const reliefs: Array<{
    x: number; y: number; z: number; axis: 'x' | 'y' | 'z'; dir: 1 | -1; face: number; diameter: number
    holeType: 'simple' | 'counterbore' | 'countersink'
    headDiameter: number
    headDepth: number
    tilt: number
    tiltDir: number
  }> = []
  // A solid wrapper lets a ray find the true surface, including curved walls.
  const probe = new Mesh(geometry)
  geometry.computeBoundingSphere()
  const raycaster = new Raycaster()
  const indexOf = { x: 0, y: 1, z: 2 } as const
  const unitOf = {
    x: new Vector3(1, 0, 0),
    y: new Vector3(0, 1, 0),
    z: new Vector3(0, 0, 1),
  }

  for (const entry of centers) {
    const diameter = Math.max(0.1, entry.diameter ?? options.size)
    const radius = diameter / 2
    if (!(radius > 0.05)) continue
    const side: HoleSide = entry.side ?? options.holeSide ?? (options.from === 'bottom' ? 'bottom' : 'top')
    const { axis, dir } = holeSideAxis(side)
    const axisIndex = indexOf[axis]
    const span = Math.max(1, size.getComponent(axisIndex))
    const px = centre.x + (entry.x ?? 0)
    const py = centre.y + (entry.offsetY ?? 0)
    const pz = centre.z + (entry.z ?? 0)
    // Every hole carries its own outline and head style, so one command can cut
    // a round, a hex and a square bore into the same part.
    const shape = entry.holeShape ?? options.holeShape ?? 'round'
    const holeWidth = entry.holeWidth ?? options.holeWidth ?? diameter
    const holeHeight = entry.holeHeight ?? options.holeHeight ?? diameter
    const holeRotation = entry.holeRotation ?? options.holeRotation ?? 0
    const tilt = Math.max(0, Math.min(90, entry.tilt ?? options.holeTilt ?? 0))
    const tiltDir = entry.tiltDir ?? options.holeTiltDir ?? 0
    const holeType = entry.holeType ?? options.holeType
    let headDiameter = entry.headDiameter ?? options.headDiameter
    const headDepth = entry.headDepth ?? options.headDepth ?? 3
    const through = entry.through ?? options.through
    // Two holes with the same outline at the same spot cost two coincident
    // cutters; subtracting them (and anything after them) made the CSG
    // evaluator fail, so identical bores collapse into one cut.
    const dedupeKey = [
      side, Math.round((entry.offsetY ?? 0) * 100),
      Math.round((entry.x ?? 0) * 100), Math.round((entry.z ?? 0) * 100),
      shape, Math.round(holeWidth * 100), Math.round(holeHeight * 100),
      Math.round(holeRotation * 100), Math.round(tilt * 100), Math.round(tiltDir * 100),
      holeType, headDiameter, headDepth,
      through, options.depth ?? '', entry.threaded ?? options.threaded ? 'thread' : 'plain',
    ].join('|')
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)
    const direction = unitOf[axis].clone().multiplyScalar(dir)
    const origin = new Vector3(px, py, pz)
    origin.setComponent(axisIndex, dir < 0 ? box.max.getComponent(axisIndex) + span + 1 : box.min.getComponent(axisIndex) - span - 1)
    raycaster.set(origin, direction)
    let hits = raycaster.intersectObject(probe, false)
    if (!hits.length && !options.boreExists) {
      // The centre ray can fall straight through an existing bore while the
      // outline still cuts fresh material at its corners (a slot across a
      // square hole), so sweep a ring across the outline reach before giving
      // up. This keeps the out-of-range bolt circle skipped: off the part,
      // every ray of the ring misses too.
      const reach = shape === 'round' ? radius : holeOutlineReach(shape, holeWidth, holeHeight)
      const first = axis === 'y' ? 0 : axis === 'x' ? 1 : 0
      const second = axis === 'z' ? 1 : 2
      for (let k = 0; k < 8 && !hits.length; k += 1) {
        const angle = (k * Math.PI) / 4
        const sweep = origin.clone()
        sweep.setComponent(first, sweep.getComponent(first) + Math.cos(angle) * reach)
        sweep.setComponent(second, sweep.getComponent(second) + Math.sin(angle) * reach)
        raycaster.set(sweep, direction)
        hits = raycaster.intersectObject(probe, false)
      }
      // No material anywhere under this position. Off the part entirely this
      // bore is just skipped; over an existing void it is a redundant no-op,
      // which must not fail the whole command.
      if (!hits.length) {
        if (axis === 'y' && px >= box.min.x - 0.01 && px <= box.max.x + 0.01 && pz >= box.min.z - 0.01 && pz <= box.max.z + 0.01) redundant = true
        continue
      }
    }
    const face = hits.length
      ? hits[0].point.getComponent(axisIndex)
      : (dir < 0 ? box.max.getComponent(axisIndex) : box.min.getComponent(axisIndex))
    // A shaped bore reaches further than its circle; the seat has to clear it.
    const seatReach = shape === 'round'
      ? radius
      : holeOutlineReach(shape, holeWidth, holeHeight)
    if (holeType !== 'simple' && shape !== 'round' && headDiameter / 2 <= seatReach) {
      // A seat narrower than the outline left the corners standing proud and
      // was silently skipped, so the head style looked like it did nothing.
      // Widen the head circle instead: the seat always covers the whole bore.
      headDiameter = Math.round((2 * seatReach + 1) * 10) / 10
    }
    if (holeType !== 'simple' && headDiameter / 2 > seatReach) {
      reliefs.push({ x: px, y: py, z: pz, axis, dir, face, diameter, holeType, headDiameter, headDepth, tilt, tiltDir })
    }
    // A slanted bore keeps its opening at the probed surface point, while the
    // drill axis leans away from the face normal.
    const slanted = tilt > 0.01
    const drillDir = slantDirection(axis, dir, tilt, tiltDir)
    const slantQ = slanted ? new Quaternion().setFromUnitVectors(direction, drillDir) : null
    const entryPoint = new Vector3(px, py, pz)
    entryPoint.setComponent(axisIndex, face)
    const along = through ? centre.getComponent(axisIndex) : face + dir * (blindDepth / 2 - 0.1)
    // A slanted through bore can travel much further inside than the part is
    // tall, so the cutter runs longer and starts from the entry point.
    const length = through ? (slanted ? span * 5 : Math.max(span * 4, 1)) : blindDepth + 0.2
    const cutter = shape === 'round'
      ? new CylinderGeometry(radius, radius, length, 48)
      : holeShapeCutter(shape, holeWidth, holeHeight, holeRotation, length)
    orientAlongAxis(cutter, axis)
    if (slantQ) cutter.applyQuaternion(slantQ)
    const at = entryPoint.clone()
    if (slanted) at.addScaledVector(drillDir, through ? span * 1.5 : blindDepth / 2 - 0.1)
    else at.setComponent(axisIndex, along)
    cutter.translate(at.x, at.y, at.z)
    if (slanted) slantedCutters.push(cutter)
    else cutters.push(cutter)
    cut += 1

    // A real tapped hole shows the helical thread inside the bore, with a
    // chamfered entry where the tap starts. Without this the hole stayed a
    // plain cylinder and nothing about it looked threaded.
    if ((entry.threaded ?? options.threaded) && shape === 'round') {
      const pitch = threadPitchFor(diameter, options.pitch)
      // Slanted holes measure the thread along their own slanted axis, from the
      // entry point; square holes keep the absolute axis coordinates.
      const slantSpan = slanted
        ? Math.min(size.length(), span / Math.max(0.35, Math.abs(drillDir.getComponent(axisIndex))))
        : span
      let from: number
      let to: number
      if (slanted) {
        from = pitch * 0.2
        to = (through ? slantSpan : blindDepth) - pitch * 0.2
      } else if (through) {
        from = box.min.getComponent(axisIndex) + pitch * 0.2
        to = box.max.getComponent(axisIndex) - pitch * 0.2
      } else {
        const inner = face + dir * blindDepth
        from = Math.min(face, inner) + pitch * 0.2
        to = Math.max(face, inner) - pitch * 0.2
      }
      // Keep a minimum run and fade the ridge in at the mouth (the face end),
      // never above the top face: a raised spiral on the surface looked like a
      // thread growing out of the part.
      if (to - from < pitch * 0.5) {
        const middle = (from + to) / 2
        from = middle - pitch * 0.25
        to = middle + pitch * 0.25
      }
      // A slanted ridge runs with +Y along the drill direction, so its mouth is
      // always at the `from` (entry) end.
      const mouthAtEnd = slanted ? false : Math.abs(face - to) < Math.abs(face - from)
      // A countersink/counterbore replaces the top of the bore with a wider
      // recess. The thread must start below that recess, otherwise the helix
      // fills the screw-head relief and looks like it grows out of the part.
      if (holeType !== 'simple' && headDepth > 0.01) {
        const relief = Math.min(headDepth, blindDepth * 0.9)
        if (mouthAtEnd) to = Math.max(from + pitch * 0.5, face + dir * relief * 0.9)
        else from = Math.min(to - pitch * 0.5, face + dir * relief * 0.9)
      }
      const ridge = internalThreadRidge(radius, from, to, pitch, diameter, mouthAtEnd)
      orientAlongAxis(ridge, axis)
      if (slantQ) ridge.applyQuaternion(slantQ)
      const root = new Vector3(px, py, pz)
      root.setComponent(axisIndex, slanted ? face : 0)
      ridge.translate(root.x, root.y, root.z)
      ridges.push(ridge)
      // The ridge itself ramps in over its first turn, which reads as the tap's
      // entry chamfer. A separate CSG lip on every hole used to make a plate
      // with four holes crash the renderer, so the ramp does that job alone.
    }
  }

  // Slanted and side seats are cut first, on the base solid: after a shallow
  // slanted bore the mesh carries slivers along the face it grazed, and the
  // boolean that cuts the seat could hit one and give up (the bore stayed plain
  // and the counterbore looked like it did nothing). Subtraction commutes, so
  // cutting the seat while the surface is still clean changes only stability.
  for (const entry of reliefs) {
    if (entry.axis !== 'y' || entry.tilt > 0.01) {
      try {
        const relieved = relieveHoleAt(current, {
          x: entry.x,
          y: entry.y,
          z: entry.z,
          axis: entry.axis,
          dir: entry.dir,
          face: entry.face,
          diameter: entry.diameter,
          drillDir: entry.tilt > 0.01 ? slantDirection(entry.axis, entry.dir, entry.tilt, entry.tiltDir) : undefined,
        }, {
          ...options,
          holeType: entry.holeType,
          headDiameter: entry.headDiameter,
          headDepth: entry.headDepth,
        })
        if (relieved.geometry) current = relieved.geometry
      } catch { /* a seat the evaluator still chokes on is skipped, the bore is cut below */ }
    }
  }

  if (cutters.length) {
    const mergedCutters = mergeTriangles(cutters)
    for (const cutter of cutters) cutter.dispose()
    // three-bvh-csg requires both brushes to carry the same attributes; the
    // triangle merge drops UVs, so give the cutter an empty UV set.
    const vertexCount = mergedCutters.getAttribute('position').count
    mergedCutters.setAttribute('uv', new Float32BufferAttribute(new Float32Array(vertexCount * 2), 2))
    try {
      current = cleanDegenerates(evaluator.evaluate(brushOf(current), brushOf(mergedCutters), SUBTRACTION).geometry)
    } catch {
      // Two bores over the same spot (a slot cut across a square one) overlap,
      // so the merged brush intersects itself and the evaluator refuses it.
      // Subtracting one cutter at a time keeps every bore that can be cut.
      for (const cutter of cutters) {
        try {
          current = cleanDegenerates(evaluator.evaluate(brushOf(current), brushOf(cutter), SUBTRACTION).geometry)
        } catch { /* a cutter the evaluator still cannot handle is skipped */ }
      }
    }
    mergedCutters.dispose()
  }

  // Each slanted cutter gets its own single-brush pass: one closed cylinder or
  // outline is always a valid CSG operand, while a pile of long leaning ones is
  // not. The extra passes only happen for holes that are actually slanted.
  for (const cutter of slantedCutters) {
    try {
      current = cleanDegenerates(evaluator.evaluate(brushOf(current), brushOf(cutter), SUBTRACTION).geometry)
    } catch { /* a cutter the evaluator still cannot handle is skipped */ }
    cutter.dispose()
  }

  // Counterbores and countersinks are cut after the bores, along each hole's
  // own axis (so side holes and slanted holes work too). Square vertical
  // reliefs share one CSG pass: eight separate passes on a growing mesh is
  // what made a bolt circle of countersunk holes crawl.
  const verticalReliefs = reliefs.filter((entry) => entry.axis === 'y' && !(entry.tilt > 0.01))
  for (const type of ['counterbore', 'countersink'] as const) {
    const group = verticalReliefs.filter((entry) => entry.holeType === type)
    if (!group.length) continue
    const relieved = relieveHoleRims(current, group.map((entry) => ({
      x: entry.x,
      z: entry.z,
      radius: entry.diameter / 2,
      headRadius: entry.headDiameter / 2,
      depth: Math.max(0.1, entry.headDepth),
      from: entry.dir < 0 ? 'top' as const : 'bottom' as const,
    })), type)
    if (relieved.geometry) current = cleanDegenerates(relieved.geometry)
  }

  // A bore that lands entirely on an existing void or off the part cuts
  // nothing and is skipped. Off the part that is an error (the command would
  // change nothing at all); over an existing void it is a silent no-op whose
  // entry stays in the editable hole list.
  if (!cut) {
    if (redundant) return { geometry: current }
    return { error: 'too_small' }
  }
  if (ridges.length) {
    current = mergeTriangles([current, ...ridges])
    for (const ridge of ridges) ridge.dispose()
  }
  current.computeVertexNormals()
  current.computeBoundingBox()
  return { geometry: current }
}

/** Coarse ISO pitch for a diameter, unless one was given. */
function threadPitchFor(diameter: number, given?: number): number {
  if (given && given > 0.05) return given
  const known = METRIC_THREADS.find((entry) => Math.abs(entry.diameter - diameter) < 0.2)
  if (known) return known.coarse
  // Between the table entries: ISO coarse pitch tracks ~0.13·d.
  return Math.max(0.2, Math.min(6, Number((diameter * 0.13).toFixed(2))) || 1)
}

/**
 * Cut a screw-head relief (flat counterbore or conical countersink) into the
 * top face. Also used by the Fillet/Chamfer command, so a hole rim can be
 * countersunk after a part has already been built.
 */
export type HoleReliefType = 'counterbore' | 'countersink'

/**
 * One screw-head seat cutter, in the same units as `request`.
 *
 * A countersink is a 90° cone (45° wall): the seat depth follows from the
 * wanted head radius minus the bore radius, exactly like a real flat-head
 * screw. The old cutter was a full cone whose apex sat two depths below the
 * face; it met the bore at a shallow knife edge and, under a 3 mm rim fillet,
 * looked like a wide dent. A short frustum plus a small extension into the
 * clear bore keeps the wall at a true 45° and gives CSG clean, non-tangent
 * crossings. The counterbore stays a flat-seated cylinder.
 */
function headReliefCutter(
  request: HoleRelief,
  type: HoleReliefType,
  top: number,
  bottom: number,
): BufferGeometry | null {
  const radius = Math.max(0.02, request.radius)
  const headRadius = request.headRadius
  if (!(headRadius > radius + 0.015)) return null
  if (!Number.isFinite(request.x) || !Number.isFinite(request.z)) return null
  const fromBottom = request.from === 'bottom'
  const face = fromBottom ? bottom : top
  const dir = fromBottom ? -1 : 1
  // A cap exactly on the face is not manifold; keep the cutter just outside.
  const span = Math.max(0.02, headRadius - radius)
  const over = Math.min(0.25, Math.max(0.01, span * 0.06))
  let height: number
  let wideRadius: number
  let narrowRadius: number
  if (type === 'counterbore') {
    height = Math.max(over * 2, request.depth) + over
    wideRadius = headRadius
    narrowRadius = headRadius
  } else {
    // A countersink cone that ends exactly at the bore radius is tangent to the
    // bore wall: the boolean then has a coincident rim and three-bvh-csg emits
    // an open, non-manifold patch there. Pull the narrow end a hair inside the
    // bore, so every cut is transversal. The extra sliver is inside empty space
    // and removes nothing.
    const under = span * 0.05
    height = span + over + under
    wideRadius = headRadius + over
    narrowRadius = Math.max(0.01, radius - under)
  }
  // A closed cone built from one ring of shared vertices per edge. The
  // CylinderGeometry version duplicated its seam and gave the caps their own
  // vertices, so the CSG brush was not manifold along both rims and every
  // countersink came out chipped or faceted.
  const head = reliefCone(
    // `reliefCone` takes the bottom radius first: the wide end must sit on the
    // face being cut, so the seat narrows as it goes into the material.
    fromBottom ? wideRadius : narrowRadius,
    fromBottom ? narrowRadius : wideRadius,
    height,
    96,
  )
  head.translate(request.x, face + dir * (over - height / 2), request.z)
  return head
}

/**
 * Watertight cone/cylinder cutter with shared rim vertices.
 */
function reliefCone(bottomRadius: number, topRadius: number, height: number, segments: number): BufferGeometry {
  const positions: number[] = []
  const indices: number[] = []
  const step = (Math.PI * 2) / segments
  const half = height / 2
  for (let i = 0; i < segments; i += 1) {
    const angle = i * step
    positions.push(Math.cos(angle) * bottomRadius, -half, Math.sin(angle) * bottomRadius)
  }
  const apex = topRadius < 1e-6
  if (apex) positions.push(0, half, 0)
  else {
    for (let i = 0; i < segments; i += 1) {
      const angle = i * step
      positions.push(Math.cos(angle) * topRadius, half, Math.sin(angle) * topRadius)
    }
  }
  const top = (i: number) => (apex ? segments : segments + i)
  for (let i = 0; i < segments; i += 1) {
    const j = (i + 1) % segments
    // Side wall, wound outward.
    indices.push(i, top(j), j)
    indices.push(i, top(i), top(j))
    // Caps reuse the same ring vertices, so the surface stays closed.
    indices.push(0, i, j)
    if (!apex) indices.push(top(0), top(j), top(i))
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function relieveHoleRim(
  geometry: BufferGeometry,
  options: SolidFeatureOptions,
  type: HoleReliefType = 'countersink',
  center?: { x: number; z: number },
): SolidFeatureResult {
  const box = boundsOf(geometry)
  const size = box.getSize(new Vector3())
  if (!(size.y > 0.01)) return { error: 'unsupported' }
  const radius = options.size / 2
  const headRadius = (options.holeRimRadius ?? options.headDiameter / 2)
  if (!(headRadius > Math.max(radius, 0.05))) return { error: 'too_small' }
  const centre = box.getCenter(new Vector3())
  const x = centre.x + (center ? center.x : options.offsetX)
  const z = centre.z + (center ? center.z : options.offsetZ)
  const head = headReliefCutter({
    x,
    z,
    radius,
    headRadius,
    depth: Math.max(0.1, options.holeRimDepth ?? options.headDepth),
    from: options.holeRimSide === 'bottom' ? 'bottom' : 'top',
  }, type, box.max.y, box.min.y)
  if (!head) return { error: 'too_small' }
  const result = evaluator.evaluate(brushOf(geometry), brushOf(head), SUBTRACTION)
  head.dispose()
  result.geometry.computeVertexNormals()
  result.geometry.computeBoundingBox()
  return { geometry: result.geometry }
}

export interface HoleRelief {
  /** Part-local millimetres. */
  x: number
  z: number
  /** Bore radius: the recess must be wider than this to cut anything. */
  radius: number
  headRadius: number
  depth: number
  from?: 'top' | 'bottom'
}

/**
 * Cut every screw-head relief (flat counterbore or conical countersink) in one
 * CSG pass. Eight separate passes over an ever-growing result took seconds and
 * could freeze the window while the user typed a radius; eight merged cutters
 * cost exactly one pass.
 */
export function relieveHoleRims(
  geometry: BufferGeometry,
  requests: HoleRelief[],
  type: HoleReliefType = 'countersink',
): SolidFeatureResult {
  const box = boundsOf(geometry)
  if (!(box.max.y - box.min.y > 0.01)) return { error: 'unsupported' }
  // Top and bottom seats are cut in separate passes: on a thin plate the two
  // cutters can meet inside the material, and merging them into one brush
  // would make a self-intersecting, non-manifold cutter.
  const groups: Array<{ from: 'top' | 'bottom'; requests: HoleRelief[] }> = []
  for (const request of requests) {
    const from = request.from === 'bottom' ? 'bottom' : 'top'
    const group = groups.find((entry) => entry.from === from)
    if (group) group.requests.push(request)
    else groups.push({ from, requests: [request] })
  }
  let current = geometry
  let cutAny = false
  for (const group of groups) {
    const cutters: BufferGeometry[] = []
    for (const request of group.requests) {
      const head = headReliefCutter(request, type, box.max.y, box.min.y)
      if (head) cutters.push(head)
    }
    if (!cutters.length) continue
    cutAny = true
    const merged = mergeTriangles(cutters)
    for (const cutter of cutters) cutter.dispose()
    const vertexCount = merged.getAttribute('position').count
    merged.setAttribute('uv', new Float32BufferAttribute(new Float32Array(vertexCount * 2), 2))
    try {
      const result = evaluator.evaluate(brushOf(current), brushOf(merged), SUBTRACTION)
      merged.dispose()
      current = result.geometry
    } catch {
      merged.dispose()
      return { error: 'unsupported' }
    }
  }
  if (!cutAny) return { error: 'too_small' }
  current.computeVertexNormals()
  current.computeBoundingBox()
  return { geometry: current }
}

/** Hollow the part by subtracting a scaled copy of itself. */
function shell(geometry: BufferGeometry, options: SolidFeatureOptions): SolidFeatureResult {
  const box = boundsOf(geometry)
  const size = box.getSize(new Vector3())
  const thickness = options.size
  if (!(thickness > 0.05)) return { error: 'too_small' }
  if (size.x < thickness * 2.5 || size.y < thickness * 2.5 || size.z < thickness * 2.5) return { error: 'too_small' }
  // A plain box is hollowed exactly. The boolean below leaves the walls as a
  // triangle soup whose seams hide the six inner corners, so they could not be
  // picked for rounding; this version is watertight and exposes all 24 edges.
  if (plainBoxBounds(geometry)) {
    const exact = loftedShellGeometry({
      width: size.x,
      height: size.y,
      depth: size.z,
      thickness,
      size: 0,
      kind: 'sharp',
      openTop: options.openTop === true,
    })
    if (exact) {
      const centre = box.getCenter(new Vector3())
      exact.translate(centre.x, centre.y, centre.z)
      exact.computeBoundingBox()
      return { geometry: exact }
    }
  }
  const inner = geometry.clone()
  const centre = box.getCenter(new Vector3())
  inner.translate(-centre.x, -centre.y, -centre.z)
  inner.scale(1 - (thickness * 2) / size.x, 1 - (thickness * 2) / size.y, 1 - (thickness * 2) / size.z)
  // An open shell lifts the cavity through the top face.
  inner.translate(centre.x, centre.y + (options.openTop ? thickness : 0), centre.z)
  const result = evaluator.evaluate(brushOf(geometry), brushOf(inner), SUBTRACTION)
  inner.dispose()
  // The boolean leaves the shell as a 45-triangle soup with open seams along
  // every wall. Repair it here: the edge detector then finds all 24 pickable
  // edges (the cavity corners included) instead of only 18, and the part no
  // longer exports as damaged.
  const sealed = repairForExport(result.geometry)
  result.geometry.dispose()
  sealed.computeVertexNormals()
  sealed.computeBoundingBox()
  return { geometry: sealed }
}

/** Taper the whole part, or just one selected wall/face, by a draft angle. */
/**
 * Draft every chosen face in one pass, each with its own angle. Face membership
 * is decided from the original positions, so tapering the top face first no
 * longer hides the side walls from the next face (that used to make a second
 * face's angle have no effect at all).
 */
function draft(geometry: BufferGeometry, options: SolidFeatureOptions): SolidFeatureResult {
  const position = geometry.getAttribute('position')
  if (!position || position.count === 0) return { error: 'empty' }
  const faces = options.draftFaces?.length ? options.draftFaces : [options.face ?? 'all']
  const box = boundsOf(geometry)
  const size = box.getSize(new Vector3())
  if (!(size.y > 0.01)) return { error: 'unsupported' }
  const centre = box.getCenter(new Vector3())
  const original = Float32Array.from(position.array as ArrayLike<number>)
  const epsX = Math.max(0.04, size.x * 0.01)
  const epsY = Math.max(0.04, size.y * 0.01)
  const epsZ = Math.max(0.04, size.z * 0.01)
  const slope = (face: DraftFace) => {
    const own = options.draftAngles?.[face]
    const angle = typeof own === 'number' && Number.isFinite(own) ? own : options.angle
    return { tan: Math.abs(Math.tan((angle * Math.PI) / 180)), sign: angle < 0 ? -1 : 1 }
  }
  const whole = faces.includes('all')
  const top = slope('top')
  const bottom = slope('bottom')

  for (let index = 0; index < position.count; index += 1) {
    const x = original[index * 3]
    const y = original[index * 3 + 1]
    const z = original[index * 3 + 2]
    const height = Math.max(0, Math.min(1, (y - box.min.y) / size.y))
    let nextX = x
    let nextZ = z
    if (whole) {
      const factor = Math.max(0.2, 1 - height * top.tan)
      nextX = centre.x + (x - centre.x) * factor
      nextZ = centre.z + (z - centre.z) * factor
    } else {
      if (faces.includes('top') && y > box.max.y - epsY) {
        const factor = Math.max(0.2, 1 - top.tan)
        nextX = centre.x + (nextX - centre.x) * factor
        nextZ = centre.z + (nextZ - centre.z) * factor
      }
      if (faces.includes('bottom') && y < box.min.y + epsY) {
        const factor = Math.max(0.2, 1 - bottom.tan)
        nextX = centre.x + (nextX - centre.x) * factor
        nextZ = centre.z + (nextZ - centre.z) * factor
      }
      // Side walls: shift the vertices of that wall, growing with height.
      const walls: [DraftFace, boolean, boolean][] = [
        ['left', Math.abs(x - box.min.x) < epsX, true],
        ['right', Math.abs(x - box.max.x) < epsX, false],
        ['front', Math.abs(z - box.min.z) < epsZ, true],
        ['back', Math.abs(z - box.max.z) < epsZ, false],
      ]
      for (const [face, onFace, negative] of walls) {
        if (!onFace || !faces.includes(face)) continue
        const { tan, sign } = slope(face)
        const shift = height * size.y * tan * sign * (negative ? -1 : 1)
        if (face === 'left' || face === 'right') nextX += shift
        else nextZ += shift
      }
    }
    position.setXYZ(index, nextX, y, nextZ)
  }
  position.needsUpdate = true
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return { geometry }
}

/** Push the surface outwards along its normals. */
function thicken(geometry: BufferGeometry, options: SolidFeatureOptions): SolidFeatureResult {
  if (!(options.size > 0.02)) return { error: 'too_small' }
  const position = geometry.getAttribute('position')
  if (!position) return { error: 'empty' }
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
  const normal = geometry.getAttribute('normal')
  for (let index = 0; index < position.count; index += 1) {
    position.setXYZ(
      index,
      position.getX(index) + normal.getX(index) * options.size,
      position.getY(index) + normal.getY(index) * options.size,
      position.getZ(index) + normal.getZ(index) * options.size,
    )
  }
  position.needsUpdate = true
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return { geometry }
}

/** Draft every selected face, each with its own angle when one is set. */
function draftFaces(geometry: BufferGeometry, options: SolidFeatureOptions): SolidFeatureResult {
  // One combined pass: every chosen face keeps its own angle from draftAngles.
  return draft(geometry, options)
}

/** Apply a mesh feature. Chamfer and fillet are handled by the parametric rebuild. */
export function applyMeshFeature(
  geometry: BufferGeometry,
  kind: SolidFeatureKind,
  options: SolidFeatureOptions,
): SolidFeatureResult {
  const position = geometry.getAttribute('position')
  if (!position || position.count === 0) return { error: 'empty' }
  switch (kind) {
    case 'hole': return hole(geometry, options)
    case 'shell': return shell(geometry, options)
    case 'draft': return draftFaces(geometry, options)
    case 'thicken': return thicken(geometry, options)
    default: return { error: 'unsupported' }
  }
}
