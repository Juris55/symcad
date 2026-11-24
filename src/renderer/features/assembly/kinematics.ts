/**
 * Assembly kinematics: mates, motion limits and gear ratios.
 *
 * A joint drives one body from another. The solver returns a pose per body for
 * a given time, clamping every joint to its travel limits, so the viewport can
 * play the motion (gear train, slider, hinge) without a physics engine.
 */
export type JointKind = 'revolute' | 'prismatic' | 'gear' | 'rack'
export type Axis = 'x' | 'y' | 'z'

export interface Joint {
  id: string
  kind: JointKind
  /** Body that provides the motion. */
  driverId: string
  /** Body that follows it (a gear pair has both). */
  drivenId: string
  axis: Axis
  /** Degrees per second (revolute/gear) or mm per second (prismatic/rack). */
  speed: number
  /** Driven angle per driver angle (gear: teethDriver / teethDriven). */
  ratio: number
  /** Travel limit in degrees or millimetres. */
  min: number
  max: number
  /** Starting angle/position of the driver. */
  phase: number
}

export interface BodyBase {
  rotation: [number, number, number]
  position: [number, number, number]
}

export interface BodyPose {
  id: string
  rotation: [number, number, number]
  position: [number, number, number]
  /** Joint value in degrees (rotation) or millimetres (translation). */
  value: number
  /** True when the joint sits at its limit. */
  limited: boolean
}

export const DEFAULT_JOINT: Omit<Joint, 'id'> = {
  kind: 'revolute', driverId: '', drivenId: '', axis: 'y', speed: 45, ratio: 1, min: -180, max: 180, phase: 0,
}

export function gearRatio(driverTeeth: number, drivenTeeth: number): number {
  if (!(driverTeeth > 0) || !(drivenTeeth > 0)) return 1
  return Math.round((driverTeeth / drivenTeeth) * 10000) / 10000
}

/** Slider-crank piston travel for a crank angle (radians), mm. */
export function sliderCrankPosition(crankRadius: number, rodLength: number, angleRad: number): number {
  const safeRod = Math.max(rodLength, crankRadius + 0.001)
  return crankRadius * Math.cos(angleRad) + Math.sqrt(safeRod * safeRod - crankRadius * crankRadius * Math.sin(angleRad) ** 2)
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

/** Solve every joint at one moment. Joints apply in list order. */
export function solvePoses(
  joints: Joint[],
  base: Record<string, BodyBase>,
  timeSeconds: number,
): Map<string, BodyPose> {
  const poses = new Map<string, BodyPose>()
  const ensure = (id: string): BodyPose => {
    const existing = poses.get(id)
    if (existing) return existing
    const start = base[id] ?? { rotation: [0, 0, 0] as [number, number, number], position: [0, 0, 0] as [number, number, number] }
    const pose: BodyPose = {
      id,
      rotation: [...start.rotation] as [number, number, number],
      position: [...start.position] as [number, number, number],
      value: 0,
      limited: false,
    }
    poses.set(id, pose)
    return pose
  }
  const axisIndex = (axis: Axis) => (axis === 'x' ? 0 : axis === 'z' ? 2 : 1)

  for (const joint of joints) {
    const driver = ensure(joint.driverId)
    const driverValue = joint.phase + joint.speed * timeSeconds
    const value = clamp(driverValue, joint.min, joint.max)
    const limited = value !== driverValue
    driver.limited = driver.limited || limited
    driver.value = value
    if (joint.kind === 'revolute' || joint.kind === 'gear') {
      driver.rotation[axisIndex(joint.axis)] = (base[joint.driverId]?.rotation[axisIndex(joint.axis)] ?? 0) + value
    } else if (joint.kind === 'prismatic') {
      driver.position[axisIndex(joint.axis)] = (base[joint.driverId]?.position[axisIndex(joint.axis)] ?? 0) + value / 25
    }
    if (!joint.drivenId) continue
    const driven = ensure(joint.drivenId)
    const ratio = Number.isFinite(joint.ratio) && joint.ratio !== 0 ? joint.ratio : 1
    const drivenValue = clamp(-value * ratio, joint.min, joint.max)
    driven.value = drivenValue
    if (joint.kind === 'gear' || joint.kind === 'revolute') {
      driven.rotation[axisIndex(joint.axis)] = (base[joint.drivenId]?.rotation[axisIndex(joint.axis)] ?? 0) + drivenValue
    } else if (joint.kind === 'rack') {
      // Rack travel follows the pinion angle through its pitch radius (mm).
      const pitchRadius = Math.max(1, joint.ratio > 0 ? joint.ratio : 10)
      driven.position[axisIndex(joint.axis)] = (base[joint.drivenId]?.position[axisIndex(joint.axis)] ?? 0)
        + ((value * Math.PI) / 180) * pitchRadius
    } else {
      driven.position[axisIndex(joint.axis)] = (base[joint.drivenId]?.position[axisIndex(joint.axis)] ?? 0) + drivenValue / 25
    }
  }
  return poses
}

/** A motion sample, used for the result table and the tests. */
export interface MotionFrame {
  time: number
  poses: BodyPose[]
}

export function simulate(
  joints: Joint[],
  base: Record<string, BodyBase>,
  durationSeconds: number,
  steps = 36,
): MotionFrame[] {
  const frames: MotionFrame[] = []
  const count = Math.max(2, Math.round(steps))
  for (let index = 0; index <= count; index += 1) {
    const time = (durationSeconds * index) / count
    frames.push({ time, poses: [...solvePoses(joints, base, time).values()] })
  }
  return frames
}

/** Travel range of a joint, in degrees or millimetres. */
export function jointTravel(joint: Joint): number {
  return Math.abs(joint.max - joint.min)
}
