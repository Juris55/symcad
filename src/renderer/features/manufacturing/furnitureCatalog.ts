import { buildFurnitureProject, type FurnitureProject, type FurnitureProjectKind, type ProjectOptions } from './furnitureProjects'
import { furnitureIsoSvg, keptDrawing } from './furniturePreview'
import { sheetMaterialById } from './materials'

/**
 * The model catalogue: every piece a joinery can build, with the real
 * millimetre sizes, panel thicknesses, hardware and edge banding the trade
 * uses. Each entry is a normal project, not a locked picture — opening one puts
 * its dimensions, materials, fronts, hardware, holes and milling into the
 * project tab, where the shop changes them as it likes.
 *
 * The range follows what European shops actually build: the complete kitchen
 * cabinet programme (base, wall and tall units in every width, appliance
 * housings, corner units and islands), wardrobes, chests, beds, tables,
 * shelving and storage — in melamine-faced chipboard, veneered board, MDF,
 * laminate/HPL, solid wood and birch plywood. Upholstered furniture and chairs
 * are deliberately absent: this is a panel-furniture workshop catalogue.
 */
export const CATALOG_SECTIONS = ['kitchen', 'living', 'bedroom', 'wardrobes', 'hallway', 'bathroom', 'office', 'dining', 'kids', 'other'] as const
export type CatalogSection = (typeof CATALOG_SECTIONS)[number]

export interface CatalogEntry {
  /** Stable id, the same the model library uses. */
  id: string
  /** Latvian model name shown in the catalogue. */
  name: string
  section: CatalogSection
  kind: FurnitureProjectKind
  options: Partial<ProjectOptions>
  /** Finish shown under the model name, e.g. "Balts lamināts". */
  finish?: string
}

/**
 * A material palette for one model: carcass board, front board and worktop.
 * The shop can change any of the three in the project tab, so the catalogue
 * only has to ship sensible starting points.
 */
export interface Finish {
  label: string
  carcass: string
  door: string
  worktop: string
}

export const FINISHES: Record<string, Finish> = {
  white: { label: 'Balts lamināts', carcass: 'melamine', door: 'highGlossMdf', worktop: 'laminateWorktop' },
  grey: { label: 'Pelēks matēts', carcass: 'melamine', door: 'paintedMdf', worktop: 'compactHpl' },
  concrete: { label: 'Betona HPL', carcass: 'melamine', door: 'compactHpl', worktop: 'compactHpl' },
  oak: { label: 'Ozola finieris', carcass: 'veneeredChipboard', door: 'veneeredMdf', worktop: 'solidOak' },
  walnut: { label: 'Valriekstu finieris', carcass: 'veneeredChipboard', door: 'solidWalnut', worktop: 'solidWalnut' },
  ash: { label: 'Osis', carcass: 'veneeredMdf', door: 'solidAsh', worktop: 'solidAsh' },
  pine: { label: 'Priede', carcass: 'solidPine', door: 'solidPine', worktop: 'solidPine' },
  birch: { label: 'Bērza saplāksnis', carcass: 'birchPly', door: 'birchPly', worktop: 'birchPly' },
  painted: { label: 'Krāsots MDF', carcass: 'paintedMdf', door: 'paintedMdf', worktop: 'laminateWorktop' },
  classic: { label: 'Klasisks krāsots MDF', carcass: 'paintedMdf', door: 'paintedMdf', worktop: 'solidOak' },
  raw: { label: 'Neapstrādāta skaidu plāksne', carcass: 'chipboard', door: 'mdf', worktop: 'blockboard' },
  osb: { label: 'OSB plāksne', carcass: 'osb', door: 'osb', worktop: 'blockboard' },
}

const finishOptions = (finish: Finish): Pick<ProjectOptions, 'material' | 'doorMaterial' | 'worktopMaterial'> => ({
  material: finish.carcass, doorMaterial: finish.door, worktopMaterial: finish.worktop,
})

/** The everyday bar handle: visible on the front and ordered by centres. */
const HANDLE_MODERN = {
  handleType: 'bar' as const, handleLength: 160, handleSpacing: 160, longLowerHandle: false,
}
/** A classic raised-panel door with a knob and a milled perimeter profile. */
const HANDLE_CLASSIC = { handleType: 'knob' as const, doorProfile: true }

/**
 * A low unit standing on legs pulls from a vertical handle at the top of the
 * front: the hand reaches it without bending down, and a horizontal bar on a
 * 550–750 mm front sits where nobody grabs it. A tall or plinth-standing unit
 * keeps the usual horizontal pull, and a knob or a routed profile has no
 * direction to turn.
 */
const uprightHandleForLowLegs = (options: Partial<ProjectOptions>): Partial<ProjectOptions> => {
  const legs = Number(options.legHeight ?? 0)
  const plinth = Number(options.plinthHeight ?? 0)
  const height = Number(options.height ?? 0)
  const doors = Number(options.doorCount ?? 0)
  if (!(legs > 0) || plinth > 0 || height > 1000 || doors <= 0) return options
  if (options.handleType && options.handleType !== 'bar') return options
  return {
    ...options,
    handleType: 'bar',
    handleOrientation: 'vertical',
    // A hand's width below the carcass top, measured up from the floor.
    handleOffset: Math.max(200, height - 60),
  }
}

const PANEL = {
  thickness: 18, backThickness: 6, doorThickness: 18, edgeThickness: 0.8,
  shelfSupport: 'pins' as const, output: 'cnc' as const,
}

// ————————————————————————————————————————————————————————————————————————————
// Kitchen cabinet programme
// ————————————————————————————————————————————————————————————————————————————

/** A 720 mm carcass on 100 mm legs with a 38 mm worktop: 820 mm to the board. */
const kitchenBase = (width: number, finish: Finish, extra: Partial<ProjectOptions> = {}): Partial<ProjectOptions> => uprightHandleForLowLegs({
  ...PANEL, ...finishOptions(finish), ...HANDLE_MODERN,
  width, height: 820, depth: 560, shelfCount: 1, doorCount: width > 700 ? 2 : 1, drawerCount: 0,
  plinthHeight: 100, legHeight: 100, worktop: true, worktopThickness: 38,
  // A base unit is a unit on its own: the wall row above it is a separate
  // catalogue model, never a free passenger of every base carcass.
  upperHeight: 0, upperDepth: 0, upperShelfCount: 0, upperDoorCount: 0, upperGap: 0,
  ...extra,
})

/** The same unit on adjustable legs without a plinth, as an open kitchen run. */
const kitchenOnLegs = (width: number, finish: Finish, extra: Partial<ProjectOptions> = {}): Partial<ProjectOptions> =>
  kitchenBase(width, finish, { plinthHeight: 0, legHeight: 100, ...extra })

/** A 2100 mm tall housing: pantry, oven column, fridge or broom cupboard. */
const kitchenTall = (width: number, finish: Finish, extra: Partial<ProjectOptions> = {}): Partial<ProjectOptions> =>
  kitchenBase(width, finish, { height: 2100, worktop: false, shelfCount: 3, doorCount: width > 700 ? 2 : 1, ...extra })

/** A wall cabinet on the wall at 1400 mm: no plinth, no feet, no worktop. */
const wallCabinet = (width: number, finish: Finish, extra: Partial<ProjectOptions> = {}): Partial<ProjectOptions> => ({
  ...PANEL, ...finishOptions(finish), ...HANDLE_MODERN,
  width, height: 720, depth: 350, shelfCount: 1, doorCount: width > 700 ? 2 : 1, drawerCount: 0,
  plinthHeight: 0, legHeight: 0, mount: 'wall', worktop: false,
  ...extra,
})

