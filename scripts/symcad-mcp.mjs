#!/usr/bin/env node
// Minimal, read-only MCP (Model Context Protocol) server for SymCad.
//
// It speaks JSON-RPC 2.0 over stdin/stdout (one JSON message per line), uses
// only Node built-ins and never touches the network. AI agents can list demo
// designs, inspect a .symcad document and check a mesh for export readiness.
//
//   node scripts/symcad-mcp.mjs
//
// Example MCP client configuration:
//   { "mcpServers": { "symcad": { "command": "node", "args": ["scripts/symcad-mcp.mjs"] } } }
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PACKAGE = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'))
const MM_PER_UNIT = 25

const TOOLS = [
  {
    name: 'list_designs',
    description: 'List the .symcad demo designs in the project demo folder with their mesh counts.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'inspect_design',
    description: 'Summarize a .symcad document inside the project folder: name, version, sketches, meshes and their sizes.',
    inputSchema: {
      type: 'object',
      properties: { path: { type: 'string', description: 'Path relative to the project folder, e.g. demo/Kastite_ar_vacinu.symcad' } },
      required: ['path'],
      additionalProperties: false,
    },
  },
  {
    name: 'check_mesh',
    description: 'Check saved meshes in a .symcad document for export readiness: open edges, non-manifold edges, degenerate triangles, bounding box and signed volume.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Path relative to the project folder.' },
        mesh: { type: 'string', description: 'Optional mesh name; all meshes are checked when omitted.' },
      },
      required: ['path'],
      additionalProperties: false,
    },
  },
]

function resolveProjectPath(input) {
  if (typeof input !== 'string' || !input.trim()) throw new Error('path is required')
  const resolved = resolve(ROOT, input)
  if (resolved !== ROOT && !resolved.startsWith(ROOT + sep)) throw new Error('path must be inside the SymCad project folder')
  if (extname(resolved).toLowerCase() !== '.symcad') throw new Error('only .symcad files can be read')
  return resolved
}

function readDesign(input) {
  const file = resolveProjectPath(input)
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch (error) {
    throw new Error(`cannot read ${input}: ${error.code ?? error.message}`)
  }
  let document
  try {
    document = JSON.parse(text)
  } catch {
    throw new Error(`${input} is not valid JSON`)
  }
  if (!document || typeof document !== 'object' || !Array.isArray(document.meshes)) {
    throw new Error(`${input} is not a SymCad document`)
  }
  return document
}

function decodeFloat32(base64) {
  const bytes = Buffer.from(base64, 'base64')
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
}

/** Decode an index buffer, trying 32-bit first and falling back to 16-bit. */
function decodeIndex(base64, vertexCount) {
  const bytes = Buffer.from(base64, 'base64')
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  const valid = (array) => {
    if (!array.length) return false
    for (let entry = 0; entry < array.length; entry += 1) if (array[entry] >= vertexCount) return false
    return true
  }
  if (buffer.byteLength % 4 === 0) {
    const wide = new Uint32Array(buffer)
    if (valid(wide)) return wide
  }
  if (buffer.byteLength % 2 === 0) {
    const narrow = new Uint16Array(buffer)
    if (valid(narrow)) return narrow
  }
  return null
}

function round(value) {
  return Math.round(value * 1000) / 1000
}

function geometryPositions(saved) {
  if (!saved || typeof saved.position !== 'string') throw new Error('mesh has no geometry position buffer')
  const positions = decodeFloat32(saved.position)
  if (!positions.length || positions.length % 3 !== 0) throw new Error('mesh position buffer is damaged')
  return positions
}

function boundsOf(positions) {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let index = 0; index < positions.length; index += 3) {
    for (let axis = 0; axis < 3; axis += 1) {
      const value = positions[index + axis]
      if (value < min[axis]) min[axis] = value
      if (value > max[axis]) max[axis] = value
    }
  }
  return { min: min.map(round), max: max.map(round), size: max.map((value, axis) => round(value - min[axis])) }
}

function summarizeMesh(mesh) {
  const summary = {
    id: mesh.id,
    name: mesh.name,
    visible: Boolean(mesh.visible),
    position: mesh.position,
    rotation: mesh.rotation,
    scale: mesh.scale,
  }
  if (mesh.generator) summary.generator = mesh.generator.kind
  if (Array.isArray(mesh.features) && mesh.features.length) summary.features = mesh.features.length
  try {
    const positions = geometryPositions(mesh.geometry)
    const vertices = positions.length / 3
    const index = mesh.geometry.index ? decodeIndex(mesh.geometry.index, vertices) : null
    summary.vertices = vertices
    summary.triangles = Math.round((index ? index.length : vertices) / 3)
    summary.indexed = Boolean(index)
    summary.bounds = boundsOf(positions)
  } catch (error) {
    summary.error = error.message
  }
  return summary
}

