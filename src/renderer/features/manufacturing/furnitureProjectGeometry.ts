import { BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Shape } from 'three'
import { RoundedBoxGeometry, mergeBufferGeometries } from 'three-stdlib'
import { buildFurnitureGeometry } from './furnitureGeometry'
import { allFeatureOps, type FurnitureOp, type FurniturePart } from './furniture'
import { buildFurnitureProgram, type MachineSettings, type ProgramResult } from './toolpath'
import { edgeThicknessFor, railSpecs, type FurnitureProject, type HangingRailSpec, type ProjectPart } from './furnitureProjects'
import { PROFILE_REVEAL, profileById, type ProfileHandleSpec } from './furnitureHardware'
import { compositionUnitProjects } from './furnitureComposition'
import { projectGroupStyle } from './furniturePreview'
import { partWoodColor } from './furnitureColors'
import { APP_VERSION } from '../../utils/appVersion'

/**
 * From a furniture project to bodies and programs.
 *
 * `assembled` returns one body: every panel box in its real place, merged into
 * a single mesh so the workshop sees the finished cabinet. `split` returns one
 * machined body per part, laid out on the floor in a neat grid. `programs`
 * turns the same parts into G-code, part header by part header, with a pause
 * so the operator can change the blank.
 */

/**
 * Merge only position/normal data: some cutters are indexed and carry UVs
 * (RoundedBox, Extrude) while cylinders are bare, so passing them straight to
 * mergeBufferGeometries returns null and leaves a blank 3D body. Normalising
 * first keeps every fitting visible.
 */
function mergeGeometryList(pieces: BufferGeometry[]): BufferGeometry | null {
  const prepared = pieces.map((piece) => {
    const flat = piece.index ? piece.toNonIndexed() : piece
    const geometry = new BufferGeometry()
    const position = flat.getAttribute('position')
    if (position) geometry.setAttribute('position', position)
    const normal = flat.getAttribute('normal')
    if (normal) geometry.setAttribute('normal', normal)
    else geometry.computeVertexNormals()
    return geometry
  })
  return mergeBufferGeometries(prepared, false)
}

function boxAt(position: [number, number, number], size: [number, number, number], shape: 'rect' | 'round' = 'rect'): BufferGeometry {
  if (shape === 'round') {
    // A round top is turned from a square blank: same bounding box, round plan.
    const radius = Math.max(1, Math.min(size[0], size[2]) / 2 - 0.3)
    const geometry = new CylinderGeometry(radius, radius, Math.max(0.8, size[1] - 0.6), 48)
    geometry.translate(position[0] + size[0] / 2, position[1] + size[1] / 2, position[2] + size[2] / 2)
    return geometry.toNonIndexed()
  }
  // A small reveal between panels plus a 1 mm corner radius reads as furniture
  // rather than one solid block, while keeping the true panel sizes.
  const width = Math.max(0.8, size[0] - 0.6)
  const height = Math.max(0.8, size[1] - 0.6)
  const depth = Math.max(0.8, size[2] - 0.6)
  const radius = Math.min(1.2, Math.min(width, height, depth) / 3)
  const geometry = radius > 0.2
    ? new RoundedBoxGeometry(width, height, depth, 2, radius)
    : new BoxGeometry(width, height, depth)
  geometry.translate(position[0] + size[0] / 2, position[1] + size[1] / 2, position[2] + size[2] / 2)
  return geometry
}

/** Wall thickness of the extruded aluminium profile, mm. */
const PROFILE_WALL = 3

/** The maker's black of a plastic adjustable leg and a plinth corner clip. */
export const LEG_PLASTIC_COLOR = '#23272e'

/**
 * One strip of the L profile as its real extruded section: a 3 mm flange and a
 * 23 mm return, extruded along the run. The section is built in (depth, height)
 * and turned so the flange lies flush with the front face and the return runs
 * back into the carcass.
 */
function profileRailGeometry(length: number, spec: ProfileHandleSpec, height: number, footAtTop: boolean): BufferGeometry {
  const lip = spec.grooveDepth
  const foot = spec.grooveWidth
  const wall = Math.min(PROFILE_WALL, Math.max(1, height / 3))
  const shape = new Shape()
  if (footAtTop) {
    shape.moveTo(0, 0)
    shape.lineTo(wall, 0)
    shape.lineTo(wall, height - lip)
    shape.lineTo(foot, height - lip)
    shape.lineTo(foot, height)
    shape.lineTo(0, height)
  } else {
    shape.moveTo(0, 0)
    shape.lineTo(foot, 0)
    shape.lineTo(foot, lip)
    shape.lineTo(wall, lip)
    shape.lineTo(wall, height)
    shape.lineTo(0, height)
  }
  shape.closePath()
  const geometry = new ExtrudeGeometry(shape, { depth: length, bevelEnabled: false, curveSegments: 1 })
  // The extrusion (+Z) becomes the run along X and the section depth becomes -Z.
  geometry.rotateY(Math.PI / 2)
  return geometry
}

/**
 * The L profile in the reveal, as boxes: one stock strip across the base run
 * (or one short strip per front) and the same strip turned upside down under
 * the wall doors. Nothing runs down a side panel, so every piece is a
 * horizontal strip between the worktop and the fronts. The 3D body and the
 * isometric preview both draw this list.
 */
export interface ProfileRailBox {
  key: string
  /** Min corner, mm, Y up: the strip starts at the front face and runs back into the carcass. */
  position: [number, number, number]
  size: [number, number, number]
  /** The return of the L sits at the top of the strip (base run) or at the bottom (wall run). */
  footAtTop: boolean
}

