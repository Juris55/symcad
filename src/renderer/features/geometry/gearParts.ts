import { CylinderGeometry, type BufferGeometry } from 'three'
import { buildGeneratedPart, GENERATED_DEFAULTS, type GeneratedMeta, type GeneratedParams, type GeneratedPartKind } from './standardParts'
import { externalThreadRidge, mergeTriangles } from './thread'

/**
 * The eight drive families shown on the gear reference sheet. Spur, helical,
 * internal and rack come from the parametric gear generator; bevel and hypoid
 * taper that profile, while the worm and planetary sets are small assemblies
 * merged into one solid.
 */
export type GearPresetKind = 'spur' | 'helical' | 'internal' | 'bevel' | 'worm' | 'planetary' | 'rack' | 'hypoid'

export const GEAR_PRESETS: GearPresetKind[] = ['spur', 'helical', 'internal', 'bevel', 'worm', 'planetary', 'rack', 'hypoid']

const defaults = GENERATED_DEFAULTS.gear

function spur(params: Record<string, number> = {}): BufferGeometry {
  return buildGeneratedPart('gear', { ...defaults, ...params }, { type: 'spur' })
}

/** Squeeze the tooth ring towards the top to form a conical (bevel) gear. */
function taper(geometry: BufferGeometry, height: number, amount: number, shear = 0): BufferGeometry {
  const position = geometry.getAttribute('position')
  for (let index = 0; index < position.count; index += 1) {
    const y = position.getY(index)
    const factor = Math.max(0.2, 1 - amount * (y / height))
    position.setX(index, position.getX(index) * factor + shear * (y / height))
    position.setZ(index, position.getZ(index) * factor)
  }
  position.needsUpdate = true
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return geometry
}

function bevel(offset = 0): BufferGeometry {
  const height = 16
  const gear = spur({ teeth: 26, module: 2.5, thickness: height, bore: 18 })
  const tapered = taper(gear, height, 0.45, offset)
  const hub = new CylinderGeometry(16, 20, 8, 40)
  hub.translate(0, 4, 0)
  return mergeTriangles([tapered, hub])
}

function hypoid(): BufferGeometry {
  // A hypoid pair: the ring is a bevel with an offset axis, the pinion is a
  // smaller bevel rotated 90° so the two cones face each other.
  const ring = bevel(10)
  const pinion = taper(spur({ teeth: 14, module: 2.5, thickness: 14, bore: 12 }), 14, 0.45, 0)
  pinion.rotateZ(Math.PI / 2)
  pinion.translate(-34, 34, 0)
  return mergeTriangles([ring, pinion])
}

function worm(): BufferGeometry {
  const length = 70
  const shaftRadius = 7
  const shaft = new CylinderGeometry(shaftRadius, shaftRadius, length, 40)
  shaft.rotateZ(-Math.PI / 2)
  shaft.translate(0, 44, 0)
  const ridge = externalThreadRidge(shaftRadius + 2.5, 2, length - 2, 12, 18)
  ridge.rotateZ(-Math.PI / 2)
  ridge.translate(0, 44, 0)
  // Worm wheel below the shaft, teeth reaching up into the worm.
  const wheel = buildGeneratedPart('gear', { ...defaults, teeth: 30, module: 2.5, thickness: 14, bore: 20 }, { type: 'spur' })
  wheel.translate(0, 0, 0)
  const hub = new CylinderGeometry(19, 19, 18, 40)
  hub.translate(0, -2, 0)
  return mergeTriangles([shaft, ridge, wheel, hub])
}

function planetary(): BufferGeometry {
  const moduleSize = 2
  const sunTeeth = 18
  const planetTeeth = 15
  const ringTeeth = 48
  const thickness = 12
  const ring = buildGeneratedPart('gear', { ...defaults, teeth: ringTeeth, module: moduleSize, thickness, rim: 8 }, { type: 'internal' })
  const sun = buildGeneratedPart('gear', { ...defaults, teeth: sunTeeth, module: moduleSize, thickness, bore: 10 }, { type: 'spur' })
  const planets = [0, 1, 2].map((index) => {
    const gear = buildGeneratedPart('gear', { ...defaults, teeth: planetTeeth, module: moduleSize, thickness, bore: 8 }, { type: 'spur' })
    const angle = (index / 3) * Math.PI * 2
    const distance = ((sunTeeth + planetTeeth) * moduleSize) / 2
    gear.rotateY(angle + Math.PI / planetTeeth)
    gear.translate(Math.cos(angle) * distance, 0, Math.sin(angle) * distance)
    return gear
  })
  const carrier = new CylinderGeometry(42, 42, 6, 48)
  carrier.translate(0, -6, 0)
  return mergeTriangles([ring, sun, ...planets, carrier])
}

function rackAndPinion(): BufferGeometry {
  const rack = buildGeneratedPart('gear', { ...defaults, teeth: 12, module: 2, thickness: 12, rackHeight: 18 }, { type: 'rack' })
  const pinion = buildGeneratedPart('gear', { ...defaults, teeth: 18, module: 2, thickness: 12, bore: 10 }, { type: 'spur' })
  // Turn the pinion so its axis lies along Z and its teeth meet the rack.
  pinion.rotateX(Math.PI / 2)
  pinion.translate(0, 26, 6)
  return mergeTriangles([rack, pinion])
}

/** Editable parametric spec for the four generator-backed gear families. */
export function gearPresetSpec(kind: GearPresetKind): { params: GeneratedParams; meta: GeneratedMeta } | null {
  switch (kind) {
    case 'spur': return { params: { ...defaults, teeth: 24, module: 2, thickness: 12, bore: 18 }, meta: { type: 'spur' } }
    case 'helical': return { params: { ...defaults, teeth: 24, module: 2, thickness: 12, bore: 18, helixAngle: 20 }, meta: { type: 'helical' } }
    case 'internal': return { params: { ...defaults, teeth: 40, module: 2, thickness: 12, rim: 8 }, meta: { type: 'internal' } }
    default: return null
  }
}

/**
 * Every preset on the gear sheet, as a generator recipe. This is what makes an
 * inserted gear editable: the scene stores the recipe, not the baked mesh.
 */
export function gearPresetGenerator(kind: GearPresetKind): { kind: GeneratedPartKind; params: GeneratedParams; meta: GeneratedMeta } | null {
  if (kind === 'bevel') return { kind: 'bevelGear', params: {}, meta: {} }
  if (kind === 'worm') return { kind: 'wormGear', params: {}, meta: {} }
  if (kind === 'planetary') return { kind: 'planetaryGear', params: {}, meta: {} }
  if (kind === 'hypoid') return { kind: 'hypoidGear', params: {}, meta: {} }
  const spec = gearPresetSpec(kind)
  return spec ? { kind: 'gear', params: spec.params, meta: spec.meta } : null
}

export function buildGearPreset(kind: GearPresetKind): BufferGeometry {
  const spec = gearPresetSpec(kind)
  if (spec) return buildGeneratedPart('gear', spec.params, spec.meta)
  switch (kind) {
    case 'bevel': return bevel(0)
    case 'hypoid': return hypoid()
    case 'worm': return worm()
    case 'planetary': return planetary()
    case 'rack': return rackAndPinion()
    case 'spur': case 'helical': case 'internal': return spur()
  }
}
