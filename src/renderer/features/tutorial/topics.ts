/** The in-app manual: every ribbon area and workflow, illustrated with screenshots. */
export type TutorialGroup = 'start' | 'design' | 'solid' | 'sheet' | 'patterns' | 'library' | 'files' | 'inspect' | 'settings'
export type TutorialKind =
  | 'start' | 'create' | 'sketch' | 'feature' | 'pattern' | 'boolean' | 'thread'
  | 'gear' | 'pulley' | 'drawing' | 'tree' | 'import' | 'export' | 'library'
  | 'settings' | 'view' | 'ai' | 'shortcut' | 'sheet' | 'sheetFlat' | 'sheetApps' | 'assembly'
  | 'measure' | 'inspect' | 'search' | 'first' | 'hinge' | 'holeMark' | 'holeRemove' | 'holeShapes'

export interface TutorialTopic {
  id: string
  group: TutorialGroup
  titleKey: string
  kind: TutorialKind
  image?: string
  tab?: string
  commandKey?: string
  /** Optional topic-specific insight; otherwise `detail_<kind>` is used. */
  detailKey?: string
}

export const TUTORIAL_GROUPS: TutorialGroup[] = ['start', 'design', 'solid', 'sheet', 'patterns', 'library', 'files', 'inspect', 'settings']

