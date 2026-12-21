import type { BufferGeometry } from 'three'
import { solvePoses, type Axis, type Joint, type MotionFrame } from '../assembly/kinematics'
import {
  MM_PER_SCENE, createProbe, evaluatePair, obbGapMm, prepareShape,
  type BodyShape,
} from './collision'

/**
 * Assembly motion study with a mesh interference check.
 *
 * Bodies are checked on their triangle meshes (BVH narrow phase, OBB broad
 * phase). The solver runs the joint model at a fixed time step and reports
 * interference depth, minimum clearance, joint travel, speed and acceleration.
 * Jointed pairs are treated as intentional contacts unless
 * `includeJointedPairs` is set.
 */
export interface MotionBody {
  id: string
  name: string
  geometry: BufferGeometry
  position: [number, number, number]
  rotation: [number, number, number]
  scale?: [number, number, number]
}

export interface MotionOptions {
  duration: number
  steps?: number
  /** Penetration below this value (mm) is contact, not interference. */
  tolerance?: number
  /** Extra body pairs to skip, as `[a, b]` tuples. */
  ignorePairs?: Array<[string, string]>
  /** Also check pairs connected by a joint instead of treating them as contact. */
  includeJointedPairs?: boolean
}

export interface JointMetric {
  jointId: string
  kind: Joint['kind']
  driverId: string
  drivenId: string
  axis: Axis
  minValue: number
  maxValue: number
  stroke: number
  maxSpeed: number
  maxAcceleration: number
  limitHits: number
}

export interface MotionBodyMetric {
  id: string
  name: string
  maxTravel: number
  maxRotation: number
}

export interface MotionCollision {
  aId: string
  aName: string
  bId: string
  bName: string
  frames: number
  firstTime: number
  maxPenetration: number
}

export interface MotionResult {
  frames: MotionFrame[]
  joints: JointMetric[]
  bodies: MotionBodyMetric[]
  collisions: MotionCollision[]
  minClearance: number
  tolerance: number
  cycleTime: number
  maxSpeed: number
  maxAcceleration: number
  includeJointedPairs: boolean
  times: number[]
  series: Record<string, number[]>
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)
const pairKey = (first: string, second: string) => [first, second].sort().join('|')