export function profileRailBoxes(project: FurnitureProject): ProfileRailBox[] {
  const options = project.options
  const longLower = options.longLowerHandle && options.handleType !== 'none'
  if (!(longLower || options.handleType === 'profile')) return []
  const foot = profileById(options.handleProfile).grooveWidth
  const boxes: ProfileRailBox[] = []
  // Wall units are lifted WALL_MOUNT_HEIGHT off the floor, so the reveal above
  // a front has to be measured from the carcass top, not from options.height.
  const sideTops = project.parts
    .filter((part) => part.role === 'sideLeft' || part.role === 'sideRight' || part.role === 'upperSideLeft' || part.role === 'upperSideRight')
    .map((part) => part.assembly.position[1] + part.assembly.size[1])
  const carcassTop = sideTops.length ? Math.max(...sideTops) : options.height
  // The strip closes the reveal up to the nearest carcass top above the front.
  const topAbove = (frontTop: number) => {
    const above = sideTops.filter((top) => top >= frontTop - 1)
    return above.length ? Math.min(...above) : carcassTop
  }
  const frontFace = (part: { assembly: { position: number[]; size: number[] } }) =>
    part.assembly.position[2] + part.assembly.size[2] - foot
  const lowerDoor = (role: string) => role === 'doorLeft' || role === 'doorRight'
  // A wall front is lifted off the floor with the cabinet; its finger pull is
  // under the door, not over it, so the strip closes the reveal downwards.
  const upperUnit = options.mount === 'wall'
  const sideBottoms = project.parts
    .filter((part) => part.role === 'sideLeft' || part.role === 'sideRight' || part.role === 'upperSideLeft' || part.role === 'upperSideRight')
    .map((part) => part.assembly.position[1])
  const carcassBottom = sideBottoms.length ? Math.min(...sideBottoms) : 0
  // A long lower strip replaces the per-front pieces on the base run.
  const lowerDoors = project.parts.filter((part) => lowerDoor(part.role))
  if (longLower && lowerDoors.length && !upperUnit) {
    const top = Math.max(...lowerDoors.map((part) => part.assembly.position[1] + part.assembly.size[1]))
    boxes.push({
      key: 'profile-base', position: [0, top, frontFace(lowerDoors[0])],
      size: [options.width, Math.max(6, topAbove(top) - top), foot], footAtTop: true,
    })
  }
  for (const part of project.parts) {
    const isLowerDoor = lowerDoor(part.role)
    if (!isLowerDoor && part.role !== 'drawerFront') continue
    // A drawer front gets a separate horizontal bar/knob unless the routed
    // profile is the chosen handle type for the whole piece.
    if (part.role === 'drawerFront' && options.handleType !== 'profile') continue
    if (isLowerDoor && longLower && !upperUnit) continue
    const [x, y, z] = part.assembly.position
    const [w, h, d] = part.assembly.size
    if (upperUnit && isLowerDoor) {
      const height = y - carcassBottom
      if (height < 3) continue
      boxes.push({
        key: `profile-${part.code}`, position: [x, carcassBottom, z + d - foot],
        size: [Math.max(20, w), height, foot], footAtTop: false,
      })
      continue
    }
    const gap = topAbove(y + h) - (y + h)
    // A base door takes the whole reveal up to the worktop; a drawer front keeps
    // the stock width so the strip does not swallow the next drawer.
    const height = isLowerDoor ? gap : Math.min(PROFILE_REVEAL, gap)
    if (height < 3) continue
    boxes.push({
      key: `profile-${part.code}`, position: [x, y + h, z + d - foot],
      size: [Math.max(20, w), height, foot], footAtTop: true,
    })
  }
  const upperDoors = project.parts.filter((part) => part.role === 'upperDoorLeft' || part.role === 'upperDoorRight')
  if (options.handleType === 'profile' && upperDoors.length) {
    const bottom = Math.min(...upperDoors.map((part) => part.assembly.position[1]))
    const upperSides = project.parts.filter((part) => part.role === 'upperSideLeft' || part.role === 'upperSideRight')
    const carcassBottom = upperSides.length ? Math.min(...upperSides.map((part) => part.assembly.position[1])) : bottom - 18
    boxes.push({
      key: 'profile-upper', position: [0, carcassBottom, frontFace(upperDoors[0])],
      size: [options.width, Math.max(6, bottom - carcassBottom), foot], footAtTop: false,
    })
  }
  return boxes
}

/** The same strips as solid geometry, for the assembled body. */
function profileRailPieces(project: FurnitureProject): Array<{ key: string; geometry: BufferGeometry }> {
  const profile = profileById(project.options.handleProfile)
  return profileRailBoxes(project).map((box) => {
    const geometry = profileRailGeometry(box.size[0], profile, box.size[1], box.footAtTop)
    geometry.translate(box.position[0], box.position[1], box.position[2] + box.size[2])
    return { key: box.key, geometry }
  })
}

/**
 * A bar handle with two stand-off posts, the way a bought pull looks.
 *
 * `axis` is the bar's own direction in the world: X on an ordinary front, Z on
 * a front that is installed turned 90° (an under-bed drawer). On a Z-axis bar
 * `cx` is the world Z of the pull and `frontZ` is the X of the front face.
 */
function barHandlePieces(
  length: number, cx: number, cy: number, frontZ: number, horizontal: boolean, axis: 'x' | 'z' = 'x',
): BufferGeometry[] {
  const standoff = 28
  if (axis === 'z') {
    const bar = new CylinderGeometry(6, 6, length, 12)
    bar.rotateX(Math.PI / 2)
    bar.translate(frontZ + standoff, cy, cx)
    const pieces: BufferGeometry[] = [bar.toNonIndexed()]
    for (const side of [-1, 1]) {
      const post = new CylinderGeometry(5, 5, standoff, 10)
      post.rotateZ(Math.PI / 2)
      post.translate(frontZ + standoff / 2, cy + (horizontal ? 0 : side * (length / 2 - 20)), cx + (horizontal ? side * (length / 2 - 20) : 0))
      pieces.push(post.toNonIndexed())
    }
    return pieces
  }
  const bar = new CylinderGeometry(6, 6, length, 12)
  if (horizontal) bar.rotateZ(Math.PI / 2)
  bar.translate(cx, cy, frontZ + standoff)
  const pieces: BufferGeometry[] = [bar.toNonIndexed()]
  for (const side of [-1, 1]) {
    const post = new CylinderGeometry(5, 5, standoff, 10)
    post.rotateX(Math.PI / 2)
    post.translate(
      horizontal ? cx + side * (length / 2 - 20) : cx,
      horizontal ? cy : cy + side * (length / 2 - 20),
      frontZ + standoff / 2,
    )
    pieces.push(post.toNonIndexed())
  }
  return pieces
}

/** The handle geometry a front actually carries, read from its own joinery. */
interface FrontHandle {
  type: 'bar' | 'knob' | 'recessed'
  /** Assembly X of the handle centre. */
  cx: number
  /** Assembly Y of the bar/knob centre or the recessed pocket centre. */
  cy: number
  /** Front face Z of the part. */
  frontZ: number
  horizontal?: boolean
  /** The bar's direction in the world, and the face the pull is screwed to. */
  axis?: 'x' | 'z'
  length?: number
  height?: number
  depth?: number
  shape?: 'rect' | 'round' | 'oval'
  radius?: number
}

/**
 * Read the pull from the drilled holes and milled pocket instead of guessing it
 * from the options: the 3D body then always agrees with the G-code, including an
 * explicit handle height, a vertical bar and a shaped recessed pocket.
 */
function frontHandle(part: ProjectPart): FrontHandle | null {
  const [px, py, pz] = part.assembly.position
  const [pw, ph, pd] = part.assembly.size
  const partTop = py + ph
  // An under-bed drawer front is cut as a wide panel and installed turned 90°:
  // its 18 mm edge faces out along X while its width runs along Z. Its bores
  // were drilled across the part width, so they land on Z and the pull has to be
  // drawn on that face - otherwise the bar floats behind the bed.
  const sideways = pw <= 24 && pd > pw * 3
  const frontFace = sideways ? px + pw : pz + pd
  const holes = part.features.filter((feature) => feature.kind === 'handleHole')
  if (holes.length >= 2) {
    const [first, second] = holes
    const dx = Math.abs(second.x - first.x)
    const dy = Math.abs(second.y - first.y)
    const horizontal = dx >= dy
    const spacing = horizontal ? dx : dy
    return {
      type: 'bar',
      horizontal,
      cx: sideways ? pz + (first.x + second.x) / 2 : px + (first.x + second.x) / 2,
      cy: partTop - (first.y + second.y) / 2,
      frontZ: frontFace,
      axis: sideways ? 'z' : 'x',
      length: Math.max(60, spacing + 40),
    }
  }
  if (holes.length === 1) {
    return {
      type: 'knob',
      cx: sideways ? pz + holes[0].x : px + holes[0].x,
      cy: partTop - holes[0].y,
      frontZ: frontFace,
      axis: sideways ? 'z' : 'x',
    }
  }
  const pocket = part.features.find((feature) => feature.kind === 'pocket')
  if (pocket) {
    const length = Math.max(20, pocket.length ?? 90)
    const height = Math.max(10, pocket.width ?? 42)
    const depth = Math.max(1, pocket.depth ?? 12)
    return {
      type: 'recessed',
      cx: sideways ? pz + pocket.x + length / 2 : px + pocket.x + length / 2,
      cy: partTop - (pocket.y + height / 2),
      frontZ: frontFace,
      axis: sideways ? 'z' : 'x',
      length,
      height,
      depth,
      shape: pocket.shape,
      radius: pocket.radius,
    }
  }
  return null
}