export const TUTORIAL_TOPICS: TutorialTopic[] = [
  { id: 'first-steps', group: 'start', titleKey: 'start.tutorial', kind: 'first', image: 'start.png' },
  { id: 'start-screen', group: 'start', titleKey: 'start.title', kind: 'start', image: 'start.png' },
  { id: 'workspace', group: 'start', titleKey: 'app.workspace', kind: 'view', image: 'workspace.png' },
  { id: 'new-part', group: 'start', titleKey: 'start.new_part', kind: 'create', tab: 'app.design', commandKey: 'app.newDesign', image: 'start.png' },
  { id: 'new-assembly', group: 'start', titleKey: 'start.new_assembly', kind: 'assembly', tab: 'app.insert', commandKey: 'start.new_assembly', image: 'assembly-box-screws.png' },
  { id: 'box-lid', group: 'start', titleKey: 'ui.tut_box_lid', kind: 'assembly', tab: 'app.insert', commandKey: 'app.addToLibrary', image: 'box-lid.png', detailKey: 'detail_box_lid' },
  { id: 'open', group: 'start', titleKey: 'app.open', kind: 'import', image: 'library.png' },
  { id: 'save', group: 'start', titleKey: 'app.save', kind: 'export', image: 'tree.png' },
  { id: 'recent', group: 'start', titleKey: 'start.recent_heading', kind: 'library', image: 'start.png' },

  { id: 'sketch', group: 'design', titleKey: 'app.sketchCreate', kind: 'sketch', tab: 'app.design', commandKey: 'app.createSketch', image: 'sketch.png' },
  { id: 'dimensions', group: 'design', titleKey: 'app.dimLinear', kind: 'sketch', tab: 'app.design', commandKey: 'app.dimLinear', image: 'sketch-dimension.png' },
  { id: 'constraints', group: 'design', titleKey: 'app.constrainHorizontal', kind: 'sketch', tab: 'app.design', commandKey: 'app.constrainHorizontal', image: 'sketch-constraints.png' },
  { id: 'sketch-modify', group: 'design', titleKey: 'app.trim', kind: 'sketch', tab: 'app.design', commandKey: 'app.trim', image: 'sketch-trim.png' },
  { id: 'sketch-text', group: 'design', titleKey: 'app.text', kind: 'sketch', tab: 'app.design', commandKey: 'app.text', image: 'sketch-text.png', detailKey: 'detail_text' },
  { id: 'sketch-corners', group: 'design', titleKey: 'ui.tut_sketch_corners', kind: 'sketch', tab: 'app.design', commandKey: 'app.chamferSketch', image: 'sketch-corners.png', detailKey: 'detail_sketch_corners' },
  { id: 'sketch-pattern', group: 'design', titleKey: 'ui.tut_sketch_pattern', kind: 'pattern', tab: 'app.design', commandKey: 'app.patternSketch', image: 'sketch-pattern.png', detailKey: 'detail_sketch_pattern' },
  { id: 'many-holes', group: 'patterns', titleKey: 'ui.tut_many_holes', kind: 'pattern', tab: 'app.design', commandKey: 'app.mirrorSketch', image: 'many-holes-sketch.png', detailKey: 'detail_many_holes' },
  { id: 'finish-sketch', group: 'design', titleKey: 'ui.sk_finish', kind: 'sketch', tab: 'app.design', image: 'extrude.png' },

  { id: 'extrude', group: 'solid', titleKey: 'app.extrude', kind: 'create', tab: 'app.solid', commandKey: 'app.extrude', image: 'extrude.png' },
  { id: 'revolve', group: 'solid', titleKey: 'app.revolve', kind: 'create', tab: 'app.solid', commandKey: 'app.revolve', image: 'housing.png' },
  { id: 'sweep-loft', group: 'solid', titleKey: 'app.sweep', kind: 'create', tab: 'app.solid', commandKey: 'app.sweep', image: 'sweep-loft.png' },
  { id: 'curved-bodies', group: 'solid', titleKey: 'ui.tut_curved', kind: 'create', tab: 'app.solid', commandKey: 'app.loft', image: 'curved-body.png', detailKey: 'detail_curved' },
  { id: 'primitives', group: 'solid', titleKey: 'app.primitiveBox', kind: 'create', tab: 'app.solid', commandKey: 'app.primitiveBox', image: 'primitive-family.png' },
  { id: 'hinges', group: 'solid', titleKey: 'tutorial.t_hinges', kind: 'hinge', tab: 'app.insert', commandKey: 'ui.library_title', image: 'hinge.png', detailKey: 'detail_hinges' },
  { id: 'hinge-types', group: 'solid', titleKey: 'tutorial.t_hinge_types', kind: 'hinge', tab: 'app.insert', commandKey: 'ui.library_title', image: 'hinge.png', detailKey: 'detail_hinge_types' },
  { id: 'fillet', group: 'solid', titleKey: 'app.fillet', kind: 'feature', tab: 'app.solid', commandKey: 'app.fillet', image: 'fillet.png', detailKey: 'detail_fillet' },
  { id: 'chamfer', group: 'solid', titleKey: 'app.chamfer', kind: 'feature', tab: 'app.solid', commandKey: 'app.chamfer', image: 'chamfer.png' },
  { id: 'shell', group: 'solid', titleKey: 'app.shell', kind: 'feature', tab: 'app.solid', commandKey: 'app.shell', image: 'shell.png' },
  { id: 'hole', group: 'solid', titleKey: 'app.hole', kind: 'feature', tab: 'app.solid', commandKey: 'app.hole', image: 'hole-plain.png', detailKey: 'detail_hole' },
  { id: 'hole-threaded', group: 'solid', titleKey: 'ui.solid_hole_thread_short', kind: 'feature', tab: 'app.solid', commandKey: 'app.hole', image: 'hole-threaded.png', detailKey: 'detail_hole' },
  { id: 'hole-placement', group: 'solid', titleKey: 'ui.tut_hole_place', kind: 'feature', tab: 'app.solid', commandKey: 'app.hole', image: 'hole-applied.png', detailKey: 'detail_hole_place' },
  { id: 'hole-thread', group: 'solid', titleKey: 'ui.tut_hole_thread', kind: 'feature', tab: 'app.solid', commandKey: 'app.hole', image: 'hole-threaded4.png', detailKey: 'detail_hole_thread' },
  { id: 'hole-thread-mark', group: 'solid', titleKey: 'tutorial.t_hole_thread_mark', kind: 'holeMark', tab: 'app.solid', commandKey: 'app.thread', image: 'hole-threaded4.png', detailKey: 'detail_hole_thread_mark' },
  { id: 'hole-remove', group: 'solid', titleKey: 'tutorial.t_hole_remove', kind: 'holeRemove', tab: 'app.solid', commandKey: 'app.hole', image: 'hole-applied.png', detailKey: 'detail_hole_remove' },
  { id: 'hole-shapes', group: 'solid', titleKey: 'tutorial.t_hole_shapes', kind: 'holeShapes', tab: 'app.solid', commandKey: 'app.hole', image: 'hole-shapes.png', detailKey: 'detail_hole_shapes' },
  { id: 'hole-heads', group: 'solid', titleKey: 'tutorial.t_hole_heads', kind: 'feature', tab: 'app.solid', commandKey: 'app.hole', image: 'hole-heads.png', detailKey: 'detail_hole_heads' },
  { id: 'hole-angle', group: 'solid', titleKey: 'tutorial.t_hole_angle', kind: 'feature', tab: 'app.solid', commandKey: 'app.hole', image: 'hole-angle.png', detailKey: 'detail_hole_angle' },
  { id: 'draft', group: 'solid', titleKey: 'app.draft', kind: 'feature', tab: 'app.solid', commandKey: 'app.draft', image: 'draft.png' },
  { id: 'thread-bolt', group: 'solid', titleKey: 'ui.pb_thread_external', kind: 'thread', tab: 'app.solid', commandKey: 'app.thread', image: 'bolt.png' },
  { id: 'thread-nut', group: 'solid', titleKey: 'ui.pb_thread_internal', kind: 'thread', tab: 'app.solid', commandKey: 'app.thread', image: 'nut.png' },
  { id: 'thread-rod', group: 'solid', titleKey: 'ui.pb_thread_both', kind: 'thread', tab: 'app.solid', commandKey: 'app.thread', image: 'rod.png' },
  { id: 'mirror', group: 'solid', titleKey: 'app.mirrorSolid', kind: 'pattern', tab: 'app.solid', commandKey: 'app.mirrorSolid', image: 'mirror.png' },
  { id: 'array-linear', group: 'solid', titleKey: 'app.arrayLinear', kind: 'pattern', tab: 'app.solid', commandKey: 'app.arrayLinear', image: 'array-linear.png' },
  { id: 'array-circular', group: 'solid', titleKey: 'app.arrayCircular', kind: 'pattern', tab: 'app.solid', commandKey: 'app.arrayCircular', image: 'array-circular.png' },
  { id: 'split', group: 'solid', titleKey: 'app.splitBody', kind: 'boolean', tab: 'app.solid', commandKey: 'app.splitBody', image: 'split.png' },
  { id: 'booleans', group: 'solid', titleKey: 'app.booleanUnion', kind: 'boolean', tab: 'app.solid', commandKey: 'app.booleanUnion', image: 'boolean.png' },

  { id: 'sheet-metal', group: 'sheet', titleKey: 'app.sheet', kind: 'sheet', tab: 'app.sheet', commandKey: 'app.templateLabel', image: 'sheet.png' },
  { id: 'sheet-bracket', group: 'sheet', titleKey: 'ui.pb_sheet_bracket', kind: 'sheet', tab: 'app.sheet', commandKey: 'app.templateLabel', image: 'sheet-bracket.png', detailKey: 'detail_sheet_bracket' },
  { id: 'sheet-holes', group: 'sheet', titleKey: 'ui.tut_sheet_holes', kind: 'sheetApps', tab: 'app.sheet', commandKey: 'app.templateLabel', image: 'sheet-holes.png', detailKey: 'detail_sheet_holes' },
  { id: 'sheet-flat', group: 'sheet', titleKey: 'app.sheetLabel', kind: 'sheetFlat', tab: 'app.sheet', commandKey: 'app.sheetLabel', image: 'sheet-flat.png' },
  { id: 'sheet-dxf', group: 'sheet', titleKey: 'app.dxfLabel', kind: 'sheetFlat', tab: 'app.sheet', commandKey: 'app.dxfLabel', image: 'sheet.png', detailKey: 'detail_sheet_dxf' },

  { id: 'gear-spur', group: 'patterns', titleKey: 'ui.gear_preset_spur', kind: 'gear', tab: 'app.solid', commandKey: 'app.gear', image: 'gear-spur.png' },
  { id: 'gear-helical', group: 'patterns', titleKey: 'ui.gear_preset_helical', kind: 'gear', tab: 'app.solid', commandKey: 'app.gear', image: 'gear-helical.png' },
  { id: 'gear-bevel', group: 'patterns', titleKey: 'ui.gear_preset_bevel', kind: 'gear', tab: 'app.solid', commandKey: 'app.gear', image: 'gear-bevel.png' },
  { id: 'gear-planetary', group: 'patterns', titleKey: 'ui.gear_preset_planetary', kind: 'gear', tab: 'app.solid', commandKey: 'app.gear', image: 'gear-planetary.png' },
  { id: 'pulley-timing', group: 'patterns', titleKey: 'ui.pulley_preset_timing40', kind: 'pulley', tab: 'app.solid', commandKey: 'app.pulley', image: 'pulley-timing.png' },
  { id: 'pulley-v', group: 'patterns', titleKey: 'ui.pulley_preset_v3', kind: 'pulley', tab: 'app.solid', commandKey: 'app.pulley', image: 'pulley-v.png' },
  { id: 'pulley-multi', group: 'patterns', titleKey: 'ui.pulley_preset_v5', kind: 'pulley', tab: 'app.solid', commandKey: 'app.pulley', image: 'pulley-multi.png' },

  { id: 'library', group: 'library', titleKey: 'ui.library_title', kind: 'library', image: 'library.png' },
  { id: 'add-to-library', group: 'library', titleKey: 'app.addToLibrary', kind: 'library', tab: 'app.insert', commandKey: 'app.addToLibrary', image: 'add-to-library.png', detailKey: 'detail_library' },
  { id: 'drawing-parts', group: 'library', titleKey: 'ui.drawing_parts', kind: 'drawing', image: 'housing.png' },
  { id: 'feature-tree', group: 'library', titleKey: 'ui.ft_title', kind: 'tree', image: 'tree.png' },
  { id: 'truck', group: 'library', titleKey: 'ui.ft_preset_truck', kind: 'tree', image: 'truck.png' },

  { id: 'import', group: 'files', titleKey: 'app.importMesh', kind: 'import', tab: 'app.mesh', commandKey: 'app.importMesh', image: 'library-parts.png' },
  { id: 'export', group: 'files', titleKey: 'app.exportStl', kind: 'export', tab: 'app.mesh', commandKey: 'app.exportStl', image: 'tree.png' },

  { id: 'measure', group: 'inspect', titleKey: 'app.measure', kind: 'measure', tab: 'app.inspect', commandKey: 'app.measure', image: 'measure.png' },
  { id: 'section', group: 'inspect', titleKey: 'app.sectionInspect', kind: 'inspect', tab: 'app.inspect', commandKey: 'app.sectionInspect', image: 'section.png', detailKey: 'detail_section' },
  { id: 'interference', group: 'inspect', titleKey: 'app.interference', kind: 'inspect', tab: 'app.inspect', commandKey: 'app.interference', image: 'interference.png', detailKey: 'detail_interference' },
  { id: 'explode', group: 'inspect', titleKey: 'app.explodeView', kind: 'inspect', tab: 'app.inspect', commandKey: 'app.explodeView', image: 'assembly-bolt-nut.png' },
  { id: 'search', group: 'inspect', titleKey: 'ui.palette_title', kind: 'search', image: 'search.png' },

  { id: 'settings', group: 'settings', titleKey: 'app.settings', kind: 'settings', image: 'settings.png' },
  { id: 'shortcuts', group: 'settings', titleKey: 'ui.shortcuts_title', kind: 'shortcut', image: 'shortcuts.png' },
  { id: 'ai', group: 'settings', titleKey: 'app.textToCad', kind: 'ai', image: 'ai.png' },
]