const KITCHEN: CatalogEntry[] = [
  // Base units — doors
  { id: 'base-cabinet-300', name: 'Pamatkorpus 300 — durvis', section: 'kitchen', kind: 'kitchen', options: kitchenBase(300, FINISHES.white), finish: FINISHES.white.label },
  { id: 'base-cabinet-400', name: 'Pamatkorpus 400 — durvis', section: 'kitchen', kind: 'kitchen', options: kitchenBase(400, FINISHES.white), finish: FINISHES.white.label },
  { id: 'base-cabinet-450', name: 'Pamatkorpus 450 — durvis', section: 'kitchen', kind: 'kitchen', options: kitchenBase(450, FINISHES.white), finish: FINISHES.white.label },
  { id: 'base-cabinet-500', name: 'Pamatkorpus 500 — durvis', section: 'kitchen', kind: 'kitchen', options: kitchenBase(500, FINISHES.white), finish: FINISHES.white.label },
  { id: 'base-cabinet', name: 'Pamatkorpus 600 — durvis', section: 'kitchen', kind: 'kitchen', options: kitchenBase(600, FINISHES.white), finish: FINISHES.white.label },
  { id: 'base-cabinet-700', name: 'Pamatkorpus 700 — durvis', section: 'kitchen', kind: 'kitchen', options: kitchenBase(700, FINISHES.white), finish: FINISHES.white.label },
  { id: 'base-cabinet-800', name: 'Pamatkorpus 800 — durvis', section: 'kitchen', kind: 'kitchen', options: kitchenBase(800, FINISHES.white), finish: FINISHES.white.label },
  { id: 'base-cabinet-900', name: 'Pamatkorpus 900 — durvis', section: 'kitchen', kind: 'kitchen', options: kitchenBase(900, FINISHES.white), finish: FINISHES.white.label },
  { id: 'base-cabinet-1000', name: 'Pamatkorpus 1000 — durvis', section: 'kitchen', kind: 'kitchen', options: kitchenBase(1000, FINISHES.white), finish: FINISHES.white.label },
  { id: 'base-cabinet-1200', name: 'Pamatkorpus 1200 — durvis', section: 'kitchen', kind: 'kitchen', options: kitchenBase(1200, FINISHES.white), finish: FINISHES.white.label },

  // Base units — drawers and mixed fronts
  { id: 'drawer-base-cabinet', name: 'Pamatkorpus 600 — 3 atvilktnes', section: 'kitchen', kind: 'kitchen', options: kitchenBase(600, FINISHES.white, { doorCount: 0, drawerCount: 3, shelfCount: 0 }), finish: FINISHES.white.label },
  { id: 'drawer-base-cabinet-2', name: 'Pamatkorpus 600 — 2 atvilktnes', section: 'kitchen', kind: 'kitchen', options: kitchenBase(600, FINISHES.white, { doorCount: 0, drawerCount: 2, shelfCount: 0 }), finish: FINISHES.white.label },
  { id: 'drawer-base-cabinet-4', name: 'Pamatkorpus 600 — 4 atvilktnes', section: 'kitchen', kind: 'kitchen', options: kitchenBase(600, FINISHES.white, { doorCount: 0, drawerCount: 4, shelfCount: 0 }), finish: FINISHES.white.label },
  { id: 'drawer-base-cabinet-800', name: 'Pamatkorpus 800 — 3 atvilktnes', section: 'kitchen', kind: 'kitchen', options: kitchenBase(800, FINISHES.white, { doorCount: 0, drawerCount: 3, shelfCount: 0 }), finish: FINISHES.white.label },
  { id: 'drawer-base-cabinet-900', name: 'Pamatkorpus 900 — 4 atvilktnes', section: 'kitchen', kind: 'kitchen', options: kitchenBase(900, FINISHES.white, { doorCount: 0, drawerCount: 4, shelfCount: 0 }), finish: FINISHES.white.label },
  { id: 'drawer-base-undermount-slides', name: 'Pamatkorpus 600 — slēptās vadotnes', section: 'kitchen', kind: 'kitchen', options: kitchenBase(600, FINISHES.white, { doorCount: 0, drawerCount: 3, shelfCount: 0, drawerSystem: 'tandem' }), finish: FINISHES.white.label },
  { id: 'base-cabinet-with-drawer', name: 'Pamatkorpus 600 — atvilktne un durvis', section: 'kitchen', kind: 'kitchen', options: kitchenBase(600, FINISHES.white, { doorCount: 1, drawerCount: 1, mixedFronts: true }), finish: FINISHES.white.label },
  { id: 'base-cabinet-with-2-drawers', name: 'Pamatkorpus 600 — 2 atvilktnes un durvis', section: 'kitchen', kind: 'kitchen', options: kitchenBase(600, FINISHES.white, { doorCount: 1, drawerCount: 2, mixedFronts: true }), finish: FINISHES.white.label },
  { id: 'waste-sorting-cabinet', name: 'Atkritumu šķirošanas korpuss 600 — 2 atvilktnes', section: 'kitchen', kind: 'kitchen', options: kitchenBase(600, FINISHES.white, { doorCount: 0, drawerCount: 2, shelfCount: 0 }), finish: FINISHES.white.label },

  // Sink, hob and appliance units
  { id: 'sink-base-cabinet', name: 'Izlietnes korpuss 600', section: 'kitchen', kind: 'kitchen', options: kitchenBase(600, FINISHES.white, { sinkCutout: 500, shelfCount: 0 }), finish: FINISHES.white.label },
  { id: 'sink-base-cabinet-800', name: 'Izlietnes korpuss 800', section: 'kitchen', kind: 'kitchen', options: kitchenBase(800, FINISHES.white, { sinkCutout: 560, shelfCount: 0 }), finish: FINISHES.white.label },
  { id: 'sink-base-cabinet-900', name: 'Izlietnes korpuss 900', section: 'kitchen', kind: 'kitchen', options: kitchenBase(900, FINISHES.white, { sinkCutout: 600, shelfCount: 0 }), finish: FINISHES.white.label },
  { id: 'hob-base-cabinet', name: 'Plīts korpuss 600', section: 'kitchen', kind: 'kitchen', options: kitchenBase(600, FINISHES.white, { cooktopCutout: 560, shelfCount: 0 }), finish: FINISHES.white.label },
  { id: 'hob-base-cabinet-800', name: 'Plīts korpuss 800', section: 'kitchen', kind: 'kitchen', options: kitchenBase(800, FINISHES.white, { cooktopCutout: 720, shelfCount: 0 }), finish: FINISHES.white.label },
  { id: 'dishwasher-cabinet', name: 'Trauku mašīnas niša 600 — fasāde', section: 'kitchen', kind: 'kitchen', options: kitchenBase(600, FINISHES.white, { doorCount: 1, shelfCount: 0 }), finish: FINISHES.white.label },
  { id: 'base-cabinet-open', name: 'Atvērts pamatkorpus 600', section: 'kitchen', kind: 'kitchen', options: kitchenBase(600, FINISHES.white, { doorCount: 0, shelfCount: 1 }), finish: FINISHES.white.label },

  // Corners
  { id: 'blind-corner-cabinet-900', name: 'Aklā stūra korpuss 900', section: 'kitchen', kind: 'kitchen', options: kitchenBase(900, FINISHES.white, { corner: true }), finish: FINISHES.white.label },
  { id: 'blind-corner-cabinet-1000', name: 'Aklā stūra korpuss 1000', section: 'kitchen', kind: 'kitchen', options: kitchenBase(1000, FINISHES.white, { corner: true }), finish: FINISHES.white.label },
  { id: 'corner-base-cabinet', name: 'Stūra pamatkorpus 900', section: 'kitchen', kind: 'kitchen', options: kitchenBase(900, FINISHES.white, { corner: true }), finish: FINISHES.white.label },

  // Islands and peninsulas
  { id: 'kitchen-island', name: 'Virtuves sala 1800', section: 'kitchen', kind: 'kitchen', options: kitchenBase(1800, FINISHES.white, { depth: 900, doorCount: 4, shelfCount: 2 }), finish: FINISHES.white.label },
  { id: 'kitchen-island-2400', name: 'Virtuves sala 2400', section: 'kitchen', kind: 'kitchen', options: kitchenBase(2400, FINISHES.white, { depth: 900, doorCount: 6, shelfCount: 2 }), finish: FINISHES.white.label },
  { id: 'kitchen-peninsula', name: 'Virtuves pussala 1200', section: 'kitchen', kind: 'kitchen', options: kitchenBase(1200, FINISHES.white, { depth: 700, doorCount: 2 }), finish: FINISHES.white.label },
  { id: 'breakfast-bar-cabinet', name: 'Brokastu bāra korpuss 1200', section: 'kitchen', kind: 'kitchen', options: kitchenBase(1200, FINISHES.white, { height: 1000, depth: 700, doorCount: 2 }), finish: FINISHES.white.label },

  // Base units on legs (no plinth)
  { id: 'base-cabinet-on-legs', name: 'Pamatkorpus 600 uz kājām — durvis', section: 'kitchen', kind: 'kitchen', options: kitchenOnLegs(600, FINISHES.white), finish: FINISHES.white.label },
  { id: 'drawer-base-cabinet-on-legs', name: 'Pamatkorpus 600 uz kājām — 3 atvilktnes', section: 'kitchen', kind: 'kitchen', options: kitchenOnLegs(600, FINISHES.white, { doorCount: 0, drawerCount: 3, shelfCount: 0 }), finish: FINISHES.white.label },
  { id: 'base-cabinet-with-drawer-on-legs', name: 'Pamatkorpus 600 uz kājām — atvilktne un durvis', section: 'kitchen', kind: 'kitchen', options: kitchenOnLegs(600, FINISHES.white, { doorCount: 1, drawerCount: 1, mixedFronts: true }), finish: FINISHES.white.label },
  { id: 'sink-base-cabinet-on-legs', name: 'Izlietnes korpuss 800 uz kājām', section: 'kitchen', kind: 'kitchen', options: kitchenOnLegs(800, FINISHES.white, { sinkCutout: 560, shelfCount: 0 }), finish: FINISHES.white.label },

  // Tall housings
  { id: 'tall-pantry-cabinet', name: 'Augstais korpuss 600 — 2100', section: 'kitchen', kind: 'kitchen', options: kitchenTall(600, FINISHES.white), finish: FINISHES.white.label },
  { id: 'tall-pantry-cabinet-450', name: 'Augstais korpuss 450 — 2100', section: 'kitchen', kind: 'kitchen', options: kitchenTall(450, FINISHES.white), finish: FINISHES.white.label },
  { id: 'tall-pantry-cabinet-300', name: 'Augstais korpuss 300 — 2100', section: 'kitchen', kind: 'kitchen', options: kitchenTall(300, FINISHES.white), finish: FINISHES.white.label },
  { id: 'tall-larder-cabinet', name: 'Virtuves pieliekamais 600 — 4 plaukti', section: 'kitchen', kind: 'kitchen', options: kitchenTall(600, FINISHES.white, { shelfCount: 4 }), finish: FINISHES.white.label },
  { id: 'tall-broom-cabinet', name: 'Slotu skapis 300', section: 'kitchen', kind: 'kitchen', options: kitchenTall(300, FINISHES.white, { shelfCount: 2, doorCount: 1 }), finish: FINISHES.white.label },
  { id: 'tall-broom-cabinet-450', name: 'Slotu skapis 450', section: 'kitchen', kind: 'kitchen', options: kitchenTall(450, FINISHES.white, { shelfCount: 2, doorCount: 1 }), finish: FINISHES.white.label },
  { id: 'wine-tower', name: 'Vīna tornis 300 — 8 plaukti', section: 'kitchen', kind: 'kitchen', options: kitchenTall(300, FINISHES.oak, { shelfCount: 8, doorCount: 0 }), finish: FINISHES.oak.label },
  { id: 'oven-housing', name: 'Cepeškrāsns korpuss 600', section: 'kitchen', kind: 'kitchen', options: kitchenTall(600, FINISHES.white, { niche: 'oven', shelfCount: 2 }), finish: FINISHES.white.label },
  { id: 'oven-and-microwave-housing', name: 'Cepeškrāsns un mikroviļņu korpuss 600', section: 'kitchen', kind: 'kitchen', options: kitchenTall(600, FINISHES.white, { niche: 'ovenMicrowave', shelfCount: 1 }), finish: FINISHES.white.label },
  { id: 'fridge-housing', name: 'Ledusskapja korpuss 600', section: 'kitchen', kind: 'kitchen', options: kitchenTall(600, FINISHES.white, { niche: 'fridge', shelfCount: 1, doorCount: 2 }), finish: FINISHES.white.label },
  { id: 'fridge-housing-700', name: 'Ledusskapja korpuss 700', section: 'kitchen', kind: 'kitchen', options: kitchenTall(700, FINISHES.white, { niche: 'fridge', shelfCount: 1, doorCount: 2 }), finish: FINISHES.white.label },

  // Wall units
  { id: 'wall-cabinet', name: 'Sienas skapis 600', section: 'kitchen', kind: 'cabinet', options: wallCabinet(600, FINISHES.white), finish: FINISHES.white.label },
  { id: 'wall-cabinet-300', name: 'Sienas skapis 300', section: 'kitchen', kind: 'cabinet', options: wallCabinet(300, FINISHES.white), finish: FINISHES.white.label },
  { id: 'wall-cabinet-400', name: 'Sienas skapis 400', section: 'kitchen', kind: 'cabinet', options: wallCabinet(400, FINISHES.white), finish: FINISHES.white.label },
  { id: 'wall-cabinet-500', name: 'Sienas skapis 500', section: 'kitchen', kind: 'cabinet', options: wallCabinet(500, FINISHES.white), finish: FINISHES.white.label },
  { id: 'wall-cabinet-800', name: 'Sienas skapis 800', section: 'kitchen', kind: 'cabinet', options: wallCabinet(800, FINISHES.white), finish: FINISHES.white.label },
  { id: 'wall-cabinet-900', name: 'Sienas skapis 900', section: 'kitchen', kind: 'cabinet', options: wallCabinet(900, FINISHES.white), finish: FINISHES.white.label },
  { id: 'wall-cabinet-1000', name: 'Sienas skapis 1000', section: 'kitchen', kind: 'cabinet', options: wallCabinet(1000, FINISHES.white), finish: FINISHES.white.label },
  { id: 'wall-cabinet-1200', name: 'Sienas skapis 1200', section: 'kitchen', kind: 'cabinet', options: wallCabinet(1200, FINISHES.white), finish: FINISHES.white.label },
  { id: 'wall-cabinet-h600', name: 'Sienas skapis 600 — augstums 600', section: 'kitchen', kind: 'cabinet', options: wallCabinet(600, FINISHES.white, { height: 600 }), finish: FINISHES.white.label },
  { id: 'wall-cabinet-glass-doors', name: 'Sienas skapis 800 — stikla durvis', section: 'kitchen', kind: 'cabinet', options: wallCabinet(800, FINISHES.white, { glassDoors: true }), finish: FINISHES.white.label },
  { id: 'wall-cabinet-lift-up-door', name: 'Sienas skapis 600 — paceļamās durvis', section: 'kitchen', kind: 'cabinet', options: wallCabinet(600, FINISHES.white, { height: 360, shelfCount: 0, liftSystem: 'aventosHK' }), finish: FINISHES.white.label },
  { id: 'wall-cabinet-lift-up-door-900', name: 'Sienas skapis 900 — paceļamās durvis', section: 'kitchen', kind: 'cabinet', options: wallCabinet(900, FINISHES.white, { height: 360, shelfCount: 0, liftSystem: 'aventosHK' }), finish: FINISHES.white.label },
  { id: 'wall-cabinet-lift-up-h600', name: 'Sienas skapis 600 — paceļamās durvis 600', section: 'kitchen', kind: 'cabinet', options: wallCabinet(600, FINISHES.white, { height: 600, shelfCount: 0, liftSystem: 'aventosHK' }), finish: FINISHES.white.label },
  { id: 'open-wall-cabinet', name: 'Atvērts sienas skapis 600', section: 'kitchen', kind: 'cabinet', options: wallCabinet(600, FINISHES.white, { doorCount: 0, shelfCount: 2 }), finish: FINISHES.white.label },
  { id: 'wall-plate-rack', name: 'Šķīvju plaukts 600', section: 'kitchen', kind: 'cabinet', options: wallCabinet(600, FINISHES.white, { doorCount: 0, shelfCount: 3, depth: 300 }), finish: FINISHES.white.label },
  { id: 'wall-wine-rack', name: 'Vīna plaukts pie sienas 600', section: 'kitchen', kind: 'cabinet', options: wallCabinet(600, FINISHES.oak, { doorCount: 0, shelfCount: 5, depth: 300 }), finish: FINISHES.oak.label },
  { id: 'wall-corner-cabinet', name: 'Stūra sienas skapis 600', section: 'kitchen', kind: 'cabinet', options: wallCabinet(600, FINISHES.white, { corner: true }), finish: FINISHES.white.label },
  { id: 'wall-bridging-cabinet', name: 'Savienojošais sienas skapis 600 — 360', section: 'kitchen', kind: 'cabinet', options: wallCabinet(600, FINISHES.white, { height: 360 }), finish: FINISHES.white.label },
  { id: 'hood-cabinet', name: 'Nosūcēja skapis 600 — 360', section: 'kitchen', kind: 'cabinet', options: wallCabinet(600, FINISHES.white, { height: 360, doorCount: 2, shelfCount: 0 }), finish: FINISHES.white.label },

  // Kitchen runs with wall cabinets above
  { id: 'kitchen-run-white', name: 'Virtuves komplekts 2400 — balts', section: 'kitchen', kind: 'kitchen', options: kitchenBase(2400, FINISHES.white, { doorCount: 4, upperHeight: 720, upperDepth: 350, upperShelfCount: 1, upperDoorCount: 4, upperGap: 550 }), finish: FINISHES.white.label },
  { id: 'kitchen-run-oak', name: 'Virtuves komplekts 2400 — ozols', section: 'kitchen', kind: 'kitchen', options: kitchenBase(2400, FINISHES.oak, { doorCount: 4, upperHeight: 720, upperDepth: 350, upperShelfCount: 1, upperDoorCount: 4, upperGap: 550 }), finish: FINISHES.oak.label },
  { id: 'kitchen-run-classic', name: 'Virtuves komplekts 2400 — klasika', section: 'kitchen', kind: 'kitchen', options: kitchenBase(2400, FINISHES.classic, { ...HANDLE_CLASSIC, doorCount: 4, upperHeight: 720, upperDepth: 350, upperShelfCount: 1, upperDoorCount: 4, upperGap: 550 }), finish: FINISHES.classic.label },
  { id: 'kitchen-run-hpl', name: 'Virtuves komplekts 2400 — HPL', section: 'kitchen', kind: 'kitchen', options: kitchenBase(2400, FINISHES.concrete, { doorCount: 4, upperHeight: 720, upperDepth: 350, upperShelfCount: 1, upperDoorCount: 4, upperGap: 550 }), finish: FINISHES.concrete.label },

  // Material variants of the everyday unit
  { id: 'base-cabinet-oak', name: 'Pamatkorpus 600 — ozols', section: 'kitchen', kind: 'kitchen', options: kitchenBase(600, FINISHES.oak), finish: FINISHES.oak.label },
  { id: 'base-cabinet-grey', name: 'Pamatkorpus 600 — pelēks matēts', section: 'kitchen', kind: 'kitchen', options: kitchenBase(600, FINISHES.grey), finish: FINISHES.grey.label },
  { id: 'base-cabinet-hpl', name: 'Pamatkorpus 600 — HPL betons', section: 'kitchen', kind: 'kitchen', options: kitchenBase(600, FINISHES.concrete), finish: FINISHES.concrete.label },
  { id: 'base-cabinet-classic', name: 'Pamatkorpus 600 — klasika', section: 'kitchen', kind: 'kitchen', options: kitchenBase(600, FINISHES.classic, { ...HANDLE_CLASSIC }), finish: FINISHES.classic.label },
  { id: 'drawer-base-cabinet-oak', name: 'Pamatkorpus 600 — 3 atvilktnes, ozols', section: 'kitchen', kind: 'kitchen', options: kitchenBase(600, FINISHES.oak, { doorCount: 0, drawerCount: 3, shelfCount: 0 }), finish: FINISHES.oak.label },
  { id: 'wall-cabinet-oak', name: 'Sienas skapis 600 — ozols', section: 'kitchen', kind: 'cabinet', options: wallCabinet(600, FINISHES.oak), finish: FINISHES.oak.label },
  { id: 'tall-pantry-cabinet-oak', name: 'Augstais korpuss 600 — ozols', section: 'kitchen', kind: 'kitchen', options: kitchenTall(600, FINISHES.oak), finish: FINISHES.oak.label },
  { id: 'kitchen-island-oak', name: 'Virtuves sala 1800 — ozols', section: 'kitchen', kind: 'kitchen', options: kitchenBase(1800, FINISHES.oak, { depth: 900, doorCount: 4, shelfCount: 2 }), finish: FINISHES.oak.label },
]

