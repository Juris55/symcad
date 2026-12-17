import type { FurnitureFeature } from './furniture'
import {
  doorHardwareFeatures, drawerById, drawerFrontFeatures, drawerSideFeatures, hingeById, liftById, liftSideFeatures,
  NESTED_CONNECTORS, PROFILE_REVEAL, PROFILE_UPPER_REVEAL, profileBandFeatures, profileById, sideHingePlateFeatures,
  type NestedConnectorSpec, type ConnectorSystem, type DrawerSystem, type HandleProfile, type HingeSystem, type LiftSystem,
} from './furnitureHardware'
import { DEFAULT_HANDLE_MODEL, type FittingKind } from './furnitureFittings'
import type { FurnitureComposition } from './furnitureComposition'

/**
 * A fitting the shop added from another maker's catalogue and ordered with this
 * piece. The brand, model and sizes are copied onto the line, so a saved piece
 * still names the right article after the catalogue entry is deleted.
 */
export interface CustomFittingLine {
  id: string
  brand: string
  model: string
  kind: FittingKind
  size: string
  quantity: number
}

/**
 * Whole furniture pieces, split into the panels a shop actually machines.
 *
 * A cabinet is not a plate with holes: it is a carcass of two sides, a top, a
 * bottom, a back, shelves, a plinth and fronts, each with its own joinery and
 * edge banding. This module builds that bill of parts from a few shop
 * dimensions. The same part list drives the assembled 3D body, the split
 * parts, the CNC programs and the printed labels, so the picture, the machine
 * and the sticker on the panel always agree.
 */
export type FurnitureProjectKind =
  | 'cabinet' | 'kitchen' | 'wardrobe' | 'bookcase' | 'chest'
  | 'bedside' | 'table' | 'desk' | 'tvStand' | 'builtIn'
  | 'hallway' | 'shoe' | 'coffee'
  | 'bed' | 'bench' | 'shelving' | 'box'

export type PartEdge = 'front' | 'back' | 'left' | 'right'

export type PartRole =
  | 'sideLeft' | 'sideRight' | 'top' | 'bottom' | 'shelf' | 'back' | 'plinth'
  | 'doorLeft' | 'doorRight' | 'drawerFront' | 'worktop' | 'leg' | 'apron'
  | 'drawerSide' | 'drawerBottom' | 'drawerBack' | 'filler'
  | 'upperSideLeft' | 'upperSideRight' | 'upperTop' | 'upperBottom'
  | 'upperBack' | 'upperShelf' | 'upperDoorLeft' | 'upperDoorRight'
  | 'headboard' | 'footboard' | 'bedRail' | 'slat' | 'bedPost'
  | 'seat' | 'backrest' | 'lid' | 'divider' | 'boxFront' | 'boxBack'
  | 'topRail' | 'topRailBack' | 'doorFrame'

export type HandleType = 'bar' | 'recessed' | 'profile' | 'knob' | 'none'
/** Bar and bow handles lie across the door, or stack up a tall door. */
export type HandleOrientation = 'horizontal' | 'vertical'
/** Which side of a front the pull distance is measured from. */
export type HandleSide = 'auto' | 'left' | 'right'
/** Plan shape of a recessed finger pull. */
export type RecessedShape = 'rect' | 'round' | 'oval'

/** A shelf placed at an exact height and width inside the unit. */
export interface ShelfLayoutEntry {
  id: string
  /** Underside height from the unit bottom (the floor for floor units), mm. */
  y: number
  /** Left edge measured from the outer left side, mm. */
  x: number
  /** Board width, mm; 0 means from x to the right inner side. */
  width: number
}

/** A middle divider (vidējais sāns) at an exact distance from the left side. */
export interface DividerLayoutEntry {
  id: string
  /** Left face measured from the outer left side, mm. */
  x: number
}
/** Shelves either rest on pins (lifted out by hand) or are screwed down. */
export type ShelfSupport = 'pins' | 'fixed'

/** Floor-standing unit, or a wall cabinet with no plinth and no feet. */
export type MountType = 'floor' | 'wall'
/** Hinged fronts, or two sliding leaves on separate tracks. */
export type DoorStyle = 'hinged' | 'sliding'
/** A full top panel, or the two narrow rails a base cabinet is built with. */
export type CarcassTop = 'panel' | 'rails'
/** A rail lying flat on the sides, or standing on edge under the worktop. */
export type RailState = 'flat' | 'upright'

/** Appliance openings cut out of an otherwise continuous door run. */
export type NicheType = 'none' | 'oven' | 'ovenMicrowave' | 'fridge' | 'washer'

/** Where the project goes next: a CNC program, or a cut list for a cutting service. */
export type ProjectOutput = 'cnc' | 'cutService'

export interface PartEdgeBanding {
  /** ABS thickness in mm per visible edge. */
  front?: number
  back?: number
  left?: number
  right?: number
}

export interface ProjectPart {
  id: string
  /** Printed part number, e.g. `SK-03`. */
  code: string
  nameKey: string
  role: PartRole
  /** Flat panel sizes, mm: width along X, height along Z, thickness along Y. */
  width: number
  height: number
  thickness: number
  material: string
  quantity: number
  /** Joinery and decorative machining in the part's own coordinates. */
  features: FurnitureFeature[]
  edgeBanding: PartEdgeBanding
  /** Round parts (a round table top) are machined from a square blank. */
  shape?: 'rect' | 'round'
  /** Where the part sits in the assembled furniture: min corner and size, mm, Y up. */
  assembly: {
    position: [number, number, number]
    size: [number, number, number]
  }
}

export interface ProjectOptions {
  width: number
  height: number
  depth: number
  thickness: number
  material: string
  backThickness: number
  doorThickness: number
  shelfCount: number
  /** Adjustable shelves on pins, or fixed shelves on connectors. */
  shelfSupport: ShelfSupport
  /**
   * Exact shelf layout. When set, one shelf per entry is placed instead of the
   * even `shelfCount` distribution; an empty array removes the shelves.
   */
  shelfLayout?: ShelfLayoutEntry[]
  /**
   * Exact middle dividers (vidējais sāns). When set, these left-face positions
   * replace the door/column-derived partitions; an empty array removes them.
   */
  dividerLayout?: DividerLayoutEntry[]
  doorCount: number
  drawerCount: number
  /** Plinth height; 0 removes the plinth. */
  plinthHeight: number
  /** Adjustable leg height; 0 uses the plinth height for hidden legs. */
  legHeight: number
  /** Plinth board set back from the door face, mm. */
  plinthSetback: number
  edgeThickness: number
  /** `cutService` is for shops that only need a cut list, without a CNC. */
  output: ProjectOutput
  /** Handles: bar, recessed finger pull, continuous profile or none. */
  handleType: HandleType
  /** Which routed aluminium profile the continuous strip uses. */
  handleProfile: HandleProfile
  handleLength: number
  /** Hole spacing of a bar handle, mm. */
  handleSpacing: number
  /**
   * Height of the handle reference above the unit bottom (the floor for floor
   * units, the carcass bottom for wall units), mm: bar/bow lower hole, knob
   * centre or the lower edge of a recessed pocket. 0 keeps the automatic place.
   */
  handleOffset: number
  /**
   * Drawer pulls are always horizontal and centred. This is the distance from
   * the top edge of the drawer front down to the pull centre, mm; 0 centres the
   * pull vertically instead. Doors keep using `handleOffset`.
   */
  drawerHandleDrop: number
  /**
   * Which side of a door the pull is measured from. `auto` keeps the pull 60 mm
   * in from the opening edge, where the hand naturally finds it.
   */
  handleSide: HandleSide
  /**
   * Distance from the chosen side edge to the pull centre, mm: the bar axis on
   * a vertical pull, the middle of the two bores on a horizontal one, the knob
   * centre otherwise. 0 keeps the automatic 60 mm.
   */
  handleSideOffset: number
  /** A bar or bow handle across the front, or stacked up a tall front. */
  handleOrientation: HandleOrientation
  /** Plan shape of a recessed finger pull. */
  recessedShape: RecessedShape
  /** Recessed pull pocket, mm: X length, Y height and depth into the front. */
  recessedWidth: number
  recessedHeight: number
  recessedDepth: number
  /** Corner radius of a rectangular recessed pocket, mm. */
  recessedRadius: number
  /** Bar or bow handle family; its length table sets the hole spacing. */
  handleModel?: string
  /** Extra branded fittings ordered with this piece, from the shop's own list. */
  customFittings?: CustomFittingLine[]
  /** Hinge cup system. */
  hingeSystem: HingeSystem
  /** Drawer runner system. */
  drawerSystem: DrawerSystem
  /** Lift-up mechanism for wall cabinets. */
  liftSystem: LiftSystem
  /** Cabinet connector. */
  connectorSystem: ConnectorSystem
  /** Genifix pocket and eccentric sizes, mm; starting values from the maker. */
  genifixPocketLength: number
  genifixPocketWidth: number
  genifixPocketDepth: number
  genifixCamDiameter: number
  genifixCamDepth: number
  /** Cabineo pocket and Ø5 pilot sizes, mm; starting values from the maker. */
  cabineoPocketLength: number
  cabineoPocketWidth: number
  cabineoPocketDepth: number
  cabineoPilotDiameter: number
  cabineoPilotDepth: number
  /** One continuous profile across all lower fronts (kitchen run). */
  longLowerHandle: boolean
  /** A chrome rail under the top panel for coats (wardrobe, hall unit). */
  hangingRail: boolean
  /**
   * Height of the rail centre above the unit bottom, mm. 0 keeps the automatic
   * place under the top panel, exactly as earlier builds did.
   */
  hangingRailHeight: number
  /**
   * Depth of the rail centre from the cabinet back, mm. 0 keeps it in the
   * middle of the cabinet.
   */
  hangingRailDepth: number
  /**
   * Rods per bay: 1 under the top panel, 2 for a top rod and a lower one. A
   * wardrobe with two rows hangs shirts on one and long coats on the other.
   */
  hangingRailRows: number
  /**
   * Height of the lower rod above the unit bottom, mm. 0 hangs it halfway
   * between the bottom and the top rod, so both rows take the same length.
   */
  hangingRailSecondHeight: number
  /**
   * The bays that carry a rail, by bay index from the left. Empty means every
   * bay: a wardrobe split by a divider can hang only in the half that needs it.
   */
  hangingRailBays: number[]
  hingeCupDiameter: number
  hingeCupDepth: number
  /** Upper kitchen cabinets. */
  upperHeight: number
  upperDepth: number
  upperShelfCount: number
  upperDoorCount: number
  /** Gap between the worktop and the upper cabinets, mm. */
  upperGap: number
  /** Handle-less wall doors hang this far below the carcass: 0, 16 or 18 mm. */
  upperOverhang: number
  /** Wall cabinet: no plinth, no feet, mounted at the top of its height. */
  mount: MountType
  /** Hinged fronts or sliding leaves. */
  doorStyle: DoorStyle
  /** Appliance opening left in the door run. */
  niche: NicheType
  /** A blind corner unit: the left 400 mm carry a filler instead of a door. */
  corner: boolean
  /** A drawer stack above the doors instead of replacing them. */
  mixedFronts: boolean
  /** A separate row of doors at the top (top cabinets on a wardrobe), mm. */
  topCabinetHeight: number
  /** A shelf unit on top of a desk, mm. */
  hutch: boolean
  /** A panel across the back of a desk. */
  modesty: boolean
  /** A low shelf between bench legs. */
  lowerShelf: boolean
  /** Open columns in a shelving unit. */
  columns: number
  /** A second deck and guard rail on a bed. */
  bunk: boolean
  /** Drawer boxes under a bed frame. */
  underbedDrawers: number
  /** A lift-off lid on a box. */
  lid: boolean
  /** Entry hole diameter in a box front, mm. */
  entryHole: number
  /** A backrest on a bench. */
  backrest: boolean
  /** A sink opening in the worktop, mm (0 leaves it solid). */
  sinkCutout: number
  /** A basin opening in a vanity worktop, mm (0 leaves it solid). */
  basinCutout: number
  /** A hob/cooktop opening in the worktop, mm (0 leaves it solid). */
  cooktopCutout: number
  /** A round table top. */
  topShape: 'rect' | 'round'
  /** Add a worktop to any carcass (kitchen base unit, vanity, island). */
  worktop: boolean
  worktopThickness: number
  /** Carcass front/door material id. */
  doorMaterial: string
  /** Worktop material id. */
  worktopMaterial: string
  /** Wood colouring: natural material colours, one colour for all, or per part. */
  woodColorMode?: 'material' | 'single' | 'perPart'
  /** The single colour used for every wooden part in `single` mode. */
  woodColor?: string
  /** Per-part colours keyed by part code, used in `perPart` mode. */
  partColors?: Record<string, string>
  /** Back panel mounting: nailed on rear or recessed into a groove. */
  backMount: 'nailed' | 'grooved'
  /** Glazed frame doors instead of solid panels. */
  glassDoors: boolean
  /** Decorative perimeter profile milled on doors. */
  doorProfile: boolean
  /** Slatted baby crib guard rails around all four sides. */
  crib: boolean
  /** Top of the carcass: a full panel, or two narrow rails under the worktop. */
  carcassTop: CarcassTop
  /** Rail width, mm; 70–100 mm is the shop standard for a base unit. */
  railWidth: number
  /** Rails lying flat on the sides, or standing on edge for more height. */
  railState: RailState
  /** The back panel is screwed to the rear rail, not only nailed on. */
  railBackScrews: boolean
}

export interface FurnitureProject {
  kind: FurnitureProjectKind
  nameKey: string
  options: ProjectOptions
  parts: ProjectPart[]
  /** Project-wide default ABS thickness, mm. */
  edgeThickness: number
  /**
   * The units a multi-unit run is assembled from, when the piece is not a
   * single cabinet. Kept on the project so the saved piece and the editor can
   * show the same composition it was built from.
   */
  composition?: FurnitureComposition
}

export const EDGE_THICKNESSES = [0.6, 0.8, 1, 1.5, 2] as const

/** Bottom edge of a wall cabinet above the floor, mm. */
export const WALL_MOUNT_HEIGHT = 1400

const PROJECT_COMMON = {
  plinthSetback: 50,
  legHeight: 0,
  doorMaterial: 'mdf',
  worktopMaterial: 'solidOak',
  woodColorMode: 'material' as 'material' | 'single' | 'perPart',
  woodColor: '#c99a5b',
  partColors: {} as Record<string, string>,
  backMount: 'nailed' as 'nailed' | 'grooved',
  handleType: 'bar' as HandleType,
  handleProfile: 'l49' as HandleProfile,
  handleLength: 160,
  handleSpacing: 160,
  handleOffset: 0,
  drawerHandleDrop: 40,
  handleSide: 'auto' as HandleSide,
  handleSideOffset: 0,
  handleOrientation: 'horizontal' as HandleOrientation,
  recessedShape: 'rect' as RecessedShape,
  recessedWidth: 90,
  recessedHeight: 42,
  recessedDepth: 12,
  recessedRadius: 8,
  handleModel: DEFAULT_HANDLE_MODEL,
  shelfSupport: 'pins' as ShelfSupport,
  hangingRail: false,
  hangingRailHeight: 0,
  hangingRailDepth: 0,
  hangingRailRows: 1,
  hangingRailSecondHeight: 0,
  hangingRailBays: [],
  hingeSystem: 'clipTop110' as HingeSystem,
  drawerSystem: 'ballBearing' as DrawerSystem,
  liftSystem: 'none' as LiftSystem,
  connectorSystem: 'confirmat' as ConnectorSystem,
  genifixPocketLength: NESTED_CONNECTORS.genifix.pocket.length,
  genifixPocketWidth: NESTED_CONNECTORS.genifix.pocket.width,
  genifixPocketDepth: NESTED_CONNECTORS.genifix.pocket.depth,
  genifixCamDiameter: NESTED_CONNECTORS.genifix.cam!.diameter,
  genifixCamDepth: NESTED_CONNECTORS.genifix.cam!.depth,
  cabineoPocketLength: NESTED_CONNECTORS.cabineo.pocket.length,
  cabineoPocketWidth: NESTED_CONNECTORS.cabineo.pocket.width,
  cabineoPocketDepth: NESTED_CONNECTORS.cabineo.pocket.depth,
  cabineoPilotDiameter: NESTED_CONNECTORS.cabineo.pilot!.diameter,
  cabineoPilotDepth: NESTED_CONNECTORS.cabineo.pilot!.depth,
  longLowerHandle: false,
  output: 'cnc' as ProjectOutput,
  hingeCupDiameter: 35,
  hingeCupDepth: 13,
  upperHeight: 0,
  upperDepth: 0,
  upperShelfCount: 0,
  upperDoorCount: 0,
  upperGap: 0,
  upperOverhang: 0,
  mount: 'floor' as MountType,
  doorStyle: 'hinged' as DoorStyle,
  glassDoors: false,
  doorProfile: false,
  niche: 'none' as NicheType,
  corner: false,
  mixedFronts: false,
  topCabinetHeight: 0,
  hutch: false,
  modesty: false,
  lowerShelf: false,
  columns: 1,
  bunk: false,
  crib: false,
  underbedDrawers: 0,
  lid: false,
  entryHole: 0,
  backrest: false,
  sinkCutout: 0,
  basinCutout: 0,
  cooktopCutout: 0,
  topShape: 'rect' as const,
  worktop: false,
  worktopThickness: 38,
  carcassTop: 'panel' as CarcassTop,
  railWidth: 80,
  railState: 'flat' as RailState,
  railBackScrews: true,
}

