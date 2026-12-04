import type { FurnitureFeature } from './furniture'
import type { CustomFittingLine } from './furnitureProjects'
import { fittingById, fittingFor, handleModelFor, plateModelFor, type FittingKind } from './furnitureFittings'

/**
 * Furniture hardware library.
 *
 * The shop does not buy "a hinge": it buys a Blum CLIP TOP 110° with a Ø35 mm
 * cup 13 mm deep and a 37/32 mounting plate, or an AVENTOS lift for a wall
 * cabinet. This catalogue holds the real drilling data for the fittings the
 * project can place, and turns a choice into the holes and grooves the CNC has
 * to make.
 */
export type HingeSystem = 'clipTop110' | 'clipTop71B' | 'mini26' | 'angled45' | 'metalla510' | 'gtvEchc09' | 'none'
export type DrawerSystem = 'ballBearing' | 'tandem' | 'movento' | 'legrabox' | 'metabox' | 'tandembox' | 'merivobox' | 'matrixBoxP' | 'gtvQshx'
export type LiftSystem = 'none' | 'aventosHF' | 'aventosHL' | 'aventosHK'
export type ConnectorSystem = 'minifix' | 'dowelMinifix' | 'genifix' | 'cabineo' | 'confirmat' | 'dowel' | 'rafix'

export interface HingeSpec {
  id: HingeSystem
  labelKey: string
  cupDiameter: number
  cupDepth: number
  /** Hinge count per door, by door height. */
  hingesFor: (height: number) => number
  /** Plate screw spread, mm. */
  plateSpread: number
  /** Cabinet-side plate holes are 37 mm from the front edge by default. */
  plateOffset: number
  angle: number
}

export const HINGE_SYSTEMS: HingeSpec[] = [
  { id: 'clipTop110', labelKey: 'ui.hw_hinge_cliptop110', cupDiameter: 35, cupDepth: 13, hingesFor: (h) => h > 1400 ? 4 : h > 900 ? 3 : 2, plateSpread: 32, plateOffset: 37, angle: 110 },
  { id: 'clipTop71B', labelKey: 'ui.hw_hinge_cliptop71b', cupDiameter: 35, cupDepth: 12.5, hingesFor: (h) => h > 1400 ? 4 : h > 900 ? 3 : 2, plateSpread: 32, plateOffset: 37, angle: 107 },
  { id: 'mini26', labelKey: 'ui.hw_hinge_mini26', cupDiameter: 26, cupDepth: 12.5, hingesFor: (h) => h > 1200 ? 3 : 2, plateSpread: 32, plateOffset: 37, angle: 105 },
  { id: 'angled45', labelKey: 'ui.hw_hinge_angled45', cupDiameter: 35, cupDepth: 13, hingesFor: (h) => h > 1200 ? 3 : 2, plateSpread: 32, plateOffset: 37, angle: 45 },
  { id: 'metalla510', labelKey: 'ui.hw_hinge_metalla510', cupDiameter: 35, cupDepth: 12.5, hingesFor: (h) => h > 1400 ? 4 : h > 900 ? 3 : 2, plateSpread: 32, plateOffset: 37, angle: 110 },
  { id: 'gtvEchc09', labelKey: 'ui.hw_hinge_gtv_echc09', cupDiameter: 35, cupDepth: 12, hingesFor: (h) => h > 1400 ? 4 : h > 900 ? 3 : 2, plateSpread: 32, plateOffset: 37, angle: 110 },
  { id: 'none', labelKey: 'ui.hw_hinge_none', cupDiameter: 0, cupDepth: 0, hingesFor: () => 0, plateSpread: 32, plateOffset: 37, angle: 0 },
]

export interface DrawerSpec {
  id: DrawerSystem
  labelKey: string
  /** Slide fixing holes from the front edge. */
  holes: Array<{ fromFront: number; fromBottom: number; diameter: number; depth: number }>
  /** Groove for the drawer bottom, mm from the lower edge. */
  bottomGroove: number
  sideClearance: number
}