// ————————————————————————————————————————————————————————————————————————————
// Living room
// ————————————————————————————————————————————————————————————————————————————

const livingCabinet = (width: number, height: number, depth: number, finish: Finish, extra: Partial<ProjectOptions> = {}): Partial<ProjectOptions> => uprightHandleForLowLegs({
  ...PANEL, ...finishOptions(finish), ...HANDLE_MODERN,
  width, height, depth, shelfCount: 2, doorCount: width > 1300 ? 4 : width > 700 ? 2 : 1, drawerCount: 0,
  plinthHeight: 80, legHeight: 80, edgeThickness: 1,
  ...extra,
})

const tvUnit = (width: number, finish: Finish, extra: Partial<ProjectOptions> = {}): Partial<ProjectOptions> => ({
  ...livingCabinet(width, 450, 438, finish, { shelfCount: 1, doorCount: 3, legHeight: 0, plinthHeight: 0 }),
  ...extra,
})

const openShelving = (width: number, height: number, depth: number, finish: Finish, extra: Partial<ProjectOptions> = {}): Partial<ProjectOptions> => ({
  ...PANEL, ...finishOptions(finish),
  width, height, depth, shelfCount: 4, doorCount: 0, drawerCount: 0, plinthHeight: 0, legHeight: 0,
  ...extra,
})

