import {
  BufferGeometry, CylinderGeometry, ExtrudeGeometry, Path, Shape, SphereGeometry, TorusGeometry,
} from 'three'
import { buildGeneratedPart } from './standardParts'
import { mergeTriangles } from './thread'

/**
 * Extended ISO/DIN standard-parts library.
 *
 * The catalogue holds the dimensions a screw, nut, washer, bearing or O-ring is
 * ordered by, and builds the matching solid so a fastener never has to be
 * modelled from scratch. Screw and nut bodies reuse the part builder, so they
 * carry a real thread and the same head styles as a modelled bolt.
 */
export type FastenerCategory = 'screw' | 'nut' | 'washer' | 'bearing' | 'oring'

export interface FastenerSpec {
  id: string
  category: FastenerCategory
  /** ISO or DIN number as printed on a drawing. */
  standard: string
  /** Size text, e.g. M8×30, 6204, 25×2.5. */
  designation: string
  size: string
  dims: Record<string, number>
  /** Builder options that are not dimensions (screw head style). */
  meta?: Record<string, string>
}

export interface FastenerStandard {
  key: string
  category: FastenerCategory
  standard: string
  /** Translation key naming the standard. */
  labelKey: string
}

export const FASTENER_STANDARDS: FastenerStandard[] = [
  { key: 'iso4762', category: 'screw', standard: 'ISO 4762', labelKey: 'ui.adv_std_iso4762' },
  { key: 'iso4017', category: 'screw', standard: 'ISO 4017', labelKey: 'ui.adv_std_iso4017' },
  { key: 'iso7380', category: 'screw', standard: 'ISO 7380', labelKey: 'ui.adv_std_iso7380' },
  { key: 'iso4032', category: 'nut', standard: 'ISO 4032', labelKey: 'ui.adv_std_iso4032' },
  { key: 'iso4035', category: 'nut', standard: 'ISO 4035', labelKey: 'ui.adv_std_iso4035' },
  { key: 'din985', category: 'nut', standard: 'DIN 985', labelKey: 'ui.adv_std_din985' },
  { key: 'iso7089', category: 'washer', standard: 'ISO 7089', labelKey: 'ui.adv_std_iso7089' },
  { key: 'iso7093', category: 'washer', standard: 'ISO 7093', labelKey: 'ui.adv_std_iso7093' },
  { key: 'din127', category: 'washer', standard: 'DIN 127', labelKey: 'ui.adv_std_din127' },
  { key: 'din625', category: 'bearing', standard: 'DIN 625', labelKey: 'ui.adv_std_din625' },
  { key: 'iso3601', category: 'oring', standard: 'ISO 3601', labelKey: 'ui.adv_std_iso3601' },
]

interface ScrewSize {
  size: string
  d: number
  pitch: number
  hexS: number
  hexK: number
  socketDk: number
  socketK: number
  buttonDk: number
  buttonK: number
  lengths: number[]
}

/** ISO 4762 / 4017 / 7380 head dimensions (mm). */
const SCREW_SIZES: ScrewSize[] = [
  { size: 'M3', d: 3, pitch: 0.5, hexS: 5.5, hexK: 2, socketDk: 5.5, socketK: 3, buttonDk: 5.7, buttonK: 1.65, lengths: [6, 8, 10, 12, 16, 20, 25] },
  { size: 'M4', d: 4, pitch: 0.7, hexS: 7, hexK: 2.8, socketDk: 7, socketK: 4, buttonDk: 7.6, buttonK: 2.2, lengths: [8, 10, 12, 16, 20, 25, 30] },
  { size: 'M5', d: 5, pitch: 0.8, hexS: 8, hexK: 3.5, socketDk: 8.5, socketK: 5, buttonDk: 9.5, buttonK: 2.75, lengths: [8, 10, 12, 16, 20, 25, 30, 40] },
  { size: 'M6', d: 6, pitch: 1, hexS: 10, hexK: 4, socketDk: 10, socketK: 6, buttonDk: 10.5, buttonK: 3.3, lengths: [10, 12, 16, 20, 25, 30, 40, 50] },
  { size: 'M8', d: 8, pitch: 1.25, hexS: 13, hexK: 5.3, socketDk: 13, socketK: 8, buttonDk: 14, buttonK: 4.4, lengths: [12, 16, 20, 25, 30, 40, 50, 60] },
  { size: 'M10', d: 10, pitch: 1.5, hexS: 16, hexK: 6.4, socketDk: 16, socketK: 10, buttonDk: 17.5, buttonK: 5.5, lengths: [16, 20, 25, 30, 40, 50, 60, 80] },
  { size: 'M12', d: 12, pitch: 1.75, hexS: 18, hexK: 7.5, socketDk: 18, socketK: 12, buttonDk: 21, buttonK: 6.6, lengths: [20, 25, 30, 40, 50, 60, 80, 100] },
  { size: 'M16', d: 16, pitch: 2, hexS: 24, hexK: 10, socketDk: 24, socketK: 16, buttonDk: 28, buttonK: 8.8, lengths: [30, 40, 50, 60, 80, 100] },
  { size: 'M20', d: 20, pitch: 2.5, hexS: 30, hexK: 12.5, socketDk: 30, socketK: 20, buttonDk: 35, buttonK: 11, lengths: [40, 50, 60, 80, 100, 120] },
]

