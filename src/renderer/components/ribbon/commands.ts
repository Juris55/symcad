import {
  Bone,
  AlignHorizontalSpaceAround, AlignVerticalSpaceAround, Box, Bug, Circle, Compass, Copy, Crop, Cuboid, Equal, EyeOff, Folder,
  Hand, Image, Import, Layers3, LayoutGrid, Magnet, Minus, MousePointer2, Move3D, Palette, Plus, Rotate3D, Ruler, Save, Scissors,
  QrCode, SquareStack, Trash2, Upload, Wrench, ZoomIn, ZoomOut,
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
        w('selectSketch', 'selectSketch', 'Select', MousePointer2, 'sketch'),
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
        w('sharpPoint', 'sharpPoint', 'Virtual sharp point', Hand, 'sketch'),
        w('sketchPicture', 'sketchPicture', 'Sketch Picture / AutoTrace', Image, 'sketch'),
        e('text', 'text', 'Sketch text', Hand, 'sketch'),
        e('gear', 'gear', 'Gear profile', Hand, 'sketch'),
      ],
    },
    {
      caption: 'sketchModify',
      entries: [
        e('moveSketch', 'moveSketch', 'Move', Move3D, 'sketch'),
        e('rotateSketch', 'rotateSketch', 'Rotate', Rotate3D, 'sketch'),
        e('offset', 'offset', 'Offset', Hand, 'sketch'),
        e('mirrorSketch', 'mirrorSketch', 'Mirror', Hand, 'sketch'),
        e('copySketch', 'copySketch', 'Copy', Hand, 'sketch'),
        e('trim', 'trim', 'Trim', Scissors, 'sketch'),
        e('extend', 'extend', 'Extend', Plus, 'sketch'),
        e('break', 'break', 'Break', Scissors, 'sketch'),
        e('filletAll', 'filletAll', 'Sketch fillet', Hand, 'sketch'),
        e('chamferSketch', 'chamferSketch', 'Sketch chamfer', Hand, 'sketch'),
        e('patternSketch', 'patternSketch', 'Circular sketch pattern', Hand, 'sketch'),
        w('linearSketch', 'linearSketch', 'Linear sketch pattern', Hand, 'sketch'),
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
        e('constrainConcentric', 'constrainConcentric', 'Concentric', Circle, 'sketch'),
        e('constrainCollinear', 'constrainCollinear', 'Collinear', AlignHorizontalSpaceAround, 'sketch'),
        e('constrainMidpoint', 'constrainMidpoint', 'Midpoint', Magnet, 'sketch'),
        e('constrainFix', 'constrainFix', 'Fix', SquareStack, 'sketch'),
        e('constrainSymmetry', 'constrainSymmetry', 'Symmetry', AlignVerticalSpaceAround, 'sketch'),
        e('constrainPointOnLine', 'constrainPointOnLine', 'Point on line', Magnet, 'sketch'),
      ],
    },
    {
      caption: 'dimensions',
      entries: [
        e('dimLinear', 'dimLinear', 'Linear dimension', Ruler, 'inspect'),
        w('dimDiameter', 'dimDiameter', 'Diameter dimension', Ruler, 'inspect'),
        w('dimRadius', 'dimRadius', 'Radius dimension', Ruler, 'inspect'),
        e('dimAngle', 'dimAngle', 'Angle dimension', Ruler, 'inspect'),
        w('dimPath', 'dimPath', 'Path length dimension', Ruler, 'inspect'),
        w('dimAngleAxis', 'dimAngleAxis', 'Angle to axis dimension', Ruler, 'inspect'),
      ],
    },
    {
      caption: 'solidColors',
      entries: [
        w('solidColors', 'solidColors', 'Solid part colors', Palette, 'solid'),
      ],
    },
  ],
  solid: [
    {
      caption: 'solidCreate',
      entries: [
        e('partBuilder', 'partBuilder', 'Part builder', Cuboid),
        e('extrude', 'extrude', 'Extrude', Cuboid),
        e('extrudeCut', 'extrudeCut', 'Extrude cut', Scissors),
        e('revolve', 'revolve', 'Revolve', Box),
        e('revolveCut', 'revolveCut', 'Revolve cut', Scissors),
        e('sweep', 'sweep', 'Sweep', Hand),
        e('sweepCut', 'sweepCut', 'Sweep cut', Scissors),
        e('loft', 'loft', 'Loft', Hand),
        e('primitiveBox', 'primitiveBox', 'Box', Cuboid),
        e('cylinder', 'cylinder', 'Cylinder', Box),
        e('sphere', 'sphere', 'Sphere', Hand),
        e('cone', 'cone', 'Cone', Cuboid),
        e('torus', 'torus', 'Torus', Hand),
        e('prism', 'prism', 'Prism', Cuboid),
        e('rib', 'rib', 'Rib', LayoutGrid),
        e('pipe', 'pipe', 'Pipe', Circle),
        w('boxWithLid', 'boxWithLid', 'Box with lid', Box),
        w('universalHandle', 'universalHandle', 'Universal handle', Wrench),
      ],
    },
    {
      caption: 'solidModify',
      entries: [
        e('fillet', 'fillet', 'Fillet', Cuboid),
        e('chamfer', 'chamfer', 'Chamfer', Scissors),
        e('shell', 'shell', 'Shell', Hand),
        e('hole', 'hole', 'Hole', Crop),
        w('textOnBody', 'textOnBody', 'Text on body', Hand),
        e('draft', 'draft', 'Draft', Hand),
        e('thicken', 'thicken', 'Thicken', LayoutGrid),
        e('thread', 'thread', 'Thread', Hand),
      ],
    },
    {
      caption: 'pattern',
      entries: [
        e('mirrorSolid', 'mirrorSolid', 'Mirror', Hand),
        e('arrayLinear', 'arrayLinear', 'Linear pattern', Hand),
        e('arrayCircular', 'arrayCircular', 'Circular pattern', Hand),
        w('splitBody', 'splitBody', 'Split body', Scissors),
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
      caption: 'solidColors',
      entries: [
        w('solidColorsSolid', 'solidColors', 'Solid part colors', Palette, 'solid'),
      ],
    },
    {
      caption: 'solidViews',
      entries: [
        // Standard printer-bed views: the top (XZ) shows the part lying flat
        // on the table, front (XY) and right (YZ) are the two printed sides.
        w('viewFrontXy', 'viewFrontXy', 'Front (XY)', Compass, 'view'),
        w('viewBaseXz', 'viewBaseXz', 'Base (XZ)', Compass, 'view'),
        w('viewSideYz', 'viewSideYz', 'Side (YZ)', Compass, 'view'),
        w('viewBottom', 'viewBottom', 'Bottom (XZ)', Compass, 'view'),
        w('viewIso3d', 'viewIso3d', 'Isometric', Compass, 'view'),
        w('skeletonView', 'skeletonView', 'Skeleton view', Bone, 'solid'),
      ],
    },
  ],
  surface: [
    {
      caption: 'surface',
      entries: [
        e('surfaceExtrude', 'surfaceExtrude', 'Surface extrude', Cuboid),
        e('surfaceRevolve', 'surfaceRevolve', 'Surface revolve', Box),
        e('surfaceSweep', 'surfaceSweep', 'Surface sweep', Hand),
        e('surfaceLoft', 'surfaceLoft', 'Surface loft', Hand),
        e('surfaceThicken', 'surfaceThicken', 'Thicken', LayoutGrid),
        w('section', 'section', 'Section', Crop),
        e('recognise', 'recognise', 'Recognise features', Hand),
        w('sheetFromSurface', 'sheetFromSurface', 'Sheet metal', Hand, 'assembly'),
      ],
    },
    {
      caption: 'surfaceTools',
      entries: [
        w('trimSurface', 'trimSurface', 'Trim Surface', Scissors),
        w('surfaceDeleteFace', 'surfaceDeleteFace', 'Delete Face', Scissors),
        w('surfaceReplaceFace', 'surfaceReplaceFace', 'Replace Face', Layers3),
        w('surfaceMoveFace', 'surfaceMoveFace', 'Move Face', Move3D),
        w('surfaceFlatten', 'surfaceFlatten', 'Flatten Surface', LayoutGrid),
      ],
    },
  ],
  mesh: [
    {
      caption: 'meshTools',
      entries: [
        w('importMesh', 'importMesh', 'Import mesh', Import, 'view'),
        w('exportStl', 'exportStl', 'Export STL', Upload, 'view'),
        w('exportObj', 'exportObj', 'Export OBJ', Upload, 'view'),
        w('exportPly', 'exportPly', 'Export PLY', Upload, 'view'),
        w('exportGlb', 'exportGlb', 'Export GLB', Upload, 'view'),
        w('deleteMesh', 'deleteMesh', 'Delete mesh', Hand, 'view'),
        w('splitMeshParts', 'splitMeshParts', 'Split into parts', Scissors, 'view'),
        w('cutMesh', 'cutMesh', 'Cut meshes', Scissors),
        w('mergeMeshes', 'mergeMeshes', 'Merge meshes', Hand),
        w('intersectMeshes', 'intersectMeshes', 'Intersect meshes', SquareStack),
        e('meshRepair', 'meshRepair', 'Repair mesh', Hand),
      ],
    },
  ],
  sheet: [
    {
      caption: 'layoutLabel',
      entries: [
        w('sheetLabel', 'sheetLabel', 'Flat pattern', Hand, 'assembly'),
        w('dxfLabel', 'dxfLabel', 'Export DXF', Hand, 'assembly'),
        w('templateLabel', 'templateLabel', 'Sheet metal bracket', Hand, 'assembly'),
        w('viewCubeLabel', 'viewCubeLabel', 'Standard views', Hand, 'view'),
      ],
    },
    {
      caption: 'sheetTools',
      entries: [
        w('sheetVent', 'sheetVent', 'Vent', LayoutGrid, 'assembly'),
        w('sheetTabSlot', 'sheetTabSlot', 'Tab and Slot', Layers3, 'assembly'),
      ],
    },
  ],
  tools: [
    {
      caption: 'instruments',
      entries: [
        w('measure', 'measure', 'Measure', Ruler, 'inspect'),
        w('measureSize', 'measureSize', 'Measure size', Ruler, 'inspect'),
        w('measureAngle', 'measureAngle', 'Measure angle', Ruler, 'inspect'),
        w('measureRadius', 'measureRadius', 'Measure radius', Ruler, 'inspect'),
        w('screenshot', 'screenshot', 'Screenshot', Compass, 'view'),
        w('fitView', 'fitView', 'Fit view', Compass, 'view'),
        w('zoomIn', 'zoomIn', 'Zoom in', ZoomIn, 'view'),
        w('zoomOut', 'zoomOut', 'Zoom out', ZoomOut, 'view'),
        w('isometric', 'isometric', 'Isometric', Compass, 'view'),
        w('front', 'front', 'Front', Compass, 'view'),
        w('top', 'top', 'Top', Compass, 'view'),
        w('right', 'right', 'Right', Compass, 'view'),
        w('symcadWebsite', 'symcadWebsite', 'SymCad website', QrCode, 'file'),
        w('reportProblem', 'reportProblem', 'Report a problem', Bug, 'file'),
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
        w('exportStep', 'exportStep', 'STEP export', Upload, 'file'),
        w('exportIges', 'exportIges', 'IGES export', Import, 'file'),
        w('exportUrdf', 'exportUrdf', 'Export URDF', Upload, 'file'),
        w('technicalDrawing', 'technicalDrawing', 'Technical drawing', LayoutGrid, 'file'),
        w('feaAnalysis', 'feaAnalysis', 'FEA analysis', Compass, 'inspect'),
        w('simulation', 'simulation', 'Simulation', Compass, 'inspect'),
        w('standardParts', 'standardParts', 'Standard parts', Cuboid, 'assembly'),
        w('fitsTolerances', 'fitsTolerances', 'Fits and tolerances', Ruler, 'inspect'),
        w('scripting', 'scripting', 'Scripting', QrCode, 'file'),
        w('advancedTools', 'advancedTools', 'Advanced tools', Box, 'file'),
      ],
    },
    {
      caption: 'manufacturingGroup',
      entries: [
        w('manufacturing', 'manufacturing', 'Manufacturing', Box, 'file'),
        w('manufacturingProject', 'manufacturingProject', 'Furniture project', Box, 'file'),
        w('manufacturingLabels', 'manufacturingLabels', 'Part labels', QrCode, 'file'),
        w('manufacturingLaser', 'manufacturingLaser', 'Laser', Crop, 'file'),
      ],
    },
  ],
  inspect: [
    {
      caption: 'inspectLabel',
      entries: [
        w('measureInspect', 'measureInspect', 'Measure', Ruler, 'inspect'),
        w('measureSizeInspect', 'measureSize', 'Measure size', Ruler, 'inspect'),
        w('sectionInspect', 'sectionInspect', 'Section analysis', Crop, 'inspect'),
        w('breakView', 'breakView', 'Break view', Crop, 'inspect'),
        e('recogniseInspect', 'recogniseInspect', 'Recognise features', Hand, 'inspect'),
        e('interference', 'interference', 'Interference', Hand, 'inspect'),
        e('explodeView', 'explodeView', 'Exploded view', Hand, 'inspect'),
        w('bodyInspect', 'bodyInspect', 'Inspect body', Hand, 'inspect'),
      ],
    },
  ],
  insert: [
    {
      caption: 'insertLabel',
      entries: [
        e('insertComponent', 'insertComponent', 'Insert component', Hand, 'assembly'),
        e('insertExisting', 'insertExisting', 'Insert existing', Hand, 'assembly'),
        w('assemblyKits', 'assemblyKits', 'Assembly kits', Layers3, 'assembly'),
        w('joint', 'joint', 'Joint', Hand, 'assembly'),
        w('ground', 'ground', 'Ground', Hand, 'assembly'),
      ],
    },
    {
      caption: 'assemblyTools',
      entries: [
        w('mirrorComponents', 'mirrorComponents', 'Mirror components', Copy, 'assembly'),
        w('magneticMate', 'magneticMate', 'Magnetic mate', Magnet, 'assembly'),
        w('flexibleComponent', 'flexibleComponent', 'Flexible component', Move3D, 'assembly'),
        w('formSubassembly', 'formSubassembly', 'Form subassembly', Layers3, 'assembly'),
        w('dissolveSubassembly', 'dissolveSubassembly', 'Dissolve subassembly', Scissors, 'assembly'),
        w('altHiddenFaces', 'altHiddenFaces', 'Alt: hide component', EyeOff, 'assembly'),
        w('importMeshInsert', 'importMeshInsert', 'Import mesh', Import, 'view'),
        w('exportStlInsert', 'exportStl', 'Export STL', Upload, 'view'),
        w('exportGlbInsert', 'exportGlb', 'Export GLB', Upload, 'view'),
        w('library', 'library', 'Part library', Folder, 'file'),
        w('addToLibrary', 'addToLibrary', 'Add to library', Save, 'file'),
        w('clearAll', 'clearAll', 'Delete all', Trash2, 'file'),
        w('reference', 'reference', 'Reference image', Image, 'view'),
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
