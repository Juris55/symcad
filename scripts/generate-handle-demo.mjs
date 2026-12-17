// Builds demo/Universalais_rokturis.symcad entirely from saved sketches and the
// same sketch-solid / boolean code the Design tab uses. Run:
//   node scripts/generate-handle-demo.mjs
import { writeFileSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createServer } from 'vite'

const root = resolve(import.meta.dirname, '..')
const scene = (mm) => mm / 25
// The xy plane sits at world y = 0; an xz sketch with offset 0 sits on the bed
// at y = -0.4 (-10 mm), so heights measured from the handle base add 10 mm.
const xz = (heightMm) => heightMm + 10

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
  const thread = await server.ssrLoadModule('/src/renderer/features/geometry/thread.ts')
  const { buildSketchSolid } = solid
  const { booleanMeshes } = boolean
  const { externalThreadRidge } = thread

  // Same encoding as meshIo.geometryToSaved, kept local so this script does not
  // have to pull the import/export loaders into the Vite SSR runner.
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
  let meshSeq = 0
  const createMeshFromGeometry = (name, geometry) => ({
    id: `gen-${++meshSeq}`,
    name,
    geometry,
    visible: true,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
  })

  // --- Universal handle dimensions (same defaults as the part builder) -----
  const flangeDiameter = 48
  const flangeThickness = 4
  const gripDiameter = 36
  const gripLength = 90
  const flutes = 6
  const fluteDepth = 3.2
  const transitionLength = 10
  const threadDiameter = 20
  const threadLength = 14
  const pitch = 2
  const acrossFlats = 28
  const collarLength = 10
  const frontDiameter = 28
  const frontLength = 4
  const recessDiameter = 13
  const recessDepth = 4
  const bore = 8

  const flangeR = flangeDiameter / 2
  const gripR = gripDiameter / 2
  const threadR = threadDiameter / 2
  const depth = Math.max(0.18, Math.min(pitch * 0.6134, threadDiameter * 0.085))
  const coreR = threadR - depth
  const hexRadius = acrossFlats / Math.sqrt(3)
  const flangeEnd = flangeThickness
  const gripEnd = flangeEnd + gripLength
  const transitionEnd = gripEnd + transitionLength
  const threadEnd = transitionEnd + threadLength
  const collarEnd = threadEnd + collarLength
  const frontEnd = collarEnd + frontLength
  const frontR = frontDiameter / 2

  // --- Sketches -------------------------------------------------------------
  const pt = (x, y) => ({ x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 })
  const xzPt = (x, z) => pt(x, -z)
  let entitySeq = 0
  const nextId = (prefix) => `${prefix}-${++entitySeq}`
  const polyline = (points, closed = true) => ({ id: nextId('poly'), kind: 'polyline', points, closed })
  const circle = (x, y, radius) => ({ id: nextId('circle'), kind: 'circle', center: pt(x, y), radius })

  // 01 Outer silhouette of the body of revolution (radius on x, height on y).
  const profile = []
  const edge = Math.min(1.2, flangeThickness * 0.3, flangeR * 0.1)
  const arc = (cx, cy, r, from, to, steps = 5) => {
    for (let i = 1; i <= steps; i += 1) {
      const a = from + ((to - from) * i) / steps
      profile.push(pt(cx + Math.cos(a) * r, cy + Math.sin(a) * r))
    }
  }
  profile.push(pt(0.01, 0))
  profile.push(pt(flangeR - edge, 0))
  arc(flangeR - edge, edge, edge, -Math.PI / 2, 0)
  profile.push(pt(flangeR, Math.max(edge, flangeThickness - edge)))
  arc(flangeR - edge, flangeThickness - edge, edge, 0, Math.PI / 2)
  profile.push(pt(gripR, flangeThickness))
  profile.push(pt(gripR, gripEnd))
  for (let i = 1; i <= 12; i += 1) {
    const t = i / 12
    const smooth = t * t * (3 - 2 * t)
    profile.push(pt(gripR + (coreR - gripR) * smooth, gripEnd + t * transitionLength))
  }
  profile.push(pt(coreR, threadEnd))
  profile.push(pt(hexRadius, threadEnd))
  profile.push(pt(hexRadius, collarEnd))
  profile.push(pt(frontR, collarEnd))
  profile.push(pt(frontR, frontEnd))
  profile.push(pt(0.01, frontEnd))
  const outerProfile = polyline(profile)

  // 02 Six longitudinal flutes: circles around the grip, extruded down the axis.
  const fluteCutterR = Math.max(1.4, fluteDepth * 1.6)
  const fluteCentre = gripR - fluteDepth + fluteCutterR
  const fluteEntities = []
  for (let i = 0; i < flutes; i += 1) {
    const angle = (i / flutes) * Math.PI * 2 + Math.PI / flutes
    fluteEntities.push(circle(fluteCentre * Math.cos(angle), -fluteCentre * Math.sin(angle), fluteCutterR))
  }

  // 03 Six hex flats on the collar: half-space rectangles pushed outward from
  // the hexagon apothem, extruded through the collar length.
  const apothem = acrossFlats / 2
  const flatEntities = []
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3
    const d = { x: Math.cos(a), z: Math.sin(a) }
    const t = { x: -Math.sin(a), z: Math.cos(a) }
    const corner = (along, across) => xzPt(
      d.x * along + t.x * across,
      d.z * along + t.z * across,
    )
    flatEntities.push(polyline([
      corner(apothem, -30),
      corner(apothem, 30),
      corner(apothem + 40, 30),
      corner(apothem + 40, -30),
    ]))
  }

  // 04 Through bore for the metal mandrel.
  const boreEntity = circle(0, 0, bore / 2)
  // 05 Shallow recess in the front face.
  const recessEntity = circle(0, 0, recessDiameter / 2)
  // 06 Thread tooth profile (triangular section at the threaded neck).
  const threadFrom = transitionEnd + Math.min(1.2, pitch * 0.35)
  const threadTo = threadEnd - Math.min(0.8, pitch * 0.25)
  const threadProfile = polyline([
    pt(coreR, threadFrom),
    pt(threadR, threadFrom + pitch * 0.25),
    pt(coreR, threadFrom + pitch * 0.5),
    pt(coreR, threadTo),
  ])
  // 07 Nut blank: regular hexagon around the thread.
  const nutAcrossFlats = 34
  const nutRadius = nutAcrossFlats / Math.sqrt(3)
  const nutStart = threadEnd - 12.5
  const nutHeight = 11
  const nutHex = []
  for (let i = 0; i < 6; i += 1) {
    const a = Math.PI / 6 + (i * Math.PI) / 3
    nutHex.push(xzPt(nutRadius * Math.cos(a), nutRadius * Math.sin(a)))
  }
  const nutHexEntity = polyline(nutHex)
  // 08 Nut bore, slightly larger than the thread crest.
  const nutBoreEntity = circle(0, 0, threadR + 0.35)
  // 09 Steel mandrel through the handle.
  const mandrelLength = 154
  const mandrelEntity = circle(0, 0, bore / 2 - 0.1)

  const sketches = [
    { id: 'sk-h-1', name: '01 Rokturis — profils ap asi', plane: 'xy', offset: 0, entities: [outerProfile], dimensions: [] },
    { id: 'sk-h-2', name: '02 Rokturis — garenrievas (6)', plane: 'xz', offset: xz(flangeThickness), entities: fluteEntities, dimensions: [] },
    { id: 'sk-h-3', name: '03 Rokturis — sešstūra plaknes', plane: 'xz', offset: xz(threadEnd), entities: flatEntities, dimensions: [] },
    { id: 'sk-h-4', name: '04 Rokturis — caurums serdei', plane: 'xz', offset: xz(0), entities: [boreEntity], dimensions: [] },
    { id: 'sk-h-5', name: '05 Rokturis — priekšgala padziļinājums', plane: 'xz', offset: xz(frontEnd - recessDepth), entities: [recessEntity], dimensions: [] },
    { id: 'sk-h-6', name: '06 Vītne — zoba profils', plane: 'xy', offset: 0, entities: [threadProfile], dimensions: [] },
    { id: 'sk-h-7', name: '07 Uzgrieznis — sešstūris', plane: 'xz', offset: xz(nutStart), entities: [nutHexEntity], dimensions: [] },
    { id: 'sk-h-8', name: '08 Uzgrieznis — vītnes caurums', plane: 'xz', offset: xz(nutStart), entities: [nutBoreEntity], dimensions: [] },
    { id: 'sk-h-9', name: '09 Serde — stienis', plane: 'xz', offset: xz(0), entities: [mandrelEntity], dimensions: [] },
  ]
  const sketchById = Object.fromEntries(sketches.map((entry) => [entry.id, entry]))

  // --- Build helpers --------------------------------------------------------
  const buildSolid = (sketch, operation, options, entities = sketch.entities) => {
    const result = buildSketchSolid(entities, sketch.plane, sketch.offset, operation, options)
    if (!result.geometry) throw new Error(`${sketch.name}: ${result.error}`)
    return result.geometry
  }
  const makeCut = (target, sketch, options, entities = sketch.entities) => {
    const cutter = buildSolid(sketch, 'extrudeCut', options, entities)
    const targetMesh = createMeshFromGeometry('Rokturis', target)
    const cutterMesh = createMeshFromGeometry('cut', cutter)
    const next = booleanMeshes([targetMesh, cutterMesh], 'cut')
    if (!next) throw new Error(`cut failed: ${sketch.name}`)
    return next
  }
  const bounds = (geometry) => {
    geometry.computeBoundingBox()
    const b = geometry.boundingBox
    return { min: [b.min.x, b.min.y, b.min.z].map((v) => +v.toFixed(3)), max: [b.max.x, b.max.y, b.max.z].map((v) => +v.toFixed(3)), tris: geometry.getAttribute('position').count / 3 }
  }

  // --- 1. Revolved handle body ---------------------------------------------
  let handle = buildSolid(sketchById['sk-h-1'], 'revolve', { depth: 10, start: 0, angle: 360, axis: 'y' })
  console.log('revolve', bounds(handle))
  const fluteOptions = { depth: 95, start: 0 }
  for (const entity of fluteEntities) {
    handle = makeCut(handle, sketchById['sk-h-2'], fluteOptions, [entity])
  }
  console.log('flutes', bounds(handle))
  const flatOptions = { depth: collarLength + 0.2, start: 0 }
  for (const entity of flatEntities) {
    handle = makeCut(handle, sketchById['sk-h-3'], flatOptions, [entity])
  }
  console.log('hex flats', bounds(handle))
  handle = makeCut(handle, sketchById['sk-h-4'], { depth: 140, start: 0 })
  console.log('bore', bounds(handle))
  handle = makeCut(handle, sketchById['sk-h-5'], { depth: 6, start: 0 })
  console.log('recess', bounds(handle))
  handle.computeVertexNormals()

  // --- 2. Helical thread ridge (matches the threaded neck) ------------------
  const ridge = externalThreadRidge(threadR, threadFrom, threadTo, pitch, threadDiameter)
  ridge.scale(1 / 25, 1 / 25, 1 / 25)
  ridge.computeVertexNormals()
  ridge.computeBoundingBox()
  ridge.computeBoundingSphere()
  console.log('thread', bounds(ridge))

  // --- 3. Hex nut, extruded from the hexagon sketch and bored ----------------
  let nut = buildSolid(sketchById['sk-h-7'], 'extrude', { depth: nutHeight, start: 0 })
  nut = makeCut(nut, sketchById['sk-h-8'], { depth: nutHeight + 2, start: -1 })
  nut.computeVertexNormals()
  console.log('nut', bounds(nut))

  // --- 4. Steel mandrel through the bore ------------------------------------
  const mandrel = buildSolid(sketchById['sk-h-9'], 'extrude', { depth: mandrelLength, start: 0 })
  mandrel.computeVertexNormals()
  console.log('mandrel', bounds(mandrel))

  // --- Package --------------------------------------------------------------
  const mesh = (id, name, geometry, sketchSource, color, material) => ({
    id,
    name,
    visible: true,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    geometry: geometryToSaved(geometry),
    color,
    material,
    sketchSource,
  })
  const revolveSource = (id) => ({ id, operation: 'revolve', depth: 10, start: 0, angle: 360, axis: 'y', symmetric: false })
  const extrudeSource = (id, depth) => ({ id, operation: 'extrude', depth, start: 0, angle: 360, axis: 'y', symmetric: false })

  const templatePart = JSON.parse(readFileSync(join(root, 'demo', 'Kastite_ar_vacinu.symcad'), 'utf8')).part
  const document = {
    format: 'symcad',
    version: 2,
    name: 'Universālais rokturis — no skicēm',
    part: templatePart,
    sketches,
    meshes: [
      mesh('11111111-1111-4111-8111-111111111101', 'Rokturis', handle, revolveSource('sk-h-1'), '#e07a2d', 'plastic'),
      mesh('11111111-1111-4111-8111-111111111102', 'Vītne', ridge, revolveSource('sk-h-6'), '#f0a03c', 'plastic'),
      mesh('11111111-1111-4111-8111-111111111103', 'Uzgrieznis', nut, extrudeSource('sk-h-7', nutHeight), '#4f8fd6', 'plastic'),
      mesh('11111111-1111-4111-8111-111111111104', 'Serde', mandrel, extrudeSource('sk-h-9', mandrelLength), '#c9a24a', 'brass'),
    ],
    partVisible: false,
    savedAt: new Date().toISOString(),
    appVersion: '0.13.75',
  }
  const outPath = join(root, 'demo', 'Universalais_rokturis.symcad')
  writeFileSync(outPath, JSON.stringify(document))
  console.log(`wrote ${outPath} (${JSON.stringify(document).length} bytes)`)
} finally {
  await server.close()
}
