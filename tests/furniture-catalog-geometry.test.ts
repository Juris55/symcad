import { describe, expect, it } from 'vitest'
import { FURNITURE_CATALOG, catalogProject, type CatalogEntry } from '../src/renderer/features/manufacturing/furnitureCatalog'
import { FURNITURE_SAMPLES, sampleProject } from '../src/renderer/features/manufacturing/furnitureSamples'
import { type FurnitureProject, type FurnitureProjectKind, type ProjectPart } from '../src/renderer/features/manufacturing/furnitureProjects'

/**
 * Whole-catalogue geometry audit.
 *
 * A catalogue row is only useful if the piece it opens can actually be built:
 * every panel positive, no two panels inside each other, every front on the
 * front face, no floating shelf in mid-air. The audit walks every model the
 * catalogue and the sample library offer and reports the problems, so a bad
 * dimension or a misplaced door is caught here instead of in the workshop.
 */

interface Aabb { min: [number, number, number]; max: [number, number, number] }

const boxOf = (part: ProjectPart): Aabb => {
  const [x, y, z] = part.assembly.position
  const [w, h, d] = part.assembly.size
  return { min: [x, y, z], max: [x + w, y + h, z + d] }
}

const overlapVolume = (first: Aabb, second: Aabb): number => {
  let volume = 1
  for (let axis = 0; axis < 3; axis += 1) {
    const span = Math.min(first.max[axis], second.max[axis]) - Math.max(first.min[axis], second.min[axis])
    if (span <= 0) return 0
    volume *= span
  }
  return volume
}

const volumeOf = (box: Aabb): number => (box.max[0] - box.min[0]) * (box.max[1] - box.min[1]) * (box.max[2] - box.min[2])

/** Grown by `by` on every side, so "touching" counts as joined. */
const grown = (box: Aabb, by: number): Aabb => ({
  min: [box.min[0] - by, box.min[1] - by, box.min[2] - by],
  max: [box.max[0] + by, box.max[1] + by, box.max[2] + by],
})

const joinable = (first: Aabb, second: Aabb): boolean => overlapVolume(grown(first, 1.5), grown(second, 1.5)) > 0

const FRONT_ROLES = new Set(['doorLeft', 'doorRight', 'upperDoorLeft', 'upperDoorRight', 'drawerFront', 'filler'])

export interface Issue {
  model: string
  kind: FurnitureProjectKind
  issue: string
}

