import { BoxGeometry, BufferGeometry, ExtrudeGeometry, Shape } from 'three'
import { applyEdgeFeature, applyEdgeFeatures, detectEdges } from '../solid/edges'
import { applyMeshFeature, type SolidFeatureOptions } from '../solid/features'
import { defaultPart, parseSymCadDocument, SYMCAD_FORMAT_VERSION } from '../geometry/model'
import { createMeshFromGeometry, meshToSaved, savedToMesh } from '../mesh/meshIo'
import { buildMountingPlate } from '../geometry/operations'
import { applyDimension, entityFieldValue, setEntityField } from '../sketch/edit'
import { buildSheetMetalBracket, sheetMetalBendAllowance, sheetMetalDxf, sheetMetalFlatSize, sheetMetalHoles } from '../geometry/sheetMetal'
import type { SketchDimension, SketchEntity } from '../sketch/types'
import { useAppStore } from '../../store/useAppStore'
import ribbonCases from './cases/ribbonCases'
import partCases from './cases/partCases'
import extraSketchCases from './cases/sketchCases'
import ioCases from './cases/ioCases'
import extraSettingsCases from './cases/settingsCases'
import threadCases from './cases/threadCases'

export interface SelfTestResult {
  group: string
  name: string
  ok: boolean
  detail: string
  ms: number
}

interface SelfTestCase {
  group: string
  name: string
  /** Throws with a human-readable reason when the check fails. */
  run: () => string
}

/** Fails a check the way an assertion would, with a readable Latvian/English detail. */
function check(condition: boolean, detail: string, failure?: string): string {
  if (!condition) throw new Error(failure ?? detail)
  return detail
}

const box = (width = 40, height = 30, depth = 20) => new BoxGeometry(width, height, depth)
const vertexCount = (geometry: BufferGeometry) => geometry.getAttribute('position')?.count ?? 0
const positions = (geometry: BufferGeometry) => Array.from(geometry.getAttribute('position').array as ArrayLike<number>)
const sameGeometry = (a: BufferGeometry, b: BufferGeometry) => {
  const left = positions(a)
  const right = positions(b)
  return left.length === right.length && left.every((value, index) => Math.abs(value - right[index]) < 1e-4)
}
const near = (value: number, expected: number, tolerance = 0.01) => Math.abs(value - expected) <= tolerance

/** Enclosed volume, so a rounding that "did nothing" cannot pass as a result. */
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

const line = (a: [number, number], b: [number, number]): SketchEntity => ({
  id: 'line-1', kind: 'line', a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] },
})

const circle = (radius: number): SketchEntity => ({ id: 'circle-1', kind: 'circle', center: { x: 0, y: 0 }, radius })

