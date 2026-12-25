import { Mesh, Object3D } from 'three'
import { MILLIMETRES_PER_UNIT } from './meshIo'
import { fileError } from '../../i18n/fileErrors'

/** Stored (uncompressed) ZIP entry writer, enough for an OPC 3MF package. */
interface ZipEntry {
  name: string
  data: Uint8Array
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let index = 0; index < 256; index += 1) {
    let value = index
    for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    table[index] = value >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (let index = 0; index < bytes.length; index += 1) crc = CRC_TABLE[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function zipStored(entries: ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder()
  const now = new Date()
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2)
  const dosDate = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()
  const chunks: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0

  for (const entry of entries) {
    const name = encoder.encode(entry.name)
    const crc = crc32(entry.data)
    const local = new Uint8Array(30 + name.length)
    const view = new DataView(local.buffer)
    view.setUint32(0, 0x04034b50, true)
    view.setUint16(4, 20, true)
    view.setUint16(6, 0x0800, true)
    view.setUint16(8, 0, true)
    view.setUint16(10, dosTime, true)
    view.setUint16(12, dosDate, true)
    view.setUint32(14, crc, true)
    view.setUint32(18, entry.data.length, true)
    view.setUint32(22, entry.data.length, true)
    view.setUint16(26, name.length, true)
    view.setUint16(28, 0, true)
    local.set(name, 30)

    const header = new Uint8Array(46 + name.length)
    const centralView = new DataView(header.buffer)
    centralView.setUint32(0, 0x02014b50, true)
    centralView.setUint16(4, 20, true)
    centralView.setUint16(6, 20, true)
    centralView.setUint16(8, 0x0800, true)
    centralView.setUint16(10, 0, true)
    centralView.setUint16(12, dosTime, true)
    centralView.setUint16(14, dosDate, true)
    centralView.setUint32(16, crc, true)
    centralView.setUint32(20, entry.data.length, true)
    centralView.setUint32(24, entry.data.length, true)
    centralView.setUint16(28, name.length, true)
    centralView.setUint16(30, 0, true)
    centralView.setUint16(32, 0, true)
    centralView.setUint16(34, 0, true)
    centralView.setUint16(36, 0, true)
    centralView.setUint32(38, 0, true)
    centralView.setUint32(42, offset, true)
    header.set(name, 46)

    chunks.push(local, entry.data)
    central.push(header)
    offset += local.length + entry.data.length
  }

  const centralOffset = offset
  let centralSize = 0
  for (const part of central) {
    chunks.push(part)
    centralSize += part.length
  }
  const eocd = new Uint8Array(22)
  const eocdView = new DataView(eocd.buffer)
  eocdView.setUint32(0, 0x06054b50, true)
  eocdView.setUint16(4, 0, true)
  eocdView.setUint16(6, 0, true)
  eocdView.setUint16(8, entries.length, true)
  eocdView.setUint16(10, entries.length, true)
  eocdView.setUint32(12, centralSize, true)
  eocdView.setUint32(16, centralOffset, true)
  eocdView.setUint16(20, 0, true)
  chunks.push(eocd)

  const output = new Uint8Array(offset + centralSize + eocd.length)
  let cursor = 0
  for (const part of chunks) {
    output.set(part, cursor)
    cursor += part.length
  }
  return output
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  const step = 0x8000
  for (let index = 0; index < bytes.length; index += step) {
    binary += String.fromCharCode(...bytes.subarray(index, index + step))
  }
  return btoa(binary)
}

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[char] ?? char))
}

/**
 * Export the scene as a 3MF package: millimetres, Z up, one mesh object per
 * part. The file is a ZIP with stored entries, so no compression library is
 * needed in the renderer.
 */
export function export3mfBase64(objects: Object3D[]): string {
  let objectId = 1
  const objectXml: string[] = []
  const buildItems: string[] = []
  for (const source of objects) {
    source.updateMatrixWorld(true)
    source.traverse((child) => {
      if (!(child instanceof Mesh)) return
      const geometry = child.geometry.clone()
      // Scene is Y up; 3MF is Z up. Print units are millimetres.
      geometry.applyMatrix4(child.matrixWorld)
      geometry.rotateX(Math.PI / 2)
      geometry.scale(MILLIMETRES_PER_UNIT, MILLIMETRES_PER_UNIT, MILLIMETRES_PER_UNIT)
      const nonIndexed = geometry.getIndex() ? geometry.toNonIndexed() : geometry
      const position = nonIndexed.getAttribute('position')
      if (!position || position.count < 3) return
      const meshVertices: string[] = []
      for (let index = 0; index < position.count; index += 1) {
        meshVertices.push(`<vertex x="${position.getX(index).toFixed(6)}" y="${position.getY(index).toFixed(6)}" z="${position.getZ(index).toFixed(6)}"/>`)
      }
      let meshTriangles = ''
      for (let index = 0; index + 2 < position.count; index += 3) {
        meshTriangles += `<triangle v1="${index}" v2="${index + 1}" v3="${index + 2}"/>`
      }
      if (!meshTriangles) return
      const id = objectId++
      objectXml.push(`<object id="${id}" type="model" name="${escapeXml(child.name || `Part ${id}`)}"><mesh><vertices>${meshVertices.join('')}</vertices><triangles>${meshTriangles}</triangles></mesh></object>`)
      buildItems.push(`<item objectid="${id}"/>`)
      geometry.dispose()
      nonIndexed.dispose()
    })
  }
  if (!buildItems.length) throw fileError('file_err_3mf_no_triangles')

  const model = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Application">SymCad</metadata><resources>${objectXml.join('')}</resources><build>${buildItems.join('')}</build></model>`
  const contentTypes = `<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`
  const rels = `<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`
  const encoder = new TextEncoder()
  const zip = zipStored([
    { name: '[Content_Types].xml', data: encoder.encode(contentTypes) },
    { name: '_rels/.rels', data: encoder.encode(rels) },
    { name: '3D/3dmodel.model', data: encoder.encode(model) },
  ])
  return toBase64(zip)
}
