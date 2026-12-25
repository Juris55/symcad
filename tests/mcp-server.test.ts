import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

interface RpcResponse {
  id?: number | null
  result?: {
    serverInfo?: { name: string; version: string }
    capabilities?: { tools?: Record<string, unknown> }
    tools?: Array<{ name: string; description: string }>
    content?: Array<{ type: string; text: string }>
    isError?: boolean
  }
  error?: { code: number; message: string }
}

let child: ChildProcessWithoutNullStreams
let nextId = 1
const pending = new Map<number, (response: RpcResponse) => void>()

function request(method: string, params: Record<string, unknown> = {}): Promise<RpcResponse> {
  const id = nextId
  nextId += 1
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error(`MCP request timed out: ${method}`))
    }, 10000)
    pending.set(id, (response) => {
      clearTimeout(timer)
      resolve(response)
    })
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
  })
}

async function callTool(name: string, args: Record<string, unknown> = {}) {
  const response = await request('tools/call', { name, arguments: args })
  const result = response.result!
  return { isError: Boolean(result.isError), text: result.content?.[0]?.text ?? '' }
}

beforeAll(async () => {
  child = spawn(process.execPath, ['scripts/symcad-mcp.mjs'], { stdio: ['pipe', 'pipe', 'pipe'] })
  createInterface({ input: child.stdout, crlfDelay: Infinity }).on('line', (line) => {
    if (!line.trim()) return
    const message = JSON.parse(line) as RpcResponse & { method?: string }
    if (message.method) return
    if (typeof message.id === 'number') pending.get(message.id)?.(message)
  })
  await new Promise<void>((resolve, reject) => {
    child.once('error', reject)
    child.once('spawn', () => resolve())
  })
  const init = await request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'vitest', version: '1.0.0' },
  })
  expect(init.result?.serverInfo?.name).toBe('symcad-mcp')
  expect(init.result?.capabilities?.tools).toBeTruthy()
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`)
})

afterAll(() => {
  child?.kill()
})

describe('SymCad MCP server', () => {
  it('lists its tools', async () => {
    const response = await request('tools/list')
    const names = (response.result?.tools ?? []).map((tool) => tool.name)
    expect(names).toEqual(['list_designs', 'inspect_design', 'check_mesh'])
  })

  it('lists the demo designs', async () => {
    const { isError, text } = await callTool('list_designs')
    expect(isError).toBe(false)
    const designs = JSON.parse(text) as Array<{ path: string; meshes: string[] }>
    const box = designs.find((design) => design.path === 'demo/Kastite_ar_vacinu.symcad')
    expect(box).toBeTruthy()
    expect(box!.meshes).toContain('Korpuss')
  })

  it('inspects a demo design', async () => {
    const { isError, text } = await callTool('inspect_design', { path: 'demo/Kastite_ar_vacinu.symcad' })
    expect(isError).toBe(false)
    const design = JSON.parse(text) as { name: string; meshes: Array<{ name: string; triangles: number; vertices: number }> }
    const body = design.meshes.find((mesh) => mesh.name === 'Korpuss')
    expect(body).toBeTruthy()
    expect(body!.triangles).toBeGreaterThan(0)
    expect(body!.vertices).toBeGreaterThan(0)
  })

  it('checks a demo mesh for export readiness', async () => {
    const { isError, text } = await callTool('check_mesh', { path: 'demo/Kastite_ar_vacinu.symcad', mesh: 'Korpuss' })
    expect(isError).toBe(false)
    const report = JSON.parse(text) as { meshes: Array<{ name: string; watertight: boolean; openEdges: number; triangles: number }> }
    expect(report.meshes).toHaveLength(1)
    expect(report.meshes[0].name).toBe('Korpuss')
    expect(report.meshes[0].triangles).toBeGreaterThan(0)
    expect(report.meshes[0].watertight).toBe(true)
    expect(report.meshes[0].openEdges).toBe(0)
  })

  it('rejects paths outside the project folder', async () => {
    const { isError, text } = await callTool('inspect_design', { path: '../package.json' })
    expect(isError).toBe(true)
    expect(text).toContain('inside the SymCad project folder')
  })
})
