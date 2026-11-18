import { expect, it } from 'vitest'
import { carFeatures, rebuildFromFeatures } from '../src/renderer/features/geometry/featureTree'

it('sports car tree builds a finite solid', () => {
  const geometry = rebuildFromFeatures(carFeatures())
  const position = geometry.getAttribute('position')
  let bad = 0
  for (let index = 0; index < position.array.length; index += 1) if (!Number.isFinite(position.array[index])) bad += 1
  expect(bad).toBe(0)
  expect(position.count).toBeGreaterThan(2000)
  geometry.computeBoundingBox()
  expect(geometry.boundingBox!.max.x).toBeGreaterThan(2000)
}, 60000)
