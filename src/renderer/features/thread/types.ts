import type { HoleSide } from '../solid/features'

/** One bore found on a finished part, in millimetres from its centre. */
export interface ThreadBore {
  id: string
  x: number
  z: number
  radius: number
  /** Face the bore opens on. */
  side?: HoleSide
  /** True when the bore already carries an internal thread. */
  threaded?: boolean
  /** Pitch of the existing thread, when one is stored. */
  pitch?: number
}

export interface ThreadRequest {
  holes: ThreadBore[]
  style: 'simple' | 'counterbore' | 'countersink'
  headDiameter: number
  headDepth: number
  pitch: number
  through: boolean
  depth: number
}
