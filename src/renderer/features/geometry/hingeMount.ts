import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { hingeScrewCentres, HINGE_DEFAULTS, type HingeParams } from './hingeParts'

/**
 * Put a library hinge on the edge of a body.
 *
 * A hinge printed as one part has to straddle the joint: the pin sits on the
 * edge, one leaf lies on the top face (screwed to the body) and the other hangs
 * over the side (screwed to the lid). Doing that by hand means converting
 * millimetres to scene units, guessing the knuckle offset and then copying the
 * screw spacing into a hole feature — this module does all of it, and reports
 * the screw centres so the body can be marked at the same time.
 */
export type MountSide = 'back' | 'front' | 'left' | 'right'

/** A body as the scene knows it: local millimetre geometry plus its transform. */
export interface MountBody {
  position: [number, number, number]
  rotation: [number, number, number]
  scale: [number, number, number]
  /** Geometry bounds in the body's own millimetres. */
  min: [number, number, number]
  max: [number, number, number]
}

export interface HingeMount {
  /** Where the hinge mesh goes, in scene units. */
  position: [number, number, number]
  /** Hinge mesh rotation in degrees. */
  rotation: [number, number, number]
  /** Screw centres on the body's top face, in the body's own millimetres. */
  holes: Array<{ x: number; z: number }>
  /** Blind depth for the marks, in the body's own millimetres. */
  depth: number
}

/** Rotation about Y that turns the hinge's inner leaf towards the body. */
const SIDE_YAW: Record<MountSide, number> = { back: 0, front: 180, left: 90, right: -90 }

const toEuler = (matrix: Matrix4): [number, number, number] => {
  const euler = new Euler().setFromRotationMatrix(new Matrix4().extractRotation(matrix))
  return [euler.x * (180 / Math.PI), euler.y * (180 / Math.PI), euler.z * (180 / Math.PI)]
}

export function hingeEdgeMount(params: Partial<HingeParams>, side: MountSide, body: MountBody): HingeMount {
  const p = { ...HINGE_DEFAULTS, ...params }
  const bodyMatrix = new Matrix4().compose(
    new Vector3(...body.position),
    new Quaternion().setFromEuler(new Euler(
      (body.rotation[0] * Math.PI) / 180,
      (body.rotation[1] * Math.PI) / 180,
      (body.rotation[2] * Math.PI) / 180,
    )),
    new Vector3(...body.scale),
  )
  const toWorld = (local: Vector3) => local.clone().applyMatrix4(bodyMatrix)

  // The hinge's own origin sits on the pin axis, at the middle of the knuckles.
  const centreX = (body.min[0] + body.max[0]) / 2
  const centreZ = (body.min[2] + body.max[2]) / 2
  const top = body.max[1]
  const originLocal = side === 'back' ? new Vector3(centreX, top, body.min[2])
    : side === 'front' ? new Vector3(centreX, top, body.max[2])
      : side === 'left' ? new Vector3(body.min[0], top, centreZ)
        : new Vector3(body.max[0], top, centreZ)
  const yaw = SIDE_YAW[side]
  const hingeRotation = new Matrix4().makeRotationY((yaw * Math.PI) / 180)

  // Only the leaf that lies on the body gets screw marks; the other one hangs
  // in the air over the outside of the joint, which is the far side of the pin.
  const holes = hingeScrewCentres(p)
    .filter((hole) => hole.z > 0)
    .map((hole) => {
      const local = new Vector3(hole.x, 0, hole.z).applyMatrix4(hingeRotation).add(originLocal)
      return { x: local.x - centreX, z: local.z - centreZ }
    })

  return {
    position: toWorld(originLocal).toArray() as [number, number, number],
    rotation: toEuler(new Matrix4().multiplyMatrices(bodyMatrix, hingeRotation)),
    holes,
    depth: Math.max(2, p.thickness * 1.5),
  }
}