interface NutSize { size: string; d: number; pitch: number; s: number; m: number; thin: number; lock: number }
const NUT_SIZES: NutSize[] = [
  { size: 'M3', d: 3, pitch: 0.5, s: 5.5, m: 2.4, thin: 1.8, lock: 4 },
  { size: 'M4', d: 4, pitch: 0.7, s: 7, m: 3.2, thin: 2.2, lock: 5 },
  { size: 'M5', d: 5, pitch: 0.8, s: 8, m: 4, thin: 2.7, lock: 5 },
  { size: 'M6', d: 6, pitch: 1, s: 10, m: 5, thin: 3.2, lock: 6 },
  { size: 'M8', d: 8, pitch: 1.25, s: 13, m: 6.5, thin: 4, lock: 8 },
  { size: 'M10', d: 10, pitch: 1.5, s: 16, m: 8, thin: 5, lock: 10 },
  { size: 'M12', d: 12, pitch: 1.75, s: 18, m: 10, thin: 6, lock: 12 },
  { size: 'M16', d: 16, pitch: 2, s: 24, m: 13, thin: 8, lock: 16 },
  { size: 'M20', d: 20, pitch: 2.5, s: 30, m: 16, thin: 10, lock: 20 },
]

interface WasherSize { size: string; d: number; d1: number; d2: number; s: number; large2: number; spring2: number; springS: number }
const WASHER_SIZES: WasherSize[] = [
  { size: 'M3', d: 3, d1: 3.2, d2: 7, s: 0.5, large2: 9, spring2: 6.2, springS: 0.8 },
  { size: 'M4', d: 4, d1: 4.3, d2: 9, s: 0.8, large2: 12, spring2: 8.2, springS: 1 },
  { size: 'M5', d: 5, d1: 5.3, d2: 10, s: 1, large2: 15, spring2: 10.2, springS: 1.2 },
  { size: 'M6', d: 6, d1: 6.4, d2: 12, s: 1.6, large2: 18, spring2: 12.2, springS: 1.5 },
  { size: 'M8', d: 8, d1: 8.4, d2: 16, s: 1.6, large2: 24, spring2: 16.2, springS: 2 },
  { size: 'M10', d: 10, d1: 10.5, d2: 20, s: 2, large2: 30, spring2: 20.2, springS: 2.5 },
  { size: 'M12', d: 12, d1: 13, d2: 24, s: 2.5, large2: 37, spring2: 24.4, springS: 3 },
  { size: 'M16', d: 16, d1: 17, d2: 30, s: 3, large2: 44, spring2: 30.4, springS: 3.5 },
  { size: 'M20', d: 20, d1: 21, d2: 37, s: 3, large2: 50, spring2: 37.4, springS: 4 },
]

