import { describe, expect, it } from 'vitest'
import { FURNITURE_CATALOG, catalogProject } from '../src/renderer/features/manufacturing/furnitureCatalog'
import { hardwareBoxes } from '../src/renderer/features/manufacturing/furnitureProjectGeometry'
import { previewBoxes } from '../src/renderer/features/manufacturing/furniturePreview'

/**
 * The whole 202-model catalogue, not just the two samples a shop happens to
 * open first. Every drawer front must carry a horizontal pull on its centre
 * line; every sliding piece must hide its mechanism in the panels, run its
 * leaves inside the carcass and give each leaf a vertical recessed pull. A
 * model that drifts off these rules is named in the failure message.
 */
const slidingOf = (entry: (typeof FURNITURE_CATALOG)[number]) =>
  catalogProject(entry).options.doorStyle === 'sliding'

describe('the catalogue drawer pulls', () => {
  const entries = FURNITURE_CATALOG.filter((entry) => {
    const options = catalogProject(entry).options
    const type = options.handleType ?? 'bar'
    return type === 'bar' || type === 'knob' || type === 'recessed'
  })

  it('builds every one of the 202 models', () => {
    expect(FURNITURE_CATALOG.length).toBe(202)
    const problems: string[] = []
    for (const entry of FURNITURE_CATALOG) {
      try {
        const project = catalogProject(entry)
        if (!project.parts.length) problems.push(`${entry.id}: no parts`)
        if (!project.parts.some((part) => part.width > 0 && part.height > 0 && part.thickness > 0)) {
          problems.push(`${entry.id}: every panel has a zero size`)
        }
      } catch (error) {
        problems.push(`${entry.id}: ${(error as Error).message}`)
      }
    }
    expect(problems).toEqual([])
  })

  it('centres a horizontal pull on every drawer front of every model', () => {
    const problems: string[] = []
    let fronts = 0
    for (const entry of entries) {
      const project = catalogProject(entry)
      const type = project.options.handleType ?? 'bar'
      for (const front of project.parts.filter((part) => part.role === 'drawerFront')) {
        fronts += 1
        const holes = front.features.filter((feature) => feature.kind === 'handleHole')
        const pockets = front.features.filter((feature) => feature.kind === 'pocket')
        if (type === 'recessed') {
          const pocket = pockets[0]
          if (!pocket) { problems.push(`${entry.id} ${front.code}: no recessed pull`); continue }
          const centre = pocket.x + (pocket.length ?? 0) / 2
          if (Math.abs(centre - front.width / 2) > 0.5) {
            problems.push(`${entry.id} ${front.code}: recessed pull centre ${centre.toFixed(1)} of ${front.width}`)
          }
          if ((pocket.length ?? 0) <= (pocket.width ?? 0)) {
            problems.push(`${entry.id} ${front.code}: recessed pull is not horizontal`)
          }
          continue
        }
        // Every drawer pulls from a horizontal bar, even on a model whose doors
        // carry knobs, so the two bores must always be there and centred.
        {
          if (holes.length !== 2) { problems.push(`${entry.id} ${front.code}: ${holes.length} bar holes`); continue }
          const centre = (holes[0].x + holes[1].x) / 2
          if (Math.abs(centre - front.width / 2) > 0.5) {
            problems.push(`${entry.id} ${front.code}: bar centre ${centre.toFixed(1)} of ${front.width}`)
          }
          if (Math.abs(holes[0].y - holes[1].y) > 0.01) {
            problems.push(`${entry.id} ${front.code}: bar is not horizontal`)
          }
          const drop = project.options.drawerHandleDrop
          if (drop > 0 && Math.abs(holes[0].y - drop) > 0.01) {
            problems.push(`${entry.id} ${front.code}: bar sits ${holes[0].y} from the top, wanted ${drop}`)
          }
        }
      }
      // The drawing reads the same holes, so its pull must sit on the centre line.
      const metal = hardwareBoxes(project).filter((box) => box.nameKey === 'ui.hw_handles')
      for (const front of project.parts.filter((part) => part.role === 'drawerFront')) {
        const pull = metal.find((box) => box.key.startsWith(`fitting-${front.code}`))
        if (!pull) { problems.push(`${entry.id} ${front.code}: no drawn pull`); continue }
        const drawsBar = type === 'bar'
        const centre = pull.position[0] + pull.size[0] / 2
        // A turned under-bed front is cut sideways and pulls from its Z face.
        const sideways = front.assembly.size[0] <= 24
        if (!sideways && drawsBar && Math.abs(centre - (front.assembly.position[0] + front.width / 2)) > 0.5) {
          problems.push(`${entry.id} ${front.code}: drawn bar is off centre`)
        }
        if (drawsBar && pull.size[0] <= pull.size[1]) {
          problems.push(`${entry.id} ${front.code}: drawn bar is vertical`)
        }
      }
    }
    expect(fronts).toBeGreaterThanOrEqual(10)
    expect(problems).toEqual([])
  })
})

