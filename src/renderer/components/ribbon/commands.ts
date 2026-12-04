import {
  AlignHorizontalSpaceAround, AlignVerticalSpaceAround, Box, Bug, Circle, Compass, Crop, Cuboid, Equal, Folder,
  Hand, Image, Import, LayoutGrid, Magnet, Minus, MousePointer2, Move3D, Plus, Rotate3D, Ruler, Save, Scissors,
  QrCode, SquareStack, Trash2, Upload, ZoomIn, ZoomOut,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { CommandIconName } from '../../../shared/ipc'
import type { IconRole } from '../../icons/registry'

export type RibbonTab = 'design' | 'solid' | 'surface' | 'mesh' | 'sheet' | 'tools' | 'inspect' | 'insert'

export const RIBBON_TABS: RibbonTab[] = ['design', 'solid', 'surface', 'mesh', 'sheet', 'tools', 'inspect', 'insert']

export interface RibbonEntry {
  /** Shared command id; also the icon id and the key used for ordering. */
  name: CommandIconName
  key: string
  label: string
  icon: LucideIcon
  role: IconRole
  /** Commands that do real work; the rest report "coming soon". */
  wired?: boolean
}

export interface RibbonGroupDef {
  caption: string
  entries: RibbonEntry[]
}

const e = (name: CommandIconName, key: string, label: string, icon: LucideIcon, role: IconRole = 'solid'): RibbonEntry =>
  ({ name, key, label, icon, role })

const w = (name: CommandIconName, key: string, label: string, icon: LucideIcon, role: IconRole = 'solid'): RibbonEntry =>
  ({ name, key, label, icon, role, wired: true })

export const TAB_GROUPS: Record<RibbonTab, RibbonGroupDef[]> = {
  design: [
    {
      caption: 'selection',
      entries: [
        w('select', 'selectSketch', 'Select', MousePointer2, 'sketch'),
        w('erase', 'erase', 'Delete element', Trash2, 'sketch'),
      ],
    },
    {
      caption: 'sketchCreate',
      entries: [
        e('line', 'line', 'Line', Hand, 'sketch'),
        e('circle', 'circle', 'Circle', Circle, 'sketch'),
        e('circleCenter', 'circleCenter', 'Center circle', Circle, 'sketch'),
        e('circle3pt', 'circle3pt', 'Three-point circle', Hand, 'sketch'),
        e('arc', 'arc', 'Arc', Hand, 'sketch'),
        e('arcCenter', 'arcCenter', 'Center arc', Hand, 'sketch'),
        e('rect', 'rect', 'Rectangle', SquareStack, 'sketch'),
        e('rectCenter', 'rectCenter', 'Center rectangle', SquareStack, 'sketch'),
        e('square', 'square', 'Square', SquareStack, 'sketch'),
        e('squareCenter', 'squareCenter', 'Center square', SquareStack, 'sketch'),
        e('polygon', 'polygon', 'Polygon', Hand, 'sketch'),
        e('slot', 'slot', 'Slot', Crop, 'sketch'),
        e('ellipse', 'ellipse', 'Ellipse', Hand, 'sketch'),
        e('spline', 'spline', 'Spline', Hand, 'sketch'),
        e('polyline', 'polyline', 'Polyline', Hand, 'sketch'),
        e('point', 'point', 'Point', Hand, 'sketch'),
        e('text', 'text', 'Sketch text', Hand, 'sketch'),
        e('gear', 'gear', 'Gear profile', Hand, 'sketch'),
      ],
    },
    {
      caption: 'sketchModify',
      entries: [
        e('move', 'moveSketch', 'Move', Move3D, 'sketch'),
        e('rotate', 'rotateSketch', 'Rotate', Rotate3D, 'sketch'),
        e('offset', 'offset', 'Offset', Hand, 'sketch'),
        e('mirror', 'mirrorSketch', 'Mirror', Hand, 'sketch'),
        e('copy', 'copySketch', 'Copy', Hand, 'sketch'),
        e('trim', 'trim', 'Trim', Scissors, 'sketch'),
        e('extend', 'extend', 'Extend', Plus, 'sketch'),
        e('break', 'break', 'Break', Scissors, 'sketch'),
        e('filletAll', 'filletAll', 'Sketch fillet', Hand, 'sketch'),
        e('chamfer', 'chamferSketch', 'Sketch chamfer', Hand, 'sketch'),
        e('arrayCircular', 'patternSketch', 'Circular sketch pattern', Hand, 'sketch'),
        e('construction', 'construction', 'Construction', Hand, 'sketch'),
        e('project', 'project', 'Project', Hand, 'sketch'),
      ],
    },
    {
      caption: 'constraints',
      entries: [
        e('constrainHorizontal', 'constrainHorizontal', 'Horizontal', Minus, 'sketch'),
        e('constrainVertical', 'constrainVertical', 'Vertical', AlignVerticalSpaceAround, 'sketch'),
        e('constrainParallel', 'constrainParallel', 'Parallel', AlignHorizontalSpaceAround, 'sketch'),
        e('constrainPerpendicular', 'constrainPerpendicular', 'Perpendicular', Magnet, 'sketch'),
        e('constrainEqual', 'constrainEqual', 'Equal', Equal, 'sketch'),
        e('constrainTangent', 'constrainTangent', 'Tangent', Circle, 'sketch'),
        e('constrainCoincident', 'constrainCoincident', 'Coincident', Hand, 'sketch'),
      ],
    },
    {
      caption: 'dimensions',
      entries: [
        e('dimLinear', 'dimLinear', 'Linear dimension', Ruler, 'inspect'),
        w('dimDiameter', 'dimDiameter', 'Diameter dimension', Ruler, 'inspect'),
        w('dimRadius', 'dimRadius', 'Radius dimension', Ruler, 'inspect'),
        e('dimAngle', 'dimAngle', 'Angle dimension', Ruler, 'inspect'),
      ],
    },
  ],
  solid: [
    {
      caption: 'solidCreate',
      entries: [
        e('box', 'partBuilder', 'Part builder', Cuboid),
        e('extrude', 'extrude', 'Extrude', Cuboid),
        e('revolve', 'revolve', 'Revolve', Box),
        e('sweep', 'sweep', 'Sweep', Hand),
        e('loft', 'loft', 'Loft', Hand),
        e('box', 'primitiveBox', 'Box', Cuboid),
        e('cylinder', 'cylinder', 'Cylinder', Box),
        e('sphere', 'sphere', 'Sphere', Hand),
        e('cone', 'cone', 'Cone', Cuboid),
        e('torus', 'torus', 'Torus', Hand),
        e('prism', 'prism', 'Prism', Cuboid),
      ],
    },
    {
      caption: 'solidModify',
      entries: [
        e('fillet', 'fillet', 'Fillet', Cuboid),
        e('chamfer', 'chamfer', 'Chamfer', Scissors),
        e('shell', 'shell', 'Shell', Hand),
        e('hole', 'hole', 'Hole', Crop),
        e('draft', 'draft', 'Draft', Hand),
        e('thicken', 'thicken', 'Thicken', LayoutGrid),
        e('thread', 'thread', 'Thread', Hand),
      ],
    },
    {
      caption: 'pattern',
      entries: [
        e('mirror', 'mirrorSolid', 'Mirror', Hand),
        e('arrayLinear', 'arrayLinear', 'Linear pattern', Hand),
        e('arrayCircular', 'arrayCircular', 'Circular pattern', Hand),
        e('splitBody', 'splitBody', 'Split body', Scissors),
      ],
    },
    {
      caption: 'booleans',
      entries: [
        w('booleanCut', 'booleanCut', 'Combine cut', SquareStack),
        w('booleanUnion', 'booleanUnion', 'Combine join', SquareStack),
        w('booleanIntersect', 'booleanIntersect', 'Combine intersect', SquareStack),
      ],
    },
    {
      caption: 'solidViews',
      entries: [
        // Standard printer-bed views: the top (XZ) shows the part lying flat
        // on the table, front (XY) and right (YZ) are the two printed sides.
        w('viewFront', 'viewFrontXy', 'Front (XY)', Compass, 'view'),
        w('viewTop', 'viewBaseXz', 'Base (XZ)', Compass, 'view'),
        w('viewRight', 'viewSideYz', 'Side (YZ)', Compass, 'view'),
        w('viewBottom', 'viewBottom', 'Bottom (XZ)', Compass, 'view'),
        w('viewIso', 'viewIso3d', 'Isometric', Compass, 'view'),
      ],
    },
  ],
  surface: [
    {
      caption: 'surface',
      entries: [
        e('extrude', 'surfaceExtrude', 'Surface extrude', Cuboid),
        e('revolve', 'surfaceRevolve', 'Surface revolve', Box),
        e('sweep', 'surfaceSweep', 'Surface sweep', Hand),
        e('loft', 'surfaceLoft', 'Surface loft', Hand),
        e('thicken', 'surfaceThicken', 'Thicken', LayoutGrid),
        w('section', 'section', 'Section', Crop),
        w('splitBody', 'surfaceSplit', 'Trim surface', Scissors),
        e('recognise', 'recognise', 'Recognise features', Hand),
        w('sheet', 'sheetFromSurface', 'Sheet metal', Hand, 'assembly'),
      ],
    },
  ],
  mesh: [
    {
      caption: 'meshTools',
      entries: [
        w('import', 'importMesh', 'Import mesh', Import, 'view'),
        w('export', 'exportStl', 'Export STL', Upload, 'view'),
        w('exportObj', 'exportObj', 'Export OBJ', Upload, 'view'),
        w('exportPly', 'exportPly', 'Export PLY', Upload, 'view'),
        w('exportGlb', 'exportGlb', 'Export GLB', Upload, 'view'),
        w('delete', 'deleteMesh', 'Delete mesh', Hand, 'view'),
        w('booleanCut', 'cutMesh', 'Cut meshes', Scissors),
        w('booleanUnion', 'mergeMeshes', 'Merge meshes', Hand),
        w('booleanIntersect', 'intersectMeshes', 'Intersect meshes', SquareStack),
        e('pulley', 'meshRepair', 'Repair mesh', Hand),
      ],
    },
  ],
  sheet: [
    {
      caption: 'layoutLabel',
      entries: [
        w('sheet', 'sheetLabel', 'Flat pattern', Hand, 'assembly'),
        w('dxf', 'dxfLabel', 'Export DXF', Hand, 'assembly'),
        w('template', 'templateLabel', 'Sheet metal bracket', Hand, 'assembly'),
        w('viewCube', 'viewCubeLabel', 'Standard views', Hand, 'view'),
      ],
    },
  ],
  tools: [
    {
      caption: 'instruments',
      entries: [
        w('measure', 'measure', 'Measure', Ruler, 'inspect'),
        w('dimAngle', 'measureAngle', 'Measure angle', Ruler, 'inspect'),
        w('dimRadius', 'measureRadius', 'Measure radius', Ruler, 'inspect'),
        w('screenshot', 'screenshot', 'Screenshot', Compass, 'view'),
        w('home', 'fitView', 'Fit view', Compass, 'view'),
        w('zoomIn', 'zoomIn', 'Zoom in', ZoomIn, 'view'),
        w('zoomOut', 'zoomOut', 'Zoom out', ZoomOut, 'view'),
        w('viewIso', 'isometric', 'Isometric', Compass, 'view'),
        w('viewFront', 'front', 'Front', Compass, 'view'),
        w('viewTop', 'top', 'Top', Compass, 'view'),
        w('viewRight', 'right', 'Right', Compass, 'view'),
        w('website', 'symcadWebsite', 'SymCad website', QrCode, 'file'),
        w('help', 'reportProblem', 'Report a problem', Bug, 'file'),
      ],
    },
    {
      caption: 'datum',
      entries: [
        e('plane', 'plane', 'Offset plane', Hand, 'view'),
        e('datumAxis', 'datumAxis', 'Axis', Hand, 'view'),
        e('datumPoint', 'datumPoint', 'Point', Hand, 'view'),
        e('pickPlane', 'pickPlane', 'Sketch plane', Hand, 'view'),
      ],
    },
    {
      caption: 'advancedGroup',
      entries: [
        w('step', 'exportStep', 'STEP export', Upload, 'file'),
        w('iges', 'exportIges', 'IGES export', Import, 'file'),
        w('drawing', 'technicalDrawing', 'Technical drawing', LayoutGrid, 'file'),
        w('fea', 'feaAnalysis', 'FEA analysis', Compass, 'inspect'),
        w('fastener', 'standardParts', 'Standard parts', Cuboid, 'assembly'),
        w('fits', 'fitsTolerances', 'Fits and tolerances', Ruler, 'inspect'),
        w('script', 'scripting', 'Scripting', QrCode, 'file'),
        w('advanced', 'advancedTools', 'Advanced tools', Box, 'file'),
      ],
    },
    {
      caption: 'manufacturingGroup',
      entries: [
        w('advanced', 'manufacturing', 'Manufacturing', Box, 'file'),
        w('advanced', 'manufacturingProject', 'Furniture project', Box, 'file'),
        w('advanced', 'manufacturingLabels', 'Part labels', QrCode, 'file'),
        w('advanced', 'manufacturingLaser', 'Laser', Crop, 'file'),
      ],
    },
  ],
  inspect: [
    {
      caption: 'inspectLabel',
      entries: [
        w('measure', 'measureInspect', 'Measure', Ruler, 'inspect'),
        w('section', 'sectionInspect', 'Section analysis', Crop, 'inspect'),
        e('recognise', 'recogniseInspect', 'Recognise features', Hand, 'inspect'),
        e('interference', 'interference', 'Interference', Hand, 'inspect'),
        e('explode', 'explodeView', 'Exploded view', Hand, 'inspect'),
      ],
    },
  ],
  insert: [
    {
      caption: 'insertLabel',
      entries: [
        e('insertComponent', 'insertComponent', 'Insert component', Hand, 'assembly'),
        e('insertExisting', 'insertExisting', 'Insert existing', Hand, 'assembly'),
        w('joint', 'joint', 'Joint', Hand, 'assembly'),
        w('ground', 'ground', 'Ground', Hand, 'assembly'),
        w('import', 'importMeshInsert', 'Import mesh', Import, 'view'),
        w('export', 'exportStl', 'Export STL', Upload, 'view'),
        w('exportGlb', 'exportGlb', 'Export GLB', Upload, 'view'),
        w('folder', 'library', 'Part library', Folder, 'file'),
        w('save', 'addToLibrary', 'Add to library', Save, 'file'),
        w('delete', 'clearAll', 'Delete all', Trash2, 'file'),
        w('screenshot', 'reference', 'Reference image', Image, 'view'),
      ],
    },
  ],
}

/** Unique command ids in ribbon order — the catalogue the icon manager lists. */
export const RIBBON_COMMANDS: CommandIconName[] = (() => {
  const seen = new Set<CommandIconName>()
  for (const tab of RIBBON_TABS) {
    for (const group of TAB_GROUPS[tab]) {
      for (const entry of group.entries) seen.add(entry.name)
    }
  }
  return [...seen]
})()

export function humanizeCommand(name: string): string {
  const words = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Stable ordering: commands listed in `order` first, everything else after,
 *  each keeping its original position for ties. */
export function orderEntries(entries: RibbonEntry[], order: string[], hidden: string[]): RibbonEntry[] {
  const rank = new Map(order.map((name, index) => [name, index] as const))
  return entries
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => !hidden.includes(entry.name))
    .sort((left, right) => {
      const a = rank.get(left.entry.name) ?? Number.MAX_SAFE_INTEGER
      const b = rank.get(right.entry.name) ?? Number.MAX_SAFE_INTEGER
      return a === b ? left.index - right.index : a - b
    })
    .map(({ entry }) => entry)
}

export function seededOrder(order: string[], fallback: string[]): string[] {
  const known = order.filter((name) => fallback.includes(name))
  return [...known, ...fallback.filter((name) => !known.includes(name))]
}

export function moveItem(list: string[], name: string, delta: number): string[] {
  const index = list.indexOf(name)
  if (index < 0) return list
  const target = index + delta
  if (target < 0 || target >= list.length) return list
  const next = [...list]
  const [item] = next.splice(index, 1)
  next.splice(target, 0, item)
  return next
}
