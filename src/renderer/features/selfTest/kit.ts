import { Box3, BoxGeometry, BufferGeometry, Vector3 } from 'three'
import type { SolidFeatureOptions } from '../solid/features'

export interface SelfTestResult {
  group: string
  name: string
  ok: boolean
  detail: string
  ms: number
}

export interface SelfTestCase {
  group: string
  name: string
  /** Throws with a human-readable reason when the check fails. */
  run: () => string
}

/** Fails a check the way an assertion would, with a readable detail. */
export function check(condition: boolean, detail: string, failure?: string): string {
  if (!condition) throw new Error(failure ?? detail)
  return detail
}

export const box = (width = 40, height = 30, depth = 20) => new BoxGeometry(width, height, depth)
export const vertexCount = (geometry: BufferGeometry) => geometry.getAttribute('position')?.count ?? 0
export const positions = (geometry: BufferGeometry) => Array.from(geometry.getAttribute('position').array as ArrayLike<number>)
export const sameGeometry = (a: BufferGeometry, b: BufferGeometry) => {
  const left = positions(a)
  const right = positions(b)
  return left.length === right.length && left.every((value, index) => Math.abs(value - right[index]) < 1e-4)
}
export const near = (value: number, expected: number, tolerance = 0.01) => Math.abs(value - expected) <= tolerance
export const changed = (a: BufferGeometry, b: BufferGeometry) => !sameGeometry(a, b)

/** Enclosed volume, so a feature that "did nothing" cannot pass as a result. */
export function volumeOf(geometry: BufferGeometry): number {
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const count = index ? index.count : position.count
  const slot = (entry: number) => (index ? index.getX(entry) : entry)
  let total = 0
  for (let triangle = 0; triangle < count / 3; triangle += 1) {
    const [a, b, c] = [slot(triangle * 3), slot(triangle * 3 + 1), slot(triangle * 3 + 2)]
    const ax = position.getX(a), ay = position.getY(a), az = position.getZ(a)
    const bx = position.getX(b), by = position.getY(b), bz = position.getZ(b)
    const cx = position.getX(c), cy = position.getY(c), cz = position.getZ(c)
    total += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6
  }
  return Math.abs(total)
}

/** Size of the solid in mm, used to prove a dimension change reached the mesh. */
export const sizeOf = (geometry: BufferGeometry) => {
  geometry.computeBoundingBox()
  const bounds = geometry.boundingBox ?? new Box3()
  const size = new Vector3()
  bounds.getSize(size)
  return { x: size.x, y: size.y, z: size.z }
}

export const featureOptions = (overrides: Partial<SolidFeatureOptions> = {}): SolidFeatureOptions => ({
  size: 4,
  angle: 5,
  through: true,
  openTop: true,
  offsetX: 0,
  offsetZ: 0,
  scope: 'all',
  side: 'outer',
  face: 'top',
  holeType: 'simple',
  headDiameter: 8,
  headDepth: 2,
  holeRim: false,
  ...overrides,
})

/** Merges the case lists of every module into one ordered plan. */
export const mergeCases = (...groups: SelfTestCase[][]): SelfTestCase[] => groups.flat()
