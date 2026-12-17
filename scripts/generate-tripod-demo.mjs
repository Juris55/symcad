// Builds demo/Mini_stativs_no_skicem.symcad entirely from saved sketches and
// the same sketch-solid / boolean code the Design tab uses. The geometry
// follows the printed tripod from the Mbs Electronics build video (musbench
// "tripod-3d" model): slotted housing with three clevis lugs, ribbed legs with
// ball foot caps, slotted sliding pin with rounded tab, tilting head plate
// with two hinge ears, curved U-channel screw retainer and the 1/4" camera
// screw with a knurled knob and axial hole. Run:
//   node scripts/generate-tripod-demo.mjs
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
  const { mergeTriangles, threadDepthFor } = threadModule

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

  // --- Dimensions (mm), matching the printed tripod on the video -----------
  const legCount = 3
  const housingDiameter = 18
  const housingRadius = housingDiameter / 2
  const housingLength = 72
  const housingWall = 2
  const boreRadius = housingRadius - housingWall
  const housingFloor = 6.9
  const hubDiameter = 25
  const hubRadius = hubDiameter / 2
  const hubHeight = 10
  const bodySlotWidth = 3.15
  const bodySlotBottom = 14.4
  const hingeLugDiameter = 9
  const hingeLugRadius = hingeLugDiameter / 2
  const hingeCenterRadius = hubRadius + hingeLugRadius + 1.2
  const hingeY = hubHeight / 2
  const hingePinDiameter = 3.25
  const hingePinRadius = hingePinDiameter / 2
  const hingeGap = 4
  const earThickness = Math.max(2.2, hingeLugDiameter * 0.6)
  const earOffset = hingeGap / 2 + earThickness / 2
  const lugInner = hubRadius - 2
  const lugOuter = hingeCenterRadius + hingeLugRadius

  const legLength = 74.5
  const legWidth = 11
  const legThickness = 3.8
  const legRibWidth = 4.1
  const legRibHeight = 1.4
  const legSpan = legLength - legWidth / 2
  const legSpreadDeg = 38
  const legSpread = (legSpreadDeg * Math.PI) / 180
  const ribHalf = legRibWidth / 2
  const ribNear = -(legWidth / 2 + 1)
  const ribTip = -(legLength - legWidth / 2 - 1.25)
  const ribArcY = ribTip + ribHalf

  const footDiameter = 15
  const footRadius = footDiameter / 2
  const footCenterHeight = footRadius * (2 / 3)
  const footSocketDiameter = 8.3
  const footSocketRadius = footSocketDiameter / 2
  const footSocketWidth = 5.3
  const footFlatRadius = Math.sqrt(footRadius * footRadius - footCenterHeight * footCenterHeight)
  const footSocketCenterY = footSocketRadius * 0.37

  const pinDiameter = 13.7
  const pinRadius = pinDiameter / 2
  const pinLength = 74.1
  const pinTabWidth = 13.05
  const pinTabThickness = 3.96
  const pinTabLength = 15.6
  const pinShaftLength = pinLength - pinTabLength
  const pinTabHalf = pinTabWidth / 2
  const pinHingeY = pinLength - pinTabHalf
  const pinTabBase = pinShaftLength - 0.8
  const pinBoreDiameter = 8
  const pinBoreRadius = pinBoreDiameter / 2
  const pinBoreBottom = 16.9
  const pinBoreTop = pinShaftLength - 3.4
  const pinLockHole = 3.4
  const pinLockHeight = 7
  const pinPocketWidth = 3.06
  const pinPocketHeight = pinLockHeight * 2.2
  const pinInsert = Math.min(Math.max(6, pinShaftLength * 0.38), Math.max(6, housingLength * 0.45))

  const headWidth = 40
  const headDepth = 20
  const headBlockHeight = 19
  const headPlateThickness = 3
  const headPlateBottom = headBlockHeight - headPlateThickness
  const headEarZone = headPlateBottom
  const headEarWidth = 15
  const headEarGap = 4.3
  const headEarThickness = Math.max(2.2, headEarGap * 1.15)
  const headEarOffset = headEarGap / 2 + headEarThickness / 2
  const headHingeHeight = 6.5
  const headScrewHole = 2.6
  const headScrewInset = headScrewHole * 1.15
  const headEarHalf = headEarWidth / 2

  const mountWidth = headWidth
  const mountDepth = headDepth
  const mountThickness = 2.95
  const mountWallHeight = 7.03
  const mountWallRadius = 15
  const mountHeight = mountThickness + mountWallHeight
  const mountCenterHole = 7
  const mountScrewHole = 1.8
  const mountScrewInset = mountScrewHole * 1.65
  const mountCorner = Math.min(2, mountDepth * 0.12)

  const threadDiameter = 6.35
  const threadRadius = threadDiameter / 2
  const threadLength = 10
  const threadPitch = 1.27
  const threadDepth = threadDepthFor(threadPitch, threadDiameter)
  const threadCoreRadius = threadRadius - threadDepth
  const knobDiameter = 28.4
  const knobRadius = knobDiameter / 2
  const knobThickness = 5.9
  const knobTeeth = 26
  const knobToothDepth = 0.95
  const boltCenterHole = 1.6

  // --- Sketch helpers -------------------------------------------------------
  const pt = (x, y) => ({ x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 })
  const XZ_GROUND = 10
  let entitySeq = 0
  const nextId = (prefix) => `${prefix}-${++entitySeq}`
  const polyline = (points, closed = true) => ({
    id: nextId('poly'), kind: 'polyline',
    points: points.map((point) => ({ x: Math.round(point.x * 1000) / 1000, y: Math.round(point.y * 1000) / 1000 })), closed,
  })
  const circle = (x, y, radius) => ({
    id: nextId('circle'), kind: 'circle', center: pt(x, y), radius: Math.round(radius * 1000) / 1000,
  })
  const arc = (cx, cy, radius, from, to, steps, push) => {
    for (let i = 0; i <= steps; i += 1) {
      const a = from + ((to - from) * i) / steps
      push(pt(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius))
    }
  }
  const arcList = (cx, cy, radius, from, to, steps) => {
    const points = []
    arc(cx, cy, radius, from, to, steps, (point) => points.push(point))
    return points
  }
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
  // 01 Outer tube profile: Ø18 x 72 mm.
  const tubeProfile = polyline([pt(0, 0), pt(housingRadius, 0), pt(housingRadius, housingLength), pt(0, housingLength)])
  // 02 Inner bore: Ø14 mm from the floor at 6.9 mm to the open top.
  const boreProfile = polyline([pt(0, housingFloor), pt(boreRadius, housingFloor), pt(boreRadius, housingLength + 1), pt(0, housingLength + 1)])
  // 03 Bottom collar/hub: Ø25 x 10 mm.
  const hubProfile = polyline([pt(0, 0), pt(hubRadius, 0), pt(hubRadius, hubHeight), pt(0, hubHeight)])
  // 04 Longitudinal slot through the wall on the -X side (3.15 mm wide).
  const slotX0 = -(housingRadius + 1)
  const slotX1 = -(boreRadius - 1.5)
  const slotProfile = polyline([
    pt(slotX0, -bodySlotWidth / 2), pt(slotX1, -bodySlotWidth / 2),
    pt(slotX1, bodySlotWidth / 2), pt(slotX0, bodySlotWidth / 2),
  ])
  // 05 Clevis lug ear plan: three lugs at 120 degrees, two ears each.
  const earEntities = []
  for (let index = 0; index < legCount; index += 1) {
    const angle = (index * 2 * Math.PI) / legCount
    const d = { x: Math.cos(angle), y: Math.sin(angle) }
    const t = { x: -Math.sin(angle), y: Math.cos(angle) }
    for (const side of [-1, 1]) {
      const v0 = side * earOffset - earThickness / 2
      const v1 = side * earOffset + earThickness / 2
      const corner = (u, v) => pt(d.x * u + t.x * v, d.y * u + t.y * v)
      earEntities.push(polyline([corner(lugInner, v0), corner(lugOuter, v0), corner(lugOuter, v1), corner(lugInner, v1)]))
    }
  }
  // 06 Hinge hole across both ears of a lug (Ø3.25 mm along the tangent).
  const hingeHole = circle(hingeCenterRadius, hingeY, hingePinRadius)

  // 07 Leg profile: stadium bar 11 x 74.5 mm with the hinge hole at the round end.
  const legOutline = []
  legOutline.push(pt(legWidth / 2, 0))
  legOutline.push(pt(legWidth / 2, -(legLength - legWidth)))
  arc(0, -(legLength - legWidth), legWidth / 2, 0, -Math.PI, 14, (p) => legOutline.push(p))
  legOutline.push(pt(-legWidth / 2, 0))
  arc(0, 0, legWidth / 2, Math.PI, 0, 14, (p) => legOutline.push(p))
  const legEntities = [polyline(legOutline), circle(0, 0, hingePinRadius)]
  // 08 Leg reinforcing rib on the +Z face, rounded toward the foot end.
  const ribOutline = [pt(-ribHalf, ribNear), ...arcList(0, ribArcY, ribHalf, Math.PI, Math.PI * 2, 12), pt(ribHalf, ribNear)]
  const ribSketch = polyline(ribOutline)

  // 09 Foot ball profile: Ø15 sphere with the flat foot bottom at Y = 0.
  const footProfilePoints = [pt(0, 0), pt(footFlatRadius, 0)]
  const footStartAngle = Math.atan2(-footCenterHeight, footFlatRadius)
  arc(0, footCenterHeight, footRadius, footStartAngle, Math.PI / 2, 20, (p) => footProfilePoints.push(p))
  const footProfile = polyline(footProfilePoints)
  // 10 Foot socket cutter: arch prism across the thickness of the foot.
  const footSocketSketch = circle(0, footSocketCenterY, footSocketRadius)

  // 11 Pin shaft profile: Ø13.7 x 58.5 mm.
  const pinShaftProfile = polyline([pt(0, 0), pt(pinRadius, 0), pt(pinRadius, pinShaftLength), pt(0, pinShaftLength)])
  // 12 Internal lightening bore Ø8 mm between 16.9 and 55.1 mm.
  const pinBoreProfile = polyline([pt(0, pinBoreBottom), pt(pinBoreRadius, pinBoreBottom), pt(pinBoreRadius, pinBoreTop), pt(0, pinBoreTop)])
  // 13 Cross lock hole Ø3.4 mm along X at 7 mm height.
  const pinLockSketch = circle(pinLockHeight, 0, pinLockHole / 2)
  // 14 Bottom pocket on the +X side for the lock screw.
  const pocketX0 = 0.32 * pinPocketWidth
  const pocketX1 = 1.32 * pinPocketWidth
  const pinPocketSketch = polyline([
    pt(pocketX0, -pinPocketWidth * 0.9), pt(pocketX1, -pinPocketWidth * 0.9),
    pt(pocketX1, pinPocketWidth * 0.9), pt(pocketX0, pinPocketWidth * 0.9),
  ])
  // 15 Rounded top tab with the Ø3.25 mm hinge hole.
  const pinTabOutline = [pt(pinTabHalf, pinTabBase), ...arcList(0, pinHingeY, pinTabHalf, 0, Math.PI, 18), pt(-pinTabHalf, pinTabBase)]
  const pinTabEntities = [polyline(pinTabOutline), circle(0, pinHingeY, hingePinRadius)]

  // 16 Head top plate 40 x 20 x 3 mm with rounded corners.
  const headPlateSketch = polyline(roundedRect(0, 0, headWidth, headDepth, 2.2))
  // 17 Four corner screw holes Ø2.6 mm in the head plate.
  const headHoleX = headWidth / 2 - headScrewInset
  const headHoleZ = headDepth / 2 - headScrewInset
  const headHoleEntities = []
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) headHoleEntities.push(circle(sx * headHoleX, sz * headHoleZ, headScrewHole / 2))
  }
  // 18 Hinge ear with rounded lower end and the hinge hole.
  const headEarOutline = [pt(headEarHalf, headEarZone + 0.8), pt(headEarHalf, headEarHalf)]
  arc(0, headEarHalf, headEarHalf, 0, -Math.PI, 16, (p) => headEarOutline.push(p))
  headEarOutline.push(pt(-headEarHalf, headEarZone + 0.8))
  const headEarEntities = [polyline(headEarOutline), circle(0, headHingeHeight, hingePinRadius)]

  // 19 Retainer base plate 40 x 20 mm with rounded corners.
  const mountPlateSketch = polyline(roundedRect(0, 0, mountWidth, mountDepth, mountCorner))
  // 20 Curved channel that hugs the knurled knob (R15 mm).
  const mountChannelSketch = circle(0, 0, mountWallRadius)
  // 21 Retainer holes: four corner screw holes Ø1.8 and the Ø7 mm centre hole.
  const mountHoleX = mountWidth / 2 - mountScrewInset
  const mountHoleZ = mountDepth / 2 - mountScrewInset
  const mountHoleEntities = [circle(0, 0, mountCenterHole / 2)]
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) mountHoleEntities.push(circle(sx * mountHoleX, sz * mountHoleZ, mountScrewHole / 2))
  }

  // 22 Knurled knob plan: 26 straight grip teeth.
  const knobStarPoints = []
  const knobInnerRadius = knobRadius - knobToothDepth
  const knobPitch = (Math.PI * 2) / knobTeeth
  for (let tooth = 0; tooth < knobTeeth; tooth += 1) {
    const center = tooth * knobPitch
    knobStarPoints.push(pt(Math.cos(center - 0.22 * knobPitch) * knobRadius, Math.sin(center - 0.22 * knobPitch) * knobRadius))
    knobStarPoints.push(pt(Math.cos(center + 0.22 * knobPitch) * knobRadius, Math.sin(center + 0.22 * knobPitch) * knobRadius))
    knobStarPoints.push(pt(Math.cos(center + 0.32 * knobPitch) * knobInnerRadius, Math.sin(center + 0.32 * knobPitch) * knobInnerRadius))
    knobStarPoints.push(pt(Math.cos(center + 0.68 * knobPitch) * knobInnerRadius, Math.sin(center + 0.68 * knobPitch) * knobInnerRadius))
  }
  const knobSketch = polyline(knobStarPoints)
  // 23 Axial Ø1.6 mm hole through the knob and the stud.
  const boltHoleSketch = circle(0, 0, boltCenterHole / 2)
  // 24 Thread stud core Ø5.27 mm.
  const studSketch = circle(0, 0, threadCoreRadius)
  // 25 Thread tooth profile (crest radius, root and flank width).
  const threadWidth = threadPitch * 0.45
  const threadProfileSketch = polyline([
    pt(-0.1 * threadDepth, 0), pt(threadDepth, 0), pt(threadDepth, -threadWidth),
  ])
  // 26 Helix base circle on the thread root diameter.
  const helixSketch = circle(0, 0, threadCoreRadius)

  const sketches = [
    { id: 'sk-tri-1', name: '01 Korpuss — caurules profils', plane: 'xy', offset: 0, entities: [tubeProfile], dimensions: [] },
    { id: 'sk-tri-2', name: '02 Korpuss — iekšējais urbums', plane: 'xy', offset: 0, entities: [boreProfile], dimensions: [] },
    { id: 'sk-tri-3', name: '03 Korpuss — rumbas profils', plane: 'xy', offset: 0, entities: [hubProfile], dimensions: [] },
    { id: 'sk-tri-4', name: '04 Korpuss — garensprauga', plane: 'xz', offset: XZ_GROUND, entities: [slotProfile], dimensions: [] },
    { id: 'sk-tri-5', name: '05 Korpuss — ausu plāns', plane: 'xz', offset: XZ_GROUND, entities: earEntities, dimensions: [] },
    { id: 'sk-tri-6', name: '06 Korpuss — šarnīra urbumi', plane: 'xy', offset: 0, entities: [hingeHole], dimensions: [] },
    { id: 'sk-tri-7', name: '07 Kāja — profils', plane: 'xy', offset: 0, entities: legEntities, dimensions: [] },
    { id: 'sk-tri-8', name: '08 Kāja — riba', plane: 'xy', offset: 0, entities: [ribSketch], dimensions: [] },
    { id: 'sk-tri-9', name: '09 Pēda — lodveida profils', plane: 'xy', offset: 0, entities: [footProfile], dimensions: [] },
    { id: 'sk-tri-10', name: '10 Pēda — ligzda', plane: 'xy', offset: 0, entities: [footSocketSketch], dimensions: [] },
    { id: 'sk-tri-11', name: '11 Stienis — vārpstas profils', plane: 'xy', offset: 0, entities: [pinShaftProfile], dimensions: [] },
    { id: 'sk-tri-12', name: '12 Stienis — iekšējais urbums', plane: 'xy', offset: 0, entities: [pinBoreProfile], dimensions: [] },
    { id: 'sk-tri-13', name: '13 Stienis — bloķēšanas caurums', plane: 'yz', offset: 0, entities: [pinLockSketch], dimensions: [] },
    { id: 'sk-tri-14', name: '14 Stienis — apakšējā kabata', plane: 'xz', offset: XZ_GROUND, entities: [pinPocketSketch], dimensions: [] },
    { id: 'sk-tri-15', name: '15 Stienis — mēles profils', plane: 'xy', offset: 0, entities: pinTabEntities, dimensions: [] },
    { id: 'sk-tri-16', name: '16 Galva — plāksne', plane: 'xz', offset: XZ_GROUND, entities: [headPlateSketch], dimensions: [] },
    { id: 'sk-tri-17', name: '17 Galva — stūru caurumi', plane: 'xz', offset: XZ_GROUND, entities: headHoleEntities, dimensions: [] },
    { id: 'sk-tri-18', name: '18 Galva — ausu profils', plane: 'xy', offset: 0, entities: headEarEntities, dimensions: [] },
    { id: 'sk-tri-19', name: '19 Turētājs — plāksne', plane: 'xz', offset: XZ_GROUND, entities: [mountPlateSketch], dimensions: [] },
    { id: 'sk-tri-20', name: '20 Turētājs — kanāla līkne', plane: 'xz', offset: XZ_GROUND, entities: [mountChannelSketch], dimensions: [] },
    { id: 'sk-tri-21', name: '21 Turētājs — caurumi', plane: 'xz', offset: XZ_GROUND, entities: mountHoleEntities, dimensions: [] },
    { id: 'sk-tri-22', name: '22 Skrūve — roktura zobi', plane: 'xz', offset: XZ_GROUND, entities: [knobSketch], dimensions: [] },
    { id: 'sk-tri-23', name: '23 Skrūve — centrālais caurums', plane: 'xz', offset: XZ_GROUND, entities: [boltHoleSketch], dimensions: [] },
    { id: 'sk-tri-24', name: '24 Skrūve — vītnes serde', plane: 'xz', offset: XZ_GROUND, entities: [studSketch], dimensions: [] },
    { id: 'sk-tri-25', name: '25 Skrūve — vītnes zobs', plane: 'xy', offset: 0, entities: [threadProfileSketch], dimensions: [] },
    { id: 'sk-tri-26', name: '26 Skrūve — spirāles pamatne', plane: 'xy', offset: 0, entities: [helixSketch], dimensions: [] },
  ]
  const sketchById = Object.fromEntries(sketches.map((entry) => [entry.id, entry]))

  const buildSolid = (sketch, operation, options, entities = sketch.entities) => {
    const result = buildSketchSolid(entities, sketch.plane, sketch.offset, operation, options)
    if (!result.geometry) throw new Error(`${sketch.name}: ${result.error}`)
    return result.geometry
  }
  const revolve = (sketch) =>
    buildSolid(sketch, 'revolve', { depth: 10, start: 0, angle: 360, axis: 'y', symmetric: false })
  const extrude = (sketch, depth, start = 0, entities = sketch.entities, offset = sketch.offset) =>
    buildSolid(sketch, 'extrude', { depth, start, angle: 360, axis: 'y', symmetric: false }, entities)
  const rotateY = (geometry, degrees) => geometry.clone().rotateY((degrees * Math.PI) / 180)

  // --- 1. Housing: tube + hub, bore removed, slot, hinged ears --------------
  const tube = revolve(sketchById['sk-tri-1'])
  const hub = revolve(sketchById['sk-tri-3'])
  let housingBody = union(tube, hub)
  const boreCutter = revolve(sketchById['sk-tri-2'])
  housingBody = cut(housingBody, boreCutter)
  const slotCutter = extrude(sketchById['sk-tri-4'], housingLength + 1 - bodySlotBottom, bodySlotBottom)
  housingBody = cut(housingBody, slotCutter)

  let ears = extrude(sketchById['sk-tri-5'], hubHeight, 0)
  const holeLength = 2 * earOffset + earThickness + 4
  const holeCutter = extrude(sketchById['sk-tri-6'], holeLength, -holeLength / 2)
  const holeCutters = []
  for (let index = 0; index < legCount; index += 1) {
    holeCutters.push(rotateY(holeCutter, (index * 360) / legCount))
  }
  ears = cut(ears, ...holeCutters)
  const housing = union(housingBody, ears)
  console.log('housing', bounds(housing))

  // --- 2. Leg -----------------------------------------------------------------
  const legBar = extrude(sketchById['sk-tri-7'], legThickness, -legThickness / 2)
  const legRib = extrude(sketchById['sk-tri-8'], legRibHeight + 0.2, legThickness / 2 - 0.2)
  const leg = union(legBar, legRib)
  console.log('leg', bounds(leg))

  // --- 3. Ball foot cap ---------------------------------------------------------
  const footBall = revolve(sketchById['sk-tri-9'])
  const footSocketCutter = extrude(sketchById['sk-tri-10'], footSocketWidth, -footSocketWidth / 2)
  const foot = cut(footBall, footSocketCutter)
  console.log('foot', bounds(foot))

  // --- 4. Sliding pin with rounded top tab --------------------------------- ---
  let pinShaft = revolve(sketchById['sk-tri-11'])
  pinShaft = cut(pinShaft, revolve(sketchById['sk-tri-12']))
  const pinLockCutter = extrude(
    { ...sketchById['sk-tri-13'], offset: -(pinRadius + 2) },
    pinDiameter + 4, 0,
  )
  pinShaft = cut(pinShaft, pinLockCutter)
  const pinPocketCutter = extrude(sketchById['sk-tri-14'], pinPocketHeight + 1, -1)
  pinShaft = cut(pinShaft, pinPocketCutter)
  const pinTab = extrude(sketchById['sk-tri-15'], pinTabThickness, -pinTabThickness / 2)
  const pin = union(pinShaft, pinTab)
  console.log('pin', bounds(pin))

  // --- 5. Tilting head: plate with 4 corner holes and two hinge ears -------- ---
  const headPlate = extrude(sketchById['sk-tri-16'], headPlateThickness, headPlateBottom)
  const headHolesCutter = extrude(sketchById['sk-tri-17'], headPlateThickness + 2, headPlateBottom - 1)
  const headPlateCut = cut(headPlate, headHolesCutter)
  const headEarRaw = extrude(sketchById['sk-tri-18'], headEarThickness, 0)
  const headEarA = headEarRaw.clone().translate(0, 0, scene(-headEarOffset - headEarThickness / 2))
  const headEarB = headEarRaw.clone().translate(0, 0, scene(headEarOffset - headEarThickness / 2))
  let head = union(headPlateCut, headEarA)
  head = union(head, headEarB)
  console.log('head', bounds(head))

  // --- 6. Screw retainer: base plate, curved U-channel walls, holes --------- ---
  const mountPlate = extrude(sketchById['sk-tri-19'], mountThickness, 0)
  const wallsHeight = mountWallHeight + 0.3
  const mountWallsBlock = extrude(sketchById['sk-tri-19'], wallsHeight, mountThickness - 0.3)
  const mountChannelCutter = extrude(sketchById['sk-tri-20'], mountWallHeight + 6, mountThickness - 2)
  let mountWalls = cut(mountWallsBlock, mountChannelCutter)
  const mountPlateHoles = extrude(sketchById['sk-tri-21'], mountThickness + 2, -1)
  const mountPlateCut = cut(mountPlate, mountPlateHoles)
  const mountWallHoles = extrude(sketchById['sk-tri-21'], wallsHeight + 4, mountThickness - 1.5)
  mountWalls = cut(mountWalls, mountWallHoles)
  const mount = union(mountPlateCut, mountWalls)
  console.log('mount', bounds(mount))

  // --- 7. 1/4" camera screw with knurled knob, stud and thread --------------- ---
  const knobRaw = extrude(sketchById['sk-tri-22'], knobThickness, 0)
  const knobHoleCutter = extrude(sketchById['sk-tri-23'], knobThickness + 2, -1)
  const knob = cut(knobRaw, knobHoleCutter)
  const studRaw = extrude(sketchById['sk-tri-24'], threadLength, knobThickness)
  const studHoleCutter = extrude(sketchById['sk-tri-23'], threadLength + 2, knobThickness - 1)
  const stud = cut(studRaw, studHoleCutter)

  const profilePoints = sketchById['sk-tri-25'].entities[0].points
  const helixRadius = sketchById['sk-tri-26'].entities[0].radius
  const profile = profilePoints.map((point) => [point.x, point.y])
  const threadRidge = helicalRidgeFromProfile(profile, {
    helixRadius,
    from: knobThickness + 0.12,
    to: knobThickness + threadLength - 0.25,
    pitch: threadPitch,
    minY: knobThickness + 0.02,
    maxY: knobThickness + threadLength,
    stepsPerTurn: 72,
  })
  threadRidge.scale(1 / MM, 1 / MM, 1 / MM)
  threadRidge.computeVertexNormals()
  const screwGeometry = mergeTriangles([knob, stud, threadRidge])
  screwGeometry.computeVertexNormals()
  screwGeometry.computeBoundingBox()
  screwGeometry.computeBoundingSphere()
  console.log('screw', bounds(screwGeometry))

  // --- Placement (mm, converted to scene units) --------------------------------
  const baseLift = footCenterHeight - hingeY + Math.cos(legSpread) * legSpan
  const pinBottom = baseLift + housingLength - pinInsert
  const headHingeY = pinBottom + pinHingeY
  const headBottom = headHingeY - headHingeHeight
  const headTop = headBottom + headBlockHeight
  const mountBottom = headTop
  const screwBottom = mountBottom + mountThickness
  const radialFoot = hingeCenterRadius + Math.sin(legSpread) * legSpan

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
  const brown = '#4b3a2f'
  const brownDark = '#3d2f27'
  const orange = '#e07a2d'

  const meshes = [
    mesh('22222222-2222-4222-8222-222222222201', 'Korpuss', housing, [0, baseLift, 0], [0, 0, 0], 'sk-tri-1', brown, 'plastic', revolveSource('sk-tri-1')),
  ]
  for (let index = 0; index < legCount; index += 1) {
    const angleDeg = (index * 360) / legCount
    const angle = (angleDeg * Math.PI) / 180
    const radialX = Math.cos(angle)
    const radialZ = -Math.sin(angle)
    meshes.push(mesh(
      `22222222-2222-4222-8222-2222222223${String(index + 1).padStart(2, '0')}`,
      `Kāja ${index + 1}`, leg,
      [radialX * hingeCenterRadius, baseLift + hingeY, radialZ * hingeCenterRadius],
      [0, angleDeg, legSpreadDeg],
      'sk-tri-7', brown, 'plastic', extrudeSource('sk-tri-7', legThickness, -legThickness / 2),
    ))
    meshes.push(mesh(
      `22222222-2222-4222-8222-2222222224${String(index + 1).padStart(2, '0')}`,
      `Pēda ${index + 1}`, foot,
      [radialX * radialFoot, 0, radialZ * radialFoot], [0, angleDeg, 0],
      'sk-tri-9', brownDark, 'rubber', revolveSource('sk-tri-9'),
    ))
  }
  meshes.push(
    mesh('22222222-2222-4222-8222-222222222205', 'Stienis', pin, [0, pinBottom, 0], [0, 0, 0], 'sk-tri-11', brown, 'plastic', revolveSource('sk-tri-11')),
    mesh('22222222-2222-4222-8222-222222222206', 'Galva', head, [0, headBottom, 0], [0, 0, 0], 'sk-tri-16', brown, 'plastic', extrudeSource('sk-tri-16', headPlateThickness, headPlateBottom)),
    mesh('22222222-2222-4222-8222-222222222207', 'Skrūves turētājs', mount, [0, mountBottom, 0], [0, 0, 0], 'sk-tri-19', brownDark, 'plastic', extrudeSource('sk-tri-19', mountThickness)),
    mesh('22222222-2222-4222-8222-222222222208', '1/4" skrūve', screwGeometry, [0, screwBottom, 0], [0, 0, 0], 'sk-tri-22', orange, 'plastic', extrudeSource('sk-tri-22', knobThickness)),
  )

  const templatePart = JSON.parse(readFileSync(join(root, 'demo', 'Kastite_ar_vacinu.symcad'), 'utf8')).part
  const document = {
    format: 'symcad',
    version: 2,
    name: 'Mini fotostatīvs — no skicēm',
    part: templatePart,
    sketches,
    meshes,
    partVisible: false,
    savedAt: new Date().toISOString(),
    appVersion: '0.13.75',
  }
  const outPath = join(root, 'demo', 'Mini_stativs_no_skicem.symcad')
  writeFileSync(outPath, JSON.stringify(document))
  console.log(`wrote ${outPath} (${JSON.stringify(document).length} bytes)`)
  console.log('placements mm:', JSON.stringify({
    baseLift: +baseLift.toFixed(2), pinBottom: +pinBottom.toFixed(2), headBottom: +headBottom.toFixed(2),
    mountBottom: +mountBottom.toFixed(2), screwBottom: +screwBottom.toFixed(2), radialFoot: +radialFoot.toFixed(2),
  }))
} finally {
  await server.close()
}
