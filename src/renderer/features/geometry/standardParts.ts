import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry,
  Float32BufferAttribute, LatheGeometry, Path, Shape, ShapeUtils, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import {
  GEAR_MODULES, V_PROFILES, type GearType, type PulleyType, type SketchPlane, type SketchProfile,
} from './standards'
import { externalThreadRidge, internalThreadRidge, mergeTriangles, threadDepthFor } from './thread'
import { buildDrawingPart, DRAWING_DEFAULTS, type DrawingPartKind } from './drawingParts'
import { buildSheetMetalBracket, SHEET_METAL_DEFAULTS, sheetMetalBendAllowance, sheetMetalFlatSize } from './sheetMetal'
import { buildHinge, type HingeType } from './hingeParts'
import { buildPrintedBox, PRINTED_BOX_DEFAULTS } from './printedEnclosure'
import { buildPrintedMicrophone, PRINTED_MICROPHONE_DEFAULTS, type PrintedMicrophonePart } from './printedMicrophone'
import { buildPrintedTripod, PRINTED_TRIPOD_DEFAULTS, type PrintedTripodPart } from './printedTripod'
import { buildPrintedCap, PRINTED_CAP_DEFAULTS, type PrintedCapPart } from './printedCap'
import { buildUniversalHandle, UNIVERSAL_HANDLE_DEFAULTS } from './universalHandle'

export type GeneratedPartKind =
  | 'box' | 'cylinder' | 'sphere' | 'cone' | 'torus' | 'prism' | 'coil' | 'splineShaft' | 'rib' | 'pipe' | 'hinge'
  | 'bolt' | 'nut' | 'threadedRod' | 'threadedCylinder' | 'gear' | 'pulley' | 'sketch'
  | 'bevelGear' | 'wormGear' | 'planetaryGear' | 'hypoidGear' | 'sheetMetalBracket' | 'printedBox' | 'printedMicrophone' | 'printedTripod' | 'printedCap' | 'universalHandle'
  | DrawingPartKind

/** Which end of a part an edge treatment acts on. */
export type EdgeScope = 'all' | 'top' | 'bottom'
/** Outer rounds the rim off; inner carves a concave rounding into the rim. */
export type EdgeSide = 'outer' | 'inner'

export type GeneratedParams = Record<string, number>
export type GeneratedMeta = Record<string, string>

export interface GeneratedSpec {
  kind: GeneratedPartKind
  params: GeneratedParams
  meta?: GeneratedMeta
}

export const GENERATED_DEFAULTS: Record<GeneratedPartKind, GeneratedParams> = {
  box: { width: 80, height: 20, depth: 60, fillet: 0 },
  cylinder: { diameter: 40, height: 40 },
  sphere: { diameter: 48 },
  cone: { diameter: 44, topDiameter: 0, height: 45 },
  torus: { diameter: 56, tube: 8 },
  prism: { diameter: 48, height: 40, sides: 6 },
  coil: { coilDiameter: 20, wire: 2, length: 40, turns: 8 },
  splineShaft: { splineTeeth: 8, splineMajor: 28, splineMinor: 23, length: 40 },
  rib: { ribLength: 30, ribHeight: 25, thickness: 6 },
  pipe: { outerDiameter: 30, wall: 3, length: 60 },
  hinge: { length: 40, plateWidth: 20, thickness: 3, knuckleDiameter: 8, knuckles: 3, pinDiameter: 3.6, screwDiameter: 3.4, screws: 2, gap: 0.4 },
  bolt: { diameter: 8, length: 34, pitch: 1.25, acrossFlats: 13, headHeight: 5.3 },
  nut: { diameter: 8, height: 6.5, pitch: 1.25, acrossFlats: 13 },
  threadedRod: { diameter: 12, length: 30, pitch: 1.75, boreDiameter: 6, boreDepth: 14, borePitch: 1 },
  threadedCylinder: { diameter: 12, length: 40, pitch: 1.75, chamfer: 1 },
  gear: {
    teeth: 20, module: 2, thickness: 8, bore: 8, pressureAngle: 20,
    addendum: 1, dedendum: 1.25, helixAngle: 20, rim: 5, rackHeight: 10,
  },
  // Gear assemblies from the gear reference sheet, with the same numbers a
  // catalogue gear is ordered by: teeth, module, thickness and bore.
  bevelGear: { teeth: 26, module: 2.5, thickness: 16, bore: 18, taper: 0.45, offset: 0 },
  wormGear: { wheelTeeth: 30, module: 2.5, wheelThickness: 14, wheelBore: 20, shaftLength: 70, shaftDiameter: 14 },
  planetaryGear: { ringTeeth: 48, sunTeeth: 18, module: 2, thickness: 12, rim: 8, planets: 3 },
  hypoidGear: { teeth: 26, module: 2.5, thickness: 16, bore: 18, pinionTeeth: 14, taper: 0.45, offset: 5 },
  pulley: { diameter: 60, width: 20, groove: 8, bore: 10, teeth: 24, pitch: 5, grooves: 1, crown: 0.6 },
  sketch: { width: 80, depth: 60, height: 20, sides: 6 },
  sheetMetalBracket: { ...SHEET_METAL_DEFAULTS },
  printedBox: { ...PRINTED_BOX_DEFAULTS },
  printedMicrophone: { ...PRINTED_MICROPHONE_DEFAULTS },
  printedTripod: { ...PRINTED_TRIPOD_DEFAULTS },
  printedCap: { ...PRINTED_CAP_DEFAULTS },
  universalHandle: { ...UNIVERSAL_HANDLE_DEFAULTS },
  flywheelHousing: { ...DRAWING_DEFAULTS.flywheelHousing },
  supportBracket: { ...DRAWING_DEFAULTS.supportBracket },
  electronicsEnclosure: { ...DRAWING_DEFAULTS.electronicsEnclosure },
  vBeltPulley: { ...DRAWING_DEFAULTS.vBeltPulley },
  wormPulley: { ...DRAWING_DEFAULTS.wormPulley },
}

/** Dialog defaults for the non-numeric options. */
export const GENERATED_META_DEFAULTS: Partial<Record<GeneratedPartKind, GeneratedMeta>> = {
  bolt: { head: 'hex' },
  nut: { head: 'hex' },
  gear: { type: 'spur' },
  pulley: { type: 'v', profile: 'SPA' },
  sketch: { plane: 'xy', profile: 'rect' },
  sheetMetalBracket: { flat: '0' },
  hinge: { type: 'butt' },
  printedBox: { part: 'body' },
  printedMicrophone: { part: 'body' },
  printedTripod: { part: 'housing' },
  printedCap: { part: 'body' },
}

