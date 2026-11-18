import { Mesh } from 'three'
import { booleanMeshes } from '../../mesh/boolean'
import { createMeshFromGeometry, exportObjText, exportStlBase64, fromBase64, geometryToSaved, meshFormat, meshToBase64, parseMeshFile, savedToGeometry, toBase64 } from '../../mesh/meshIo'
import { exportPlyText, parsePly } from '../../mesh/ply'
import { defaultPart, parseSymCadDocument } from '../../geometry/model'
import { box, check, near, vertexCount, volumeOf, type SelfTestCase } from '../kit'

const solids = () => {
  const a = createMeshFromGeometry('A', box(30, 20, 20))
  const b = createMeshFromGeometry('B', box(30, 20, 20))
  b.position = [10, 0, 0]
  return [a, b]
}

const documentOf = (meshes: unknown[] = []) => JSON.stringify({ format: 'symcad', version: 1, name: 'Tests', part: defaultPart, sketches: [], meshes })

const ioCases: SelfTestCase[] = [
  {
    group: 'Faili un tīkli',
    name: 'Būla savienošana (union)',
    run: () => {
      const geometry = booleanMeshes(solids(), 'union')
      check(!!geometry, 'savienojums izveidojās')
      return check(volumeOf(geometry!) > volumeOf(box(30, 20, 20)) * 1.2, `tilpums ${volumeOf(geometry!).toFixed(0)} mm³`)
    },
  },
  {
    group: 'Faili un tīkli',
    name: 'Būla atņemšana (cut)',
    run: () => {
      const geometry = booleanMeshes(solids(), 'cut')
      check(!!geometry, 'atņemšana izveidojās')
      return check(volumeOf(geometry!) < volumeOf(box(30, 20, 20)), `tilpums ${volumeOf(geometry!).toFixed(0)} mm³`)
    },
  },
  {
    group: 'Faili un tīkli',
    name: 'Būla krustojums (intersect)',
    run: () => {
      const geometry = booleanMeshes(solids(), 'intersect')
      check(!!geometry, 'krustojums izveidojās')
      return check(volumeOf(geometry!) > 0 && volumeOf(geometry!) < volumeOf(box(30, 20, 20)), `tilpums ${volumeOf(geometry!).toFixed(0)} mm³`)
    },
  },
  {
    group: 'Faili un tīkli',
    name: 'STL eksports',
    run: () => {
      const base64 = exportStlBase64([new Mesh(box())])
      const bytes = fromBase64(base64)
      return check(bytes.length > 84, `STL ${bytes.length} baiti`)
    },
  },
  {
    group: 'Faili un tīkli',
    name: 'OBJ eksports',
    run: () => {
      const text = exportObjText([new Mesh(box())])
      check(/^v /m.test(text), 'OBJ satur virsotnes')
      return check((text.match(/^f /gm) ?? []).length > 0, 'OBJ satur skaldnes')
    },
  },
  {
    group: 'Faili un tīkli',
    name: 'Tīkla formāta atpazīšana',
    run: () => {
      check(meshFormat('detala.stl') === 'stl', 'STL atpazīts')
      check(meshFormat('detala.obj') === 'obj', 'OBJ atpazīts')
      return check(meshFormat('detala.txt') === undefined, 'cits formāts noraidīts')
    },
  },
  {
    group: 'Faili un tīkli',
    name: 'STL ielāde no baitiem',
    run: () => {
      const bytes = fromBase64(exportStlBase64([new Mesh(box())]))
      const geometry = parseMeshFile('kaste.stl', bytes)
      return check(vertexCount(geometry) > 0, `ielādētas ${vertexCount(geometry)} virsotnes`)
    },
  },
  {
    group: 'Faili un tīkli',
    name: 'Bāzes64 apļveida ceļš',
    run: () => {
      const source = new Uint8Array([1, 2, 3, 4, 5, 250])
      const restored = fromBase64(toBase64(source.buffer))
      return check(restored.length === source.length && restored.every((value, index) => value === source[index]), 'baiti atgriežas nemainīti')
    },
  },
  {
    group: 'Faili un tīkli',
    name: 'Ģeometrijas saglabāšana un atjaunošana',
    run: () => {
      const geometry = box()
      const saved = geometryToSaved(geometry)
      const restored = savedToGeometry(saved)
      check(!!restored, 'ģeometrija atjaunojās')
      return check(vertexCount(restored!) === vertexCount(geometry), `${vertexCount(geometry)} virsotnes saglabātas`)
    },
  },
  {
    group: 'Faili un tīkli',
    name: 'Tīkla bāzes64 izmērs',
    run: () => {
      const mesh = createMeshFromGeometry('A', box())
      const text = meshToBase64(mesh)
      return check(text.length > 100, `tīkls kodēts ${text.length} zīmēs`)
    },
  },
  {
    group: 'Dokuments',
    name: 'Nederīgs dokuments tiek noraidīts',
    run: () => {
      const rejected = [{ format: 'cits', version: 1 }, { format: 'symcad', version: 99 }, { nekas: true }].every((payload) => {
        try {
          parseSymCadDocument(JSON.stringify(payload))
          return false
        } catch {
          return true
        }
      })
      return check(rejected, 'sveši/vecāki faili netiek atvērti', 'nederīgs dokuments tika pieņemts')
    },
  },
  {
    group: 'Dokuments',
    name: 'Tukšs dokuments atveras',
    run: () => {
      const doc = parseSymCadDocument(documentOf())
      return check(doc.meshes?.length === 0 && doc.format === 'symcad', 'dokuments bez detaļām ir derīgs')
    },
  },
  {
    group: 'Faili',
    name: 'PLY eksports un imports saglabā visas virsotnes',
    run: () => {
      const mesh = new Mesh(box(30, 20, 20))
      mesh.updateMatrixWorld(true)
      const text = exportPlyText([mesh])
      const declaredVertices = Number(text.match(/element vertex (\d+)/)?.[1] ?? 0)
      const declaredFaces = Number(text.match(/element face (\d+)/)?.[1] ?? 0)
      const parsed = parsePly(new TextEncoder().encode(text))
      // The importer expands the index buffer, so triangles are the stable
      // figure to compare: a box exports 12 faces and must come back as 36
      // vertices, i.e. 12 triangles again.
      const triangles = parsed.getAttribute('position').count / 3
      check(meshFormat('part.ply') === 'ply', 'PLY atpazīts pēc paplašinājuma')
      check(declaredVertices > 0 && declaredFaces > 0, 'PLY satur virsotnes un skaldnes')
      return check(
        triangles === declaredFaces,
        `${declaredVertices} virsotnes, ${declaredFaces} skaldnes importētas atpakaļ`,
        `PLY cikls pazaudēja skaldnes: ${declaredFaces} → ${triangles}`,
      )
    },
  },
  {
    group: 'Faili',
    name: 'Bināro PLY failu var nolasīt',
    run: () => {
      const header = new TextEncoder().encode('ply\nformat binary_little_endian 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nelement face 1\nproperty list uchar int vertex_indices\nend_header\n')
      const vertices = new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0])
      const face = new Uint8Array(13)
      face[0] = 3
      const view = new DataView(face.buffer)
      view.setInt32(1, 0, true)
      view.setInt32(5, 1, true)
      view.setInt32(9, 2, true)
      const bytes = new Uint8Array(header.length + vertices.byteLength + face.byteLength)
      bytes.set(header, 0)
      bytes.set(new Uint8Array(vertices.buffer), header.length)
      bytes.set(face, header.length + vertices.byteLength)
      const geometry = parsePly(bytes)
      const position = geometry.getAttribute('position')
      return check(position.count === 3, `binārais PLY deva ${position.count / 3} trijstūri`)
    },
  },
  {
    group: 'Dokuments',
    name: 'Detaļas izmēri saglabājas',
    run: () => {
      const doc = parseSymCadDocument(documentOf())
      const expected = [defaultPart.width, defaultPart.depth, defaultPart.height].map((value) => Number(value))
      const actual = [doc.part.width, doc.part.depth, doc.part.height]
      return check(actual.every((value, index) => near(value, expected[index])), `W${actual[0]} × D${actual[1]} × H${actual[2]} mm`)
    },
  },
]

export default ioCases
