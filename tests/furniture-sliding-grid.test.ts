import { describe, expect, it } from 'vitest'
import { buildFurnitureProject, type FurnitureProjectKind } from '../src/renderer/features/manufacturing/furnitureProjects'

/**
 * Sliding leaves have to behave the same in every piece the shop builds, not
 * only in the two wardrobe rows of the catalogue: a wall cupboard, a shoe
 * cabinet and a TV unit all take the same Häfele gear. This grid builds each
 * combination and checks the leaves, the tracks and the pulls.
 */
const KINDS: FurnitureProjectKind[] = ['cabinet', 'wardrobe', 'kitchen', 'hallway', 'shoe', 'tvStand', 'bookcase']
const HAS_LEAVES: FurnitureProjectKind[] = KINDS

describe('sliding leaves in every kind of piece', () => {
  it('keeps the leaves inside the carcass on two tracks, with a vertical pull each', () => {
    const problems: string[] = []
    for (const kind of KINDS) {
      for (const width of [600, 900, 1200, 1800, 2400]) {
        for (const doorCount of [1, 2, 3, 4]) {
          for (const mount of ['floor', 'wall'] as const) {
            for (const depth of [320, 480, 600]) {
              const project = buildFurnitureProject(kind, {
                width, height: mount === 'wall' ? 720 : 2000, depth,
                doorStyle: 'sliding', doorCount, mount, plinthHeight: 0, legHeight: 0, shelfCount: 1,
              })
              const tag = `${kind} W${width} D${depth} ${mount} doors${doorCount}`
              const t = project.options.thickness
              const leaves = project.parts.filter((part) => ['doorLeft', 'doorRight', 'upperDoorLeft', 'upperDoorRight'].includes(part.role))
              if (!leaves.length) {
                if (HAS_LEAVES.includes(kind)) problems.push(`${tag}: no leaves`)
                continue
              }
              // Two grooves in each top and bottom panel the leaves run in.
              for (const role of ['top', 'bottom', 'upperTop', 'upperBottom']) {
                const panel = project.parts.find((part) => part.role === role)
                if (!panel) continue
                if (role.startsWith('upper') && !leaves.some((leaf) => leaf.role.startsWith('upper'))) continue
                // The groove takes the Häfele 12 × 10 mm guide pressed into it.
                const guides = panel.features.filter((feature) => feature.kind === 'pocket' && feature.width === 12 && feature.depth === 10)
                if (guides.length !== 2) problems.push(`${tag}: ${role} carries ${guides.length} guide grooves`)
              }
              // Each row runs on its own two planes: front leaf, back leaf.
              const rowPlanes: Record<'base' | 'upper', Set<number>> = { base: new Set(), upper: new Set() }
              const rowLeaves: Record<'base' | 'upper', number> = { base: 0, upper: 0 }
              for (const leaf of leaves) {
                const [x, , z] = leaf.assembly.position
                const [w, , d] = leaf.assembly.size
                const row = leaf.role.startsWith('upper') ? 'upper' : 'base'
                const carcassDepth = row === 'upper' ? project.options.upperDepth : depth
                rowPlanes[row].add(Math.round(z))
                rowLeaves[row] += 1
                if (w > 900.5) problems.push(`${tag}: ${leaf.code} is ${w.toFixed(0)} mm wide`)
                if (z < t - 0.5) problems.push(`${tag}: ${leaf.code} sits behind the side`)
                if (z + d > carcassDepth + 0.5) problems.push(`${tag}: ${leaf.code} sticks out of the carcass`)
                if (x < t - 0.5 || x + w > width - t + 0.5) problems.push(`${tag}: ${leaf.code} runs outside the opening`)
                const pockets = leaf.features.filter((feature) => feature.kind === 'pocket')
                if (pockets.length !== 1) problems.push(`${tag}: ${leaf.code} has ${pockets.length} pulls`)
                const pull = pockets[0]
                if (!pull) continue
                if ((pull.length ?? 0) >= (pull.width ?? 0)) problems.push(`${tag}: ${leaf.code} pull is not vertical`)
                if ((pull.x ?? 0) < 9.9 || (pull.x ?? 0) + (pull.length ?? 0) > w - 9.9) problems.push(`${tag}: ${leaf.code} pull hangs off the leaf`)
                if (leaf.features.some((feature) => feature.kind === 'hingeCup')) problems.push(`${tag}: ${leaf.code} carries a hinge cup`)
              }
              for (const row of ['base', 'upper'] as const) {
                const count = rowPlanes[row].size
                if (count > 2) problems.push(`${tag}: ${row} row runs on ${count} planes`)
                if (rowLeaves[row] > 2 && count < 2) problems.push(`${tag}: ${row} leaves share one plane`)
              }
            }
          }
        }
      }
    }
    expect([...new Set(problems)]).toEqual([])
  })
})