/** Translation key for every parameter, shared by the builder and the Properties panel. */
export const PARAM_LABEL_KEYS: Record<string, string> = {
  width: 'app.width', height: 'app.height', depth: 'app.depth',
  diameter: 'ui.p_diameter', tube: 'ui.p_tube', sides: 'ui.p_sides', length: 'ui.p_length',
  teeth: 'ui.p_teeth', module: 'ui.p_module', thickness: 'ui.p_thickness', bore: 'ui.p_bore', groove: 'ui.p_groove',
  pitch: 'ui.p_pitch', acrossFlats: 'ui.p_across_flats', headHeight: 'ui.p_head_height',
  topDiameter: 'ui.p_top_diameter', pressureAngle: 'ui.p_pressure_angle',
  addendum: 'ui.p_addendum', dedendum: 'ui.p_dedendum', helixAngle: 'ui.p_helix_angle',
  rim: 'ui.p_rim', rackHeight: 'ui.p_rack_height', fillet: 'ui.p_fillet',
  boreDiameter: 'ui.p_bore_diameter', boreDepth: 'ui.p_bore_depth', borePitch: 'ui.p_bore_pitch',
  grooves: 'ui.p_grooves', crown: 'ui.p_crown', chamfer: 'ui.p_chamfer',
  size: 'ui.p_size', cornerRadius: 'ui.p_corner_radius', edgeRadius: 'ui.p_fillet', flangeThickness: 'ui.p_flange_thickness',
  rimHeight: 'ui.p_rim_height', bodyDiameter: 'ui.p_body_diameter', rearBore: 'ui.p_rear_bore',
  ribs: 'ui.p_ribs', tapCount: 'ui.p_tap_count', tapDrill: 'ui.p_tap_drill',
  angle: 'ui.p_angle', radius: 'ui.p_radius', startAngle: 'ui.p_start_angle', drill: 'ui.p_drill',
  top: 'ui.p_top', startY: 'ui.p_start_y', gearType: 'ui.p_gear_type', flip: 'ui.p_flip',
  cbCount: 'ui.p_cb_count', cbDrill: 'ui.p_cb_drill', cbDiameter: 'ui.p_cb_diameter', cbDepth: 'ui.p_cb_depth',
  baseHeight: 'ui.p_base_height', padSize: 'ui.p_pad_size', bossDiameter: 'ui.p_boss_diameter',
  armAngle: 'ui.p_arm_angle', wall: 'ui.p_wall', floor: 'ui.p_floor',
  scaleX: 'ui.p_scale_x', scaleY: 'ui.p_scale_y', scaleZ: 'ui.p_scale_z',
  outerDiameter: 'ui.p_outer_diameter', groovePitch: 'ui.p_groove_pitch', grooveTop: 'ui.p_groove_top',
  grooveAngle: 'ui.p_groove_angle', grooveDepth: 'ui.p_groove_depth', hubDiameter: 'ui.p_hub_diameter',
  hubLength: 'ui.p_hub_length', crossHole: 'ui.p_cross_hole',
  shoulderDiameter: 'ui.p_shoulder', shoulderLength: 'ui.p_shoulder_length',
  landStep: 'ui.p_land_step', rootStep: 'ui.p_root_step',
  landWidth: 'ui.p_land_width', rimWidth: 'ui.p_rim_width',
  taper: 'ui.p_taper', wheelTeeth: 'ui.p_wheel_teeth', wheelThickness: 'ui.p_wheel_thickness',
  wheelBore: 'ui.p_wheel_bore', shaftLength: 'ui.p_shaft_length', shaftDiameter: 'ui.p_shaft_diameter',
  ringTeeth: 'ui.p_ring_teeth', sunTeeth: 'ui.p_sun_teeth', planets: 'ui.p_planets',
  pinionTeeth: 'ui.p_pinion_teeth', offset: 'ui.p_offset',
  rootDiameter: 'ui.p_root_diameter', counterBore: 'ui.p_counter_bore', counterDepth: 'ui.p_counter_depth',
  pcd: 'ui.p_pcd', holeCount: 'ui.p_hole_count', holeDiameter: 'ui.p_hole_diameter',
  flangeDiameter: 'ui.p_flange_diameter',
  keyway: 'ui.p_keyway', keywayDepth: 'ui.p_keyway_depth', grooveFillet: 'ui.p_groove_fillet',
  bearingBore: 'ui.p_bearing_bore', bearingDepth: 'ui.p_bearing_depth',
  cbPcd: 'ui.p_cb_pcd', bossRadius: 'ui.p_boss_radius', ribThickness: 'ui.p_rib_thickness',
  ribLength: 'ui.p_rib_length', ribHeight: 'ui.p_rib_height',
  coilDiameter: 'ui.p_coil_diameter', wire: 'ui.p_wire_diameter',
  splineTeeth: 'ui.p_spline_teeth', splineMajor: 'ui.p_spline_major', splineMinor: 'ui.p_spline_minor',
  tapPitch: 'ui.p_tap_pitch',
  flangeHeight: 'ui.p_flange_height', bendRadius: 'ui.p_bend_radius',
  plateWidth: 'ui.p_plate_width', knuckleDiameter: 'ui.p_knuckle_diameter', knuckles: 'ui.p_knuckles',
  pinDiameter: 'ui.p_pin_diameter', screwDiameter: 'ui.p_screw_diameter', screws: 'ui.p_screws', gap: 'ui.p_gap',
  lidThickness: 'ui.p_lid_thickness', lipHeight: 'ui.p_lip_height',
  lobeWidth: 'ui.p_lobe_width', lobeDepth: 'ui.p_lobe_depth',
  knobHole: 'ui.p_knob_hole', probeCount: 'ui.p_probe_count', probeDiameter: 'ui.p_probe_diameter',
  wireHole: 'ui.p_wire_hole', powerHole: 'ui.p_power_hole',
  boxLobeExtra: 'ui.p_box_lobe_extra', boxLobeLength: 'ui.p_box_lobe_length',
  boxLobeBlend: 'ui.p_box_lobe_blend', boxLobeEdgeHeight: 'ui.p_box_lobe_edge_height',
  boxLobeCrown: 'ui.p_box_lobe_crown', boxLobeBlendHeight: 'ui.p_box_lobe_blend_height',
  boxProbeWidth: 'ui.p_box_probe_width', boxProbeHeight: 'ui.p_box_probe_height',
  boxProbeInset: 'ui.p_box_probe_inset', boxProbeZ: 'ui.p_box_probe_z',
  boxProbeLength: 'ui.p_box_probe_length', boxProbeBend: 'ui.p_box_probe_bend',
  boxWireHole: 'ui.p_box_wire_hole', boxWireHeight: 'ui.p_box_wire_height',
  boxPowerHole: 'ui.p_box_power_hole', boxPowerOffset: 'ui.p_box_power_offset',
  boxPowerHeight: 'ui.p_box_power_height',
  boxScrewHole: 'ui.p_box_screw_hole', boxScrewHeight: 'ui.p_box_screw_height',
  boxLipInset: 'ui.p_box_lip_inset', boxLipThickness: 'ui.p_box_lip_thickness',
  boxClipWidth: 'ui.p_box_clip_width', boxClipThickness: 'ui.p_box_clip_thickness',
  boxClipDrop: 'ui.p_box_clip_drop', boxClipHole: 'ui.p_box_clip_hole',
  boxButtonHole: 'ui.p_box_button_hole', boxButtonInset: 'ui.p_box_button_inset',
  gripLength: 'ui.p_grip_length', gripDiameter: 'ui.p_grip_diameter',
  flutes: 'ui.p_flutes', fluteDepth: 'ui.p_flute_depth',
  transitionLength: 'ui.p_transition_length',
  threadDiameter: 'ui.p_thread_diameter', threadLength: 'ui.p_thread_length',
  collarLength: 'ui.p_collar_length',
  frontDiameter: 'ui.p_front_diameter', frontLength: 'ui.p_front_length',
  recessDiameter: 'ui.p_recess_diameter', recessDepth: 'ui.p_recess_depth',
  bodyLength: 'ui.p_body_length',
  bodyNoseLength: 'ui.p_body_nose_length', bodyNoseDiameter: 'ui.p_body_nose_diameter', tailRadius: 'ui.p_tail_radius',
  capsuleDiameter: 'ui.p_capsule_diameter', capsuleDepth: 'ui.p_capsule_depth', capsuleHeight: 'ui.p_capsule_height',
  cableHole: 'ui.p_cable_hole',
  popDiameter: 'ui.p_pop_diameter', popLength: 'ui.p_pop_length',
  foamDiameter: 'ui.p_foam_diameter', foamLength: 'ui.p_foam_length',
  popSleeveWall: 'ui.p_pop_sleeve_wall', popSlitWidth: 'ui.p_pop_slit_width', windowCorner: 'ui.p_window_corner',
  slotCount: 'ui.p_slot_count', slotWidth: 'ui.p_slot_width', slotLength: 'ui.p_slot_length',
  tripodLength: 'ui.p_tripod_length', adapterDiameter: 'ui.p_adapter_diameter', adapterBore: 'ui.p_adapter_bore',
  adapterSlitWidth: 'ui.p_adapter_slit_width',
  bossLength: 'ui.p_boss_length', threadDepth: 'ui.p_thread_depth', threadPitch: 'ui.p_thread_pitch',
  legCount: 'ui.p_tripod_leg_count',
  housingDiameter: 'ui.p_tripod_housing_diameter', housingLength: 'ui.p_tripod_housing_length',
  housingWall: 'ui.p_tripod_housing_wall', housingFloor: 'ui.p_tripod_housing_floor',
  hingeLugDiameter: 'ui.p_tripod_hinge_lug',
  hingePinDiameter: 'ui.p_tripod_hinge_pin', pinLength: 'ui.p_tripod_pin_length',
  legLength: 'ui.p_tripod_leg_length', legWidth: 'ui.p_tripod_leg_width',
  legThickness: 'ui.p_tripod_leg_thickness', legSpread: 'ui.p_tripod_leg_spread',
  footDiameter: 'ui.p_tripod_foot_diameter',
  headWidth: 'ui.p_tripod_head_width', headDepth: 'ui.p_tripod_head_depth',
  headBlockHeight: 'ui.p_tripod_head_height',
  bodySlotWidth: 'ui.p_tripod_slot_width', bodySlotBottom: 'ui.p_tripod_slot_bottom',
  hingeGap: 'ui.p_tripod_hinge_gap',
  legRibWidth: 'ui.p_tripod_leg_rib_width', legRibHeight: 'ui.p_tripod_leg_rib_height',
  footSocketDiameter: 'ui.p_tripod_foot_socket_diameter', footSocketWidth: 'ui.p_tripod_foot_socket_width',
  pinTabWidth: 'ui.p_tripod_pin_tab_width', pinTabThickness: 'ui.p_tripod_pin_tab_thickness',
  pinTabLength: 'ui.p_tripod_pin_tab_length', pinBoreDiameter: 'ui.p_tripod_pin_bore_diameter',
  pinBoreBottom: 'ui.p_tripod_pin_bore_bottom', pinLockHole: 'ui.p_tripod_pin_lock_hole',
  pinLockHeight: 'ui.p_tripod_pin_lock_height', pinPocketWidth: 'ui.p_tripod_pin_pocket_width',
  headPlateThickness: 'ui.p_tripod_head_plate_thickness', headEarWidth: 'ui.p_tripod_head_ear_width',
  headEarGap: 'ui.p_tripod_head_ear_gap', headHingeHeight: 'ui.p_tripod_head_hinge_height',
  headScrewHole: 'ui.p_tripod_head_screw_hole',
  mountThickness: 'ui.p_tripod_mount_thickness', mountWallHeight: 'ui.p_tripod_mount_wall_height',
  mountWallRadius: 'ui.p_tripod_mount_wall_radius', mountCenterHole: 'ui.p_tripod_mount_center_hole',
  mountScrewHole: 'ui.p_tripod_mount_screw_hole',
  knobDiameter: 'ui.p_tripod_knob_diameter', knobThickness: 'ui.p_tripod_knob_thickness',
  knobTeeth: 'ui.p_tripod_knob_teeth', knobToothDepth: 'ui.p_tripod_knob_tooth_depth',
  boltCenterHole: 'ui.p_tripod_bolt_center_hole',
  capDiameter: 'ui.p_cap_diameter', capHeight: 'ui.p_cap_height',
  capWall: 'ui.p_cap_wall', capFloor: 'ui.p_cap_floor', capThreadWidth: 'ui.p_cap_thread_width',
  capRibs: 'ui.p_cap_ribs', capRibDiameter: 'ui.p_cap_rib_diameter',
  capBossDiameter: 'ui.p_cap_boss_diameter', capBossWall: 'ui.p_cap_boss_wall', capBossHeight: 'ui.p_cap_boss_height',
  capSupportWall: 'ui.p_cap_support_wall', capSupportSlots: 'ui.p_cap_support_slots',
  capSupportSlotWidth: 'ui.p_cap_support_slot_width',
}

/** Which parameter keys each kind exposes, in display order. */
export const GENERATED_PARAM_KEYS: Record<GeneratedPartKind, string[]> = {
  box: ['width', 'height', 'depth', 'fillet'],
  cylinder: ['diameter', 'height'],
  sphere: ['diameter'],
  cone: ['diameter', 'topDiameter', 'height'],
  torus: ['diameter', 'tube'],
  prism: ['diameter', 'height', 'sides'],
  bolt: ['diameter', 'length', 'pitch', 'acrossFlats', 'headHeight'],
  nut: ['diameter', 'height', 'pitch', 'acrossFlats'],
  threadedRod: ['diameter', 'length', 'pitch', 'boreDiameter', 'boreDepth', 'borePitch'],
  threadedCylinder: ['diameter', 'length', 'pitch', 'chamfer'],
  gear: ['teeth', 'module', 'thickness', 'bore', 'pressureAngle', 'addendum', 'dedendum', 'helixAngle', 'rim', 'rackHeight'],
  pulley: ['diameter', 'width', 'groove', 'bore', 'teeth', 'pitch', 'grooves', 'crown'],
  bevelGear: ['teeth', 'module', 'thickness', 'bore', 'taper'],
  wormGear: ['wheelTeeth', 'module', 'wheelThickness', 'wheelBore', 'shaftLength', 'shaftDiameter'],
  planetaryGear: ['ringTeeth', 'sunTeeth', 'module', 'thickness', 'rim', 'planets'],
  hypoidGear: ['teeth', 'pinionTeeth', 'module', 'thickness', 'bore', 'offset'],
  hinge: ['length', 'plateWidth', 'thickness', 'knuckleDiameter', 'knuckles', 'pinDiameter', 'screwDiameter', 'screws', 'gap'],
  coil: ['coilDiameter', 'wire', 'length', 'turns'],
  splineShaft: ['splineTeeth', 'splineMajor', 'splineMinor', 'length'],
  rib: ['ribLength', 'ribHeight', 'thickness'],
  pipe: ['outerDiameter', 'wall', 'length'],
  sketch: ['width', 'depth', 'height', 'sides'],
  sheetMetalBracket: ['width', 'depth', 'flangeHeight', 'thickness', 'bendRadius', 'holeDiameter', 'holeCount'],
  printedBox: [
    'length', 'width', 'height', 'wall', 'floor', 'cornerRadius', 'edgeRadius',
    'boxLobeExtra', 'boxLobeLength', 'boxLobeBlend', 'boxLobeEdgeHeight', 'boxLobeCrown', 'boxLobeBlendHeight',
    'boxProbeWidth', 'boxProbeHeight', 'boxProbeInset', 'boxProbeZ', 'boxProbeLength', 'boxProbeBend',
    'boxWireHole', 'boxWireHeight', 'boxPowerHole', 'boxPowerOffset', 'boxPowerHeight',
    'boxScrewHole', 'boxScrewHeight',
    'lidThickness', 'lipHeight', 'boxLipInset', 'boxLipThickness',
    'boxClipWidth', 'boxClipThickness', 'boxClipDrop', 'boxClipHole',
    'boxButtonHole', 'boxButtonInset',
  ],
  printedMicrophone: [
    'bodyDiameter', 'bodyLength', 'wall', 'bodyNoseLength', 'bodyNoseDiameter', 'tailRadius',
    'capsuleDiameter', 'capsuleDepth', 'capsuleHeight', 'cableHole',
    'popDiameter', 'popLength', 'foamDiameter', 'foamLength',
    'popSleeveWall', 'popSlitWidth', 'windowCorner',
    'slotCount', 'slotWidth', 'slotLength',
    'tripodLength', 'adapterDiameter', 'adapterBore', 'adapterSlitWidth', 'bossDiameter', 'bossLength',
    'threadDiameter', 'threadDepth', 'threadPitch',
  ],
  printedTripod: [
    'legCount', 'housingDiameter', 'housingLength', 'housingWall', 'housingFloor',
    'hubDiameter', 'bodySlotWidth', 'bodySlotBottom', 'hingeLugDiameter', 'hingePinDiameter', 'hingeGap',
    'legLength', 'legWidth', 'legThickness', 'legRibWidth', 'legRibHeight',
    'footDiameter', 'footSocketDiameter', 'footSocketWidth',
    'pinDiameter', 'pinLength', 'pinTabWidth', 'pinTabThickness', 'pinTabLength',
    'pinBoreDiameter', 'pinBoreBottom', 'pinLockHole', 'pinLockHeight', 'pinPocketWidth',
    'headWidth', 'headDepth', 'headBlockHeight', 'headPlateThickness', 'headEarWidth',
    'headEarGap', 'headHingeHeight', 'headScrewHole',
    'mountThickness', 'mountWallHeight', 'mountWallRadius', 'mountCenterHole', 'mountScrewHole',
    'threadDiameter', 'threadLength', 'threadPitch',
    'knobDiameter', 'knobThickness', 'knobTeeth', 'knobToothDepth', 'boltCenterHole',
  ],
  printedCap: [
    'capDiameter', 'capHeight', 'capWall', 'capFloor',
    'threadPitch', 'threadLength', 'threadDepth', 'capThreadWidth',
    'capRibs', 'capRibDiameter',
    'capBossDiameter', 'capBossWall', 'capBossHeight',
    'capSupportWall', 'capSupportSlots', 'capSupportSlotWidth',
  ],
  universalHandle: [
    'gripLength', 'gripDiameter', 'flangeDiameter', 'flangeThickness',
    'flutes', 'fluteDepth', 'transitionLength',
    'threadDiameter', 'threadLength', 'pitch', 'acrossFlats', 'collarLength',
    'frontDiameter', 'frontLength', 'recessDiameter', 'recessDepth', 'bore',
  ],
  flywheelHousing: ['size', 'cornerRadius', 'flangeThickness', 'height', 'wall', 'bodyDiameter', 'bore', 'bearingBore', 'bearingDepth', 'ribs', 'ribThickness', 'bossRadius', 'pcd', 'tapCount', 'tapDrill', 'tapPitch', 'cbPcd', 'cbCount', 'cbDrill', 'cbDiameter', 'cbDepth'],
  supportBracket: ['length', 'width', 'baseHeight', 'height', 'cornerRadius', 'padSize', 'bossDiameter', 'bore', 'armAngle'],
  electronicsEnclosure: ['length', 'width', 'height', 'wall', 'floor', 'cornerRadius', 'chamfer'],
  vBeltPulley: ['width', 'hubDiameter', 'hubLength', 'shoulderDiameter', 'shoulderLength', 'outerDiameter', 'landStep', 'flangeDiameter', 'rootDiameter', 'rootStep', 'groovePitch', 'landWidth', 'rimWidth', 'grooveAngle', 'bore', 'crossHole', 'chamfer'],
  wormPulley: ['outerDiameter', 'rootDiameter', 'width', 'grooves', 'groovePitch', 'grooveTop', 'grooveAngle', 'grooveFillet', 'hubDiameter', 'hubLength', 'bore', 'keyway', 'keywayDepth', 'counterBore', 'counterDepth', 'crossHole', 'chamfer', 'flangeDiameter', 'flangeThickness', 'pcd', 'holeCount', 'holeDiameter'],
}