type ProjectBaseOptions = Omit<ProjectOptions, keyof typeof PROJECT_COMMON>

export const FURNITURE_PROJECTS: Array<{ id: FurnitureProjectKind; nameKey: string; defaults: ProjectBaseOptions & Partial<typeof PROJECT_COMMON> }> = [
  {
    id: 'cabinet', nameKey: 'ui.project_cabinet',
    defaults: { width: 800, height: 720, depth: 560, thickness: 18, material: 'melamine', backThickness: 6, doorThickness: 18, shelfCount: 2, doorCount: 2, drawerCount: 0, plinthHeight: 0, legHeight: 80, edgeThickness: 1 },
  },
  {
    id: 'kitchen', nameKey: 'ui.project_kitchen',
    defaults: { width: 1800, height: 820, depth: 560, thickness: 18, material: 'melamine', backThickness: 6, doorThickness: 18, shelfCount: 2, doorCount: 4, drawerCount: 0, plinthHeight: 100, legHeight: 100, edgeThickness: 1, upperHeight: 720, upperDepth: 350, upperShelfCount: 1, upperDoorCount: 4, upperGap: 550, longLowerHandle: true, worktop: true },
  },
  {
    id: 'wardrobe', nameKey: 'ui.project_wardrobe',
    defaults: { width: 1200, height: 2200, depth: 580, thickness: 18, material: 'melamine', backThickness: 6, doorThickness: 18, shelfCount: 4, doorCount: 2, drawerCount: 0, plinthHeight: 80, legHeight: 80, edgeThickness: 1.5, hangingRail: true },
  },
  {
    id: 'builtIn', nameKey: 'ui.project_builtin',
    defaults: { width: 2400, height: 2400, depth: 600, thickness: 18, material: 'melamine', backThickness: 6, doorThickness: 18, shelfCount: 5, doorCount: 4, drawerCount: 0, plinthHeight: 100, legHeight: 100, edgeThickness: 1.5, hangingRail: true, shelfSupport: 'fixed' },
  },
  {
    id: 'bookcase', nameKey: 'ui.project_bookcase',
    defaults: { width: 900, height: 1800, depth: 320, thickness: 18, material: 'melamine', backThickness: 6, doorThickness: 18, shelfCount: 5, doorCount: 0, drawerCount: 0, plinthHeight: 0, edgeThickness: 1 },
  },
  {
    id: 'chest', nameKey: 'ui.project_chest',
    defaults: { width: 900, height: 900, depth: 480, thickness: 18, material: 'melamine', backThickness: 6, doorThickness: 18, shelfCount: 0, doorCount: 0, drawerCount: 4, plinthHeight: 0, legHeight: 60, edgeThickness: 1 },
  },
  {
    id: 'bedside', nameKey: 'ui.project_bedside',
    defaults: { width: 450, height: 550, depth: 420, thickness: 18, material: 'melamine', backThickness: 6, doorThickness: 18, shelfCount: 0, doorCount: 0, drawerCount: 2, plinthHeight: 0, legHeight: 40, edgeThickness: 1 },
  },
  {
    id: 'tvStand', nameKey: 'ui.project_tv',
    defaults: { width: 1600, height: 480, depth: 420, thickness: 18, material: 'melamine', backThickness: 6, doorThickness: 18, shelfCount: 1, doorCount: 2, drawerCount: 0, plinthHeight: 0, legHeight: 50, edgeThickness: 1 },
  },
  {
    id: 'table', nameKey: 'ui.project_table',
    defaults: { width: 1400, height: 750, depth: 800, thickness: 28, material: 'solidOak', backThickness: 0, doorThickness: 0, shelfCount: 0, doorCount: 0, drawerCount: 0, plinthHeight: 0, edgeThickness: 2 },
  },
  {
    id: 'desk', nameKey: 'ui.project_desk',
    defaults: { width: 1400, height: 750, depth: 700, thickness: 28, material: 'solidOak', backThickness: 0, doorThickness: 18, shelfCount: 0, doorCount: 0, drawerCount: 1, plinthHeight: 0, edgeThickness: 2 },
  },
  {
    id: 'hallway', nameKey: 'ui.project_hallway',
    defaults: { width: 700, height: 2000, depth: 580, thickness: 18, material: 'melamine', backThickness: 6, doorThickness: 18, shelfCount: 3, doorCount: 2, drawerCount: 0, plinthHeight: 80, legHeight: 80, edgeThickness: 1.5, hangingRail: true },
  },
  {
    id: 'shoe', nameKey: 'ui.project_shoe',
    defaults: { width: 1000, height: 780, depth: 350, thickness: 18, material: 'melamine', backThickness: 6, doorThickness: 18, shelfCount: 2, doorCount: 2, drawerCount: 0, plinthHeight: 60, legHeight: 60, edgeThickness: 1 },
  },
  {
    id: 'coffee', nameKey: 'ui.project_coffee',
    defaults: { width: 1100, height: 450, depth: 600, thickness: 28, material: 'solidOak', backThickness: 0, doorThickness: 18, shelfCount: 0, doorCount: 0, drawerCount: 0, plinthHeight: 0, edgeThickness: 2 },
  },
  {
    id: 'bed', nameKey: 'ui.project_bed',
    defaults: { width: 1600, height: 1000, depth: 2050, thickness: 18, material: 'melamine', backThickness: 0, doorThickness: 0, shelfCount: 0, doorCount: 0, drawerCount: 0, plinthHeight: 0, legHeight: 0, edgeThickness: 1 },
  },
  {
    id: 'bench', nameKey: 'ui.project_bench',
    defaults: { width: 1200, height: 450, depth: 350, thickness: 30, material: 'solidOak', backThickness: 0, doorThickness: 0, shelfCount: 0, doorCount: 0, drawerCount: 0, plinthHeight: 0, legHeight: 0, edgeThickness: 2 },
  },
  {
    id: 'shelving', nameKey: 'ui.project_shelving',
    defaults: { width: 900, height: 1800, depth: 320, thickness: 18, material: 'melamine', backThickness: 6, doorThickness: 18, shelfCount: 4, doorCount: 0, drawerCount: 0, plinthHeight: 0, legHeight: 0, edgeThickness: 1 },
  },
  {
    id: 'box', nameKey: 'ui.project_box',
    defaults: { width: 600, height: 400, depth: 400, thickness: 18, material: 'melamine', backThickness: 0, doorThickness: 0, shelfCount: 0, doorCount: 0, drawerCount: 0, plinthHeight: 0, legHeight: 0, edgeThickness: 1 },
  },
]

let sequence = 0