/** DIN 625 deep-groove ball bearings: bore, outside diameter, width. */
const BEARINGS = [
  { id: '6000', d: 10, D: 26, B: 8 },
  { id: '6001', d: 12, D: 28, B: 8 },
  { id: '6002', d: 15, D: 32, B: 9 },
  { id: '6003', d: 17, D: 35, B: 10 },
  { id: '6004', d: 20, D: 42, B: 12 },
  { id: '6200', d: 10, D: 30, B: 9 },
  { id: '6201', d: 12, D: 32, B: 10 },
  { id: '6202', d: 15, D: 35, B: 11 },
  { id: '6203', d: 17, D: 40, B: 12 },
  { id: '6204', d: 20, D: 47, B: 14 },
  { id: '6205', d: 25, D: 52, B: 15 },
  { id: '6206', d: 30, D: 62, B: 16 },
]

/** ISO 3601 O-rings: nominal inside diameter and cord diameter. */
const ORINGS = [
  { id: 10, cord: 2 }, { id: 12, cord: 2 }, { id: 15, cord: 2 }, { id: 18, cord: 2.5 },
  { id: 20, cord: 2.5 }, { id: 25, cord: 2.5 }, { id: 30, cord: 2.5 }, { id: 35, cord: 3 },
  { id: 40, cord: 3 }, { id: 50, cord: 3 }, { id: 60, cord: 3 }, { id: 70, cord: 3.5 },
]

const multi = (first: string, second: string) => `${first.replace('M', '')}×${second}`

function catalogue(): FastenerSpec[] {
  const list: FastenerSpec[] = []
  for (const size of SCREW_SIZES) {
    for (const length of size.lengths) {
      list.push({
        id: `iso4762-${size.size}-${length}`, category: 'screw', standard: 'ISO 4762',
        designation: `${size.size}×${length}`, size: size.size,
        dims: { d: size.d, length, pitch: size.pitch, acrossFlats: size.hexS, headHeight: size.socketK, headDiameter: size.socketDk },
        meta: { head: 'socket' },
      })
      list.push({
        id: `iso4017-${size.size}-${length}`, category: 'screw', standard: 'ISO 4017',
        designation: `${size.size}×${length}`, size: size.size,
        dims: { d: size.d, length, pitch: size.pitch, acrossFlats: size.hexS, headHeight: size.hexK, headDiameter: size.hexS / Math.cos(Math.PI / 6) },
        meta: { head: 'hex' },
      })
      list.push({
        id: `iso7380-${size.size}-${length}`, category: 'screw', standard: 'ISO 7380',
        designation: `${size.size}×${length}`, size: size.size,
        dims: { d: size.d, length, pitch: size.pitch, acrossFlats: size.hexS, headHeight: size.buttonK, headDiameter: size.buttonDk },
        meta: { head: 'button' },
      })
    }
  }
  for (const size of NUT_SIZES) {
    list.push({ id: `iso4032-${size.size}`, category: 'nut', standard: 'ISO 4032', designation: size.size, size: size.size, dims: { d: size.d, height: size.m, pitch: size.pitch, acrossFlats: size.s } })
    list.push({ id: `iso4035-${size.size}`, category: 'nut', standard: 'ISO 4035', designation: size.size, size: size.size, dims: { d: size.d, height: size.thin, pitch: size.pitch, acrossFlats: size.s } })
    list.push({ id: `din985-${size.size}`, category: 'nut', standard: 'DIN 985', designation: size.size, size: size.size, dims: { d: size.d, height: size.lock, pitch: size.pitch, acrossFlats: size.s } })
  }
  for (const size of WASHER_SIZES) {
    list.push({ id: `iso7089-${size.size}`, category: 'washer', standard: 'ISO 7089', designation: size.size, size: size.size, dims: { inner: size.d1, outer: size.d2, thickness: size.s } })
    list.push({ id: `iso7093-${size.size}`, category: 'washer', standard: 'ISO 7093', designation: size.size, size: size.size, dims: { inner: size.d1, outer: size.large2, thickness: size.s } })
    list.push({ id: `din127-${size.size}`, category: 'washer', standard: 'DIN 127', designation: size.size, size: size.size, dims: { inner: size.d + 0.2, outer: size.spring2, thickness: size.springS, gap: 20 } })
  }
  for (const bearing of BEARINGS) {
    list.push({
      id: `din625-${bearing.id}`, category: 'bearing', standard: 'DIN 625',
      designation: bearing.id, size: bearing.id,
      dims: { bore: bearing.d, outer: bearing.D, thickness: bearing.B },
    })
  }
  for (const oring of ORINGS) {
    list.push({
      id: `iso3601-${oring.id}x${oring.cord}`, category: 'oring', standard: 'ISO 3601',
      designation: `${oring.id}×${oring.cord}`, size: `${oring.id}×${oring.cord}`,
      dims: { inner: oring.id, cord: oring.cord },
    })
  }
  return list
}

