import type { GeneratedMeta, GeneratedParams, GeneratedPartKind } from './standardParts'

/**
 * One operation a part is built from. Parts in SymCad are generator recipes, so
 * this is the recipe written out in the order the buttons would be pressed:
 * sketch the profile, extrude or revolve it, then cut holes and threads.
 */
export interface BuildStep {
  /** Translation key of the operation (app.* / ui.* namespaces). */
  key: string
  /** Sizes that go with the operation, e.g. "Ø104,8". */
  note?: string
  /** Ribbon tab the button lives on, so the step can be replayed by hand. */
  tab?: 'design' | 'solid' | 'insert'
}

/** Which ribbon tab holds the command for an operation. */
export function stepTab(step: BuildStep): 'design' | 'solid' {
  if (step.tab) return step.tab === 'insert' ? 'solid' : step.tab
  return step.key === 'app.sketch' ? 'design' : 'solid'
}

const mm = (value: number, digits = 1) => `${Number(value.toFixed(digits))}`

/** Sketch profile ids used as step notes, mapped to their `ui.pb_*` label keys. */
const PROFILE_NOTES = new Set(['rect', 'square', 'circle', 'arc', 'polygon', 'slot', 'ellipse'])

/** Translation key for a step note that is a sketch profile id, if any. */
export function stepNoteKey(note: string | undefined): string | undefined {
  return note && PROFILE_NOTES.has(note) ? `ui.pb_${note}` : undefined
}

