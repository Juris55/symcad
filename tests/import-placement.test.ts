import { describe, expect, it } from 'vitest'
import { Box3, BoxGeometry, Group, Mesh, Vector3 } from 'three'
import { STLLoader } from 'three-stdlib'
import { BED_LEVEL } from '../src/renderer/features/mesh/ground'
import { createImportedMesh, exportStlBase64, fromBase64, MILLIMETRES_PER_UNIT, parseMeshFile } from '../src/renderer/features/mesh/meshIo'

/**
 * ASCII STL of a 40 x 20 x 60 box, written the way a slicer writes it: Z is up,
 * millimetres, and the body starts at `bottomZ` on the build plate.
 */
function boxStl(bottomZ: number): Uint8Array {
  const x0 = 120, x1 = 160, z0 = bottomZ, z1 = bottomZ + 20, y0 = -80, y1 = -20
  const v = [
    [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
    [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
  ]
  const faces = [
    [0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7],
    [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5],
    [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7],
  ]
  const body = faces.map(([a, b, c]) => {
    const point = (index: number) => `vertex ${v[index].join(' ')}`
    return `facet normal 0 0 0\n outer loop\n  ${point(a)}\n  ${point(b)}\n  ${point(c)}\n endloop\nendfacet`
  }).join('\n')
  return new TextEncoder().encode(`solid bedtest\n${body}\nendsolid bedtest\n`)
}

/** World-space bottom and X/Z centre of a placed mesh. */
function footprint(mesh: ReturnType<typeof createImportedMesh>) {
  const box = mesh.geometry.boundingBox!
  const scale = mesh.scale
  return {
    bottom: box.min.y * scale[1] + mesh.position[1],
    centreX: ((box.min.x + box.max.x) / 2) * scale[0] + mesh.position[0],
    centreZ: ((box.min.z + box.max.z) / 2) * scale[2] + mesh.position[2],
  }
}

/** An imported STL must stand on the printer bed, whatever its own Z position is. */
describe('STL import placement', () => {
  it('puts the bottom of the body on the bed and centres it on X/Z', () => {
    const geometry = parseMeshFile('bed-flat.stl', boxStl(0))
    expect(geometry.getAttribute('position')?.count).toBe(36)
    const mesh = createImportedMesh('bed-flat.stl', geometry, { centerOnBed: true })
    const place = footprint(mesh)
    expect(place.bottom).toBeCloseTo(BED_LEVEL, 5)
    expect(place.centreX).toBeCloseTo(0, 5)
    expect(place.centreZ).toBeCloseTo(0, 5)
  })

  it('drops a body saved high above the plate onto the bed too', () => {
    const geometry = parseMeshFile('bed-lifted.stl', boxStl(100))
    const mesh = createImportedMesh('bed-lifted.stl', geometry, { centerOnBed: true })
    expect(footprint(mesh).bottom).toBeCloseTo(BED_LEVEL, 5)
  })

  it('keeps an assembly placement when asked to', () => {
    const geometry = parseMeshFile('group.stl', boxStl(0))
    const mesh = createImportedMesh('group.stl', geometry, { keepPlacement: true })
    expect(mesh.position[1]).toBeCloseTo(BED_LEVEL, 5)
  })

  it('stands a Z-up slicer file upright instead of on its side', () => {
    const geometry = parseMeshFile('upright.stl', boxStl(0))
    const box = geometry.boundingBox!
    expect(box.max.y - box.min.y).toBeCloseTo(20, 5)
    expect(box.max.z - box.min.z).toBeCloseTo(60, 5)
  })
})

/**
 * A generated part is millimetre geometry in a group scaled by 1/25. Export
 * must give the slicer the real millimetres, Z up, and the lowest point at 0.
 */
describe('STL export for a slicer', () => {
  const generatedPart = () => {
    const group = new Group()
    group.add(new Mesh(new BoxGeometry(80, 20, 40)))
    group.scale.setScalar(1 / MILLIMETRES_PER_UNIT)
    group.updateMatrixWorld(true)
    return group
  }

  const exportedBox = () => {
    const bytes = fromBase64(exportStlBase64([generatedPart()]))
    const geometry = new STLLoader().parse(bytes.slice().buffer as ArrayBuffer)
    geometry.computeBoundingBox()
    return new Box3().setFromObject(new Mesh(geometry))
  }

  it('writes 80 x 40 x 20 mm, with the footprint on the plate', () => {
    const box = exportedBox()
    const size = box.getSize(new Vector3())
    expect(size.x).toBeCloseTo(80, 3)
    expect(size.y).toBeCloseTo(40, 3)
    expect(size.z).toBeCloseTo(20, 3)
    expect(box.min.z).toBeCloseTo(0, 3)
  })

  it('puts the chosen face on the plate (base, front, side)', () => {
    const sizeOf = (plane: 'xz' | 'xy' | 'yz') => {
      const bytes = fromBase64(exportStlBase64([generatedPart()], plane))
      const geometry = new STLLoader().parse(bytes.slice().buffer as ArrayBuffer)
      geometry.computeBoundingBox()
      const box = geometry.boundingBox!
      const size = box.getSize(new Vector3())
      return { x: size.x, y: size.y, z: size.z, minZ: box.min.z }
    }
    const base = sizeOf('xz')
    expect([base.x, base.y, base.z]).toEqual([expect.closeTo(80, 3), expect.closeTo(40, 3), expect.closeTo(20, 3)])
    expect(base.minZ).toBeCloseTo(0, 3)
    const front = sizeOf('xy')
    expect([front.x, front.y, front.z]).toEqual([expect.closeTo(80, 3), expect.closeTo(20, 3), expect.closeTo(40, 3)])
    expect(front.minZ).toBeCloseTo(0, 3)
    const side = sizeOf('yz')
    expect([side.x, side.y, side.z]).toEqual([expect.closeTo(40, 3), expect.closeTo(20, 3), expect.closeTo(80, 3)])
    expect(side.minZ).toBeCloseTo(0, 3)
  })

  it('keeps every part of a multi-part scene at its own size and spacing', () => {
    const first = generatedPart()
    const second = generatedPart()
    second.scale.setScalar(2 / MILLIMETRES_PER_UNIT)
    second.position.set(240 / MILLIMETRES_PER_UNIT, 0, 0)
    const bytes = fromBase64(exportStlBase64([first, second]))
    const geometry = new STLLoader().parse(bytes.slice().buffer as ArrayBuffer)
    const position = geometry.getAttribute('position')
    // Two boxes sit 240 mm apart on X; split triangles by their centre.
    const bounds = [
      { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] },
      { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] },
    ]
    let minX = Infinity
    let maxX = -Infinity
    for (let i = 0; i < position.count; i += 1) {
      minX = Math.min(minX, position.getX(i))
      maxX = Math.max(maxX, position.getX(i))
    }
    const middle = (minX + maxX) / 2
    for (let i = 0; i < position.count; i += 3) {
      const cx = (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3
      const box = bounds[cx < middle ? 0 : 1]
      for (let v = 0; v < 3; v += 1) {
        const x = position.getX(i + v)
        const y = position.getY(i + v)
        const z = position.getZ(i + v)
        box.min[0] = Math.min(box.min[0], x); box.max[0] = Math.max(box.max[0], x)
        box.min[1] = Math.min(box.min[1], y); box.max[1] = Math.max(box.max[1], y)
        box.min[2] = Math.min(box.min[2], z); box.max[2] = Math.max(box.max[2], z)
      }
    }
    const sizes = bounds.map((box) => box.max.map((value, axis) => value - box.min[axis]))
    // Base: 80 x 40 x 20 mm; doubled: 160 x 80 x 40 mm.
    expect(sizes[0][0]).toBeCloseTo(80, 3)
    expect(sizes[0][1]).toBeCloseTo(40, 3)
    expect(sizes[0][2]).toBeCloseTo(20, 3)
    expect(sizes[1][0]).toBeCloseTo(160, 3)
    expect(sizes[1][1]).toBeCloseTo(80, 3)
    expect(sizes[1][2]).toBeCloseTo(40, 3)
    const centreGap = (bounds[1].min[0] + bounds[1].max[0]) / 2 - (bounds[0].min[0] + bounds[0].max[0]) / 2
    expect(centreGap).toBeCloseTo(240, 3)
  })

  it('round-trips the part to the same size after import', () => {
    const bytes = fromBase64(exportStlBase64([generatedPart()]))
    const mesh = createImportedMesh('roundtrip.stl', parseMeshFile('roundtrip.stl', bytes), { centerOnBed: true })
    const box = mesh.geometry.boundingBox!
    expect(box.max.x - box.min.x).toBeCloseTo(80, 3)
    expect(box.max.y - box.min.y).toBeCloseTo(20, 3)
    expect(box.max.z - box.min.z).toBeCloseTo(40, 3)
    expect(footprint(mesh).bottom).toBeCloseTo(BED_LEVEL, 5)
  })
})