const tableBase = (width: number, height: number, depth: number, finish: Finish, extra: Partial<ProjectOptions> = {}): Partial<ProjectOptions> => ({
  width, height, depth, thickness: 28, ...finishOptions(finish),
  backThickness: 0, doorThickness: 0, shelfCount: 0, doorCount: 0, drawerCount: 0,
  plinthHeight: 0, legHeight: 0, edgeThickness: 2,
  ...extra,
})

const LIVING: CatalogEntry[] = [
  { id: 'sideboard', name: 'Plašais skapis 1600 — 3 durvis', section: 'living', kind: 'cabinet', options: livingCabinet(1600, 850, 488, FINISHES.white, { shelfCount: 2, doorCount: 3 }), finish: FINISHES.white.label },
  { id: 'sideboard-1200', name: 'Plašais skapis 1200', section: 'living', kind: 'cabinet', options: livingCabinet(1200, 850, 458, FINISHES.white, { shelfCount: 2, doorCount: 2 }), finish: FINISHES.white.label },
  { id: 'sideboard-oak', name: 'Plašais skapis 1600 — ozols', section: 'living', kind: 'cabinet', options: livingCabinet(1600, 850, 488, FINISHES.oak, { shelfCount: 2, doorCount: 3 }), finish: FINISHES.oak.label },
  { id: 'sideboard-classic', name: 'Plašais skapis 1600 — klasisks', section: 'living', kind: 'cabinet', options: livingCabinet(1600, 850, 488, FINISHES.classic, { ...HANDLE_CLASSIC, shelfCount: 2, doorCount: 3 }), finish: FINISHES.classic.label },
  { id: 'retro-sideboard', name: 'Retro kumode 1500 — uz kājām, valrieksts', section: 'living', kind: 'cabinet', options: livingCabinet(1500, 750, 450, FINISHES.walnut, { shelfCount: 1, doorCount: 3, plinthHeight: 0, legHeight: 150 }), finish: FINISHES.walnut.label },
  { id: 'highboard', name: 'Augstais skapis 1000', section: 'living', kind: 'cabinet', options: livingCabinet(1000, 1400, 458, FINISHES.white, { shelfCount: 3, doorCount: 2 }), finish: FINISHES.white.label },
  { id: 'tv-stand', name: 'TV skapis 1600', section: 'living', kind: 'tvStand', options: tvUnit(1600, FINISHES.white), finish: FINISHES.white.label },
  { id: 'tv-stand-1200', name: 'TV skapis 1200', section: 'living', kind: 'tvStand', options: tvUnit(1200, FINISHES.white), finish: FINISHES.white.label },
  { id: 'tv-stand-1800', name: 'TV skapis 1800', section: 'living', kind: 'tvStand', options: tvUnit(1800, FINISHES.white), finish: FINISHES.white.label },
  { id: 'tv-stand-oak', name: 'TV skapis 1600 — ozols', section: 'living', kind: 'tvStand', options: tvUnit(1600, FINISHES.oak), finish: FINISHES.oak.label },
  { id: 'tv-stand-classic', name: 'TV skapis 1600 — klasisks', section: 'living', kind: 'tvStand', options: tvUnit(1600, FINISHES.classic, { ...HANDLE_CLASSIC }), finish: FINISHES.classic.label },
  { id: 'tv-stand-on-legs', name: 'TV skapis 1600 uz kājām', section: 'living', kind: 'tvStand', options: srcTvLegs(), finish: FINISHES.oak.label },
  { id: 'wall-mounted-tv-unit', name: 'TV skapis pie sienas 1600', section: 'living', kind: 'tvStand', options: { ...tvUnit(1600, FINISHES.white), mount: 'wall' }, finish: FINISHES.white.label },
  { id: 'media-wall', name: 'Dzīvojamās istabas siena 2400', section: 'living', kind: 'builtIn', options: { ...livingCabinet(2400, 2000, 458, FINISHES.white, { shelfCount: 4, doorCount: 4 }), plinthHeight: 100, legHeight: 100 }, finish: FINISHES.white.label },
  { id: 'bookcase', name: 'Plauktu skapis 900 — 5 plaukti', section: 'living', kind: 'bookcase', options: { ...openShelving(900, 1800, 300, FINISHES.white), shelfCount: 5 }, finish: FINISHES.white.label },
  { id: 'bookcase-1200', name: 'Plauktu skapis 1200 — 5 plaukti', section: 'living', kind: 'bookcase', options: { ...openShelving(1200, 2000, 320, FINISHES.white), shelfCount: 5 }, finish: FINISHES.white.label },
  { id: 'bookcase-oak', name: 'Plauktu skapis 900 — ozols', section: 'living', kind: 'bookcase', options: { ...openShelving(900, 1800, 300, FINISHES.oak), shelfCount: 5 }, finish: FINISHES.oak.label },
  { id: 'bookcase-with-doors', name: 'Plauktu skapis 800 — durvis', section: 'living', kind: 'cabinet', options: livingCabinet(800, 2000, 388, FINISHES.white, { shelfCount: 5 }), finish: FINISHES.white.label },
  { id: 'display-cabinet', name: 'Vitrīna 800 — stikla durvis', section: 'living', kind: 'cabinet', options: livingCabinet(800, 1800, 438, FINISHES.white, { shelfCount: 4, doorCount: 2, glassDoors: true }), finish: FINISHES.white.label },
  { id: 'display-cabinet-oak', name: 'Vitrīna 900 — ozols', section: 'living', kind: 'cabinet', options: livingCabinet(900, 1800, 438, FINISHES.oak, { shelfCount: 4, doorCount: 2, glassDoors: true }), finish: FINISHES.oak.label },
  { id: 'cube-shelving', name: 'Kubu plaukti 1470', section: 'living', kind: 'shelving', options: openShelving(1470, 1470, 390, FINISHES.white, { columns: 3, shelfCount: 3 }), finish: FINISHES.white.label },
  { id: 'shelving-800', name: 'Atvērti plaukti 800', section: 'living', kind: 'shelving', options: openShelving(800, 1800, 320, FINISHES.white, { shelfCount: 4 }), finish: FINISHES.white.label },
  { id: 'open-wall-shelf', name: 'Atvērts sienas plaukts 800', section: 'living', kind: 'shelving', options: openShelving(800, 600, 240, FINISHES.white, { shelfCount: 1, mount: 'wall' }), finish: FINISHES.white.label },
  { id: 'loft-shelving', name: 'Bēniņu plaukti 1000', section: 'living', kind: 'shelving', options: openShelving(1000, 1800, 350, FINISHES.white, { columns: 2, shelfCount: 4 }), finish: FINISHES.white.label },
  { id: 'room-divider', name: 'Istabas sadalītājs 1200', section: 'living', kind: 'shelving', options: openShelving(1200, 1800, 350, FINISHES.oak, { columns: 2, shelfCount: 4, backThickness: 0 }), finish: FINISHES.oak.label },
  { id: 'wine-rack', name: 'Vīna plaukts 600', section: 'living', kind: 'shelving', options: openShelving(600, 1200, 300, FINISHES.oak, { columns: 1, shelfCount: 6 }), finish: FINISHES.oak.label },
  { id: 'bar-cabinet', name: 'Bāra skapis 800', section: 'living', kind: 'cabinet', options: livingCabinet(800, 1300, 438, FINISHES.walnut, { shelfCount: 2 }), finish: FINISHES.walnut.label },
  { id: 'coffee-table', name: 'Kafijas galdiņš 1100', section: 'living', kind: 'coffee', options: tableBase(1100, 450, 600, FINISHES.oak), finish: FINISHES.oak.label },
  { id: 'coffee-table-1200', name: 'Kafijas galdiņš 1200', section: 'living', kind: 'coffee', options: tableBase(1200, 450, 600, FINISHES.white), finish: FINISHES.white.label },
  { id: 'round-coffee-table', name: 'Apaļš kafijas galdiņš 800', section: 'living', kind: 'coffee', options: tableBase(800, 420, 800, FINISHES.oak, { topShape: 'round' }), finish: FINISHES.oak.label },
  { id: 'coffee-table-with-drawer', name: 'Kafijas galdiņš 1100 — atvilktne', section: 'living', kind: 'coffee', options: tableBase(1100, 450, 638, FINISHES.oak, { drawerCount: 1 }), finish: FINISHES.oak.label },
  { id: 'side-table', name: 'Blakusgaldiņš 450', section: 'living', kind: 'table', options: tableBase(450, 550, 400, FINISHES.oak), finish: FINISHES.oak.label },
  { id: 'console-table', name: 'Konsoles galds 1100', section: 'living', kind: 'table', options: tableBase(1100, 800, 350, FINISHES.oak), finish: FINISHES.oak.label },
]