/** Everything suspicious about one built project, as plain strings. */
export function projectIssues(project: FurnitureProject): string[] {
  const issues: string[] = []
  const options = project.options
  const parts = project.parts
  const W = options.width
  const H = options.height
  const D = options.depth

  if (!parts.length) return ['project has no parts']
  // A kitchen run carries a separate wall cabinet row above the base; a desk
  // can carry a hutch; both legitimately rise above the base height.
  const upperRun = options.upperHeight > 0 ? options.upperGap + options.upperHeight + (options.worktopThickness || 38) : 0
  const topLimit = H + (options.mount === 'wall' ? 1400 : 0) + upperRun + (options.hutch ? 620 : 0) + 160
  const codes = new Set<string>()
  for (const part of parts) {
    if (codes.has(part.code)) issues.push(`duplicate code ${part.code}`)
    codes.add(part.code)
    const { width, height, thickness } = part
    const [sw, sh, sd] = part.assembly.size
    if (![width, height, thickness, sw, sh, sd].every((value) => Number.isFinite(value) && value > 0)) {
      issues.push(`non-positive size on ${part.code} ${width}x${height}x${thickness} / ${sw}x${sh}x${sd}`)
    }
    if (!part.assembly.position.every((value) => Number.isFinite(value))) issues.push(`non-finite position on ${part.code}`)
    // The flat size and the placed size must agree: a rotated part is fine,
    // but one of the three dimensions has to match the panel thickness.
    const dims = [sw, sh, sd].sort((a, b) => a - b)
    const thicknessFits = dims.some((value) => Math.abs(value - thickness) < 0.01)
      || (part.role === 'slat' && dims.some((value) => value <= 60))
    if (!thicknessFits) issues.push(`thickness ${thickness} does not match placed size ${sw}x${sh}x${sd} on ${part.code}`)
    const box = boxOf(part)
    if (box.min[1] < -0.5) issues.push(`${part.code} (${part.role}) is below the floor: y=${box.min[1]}`)
    if (box.max[1] > topLimit) issues.push(`${part.code} (${part.role}) is ${Math.round(box.max[1] - topLimit)} mm above the model top`)
  }

  // Interpenetration: a groove deliberately swallows a few mm, so only a
  // substantial intersection counts as a mistake. A tenon into a leg or a
  // rung screwed into a post is joinery, not a collision.
  const joineryPair = (first: ProjectPart, second: ProjectPart): boolean => {
    const roles = [first.role, second.role].sort().join('/')
    return roles === 'apron/leg' || roles === 'bedPost/slat'
      // A drawer bottom is seated in a groove in the back and sides.
      || roles === 'drawerBack/drawerBottom' || roles === 'drawerBottom/drawerSide'
  }
  for (let first = 0; first < parts.length; first += 1) {
    for (let second = first + 1; second < parts.length; second += 1) {
      const firstBox = boxOf(parts[first])
      const secondBox = boxOf(parts[second])
      const overlap = overlapVolume(firstBox, secondBox)
      const smaller = Math.min(volumeOf(firstBox), volumeOf(secondBox))
      if (overlap > 1 && overlap > smaller * 0.05 && !joineryPair(parts[first], parts[second])) {
        const ratio = Math.round((overlap / smaller) * 100)
        issues.push(`${parts[first].code}(${parts[first].role}) and ${parts[second].code}(${parts[second].role}) overlap ${ratio}%`)
      }
    }
  }
  // Floating panels: every part must touch at least one neighbour. A sliding
  // leaf hangs on its own track with a few millimetres of clearance, so it is
  // allowed to touch nothing.
  const slidingLeaf = (part: ProjectPart): boolean =>
    options.doorStyle === 'sliding' && (part.role === 'doorLeft' || part.role === 'doorRight')
  for (let first = 0; first < parts.length; first += 1) {
    if (slidingLeaf(parts[first])) continue
    const firstBox = boxOf(parts[first])
    let connected = false
    for (let second = 0; second < parts.length && !connected; second += 1) {
      if (second !== first) connected = joinable(firstBox, boxOf(parts[second]))
    }
    if (!connected && parts.length > 1) issues.push(`${parts[first].code} (${parts[first].role}) floats free`)
  }
  if (options.mount !== 'wall') {
    const floor = Math.min(...parts.map((part) => boxOf(part).min[1]))
    if (floor > 2) issues.push(`nothing reaches the floor: lowest part is ${floor} mm up`)
  }

  // Fronts must sit in front of the carcass, not inside it. A front that faces
  // sideways (the drawers under a bed) is measured on its own axis instead.
  const fronts = parts.filter((part) => FRONT_ROLES.has(part.role))
  for (const front of fronts) {
    const box = boxOf(front)
    const [, frontSh, frontSd] = front.assembly.size
    const facesFront = Math.abs(frontSd - front.thickness) < 0.01 && frontSd < frontSh
    const frontDoor = front.role === 'doorLeft' || front.role === 'doorRight' || front.role === 'upperDoorLeft' || front.role === 'upperDoorRight' || front.role === 'drawerFront'
    if (!frontDoor || !facesFront) continue
    const z = box.min[2]
    // A sliding leaf is not hung on the carcass face: it runs inside the
    // cabinet in the top and bottom grooves, so it is measured the other way.
    if (slidingLeaf(front)) {
      if (z < 0.5) issues.push(`${front.code} (${front.role}) starts outside the carcass (${z})`)
      if (z + frontSd > D + 0.01) issues.push(`${front.code} (${front.role}) sticks out of the carcass (${Math.round(z + frontSd - D)} mm)`)
      continue
    }
    // A table front sits under the overhanging top, set back to the apron
    // plane rather than flush with the table edge.
    const underTop = project.kind === 'table' || project.kind === 'desk' || project.kind === 'coffee'
    const depthLimit = front.role === 'upperDoorLeft' || front.role === 'upperDoorRight' ? (options.upperDepth || D) : D
    if (z < depthLimit - (underTop ? 140 : 2)) issues.push(`${front.code} (${front.role}) is ${depthLimit - z} mm inside the carcass`)
    if (box.max[0] > W + 40 || box.min[0] < -60) issues.push(`${front.code} (${front.role}) overhangs the carcass in X (${box.min[0]}..${box.max[0]} of ${W})`)
    const frontTopLimit = H + (options.mount === 'wall' ? 1400 : 0) + upperRun + (options.hutch ? 620 : 0) + 120
    if (box.max[1] > frontTopLimit) issues.push(`${front.code} (${front.role}) rises above the model (${box.max[1]} > ${frontTopLimit})`)
  }

  // Two fronts of the same face may not occupy the same space.
  for (let first = 0; first < fronts.length; first += 1) {
    for (let second = first + 1; second < fronts.length; second += 1) {
      const overlap = overlapVolume(boxOf(fronts[first]), boxOf(fronts[second]))
      if (overlap > 1) issues.push(`fronts ${fronts[first].code} and ${fronts[second].code} overlap`)
    }
  }

  // A shelf wider than the clear inside would not go in.
  for (const shelf of parts.filter((part) => part.role === 'shelf' || part.role === 'upperShelf')) {
    const [, , depth] = shelf.assembly.size
    if (depth > D + 1 && shelf.role === 'shelf') issues.push(`shelf ${shelf.code} is deeper than the carcass (${depth} > ${D})`)
  }

  return issues
}

