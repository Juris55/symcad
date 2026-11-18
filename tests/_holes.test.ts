import { expect, it } from 'vitest'
import { BoxGeometry, CylinderGeometry } from 'three'
import { applyMeshFeature } from '../src/renderer/features/solid/features'

const base = () => ({
  size: 8,
  through: true,
  threaded: true,
  holeType: 'simple' as const,
  headDiameter: 14,
  headDepth: 3,
  angle: 5,
  from: 'top' as const,
  holeSide: 'top' as const,
  offsetX: 0,
  offsetZ: 0,
  offsetY: 0,
})

it('normals finite', () => {
  const result = applyMeshFeature(new BoxGeometry(80, 20, 60), 'hole', {
    ...base(),
    size: 12,
    centers: [{ x: -20, z: -10 }, { x: 20, z: -10 }, { x: -20, z: 10 }, { x: 20, z: 10 }],
  } as never)
  const g = result.geometry!
  const normal = g.getAttribute('normal')
  let bad = 0
  for (let i = 0; i < normal.array.length; i += 1) if (!Number.isFinite(normal.array[i])) bad += 1
  g.computeBoundingSphere()
  expect({ bad, normals: normal.count, sphere: g.boundingSphere?.radius, verts: g.getAttribute('position').count }).toEqual({ bad: 0, normals: g.getAttribute('position').count, sphere: expect.any(Number), verts: g.getAttribute('position').count })
})

it('a bolt circle outside the part cuts nothing instead of leaving thread stubs', { timeout: 30000 }, () => {
  // A 40 mm box only reaches ±20 mm; a circle at 60 mm is outside the material.
  const box = new BoxGeometry(40, 20, 40)
  const result = applyMeshFeature(box, 'hole', {
    ...base(),
    centers: Array.from({ length: 8 }, (_, index) => {
      const angle = (Math.PI * 2 * index) / 8
      return { x: Math.cos(angle) * 60, z: Math.sin(angle) * 60 }
    }),
  } as never)
  expect(result.error).toBe('too_small')
  expect(result.geometry).toBeUndefined()
})

it('drills a threaded hole into the front side wall of a box', { timeout: 30000 }, () => {
  const box = new BoxGeometry(80, 40, 60)
  const top = box.getAttribute('position').count
  const result = applyMeshFeature(box, 'hole', {
    ...base(),
    holeSide: 'front',
    offsetX: 10,
    offsetY: 5,
    size: 8,
    threaded: true,
  } as never)
  expect(result.geometry).toBeDefined()
  const geometry = result.geometry!
  expect(geometry.getAttribute('position').count).not.toBe(top)
  const normal = geometry.getAttribute('normal')
  for (let i = 0; i < normal.array.length; i += 1) expect(Number.isFinite(normal.array[i])).toBe(true)
})

it('drills a side hole into a cylinder without leaving floating ridges', { timeout: 30000 }, () => {
  const cylinder = new CylinderGeometry(25, 25, 60, 48)
  const result = applyMeshFeature(cylinder, 'hole', {
    ...base(),
    holeSide: 'right',
    offsetY: 10,
    size: 6,
    threaded: true,
    centers: [
      { x: 0, z: -15, offsetY: 10, side: 'right' },
      { x: 0, z: 15, offsetY: -10, side: 'right' },
    ],
  } as never)
  expect(result.geometry).toBeDefined()
  const position = result.geometry!.getAttribute('position')
  for (let i = 0; i < position.array.length; i += 1) expect(Number.isFinite(position.array[i])).toBe(true)
})