export const FASTENERS: FastenerSpec[] = catalogue()

export function fastenersOf(standard: string): FastenerSpec[] {
  return FASTENERS.filter((spec) => spec.standard === standard)
}

export function fastenerById(id: string): FastenerSpec | undefined {
  return FASTENERS.find((spec) => spec.id === id)
}

/** Ring geometry with a bore, extruded along Y and resting on y = 0. */
function ring(outer: number, inner: number, height: number, gapDegrees = 0): BufferGeometry {
  const outerRadius = Math.max(0.2, outer / 2)
  const innerRadius = Math.max(0.1, Math.min(inner / 2, outerRadius - 0.05))
  const shape = new Shape()
  if (gapDegrees > 0) {
    const start = (gapDegrees / 2) * (Math.PI / 180)
    const end = Math.PI * 2 - start
    shape.absarc(0, 0, outerRadius, start, end, false)
    shape.lineTo(Math.cos(end) * innerRadius, Math.sin(end) * innerRadius)
    shape.absarc(0, 0, innerRadius, end, start, true)
    shape.closePath()
  } else {
    shape.absarc(0, 0, outerRadius, 0, Math.PI * 2, false)
    const hole = new Path()
    hole.absarc(0, 0, innerRadius, 0, Math.PI * 2, true)
    shape.holes.push(hole)
  }
  const geometry = new ExtrudeGeometry(shape, { depth: Math.max(0.1, height), bevelEnabled: false, curveSegments: 48 })
  return geometry.rotateX(-Math.PI / 2)
}

/** Bearing: two races and a full set of balls, sized from the DIN 625 table. */
function bearing(bore: number, outer: number, width: number): BufferGeometry {
  const wall = Math.max(0.8, (outer - bore) * 0.16)
  const outerRing = ring(outer, outer - wall, width)
  const innerRing = ring(bore + wall, bore, width)
  const pitchRadius = (bore + outer) / 4
  const ballRadius = Math.max(0.6, Math.min((outer - bore) * 0.22, width * 0.45))
  const count = Math.max(6, Math.min(14, Math.round(pitchRadius)))
  const balls: BufferGeometry[] = []
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2
    balls.push(new SphereGeometry(ballRadius, 14, 10).translate(
      Math.cos(angle) * pitchRadius,
      width / 2,
      Math.sin(angle) * pitchRadius,
    ))
  }
  return mergeTriangles([outerRing, innerRing, ...balls])
}

/** Solid geometry of one catalogue part, in millimetres. */
export function fastenerGeometry(spec: FastenerSpec): BufferGeometry {
  switch (spec.category) {
    case 'screw':
      return buildGeneratedPart('bolt', {
        diameter: spec.dims.d,
        length: spec.dims.length,
        pitch: spec.dims.pitch,
        acrossFlats: spec.dims.acrossFlats,
        headHeight: spec.dims.headHeight,
      }, spec.meta)
    case 'nut':
      return buildGeneratedPart('nut', {
        diameter: spec.dims.d,
        height: spec.dims.height,
        pitch: spec.dims.pitch,
        acrossFlats: spec.dims.acrossFlats,
      })
    case 'washer':
      return ring(spec.dims.outer, spec.dims.inner, spec.dims.thickness, spec.dims.gap ?? 0)
    case 'bearing':
      return bearing(spec.dims.bore, spec.dims.outer, spec.dims.thickness)
    case 'oring': {
      const mean = (spec.dims.inner + spec.dims.cord) / 2
      return new TorusGeometry(mean, spec.dims.cord / 2, 20, 64).rotateX(Math.PI / 2).translate(0, spec.dims.cord / 2, 0)
    }
    default:
      return new CylinderGeometry(1, 1, 1, 12)
  }
}

/** Human-readable one-liner for the properties panel and the BOM. */
export function fastenerLabel(spec: FastenerSpec): string {
  return `${spec.standard} ${spec.designation}`
}

export { multi as designationPair }
