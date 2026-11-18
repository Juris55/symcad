import { describe, expect, it } from 'vitest'
import { BoxGeometry } from 'three'
import { applyEdgeFeature, applyEdgeFeatures, detectEdges } from '../src/renderer/features/solid/edges'
import { applyMeshFeature, relieveHoleRim, relieveHoleRims } from '../src/renderer/features/solid/features'

const centres = (count = 8) => {
  const list: { id: string; x: number; z: number; diameter: number }[] = []
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2
    list.push({ id: `hole-${index}`, x: Math.cos(angle) * 35, z: Math.sin(angle) * 28, diameter: 6 })
  }
  return list
}

describe('tmp perf', () => {
  it('compares sequential and batched relief / fillet', () => {
    const plate = new BoxGeometry(100, 6, 80)
    const built = applyMeshFeature(plate, 'hole', { size: 6, through: true, centers: centres(), holeType: 'simple' } as never)
    expect(built.geometry).toBeTruthy()
    const holed = built.geometry!

    let sequential = holed
    const seqStart = performance.now()
    for (const entry of centres()) {
      const relieved = relieveHoleRim(sequential, { size: 6, headDiameter: 15.6, headDepth: 1.5 } as never, 'countersink', { x: entry.x, z: entry.z })
      if (relieved.geometry) sequential = relieved.geometry
    }
    const seqMs = performance.now() - seqStart
    const batchStart = performance.now()
    const batched = relieveHoleRims(holed, centres().map((entry) => ({ x: entry.x, z: entry.z, radius: 3, headRadius: 7.8, depth: 1.5 })), 'countersink')
    const batchMs = performance.now() - batchStart
    console.log('relief sequential', seqMs.toFixed(0), 'ms ->', sequential.getAttribute('position').count,
      '| batched', batchMs.toFixed(0), 'ms ->', batched.geometry?.getAttribute('position').count)

    const edges = detectEdges(sequential)
    const rimEdges = [...edges].sort((a, b) => a.length - b.length).slice(0, 8)
    let sequentialEdges = sequential.clone()
    const edgeSeqStart = performance.now()
    for (const edge of rimEdges) {
      const one = applyEdgeFeature(sequentialEdges, edge, 'fillet', 1.2)
      if (!one.geometry) break
      sequentialEdges = one.geometry
    }
    const edgeSeqMs = performance.now() - edgeSeqStart
    const edgeBatchStart = performance.now()
    const edgeBatch = applyEdgeFeatures(sequential.clone(), rimEdges, 'fillet', 1.2)
    const edgeBatchMs = performance.now() - edgeBatchStart
    console.log('fillet sequential', edgeSeqMs.toFixed(0), 'ms ->', sequentialEdges.getAttribute('position').count,
      '| batched', edgeBatchMs.toFixed(0), 'ms ->', edgeBatch.geometry?.getAttribute('position').count)
    expect(edgeBatch.geometry).toBeTruthy()
  }, 300_000)
})
