// Builds demo/Kanistras_vacins_no_skicem.symcad entirely from saved sketches
// and the same sketch-solid / boolean code the Design tab uses. Run:
//   node scripts/generate-cap-demo.mjs
import { writeFileSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createServer } from 'vite'

const root = resolve(import.meta.dirname, '..')
const MM = 25
const scene = (mm) => mm / MM

const server = await createServer({
  root,
  configFile: join(root, 'vite.harness.config.ts'),
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})
try {
  const solid = await server.ssrLoadModule('/src/renderer/features/sketch/solid.ts')
  const boolean = await server.ssrLoadModule('/src/renderer/features/mesh/boolean.ts')
  const capModule = await server.ssrLoadModule('/src/renderer/features/geometry/printedCap.ts')
  const { buildSketchSolid } = solid
  const { booleanMeshes } = boolean
  const { helicalRidgeFromProfile } = capModule

  const encodeArray = (array) => Buffer.from(
    new Uint8Array(array.buffer.slice(array.byteOffset, array.byteOffset + array.byteLength)),
  ).toString('base64')
  const geometryToSaved = (geometry) => {
    const position = geometry.getAttribute('position')
    const normal = geometry.getAttribute('normal')
    const index = geometry.getIndex()
    let indices = null
    if (index) {
      indices = new Uint32Array(index.count)
      for (let entry = 0; entry < index.count; entry += 1) indices[entry] = index.getX(entry)
    }
    return {
      position: encodeArray(Float32Array.from(position.array)),
      ...(normal ? { normal: encodeArray(Float32Array.from(normal.array)) } : {}),
      ...(indices ? { index: encodeArray(indices) } : {}),
    }
  }
  const scratchMesh = (geometry) => ({
    id: 'scratch', name: 'scratch', geometry, visible: true,
    position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
  })
  const union = (...geometries) => {
    const result = booleanMeshes(geometries.map(scratchMesh), 'union')
    if (!result) throw new Error('union failed')
    result.computeVertexNormals()
    return result
  }
  const cut = (target, ...cutters) => {
    const result = booleanMeshes([scratchMesh(target), ...cutters.map(scratchMesh)], 'cut')
    if (!result) throw new Error('cut failed')
    result.computeVertexNormals()
    return result
  }
  const bounds = (geometry) => {
    geometry.computeBoundingBox()
    const b = geometry.boundingBox
    return {
      min: [b.min.x, b.min.y, b.min.z].map((v) => +(v * MM).toFixed(2)),
      size: [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].map((v) => +(v * MM).toFixed(2)),
      tris: geometry.getAttribute('position').count / 3,
    }
  }

  // --- Dimensions (mm), matching the canister cap on the video --------------
  const capDiameter = 63
  const capRadius = capDiameter / 2
  const capHeight = 22
  const capWall = 4
  const boreRadius = capRadius - capWall
  const floorThickness = 3
  const threadPitch = 5
  const threadLength = 20
  const threadDepth = 1.5
  const threadWidth = 2
  const ribCount = 13
  const ribDiameter = 4
  const ribRadius = ribDiameter / 2
  const bossDiameter = 13
  const bossRadius = bossDiameter / 2
  const bossWall = 1.5
  const bossBoreRadius = bossRadius - bossWall
  const bossHeight = 6
  const bossTop = floorThickness + bossHeight
  const supportWall = 0.75
  const supportOuterRadius = bossRadius + supportWall
  const supportHeight = capHeight - bossTop
  const supportSlotCount = 8
  const supportSlotWidth = 2

  // --- Sketch helpers -------------------------------------------------------
  const pt = (x, y) => ({ x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 })
  // xz sketches with offset 10 sit on world y = 0 (offset 10 cancels the bed).
  const XZ_GROUND = 10
  let entitySeq = 0
  const nextId = (prefix) => `${prefix}-${++entitySeq}`
  const polyline = (points, closed = true) => ({
    id: nextId('poly'), kind: 'polyline',
    points: points.map((point) => ({ x: point.x, y: point.y })), closed,
  })
  const circle = (x, y, radius) => ({
    id: nextId('circle'), kind: 'circle', center: pt(x, y), radius: Math.round(radius * 1000) / 1000,
  })

  // --- Sketches -------------------------------------------------------------
  // 01 Outer cylinder Ø63 × 22 mm.
  const outerCylinder = circle(0, 0, capRadius)

  // 02 Through bore Ø55 mm, cut from the outer cylinder.
  const boreCut = circle(0, 0, boreRadius)

  // 03 Closing disk 3 mm thick at the closed end.
  const floorDisk = circle(0, 0, capRadius)

  // 04 Grip ribs: 13 × Ø4 mm circles on the outer edge (centres at R31.5).
  const ribEntities = []
  for (let index = 0; index < ribCount; index += 1) {
    const angle = (index * 2 * Math.PI) / ribCount
    ribEntities.push(circle(Math.cos(angle) * capRadius, Math.sin(angle) * capRadius, ribRadius))
  }

  // 05 Centring boss Ø13 mm, standing 6 mm above the 3 mm floor.
  const bossOuter = circle(0, 0, bossRadius)

  // 06 Centring boss bore Ø10 mm (wall 1.5 mm).
  const bossBore = circle(0, 0, bossBoreRadius)

  // 07 Internal thread tooth profile: right triangle 1.5 mm radial × 2 mm axial.
  const threadProfile = polyline([
    pt(boreRadius - threadDepth, 0),
    pt(boreRadius + threadDepth, 0),
    pt(boreRadius + threadDepth, -threadWidth),
  ])

  // 08 Helix base circle on the Ø55 mm bore.
  const helixBase = circle(0, 0, boreRadius)

  // 09 Breakaway support ring profile (radius on x, height on y).
  const supportProfile = polyline([
    pt(bossRadius, bossTop),
    pt(supportOuterRadius, bossTop),
    pt(supportOuterRadius, capHeight),
    pt(bossRadius, capHeight),
  ])

  // 10 Breakaway slots: 8 radial slots 2 mm wide through the support ring.
  const slotEntities = []
  const slotInner = bossRadius - 1.3
  const slotOuter = supportOuterRadius + 1.5
  const slotHalf = supportSlotWidth / 2
  for (let index = 0; index < supportSlotCount; index += 1) {
    const angle = ((index + 0.5) / supportSlotCount) * 2 * Math.PI
    const d = { x: Math.cos(angle), y: Math.sin(angle) }
    const t = { x: -Math.sin(angle), y: Math.cos(angle) }
    const corner = (u, v) => pt(d.x * u + t.x * v, d.y * u + t.y * v)
    slotEntities.push(polyline([
      corner(slotInner, -slotHalf), corner(slotOuter, -slotHalf),
      corner(slotOuter, slotHalf), corner(slotInner, slotHalf),
    ]))
  }

  const sketches = [
    { id: 'sk-cap-1', name: '01 Vāciņš — ārējais cilindrs Ø63', plane: 'xz', offset: XZ_GROUND, entities: [outerCylinder], dimensions: [] },
    { id: 'sk-cap-2', name: '02 Vāciņš — iekšējais urbums Ø55', plane: 'xz', offset: XZ_GROUND, entities: [boreCut], dimensions: [] },
    { id: 'sk-cap-3', name: '03 Vāciņš — apakšas vāciņš 3 mm', plane: 'xz', offset: XZ_GROUND, entities: [floorDisk], dimensions: [] },
    { id: 'sk-cap-4', name: '04 Vāciņš — garenribas (13 × Ø4)', plane: 'xz', offset: XZ_GROUND, entities: ribEntities, dimensions: [] },
    { id: 'sk-cap-5', name: '05 Vāciņš — centrēšanas cilindrs Ø13', plane: 'xz', offset: XZ_GROUND + floorThickness, entities: [bossOuter], dimensions: [] },
    { id: 'sk-cap-6', name: '06 Vāciņš — centrēšanas urbums Ø10', plane: 'xz', offset: XZ_GROUND + floorThickness, entities: [bossBore], dimensions: [] },
    { id: 'sk-cap-7', name: '07 Vītne — zoba profils 1,5 × 2 mm', plane: 'xy', offset: 0, entities: [threadProfile], dimensions: [] },
    { id: 'sk-cap-8', name: '08 Vītne — spirāles pamatne Ø55', plane: 'xy', offset: 0, entities: [helixBase], dimensions: [] },
    { id: 'sk-cap-9', name: '09 Atbalsts — gredzena profils Ø14,5', plane: 'xy', offset: 0, entities: [supportProfile], dimensions: [] },
    { id: 'sk-cap-10', name: '10 Atbalsts — spraugas (8 × 2 mm)', plane: 'xz', offset: XZ_GROUND + capHeight, entities: slotEntities, dimensions: [] },
  ]
  const sketchById = Object.fromEntries(sketches.map((entry) => [entry.id, entry]))

  const buildSolid = (sketch, operation, options, entities = sketch.entities) => {
    const result = buildSketchSolid(entities, sketch.plane, sketch.offset, operation, options)
    if (!result.geometry) throw new Error(`${sketch.name}: ${result.error}`)
    return result.geometry
  }
  const revolve = (sketch, angle = 360, axis = 'y') =>
    buildSolid(sketch, 'revolve', { depth: 10, start: 0, angle, axis, symmetric: false })
  const extrude = (sketch, depth, start = 0, entities = sketch.entities) =>
    buildSolid(sketch, 'extrude', { depth, start, angle: 360, axis: 'y', symmetric: false }, entities)

  // --- 1. Cap body: outer cylinder, through bore, closed 3 mm floor --------
  const outer = extrude(sketchById['sk-cap-1'], capHeight, 0)
  const boreCutter = extrude(sketchById['sk-cap-2'], capHeight + 2, -1)
  let body = cut(outer, boreCutter)
  const floor = extrude(sketchById['sk-cap-3'], floorThickness, 0)
  body = union(body, floor)
  console.log('cup shell', bounds(body))

  // --- 2. Grip ribs: one extrusion per rib, united to the shell ------------
  for (const rib of ribEntities) {
    body = union(body, extrude(sketchById['sk-cap-4'], capHeight, 0, [rib]))
  }
  console.log('cap with ribs', bounds(body))

  // --- 3. Centring boss: Ø13 × 6 mm cylinder with Ø10 mm bore -------------
  let boss = extrude(sketchById['sk-cap-5'], bossHeight + 0.5, -0.5)
  const bossCutter = extrude(sketchById['sk-cap-6'], bossHeight + 0.5, -0.1)
  boss = cut(boss, bossCutter)
  body = union(body, boss)
  console.log('cap with boss', bounds(body))

  // --- 4. Internal thread: profile from sketch 07 swept on helix from 08 ---
  const profilePoints = sketchById['sk-cap-7'].entities[0].points
  const helixRadius = sketchById['sk-cap-8'].entities[0].radius
  const topEdge = profilePoints[0].y === profilePoints[1].y ? [profilePoints[0], profilePoints[1]] : [profilePoints[1], profilePoints[2]]
  const startRadius = (topEdge[0].x + topEdge[1].x) / 2
  const profile = profilePoints.map((point) => [point.x - startRadius, point.y])
  const threadStart = capHeight - threadLength
  const threadEnd = capHeight - 0.15
  const thread = helicalRidgeFromProfile(profile, {
    helixRadius,
    from: threadStart,
    to: threadEnd,
    pitch: threadPitch,
    minY: 0.02,
    maxY: capHeight - 0.02,
    stepsPerTurn: 72,
  })
  thread.scale(1 / MM, 1 / MM, 1 / MM)
  thread.computeVertexNormals()
  console.log('thread', bounds(thread))

  // --- 5. Breakaway support ring with 8 slots ------------------------------
  let support = revolve(sketchById['sk-cap-9'])
  console.log('support full ring', bounds(support))
  for (const slot of slotEntities) {
    support = cut(support, extrude(sketchById['sk-cap-10'], supportHeight + 2, -supportHeight - 1, [slot]))
  }
  console.log('support slotted', bounds(support))

  // --- Saved bodies --------------------------------------------------------
  const mesh = (id, name, geometry, positionMm, rotationDeg, sketchId, color, material, sketchSource) => ({
    id,
    name,
    visible: true,
    position: positionMm.map((value) => +(value / MM).toFixed(6)),
    rotation: rotationDeg,
    scale: [1, 1, 1],
    geometry: geometryToSaved(geometry),
    color,
    material,
    sketchSource: {
      id: sketchId,
      symmetric: false,
      axis: 'y',
      ...sketchSource,
    },
  })
  const revolveSource = (sketchId) => ({ operation: 'revolve', depth: 10, start: 0, angle: 360 })
  const extrudeSource = (sketchId, depth, start = 0) => ({ operation: 'extrude', depth, start, angle: 360 })
  const sweepSource = (sketchId, depth) => ({ operation: 'sweep', depth, start: 0, angle: 360 })
  const orange = '#e07a2d'
  const orangeLight = '#f08a2e'
  const supportGrey = '#9aa3ad'

  const meshes = [
    mesh(
      '33333333-3333-4333-8333-333333333301', 'Vāciņš', body,
      [0, 0, 0], [0, 0, 0], 'sk-cap-1', orange, 'plastic',
      extrudeSource('sk-cap-1', capHeight),
    ),
    mesh(
      '33333333-3333-4333-8333-333333333302', 'Vītne', thread,
      [0, 0, 0], [0, 0, 0], 'sk-cap-7', orangeLight, 'plastic',
      sweepSource('sk-cap-7', threadLength),
    ),
    mesh(
      '33333333-3333-4333-8333-333333333303', 'Atbalsts', support,
      [0, 0, 0], [0, 0, 0], 'sk-cap-9', supportGrey, 'plastic',
      revolveSource('sk-cap-9'),
    ),
  ]

  const templatePart = JSON.parse(readFileSync(join(root, 'demo', 'Kastite_ar_vacinu.symcad'), 'utf8')).part
  const document = {
    format: 'symcad',
    version: 2,
    name: 'Kanistras vāciņš — no skicēm',
    part: templatePart,
    sketches,
    meshes,
    partVisible: false,
    savedAt: new Date().toISOString(),
    appVersion: '0.13.77',
  }
  const outPath = join(root, 'demo', 'Kanistras_vacins_no_skicem.symcad')
  writeFileSync(outPath, JSON.stringify(document))
  console.log(`wrote ${outPath} (${JSON.stringify(document).length} bytes)`)
  console.log('thread profile', JSON.stringify(profile), 'helix radius', helixRadius, 'start/end', threadStart, threadEnd)
} finally {
  await server.close()
}