export const DRAWER_SYSTEMS: DrawerSpec[] = [
  { id: 'ballBearing', labelKey: 'ui.hw_drawer_ballbearing', holes: [{ fromFront: 37, fromBottom: 15, diameter: 4, depth: 12 }, { fromFront: 37, fromBottom: 30, diameter: 4, depth: 12 }, { fromFront: 250, fromBottom: 15, diameter: 4, depth: 12 }], bottomGroove: 12, sideClearance: 12.5 },
  { id: 'tandem', labelKey: 'ui.hw_drawer_tandem', holes: [{ fromFront: 37, fromBottom: 20, diameter: 4, depth: 12 }, { fromFront: 37, fromBottom: 40, diameter: 4, depth: 12 }, { fromFront: 288, fromBottom: 20, diameter: 4, depth: 12 }], bottomGroove: 10, sideClearance: 13 },
  { id: 'movento', labelKey: 'ui.hw_drawer_movento', holes: [{ fromFront: 37, fromBottom: 18, diameter: 4, depth: 12 }, { fromFront: 37, fromBottom: 38, diameter: 4, depth: 12 }, { fromFront: 320, fromBottom: 18, diameter: 4, depth: 12 }], bottomGroove: 10, sideClearance: 13 },
  { id: 'legrabox', labelKey: 'ui.hw_drawer_legrabox', holes: [{ fromFront: 37, fromBottom: 22, diameter: 4, depth: 12 }, { fromFront: 37, fromBottom: 44, diameter: 4, depth: 12 }, { fromFront: 416, fromBottom: 22, diameter: 4, depth: 12 }], bottomGroove: 10, sideClearance: 14 },
  { id: 'metabox', labelKey: 'ui.hw_drawer_metabox', holes: [{ fromFront: 37, fromBottom: 16, diameter: 4, depth: 12 }, { fromFront: 37, fromBottom: 32, diameter: 4, depth: 12 }, { fromFront: 240, fromBottom: 16, diameter: 4, depth: 12 }], bottomGroove: 10, sideClearance: 12.5 },
  { id: 'tandembox', labelKey: 'ui.hw_drawer_tandembox', holes: [{ fromFront: 37, fromBottom: 21.5, diameter: 4, depth: 12 }, { fromFront: 37, fromBottom: 53.5, diameter: 4, depth: 12 }, { fromFront: 288, fromBottom: 21.5, diameter: 4, depth: 12 }], bottomGroove: 10, sideClearance: 13 },
  { id: 'merivobox', labelKey: 'ui.hw_drawer_merivobox', holes: [{ fromFront: 37, fromBottom: 19, diameter: 4, depth: 12 }, { fromFront: 37, fromBottom: 38, diameter: 4, depth: 12 }, { fromFront: 260, fromBottom: 19, diameter: 4, depth: 12 }], bottomGroove: 10, sideClearance: 12.5 },
  // Häfele Matrix Box P and the GTV Q runner hang the box under the top edge,
  // so their holes sit higher than a side-mounted ball bearing runner.
  { id: 'matrixBoxP', labelKey: 'ui.hw_drawer_matrixboxp', holes: [{ fromFront: 37, fromBottom: 20, diameter: 4, depth: 12 }, { fromFront: 37, fromBottom: 40, diameter: 4, depth: 12 }, { fromFront: 288, fromBottom: 20, diameter: 4, depth: 12 }], bottomGroove: 10, sideClearance: 13 },
  { id: 'gtvQshx', labelKey: 'ui.hw_drawer_gtv_qshx', holes: [{ fromFront: 37, fromBottom: 19, diameter: 4, depth: 12 }, { fromFront: 37, fromBottom: 38, diameter: 4, depth: 12 }, { fromFront: 280, fromBottom: 19, diameter: 4, depth: 12 }], bottomGroove: 10, sideClearance: 12.5 },
]

export interface LiftSpec {
  id: LiftSystem
  labelKey: string
  /** Arms per cabinet. */
  arms: number
  /** Mounting holes in the side panel: x from the front, y from the top. */
  sideHoles: Array<{ fromFront: number; fromTop: number; diameter: number; depth: number }>
  /** Bracket holes on the front. */
  frontHoles: Array<{ fromSide: number; fromTop: number; diameter: number; depth: number }>
}

export const LIFT_SYSTEMS: LiftSpec[] = [
  { id: 'none', labelKey: 'ui.hw_lift_none', arms: 0, sideHoles: [], frontHoles: [] },
  { id: 'aventosHF', labelKey: 'ui.hw_lift_aventos_hf', arms: 2, sideHoles: [{ fromFront: 37, fromTop: 37, diameter: 5, depth: 12 }, { fromFront: 37, fromTop: 220, diameter: 5, depth: 12 }], frontHoles: [{ fromSide: 60, fromTop: 37, diameter: 5, depth: 12 }, { fromSide: 160, fromTop: 37, diameter: 5, depth: 12 }] },
  { id: 'aventosHL', labelKey: 'ui.hw_lift_aventos_hl', arms: 2, sideHoles: [{ fromFront: 37, fromTop: 37, diameter: 5, depth: 12 }, { fromFront: 37, fromTop: 190, diameter: 5, depth: 12 }], frontHoles: [{ fromSide: 60, fromTop: 37, diameter: 5, depth: 12 }, { fromSide: 160, fromTop: 37, diameter: 5, depth: 12 }] },
  { id: 'aventosHK', labelKey: 'ui.hw_lift_aventos_hk', arms: 1, sideHoles: [{ fromFront: 37, fromTop: 37, diameter: 5, depth: 12 }], frontHoles: [{ fromSide: 60, fromTop: 37, diameter: 5, depth: 12 }, { fromSide: 160, fromTop: 37, diameter: 5, depth: 12 }] },
]