/** A TV stand lifted on four legs; declared after the helper so the finish reads better. */
function srcTvLegs(): Partial<ProjectOptions> {
  return { ...livingCabinet(1600, 550, 438, FINISHES.oak, { shelfCount: 1, doorCount: 3 }), plinthHeight: 0, legHeight: 120 }
}

// ————————————————————————————————————————————————————————————————————————————
// Bedroom
// ————————————————————————————————————————————————————————————————————————————

const chestOfDrawers = (width: number, height: number, depth: number, drawers: number, finish: Finish, extra: Partial<ProjectOptions> = {}): Partial<ProjectOptions> => ({
  ...PANEL, ...finishOptions(finish), ...HANDLE_MODERN,
  width, height, depth, shelfCount: 0, doorCount: 0, drawerCount: drawers,
  plinthHeight: 0, legHeight: 60, edgeThickness: 1,
  ...extra,
})

const bedFrame = (width: number, height: number, depth: number, finish: Finish, extra: Partial<ProjectOptions> = {}): Partial<ProjectOptions> => ({
  ...PANEL, ...finishOptions(finish),
  width, height, depth, shelfCount: 0, doorCount: 0, drawerCount: 0,
  plinthHeight: 0, legHeight: 0, backThickness: 0, doorThickness: 0,
  ...extra,
})

const BEDROOM: CatalogEntry[] = [
  { id: 'bed', name: 'Gulta 1600', section: 'bedroom', kind: 'bed', options: bedFrame(1600, 1000, 2050, FINISHES.white), finish: FINISHES.white.label },
  { id: 'bed-1400', name: 'Gulta 1400', section: 'bedroom', kind: 'bed', options: bedFrame(1400, 1000, 2050, FINISHES.white), finish: FINISHES.white.label },
  { id: 'bed-1800', name: 'Gulta 1800', section: 'bedroom', kind: 'bed', options: bedFrame(1800, 1100, 2100, FINISHES.white), finish: FINISHES.white.label },
  { id: 'single-bed', name: 'Vienvietīga gulta 900', section: 'bedroom', kind: 'bed', options: bedFrame(900, 900, 2050, FINISHES.white), finish: FINISHES.white.label },
  { id: 'bed-with-drawers', name: 'Gulta 1600 — atvilktnes', section: 'bedroom', kind: 'bed', options: bedFrame(1600, 1000, 2050, FINISHES.white, { underbedDrawers: 2 }), finish: FINISHES.white.label },
  { id: 'bed-oak', name: 'Gulta 1600 — ozols', section: 'bedroom', kind: 'bed', options: bedFrame(1600, 1000, 2050, FINISHES.oak), finish: FINISHES.oak.label },
  { id: 'bed-pine', name: 'Gulta 1400 — priede', section: 'bedroom', kind: 'bed', options: bedFrame(1400, 1000, 2050, FINISHES.pine), finish: FINISHES.pine.label },
  { id: 'bed-classic', name: 'Gulta 1600 — klasiska', section: 'bedroom', kind: 'bed', options: bedFrame(1600, 1000, 2050, FINISHES.classic), finish: FINISHES.classic.label },
  { id: 'chest-of-drawers', name: 'Kumode 800 — 3 atvilktnes', section: 'bedroom', kind: 'chest', options: chestOfDrawers(800, 900, 488, 3, FINISHES.white), finish: FINISHES.white.label },
  { id: 'dresser', name: 'Kumode 1400 — 4 atvilktnes', section: 'bedroom', kind: 'chest', options: chestOfDrawers(1400, 800, 518, 4, FINISHES.white), finish: FINISHES.white.label },
  { id: 'chest-1000', name: 'Kumode 1000 — 4 atvilktnes', section: 'bedroom', kind: 'chest', options: chestOfDrawers(1000, 950, 488, 4, FINISHES.white), finish: FINISHES.white.label },
  { id: 'tall-chest-of-drawers', name: 'Augsta kumode 600 — 4 atvilktnes', section: 'bedroom', kind: 'chest', options: chestOfDrawers(600, 1300, 488, 4, FINISHES.white), finish: FINISHES.white.label },
  { id: 'chest-oak', name: 'Kumode 800 — ozols', section: 'bedroom', kind: 'chest', options: chestOfDrawers(800, 900, 488, 3, FINISHES.oak), finish: FINISHES.oak.label },
  { id: 'chest-classic', name: 'Kumode 900 — klasiska', section: 'bedroom', kind: 'chest', options: chestOfDrawers(900, 900, 488, 3, FINISHES.classic, { ...HANDLE_CLASSIC }), finish: FINISHES.classic.label },
  { id: 'nightstand', name: 'Naktsgaldiņš 450 — 2 atvilktnes', section: 'bedroom', kind: 'bedside', options: chestOfDrawers(450, 550, 438, 2, FINISHES.white, { legHeight: 40 }), finish: FINISHES.white.label },
  { id: 'nightstand-oak', name: 'Naktsgaldiņš 450 — ozols', section: 'bedroom', kind: 'bedside', options: chestOfDrawers(450, 550, 438, 2, FINISHES.oak, { legHeight: 40 }), finish: FINISHES.oak.label },
  { id: 'nightstand-open', name: 'Naktsgaldiņš 450 — atvērts plaukts', section: 'bedroom', kind: 'bedside', options: chestOfDrawers(450, 550, 438, 0, FINISHES.white, { shelfCount: 1, legHeight: 40 }), finish: FINISHES.white.label },
  { id: 'wall-mounted-nightstand', name: 'Naktsgaldiņš pie sienas 450', section: 'bedroom', kind: 'bedside', options: chestOfDrawers(450, 320, 388, 1, FINISHES.white, { mount: 'wall', legHeight: 0 }), finish: FINISHES.white.label },
  { id: 'dressing-table', name: 'Tualetes galdiņš 1000', section: 'bedroom', kind: 'desk', options: tableBase(1000, 750, 488, FINISHES.white, { drawerCount: 1 }), finish: FINISHES.white.label },
  { id: 'dressing-table-oak', name: 'Tualetes galdiņš 1000 — ozols', section: 'bedroom', kind: 'desk', options: tableBase(1000, 750, 488, FINISHES.oak, { drawerCount: 1 }), finish: FINISHES.oak.label },
  { id: 'storage-bench', name: 'Uzglabāšanas sols 1000', section: 'bedroom', kind: 'bench', options: { width: 1000, height: 450, depth: 400, thickness: 18, material: 'melamine', backThickness: 0, doorThickness: 0, shelfCount: 0, doorCount: 0, drawerCount: 0, plinthHeight: 0, legHeight: 0, edgeThickness: 1, lowerShelf: true }, finish: FINISHES.white.label },
]