/** Metal handles for the assembled view, merged into the furniture body. */
function handlePieces(project: FurnitureProject): BufferGeometry[] {
  const pieces: BufferGeometry[] = []
  const options = project.options
  const lowerDoor = (role: string) => role === 'doorLeft' || role === 'doorRight'
  const upperDoor = (role: string) => role === 'upperDoorLeft' || role === 'upperDoorRight'
  const longLower = options.longLowerHandle && options.handleType !== 'none'
  const profileFronts = longLower || options.handleType === 'profile'
  if (profileFronts) {
    for (const piece of profileRailPieces(project)) pieces.push(piece.geometry)
  }
  const pullType = options.handleType === 'bar' || options.handleType === 'knob' || options.handleType === 'recessed'
    // A sliding leaf always carries its own recessed pull, whatever the handle
    // type chosen for the hinged doors.
    || options.doorStyle === 'sliding'
  for (const part of project.parts) {
    const isLowerDoor = lowerDoor(part.role)
    const isUpperDoor = upperDoor(part.role)
    const isDrawerFront = part.role === 'drawerFront'
    // The profile rail replaces every separate handle on the base doors. A
    // drawer front keeps its own horizontal pull unless the profile itself was
    // chosen as the handle for drawers.
    if (profileFronts && (isLowerDoor || (isDrawerFront && options.handleType === 'profile'))) continue
    if (!pullType || !(isLowerDoor || isUpperDoor || isDrawerFront)) continue
    const handle = frontHandle(part)
    if (!handle) continue
    const sideways = handle.axis === 'z'
    if (handle.type === 'bar') {
      pieces.push(...barHandlePieces(handle.length ?? 160, handle.cx, handle.cy, handle.frontZ, handle.horizontal ?? true, handle.axis ?? 'x'))
    } else if (handle.type === 'knob') {
      const knob = new RoundedBoxGeometry(28, 28, 28, 3, 8)
      if (sideways) knob.translate(handle.frontZ + 12, handle.cy, handle.cx)
      else knob.translate(handle.cx, handle.cy, handle.frontZ + 12)
      pieces.push(knob)
    } else {
      // A recessed pull is a milled void, not a fitting: the panel geometry
      // already cuts the pocket, so the assembled body adds no metal that would
      // protrude from the face.
      continue
    }
  }
  return pieces
}

/** Chrome wardrobe rail: a tube along the run, drawn as hardware. */
function railGeometry(spec: HangingRailSpec): BufferGeometry {
  const tube = new CylinderGeometry(spec.diameter / 2, spec.diameter / 2, spec.length, 20)
  tube.rotateZ(Math.PI / 2)
  tube.translate(spec.position[0] + spec.length / 2, spec.position[1], spec.position[2])
  // The panels are non-indexed, so the tube has to be too before they merge.
  return tube.toNonIndexed()
}

/** GTV F466 flange disc and its collar, mm. */
const RAIL_HOLDER_FLANGE_DIAMETER = 45
const RAIL_HOLDER_FLANGE_THICKNESS = 8
const RAIL_HOLDER_COLLAR_DIAMETER = 32
const RAIL_HOLDER_COLLAR_LENGTH = 20
/** The rod stops this far short of the panel face, as the holder needs room. */
const RAIL_HOLDER_FACE_GAP = 5

/** Where the two GTV holders of one rail segment sit, assembly coordinates. */
export interface RailHolderPlacement {
  key: string
  /** Centre of the flange, mm, Y up. */
  position: [number, number, number]
  side: 'left' | 'right'
  nameKey: 'ui.hw_rail_holder'
}

export function railHolderPlacements(project: FurnitureProject): RailHolderPlacement[] {
  return railSpecs(project).flatMap((rail, index) => (['left', 'right'] as const).map((side) => ({
    key: `rail-holder-${index}-${side}`,
    position: [
      side === 'left' ? rail.position[0] - RAIL_HOLDER_FACE_GAP : rail.position[0] + rail.length + RAIL_HOLDER_FACE_GAP,
      rail.position[1],
      rail.position[2],
    ] as [number, number, number],
    side,
    nameKey: 'ui.hw_rail_holder' as const,
  })))
}

/**
 * One GTV-style holder: the chrome flange screwed flat to the side or the
 * partition, and the short collar that carries the Ø25 tube. Built around the
 * panel face so the rod ends inside the collar.
 */
function railHolderGeometry(spec: HangingRailSpec, side: 'left' | 'right'): BufferGeometry {
  const direction = side === 'left' ? 1 : -1
  const faceX = side === 'left'
    ? spec.position[0] - RAIL_HOLDER_FACE_GAP
    : spec.position[0] + spec.length + RAIL_HOLDER_FACE_GAP
  const [, y, z] = spec.position
  const flange = new CylinderGeometry(RAIL_HOLDER_FLANGE_DIAMETER / 2, RAIL_HOLDER_FLANGE_DIAMETER / 2, RAIL_HOLDER_FLANGE_THICKNESS, 24)
  flange.rotateZ(Math.PI / 2)
  flange.translate(faceX + direction * (RAIL_HOLDER_FLANGE_THICKNESS / 2), y, z)
  const collar = new CylinderGeometry(RAIL_HOLDER_COLLAR_DIAMETER / 2, RAIL_HOLDER_COLLAR_DIAMETER / 2, RAIL_HOLDER_COLLAR_LENGTH, 20)
  collar.rotateZ(Math.PI / 2)
  collar.translate(
    faceX + direction * (RAIL_HOLDER_FLANGE_THICKNESS + RAIL_HOLDER_COLLAR_LENGTH / 2), y, z,
  )
  const pieces = [flange.toNonIndexed(), collar.toNonIndexed()]
  const merged = mergeGeometryList(pieces)
  for (const piece of pieces) piece.dispose()
  // A failed merge still has to leave a visible fitting: fall back to the flange.
  return merged ?? new CylinderGeometry(RAIL_HOLDER_FLANGE_DIAMETER / 2, RAIL_HOLDER_FLANGE_DIAMETER / 2, RAIL_HOLDER_FLANGE_THICKNESS, 24)
    .rotateZ(Math.PI / 2)
    .translate(faceX + direction * (RAIL_HOLDER_FLANGE_THICKNESS / 2), y, z)
}