export interface ConnectorSpec {
  id: ConnectorSystem
  labelKey: string
  holes: Array<{ diameter: number; depth: number; kind: 'cam' | 'pin' | 'through' }>
}

/**
 * Surface-machined connectors (Genifix, Cabineo) in one place: the pocket that
 * is milled from the top face and the hole that goes into the mating panel.
 * These are starting values from the published systems; the project passes its
 * own edited copy here, so the feature builder and the hardware list always
 * agree with what the user sees.
 */
export interface NestedConnectorSpec {
  id: 'genifix' | 'cabineo'
  labelKey: string
  /** Pocket milled from the top face of the housing panel, mm. */
  pocket: { length: number; width: number; depth: number }
  /** Eccentric cam in the mating panel, when the system uses one. */
  cam?: { diameter: number; depth: number }
  /** Pilot hole in the mating panel, when the system uses one. */
  pilot?: { diameter: number; depth: number }
  /** Pocket starts this far before the connection point, mm. */
  pocketOffset: number
  /** Cam or pilot sits this far inside the panel from the edge, mm. */
  matingOffset: number
}

export const NESTED_CONNECTORS: Record<'genifix' | 'cabineo', NestedConnectorSpec> = {
  genifix: {
    id: 'genifix', labelKey: 'ui.hw_connector_genifix',
    pocket: { length: 60, width: 12, depth: 10 }, cam: { diameter: 15, depth: 13.5 },
    pocketOffset: 30, matingOffset: 55,
  },
  cabineo: {
    id: 'cabineo', labelKey: 'ui.hw_connector_cabineo',
    pocket: { length: 34, width: 17, depth: 11 }, pilot: { diameter: 5, depth: 12 },
    pocketOffset: 17, matingOffset: 25,
  },
}

export const CONNECTOR_SYSTEMS: ConnectorSpec[] = [
  { id: 'minifix', labelKey: 'ui.hw_connector_minifix', holes: [{ diameter: 15, depth: 14, kind: 'cam' }, { diameter: 5, depth: 12, kind: 'pin' }] },
  { id: 'confirmat', labelKey: 'ui.hw_connector_confirmat', holes: [{ diameter: 7, depth: 50, kind: 'through' }] },
  { id: 'dowel', labelKey: 'ui.hw_connector_dowel', holes: [{ diameter: 8, depth: 30, kind: 'pin' }] },
  { id: 'rafix', labelKey: 'ui.hw_connector_rafix', holes: [{ diameter: 20, depth: 12.5, kind: 'cam' }, { diameter: 8, depth: 12, kind: 'pin' }] },
  // A wooden dowel lines the joint up first, the eccentric then pulls it tight.
  { id: 'dowelMinifix', labelKey: 'ui.hw_connector_dowel_minifix', holes: [{ diameter: 15, depth: 14, kind: 'cam' }, { diameter: 5, depth: 12, kind: 'pin' }, { diameter: 8, depth: 30, kind: 'pin' }] },
  // Genifix: a plate groove milled from the top face plus the eccentric cam.
  {
    id: 'genifix', labelKey: NESTED_CONNECTORS.genifix.labelKey,
    holes: [
      { diameter: NESTED_CONNECTORS.genifix.cam!.diameter, depth: NESTED_CONNECTORS.genifix.cam!.depth, kind: 'cam' },
      { diameter: NESTED_CONNECTORS.genifix.pocket.width, depth: NESTED_CONNECTORS.genifix.pocket.depth, kind: 'through' },
    ],
  },
  // Lamello Cabineo: 3 overlapping Ø15 pockets milled from the face + a Ø5 pilot.
  {
    id: 'cabineo', labelKey: NESTED_CONNECTORS.cabineo.labelKey,
    holes: [
      { diameter: NESTED_CONNECTORS.cabineo.pocket.width, depth: NESTED_CONNECTORS.cabineo.pocket.depth, kind: 'cam' },
      { diameter: NESTED_CONNECTORS.cabineo.pilot!.diameter, depth: NESTED_CONNECTORS.cabineo.pilot!.depth, kind: 'pin' },
    ],
  },
]