describe('the catalogue sliding pieces', () => {
  const entries = FURNITURE_CATALOG.filter(slidingOf)

  it('finds the sliding models in the catalogue', () => {
    expect(entries.length).toBeGreaterThanOrEqual(3)
  })

  it('hides the gear in the panels and gives every leaf a vertical pull', () => {
    const problems: string[] = []
    for (const entry of entries) {
      const project = catalogProject(entry)
      const tag = entry.id
      const boxes = hardwareBoxes(project)
      for (const box of boxes) {
        if (box.nameKey.startsWith('ui.hw_sliding_')) {
          problems.push(`${tag}: ${box.nameKey} is drawn on the face`)
        }
      }
      const leaves = project.parts.filter((part) => ['doorLeft', 'doorRight', 'upperDoorLeft', 'upperDoorRight'].includes(part.role))
      if (leaves.length < 2) problems.push(`${tag}: ${leaves.length} leaves`)
      // The leaves are built into the carcass: no face frame, stiles or rails
      // are fixed in front of them.
      const frames = project.parts.filter((part) => part.role === 'doorFrame')
      if (frames.length !== 0) problems.push(`${tag}: ${frames.length} face-frame boards`)
      for (const leaf of leaves) {
        for (const frame of frames) {
          if (frame.assembly.position[2] < leaf.assembly.position[2] + leaf.assembly.size[2] - 0.5) {
            problems.push(`${tag} ${leaf.code}: leaf is not behind the face frame`)
          }
        }
      }
      const t = project.options.thickness
      const depth = project.options.depth
      for (const leaf of leaves) {
        const [x, , z] = leaf.assembly.position
        const [w, , d] = leaf.assembly.size
        if (z < t - 0.5) problems.push(`${tag} ${leaf.code}: leaf starts behind the side`)
        if (z + d > depth + 0.5) problems.push(`${tag} ${leaf.code}: leaf sticks out of the carcass`)
        if (x < t - 0.5 || x + w > project.options.width - t + 0.5) problems.push(`${tag} ${leaf.code}: leaf runs outside the opening`)
        if (w > 900.5) problems.push(`${tag} ${leaf.code}: leaf is ${w.toFixed(0)} mm wide`)
        if (leaf.features.some((feature) => feature.kind === 'hingeCup')) problems.push(`${tag} ${leaf.code}: hinge cup on a sliding leaf`)
        const pulls = leaf.features.filter((feature) => feature.kind === 'pocket')
        if (pulls.length !== 1) { problems.push(`${tag} ${leaf.code}: ${pulls.length} pulls`); continue }
        const pull = pulls[0]
        const pullWidth = pull.length ?? 0
        const pullHeight = pull.width ?? 0
        if (pullWidth >= pullHeight) problems.push(`${tag} ${leaf.code}: pull is not vertical`)
        if (pullWidth < 28 || pullWidth > 42) problems.push(`${tag} ${leaf.code}: pull is ${pullWidth} mm wide`)
        if (pullHeight < 160 || pullHeight > 300) problems.push(`${tag} ${leaf.code}: pull is ${pullHeight} mm tall`)
        if ((pull.y ?? 0) < 16 || (pull.y ?? 0) + pullHeight > leaf.height - 16) {
          problems.push(`${tag} ${leaf.code}: pull reaches the leaf edge`)
        }
        // The grip must stay wholly on its own leaf and inside the pocket area.
        if ((pull.x ?? 0) < 12 || (pull.x ?? 0) + pullWidth > w - 12) {
          problems.push(`${tag} ${leaf.code}: pull hangs off the leaf`)
        }
      }
      // Interior boards must stop behind the rear leaf: both leaves travel the
      // full opening, so a shelf that reached the front painted a band across
      // the closed doors (the wall cupboard's shelf did exactly that).
      const boards = project.parts.filter((part) => ['shelf', 'upperShelf', 'divider'].includes(part.role))
      for (const board of boards) {
        const front = board.assembly.position[2] + board.assembly.size[2]
        const upper = board.role === 'upperShelf' || board.assembly.position[1] > project.options.height
        const opening = leaves.filter((leaf) => leaf.role.startsWith('upper') === upper)
        if (!opening.length) continue
        const rear = Math.min(...opening.map((leaf) => leaf.assembly.position[2]))
        if (front > rear - 1) {
          problems.push(`${tag} ${board.code}: board reaches z ${front.toFixed(0)}, rear leaf starts at ${rear.toFixed(0)}`)
        }
      }
      for (const role of ['top', 'bottom', 'upperTop', 'upperBottom']) {
        const panel = project.parts.find((part) => part.role === role)
        if (!panel) continue
        if (role.startsWith('upper') && !leaves.some((leaf) => leaf.role.startsWith('upper'))) continue
        const grooves = panel.features.filter((feature) => feature.kind === 'pocket' && feature.width === 12 && feature.depth === 10)
        if (grooves.length !== 2) problems.push(`${tag}: ${role} carries ${grooves.length} guide grooves`)
        for (const groove of grooves) {
          if ((groove.length ?? 0) < panel.width - 1) problems.push(`${tag}: ${role} groove is short`)
          if ((groove.y ?? 0) < 0 || (groove.y ?? 0) + 12 > panel.height) problems.push(`${tag}: ${role} groove is off the panel`)
        }
      }
      // Every pull must stay visible with the run closed: a leaf in front of it
      // may not cover its grip, or the shop cannot slide that leaf at all (the
      // middle leaf of a three-leaf run used to sit at the back, under both
      // front leaves, with its pull buried).
      for (const leaf of leaves) {
        const pocket = leaf.features.find((feature) => feature.kind === 'pocket')!
        const start = leaf.assembly.position[0] + pocket.x
        const end = start + (pocket.length ?? 0)
        for (const front of leaves) {
          if (front.assembly.position[2] <= leaf.assembly.position[2] + 0.5) continue
          const frontStart = front.assembly.position[0]
          const frontEnd = frontStart + front.width
          if (frontStart <= start + 0.5 && frontEnd >= end - 0.5) {
            problems.push(`${tag} ${leaf.code}: pull is hidden behind ${front.code}`)
          }
        }
      }
      // No two pulls may share the same sliding plane and x range: the hand
      // must be able to grab one leaf without touching its neighbour.
      const pulls = leaves.map((leaf) => {
        const pocket = leaf.features.find((feature) => feature.kind === 'pocket')!
        return { z: leaf.assembly.position[2], x: leaf.assembly.position[0] + pocket.x, w: pocket.length ?? 0 }
      })
      for (let a = 0; a < pulls.length; a += 1) {
        for (let b = a + 1; b < pulls.length; b += 1) {
          if (Math.abs(pulls[a].z - pulls[b].z) > 1) continue
          if (pulls[a].x < pulls[b].x + pulls[b].w && pulls[b].x < pulls[a].x + pulls[a].w) {
            problems.push(`${tag}: two pulls share one track`)
          }
        }
      }
    }
    expect(problems).toEqual([])
  })

  it('draws every leaf pull on its own leaf, not behind it', () => {
    const problems: string[] = []
    for (const entry of entries) {
      const project = catalogProject(entry)
      const drawn = previewBoxes(project)
      const leaves = project.parts.filter((part) => ['doorLeft', 'doorRight', 'upperDoorLeft', 'upperDoorRight'].includes(part.role))
      for (const leaf of leaves) {
        const pull = drawn.find((box) => box.key === `fitting:fitting-${leaf.code}-recess`)
        if (!pull) { problems.push(`${entry.id} ${leaf.code}: pull is not drawn`); continue }
        const depth = project.options.depth
        // The pull is milled into its own leaf: its face is the leaf's face,
        // so it cannot drift behind the leaf or paint over the carcass side.
        const pullFace = pull.position[2] + pull.size[2]
        const leafFace = leaf.assembly.position[2] + leaf.assembly.size[2]
        if (Math.abs(pullFace - leafFace) > 1.5) {
          problems.push(`${entry.id} ${leaf.code}: pull face at ${pullFace.toFixed(1)}, leaf face at ${leafFace.toFixed(1)}`)
        }
        if (pull.position[2] >= depth) problems.push(`${entry.id} ${leaf.code}: pull stands out of the carcass`)
        if (pull.position[0] < leaf.assembly.position[0] - 0.5
          || pull.position[0] + pull.size[0] > leaf.assembly.position[0] + leaf.width + 0.5) {
          problems.push(`${entry.id} ${leaf.code}: pull hangs off its leaf`)
        }
      }
    }
    expect(problems).toEqual([])
  })
})
