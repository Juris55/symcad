import type { GeneratedMeta, GeneratedParams, GeneratedPartKind } from './standardParts'
import { DRAWING_PARTS } from './drawingParts'
import { SHEET_METAL_DEFAULTS } from './sheetMetal'

/**
 * Parts that ship with SymCad's parts library. Every entry is a generator
 * recipe, not a baked mesh, so a part inserted from the library keeps its
 * dimensions editable in the Properties panel and the Part builder.
 */
export interface LibrarySeed {
  /** Suffix used to keep the name of each seeded item unique. */
  id: string
  /** Translation key of the family name shown in the library. */
  labelKey: string
  /** What is appended after the family name, e.g. "M8 × 30". */
  detail: string
  kind: GeneratedPartKind
  params: GeneratedParams
  meta?: GeneratedMeta
}

export const LIBRARY_SEED: LibrarySeed[] = [
  // Drive parts: every gear family the generator can rebuild from numbers.
  { id: 'gear-spur', labelKey: 'ui.pb_gear_spur', detail: 'm2 · z24', kind: 'gear', params: { teeth: 24, module: 2, thickness: 12, bore: 18 }, meta: { type: 'spur' } },
  { id: 'gear-helical', labelKey: 'ui.pb_gear_helical', detail: 'm2 · z24 · 20°', kind: 'gear', params: { teeth: 24, module: 2, thickness: 12, bore: 18, helixAngle: 20 }, meta: { type: 'helical' } },
  { id: 'gear-internal', labelKey: 'ui.pb_gear_internal', detail: 'm2 · z40', kind: 'gear', params: { teeth: 40, module: 2, thickness: 12, rim: 8 }, meta: { type: 'internal' } },
  { id: 'gear-rack', labelKey: 'ui.pb_gear_rack', detail: 'm2 · z12', kind: 'gear', params: { teeth: 12, module: 2, thickness: 12, rackHeight: 10 }, meta: { type: 'rack' } },
  { id: 'gear-bevel', labelKey: 'ui.gear_preset_bevel', detail: 'm2.5 · z26 · Ø18', kind: 'bevelGear', params: {} },
  { id: 'gear-worm', labelKey: 'ui.gear_preset_worm', detail: 'm2.5 · z30 · Ø14', kind: 'wormGear', params: {} },
  { id: 'gear-planetary', labelKey: 'ui.gear_preset_planetary', detail: 'm2 · 48/18/3', kind: 'planetaryGear', params: {} },
  { id: 'gear-hypoid', labelKey: 'ui.gear_preset_hypoid', detail: 'm2.5 · z26/14', kind: 'hypoidGear', params: {} },
  { id: 'pulley-v', labelKey: 'ui.pb_pulley', detail: 'V · SPA · Ø60 × 20', kind: 'pulley', params: { diameter: 60, width: 20, groove: 8, bore: 10 }, meta: { type: 'v', profile: 'SPA' } },
  { id: 'pulley-multi', labelKey: 'ui.pb_pulley', detail: '3 · Ø90 × 40', kind: 'pulley', params: { diameter: 90, width: 40, groove: 10, bore: 20, grooves: 3 }, meta: { type: 'multi', profile: 'SPA' } },
  { id: 'pulley-timing', labelKey: 'ui.pb_pulley', detail: '5M · Ø60 × 16', kind: 'pulley', params: { diameter: 60, width: 16, bore: 10, teeth: 24, pitch: 5 }, meta: { type: 'timing' } },
  { id: 'pulley-flat', labelKey: 'ui.pb_pulley', detail: 'Ø70 × 20', kind: 'pulley', params: { diameter: 70, width: 20, bore: 12, crown: 0.6 }, meta: { type: 'flat' } },
  // Hinges: the printable joint families. A hinge inserted from here keeps its
  // numbers editable and can be moved onto a box, a lid or a door, then united.
  { id: 'hinge-butt', labelKey: 'ui.pb_hinge_butt', detail: '40 × 20 × 3', kind: 'hinge', params: { length: 40, plateWidth: 20, thickness: 3, knuckleDiameter: 8, knuckles: 3, pinDiameter: 3.6, screwDiameter: 3.4, screws: 2 }, meta: { type: 'butt' } },
  { id: 'hinge-piano', labelKey: 'ui.pb_hinge_piano', detail: '80 × 16 × 2.4', kind: 'hinge', params: { length: 80, plateWidth: 16, thickness: 2.4, knuckleDiameter: 6, knuckles: 12, pinDiameter: 2.8, screwDiameter: 3, screws: 4 }, meta: { type: 'piano' } },
  { id: 'hinge-barrel', labelKey: 'ui.pb_hinge_barrel', detail: '30 × 24 × 4', kind: 'hinge', params: { length: 30, plateWidth: 24, thickness: 4, knuckleDiameter: 12, knuckles: 2, pinDiameter: 5, screwDiameter: 4.2, screws: 2 }, meta: { type: 'barrel' } },
  { id: 'hinge-living', labelKey: 'ui.pb_hinge_living', detail: '60 × 18 × 1.6', kind: 'hinge', params: { length: 60, plateWidth: 18, thickness: 1.6, knuckleDiameter: 3, knuckles: 0, pinDiameter: 0, screwDiameter: 3, screws: 2 }, meta: { type: 'living' } },
  { id: 'hinge-pivot', labelKey: 'ui.pb_hinge_pivot', detail: '25 × 18 × 4', kind: 'hinge', params: { length: 25, plateWidth: 18, thickness: 4, knuckleDiameter: 14, knuckles: 1, pinDiameter: 6, screwDiameter: 4.2, screws: 2 }, meta: { type: 'pivot' } },
  { id: 'hinge-offset', labelKey: 'ui.pb_hinge_offset', detail: '40 × 20 × 3', kind: 'hinge', params: { length: 40, plateWidth: 20, thickness: 3, knuckleDiameter: 9, knuckles: 3, pinDiameter: 3.6, screwDiameter: 3.4, screws: 2 }, meta: { type: 'offset' } },
  { id: 'hinge-flag', labelKey: 'ui.pb_hinge_flag', detail: '32 × 20 × 3', kind: 'hinge', params: { length: 32, plateWidth: 20, thickness: 3, knuckleDiameter: 8, knuckles: 3, pinDiameter: 3.6, screwDiameter: 3.4, screws: 2 }, meta: { type: 'flag' } },
  // Threaded parts, with the thread itself modelled by the thread generator.
  { id: 'bolt-hex', labelKey: 'ui.pb_thread_external', detail: 'M8 × 30', kind: 'bolt', params: { diameter: 8, length: 30, pitch: 1.25, acrossFlats: 13, headHeight: 5.3 }, meta: { head: 'hex' } },
  { id: 'bolt-socket', labelKey: 'ui.pb_thread_external', detail: 'M8 × 30 · hex socket', kind: 'bolt', params: { diameter: 8, length: 30, pitch: 1.25, acrossFlats: 6, headHeight: 8 }, meta: { head: 'socket' } },
  { id: 'nut-hex', labelKey: 'ui.pb_thread_internal', detail: 'M8', kind: 'nut', params: { diameter: 8, height: 6.5, pitch: 1.25, acrossFlats: 13 }, meta: { head: 'hex' } },
  { id: 'threaded-rod', labelKey: 'ui.pb_thread_both', detail: 'M12 × 30', kind: 'threadedRod', params: { diameter: 12, length: 30, pitch: 1.75, boreDiameter: 6, boreDepth: 14, borePitch: 1 } },
  { id: 'threaded-cylinder', labelKey: 'ui.pb_thread_cylinder', detail: 'M12 × 40', kind: 'threadedCylinder', params: { diameter: 12, length: 40, pitch: 1.75, chamfer: 1 } },
  // Sheet-metal bracket: one constant-thickness blank, two bends and four holes.
  { id: 'sheet-bracket', labelKey: 'ui.pb_sheet_bracket', detail: '2 mm · 120 × 80 · R2', kind: 'sheetMetalBracket', params: { ...SHEET_METAL_DEFAULTS, holeCount: 4 } },
  // Parts read off the detail drawings.
  ...DRAWING_PARTS.map((kind) => ({ id: `drawing-${kind}`, labelKey: `ui.drawing_${kind}`, detail: '', kind, params: {} })),
]