export function defaultSpec(kind: GeneratedPartKind): GeneratedSpec {
  return {
    kind,
    params: { ...GENERATED_DEFAULTS[kind] },
    meta: { ...(GENERATED_META_DEFAULTS[kind] ?? {}) },
  }
}


/** Helical compression spring along +Y: round wire swept along a helix. */
function coilSpring(coilDiameter: number, wire: number, length: number, turns: number): BufferGeometry {
  const wireRadius = Math.max(0.05, wire / 2)
  // Coil diameter is the outside diameter, so the wire centreline sits one radius inside.
  const helixRadius = Math.max(wireRadius + 0.05, coilDiameter / 2 - wireRadius)
  const count = Math.max(1, Math.round(turns))
  const height = Math.max(wire, length)
  const steps = Math.max(24, count * 24)
  const points: Vector3[] = []
  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps
    const angle = t * count * Math.PI * 2
    points.push(new Vector3(Math.cos(angle) * helixRadius, wireRadius + t * (height - wire), Math.sin(angle) * helixRadius))
  }
  const curve = new CatmullRomCurve3(points)
  return new TubeGeometry(curve, Math.max(32, steps * 2), wireRadius, 12, false)
}


/** Straight-sided spline shaft: alternating tip and root lands extruded along +Y. */
function splineShaft(teeth: number, major: number, minor: number, length: number): BufferGeometry {
  const count = Math.max(3, Math.round(teeth))
  const outer = Math.max(1, major / 2)
  const inner = Math.max(0.5, Math.min(minor / 2, outer - 0.5))
  const shape = new Shape()
  const step = (Math.PI * 2) / count
  const rootHalf = step * 0.27
  const tipHalf = step * 0.16
  let started = false
  for (let index = 0; index < count; index += 1) {
    const center = index * step
    const outline: [number, number][] = [
      [center - tipHalf, outer],
      [center + tipHalf, outer],
      [center + rootHalf, inner],
      [center + step - rootHalf, inner],
    ]
    for (const [angle, radius] of outline) {
      const x = Math.cos(angle) * radius
      const y = -Math.sin(angle) * radius
      if (!started) { shape.moveTo(x, y); started = true } else shape.lineTo(x, y)
    }
  }
  shape.closePath()
  const geometry = new ExtrudeGeometry(shape, { depth: Math.max(1, length), bevelEnabled: false, curveSegments: 8 })
  return geometry.rotateX(-Math.PI / 2)
}


/** Triangular stiffening rib: a vertical gusset plate standing on Y=0, thickness along Z. */
function buildRib(length: number, height: number, thickness: number): BufferGeometry {
  const base = Math.max(1, length)
  const rise = Math.max(1, height)
  const wall = Math.max(0.2, thickness)
  const shape = new Shape()
  shape.moveTo(0, 0)
  shape.lineTo(base, 0)
  shape.lineTo(0, rise)
  shape.closePath()
  const geometry = new ExtrudeGeometry(shape, { depth: wall, bevelEnabled: false, curveSegments: 4 })
  geometry.translate(0, 0, -wall / 2)
  geometry.computeVertexNormals()
  return geometry
}

/** Hollow pipe: outer diameter, wall thickness and length, standing on Y=0. */
function buildPipe(outerDiameter: number, wall: number, length: number): BufferGeometry {
  const outer = Math.max(0.5, outerDiameter / 2)
  const thickness = Math.max(0.1, Math.min(wall, outer - 0.05))
  const inner = Math.max(0.05, outer - thickness)
  const height = Math.max(0.5, length)
  // Closed profile: bottom ring, outer wall, top ring, inner wall back down.
  const profile = [
    new Vector2(inner, 0), new Vector2(outer, 0),
    new Vector2(outer, height), new Vector2(inner, height),
    new Vector2(inner, 0),
  ]
  const geometry = new LatheGeometry(profile, 48)
  geometry.computeVertexNormals()
  return geometry
}

export function buildGeneratedPart(kind: GeneratedPartKind, params: GeneratedParams = {}, meta: GeneratedMeta = {}): BufferGeometry {
  const p = { ...GENERATED_DEFAULTS[kind], ...params }
  // Fillet / chamfer are stored in the meta so they survive parameter edits.
  const edge = Math.max(0, Number(meta.edge) || 0)
  const scope: EdgeScope = meta.edgeScope === 'top' || meta.edgeScope === 'bottom' ? meta.edgeScope : 'all'
  const side: EdgeSide = meta.edgeSide === 'inner' ? 'inner' : 'outer'
  if (edge > 0.01) {
    p.edge = edge
    p.edgeRound = meta.edgeRound === '1' ? 1 : 0
  }
  switch (kind) {
    case 'box': return box(p.width, p.height, p.depth, p.fillet, p.edge ?? 0, p.edgeRound === 1, scope, side)
    case 'cylinder': return p.edge
      ? roundedBody(circlePlan(Math.max(0.5, p.diameter / 2)), p.height, p.edge, p.edgeRound === 1, scope, side)
      : new CylinderGeometry(p.diameter / 2, p.diameter / 2, p.height, 48).translate(0, p.height / 2, 0)
    case 'sphere': return new SphereGeometry(p.diameter / 2, 48, 32).translate(0, p.diameter / 2, 0)
    case 'cone': return p.edge
      ? roundedCone(Math.max(0, p.topDiameter) / 2, Math.max(0.1, p.diameter) / 2, p.height, p.edge, p.edgeRound === 1, scope, side)
      : new CylinderGeometry(Math.max(0, p.topDiameter) / 2, p.diameter / 2, p.height, 48).translate(0, p.height / 2, 0)
    case 'torus': return new TorusGeometry(p.diameter / 2, p.tube, 24, 64).rotateX(Math.PI / 2).translate(0, p.tube, 0)
    case 'coil': return coilSpring(p.coilDiameter, p.wire, p.length, p.turns)
    case 'splineShaft': return splineShaft(p.splineTeeth, p.splineMajor, p.splineMinor, p.length)
    case 'rib': return buildRib(p.ribLength, p.ribHeight, p.thickness)
    case 'pipe': return buildPipe(p.outerDiameter, p.wall, p.length)
    case 'prism': return p.edge
      ? roundedBody(polygonPlan(Math.max(0.5, p.diameter / 2), Math.max(3, Math.round(p.sides))), p.height, p.edge, p.edgeRound === 1, scope, side)
      : new CylinderGeometry(p.diameter / 2, p.diameter / 2, p.height, Math.max(3, Math.round(p.sides))).translate(0, p.height / 2, 0)
    case 'bolt': return bolt(p.diameter, p.length, p.pitch, p.acrossFlats, p.headHeight, meta.head ?? 'hex')
    case 'nut': return nut(p.diameter, p.height, p.pitch, p.acrossFlats, p.edge, p.edgeRound === 1)
    case 'threadedRod': return threadedRod(p.diameter, p.length, p.pitch, p.boreDiameter, p.boreDepth, p.borePitch)
    case 'threadedCylinder': return threadedCylinder(p.diameter, p.length, p.pitch, p.chamfer)
    case 'gear': return gear(p, meta.type as GearType | undefined)
    case 'bevelGear': return bevelGear(p)
    case 'wormGear': return wormGear(p)
    case 'planetaryGear': return planetaryGear(p)
    case 'hypoidGear': return hypoidGear(p)
    case 'flywheelHousing': case 'supportBracket': case 'electronicsEnclosure': case 'vBeltPulley': case 'wormPulley':
      return buildDrawingPart(kind, p)
    case 'pulley': return pulley(p, meta.type as PulleyType | undefined, meta.profile)
    case 'hinge': return buildHinge(p, (meta.type as HingeType | undefined) ?? 'butt')
    case 'sheetMetalBracket': return buildSheetMetalBracket(p, meta)
    case 'printedBox': return buildPrintedBox(p, meta.part === 'lid' ? 'lid' : 'body')
    case 'printedMicrophone': return buildPrintedMicrophone(p, (meta.part ?? 'body') as PrintedMicrophonePart)
    case 'printedTripod': return buildPrintedTripod(p, (meta.part ?? 'housing') as PrintedTripodPart)
    case 'printedCap': return buildPrintedCap(p, (meta.part === 'support' ? 'support' : 'body') as PrintedCapPart)
    case 'universalHandle': return buildUniversalHandle(p)
    case 'sketch': return sketch(p, meta.plane as SketchPlane | undefined, meta.profile as SketchProfile | undefined)
    default: return new BoxGeometry(40, 20, 40)
  }
}

/** Extrude a closed silhouette with an optional bevel (chamfer or fillet). */
function extrudeSilhouette(shape: Shape, depth: number, edge = 0, round = false, segments = 48): ExtrudeGeometry {
  const bevel = Math.max(0, Math.min(edge, depth * 0.45))
  return new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0.05,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: round ? 4 : 1,
    curveSegments: segments,
  })
}


/* -------------------------------------------------------------------------- */
/* Primitives                                                                 */
/* -------------------------------------------------------------------------- */

function box(width: number, height: number, depth: number, fillet: number, edge = 0, round = false, scope: EdgeScope = 'all', side: EdgeSide = 'outer'): BufferGeometry {
  const corner = Math.max(0, Math.min(fillet, Math.min(width, depth) / 2 - 0.5))
  if (edge <= 0.05) {
    // No edge treatment: a sharp box, unless the plan corners are rounded.
    if (corner <= 0.05) return new BoxGeometry(width, height, depth).translate(0, height / 2, 0)
    return roundedBody(roundedRectPlan(width, depth, corner), height, 0, false, 'all', 'outer')
  }
  return roundedBody(roundedRectPlan(width, depth, corner), height, edge, round, scope, side)
}