const feature = (kind: FurnitureFeature['kind'], x: number, y: number, extra: Partial<FurnitureFeature> = {}): FurnitureFeature => {
  sequence += 1
  return { id: `pf-${sequence}`, kind, x, y, ...extra }
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

/** Which side of the joint a part is: the housing carries the milled pocket,
 * the mating part carries the cam or pilot hole. */
type JointSide = 'housing' | 'mating'

const connectorFeature = (
  system: ConnectorSystem, x: number, y: number, setup: FurnitureFeature['setup'],
  joint: JointSide, nested: Record<'genifix' | 'cabineo', NestedConnectorSpec>,
): FurnitureFeature[] => {
  if (system === 'minifix') return [feature('minifix', x, y, { setup })]
  if (system === 'rafix') return [feature('minifix', x, y, { setup, diameter: 20, depth: 12.5 })]
  if (system === 'dowel') return [feature('dowel', x, y, { count: 2, spacing: 32, setup })]
  if (system === 'dowelMinifix') {
    // Dowel 40 mm beside the cam: the dowel aligns the panels, the eccentric
    // clamps them, and the two never share a hole.
    return [
      feature('minifix', x, y, { setup }),
      feature('dowel', Math.max(20, x - 40), y, { setup, count: 1, depth: 30 }),
    ]
  }
  if (system === 'cabineo') {
    // Lamello Cabineo is fully surface-machined: the housing panel gets the
    // pocket from the face, the mating panel only the pilot hole.
    const spec = nested.cabineo
    if (joint === 'mating') {
      return [feature('dowel', x, y + spec.matingOffset, {
        diameter: spec.pilot!.diameter, depth: spec.pilot!.depth, count: 1, setup: 'top', tag: 'cabineo-pilot',
      })]
    }
    return [feature('groove', Math.max(0, x - spec.pocketOffset), y, {
      length: spec.pocket.length, width: spec.pocket.width, depth: spec.pocket.depth, angle: 90, tag: 'cabineo',
    })]
  }
  if (system === 'genifix') {
    // Genifix is nested: the housing panel gets the plate groove from the top
    // face, the mating panel only the eccentric cam.
    const spec = nested.genifix
    if (joint === 'mating') {
      return [feature('minifix', x, y + spec.matingOffset, {
        setup: 'top', diameter: spec.cam!.diameter, depth: spec.cam!.depth, pin: false, tag: 'genifix',
      })]
    }
    return [feature('groove', Math.max(0, x - spec.pocketOffset), y, {
      length: spec.pocket.length, width: spec.pocket.width, depth: spec.pocket.depth, angle: 90, tag: 'genifix-pocket',
    })]
  }
  return [feature('confirmat', x, y, { setup })]
}

const sideFeatures = (
  width: number, height: number, side: 'left' | 'right', connector: ConnectorSystem,
  withDrawers: boolean, support: ShelfSupport, nested: Record<'genifix' | 'cabineo', NestedConnectorSpec>,
  backMount: 'nailed' | 'grooved' = 'nailed',
  hingePlateHoles: FurnitureFeature[] = [],
): FurnitureFeature[] => {
  const pinCount = Math.max(3, Math.floor((height - 160) / 32))
  const pinFront = Math.max(37, width - 37)
  return [
    // Both front and rear 32 mm rows on every carcass side so shelves rest on 4 pins.
    ...(support === 'pins' ? [
      feature('shelfPin', 37, 120, { count: pinCount, spacing: 32 }),
      ...(pinFront > 60 ? [feature('shelfPin', pinFront, 120, { count: pinCount, spacing: 32 })] : []),
    ] : []),
    ...hingePlateHoles,
    ...connectorFeature(connector, 120, 0, 'side-front', 'housing', nested),
    ...connectorFeature(connector, width / 2, 0, 'side-front', 'housing', nested),
    ...connectorFeature(connector, width - 120, 0, 'side-front', 'housing', nested),
    feature('dowel', 90, height - 20, { count: 2, spacing: Math.max(120, width - 180) }),
    ...(backMount === 'grooved' ? [feature('groove', 0, 14, { length: height, width: 6, depth: 8, angle: 90 })] : []),
    ...(withDrawers ? [feature('drawerSlide', side === 'left' ? 60 : width - 60, 140, { setup: side === 'left' ? 'side-left' : 'side-right', count: Math.max(2, Math.floor((height - 200) / 96)), spacing: 96 })] : []),
  ]
}

const panelTopFeatures = (
  width: number, connector: ConnectorSystem, nested: Record<'genifix' | 'cabineo', NestedConnectorSpec>,
  backMount: 'nailed' | 'grooved' = 'nailed',
): FurnitureFeature[] => [
  feature('dowel', 60, 40, { count: 2, spacing: Math.max(100, width - 120) }),
  ...connectorFeature(connector, 120, 0, 'side-front', 'mating', nested),
  ...connectorFeature(connector, width - 120, 0, 'side-front', 'mating', nested),
  ...connectorFeature(connector, width / 3, 60, undefined, 'mating', nested),
  ...(backMount === 'grooved' ? [feature('groove', 0, 14, { length: width, width: 6, depth: 8, angle: 0 })] : []),
]

/**
 * Where a front sits in the assembled unit, so an explicit handle height can be
 * measured from the unit bottom and converted into the part-local y-from-top
 * convention the feature system uses.
 */
export interface HandlePlacement {
  /** Bottom edge of the front, assembly coordinates, mm. */
  partBottom: number
  /** Bottom of the unit the front belongs to, in the same coordinates, mm. */
  unitBottom: number
}

type HandleOptions = Pick<ProjectOptions,
  'handleType' | 'handleLength' | 'handleSpacing' | 'longLowerHandle' | 'hingeCupDiameter' | 'hingeCupDepth' | 'handleProfile'
  | 'handleOffset' | 'drawerHandleDrop' | 'handleOrientation' | 'recessedShape' | 'recessedWidth' | 'recessedHeight' | 'recessedDepth' | 'recessedRadius'
  | 'handleSide' | 'handleSideOffset'>

/**
 * Where the hand finds the pull: the top of a base front, the bottom of a wall
 * front, and the middle of anything tall. A drawer pulls at its centre.
 */
const handleLine = (height: number, lower: boolean): number => {
  if (height <= 300) return height / 2
  if (height > 900) return height / 2
  // The hand reaches the top edge of a base door and the bottom edge of a wall
  // door. `y` is measured from the top edge of the part.
  return lower ? 60 : height - 60
}

/** A requested handle height above the unit bottom, converted to y-from-top. */
const explicitHandleY = (
  options: HandleOptions, height: number, placement: HandlePlacement,
  margins: { fromTop: number; fromBottom: number },
): number | null => {
  const offset = Number(options.handleOffset)
  if (!(offset > 0) || !Number.isFinite(offset)) return null
  const partBottom = placement.partBottom
  const partTop = partBottom + height
  // The reference is the bar/bow lower hole, the knob centre or the lower edge
  // of a recessed pocket: it never crowds either edge of the front.
  const reference = Math.max(partBottom + margins.fromBottom, Math.min(partTop - margins.fromTop, placement.unitBottom + offset))
  return partTop - reference
}

/** The classic automatic recessed pull: default size and old placement. */
const isDefaultRecessed = (options: HandleOptions): boolean =>
  options.recessedShape === 'rect' && options.recessedWidth === 90 && options.recessedHeight === 42
  && options.recessedDepth === 12 && options.recessedRadius === 8

/**
 * A sliding leaf always carries a vertical recessed pull, whatever handle type
 * the doors use. The pocket is narrow (about 40 mm) and tall (up to 300 mm), so
 * the hand can grip it and slide the leaf; because it is milled into the face it
 * never meets the neighbouring leaf. Each outer leaf pulls from the outside
 * edge of the run and an inner leaf from its centre, so no two grips sit close
 * together and none is buried under the overlap of the leaf in front of it.
 */
const slidingHandleFeatures = (
  width: number, height: number, edge: 'left' | 'right' | 'centre', lower: boolean,
  /** Distance from the chosen edge to the near side of the pocket, mm. */
  inset = 16,
): FurnitureFeature[] => {
  const pullWidth = Math.max(28, Math.min(42, width - 40))
  const pullHeight = Math.max(160, Math.min(300, height * 0.42))
  // The grip sits about a metre above the floor on a full-height wardrobe and
  // a little above the middle on a low cabinet; a wall unit pulls near its
  // lower edge, where the hand reaches.
  const centreFromBottom = lower
    ? Math.min(1050, Math.max(220, height * 0.55))
    : Math.min(height - 80, Math.max(200, height - 300))
  const centreY = height - centreFromBottom
  const y = Math.max(16, Math.min(height - pullHeight - 16, centreY - pullHeight / 2))
  const x = edge === 'left'
    ? Math.max(12, inset)
    : edge === 'right'
      ? Math.max(12, width - inset - pullWidth)
      : (width - pullWidth) / 2
  return [feature('pocket', x, y, {
    length: pullWidth, width: pullHeight, depth: 12, angle: 0, shape: 'rect', radius: 8,
  })]
}

/**
 * How deep a shelf or divider may be.
 *
 * With sliding leaves both boards travel across the whole opening, so an
 * interior board that reached the front plane would run straight through them:
 * the wall cupboard's shelf painted a band across its closed doors. The board
 * therefore stops behind the rear leaf, clear of the face frame as well.
 */
const interiorBoardDepth = (depth: number, options: ProjectOptions): number => {
  if (options.doorStyle !== 'sliding') return Math.max(80, depth - 20)
  const dt = Math.max(12, options.doorThickness)
  return Math.max(80, depth - options.thickness - dt * 2 - 22)
}

/**
 * The two parallel tracks in the top and bottom panels of a sliding cabinet.
 * The plastic Häfele 404.14.31x guide (12 × 10 mm) is pressed into these
 * grooves, so the leaves run inside the carcass rather than on an outside rail.
 */
const SLIDING_GUIDE_WIDTH = 12
const SLIDING_GUIDE_DEPTH = 10
/** A leaf sinks this far into the guide groove: the groove depth less 1 mm. */
const SLIDING_LEAF_INTO_GROOVE = SLIDING_GUIDE_DEPTH - 1
const slidingTrackFeatures = (panelWidth: number, panelDepth: number, options: ProjectOptions): FurnitureFeature[] => {
  if (options.doorStyle !== 'sliding') return []
  const dt = Math.max(12, options.doorThickness)
  // On a top or bottom panel the flat y=0 edge is the back of the cabinet (the
  // back-panel groove is milled at y = 14 and the side dowels sit 40 mm in from
  // the same edge). The leaves run 2 mm behind the carcass front, and each
  // groove is centred on the plane of the leaf that travels in it, so a groove
  // never misses its leaf.
  const frontCentre = panelDepth - dt / 2 - 2
  const backCentre = frontCentre - dt - 8
  return [frontCentre, backCentre].map((centre) => feature(
    'pocket', 0,
    Math.max(0, Math.min(panelDepth - SLIDING_GUIDE_WIDTH, centre - SLIDING_GUIDE_WIDTH / 2)),
    { length: panelWidth, width: SLIDING_GUIDE_WIDTH, depth: SLIDING_GUIDE_DEPTH, angle: 0 },
  ))
}

/**
 * Where the pull sits across a front, mm from its left edge.
 *
 * The shop can name the side and the distance from that edge, so a vertical
 * bar is not tied to the automatic 60 mm and a horizontal one can be moved off
 * the middle; `auto` keeps the pull on the opening edge. A drawer is never
 * routed through here: its pull is always centred.
 */
/**
 * Left edge of a pull whose near edge stands the requested distance from the
 * left or right side of the door. Without a measured distance the pull keeps
 * the classic 60 mm centre inset on the opening edge.
 */
const pullNearX = (
  width: number, side: 'left' | 'right', options: HandleOptions, pullWidth: number,
): number => {
  const chosen = options.handleSide === 'left' || options.handleSide === 'right'
    ? options.handleSide
    : (side === 'left' ? 'right' : 'left')
  const distance = Number(options.handleSideOffset)
  const measured = (options.handleSide === 'left' || options.handleSide === 'right')
    && distance > 0 && Number.isFinite(distance)
  const near = chosen === 'left'
    ? (measured ? distance : 60 - pullWidth / 2)
    : (measured ? width - distance - pullWidth : width - 60 - pullWidth / 2)
  return Math.max(4, Math.min(width - pullWidth - 4, near))
}

/** Where a run of sliding leaves goes, and what it is called in its unit. */
interface SlidingLeafSpec {
  edge: number
  doorMaterial: string
  nameLeft: string
  nameMiddle: string
  nameRight: string
  roleLeft: 'doorLeft' | 'upperDoorLeft'
  roleRight: 'doorRight' | 'upperDoorRight'
  openingLeft: number
  openingRight: number
  openingBottom: number
  openingTop: number
  depth: number
  requested: number
  lower: boolean
}

/**
 * The overlapping leaves of one sliding opening, travelling inside the carcass.
 *
 * The Häfele 404.14.31x guides are pressed into two grooves milled in the top
 * and bottom panels, so the leaves run inside the cabinet and no rail is fixed
 * to the outside. Alternate leaves run in the front and back groove, so two
 * neighbours never share a plane and can slide past each other. No leaf is
 * wider than 900 mm, so the vertical recessed pull on each leaf stays within
 * one hand's reach; the 40 mm overlap hides the gap between neighbours.
 */
const pushSlidingLeaves = (push: PushPart, options: ProjectOptions, spec: SlidingLeafSpec): void => {
  const dt = Math.max(12, options.doorThickness)
  const t = options.thickness
  const openingW = Math.max(160, spec.openingRight - spec.openingLeft)
  const openingH = Math.max(160, spec.openingTop - spec.openingBottom)
  const overlap = 40
  const maxLeaf = 900
  // Just enough leaves to keep every one under 900 mm; a front the shop asked
  // to split into three or more draws at least three, so a wide front reads as
  // a run of bypass doors rather than two broad panels.
  const count = clamp(Math.ceil((openingW - overlap) / (maxLeaf - overlap)), spec.requested >= 3 ? 3 : 2, 5)
  const leafW = Math.min(openingW, (openingW + overlap * (count - 1)) / count)
  // The leaves fill the opening: the front leaf's face sits 2 mm behind the
  // carcass front and the back leaf one groove further in. Nothing is fixed in
  // front of them.
  const frontLeafZ = Math.max(t + 40, spec.depth - dt - 2)
  const backLeafZ = Math.max(t + 40, frontLeafZ - dt - 8)
  // The leaf sinks into the groove milled in the top and bottom panel, so it
  // cannot jump out of the track while keeping a millimetre of air above the
  // groove floor instead of z-fighting with it.
  const doorH = openingH + SLIDING_LEAF_INTO_GROOVE * 2
  const doorY = spec.openingBottom - SLIDING_LEAF_INTO_GROOVE
  // Front and back planes take alternate leaves, so no two neighbours ever
  // share a groove.
  const frontTrackFor = (leaf: number): boolean => leaf % 2 === 0
  for (let leaf = 0; leaf < count; leaf += 1) {
    const x = spec.openingLeft + leaf * Math.max(0, leafW - overlap)
    const frontTrack = frontTrackFor(leaf)
    const z = frontTrack ? frontLeafZ : backLeafZ
    const side = frontTrack ? 'left' : 'right'
    // In a run of three or more the middle leaves are neither left nor right.
    const nameKey = leaf === 0 ? spec.nameLeft : leaf === count - 1 ? spec.nameRight : spec.nameMiddle
    // The first leaf opens by sliding right and the last by sliding left, so
    // their grips sit on their leading (inside) edges and meet at the middle
    // seam; an inner leaf pulls from its exposed centre.
    const handleEdge: 'left' | 'right' | 'centre' = leaf === 0
      ? 'right'
      : leaf === count - 1
        ? 'left'
        : 'centre'
    // A grip on a back leaf's leading edge is moved clear of the 40 mm overlap
    // in front of it, so the whole pocket stays visible and can be gripped.
    const handleInset = handleEdge !== 'centre' && !frontTrack ? overlap + 16 : 16
    push({
      nameKey,
      role: side === 'left' ? spec.roleLeft : spec.roleRight,
      width: leafW, height: doorH, thickness: dt, material: spec.doorMaterial, quantity: 1,
      features: doorFeatures(
        leafW, doorH, side, spec.edge, options, spec.lower, 'sliding',
        { partBottom: doorY, unitBottom: 0 }, { edge: handleEdge, inset: handleInset },
      ),
      edgeBanding: { front: spec.edge, back: spec.edge, left: Math.max(spec.edge, 1.5), right: Math.max(spec.edge, 1.5) },
      assembly: { position: [x, doorY, z], size: [leafW, doorH, dt] },
    })
  }
}

const handleFeatures = (
  width: number, height: number, side: 'left' | 'right', options: HandleOptions, lower: boolean,
  placement: HandlePlacement = { partBottom: 0, unitBottom: 0 },
  /** A drawer front always pulls from its centre, horizontally. */
  drawer = false,
): FurnitureFeature[] => {
  const profile = profileById(options.handleProfile)
  if (lower && !drawer && options.longLowerHandle && options.handleType !== 'none') {
    // One continuous routed profile joins every base door in the run. Drawers
    // keep their own horizontal pull instead of a profile band.
    return profileBandFeatures(width, height, true, profile)
  }
  const partTop = placement.partBottom + height
  const explicit = Number(options.handleOffset) > 0 && Number.isFinite(Number(options.handleOffset))
  if (drawer) {
    const centreX = width / 2
    // Drawers pull from a horizontal line a set distance below the top edge,
    // not from the middle of the front. 0 keeps the old centred place.
    const requested = Number(options.drawerHandleDrop)
    const centreY = requested > 0 && Number.isFinite(requested)
      ? Math.max(14, Math.min(height - 14, requested))
      : height / 2
    // A drawer always pulls from one horizontal bar, whatever pull the doors of
    // the piece carry: a kitchen of knobs still has bars on its drawers, and a
    // knob has no direction on a wide front. The bar is centred on the front and
    // its two bores sit on the line set from the top edge.
    if (options.handleType === 'bar' || options.handleType === 'knob') {
      const half = Math.max(25, Math.min(Math.max(25, options.handleSpacing) / 2, width / 2 - 20))
      return [
        feature('handleHole', Math.max(12, centreX - half), centreY, { diameter: 5, depth: 18 }),
        feature('handleHole', Math.min(width - 12, centreX + half), centreY, { diameter: 5, depth: 18 }),
      ]
    }
    if (options.handleType === 'recessed') {
      const pullWidth = Math.max(20, Math.min(options.recessedWidth || 90, Math.max(20, width - 40)))
      const pullHeight = Math.max(10, Math.min(options.recessedHeight || 42, Math.max(10, height - 40)))
      const pullY = Math.max(0, Math.min(height - pullHeight, centreY - pullHeight / 2))
      return [feature('pocket', (width - pullWidth) / 2, pullY, {
        length: pullWidth, width: pullHeight, depth: Math.max(1, options.recessedDepth || 12), angle: 0,
        shape: options.recessedShape, radius: Math.max(0, options.recessedRadius ?? 0),
      })]
    }
    if (options.handleType === 'profile') return profileBandFeatures(width, height, lower, profile)
    return []
  }
  if (options.handleType === 'bar') {
    const spacing = Math.max(25, options.handleSpacing)
    // The distance set in the dialog is measured to the near end of the bar,
    // horizontally and to the bar axis when it stands vertical.
    const span = options.handleOrientation === 'vertical' ? 0 : spacing
    const centre = pullNearX(width, side, options, span) + span / 2
    const x = centre
    if (explicit) {
      if (options.handleOrientation === 'vertical') {
        // Lower hole at the requested height, the second hole above it.
        const yLower = explicitHandleY(options, height, placement, { fromTop: spacing + 20, fromBottom: 20 })!
        const yUpper = yLower - spacing
        return [
          feature('handleHole', x, yLower, { diameter: 5, depth: 18 }),
          feature('handleHole', x, yUpper, { diameter: 5, depth: 18 }),
        ]
      }
      const y = explicitHandleY(options, height, placement, { fromTop: 20, fromBottom: 20 })!
      const half = Math.max(25, spacing / 2)
      const cx = Math.max(12 + half, Math.min(width - 12 - half, x))
      return [
        feature('handleHole', Math.max(20, cx - half), y, { diameter: 5, depth: 18 }),
        feature('handleHole', Math.min(width - 20, cx + half), y, { diameter: 5, depth: 18 }),
      ]
    }
    if (options.handleOrientation === 'vertical') {
      // No requested height yet: stack around the automatic pull line.
      const half = spacing
      const yLower = height - 40 >= half + 20
        ? Math.max(half + 20, Math.min(height - 20, handleLine(height, lower)))
        : height - 20
      return [
        feature('handleHole', x, yLower, { diameter: 5, depth: 18 }),
        feature('handleHole', x, Math.max(20, yLower - half), { diameter: 5, depth: 18 }),
      ]
    }
    const half = Math.max(25, spacing / 2)
    const y = handleLine(height, lower)
    const cx = Math.max(12 + half, Math.min(width - 12 - half, centre))
    return [
      feature('handleHole', Math.max(12, cx - half), y, { diameter: 5, depth: 18 }),
      feature('handleHole', Math.min(width - 12, cx + half), y, { diameter: 5, depth: 18 }),
    ]
  }
  if (options.handleType === 'knob') {
    const centre = pullNearX(width, side, options, 0)
    const x = explicit ? Math.max(20, Math.min(width - 20, centre)) : Math.max(12, Math.min(width - 12, centre))
    const y = explicit ? explicitHandleY(options, height, placement, { fromTop: 20, fromBottom: 20 })! : handleLine(height, lower)
    return [feature('handleHole', x, y, { diameter: 5, depth: 18 })]
  }
  if (options.handleType === 'recessed') {
    // A measured side distance is an explicit placement, so it overrides the
    // "finger pull at the top edge" shortcut.
    const measured = (options.handleSide === 'left' || options.handleSide === 'right')
      && Number(options.handleSideOffset) > 0 && Number.isFinite(Number(options.handleSideOffset))
    if (!explicit && !measured && isDefaultRecessed(options)) {
      // Finger pull at the top edge of a base door and the bottom edge of a wall
      // door, exactly where the hand reaches. y counts from the top edge.
      const y = lower ? 0 : Math.max(0, height - 42)
      return [feature('pocket', Math.max(10, (width - 80) / 2), y, { length: Math.min(90, width - 20), width: 42, depth: 12, angle: 0 })]
    }
    const pullWidth = Math.max(20, Math.min(options.recessedWidth || 90, Math.max(20, width - 40)))
    const pullHeight = Math.max(10, Math.min(options.recessedHeight || 42, Math.max(10, height - 40)))
    const pullDepth = Math.max(1, options.recessedDepth || 12)
    const reference = explicit
      ? partTop - explicitHandleY(options, height, placement, { fromTop: pullHeight + 20, fromBottom: 20 })!
      : (lower ? partTop - pullHeight : placement.partBottom)
    const y = partTop - reference - pullHeight
    const x = measured
      ? pullNearX(width, side, options, pullWidth)
      : Math.max(10, Math.min(Math.max(10, width - 10 - pullWidth), (width - pullWidth) / 2))
    return [feature('pocket', x, y, {
      length: Math.max(10, Math.min(pullWidth, width - 10 - x)), width: pullHeight, depth: pullDepth, angle: 0,
      shape: options.recessedShape, radius: Math.max(0, options.recessedRadius ?? 0),
    })]
  }
  if (options.handleType === 'profile') {
    return profileBandFeatures(width, height, lower, profile)
  }
  return []
}

const doorFeatures = (
  width: number, height: number, side: 'left' | 'right', _edgeThickness: number, options: ProjectOptions,
  lower: boolean, style: DoorStyle = 'hinged',
  placement: HandlePlacement = { partBottom: 0, unitBottom: 0 },
  slidingHandle?: { edge: 'left' | 'right' | 'centre'; inset?: number },
): FurnitureFeature[] => {
  const hinge = { ...hingeById(options.hingeSystem), cupDiameter: options.hingeCupDiameter || hingeById(options.hingeSystem).cupDiameter, cupDepth: options.hingeCupDepth || hingeById(options.hingeSystem).cupDepth }
  const lift = liftById(options.liftSystem)
  // A sliding leaf runs on a track: no hinge cups, no lift brackets.
  const hardware = style === 'sliding'
    ? []
    : doorHardwareFeatures(width, height, side, hinge, lower ? { ...lift, arms: 0, sideHoles: [], frontHoles: [] } : lift)
  // Every sliding leaf uses a vertical recessed pull; the door-handle options
  // above only describe hinged doors.
  const handles = style === 'sliding' && slidingHandle
    ? slidingHandleFeatures(width, height, slidingHandle.edge, lower, slidingHandle.inset)
    : handleFeatures(width, height, side, options, lower, placement)
  return [
    ...hardware,
    ...handles,
    ...(options.doorProfile ? [feature('doorProfile', 0, 0, { angle: 90, depth: 3 })] : []),
  ]
}

export function defaultProjectOptions(kind: FurnitureProjectKind): ProjectOptions {
  const entry = FURNITURE_PROJECTS.find((item) => item.id === kind) ?? FURNITURE_PROJECTS[0]
  return { ...PROJECT_COMMON, ...entry.defaults }
}

/** Absolute appliance openings for a tall housing, in assembly coordinates. */
function nicheGaps(niche: NicheType, lift: number, bodyH: number): Array<[number, number]> {
  if (niche === 'none') return []
  const top = lift + bodyH
  const gap = (from: number, height: number): [number, number] => [from, Math.min(top, from + height)]
  if (niche === 'oven') return [gap(lift + 720, 600)]
  if (niche === 'ovenMicrowave') return [gap(lift + 620, 600), gap(lift + 1300, 450)]
  if (niche === 'fridge') return [gap(lift, 1800)]
  return [gap(0, Math.min(top, 870))]
}

/** Cut the blocked appliance openings out of the usable front height. */
function doorBands(bottom: number, top: number, gaps: Array<[number, number]>): Array<[number, number]> {
  let bands: Array<[number, number]> = [[bottom, top]]
  for (const [gapStart, gapEnd] of gaps) {
    const next: Array<[number, number]> = []
    for (const [start, end] of bands) {
      if (gapEnd <= start || gapStart >= end) { next.push([start, end]); continue }
      if (gapStart - start > 60) next.push([start, gapStart])
      if (end - gapEnd > 60) next.push([gapEnd, end])
    }
    bands = next
  }
  return bands
}

const isInsideGap = (y: number, t: number, gaps: Array<[number, number]>): boolean =>
  gaps.some(([start, end]) => y + t > start - 5 && y < end + 5)

/** Build the whole furniture piece: assembled placement and the part list. */
export function buildFurnitureProject(kind: FurnitureProjectKind, input: Partial<ProjectOptions> = {}): FurnitureProject {
  const defaults = defaultProjectOptions(kind)
  const options: ProjectOptions = { ...defaults, ...input }
  const { width: W, height: H, depth: D, thickness: t, backThickness: bt, doorThickness: dt } = options
  const material = options.material
  const doorMaterial = options.glassDoors ? 'glass' : (options.doorMaterial || 'mdf')
  const worktopMaterial = options.worktopMaterial || 'solidOak'
  const wall = options.mount === 'wall'
  const isWasher = options.niche === 'washer'
  const plinth = (wall || isWasher) ? 0 : Math.max(0, Math.min(options.plinthHeight, H / 4))
  const legHeight = (wall || isWasher) ? 0 : Math.max(0, Math.min(options.legHeight ?? 0, H / 4))
  const lift = Math.max(plinth, legHeight)
  const bodyH = Math.max(150, H - lift)
  const edge = options.edgeThickness
  // An L profile is not screwed to a front: the fronts stop short of the
  // worktop by its reveal so the rail can close the gap above them.
  const profileFronts = options.handleType !== 'none' && (options.handleType === 'profile' || options.longLowerHandle)
  const reveal = profileFronts && (options.doorCount > 0 || options.drawerCount > 0) ? PROFILE_REVEAL : 0
  // One resolved specification feeds the features, the CNC ops and the
  // hardware list, so an edited size can never disagree with the count.
  const nested: Record<'genifix' | 'cabineo', NestedConnectorSpec> = {
    genifix: {
      ...NESTED_CONNECTORS.genifix,
      pocket: { length: options.genifixPocketLength, width: options.genifixPocketWidth, depth: options.genifixPocketDepth },
      cam: { diameter: options.genifixCamDiameter, depth: options.genifixCamDepth },
    },
    cabineo: {
      ...NESTED_CONNECTORS.cabineo,
      pocket: { length: options.cabineoPocketLength, width: options.cabineoPocketWidth, depth: options.cabineoPocketDepth },
      pilot: { diameter: options.cabineoPilotDiameter, depth: options.cabineoPilotDepth },
    },
  }
  const parts: ProjectPart[] = []
  const prefix = kind === 'kitchen' ? 'VD'
    : kind === 'wardrobe' || kind === 'builtIn' || kind === 'hallway' || kind === 'shoe' ? 'SK'
      : kind === 'table' || kind === 'desk' || kind === 'coffee' ? 'GA'
        : kind === 'bedside' ? 'NB'
          : kind === 'chest' ? 'KM'
            : kind === 'tvStand' ? 'TV'
              : kind === 'bookcase' || kind === 'shelving' ? 'PL'
                : kind === 'bed' ? 'GT'
                  : kind === 'bench' ? 'SL'
                    : kind === 'box' ? 'KO'
                      : 'SK'
  const push = (part: Omit<ProjectPart, 'id' | 'code'>, codePrefix = prefix) => {
    const index = parts.filter((entry) => entry.code.startsWith(`${codePrefix}-`)).length + 1
    const code = `${codePrefix}-${String(index).padStart(2, '0')}`
    parts.push({ ...part, id: code, code })
  }
  const panelEdge = (front = edge, rest = Math.min(0.6, edge)): PartEdgeBanding => ({ front, back: rest, left: rest, right: rest })

  if (kind === 'table' || kind === 'desk' || kind === 'coffee') {
    buildTable(parts, push, options, kind, { W, H, D, t, edge, material })
    return finish(kind, options, parts)
  }
  if (kind === 'bed') {
    buildBed(parts, push, options, { W, H, D, t, edge, material })
    return finish(kind, options, parts)
  }
  if (kind === 'bench') {
    buildBench(parts, push, options, { W, H, D, t, edge, material })
    return finish(kind, options, parts)
  }
  if (kind === 'shelving') {
    buildShelving(parts, push, options, { W, H, D, t, bt, edge, material, plinth, lift, bodyH, panelEdge })
    // A shelf wall can carry a rail too; its partitions are its own.
    addRailHolderPilotHoles(parts, parts.filter((part) => part.role === 'divider'), options, lift + bodyH - t)
    return finish(kind, options, parts)
  }
  if (kind === 'box') {
    buildBox(parts, push, options, { W, H, D, t, edge, material })
    return finish(kind, options, parts)
  }
  const resolvedHinge = {
    ...hingeById(options.hingeSystem),
    cupDiameter: options.hingeCupDiameter || hingeById(options.hingeSystem).cupDiameter,
    cupDepth: options.hingeCupDepth || hingeById(options.hingeSystem).cupDepth,
  }
  const hasHingedDoors = options.doorCount > 0 && options.doorStyle !== 'sliding' && !(options.drawerCount > 0 && !options.mixedFronts)
  const hingePlateHoles = hasHingedDoors ? sideHingePlateFeatures(D, bodyH, 0, resolvedHinge) : []

  // Carcass cabinet family.
  push({ nameKey: 'ui.part_side_left', role: 'sideLeft', width: D, height: bodyH, thickness: t, material, quantity: 1, features: sideFeatures(D, bodyH, 'left', options.connectorSystem, options.drawerCount > 0, options.shelfSupport, nested, options.backMount, hingePlateHoles), edgeBanding: panelEdge(edge, 0.6), assembly: { position: [0, lift, 0], size: [t, bodyH, D] } })
  push({ nameKey: 'ui.part_side_right', role: 'sideRight', width: D, height: bodyH, thickness: t, material, quantity: 1, features: sideFeatures(D, bodyH, 'right', options.connectorSystem, options.drawerCount > 0, options.shelfSupport, nested, options.backMount, hingePlateHoles), edgeBanding: panelEdge(edge, 0.6), assembly: { position: [W - t, lift, 0], size: [t, bodyH, D] } })

  const railWidth = clamp(Math.round(options.railWidth), 40, Math.max(40, Math.floor(D * 0.6)))
  const railUpright = options.railState === 'upright'
  // Two narrow rails close a base unit: the front one under the worktop, at the
  // front edge the doors close against, and the rear one where the back panel
  // is fixed. Both are flush with the side panels, so the worktop lands on the
  // sides and on the rails alike.
  const rails = options.carcassTop === 'rails' && !wall && !isWasher
  const railY = lift + bodyH - (railUpright ? railWidth : t)
  // What the inside of the carcass has to stay under: a rail standing on edge
  // hangs railWidth deep under the worktop, a flat one only its thickness.
  const innerTop = rails ? railY : lift + bodyH - t
  if (rails) {
    // A base unit is closed with two narrow rails instead of a full top: the
    // worktop screws down into them, and the back panel screws into the rear
    // rail. A rail lying flat is joined on its face, an upright rail on edge.
    const railLength = Math.max(80, W - t * 2)
    // A back panel running in a groove sits 14 mm in from the rear edge, so the
    // rear rail starts in front of it instead of passing through it.
    const rearRailZ = options.backMount === 'grooved' ? 14 + bt : 0
    const pilotCount = Math.max(2, Math.floor((railLength - 80) / 150) + 1)
    const pilotXs = Array.from({ length: pilotCount }, (_, index) => 40 + index * 150)
    // The worktop screws come down into the wide face of a flat rail, but into
    // the top edge of one standing on edge: the pilot is never drilled into the
    // side of the blank or left facing the room under the worktop.
    const worktopPilots = (): FurnitureFeature[] => railUpright
      ? pilotXs.map((x) => feature('dowel', x, t / 2, { setup: 'side-front', diameter: 4, depth: Math.min(t, 12) }))
      : [feature('dowel', 40, Math.max(20, railWidth / 2), { count: pilotCount, spacing: 150, diameter: 4, depth: Math.min(t, 12) })]
    // The back panel is screwed into the rear rail from behind: into the rear
    // edge of a flat rail, into the back face of an upright one.
    const backScrews = (): FurnitureFeature[] => {
      if (!(options.railBackScrews && bt > 0)) return []
      const count = Math.max(2, Math.floor((railLength - 100) / 200) + 1)
      const xs = Array.from({ length: count }, (_, index) => 50 + index * 200)
      return railUpright
        ? xs.map((x) => feature('dowel', x, Math.max(12, railWidth / 2), { diameter: 3, depth: Math.min(10, t) }))
        : xs.map((x) => feature('dowel', x, t / 2, { setup: 'side-back', diameter: 3, depth: Math.min(10, t) }))
    }
    const railFeatures = (rear: boolean): FurnitureFeature[] => [
      ...worktopPilots(),
      ...connectorFeature(options.connectorSystem, 120, 0, 'side-front', 'mating', nested),
      ...connectorFeature(options.connectorSystem, railLength - 120, 0, 'side-front', 'mating', nested),
      ...(rear ? backScrews() : []),
    ]
    const railName = (rear: boolean) => railUpright
      ? (rear ? 'ui.part_rail_back_upright' : 'ui.part_rail_front_upright')
      : (rear ? 'ui.part_rail_back' : 'ui.part_rail_front')
    const railSize: [number, number, number] = railUpright ? [railLength, railWidth, t] : [railLength, t, railWidth]
    // The front rail closes the front edge (Z = D), the rear rail the back edge.
    push({ nameKey: railName(false), role: 'topRail', width: railLength, height: railWidth, thickness: t, material, quantity: 1, features: railFeatures(false), edgeBanding: panelEdge(edge, 0.6), assembly: { position: [t, railY, railUpright ? D - t : D - railWidth], size: railSize } })
    push({ nameKey: railName(true), role: 'topRailBack', width: railLength, height: railWidth, thickness: t, material, quantity: 1, features: railFeatures(true), edgeBanding: panelEdge(edge, 0.6), assembly: { position: [t, railY, rearRailZ], size: railSize } })
  } else {
    push({ nameKey: 'ui.part_top', role: 'top', width: W - t * 2, height: D, thickness: t, material, quantity: 1, features: [...panelTopFeatures(W - t * 2, options.connectorSystem, nested, options.backMount), ...slidingTrackFeatures(W - t * 2, D, options)], edgeBanding: panelEdge(edge, 0.6), assembly: { position: [t, lift + bodyH - t, 0], size: [W - t * 2, t, D] } })
  }

  if (!isWasher) {
    push({ nameKey: 'ui.part_bottom', role: 'bottom', width: W - t * 2, height: D, thickness: t, material, quantity: 1, features: [...panelTopFeatures(W - t * 2, options.connectorSystem, nested, options.backMount), ...slidingTrackFeatures(W - t * 2, D, options)], edgeBanding: panelEdge(edge, 0.6), assembly: { position: [t, lift, 0], size: [W - t * 2, t, D] } })
  }

  if (bt > 0) {
    if (options.backMount === 'grooved') {
      const backW = Math.max(40, W - t * 2 + 12)
      const backH = Math.max(40, bodyH - t * 2 + 12)
      push({ nameKey: 'ui.part_back', role: 'back', width: backW, height: backH, thickness: bt, material: 'hdf', quantity: 1, features: [], edgeBanding: {}, assembly: { position: [t - 6, lift + t - 6, 14], size: [backW, backH, bt] } })
    } else {
      const backW = Math.max(40, W - 4)
      const backH = Math.max(40, bodyH - 4)
      push({ nameKey: 'ui.part_back', role: 'back', width: backW, height: backH, thickness: bt, material: 'hdf', quantity: 1, features: [], edgeBanding: {}, assembly: { position: [2, lift + 2, -bt], size: [backW, backH, bt] } })
    }
  }

  // Front layout: the same door split drives the fronts, the internal
  // partitions and the shelf bays, so a door can never hang in open air.
  const gap = 3
  const doorCount = Math.max(0, options.doorCount)
  const drawerCount = Math.max(0, options.drawerCount)
  // In a mixed front the drawer stack takes the top of the unit and the doors
  // cover the rest; otherwise each stack owns the whole front.
  const drawerBand = drawerCount > 0 && doorCount > 0 && options.mixedFronts
    ? Math.min(bodyH * 0.45, 160 * drawerCount)
    : 0
  const showDoors = doorCount > 0 && !(drawerCount > 0 && !options.mixedFronts)
  const blind = options.corner ? Math.min(Math.max(0, W - 500), W * 0.45) : 0
  const frontLeft = blind + gap
  const frontRight = W - gap
  const frontSpan = Math.max(120, frontRight - frontLeft)
  const innerW = Math.max(100, W - t * 2)
  const shelfDepth = interiorBoardDepth(D, options)
  const splitTopH = options.topCabinetHeight > 0 ? Math.max(120, options.topCabinetHeight) : 0
  const mainClearTop = splitTopH > 0 ? innerTop - splitTopH : innerTop

  // Vertical partitions. Doors hinge on the panels between them: in a 4-door
  // cabinet the two middle doors meet at the centre, so that joint needs a
  // divider; a 2-door cabinet hinges both doors on the outer sides and needs
  // none. Every second gap between the alternating door sides is therefore a
  // divider line. A bay unit or a sliding wardrobe keeps its equal bays.
  const dividerCentres: number[] = []
  if (options.columns > 1) {
    const columns = clamp(Math.round(options.columns), 1, 6)
    const bayWidth = (innerW - (columns - 1) * t) / columns
    for (let index = 0; index < columns - 1; index += 1) {
      dividerCentres.push(t + bayWidth + index * (bayWidth + t) + t / 2)
    }
  } else if (options.doorStyle === 'sliding') {
    const bays = Math.max(2, Math.min(3, Math.round(W / 900)))
    const bayWidth = (innerW - (bays - 1) * t) / bays
    for (let index = 0; index < bays - 1; index += 1) {
      dividerCentres.push(t + bayWidth + index * (bayWidth + t) + t / 2)
    }
  } else if (showDoors && doorCount > 1 && options.niche === 'none' && splitTopH === 0) {
    const doorWidth = (frontSpan - gap * (doorCount - 1)) / doorCount
    for (let index = 1; index < doorCount - 1; index += 2) {
      dividerCentres.push(frontLeft + (index + 1) * doorWidth + (index + 0.5) * gap)
    }
  }
  // A carcass 900 mm and wider needs a middle side (vidējais sāns), whatever
  // the door split says: a shelf that wide sags under the plates, the books or
  // the coats left on it, and so does the board above a full-width drawer
  // stack. The rule sits here, so a catalogue model and a piece the shop types
  // itself are built the same way. An explicit divider layout always wins.
  // A pure drawer stack keeps one front per drawer: the shop orders a chest by
  // its drawer count, so "4 atvilktnes" must show four fronts, each with its own
  // centred pull. A wide run is split with the columns setting or a divider
  // layout, never silently into twice as many narrow drawers.
  const carriesLoad = options.shelfCount > 0 || options.hangingRail
  if (!dividerCentres.length && options.dividerLayout === undefined && carriesLoad
    && W >= 900 && !options.corner && options.niche === 'none' && splitTopH === 0) {
    dividerCentres.push(W / 2)
  }
  // An explicit divider layout replaces the door/column-derived partitions: the
  // shop measures each middle side (vidējais sāns) from the outer left side.
  const dividerXs = options.dividerLayout
    ? [...new Set(options.dividerLayout
      .map((entry) => Number(entry.x))
      .filter((x) => Number.isFinite(x))
      .map((x) => Math.min(W - t - 20, Math.max(t + 20, x))))].sort((first, second) => first - second)
    : [...new Set(dividerCentres.map((centre) => (
      Math.min(W - t - 40, Math.max(t + 40, centre - t / 2))
    )))].sort((first, second) => first - second)
  // The usable width between the inner faces, cut at every divider.
  const baySegments: Array<[number, number]> = []
  let segmentStart = t
  for (const x of dividerXs) {
    if (x - segmentStart > 80) baySegments.push([segmentStart, x])
    segmentStart = x + t
  }
  if (W - t - segmentStart > 80) baySegments.push([segmentStart, W - t])
  if (!baySegments.length) baySegments.push([t, W - t])
  // A drawer stack wider than one bay is split into a column of drawers per
  // bay: a single drawer 1400 mm wide sags in its runners and in its bottom.
  const drawerColumns = drawerCount > 0 && !options.mixedFronts && baySegments.length > 1
    ? baySegments.length
    : 1

  // The partitions are kept as references, so the rail holder pilots land on
  // the exact panels the tube is fixed to and the divider code below neither
  // has to search the whole bill again nor confuse the upper-row dividers.
  const mainDividerParts: ProjectPart[] = []
  if (dividerXs.length) {
    const divH = splitTopH > 0
      ? Math.max(100, mainClearTop - (lift + t))
      : Math.max(100, innerTop - drawerBand - lift - t)
    // Two doors meet on this divider; each gets its own plate holes on its face.
    const divisorPlates = hasHingedDoors && options.columns <= 1 && options.doorStyle !== 'sliding'
      ? sideHingePlateFeatures(D, bodyH, 0, resolvedHinge)
      : []
    for (const x of dividerXs) {
      push({
        nameKey: 'ui.part_divider', role: 'divider', width: shelfDepth, height: divH, thickness: t, material, quantity: 1,
        features: [
          feature('dowel', 60, 40, { count: 2, spacing: Math.max(80, shelfDepth - 100) }),
          ...divisorPlates,
          ...divisorPlates,
          // Two columns of drawers pull on both faces of the middle side, so
          // each face gets its own row of runner screws.
          ...(drawerColumns > 1 ? (['left', 'right'] as const).map((face) => feature('drawerSlide', 60, 140, {
            setup: face === 'left' ? 'side-left' : 'side-right',
            count: Math.max(2, Math.floor((divH - 200) / 96)),
            spacing: 96,
          })) : []),
        ],
        edgeBanding: panelEdge(edge, 0.6),
        assembly: { position: [x, lift + t, 10], size: [t, divH, shelfDepth] },
      })
      const dividerPart = parts[parts.length - 1]
      if (dividerPart) mainDividerParts.push(dividerPart)
    }
  }

  // Horizontal partition separating a top cabinet compartment from the main body.
  if (splitTopH > 0) {
    push({
      nameKey: 'ui.part_shelf', role: 'shelf', width: innerW, height: shelfDepth, thickness: t, material, quantity: 1,
      features: [feature('dowel', 40, 40, { count: 2, spacing: Math.max(80, shelfDepth - 100) })],
      edgeBanding: panelEdge(edge, 0.6),
      assembly: { position: [t, mainClearTop, 10], size: [innerW, t, shelfDepth] },
    })
  }

  const gaps = nicheGaps(options.niche, lift, bodyH)
  // Appliance housings require fixed support shelves at the niche boundaries.
  const nicheShelfYs: number[] = []
  if (options.niche === 'oven') nicheShelfYs.push(lift + 720 - t, lift + 720 + 600)
  else if (options.niche === 'ovenMicrowave') nicheShelfYs.push(lift + 620 - t, lift + 620 + 600, lift + 1300 + 450)
  else if (options.niche === 'fridge') nicheShelfYs.push(lift + 1800)
  else if (isWasher) nicheShelfYs.push(870)

  for (const ny of nicheShelfYs) {
    if (ny > lift + t + 30 && ny < lift + bodyH - t - 30) {
      push({
        nameKey: 'ui.part_shelf', role: 'shelf', width: innerW, height: shelfDepth, thickness: t, material, quantity: 1,
        features: [feature('dowel', 40, 40, { count: 2, spacing: Math.max(80, shelfDepth - 100) })],
        edgeBanding: panelEdge(edge, 0.6),
        assembly: { position: [t, ny, 10], size: [innerW, t, shelfDepth] },
      })
    }
  }

  // A drawer stack fills the inside of the carcass: a shelf behind the drawer
  // boxes would collide with them, so only a mixed front keeps shelves.
  const drawerOwnsInterior = drawerCount > 0 && !options.mixedFronts
  const shelfCeiling = drawerBand > 0 ? Math.max(lift + t, innerTop - drawerBand) : mainClearTop

  // Omit middle shelves when a sink or basin occupies the interior.
  const skipShelves = options.sinkCutout > 0 || options.basinCutout > 0 || drawerOwnsInterior
  if (!skipShelves) {
    const shelfBottom = isWasher ? 870 + t : lift + t
    // A shelf under the hanging rail leaves no room for a long coat, so the
    // automatic shelves start above the rod.
    const hangingTop = options.hangingRail ? railAxis(options, innerTop).y + 60 : 0
    const shelfFeatures = (): FurnitureFeature[] => options.shelfSupport === 'fixed'
      ? [feature('dowel', 40, 40, { count: 2, spacing: Math.max(80, shelfDepth - 100) })]
      : []
    const pushShelf = (start: number, width: number, y: number) => {
      push({
        nameKey: 'ui.part_shelf', role: 'shelf', width, height: shelfDepth, thickness: t, material, quantity: 1,
        features: shelfFeatures(),
        edgeBanding: panelEdge(edge, 0.6),
        assembly: { position: [start, y, 10], size: [width, t, shelfDepth] },
      })
    }

    if (options.shelfLayout) {
      // One shelf per requested entry, at the exact underside height and width.
      // Entries arrive sorted by height, are clamped inside the carcass and are
      // cut at every divider just like the automatic bays.
      const placedYs: number[] = []
      const entries = options.shelfLayout
        .map((entry) => ({ y: Number(entry.y), x: Number(entry.x), width: Number(entry.width) }))
        .filter((entry) => Number.isFinite(entry.y) && Number.isFinite(entry.x) && Number.isFinite(entry.width))
        .sort((first, second) => first.y - second.y)
      for (const entry of entries) {
        const y = clamp(entry.y, lift + t, shelfCeiling - t)
        // Two shelves cannot share the same slot: the second would pass through
        // the first. A thicker duplicate is dropped, not stacked.
        if (placedYs.some((placed) => Math.abs(placed - y) < t)) continue
        if (isInsideGap(y, t, gaps)) continue
        if (nicheShelfYs.some((boundary) => Math.abs(boundary - y) < t + 8)) continue
        const startX = clamp(entry.x, t, W - t)
        const maxWidth = Math.max(0, W - t - startX)
        if (maxWidth < 60) continue
        const requested = entry.width > 0 ? clamp(entry.width, 60, maxWidth) : maxWidth
        const width = Math.min(maxWidth, requested)
        if (width < 60) continue
        const endX = startX + width
        // Cut the requested span at every divider, keeping only real bays.
        const spans: Array<[number, number]> = []
        let spanStart = startX
        for (const dividerX of dividerXs) {
          if (dividerX + t <= spanStart) continue
          if (dividerX >= endX) break
          if (dividerX - spanStart >= 60) spans.push([spanStart, dividerX])
          spanStart = Math.max(spanStart, dividerX + t)
        }
        if (endX - spanStart >= 60) spans.push([spanStart, endX])
        if (!spans.length) continue
        for (const [partStart, partEnd] of spans) pushShelf(partStart, Math.max(60, partEnd - partStart), y)
        placedYs.push(y)
      }
    } else {
      const autoBase = Math.max(shelfBottom, hangingTop)
      const autoSpan = shelfCeiling - autoBase
      for (let index = 0; index < Math.max(0, options.shelfCount) && autoSpan >= 220; index += 1) {
        const y = autoBase + (autoSpan * (index + 1)) / (options.shelfCount + 1)
        if (isInsideGap(y, t, gaps)) continue
        // An appliance opening already has a fixed shelf at its boundary; a
        // second adjustable shelf on the same line would occupy the same slot.
        if (nicheShelfYs.some((boundary) => Math.abs(boundary - y) < t + 8)) continue
        for (const [start, end] of baySegments) {
          const shelfW = Math.max(60, end - start)
          pushShelf(start, shelfW, y)
        }
      }
    }
  }
  // A drawer stack normally replaces the doors; only a mixed front keeps both.
  if (showDoors) {
    // A base front stops short of the worktop for the L profile; a wall front
    // stops short of the carcass bottom instead, because the hand reaches up.
    const doorTop = lift + bodyH - drawerBand - gap - (wall ? 0 : reveal)
    const doorBottom = lift + gap + (wall ? reveal : 0)
    const mainTop = splitTopH > 0 ? doorTop - splitTopH - gap : doorTop
    // Integrated fridge fronts cover the appliance with stacked doors rather than an empty opening.
    const effectiveGaps = options.niche === 'fridge' ? [] : gaps
    const bands: Array<[number, number]> = options.niche === 'fridge'
      ? [[doorBottom, Math.min(mainTop, lift + 720)], ...(mainTop > lift + 760 ? [[lift + 720, Math.min(mainTop, lift + 1800)] as [number, number]] : []), ...(mainTop > lift + 1840 ? [[lift + 1800, mainTop] as [number, number]] : [])]
      : [
        ...doorBands(doorBottom, mainTop, effectiveGaps),
        ...(splitTopH > 0 ? doorBands(doorTop - splitTopH, doorTop, []) : []),
      ]

    if (blind > 60) {
      push({
        nameKey: 'ui.part_filler', role: 'filler', width: blind - gap, height: Math.max(60, mainTop - doorBottom - gap * 2),
        thickness: dt, material: doorMaterial, quantity: 1, features: [],
        edgeBanding: { front: edge, back: edge, left: edge, right: edge },
        assembly: { position: [gap, doorBottom + gap, D + 1], size: [blind - gap, Math.max(60, mainTop - doorBottom - gap * 2), dt] },
      })
    }

    if (options.doorStyle === 'sliding') {
      pushSlidingLeaves(push, options, {
        edge, doorMaterial,
        nameLeft: 'ui.part_door_left', nameMiddle: 'ui.part_door_middle', nameRight: 'ui.part_door_right',
        roleLeft: 'doorLeft', roleRight: 'doorRight',
        openingLeft: t, openingRight: W - t,
        openingBottom: lift + t, openingTop: innerTop,
        depth: D, requested: doorCount, lower: !wall,
      })
    } else {
    for (const [bandStart, bandEnd] of bands) {
      const bandH = bandEnd - bandStart
      if (bandH < 60) continue
      const doorH = bandH - gap * 2
      // Tall 600 mm appliance housings use 1 wide door per band, never 2 skinny 295 mm flaps.
      const bandDoors = options.niche !== 'none' && W <= 700 ? 1 : doorCount
      const doorW = (frontSpan - gap * (bandDoors - 1)) / bandDoors
      for (let index = 0; index < bandDoors; index += 1) {
        const side = index % 2 === 0 ? 'left' : 'right'
        push({
          nameKey: side === 'right' ? 'ui.part_door_right' : 'ui.part_door_left',
          role: side === 'right' ? 'doorRight' : 'doorLeft',
          width: doorW, height: doorH, thickness: dt, material: doorMaterial, quantity: 1,
          features: doorFeatures(doorW, doorH, side, edge, options, !wall, 'hinged', { partBottom: bandStart + gap, unitBottom: 0 }),
          edgeBanding: { front: edge, back: edge, left: Math.max(edge, 1.5), right: Math.max(edge, 1.5) },
          assembly: { position: [frontLeft + index * (doorW + gap), bandStart + gap, D + 1], size: [doorW, doorH, dt] },
        })
      }
    }
    }
  }

  if (drawerCount > 0) {
    const areaBottom = drawerBand > 0 ? lift + bodyH - drawerBand + gap : lift + gap
    const areaTop = lift + bodyH - gap - reveal
    const frontH = Math.max(60, (areaTop - areaBottom) / drawerCount - gap)
    const columnW = (W - gap * 2 - gap * (drawerColumns - 1)) / drawerColumns
    for (let column = 0; column < drawerColumns; column += 1) {
      const frontX = gap + column * (columnW + gap)
      for (let index = 0; index < drawerCount; index += 1) {
        addDrawer(parts, push, options, {
          frontX, frontW: columnW, frontY: areaBottom + index * (frontH + gap), frontH,
          carcassDepth: D, thickness: t, doorThickness: dt, edge, material, doorMaterial,
        })
      }
    }
  }

  if (plinth > 0) {
    const plinthZ = Math.max(0, D - t - options.plinthSetback)
    push({
      nameKey: 'ui.part_plinth', role: 'plinth', width: W, height: plinth, thickness: t, material, quantity: 1,
      features: [], edgeBanding: { front: edge, back: 0.6 },
      assembly: { position: [0, 0, plinthZ], size: [W, plinth, t] },
    })
    // Plinth side returns run back along Z under the carcass sides, never jutting past W.
    const returnLen = Math.min(plinthZ, Math.max(60, D - options.plinthSetback - t - 40))
    if (returnLen >= 40) {
      for (const side of ['left', 'right'] as const) {
        push({
          nameKey: 'ui.part_plinth', role: 'filler', width: returnLen, height: plinth, thickness: t, material, quantity: 1,
          features: [], edgeBanding: { front: edge, back: Math.min(0.6, edge) },
          assembly: { position: [side === 'left' ? 0 : W - t, 0, Math.max(0, plinthZ - returnLen)], size: [t, plinth, returnLen] },
        })
      }
    }
  }

  // A unit without a plinth stands on bought adjustable legs, not on cut
  // wooden posts: the leg is a plastic fitting (Ø30 Häfele) that the hardware
  // bill orders and the 3D look draws under the carcass. Adding a second set
  // of 36 mm board legs here put loose golden posts on every chest, bedside
  // table and kitchen unit on legs, and the cut list asked the shop to make
  // parts that are never used. Tables and benches have their own board legs
  // and are built by their own builders above.

  // Kitchen wall cabinets: shallower, no plinth and no worktop, mounted above
  // the base run with a gap for the splashback.
  if (kind === 'kitchen' && options.upperHeight > 0 && options.upperDepth > 0) {
    buildWallRun(parts, push, options, { W, t, bt, edge, material, doorMaterial, nested })
  }

  // A worktop is a separate board on top, overhanging the fronts by 20 mm.
  if (options.worktop) {
    const wt = Math.max(12, options.worktopThickness || 38)
    const overhang = 20
    const worktopFeatures: FurnitureFeature[] = []
    const opening = options.sinkCutout > 0 ? options.sinkCutout : options.basinCutout > 0 ? options.basinCutout : options.cooktopCutout
    if (opening > 0) {
      const cutW = Math.min(Math.max(150, opening), Math.max(150, W - 80))
      const cutD = Math.min(Math.max(150, Math.min(opening, 480)), Math.max(150, D - 80))
      worktopFeatures.push(feature('pocket', Math.max(40, (W - cutW) / 2), Math.max(40, (D + overhang - cutD) / 2), {
        length: cutW, width: cutD, depth: wt, angle: 0,
      }))
    }
    push({
      nameKey: 'ui.part_worktop', role: 'worktop', width: W, height: D + overhang, thickness: wt, material: worktopMaterial, quantity: 1,
      features: worktopFeatures, edgeBanding: { front: 2, back: 1, left: 2, right: 2 },
      assembly: { position: [0, H, 0], size: [W, wt, D + overhang] },
    })
  }

  if (kind === 'builtIn') {
    // A built-in runs wall to wall: narrow 40 mm scribe fillers sit at the far left/right edges.
    const scribeW = 40
    push({ nameKey: 'ui.part_filler', role: 'filler', width: scribeW, height: H, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge }, assembly: { position: [-scribeW, 0, D - t], size: [scribeW, H, t] } })
    push({ nameKey: 'ui.part_filler', role: 'filler', width: scribeW, height: H, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge }, assembly: { position: [W, 0, D - t], size: [scribeW, H, t] } })
  }

  // The GTV F466 holders are screwed to the panels the tube is fixed to, so
  // their pilot holes are machined straight into those panels in the same run
  // as every other hole: the shop only has to screw the flange on.
  addRailHolderPilotHoles(parts, mainDividerParts, options, innerTop)

  return finish(kind, options, parts)
}