export function hingeById(id: HingeSystem): HingeSpec {
  return HINGE_SYSTEMS.find((entry) => entry.id === id) ?? HINGE_SYSTEMS[0]
}

export function drawerById(id: DrawerSystem): DrawerSpec {
  return DRAWER_SYSTEMS.find((entry) => entry.id === id) ?? DRAWER_SYSTEMS[0]
}

export function liftById(id: LiftSystem): LiftSpec {
  return LIFT_SYSTEMS.find((entry) => entry.id === id) ?? LIFT_SYSTEMS[0]
}

export function connectorById(id: ConnectorSystem): ConnectorSpec {
  return CONNECTOR_SYSTEMS.find((entry) => entry.id === id) ?? CONNECTOR_SYSTEMS[0]
}

/**
 * Routed aluminium handle profiles (Häfele 126.00.xxx).
 *
 * The L profile is a rail that lies between the worktop and the run of fronts
 * below it — it is not screwed to a door face. The fronts stop short of the
 * worktop (PROFILE_REVEAL) so the 23 mm wide flange of the profile closes that
 * reveal, and the second leg of the L runs back under the worktop. The same
 * strip is mounted upside down under a wall cabinet. Its lip sits in a 23 mm
 * rebate milled along the grip edge of each front.
 */
export const PROFILE_REVEAL = 12
/** The wall front stops 18 mm above the carcass so its profile lip is the grip. */
export const PROFILE_UPPER_REVEAL = 16
export type HandleProfile = 'l49' | 'l53' | 'c70'

export interface ProfileHandleSpec {
  id: HandleProfile
  labelKey: string
  /** Language-neutral model code for the hardware list. */
  code: string
  /** Width of the rebate, mm. */
  grooveWidth: number
  /** Rebate depth into the face, mm. */
  grooveDepth: number
  /** Visible height of the metal profile on the face, mm. */
  profileHeight: number
  /** Stock length of one profile strip, mm. */
  stripLength: number
}

export const PROFILE_HANDLES: ProfileHandleSpec[] = [
  { id: 'l49', labelKey: 'ui.profile_l49', code: 'L 23 × 49.3', grooveWidth: 23, grooveDepth: 1.7, profileHeight: 49.3, stripLength: 5000 },
  { id: 'l53', labelKey: 'ui.profile_l53', code: 'L 23 × 50.8', grooveWidth: 23, grooveDepth: 2.7, profileHeight: 50.8, stripLength: 2500 },
  { id: 'c70', labelKey: 'ui.profile_c70', code: 'C 23 × 70', grooveWidth: 23, grooveDepth: 3, profileHeight: 70, stripLength: 2500 },
]

export function profileById(id: HandleProfile): ProfileHandleSpec {
  return PROFILE_HANDLES.find((entry) => entry.id === id) ?? PROFILE_HANDLES[0]
}

let sequence = 0
const feature = (kind: FurnitureFeature['kind'], x: number, y: number, extra: Partial<FurnitureFeature> = {}): FurnitureFeature => {
  sequence += 1
  return { id: `hw-${sequence}`, kind, x, y, ...extra }
}

/** Number of cutter lines that cover a rebate this wide with a Ø6 bit. */
const bandLines = (profile: ProfileHandleSpec) => Math.max(2, Math.ceil(profile.grooveWidth / 5.5))

/**
 * Rebate for a routed handle profile across a front: along the top edge of a
 * base door or drawer front, or along the bottom edge of a wall door.
 */
export function profileBandFeatures(width: number, height: number, top: boolean, profile: ProfileHandleSpec): FurnitureFeature[] {
  const lines = bandLines(profile)
  const step = profile.grooveWidth / lines
  const cutter = Math.min(7, step + 1)
  return Array.from({ length: lines }, (_, index) => {
    const offset = step * (index + 0.5)
    const y = top ? offset : height - profile.grooveWidth + offset
    return feature('groove', 0, Math.max(0, Math.min(height, y)), {
      length: width, width: cutter, depth: profile.grooveDepth, angle: 0,
    })
  })
}