/** Static import map so Vite bundles every tutorial screenshot. */
export const TUTORIAL_IMAGES: Record<string, string> = {
  'start.png': new URL('../../../../assets/tutorial/start.png', import.meta.url).href,
  'workspace.png': new URL('../../../../assets/tutorial/workspace.png', import.meta.url).href,
  'library.png': new URL('../../../../assets/tutorial/library.png', import.meta.url).href,
  'library-parts.png': new URL('../../../../assets/tutorial/library-parts.png', import.meta.url).href,
  'parts-library.png': new URL('../../../../assets/tutorial/parts-library.png', import.meta.url).href,
  'shortcuts.png': new URL('../../../../assets/tutorial/shortcuts.png', import.meta.url).href,
  'sketch.png': new URL('../../../../assets/tutorial/sketch.png', import.meta.url).href,
  'sketch-holes.png': new URL('../../../../assets/tutorial/sketch-holes.png', import.meta.url).href,
  'box.png': new URL('../../../../assets/tutorial/box.png', import.meta.url).href,
  'extrude.png': new URL('../../../../assets/tutorial/extrude.png', import.meta.url).href,
  'revolve.png': new URL('../../../../assets/tutorial/revolve.png', import.meta.url).href,
  'fillet.png': new URL('../../../../assets/tutorial/fillet.png', import.meta.url).href,
  'hole.png': new URL('../../../../assets/tutorial/hole.png', import.meta.url).href,
  'split.png': new URL('../../../../assets/tutorial/split.png', import.meta.url).href,
  'boolean.png': new URL('../../../../assets/tutorial/boolean.png', import.meta.url).href,
  'bolt.png': new URL('../../../../assets/tutorial/bolt.png', import.meta.url).href,
  'gear.png': new URL('../../../../assets/tutorial/gear.png', import.meta.url).href,
  'pulley.png': new URL('../../../../assets/tutorial/pulley.png', import.meta.url).href,
  'tree.png': new URL('../../../../assets/tutorial/tree.png', import.meta.url).href,
  'truck.png': new URL('../../../../assets/tutorial/truck.png', import.meta.url).href,
  'ai.png': new URL('../../../../assets/tutorial/ai.png', import.meta.url).href,
  'hinge.png': new URL('../../../../assets/tutorial/hinge.png', import.meta.url).href,
  'hole-thread-mark.png': new URL('../../../../assets/tutorial/hole-thread-mark.png', import.meta.url).href,
  'hole-remove.png': new URL('../../../../assets/tutorial/hole-remove.png', import.meta.url).href,
}