/** The two holders of one rail segment, as solid metal bodies. */
export function railHolderGeometries(spec: HangingRailSpec): BufferGeometry[] {
  return (['left', 'right'] as const).map((side) => railHolderGeometry(spec, side))
}

/**
 * One black plastic adjustable leg, as sold for kitchen plinths: a Ć50 floor
 * plate, a Ć30 threaded body with an adjuster collar, and a Ć50 top plate that
 * screws to the underside of the carcass. Height is the floor-to-carcass gap.
 */
function legPieceGeometry(height: number): BufferGeometry {
  const top = Math.max(10, height - 6)
  const stemHeight = Math.max(6, top - 6)
  const pieces: BufferGeometry[] = []
  const base = new CylinderGeometry(25, 25, 6, 20).toNonIndexed()
  base.translate(0, 3, 0)
  pieces.push(base)
  const stem = new CylinderGeometry(15, 15, stemHeight, 20).toNonIndexed()
  stem.translate(0, 6 + stemHeight / 2, 0)
  pieces.push(stem)
  // The adjuster ring sits just under the carcass plate, like the real fitting.
  const collar = new CylinderGeometry(19, 19, 7, 20).toNonIndexed()
  collar.translate(0, Math.max(12, top - 10), 0)
  pieces.push(collar)
  const plate = new CylinderGeometry(25, 25, 6, 20).toNonIndexed()
  plate.translate(0, height - 3, 0)
  pieces.push(plate)
  const merged = mergeGeometryList(pieces)
  for (const piece of pieces) piece.dispose()
  return merged ?? new CylinderGeometry(15, 15, height, 16).toNonIndexed()
}

/** Where the adjustable legs stand: two rows, a third column on a wide run. */
function legPlacements(project: FurnitureProject): Array<{ key: string; x: number; z: number; height: number }> {
  const { plinthHeight, legHeight, width, depth, plinthSetback } = project.options
  const height = Math.max(plinthHeight, legHeight ?? 0)
  // A piece whose bill of parts already carries legs (a table, a bench) must
  // not grow a second set of feet inside the carcass.
  if (height <= 0 || project.parts.some((part) => part.role === 'leg')) return []
  const positions: Array<{ key: string; x: number; z: number; height: number }> = []
  const inset = 55
  // Front legs stay behind the recessed plinth, rear legs near the back edge.
  const frontZ = Math.max(80, depth - plinthSetback - 44)
  const columns = width > 1200 ? 3 : 2
  for (const z of [50, frontZ]) {
    for (let index = 0; index < columns; index += 1) {
      const x = inset + ((width - inset * 2) * index) / Math.max(1, columns - 1)
      positions.push({ key: `leg-${index}-${Math.round(z)}`, x, z, height })
    }
  }
  return positions
}

function legPieces(project: FurnitureProject): BufferGeometry[] {
  return legPlacements(project).map((leg) => {
    const geometry = legPieceGeometry(leg.height)
    geometry.translate(leg.x, 0, leg.z)
    return geometry
  })
}

/**
 * A composition is drawn unit by unit, exactly as it is built: each unit's own
 * handles, feet, rails and profile strips in its own place, shifted by the
 * laid-out unit position.
 */
function compositionViews(project: FurnitureProject) {
  return project.composition ? compositionUnitProjects(project.composition) : null
}

/** Metal handles of the piece; per unit on a composition. */
function projectHandlePieces(project: FurnitureProject): BufferGeometry[] {
  const views = compositionViews(project)
  if (!views) return handlePieces(project)
  const pieces: BufferGeometry[] = []
  for (const view of views) {
    for (const geometry of handlePieces(view.project)) {
      geometry.translate(view.x, view.y, 0)
      pieces.push(geometry)
    }
  }
  return pieces
}

/** Bought legs of the piece; per unit on a composition. */
function projectLegPieces(project: FurnitureProject): BufferGeometry[] {
  const views = compositionViews(project)
  if (!views) return legPieces(project)
  const pieces: BufferGeometry[] = []
  for (const view of views) {
    for (const geometry of legPieces(view.project)) {
      geometry.translate(view.x, view.y, 0)
      pieces.push(geometry)
    }
  }
  return pieces
}

/** Chrome wardrobe rails and their GTV holders; per unit on a composition. */
function projectRailGeometries(project: FurnitureProject): BufferGeometry[] {
  const pieces = (piece: FurnitureProject): BufferGeometry[] => railSpecs(piece).flatMap((rail) => [
    railGeometry(rail),
    ...railHolderGeometries(rail),
  ])
  const views = compositionViews(project)
  if (!views) return pieces(project)
  return views.flatMap((view) => pieces(view.project).map((geometry) => {
    geometry.translate(view.x, view.y, 0)
    return geometry
  }))
}

/**
 * Sliding leaves carry no drawn rail: the bought Häfele guide (404.14.31x) is
 * pressed into the groove milled in the top and bottom panel, and the top
 * fixator (404.19.320) and bottom roller (404.20.340) sit in the leaf's own
 * edge groove, so nothing of the mechanism shows on a closed cabinet. It is
 * proved by the machined groove and ordered in the hardware bill instead.
 */
/** Routed L-profile strips; per unit on a composition. */
function projectProfilePieces(project: FurnitureProject): Array<{ key: string; geometry: BufferGeometry }> {
  const views = compositionViews(project)
  if (!views) return profileRailPieces(project)
  const pieces: Array<{ key: string; geometry: BufferGeometry }> = []
  for (const view of views) {
    for (const piece of profileRailPieces(view.project)) {
      piece.geometry.translate(view.x, view.y, 0)
      pieces.push({ key: `${view.unit.id}-${piece.key}`, geometry: piece.geometry })
    }
  }
  return pieces
}



export interface AssembledGroup {
  key: 'carcass' | 'fronts' | 'worktop' | 'plinth' | 'legs' | 'hardware'
  geometry: BufferGeometry
  color: string
  material: string
}

