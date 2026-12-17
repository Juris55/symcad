import { ExtrudeGeometry, Path, Shape, type BufferGeometry } from 'three'
import { PARAM_LABEL_KEYS, type GeneratedMeta, type GeneratedParams, type GeneratedPartKind, type GeneratedSpec } from '../geometry/standardParts'
import { threadSizeFor } from '../geometry/standards'
import { PRINTED_BOX_DEFAULTS, printedBoxMounts } from '../geometry/printedEnclosure'
import { PRINTED_MICROPHONE_DEFAULTS, printedMicrophoneSpec } from '../geometry/printedMicrophone'
import { PRINTED_TRIPOD_DEFAULTS, printedTripodSpec } from '../geometry/printedTripod'
import { UNIVERSAL_HANDLE_DEFAULTS, universalHandleSpec } from '../geometry/universalHandle'

/**
 * Ready-made multi-part assemblies.
 *
 * A kit is a recipe, not a frozen model: every component keeps its own
 * parametric generator so it can still be edited, moved and exported on its
 * own after the assembly is placed. Positions are millimetres from the
 * assembly origin (X right, Y up, Z depth) and rotations are degrees.
 */
export interface AssemblyKitParam {
  key: string
  labelKey: string
  min: number
  max: number
  step: number
  unit?: string
}

export interface AssemblyKitPart {
  labelKey: string
  /** Parametric recipe; built into geometry when the kit is created. */
  spec?: GeneratedSpec
  /** Custom geometry for parts that have no generator (e.g. a plain washer). */
  geometry?: BufferGeometry
  offset: [number, number, number]
  rotation?: [number, number, number]
}

export interface AssemblyKit {
  id: string
  categoryKey: string
  labelKey: string
  noteKey: string
  defaults: Record<string, number>
  params: AssemblyKitParam[]
  build: (values: Record<string, number>) => AssemblyKitPart[]
}

const MM = 'mm'
const COUNT = ''

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback

const num = (values: Record<string, number>, key: string, fallback: number) => {
  const value = values[key]
  return Number.isFinite(value) ? value : fallback
}

const gen = (kind: GeneratedPartKind, params: GeneratedParams, meta: GeneratedMeta = {}): GeneratedSpec => ({
  kind, params: { ...params }, meta: { ...meta },
})

/** ISO coarse values for a nominal diameter, with a safe geometric fallback. */
function threadFor(diameter: number) {
  const d = Math.max(1.5, diameter)
  const standard = threadSizeFor(d)
  return {
    diameter: d,
    pitch: standard?.coarse ?? Math.max(0.35, d * 0.15),
    acrossFlats: standard?.headAcrossFlats ?? d * 1.6,
    headHeight: standard?.headHeight ?? d * 0.65,
    nutHeight: standard?.nutHeight ?? d * 0.8,
  }
}