type PushPart = (part: Omit<ProjectPart, 'id' | 'code'>, codePrefix?: string) => void

interface CarcassSize { W: number; H: number; D: number; t: number; edge: number; material: string }

/** One drawer at a given front position: front, two sides, bottom and back. */
function addDrawer(
  _parts: ProjectPart[], push: PushPart, options: ProjectOptions,
  geometry: { frontX: number; frontW: number; frontY: number; frontH: number; carcassDepth: number;
    thickness: number; doorThickness: number; edge: number; material: string; doorMaterial?: string; boxDepth?: number; boxZ?: number; frontZ?: number },
) {
  const { frontX, frontW, frontY, frontH, carcassDepth, doorThickness: dt, edge, material } = geometry
  const frontMaterial = geometry.doorMaterial ?? options.doorMaterial ?? 'mdf'
  // The box has to start behind the front, whatever kind of carcass holds it.
  const frontZ = geometry.frontZ ?? carcassDepth + 1
  const frontFeatures = [
    ...handleFeatures(frontW, frontH, 'left', options, true, { partBottom: frontY, unitBottom: 0 }, true),
    ...drawerFrontFeatures(drawerById(options.drawerSystem), frontW, frontH),
  ]
  push({
    nameKey: 'ui.part_drawer_front', role: 'drawerFront', width: frontW, height: frontH, thickness: dt, material: frontMaterial, quantity: 1,
    features: frontFeatures,
    edgeBanding: { front: edge, back: edge, left: Math.max(edge, 1.5), right: Math.max(edge, 1.5) },
    assembly: { position: [frontX, frontY, frontZ], size: [frontW, frontH, dt] },
  })
  // The box hangs behind the front, clear of the carcass sides.
  const clearance = 21
  const boxW = Math.max(90, frontW - clearance * 2)
  const boxH = Math.max(60, frontH - 36)
  const boxD = Math.max(150, Math.min(geometry.boxDepth ?? carcassDepth - 70, carcassDepth - 40))
  const boxX = frontX + clearance
  const boxY = frontY + 18
  // Sit the box just behind the front, as a runner would: the old fixed 26 mm
  // left the box floating in the middle of a deep cabinet.
  const boxZ = geometry.boxZ ?? Math.max(20, frontZ - boxD - 20)
  const boxFeatures = drawerSideFeatures(drawerById(options.drawerSystem), boxD, boxH)
  for (const side of ['left', 'right'] as const) {
    push({
      nameKey: 'ui.part_drawer_side', role: 'drawerSide', width: boxD, height: boxH, thickness: 16, material, quantity: 1,
      features: boxFeatures,
      edgeBanding: { front: Math.min(1, edge) },
      assembly: { position: [side === 'left' ? boxX : boxX + boxW - 16, boxY, boxZ], size: [16, boxH, boxD] },
    })
  }
  push({
    nameKey: 'ui.part_drawer_bottom', role: 'drawerBottom', width: boxW - 32, height: boxD - 12, thickness: 6, material: 'hdf', quantity: 1,
    features: [], edgeBanding: {},
    assembly: { position: [boxX + 16, boxY + 7, boxZ + 6], size: [boxW - 32, 6, boxD - 12] },
  })
  push({
    nameKey: 'ui.part_drawer_back', role: 'drawerBack', width: boxW - 32, height: boxH - 8, thickness: 16, material, quantity: 1,
    features: [feature('dowel', 30, 20, { count: 2, spacing: Math.max(60, boxW - 90) })],
    edgeBanding: { front: Math.min(1, edge) },
    assembly: { position: [boxX + 16, boxY, boxZ + boxD - 16], size: [boxW - 32, boxH - 8, 16] },
  })
}

