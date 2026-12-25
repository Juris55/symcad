import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { BoxGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { analyzeStatic } from '../src/renderer/features/analysis/fea'
import { FEA_CORE_SOURCE_HASH } from '../src/renderer/features/analysis/feaCoreBinary'
import { initFeaKernel, resetFeaKernel } from '../src/renderer/features/analysis/feaKernel'
import { savedToMesh } from '../src/renderer/features/mesh/meshIo'

const options = { force: 500, direction: 'down' as const, fixture: 'bottom' as const, material: 'steel', resolution: 6 }

describe('Rust FEA kernel (WASM)', () => {
  it('flags rust/fea-core changes that were not rebuilt into feaCoreBinary.ts', () => {
    // Same hash as scripts/build-wasm.mjs: file name, NUL, file bytes, NUL.
    const hash = createHash('sha256')
    for (const relative of ['Cargo.toml', 'src/lib.rs']) {
      hash.update(relative)
      hash.update('\0')
      hash.update(fs.readFileSync(`rust/fea-core/${relative}`))
      hash.update('\0')
    }
    const current = hash.digest('hex')
    expect(FEA_CORE_SOURCE_HASH, 'rust/fea-core changed, but feaCoreBinary.ts was not rebuilt. Run `npm run build:fea-wasm`.').toBe(current)
  })

  it('loads and matches the TypeScript reference solver', async () => {
    resetFeaKernel()
    const kernel = await initFeaKernel()
    expect(kernel).not.toBeNull()
    const wasm = analyzeStatic(new BoxGeometry(30, 20, 10), options)

    resetFeaKernel()
    const fallback = analyzeStatic(new BoxGeometry(30, 20, 10), options)

    expect(wasm.elements).toBe(fallback.elements)
    expect(wasm.nodes).toBe(fallback.nodes)
    expect(wasm.converged).toBe(fallback.converged)
    expect(wasm.maxStress).toBeGreaterThan(0)
    expect(wasm.maxStress).toBeCloseTo(fallback.maxStress, 6)
    expect(wasm.maxDisplacement).toBeCloseTo(fallback.maxDisplacement, 9)
    expect(wasm.safetyFactor).toBeCloseTo(fallback.safetyFactor, 6)
    expect(wasm.field.length).toBe(fallback.field.length)
    let peakStressDelta = 0
    let peakDisplacementDelta = 0
    for (let index = 0; index < wasm.field.length; index += 1) {
      peakStressDelta = Math.max(peakStressDelta, Math.abs(wasm.field[index].stress - fallback.field[index].stress))
      peakDisplacementDelta = Math.max(peakDisplacementDelta, Math.abs(wasm.field[index].displacement - fallback.field[index].displacement))
    }
    expect(peakStressDelta).toBeLessThan(1e-6)
    expect(peakDisplacementDelta).toBeLessThan(1e-9)
  })

  it('matches the TypeScript reference on a real demo part at high resolution', async () => {
    const document = JSON.parse(fs.readFileSync('demo/Kastite_ar_vacinu.symcad', 'utf8'))
    const mesh = savedToMesh(document.meshes[0])
    expect(mesh).toBeTruthy()
    const part = { ...options, resolution: 16 }

    resetFeaKernel()
    expect(await initFeaKernel()).not.toBeNull()
    const wasm = analyzeStatic(mesh!.geometry, part)

    resetFeaKernel()
    const fallback = analyzeStatic(mesh!.geometry, part)

    expect(wasm.elements).toBe(fallback.elements)
    expect(wasm.nodes).toBe(fallback.nodes)
    expect(wasm.cells).toEqual(fallback.cells)
    expect(wasm.iterations).toBe(fallback.iterations)
    expect(wasm.converged).toBe(fallback.converged)
    expect(wasm.maxStress).toBeCloseTo(fallback.maxStress, 6)
    expect(wasm.maxDisplacement).toBeCloseTo(fallback.maxDisplacement, 9)
    expect(wasm.massKg).toBeCloseTo(fallback.massKg, 9)
  })
})