function washerGeometry(innerDiameter: number, outerDiameter: number, thickness: number): BufferGeometry {
  const outer = Math.max(1.2, outerDiameter / 2)
  const inner = Math.max(0.3, Math.min(innerDiameter / 2, outer - 0.4))
  const shape = new Shape()
  shape.absarc(0, 0, outer, 0, Math.PI * 2, false)
  const hole = new Path()
  hole.absarc(0, 0, inner, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  return new ExtrudeGeometry(shape, {
    depth: Math.max(0.4, thickness),
    bevelEnabled: false,
    curveSegments: 48,
  }).rotateX(-Math.PI / 2)
}

/* -------------------------------------------------------------------------- */
/* Kit recipes                                                                */
/* -------------------------------------------------------------------------- */

const BOX_RANGES: Record<string, [number, number, number, 'mm' | 'count']> = {
  length: [30, 600, 1, 'mm'], width: [20, 400, 1, 'mm'], height: [10, 300, 1, 'mm'],
  wall: [0.8, 10, 0.1, 'mm'], floor: [0.8, 10, 0.1, 'mm'], cornerRadius: [0.5, 30, 0.1, 'mm'],
  boxLobeExtra: [0, 40, 0.5, 'mm'], boxLobeLength: [4, 240, 0.5, 'mm'], boxLobeBlend: [1, 40, 0.5, 'mm'],
  boxLobeEdgeHeight: [1, 100, 0.5, 'mm'], boxLobeCrown: [0.5, 20, 0.1, 'mm'], boxLobeBlendHeight: [2, 120, 0.5, 'mm'],
  boxProbeWidth: [0, 12, 0.1, 'mm'], boxProbeHeight: [0, 20, 0.1, 'mm'],
  boxProbeInset: [1, 40, 0.5, 'mm'], boxProbeZ: [1, 80, 0.5, 'mm'],
  boxProbeLength: [2, 200, 0.5, 'mm'], boxProbeBend: [1, 20, 0.5, 'mm'],
  boxWireHole: [0, 40, 0.1, 'mm'], boxWireHeight: [1, 100, 0.5, 'mm'],
  boxPowerHole: [0, 30, 0.1, 'mm'], boxPowerOffset: [1, 60, 0.5, 'mm'], boxPowerHeight: [1, 80, 0.5, 'mm'],
  boxScrewHole: [0, 12, 0.1, 'mm'], boxScrewHeight: [1, 100, 0.5, 'mm'],
  lidThickness: [0.8, 30, 0.1, 'mm'], lipHeight: [0.5, 30, 0.1, 'mm'],
  boxLipInset: [0.5, 10, 0.1, 'mm'], boxLipThickness: [0.5, 6, 0.1, 'mm'],
  boxClipWidth: [2, 30, 0.5, 'mm'], boxClipThickness: [1, 12, 0.1, 'mm'],
  boxClipDrop: [1, 20, 0.5, 'mm'], boxClipHole: [0.5, 8, 0.1, 'mm'],
  boxButtonHole: [0, 30, 0.5, 'mm'], boxButtonInset: [1, 30, 0.5, 'mm'],
}

const PRINT_BOX_PARAMS: AssemblyKitParam[] = Object.keys(PRINTED_BOX_DEFAULTS).map((key) => {
  const [min, max, step, unit] = BOX_RANGES[key] ?? [0, 300, 1, 'mm']
  return {
    key,
    labelKey: key === 'length' ? 'ui.p_box_length' : PARAM_LABEL_KEYS[key] ?? `ui.p_${key}`,
    min, max, step,
    unit: unit === 'count' ? COUNT : MM,
  }
})

const MICROPHONE_RANGES: Record<string, [number, number, number, 'mm' | 'count']> = {
  bodyDiameter: [8, 80, 1, 'mm'], bodyLength: [30, 300, 1, 'mm'], wall: [1, 8, 0.5, 'mm'],
  bodyNoseLength: [2, 60, 0.5, 'mm'], bodyNoseDiameter: [3, 60, 0.5, 'mm'], tailRadius: [1, 40, 0.5, 'mm'],
  capsuleDiameter: [2, 20, 0.5, 'mm'], capsuleDepth: [1, 30, 0.5, 'mm'], capsuleHeight: [1, 20, 0.5, 'mm'],
  cableHole: [0.5, 20, 0.5, 'mm'],
  popDiameter: [12, 180, 1, 'mm'], popLength: [15, 250, 1, 'mm'],
  foamDiameter: [4, 170, 1, 'mm'], foamLength: [3, 245, 1, 'mm'],
  popSleeveWall: [1, 20, 0.1, 'mm'], popSlitWidth: [0.5, 10, 0.5, 'mm'], windowCorner: [0.1, 10, 0.1, 'mm'],
  slotCount: [0, 24, 1, 'count'], slotWidth: [1, 40, 0.5, 'mm'], slotLength: [1, 240, 1, 'mm'],
  tripodLength: [4, 120, 1, 'mm'], adapterDiameter: [10, 120, 1, 'mm'], adapterBore: [4, 110, 0.5, 'mm'],
  adapterSlitWidth: [0.5, 20, 0.5, 'mm'], bossDiameter: [4, 80, 1, 'mm'], bossLength: [4, 120, 1, 'mm'],
  threadDiameter: [2, 20, 0.05, 'mm'], threadDepth: [1.5, 100, 0.5, 'mm'], threadPitch: [0.2, 5, 0.05, 'mm'],
}

const MICROPHONE_PARAMS: AssemblyKitParam[] = Object.keys(PRINTED_MICROPHONE_DEFAULTS).map((key) => {
  const [min, max, step, unit] = MICROPHONE_RANGES[key] ?? [0.5, 300, 1, 'mm']
  return {
    key,
    labelKey: PARAM_LABEL_KEYS[key] ?? `ui.p_${key}`,
    min, max, step,
    unit: unit === 'count' ? COUNT : MM,
  }
})

const HANDLE_RANGES: Record<string, [number, number, number]> = {
  gripLength: [20, 500, 1], gripDiameter: [16, 160, 1], flangeDiameter: [20, 260, 1],
  flangeThickness: [1.5, 25, 0.5], flutes: [0, 16, 1], fluteDepth: [0, 18, 0.1],
  transitionLength: [1, 80, 1], threadDiameter: [6, 100, 0.5], threadLength: [4, 160, 1],
  pitch: [0.4, 8, 0.05], acrossFlats: [8, 180, 1], collarLength: [2, 80, 1],
  frontDiameter: [4, 200, 1], frontLength: [1, 40, 0.5], recessDiameter: [0, 160, 0.5],
  recessDepth: [0, 80, 0.5], bore: [1.2, 60, 0.1],
}

const HANDLE_PARAMS: AssemblyKitParam[] = Object.keys(UNIVERSAL_HANDLE_DEFAULTS).map((key) => {
  const [min, max, step] = HANDLE_RANGES[key] ?? [0, 500, 1]
  return {
    key,
    labelKey: PARAM_LABEL_KEYS[key] ?? `ui.p_${key}`,
    min,
    max,
    step,
    unit: key === 'flutes' ? COUNT : MM,
  }
})

function microphoneParams(values: Record<string, number>): GeneratedParams {
  const params: GeneratedParams = { ...values }
  for (const key of Object.keys(PRINTED_MICROPHONE_DEFAULTS)) {
    params[key] = num(values, key, PRINTED_MICROPHONE_DEFAULTS[key])
  }
  return params
}

const TRIPOD_RANGES: Record<string, [number, number, number, 'mm' | 'count' | 'deg']> = {
  legCount: [3, 6, 1, 'count'], housingDiameter: [12, 40, 0.5, 'mm'], housingLength: [40, 160, 1, 'mm'],
  housingWall: [1, 6, 0.1, 'mm'], housingFloor: [2, 30, 0.1, 'mm'], hubDiameter: [14, 60, 0.5, 'mm'],
  bodySlotWidth: [1, 12, 0.05, 'mm'], bodySlotBottom: [4, 140, 0.5, 'mm'],
  hingeLugDiameter: [4, 24, 0.5, 'mm'], hingePinDiameter: [1.5, 6, 0.05, 'mm'], hingeGap: [1.5, 10, 0.1, 'mm'],
  legLength: [30, 200, 1, 'mm'], legWidth: [5, 30, 0.5, 'mm'], legThickness: [1.5, 12, 0.1, 'mm'],
  legRibWidth: [0.5, 18, 0.1, 'mm'], legRibHeight: [0.2, 8, 0.1, 'mm'],
  footDiameter: [8, 40, 0.5, 'mm'], footSocketDiameter: [2, 30, 0.1, 'mm'], footSocketWidth: [2, 30, 0.1, 'mm'],
  pinDiameter: [8, 30, 0.1, 'mm'], pinLength: [30, 160, 1, 'mm'], pinTabWidth: [6, 24, 0.05, 'mm'],
  pinTabThickness: [1.5, 10, 0.05, 'mm'], pinTabLength: [5, 50, 0.5, 'mm'], pinBoreDiameter: [2, 24, 0.1, 'mm'],
  pinBoreBottom: [2, 80, 0.5, 'mm'], pinLockHole: [1.5, 8, 0.1, 'mm'], pinLockHeight: [2, 40, 0.5, 'mm'],
  pinPocketWidth: [1, 8, 0.05, 'mm'],
  headWidth: [20, 120, 1, 'mm'], headDepth: [12, 80, 0.5, 'mm'], headBlockHeight: [10, 60, 0.5, 'mm'],
  headPlateThickness: [1.2, 12, 0.1, 'mm'], headEarWidth: [6, 60, 0.5, 'mm'], headEarGap: [1.5, 10, 0.1, 'mm'],
  headHingeHeight: [2, 40, 0.5, 'mm'], headScrewHole: [0.5, 6, 0.1, 'mm'],
  mountThickness: [1.2, 10, 0.05, 'mm'], mountWallHeight: [2, 30, 0.1, 'mm'], mountWallRadius: [4, 40, 0.1, 'mm'],
  mountCenterHole: [1.5, 30, 0.1, 'mm'], mountScrewHole: [0.5, 5, 0.05, 'mm'],
  threadDiameter: [3, 16, 0.05, 'mm'], threadLength: [3, 40, 0.5, 'mm'], threadPitch: [0.4, 4, 0.05, 'mm'],
  knobDiameter: [8, 60, 0.5, 'mm'], knobThickness: [1.5, 15, 0.1, 'mm'], knobTeeth: [0, 60, 1, 'count'],
  knobToothDepth: [0, 4, 0.05, 'mm'], boltCenterHole: [0, 4, 0.05, 'mm'],
  legSpread: [10, 55, 1, 'deg'],
}

const TRIPOD_PARAMS: AssemblyKitParam[] = Object.keys(TRIPOD_RANGES).map((key) => {
  const [min, max, step, unit] = TRIPOD_RANGES[key]
  return {
    key,
    labelKey: PARAM_LABEL_KEYS[key] ?? `ui.p_${key}`,
    min, max, step,
    unit: unit === 'count' ? COUNT : unit === 'deg' ? '°' : MM,
  }
})

function tripodParams(values: Record<string, number>): GeneratedParams {
  const params: GeneratedParams = { ...values }
  for (const key of Object.keys(PRINTED_TRIPOD_DEFAULTS)) {
    params[key] = num(values, key, PRINTED_TRIPOD_DEFAULTS[key])
  }
  return params
}

function printedBoxParams(values: Record<string, number>, extra: Record<string, number> = {}): GeneratedParams {
  const params: GeneratedParams = { ...extra }
  for (const key of Object.keys(PRINTED_BOX_DEFAULTS)) {
    params[key] = num(values, key, PRINTED_BOX_DEFAULTS[key])
  }
  return params
}

function printedBodyPart(params: GeneratedParams): AssemblyKitPart {
  return {
    labelKey: 'ui.asm_part_body',
    spec: gen('printedBox', params, { part: 'body' }),
    offset: [0, 0, 0],
  }
}

function printedLidPart(params: GeneratedParams): AssemblyKitPart {
  const mounts = printedBoxMounts(params)
  return {
    labelKey: 'ui.asm_part_lid',
    spec: gen('printedBox', params, { part: 'lid' }),
    offset: [0, mounts.lidOffsetY, 0],
  }
}

function printedBoxScrews(values: Record<string, number>, params: GeneratedParams): AssemblyKitPart[] {
  const mounts = printedBoxMounts(params)
  const diameter = clamp(num(values, 'screwDiameter', 2.2), 1.2, 6, 2.2)
  const thread = threadFor(diameter)
  const hz = mounts.spec.width / 2
  const screwLength = clamp(num(values, 'screwLength', 8), 3, Math.max(3, mounts.spec.width * 0.6), 8)
  const y = mounts.screwY
  const spec = (): GeneratedSpec => gen('bolt', {
    diameter: thread.diameter,
    length: screwLength,
    pitch: thread.pitch,
    acrossFlats: thread.acrossFlats,
    headHeight: thread.headHeight,
  }, { head: 'pan' })
  return [
    { labelKey: 'ui.asm_part_screw', spec: spec(), offset: [mounts.screwX, y, -hz + screwLength], rotation: [-90, 0, 0] },
    { labelKey: 'ui.asm_part_screw', spec: spec(), offset: [mounts.screwX, y, hz - screwLength], rotation: [90, 0, 0] },
  ]
}

function boltPart(diameter: number, length: number, pitch: number, acrossFlats: number, headHeight: number): AssemblyKitPart {
  return {
    labelKey: 'ui.asm_part_bolt',
    spec: gen('bolt', {
      diameter: Math.max(1.5, diameter),
      length: Math.max(6, length),
      pitch: Math.max(0.2, pitch),
      acrossFlats: Math.max(3, acrossFlats),
      headHeight: Math.max(1, headHeight),
    }, { head: 'hex' }),
    offset: [0, 0, 0],
  }
}

function nutPart(diameter: number, height: number, pitch: number, acrossFlats: number, y: number): AssemblyKitPart {
  return {
    labelKey: 'ui.asm_part_nut',
    spec: gen('nut', {
      diameter: Math.max(1.5, diameter),
      height: Math.max(1.5, height),
      pitch: Math.max(0.2, pitch),
      acrossFlats: Math.max(3, acrossFlats),
    }, { head: 'hex' }),
    offset: [0, Math.max(0, y), 0],
  }
}

function boxGeometryPart(labelKey: string, width: number, height: number, depth: number, offset: [number, number, number], fillet = 0): AssemblyKitPart {
  return {
    labelKey,
    spec: gen('box', { width: Math.max(1, width), height: Math.max(1, height), depth: Math.max(1, depth), fillet: Math.max(0, fillet) }),
    offset,
  }
}

export const ASSEMBLY_KITS: AssemblyKit[] = [
  {
    id: 'boxLid',
    categoryKey: 'ui.asm_cat_containers',
    labelKey: 'ui.asm_kit_box_lid',
    noteKey: 'ui.asm_kit_box_lid_note',
    defaults: { ...PRINTED_BOX_DEFAULTS },
    params: [...PRINT_BOX_PARAMS],
    build: (v) => {
      const params = printedBoxParams(v)
      return [printedBodyPart(params), printedLidPart(params)]
    },
  },
  {
    id: 'boxScrews',
    categoryKey: 'ui.asm_cat_containers',
    labelKey: 'ui.asm_kit_box_screws',
    noteKey: 'ui.asm_kit_box_screws_note',
    defaults: { ...PRINTED_BOX_DEFAULTS, screwDiameter: 2.2, screwLength: 8 },
    params: [
      ...PRINT_BOX_PARAMS,
      { key: 'screwDiameter', labelKey: 'ui.p_screw_diameter', min: 1.2, max: 6, step: 0.1, unit: MM },
      { key: 'screwLength', labelKey: 'ui.asm_p_screw_length', min: 3, max: 30, step: 1, unit: MM },
    ],
    build: (v) => {
      const params = printedBoxParams(v)
      return [printedBodyPart(params), printedLidPart(params), ...printedBoxScrews(v, params)]
    },
  },
  {
    id: 'bracketScrews',
    categoryKey: 'ui.asm_cat_structures',
    labelKey: 'ui.asm_kit_bracket_screws',
    noteKey: 'ui.asm_kit_bracket_screws_note',
    defaults: { length: 65, width: 50, height: 40, baseHeight: 6, screwLength: 12 },
    params: [
      { key: 'length', labelKey: 'ui.p_length', min: 30, max: 240, step: 5, unit: MM },
      { key: 'width', labelKey: 'app.width', min: 24, max: 200, step: 5, unit: MM },
      { key: 'height', labelKey: 'app.height', min: 20, max: 200, step: 5, unit: MM },
      { key: 'baseHeight', labelKey: 'ui.p_base_height', min: 3, max: 40, step: 1, unit: MM },
      { key: 'screwLength', labelKey: 'ui.asm_p_screw_length', min: 6, max: 60, step: 1, unit: MM },
    ],
    build: (v) => {
      const length = clamp(num(v, 'length', 65), 30, 240, 65)
      const width = clamp(num(v, 'width', 50), 24, 200, 50)
      const height = clamp(num(v, 'height', 40), 20, 200, 40)
      const baseHeight = clamp(num(v, 'baseHeight', 6), 3, 40, 6)
      const screwLength = clamp(num(v, 'screwLength', 12), 6, 60, 12)
      const thread = threadFor(4)
      const base = Math.min(baseHeight, height - 10)
      // The bracket's four Ø4 mounting holes are at these positions.
      const positions: [number, number][] = [
        [-length * 0.42, width * 0.36], [-length * 0.42, -width * 0.36],
        [length * 0.42, width * 0.36], [length * 0.42, -width * 0.36],
      ]
      return [
        {
          labelKey: 'ui.asm_part_bracket',
          spec: gen('supportBracket', { length, width, height, baseHeight: base }),
          offset: [0, 0, 0],
        },
        ...positions.map(([x, z]) => ({
          labelKey: 'ui.asm_part_screw',
          spec: gen('bolt', {
            diameter: thread.diameter,
            length: screwLength,
            pitch: thread.pitch,
            acrossFlats: thread.acrossFlats,
            headHeight: thread.headHeight,
          }, { head: 'socket' }),
          offset: [x, base - screwLength, z] as [number, number, number],
        })),
      ]
    },
  },
  {
    id: 'boltNut',
    categoryKey: 'ui.asm_cat_fasteners',
    labelKey: 'ui.asm_kit_bolt_nut',
    noteKey: 'ui.asm_kit_bolt_nut_note',
    defaults: { diameter: 8, boltLength: 34, pitch: 1.25, acrossFlats: 13, nutHeight: 6.5 },
    params: [
      { key: 'diameter', labelKey: 'ui.p_diameter', min: 3, max: 30, step: 0.5, unit: MM },
      { key: 'boltLength', labelKey: 'ui.asm_p_bolt_length', min: 10, max: 200, step: 1, unit: MM },
      { key: 'pitch', labelKey: 'ui.p_pitch', min: 0.35, max: 4, step: 0.05, unit: MM },
      { key: 'acrossFlats', labelKey: 'ui.p_across_flats', min: 5, max: 55, step: 0.5, unit: MM },
      { key: 'nutHeight', labelKey: 'ui.asm_p_nut_height', min: 2, max: 40, step: 0.5, unit: MM },
    ],
    build: (v) => {
      const diameter = clamp(num(v, 'diameter', 8), 3, 30, 8)
      const length = clamp(num(v, 'boltLength', 34), 10, 200, 34)
      const pitch = clamp(num(v, 'pitch', 1.25), 0.35, 4, 1.25)
      const acrossFlats = clamp(num(v, 'acrossFlats', 13), 5, 55, 13)
      const nutHeight = clamp(num(v, 'nutHeight', 6.5), 2, 40, 6.5)
      const thread = threadFor(diameter)
      const nutY = Math.max(0, length - nutHeight - Math.max(2, pitch * 2))
      return [
        boltPart(diameter, length, pitch, acrossFlats, thread.headHeight),
        nutPart(diameter, nutHeight, pitch, acrossFlats, nutY),
      ]
    },
  },
  {
    id: 'boltWasherNut',
    categoryKey: 'ui.asm_cat_fasteners',
    labelKey: 'ui.asm_kit_bolt_washer_nut',
    noteKey: 'ui.asm_kit_bolt_washer_nut_note',
    defaults: { diameter: 8, boltLength: 34, pitch: 1.25, acrossFlats: 13, nutHeight: 6.5 },
    params: [
      { key: 'diameter', labelKey: 'ui.p_diameter', min: 3, max: 30, step: 0.5, unit: MM },
      { key: 'boltLength', labelKey: 'ui.asm_p_bolt_length', min: 10, max: 200, step: 1, unit: MM },
      { key: 'pitch', labelKey: 'ui.p_pitch', min: 0.35, max: 4, step: 0.05, unit: MM },
      { key: 'acrossFlats', labelKey: 'ui.p_across_flats', min: 5, max: 55, step: 0.5, unit: MM },
      { key: 'nutHeight', labelKey: 'ui.asm_p_nut_height', min: 2, max: 40, step: 0.5, unit: MM },
    ],
    build: (v) => {
      const diameter = clamp(num(v, 'diameter', 8), 3, 30, 8)
      const length = clamp(num(v, 'boltLength', 34), 10, 200, 34)
      const pitch = clamp(num(v, 'pitch', 1.25), 0.35, 4, 1.25)
      const acrossFlats = clamp(num(v, 'acrossFlats', 13), 5, 55, 13)
      const nutHeight = clamp(num(v, 'nutHeight', 6.5), 2, 40, 6.5)
      const thread = threadFor(diameter)
      const washerThickness = Math.max(0.8, diameter * 0.2)
      const washerOuter = Math.max(diameter * 1.6, acrossFlats * 1.2)
      const topWasherY = Math.max(0, length - washerThickness)
      const nutY = Math.max(0, topWasherY - nutHeight - 0.5)
      const lowerWasherY = Math.max(0, nutY - washerThickness)
      return [
        boltPart(diameter, length, pitch, acrossFlats, thread.headHeight),
        {
          labelKey: 'ui.asm_part_washer',
          geometry: washerGeometry(diameter * 1.1, washerOuter, washerThickness),
          offset: [0, topWasherY, 0],
        },
        nutPart(diameter, nutHeight, pitch, acrossFlats, nutY),
        {
          labelKey: 'ui.asm_part_washer',
          geometry: washerGeometry(diameter * 1.1, washerOuter, washerThickness),
          offset: [0, lowerWasherY, 0],
        },
      ]
    },
  },
  {
    id: 'gearPair',
    categoryKey: 'ui.asm_cat_drives',
    labelKey: 'ui.asm_kit_gear_pair',
    noteKey: 'ui.asm_kit_gear_pair_note',
    defaults: { teethA: 20, teethB: 24, module: 2, thickness: 8, bore: 8 },
    params: [
      { key: 'teethA', labelKey: 'ui.asm_p_teeth_a', min: 8, max: 80, step: 1, unit: COUNT },
      { key: 'teethB', labelKey: 'ui.asm_p_teeth_b', min: 8, max: 80, step: 1, unit: COUNT },
      { key: 'module', labelKey: 'ui.p_module', min: 0.5, max: 8, step: 0.25, unit: MM },
      { key: 'thickness', labelKey: 'ui.p_thickness', min: 2, max: 40, step: 0.5, unit: MM },
      { key: 'bore', labelKey: 'ui.p_bore', min: 2, max: 60, step: 1, unit: MM },
    ],
    build: (v) => {
      const teethA = Math.round(clamp(num(v, 'teethA', 20), 8, 80, 20))
      const teethB = Math.round(clamp(num(v, 'teethB', 24), 8, 80, 24))
      const moduleSize = clamp(num(v, 'module', 2), 0.5, 8, 2)
      const thickness = clamp(num(v, 'thickness', 8), 2, 40, 8)
      const boreA = clamp(num(v, 'bore', 8), 2, Math.max(4, teethA * moduleSize * 0.7), 8)
      const boreB = clamp(num(v, 'bore', 8), 2, Math.max(4, teethB * moduleSize * 0.7), 8)
      const centerDistance = (moduleSize * (teethA + teethB)) / 2
      const gearParams = (teeth: number, bore: number) => ({
        teeth, module: moduleSize, thickness, bore,
        pressureAngle: 20, addendum: 1, dedendum: 1.25, helixAngle: 20, rim: 5, rackHeight: 10,
      })
      return [
        {
          labelKey: 'ui.asm_part_gear_a',
          spec: gen('gear', gearParams(teethA, boreA), { type: 'spur' }),
          offset: [-centerDistance / 2, 0, 0],
        },
        {
          labelKey: 'ui.asm_part_gear_b',
          spec: gen('gear', gearParams(teethB, boreB), { type: 'spur' }),
          offset: [centerDistance / 2, 0, 0],
          // Half a tooth pitch puts a tooth of gear B into a gap of gear A.
          rotation: [0, 180 / teethB, 0],
        },
      ]
    },
  },
  {
    id: 'pulleyShaft',
    categoryKey: 'ui.asm_cat_drives',
    labelKey: 'ui.asm_kit_pulley_shaft',
    noteKey: 'ui.asm_kit_pulley_shaft_note',
    defaults: { diameter: 60, width: 20, groove: 8, bore: 10, shaftLength: 60 },
    params: [
      { key: 'diameter', labelKey: 'ui.p_diameter', min: 20, max: 400, step: 5, unit: MM },
      { key: 'width', labelKey: 'app.width', min: 6, max: 150, step: 1, unit: MM },
      { key: 'groove', labelKey: 'ui.p_groove', min: 2, max: 30, step: 0.5, unit: MM },
      { key: 'bore', labelKey: 'ui.p_bore', min: 4, max: 80, step: 1, unit: MM },
      { key: 'shaftLength', labelKey: 'ui.asm_p_shaft_length', min: 20, max: 600, step: 5, unit: MM },
    ],
    build: (v) => {
      const diameter = clamp(num(v, 'diameter', 60), 20, 400, 60)
      const width = clamp(num(v, 'width', 20), 6, 150, 20)
      const groove = clamp(num(v, 'groove', 8), 2, 30, 8)
      const bore = clamp(num(v, 'bore', 10), 4, Math.min(80, diameter * 0.8), 10)
      const shaftLength = clamp(num(v, 'shaftLength', 60), Math.max(20, width + 4), 600, 60)
      return [
        {
          labelKey: 'ui.asm_part_pulley',
          spec: gen('pulley', {
            diameter, width, groove, bore, teeth: 24, pitch: 5, grooves: 1, crown: 0.6,
          }, { type: 'v', profile: 'SPA' }),
          offset: [0, Math.max(0, (shaftLength - width) / 2), 0],
        },
        {
          labelKey: 'ui.asm_part_shaft',
          spec: gen('cylinder', { diameter: bore, height: shaftLength }),
          offset: [0, 0, 0],
        },
      ]
    },
  },
  {
    id: 'table',
    categoryKey: 'ui.asm_cat_structures',
    labelKey: 'ui.asm_kit_table',
    noteKey: 'ui.asm_kit_table_note',
    defaults: { length: 900, width: 600, height: 750, topThickness: 30, legSize: 50 },
    params: [
      { key: 'length', labelKey: 'ui.p_length', min: 300, max: 3000, step: 10, unit: MM },
      { key: 'width', labelKey: 'app.width', min: 200, max: 2000, step: 10, unit: MM },
      { key: 'height', labelKey: 'app.height', min: 200, max: 1500, step: 10, unit: MM },
      { key: 'topThickness', labelKey: 'ui.p_thickness', min: 8, max: 120, step: 1, unit: MM },
      { key: 'legSize', labelKey: 'ui.asm_p_leg_size', min: 20, max: 150, step: 2, unit: MM },
    ],
    build: (v) => {
      const length = clamp(num(v, 'length', 900), 300, 3000, 900)
      const width = clamp(num(v, 'width', 600), 200, 2000, 600)
      const height = clamp(num(v, 'height', 750), 200, 1500, 750)
      const topThickness = clamp(num(v, 'topThickness', 30), 8, Math.min(120, height * 0.4), 30)
      const legSize = clamp(num(v, 'legSize', 50), 20, Math.min(150, length / 4, width / 4), 50)
      const legHeight = Math.max(10, height - topThickness)
      const legX = Math.max(0, length / 2 - legSize / 2)
      const legZ = Math.max(0, width / 2 - legSize / 2)
      const legs: [number, number][] = [[-legX, -legZ], [legX, -legZ], [-legX, legZ], [legX, legZ]]
      return [
        boxGeometryPart('ui.asm_part_tabletop', length, topThickness, width, [0, legHeight, 0]),
        ...legs.map(([x, z]) => boxGeometryPart('ui.asm_part_leg', legSize, legHeight, legSize, [x, 0, z])),
      ]
    },
  },
  {
    id: 'microphone',
    categoryKey: 'ui.asm_cat_devices',
    labelKey: 'ui.asm_kit_microphone',
    noteKey: 'ui.asm_kit_microphone_note',
    defaults: { ...PRINTED_MICROPHONE_DEFAULTS },
    params: [...MICROPHONE_PARAMS],
    build: (v) => {
      const params = microphoneParams(v)
      const spec = printedMicrophoneSpec(params)
      const barrelBottom = spec.tailRadius
      const barrelTop = params.bodyLength - spec.noseLength
      const tripodY = Math.max(barrelBottom, Math.min(barrelTop - params.tripodLength - 1, params.bodyLength * 0.3))
      const holderY = params.bodyLength - spec.noseLength
      const foamBottom = holderY + Math.max(spec.popOverlap + 1, spec.popLength - spec.foamLength - 0.5)
      return [
        { labelKey: 'ui.asm_part_body', spec: gen('printedMicrophone', params, { part: 'body' }), offset: [0, 0, 0] },
        { labelKey: 'ui.mic_part_pop', spec: gen('printedMicrophone', params, { part: 'popFilter' }), offset: [0, holderY, 0] },
        { labelKey: 'ui.mic_part_foam', spec: gen('printedMicrophone', params, { part: 'foam' }), offset: [0, foamBottom, 0] },
        { labelKey: 'ui.mic_part_tripod', spec: gen('printedMicrophone', params, { part: 'tripod' }), offset: [0, tripodY, 0] },
        { labelKey: 'ui.mic_part_capsule', spec: gen('printedMicrophone', params, { part: 'capsule' }), offset: [0, params.bodyLength - spec.capsuleDepth + 0.5, 0] },
      ]
    },
  },
  {
    id: 'universalHandle',
    categoryKey: 'ui.asm_cat_devices',
    labelKey: 'ui.asm_kit_universal_handle',
    noteKey: 'ui.asm_kit_universal_handle_note',
    defaults: { ...UNIVERSAL_HANDLE_DEFAULTS },
    params: [...HANDLE_PARAMS],
    build: (v) => {
      const params = { ...UNIVERSAL_HANDLE_DEFAULTS, ...v }
      const spec = universalHandleSpec(params)
      const nutAcrossFlats = Math.max(spec.acrossFlats + 6, spec.threadDiameter + 10)
      const nutHeight = Math.max(6, Math.min(14, spec.threadLength * 0.8))
      const nutY = Math.max(spec.transitionEnd, spec.threadEnd - spec.threadLength * 0.85)
      const shaftDiameter = Math.max(1.2, spec.bore - 0.4)
      return [
        { labelKey: 'ui.universal_handle', spec: gen('universalHandle', params), offset: [0, 0, 0] },
        nutPart(spec.threadDiameter + 0.4, nutHeight, spec.pitch, nutAcrossFlats, nutY),
        { labelKey: 'ui.asm_part_shaft', spec: gen('cylinder', { diameter: shaftDiameter, height: spec.totalLength + 22 }), offset: [0, -8, 0] },
      ]
    },
  },
  {
    id: 'tripod',
    categoryKey: 'ui.asm_cat_devices',
    labelKey: 'ui.asm_kit_tripod',
    noteKey: 'ui.asm_kit_tripod_note',
    defaults: { ...PRINTED_TRIPOD_DEFAULTS, legSpread: 38 },
    params: [...TRIPOD_PARAMS],
    build: (v) => {
      const params = tripodParams(v)
      const spec = printedTripodSpec(params)
      const spreadDeg = clamp(num(v, 'legSpread', 38), 10, 60, 38)
      const spread = (spreadDeg * Math.PI) / 180
      const baseLift = spec.footCenterHeight - spec.hingeY + Math.cos(spread) * spec.legSpan
      const pinBottom = baseLift + spec.housingLength - spec.pinInsert
      const headHingeY = pinBottom + spec.pinHingeY
      const headBottom = headHingeY - spec.headHingeHeight
      const headTop = headBottom + spec.headBlockHeight
      const screwBottom = headTop + spec.mountThickness
      const parts: AssemblyKitPart[] = [
        { labelKey: 'ui.tripod_part_housing', spec: gen('printedTripod', params, { part: 'housing' }), offset: [0, baseLift, 0] },
        { labelKey: 'ui.tripod_part_pin', spec: gen('printedTripod', params, { part: 'pin' }), offset: [0, pinBottom, 0] },
        { labelKey: 'ui.tripod_part_head', spec: gen('printedTripod', params, { part: 'head' }), offset: [0, headBottom, 0] },
        { labelKey: 'ui.tripod_part_mount', spec: gen('printedTripod', params, { part: 'screwMount' }), offset: [0, headTop, 0] },
        { labelKey: 'ui.tripod_part_screw', spec: gen('printedTripod', params, { part: 'screw' }), offset: [0, screwBottom, 0] },
      ]
      const radialFoot = spec.hingeCenterRadius + Math.sin(spread) * spec.legSpan
      for (let index = 0; index < spec.legCount; index += 1) {
        const angleDeg = (index * 360) / spec.legCount
        const angle = (angleDeg * Math.PI) / 180
        const radialX = Math.cos(angle)
        const radialZ = -Math.sin(angle)
        parts.push({
          labelKey: 'ui.tripod_part_leg',
          spec: gen('printedTripod', params, { part: 'leg' }),
          offset: [radialX * spec.hingeCenterRadius, baseLift + spec.hingeY, radialZ * spec.hingeCenterRadius],
          rotation: [0, angleDeg, spreadDeg],
        })
        parts.push({
          labelKey: 'ui.tripod_part_foot',
          spec: gen('printedTripod', params, { part: 'foot' }),
          offset: [radialX * radialFoot, 0, radialZ * radialFoot],
          rotation: [0, angleDeg, 0],
        })
      }
      return parts
    },
  },
  {
    id: 'shelf',
    categoryKey: 'ui.asm_cat_structures',
    labelKey: 'ui.asm_kit_shelf',
    noteKey: 'ui.asm_kit_shelf_note',
    defaults: { width: 800, height: 900, depth: 300, thickness: 18, shelves: 2 },
    params: [
      { key: 'width', labelKey: 'app.width', min: 200, max: 2000, step: 10, unit: MM },
      { key: 'height', labelKey: 'app.height', min: 200, max: 2400, step: 10, unit: MM },
      { key: 'depth', labelKey: 'app.depth', min: 120, max: 900, step: 10, unit: MM },
      { key: 'thickness', labelKey: 'ui.p_thickness', min: 6, max: 60, step: 1, unit: MM },
      { key: 'shelves', labelKey: 'ui.asm_p_shelves', min: 0, max: 6, step: 1, unit: COUNT },
    ],
    build: (v) => {
      const width = clamp(num(v, 'width', 800), 200, 2000, 800)
      const height = clamp(num(v, 'height', 900), 200, 2400, 900)
      const depth = clamp(num(v, 'depth', 300), 120, 900, 300)
      const thickness = clamp(num(v, 'thickness', 18), 6, Math.min(60, width / 6, depth / 4, height / 6), 18)
      const count = Math.round(clamp(num(v, 'shelves', 2), 0, 6, 2))
      const innerWidth = Math.max(20, width - thickness * 2)
      const innerHeight = Math.max(20, height - thickness * 2)
      const sideX = Math.max(0, width / 2 - thickness / 2)
      const shelfDepth = Math.max(40, depth - thickness - 10)
      const parts: AssemblyKitPart[] = [
        boxGeometryPart('ui.asm_part_side_left', thickness, height, depth, [-sideX, 0, 0]),
        boxGeometryPart('ui.asm_part_side_right', thickness, height, depth, [sideX, 0, 0]),
        boxGeometryPart('ui.asm_part_top', width, thickness, depth, [0, height - thickness, 0]),
        boxGeometryPart('ui.asm_part_bottom', width, thickness, depth, [0, 0, 0]),
        boxGeometryPart('ui.asm_part_back', innerWidth, innerHeight, Math.min(thickness, 12), [0, thickness, -(depth / 2 - Math.min(thickness, 12) / 2)]),
      ]
      for (let index = 1; index <= count; index += 1) {
        const y = thickness + (innerHeight * index) / (count + 1) - thickness / 2
        parts.push(boxGeometryPart('ui.asm_part_shelf', innerWidth, thickness, shelfDepth, [0, Math.max(thickness, y), 0]))
      }
      return parts
    },
  },
]

export function assemblyKitById(id: string): AssemblyKit | undefined {
  return ASSEMBLY_KITS.find((kit) => kit.id === id)
}