/** The wall run above a kitchen: carcass, shelves, doors, no worktop. */
function buildWallRun(
  _parts: ProjectPart[], push: PushPart, options: ProjectOptions,
  dims: { W: number; t: number; bt: number; edge: number; material: string; doorMaterial: string; nested: Record<'genifix' | 'cabineo', NestedConnectorSpec> },
) {
  const { W, t, bt, edge, material, doorMaterial, nested } = dims
  const uH = options.upperHeight
  const uD = options.upperDepth
  const upperY = options.height + Math.max(0, options.worktopThickness || 38) + options.upperGap
  const hinge = { ...hingeById(options.hingeSystem), cupDiameter: options.hingeCupDiameter || hingeById(options.hingeSystem).cupDiameter, cupDepth: options.hingeCupDepth || hingeById(options.hingeSystem).cupDepth }
  const upperPlates = options.upperDoorCount > 0 && liftById(options.liftSystem).arms === 0 ? sideHingePlateFeatures(uD, uH, 0, hinge) : []
  const upperSide = (): FurnitureFeature[] => {
    const pinCount = Math.max(3, Math.floor((uH - 140) / 32))
    const pinFront = Math.max(37, uD - 37)
    return [
      ...(options.shelfSupport === 'pins' ? [
        feature('shelfPin', 37, 100, { count: pinCount, spacing: 32 }),
        ...(pinFront > 60 ? [feature('shelfPin', pinFront, 100, { count: pinCount, spacing: 32 })] : []),
      ] : []),
      ...upperPlates,
      ...connectorFeature(options.connectorSystem, 90, 0, 'side-front', 'housing', nested),
      ...connectorFeature(options.connectorSystem, uD - 90, 0, 'side-front', 'housing', nested),
      ...(options.backMount === 'grooved' ? [feature('groove', 0, 14, { length: uH, width: 6, depth: 8, angle: 90 })] : []),
      ...liftSideFeatures(liftById(options.liftSystem), uD, uH),
    ]
  }
  push({ nameKey: 'ui.part_upper_side_left', role: 'upperSideLeft', width: uD, height: uH, thickness: t, material, quantity: 1, features: upperSide(), edgeBanding: { front: edge, back: 0.6, left: 0.6, right: 0.6 }, assembly: { position: [0, upperY, 0], size: [t, uH, uD] } }, 'VG')
  push({ nameKey: 'ui.part_upper_side_right', role: 'upperSideRight', width: uD, height: uH, thickness: t, material, quantity: 1, features: upperSide(), edgeBanding: { front: edge, back: 0.6, left: 0.6, right: 0.6 }, assembly: { position: [W - t, upperY, 0], size: [t, uH, uD] } }, 'VG')
  const upperTop = (): FurnitureFeature[] => [
    feature('dowel', 70, 40, { count: 2, spacing: Math.max(80, W - 140) }),
    ...connectorFeature(options.connectorSystem, 110, 0, 'side-front', 'mating', nested),
    ...connectorFeature(options.connectorSystem, W - 110, 0, 'side-front', 'mating', nested),
    ...(options.backMount === 'grooved' ? [feature('groove', 0, 14, { length: W - t * 2, width: 6, depth: 8, angle: 0 })] : []),
    ...slidingTrackFeatures(W - t * 2, uD, options),
  ]
  push({ nameKey: 'ui.part_upper_top', role: 'upperTop', width: W - t * 2, height: uD, thickness: t, material, quantity: 1, features: upperTop(), edgeBanding: { front: edge, back: 0.6, left: 0.6, right: 0.6 }, assembly: { position: [t, upperY + uH - t, 0], size: [W - t * 2, t, uD] } }, 'VG')
  // A hinged wall door needs a 10 mm recess behind its lips so the fingers can
  // reach in. Sliding leaves run in grooves that must span the whole opening,
  // so such a unit gets the full-width bottom panel instead.
  const upperSliding = options.doorStyle === 'sliding' && options.upperDoorCount > 0
  const upperInnerW = upperSliding ? W - t * 2 : W - t * 2 - 20
  push({ nameKey: 'ui.part_upper_bottom', role: 'upperBottom', width: upperInnerW, height: uD, thickness: t, material, quantity: 1, features: [
    ...panelTopFeatures(upperInnerW, options.connectorSystem, nested, options.backMount),
    ...(upperSliding ? slidingTrackFeatures(upperInnerW, uD, options) : []),
  ], edgeBanding: { front: edge, back: 0.6, left: 0.6, right: 0.6 }, assembly: { position: [upperSliding ? t : t + 10, upperY, 0], size: [upperInnerW, t, uD] } }, 'VG')
  if (bt > 0) {
    push({ nameKey: 'ui.part_upper_back', role: 'upperBack', width: Math.max(40, W - 4), height: Math.max(40, uH - 4), thickness: bt, material: 'hdf', quantity: 1, features: [], edgeBanding: {}, assembly: { position: [2, upperY + 2, -bt], size: [Math.max(40, W - 4), Math.max(40, uH - 4), bt] } }, 'VG')
  }
  const uDoors = Math.max(0, options.upperDoorCount)
  const uGap = 3
  const uDoorW = uDoors > 0 ? (W - uGap * (uDoors + 1)) / uDoors : W
  // Four wall doors meet in the middle; that joint gets a divider, exactly as
  // in the base cabinet. Two doors hinge on the outer sides and need none.
  const upperDividerXs: number[] = []
  if (uDoors > 2) {
    for (let index = 1; index < uDoors - 1; index += 2) {
      const centre = uGap + (index + 1) * uDoorW + (index + 0.5) * uGap
      upperDividerXs.push(Math.min(W - t - 40, Math.max(t + 40, centre - t / 2)))
    }
  }
  const upperSegments: Array<[number, number]> = []
  let upperStart = t
  for (const x of upperDividerXs) {
    if (x - upperStart > 60) upperSegments.push([upperStart, x])
    upperStart = x + t
  }
  if (W - t - upperStart > 60) upperSegments.push([upperStart, W - t])
  if (!upperSegments.length) upperSegments.push([t, W - t])

  // A wall cupboard with sliding leaves keeps its interior behind the leaves.
  const upperBoardDepth = interiorBoardDepth(uD, options)
  if (upperDividerXs.length) {
    const plates = upperPlates
    for (const x of upperDividerXs) {
      push({
        nameKey: 'ui.part_divider', role: 'divider', width: upperBoardDepth, height: Math.max(100, uH - t * 2), thickness: t, material, quantity: 1,
        features: [
          feature('dowel', 40, 40, { count: 2, spacing: Math.max(60, upperBoardDepth - 30) }),
          ...plates,
          ...plates,
        ],
        edgeBanding: { front: edge, back: 0.6, left: 0.6, right: 0.6 },
        assembly: { position: [x, upperY + t, 10], size: [t, Math.max(100, uH - t * 2), upperBoardDepth] },
      }, 'VG')
    }
  }

  for (let index = 0; index < Math.max(0, options.upperShelfCount); index += 1) {
    const y = upperY + t + ((uH - t * 2) * (index + 1)) / (options.upperShelfCount + 1)
    for (const [start, end] of upperSegments) {
      const width = Math.max(60, end - start)
      push({ nameKey: 'ui.part_upper_shelf', role: 'upperShelf', width, height: upperBoardDepth, thickness: t, material, quantity: 1, features: [
        ...(options.shelfSupport === 'fixed' ? [feature('dowel', 40, 40, { count: 2, spacing: Math.max(60, upperBoardDepth - 30) })] : []),
      ], edgeBanding: { front: edge, back: 0.6, left: 0.6, right: 0.6 }, assembly: { position: [start, y, 10], size: [width, t, upperBoardDepth] } }, 'VG')
    }
  }
  if (uDoors > 0) {
    if (options.doorStyle === 'sliding') {
      // A wall cupboard takes the same leaves: inside the carcass, in the two
      // grooved tracks of its top and bottom panels, with vertical recessed
      // pulls the hand reaches at chest height.
      pushSlidingLeaves(push, options, {
        edge, doorMaterial,
        nameLeft: 'ui.part_upper_door_left', nameMiddle: 'ui.part_upper_door_middle', nameRight: 'ui.part_upper_door_right',
        roleLeft: 'upperDoorLeft', roleRight: 'upperDoorRight',
        openingLeft: t, openingRight: W - t,
        openingBottom: upperY + t, openingTop: upperY + uH - t,
        depth: uD, requested: uDoors, lower: false,
      })
    } else {
    const gap = uGap
    const doorW = uDoorW
    // A wall door with an L profile stops 18 mm above the carcass bottom so
    // the profile lip is the finger grip; without a profile it may overhang.
    const overhang = options.handleType === 'none' ? Math.max(0, Math.min(24, options.upperOverhang || 0)) : 0
    const upperReveal = options.handleType === 'profile' ? PROFILE_UPPER_REVEAL : 0
    const doorH = uH - 4 + overhang - upperReveal
    for (let index = 0; index < uDoors; index += 1) {
      const side = index % 2 === 0 ? 'left' : 'right'
      push({
        nameKey: side === 'right' ? 'ui.part_upper_door_right' : 'ui.part_upper_door_left',
        role: side === 'right' ? 'upperDoorRight' : 'upperDoorLeft',
        width: doorW, height: doorH, thickness: options.doorThickness, material: doorMaterial, quantity: 1,
        features: doorFeatures(doorW, doorH, side, edge, options, false, 'hinged', { partBottom: upperY + 2 - overhang + upperReveal, unitBottom: upperY }),
        edgeBanding: { front: edge, back: edge, left: Math.max(edge, 1.5), right: Math.max(edge, 1.5) },
        assembly: { position: [gap + index * (doorW + gap), upperY + 2 - overhang + upperReveal, uD + 1], size: [doorW, doorH, options.doorThickness] },
      }, 'VG')
    }
    }
  }
}

