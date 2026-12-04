import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Shape } from 'three'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import { allFeatureOps, type FurnitureFeature, type FurnitureOp, type FurniturePart } from './furniture'

/**
 * The part as the machine leaves it.
 *
 * Until now the Furniture tab wrote a correct G-code program but created a plain
 * box in the 3D view, so a joiner could not see whether the hinge cups, shelf
 * pins, grooves or door profile were in the right place. This builder turns the
 * exact same operations that feed the post-processor into real cutters and
 * subtracts them from the panel. The blank, the program and the picture are
 * therefore one model.
 */
const evaluator = new Evaluator()
evaluator.useGroups = false
evaluator.attributes = ['position', 'normal']

const brushOf = (geometry: BufferGeometry): Brush => {
  const brush = new Brush(geometry)
  brush.updateMatrixWorld(true)
  return brush
}

/** Panel coordinates: X across the width, Z along the height, Y through the thickness. */
const toX = (op: FurnitureOp, part: FurniturePart) => op.x - part.width / 2
const toZ = (op: FurnitureOp, part: FurniturePart) => part.height / 2 - op.y

function verticalBore(op: FurnitureOp, part: FurniturePart): BufferGeometry {
  const through = op.depth >= part.thickness - 0.01
  const length = through ? part.thickness + 2 : op.depth + 0.6
  const geometry = new CylinderGeometry(op.diameter / 2, op.diameter / 2, length, Math.max(12, Math.min(48, Math.round(op.diameter * 2))))
  // A blind bore opens on the top face and stops short of the bottom.
  geometry.translate(toX(op, part), part.thickness / 2 - length / 2 + (through ? 0 : 0.6), toZ(op, part))
  return geometry
}

function horizontalBore(op: FurnitureOp, part: FurniturePart): BufferGeometry {
  const length = Math.min(op.depth, part.thickness * 2) + 0.6
  const radius = op.diameter / 2
  // Keep the bore inside the edge: a feature entered at y = 0 means the face
  // side, so the cutter is pulled in by its own radius instead of hanging over
  // the corner.
  const limit = Math.max(0, part.thickness / 2 - radius)
  const centreY = Math.max(-limit, Math.min(limit, part.thickness / 2 - op.y))
  const geometry = new CylinderGeometry(radius, radius, length, Math.max(12, Math.min(40, Math.round(op.diameter * 2))))
  // Cylinders are built along Y; rotate each edge's bore into the panel.
  if (op.setup === 'side-left' || op.setup === 'side-right') {
    geometry.rotateZ(Math.PI / 2)
    const sign = op.setup === 'side-left' ? -1 : 1
    // y is measured from the top face, x runs along the panel height.
    geometry.translate(sign * (part.width / 2 - length / 2), centreY, part.height / 2 - op.x)
  } else {
    geometry.rotateX(Math.PI / 2)
    const front = op.setup === 'side-front'
    const z = front ? part.height / 2 - length / 2 : -part.height / 2 + length / 2
    geometry.translate(toX(op, part), centreY, z)
  }
  return geometry
}

function grooveCutter(op: FurnitureOp, part: FurniturePart): BufferGeometry {
  const length = Math.max(1, op.length ?? 100)
  const width = Math.max(0.8, op.width || op.diameter)
  const depth = Math.min(op.depth, part.thickness - 1)
  const geometry = new BoxGeometry(length, depth + 0.6, width)
  const angle = ((op.angle ?? 0) * Math.PI) / 180
  // A groove starts at (x, y) and runs `length` along `angle`.
  const cx = toX(op, part) + Math.cos(angle) * length / 2
  const cz = toZ(op, part) - Math.sin(angle) * length / 2
  geometry.rotateY(-angle)
  geometry.translate(cx, part.thickness / 2 - depth / 2 + 0.3, cz)
  return geometry
}