/** Hinge cup holes for one door, or lift bracket holes for a flap. */
export function doorHardwareFeatures(
  width: number,
  height: number,
  side: 'left' | 'right',
  hinge: HingeSpec,
  lift: LiftSpec,
): FurnitureFeature[] {
  if (lift.arms > 0) {
    return lift.frontHoles.map((hole) => feature('dowel', side === 'left' ? hole.fromSide : width - hole.fromSide, height - hole.fromTop, { diameter: hole.diameter, depth: hole.depth }))
  }
  if (hinge.id === 'none' || hinge.cupDiameter <= 0) return []
  const count = hinge.hingesFor(height)
  const hingeX = side === 'left' ? 22 : width - 22
  const positions = count === 2 ? [80, height - 80] : count === 3 ? [90, height / 2, height - 90] : [100, height / 3, (height * 2) / 3, height - 100]
  const features: FurnitureFeature[] = []
  for (const y of positions) {
    features.push(feature('hingeCup', hingeX, y, { diameter: hinge.cupDiameter, depth: hinge.cupDepth }))
  }
  return features
}

/** Mounting plate holes on the cabinet side panel (37 mm from the front edge). */
export function sideHingePlateFeatures(
  panelDepth: number,
  doorHeight: number,
  baseY: number,
  hinge: HingeSpec,
): FurnitureFeature[] {
  if (hinge.id === 'none' || hinge.cupDiameter <= 0 || doorHeight < 120) return []
  const count = hinge.hingesFor(doorHeight)
  const positions = count === 2 ? [80, doorHeight - 80] : count === 3 ? [90, doorHeight / 2, doorHeight - 90] : [100, doorHeight / 3, (doorHeight * 2) / 3, doorHeight - 100]
  const x = Math.max(20, panelDepth - hinge.plateOffset)
  return positions.map((y) => feature('hingePlate', x, baseY + y, { setup: 'top', diameter: 5, depth: 12 }))
}

/** Slide screw holes and the bottom groove for one drawer side. */
export function drawerSideFeatures(drawer: DrawerSpec, depth: number, height: number): FurnitureFeature[] {
  return [
    ...drawer.holes.map((hole) => feature('drawerSlide', Math.max(10, Math.min(depth - 10, hole.fromFront)), Math.max(8, Math.min(height - 8, hole.fromBottom)), { diameter: hole.diameter, depth: hole.depth })),
    feature('groove', 0, Math.max(8, Math.min(height - 8, drawer.bottomGroove)), { length: Math.max(20, depth - 20), width: 6, depth: 8, angle: 0 }),
  ]
}

/** Lift arm mounting holes in the upper cabinet side panel. */
export function liftSideFeatures(lift: LiftSpec, depth: number, height: number): FurnitureFeature[] {
  return lift.sideHoles.map((hole) => feature('dowel', Math.min(depth - 10, hole.fromFront), height - hole.fromTop, { diameter: hole.diameter, depth: hole.depth }))
}

/** Front bracket holes for a modern drawer box. */
export function drawerFrontFeatures(drawer: DrawerSpec, width: number, height: number): FurnitureFeature[] {
  const bottom = Math.min(60, height / 3)
  const top = Math.max(bottom + 80, height - 60)
  const x = Math.min(80, Math.max(37, width / 4, drawer.sideClearance * 2))
  return [
    feature('dowel', x, bottom, { diameter: 5, depth: 12 }),
    feature('dowel', width - x, bottom, { diameter: 5, depth: 12 }),
    feature('dowel', x, Math.min(height - 20, top), { diameter: 5, depth: 12 }),
    feature('dowel', width - x, Math.min(height - 20, top), { diameter: 5, depth: 12 }),
  ]
}

export interface HardwareLine {
  key: string
  labelKey: string
  quantity: number
  detail?: string
  /** Branded model behind the line, from the fittings catalogue. */
  fittingId?: string
  /** Fitting type, so the list can draw the model the row stands for. */
  kind?: FittingKind
}