/** Which localized screen each topic shows. */
export const TUTORIAL_IMAGE_KEYS: Record<string, string> = {
  'start.png': 'start', 'workspace.png': 'workspace', 'library.png': 'library',
  'library-parts.png': 'library', 'parts-library.png': 'library',
  'box.png': 'box', 'revolve.png': 'workspace', 'fillet.png': 'fillet',
  'chamfer.png': 'chamfer', 'shell.png': 'shell', 'draft.png': 'draft',
  'mirror.png': 'mirror', 'split.png': 'split',
  'bolt.png': 'bolt', 'nut.png': 'nut', 'rod.png': 'rod',
  'hole-plain.png': 'hole-plain', 'hole-threaded.png': 'hole-threaded',
  'gear-spur.png': 'gear-spur', 'gear-helical.png': 'gear-helical',
  'gear-bevel.png': 'gear-bevel', 'gear-planetary.png': 'gear-planetary',
  'pulley-timing.png': 'pulley-timing', 'pulley-v.png': 'pulley-v', 'pulley-multi.png': 'pulley-multi',
  'assembly-bolt-nut.png': 'assembly-bolt-nut', 'assembly-box-screws.png': 'assembly-box-screws',
  'tree.png': 'tree', 'truck.png': 'truck', 'ai.png': 'ai',
  'sketch.png': 'sketch', 'sketch-holes.png': 'sketch', 'extrude.png': 'extrude',
  'hole.png': 'hole', 'thread.png': 'thread', 'gear.png': 'gear', 'pulley.png': 'pulley',
  'housing.png': 'housing', 'shortcuts.png': 'shortcuts', 'settings.png': 'settings',
  'sheet.png': 'sheet', 'sheet-flat.png': 'sheet-flat',
  // Scenes captured for the second manual revision.
  'sketch-dimension.png': 'sketch-dimension', 'sketch-constraints.png': 'sketch-constraints',
  'sketch-trim.png': 'sketch-trim', 'sketch-text.png': 'sketch-text',
  'sweep-loft.png': 'sweep-loft', 'primitive-family.png': 'primitive-family',
  'array-linear.png': 'array-linear', 'array-circular.png': 'array-circular',
  'boolean.png': 'boolean', 'sheet-bracket.png': 'sheet-bracket',
  'add-to-library.png': 'add-to-library', 'search.png': 'search',
  'measure.png': 'measure', 'section.png': 'section', 'interference.png': 'interference',
  // New workflow captures (assembly with lid, curved body, sheet holes, placed holes).
  'box-lid.png': 'box-lid', 'curved-body.png': 'curved-body',
  'sheet-holes.png': 'sheet-holes', 'hole-applied.png': 'hole-applied',
  'box-shell.png': 'box-shell', 'thread-cylinder.png': 'thread-cylinder',
  'hole-threaded4.png': 'hole-threaded4', 'hole-countersink.png': 'hole-countersink', 'hole-rim.png': 'hole-rim',
  'sketch-corners.png': 'sketch-corners', 'sketch-chamfer.png': 'sketch-chamfer', 'sketch-pattern.png': 'sketch-pattern',
  'many-holes-sketch.png': 'many-holes-sketch', 'many-holes-part.png': 'many-holes-part',
  'hole-click-place.png': 'hole-click-place',
  'hinge.png': 'hinge',
  'hole-thread-mark.png': 'hole-thread-mark',
  'hole-remove.png': 'hole-remove',
  'hole-shapes.png': 'hole-shapes', 'hole-heads.png': 'hole-heads', 'hole-angle.png': 'hole-angle',
  'hole-tilt.png': 'hole-tilt',
}