/* -------------------------------------------------------------------------- */
/* Edge treatment (fillet / chamfer, outer or inner)                          */
/* -------------------------------------------------------------------------- */

/** Closed plan outline of a rounded rectangle, counter-clockwise in X/Z. */
function roundedRectPlan(width: number, depth: number, corner: number, arcSegments = 6): Vector2[] {
  const halfWidth = Math.max(0.25, width / 2)
  const halfDepth = Math.max(0.25, depth / 2)
  const radius = Math.max(0, Math.min(corner, halfWidth - 0.01, halfDepth - 0.01))
  if (radius <= 0.01) {
    return [
      new Vector2(-halfWidth, -halfDepth), new Vector2(halfWidth, -halfDepth),
      new Vector2(halfWidth, halfDepth), new Vector2(-halfWidth, halfDepth),
    ]
  }
  const corners = [
    { cx: halfWidth - radius, cy: -halfDepth + radius, start: -Math.PI / 2 },
    { cx: halfWidth - radius, cy: halfDepth - radius, start: 0 },
    { cx: -halfWidth + radius, cy: halfDepth - radius, start: Math.PI / 2 },
    { cx: -halfWidth + radius, cy: -halfDepth + radius, start: Math.PI },
  ]
  const points: Vector2[] = []
  for (const cornerArc of corners) {
    for (let index = 0; index <= arcSegments; index += 1) {
      const angle = cornerArc.start + (index / arcSegments) * (Math.PI / 2)
      points.push(new Vector2(
        cornerArc.cx + Math.cos(angle) * radius,
        cornerArc.cy + Math.sin(angle) * radius,
      ))
    }
  }
  return points
}

function circlePlan(radius: number, segments = 64): Vector2[] {
  const points: Vector2[] = []
  for (let index = 0; index < segments; index += 1) {
    const angle = (index / segments) * Math.PI * 2
    points.push(new Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius))
  }
  return points
}

function polygonPlan(radius: number, sides: number): Vector2[] {
  const count = Math.max(3, Math.round(sides))
  const points: Vector2[] = []
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2
    points.push(new Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius))
  }
  return points
}

/** The sharp plan of a regular prism, in the same orientation as the builder. */
export function prismPlan(radius: number, sides: number): Vector2[] {
  return polygonPlan(radius, sides)
}

export interface PrismCornerTreatment {
  radius: number
  side: EdgeSide
}

/**
 * Round, chamfer or cove selected corners of a prism plan.
 *
 * A prism's vertical side edges are the polygon corners; treating them is a 2D
 * operation on the plan. Doing it here is exact for any number of sides, while
 * overlapping 3D cutters tore square and octagonal prisms.
 */
export function treatPrismPlan(
  plan: Vector2[],
  treatments: Array<PrismCornerTreatment | null>,
  round: boolean,
  steps = round ? 6 : 4,
): Vector2[] {
  const count = plan.length
  const points: Vector2[] = []
  const arc = (center: Vector2, radius: number, from: Vector2, to: Vector2) => {
    const a0 = Math.atan2(from.y - center.y, from.x - center.x)
    let delta = Math.atan2(to.y - center.y, to.x - center.x) - a0
    while (delta > Math.PI) delta -= Math.PI * 2
    while (delta < -Math.PI) delta += Math.PI * 2
    for (let step = 0; step <= steps; step += 1) {
      const angle = a0 + delta * (step / steps)
      points.push(new Vector2(center.x + Math.cos(angle) * radius, center.y + Math.sin(angle) * radius))
    }
  }
  for (let index = 0; index < count; index += 1) {
    const current = plan[index]
    const previous = plan[(index - 1 + count) % count]
    const next = plan[(index + 1) % count]
    const treatment = treatments[index]
    if (!treatment || !(treatment.radius > 1e-4)) {
      points.push(current.clone())
      continue
    }
    const inDir = new Vector2().subVectors(current, previous).normalize()
    const outDir = new Vector2().subVectors(next, current).normalize()
    const side = Math.min(current.distanceTo(previous), current.distanceTo(next))
    const radius = Math.min(treatment.radius, side * 0.45)
    if (treatment.side === 'outer') {
      const turn = Math.atan2(inDir.x * outDir.y - inDir.y * outDir.x, inDir.dot(outDir))
      const alpha = Math.PI - Math.abs(turn)
      const tangent = Math.min(radius / Math.max(1e-3, Math.tan(Math.max(1e-3, alpha / 2))), side * 0.45)
      const tangentIn = current.clone().addScaledVector(inDir, -tangent)
      const tangentOut = current.clone().addScaledVector(outDir, tangent)
      if (!round) {
        // Two points are enough for a straight bevel. Interpolating extra
        // points put collinear vertices in the plan; earcut drops them, which
        // left open edges in the caps of a prism whose every edge is chamfered.
        points.push(tangentIn.clone())
        points.push(tangentOut.clone())
        continue
      }
      const inNormal = new Vector2(-inDir.y, inDir.x)
      const outNormal = new Vector2(-outDir.y, outDir.x)
      const bisector = new Vector2(inNormal.x + outNormal.x, inNormal.y + outNormal.y).normalize()
      const center = current.clone().addScaledVector(bisector, radius / Math.max(1e-3, Math.sin(Math.max(1e-3, alpha / 2))))
      arc(center, radius, tangentIn, tangentOut)
    } else {
      const tangentIn = current.clone().addScaledVector(inDir, -radius)
      const tangentOut = current.clone().addScaledVector(outDir, radius)
      if (!round) {
        // Two points are enough for a straight bevel. Interpolating extra
        // points put collinear vertices in the plan; earcut drops them, which
        // left open edges in the caps of a prism whose every edge is chamfered.
        points.push(tangentIn.clone())
        points.push(tangentOut.clone())
        continue
      }
      // Concave cove centred on the corner; the minor arc lies inside the plan.
      arc(current, radius, tangentIn, tangentOut)
    }
  }
  return points
}

/** Extrude a (possibly treated) prism plan, with optional top/bottom rim treatment. */
export function prismFromPlan(
  plan: Vector2[],
  height: number,
  edge: number,
  round: boolean,
  scope: EdgeScope,
  side: EdgeSide,
): BufferGeometry {
  return roundedBody(plan, height, edge, round, scope, side)
}

/**
 * How far the plan shrinks at height `y` for an edge treatment.
 *
 * Outer rounds the rim off (convex), inner carves a concave rounding into the
 * rim — the two laws differ only by which end of the arc is tangent to the
 * side, which is what makes an inside radius look "reversed".
 */
function edgeInset(edge: number, round: boolean, side: EdgeSide, scope: EdgeScope, height: number, y: number): number {
  if (!(edge > 0.011)) return 0
  const radius = Math.min(edge, height * 0.49)
  const measure = (distance: number) => {
    // Outside the treatment zone the wall keeps its nominal size.
    if (distance >= radius) return 0
    const u = Math.max(0, distance)
    // Chamfer: straight 45° bevel, full size at the end tapering to nothing.
    if (!round) return radius - u
    // Outer: convex rounding — the end face is inset, the wall is tangent.
    if (side === 'outer') return radius - Math.sqrt(Math.max(0, radius * radius - (radius - u) * (radius - u)))
    // Inner: a cove at the rim — the face is cut back by the radius and the wall
    // returns to nominal at that depth (the concave quarter circle). The old law
    // had the two ends swapped: it scooped the wall *below* the rim and left the
    // rim sharp, which is the "no inner radius, ugly corners" report.
    return Math.sqrt(Math.max(0, radius * radius - u * u))
  }
  let inset = 0
  if (scope !== 'top') inset = Math.max(inset, measure(y))
  if (scope !== 'bottom') inset = Math.max(inset, measure(height - y))
  return inset
}

/** Offset a counter-clockwise closed outline inwards by `distance` (mitered). */
function offsetPlan(plan: Vector2[], distance: number): Vector2[] {
  const count = plan.length
  if (distance <= 0.001) return plan.map((point) => point.clone())
  const normals: Vector2[] = []
  for (let index = 0; index < count; index += 1) {
    const current = plan[index]
    const next = plan[(index + 1) % count]
    const edge = new Vector2(next.x - current.x, next.y - current.y)
    if (edge.lengthSq() < 1e-9) edge.set(0, 1)
    edge.normalize()
    // Inward normal of a counter-clockwise outline.
    normals.push(new Vector2(-edge.y, edge.x))
  }
  const offset: Vector2[] = []
  for (let index = 0; index < count; index += 1) {
    const incoming = normals[(index - 1 + count) % count]
    const outgoing = normals[index]
    const sum = new Vector2(incoming.x + outgoing.x, incoming.y + outgoing.y)
    const denominator = 1 + incoming.dot(outgoing)
    if (denominator < 0.05) {
      offset.push(new Vector2(plan[index].x + outgoing.x * distance, plan[index].y + outgoing.y * distance))
      continue
    }
    // Mitre length is clamped so a sharp corner cannot spike the wall outwards.
    const miter = Math.min(distance / denominator, distance * 3)
    offset.push(new Vector2(plan[index].x + sum.x * miter, plan[index].y + sum.y * miter))
  }
  return offset
}

/**
 * Build an extruded body from a plan outline with an edge treatment.
 *
 * Every height level is the plan offset inwards by the current inset, so the
 * wall stays parallel to the nominal size — mid-height keeps the exact part
 * size while only the treated ends are rounded or bevelled.
 */