// ————————————————————————————————————————————————————————————————————————————
// Wardrobes
// ————————————————————————————————————————————————————————————————————————————

// A hanging wardrobe carries no middle shelves: the space under the rod is
// what a long coat, a raincoat or a dress needs.
const wardrobeUnit = (width: number, finish: Finish, extra: Partial<ProjectOptions> = {}): Partial<ProjectOptions> => ({
  ...PANEL, ...finishOptions(finish), ...HANDLE_MODERN,
  width, height: 2200, depth: 580, shelfCount: 0, doorCount: width > 1350 ? 4 : width > 700 ? 2 : 1,
  drawerCount: 0, plinthHeight: 80, legHeight: 80, edgeThickness: 1.5, hangingRail: true,
  ...extra,
})

const WARDROBES: CatalogEntry[] = [
  { id: 'wardrobe', name: 'Drēbju skapis 1200 — 2 durvis', section: 'wardrobes', kind: 'wardrobe', options: wardrobeUnit(1200, FINISHES.white), finish: FINISHES.white.label },
  { id: 'single-door-wardrobe', name: 'Drēbju skapis 600 — vienas durvis', section: 'wardrobes', kind: 'wardrobe', options: wardrobeUnit(600, FINISHES.white, { height: 2100, doorCount: 1 }), finish: FINISHES.white.label },
  { id: 'three-door-wardrobe', name: 'Drēbju skapis 1500 — 3 durvis', section: 'wardrobes', kind: 'wardrobe', options: wardrobeUnit(1500, FINISHES.white, { doorCount: 3 }), finish: FINISHES.white.label },
  // A 2000 mm wardrobe is split by a middle side and carries two rods in each
  // half: shirts and jackets on the upper one, long coats on the lower one.
  { id: 'four-door-wardrobe', name: 'Drēbju skapis 2000 — 4 durvis', section: 'wardrobes', kind: 'wardrobe', options: wardrobeUnit(2000, FINISHES.white, { height: 2300, doorCount: 4, hangingRailRows: 2 }), finish: FINISHES.white.label },
  { id: 'sliding-wardrobe', name: 'Drēbju skapis 1800 — bīdāmās durvis', section: 'wardrobes', kind: 'wardrobe', options: wardrobeUnit(1800, FINISHES.white, { height: 2400, depth: 650, doorStyle: 'sliding', doorCount: 2 }), finish: FINISHES.white.label },
  { id: 'sliding-wardrobe-2400', name: 'Drēbju skapis 2400 — bīdāmās durvis', section: 'wardrobes', kind: 'wardrobe', options: wardrobeUnit(2400, FINISHES.white, { height: 2400, depth: 650, doorStyle: 'sliding', doorCount: 3 }), finish: FINISHES.white.label },
  { id: 'open-wardrobe', name: 'Atvērts drēbju skapis 1000', section: 'wardrobes', kind: 'wardrobe', options: wardrobeUnit(1000, FINISHES.white, { doorCount: 0, depth: 500, shelfCount: 4 }), finish: FINISHES.white.label },
  { id: 'wardrobe-with-top-cabinets', name: 'Drēbju skapis 1200 — augšējās durvis', section: 'wardrobes', kind: 'wardrobe', options: wardrobeUnit(1200, FINISHES.white, { height: 2400, topCabinetHeight: 400 }), finish: FINISHES.white.label },
  { id: 'corner-wardrobe', name: 'Stūra drēbju skapis 900', section: 'wardrobes', kind: 'wardrobe', options: wardrobeUnit(900, FINISHES.white, { doorCount: 1, corner: true, doorStyle: 'hinged' }), finish: FINISHES.white.label },
  { id: 'wardrobe-oak', name: 'Drēbju skapis 1200 — ozols', section: 'wardrobes', kind: 'wardrobe', options: wardrobeUnit(1200, FINISHES.oak), finish: FINISHES.oak.label },
  { id: 'wardrobe-classic', name: 'Drēbju skapis 1200 — klasika', section: 'wardrobes', kind: 'wardrobe', options: wardrobeUnit(1200, FINISHES.classic, { ...HANDLE_CLASSIC }), finish: FINISHES.classic.label },
  { id: 'wardrobe-pine', name: 'Drēbju skapis 1000 — priede', section: 'wardrobes', kind: 'wardrobe', options: wardrobeUnit(1000, FINISHES.pine), finish: FINISHES.pine.label },
  { id: 'linen-cabinet', name: 'Veļas skapis 900', section: 'wardrobes', kind: 'cabinet', options: livingCabinet(900, 2000, 488, FINISHES.white, { shelfCount: 5 }), finish: FINISHES.white.label },
  { id: 'utility-cabinet', name: 'Saimniecības skapis 900', section: 'wardrobes', kind: 'cabinet', options: livingCabinet(900, 2000, 638, FINISHES.white, { shelfCount: 4, hangingRail: true }), finish: FINISHES.white.label },
  { id: 'sliding-door-cabinet', name: 'Skapis 1200 — bīdāmās durvis', section: 'wardrobes', kind: 'cabinet', options: livingCabinet(1200, 750, 478, FINISHES.white, { doorStyle: 'sliding', shelfCount: 1 }), finish: FINISHES.white.label },
]

// ————————————————————————————————————————————————————————————————————————————
// Hallway
// ————————————————————————————————————————————————————————————————————————————

const HALLWAY: CatalogEntry[] = [
  { id: 'hallway-unit', name: 'Priekšnama skapis 1000', section: 'hallway', kind: 'hallway', options: livingCabinet(1000, 2000, 488, FINISHES.white, { shelfCount: 3, hangingRail: true, edgeThickness: 1.5 }), finish: FINISHES.white.label },
  { id: 'hallway-unit-800', name: 'Priekšnama skapis 800', section: 'hallway', kind: 'hallway', options: livingCabinet(800, 1900, 438, FINISHES.white, { shelfCount: 2, hangingRail: true, edgeThickness: 1.5 }), finish: FINISHES.white.label },
  { id: 'shoe-cabinet', name: 'Apavu skapis 800 — 2 durvis', section: 'hallway', kind: 'shoe', options: livingCabinet(800, 780, 350, FINISHES.white, { shelfCount: 3, plinthHeight: 60, legHeight: 60 }), finish: FINISHES.white.label },
  { id: 'shoe-cabinet-tall', name: 'Apavu skapis 1000 — augsts', section: 'hallway', kind: 'shoe', options: livingCabinet(1000, 1200, 380, FINISHES.white, { shelfCount: 5, plinthHeight: 60, legHeight: 60 }), finish: FINISHES.white.label },
  { id: 'coat-rack', name: 'Drēbju pakaramais 1000', section: 'hallway', kind: 'hallway', options: livingCabinet(1000, 2000, 250, FINISHES.white, { doorCount: 0, shelfCount: 1, plinthHeight: 0, legHeight: 0, hangingRail: true }), finish: FINISHES.white.label },
  { id: 'shoe-bench', name: 'Apavu sols 800', section: 'hallway', kind: 'bench', options: { width: 800, height: 480, depth: 320, thickness: 18, material: 'melamine', backThickness: 0, doorThickness: 0, shelfCount: 0, doorCount: 0, drawerCount: 0, plinthHeight: 0, legHeight: 0, edgeThickness: 1, lowerShelf: true }, finish: FINISHES.white.label },
  { id: 'shoe-rack', name: 'Apavu plaukts 800', section: 'hallway', kind: 'shelving', options: openShelving(800, 600, 300, FINISHES.white, { shelfCount: 3 }), finish: FINISHES.white.label },
  { id: 'hallway-mirror-cabinet', name: 'Spoguļskapis 600 — priekšnamam', section: 'hallway', kind: 'cabinet', options: wallCabinet(600, FINISHES.white, { doorMaterial: 'mirror' }), finish: FINISHES.white.label },
]

