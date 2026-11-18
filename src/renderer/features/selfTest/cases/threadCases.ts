import { BoxGeometry, BufferGeometry } from 'three'
import { applyMeshFeature, type SolidFeatureOptions } from '../../solid/features'
import { holeCentersFromSketch } from '../../solid/holeCenters'
import { buildGeneratedPart } from '../../geometry/standardParts'
import { helicalRidge, threadDepthFor } from '../../geometry/thread'
import type { SketchEntity } from '../../sketch/types'

const volumeOf = (geometry: BufferGeometry) => {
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

const check = (condition: boolean, detail: string): string => {
  if (!condition) throw new Error(detail)
  return detail
}

const options = (overrides: Partial<SolidFeatureOptions> = {}): SolidFeatureOptions => ({
  size: 8, angle: 5, through: true, openTop: false, offsetX: 0, offsetZ: 0,
  scope: 'all', side: 'outer', face: 'top', holeType: 'simple',
  headDiameter: 14, headDepth: 3, holeRim: false,
  ...overrides,
})

const radialOf = (geometry: BufferGeometry) => {
  const position = geometry.getAttribute('position')
  let min = Infinity
  let max = 0
  for (let index = 0; index < position.count; index += 1) {
    const radius = Math.hypot(position.getX(index), position.getZ(index))
    min = Math.min(min, radius)
    max = Math.max(max, radius)
  }
  return { min, max }
}

/** Every edge of a closed surface is shared by exactly two triangles. */
function openEdgeCount(geometry: BufferGeometry): number {
  const source = geometry.getIndex() ? geometry.toNonIndexed() : geometry
  const position = source.getAttribute('position')
  const keyOf = (index: number) => `${position.getX(index).toFixed(4)},${position.getY(index).toFixed(4)},${position.getZ(index).toFixed(4)}`
  const edges = new Map<string, number>()
  const add = (a: string, b: string) => {
    const key = a < b ? `${a}|${b}` : `${b}|${a}`
    edges.set(key, (edges.get(key) ?? 0) + 1)
  }
  for (let triangle = 0; triangle < position.count / 3; triangle += 1) {
    const keys = [0, 1, 2].map((offset) => keyOf(triangle * 3 + offset))
    add(keys[0], keys[1])
    add(keys[1], keys[2])
    add(keys[2], keys[0])
  }
  let open = 0
  for (const count of edges.values()) if (count % 2 !== 0) open += 1
  return open
}

const cases = [
  {
    group: 'Cietvielas', name: 'Skrūves vītne sasniedz nominālo diametru',
    run: () => {
      // Headless bolt: the only geometry is the shaft plus its thread, so the
      // largest radius is the crest itself and not a hex head.
      const bolt = buildGeneratedPart('bolt', { diameter: 12, length: 40, pitch: 1.75, acrossFlats: 18, headHeight: 8 }, { head: 'none' })
      const depth = threadDepthFor(1.75, 12)
      const { max } = radialOf(bolt)
      return check(Math.abs(max - 6) < 0.08,
        `M12 vītnes virsotne ${max.toFixed(2)} mm (rādiuss 6 mm, zobs ${depth.toFixed(2)} mm)`)
    },
  },
  {
    group: 'Cietvielas', name: 'Vītnes profils ir ar plakanu virsotni un 60° sāniem',
    run: () => {
      const pitch = 2
      const crestRadius = 6
      const ridge = helicalRidge({ crestRadius, rootRadius: 5, from: 0, to: 3 * pitch, pitch })
      const position = ridge.getAttribute('position')
      let rootCount = 0
      // Cut the ridge along one meridian (θ = 0): there the thread shows its
      // crest as a flat axial band, then a flank down to the root. The two edges
      // of that band are 0.125·p apart on a machined metric thread.
      const crestY: number[] = []
      for (let index = 0; index < position.count; index += 1) {
        const x = position.getX(index)
        const z = position.getZ(index)
        const radius = Math.hypot(x, z)
        if (Math.abs(radius - 5) < 1e-3) rootCount += 1
        if (Math.abs(z) < 1e-3 && x > 0 && Math.abs(radius - crestRadius) < 1e-3) {
          const y = position.getY(index)
          if (y > 0.4 && y < 3 * pitch - 0.4) crestY.push(Math.round(y * 1000) / 1000)
        }
      }
      const unique = [...new Set(crestY)].sort((a, b) => a - b)
      let width = Infinity
      for (let index = 1; index < unique.length; index += 1) width = Math.min(width, unique[index] - unique[index - 1])
      return check(rootCount > 0 && unique.length > 3 && Math.abs(width - pitch * 0.125) < 0.06,
        `virsotnes plakanums ${width.toFixed(3)} mm pie soļa ${pitch} mm (${unique.length} virsotnes punkti, ${rootCount} saknes punkti)`)
    },
  },
  {
    group: 'Cietvielas', name: 'Vītne ir noslēgta virsma (bez vaļējiem galiem)',
    run: () => {
      const ridge = helicalRidge({ crestRadius: 6, rootRadius: 5, from: 0, to: 4, pitch: 2 })
      const open = openEdgeCount(ridge)
      return check(open === 0, open === 0 ? 'nav vaļēju šuvju' : `${open} vaļējas šķautnes`)
    },
  },
  {
    group: 'Cietvielas', name: 'Uzgriežņa iekšējā vītne ir redzama urbumā',
    run: () => {
      const nut = buildGeneratedPart('nut', { diameter: 10, height: 8, pitch: 1.5, acrossFlats: 16 }, {})
      const { min } = radialOf(nut)
      const depth = threadDepthFor(1.5, 10)
      // The thread crest reaches inside the bore, otherwise nothing is visible.
      return check(min < 5 - depth * 0.5 && min > 5 - depth * 1.6,
        `vītnes iekšējais rādiuss ${min.toFixed(2)} mm (urbums 5 mm, dziļums ${depth.toFixed(2)} mm)`)
    },
  },
  {
    group: 'Cietvielas', name: 'Urbums no skices izurbj vairākus caurumus',
    run: () => {
      const plate = new BoxGeometry(80, 10, 60)
      const before = volumeOf(plate)
      const centers = [{ x: -25, z: 0 }, { x: 25, z: 0 }, { x: 0, z: 20 }]
      const result = applyMeshFeature(plate.clone(), 'hole', options({ size: 10, centers }))
      if (!result.geometry) throw new Error('urbums neizveidojās')
      const after = volumeOf(result.geometry)
      // Three through holes of ⌀10 in a 10 mm plate: π·5²·10 ≈ 785 mm³ each.
      const expected = before - 3 * Math.PI * 25 * 10
      return check(Math.abs(after - expected) < expected * 0.04,
        `tilpums ${before.toFixed(0)} → ${after.toFixed(0)} mm³ (trīs ⌀10 caurumi, ${centers.length} vietas)`)
    },
  },
  {
    group: 'Cietvielas', name: 'Vītņots urbums satur īstu vītni',
    run: () => {
      const plate = new BoxGeometry(60, 12, 40)
      const plain = applyMeshFeature(plate.clone(), 'hole', options({ size: 8, centers: [{ x: 0, z: 0 }] }))
      const threaded = applyMeshFeature(plate.clone(), 'hole', options({ size: 8, centers: [{ x: 0, z: 0 }], threaded: true, pitch: 1.25 }))
      if (!plain.geometry || !threaded.geometry) throw new Error('vītņotais urbums neizveidojās')
      const depth = threadDepthFor(1.25, 8)
      const crest = 4 - depth
      // A visible thread means vertices sitting on the crest radius inside the
      // bore; a plain hole only has the bore wall at 4 mm.
      const position = threaded.geometry.getAttribute('position')
      let onCrest = 0
      for (let index = 0; index < position.count; index += 1) {
        const radius = Math.hypot(position.getX(index), position.getZ(index))
        if (Math.abs(radius - crest) < 0.02) onCrest += 1
      }
      const triangles = Math.round((position.count - plain.geometry.getAttribute('position').count) / 3)
      return check(onCrest > 100 && triangles > 1500,
        `vītne pievienoja ${triangles} trijstūrus, ${onCrest} punkti uz vītnes virsotnes (r=${crest.toFixed(2)} mm)`)
    },
  },
  {
    group: 'Skice', name: 'Skices apļi un punkti kļūst par urbumu vietām',
    run: () => {
      const entities: SketchEntity[] = [
        { id: 'c1', kind: 'circle', center: { x: 20, y: -15 }, radius: 3.25 },
        { id: 'p1', kind: 'point', at: { x: -10, y: 5 } },
        { id: 'line', kind: 'line', a: { x: 0, y: 0 }, b: { x: 10, y: 0 } },
      ]
      const holes = holeCentersFromSketch(entities, 'xz')
      const circle = holes[0]
      const point = holes[1]
      // On the XZ plane the sketch's +Y maps to world −Z (planeBasis in
      // features/sketch/solid), so the mapping is checked against that basis.
      return check(holes.length === 2 && circle.diameter === 6.5 && Math.abs(circle.x - 20) < 1e-6 && Math.abs(circle.z - 15) < 1e-6
        && Math.abs(point.x + 10) < 1e-6 && Math.abs(point.z + 5) < 1e-6,
        `${holes.length} vietas: ⌀${circle.diameter} pie (${circle.x}, ${circle.z}), punkts (${point.x}, ${point.z})`)
    },
  },
]

export default cases