function pocketCutter(op: FurnitureOp, part: FurniturePart): BufferGeometry {
  const length = Math.max(1, op.length ?? 100)
  const width = Math.max(1, op.width ?? 60)
  const depth = Math.min(op.depth, part.thickness - 1)
  const centreX = toX(op, part) + length / 2
  const centreY = part.thickness / 2 - depth / 2 + 0.3
  const centreZ = toZ(op, part) - width / 2
  const plan = op.shape ?? 'rect'
  if (plan === 'round' || plan === 'oval') {
    // A round pocket is a straight cylinder into the face; an oval one is the
    // same cylinder stretched along X. `length` runs along X and `width` along Z.
    const geometry = new CylinderGeometry(1, 1, depth + 0.6, 48)
    geometry.rotateX(Math.PI / 2)
    const roundRadius = Math.min(length, width) / 2
    geometry.scale(plan === 'round' ? roundRadius : length / 2, plan === 'round' ? roundRadius : width / 2, 1)
    geometry.computeVertexNormals()
    geometry.translate(centreX, centreY, centreZ)
    return geometry
  }
  // A rectangular finger pull has rounded corners; the radius is honoured up to
  // the size the pocket can take.
  const radius = Math.min(Math.max(0, op.radius ?? 0), Math.min(length, width) / 2 - 0.01)
  if (radius <= 0.2) {
    const geometry = new BoxGeometry(length, depth + 0.6, width)
    geometry.translate(centreX, centreY, centreZ)
    return geometry
  }
  const halfX = length / 2
  const halfY = width / 2
  const shape = new Shape()
  shape.moveTo(-halfX + radius, -halfY)
  shape.lineTo(halfX - radius, -halfY)
  shape.absarc(halfX - radius, -halfY + radius, radius, -Math.PI / 2, 0, false)
  shape.lineTo(halfX, halfY - radius)
  shape.absarc(halfX - radius, halfY - radius, radius, 0, Math.PI / 2, false)
  shape.lineTo(-halfX + radius, halfY)
  shape.absarc(-halfX + radius, halfY - radius, radius, Math.PI / 2, Math.PI, false)
  shape.lineTo(-halfX, -halfY + radius)
  shape.absarc(-halfX + radius, -halfY + radius, radius, Math.PI, Math.PI * 1.5, false)
  // Extrude into the thickness: the section turns so the pocket opens on the
  // top face (+Y) and the rounded plan stays the plan the shop asked for.
  const extruded = new ExtrudeGeometry(shape, { depth: depth + 0.6, bevelEnabled: false, curveSegments: 8 })
  extruded.rotateX(-Math.PI / 2)
  extruded.translate(centreX, part.thickness / 2 - depth - 0.3, centreZ)
  return extruded
}

function profileCutter(op: FurnitureOp, part: FurniturePart): BufferGeometry {
  // The door profile is a shallow round-over around the whole face.
  const border = Math.max(4, Math.min(14, op.diameter * 1.4))
  const depth = Math.min(op.depth, part.thickness / 2)
  const pieces: BufferGeometry[] = []
  const y = part.thickness / 2 - depth / 2 + 0.3
  const add = (w: number, d: number, x: number, z: number) => {
    const box = new BoxGeometry(w, depth + 0.6, d)
    box.translate(x, y, z)
    pieces.push(box)
  }
  add(part.width, border, 0, part.height / 2 - border / 2)
  add(part.width, border, 0, -part.height / 2 + border / 2)
  add(border, part.height - border * 2, -part.width / 2 + border / 2, 0)
  add(border, part.height - border * 2, part.width / 2 - border / 2, 0)
  return mergeBoxes(pieces)
}

function engraveCutter(op: FurnitureOp, part: FurniturePart): BufferGeometry {
  const length = Math.max(1, op.length ?? 60)
  const width = Math.max(0.6, op.width || op.diameter)
  const depth = Math.min(op.depth, 3)
  const angle = ((op.angle ?? 0) * Math.PI) / 180
  const geometry = new BoxGeometry(length, depth + 0.4, width)
  geometry.rotateY(-angle)
  geometry.translate(
    toX(op, part) + Math.cos(angle) * length / 2,
    part.thickness / 2 - depth / 2 + 0.2,
    toZ(op, part) - Math.sin(angle) * length / 2,
  )
  return geometry
}

/** Collect triangles without a dependency: the CSG step accepts a merged buffer. */
function mergeBoxes(geometries: BufferGeometry[]): BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  for (const geometry of geometries) {
    const position = geometry.getAttribute('position')
    const normal = geometry.getAttribute('normal')
    const index = geometry.getIndex()
    const push = (vertex: number) => {
      positions.push(position.getX(vertex), position.getY(vertex), position.getZ(vertex))
      normals.push(normal.getX(vertex), normal.getY(vertex), normal.getZ(vertex))
    }
    if (index) for (let i = 0; i < index.count; i += 1) push(index.getX(i))
    else for (let i = 0; i < position.count; i += 1) push(i)
    geometry.dispose()
  }
  const merged = new BufferGeometry()
  merged.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  merged.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  return merged
}

function cutterFor(op: FurnitureOp, part: FurniturePart): BufferGeometry {
  if (op.kind === 'drill') return op.orientation === 'horizontal' ? horizontalBore(op, part) : verticalBore(op, part)
  if (op.kind === 'groove') return grooveCutter(op, part)
  if (op.kind === 'pocket') return pocketCutter(op, part)
  if (op.kind === 'profile' || op.kind === 'contour') return profileCutter(op, part)
  return engraveCutter(op, part)
}

/**
 * The finished panel: the blank minus every bore, groove, pocket, profile and
 * engraving the program will cut. A failed boolean keeps the panel and the other
 * cuts, so one odd cutter never loses the part.
 */
export function buildFurnitureGeometry(features: FurnitureFeature[], part: FurniturePart): BufferGeometry {
  const ops = allFeatureOps(features, part)
  let current: Brush = brushOf(new BoxGeometry(part.width, part.thickness, part.height))
  for (const op of ops) {
    const cutter = cutterFor(op, part)
    try {
      const next = evaluator.evaluate(current, brushOf(cutter), SUBTRACTION)
      current = next
    } catch {
      // A cutter the evaluator cannot handle is skipped; the rest still cuts.
    } finally {
      cutter.dispose()
    }
  }
  const geometry = current.geometry.clone()
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}
