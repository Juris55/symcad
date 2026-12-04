import { describe, expect, it } from 'vitest'
import { buildFurnitureProject } from '../src/renderer/features/manufacturing/furnitureProjects'
import { defaultNestConfig, SHEET_SIZES, sheetStock } from '../src/renderer/features/manufacturing/nestPro'
import { sheetSimPass, sheetSimulation, sheetSimulationSvg } from '../src/renderer/features/manufacturing/sheetSimulation'
import { DEFAULT_MACHINE } from '../src/renderer/features/manufacturing/toolpath'

const planOf = (options: Parameters<typeof buildFurnitureProject>[1] = {}) => {
  const project = buildFurnitureProject('kitchen', options)
  const size = SHEET_SIZES.find((entry) => entry.id === 's2800x2070')!
  const config = defaultNestConfig(sheetStock(size, project.options.material, project.options.thickness))
  return sheetSimulation(project, DEFAULT_MACHINE, config)
}

describe('sheet simulation passes', () => {
  it('runs the face work and the edge setups as two passes of one job', () => {
    const plan = planOf({ carcassTop: 'rails', railWidth: 80 })
    const face = sheetSimPass(plan, 'face')
    const edge = sheetSimPass(plan, 'edge')

    expect(face.steps.length).toBe(plan.passes.face.steps)
    expect(edge.steps.length).toBe(plan.passes.edge.steps)
    expect(face.steps.length + edge.steps.length).toBe(plan.steps.length)
    expect(edge.steps.length).toBeGreaterThan(0)

    // The face pass keeps the side setups out, the edge pass keeps only them.
    expect(face.steps.every((step) => step.pass === 'face' && step.setup === 'top')).toBe(true)
    expect(edge.steps.every((step) => step.pass === 'edge' && step.setup !== 'top')).toBe(true)
    // Every pass numbers its own steps from zero, so the slider walks it alone.
    edge.steps.forEach((step, index) => expect(step.index).toBe(index))
    // Even a setup header names its part and sheet: the drawing labels the head
    // from it at every step, including the first one of a pass.
    for (const step of plan.steps) {
      expect(step.part).toBeTruthy()
      expect(plan.sheets[step.sheetIndex]).toBeDefined()
    }
    expect(edge.minutes).toBe(plan.passes.edge.minutes)
    expect(face.minutes).toBe(plan.passes.face.minutes)
  })

  it('names the panel edge and keeps the edge bores inside the panel on the sheet', () => {
    const plan = planOf({ carcassTop: 'rails', railWidth: 80 })
    const edge = sheetSimPass(plan, 'edge')
    const machined = edge.steps.filter((step) => step.kind !== 'setup')

    expect(machined.length).toBeGreaterThan(0)
    for (const step of machined) {
      expect(['front', 'back', 'left', 'right']).toContain(step.edge)
      expect(step.along).toBeGreaterThanOrEqual(0)
      expect(step.along).toBeLessThanOrEqual((step.edgeLength ?? 0) + 0.01)
      expect(step.across).toBeGreaterThanOrEqual(0)
      expect(step.across).toBeLessThanOrEqual(18.01)

      // The same point is folded back onto the panel outline in sheet space.
      const sheet = plan.sheets[step.sheetIndex]
      const panel = sheet.parts.find((part) => part.code === step.part)!
      expect(panel).toBeDefined()
      for (const point of [step.from, step.to]) {
        expect(point.x).toBeGreaterThanOrEqual(panel.x - 0.5)
        expect(point.x).toBeLessThanOrEqual(panel.x + panel.width + 0.5)
        expect(point.y).toBeGreaterThanOrEqual(panel.y - 0.5)
        expect(point.y).toBeLessThanOrEqual(panel.y + panel.height + 0.5)
      }
    }
  })

  it('draws the edge strip under the sheet on the second pass only', () => {
    const plan = planOf({ carcassTop: 'rails', railWidth: 80 })
    const edge = sheetSimPass(plan, 'edge')
    const first = edge.steps.findIndex((step) => step.kind === 'plunge')
    expect(first).toBeGreaterThanOrEqual(0)

    const edgeSvg = sheetSimulationSvg(edge, edge.steps[first].sheetIndex, first, (key) => key, 'edge')
    expect(edgeSvg).toContain('data-sheetsim-pass="edge"')
    expect(edgeSvg).toContain('data-sheetsim-edge="')
    expect(edgeSvg).toContain('data-sheetsim-edge-head=')

    const face = sheetSimPass(plan, 'face')
    // The first step of a pass is a setup header with no tool in it: the
    // drawing has to survive that step as well.
    expect(() => sheetSimulationSvg(face, 0, 0, (key) => key, 'face')).not.toThrow()
    expect(() => sheetSimulationSvg(edge, 0, 0, (key) => key, 'edge')).not.toThrow()
    const faceSvg = sheetSimulationSvg(face, 0, Math.max(0, face.steps.length - 1), (key) => key, 'face')
    expect(faceSvg).toContain('data-sheetsim-pass="face"')
    expect(faceSvg).not.toContain('data-sheetsim-edge-head=')
  })
})
