import { BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Shape } from 'three'
import { RoundedBoxGeometry, mergeBufferGeometries } from 'three-stdlib'
import { buildFurnitureGeometry } from './furnitureGeometry'
import { allFeatureOps, type FurnitureOp, type FurniturePart } from './furniture'
import { buildFurnitureProgram, type MachineSettings, type ProgramResult } from './toolpath'
import { edgeThicknessFor, railOf, type FurnitureProject, type HangingRailSpec, type ProjectPart } from './furnitureProjects'
import { PROFILE_REVEAL, profileById, type ProfileHandleSpec } from './furnitureHardware'
import { projectGroupStyle } from './furniturePreview'

/**
 * From a furniture project to bodies and programs.
 *
 * `assembled` returns one body: every panel box in its real place, merged into
 * a single mesh so the workshop sees the finished cabinet. `split` returns one
 * machined body per part, laid out on the floor in a neat grid. `programs`
 * turns the same parts into G-code, part header by part header, with a pause
 * so the operator can change the blank.
 */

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
  // The extrusion (+Z) becomes the run along X and the section depth becomes −Z.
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
  for (const part of project.parts) {
    const [x, y, z] = part.assembly.position
    const [w, h, d] = part.assembly.size
    const isLowerDoor = lowerDoor(part.role)
    const isUpperDoor = upperDoor(part.role)
    const isDrawerFront = part.role === 'drawerFront'
    // The profile rail replaces every separate handle on the base run, the
    // same way the hardware list stops counting them.
    if (profileFronts && (isLowerDoor || isDrawerFront)) continue
    if ((isLowerDoor || isUpperDoor) && options.handleType === 'bar') {
      const handleX = part.role.endsWith('Left') ? x + w - 38 : x + 38
      const length = Math.min(160, Math.max(60, h * 0.35))
      const handle = new RoundedBoxGeometry(14, length, 14, 2, 3)
      handle.translate(handleX, y + h * 0.55, z + d + 9)
      pieces.push(handle)
    } else if (isDrawerFront && options.handleType === 'bar') {
      const length = Math.min(220, Math.max(80, w * 0.4))
      const handle = new RoundedBoxGeometry(length, 14, 14, 2, 3)
      handle.translate(x + w / 2, y + h * 0.55, z + d + 9)
      pieces.push(handle)
    } else if ((isLowerDoor || isUpperDoor || isDrawerFront) && options.handleType === 'knob') {
      const handleX = part.role.endsWith('Left') ? x + w - 38 : x + 38
      const knob = new RoundedBoxGeometry(28, 28, 28, 3, 8)
      knob.translate(isDrawerFront ? x + w / 2 : handleX, y + h * 0.55, z + d + 12)
      pieces.push(knob)
    } else if ((isLowerDoor || isUpperDoor || isDrawerFront) && options.handleType === 'recessed') {
      // A slim metal insert sits in the finger-pull pocket.
      const pullY = isLowerDoor || isDrawerFront ? y + h - 42 + 21 : y + 21
      const insert = new RoundedBoxGeometry(Math.min(90, Math.max(60, w - 20)), 22, 6, 2, 3)
      insert.translate(x + w / 2, pullY, z + d + 1)
      pieces.push(insert)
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

/** Adjustable feet under a base cabinet. */
function footPieces(project: FurnitureProject): BufferGeometry[] {
  const { plinthHeight, legHeight, width, depth, plinthSetback } = project.options
  const height = Math.max(plinthHeight, legHeight ?? 0)
  // A piece whose bill of parts already carries legs (cabinet, bench, table)
  // must not grow a second set of feet inside the carcass.
  if (height <= 0 || project.parts.some((part) => part.role === 'leg')) return []
  const pieces: BufferGeometry[] = []
  const inset = 55
  // Front legs stay behind the recessed plinth, rear legs near the back edge.
  const frontZ = Math.max(80, depth - plinthSetback - 44)
  const columns = width > 1200 ? 3 : 2
  for (const z of [50, frontZ]) {
    for (let index = 0; index < columns; index += 1) {
      const x = inset + ((width - inset * 2) * index) / (columns - 1)
      // A real adjustable leg: a Ø48 stem on a Ø60 base plate.
      const stem = new CylinderGeometry(24, 24, Math.max(8, height - 8), 16).toNonIndexed()
      stem.translate(x, 8 + Math.max(8, height - 8) / 2, z)
      const base = new CylinderGeometry(30, 30, 8, 16).toNonIndexed()
      base.translate(x, 4, z)
      pieces.push(stem, base)
    }
  }
  return pieces
}

export interface AssembledGroup {
  key: 'carcass' | 'fronts' | 'worktop' | 'plinth' | 'hardware'
  geometry: BufferGeometry
  color: string
  material: string
}

/** The assembled furniture split into the shop's colour groups. */
export function assembledProjectGroups(project: FurnitureProject): AssembledGroup[] {
  const groups: Record<AssembledGroup['key'], BufferGeometry[]> = {
    carcass: [], fronts: [], worktop: [], plinth: [], hardware: [],
  }
  for (const part of project.parts) {
    const geometry = boxAt(part.assembly.position, part.assembly.size, part.shape ?? 'rect')
    const role = part.role
    if (role === 'doorLeft' || role === 'doorRight' || role === 'upperDoorLeft' || role === 'upperDoorRight' || role === 'drawerFront') groups.fronts.push(geometry)
    else if (role === 'worktop') groups.worktop.push(geometry)
    else if (role === 'plinth') groups.plinth.push(geometry)
    else groups.carcass.push(geometry)
  }
  groups.hardware.push(...handlePieces(project), ...footPieces(project))
  const rail = railOf(project)
  if (rail) groups.hardware.push(railGeometry(rail))
  const style = projectGroupStyle(project)
  const result: AssembledGroup[] = []
  const styleKey: Record<AssembledGroup['key'], 'carcass' | 'front' | 'worktop' | 'plinth' | 'metal'> = {
    carcass: 'carcass', fronts: 'front', worktop: 'worktop', plinth: 'plinth', hardware: 'metal',
  }
  for (const key of ['carcass', 'fronts', 'worktop', 'plinth', 'hardware'] as const) {
    if (!groups[key].length) continue
    const merged = mergeBufferGeometries(groups[key], false)
    for (const piece of groups[key]) piece.dispose()
    if (!merged) continue
    merged.computeVertexNormals()
    merged.computeBoundingBox()
    merged.computeBoundingSphere()
    result.push({ key, geometry: merged, ...style[styleKey[key]] })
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
  pieces.push(...handlePieces(project))
  pieces.push(...footPieces(project))
  const rail = railOf(project)
  if (rail) pieces.push(railGeometry(rail))
  const merged = mergeBufferGeometries(pieces, false)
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
  const rail = railOf(project)
  if (rail) bodies.push({ key: 'rail', role: 'rail', nameKey: 'ui.hw_hanging_rail', material: 'steel', geometry: railGeometry(rail) })
  // The routed L profile is metal, not a panel: it gets its own bodies so it
  // can be picked and seen in the reveal like the rail of a wardrobe.
  for (const piece of profileRailPieces(project)) {
    bodies.push({ key: piece.key, role: 'profile', nameKey: 'ui.hw_handle_profile', material: 'steel', geometry: piece.geometry })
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
}

/** The fitting each drilled or milled joinery feature belongs to. */
const JOINERY_NAMES: Partial<Record<string, string>> = {
  hingeCup: 'ui.hw_hinges',
  hingePlate: 'ui.hw_plates',
  drawerSlide: 'ui.hw_slides',
  shelfPin: 'ui.hw_shelf_pins',
  minifix: 'ui.hw_minifix',
  confirmat: 'ui.hw_confirmat',
  dowel: 'ui.hw_dowels',
}

/**
 * Panel axes ordered by extent: a feature's x runs along the longest edge, its
 * y along the second, and the remaining axis is the panel thickness. That holds
 * for a door (width, height), a side panel (depth, height) and a shelf alike.
 */
function panelAxes(part: ProjectPart): [number, number, number] {
  const order = [0, 1, 2].sort((first, second) => part.assembly.size[second] - part.assembly.size[first])
  return [order[0], order[1], order[2]]
}

/**
 * The joinery hardware of a piece: hinge cups and plates, runner screws, shelf
 * pins and connectors. All of it sits inside the panels, so it is the hidden
 * half of the fitting list and shows only when the shop asks for it.
 */
function fittingBoxes(project: FurnitureProject): HardwareBox[] {
  const boxes: HardwareBox[] = []
  for (const part of project.parts) {
    for (const feature of part.features) {
      const nameKey = feature.tag === 'genifix' ? 'ui.hw_genifix'
        : feature.tag === 'cabineo' || feature.tag === 'cabineo-pilot' ? 'ui.hw_cabineo'
          : JOINERY_NAMES[feature.kind]
      if (!nameKey) continue
      const diameter = Math.max(3, Math.min(40, feature.diameter ?? 8))
      const [alongX, alongY, through] = panelAxes(part)
      const size = part.assembly.size
      const limit = (value: number, extent: number) => Math.min(Math.max(diameter / 2, value), Math.max(diameter / 2, extent - diameter / 2))
      const centre: [number, number, number] = [
        part.assembly.position[0], part.assembly.position[1], part.assembly.position[2],
      ]
      centre[alongX] += limit(feature.x, size[alongX])
      centre[alongY] += limit(feature.y, size[alongY])
      centre[through] += size[through] / 2
      const box: [number, number, number] = [0, 0, 0]
      box[alongX] = diameter
      box[alongY] = diameter
      box[through] = Math.max(3, size[through] * 0.9)
      boxes.push({
        key: `${part.code}-${feature.id}`,
        role: 'hardwareHidden',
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
  for (const part of project.parts) {
    const [x, y, z] = part.assembly.position
    const [w, h, d] = part.assembly.size
    const lower = lowerDoor(part.role)
    const upper = upperDoor(part.role)
    const drawer = part.role === 'drawerFront'
    if (!lower && !upper && !drawer) continue
    // The routed profile replaces every separate handle on the base run, just
    // as the bill of hardware stops counting them.
    if (profileFronts && (lower || drawer)) continue
    const key = `fitting-${part.code}`
    if (options.handleType === 'bar') {
      const length = drawer ? Math.min(220, Math.max(80, w * 0.4)) : Math.min(160, Math.max(60, h * 0.35))
      const handleX = drawer ? x + w / 2 : part.role.endsWith('Left') ? x + w - 38 : x + 38
      boxes.push({
        key, role: 'hardware', nameKey: 'ui.hw_handles',
        position: [handleX - 7, y + h * 0.55 - length / 2, z + d + 2], size: [14, length, 14],
      })
    } else if (options.handleType === 'knob') {
      const knobX = drawer ? x + w / 2 : part.role.endsWith('Left') ? x + w - 38 : x + 38
      boxes.push({
        key, role: 'hardware', nameKey: 'ui.hw_handles',
        position: [knobX - 14, y + h * 0.55 - 14, z + d + 5], size: [28, 28, 28],
      })
    } else if (options.handleType === 'recessed') {
      const pullY = lower || drawer ? y + h - 42 + 21 : y + 21
      const width = Math.min(90, Math.max(60, w - 20))
      boxes.push({
        key, role: 'hardware', nameKey: 'ui.hw_handles',
        position: [x + w / 2 - width / 2, pullY - 11, z + d - 2], size: [width, 22, 6],
      })
    }
  }
  // Adjustable legs stand under the carcass. A bill that already carries legs
  // (a table, a bench) needs no second set here.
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
          position: [x - 30, 0, z - 30], size: [60, legHeight, 60],
        })
      }
    }
  }
  return boxes
}

/** Every fitting a piece carries, hidden joinery included. */
export function hardwareBoxes(project: FurnitureProject): HardwareBox[] {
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
  for (const group of groups) {
    const pieces = boxes.filter((box) => box.role === group.role).map((box) => {
      const geometry = new BoxGeometry(
        Math.max(1, box.size[0]), Math.max(1, box.size[1]), Math.max(1, box.size[2]),
      )
      geometry.translate(box.position[0] + box.size[0] / 2, box.position[1] + box.size[1] / 2, box.position[2] + box.size[2] / 2)
      return geometry
    })
    if (!pieces.length) continue
    const merged = mergeBufferGeometries(pieces, false)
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
export function combinedProjectGcode(project: FurnitureProject, machine: MachineSettings): { text: string; programs: ProjectProgram[]; minutes: number } {
  const programs = projectPrograms(project, machine)
  const lines: string[] = [
    `; SymCad furniture run — ${project.nameKey}`,
    `; ${project.parts.length} parts, ${programs.length} programs, ABS ${project.edgeThickness} mm`,
    `; project created by SymCad 0.13.73`,
  ]
  for (const [index, entry] of programs.entries()) {
    const { part, result } = entry
    const edges = (['front', 'back', 'left', 'right'] as const)
      .map((edge) => `${edge[0].toUpperCase()} ${edgeThicknessFor(part, edge)}`)
      .join(' ')
    lines.push('', '; ============================================================',
      `; PART ${part.code}  ${part.nameKey.replace('ui.', '')}`,
      `; size ${part.width} × ${part.height} × ${part.thickness} mm  material ${part.material}`,
      `; edge banding ${edges}`,
      '; ============================================================')
    const body = result.text.replace(/M30\s*$/, '').trimEnd()
    lines.push(body)
    if (index < programs.length - 1) lines.push('', 'M5', `G0 Z${machine.safeZ}`, 'G0 X0 Y0', 'M0', `; change the blank to the next part`)
  }
  lines.push('', 'M5', `G0 Z${machine.safeZ}`, 'G0 X0 Y0', 'M30')
  const minutes = Math.round(programs.reduce((sum, entry) => sum + entry.result.minutes, 0) * 10) / 10
  return { text: `${lines.join('\n')}\n`, programs, minutes }
}

export function projectProgramsSummary(programs: ProjectProgram[]): string {
  const setups = programs.reduce((sum, entry) => sum + entry.result.setups.length, 0)
  const changes = programs.reduce((sum, entry) => sum + entry.result.toolChanges, 0)
  return `${programs.length} programs · ${setups} setups · ${changes} tool changes`
}