// ————————————————————————————————————————————————————————————————————————————
// Bathroom
// ————————————————————————————————————————————————————————————————————————————

const vanityUnit = (width: number, finish: Finish, extra: Partial<ProjectOptions> = {}): Partial<ProjectOptions> => ({
  ...livingCabinet(width, 812, 480, finish, {
    shelfCount: 1, plinthHeight: 0, legHeight: 100, worktop: true, worktopThickness: 38,
    basinCutout: Math.max(300, Math.min(420, width - 200)), edgeThickness: 1,
  }),
  ...extra,
})

const BATHROOM: CatalogEntry[] = [
  { id: 'bathroom-vanity-unit', name: 'Vannas istabas skapis 800', section: 'bathroom', kind: 'cabinet', options: vanityUnit(800, FINISHES.white), finish: FINISHES.white.label },
  { id: 'vanity-600', name: 'Vannas istabas skapis 600', section: 'bathroom', kind: 'cabinet', options: vanityUnit(600, FINISHES.white), finish: FINISHES.white.label },
  { id: 'vanity-1000', name: 'Vannas istabas skapis 1000', section: 'bathroom', kind: 'cabinet', options: vanityUnit(1000, FINISHES.white, { doorCount: 2 }), finish: FINISHES.white.label },
  { id: 'vanity-oak', name: 'Vannas istabas skapis 800 — ozols', section: 'bathroom', kind: 'cabinet', options: vanityUnit(800, FINISHES.oak), finish: FINISHES.oak.label },
  { id: 'bathroom-tall-cabinet', name: 'Vannas istabas augstais skapis 400', section: 'bathroom', kind: 'cabinet', options: livingCabinet(400, 1800, 358, FINISHES.white, { shelfCount: 4, doorCount: 1 }), finish: FINISHES.white.label },
  { id: 'mirror-cabinet', name: 'Spoguļskapis 600', section: 'bathroom', kind: 'cabinet', options: wallCabinet(600, FINISHES.white, { height: 700, shelfCount: 2, doorMaterial: 'mirror' }), finish: FINISHES.white.label },
  { id: 'mirror-cabinet-800', name: 'Spoguļskapis 800', section: 'bathroom', kind: 'cabinet', options: wallCabinet(800, FINISHES.white, { height: 700, shelfCount: 2, doorMaterial: 'mirror' }), finish: FINISHES.white.label },
  { id: 'laundry-wall-cabinet', name: 'Veļas sienas skapis 600', section: 'bathroom', kind: 'cabinet', options: wallCabinet(600, FINISHES.white, { height: 700, depth: 288 }), finish: FINISHES.white.label },
  { id: 'washing-machine-cabinet', name: 'Veļas mašīnas skapis 700', section: 'bathroom', kind: 'cabinet', options: livingCabinet(700, 2100, 688, FINISHES.white, { niche: 'washer', doorCount: 1, shelfCount: 2, topCabinetHeight: 500 }), finish: FINISHES.white.label },
  { id: 'towel-shelf', name: 'Dvielu plaukts 600', section: 'bathroom', kind: 'shelving', options: openShelving(600, 500, 240, FINISHES.white, { shelfCount: 2, mount: 'wall' }), finish: FINISHES.white.label },
]

// ————————————————————————————————————————————————————————————————————————————
// Office
// ————————————————————————————————————————————————————————————————————————————

const deskUnit = (width: number, depth: number, finish: Finish, extra: Partial<ProjectOptions> = {}): Partial<ProjectOptions> =>
  tableBase(width, 750, depth, finish, { drawerCount: 1, ...extra })

const OFFICE: CatalogEntry[] = [
  { id: 'writing-desk', name: 'Rakstāmgalds 1200 — atvilktne', section: 'office', kind: 'desk', options: deskUnit(1200, 626, FINISHES.oak), finish: FINISHES.oak.label },
  { id: 'desk-1400', name: 'Rakstāmgalds 1400 — atvilktne', section: 'office', kind: 'desk', options: deskUnit(1400, 700, FINISHES.oak), finish: FINISHES.oak.label },
  { id: 'office-desk-1600', name: 'Biroja galds 1600', section: 'office', kind: 'desk', options: deskUnit(1600, 700, FINISHES.white), finish: FINISHES.white.label },
  { id: 'computer-desk', name: 'Datorgalds 1400 — aizmugures panelis', section: 'office', kind: 'desk', options: { ...deskUnit(1400, 700, FINISHES.white, { modesty: true }), drawerCount: 0 }, finish: FINISHES.white.label },
  { id: 'corner-desk', name: 'Stūra galds 1400', section: 'office', kind: 'desk', options: tableBase(1400, 750, 1200, FINISHES.white, { corner: true, drawerCount: 0 }), finish: FINISHES.white.label },
  { id: 'desk-with-hutch', name: 'Rakstāmgalds 1200 — uzliktnis', section: 'office', kind: 'desk', options: tableBase(1200, 750, 600, FINISHES.oak, { hutch: true }), finish: FINISHES.oak.label },
  { id: 'filing-cabinet', name: 'Kartotēka 420 — 3 atvilktnes', section: 'office', kind: 'chest', options: chestOfDrawers(420, 650, 538, 3, FINISHES.white, { legHeight: 0, plinthHeight: 60 }), finish: FINISHES.white.label },
  { id: 'office-cabinet', name: 'Biroja skapis 800', section: 'office', kind: 'cabinet', options: livingCabinet(800, 1900, 438, FINISHES.white, { shelfCount: 4 }), finish: FINISHES.white.label },
  { id: 'low-office-cabinet', name: 'Zemais biroja skapis 800', section: 'office', kind: 'cabinet', options: livingCabinet(800, 750, 438, FINISHES.white, { shelfCount: 1, plinthHeight: 0, legHeight: 60 }), finish: FINISHES.white.label },
  { id: 'office-bookcase', name: 'Biroja plauktu skapis 900', section: 'office', kind: 'bookcase', options: { ...openShelving(900, 2000, 320, FINISHES.white), shelfCount: 6 }, finish: FINISHES.white.label },
]

// ————————————————————————————————————————————————————————————————————————————
// Dining
// ————————————————————————————————————————————————————————————————————————————

const DINING: CatalogEntry[] = [
  { id: 'dining-table', name: 'Ēdamgalds 1400', section: 'dining', kind: 'table', options: tableBase(1400, 750, 800, FINISHES.oak), finish: FINISHES.oak.label },
  { id: 'dining-table-1600', name: 'Ēdamgalds 1600', section: 'dining', kind: 'table', options: tableBase(1600, 750, 900, FINISHES.oak), finish: FINISHES.oak.label },
  { id: 'dining-table-1800', name: 'Ēdamgalds 1800', section: 'dining', kind: 'table', options: tableBase(1800, 750, 900, FINISHES.white), finish: FINISHES.white.label },
  { id: 'dining-table-2000', name: 'Ēdamgalds 2000', section: 'dining', kind: 'table', options: tableBase(2000, 750, 1000, FINISHES.walnut), finish: FINISHES.walnut.label },
  { id: 'dining-table-classic', name: 'Ēdamgalds 1600 — klasisks ozols', section: 'dining', kind: 'table', options: tableBase(1600, 750, 900, FINISHES.oak), finish: FINISHES.oak.label },
  { id: 'round-dining-table', name: 'Apaļš ēdamgalds 1000', section: 'dining', kind: 'table', options: tableBase(1000, 750, 1000, FINISHES.oak, { topShape: 'round' }), finish: FINISHES.oak.label },
  { id: 'round-dining-table-1200', name: 'Apaļš ēdamgalds 1200', section: 'dining', kind: 'table', options: tableBase(1200, 750, 1200, FINISHES.white, { topShape: 'round' }), finish: FINISHES.white.label },
  { id: 'bar-table', name: 'Bāra galds 1200 — 1050', section: 'dining', kind: 'table', options: tableBase(1200, 1050, 600, FINISHES.walnut), finish: FINISHES.walnut.label },
  { id: 'dining-bench', name: 'Ēdamgalda sols 1600', section: 'dining', kind: 'bench', options: { width: 1600, height: 450, depth: 350, thickness: 30, material: 'solidOak', backThickness: 0, doorThickness: 0, shelfCount: 0, doorCount: 0, drawerCount: 0, plinthHeight: 0, legHeight: 0, edgeThickness: 2 }, finish: FINISHES.oak.label },
  { id: 'bench', name: 'Sols 1200', section: 'dining', kind: 'bench', options: { width: 1200, height: 450, depth: 350, thickness: 30, material: 'solidOak', backThickness: 0, doorThickness: 0, shelfCount: 0, doorCount: 0, drawerCount: 0, plinthHeight: 0, legHeight: 0, edgeThickness: 2 }, finish: FINISHES.oak.label },
  { id: 'bench-pine', name: 'Sols 1200 — priede', section: 'dining', kind: 'bench', options: { width: 1200, height: 450, depth: 350, thickness: 30, material: 'solidPine', backThickness: 0, doorThickness: 0, shelfCount: 0, doorCount: 0, drawerCount: 0, plinthHeight: 0, legHeight: 0, edgeThickness: 2 }, finish: FINISHES.pine.label },
]