/** A shallow open shelf unit: desk hutch, dresser mirror frame, wall shelf. */
function buildHutch(
  _parts: ProjectPart[], push: PushPart,
  spec: { x: number; y: number; width: number; height: number; depth: number; t: number; edge: number; material: string; shelves: number },
) {
  const { x, y, width, height, depth, t, edge, material, shelves } = spec
  for (const side of ['left', 'right'] as const) {
    push({ nameKey: side === 'left' ? 'ui.part_upper_side_left' : 'ui.part_upper_side_right', role: side === 'left' ? 'upperSideLeft' : 'upperSideRight', width: depth, height, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge, back: 0.6 }, assembly: { position: [side === 'left' ? x : x + width - t, y, 0], size: [t, height, depth] } })
  }
  push({ nameKey: 'ui.part_upper_top', role: 'upperTop', width: width - t * 2, height: depth, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge, back: 0.6 }, assembly: { position: [x + t, y + height - t, 0], size: [width - t * 2, t, depth] } })
  push({ nameKey: 'ui.part_upper_bottom', role: 'upperBottom', width: width - t * 2, height: depth, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge, back: 0.6 }, assembly: { position: [x + t, y, 0], size: [width - t * 2, t, depth] } })
  push({ nameKey: 'ui.part_upper_back', role: 'upperBack', width, height, thickness: 6, material: 'hdf', quantity: 1, features: [], edgeBanding: {}, assembly: { position: [x, y, -6], size: [width, height, 6] } })
  for (let index = 0; index < shelves; index += 1) {
    const shelfY = y + t + ((height - t * 2) * (index + 1)) / (shelves + 1)
    push({ nameKey: 'ui.part_upper_shelf', role: 'upperShelf', width: width - t * 2, height: depth - 20, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge, back: 0.6 }, assembly: { position: [x + t, shelfY, 10], size: [width - t * 2, t, depth - 20] } })
  }
}

/** Tables, desks and coffee tables: a top, legs, aprons and an optional drawer. */
function buildTable(
  parts: ProjectPart[], push: PushPart, options: ProjectOptions, kind: FurnitureProjectKind,
  dims: CarcassSize,
) {
  const { W, H, D, t, edge, material } = dims
  const round = options.topShape === 'round' && !options.corner
  const topW = round ? Math.min(W, D) : W
  const topD = round ? Math.min(W, D) : D
  const leg = Math.min(70, Math.max(40, Math.round(Math.min(topW, topD) * 0.08)))
  const inset = Math.min(60, Math.max(30, Math.round(Math.min(topW, topD) * 0.08)))
  const topFeatures = (width: number, depth: number) => [
    feature('dowel', Math.min(120, width / 4), depth / 2, { setup: 'top', count: 2, spacing: Math.max(80, width - 240) }),
  ]
  const topEdges: PartEdgeBanding = { front: edge, back: Math.min(1, edge), left: edge, right: edge }

  if (options.corner) {
    // A true L-corner desk: main run spans full W along the back/front; return joins cleanly beneath.
    const mainD = Math.min(650, Math.max(450, Math.round(D * 0.52)))
    const returnW = Math.max(350, Math.min(600, Math.round(W * 0.45)))
    const returnD = Math.max(300, D - mainD)
    push({ nameKey: 'ui.part_worktop', role: 'worktop', width: W, height: mainD, thickness: t, material, quantity: 1, features: topFeatures(W, mainD), edgeBanding: topEdges, assembly: { position: [0, H - t, 0], size: [W, t, mainD] } })
    push({ nameKey: 'ui.part_worktop', role: 'worktop', width: returnW, height: returnD, thickness: t, material, quantity: 1, features: topFeatures(returnW, returnD), edgeBanding: topEdges, assembly: { position: [W - returnW, H - t, mainD], size: [returnW, t, returnD] } })
    const legs: Array<[number, number]> = [
      [inset, inset], [W - inset - leg, inset],
      [inset, mainD - inset - leg], [W - returnW + inset, mainD - inset - leg],
      [W - returnW + inset, D - inset - leg], [W - inset - leg, D - inset - leg],
    ]
    for (const [x, z] of legs) {
      push({ nameKey: 'ui.part_leg', role: 'leg', width: leg, height: leg, thickness: H - t, material, quantity: 1, features: [], edgeBanding: { front: Math.min(1, edge), back: Math.min(1, edge) }, assembly: { position: [x, 0, z], size: [leg, H - t, leg] } })
    }
    const apronW = Math.max(120, W - inset * 2)
    push({ nameKey: 'ui.part_apron_front', role: 'apron', width: apronW, height: 90, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge }, assembly: { position: [inset, H - t - 90, inset], size: [apronW, 90, t] } })
    if (options.modesty) {
      const modW = Math.max(120, W - returnW - inset)
      push({ nameKey: 'ui.part_apron_back', role: 'apron', width: modW, height: Math.max(220, H - t - 160), thickness: t, material, quantity: 1, features: [], edgeBanding: { front: Math.min(1, edge) }, assembly: { position: [inset, 120, inset], size: [modW, Math.max(220, H - t - 160), t] } })
    }
    return
  }

  push({
    nameKey: 'ui.part_worktop', role: 'worktop', width: topW, height: topD, thickness: t, material, quantity: 1,
    shape: round ? 'round' : 'rect',
    features: topFeatures(topW, topD), edgeBanding: topEdges,
    assembly: { position: [0, H - t, 0], size: [topW, t, topD] },
  })

  // For round tops, place the 4 legs inside the inscribed square (radius * 0.54) so nothing sticks past the circle.
  const legBox = round ? Math.max(leg * 1.4, (topW / 2) * 0.56) : topW / 2 - inset
  const cx = topW / 2
  const cz = topD / 2
  const legOffsets: Array<[number, number]> = round
    ? [
      [cx - legBox, cz - legBox], [cx + legBox - leg, cz - legBox],
      [cx - legBox, cz + legBox - leg], [cx + legBox - leg, cz + legBox - leg],
    ]
    : [
      [inset, inset], [topW - inset - leg, inset],
      [inset, topD - inset - leg], [topW - inset - leg, topD - inset - leg],
    ]
  for (const [x, z] of legOffsets) {
    push({ nameKey: 'ui.part_leg', role: 'leg', width: leg, height: leg, thickness: H - t, material, quantity: 1, features: [], edgeBanding: { front: Math.min(1, edge), back: Math.min(1, edge) }, assembly: { position: [x, 0, z], size: [leg, H - t, leg] } })
  }

  const minX = legOffsets[0][0]
  const maxX = legOffsets[1][0] + leg
  const minZ = legOffsets[0][1]
  const maxZ = legOffsets[2][1] + leg
  const spanX = Math.max(80, maxX - minX - leg * 2)
  const spanZ = Math.max(80, maxZ - minZ - leg * 2)

  // The apron band holds the legs together. A drawer occupies the middle of
  // the front apron, so the apron is built as two rails either side of the
  // drawer opening instead of one board passing through the drawer front.
  const apronH = options.drawerCount > 0 ? Math.max(120, Math.min(170, Math.round((H - t) * 0.24))) : 80
  const apronZ = maxZ - t - 10
  const apronY = H - t - apronH
  const drawerW = options.drawerCount > 0 && !round ? Math.min(550, Math.max(200, spanX - 20)) : 0
  const drawerFrontX = topW / 2 - drawerW / 2
  const apronRuns: Array<[number, number]> = drawerW > 0
    ? [
      [minX + leg, Math.max(0, drawerFrontX - (minX + leg) - 2)],
      [drawerFrontX + drawerW + 2, Math.max(0, maxX - leg - (drawerFrontX + drawerW + 2))],
    ]
    : [[minX + leg, spanX]]
  for (const [x, width] of apronRuns) {
    if (width < 40) continue
    push({ nameKey: 'ui.part_apron_front', role: 'apron', width, height: apronH, thickness: t, material, quantity: 1, features: width > 120 ? [feature('dowel', 40, 40, { count: 2, spacing: Math.max(60, width - 80) })] : [], edgeBanding: { front: edge, back: Math.min(1, edge) }, assembly: { position: [x, apronY, apronZ], size: [width, apronH, t] } })
  }
  const modestyH = options.modesty ? Math.max(220, H - t - 160) : 80
  push({ nameKey: 'ui.part_apron_back', role: 'apron', width: spanX, height: modestyH, thickness: t, material, quantity: 1, features: [feature('dowel', 40, 30, { count: 2, spacing: Math.max(60, spanX - 80) })], edgeBanding: { front: Math.min(1, edge), back: Math.min(1, edge) }, assembly: { position: [minX + leg, options.modesty ? 120 : apronY, minZ + 10], size: [spanX, modestyH, t] } })
  for (const xPos of [minX + 10, maxX - t - 10]) {
    push({ nameKey: 'ui.part_apron_back', role: 'apron', width: spanZ, height: 80, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: Math.min(1, edge), back: Math.min(1, edge) }, assembly: { position: [xPos, apronY, minZ + leg], size: [t, 80, spanZ] } })
  }

  if (drawerW > 0) {
    const drawerH = apronH - 4
    // The drawer box must stop in front of the back apron; on a shallow desk
    // a full-depth box would run straight through it.
    const boxD = Math.max(150, Math.min(420, Math.round(apronZ - 4 - (minZ + 10 + t + 8))))
    addDrawer(parts, push, options, {
      frontX: drawerFrontX, frontW: drawerW, frontY: apronY + 2, frontH: drawerH,
      carcassDepth: topD - inset, boxDepth: boxD, boxZ: apronZ - 4 - boxD, thickness: t,
      doorThickness: Math.max(16, t - 2), edge, material, frontZ: apronZ,
    })
  }
  if (kind === 'coffee') {
    const shelfW = Math.max(120, maxX - minX - 20)
    const shelfD = Math.max(120, maxZ - minZ - 20)
    push({
      nameKey: 'ui.part_shelf', role: 'shelf', width: shelfW, height: shelfD, thickness: Math.min(t, 18), material, quantity: 1,
      shape: round ? 'round' : 'rect',
      features: [feature('dowel', 40, 40, { count: 2, spacing: Math.max(80, shelfD - 80) })],
      edgeBanding: { front: Math.min(1, edge), back: Math.min(1, edge), left: Math.min(1, edge), right: Math.min(1, edge) },
      assembly: { position: [minX + 10, 120, minZ + 10], size: [shelfW, Math.min(t, 18), shelfD] },
    })
  }
  if (options.hutch && kind === 'desk') {
    buildHutch(parts, push, { x: Math.max(0, (W - Math.min(W, 900)) / 2), y: H, width: Math.min(W, 900), height: Math.max(300, topW > 900 ? 420 : 360), depth: Math.min(280, topD), t, edge, material, shelves: 1 })
  }
}