/** Exact-position weld and edge count, matching how STL readers see the mesh. */
function analyzeMesh(mesh) {
  const positions = geometryPositions(mesh.geometry)
  const vertices = positions.length / 3
  const index = mesh.geometry.index ? decodeIndex(mesh.geometry.index, vertices) : null
  if (mesh.geometry.index && !index) throw new Error('mesh index buffer is damaged')
  const slots = index ? index.length : vertices
  const vertexIds = new Int32Array(vertices)
  const welded = new Map()
  for (let vertex = 0; vertex < vertices; vertex += 1) {
    const key = `${positions[vertex * 3]},${positions[vertex * 3 + 1]},${positions[vertex * 3 + 2]}`
    let id = welded.get(key)
    if (id === undefined) {
      id = welded.size
      welded.set(key, id)
    }
    vertexIds[vertex] = id
  }
  const edges = new Map()
  const edgeKey = (a, b) => (a < b ? a * welded.size + b : b * welded.size + a)
  let triangles = 0
  let degenerate = 0
  let volume = 0
  for (let slot = 0; slot + 2 < slots; slot += 3) {
    const source = [index ? index[slot] : slot, index ? index[slot + 1] : slot + 1, index ? index[slot + 2] : slot + 2]
    const a = vertexIds[source[0]]
    const b = vertexIds[source[1]]
    const c = vertexIds[source[2]]
    if (a === b || b === c || a === c) {
      degenerate += 1
      continue
    }
    triangles += 1
    for (const [from, to] of [[a, b], [b, c], [c, a]]) {
      const id = edgeKey(from, to)
      edges.set(id, (edges.get(id) ?? 0) + 1)
    }
    const ax = positions[source[0] * 3]; const ay = positions[source[0] * 3 + 1]; const az = positions[source[0] * 3 + 2]
    const bx = positions[source[1] * 3]; const by = positions[source[1] * 3 + 1]; const bz = positions[source[1] * 3 + 2]
    const cx = positions[source[2] * 3]; const cy = positions[source[2] * 3 + 1]; const cz = positions[source[2] * 3 + 2]
    volume += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)
  }
  let openEdges = 0
  let nonManifoldEdges = 0
  for (const count of edges.values()) {
    if (count === 1) openEdges += 1
    else if (count > 2) nonManifoldEdges += 1
  }
  const bounds = boundsOf(positions)
  return {
    name: mesh.name,
    vertices: welded.size,
    triangles,
    degenerateTriangles: degenerate,
    openEdges,
    nonManifoldEdges,
    watertight: triangles > 0 && openEdges === 0 && nonManifoldEdges === 0,
    bounds,
    boundsMm: {
      min: bounds.min.map((value) => round(value * MM_PER_UNIT)),
      max: bounds.max.map((value) => round(value * MM_PER_UNIT)),
      size: bounds.size.map((value) => round(value * MM_PER_UNIT)),
    },
    signedVolume: round(volume / 6),
  }
}

function listDesigns() {
  const directory = resolve(ROOT, 'demo')
  const entries = readdirSync(directory).filter((name) => name.toLowerCase().endsWith('.symcad'))
  return entries.map((entry) => {
    const file = resolve(directory, entry)
    const design = { path: `demo/${entry}`, bytes: statSync(file).size }
    try {
      const document = JSON.parse(readFileSync(file, 'utf8'))
      design.name = document.name
      design.appVersion = document.appVersion
      design.meshes = Array.isArray(document.meshes) ? document.meshes.map((mesh) => mesh.name) : []
    } catch {
      design.error = 'not a readable SymCad document'
    }
    return design
  })
}

function runTool(name, args) {
  if (name === 'list_designs') return listDesigns()
  if (name === 'inspect_design') {
    const document = readDesign(args.path)
    return {
      path: args.path,
      format: document.format,
      version: document.version,
      name: document.name,
      appVersion: document.appVersion,
      savedAt: document.savedAt,
      sketches: Array.isArray(document.sketches) ? document.sketches.length : 0,
      part: document.part ? { name: document.part.name, width: document.part.width, depth: document.part.depth, height: document.part.height } : null,
      meshes: document.meshes.map(summarizeMesh),
      units: `scene units; 1 unit = ${MM_PER_UNIT} mm`,
    }
  }
  if (name === 'check_mesh') {
    const document = readDesign(args.path)
    const selected = args.mesh ? document.meshes.filter((mesh) => mesh.name === args.mesh) : document.meshes
    if (!selected.length) throw new Error(args.mesh ? `mesh "${args.mesh}" was not found` : 'the document has no meshes')
    return { path: args.path, meshes: selected.map((mesh) => {
      try {
        return analyzeMesh(mesh)
      } catch (error) {
        return { name: mesh.name, error: error.message }
      }
    }) }
  }
  throw new Error(`unknown tool: ${name}`)
}

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`)
}

function handle(message) {
  if (!message || typeof message !== 'object' || message.jsonrpc !== '2.0') return
  const { id, method, params } = message
  const isRequest = id !== undefined && id !== null
  if (method === 'notifications/initialized' || method === 'notifications/cancelled') return
  if (!isRequest && typeof method === 'string' && method.startsWith('notifications/')) return
  const reply = (result) => { if (isRequest) send({ jsonrpc: '2.0', id, result }) }
  const fail = (code, text) => { if (isRequest) send({ jsonrpc: '2.0', id, error: { code, message: text } }) }
  try {
    if (method === 'initialize') {
      reply({
        protocolVersion: params?.protocolVersion ?? '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'symcad-mcp', version: PACKAGE.version },
      })
      return
    }
    if (method === 'ping') {
      reply({})
      return
    }
    if (method === 'tools/list') {
      reply({ tools: TOOLS })
      return
    }
    if (method === 'tools/call') {
      const name = params?.name
      try {
        const result = runTool(name, params?.arguments ?? {})
        reply({ content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] })
      } catch (error) {
        reply({ content: [{ type: 'text', text: error.message }], isError: true })
      }
      return
    }
    fail(-32601, `Method not found: ${method}`)
  } catch (error) {
    fail(-32603, error.message)
  }
}

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity })
lines.on('line', (line) => {
  const text = line.trim()
  if (!text) return
  let message
  try {
    message = JSON.parse(text)
  } catch {
    send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })
    return
  }
  handle(message)
})