/** The assembled furniture split into the shop's colour groups. */
export function assembledProjectGroups(project: FurnitureProject): AssembledGroup[] {
  type GroupKey = AssembledGroup['key']
  // A part with its own wood colour gets its own bucket under the same group
  // key, so the piece shows each chosen colour instead of one merged block.
  const buckets = new Map<string, { key: GroupKey; color?: string; pieces: BufferGeometry[] }>()
  const pushPiece = (key: GroupKey, geometry: BufferGeometry, color?: string) => {
    const id = `${key}|${color ?? ''}`
    const bucket = buckets.get(id) ?? { key, ...(color ? { color } : {}), pieces: [] }
    bucket.pieces.push(geometry)
    buckets.set(id, bucket)
  }
  const accentPiece = (key: GroupKey, geometry: BufferGeometry) => {
    const id = `${key}|`
    const bucket = buckets.get(id) ?? { key, pieces: [] }
    bucket.pieces.push(geometry)
    buckets.set(id, bucket)
  }
  for (const part of project.parts) {
    const geometry = boxAt(part.assembly.position, part.assembly.size, part.shape ?? 'rect')
    const role = part.role
    const chosen = partWoodColor(project.options, part)
    if (role === 'doorLeft' || role === 'doorRight' || role === 'upperDoorLeft' || role === 'upperDoorRight' || role === 'drawerFront') pushPiece('fronts', geometry, chosen)
    else if (role === 'worktop') pushPiece('worktop', geometry, chosen)
    else if (role === 'plinth') pushPiece('plinth', geometry, chosen)
    else pushPiece('carcass', geometry, chosen)
  }
  for (const geometry of projectLegPieces(project)) accentPiece('legs', geometry)
  for (const geometry of projectHandlePieces(project)) accentPiece('hardware', geometry)
  for (const rail of projectRailGeometries(project)) accentPiece('hardware', rail)
  const style = projectGroupStyle(project)
  const result: AssembledGroup[] = []
  const styleKey: Record<Exclude<GroupKey, 'legs'>, 'carcass' | 'front' | 'worktop' | 'plinth' | 'metal'> = {
    carcass: 'carcass', fronts: 'front', worktop: 'worktop', plinth: 'plinth', hardware: 'metal',
  }
  const order: GroupKey[] = ['carcass', 'fronts', 'worktop', 'plinth', 'legs', 'hardware']
  const ordered = [...buckets.values()].sort((first, second) => order.indexOf(first.key) - order.indexOf(second.key))
  for (const bucket of ordered) {
    const merged = mergeGeometryList(bucket.pieces)
    for (const piece of bucket.pieces) piece.dispose()
    if (!merged) continue
    merged.computeVertexNormals()
    merged.computeBoundingBox()
    merged.computeBoundingSphere()
    result.push(bucket.key === 'legs'
      ? { key: bucket.key, geometry: merged, color: LEG_PLASTIC_COLOR, material: 'plastic' }
      : bucket.color
        ? { key: bucket.key, geometry: merged, color: bucket.color, material: 'wood' }
        : { key: bucket.key, geometry: merged, ...style[styleKey[bucket.key]] })
  }
  return result
}

/**
 * The same groups, shifted so the whole piece stands on the scene floor.
 *
 * The main viewport grounds every mesh on its own, so a cabinet added as five
 * groups used to scatter: the worktop lay on the floor, the carcass stood next
 * to it and the hardware sat somewhere else. Shifting all groups by the same
 * amount keeps the assembly together, and a wall unit is shown resting on the
 * floor rather than floating at wall height in an empty scene.
 */
export function assembledProjectSceneGroups(project: FurnitureProject): AssembledGroup[] {
  const groups = assembledProjectGroups(project)
  if (!groups.length) return groups
  let minY = Number.POSITIVE_INFINITY
  for (const group of groups) {
    group.geometry.computeBoundingBox()
    minY = Math.min(minY, group.geometry.boundingBox?.min.y ?? 0)
  }
  if (!Number.isFinite(minY) || Math.abs(minY) < 0.01) return groups
  for (const group of groups) {
    group.geometry.translate(0, -minY, 0)
    group.geometry.computeBoundingBox()
    group.geometry.computeBoundingSphere()
  }
  return groups
}