/**
 * Every topic gets at least one localized screenshot; important workflows get a
 * small gallery so the reader sees both the command and the finished result.
 * Each topic leads with its own capture so no two chapters open with the same
 * picture, while the second image may reuse a family photo.
 */
export const TUTORIAL_GALLERY: Record<string, string[]> = {
  'first-steps': ['start.png', 'box.png', 'hole-threaded4.png', 'hinge.png'],
  'start-screen': ['start.png'],
  workspace: ['workspace.png'],
  'new-part': ['sketch.png', 'workspace.png'],
  'new-assembly': ['assembly-bolt-nut.png', 'assembly-box-screws.png', 'box-lid.png'],
  'box-lid': ['box-lid.png', 'assembly-box-screws.png', 'box-shell.png'],
  open: ['library.png', 'add-to-library.png'],
  save: ['workspace.png', 'tree.png'],
  recent: ['start.png', 'truck.png'],
  sketch: ['sketch.png', 'sketch-dimension.png', 'sketch-text.png'],
  dimensions: ['sketch-dimension.png', 'sketch-constraints.png', 'sketch-trim.png'],
  constraints: ['sketch-constraints.png', 'sketch-trim.png'],
  'sketch-modify': ['sketch-trim.png', 'sketch-text.png'],
  'sketch-text': ['sketch-text.png', 'sketch-constraints.png'],
  'finish-sketch': ['extrude.png', 'sketch.png'],
  extrude: ['extrude.png', 'primitive-family.png', 'box.png'],
  revolve: ['housing.png', 'curved-body.png', 'box-shell.png'],
  'sweep-loft': ['sweep-loft.png', 'curved-body.png'],
  'curved-bodies': ['curved-body.png', 'housing.png', 'sweep-loft.png'],
  primitives: ['primitive-family.png', 'box.png'],
  hinges: ['hinge.png', 'box.png', 'hole-threaded.png', 'assembly-box-screws.png'],
  'hinge-types': ['hinge.png', 'assembly-box-screws.png', 'hole-threaded4.png'],
  fillet: ['fillet.png', 'shell.png'],
  chamfer: ['chamfer.png', 'draft.png'],
  shell: ['shell.png', 'box-shell.png'],
  hole: ['hole-plain.png', 'hole-threaded.png', 'hole-applied.png'],
  'hole-threaded': ['hole-threaded.png', 'hole-plain.png', 'hole-applied.png'],
  'hole-placement': ['hole-applied.png', 'hole-plain.png', 'hole-threaded.png'],
  'hole-thread': ['hole-click-place.png', 'hole-threaded4.png', 'hole-threaded.png', 'hole-countersink.png', 'hole-rim.png'],
  'hole-thread-mark': ['hole-thread-mark.png', 'hole-threaded4.png', 'hole-click-place.png', 'hole-threaded.png', 'hole-plain.png'],
  'hole-remove': ['hole-remove.png', 'hole-applied.png', 'hole-plain.png', 'hole-threaded4.png'],
  'hole-shapes': ['hole-shapes.png', 'hole-applied.png', 'hole-countersink.png'],
  'hole-heads': ['hole-heads.png', 'hole-countersink.png', 'hole-rim.png'],
  'hole-angle': ['hole-angle.png', 'hole-tilt.png', 'hole-shapes.png'],
  'sketch-corners': ['sketch-corners.png', 'sketch-chamfer.png'],
  'sketch-pattern': ['sketch-pattern.png', 'array-circular.png'],
  'many-holes': ['many-holes-sketch.png', 'many-holes-part.png', 'sketch-pattern.png', 'mirror.png'],
  draft: ['draft.png', 'chamfer.png'],
  'thread-bolt': ['bolt.png', 'nut.png', 'rod.png'],
  'thread-nut': ['nut.png', 'bolt.png', 'rod.png'],
  'thread-rod': ['rod.png', 'thread-cylinder.png', 'bolt.png'],
  mirror: ['mirror.png', 'array-linear.png', 'array-circular.png'],
  'array-linear': ['array-linear.png', 'array-circular.png', 'mirror.png'],
  'array-circular': ['array-circular.png', 'mirror.png', 'array-linear.png'],
  split: ['split.png', 'boolean.png'],
  booleans: ['boolean.png', 'split.png'],
  'sheet-metal': ['sheet.png', 'sheet-holes.png', 'sheet-flat.png'],
  'sheet-bracket': ['sheet-bracket.png', 'sheet.png', 'sheet-holes.png'],
  'sheet-holes': ['sheet-holes.png', 'sheet-bracket.png', 'sheet-flat.png'],
  'sheet-flat': ['sheet-flat.png', 'sheet-holes.png', 'sheet.png'],
  'sheet-dxf': ['sheet-flat.png', 'sheet-bracket.png', 'sheet-holes.png'],
  'gear-spur': ['gear-spur.png', 'gear-helical.png', 'gear-bevel.png'],
  'gear-helical': ['gear-helical.png', 'gear-spur.png', 'gear-planetary.png'],
  'gear-bevel': ['gear-bevel.png', 'gear-planetary.png', 'gear-spur.png'],
  'gear-planetary': ['gear-planetary.png', 'gear-bevel.png', 'gear-helical.png'],
  'pulley-timing': ['pulley-timing.png', 'pulley-v.png', 'pulley-multi.png'],
  'pulley-v': ['pulley-v.png', 'pulley-multi.png', 'pulley-timing.png'],
  'pulley-multi': ['pulley-multi.png', 'pulley-timing.png', 'pulley-v.png'],
  library: ['library.png', 'truck.png'],
  'add-to-library': ['add-to-library.png', 'library.png'],
  'drawing-parts': ['housing.png', 'truck.png'],
  'feature-tree': ['tree.png', 'housing.png'],
  truck: ['truck.png', 'tree.png'],
  import: ['library-parts.png', 'add-to-library.png'],
  export: ['tree.png', 'truck.png'],
  measure: ['measure.png', 'section.png'],
  section: ['section.png', 'interference.png'],
  interference: ['interference.png', 'assembly-bolt-nut.png'],
  explode: ['assembly-box-screws.png', 'box-lid.png'],
  search: ['search.png', 'workspace.png'],
  settings: ['settings.png', 'shortcuts.png'],
  shortcuts: ['shortcuts.png'],
  ai: ['ai.png', 'primitive-family.png'],
}

const LOCALIZED = import.meta.glob('../../../../assets/tutorial/loc-*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

/** Screenshot in the reader's language, with the Latvian set as a fallback. */
export function tutorialImage(language: string, key: string): string | undefined {
  const find = (lang: string) => Object.entries(LOCALIZED).find(([path]) => path.endsWith(`/loc-${lang}-${key}.png`))?.[1]
  return find(language) ?? find('lv') ?? TUTORIAL_IMAGES[`${key}.png`]
}
