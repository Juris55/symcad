import { Euler, Matrix4 } from 'three'
import { fileError } from '../../i18n/fileErrors'

/**
 * URDF (Unified Robot Description Format) export for assemblies.
 *
 * Every visible body becomes one link under a shared `base_link` with a fixed
 * joint. The link frame sits at the body origin; the visual and collision
 * geometry is the body bounding box in metres, so the file opens in RViz and
 * Gazebo without extra STL files. An inertial block with box inertia is added
 * so physics engines accept the links.
 */
export interface UrdfPartGeometry {
  boundingBox: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } } | null
  computeBoundingBox(): void
}

export interface UrdfPart {
  name: string
  geometry: UrdfPartGeometry
  /** Position in millimetres. */
  position?: [number, number, number]
  /** Rotation in degrees, XYZ order. */
  rotation?: [number, number, number]
  scale?: [number, number, number]
  visible?: boolean
}

export interface UrdfExportOptions {
  /** Robot name written to `<robot name>`. */
  name?: string
  /** Name of the base link. Default `base_link`. */
  baseLink?: string
  /** Density for the inertial block, kg/m³. Default 1000. */
  density?: number
}

const MM_TO_M = 0.001

const num = (value: number): string => {
  if (!Number.isFinite(value)) return '0'
  const text = value.toFixed(6).replace(/0+$/, '').replace(/\.$/, '')
  return text === '-0' || text === '' ? '0' : text
}

const triple = (values: number[]): string => values.map(num).join(' ')

const escapeXml = (value: string): string => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')

const sanitizeName = (raw: string, fallback: string): string => {
  let name = raw.trim().replace(/[^A-Za-z0-9_]/g, '_').replace(/^_+|_+$/g, '')
  if (!name) name = fallback
  if (/^[0-9]/.test(name)) name = `part_${name}`
  return name.slice(0, 60)
}

/** URDF roll/pitch/yaw (radians) from three.js XYZ Euler degrees. */
function rollPitchYaw(rotation: [number, number, number]): [number, number, number] {
  const radians = rotation.map((degrees) => (degrees * Math.PI) / 180)
  const elements = new Matrix4()
    .makeRotationFromEuler(new Euler(radians[0], radians[1], radians[2], 'XYZ'))
    .elements
  const pitch = Math.asin(Math.max(-1, Math.min(1, -elements[2])))
  const roll = Math.atan2(elements[6], elements[10])
  const yaw = Math.atan2(elements[1], elements[0])
  return [roll, pitch, yaw]
}

export function exportUrdf(parts: UrdfPart[], options: UrdfExportOptions = {}): string {
  const robotName = (options.name ?? 'SymCad assembly').trim() || 'SymCad assembly'
  const density = options.density ?? 1000
  const used = new Set<string>()
  const baseLink = sanitizeName(options.baseLink ?? 'base_link', 'base_link')
  used.add(baseLink)

  const linkName = (raw: string): string => {
    const base = sanitizeName(raw, 'body')
    let name = base
    let suffix = 2
    while (used.has(name)) {
      name = `${base}_${suffix}`
      suffix += 1
    }
    used.add(name)
    return name
  }

  const linkBlocks: string[] = []
  const jointBlocks: string[] = []
  const jointNames = new Set<string>()
  let linkCount = 0

  for (const part of parts) {
    if (part.visible === false) continue
    if (!part.geometry.boundingBox) part.geometry.computeBoundingBox()
    const box = part.geometry.boundingBox
    if (!box) continue
    const scale = part.scale ?? [1, 1, 1]
    const min = [box.min.x * scale[0], box.min.y * scale[1], box.min.z * scale[2]]
    const max = [box.max.x * scale[0], box.max.y * scale[1], box.max.z * scale[2]]
    if (![...min, ...max].every((value) => Number.isFinite(value))) continue

    const size = [0, 1, 2].map((axis) => Math.abs(max[axis] - min[axis]) * MM_TO_M)
    if (size.every((value) => value < 1e-6)) continue
    const safeSize = size.map((value) => Math.max(value, 1e-4))
    const center = [0, 1, 2].map((axis) => ((min[axis] + max[axis]) / 2) * MM_TO_M)

    const link = linkName(part.name || 'body')
    linkCount += 1
    const jointName = (() => {
      const base = `${link}_joint`
      let name = base
      let suffix = 2
      while (jointNames.has(name)) {
        name = `${base}_${suffix}`
        suffix += 1
      }
      jointNames.add(name)
      return name
    })()

    const mass = Math.max(safeSize[0] * safeSize[1] * safeSize[2] * density, 0.001)
    const ix = Math.max((mass / 12) * (safeSize[1] ** 2 + safeSize[2] ** 2), 1e-9)
    const iy = Math.max((mass / 12) * (safeSize[0] ** 2 + safeSize[2] ** 2), 1e-9)
    const iz = Math.max((mass / 12) * (safeSize[0] ** 2 + safeSize[1] ** 2), 1e-9)
    const sizeText = triple(safeSize)
    const centerText = triple(center)

    linkBlocks.push(
      `  <link name="${escapeXml(link)}">`,
      '    <inertial>',
      `      <origin xyz="${centerText}" rpy="0 0 0"/>`,
      `      <mass value="${num(mass)}"/>`,
      `      <inertia ixx="${num(ix)}" ixy="0" ixz="0" iyy="${num(iy)}" iyz="0" izz="${num(iz)}"/>`,
      '    </inertial>',
      '    <visual>',
      `      <origin xyz="${centerText}" rpy="0 0 0"/>`,
      `      <geometry><box size="${sizeText}"/></geometry>`,
      '    </visual>',
      '    <collision>',
      `      <origin xyz="${centerText}" rpy="0 0 0"/>`,
      `      <geometry><box size="${sizeText}"/></geometry>`,
      '    </collision>',
      '  </link>',
    )

    const position = (part.position ?? [0, 0, 0]).map((value) => value * MM_TO_M)
    const rotation = rollPitchYaw(part.rotation ?? [0, 0, 0])
    jointBlocks.push(
      `  <joint name="${escapeXml(jointName)}" type="fixed">`,
      `    <parent link="${escapeXml(baseLink)}"/>`,
      `    <child link="${escapeXml(link)}"/>`,
      `    <origin xyz="${triple(position)}" rpy="${triple(rotation)}"/>`,
      '  </joint>',
    )
  }

  if (!linkBlocks.length) throw fileError('file_err_no_solid_to_export')

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<!-- Generated by SymCad URDF export: ${escapeXml(robotName)} (${linkCount} links, fixed joints, units in metres) -->`,
    `<robot name="${escapeXml(robotName)}">`,
    `  <link name="${escapeXml(baseLink)}"/>`,
    ...linkBlocks,
    ...jointBlocks,
    '</robot>',
    '',
  ].join('\n')
}
