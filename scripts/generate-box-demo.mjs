// Builds demo/Kastite_ar_vacinu.symcad with the 24 teaching sketches and the
// same clean parametric printed-box solids the Part Builder uses. The geometry
// follows the zener-diode tester enclosure from the Mbs Electronics SolidWorks
// build video (musbench "zener-tester" model): a rounded body with the sculpted
// probe lobe, probe tunnels and wire/power/screw holes, plus a lid with an
// inner lip, two clip tabs, clip holes and a button hole. All outer rims and
// vertical corners carry a real 3 mm radius. Run:
//   node scripts/generate-box-demo.mjs
import { writeFileSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createServer } from 'vite'

const root = resolve(import.meta.dirname, '..')
const MM = 25

const server = await createServer({
  root,
  configFile: join(root, 'vite.harness.config.ts'),
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})
try {
  const enclosure = await server.ssrLoadModule('/src/renderer/features/geometry/printedEnclosure.ts')
  const { buildPrintedBox, printedBoxSpec, printedBoxMounts } = enclosure
  const spec = printedBoxSpec({})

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
  const toScene = (geometry) => {
    const scene = geometry.clone()
    scene.scale(1 / MM, 1 / MM, 1 / MM)
    scene.computeBoundingBox()
    scene.computeBoundingSphere()
    return scene
  }
  const bounds = (geometry) => {
    geometry.computeBoundingBox()
    const b = geometry.boundingBox
    return {
      min: [b.min.x, b.min.y, b.min.z].map((v) => +v.toFixed(2)),
      size: [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].map((v) => +v.toFixed(2)),
      tris: (geometry.getIndex()?.count ?? geometry.getAttribute('position').count) / 3,
    }
  }

  // --- Dimensions (mm), matching the zener-tester STL ----------------------
  const length = spec.length
  const width = spec.width
  const height = spec.height
  const wall = spec.wall
  const floor = spec.floor
  const cornerRadius = spec.corner
  const lobeExtra = spec.lobeExtra
  const lobeLength = spec.lobeLength
  const lobeBlend = spec.lobeBlend
  const lobeEdgeHeight = spec.lobeEdgeHeight
  const lobeCrown = spec.lobeCrown
  const lobeBlendHeight = spec.lobeBlendHeight
  const hx = length / 2
  const hz = width / 2
  const hzd = hz + lobeExtra
  const probeWidth = spec.probeWidth
  const probeHeight = spec.probeHeight
  const probeInset = spec.probeInset
  const probeZ = spec.probeZ
  const probeLength = spec.probeLength
  const probeBend = spec.probeBend
  const wireHole = spec.wireHole
  const wireHeight = spec.wireHeight
  const powerHole = spec.powerHole
  const powerOffset = spec.powerOffset
  const powerHeight = spec.powerHeight
  const screwHole = spec.screwHole
  const screwHeight = spec.screwHeight
  const lidThickness = spec.lidThickness
  const lipHeight = spec.lipHeight
  const lipInset = spec.lipInset
  const lipThickness = spec.lipThickness
  const clipWidth = spec.clipWidth
  const clipThickness = spec.clipThickness
  const clipDrop = spec.clipDrop
  const clipHole = spec.clipHole
  const clipHoleY = spec.clipHoleY
  const buttonHole = spec.buttonHole
  const buttonInset = spec.buttonInset
  const plateBottom = clipDrop + lipHeight
  const plateTop = plateBottom + lidThickness
  const lipFaceZ = hz - lipInset - lipThickness
  const screwX = Math.max(0, Math.min(4, length / 2 - 8))
  const XZ_GROUND = 10

  // --- Sketch helpers -------------------------------------------------------
  const pt = (x, y) => ({ x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 })
  let entitySeq = 0
  const nextId = (prefix) => `${prefix}-${++entitySeq}`
  const polyline = (points, closed = true) => ({
    id: nextId('poly'), kind: 'polyline',
    points: points.map((point) => ({ x: Math.round(point.x * 1000) / 1000, y: Math.round(point.y * 1000) / 1000 })), closed,
  })
  const circle = (x, y, radius) => ({
    id: nextId('circle'), kind: 'circle', center: pt(x, y), radius: Math.round(radius * 1000) / 1000,
  })
  const arcPoints = (cx, cy, radius, from, to, steps) => {
    const points = []
    for (let step = 0; step <= steps; step += 1) {
      const angle = from + ((to - from) * step) / steps
      points.push(pt(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius))
    }
    return points
  }
  const roundedRect = (cx, cy, w, d, radius, segments = 5) => {
    const hw = w / 2
    const hd = d / 2
    const r = Math.max(0.05, Math.min(radius, hw - 0.02, hd - 0.02))
    const points = []
    const corners = [
      [cx + hw - r, cy - hd + r, -Math.PI / 2],
      [cx + hw - r, cy + hd - r, 0],
      [cx - hw + r, cy + hd - r, Math.PI / 2],
      [cx - hw + r, cy - hd + r, Math.PI],
    ]
    for (const [ox, oy, start] of corners) {
      points.push(...arcPoints(ox, oy, r, start, start + Math.PI / 2, segments))
    }
    return points
  }
  // Drafting coordinates on the horizontal xz plane: sketch Y is -world Z.
  const plan = (points) => points.map((p) => Array.isArray(p) ? pt(p[0], -p[1]) : pt(p.x, -p.y))
  // Side profile on the yz plane: sketch X is world Y, sketch Y is world Z.
  const side = (points) => points.map(([z, y]) => pt(y, z))
  // Front silhouette on the xy plane: sketch X is world X, sketch Y is world Y.
  const front = (points) => points.map(([x, y]) => pt(x, y))

  // Body plan with the double wing probe lobe (same outline as the generator).
  const bodyPlan = []
  {
    const r = cornerRadius
    const xLeft = -hx
    const lobeEndX = -hx + lobeLength
    const endAngle = Math.asin((lobeExtra - lobeBlend) / lobeBlend)
    const centerX = lobeEndX - lobeBlend * Math.cos(endAngle)
    bodyPlan.push([xLeft + r, -hzd], [centerX, -hzd])
    bodyPlan.push(...arcPoints(centerX, -hzd + lobeBlend, lobeBlend, -Math.PI / 2, endAngle, 8).map((p) => [p.x, p.y]))
    bodyPlan.push([hx - r, -hz])
    bodyPlan.push(...arcPoints(hx - r, -hz + r, r, -Math.PI / 2, 0, 4).map((p) => [p.x, p.y]))
    bodyPlan.push(...arcPoints(hx - r, hz - r, r, 0, Math.PI / 2, 4).map((p) => [p.x, p.y]))
    bodyPlan.push([lobeEndX, hz])
    bodyPlan.push(...arcPoints(centerX, hzd - lobeBlend, lobeBlend, -endAngle, Math.PI / 2, 8).map((p) => [p.x, p.y]))
    bodyPlan.push([xLeft + r, hzd])
    bodyPlan.push(...arcPoints(xLeft + r, hzd - r, r, Math.PI / 2, Math.PI, 4).map((p) => [p.x, p.y]))
    bodyPlan.push(...arcPoints(xLeft + r, -hzd + r, r, Math.PI, Math.PI * 1.5, 4).map((p) => [p.x, p.y]))
  }
  const innerPlan = roundedRect(0, 0, length - 2 * wall, width - 2 * wall, Math.max(0.2, cornerRadius - wall), 5)

  // Ogee profile in (z, y) from the outer edge to the main wall.
  const ogee = []
  {
    const shoulder = lobeExtra * 0.6
    const cove = lobeExtra - shoulder
    const top = lobeEdgeHeight + lobeCrown
    for (let step = 0; step <= 8; step += 1) {
      const angle = (step / 8) * (Math.PI / 2)
      ogee.push([-hzd + shoulder * (1 - Math.cos(angle)), lobeEdgeHeight + lobeCrown * Math.sin(angle)])
    }
    for (let step = 1; step <= 8; step += 1) {
      const angle = (step / 8) * (Math.PI / 2)
      ogee.push([-hzd + shoulder + cove * Math.sin(angle), top + (lobeBlendHeight - top) * (1 - Math.cos(angle))])
    }
  }
  const airTop = height + 2
  const airProfileFront = [...ogee, [-hz, airTop], [-hzd, airTop]]
  const airProfileBack = [...ogee.map(([z, y]) => [-z, y]), [hz, airTop], [hzd, airTop]]

  // Obround probe cross-section in the yz side plane (world Y = sketch X, world Z = sketch Y).
  const obroundYZ = (cy, cz, wZ = probeWidth, hY = probeHeight) => {
    // yz sketch: sketch X is world Y (height hY), sketch Y is world Z (width wZ).
    const r = wZ / 2
    const s = Math.max(0, hY / 2 - r)
    const out = [pt(cy - s, cz - r), pt(cy + s, cz - r)]
    out.push(...arcPoints(cy + s, cz, r, -Math.PI / 2, Math.PI / 2, 6).slice(1))
    out.push(pt(cy - s, cz + r))
    out.push(...arcPoints(cy - s, cz, r, Math.PI / 2, Math.PI * 1.5, 6).slice(1, -1))
    return out
  }
  // Obround sweep profile drawn on the xz sweep sketch: x = width, y = height.
  // Sweep profile: shape X is vertical (world Y), shape Y is across the path.
  const obroundProfileXZ = () => {
    const r = probeWidth / 2
    const s = Math.max(0, probeHeight / 2 - r)
    const points = [pt(-s, -r), pt(s, -r)]
    points.push(...arcPoints(s, 0, r, -Math.PI / 2, Math.PI / 2, 6).slice(1))
    points.push(pt(-s, r))
    points.push(...arcPoints(-s, 0, r, Math.PI / 2, Math.PI * 1.5, 6).slice(1, -1))
    return points
  }
  const straightEndX = -hx + probeLength
  const probeStraightDepth = straightEndX - (-hx - 1) + 0.5
  const arcFrontPath = []
  for (let step = 0; step <= 10; step += 1) {
    const angle = (step / 10) * (Math.PI / 2)
    const x = straightEndX + probeBend * Math.sin(angle)
    const z = -(hzd - probeInset) + probeBend - probeBend * Math.cos(angle)
    arcFrontPath.push(pt(x, -z))
  }
  const arcBackPath = []
  for (let step = 0; step <= 10; step += 1) {
    const angle = (step / 10) * (Math.PI / 2)
    const x = straightEndX + probeBend * Math.sin(angle)
    const z = (hzd - probeInset) - probeBend + probeBend * Math.cos(angle)
    arcBackPath.push(pt(x, -z))
  }

  // Lid clip tab silhouette (xy plane: X across, Y up from tab tip to plate bottom).
  const tabProfile = []
  {
    const halfBase = clipWidth / 2
    const halfTop = halfBase + Math.min(2.2, clipWidth * 0.3)
    const bottomR = Math.min(halfBase * 0.45, clipDrop * 0.35)
    const shoulderY = clipDrop * 0.55
    tabProfile.push([-halfBase + bottomR, 0], [halfBase - bottomR, 0])
    tabProfile.push(...arcPoints(halfBase - bottomR, bottomR, bottomR, -Math.PI / 2, 0, 8).map((p) => [p.x, p.y]))
    tabProfile.push([halfBase, shoulderY], [halfTop, plateBottom], [-halfTop, plateBottom], [-halfBase, shoulderY])
    tabProfile.push(...arcPoints(-halfBase + bottomR, bottomR, bottomR, Math.PI, Math.PI * 1.5, 8).map((p) => [p.x, p.y]))
    for (const point of tabProfile) point[0] += screwX
  }

  // --- Sketches -------------------------------------------------------------
  const sketches = [
    { id: 'sk-box-1', name: '01 Korpuss — galvenā kontūra', plane: 'xz', offset: XZ_GROUND, entities: [polyline(plan(bodyPlan))], dimensions: [] },
    { id: 'sk-box-2', name: '02 Korpuss — iekšējā kabata', plane: 'xz', offset: XZ_GROUND, entities: [polyline(plan(innerPlan))], dimensions: [] },
    { id: 'sk-box-3', name: '03 Korpuss — borta profils priekšā', plane: 'yz', offset: -hx - 1, entities: [polyline(side(airProfileFront))], dimensions: [] },
    { id: 'sk-box-4', name: '04 Korpuss — borta profils aizmugurē', plane: 'yz', offset: -hx - 1, entities: [polyline(side(airProfileBack))], dimensions: [] },
    { id: 'sk-box-5', name: '05 Korpuss — zondes sprauga priekšā', plane: 'yz', offset: -hx - 1, entities: [polyline(obroundYZ(probeZ, -(hzd - probeInset)))], dimensions: [] },
    { id: 'sk-box-6', name: '06 Korpuss — zondes sprauga aizmugurē', plane: 'yz', offset: -hx - 1, entities: [polyline(obroundYZ(probeZ, hzd - probeInset))], dimensions: [] },
    { id: 'sk-box-7', name: '07 Korpuss — zondes līkums priekšā', plane: 'xz', offset: XZ_GROUND + probeZ, entities: [polyline(arcFrontPath, false), polyline(obroundProfileXZ())], dimensions: [] },
    { id: 'sk-box-8', name: '08 Korpuss — zondes līkums aizmugurē', plane: 'xz', offset: XZ_GROUND + probeZ, entities: [polyline(arcBackPath, false), polyline(obroundProfileXZ())], dimensions: [] },
    { id: 'sk-box-9', name: '09 Korpuss — vada caurums', plane: 'yz', offset: -hx - 1, entities: [circle(wireHeight, 0, wireHole / 2)], dimensions: [] },
    { id: 'sk-box-10', name: '10 Korpuss — barošanas caurums', plane: 'yz', offset: hx - 3, entities: [circle(powerHeight, -(hzd - powerOffset), powerHole / 2)], dimensions: [] },
    { id: 'sk-box-11', name: '11 Korpuss — skrūvju caurums priekšā', plane: 'xy', offset: -hz - 1, entities: [circle(screwX, screwHeight, screwHole / 2)], dimensions: [] },
    { id: 'sk-box-12', name: '12 Korpuss — skrūvju caurums aizmugurē', plane: 'xy', offset: hz - 3, entities: [circle(screwX, screwHeight, screwHole / 2)], dimensions: [] },
    { id: 'sk-box-13', name: '13 Korpuss — ogee līkne', plane: 'yz', offset: -hx, entities: [polyline(side(ogee), false)], dimensions: [] },
    { id: 'sk-box-14', name: '14 Korpuss — zondes līkuma ceļš', plane: 'xz', offset: XZ_GROUND + probeZ, entities: [polyline(arcFrontPath, false)], dimensions: [] },
    { id: 'sk-box-15', name: '15 Vāciņš — plāksne', plane: 'xz', offset: XZ_GROUND, entities: [polyline(plan(roundedRect(0, 0, length, width, cornerRadius, 5)))], dimensions: [] },
    { id: 'sk-box-16', name: '16 Vāciņš — lūpas gredzens', plane: 'xz', offset: XZ_GROUND, entities: [
      polyline(plan(roundedRect(0, 0, length - 2 * lipInset, width - 2 * lipInset, Math.max(0.2, cornerRadius - lipInset), 5))),
      polyline(plan(roundedRect(0, 0, length - 2 * lipInset - 2 * lipThickness, width - 2 * lipInset - 2 * lipThickness, Math.max(0.1, cornerRadius - lipInset - lipThickness), 5).reverse())),
    ], dimensions: [] },
    { id: 'sk-box-17', name: '17 Vāciņš — fiksatora profils', plane: 'xy', offset: 0, entities: [polyline(front(tabProfile))], dimensions: [] },
    { id: 'sk-box-18', name: '18 Vāciņš — fiksators priekšā', plane: 'xy', offset: -lipFaceZ, entities: [polyline(front(tabProfile))], dimensions: [] },
    { id: 'sk-box-19', name: '19 Vāciņš — fiksators aizmugurē', plane: 'xy', offset: lipFaceZ - clipThickness, entities: [polyline(front(tabProfile))], dimensions: [] },
    { id: 'sk-box-20', name: '20 Vāciņš — fiksatoru caurums', plane: 'xy', offset: -hz - 2, entities: [circle(screwX, clipHoleY, clipHole / 2)], dimensions: [] },
    { id: 'sk-box-21', name: '21 Vāciņš — pogas caurums', plane: 'xz', offset: XZ_GROUND + plateBottom - 1, entities: [circle(hx - buttonInset, -(hz - buttonInset), buttonHole / 2)], dimensions: [] },
    { id: 'sk-box-22', name: '22 Vāciņš — lūpas ārējā kontūra', plane: 'xz', offset: XZ_GROUND, entities: [polyline(plan(roundedRect(0, 0, length - 2 * lipInset, width - 2 * lipInset, Math.max(0.2, cornerRadius - lipInset), 5)))], dimensions: [] },
    { id: 'sk-box-23', name: '23 Vāciņš — lūpas iekšējā kontūra', plane: 'xz', offset: XZ_GROUND, entities: [polyline(plan(roundedRect(0, 0, length - 2 * lipInset - 2 * lipThickness, width - 2 * lipInset - 2 * lipThickness, Math.max(0.1, cornerRadius - lipInset - lipThickness), 5).reverse()))], dimensions: [] },
    { id: 'sk-box-24', name: '24 Vāciņš — fiksatora ass', plane: 'xy', offset: -lipFaceZ, entities: [polyline([pt(screwX, -2), pt(screwX, plateBottom + 2)], false)], dimensions: [] },
  ]
  const sketchById = Object.fromEntries(sketches.map((entry) => [entry.id, entry]))

  // --- 1. Body and lid: same clean parametric solids as the Part Builder ----
  // Rounded outer rims (R3) and vertical corners, smooth lobe profile, closed
  // single-shell meshes, already welded and checked by repairForExport.
  const body = buildPrintedBox({}, 'body')
  console.log('body', bounds(body))
  const lid = buildPrintedBox({}, 'lid')
  console.log('lid', bounds(lid))

  // --- 2. Mesh records in scene units (1 unit = 25 mm) ----------------------
  const bodyScene = toScene(body)
  const lidScene = toScene(lid)
  const lidOffset = printedBoxMounts({}).lidOffsetY

  // --- Mesh records ---------------------------------------------------------
  const mesh = (id, name, geometry, positionMm, sketchId, color, sketchSource) => ({
    id,
    name,
    visible: true,
    position: positionMm.map((value) => +(value / MM).toFixed(6)),
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    geometry: geometryToSaved(geometry),
    color,
    material: 'plastic',
    sketchSource: {
      id: sketchId,
      symmetric: false,
      axis: 'y',
      ...sketchSource,
    },
  })
  const extrudeSource = (sketchId, depth, start = 0) => ({ operation: 'extrude', depth, start, angle: 360 })
  const meshes = [
    mesh('33333333-3333-4333-8333-333333333301', 'Korpuss', bodyScene, [0, 0, 0], 'sk-box-1', '#4f8fd6', extrudeSource('sk-box-1', height, 0)),
    mesh('33333333-3333-4333-8333-333333333302', 'Vāciņš', lidScene, [0, lidOffset, 0], 'sk-box-15', '#4f8fd6', extrudeSource('sk-box-15', lidThickness, plateBottom)),
  ]

  const templatePart = JSON.parse(readFileSync(join(root, 'demo', 'Kastite_ar_vacinu.symcad'), 'utf8')).part
  const document = {
    format: 'symcad',
    version: 2,
    name: 'Kastīte ar vāciņu — zenera diodes testeris',
    part: templatePart,
    sketches,
    meshes,
    partVisible: false,
    savedAt: new Date().toISOString(),
    appVersion: '0.13.75',
  }
  const outPath = join(root, 'demo', 'Kastite_ar_vacinu.symcad')
  writeFileSync(outPath, JSON.stringify(document))
  console.log(`wrote ${outPath} (${JSON.stringify(document).length} bytes)`)
  console.log('sketches:', sketches.length, 'meshes:', meshes.map((entry) => entry.name))
} finally {
  await server.close()
}