/** One body: the complete furniture, every panel in place. */
export function assembledProjectGeometry(project: FurnitureProject): BufferGeometry {
  const pieces = project.parts.map((part) => boxAt(part.assembly.position, part.assembly.size, part.shape ?? 'rect'))
  pieces.push(...projectHandlePieces(project))
  pieces.push(...projectLegPieces(project))
  pieces.push(...projectRailGeometries(project))
  const merged = mergeGeometryList(pieces)
  for (const piece of pieces) piece.dispose()
  const geometry = merged ?? pieces[0] ?? new BoxGeometry(1, 1, 1)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

/** One body per part for the small 3D look: the same boxes the shop machines. */
export interface ProjectBody {
  key: string
  role: string
  nameKey: string
  /** Panel material id, so the body shows the finish it is cut from. */
  material: string
  geometry: BufferGeometry
}

export function projectBodies(project: FurnitureProject): ProjectBody[] {
  const bodies: ProjectBody[] = project.parts.map((part) => ({
    key: part.code, role: part.role, nameKey: part.nameKey, material: part.material,
    geometry: boxAt(part.assembly.position, part.assembly.size, part.shape ?? 'rect'),
  }))
  projectRailGeometries(project).forEach((geometry, index) => {
    bodies.push({ key: index === 0 ? 'rail' : `rail-${index}`, role: 'rail', nameKey: 'ui.hw_hanging_rail', material: 'steel', geometry })
  })
  // The routed L profile is metal, not a panel: it gets its own bodies so it
  // can be picked and seen in the reveal like the rail of a wardrobe.
  for (const piece of projectProfilePieces(project)) {
    bodies.push({ key: piece.key, role: 'profile', nameKey: 'ui.hw_handle_profile', material: 'steel', geometry: piece.geometry })
  }
  // Bought black plastic legs. They are drawn as the real Ć30 fitting, not as
  // a square block, so the plinth run looks like a kitchen and not a crate.
  const legs = projectLegPieces(project)
  if (legs.length) {
    const merged = mergeGeometryList(legs)
    for (const piece of legs) piece.dispose()
    if (merged) {
      merged.computeVertexNormals()
      merged.computeBoundingBox()
      merged.computeBoundingSphere()
      bodies.push({ key: 'legs', role: 'leg', nameKey: 'ui.hw_legs', material: 'plastic', geometry: merged })
    }
  }
  return bodies
}

/**
 * A fitting on a finished piece, as a box both the 3D look and the small
 * isometric drawing place from the same numbers.
 */
export type HardwareRole = 'hardware' | 'hardwareHidden'

export interface HardwareBox {
  key: string
  /** `hardware` shows on the outside, `hardwareHidden` sits inside the panels. */
  role: HardwareRole
  /** `ui.` key of the fitting type, so a click on it says what it is. */
  nameKey: string
  /** Min corner, mm, Y up. */
  position: [number, number, number]
  size: [number, number, number]
  /** A round leg is drawn as a cylinder in the picture, not as a cube. */
  shape?: 'rect' | 'round'
}

/** The fitting each drilled or milled joinery feature belongs to. */
const JOINERY_NAMES: Partial<Record<string, string>> = {  hingeCup: 'ui.hw_hinges',
  hingePlate: 'ui.hw_plates',
  drawerSlide: 'ui.hw_slides',
  shelfPin: 'ui.hw_shelf_pins',
  minifix: 'ui.hw_minifix',
  confirmat: 'ui.hw_confirmat',
  dowel: 'ui.hw_dowels',
}

/**
 * Panel axes ordered as (feature x, feature y, panel thickness) in assembly
 * coordinates. A part's own coordinates always run width × height, and the
 * assembled piece keeps that convention — width along X, height along Y,
 * thickness along Z — except for a side panel or a drawer side, which stands
 * on edge: its width (depth) runs along Z and its thickness along X.
 */
function panelAxes(part: ProjectPart): [number, number, number] {
  const role = part.role
  if (role === 'sideLeft' || role === 'sideRight' || role === 'upperSideLeft' || role === 'upperSideRight'
    || role === 'divider' || role === 'drawerSide') return [2, 1, 0]
  return [0, 1, 2]
}

/** Fittings that are worth drawing: the ones the shop recognises and touches. */
const DRAWN_FITTINGS = new Set(['hingeCup', 'hingePlate', 'drawerSlide'])

/**
 * The joinery hardware of a piece: hinge cups and plates, runner screws,
 * shelf pins and connectors. All of it sits inside the panels, so it is the
 * hidden half of the fitting list and shows only when the shop asks for it.
 */
function fittingBoxes(project: FurnitureProject): HardwareBox[] {
  const boxes: HardwareBox[] = []
  for (const part of project.parts) {
    for (const feature of part.features) {
      // Shelf pins, dowels, confirmats and cam connectors are counted in the
      // bill but not drawn: a cabinet full of amber pegs read as loose
      // hardware and hid the hinges and runners the shop actually checks.
      if (!DRAWN_FITTINGS.has(feature.kind)) continue
      const nameKey = feature.tag === 'genifix' ? 'ui.hw_genifix'
        : feature.tag === 'cabineo' || feature.tag === 'cabineo-pilot' ? 'ui.hw_cabineo'
          : JOINERY_NAMES[feature.kind]
      if (!nameKey) continue
      const diameter = Math.max(3, Math.min(40, feature.diameter ?? 8))
      // A 5 mm plate screw would be invisible: draw the plate body and the
      // runner bracket at their real footprint, not at the drill size.
      const display = feature.kind === 'hingePlate' ? Math.max(diameter, 34)
        : feature.kind === 'drawerSlide' ? Math.max(diameter, 26)
          : diameter
      const [alongX, alongY, through] = panelAxes(part)
      const size = part.assembly.size
      const limit = (value: number, extent: number) => Math.min(Math.max(display / 2, value), Math.max(display / 2, extent - display / 2))
      const centre: [number, number, number] = [
        part.assembly.position[0], part.assembly.position[1], part.assembly.position[2],
      ]
      centre[alongX] += limit(feature.x, size[alongX])
      centre[alongY] += limit(feature.y, size[alongY])
      centre[through] += size[through] / 2
      const box: [number, number, number] = [0, 0, 0]
      box[alongX] = display
      box[alongY] = display
      box[through] = Math.max(3, size[through] * 0.9)
      // A hinge plate and a drawer runner are screwed to the inside of a
      // carcass panel: they stay visible when a front is opened. The cup lives
      // inside the door and only appears in the x-ray view.
      const exposed = feature.kind === 'hingePlate' || feature.kind === 'drawerSlide'
      boxes.push({
        key: `${part.code}-${feature.id}`,
        role: exposed ? 'hardware' : 'hardwareHidden',
        nameKey,
        position: [centre[0] - box[0] / 2, centre[1] - box[1] / 2, centre[2] - box[2] / 2],
        size: box,
      })
    }
  }
  return boxes
}

/** Handles and adjustable feet: the fittings a finished piece shows. */
function visibleHardwareBoxes(project: FurnitureProject): HardwareBox[] {
  const options = project.options
  const boxes: HardwareBox[] = []
  const lowerDoor = (role: string) => role === 'doorLeft' || role === 'doorRight'
  const upperDoor = (role: string) => role === 'upperDoorLeft' || role === 'upperDoorRight'
  const profileFronts = (options.longLowerHandle && options.handleType !== 'none') || options.handleType === 'profile'
  const pullType = options.handleType === 'bar' || options.handleType === 'knob' || options.handleType === 'recessed'
    // A sliding leaf always carries its own recessed pull, whatever the handle
    // type chosen for the hinged doors.
    || options.doorStyle === 'sliding'
  for (const part of project.parts) {
    const lower = lowerDoor(part.role)
    const upper = upperDoor(part.role)
    const drawer = part.role === 'drawerFront'
    if (!lower && !upper && !drawer) continue
    // The routed profile replaces the separate handles on the base doors; a
    // drawer front still carries its own centred horizontal pull.
    if (profileFronts && (lower || (drawer && options.handleType === 'profile'))) continue
    if (!pullType) continue
    const handle = frontHandle(part)
    if (!handle) continue
    const key = `fitting-${part.code}`
    if (handle.type === 'bar') {
      // A bar stands 28 mm off the front on two posts, as a bought pull does;
      // the posts screw into the same holes the program drills.
      const standoff = 28
      const length = handle.length ?? 160
      const horizontal = handle.horizontal ?? true
      if (horizontal) {
        boxes.push({
          key: `${key}-bar`, role: 'hardware', nameKey: 'ui.hw_handles',
          position: [handle.cx - length / 2, handle.cy - 6, handle.frontZ + standoff], size: [length, 12, 12],
        })
        for (const side of [-1, 1]) {
          boxes.push({
            key: `${key}-post-${side}`, role: 'hardware', nameKey: 'ui.hw_handles',
            position: [handle.cx + side * (length / 2 - 20) - 6, handle.cy - 6, handle.frontZ], size: [12, 12, standoff],
          })
        }
      } else {
        // A vertical pull on a tall door: the two holes stack in Y.
        boxes.push({
          key: `${key}-bar`, role: 'hardware', nameKey: 'ui.hw_handles',
          position: [handle.cx - 6, handle.cy - length / 2, handle.frontZ + standoff], size: [12, length, 12],
        })
        for (const side of [-1, 1]) {
          boxes.push({
            key: `${key}-post-${side}`, role: 'hardware', nameKey: 'ui.hw_handles',
            position: [handle.cx - 6, handle.cy + side * (length / 2 - 20) - 6, handle.frontZ], size: [12, 12, standoff],
          })
        }
      }
    } else if (handle.type === 'knob') {
      boxes.push({
        key, role: 'hardware', nameKey: 'ui.hw_handles',
        position: [handle.cx - 14, handle.cy - 14, handle.frontZ + 5], size: [28, 28, 28],
      })
    } else {
      // A recessed pull is a milled void, not a fitting. Only its shadow reads
      // in a shaded view, so the body is a shallow strip standing 0.6 mm proud
      // of the leaf face: enough to draw cleanly in front of the panel it is
      // milled into, far too little to look like a block screwed onto the door.
      // Painted dark, the strip reads as the milled slot itself; sunk flush with
      // the leaf it z-fought with the panel and showed only a bitten-off
      // fragment, so both grips seemed to sit at the wrong height. The 3D view
      // hides it together with its own front, so it never floats when the fronts
      // are taken off.
      const length = handle.length ?? 90
      const height = handle.height ?? 42
      // Its own key: the strip is drawn as its own body so it can follow the
      // front it belongs to, instead of merging into the run of hard fittings.
      boxes.push({
        key: `${key}-recess`, role: 'hardware', nameKey: 'ui.hw_handles',
        position: [handle.cx - length / 2, handle.cy - height / 2, handle.frontZ - 1.0], size: [length, height, 1.6],
      })
    }
  }
  // A hinge is not a 5 mm screw hole: when the front is opened the arm is
  // what the shop recognises. Draw one metal body at every cup, reaching back
  // to the plate on the side panel.
  for (const part of project.parts) {
    const lower = lowerDoor(part.role)
    const upper = upperDoor(part.role)
    if (!lower && !upper) continue
    const doorX = part.assembly.position[0]
    const doorY = part.assembly.position[1]
    const doorZ = part.assembly.position[2]
    const doorW = part.assembly.size[0]
    const leftHinged = part.role.endsWith('Left')
    for (const cup of part.features.filter((feature) => feature.kind === 'hingeCup')) {
      const armW = 34
      const x = leftHinged ? doorX + 10 : doorX + doorW - 10 - armW
      boxes.push({
        key: `${part.code}-hinge-${cup.id}`, role: 'hardware', nameKey: 'ui.hw_hinges',
        position: [x, doorY + cup.y - 25, doorZ - 55], size: [armW, 50, 60],
      })
    }
  }
  // A wall unit hangs on two cabinet hangers tucked under the top panel, one
  // left and one right. They are what the fitter screws to the wall, so the 3D
  // look shows the metal bodies even when the doors are closed.
  const hangerTop = project.parts.find((part) => part.role === 'upperTop')
    ?? (options.mount === 'wall' ? project.parts.find((part) => part.role === 'top') : undefined)
  if (hangerTop) {
    const [topX, topY] = hangerTop.assembly.position
    const topW = hangerTop.assembly.size[0]
    const hangerW = Math.min(56, Math.max(24, topW / 5))
    const inset = Math.min(64, Math.max(20, topW / 4))
    for (const side of ['left', 'right'] as const) {
      const x = side === 'left' ? topX + inset : topX + topW - inset - hangerW
      boxes.push({
        key: `wall-bracket-${side}`, role: 'hardware',
        nameKey: side === 'left' ? 'ui.hw_wall_bracket_left' : 'ui.hw_wall_bracket_right',
        position: [x, topY - 46, 10], size: [hangerW, 46, 22],
      })
    }
  }
  // Adjustable legs stand under the carcass. A bill that already carries legs
  // (a table, a bench) needs no second set here. The drawing shows the black
  // Ć30 kitchen leg as a round fitting; the 3D look builds the same leg as a
  // cylinder in projectBodies, so it is not drawn twice there.
  const legHeight = Math.max(options.plinthHeight, options.legHeight ?? 0)
  if (legHeight > 0 && !project.parts.some((part) => part.role === 'leg')) {
    const inset = 55
    const frontZ = Math.max(80, options.depth - options.plinthSetback - 44)
    const columns = options.width > 1200 ? 3 : 2
    for (const z of [50, frontZ]) {
      for (let index = 0; index < columns; index += 1) {
        const x = inset + ((options.width - inset * 2) * index) / Math.max(1, columns - 1)
        boxes.push({
          key: `leg-${index}-${z}`, role: 'hardware', nameKey: 'ui.hw_legs',
          position: [x - 25, 0, z - 25], size: [50, legHeight, 50], shape: 'round',
        })
      }
    }
  }
  // A drawer runs on two bought runners. The box side is where the runner is
  // screwed on, so the rail is drawn on the outer face of every box side: with
  // the drawer front see-through the shop can check that each drawer has one.
  for (const part of project.parts) {
    if (part.role !== 'drawerSide') continue
    const [x, y, z] = part.assembly.position
    const [w, h, d] = part.assembly.size
    const length = Math.max(80, Math.min(Math.max(80, d - 40), 450))
    const outer = x + w / 2 < options.width / 2 ? x - 11 : x + w
    boxes.push({
      key: `runner-${part.code}`, role: 'hardware', nameKey: 'ui.hw_slides',
      position: [outer, y + Math.max(8, h * 0.16), z + (d - length) / 2],
      size: [11, Math.min(40, Math.max(24, h * 0.5)), length],
    })
  }
  // Two plinth boards meet at each front corner. The shop clips the joint with
  // a plastic corner instead of leaving an open butt joint, so the corner is
  // drawn as a dark vertical angle on both ends of the plinth board.
  if (options.plinthHeight > 0 && options.mount !== 'wall' && project.parts.some((part) => part.role === 'plinth')) {
    const height = Math.min(options.plinthHeight, Math.max(20, options.height / 4))
    const plinthZ = Math.max(0, options.depth - options.thickness - options.plinthSetback)
    for (const side of ['left', 'right'] as const) {
      const x = side === 'left' ? 0 : Math.max(0, options.width - 12)
      boxes.push({
        key: `plinth-corner-front-${side}`, role: 'hardware', nameKey: 'ui.hw_plinth_corner',
        position: [x, 0, plinthZ - 2], size: [12, height, 4],
      })
      boxes.push({
        key: `plinth-corner-return-${side}`, role: 'hardware', nameKey: 'ui.hw_plinth_corner',
        position: [side === 'left' ? 0 : options.width - 4, 0, plinthZ - 10], size: [4, height, 14],
      })
    }
  }
  return boxes
}

/** Every fitting a piece carries, hidden joinery included. */
export function hardwareBoxes(project: FurnitureProject): HardwareBox[] {
  if (project.composition) {
    // The combined project's options describe the whole run, not a cabinet, so
    // its per-unit fittings have to come from each unit's own bill of parts.
    const boxes: HardwareBox[] = []
    for (const view of compositionUnitProjects(project.composition)) {
      for (const box of visibleHardwareBoxes(view.project)) {
        boxes.push({
          ...box,
          key: `${view.unit.id}-${box.key}`,
          position: [box.position[0] + view.x, box.position[1] + view.y, box.position[2]],
        })
      }
    }
    boxes.push(...fittingBoxes(project))
    return boxes
  }
  return [...visibleHardwareBoxes(project), ...fittingBoxes(project)]
}

/**
 * The fittings as two bodies: what the shop sees, and what is inside the
 * carcass. Merging the lot keeps the 3D look light even on a big kitchen run.
 */
export function projectHardwareBodies(project: FurnitureProject): ProjectBody[] {
  const boxes = hardwareBoxes(project)
  const groups: Array<{ role: HardwareRole; nameKey: string }> = [
    { role: 'hardware', nameKey: 'ui.preview_hardware' },
    { role: 'hardwareHidden', nameKey: 'ui.preview_hardware_hidden' },
  ]
  const bodies: ProjectBody[] = []
  // A milled-pull strip belongs to one front and is hidden with it, so it
  // cannot ride in the merged fitting body; each strip is its own small body.
  for (const strip of boxes.filter((box) => box.key.endsWith('-recess'))) {
    const geometry = new BoxGeometry(Math.max(1, strip.size[0]), Math.max(1, strip.size[1]), Math.max(1, strip.size[2])).toNonIndexed()
    geometry.translate(strip.position[0] + strip.size[0] / 2, strip.position[1] + strip.size[1] / 2, strip.position[2] + strip.size[2] / 2)
    // The dark plastic reading makes the strip a shadowed slot in the face
    // rather than another metal pull lying on it.
    bodies.push({ key: strip.key, role: strip.role, nameKey: strip.nameKey, material: 'plastic', geometry })
  }
  const mergedBoxes = boxes.filter((box) => !box.key.endsWith('-recess'))
  for (const group of groups) {
    // Legs are built as real cylinders in projectBodies, not as boxes here.
    const pieces = mergedBoxes
      .filter((box) => box.role === group.role && box.nameKey !== 'ui.hw_legs')
      .map((box) => {
      const geometry = new BoxGeometry(
        Math.max(1, box.size[0]), Math.max(1, box.size[1]), Math.max(1, box.size[2]),
      )
      geometry.translate(box.position[0] + box.size[0] / 2, box.position[1] + box.size[1] / 2, box.position[2] + box.size[2] / 2)
      return geometry
    })
    if (!pieces.length) continue
    const merged = mergeGeometryList(pieces)
    for (const piece of pieces) piece.dispose()
    if (!merged) continue
    merged.computeVertexNormals()
    merged.computeBoundingBox()
    merged.computeBoundingSphere()
    bodies.push({ key: group.role, role: group.role, nameKey: group.nameKey, material: 'steel', geometry: merged })
  }
  return bodies
}

export interface SplitPart {
  part: ProjectPart
  name: string
  geometry: BufferGeometry
}

const MAX_ROW = 2600
const GAP = 90

/**
 * One machined body per part, lying flat and spaced so every panel is visible.
 * The hole and groove geometry comes from the same operations the CNC program
 * uses, so the split model is the proof of the program.
 */
export function splitProjectGeometry(project: FurnitureProject): SplitPart[] {
  const parts = [...project.parts].sort((first, second) => {
    const order: Record<string, number> = {
      sideLeft: 0, sideRight: 1, top: 2, bottom: 3, shelf: 4, back: 5, doorLeft: 6, doorRight: 7,
      upperSideLeft: 8, upperSideRight: 9, upperTop: 10, upperBottom: 11, upperShelf: 12, upperBack: 13,
      upperDoorLeft: 14, upperDoorRight: 15, drawerFront: 16, plinth: 17, worktop: 18, leg: 19, apron: 20,
    }
    return (order[first.role] ?? 20) - (order[second.role] ?? 20)
  })
  const result: SplitPart[] = []
  let cursorX = 0
  let cursorZ = 0
  let rowHeight = 0
  for (const part of parts) {
    const width = Math.max(10, part.width)
    const height = Math.max(10, part.height)
    if (cursorX > 0 && cursorX + width > MAX_ROW) {
      cursorX = 0
      cursorZ += rowHeight + GAP
      rowHeight = 0
    }
    const body: FurniturePart = { width, height, thickness: part.thickness, material: part.material }
    const geometry = part.features.length
      ? buildFurnitureGeometry(part.features, body)
      : buildFurnitureGeometry([], body)
    // Lay the panel face up: local X = width, local Z = height, local Y = thickness.
    geometry.translate(cursorX + width / 2, 0, -(cursorZ + height / 2))
    geometry.computeBoundingBox()
    result.push({
      part,
      name: `${part.code} ${part.quantity > 1 ? `×${part.quantity} ` : ''}${part.width}×${part.height}×${part.thickness}`,
      geometry,
    })
    cursorX += width + GAP
    rowHeight = Math.max(rowHeight, height)
  }
  return result
}

/** Contour through the part, so the program also cuts the panel free. */
export function contouredOps(part: ProjectPart): FurnitureOp[] {
  const body: FurniturePart = { width: part.width, height: part.height, thickness: part.thickness, material: part.material }
  const ops = allFeatureOps(part.features, body)
  if (part.role === 'leg') return ops
  ops.push({
    setup: 'top', kind: 'contour', toolId: 't1-comp6', x: 0, y: 0, diameter: 6,
    depth: part.thickness, labelKey: 'ui.part_contour',
    length: Math.max(10, part.width), width: Math.max(10, part.height),
    orientation: 'vertical',
  })
  return ops
}

export interface ProjectProgram {
  part: ProjectPart
  result: ProgramResult
}

/** Every part program, in bill-of-parts order. */
export function projectPrograms(project: FurnitureProject, machine: MachineSettings): ProjectProgram[] {
  return project.parts.flatMap((part) => Array.from({ length: Math.max(1, part.quantity) }, () => ({
    part,
    result: buildFurnitureProgram(part.code, part.material, contouredOps(part), machine),
  })))
}

/**
 * One file for the whole run: each part keeps its own header, the controller
 * pauses with M0 so the operator changes the blank, and only the last program
 * ends with M30.
 */
export interface CombinedGcodeLabels {
  projectName?: string
  partName?: (part: FurnitureProject['parts'][number]) => string
  parts?: string
  programs?: string
  part?: string
  size?: string
  material?: string
  banding?: string
  nextBlank?: string
}

export function combinedProjectGcode(project: FurnitureProject, machine: MachineSettings, labels: CombinedGcodeLabels = {}): { text: string; programs: ProjectProgram[]; minutes: number } {
  const programs = projectPrograms(project, machine)
  const projectName = labels.projectName ?? project.nameKey.replace(/^ui\./, '').replace(/_/g, ' ')
  const partsWord = labels.parts ?? 'parts'
  const programsWord = labels.programs ?? 'programs'
  const partWord = labels.part ?? 'PART'
  const sizeWord = labels.size ?? 'size'
  const materialWord = labels.material ?? 'material'
  const bandingWord = labels.banding ?? 'edge banding'
  const nextBlank = labels.nextBlank ?? 'change the blank to the next part'
  const lines: string[] = [
    `; SymCad ${projectName}`,
    `; ${project.parts.length} ${partsWord}, ${programs.length} ${programsWord}, ABS ${project.edgeThickness} mm`,
    `; SymCad ${APP_VERSION}`,
  ]
  for (const [index, entry] of programs.entries()) {
    const { part, result } = entry
    const edges = (['front', 'back', 'left', 'right'] as const)
      .map((edge) => `${edge[0].toUpperCase()} ${edgeThicknessFor(part, edge)}`)
      .join(' ')
    lines.push('', '; ============================================================',
      `; ${partWord} ${part.code}  ${labels.partName?.(part) ?? part.nameKey.replace(/^ui\./, '')}`,
      `; ${sizeWord} ${part.width} × ${part.height} × ${part.thickness} mm  ${materialWord} ${part.material}`,
      `; ${bandingWord} ${edges}`,
      '; ============================================================')
    const body = result.text.replace(/M30\s*$/, '').trimEnd()
    lines.push(body)
    if (index < programs.length - 1) lines.push('', 'M5', `G0 Z${machine.safeZ}`, 'G0 X0 Y0', 'M0', `; ${nextBlank}`)
  }
  lines.push('', 'M5', `G0 Z${machine.safeZ}`, 'G0 X0 Y0', 'M30')
  const minutes = Math.round(programs.reduce((sum, entry) => sum + entry.result.minutes, 0) * 10) / 10
  return { text: `${lines.join('\n')}\n`, programs, minutes }
}

export interface ProjectSummaryLabels { programs?: string; setups?: string; toolChanges?: string }

export function projectProgramsSummary(programs: ProjectProgram[], labels: ProjectSummaryLabels = {}): string {
  const setups = programs.reduce((sum, entry) => sum + entry.result.setups.length, 0)
  const changes = programs.reduce((sum, entry) => sum + entry.result.toolChanges, 0)
  return `${programs.length} ${labels.programs ?? 'programs'} · ${setups} ${labels.setups ?? 'setups'} · ${changes} ${labels.toolChanges ?? 'tool changes'}`
}

