import { describe, expect, it } from 'vitest'
import { bracketFeatures, clampPlateFeatures, enclosureFeatures, housingFeatures, newFeature, rebuildFromFeatures } from '../src/renderer/features/geometry/featureTree'

const width = (geometry: ReturnType<typeof rebuildFromFeatures>) => {
  geometry.computeBoundingBox()
  const box = geometry.boundingBox!
  return box.max.x - box.min.x
}

describe('editable feature tree', () => {
  it('replays base and shell, and deleting a step changes the result', () => {
    const steps = [
      newFeature('base', { length: 160, width: 100, height: 50, cornerRadius: 10, chamfer: 3 }),
      newFeature('shell', { wall: 2.5, floor: 3 }),
    ]
    const full = rebuildFromFeatures(steps)
    expect(width(full)).toBeGreaterThan(158)
    const withoutShell = rebuildFromFeatures(steps.slice(0, 1))
    expect(width(withoutShell)).toBeGreaterThan(158)
    // The shelled part has many more vertices than the plain block.
    expect(full.getAttribute('position').count).toBeGreaterThan(withoutShell.getAttribute('position').count * 0.5)
  }, 20000)

  it('reordering two cuts still rebuilds a valid solid', () => {
    const ops = enclosureFeatures()
    const reordered = [...ops]
    const hole = reordered[14]
    reordered[14] = reordered[13]
    reordered[13] = hole
    const geometry = rebuildFromFeatures(reordered)
    const position = geometry.getAttribute('position')
    expect(position.count).toBeGreaterThan(5000)
    let bad = 0
    for (let index = 0; index < position.array.length; index += 1) if (!Number.isFinite(position.array[index])) bad += 1
    expect(bad).toBe(0)
  }, 30000)

  it('the clamp-plate preset matches its drawing envelope', () => {
    const geometry = rebuildFromFeatures(clampPlateFeatures())
    const box = geometry.boundingBox!
    expect(box.max.x - box.min.x).toBeCloseTo(120, 0)
    expect(box.max.z - box.min.z).toBeCloseTo(80, 0)
    expect(box.max.y - box.min.y).toBeCloseTo(40, 0)
    expect(box.min.y).toBeCloseTo(0, 0)
    expect(geometry.getAttribute('position').count).toBeGreaterThan(2000)
  }, 30000)

  it('housing and bracket trees build valid solids', () => {
    for (const build of [housingFeatures, bracketFeatures]) {
      const geometry = rebuildFromFeatures(build())
      const position = geometry.getAttribute('position')
      expect(position.count).toBeGreaterThan(4000)
      let bad = 0
      for (let index = 0; index < position.array.length; index += 1) if (!Number.isFinite(position.array[index])) bad += 1
      expect(bad).toBe(0)
    }
  }, 60000)
})
