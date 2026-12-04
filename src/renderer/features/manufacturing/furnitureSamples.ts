import { buildFurnitureProject, type FurnitureProject, type FurnitureProjectKind, type ProjectOptions } from './furnitureProjects'

/**
 * Ready-made pieces for the furniture library.
 *
 * A shop should not start from an empty library: these are the everyday
 * carcasses, wardrobes, tables and kitchen runs it builds most often. Sizes
 * follow the standard European catalogue ranges and every sample carries a
 * real finish — carcass board, front board and worktop — so opening one gives
 * editable parts with sensible materials, not a locked picture.
 *
 * The kitchen comes twice: once with ordinary bar handles and once with the
 * routed L profile, mounted in the reveal between the worktop and the fronts.
 */
export interface FurnitureSample {
  /** Stable id, so adding the samples twice never duplicates a row. */
  id: string
  name: string
  kind: FurnitureProjectKind
  options: Partial<ProjectOptions>
}

export const FURNITURE_SAMPLES: FurnitureSample[] = [
  {
    id: 'sample-cabinet', name: 'Skapis 800 — 2 durvis, balts', kind: 'cabinet',
    options: {
      width: 800, height: 720, depth: 560, shelfCount: 2, doorCount: 2, plinthHeight: 0, legHeight: 80,
      material: 'melamine', doorMaterial: 'paintedMdf', worktopMaterial: 'laminateWorktop',
      handleType: 'bar', handleLength: 160, handleSpacing: 160, hangingRail: false,
    },
  },
  {
    id: 'sample-kitchen-handles', name: 'Virtuves komplekts 1800 — rokturi, balts', kind: 'kitchen',
    options: {
      width: 1800, height: 820, depth: 560, doorCount: 4, drawerCount: 0, shelfCount: 2,
      plinthHeight: 100, legHeight: 100, handleType: 'bar', handleLength: 160, handleSpacing: 160, longLowerHandle: false,
      upperHeight: 720, upperDepth: 350, upperShelfCount: 1, upperDoorCount: 4, upperGap: 450,
      material: 'melamine', doorMaterial: 'paintedMdf', worktopMaterial: 'laminateWorktop', worktop: true,
    },
  },
  {
    id: 'sample-kitchen-profile', name: 'Virtuves komplekts 1800 — L profils, ozols', kind: 'kitchen',
    options: {
      width: 1800, height: 820, depth: 560, doorCount: 4, drawerCount: 0, shelfCount: 2,
      plinthHeight: 100, legHeight: 100, handleType: 'profile', handleProfile: 'l49', longLowerHandle: true,
      upperHeight: 720, upperDepth: 350, upperShelfCount: 1, upperDoorCount: 4, upperGap: 450,
      material: 'veneeredChipboard', doorMaterial: 'veneeredMdf', worktopMaterial: 'solidOak', worktop: true,
    },
  },
  {
    id: 'sample-kitchen-legs', name: 'Virtuves komplekts 1200 — uz kājām, balts', kind: 'kitchen',
    options: {
      width: 1200, height: 820, depth: 560, doorCount: 3, drawerCount: 0, shelfCount: 1,
      plinthHeight: 0, legHeight: 100, handleType: 'bar', handleLength: 160, handleSpacing: 160, longLowerHandle: false,
      upperHeight: 720, upperDepth: 350, upperShelfCount: 1, upperDoorCount: 3, upperGap: 450,
      material: 'melamine', doorMaterial: 'paintedMdf', worktopMaterial: 'laminateWorktop', worktop: true,
    },
  },
  {
    id: 'sample-wardrobe', name: 'Drēbju skapis 1200 — 2 durvis, balts', kind: 'wardrobe',
    options: {
      width: 1200, height: 2200, depth: 580, shelfCount: 4, doorCount: 2, plinthHeight: 80, legHeight: 80,
      edgeThickness: 1.5, hangingRail: true, material: 'melamine', doorMaterial: 'paintedMdf',
      handleType: 'bar', handleLength: 160, handleSpacing: 160,
    },
  },
  {
    id: 'sample-builtin', name: 'Iebūvējams skapis 2400 — 4 durvis', kind: 'builtIn',
    options: {
      width: 2400, height: 2400, depth: 600, shelfCount: 5, doorCount: 4, plinthHeight: 100, legHeight: 100,
      edgeThickness: 1.5, material: 'melamine', doorMaterial: 'paintedMdf', handleType: 'knob',
    },
  },
  {
    id: 'sample-bookcase', name: 'Plauktu siena 900 — 5 plaukti, balts', kind: 'bookcase',
    options: {
      width: 900, height: 1800, depth: 320, shelfCount: 5, doorCount: 0, plinthHeight: 0,
      material: 'melamine', doorMaterial: 'melamine', handleType: 'none',
    },
  },
  {
    id: 'sample-chest', name: 'Kumode 900 — 4 atvilktnes, balts', kind: 'chest',
    options: {
      width: 900, height: 900, depth: 480, drawerCount: 4, plinthHeight: 0, legHeight: 60,
      material: 'melamine', doorMaterial: 'paintedMdf', handleType: 'bar', handleSpacing: 160,
    },
  },
  {
    id: 'sample-bedside', name: 'Naktsgaldiņš 450 — 2 atvilktnes, balts', kind: 'bedside',
    options: {
      width: 450, height: 550, depth: 420, drawerCount: 2, plinthHeight: 0, legHeight: 40,
      material: 'melamine', doorMaterial: 'paintedMdf', handleType: 'knob',
    },
  },
  {
    id: 'sample-tv', name: 'TV skapis 1600 — 2 durvis, ozols', kind: 'tvStand',
    options: {
      width: 1600, height: 480, depth: 420, shelfCount: 1, doorCount: 2, plinthHeight: 0, legHeight: 50,
      material: 'veneeredChipboard', doorMaterial: 'veneeredMdf', handleType: 'bar', handleLength: 160, handleSpacing: 160,
    },
  },
  {
    id: 'sample-table', name: 'Galds 1400 — ozols', kind: 'table',
    options: {
      width: 1400, height: 750, depth: 800, thickness: 28, material: 'solidOak', edgeThickness: 2,
      doorMaterial: 'solidOak', worktopMaterial: 'solidOak',
    },
  },
  {
    id: 'sample-desk', name: 'Rakstāmgalds 1400 — atvilktne, ozols', kind: 'desk',
    options: {
      width: 1400, height: 750, depth: 700, thickness: 28, material: 'solidOak', drawerCount: 1,
      edgeThickness: 2, doorMaterial: 'solidOak', worktopMaterial: 'solidOak', handleType: 'knob',
    },
  },
  {
    id: 'sample-hallway', name: 'Priekšnama skapis 700 — 2 durvis', kind: 'hallway',
    options: {
      width: 700, height: 2000, depth: 580, shelfCount: 3, doorCount: 2, plinthHeight: 80, legHeight: 80,
      edgeThickness: 1.5, hangingRail: true, material: 'melamine', doorMaterial: 'paintedMdf',
      handleType: 'bar', handleLength: 160, handleSpacing: 160,
    },
  },
  {
    id: 'sample-shoe', name: 'Apavu skapis 1000 — 2 durvis', kind: 'shoe',
    options: {
      width: 1000, height: 780, depth: 350, shelfCount: 2, doorCount: 2, plinthHeight: 60, legHeight: 60,
      material: 'melamine', doorMaterial: 'paintedMdf', handleType: 'bar', handleSpacing: 160,
    },
  },
  {
    id: 'sample-coffee', name: 'Žurnālgaldiņš 1100 — ozols', kind: 'coffee',
    options: {
      width: 1100, height: 450, depth: 600, thickness: 28, material: 'solidOak', edgeThickness: 2,
      doorMaterial: 'solidOak', worktopMaterial: 'solidOak',
    },
  },
  {
    id: 'sample-bed', name: 'Gulta 1600 — atvilktnes, balts', kind: 'bed',
    options: {
      width: 1600, height: 1000, depth: 2050, underbedDrawers: 2, material: 'melamine',
      doorMaterial: 'paintedMdf', handleType: 'knob',
    },
  },
  {
    id: 'sample-bench', name: 'Sols 1200 — ozols', kind: 'bench',
    options: { width: 1200, height: 450, depth: 350, thickness: 30, material: 'solidOak', lowerShelf: true },
  },
  {
    id: 'sample-shelving', name: 'Atvērti plaukti 900 — 4 plaukti', kind: 'shelving',
    options: {
      width: 900, height: 1800, depth: 320, shelfCount: 4, columns: 1,
      material: 'melamine', doorMaterial: 'melamine', handleType: 'none',
    },
  },
  {
    id: 'sample-box', name: 'Kaste 600 — ar vāku', kind: 'box',
    options: { width: 600, height: 400, depth: 400, lid: true, material: 'birchPly', doorMaterial: 'birchPly' },
  },
]

/** Build a sample into a full project with its bill of parts. */
export function sampleProject(sample: FurnitureSample): FurnitureProject {
  return buildFurnitureProject(sample.kind, sample.options)
}