function roundedBody(plan: Vector2[], height: number, edge: number, round: boolean, scope: EdgeScope, side: EdgeSide): BufferGeometry {
  const safeHeight = Math.max(0.4, height)
  const radius = Math.max(0, Math.min(edge, safeHeight * 0.49))
  const planRadius = plan.reduce((largest, point) => Math.max(largest, point.length()), 0.01)
  // A treated corner is a finely tessellated arc. Offsetting such an outline
  // inwards by that arc's full radius collapses it to its centre and leaves
  // duplicate vertices; earcut then drops them, opening the cap. Limit the rim
  // treatment so every corner keeps a real, simple outline (0.8 of its local
  // radius is enough to stay clear of the collapse).
  let cornerLimit = Infinity
  for (let index = 0; index < plan.length; index += 1) {
    const previous = plan[(index - 1 + plan.length) % plan.length]
    const current = plan[index]
    const next = plan[(index + 1) % plan.length]
    const ab = new Vector2().subVectors(current, previous)
    const bc = new Vector2().subVectors(next, current)
    const cross = Math.abs(ab.x * bc.y - ab.y * bc.x)
    if (ab.lengthSq() > 1e-9 && bc.lengthSq() > 1e-9 && cross > 1e-6) {
      const ca = new Vector2().subVectors(previous, next)
      const circumradius = (ab.length() * bc.length() * ca.length()) / (2 * cross)
      cornerLimit = Math.min(cornerLimit, circumradius)
    }
  }
  const insetLimit = Number.isFinite(cornerLimit) ? cornerLimit * 0.8 : Infinity
  const levels = new Set<number>()
  levels.add(0)
  levels.add(safeHeight)
  const steps = 20
  for (let index = 0; index <= steps; index += 1) levels.add((index / steps) * safeHeight)
  if (radius > 0.01) {
    // Extra rings inside the treatment zone keep the arc smooth.
    for (const end of scope === 'all' ? [0, safeHeight] : scope === 'top' ? [safeHeight] : [0]) {
      for (let index = 0; index <= 6; index += 1) {
        const distance = (index / 6) * radius
        const y = end === 0 ? distance : safeHeight - distance
        levels.add(Math.min(safeHeight, Math.max(0, y)))
      }
    }
  }
  const sorted = [...levels].sort((first, second) => first - second)
  const count = plan.length
  const positions: number[] = []
  for (const y of sorted) {
    const inset = Math.min(edgeInset(radius, round, side, scope, safeHeight, y), planRadius * 0.9, insetLimit)
    const level = offsetPlan(plan, inset)
    for (const point of level) positions.push(point.x, y, point.y)
  }
  const indices: number[] = []
  for (let level = 0; level < sorted.length - 1; level += 1) {
    for (let index = 0; index < count; index += 1) {
      const next = (index + 1) % count
      const a = level * count + index
      const b = level * count + next
      const c = (level + 1) * count + next
      const d = (level + 1) * count + index
      indices.push(a, c, b, a, d, c)
    }
  }
  // Caps: the bottom keeps the outline order, the top is reversed. A treated
  // prism plan can be concave (inner coves), so triangulate the real polygon
  // instead of fanning from its first point. The cap must use the same offset
  // plan as its end ring: a nominal plan left a sharp flange outside the
  // rounded/coved rim (most obvious on a prism's inner cove).
  const topStart = (sorted.length - 1) * count
  const bottomPlan = offsetPlan(plan, Math.min(edgeInset(radius, round, side, scope, safeHeight, 0), planRadius * 0.9, insetLimit))
  const topPlan = offsetPlan(plan, Math.min(edgeInset(radius, round, side, scope, safeHeight, safeHeight), planRadius * 0.9, insetLimit))
  const capIndices = (outline: Vector2[], top: boolean) => {
    let faces: number[][] = []
    try {
      faces = ShapeUtils.triangulateShape(outline, []) as number[][]
    } catch {
      faces = []
    }
    if (!faces.length) {
      for (let index = 1; index < count - 1; index += 1) {
        if (top) indices.push(topStart, topStart + index + 1, topStart + index)
        else indices.push(0, index, index + 1)
      }
      return
    }
    const area = (face: number[]) => {
      const a = outline[face[0]]
      const b = outline[face[1]]
      const c = outline[face[2]]
      return a && b && c ? (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) : 0
    }
    const pushFace = (face: number[]) => {
      // In the (x, z) plane a positive area faces down.
      const down = area(face) > 0
      const base = top ? topStart : 0
      const [a, b, c] = face
      // The top must wind opposite to the bottom so its normal points up.
      if (top === down) {
        indices.push(base + a, base + c, base + b)
      } else {
        indices.push(base + a, base + b, base + c)
      }
    }
    for (const face of faces) pushFace(face)
  }
  capIndices(bottomPlan, false)
  capIndices(topPlan, true)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

/**
 * Cone with the same rim treatment as `roundedBody`, but the outline radius
 * tapers with height. A cone used to ignore `edge` entirely, so "Noapaļot /
 * Šķautņot" did nothing on it.
 */
function roundedCone(topRadius: number, bottomRadius: number, height: number, edge: number, round: boolean, scope: EdgeScope, side: EdgeSide, segments = 64): BufferGeometry {
  const safeHeight = Math.max(0.4, height)
  const radius = Math.max(0, Math.min(edge, safeHeight * 0.49))
  const levels = new Set<number>()
  levels.add(0)
  levels.add(safeHeight)
  const steps = 20
  for (let index = 0; index <= steps; index += 1) levels.add((index / steps) * safeHeight)
  if (radius > 0.01) {
    for (const end of scope === 'all' ? [0, safeHeight] : scope === 'top' ? [safeHeight] : [0]) {
      for (let index = 0; index <= 6; index += 1) {
        const distance = (index / 6) * radius
        levels.add(Math.min(safeHeight, Math.max(0, end === 0 ? distance : safeHeight - distance)))
      }
    }
  }
  const sorted = [...levels].sort((first, second) => first - second)
  const positions: number[] = []
  for (const y of sorted) {
    const nominal = Math.max(0.01, bottomRadius + (topRadius - bottomRadius) * (y / safeHeight))
    const inset = Math.min(edgeInset(radius, round, side, scope, safeHeight, y), nominal * 0.9)
    const levelRadius = Math.max(0.01, nominal - inset)
    for (let index = 0; index < segments; index += 1) {
      const angle = (index / segments) * Math.PI * 2
      positions.push(Math.cos(angle) * levelRadius, y, Math.sin(angle) * levelRadius)
    }
  }
  const indices: number[] = []
  for (let level = 0; level < sorted.length - 1; level += 1) {
    for (let index = 0; index < segments; index += 1) {
      const next = (index + 1) % segments
      const a = level * segments + index
      const b = level * segments + next
      const c = (level + 1) * segments + next
      const d = (level + 1) * segments + index
      indices.push(a, c, b, a, d, c)
    }
  }
  const topStart = (sorted.length - 1) * segments
  for (let index = 1; index < segments - 1; index += 1) {
    indices.push(0, index, index + 1)
    indices.push(topStart, topStart + index + 1, topStart + index)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

/* -------------------------------------------------------------------------- */
/* Threads                                                                    */
/* -------------------------------------------------------------------------- */
/**
 * Depth of a metric thread: the ridge grows from the core out to the nominal
 * radius. About 0.613 of the pitch; kept a little softer so small diameters
 * stay printable.
 */
function threadDepth(diameter: number, pitch: number): number {
  return threadDepthFor(pitch, diameter)
}

function externalThread(radius: number, from: number, to: number, pitch: number, diameter: number): BufferGeometry {
  return externalThreadRidge(radius, from, to, pitch, diameter)
}

function internalThread(radius: number, from: number, to: number, pitch: number, diameter: number): BufferGeometry {
  return internalThreadRidge(radius, from, to, pitch, diameter)
}

/* Screw heads ------------------------------------------------------------- */

/** Shared CSG evaluator: no material groups, booleans only for geometry. */
const csgEvaluator = new Evaluator()
csgEvaluator.useGroups = false

function asBrush(geometry: BufferGeometry): Brush {
  const brush = new Brush(geometry)
  brush.updateMatrixWorld(true)
  return brush
}

/** Carve every tool solid out of `body`, returning plain position geometry. */
function csgSubtract(body: BufferGeometry, tools: BufferGeometry[]): BufferGeometry {
  if (!tools.length) return body
  let brush = asBrush(body)
  for (const tool of tools) brush = csgEvaluator.evaluate(brush, asBrush(tool), SUBTRACTION)
  const geometry = brush.geometry.clone()
  geometry.deleteAttribute('uv')
  geometry.deleteAttribute('color')
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

/**
 * Cone cutters for the countersunk mouth of a threaded bore. Real nuts and
 * tapped blocks flare the bore open at the entry with a 15–30° chamfer, which
 * is what makes the first thread visible instead of a hidden hole.
 */
function boreMouthCutters(height: number, boreRadius: number, chamfer: number): BufferGeometry[] {
  const size = Math.max(0.2, Math.min(chamfer, boreRadius * 0.45, height * 0.22))
  const overhang = 0.01
  const top = new CylinderGeometry(boreRadius + size, boreRadius, size + overhang, 48)
    .translate(0, height - size / 2 + overhang / 2, 0)
  const bottom = new CylinderGeometry(boreRadius, boreRadius + size, size + overhang, 48)
    .translate(0, size / 2 - overhang / 2, 0)
  return [top, bottom]
}

/** Every head the part builder offers, in driving-tool order. */
export const BOLT_HEAD_STYLES = ['hex', 'socket', 'torx', 'phillips', 'slotted', 'square', 'pan', 'button', 'countersunk', 'none'] as const

export type BoltHeadStyle = (typeof BOLT_HEAD_STYLES)[number]

function polygonShape(sides: number, radius: number, rotation = 0): Shape {
  const shape = new Shape()
  for (let index = 0; index < sides; index += 1) {
    const angle = rotation + (index / sides) * Math.PI * 2
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    if (index === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  return shape
}

function circleShape(radius: number): Shape {
  const shape = new Shape()
  shape.absarc(0, 0, radius, 0, Math.PI * 2, false)
  return shape
}

/** Torx recess: six lobes, alternating long and short points. */
function starPath(lobes: number, outer: number, inner: number): Path {
  const path = new Path()
  const steps = lobes * 4
  for (let index = 0; index < steps; index += 1) {
    const angle = (index / steps) * Math.PI * 2
    const radius = index % 4 === 0 ? outer : index % 4 === 2 ? inner : (outer + inner) / 2
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    if (index === 0) path.moveTo(x, y)
    else path.lineTo(x, y)
  }
  path.closePath()
  return path
}

/** Phillips recess: a plus sign, the two arms sharing one outline. */
function crossPath(span: number, width: number): Path {
  const half = span / 2
  const arm = width / 2
  const points: Array<[number, number]> = [
    [-arm, half], [arm, half], [arm, arm], [half, arm], [half, -arm], [arm, -arm],
    [arm, -half], [-arm, -half], [-arm, -arm], [-half, -arm], [-half, arm], [-arm, arm],
  ]
  const path = new Path()
  points.forEach(([x, y], index) => (index === 0 ? path.moveTo(x, y) : path.lineTo(x, y)))
  path.closePath()
  return path
}

/** Flat-blade recess: one straight slot across the head. */
function slotPath(span: number, width: number): Path {
  const half = span / 2
  const arm = width / 2
  const path = new Path()
  path.moveTo(-half, arm)
  path.lineTo(half, arm)
  path.lineTo(half, -arm)
  path.lineTo(-half, -arm)
  path.closePath()
  return path
}

/** Extrude an outline along the bolt axis, starting at `base`. */
function prism(shape: Shape, height: number, base: number, edge = 0): ExtrudeGeometry {
  return extrudeSilhouette(shape, height, edge, false, 48).rotateX(-Math.PI / 2).translate(0, base, 0)
}

/**
 * Head of a bolt, built to the style the user picked.
 *
 * Driven heads (socket, Torx, Phillips, slot) are two stacked solids: a solid
 * skirt and a ring with the recess as a hole, so the socket is a real cavity
 * instead of a mark on the top face. That is what makes a screw look like the
 * one in a hardware catalogue, which a plain cylinder head never did.
 */
function boltHead(style: string, shaftRadius: number, headRadius: number, headHeight: number, base: number): BufferGeometry | null {
  const height = Math.max(0.6, headHeight)
  switch (style) {
    case 'none':
      return null
    case 'square':
      return prism(polygonShape(4, headRadius * 0.86, Math.PI / 4), height, base)
    case 'countersunk': {
      // Flat top disc over a cone that sinks into the shaft shoulder.
      const cone = new CylinderGeometry(headRadius, Math.max(shaftRadius * 1.02, headRadius * 0.55), height, 44)
      return cone.translate(0, base + height / 2, 0)
    }
    case 'pan':
    case 'button': {
      // Domed heads are a quarter ellipse revolved around the axis. The button
      // head keeps a short straight skirt under the dome, and both stay inside
      // the requested head height so the overall length stays truthful.
      const skirt = style === 'button' ? height * 0.3 : 0
      const domeHeight = height - skirt
      const points: Vector2[] = [new Vector2(headRadius, 0)]
      const steps = 16
      for (let index = 1; index <= steps; index += 1) {
        const angle = (index / steps) * (Math.PI / 2)
        points.push(new Vector2(headRadius * Math.cos(angle), domeHeight * Math.sin(angle)))
      }
      // Close the crown exactly on the axis, so the dome has no pinhole in it.
      points[points.length - 1] = new Vector2(0, domeHeight)
      const dome = new LatheGeometry(points, 48).translate(0, base + skirt, 0)
      if (!skirt) return dome
      return merge([dome, new CylinderGeometry(headRadius, headRadius, skirt, 48).translate(0, base + skirt / 2, 0)])
    }
    case 'socket':
    case 'torx':
    case 'phillips':
    case 'slotted': {
      const recessDepth = height * 0.5
      const solid = Math.max(0.35, height - recessDepth)
      const outline = circleShape(headRadius)
      const recess = style === 'socket' ? polygonShape(6, headRadius * 0.46)
        : style === 'torx' ? starPath(6, headRadius * 0.5, headRadius * 0.32)
          : style === 'phillips' ? crossPath(headRadius * 0.95, headRadius * 0.3)
            : slotPath(headRadius * 1.75, headRadius * 0.26)
      outline.holes.push(recess)
      return merge([
        new CylinderGeometry(headRadius, headRadius, solid, 44).translate(0, base + solid / 2, 0),
        prism(outline, recessDepth, base + solid),
      ])
    }
    case 'hex':
    default:
      // A real hex head is chamfered at both rims, which is what catches the
      // light in the reference photos. The bevel follows the six flats.
      return prism(polygonShape(6, headRadius), height, base, Math.min(height * 0.16, headRadius * 0.12, 0.9))
  }
}

/** Bolt: shaft, the selected head style and a real helical thread. */
function bolt(diameter: number, length: number, pitch: number, acrossFlats: number, headHeight: number, headStyle: string): BufferGeometry {
  const r = diameter / 2
  // The shaft is the thread core, so the ridge is visible on the outside.
  const core = Math.max(r * 0.5, r - threadDepth(diameter, pitch))
  // A real screw ends in a short 45° chamfer, not a flat cut, which is what
  // makes it start in a nut. The thread stops above it.
  const tip = Math.max(0.4, Math.min(core * 0.9, pitch * 1.2))
  const shaft = merge([
    new CylinderGeometry(core, core, Math.max(0.1, length - tip), 32).translate(0, tip + (length - tip) / 2, 0),
    new CylinderGeometry(core, core * 0.35, tip, 32).translate(0, tip / 2, 0),
  ])
  const headRadius = Math.max(r * 1.2, acrossFlats / Math.sqrt(3))
  const parts: BufferGeometry[] = [shaft]
  const head = boltHead(headStyle, core, headRadius, headHeight, length)
  if (head) parts.push(head)
  parts.push(externalThread(r, tip + 0.2, length - pitch * 0.4, pitch, diameter))
  return merge(parts)
}

/** Hex nut with a through hole, an internal thread and countersunk mouths. */
function nut(diameter: number, height: number, pitch: number, acrossFlats: number, edge = 0, round = false): BufferGeometry {
  const radius = Math.max(diameter * 0.9, acrossFlats / Math.sqrt(3))
  const shape = new Shape()
  for (let index = 0; index < 6; index += 1) {
    const angle = (index / 6) * Math.PI * 2
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    if (index === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  const hole = new Path()
  hole.absarc(0, 0, diameter / 2, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  // Chamfer both rims so the nut reads as a forged hex nut, not a flat prism.
  const bevel = Math.max(0.15, Math.min(edge > 0 ? edge : height * 0.12, height * 0.3, radius * 0.1))
  const body = extrudeSilhouette(shape, Math.max(0.5, height - bevel * 2), bevel, round, 48)
    .rotateX(-Math.PI / 2)
    .translate(0, bevel, 0)
  // Countersink both bore mouths so the thread opening reads like a real nut.
  const countersunk = csgSubtract(body, boreMouthCutters(height, diameter / 2, pitch * 1.05))
  return merge([countersunk, internalThread(diameter / 2, 0.6, height - 0.2, pitch, diameter)])
}

/** A rod that carries an external thread and an internal threaded bore. */
function threadedRod(diameter: number, length: number, pitch: number, boreDiameter: number, boreDepth: number, borePitch: number): BufferGeometry {
  const r = diameter / 2
  const boreRadius = Math.max(0.5, Math.min(boreDiameter / 2, r - 0.8))
  const depth = Math.max(1, Math.min(boreDepth, length - 0.5))
  // Lathe the core under the thread, so the ridge reaches the nominal diameter.
  const core = Math.max(boreRadius + 0.4, r - threadDepth(diameter, pitch))
  const profile = [
    new Vector2(boreRadius, 0),
    new Vector2(core, 0),
    new Vector2(core, length - 0.6),
    new Vector2(core * 0.94, length),
    new Vector2(boreRadius, length),
    new Vector2(boreRadius, 0),
  ]
  const body = new LatheGeometry(profile, 48)
  return merge([
    // A chamfer at both bore mouths keeps the inserted thread visible.
    csgSubtract(body, boreMouthCutters(length, boreRadius, borePitch * 1.05)),
    externalThread(r, 1, length - pitch * 0.4, pitch, diameter),
    internalThread(boreRadius, Math.max(0.4, length - depth), length - borePitch * 0.3, borePitch, boreRadius * 2),
  ])
}

/** A plain cylinder with a real external thread and a chamfer at both ends. */
function threadedCylinder(diameter: number, length: number, pitch: number, chamfer: number): BufferGeometry {
  const r = Math.max(0.5, diameter / 2)
  const core = Math.max(r * 0.4, r - threadDepth(diameter, pitch))
  const size = Math.max(0.2, Math.min(chamfer, core * 0.5, length * 0.2))
  const body = new CylinderGeometry(core, core, Math.max(0.1, length - size * 2), 48).translate(0, length / 2, 0)
  const bottom = new CylinderGeometry(core, core * 0.35, size, 48).translate(0, size / 2, 0)
  const top = new CylinderGeometry(core * 0.35, core, size, 48).translate(0, length - size / 2, 0)
  return merge([
    body,
    bottom,
    top,
    externalThread(r, size + 0.2, length - size - 0.2, pitch, diameter),
  ])
}

/* -------------------------------------------------------------------------- */
/* Gears                                                                      */
/* -------------------------------------------------------------------------- */

function gear(p: GeneratedParams, type: GearType = 'spur'): BufferGeometry {
  if (type === 'rack') return rack(p)
  const teeth = Math.max(6, Math.round(p.teeth))
  const moduleSize = Math.max(0.1, p.module)
  const thickness = Math.max(0.2, p.thickness)
  const pressure = p.pressureAngle || 20
  const pitchRadius = (teeth * moduleSize) / 2
  const addendum = Math.max(0.2, p.addendum || 1) * moduleSize
  const dedendum = Math.max(0.2, p.dedendum || 1.25) * moduleSize
  const tipRadius = pitchRadius + addendum
  const rootRadius = Math.max(moduleSize * 0.4, pitchRadius - dedendum)
  const step = (Math.PI * 2) / teeth
  const halfTooth = step / 4
  const tipHalf = halfTooth * Math.max(0.35, 0.6 - (pressure - 20) * 0.012)
  const shape = new Shape()

  if (type === 'internal'){
    const rim = Math.max(moduleSize, p.rim || 3 * moduleSize)
    shape.absarc(0, 0, pitchRadius + dedendum + rim, 0, Math.PI * 2, false)
    const hole = new Path()
    const innerRoot = pitchRadius + dedendum
    const innerTip = Math.max(moduleSize, pitchRadius - addendum)
    hole.moveTo(innerRoot, 0)
    for (let index = 0; index < teeth; index += 1) {
      const base = index * step
      hole.lineTo(Math.cos(base) * innerRoot, Math.sin(base) * innerRoot)
      hole.lineTo(Math.cos(base + step * 0.5 - tipHalf) * innerTip, Math.sin(base + step * 0.5 - tipHalf) * innerTip)
      hole.lineTo(Math.cos(base + step * 0.5 + tipHalf) * innerTip, Math.sin(base + step * 0.5 + tipHalf) * innerTip)
      hole.lineTo(Math.cos(base + step) * innerRoot, Math.sin(base + step) * innerRoot)
    }
    hole.closePath()
    shape.holes.push(hole)
  } else {
    shape.moveTo(rootRadius, 0)
    for (let index = 0; index < teeth; index += 1) {
      const base = index * step
      shape.lineTo(Math.cos(base) * rootRadius, Math.sin(base) * rootRadius)
      shape.lineTo(Math.cos(base + step * 0.5 - tipHalf) * tipRadius, Math.sin(base + step * 0.5 - tipHalf) * tipRadius)
      shape.lineTo(Math.cos(base + step * 0.5 + tipHalf) * tipRadius, Math.sin(base + step * 0.5 + tipHalf) * tipRadius)
      shape.lineTo(Math.cos(base + step) * rootRadius, Math.sin(base + step) * rootRadius)
    }
    shape.closePath()
    const bore = new Path()
    bore.absarc(0, 0, Math.max(1, Math.min(p.bore, pitchRadius * 0.7)) / 2, 0, Math.PI * 2, true)
    shape.holes.push(bore)
  }

  const geometry = extrudeSilhouette(shape, thickness, p.edge ?? 0, p.edgeRound === 1, 48)
  if (type === 'helical') twistGeometry(geometry, thickness, Math.tan(((p.helixAngle || 20) * Math.PI) / 180) / Math.max(1, pitchRadius))
  return geometry.rotateX(-Math.PI / 2).translate(0, p.edge ?? 0, 0)
}

/** Rack: a straight bar with trapezoid teeth on top. */
function rack(p: GeneratedParams): BufferGeometry {
  const teeth = Math.max(2, Math.round(p.teeth))
  const moduleSize = Math.max(0.1, p.module)
  const pitch = Math.PI * moduleSize
  const length = teeth * pitch
  const toothHeight = (Math.max(0.2, p.addendum || 1) + Math.max(0.2, p.dedendum || 1.25)) * moduleSize
  const barHeight = Math.max(moduleSize, p.rackHeight || 10 * moduleSize)
  const thickness = Math.max(0.2, p.thickness)
  const shape = new Shape()
  shape.moveTo(-length / 2, -barHeight)
  shape.lineTo(-length / 2, 0)
  for (let index = 0; index < teeth; index += 1) {
    const start = -length / 2 + index * pitch
    shape.lineTo(start + pitch * 0.25, toothHeight)
    shape.lineTo(start + pitch * 0.75, toothHeight)
    shape.lineTo(start + pitch, 0)
  }
  shape.lineTo(length / 2, -barHeight)
  shape.closePath()
  return extrudeSilhouette(shape, thickness, p.edge ?? 0, p.edgeRound === 1, 24)
    .translate(0, 0, -thickness / 2)
}

/* -------------------------------------------------------------------------- */
/* Gear assemblies: bevel, worm, planetary, hypoid                            */
/* -------------------------------------------------------------------------- */

/** Squeeze a tooth ring towards its tip, which turns a spur gear into a cone. */
function taperRing(geometry: BufferGeometry, height: number, amount: number, shear = 0): BufferGeometry {
  const position = geometry.getAttribute('position')
  const factor = Math.max(0, Math.min(0.9, amount))
  const span = Math.max(0.001, height)
  for (let index = 0; index < position.count; index += 1) {
    const y = position.getY(index)
    const t = Math.max(0, Math.min(1, y / span))
    const scale = Math.max(0.2, 1 - factor * t)
    position.setX(index, position.getX(index) * scale + shear * t)
    position.setZ(index, position.getZ(index) * scale)
  }
  position.needsUpdate = true
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return geometry
}

const disc = (radius: number, height: number, y = 0, segments = 48): BufferGeometry =>
  new CylinderGeometry(Math.max(0.5, radius), Math.max(0.5, radius), Math.max(0.2, height), segments)
    .translate(0, y + Math.max(0.2, height) / 2, 0)

/** A flat ring with a bore, extruded like the gear bodies so it can be merged. */
function annulus(outerRadius: number, innerRadius: number, height: number): BufferGeometry {
  const shape = new Shape()
  shape.absarc(0, 0, Math.max(0.6, outerRadius), 0, Math.PI * 2, false)
  const hole = new Path()
  hole.absarc(0, 0, Math.max(0.3, Math.min(innerRadius, outerRadius - 0.4)), 0, Math.PI * 2, true)
  shape.holes.push(hole)
  return extrudeSilhouette(shape, Math.max(0.2, height), 0, false, 48).rotateX(-Math.PI / 2)
}

function bevelGear(p: GeneratedParams): BufferGeometry {
  const teeth = Math.max(6, Math.round(p.teeth))
  const moduleSize = Math.max(0.1, p.module)
  const height = Math.max(2, p.thickness)
  const pitchRadius = (teeth * moduleSize) / 2
  const base = gear({ ...p, teeth, module: moduleSize, thickness: height }, 'spur')
  const tapered = taperRing(base, height, p.taper ?? 0.45, p.offset ?? 0)
  const boreR = Math.max(0.8, Math.min(p.bore, pitchRadius * 0.5) / 2)
  const hub = annulus(pitchRadius * 0.55, boreR, height * 0.45)
  return mergeTriangles([tapered, hub])
}

function wormGear(p: GeneratedParams): BufferGeometry {
  const moduleSize = Math.max(0.1, p.module)
  const wheelTeeth = Math.max(8, Math.round(p.wheelTeeth))
  const wheelThickness = Math.max(2, p.wheelThickness)
  const wheelBore = Math.max(1, p.wheelBore)
  const shaftLength = Math.max(10, p.shaftLength)
  const shaftDiameter = Math.max(2, p.shaftDiameter)
  const shaftR = shaftDiameter / 2
  const wheelPitchR = (wheelTeeth * moduleSize) / 2
  const wheel = gear({ teeth: wheelTeeth, module: moduleSize, thickness: wheelThickness, bore: wheelBore }, 'spur')
  const pitch = Math.PI * moduleSize
  const shaft = new CylinderGeometry(shaftR, shaftR, shaftLength, 40).rotateZ(-Math.PI / 2)
  const ridge = externalThreadRidge(shaftR + moduleSize * 0.6, -shaftLength / 2 + 1, shaftLength / 2 - 1, pitch, shaftDiameter)
  ridge.rotateZ(-Math.PI / 2)
  const shaftY = wheelPitchR + shaftR - moduleSize * 0.4
  shaft.translate(0, shaftY, 0)
  ridge.translate(0, shaftY, 0)
  return mergeTriangles([wheel, shaft, ridge])
}

function planetaryGear(p: GeneratedParams): BufferGeometry {
  const moduleSize = Math.max(0.1, p.module)
  const ringTeeth = Math.max(12, Math.round(p.ringTeeth))
  const sunTeeth = Math.max(6, Math.min(ringTeeth - 8, Math.round(p.sunTeeth)))
  const planetTeeth = Math.max(6, Math.round((ringTeeth - sunTeeth) / 2))
  const thickness = Math.max(2, p.thickness)
  const rim = Math.max(1, p.rim)
  const ring = gear({ teeth: ringTeeth, module: moduleSize, thickness, rim }, 'internal')
  const sun = gear({ teeth: sunTeeth, module: moduleSize, thickness, bore: Math.max(2, moduleSize * 4) }, 'spur')
  const planet = gear({ teeth: planetTeeth, module: moduleSize, thickness, bore: Math.max(1.5, moduleSize * 3) }, 'spur')
  const distance = ((sunTeeth + planetTeeth) * moduleSize) / 2
  // The planets are spread evenly; the count is the user's choice, so changing
  // it always changes the set instead of being silently corrected.
  const count = Math.max(2, Math.min(8, Math.round(p.planets || 3)))
  const planets: BufferGeometry[] = []
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2
    const copy = planet.clone()
    copy.rotateY(angle + Math.PI / planetTeeth)
    copy.translate(Math.cos(angle) * distance, 0, Math.sin(angle) * distance)
    planets.push(copy)
  }
  planet.dispose()
  const carrier = disc(distance + planetTeeth * moduleSize * 0.4, thickness * 0.35, -thickness * 0.35)
  return mergeTriangles([ring, sun, ...planets, carrier])
}

function hypoidGear(p: GeneratedParams): BufferGeometry {
  const moduleSize = Math.max(0.1, p.module)
  const ringTeeth = Math.max(8, Math.round(p.teeth))
  const pinionTeeth = Math.max(6, Math.round(p.pinionTeeth))
  const thickness = Math.max(2, p.thickness)
  const ringPitchR = (ringTeeth * moduleSize) / 2
  const pinionPitchR = (pinionTeeth * moduleSize) / 2
  const ring = bevelGear({ ...p, teeth: ringTeeth, offset: 0 })
  const pinionBase = taperRing(gear({ teeth: pinionTeeth, module: moduleSize, thickness, bore: Math.max(1, p.bore) }, 'spur'), thickness, p.taper ?? 0.45)
  // The pinion sits below the ring axis by the hypoid offset, cone facing the ring.
  const offset = Math.max(-ringPitchR, Math.min(p.offset ?? 0, ringPitchR))
  pinionBase.rotateZ(-Math.PI / 2)
  pinionBase.translate(ringPitchR * 0.15 + offset, ringPitchR + pinionPitchR * 0.9, 0)
  return mergeTriangles([ring, pinionBase])
}

/** Rotate vertices around the extrusion axis proportionally to their depth. */
function twistGeometry(geometry: BufferGeometry, depth: number, twistPerUnit: number): void {
  const position = geometry.getAttribute('position')
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index)
    const y = position.getY(index)
    const z = position.getZ(index)
    const angle = (z - depth / 2) * twistPerUnit
    const cosine = Math.cos(angle)
    const sine = Math.sin(angle)
    position.setXY(index, x * cosine - y * sine, x * sine + y * cosine)
  }
  position.needsUpdate = true
  geometry.computeVertexNormals()
}

/* -------------------------------------------------------------------------- */
/* Pulleys                                                                    */
/* -------------------------------------------------------------------------- */

function pulley(p: GeneratedParams, type: PulleyType = 'v', profile = 'SPA'): BufferGeometry {
  if (type === 'timing') return timingPulley(p)
  const r = Math.max(1, p.diameter / 2)
  const width = Math.max(1, p.width)
  const bore = Math.max(1, Math.min(p.bore, r * 0.85)) / 2
  const grooves = type === 'flat' ? 0 : Math.max(1, Math.round(type === 'multi' ? p.grooves : 1))
  const vProfile = V_PROFILES.find((entry) => entry.id === profile) ?? V_PROFILES[1]
  const depth = Math.max(0.5, Math.min(p.groove || vProfile.depth, r - bore - 1))
  const points: Vector2[] = [new Vector2(bore, 0), new Vector2(r, 0)]
  if (type === 'flat') {
    const crown = Math.max(0, p.crown || 0)
    points.push(new Vector2(r + crown * 0.4, width * 0.25))
    points.push(new Vector2(r + crown, width * 0.5))
    points.push(new Vector2(r + crown * 0.4, width * 0.75))
    points.push(new Vector2(r, width))
  } else {
    const span = width / grooves
    for (let index = 0; index < grooves; index += 1) {
      const center = span * (index + 0.5)
      const halfTop = Math.min(span * 0.42, vProfile.topWidth / 2)
      const halfBottom = Math.max(0.4, halfTop * 0.16)
      points.push(new Vector2(r, center - halfTop))
      points.push(new Vector2(r - depth, center - halfBottom))
      points.push(new Vector2(r - depth, center + halfBottom))
      points.push(new Vector2(r, center + halfTop))
    }
    points.push(new Vector2(r, width))
  }
  points.push(new Vector2(bore, width), new Vector2(bore, 0))
  return new LatheGeometry(points, 96)
}

/** Toothed (timing belt) pulley built from the belt pitch and tooth count. */
function timingPulley(p: GeneratedParams): BufferGeometry {
  const teeth = Math.max(6, Math.round(p.teeth))
  const pitch = Math.max(0.5, p.pitch)
  const pitchRadius = (teeth * pitch) / (Math.PI * 2)
  const toothHeight = Math.max(0.6, pitch * 0.72)
  const tipRadius = pitchRadius + toothHeight / 2
  const rootRadius = Math.max(pitch * 0.3, pitchRadius - toothHeight / 2)
  const width = Math.max(1, p.width)
  const bore = Math.max(1, Math.min(p.bore, pitchRadius * 0.7)) / 2
  const step = (Math.PI * 2) / teeth
  const shape = new Shape()
  shape.moveTo(rootRadius, 0)
  for (let index = 0; index < teeth; index += 1) {
    const base = index * step
    shape.lineTo(Math.cos(base) * rootRadius, Math.sin(base) * rootRadius)
    shape.lineTo(Math.cos(base + step * 0.3) * tipRadius, Math.sin(base + step * 0.3) * tipRadius)
    shape.lineTo(Math.cos(base + step * 0.62) * tipRadius, Math.sin(base + step * 0.62) * tipRadius)
    shape.lineTo(Math.cos(base + step) * rootRadius, Math.sin(base + step) * rootRadius)
  }
  shape.closePath()
  const hole = new Path()
  hole.absarc(0, 0, bore, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  return extrudeSilhouette(shape, Math.max(0.5, width - (p.edge ?? 0) * 2), p.edge ?? 0, p.edgeRound === 1, 48)
    .rotateX(-Math.PI / 2)
    .translate(0, p.edge ?? 0, 0)
}

/* -------------------------------------------------------------------------- */
/* Sketches                                                                   */
/* -------------------------------------------------------------------------- */

function profileShape(profile: SketchProfile, width: number, depth: number, sides: number): Shape {
  const shape = new Shape()
  const halfWidth = width / 2
  const halfDepth = depth / 2
  if (profile === 'circle') {
    shape.absarc(0, 0, halfWidth, 0, Math.PI * 2, false)
    return shape
  }
  if (profile === 'ellipse') {
    shape.absellipse(0, 0, halfWidth, Math.max(0.5, halfDepth), 0, Math.PI * 2, false, 0)
    return shape
  }
  if (profile === 'arc') {
    shape.absarc(0, 0, halfWidth, 0, Math.PI, false)
    shape.lineTo(-halfWidth, 0)
    shape.closePath()
    return shape
  }
  if (profile === 'polygon') {
    const count = Math.max(3, Math.round(sides))
    const radius = halfWidth
    for (let index = 0; index < count; index += 1) {
      const angle = (index / count) * Math.PI * 2 + Math.PI / 2
      const x = Math.cos(angle) * radius
      const y = Math.sin(angle) * radius
      if (index === 0) shape.moveTo(x, y)
      else shape.lineTo(x, y)
    }
    shape.closePath()
    return shape
  }
  if (profile === 'slot') {
    const radius = Math.max(0.5, halfDepth)
    const straight = Math.max(0, halfWidth - radius)
    shape.moveTo(-straight, -radius)
    shape.lineTo(straight, -radius)
    shape.absarc(straight, 0, radius, -Math.PI / 2, Math.PI / 2, false)
    shape.lineTo(-straight, radius)
    shape.absarc(-straight, 0, radius, Math.PI / 2, (Math.PI * 3) / 2, false)
    shape.closePath()
    return shape
  }
  if (profile === 'square') {
    const side = width / 2
    shape.moveTo(-side, -side)
    shape.lineTo(side, -side)
    shape.lineTo(side, side)
    shape.lineTo(-side, side)
    shape.closePath()
    return shape
  }
  shape.moveTo(-halfWidth, -halfDepth)
  shape.lineTo(halfWidth, -halfDepth)
  shape.lineTo(halfWidth, halfDepth)
  shape.lineTo(-halfWidth, halfDepth)
  shape.closePath()
  return shape
}

function sketch(p: GeneratedParams, plane: SketchPlane = 'xy', profile: SketchProfile = 'rect'): BufferGeometry {
  const width = Math.max(0.5, p.width)
  const depth = Math.max(0.5, p.depth)
  const height = Math.max(0.4, p.height)
  const shape = profileShape(profile, width, depth, p.sides)
  const geometry = extrudeSilhouette(shape, Math.max(0.5, height - (p.edge ?? 0) * 2), p.edge ?? 0, p.edgeRound === 1, 64)
  if (plane === 'xy') return geometry.rotateX(-Math.PI / 2).translate(0, p.edge ?? 0, 0)
  if (plane === 'yz') return geometry.rotateY(Math.PI / 2)
  return geometry
}

/* -------------------------------------------------------------------------- */
/* Derived values shown in the builder                                        */
/* -------------------------------------------------------------------------- */

export interface GeneratedMetric {
  labelKey: string
  value: number
  unit: string
  decimals?: number
}

export function generatedMetrics(kind: GeneratedPartKind, params: GeneratedParams, meta: GeneratedMeta = {}): GeneratedMetric[] {
  const p = { ...GENERATED_DEFAULTS[kind], ...params }
  switch (kind) {
    case 'box': return [
      { labelKey: 'pb_volume', value: (p.width * p.height * p.depth) / 1000, unit: 'cm³', decimals: 2 },
      { labelKey: 'pb_surface', value: 2 * (p.width * p.height + p.width * p.depth + p.height * p.depth) / 100, unit: 'cm²', decimals: 1 },
    ]
    case 'bolt': return [
      { labelKey: 'pb_tap_drill', value: Math.max(0.5, p.diameter - p.pitch), unit: 'mm', decimals: 2 },
      { labelKey: 'pb_head_across_flats', value: p.acrossFlats, unit: 'mm', decimals: 1 },
      { labelKey: 'pb_total_length', value: p.length + p.headHeight, unit: 'mm', decimals: 1 },
    ]
    case 'nut': return [
      { labelKey: 'pb_tap_drill', value: Math.max(0.5, p.diameter - p.pitch), unit: 'mm', decimals: 2 },
      { labelKey: 'pb_head_across_flats', value: p.acrossFlats, unit: 'mm', decimals: 1 },
      { labelKey: 'pb_threads_count', value: Math.max(1, Math.floor(p.height / p.pitch)), unit: '', decimals: 0 },
    ]
    case 'threadedRod': return [
      { labelKey: 'pb_threads_count', value: Math.max(1, Math.floor(p.length / p.pitch)), unit: '', decimals: 0 },
      { labelKey: 'pb_bore_threads', value: Math.max(1, Math.floor(p.boreDepth / p.borePitch)), unit: '', decimals: 0 },
      { labelKey: 'pb_tap_drill', value: Math.max(0.5, p.diameter - p.pitch), unit: 'mm', decimals: 2 },
    ]
    case 'threadedCylinder': return [
      { labelKey: 'pb_threads_count', value: Math.max(1, Math.floor(p.length / p.pitch)), unit: '', decimals: 0 },
      { labelKey: 'pb_tap_drill', value: Math.max(0.5, p.diameter - p.pitch), unit: 'mm', decimals: 2 },
      { labelKey: 'pb_chamfer_size', value: p.chamfer, unit: 'mm', decimals: 2 },
    ]
    case 'gear': {
      const moduleSize = Math.max(0.1, p.module)
      const pitchRadius = (p.teeth * moduleSize) / 2
      const addendum = Math.max(0.2, p.addendum || 1) * moduleSize
      const dedendum = Math.max(0.2, p.dedendum || 1.25) * moduleSize
      const internal = meta.type === 'internal'
      return [
        { labelKey: 'pb_pitch_diameter', value: pitchRadius * 2, unit: 'mm', decimals: 2 },
        { labelKey: 'pb_tip_diameter', value: (pitchRadius + (internal ? -addendum : addendum)) * 2, unit: 'mm', decimals: 2 },
        { labelKey: 'pb_root_diameter', value: (pitchRadius + (internal ? dedendum : -dedendum)) * 2, unit: 'mm', decimals: 2 },
        { labelKey: 'pb_tooth_height', value: addendum + dedendum, unit: 'mm', decimals: 2 },
        { labelKey: 'pb_gear_ratio', value: p.teeth, unit: '', decimals: 0 },
      ]
    }
    case 'pulley': {
      const profile = V_PROFILES.find((entry) => entry.id === meta.profile) ?? V_PROFILES[1]
      if (meta.type === 'timing') {
        const pitch = Math.max(0.5, p.pitch)
        return [
          { labelKey: 'pb_pitch_diameter', value: (p.teeth * pitch) / Math.PI, unit: 'mm', decimals: 2 },
          { labelKey: 'pb_tip_diameter', value: (p.teeth * pitch) / Math.PI + pitch * 0.72, unit: 'mm', decimals: 2 },
          { labelKey: 'pb_belt_speed', value: p.teeth * pitch, unit: 'mm/rev', decimals: 2 },
        ]
      }
      return [
        { labelKey: 'pb_outside_diameter', value: p.diameter, unit: 'mm', decimals: 1 },
        { labelKey: 'pb_groove_width', value: meta.type === 'flat' ? 0 : profile.topWidth, unit: 'mm', decimals: 1 },
        { labelKey: 'pb_groove_depth', value: meta.type === 'flat' ? 0 : Math.min(p.groove || profile.depth, p.diameter / 2 - 1), unit: 'mm', decimals: 1 },
        { labelKey: 'pb_grooves', value: meta.type === 'multi' ? Math.max(1, Math.round(p.grooves)) : meta.type === 'flat' ? 0 : 1, unit: '', decimals: 0 },
      ]
    }
    case 'sketch': return [
      { labelKey: 'pb_volume', value: (p.width * p.depth * p.height) / 1000, unit: 'cm³', decimals: 2 },
    ]
    case 'sheetMetalBracket': {
      const flat = sheetMetalFlatSize(p)
      return [
        { labelKey: 'pb_flat_length', value: flat.length, unit: 'mm', decimals: 1 },
        { labelKey: 'pb_bend_allowance', value: sheetMetalBendAllowance(p.bendRadius, p.thickness), unit: 'mm', decimals: 2 },
        { labelKey: 'pb_sheet_thickness', value: p.thickness, unit: 'mm', decimals: 2 },
        { labelKey: 'pb_holes', value: Math.max(2, Math.min(4, Math.round(p.holeCount / 2) * 2)), unit: '', decimals: 0 },
      ]
    }
    case 'flywheelHousing': return [
      { labelKey: 'pb_outside_diameter', value: p.size, unit: 'mm', decimals: 1 },
      { labelKey: 'p_bore_diameter', value: p.bore, unit: 'mm', decimals: 1 },
      { labelKey: 'pb_threads_count', value: p.tapCount, unit: '', decimals: 0 },
      { labelKey: 'pb_total_length', value: p.height, unit: 'mm', decimals: 1 },
    ]
    case 'supportBracket': return [
      { labelKey: 'pb_total_length', value: p.height, unit: 'mm', decimals: 1 },
      { labelKey: 'pb_volume', value: (p.length * p.width * p.height) / 1000, unit: 'cm³', decimals: 2 },
    ]
    case 'electronicsEnclosure': return [
      { labelKey: 'pb_volume', value: (p.length * p.width * p.height) / 1000, unit: 'cm³', decimals: 2 },
      { labelKey: 'pb_surface', value: (2 * (p.length * p.width + p.length * p.height + p.width * p.height)) / 100, unit: 'cm²', decimals: 1 },
    ]
    case 'printedBox': return [
      { labelKey: 'pb_volume', value: (p.length * (p.width + 2 * (p.boxLobeExtra ?? 6)) * p.height) / 1000, unit: 'cm³', decimals: 1 },
      { labelKey: 'pb_total_length', value: (p.height ?? 24) + (p.lidThickness ?? 2), unit: 'mm', decimals: 1 },
    ]
    case 'printedMicrophone': {
      const diameter = p.bodyDiameter ?? PRINTED_MICROPHONE_DEFAULTS.bodyDiameter
      const length = p.bodyLength ?? PRINTED_MICROPHONE_DEFAULTS.bodyLength
      const popLength = p.popLength ?? PRINTED_MICROPHONE_DEFAULTS.popLength
      return [
        { labelKey: 'pb_total_length', value: length + popLength, unit: 'mm', decimals: 1 },
        { labelKey: 'pb_volume', value: (Math.PI * Math.pow(diameter / 2, 2) * length) / 1000, unit: 'cm³', decimals: 1 },
      ]
    }
    case 'printedTripod': {
      const housing = p.housingLength ?? PRINTED_TRIPOD_DEFAULTS.housingLength
      const pin = p.pinLength ?? PRINTED_TRIPOD_DEFAULTS.pinLength
      const head = p.headBlockHeight ?? PRINTED_TRIPOD_DEFAULTS.headBlockHeight
      const diameter = p.housingDiameter ?? PRINTED_TRIPOD_DEFAULTS.housingDiameter
      return [
        { labelKey: 'pb_total_length', value: housing + pin + head, unit: 'mm', decimals: 1 },
        { labelKey: 'pb_volume', value: (Math.PI * Math.pow(diameter / 2, 2) * housing) / 1000, unit: 'cm³', decimals: 1 },
      ]
    }
    case 'printedCap': {
      const diameter = p.capDiameter ?? PRINTED_CAP_DEFAULTS.capDiameter
      const height = p.capHeight ?? PRINTED_CAP_DEFAULTS.capHeight
      return [
        { labelKey: 'pb_total_length', value: height, unit: 'mm', decimals: 1 },
        { labelKey: 'pb_volume', value: (Math.PI * Math.pow(diameter / 2, 2) * height) / 1000, unit: 'cm³', decimals: 1 },
      ]
    }
    case 'universalHandle': {
      const diameter = p.gripDiameter ?? UNIVERSAL_HANDLE_DEFAULTS.gripDiameter
      const grip = p.gripLength ?? UNIVERSAL_HANDLE_DEFAULTS.gripLength
      const total = (p.flangeThickness ?? UNIVERSAL_HANDLE_DEFAULTS.flangeThickness) + grip
        + (p.transitionLength ?? UNIVERSAL_HANDLE_DEFAULTS.transitionLength)
        + (p.threadLength ?? UNIVERSAL_HANDLE_DEFAULTS.threadLength)
        + (p.collarLength ?? UNIVERSAL_HANDLE_DEFAULTS.collarLength)
        + (p.frontLength ?? UNIVERSAL_HANDLE_DEFAULTS.frontLength)
      const volume = (Math.PI * Math.pow(diameter / 2, 2) * grip) / 1000
      return [
        { labelKey: 'pb_total_length', value: total, unit: 'mm', decimals: 1 },
        { labelKey: 'pb_volume', value: volume, unit: 'cm³', decimals: 1 },
      ]
    }
    case 'sphere': return [
      { labelKey: 'pb_volume', value: (Math.PI * Math.pow(p.diameter, 3)) / 6000, unit: 'cm³', decimals: 2 },
    ]
    case 'cylinder': case 'cone': case 'prism': case 'torus': default: return []
  }
}

/** Default generated part name key in the `app.*` catalogue. */
export function generatedLabelKey(kind: GeneratedPartKind): string {
  if (kind === 'bolt' || kind === 'nut' || kind === 'threadedRod') return 'thread'
  if (kind === 'sketch') return 'createSketch'
  // These names live under `ui.*` (the same keys the part-builder navigation
  // uses); `app.*` has no entry for them, so the header used to fall back to
  // the raw identifier ("box", "bevelGear", ...).
  if (kind === 'box') return 'primitiveBox'
  if (kind === 'bevelGear' || kind === 'wormGear' || kind === 'planetaryGear' || kind === 'hypoidGear') {
    return `gear_preset_${kind.replace(/Gear$/, '')}`
  }
  if (kind === 'sheetMetalBracket') return 'pb_sheet_bracket'
  if (kind === 'printedBox') return 'printed_box'
  if (kind === 'printedMicrophone') return 'printed_microphone'
  if (kind === 'printedTripod') return 'printed_tripod'
  if (kind === 'printedCap') return 'printed_cap'
  if (kind === 'universalHandle') return 'universal_handle'
  return kind
}

export function gearModuleIndex(moduleSize: number): number {
  return GEAR_MODULES.findIndex((entry) => Math.abs(entry - moduleSize) < 0.001)
}

function merge(geometries: BufferGeometry[]): BufferGeometry {
  const positions: number[] = []
  for (const source of geometries) {
    // Indexed parts (cylinders, extrusions, threads) share vertices, so they
    // must be expanded first. Copying their vertex list directly scrambled the
    // triangles, which is why bolts and nuts looked like a tangle.
    const geometry = source.getIndex() ? source.toNonIndexed() : source
    const position = geometry.getAttribute('position')
    for (let index = 0; index < position.count; index += 1) {
      positions.push(position.getX(index), position.getY(index), position.getZ(index))
    }
  }
  const merged = new BufferGeometry()
  merged.setAttribute('position', new Float32BufferAttribute(positions, 3))
  merged.computeVertexNormals()
  merged.computeBoundingBox()
  merged.computeBoundingSphere()
  return merged
}
