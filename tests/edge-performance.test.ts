import { describe, expect, it } from 'vitest'
import { TorusGeometry } from 'three'
import { detectEdges } from '../src/renderer/features/solid/edges'

describe('edge detection performance', () => {
  it('does not freeze on a dense imported mesh', () => {
    const geometry = new TorusGeometry(10, 3, 80, 200)
    const triangles = geometry.getIndex()!.count / 3
    const started = performance.now()
    const edges = detectEdges(geometry)
    const elapsed = performance.now() - started
    console.log('dense mesh', triangles, 'triangles ->', edges.length, 'edges in', elapsed.toFixed(0), 'ms')
    expect(triangles).toBeGreaterThan(20000)
    expect(elapsed).toBeLessThan(8000)
  })
})