/** Run a motion study over the joint model and collect kinematics and interference data. */
export function analyzeMotion(joints: Joint[], bodies: MotionBody[], options: MotionOptions): MotionResult {
  const duration = Math.max(0.1, Number.isFinite(options.duration) ? options.duration : 2)
  const steps = Math.min(240, Math.max(2, Math.round(options.steps ?? 60)))
  const tolerance = Math.max(0, options.tolerance ?? 0.05)
  const includeJointedPairs = Boolean(options.includeJointedPairs)
  const base: Record<string, { rotation: [number, number, number]; position: [number, number, number] }> = {}
  for (const body of bodies) {
    base[body.id] = {
      rotation: [body.rotation[0], body.rotation[1], body.rotation[2]],
      position: [body.position[0], body.position[1], body.position[2]],
    }
  }

  const shapes = new Map<string, BodyShape | null>()
  for (const body of bodies) shapes.set(body.id, prepareShape(body.geometry, body.scale))

  const jointed = new Set<string>()
  for (const joint of joints) {
    if (joint.driverId && joint.drivenId) jointed.add(pairKey(joint.driverId, joint.drivenId))
  }
  const skipped = new Set<string>()
  for (const pair of options.ignorePairs ?? []) skipped.add(pairKey(pair[0], pair[1]))
  if (!includeJointedPairs) for (const key of jointed) skipped.add(key)

  const frames: MotionFrame[] = []
  const times: number[] = []
  const jointSeries: Record<string, number[]> = {}
  for (const joint of joints) jointSeries[joint.id] = []
  const jointSpeeds: Record<string, number[]> = {}
  for (const joint of joints) jointSpeeds[joint.id] = []
  const jointHitCounts: Record<string, number> = {}
  const jointBounds: Record<string, { min: number; max: number }> = {}
  const collisions = new Map<string, MotionCollision>()
  let minClearance = Infinity
  let maxSpeed = 0

  const jointAcceleration: Record<string, number> = {}
  let previousValues: Record<string, number> | null = null
  let previousSpeeds: Record<string, number> | null = null
  let dt = 0

  for (let index = 0; index <= steps; index += 1) {
    const time = (duration * index) / steps
    const poseMap = solvePoses(joints, base, time)
    const poses = bodies.length
      ? bodies.map((body) => poseMap.get(body.id) ?? {
        id: body.id,
        rotation: [...(base[body.id]?.rotation ?? [0, 0, 0])] as [number, number, number],
        position: [...(base[body.id]?.position ?? [0, 0, 0])] as [number, number, number],
        value: 0,
        limited: false,
      })
      : [...poseMap.values()]
    frames.push({ time, poses })
    times.push(time)

    // Joint metrics: values at each sample, clamped exactly like the solver.
    const values: Record<string, number> = {}
    for (const joint of joints) {
      const raw = joint.phase + joint.speed * time
      const value = clamp(raw, joint.min, joint.max)
      values[joint.id] = value
      jointSeries[joint.id].push(value)
      const bounds = jointBounds[joint.id] ?? { min: value, max: value }
      bounds.min = Math.min(bounds.min, value)
      bounds.max = Math.max(bounds.max, value)
      jointBounds[joint.id] = bounds
      if (value !== raw) jointHitCounts[joint.id] = (jointHitCounts[joint.id] ?? 0) + 1
    }
    if (previousValues) {
      dt = time - (times[index - 1] ?? 0)
      const speeds: Record<string, number> = {}
      for (const joint of joints) {
        const speed = dt > 0 ? Math.abs(values[joint.id] - previousValues[joint.id]) / dt : 0
        speeds[joint.id] = speed
        jointSpeeds[joint.id].push(speed)
        maxSpeed = Math.max(maxSpeed, speed)
        if (previousSpeeds) {
          const acceleration = dt > 0 ? Math.abs(speed - previousSpeeds[joint.id]) / dt : 0
          jointAcceleration[joint.id] = Math.max(jointAcceleration[joint.id] ?? 0, acceleration)
        }
      }
      previousSpeeds = speeds
    }
    previousValues = values

    // Interference check on body pairs that are not skipped.
    const poseById = new Map(poses.map((pose) => [pose.id, pose]))
    const probes = bodies.map((body) => {
      const shape = shapes.get(body.id)
      const pose = poseById.get(body.id)
      return { body, probe: shape && pose ? createProbe(shape, pose) : null }
    })
    for (let first = 0; first < probes.length; first += 1) {
      for (let second = first + 1; second < probes.length; second += 1) {
        const a = probes[first]
        const b = probes[second]
        if (!a.probe || !b.probe) continue
        const key = pairKey(a.body.id, b.body.id)
        if (skipped.has(key)) continue
        const gapMm = obbGapMm(a.probe, b.probe)
        if (gapMm > 0) {
          if (gapMm < minClearance) {
            const contact = evaluatePair(a.probe, b.probe, tolerance, gapMm, minClearance)
            minClearance = Math.min(minClearance, contact.clearanceMm)
          }
          continue
        }
        if (gapMm > -tolerance) {
          minClearance = Math.min(minClearance, 0)
          continue
        }
        const contact = evaluatePair(a.probe, b.probe, tolerance, gapMm, minClearance)
        if (!contact.colliding) {
          minClearance = Math.min(minClearance, contact.clearanceMm)
          continue
        }
        minClearance = 0
        const entry = collisions.get(key)
        if (!entry) {
          collisions.set(key, {
            aId: a.body.id, aName: a.body.name, bId: b.body.id, bName: b.body.name,
            frames: 1, firstTime: time, maxPenetration: contact.penetrationMm,
          })
        } else {
          entry.frames += 1
          entry.maxPenetration = Math.max(entry.maxPenetration, contact.penetrationMm)
        }
      }
    }
  }

  const jointMetrics: JointMetric[] = joints.map((joint) => {
    const bounds = jointBounds[joint.id] ?? { min: 0, max: 0 }
    const speeds = jointSpeeds[joint.id]
    return {
      jointId: joint.id,
      kind: joint.kind,
      driverId: joint.driverId,
      drivenId: joint.drivenId,
      axis: joint.axis,
      minValue: bounds.min,
      maxValue: bounds.max,
      stroke: Math.abs(bounds.max - bounds.min),
      maxSpeed: speeds.length ? Math.max(...speeds) : 0,
      maxAcceleration: Math.max(0, jointAcceleration[joint.id] ?? 0),
      limitHits: jointHitCounts[joint.id] ?? 0,
    }
  })

  const bodyMetrics: MotionBodyMetric[] = bodies.map((body) => {
    const start = base[body.id] ?? { position: [0, 0, 0], rotation: [0, 0, 0] }
    let maxTravel = 0
    let maxRotation = 0
    for (const frame of frames) {
      const pose = frame.poses.find((entry) => entry.id === body.id)
      if (!pose) continue
      const travel = Math.hypot(
        pose.position[0] - start.position[0],
        pose.position[1] - start.position[1],
        pose.position[2] - start.position[2],
      )
      maxTravel = Math.max(maxTravel, travel * MM_PER_SCENE)
      const rotation = Math.max(
        Math.abs(pose.rotation[0] - start.rotation[0]),
        Math.abs(pose.rotation[1] - start.rotation[1]),
        Math.abs(pose.rotation[2] - start.rotation[2]),
      )
      maxRotation = Math.max(maxRotation, rotation)
    }
    return { id: body.id, name: body.name, maxTravel, maxRotation }
  })

  const maxAcceleration = jointMetrics.reduce((best, entry) => Math.max(best, entry.maxAcceleration), 0)
  return {
    frames,
    joints: jointMetrics,
    bodies: bodyMetrics,
    collisions: [...collisions.values()],
    minClearance: Number.isFinite(minClearance) ? minClearance : 0,
    tolerance,
    cycleTime: duration,
    maxSpeed,
    maxAcceleration,
    includeJointedPairs,
    times,
    series: jointSeries,
  }
}