export function buildSteps(kind: GeneratedPartKind, params: GeneratedParams, meta: GeneratedMeta = {}): BuildStep[] {
  const p = params
  const steps: BuildStep[] = []
  const stepsFor = (list: BuildStep[]) => list.filter((step) => step.key)

  switch (kind) {
    case 'box':
      return stepsFor([
        { key: 'app.sketch', note: `□ ${mm(p.width ?? 0)} × ${mm(p.depth ?? 0)}` },
        { key: 'app.extrude', note: mm(p.height ?? 0) },
        ...(Number(p.fillet) > 0 ? [{ key: 'app.fillet', note: mm(p.fillet) }] : []),
      ])
    case 'cylinder':
      return [{ key: 'app.sketch', note: `Ø${mm(p.diameter ?? 0)}` }, { key: 'app.extrude', note: mm(p.height ?? 0) }]
    case 'sphere':
      return [{ key: 'app.sketch', note: `Ø${mm(p.diameter ?? 0)}` }, { key: 'app.revolve', note: mm(p.diameter ?? 0) }]
    case 'cone':
      return [
        { key: 'app.sketch', note: `Ø${mm(p.diameter ?? 0)} → Ø${mm(p.topDiameter ?? 0)}` },
        { key: 'app.extrude', note: mm(p.height ?? 0) },
      ]
    case 'prism':
      return [
        { key: 'app.sketch', note: `${Math.round(p.sides ?? 6)} × Ø${mm(p.diameter ?? 0)}` },
        { key: 'app.extrude', note: mm(p.height ?? 0) },
      ]
    case 'torus':
      return [{ key: 'app.sketch', note: `Ø${mm(p.tube ?? 0)}` }, { key: 'app.revolve', note: `Ø${mm(p.diameter ?? 0)}` }]
    case 'bolt':
      steps.push({ key: 'app.sketch', note: meta.head === 'socket' ? `Ø${mm(p.acrossFlats ?? 0)}` : `S${mm(p.acrossFlats ?? 0)}` })
      steps.push({ key: 'app.extrude', note: mm(p.headHeight ?? 0) })
      steps.push({ key: 'app.revolve', note: `Ø${mm(p.diameter ?? 0)} × ${mm(p.length ?? 0)}` })
      steps.push({ key: 'app.thread', note: `M${mm(p.diameter ?? 0)}×${mm(p.pitch ?? 0, 2)}` })
      return stepsFor(steps)
    case 'nut':
      steps.push({ key: 'app.sketch', note: `S${mm(p.acrossFlats ?? 0)}` })
      steps.push({ key: 'app.extrude', note: mm(p.height ?? 0) })
      steps.push({ key: 'app.holePattern', note: `Ø${mm(p.diameter ?? 0)}` })
      steps.push({ key: 'app.thread', note: `M${mm(p.diameter ?? 0)}×${mm(p.pitch ?? 0, 2)}` })
      return stepsFor(steps)
    case 'threadedRod':
      steps.push({ key: 'app.revolve', note: `Ø${mm(p.diameter ?? 0)} × ${mm(p.length ?? 0)}` })
      steps.push({ key: 'app.thread', note: `M${mm(p.diameter ?? 0)}×${mm(p.pitch ?? 0, 2)}` })
      steps.push({ key: 'app.holePattern', note: `Ø${mm(p.boreDiameter ?? 0)} × ${mm(p.boreDepth ?? 0)}` })
      steps.push({ key: 'app.thread', note: `M${mm(p.boreDiameter ?? 0)}×${mm(p.borePitch ?? 0, 2)}` })
      return stepsFor(steps)
    case 'threadedCylinder':
      steps.push({ key: 'app.revolve', note: `Ø${mm(p.diameter ?? 0)} × ${mm(p.length ?? 0)}` })
      steps.push({ key: 'app.thread', note: `M${mm(p.diameter ?? 0)}×${mm(p.pitch ?? 0, 2)}` })
      if (Number(p.chamfer) > 0) steps.push({ key: 'app.chamfer', note: mm(p.chamfer) })
      return stepsFor(steps)
    case 'gear': {
      const type = meta.type ?? 'spur'
      if (type === 'rack') {
        return [
          { key: 'app.sketch', note: `${Math.round(p.teeth ?? 0)} × m${mm(p.module ?? 0, 1)}` },
          { key: 'app.extrude', note: mm(p.thickness ?? 0) },
        ]
      }
      steps.push({ key: 'app.sketch', note: `${Math.round(p.teeth ?? 0)} × m${mm(p.module ?? 0, 1)}` })
      steps.push({ key: 'app.extrude', note: mm(p.thickness ?? 0) })
      if (type === 'helical') steps.push({ key: 'ui.p_helix_angle', note: `${mm(p.helixAngle ?? 0)}°` })
      if (type === 'internal') steps.push({ key: 'ui.p_rim', note: mm(p.rim ?? 0) })
      else steps.push({ key: 'app.holePattern', note: `Ø${mm(p.bore ?? 0)}` })
      return stepsFor(steps)
    }
    case 'bevelGear':
      return [
        { key: 'app.sketch', note: `${Math.round(p.teeth ?? 0)} × m${mm(p.module ?? 0, 1)}` },
        { key: 'app.extrude', note: mm(p.thickness ?? 0) },
        { key: 'app.holePattern', note: `Ø${mm(p.bore ?? 0)}` },
      ]
    case 'wormGear':
      return [
        { key: 'app.sketch', note: `${Math.round(p.wheelTeeth ?? 0)} × m${mm(p.module ?? 0, 1)}` },
        { key: 'app.extrude', note: mm(p.wheelThickness ?? 0) },
        { key: 'app.revolve', note: `Ø${mm(p.shaftDiameter ?? 0)} × ${mm(p.shaftLength ?? 0)}` },
        { key: 'app.thread', note: `m${mm(p.module ?? 0, 1)}` },
      ]
    case 'planetaryGear':
      return [
        { key: 'app.sketch', note: `${Math.round(p.ringTeeth ?? 0)}/${Math.round(p.sunTeeth ?? 0)} × m${mm(p.module ?? 0, 1)}` },
        { key: 'app.extrude', note: mm(p.thickness ?? 0) },
        { key: 'app.holePattern', note: `${Math.round(p.planets ?? 0)} × ${Math.round((Number(p.ringTeeth) - Number(p.sunTeeth)) / 2)}` },
      ]
    case 'hypoidGear':
      return [
        { key: 'app.sketch', note: `${Math.round(p.teeth ?? 0)}/${Math.round(p.pinionTeeth ?? 0)} × m${mm(p.module ?? 0, 1)}` },
        { key: 'app.extrude', note: mm(p.thickness ?? 0) },
        { key: 'app.holePattern', note: `Ø${mm(p.bore ?? 0)}` },
      ]
    case 'pulley': {
      const type = meta.type ?? 'v'
      steps.push({ key: 'app.sketch', note: `Ø${mm(p.diameter ?? 0)} × ${mm(p.width ?? 0)}` })
      steps.push({ key: 'app.revolve', note: meta.profile ?? 'SPA' })
      if (type === 'timing') steps.push({ key: 'ui.p_teeth', note: `${Math.round(p.teeth ?? 0)} × ${mm(p.pitch ?? 0, 1)}` })
      else if (type !== 'flat') steps.push({ key: 'ui.p_groove', note: `${Math.round(type === 'multi' ? p.grooves ?? 1 : 1)}` })
      steps.push({ key: 'app.holePattern', note: `Ø${mm(p.bore ?? 0)}` })
      return stepsFor(steps)
    }
    case 'sketch':
      return [{ key: 'app.sketch', note: meta.profile ?? 'rect' }, { key: 'app.extrude', note: mm(p.height ?? 0) }]
    case 'sheetMetalBracket':
      return stepsFor([
        { key: 'app.sketch', note: `${mm(p.width ?? 0)} × ${mm(p.depth ?? 0)}` },
        { key: 'app.extrude', note: `t ${mm(p.thickness ?? 0)}` },
        { key: 'ui.sheet_flange', note: `${mm(p.flangeHeight ?? 0)} × 2 · R${mm(p.bendRadius ?? 0)}` },
        { key: 'app.holePattern', note: `${Math.round(p.holeCount ?? 0)} × Ø${mm(p.holeDiameter ?? 0)}` },
        { key: 'ui.sheet_flat', note: 'DXF' },
      ])
    case 'flywheelHousing':
      return stepsFor([
        { key: 'app.sketch', note: `□ ${mm(p.size ?? 0)} · R${mm(p.cornerRadius ?? 0)}` },
        { key: 'app.extrude', note: `${mm(p.flangeThickness ?? 0)} / ${mm(p.height ?? 0)}` },
        { key: 'ui.p_boss_diameter', note: `Ø${mm(p.bodyDiameter ?? 0)} · R${mm(p.bossRadius ?? 0)}` },
        { key: 'ui.p_ribs', note: `${Math.round(p.ribs ?? 0)} × ${mm(p.ribThickness ?? 0)}` },
        { key: 'ui.p_wall', note: mm(p.wall ?? 0) },
        { key: 'app.holePattern', note: `Ø${mm(p.bore ?? 0)} + Ø${mm(p.bearingBore ?? 0)} × ${mm(p.bearingDepth ?? 0)}` },
        { key: 'app.holePattern', note: `${Math.round(p.tapCount ?? 0)} × M${mm(p.tapDrill ?? 0)} · PCD ${mm(p.pcd ?? 0)}` },
        { key: 'app.thread', note: `M${mm(p.tapDrill ?? 0)}×${mm(p.tapPitch ?? 0, 2)}` },
        { key: 'ui.p_cb_count', note: `${Math.round(p.cbCount ?? 0)} × Ø${mm(p.cbDrill ?? 0)}/Ø${mm(p.cbDiameter ?? 0)} × ${mm(p.cbDepth ?? 0)} · PCD ${mm(p.cbPcd ?? 0)}` },
        { key: 'app.chamfer', note: '1.5×45°' },
      ])
    case 'supportBracket':
      return stepsFor([
        { key: 'app.sketch', note: `□ ${mm(p.length ?? 0)} × ${mm(p.width ?? 0)} · R${mm(p.cornerRadius ?? 0)}` },
        { key: 'app.extrude', note: mm(p.baseHeight ?? 0) },
        { key: 'ui.p_pad_size', note: `${mm(p.padSize ?? 0)} · ${mm(p.armAngle ?? 0)}°` },
        { key: 'ui.p_boss_diameter', note: `Ø${mm(p.bossDiameter ?? 0)}` },
        { key: 'app.holePattern', note: `Ø${mm(p.bore ?? 0)}` },
      ])
    case 'electronicsEnclosure':
      return stepsFor([
        { key: 'app.sketch', note: `□ ${mm(p.length ?? 0)} × ${mm(p.width ?? 0)} · R${mm(p.cornerRadius ?? 0)}` },
        { key: 'app.extrude', note: mm(p.height ?? 0) },
        { key: 'ui.p_wall', note: `${mm(p.wall ?? 0)} / ${mm(p.floor ?? 0)}` },
        { key: 'app.holePattern', note: `M4 × 4 · M3 × 2` },
        { key: 'app.thread', note: `M4 · M3` },
      ])
    case 'vBeltPulley':
      return stepsFor([
        { key: 'app.sketch', note: `Ø${mm(p.flangeDiameter ?? 0)} × ${mm(p.width ?? 0)}` },
        { key: 'app.revolve', note: `Ø${mm(p.hubDiameter ?? 0)} / Ø${mm(p.outerDiameter ?? 0)} / Ø${mm(p.flangeDiameter ?? 0)}` },
        { key: 'ui.p_groove', note: `3 × ${mm(p.groovePitch ?? 0)} · ${mm(p.grooveAngle ?? 0)}°` },
        { key: 'app.holePattern', note: `Ø${mm(p.bore ?? 0)}` },
        { key: 'app.thread', note: `M${mm(p.crossHole ?? 0)}` },
        { key: 'app.chamfer', note: mm(p.chamfer ?? 0) },
      ])
    case 'wormPulley':
      return stepsFor([
        { key: 'app.sketch', note: `Ø${mm(p.outerDiameter ?? 0)} × ${mm(p.width ?? 0)}` },
        { key: 'app.revolve', note: `Ø${mm(p.rootDiameter ?? 0)} / Ø${mm(p.hubDiameter ?? 0)}` },
        { key: 'ui.p_groove', note: `${Math.round(p.grooves ?? 0)} × ${mm(p.grooveAngle ?? 0)}° / ${mm(p.groovePitch ?? 0)}` },
        { key: 'app.fillet', note: `R${mm(p.grooveFillet ?? 0)}` },
        { key: 'app.holePattern', note: `${Math.round(p.holeCount ?? 0)} × Ø${mm(p.holeDiameter ?? 0)} · PCD ${mm(p.pcd ?? 0)}` },
        { key: 'ui.p_counter_bore', note: `Ø${mm(p.counterBore ?? 0)} × ${mm(p.counterDepth ?? 0)}` },
        { key: 'app.holePattern', note: `Ø${mm(p.bore ?? 0)}` },
        { key: 'ui.p_keyway', note: `${mm(p.keyway ?? 0)} × ${mm(p.keywayDepth ?? 0, 1)}` },
        { key: 'app.chamfer', note: mm(p.chamfer ?? 0) },
      ])
    default:
      return []
  }
}
