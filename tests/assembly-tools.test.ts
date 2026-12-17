import { describe, expect, it } from 'vitest'
import { BoxGeometry } from 'three'
import {
  magneticSnap,
  mirrorTransform,
  withoutSubassembly,
  worldBox,
  type AssemblyPart,
} from '../src/renderer/features/assembly/tools'

const part = (id: string, position: [number, number, number], size = 10, visible = true): AssemblyPart => ({
  id,
  visible,
  position,
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  geometry: new BoxGeometry(size, size, size),
})

describe('assembly tools', () => {
  it('mirrors position, scale and rotation across the chosen plane', () => {
    const source = { position: [30, 20, -10] as [number, number, number], rotation: [10, 20, 30] as [number, number, number], scale: [1, 2, 3] as [number, number, number] }
    expect(mirrorTransform(source, 'x')).toEqual({ position: [-30, 20, -10], rotation: [10, -20, -30], scale: [-1, 2, 3] })
    expect(mirrorTransform(source, 'y')).toEqual({ position: [30, -20, -10], rotation: [-10, 20, -30], scale: [1, -2, 3] })
    expect(mirrorTransform(source, 'z')).toEqual({ position: [30, 20, 10], rotation: [-10, -20, 30], scale: [1, 2, -3] })
  })

  it('measures the world box of a placed part', () => {
    const box = worldBox(part('a', [30, 0, 0]))
    expect(box.min).toEqual([25, -5, -5])
    expect(box.max).toEqual([35, 5, 5])
  })

  it('snaps the selected part to the nearest visible part, touching and centred', () => {
    const target = part('target', [0, 0, 0])
    const moving = part('moving', [30, 25, 5])
    const far = part('far', [200, 0, 0])
    const snap = magneticSnap(moving, [target, far, part('hidden', [31, 25, 5], 10, false)])
    expect(snap).toEqual({ targetId: 'target', axis: 'x', position: [10, 0, 0] })
    const box = worldBox({ ...moving, position: snap!.position })
    expect(box.min[0]).toBeCloseTo(5)
    expect((box.min[1] + box.max[1]) / 2).toBeCloseTo(0)
    expect((box.min[2] + box.max[2]) / 2).toBeCloseTo(0)
  })

  it('snaps along the other axis when the parts are stacked vertically', () => {
    const target = part('target', [2, 0, 3])
    const moving = part('moving', [2, 40, 3])
    const snap = magneticSnap(moving, [target])
    expect(snap?.axis).toBe('y')
    expect(snap?.position).toEqual([2, 10, 3])
  })

  it('returns null when there is no other visible part', () => {
    const moving = part('moving', [0, 0, 0])
    expect(magneticSnap(moving, [])).toBeNull()
    expect(magneticSnap(moving, [part('hidden', [50, 0, 0], 10, false)])).toBeNull()
  })

  it('removes only the subassembly link and keeps other flags', () => {
    expect(withoutSubassembly({ subassembly: { id: 's1', name: 'Sub' }, flexible: true })).toEqual({ flexible: true })
    expect(withoutSubassembly({ subassembly: { id: 's1', name: 'Sub' } })).toBeUndefined()
    expect(withoutSubassembly(undefined)).toBeUndefined()
  })
})
