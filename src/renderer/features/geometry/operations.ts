import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import { BoxGeometry, CylinderGeometry, Group, MeshStandardMaterial } from 'three'
import type { ParametricPart } from './model'
import { materialPreset } from './materials'

const evaluator = new Evaluator()
evaluator.useGroups = false

export function buildMountingPlate(part: ParametricPart): Group {
  const { width, depth, height, holeDiameter, holeSpacing } = part
  const preset = materialPreset(part.material)
  const plateMaterial = new MeshStandardMaterial({
    color: /^#[0-9a-f]{6}$/i.test(part.color) ? part.color : preset.color,
    metalness: preset.metalness,
    roughness: preset.roughness,
  })
  let solid = new Brush(new BoxGeometry(width, height, depth), plateMaterial)
  solid.updateMatrixWorld(true)
  // An exact hole list (an AI drawing analysis or the plate builder) replaces
  // the classic centred two-hole pattern with the drawing's real positions.
  if (part.holes?.length) {
    for (const hole of part.holes) {
      const cutter = new Brush(new CylinderGeometry(hole.diameter / 2, hole.diameter / 2, height + 2, 48), new MeshStandardMaterial())
      cutter.position.set(hole.x, 0, hole.z)
      cutter.updateMatrixWorld(true)
      solid = evaluator.evaluate(solid, cutter, SUBTRACTION)
      solid.geometry.computeVertexNormals()
    }
  } else {
    const cutter = new Brush(new CylinderGeometry(holeDiameter / 2, holeDiameter / 2, height + 2, 48), new MeshStandardMaterial())
    for (const x of [-holeSpacing / 2, holeSpacing / 2]) {
      cutter.position.set(x, 0, 0)
      cutter.updateMatrixWorld(true)
      solid = evaluator.evaluate(solid, cutter, SUBTRACTION)
      solid.geometry.computeVertexNormals()
    }
  }
  const result = new Group()
  result.add(solid)
  result.scale.setScalar(1 / 25)
  result.updateMatrixWorld(true)
  return result
}