/** A bed frame: head and foot board, rails, cleats, slats, centre beam, optional drawers/bunk/crib. */
function buildBed(
  _parts: ProjectPart[], push: PushPart, options: ProjectOptions,
  dims: CarcassSize,
) {
  const { W, H, D, t, edge, material } = dims
  const frameY = clamp(H * 0.25, 180, 320)
  const railH = options.crib ? 140 : 180
  // Footboard is always at least flush with the top of the side rails.
  const footH = Math.max(frameY + railH, Math.min(Math.max(360, H * 0.48), H))
  // Corner posts carry the frame: the boards sit between them so nothing hangs
  // in the air above the floor.
  const post = 60
  const panelW = Math.max(200, W - post * 2)
  const panelX = post
  push({ nameKey: 'ui.part_headboard', role: 'headboard', width: panelW, height: H, thickness: t, material, quantity: 1, features: [feature('dowel', 80, 80, { count: 2, spacing: Math.max(120, panelW - 160) })], edgeBanding: { front: edge, back: Math.min(0.6, edge), left: edge, right: edge }, assembly: { position: [panelX, 0, 0], size: [panelW, H, t] } })
  push({ nameKey: 'ui.part_footboard', role: 'footboard', width: panelW, height: footH, thickness: t, material, quantity: 1, features: [feature('dowel', 80, 80, { count: 2, spacing: Math.max(120, panelW - 160) })], edgeBanding: { front: edge, back: Math.min(0.6, edge), left: edge, right: edge }, assembly: { position: [panelX, 0, D - t], size: [panelW, footH, t] } })
  if (!options.bunk) {
    // Tall posts at the head, shorter ones at the foot, both square to the frame.
    for (const x of [0, W - post]) {
      for (const [z, height] of [[0, H], [D - post, footH]] as const) {
        push({ nameKey: 'ui.part_post', role: 'bedPost', width: post, height, thickness: post, material, quantity: 1, features: [], edgeBanding: { front: edge, back: edge, left: edge, right: edge }, assembly: { position: [x, 0, z], size: [post, height, post] } })
      }
    }
  }

  const railLen = Math.max(120, D - post * 2)
  for (const side of ['left', 'right'] as const) {
    push({ nameKey: 'ui.part_bed_rail', role: 'bedRail', width: railLen, height: railH, thickness: t, material, quantity: 1, features: [feature('dowel', 80, 90, { count: 2, spacing: Math.max(100, railLen - 160) })], edgeBanding: { front: edge, back: Math.min(0.6, edge), left: Math.min(0.6, edge), right: Math.min(0.6, edge) }, assembly: { position: [side === 'left' ? 0 : W - t, frameY, post], size: [t, railH, railLen] } })
    // Slat support ledger cleat on inner side of each rail.
    push({ nameKey: 'ui.part_bed_rail', role: 'bedRail', width: railLen, height: 35, thickness: 25, material, quantity: 1, features: [], edgeBanding: {}, assembly: { position: [side === 'left' ? t : W - t - 25, frameY + 30, post], size: [25, 35, railLen] } })
  }

  const slatCount = clamp(Math.round(D / 140), 10, 16)
  // The slats lie over the ledger cleats screwed to both rails, so they must
  // reach past the cleats' inner edge; a slat floating between them would not
  // be supported at all.
  const slatW = Math.max(80, W - t * 2 - 10)
  const slatX = t + 5
  for (let index = 0; index < slatCount; index += 1) {
    const z = post + 30 + ((railLen - 90) * index) / Math.max(1, slatCount - 1)
    push({ nameKey: 'ui.part_slat', role: 'slat', width: slatW, height: 60, thickness: 18, material, quantity: 1, features: [], edgeBanding: {}, assembly: { position: [slatX, frameY + 65, z], size: [slatW, 18, 60] } })
  }
  if (W >= 1200) {
    push({ nameKey: 'ui.part_bed_rail', role: 'bedRail', width: railLen, height: 70, thickness: 30, material, quantity: 1, features: [], edgeBanding: {}, assembly: { position: [W / 2 - 15, frameY + 5, post], size: [30, 60, railLen] } })
  }

  if (options.underbedDrawers > 0) {
    // Underbed drawers sit along the side rail (pulling out along +X), never outside the footboard.
    const count = clamp(Math.round(options.underbedDrawers), 1, 3)
    const spanZ = Math.max(400, railLen - 60)
    const bayZ = spanZ / count
    const frontH = Math.max(100, frameY - 24)
    const boxInward = Math.min(600, Math.max(250, W / 2 - 40))
    const dt = 18
    for (let index = 0; index < count; index += 1) {
      const fz = post + 30 + index * bayZ + 4
      const fw = Math.max(200, bayZ - 8)
      push({
        nameKey: 'ui.part_drawer_front', role: 'drawerFront', width: fw, height: frontH, thickness: dt, material: options.doorMaterial || material, quantity: 1,
        features: handleFeatures(fw, frontH, 'left', options, true, { partBottom: 16, unitBottom: 0 }, true),
        edgeBanding: { front: edge, back: edge, left: 1.5, right: 1.5 },
        assembly: { position: [W - dt, 16, fz], size: [dt, frontH, fw] },
      })
      const boxH = Math.max(70, frontH - 30)
      for (const sideOffset of [16, fw - 32]) {
        push({ nameKey: 'ui.part_drawer_side', role: 'drawerSide', width: boxInward, height: boxH, thickness: 16, material, quantity: 1, features: [], edgeBanding: { front: 1 }, assembly: { position: [W - dt - boxInward, 28, fz + sideOffset], size: [boxInward, boxH, 16] } })
      }
      push({ nameKey: 'ui.part_drawer_bottom', role: 'drawerBottom', width: boxInward - 16, height: fw - 48, thickness: 6, material: 'hdf', quantity: 1, features: [], edgeBanding: {}, assembly: { position: [W - dt - boxInward + 16, 34, fz + 32], size: [boxInward - 16, 6, fw - 48] } })
      push({ nameKey: 'ui.part_drawer_back', role: 'drawerBack', width: fw - 48, height: boxH - 8, thickness: 16, material, quantity: 1, features: [], edgeBanding: { front: 1 }, assembly: { position: [W - dt - boxInward, 28, fz + 32], size: [16, boxH - 8, fw - 48] } })
    }
  }

  if (options.crib) {
    // Slatted crib rails along both sides and ends so the mattress is safely enclosed.
    const barW = 36
    const barH = Math.max(300, H - (frameY + railH) - 40)
    const barY = frameY + railH
    const sideBars = Math.max(6, Math.floor((D - t * 2) / 95))
    for (const sideX of [0, W - t]) {
      push({ nameKey: 'ui.part_guard', role: 'backrest', width: railLen, height: 45, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge, back: edge }, assembly: { position: [sideX, H - 45, post], size: [t, 45, railLen] } })
      for (let i = 0; i < sideBars; i += 1) {
        const bz = t + 45 + ((railLen - 90) * i) / Math.max(1, sideBars - 1)
        push({ nameKey: 'ui.part_post', role: 'bedPost', width: barW, height: barH, thickness: t, material, quantity: 1, features: [], edgeBanding: {}, assembly: { position: [sideX, barY, bz], size: [t, barH, barW] } })
      }
    }
  }

  if (options.bunk) {
    const post = 60
    for (const x of [0, W - post]) {
      for (const z of [0, D - post]) {
        push({ nameKey: 'ui.part_post', role: 'bedPost', width: post, height: post, thickness: H, material, quantity: 1, features: [], edgeBanding: { front: edge, back: edge, left: edge, right: edge }, assembly: { position: [x, 0, z], size: [post, H, post] } })
      }
    }
    const deckY = clamp(H * 0.54, frameY + 450, H - 320)
    for (const side of ['left', 'right'] as const) {
      push({ nameKey: 'ui.part_bed_rail', role: 'bedRail', width: railLen, height: 140, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge }, assembly: { position: [side === 'left' ? 0 : W - t, deckY, post], size: [t, 140, railLen] } })
    }
    // Upper deck slats, carried on ledger cleats like the lower frame.
    for (const side of ['left', 'right'] as const) {
      push({ nameKey: 'ui.part_bed_rail', role: 'bedRail', width: railLen, height: 35, thickness: 25, material, quantity: 1, features: [], edgeBanding: {}, assembly: { position: [side === 'left' ? t : W - t - 25, deckY + 30, post], size: [25, 35, railLen] } })
    }
    for (let index = 0; index < slatCount; index += 1) {
      const z = post + 30 + ((railLen - 90) * index) / Math.max(1, slatCount - 1)
      push({ nameKey: 'ui.part_slat', role: 'slat', width: slatW, height: 60, thickness: 18, material, quantity: 1, features: [], edgeBanding: {}, assembly: { position: [slatX, deckY + 65, z], size: [slatW, 18, 60] } })
    }
    // Long upper safety guard rails along both sides (leaving a 420 mm ladder gap at the foot end).
    const guardLen = Math.max(400, D - post * 2 - 420)
    push({ nameKey: 'ui.part_guard', role: 'backrest', width: D - post * 2, height: 180, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge, back: edge }, assembly: { position: [0, deckY + 180, post], size: [t, 180, D - post * 2] } })
    push({ nameKey: 'ui.part_guard', role: 'backrest', width: guardLen, height: 180, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge, back: edge }, assembly: { position: [W - t, deckY + 180, post], size: [t, 180, guardLen] } })
    // Vertical access ladder on the right front side.
    const ladZ = D - post - 380
    for (const zPos of [ladZ, ladZ + 340]) {
      push({ nameKey: 'ui.part_post', role: 'bedPost', width: 45, height: H - 140, thickness: 25, material, quantity: 1, features: [], edgeBanding: {}, assembly: { position: [W, 0, zPos], size: [25, H - 140, 45] } })
    }
    const rungs = 4
    for (let r = 0; r < rungs; r += 1) {
      const ry = 280 + ((deckY - 120) * r) / Math.max(1, rungs - 1)
      // Rungs sit between the two ladder posts, not through them.
      push({ nameKey: 'ui.part_slat', role: 'slat', width: 295, height: 40, thickness: 22, material, quantity: 1, features: [], edgeBanding: {}, assembly: { position: [W, ry, ladZ + 45], size: [22, 40, 295] } })
    }
  }
}

/** A bench: either a solid storage chest bench (lid) or a leg-and-apron bench with optional shelf/backrest. */
function buildBench(
  _parts: ProjectPart[], push: PushPart, options: ProjectOptions,
  dims: CarcassSize,
) {
  const { W, H, D, t, edge, material } = dims
  if (options.lid) {
    // Storage bench with enclosed box and hinged seat lid.
    const boxH = Math.max(200, H - t)
    const innerW = Math.max(120, W - t * 2)
    const innerD = Math.max(120, D - t * 2)
    push({ nameKey: 'ui.part_side_left', role: 'sideLeft', width: D, height: boxH, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge, back: edge, left: edge, right: edge }, assembly: { position: [0, 0, 0], size: [t, boxH, D] } })
    push({ nameKey: 'ui.part_side_right', role: 'sideRight', width: D, height: boxH, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge, back: edge, left: edge, right: edge }, assembly: { position: [W - t, 0, 0], size: [t, boxH, D] } })
    push({ nameKey: 'ui.part_front_panel', role: 'boxFront', width: innerW, height: boxH, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge, back: 0.6 }, assembly: { position: [t, 0, D - t], size: [innerW, boxH, t] } })
    push({ nameKey: 'ui.part_back_panel', role: 'boxBack', width: innerW, height: boxH, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge, back: 0.6 }, assembly: { position: [t, 0, 0], size: [innerW, boxH, t] } })
    push({ nameKey: 'ui.part_bottom', role: 'bottom', width: innerW, height: innerD, thickness: t, material, quantity: 1, features: [], edgeBanding: {}, assembly: { position: [t, 0, t], size: [innerW, t, innerD] } })
    push({ nameKey: 'ui.part_seat', role: 'seat', width: W, height: D, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge, back: edge, left: edge, right: edge }, assembly: { position: [0, boxH, 0], size: [W, t, D] } })
    return
  }

  const seatY = options.backrest ? Math.max(200, Math.min(H - 260, H * 0.52)) : H - t
  const legH = Math.max(80, seatY)
  push({ nameKey: 'ui.part_seat', role: 'seat', width: W, height: D, thickness: t, material, quantity: 1, features: [feature('dowel', 80, 40, { count: 2, spacing: Math.max(100, W - 160) })], edgeBanding: { front: edge, back: edge, left: edge, right: edge }, assembly: { position: [0, seatY, 0], size: [W, t, D] } })
  const leg = W >= 1400 && H >= 800 ? 65 : 48
  const inset = Math.min(45, Math.max(25, Math.floor(Math.min(W, D) * 0.1)))
  for (const [x, z] of [[inset, inset], [W - inset - leg, inset], [inset, D - inset - leg], [W - inset - leg, D - inset - leg]] as Array<[number, number]>) {
    push({ nameKey: 'ui.part_leg', role: 'leg', width: leg, height: leg, thickness: legH, material, quantity: 1, features: [], edgeBanding: { front: Math.min(1, edge), back: Math.min(1, edge), left: Math.min(1, edge), right: Math.min(1, edge) }, assembly: { position: [x, 0, z], size: [leg, legH, leg] } })
  }
  const spanX = Math.max(80, W - inset * 2 - leg * 2)
  const spanZ = Math.max(80, D - inset * 2 - leg * 2)
  for (const z of [inset + 10, D - inset - t - 10]) {
    push({ nameKey: 'ui.part_apron_front', role: 'apron', width: spanX, height: 80, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge, back: Math.min(1, edge) }, assembly: { position: [inset + leg, seatY - 80, z], size: [spanX, 80, t] } })
  }
  for (const x of [inset + 10, W - inset - t - 10]) {
    push({ nameKey: 'ui.part_apron_back', role: 'apron', width: spanZ, height: 80, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: Math.min(1, edge) }, assembly: { position: [x, seatY - 80, inset + leg], size: [t, 80, spanZ] } })
  }
  if (options.lowerShelf) {
    push({ nameKey: 'ui.part_shelf', role: 'shelf', width: W - inset * 2 - 10, height: D - inset * 2 - 10, thickness: Math.min(t, 18), material, quantity: 1, features: [], edgeBanding: { front: Math.min(1, edge), back: Math.min(1, edge) }, assembly: { position: [inset + 5, 140, inset + 5], size: [W - inset * 2 - 10, Math.min(t, 18), D - inset * 2 - 10] } })
  }
  if (options.backrest) {
    const backH = Math.max(160, H - seatY - t)
    for (const x of [inset, W - inset - leg]) {
      push({ nameKey: 'ui.part_post', role: 'bedPost', width: leg, height: leg, thickness: backH, material, quantity: 1, features: [], edgeBanding: {}, assembly: { position: [x, seatY + t, D - inset - leg], size: [leg, backH, leg] } })
    }
    push({ nameKey: 'ui.part_backrest', role: 'backrest', width: W - inset * 2, height: Math.max(100, backH - 40), thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge, back: edge }, assembly: { position: [inset, seatY + t + 20, D - inset - t], size: [W - inset * 2, Math.max(100, backH - 40), t] } })
  }
}