/** Bill of hardware for the whole project, counted from the part joinery. */
export function hardwareLines(project: {
  parts: Array<{ features: FurnitureFeature[]; role: string; quantity: number; width?: number; height?: number }>
  handleType?: string
  handleProfile?: string
  /** Bar or bow handle family and the length picked from its table. */
  handleModel?: string
  handleSpacing?: number
  handleLength?: number
  longLowerHandle?: boolean
  connectorSystem?: string
  liftSystem?: string
  drawerSystem?: string
  hingeSystem?: string
  /** Adjustable leg height, mm, shown with the leg count. */
  legHeight?: number
  /** Plinth height, mm: a plinth stands on the same adjustable legs. */
  plinthHeight?: number
  /** Carcass width, mm: a wide run takes a third pair of legs. */
  width?: number
  /** Where the piece is fixed: a wall unit needs cabinet hangers. */
  mount?: string
  /** Hinged fronts, or sliding leaves on a separate running gear. */
  doorStyle?: string
  /** Clear width of the sliding opening, mm, so a long run orders enough 3 m rails. */
  slidingWidth?: number
  upperDoorCount?: number
  /** Clear length of the wardrobe rail, mm; 0 or missing means none. */
  hangingRailLength?: number
  /**
   * How many rail segments the piece carries: a divider splits one rod into
   * two, and each segment takes two GTV holder flanges.
   */
  hangingRailSegments?: number
  /** Branded fittings the shop added from another maker's catalogue. */
  customFittings?: CustomFittingLine[]
}): HardwareLine[] {
  const lines = new Map<string, HardwareLine>()
  const add = (key: string, labelKey: string, quantity: number, detail = '', fittingId?: string) => {
    if (quantity <= 0) return
    const current = lines.get(key)
    if (current) current.quantity += quantity
    else lines.set(key, { key, labelKey, quantity, detail, fittingId })
  }
  const hinge = fittingFor('hinge', project.hingeSystem ?? 'clipTop110')?.id
  const plate = plateModelFor(project.hingeSystem ?? 'clipTop110')?.id
  const runner = project.drawerSystem ? fittingFor('drawer', project.drawerSystem)?.id : undefined
  // The bill names the handle family the shop will order; the length comes from
  // that family's own table, so the hole centres and the handle match.
  const pull = project.handleType === 'bar' || project.handleType === 'knob' ? project.handleType : undefined
  const handle = pull ? handleModelFor(pull, project.handleModel) : undefined
  const handleSpacing = Math.round(project.handleSpacing ?? handle?.lengths?.[0]?.spacing ?? 160)
  const handleChoice = handle?.lengths?.find((entry) => entry.spacing === handleSpacing)
  const handleLength = handleChoice ? handleChoice.length : project.handleLength
  const handleDetail = !handle
    ? ''
    : handle.kind === 'handleKnob'
      ? handle.size ?? ''
      : `C ${handleSpacing}${handleLength ? ` · L ${Math.round(handleLength)}` : ''} mm`
  const lowerFront = (role: string) => role === 'doorLeft' || role === 'doorRight' || role === 'drawerFront'
  const upperFront = (role: string) => role === 'upperDoorLeft' || role === 'upperDoorRight'
  const kind = project.handleType
  const sliding = project.doorStyle === 'sliding'
  const profileActive = !sliding && (kind === 'profile' || project.longLowerHandle === true) && kind !== 'none'
  const separateHandle = !sliding && (kind === 'bar' || kind === 'knob' || kind === 'recessed')
  for (const part of project.parts) {
    if (separateHandle && /door|drawerFront/i.test(part.role)) {
      // The one-piece lower strip replaces the separate handles on the base
      // doors only. A drawer front keeps its own horizontal pull, which is what
      // the part features and the 3D view show.
      const replacedByProfile = project.longLowerHandle === true && (part.role === 'doorLeft' || part.role === 'doorRight')
      if (!replacedByProfile) add('handle', 'ui.hw_handles', part.quantity, handleDetail, handle?.id)
    }
    for (const entry of part.features) {
      // The connector tag, not a guessed diameter, says what the hole belongs to.
      if (entry.tag === 'genifix') add('genifix', 'ui.hw_genifix', (entry.count ?? 1) * part.quantity, 'Ø' + (entry.diameter ?? NESTED_CONNECTORS.genifix.cam!.diameter), 'hafele-genifix')
      else if (entry.tag === 'cabineo') add('cabineo', 'ui.hw_cabineo', part.quantity, `${entry.length ?? NESTED_CONNECTORS.cabineo.pocket.length} × ${entry.width ?? NESTED_CONNECTORS.cabineo.pocket.width} × ${entry.depth ?? NESTED_CONNECTORS.cabineo.pocket.depth}`, 'lamello-cabineo')
      else if (entry.tag === 'cabineo-pilot') { /* part of the Cabineo count */ }
      else if (entry.kind === 'hingeCup') add('hinge', 'ui.hw_hinges', part.quantity, 'Ø' + (entry.diameter ?? 35), hinge)
      else if (entry.kind === 'hingePlate') add('plate', 'ui.hw_plates', part.quantity, '', plate)
      else if (entry.kind === 'shelfPin') add('shelfPin', 'ui.hw_shelf_pins', (entry.count ?? 1) * part.quantity, 'Ø5', 'hafele-shelf-pin-5')
      else if (entry.kind === 'minifix') {
        // Projects saved before the connector tag still count as Genifix cams.
        const genifix = project.connectorSystem === 'genifix'
        const cam = genifix ? 'hafele-genifix' : project.connectorSystem === 'dowelMinifix' ? 'hafele-minifix-dowel' : 'hafele-minifix-15'
        add(genifix ? 'genifix' : 'minifix', genifix ? 'ui.hw_genifix' : 'ui.hw_minifix', (entry.count ?? 1) * part.quantity, 'Ø' + (entry.diameter ?? 15), cam)
      }
      else if (entry.kind === 'confirmat') add('confirmat', 'ui.hw_confirmat', (entry.count ?? 1) * part.quantity, 'Ø7', 'hafele-confirmat')
      else if (entry.kind === 'dowel') add('dowel', 'ui.hw_dowels', (entry.count ?? 1) * part.quantity, 'Ø8', 'hafele-dowel-8')
      else if (entry.kind === 'drawerSlide') { /* counted per drawer box below */ }
    }
  }
  if (profileActive) {
    const spec = profileById((project.handleProfile as HandleProfile) ?? 'l49')
    let length = 0
    for (const part of project.parts) {
      const width = part.width ?? 0
      if (part.role === 'drawerFront' && kind !== 'profile') continue
      if (lowerFront(part.role)) length += width * part.quantity
      else if (kind === 'profile' && upperFront(part.role)) length += width * part.quantity
    }
    if (length > 0) {
      const strips = Math.max(1, Math.ceil(length / spec.stripLength))
      add('handleProfile', 'ui.hw_handle_profile', strips, `${spec.code} · ${Math.round(length)} mm`, fittingFor('profile', spec.id)?.id)
    }
  }
  if (project.hangingRailLength && project.hangingRailLength > 0) {
    const segments = Math.max(1, Math.round(project.hangingRailSegments ?? 1))
    // One tube per bay, and each bay end is a GTV F466 holder: the flange the
    // CNC already drilled the pilot holes for.
    add('hangingRail', 'ui.hw_hanging_rail', segments, `Ø25 · ${Math.round(project.hangingRailLength)} mm`, 'hafele-rail-25')
    add('railHolder', 'ui.hw_rail_holder', segments * 2, '25 mm', 'gtv-rail-holder-f466')
  }
  if (project.liftSystem && project.liftSystem !== 'none') add('lift', `ui.hw_lift_${project.liftSystem === 'aventosHF' ? 'aventos_hf' : project.liftSystem === 'aventosHL' ? 'aventos_hl' : 'aventos_hk'}`, 1, '', fittingFor('lift', project.liftSystem)?.id)
  if (project.drawerSystem) {
    const fronts = project.parts.filter((part) => part.role === 'drawerFront').reduce((sum, part) => sum + part.quantity, 0)
    add('drawerSystem', drawerById(project.drawerSystem as DrawerSystem).labelKey, fronts, '', runner)
    add('slide', 'ui.hw_slides', fronts * 2, '', runner)
  }
  // Adjustable legs are bought fittings; wooden table legs are cut from board
  // and already sit in the bill of parts, so only the raised carcass makes a
  // line. A plinth stands on the same black Ø30 feet as a unit on legs.
  const lift = Math.max(project.legHeight ?? 0, project.plinthHeight ?? 0)
  if (lift > 0) {
    const wooden = project.parts.filter((part) => part.role === 'leg').reduce((sum, part) => sum + part.quantity, 0)
    // Two rows under the carcass, a third column on a run wider than 1200 mm.
    const columns = (project.width ?? 800) > 1200 ? 3 : 2
    add('leg', 'ui.hw_legs', wooden || columns * 2, `${Math.round(lift)} mm`, 'hafele-leg-30-80')
  }
  // Two plinth boards meet in a corner, and the shop clips them with a Volpato
  // inner corner instead of leaving an open joint.
  if (project.parts.some((part) => part.role === 'plinth')) {
    add('plinthCorner', 'ui.hw_plinth_corner', 2, '100 mm', 'volpato-plinth-corner-100')
  }
  // A wall unit does not stand on the floor: it hangs on a pair of cabinet
  // hangers, one left and one right. The Blum 48N0510 pair carries 130 kg and
  // adjusts in three directions, so the shop orders the two halves separately.
  const hasUpperRow = project.parts.some((part) => part.role.startsWith('upper'))
  const wallMounted = project.mount === 'wall' && project.parts.some((part) => part.role === 'top')
  if (hasUpperRow || wallMounted) {
    const pairs = Math.max(1, project.parts
      .filter((part) => part.role === 'upperSideLeft')
      .reduce((sum, part) => sum + part.quantity, 0))
    add('wallBracketLeft', 'ui.hw_wall_bracket_left', pairs, '130 kg · 3D', 'blum-uzkar-48n0510-03')
    add('wallBracketRight', 'ui.hw_wall_bracket_right', pairs, '130 kg · 3D', 'blum-uzkar-48n0510-04')
  }
  // Sliding fronts run inside the carcass on two pairs of grooves. The plastic
  // Häfele 404.14.31x guide (12 × 10 mm) is pressed into the top and bottom
  // grooves, so the leaves need no outside track or hanging carriage; each leaf
  // also carries a vertical recessed pull.
  if (sliding) {
    // A kitchen run can slide in both rows, so the wall leaves of the same piece
    // are part of the same order.
    const leaves = project.parts
      .filter((part) => part.role === 'doorLeft' || part.role === 'doorRight'
        || part.role === 'upperDoorLeft' || part.role === 'upperDoorRight')
      .reduce((sum, part) => sum + part.quantity, 0)
    const width = project.slidingWidth ?? 3000
    // Two grooves in each top panel and two in each bottom panel: four guide runs
    // per row, so the line counts how many 3 m lengths of the Häfele 404.14.31x
    // stock the cabinet needs, not four strips however short the cabinet is.
    const rows = project.parts.some((part) => part.role === 'upperDoorLeft' || part.role === 'upperDoorRight') ? 2 : 1
    const lengths = Math.max(1, Math.ceil((4 * rows * width) / 3000))
    add('slidingGuide', 'ui.hw_sliding_guide', lengths, '3000 mm · 12 × 10', 'hafele-sliding-guide-4041431')
    // Every leaf hangs on two top fixators (404.19.320) and runs on two bottom
    // rollers (404.20.340), so the leaf cannot lift out or jump the groove.
    add('slidingTop', 'ui.hw_sliding_top', 2 * leaves, '404.19.320 · 12 kg', 'hafele-sliding-top-40419320')
    add('slidingBottom', 'ui.hw_sliding_bottom', 2 * leaves, '404.20.340 · 12 kg', 'hafele-sliding-bottom-40420340')
    add('slidingHandle', 'ui.hw_handles', Math.max(1, leaves), '40 × 300 mm', undefined)
  }
  // Fittings the shop added itself are ordered like any other: the maker, the
  // model and the sizes travel on the line, so the list and the saved piece
  // never depend on the catalogue entry still existing.
  for (const entry of project.customFittings ?? []) {
    const key = `custom-${entry.id}`
    add(key, 'ui.hw_custom', Math.max(1, Math.round(entry.quantity)), entry.size, entry.id)
    const line = lines.get(key)
    // A shop's own model carries its type on the line, so its row is drawn even
    // after the catalogue entry it came from is gone.
    if (line) line.kind = entry.kind
  }
  // Every row knows its type: the article names it, and lines counted straight
  // from the parts (a slide, a rail, a holder) fall back to the type their key
  // belongs to. The list draws each row from this, never from the label text.
  for (const line of lines.values()) {
    if (line.kind) continue
    line.kind = (line.fittingId ? fittingById(line.fittingId)?.kind : undefined) ?? LINE_KINDS[line.key]
  }
  return [...lines.values()]
}

/** The type a row belongs to when no catalogue article names it. */
const LINE_KINDS: Record<string, FittingKind> = {
  handle: 'handleBar',
  slide: 'runnerBall',
  drawerSystem: 'drawerSystem',
  hinge: 'hinge',
  plate: 'hingePlate',
  minifix: 'connectorCam',
  genifix: 'connectorPlate',
  cabineo: 'connectorCorner',
  confirmat: 'connectorScrew',
  dowel: 'dowel',
  shelfPin: 'shelfPin',
  handleProfile: 'handleProfile',
  hangingRail: 'rail',
  railHolder: 'railHolder',
  lift: 'lift',
  leg: 'leg',
  plinthCorner: 'plinthCorner',
  wallBracketLeft: 'wallBracket',
  wallBracketRight: 'wallBracket',
  slidingTop: 'slidingTop',
  slidingBottom: 'slidingBottom',
  slidingGuide: 'slidingGuide',
}