// ————————————————————————————————————————————————————————————————————————————
// Kids room
// ————————————————————————————————————————————————————————————————————————————

const KIDS: CatalogEntry[] = [
  { id: 'kids-table', name: 'Bērnu galds 800', section: 'kids', kind: 'table', options: tableBase(800, 520, 600, FINISHES.birch), finish: FINISHES.birch.label },
  { id: 'kids-desk', name: 'Bērnu rakstāmgalds 1000', section: 'kids', kind: 'desk', options: tableBase(1000, 600, 550, FINISHES.birch, { drawerCount: 0 }), finish: FINISHES.birch.label },
  { id: 'toy-chest', name: 'Rotaļlietu lāde 800 — ar vāku', section: 'kids', kind: 'box', options: { ...PANEL, ...finishOptions(FINISHES.birch), width: 800, height: 450, depth: 450, thickness: 18, lid: true, backThickness: 0, doorThickness: 0, shelfCount: 0, doorCount: 0, drawerCount: 0, plinthHeight: 0, legHeight: 0 }, finish: FINISHES.birch.label },
  { id: 'bunk-bed', name: 'Divstāvu gulta 1000', section: 'kids', kind: 'bed', options: bedFrame(1000, 1700, 2100, FINISHES.birch, { bunk: true }), finish: FINISHES.birch.label },
  { id: 'crib', name: 'Bērnu gultiņa 700', section: 'kids', kind: 'bed', options: bedFrame(700, 900, 1280, FINISHES.birch, { crib: true }), finish: FINISHES.birch.label },
  { id: 'kids-wardrobe', name: 'Bērnu skapis 800', section: 'kids', kind: 'wardrobe', options: wardrobeUnit(800, FINISHES.birch, { height: 1800, shelfCount: 2 }), finish: FINISHES.birch.label },
  { id: 'kids-bookcase', name: 'Bērnu plaukti 700', section: 'kids', kind: 'bookcase', options: { ...openShelving(700, 1200, 300, FINISHES.birch), shelfCount: 3 }, finish: FINISHES.birch.label },
]

// ————————————————————————————————————————————————————————————————————————————
// Other workshop and storage pieces
// ————————————————————————————————————————————————————————————————————————————

const OTHER: CatalogEntry[] = [
  { id: 'workbench', name: 'Darbgalds 1500', section: 'other', kind: 'bench', options: { width: 1500, height: 900, depth: 700, thickness: 40, material: 'solidPine', backThickness: 0, doorThickness: 0, shelfCount: 0, doorCount: 0, drawerCount: 0, plinthHeight: 0, legHeight: 0, edgeThickness: 2, lowerShelf: true }, finish: FINISHES.pine.label },
  { id: 'garage-shelving', name: 'Garāžas plaukti 1200', section: 'other', kind: 'shelving', options: openShelving(1200, 1800, 500, FINISHES.osb, { columns: 2, shelfCount: 4 }), finish: FINISHES.osb.label },
  { id: 'garage-shelving-1800', name: 'Garāžas plaukti 1800', section: 'other', kind: 'shelving', options: openShelving(1800, 2000, 600, FINISHES.osb, { columns: 3, shelfCount: 5 }), finish: FINISHES.osb.label },
  { id: 'storage-box', name: 'Uzglabāšanas kaste 600 — ar vāku', section: 'other', kind: 'box', options: { ...PANEL, ...finishOptions(FINISHES.raw), width: 600, height: 400, depth: 400, thickness: 18, lid: true, backThickness: 0, doorThickness: 0, shelfCount: 0, doorCount: 0, drawerCount: 0, plinthHeight: 0, legHeight: 0 }, finish: FINISHES.raw.label },
  { id: 'box-shelf', name: 'Kastes plaukts 400', section: 'other', kind: 'shelving', options: openShelving(400, 400, 250, FINISHES.raw, { shelfCount: 1 }), finish: FINISHES.raw.label },
  { id: 'radiator-cover', name: 'Radiatora pārsegs 1000', section: 'other', kind: 'shelving', options: openShelving(1000, 600, 150, FINISHES.white, { shelfCount: 0, backThickness: 0 }), finish: FINISHES.white.label },
  { id: 'spice-rack', name: 'Garšvielu plaukts 500', section: 'other', kind: 'shelving', options: openShelving(500, 400, 120, FINISHES.white, { shelfCount: 2, mount: 'wall' }), finish: FINISHES.white.label },
  { id: 'kids-toy-shelf', name: 'Rotaļlietu plaukts 900', section: 'other', kind: 'shelving', options: openShelving(900, 900, 300, FINISHES.birch, { columns: 3, shelfCount: 2 }), finish: FINISHES.birch.label },
]

export const FURNITURE_CATALOG: CatalogEntry[] = [
  ...KITCHEN, ...LIVING, ...BEDROOM, ...WARDROBES, ...HALLWAY, ...BATHROOM, ...OFFICE, ...DINING, ...KIDS, ...OTHER,
  // The upright-handle rule runs once more over the finished list: a model that
  // puts its plinth or legs in place after the helper was called would otherwise
  // keep a horizontal pull at the bottom of a low front, out of the hand's reach.
].map((entry) => ({ ...entry, options: uprightHandleForLowLegs(entry.options) }))

/** How many models sit in each section, for the catalogue header. */
export function catalogCounts(): Record<CatalogSection, number> {
  const counts = Object.fromEntries(CATALOG_SECTIONS.map((section) => [section, 0])) as Record<CatalogSection, number>
  for (const entry of FURNITURE_CATALOG) counts[entry.section] += 1
  return counts
}

export function catalogSection(section: CatalogSection): CatalogEntry[] {
  return FURNITURE_CATALOG.filter((entry) => entry.section === section)
}

/** Build a catalogue model into an editable project with its bill of parts. */
export function catalogProject(entry: CatalogEntry): FurnitureProject {
  // Catalogue pieces with doors start with vertical bar pulls so every model is
  // drawn the same way; a cabinet that is all drawers keeps the horizontal pull
  // its fronts really use, because a drawer never pulls vertically. The handle
  // orientation stays editable after opening the model.
  const options = entry.options.handleType === 'bar' && Number(entry.options.doorCount ?? 0) > 0
    ? { ...entry.options, handleOrientation: 'vertical' as const }
    : entry.options
  return buildFurnitureProject(entry.kind, options)
}

/** The material list of one catalogue model, as the shop reads it. */
export function catalogFinishText(entry: CatalogEntry, translate: (key: string) => string): string {
  const project = catalogProject(entry)
  const name = (id: string) => translate(sheetMaterialById(id).labelKey.replace('ui.', ''))
  const parts = [name(project.options.material)]
  if (project.options.doorMaterial && project.options.doorMaterial !== project.options.material) {
    parts.push(`${translate('project_doors')}: ${name(project.options.doorMaterial)}`)
  }
  if (project.options.worktop && project.options.worktopMaterial) {
    parts.push(`${translate('project_worktop')}: ${name(project.options.worktopMaterial)}`)
  }
  return parts.join(' · ')
}

/**
 * The isometric drawing of a model, so it can be recognised before it is
 * opened: 46×36 in the catalogue row, 190×140 for the highlighted one. A
 * catalogue of this size is far too large to build on every keystroke of the
 * search box, so each drawing is kept under an empty stamp: a model is built
 * from fixed options and cannot change under a running session.
 */
export function catalogThumbnail(entry: CatalogEntry, size: { width: number; height: number }): string {
  return keptDrawing(`catalog:${entry.id}:${size.width}x${size.height}`, '', () => furnitureIsoSvg(catalogProject(entry), size))
}