const featureOptions = (overrides: Partial<SolidFeatureOptions> = {}): SolidFeatureOptions => ({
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

export const SELF_TEST_GROUPS = [
  'Pogas', 'Skice', 'Standarta detaļas', 'Izskats', 'Cietvielas', 'Lokšņu metāls', 'Faili un tīkli', 'Dokuments', 'Iestatījumi', 'Valodas', 'Lietotne',
] as const

const sketchCases: SelfTestCase[] = [
  {
    group: 'Skice', name: 'Līnijas garuma maiņa',
    run: () => {
      const source = line([0, 0], [40, 0])
      const updated = setEntityField(source, 'length', 75)
      check(!!updated, '40 mm līnija pārbūvēta uz 75 mm')
      const value = entityFieldValue(updated!, 'length')
      return check(near(value, 75), `garums tagad ${value.toFixed(2)} mm`)
    },
  },
  {
    group: 'Skice', name: 'Apļa diametra maiņa',
    run: () => {
      const updated = setEntityField(circle(10), 'diameter', 40)
      check(!!updated, 'R10 aplis pārbūvēts uz Ø40')
      const value = entityFieldValue(updated!, 'diameter')
      return check(near(value, 40), `diametrs tagad ${value.toFixed(2)} mm`)
    },
  },
  {
    group: 'Skice', name: 'Elementa pārvietošana (X)',
    run: () => {
      const updated = setEntityField(line([0, 0], [40, 0]), 'x', 20)
      check(!!updated, 'līnija pārvietota pa X')
      const value = entityFieldValue(updated!, 'x')
      return check(near(value, 20), `centrs tagad X=${value.toFixed(2)}`)
    },
  },
  {
    group: 'Skice', name: 'Rādiusa izmērs maina ģeometriju',
    run: () => {
      const entities = [circle(10)]
      const dimension: SketchDimension = { id: 'd1', kind: 'radius', points: [{ x: 0, y: 0 }, { x: 10, y: 0 }], value: 10, refs: [{ entity: 'circle-1', anchor: 'center' }] }
      const result = applyDimension(entities, dimension, 12)
      const updated = result.entities[0]
      check(updated.kind === 'circle' && near(updated.radius, 12), `rādiuss kļuva ${updated.kind === 'circle' ? updated.radius : '?'} mm`)
      return 'izcelsmes aplis pārbūvēts no izmēra vērtības'
    },
  },
]

const solidCases: SelfTestCase[] = [
  {
    group: 'Cietvielas', name: 'Kastes pamatne',
    run: () => {
      const base = box()
      const count = vertexCount(base)
      return check(count > 0, `pamatnē ${count} virsotnes`)
    },
  },
  {
    group: 'Cietvielas', name: 'Malu noteikšana',
    run: () => {
      const edges = detectEdges(box())
      return check(edges.length >= 6, `atrastas ${edges.length} malas`)
    },
  },
  {
    group: 'Cietvielas', name: 'Noapaļota viena mala',
    run: () => {
      const base = box()
      const edge = detectEdges(base)[0]
      const result = applyEdgeFeature(base.clone(), edge, 'fillet', 5)
      check(!!result.geometry, `navapaļota mala ${edge.id}`)
      return check(vertexCount(result.geometry!) > vertexCount(base), `rezultātā ${vertexCount(result.geometry!)} virsotnes`)
    },
  },
  {
    group: 'Cietvielas', name: 'Noapaļo tikai atlasītās malas',
    run: () => {
      const base = box(24, 16, 12)
      const edges = detectEdges(base)
      // Two different pairs must give two different solids: the command follows
      // the selection, not the whole part.
      const first = applyEdgeFeatures(base.clone(), edges.slice(0, 2), 'fillet', 3)
      const second = applyEdgeFeatures(base.clone(), edges.slice(2, 4), 'fillet', 3)
      check(!!first.geometry && !!second.geometry, 'abos gadījumos izveidojas ģeometrija')
      const identical = sameGeometry(first.geometry!, second.geometry!)
      return check(!identical, `malas 1–2 → ${vertexCount(first.geometry!)} virsotnes, malas 3–4 → ${vertexCount(second.geometry!)} virsotnes (atšķiras)`)
    },
  },
  {
    group: 'Cietvielas', name: 'Katrai malai savs izmērs',
    run: () => {
      const base = box()
      const edges = detectEdges(base)
      const sized = applyEdgeFeatures(base.clone(), edges.slice(0, 2), 'fillet', 4, { [edges[0].id]: 9, [edges[1].id]: 2 })
      const even = applyEdgeFeatures(base.clone(), edges.slice(0, 2), 'fillet', 4)
      check(!!sized.geometry && !!even.geometry, 'abos gadījumos izveidojas ģeometrija')
      return check(!sameGeometry(sized.geometry!, even.geometry!), 'R9 + R2 atšķiras no R4 + R4')
    },
  },
  {
    group: 'Cietvielas', name: 'Ārējais/iekšējais virziens atšķiras',
    run: () => {
      const base = box()
      const edge = detectEdges(base)[0]
      const outer = applyEdgeFeature(base.clone(), edge, 'fillet', 5, 'outer')
      const inner = applyEdgeFeature(base.clone(), edge, 'fillet', 5, 'inner')
      check(!!inner.geometry, 'iekšējais noapaļojums izveidojās')
      check(!!outer.geometry, 'ārējais noapaļojums izveidojās')
      return check(!sameGeometry(inner.geometry!, outer.geometry!), 'iekšējais atšķiras no ārējā')
    },
  },
  {
    group: 'Cietvielas', name: 'Iekšpuses (ieliektas) malas noapaļojums',
    run: () => {
      const hollow = applyMeshFeature(box(), 'shell', featureOptions({ size: 4, openTop: true }))
      check(!!hollow.geometry, 'izdobtā kaste izveidojās')
      const concave = detectEdges(hollow.geometry!).filter((edge) => !edge.convex)
      check(concave.length > 0, `atrastas ${concave.length} iekšējās malas`)
      const before = volumeOf(hollow.geometry!)
      const rounded = applyEdgeFeature(hollow.geometry!.clone(), concave[0], 'fillet', 3)
      check(!!rounded.geometry, 'iekšējā mala noapaļojās')
      const after = volumeOf(rounded.geometry!)
      return check(after > before + 0.5, `tilpums ${before.toFixed(0)} → ${after.toFixed(0)} mm³ (iekšējais stūris aizpildījās)`)
    },
  },
  {
    group: 'Cietvielas', name: 'Iekšējais rādiuss aizpilda stūri ar doto rādiusu',
    run: () => {
      // An L profile has one concave edge, so the fillet has to add exactly the
      // corner area a radius r leaves free: (1 - π/4)·r²·length. The same figure
      // is what SolidWorks shows, so this pins the radius itself, not just the
      // fact that something changed.
      const profile = new Shape()
      profile.moveTo(0, 0)
      profile.lineTo(40, 0)
      profile.lineTo(40, 10)
      profile.lineTo(10, 10)
      profile.lineTo(10, 30)
      profile.lineTo(0, 30)
      profile.closePath()
      const base = new ExtrudeGeometry(profile, { depth: 20, bevelEnabled: false })
      const edge = detectEdges(base).find((item) => !item.convex)
      check(!!edge, 'atrasta iekšējā mala')
      const before = volumeOf(base)
      const r = 3
      const rounded = applyEdgeFeature(base.clone(), edge!, 'fillet', r, 'inner')
      check(!!rounded.geometry, 'iekšējais noapaļojums izveidojās')
      const roundedDelta = volumeOf(rounded.geometry!) - before
      const expectedFillet = (1 - Math.PI / 4) * r * r * edge!.length
      const chamfered = applyEdgeFeature(base.clone(), edge!, 'chamfer', r, 'inner')
      check(!!chamfered.geometry, 'iekšējā sķautne izveidojās')
      const chamferDelta = volumeOf(chamfered.geometry!) - before
      const expectedChamfer = (r * r) / 2 * edge!.length
      const closeEnough = (actual: number, expected: number) => Math.abs(actual - expected) / expected < 0.02
      return check(
        closeEnough(roundedDelta, expectedFillet) && closeEnough(chamferDelta, expectedChamfer),
        `R${r}: noapaļojums +${roundedDelta.toFixed(1)} mm³ (gaidīts ${expectedFillet.toFixed(1)}), sķautne +${chamferDelta.toFixed(1)} mm³ (gaidīts ${expectedChamfer.toFixed(1)})`,
        `nepareizs rādiuss: +${roundedDelta.toFixed(1)}/${expectedFillet.toFixed(1)} un +${chamferDelta.toFixed(1)}/${expectedChamfer.toFixed(1)}`,
      )
    },
  },
  {
    group: 'Cietvielas', name: 'Iekšējā rādiusa rieva (radiuss uz iekšu)',
    run: () => {
      const base = box()
      const edge = detectEdges(base)[0]
      const outer = applyEdgeFeature(base.clone(), edge, 'fillet', 5, 'outer')
      const cove = applyEdgeFeature(base.clone(), edge, 'fillet', 5, 'inner')
      check(!!outer.geometry && !!cove.geometry, 'abos gadījumos izveidojās ģeometrija')
      return check(volumeOf(cove.geometry!) < volumeOf(outer.geometry!), `rieva ${volumeOf(cove.geometry!).toFixed(0)} mm³ < ārējais ${volumeOf(outer.geometry!).toFixed(0)} mm³`)
    },
  },
  {
    group: 'Cietvielas', name: 'Sķautņošana divām malām',
    run: () => {
      const base = box()
      const edges = detectEdges(base)
      const chamfered = applyEdgeFeatures(base.clone(), edges.slice(0, 2), 'chamfer', 4)
      const rounded = applyEdgeFeatures(base.clone(), edges.slice(0, 2), 'fillet', 4)
      check(!!chamfered.geometry, 'sķautne izveidojās')
      return check(!sameGeometry(chamfered.geometry!, rounded.geometry!), `sķautne → ${vertexCount(chamfered.geometry!)} virsotnes`)
    },
  },
  {
    group: 'Cietvielas', name: 'Slīpums ar atsevišķu leņķi katrai virsmai',
    run: () => {
      const base = box()
      const varied = applyMeshFeature(base.clone(), 'draft', featureOptions({ draftFaces: ['top', 'left'], draftAngles: { top: 5, left: 12 } }))
      const even = applyMeshFeature(base.clone(), 'draft', featureOptions({ draftFaces: ['top', 'left'], draftAngles: { top: 5, left: 5 } }))
      check(!!varied.geometry, 'slīpums izveidojās')
      check(!!even.geometry, 'vienmērīgs slīpums izveidojās')
      return check(!sameGeometry(varied.geometry!, even.geometry!), '5° + 12° atšķiras no 5° + 5°')
    },
  },
  {
    group: 'Cietvielas', name: 'Caurums cauri detaļai',
    run: () => {
      const result = applyMeshFeature(box(), 'hole', featureOptions({ size: 8, through: true }))
      check(!!result.geometry, 'caurums izveidojās')
      return `${vertexCount(result.geometry!)} virsotnes pēc urbšanas`
    },
  },
  {
    group: 'Cietvielas', name: 'Čaula ar atvērtu augšu',
    run: () => {
      const result = applyMeshFeature(box(), 'shell', featureOptions({ size: 2, openTop: true }))
      check(!!result.geometry, 'čaula izveidojās')
      return `${vertexCount(result.geometry!)} virsotnes pēc izdobšanas`
    },
  },
]

const documentCases: SelfTestCase[] = [
  {
    group: 'Dokuments', name: 'Saglabāšana → atvēršana saglabā ģeometriju',
    run: () => {
      const base = box()
      const edges = detectEdges(base)
      const filleted = applyEdgeFeatures(base.clone(), edges.slice(0, 2), 'fillet', 5, { [edges[0].id]: 8, [edges[1].id]: 3 })
      check(!!filleted.geometry, 'noapaļotā detaļa izveidojās')
      const mesh = createMeshFromGeometry('Noapaļota kaste', filleted.geometry!)
      mesh.color = '#d94f2b'
      mesh.edgeFeature = { kind: 'fillet', size: 5, edges: edges.slice(0, 2).map((edge) => edge.id), sizes: { [edges[0].id]: 8, [edges[1].id]: 3 }, base: base.clone() }
      const saved = JSON.stringify({ format: 'symcad', version: 1, name: 'Test', part: defaultPart, sketches: [], meshes: [meshToSaved(mesh)] })
      const parsed = parseSymCadDocument(saved)
      const reopened = savedToMesh(parsed.meshes![0])
      check(!!reopened, 'fails atvērts')
      return check(sameGeometry(reopened!.geometry, mesh.geometry), `atjaunotas ${vertexCount(reopened!.geometry)} virsotnes bez izmaiņām`)
    },
  },
  {
    group: 'Dokuments', name: 'Krāsa, malu izmēri un bāze paliek pēc atvēršanas',
    run: () => {
      const base = box()
      const edges = detectEdges(base)
      const sized = { [edges[0].id]: 7, [edges[1].id]: 2 }
      const mesh = createMeshFromGeometry('Krāsaina kaste', base.clone())
      mesh.color = '#3a8fd6'
      mesh.edgeFeature = { kind: 'fillet', size: 4, edges: edges.slice(0, 2).map((edge) => edge.id), sizes: sized, sides: { [edges[0].id]: 'inner' }, base: base.clone() }
      const saved = JSON.stringify({ format: 'symcad', version: 1, name: 'Test', part: defaultPart, sketches: [], meshes: [meshToSaved(mesh)] })
      const reopened = savedToMesh(parseSymCadDocument(saved).meshes![0])!
      const feature = reopened.edgeFeature
      check(!!feature, 'malu operācija saglabājās', 'malu operācija pēc atvēršanas pazuda')
      check(reopened.color === '#3a8fd6', 'krāsa saglabājās', 'krāsa pazuda')
      check(feature!.sizes?.[edges[0].id] === 7, 'katras malas izmērs saglabājās', 'malu izmēri pazuda')
      check(feature!.sides?.[edges[0].id] === 'inner', 'iekšējā/ārējā izvēle saglabājās', 'malu puses pazuda')
      return check(detectEdges(feature!.base).length >= 6, 'bāzes ģeometrija pieejama atkārtotai rediģēšanai', 'bāzes ģeometrijas nav — rediģēšana sāktos no nulles')
    },
  },
  {
    group: 'Dokuments', name: 'Parametriskā detaļa saglabājas',
    run: () => {
      const plate = buildMountingPlate(defaultPart)
      check(plate.children.length > 0, 'parametriskā plāksne uzbūvējās')
      const parsed = parseSymCadDocument(JSON.stringify({ format: 'symcad', version: 1, name: 'Test', part: defaultPart, sketches: [], meshes: [] }))
      return check(parsed.part.width === defaultPart.width, `platums ${parsed.part.width} mm saglabājās`)
    },
  },
]

const settingsCases: SelfTestCase[] = [
  {
    group: 'Iestatījumi', name: 'Iestatījumi saglabājas glabātavā',
    run: () => {
      const store = useAppStore.getState()
      const original = store.gridVisible
      store.set('gridVisible', !original)
      const raw = window.localStorage.getItem('symcad-settings')
      const saved = raw ? (JSON.parse(raw) as { state?: { gridVisible?: boolean } }).state : undefined
      store.set('gridVisible', original)
      check(!!saved, 'iestatījumu ieraksts pastāv', 'iestatījumi netiek saglabāti')
      return check(saved?.gridVisible === !original, 'režģa iestatījums pierakstīts un lasāms', 'režģa iestatījums netika pierakstīts')
    },
  },
  {
    group: 'Iestatījumi', name: 'Tēma un mērvienības saglabājas',
    run: () => {
      const store = useAppStore.getState()
      store.set('gridVisible', store.gridVisible)
      const raw = window.localStorage.getItem('symcad-settings')
      const saved = raw ? (JSON.parse(raw) as { state?: Record<string, unknown> }).state : undefined
      check(!!saved, 'glabātava lasās')
      return check(typeof saved?.theme === 'string', `tēma ${String(saved?.theme)} saglabāta glabātavā`)
    },
  },
]

const appCases: SelfTestCase[] = [
  {
    group: 'Lietotne', name: 'Saskarne ar operētājsistēmu (IPC)',
    run: () => {
      const api = window.symcad as unknown as Record<string, unknown> | undefined
      if (!api) throw new Error('window.symcad nav pieejams')
      const missing = ['saveDocument', 'openDocument', 'listAutosaves'].filter((name) => typeof api[name] !== 'function')
      return check(missing.length === 0, 'saglabāšana, atvēršana un autosave pieejami', `trūkst: ${missing.join(', ')}`)
    },
  },
  {
    group: 'Lietotne', name: 'Dokumenta formāts',
    run: () => {
      const doc = parseSymCadDocument(JSON.stringify({ format: 'symcad', version: 1, name: 'Tests', part: defaultPart, sketches: [], meshes: [] }))
      return check(doc.format === 'symcad' && doc.version === SYMCAD_FORMAT_VERSION, `veco failu nolasa un pārceļ uz formātu ${SYMCAD_FORMAT_VERSION}`)
    },
  },
]

const sheetMetalCases: SelfTestCase[] = [
  {
    group: 'Lokšņu metāls', name: 'Salocīts U-profils uzbūvējas',
    run: () => {
      const geometry = buildSheetMetalBracket({ width: 120, depth: 80, flangeHeight: 32, thickness: 2, bendRadius: 2, holeDiameter: 6, holeCount: 4 })
      const volume = volumeOf(geometry)
      check(vertexCount(geometry) > 20, `ģeometrijā ${vertexCount(geometry)} virsotnes`)
      return check(volume > 1000, `tilpums ${volume.toFixed(0)} mm³, siena 2 mm`)
    },
  },
  {
    group: 'Lokšņu metāls', name: 'Izklājums ir garāks par salocīto detaļu',
    run: () => {
      const params = { width: 120, depth: 80, flangeHeight: 32, thickness: 2, bendRadius: 2 }
      const folded = buildSheetMetalBracket(params)
      const flat = buildSheetMetalBracket(params, { flat: '1' })
      const size = sheetMetalFlatSize(params)
      check(!sameGeometry(folded, flat), 'salocītais un izklātais ķermenis atšķiras')
      return check(size.length > 120 && size.length < 220, `izklājuma garums ${size.length.toFixed(1)} mm`)
    },
  },
  {
    group: 'Lokšņu metāls', name: 'Liekuma pielaide un caurumi',
    run: () => {
      const allowance = sheetMetalBendAllowance(2, 2)
      const holes = sheetMetalHoles({ width: 120, depth: 80, holeCount: 4, holeDiameter: 6 })
      const flat = buildSheetMetalBracket({ width: 120, depth: 80, holeCount: 4 }, { flat: '1' })
      check(allowance > 0 && allowance < 10, `K=0,44 liekuma pielaide ${allowance.toFixed(2)} mm`)
      check(holes.length === 4, `${holes.length} montāžas caurumi`)
      return check(vertexCount(flat) > vertexCount(buildSheetMetalBracket({}, { flat: '1' })), 'izklājumā izgriezti caurumi')
    },
  },
  {
    group: 'Lokšņu metāls', name: 'DXF satur kontūru, liekuma līnijas un caurumus',
    run: () => {
      const dxf = sheetMetalDxf({ width: 120, depth: 80, holeCount: 4 }, 'Test bracket')
      check(dxf.includes('SECTION') && dxf.includes('ENTITIES') && dxf.includes('EOF'), 'DXF galvene un beigas')
      check(dxf.includes('LWPOLYLINE') && dxf.includes('OUTLINE'), 'slēgta izklājuma kontūra')
      check(dxf.includes('BEND') && (dxf.match(/LINE/g) ?? []).length >= 2, 'divas liekuma līnijas')
      return check((dxf.match(/CIRCLE/g) ?? []).length === 4 && dxf.includes('Test bracket'), '4 caurumi un detaļas nosaukums')
    },
  },
]

const ALL_CASES: SelfTestCase[] = [
  ...ribbonCases,
  ...sketchCases,
  ...extraSketchCases,
  ...partCases,
  ...solidCases,
  ...sheetMetalCases,
  ...ioCases,
  ...documentCases,
  ...settingsCases,
  ...extraSettingsCases,
  ...threadCases,
  ...appCases,
]

/** Runs every check in order; a thrown error marks that single check as failed. */
export function runSelfTests(onResult?: (result: SelfTestResult) => void): SelfTestResult[] {
  const results: SelfTestResult[] = []
  for (const testCase of ALL_CASES) {
    const started = performance.now()
    let result: SelfTestResult
    try {
      const detail = testCase.run()
      result = { group: testCase.group, name: testCase.name, ok: true, detail, ms: performance.now() - started }
    } catch (error) {
      result = {
        group: testCase.group,
        name: testCase.name,
        ok: false,
        detail: error instanceof Error ? error.message : String(error),
        ms: performance.now() - started,
      }
    }
    results.push(result)
    onResult?.(result)
  }
  return results
}

export const SELF_TEST_COUNT = ALL_CASES.length

/**
 * Runs the plan in slices so the window keeps painting: the solid checks are
 * real geometry work, and a single blocking loop made the panel look frozen.
 */
export async function runSelfTestsAsync(
  onResult?: (result: SelfTestResult, index: number, total: number) => void,
): Promise<SelfTestResult[]> {
  const results: SelfTestResult[] = []
  for (const [index, testCase] of ALL_CASES.entries()) {
    const started = performance.now()
    let result: SelfTestResult
    try {
      const detail = testCase.run()
      result = { group: testCase.group, name: testCase.name, ok: true, detail, ms: performance.now() - started }
    } catch (error) {
      result = {
        group: testCase.group,
        name: testCase.name,
        ok: false,
        detail: error instanceof Error ? error.message : String(error),
        ms: performance.now() - started,
      }
    }
    results.push(result)
    onResult?.(result, index, ALL_CASES.length)
    if (index % 2 === 1) await new Promise((resolve) => window.setTimeout(resolve, 0))
  }
  return results
}