const models: Array<{ id: string; name: string; build: () => FurnitureProject }> = [
  ...FURNITURE_CATALOG.map((entry: CatalogEntry) => ({
    id: entry.id,
    name: entry.name,
    build: () => catalogProject(entry),
  })),
  ...FURNITURE_SAMPLES.map((sample) => ({
    id: sample.id,
    name: sample.name,
    build: () => sampleProject(sample),
  })),
]

describe('furniture catalogue geometry audit', () => {
  const report: Issue[] = []
  const built: Array<{ id: string; project: FurnitureProject; issues: string[] }> = []
  for (const model of models) {
    const project = model.build()
    const issues = projectIssues(project)
    built.push({ id: model.id, project, issues })
    for (const issue of issues) report.push({ model: model.id, kind: project.kind, issue })
  }

  it('prints the audit and fails on the blockers', () => {
    const rows = built.map((entry) => `${entry.issues.length ? 'WARN' : 'ok  '} ${entry.id} (${entry.project.kind}) ${entry.project.parts.length} parts${entry.issues.length ? `: ${entry.issues.slice(0, 4).join(' | ')}` : ''}`)
    // eslint-disable-next-line no-console
    console.log(`\nFurniture catalogue audit: ${built.length} models, ${report.length} issues\n${rows.join('\n')}\n`)
    expect(built.length).toBeGreaterThan(0)
  })

  it('every model builds a sane bill of parts', () => {
    const hardFailures = built.flatMap((entry) => entry.issues
      .filter((issue) => /no parts|non-positive|non-finite|duplicate|does not match placed size/.test(issue))
      .map((issue) => `${entry.id}: ${issue}`))
    expect(hardFailures).toEqual([])
  })

  it('keeps the whole catalogue free of interpenetrating or floating panels', () => {
    const layout = built.flatMap((entry) => entry.issues
      .filter((issue) => /overlap|floats free|inside the carcass|overhangs/.test(issue))
      .map((issue) => `${entry.id}: ${issue}`))
    expect(layout).toEqual([])
  })
})
