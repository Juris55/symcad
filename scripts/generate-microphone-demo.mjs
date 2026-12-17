// Builds demo/Mikrofons_ar_pop_filtru.symcad entirely from saved sketches
// and the same sketch-solid / boolean code the Design tab uses. Run:
//   node scripts/generate-microphone-demo.mjs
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
  const threadModule = await server.ssrLoadModule('/src/renderer/features/geometry/thread.ts')
  const { buildSketchSolid } = solid
  const { booleanMeshes } = boolean
  const { helicalRidgeFromProfile } = capModule
  const { mergeTriangles } = threadModule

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

  // --- Dimensions (mm), matching Body.STL / Pop_Filter_Holder.STL /
  // Tripod_Adaptor.STL and the printed microphone in the video ---------------
  const bodyDiameter = 15
  const bodyRadius = bodyDiameter / 2
  const bodyLength = 92.5
  const wall = 4.9
  const cableRadius = bodyRadius - wall
  const noseLength = 16.8
  const noseDiameter = 11.6
  const noseRadius = noseDiameter / 2
  const barrelTop = bodyLength - noseLength
  const tailRadius = 5
  const bottomRadius = bodyRadius - tailRadius
  const capsuleDiameter = 6
  const capsuleRadius = capsuleDiameter / 2
  const capsuleDepth = 4.5
  const capsuleHeight = 3.5
  const seatRadius = 3.25
  const seatBottom = bodyLength - capsuleDepth
  const rearHole = 3
  const rearRadius = rearHole / 2
  const rearStep = 3.0

  const popDiameter = 30
  const popRadius = popDiameter / 2
  const popLength = 38
  const popOverlap = noseLength - 1.4
  const holderBoreRadius = noseRadius - 0.1
  const sleeveWall = 2.4
  const sleeveRadius = holderBoreRadius + sleeveWall
  const popFlareStart = 9
  const popFlareEnd = 18.4
  const popRim = 2.85
  const popSlitWidth = 2
  const foamDiameter = 25
  const foamRadius = foamDiameter / 2
  const foamLength = 20
  const chamberRadius = foamRadius + 0.08
  const chamberStart = popOverlap + popLength * 0.105
  const windowCorner = 2.5
  const windowCount = 6
  const windowWidth = 9
  const windowHeight = 18
  const windowTop = popLength - popRim
  const windowBottom = windowTop - windowHeight
  const windowCenterY = (windowTop + windowBottom) / 2
  const slitTop = Math.min(popLength * 0.55, popOverlap + 0.4)
  const holderY = bodyLength - noseLength
  const foamBottom = holderY + popLength - foamLength - 0.3

  const tripodLength = 15
  const adapterDiameter = 20.5
  const adapterRadius = adapterDiameter / 2
  const adapterBore = 14.5
  const adapterBoreRadius = adapterBore / 2
  const adapterSlitWidth = 2.5
  const bossDiameter = 15
  const bossRadius = bossDiameter / 2
  const bossLength = 22.9
  const threadDiameter = 6.35
  const threadRadius = threadDiameter / 2
  const threadPitch = 1.27
  const threadToothDepth = Math.max(0.18, Math.min(threadPitch * 0.6, threadDiameter * 0.11))
  const threadRootRadius = threadRadius + threadToothDepth * 0.32
  const threadDepth = 14
  const holeStart = bossLength - threadDepth
  const tripodY = bodyLength * 0.3

  const smootherstep = (t) => {
    const x = Math.min(1, Math.max(0, t))
    return x * x * x * (x * (x * 6 - 15) + 10)
  }

  // --- Sketch helpers -------------------------------------------------------
  const pt = (x, y) => ({ x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 })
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
  const roundedRect = (cx, cy, width, height, radius, segments = 5) => {
    const hw = width / 2
    const hh = height / 2
    const r = Math.min(radius, hw - 0.02, hh - 0.02)
    const points = []
    const corners = [
      [cx + hw - r, cy + hh - r, 0],
      [cx - hw + r, cy + hh - r, Math.PI / 2],
      [cx - hw + r, cy - hh + r, Math.PI],
      [cx + hw - r, cy - hh + r, (3 * Math.PI) / 2],
    ]
    for (const [ox, oy, start] of corners) {
      for (let step = 0; step <= segments; step += 1) {
        const angle = start + (step / segments) * (Math.PI / 2)
        points.push(pt(ox + Math.cos(angle) * r, oy + Math.sin(angle) * r))
      }
    }
    return points
  }

  // --- Sketches -------------------------------------------------------------
  // 01 Body outer profile: rounded tail, Ø15 barrel, step to Ø11.6 nose.
  const bodyProfilePoints = [pt(0, 0), pt(bottomRadius, 0)]
  for (let step = 1; step <= 10; step += 1) {
    const angle = (step / 10) * (Math.PI / 2)
    bodyProfilePoints.push(pt(
      bottomRadius + Math.sin(angle) * tailRadius,
      tailRadius - Math.cos(angle) * tailRadius,
    ))
  }
  bodyProfilePoints.push(pt(bodyRadius, barrelTop))
  bodyProfilePoints.push(pt(noseRadius, barrelTop))
  bodyProfilePoints.push(pt(noseRadius, bodyLength))
  bodyProfilePoints.push(pt(0, bodyLength))
  const bodyProfile = polyline(bodyProfilePoints)

  // 02 Cable bore Ø5.2 mm through the barrel.
  const boreSketch = circle(0, 0, cableRadius)
  // 03 Capsule seat Ø6.5 mm × 4.5 mm in the nose.
  const seatSketch = circle(0, 0, seatRadius)
  // 04 Rear cable hole Ø3 mm through the rounded tail.
  const rearSketch = circle(0, 0, rearRadius)

  // 05 Pop filter holder outer profile: sleeve, ogee flare, Ø30 cage.
  const popOuterPoints = [pt(0, 0), pt(sleeveRadius, 0), pt(sleeveRadius, popFlareStart)]
  for (let step = 1; step <= 18; step += 1) {
    const t = step / 18
    popOuterPoints.push(pt(
      sleeveRadius + (popRadius - sleeveRadius) * smootherstep(t),
      popFlareStart + (popFlareEnd - popFlareStart) * t,
    ))
  }
  popOuterPoints.push(pt(popRadius, popLength))
  popOuterPoints.push(pt(0, popLength))
  const popOuterProfile = polyline(popOuterPoints)

  // 06 Pop filter holder inner cavity: Ø11.4 snap bore, shoulder and Ø25.2 chamber.
  const popInnerPoints = [pt(0, -1), pt(holderBoreRadius, -1), pt(holderBoreRadius, popOverlap)]
  for (let step = 1; step <= 10; step += 1) {
    const t = step / 10
    popInnerPoints.push(pt(
      holderBoreRadius + (chamberRadius - holderBoreRadius) * smootherstep(t),
      popOverlap + (chamberStart - popOverlap) * t,
    ))
  }
  popInnerPoints.push(pt(chamberRadius, popLength + 1))
  popInnerPoints.push(pt(0, popLength + 1))
  const popInnerProfile = polyline(popInnerPoints)

  // 07 One rounded window profile: 9 × 18 mm, R2.5, extruded radially.
  const windowProfile = polyline(roundedRect(0, windowCenterY, windowWidth, windowHeight, windowCorner))
  // 08 Longitudinal clamp slit in the pop filter sleeve.
  const popSlitPoints = [
    pt(-popSlitWidth / 2, -17), pt(popSlitWidth / 2, -17),
    pt(popSlitWidth / 2, -(holderBoreRadius - 1)), pt(-popSlitWidth / 2, -(holderBoreRadius - 1)),
  ]
  const popSlit = polyline(popSlitPoints)

  // 09 Tripod adaptor sleeve Ø20.5 × 15 mm.
  const adapterSleeveSketch = circle(0, 0, adapterRadius)
  // 10 Tripod adaptor snap bore Ø14.5 mm.
  const adapterBoreSketch = circle(0, 0, adapterBoreRadius)
  // 11 Slit through the sleeve wall, opposite the boss.
  const adapterSlit = polyline([
    pt(-(adapterRadius + 1), -adapterSlitWidth / 2),
    pt(0, -adapterSlitWidth / 2),
    pt(0, adapterSlitWidth / 2),
    pt(-(adapterRadius + 1), adapterSlitWidth / 2),
  ])
  // 12 Side boss Ø15 mm on the yz plane (axis along X).
  const bossSketch = circle(tripodLength / 2, 0, bossRadius)
  // 13 Blind threaded hole Ø6.8 mm on the yz plane.
  const threadHoleSketch = circle(tripodLength / 2, 0, threadRootRadius)
  // 14 Thread tooth profile (crest radius, root and flank width).
  const threadWidth = threadPitch * 0.5
  const threadProfile = polyline([
    pt(threadRootRadius - threadToothDepth, 0),
    pt(threadRootRadius + threadToothDepth, 0),
    pt(threadRootRadius + threadToothDepth, -threadWidth),
  ])
  // 15 Helix base circle on the thread root diameter.
  const helixBase = circle(0, 0, threadRootRadius)

  // 16 Foam plug cylinder Ø25 × 20 mm.
  const foamSketch = circle(0, 0, foamRadius)
  // 17 Electret capsule cylinder Ø6 × 3.5 mm.
  const capsuleSketch = circle(0, 0, capsuleRadius)

  const sketches = [
    { id: 'sk-mic-1', name: '01 Korpuss — ārējais profils', plane: 'xy', offset: 0, entities: [bodyProfile], dimensions: [] },
    { id: 'sk-mic-2', name: '02 Korpuss — kabeļa urbums Ø5,2', plane: 'xz', offset: XZ_GROUND, entities: [boreSketch], dimensions: [] },
    { id: 'sk-mic-3', name: '03 Korpuss — kapsulas ligzda Ø6,5', plane: 'xz', offset: XZ_GROUND, entities: [seatSketch], dimensions: [] },
    { id: 'sk-mic-4', name: '04 Korpuss — aizmugures caurums Ø3', plane: 'xz', offset: XZ_GROUND, entities: [rearSketch], dimensions: [] },
    { id: 'sk-mic-5', name: '05 Pop filtra turētājs — ārējais profils', plane: 'xy', offset: 0, entities: [popOuterProfile], dimensions: [] },
    { id: 'sk-mic-6', name: '06 Pop filtra turētājs — iekšējais dobums', plane: 'xy', offset: 0, entities: [popInnerProfile], dimensions: [] },
    { id: 'sk-mic-7', name: '07 Pop filtra turētājs — logs 9 × 18', plane: 'xy', offset: 0, entities: [windowProfile], dimensions: [] },
    { id: 'sk-mic-8', name: '08 Pop filtra turētājs — uzmavas sprauga', plane: 'xz', offset: XZ_GROUND, entities: [popSlit], dimensions: [] },
    { id: 'sk-mic-9', name: '09 Statīva adapters — uzmava Ø20,5 × 15', plane: 'xz', offset: XZ_GROUND, entities: [adapterSleeveSketch], dimensions: [] },
    { id: 'sk-mic-10', name: '10 Statīva adapters — urbums Ø14,5', plane: 'xz', offset: XZ_GROUND, entities: [adapterBoreSketch], dimensions: [] },
    { id: 'sk-mic-11', name: '11 Statīva adapters — sprauga', plane: 'xz', offset: XZ_GROUND, entities: [adapterSlit], dimensions: [] },
    { id: 'sk-mic-12', name: '12 Statīva adapters — izcilnis Ø15', plane: 'yz', offset: 0, entities: [bossSketch], dimensions: [] },
    { id: 'sk-mic-13', name: '13 Statīva adapters — vītnes urbums Ø6,8', plane: 'yz', offset: 0, entities: [threadHoleSketch], dimensions: [] },
    { id: 'sk-mic-14', name: '14 Vītne — zoba profils', plane: 'xy', offset: 0, entities: [threadProfile], dimensions: [] },
    { id: 'sk-mic-15', name: '15 Vītne — spirāles pamatne Ø6,8', plane: 'xy', offset: 0, entities: [helixBase], dimensions: [] },
    { id: 'sk-mic-16', name: '16 Putu filtrs — cilindrs Ø25 × 20', plane: 'xz', offset: XZ_GROUND, entities: [foamSketch], dimensions: [] },
    { id: 'sk-mic-17', name: '17 Kapsula — cilindrs Ø6 × 3,5', plane: 'xz', offset: XZ_GROUND, entities: [capsuleSketch], dimensions: [] },
  ]
  const sketchById = Object.fromEntries(sketches.map((entry) => [entry.id, entry]))

  const buildSolid = (sketch, operation, options, entities = sketch.entities) => {
    const result = buildSketchSolid(entities, sketch.plane, sketch.offset, operation, options)
    if (!result.geometry) throw new Error(`${sketch.name}: ${result.error}`)
    return result.geometry
  }
  const revolve = (sketch) =>
    buildSolid(sketch, 'revolve', { depth: 10, start: 0, angle: 360, axis: 'y', symmetric: false })
  const extrude = (sketch, depth, start = 0, entities = sketch.entities) =>
    buildSolid(sketch, 'extrude', { depth, start, angle: 360, axis: 'y', symmetric: false }, entities)
  const rotateY = (geometry, degrees) => geometry.clone().rotateY((degrees * Math.PI) / 180)

  // --- 1. Body: revolved outer profile, cable bore, capsule seat, rear hole --
  const bodyOuter = revolve(sketchById['sk-mic-1'])
  console.log('body outer', bounds(bodyOuter))
  const boreCutter = extrude(sketchById['sk-mic-2'], seatBottom - rearStep + 1, rearStep - 0.5)
  const seatCutter = extrude(sketchById['sk-mic-3'], capsuleDepth + 2, seatBottom - 1)
  const rearCutter = extrude(sketchById['sk-mic-4'], rearStep + 2, -1)
  const body = cut(bodyOuter, boreCutter, seatCutter, rearCutter)
  console.log('body', bounds(body))

  // --- 2. Pop filter holder: outer profile, cavity, six windows, clamp slit --
  const popOuter = revolve(sketchById['sk-mic-5'])
  console.log('pop outer', bounds(popOuter))
  const popCavity = revolve(sketchById['sk-mic-6'])
  const radialInner = Math.max(holderBoreRadius - 0.5, 3)
  const radialOuter = popRadius + 2
  const windowCutter = extrude(sketchById['sk-mic-7'], radialOuter - radialInner, radialInner)
  console.log('one window cutter', bounds(windowCutter))
  const windowCutters = []
  for (let index = 0; index < windowCount; index += 1) {
    windowCutters.push(rotateY(windowCutter, (index * 360) / windowCount))
  }
  const popSlitCutter = extrude(sketchById['sk-mic-8'], slitTop + 1, -1)
  const popFilter = cut(popOuter, popCavity, ...windowCutters, popSlitCutter)
  console.log('pop filter', bounds(popFilter))

  // --- 3. Tripod adaptor: sleeve, bore, slit, boss, threaded hole, thread ---
  const sleeve = extrude(sketchById['sk-mic-9'], tripodLength, 0)
  console.log('adapter sleeve', bounds(sleeve))
  const boss = extrude(sketchById['sk-mic-12'], bossLength, 0)
  console.log('adapter boss', bounds(boss))
  const adapterOuter = union(sleeve, boss)
  console.log('adapter outer', bounds(adapterOuter))
  const adapterBoreCutter = extrude(sketchById['sk-mic-10'], tripodLength + 2, -1)
  const adapterSlitCutter = extrude(sketchById['sk-mic-11'], tripodLength + 2, -1)
  const threadHoleCutter = extrude(sketchById['sk-mic-13'], threadDepth + 1.2, holeStart)
  let tripod = cut(adapterOuter, adapterBoreCutter, adapterSlitCutter, threadHoleCutter)
  console.log('tripod before thread', bounds(tripod))

  const profilePoints = sketchById['sk-mic-14'].entities[0].points
  const helixRadius = sketchById['sk-mic-15'].entities[0].radius
  const topEdge = profilePoints[0].y === profilePoints[1].y ? [profilePoints[0], profilePoints[1]] : [profilePoints[1], profilePoints[2]]
  const startRadius = (topEdge[0].x + topEdge[1].x) / 2
  const profile = profilePoints.map((point) => [point.x - startRadius, point.y])
  const threadStart = holeStart + threadPitch * 0.65
  const threadEnd = bossLength - threadPitch * 0.65
  const threadRidge = helicalRidgeFromProfile(profile, {
    helixRadius,
    from: threadStart,
    to: threadEnd,
    pitch: threadPitch,
    minY: holeStart + 0.05,
    maxY: bossLength - 0.05,
    stepsPerTurn: 72,
  })
  threadRidge.rotateZ(-Math.PI / 2)
  threadRidge.translate(0, tripodLength / 2, 0)
  threadRidge.scale(1 / MM, 1 / MM, 1 / MM)
  threadRidge.computeVertexNormals()
  console.log('thread ridge', bounds(threadRidge))
  const tripodGeometry = mergeTriangles([tripod, threadRidge])
  tripodGeometry.computeVertexNormals()
  tripodGeometry.computeBoundingBox()
  tripodGeometry.computeBoundingSphere()
  console.log('tripod with thread', bounds(tripodGeometry))

  // --- 4. Foam plug and electret capsule ------------------------------------
  const foam = extrude(sketchById['sk-mic-16'], foamLength, 0)
  console.log('foam', bounds(foam))
  const capsule = extrude(sketchById['sk-mic-17'], capsuleHeight, 0)
  console.log('capsule', bounds(capsule))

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
  const orange = '#e07a2d'
  const orangeLight = '#f08a2e'
  const orangeDark = '#cf6d27'
  const foamColor = '#e6dcc4'

  const meshes = [
    mesh(
      '44444444-4444-4444-8444-444444444401', 'Korpuss', body,
      [0, 0, 0], [0, 0, 0], 'sk-mic-1', orange, 'plastic',
      revolveSource('sk-mic-1'),
    ),
    mesh(
      '44444444-4444-4444-8444-444444444402', 'Pop filtra turētājs', popFilter,
      [0, holderY, 0], [0, 0, 0], 'sk-mic-5', orangeLight, 'plastic',
      revolveSource('sk-mic-5'),
    ),
    mesh(
      '44444444-4444-4444-8444-444444444403', 'Putu pop filtrs', foam,
      [0, foamBottom, 0], [0, 0, 0], 'sk-mic-16', foamColor, 'rubber',
      extrudeSource('sk-mic-16', foamLength),
    ),
    mesh(
      '44444444-4444-4444-8444-444444444404', 'Statīva stiprinājums', tripodGeometry,
      [0, tripodY, 0], [0, 0, 0], 'sk-mic-9', orangeDark, 'plastic',
      extrudeSource('sk-mic-9', tripodLength),
    ),
    mesh(
      '44444444-4444-4444-8444-444444444405', 'Mikrofona kapsula', capsule,
      [0, seatBottom + 0.5, 0], [0, 0, 0], 'sk-mic-17', '#c9a24a', 'brass',
      extrudeSource('sk-mic-17', capsuleHeight),
    ),
  ]

  const templatePart = JSON.parse(readFileSync(join(root, 'demo', 'Kastite_ar_vacinu.symcad'), 'utf8')).part
  const document = {
    format: 'symcad',
    version: 2,
    name: 'Mikrofons ar pop filtru — no skicēm',
    part: templatePart,
    sketches,
    meshes,
    partVisible: false,
    savedAt: new Date().toISOString(),
    appVersion: '0.13.75',
  }
  const outPath = join(root, 'demo', 'Mikrofons_ar_pop_filtru.symcad')
  writeFileSync(outPath, JSON.stringify(document))
  console.log(`wrote ${outPath} (${JSON.stringify(document).length} bytes)`)
  console.log('placements mm:', JSON.stringify({ holderY, foamBottom, tripodY, capsuleY: seatBottom + 0.5 }))
} finally {
  await server.close()
}