/** Open shelving: two sides, top and bottom, dividers and shelves. */
function buildShelving(
  _parts: ProjectPart[], push: PushPart, options: ProjectOptions,
  dims: CarcassSize & { bt: number; plinth: number; lift: number; bodyH: number; panelEdge: (front?: number, rest?: number) => PartEdgeBanding },
) {
  const { W, H, D, t, bt, edge, material, plinth, lift, bodyH, panelEdge } = dims
  const columns = clamp(Math.round(options.columns || 1), 1, 6)
  const innerW = Math.max(120, W - t * 2)
  const bayW = (innerW - (columns - 1) * t) / columns
  push({ nameKey: 'ui.part_side_left', role: 'sideLeft', width: D, height: bodyH, thickness: t, material, quantity: 1, features: [feature('dowel', 80, 80, { count: 2, spacing: Math.max(100, D - 160) })], edgeBanding: panelEdge(), assembly: { position: [0, lift, 0], size: [t, bodyH, D] } })
  push({ nameKey: 'ui.part_side_right', role: 'sideRight', width: D, height: bodyH, thickness: t, material, quantity: 1, features: [feature('dowel', 80, 80, { count: 2, spacing: Math.max(100, D - 160) })], edgeBanding: panelEdge(), assembly: { position: [W - t, lift, 0], size: [t, bodyH, D] } })
  push({ nameKey: 'ui.part_top', role: 'top', width: innerW, height: D, thickness: t, material, quantity: 1, features: [...slidingTrackFeatures(innerW, D, options)], edgeBanding: panelEdge(), assembly: { position: [t, lift + bodyH - t, 0], size: [innerW, t, D] } })
  push({ nameKey: 'ui.part_bottom', role: 'bottom', width: innerW, height: D, thickness: t, material, quantity: 1, features: [...slidingTrackFeatures(innerW, D, options)], edgeBanding: panelEdge(), assembly: { position: [t, lift, 0], size: [innerW, t, D] } })
  if (bt > 0) {
    push({ nameKey: 'ui.part_back', role: 'back', width: Math.max(40, W - 4), height: Math.max(40, bodyH - 4), thickness: bt, material: 'hdf', quantity: 1, features: [], edgeBanding: {}, assembly: { position: [2, lift + 2, -bt], size: [Math.max(40, W - 4), Math.max(40, bodyH - 4), bt] } })
  }
  const shelfDepth = Math.max(80, D - 10)
  for (let index = 0; index < columns - 1; index += 1) {
    const x = t + bayW + index * (bayW + t)
    push({ nameKey: 'ui.part_divider', role: 'divider', width: shelfDepth, height: bodyH - t * 2, thickness: t, material, quantity: 1, features: [feature('dowel', 60, 40, { count: 2, spacing: Math.max(80, D - 140) })], edgeBanding: panelEdge(), assembly: { position: [x, lift + t, 10], size: [t, bodyH - t * 2, shelfDepth] } })
  }
  const rows = clamp(Math.round(options.shelfCount), 0, 12)
  const clearH = bodyH - t * 2
  for (let row = 0; row < rows; row += 1) {
    const y = lift + t + (clearH * (row + 1)) / (rows + 1)
    for (let bay = 0; bay < columns; bay += 1) {
      push({ nameKey: 'ui.part_shelf', role: 'shelf', width: bayW, height: shelfDepth, thickness: t, material, quantity: 1, features: [feature('dowel', 40, 40, { count: 2, spacing: Math.max(80, D - 120) })], edgeBanding: panelEdge(), assembly: { position: [t + bay * (bayW + t), y, 10], size: [bayW, t, shelfDepth] } })
    }
  }
  if (plinth > 0) {
    push({ nameKey: 'ui.part_plinth', role: 'plinth', width: W, height: plinth, thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge, back: 0.6 }, assembly: { position: [0, 0, Math.max(0, D - t - options.plinthSetback)], size: [W, plinth, t] } })
  }
  if (options.worktop) {
    const wt = Math.max(12, options.worktopThickness || 38)
    push({ nameKey: 'ui.part_worktop', role: 'worktop', width: W, height: D, thickness: wt, material: options.worktopMaterial || 'solidOak', quantity: 1, features: [], edgeBanding: { front: 2, back: 1, left: 2, right: 2 }, assembly: { position: [0, H, 0], size: [W, wt, D] } })
  }
}

/** A box: four sides, a base and an optional lid or storage chest. */
function buildBox(
  _parts: ProjectPart[], push: PushPart, options: ProjectOptions,
  dims: CarcassSize,
) {
  const { W, H, D, t, edge, material } = dims
  const frontW = Math.max(80, W - t * 2)
  const sideH = Math.max(60, H - t * 2)
  for (const side of ['left', 'right'] as const) {
    push({ nameKey: side === 'left' ? 'ui.part_side_left' : 'ui.part_side_right', role: side === 'left' ? 'sideLeft' : 'sideRight', width: D, height: H, thickness: t, material, quantity: 1, features: [feature('dowel', 60, 60, { count: 2, spacing: Math.max(80, D - 140) })], edgeBanding: { front: edge, back: edge, left: edge, right: edge }, assembly: { position: [side === 'left' ? 0 : W - t, 0, 0], size: [t, H, D] } })
  }
  const hole = options.entryHole > 0 ? Math.min(options.entryHole, Math.min(frontW - 40, sideH - 40)) : 0
  push({ nameKey: 'ui.part_front_panel', role: 'boxFront', width: frontW, height: sideH, thickness: t, material, quantity: 1, features: hole > 0 ? [feature('pocket', Math.max(10, (frontW - hole) / 2), Math.max(10, (sideH - hole) / 2), { length: hole, width: hole, depth: t, angle: 0 })] : [feature('dowel', 60, 60, { count: 2, spacing: Math.max(80, frontW - 140) })], edgeBanding: { front: edge, back: Math.min(0.6, edge), left: edge, right: edge }, assembly: { position: [t, t, D - t], size: [frontW, sideH, t] } })
  push({ nameKey: 'ui.part_back_panel', role: 'boxBack', width: frontW, height: sideH, thickness: t, material, quantity: 1, features: [feature('dowel', 60, 60, { count: 2, spacing: Math.max(80, frontW - 140) })], edgeBanding: { front: edge, back: edge, left: edge, right: edge }, assembly: { position: [t, t, 0], size: [frontW, sideH, t] } })
  push({ nameKey: 'ui.part_bottom', role: 'bottom', width: frontW, height: Math.max(60, D - t * 2), thickness: t, material, quantity: 1, features: [], edgeBanding: { front: edge, back: edge, left: edge, right: edge }, assembly: { position: [t, t, t], size: [frontW, t, Math.max(60, D - t * 2)] } })
  if (options.lid) {
    push({ nameKey: 'ui.part_lid', role: 'lid', width: W, height: D, thickness: t, material, quantity: 1, features: [feature('handleHole', W / 2 - 80, D / 2, { count: 2, spacing: 160, diameter: 30, depth: t })], edgeBanding: { front: edge, back: edge, left: edge, right: edge }, assembly: { position: [0, H, 0], size: [W, t, D] } })
  }
}

function finish(kind: FurnitureProjectKind, options: ProjectOptions, parts: ProjectPart[]): FurnitureProject {
  // A wall unit hangs on the wall, not on the floor: lift the finished piece
  // so the 3D look shows it where it will really sit.
  if (options.mount === 'wall') {
    for (const part of parts) part.assembly.position[1] += WALL_MOUNT_HEIGHT
  }
  return {
    kind,
    nameKey: (FURNITURE_PROJECTS.find((entry) => entry.id === kind) ?? FURNITURE_PROJECTS[0]).nameKey,
    options,
    parts,
    edgeThickness: options.edgeThickness,
  }
}

export interface HangingRailSpec {
  /** Clear length between the side panels (or inside the first bay), mm. */
  length: number
  diameter: number
  /** Tube axis: X of the left end, height and depth of the centre line. */
  position: [number, number, number]
  /** Which rod of the bay: 0 under the top panel, 1 the lower one. */
  row?: number
  /** Index of the bay the tube runs in, from the left. */
  bay?: number
}

/** A bay the tube runs across: its two inner faces, in assembly X, mm. */
export interface HangingRailBay {
  start: number
  end: number
}

/** The minimum needed to place a rail: the options and the carcass panels. */
export interface RailLayoutSource {
  options: ProjectOptions
  parts: Array<{
    role: string
    assembly: { position: [number, number, number]; size: [number, number, number] }
  }>
}

/** Body height of the carcass, mm, without the plinth or the legs. */
function railBodyHeight(options: ProjectOptions): number {
  const wall = options.mount === 'wall'
  const isWasher = options.niche === 'washer'
  const plinth = (wall || isWasher) ? 0 : Math.max(0, Math.min(options.plinthHeight ?? 0, options.height / 4))
  const legHeight = (wall || isWasher) ? 0 : Math.max(0, Math.min(options.legHeight ?? 0, options.height / 4))
  return Math.max(150, options.height - Math.max(plinth, legHeight))
}

/**
 * Where the tube axis sits, from the top panel's own height.
 *
 * `topY` is the top of the top panel in the coordinate system the caller uses:
 * the builder passes its local height, while `railSpecs` reads the shifted
 * panel of a wall unit. The unit bottom is derived from it, so the rod keeps
 * the same place relative to the carcass in both.
 */
export function railAxis(options: ProjectOptions, topY: number): { y: number; z: number } {
  const t = options.thickness
  const bodyH = railBodyHeight(options)
  const unitBottom = topY + t - bodyH
  const requested = Number(options.hangingRailHeight)
  // A requested height is measured from the unit bottom and stays inside the
  // carcass: 40 mm above the bottom panel and 20 mm below the top.
  const y = requested > 0 && Number.isFinite(requested)
    ? unitBottom + clamp(requested, t + 40, Math.max(t + 40, bodyH - t - 20))
    : (options.topCabinetHeight > 0
      ? topY - Math.max(120, options.topCabinetHeight) - 45
      : topY - 45)
  const requestedDepth = Number(options.hangingRailDepth)
  const z = requestedDepth > 0 && Number.isFinite(requestedDepth)
    ? clamp(requestedDepth, t + 20, Math.max(t + 20, options.depth - 20))
    : options.depth / 2
  return { y, z }
}

/**
 * The bays the rail is cut into. A divider interrupts the tube, so a wide
 * wardrobe with four doors gets two rails instead of one tube driven through
 * the partition.
 */
export function railBays(project: RailLayoutSource): HangingRailBay[] {
  const { width, thickness } = project.options
  const dividers = project.parts
    .filter((part) => part.role === 'divider')
    .map((part) => part.assembly.position[0])
    .filter((x) => x > thickness && x < width - thickness)
    .sort((first, second) => first - second)
  const bays: HangingRailBay[] = []
  let start = thickness
  for (const x of dividers) {
    if (x - start > 80) bays.push({ start, end: x })
    start = x + thickness
  }
  if (width - thickness - start > 80) bays.push({ start, end: width - thickness })
  if (!bays.length) bays.push({ start: thickness, end: width - thickness })
  return bays
}

/** Rods a bay carries: one under the top panel, or a top and a lower rod. */
export function railRowCount(options: ProjectOptions): number {
  return clamp(Math.round(Number(options.hangingRailRows) || 1), 1, 2)
}

/**
 * The bays that carry a rail, by bay index from the left. An empty list means
 * every bay, so a piece saved before the bays were chosen keeps its rods.
 */
export function railBayIndexes(project: RailLayoutSource, bayCount: number): number[] {
  const chosen = (project.options.hangingRailBays ?? [])
    .map((index) => Math.round(Number(index)))
    .filter((index) => Number.isFinite(index) && index >= 0 && index < bayCount)
  const unique = [...new Set(chosen)].sort((first, second) => first - second)
  return unique.length ? unique : Array.from({ length: bayCount }, (_, index) => index)
}

/**
 * The axis of one rail row. The lower rod hangs halfway between the carcass
 * bottom and the top rod, so both rows take coats of the same length; a
 * requested height is measured from the unit bottom, like the top rod.
 */
export function railAxisAt(options: ProjectOptions, topY: number, row = 0): { y: number; z: number } {
  const top = railAxis(options, topY)
  if (row <= 0) return top
  const t = options.thickness
  const bodyH = railBodyHeight(options)
  const unitBottom = topY + t - bodyH
  const requested = Number(options.hangingRailSecondHeight)
  const y = requested > 0 && Number.isFinite(requested)
    ? unitBottom + clamp(requested, t + 40, Math.max(t + 40, top.y - t - 60))
    : unitBottom + (top.y - unitBottom) / 2
  return { y, z: top.z }
}

/**
 * The hanging rails: one per selected bay and row, across the clear bay width.
 */
export function railSpecs(project: FurnitureProject): HangingRailSpec[] {
  if (!project.options.hangingRail) return []
  const top = project.parts.find((part) => part.role === 'top')
  if (!top) return []
  const bays = railBays(project)
  const rows = railRowCount(project.options)
  const specs: HangingRailSpec[] = []
  for (const bayIndex of railBayIndexes(project, bays.length)) {
    const bay = bays[bayIndex]
    if (!bay) continue
    for (let row = 0; row < rows; row += 1) {
      const axis = railAxisAt(project.options, top.assembly.position[1], row)
      specs.push({
        length: Math.max(200, bay.end - bay.start - 10),
        diameter: 25,
        position: [bay.start + 5, axis.y, axis.z],
        row,
        bay: bayIndex,
      })
    }
  }
  return specs
}

/**
 * The three screw holes of one GTV F466 flange, around the tube centre on the
 * panel face: one directly below the rod and two upper diagonals at a 14 mm
 * radius. Panel coordinates count y from the top edge, so "below" is +y.
 */
const RAIL_HOLDER_PILOT_RADIUS = 14
const RAIL_HOLDER_PILOT_OFFSETS: Array<[number, number]> = [
  [0, RAIL_HOLDER_PILOT_RADIUS],
  [-RAIL_HOLDER_PILOT_RADIUS * Math.cos(Math.PI / 6), -RAIL_HOLDER_PILOT_RADIUS * Math.sin(Math.PI / 6)],
  [RAIL_HOLDER_PILOT_RADIUS * Math.cos(Math.PI / 6), -RAIL_HOLDER_PILOT_RADIUS * Math.sin(Math.PI / 6)],
]

/**
 * Drill the F466 pilot holes into the panels that carry the tube.
 *
 * A bay end is either an outer side or a partition; a partition between two
 * bays carries a holder on each face, so it gets the three-hole pattern twice
 * (the same way its two hinge-plate sets are listed twice), one set per side.
 */
function addRailHolderPilotHoles(
  parts: ProjectPart[],
  dividers: ProjectPart[],
  options: ProjectOptions,
  topY: number,
): void {
  if (!options.hangingRail) return
  const { width, thickness: t } = options
  const sideLeft = parts.find((part) => part.role === 'sideLeft')
  const sideRight = parts.find((part) => part.role === 'sideRight')
  const panelAt = (faceX: number): ProjectPart | null => {
    if (Math.abs(faceX - t) < 0.5) return sideLeft ?? null
    if (Math.abs(faceX - (width - t)) < 0.5) return sideRight ?? null
    return dividers.find((part) => (
      Math.abs(part.assembly.position[0] - faceX) < 0.5
      || Math.abs(part.assembly.position[0] + t - faceX) < 0.5
    )) ?? null
  }
  const bays = railBays({ options, parts })
  const rows = railRowCount(options)
  for (const bayIndex of railBayIndexes({ options, parts }, bays.length)) {
    const bay = bays[bayIndex]
    if (!bay) continue
    for (let row = 0; row < rows; row += 1) {
      const axis = railAxisAt(options, topY, row)
      for (const faceX of [bay.start, bay.end]) {
        const panel = panelAt(faceX)
        if (!panel) continue
        // The holder centre converted to the panel's own face: x runs across the
        // part width (the cabinet depth), y counts down from the part's top edge.
        const centreX = axis.z - panel.assembly.position[2]
        const centreY = panel.assembly.position[1] + panel.assembly.size[1] - axis.y
        for (const [dx, dy] of RAIL_HOLDER_PILOT_OFFSETS) {
          const x = clamp(centreX + dx, 4, Math.max(4, panel.width - 4))
          const y = clamp(centreY + dy, 4, Math.max(4, panel.height - 4))
          panel.features.push(feature('railHolderHole', x, y, { diameter: 3, depth: 8, setup: 'top' }))
        }
      }
    }
  }
}

/** The first hanging rail, kept for callers that only need one. */
export function railOf(project: FurnitureProject): HangingRailSpec | null {
  return railSpecs(project)[0] ?? null
}

/** Total flat area in m², used for the material estimate. */
export function projectArea(project: FurnitureProject): number {
  return project.parts.reduce((sum, part) => sum + (part.width * part.height * part.quantity) / 1_000_000, 0)
}

export function edgeThicknessFor(part: ProjectPart, edge: PartEdge): number {
  return part.edgeBanding[edge] ?? 0
}

export const PROJECT_OPTION_LIMITS = {
  width: [200, 3600], height: [200, 2800], depth: [150, 2400], thickness: [12, 40],
  shelfCount: [0, 12], doorCount: [0, 8], drawerCount: [0, 8], plinthHeight: [0, 200],
} as const
