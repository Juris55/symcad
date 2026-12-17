import type { HoleSide } from '../solid/features'

export type ThreadAxis = 'x' | 'y' | 'z'

/** One round surface found on a finished part, in millimetres. */
export interface ThreadBore {
  id: string
  /** Circle centre relative to the part's bounding-box centre. */
  x: number
  /** Vertical centre offset; kept for side bores and generic surfaces. */
  y?: number
  z: number
  radius: number
  /** Face the bore opens on (legacy bores from the Hole command). */
  side?: HoleSide
  /** True when the surface already carries a thread. */
  threaded?: boolean
  /** Pitch of the existing thread, when one is stored. */
  pitch?: number
  /** Inner bore or outer cylinder. */
  kind?: 'internal' | 'external'
  /** Axis of the cylinder (Y for a circle extruded straight up). */
  axis?: ThreadAxis
  /** Axial length of the cylindrical surface, mm. */
  length?: number
}

export interface ThreadRequest {
  holes: ThreadBore[]
  style: 'simple' | 'counterbore' | 'countersink'
  headDiameter: number
  headDepth: number
  /** Pitch in millimetres; 0 or less means automatic from the diameter. */
  pitch: number
  /** Selected standard thread key (`std:M80:6`), `auto` or `custom`. */
  standard: string
  through?: boolean
  depth?: number
}
