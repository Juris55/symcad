import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Box, Boxes, Circle, Cog, Cone, Cylinder, Disc, Hexagon, Layers3, PencilRuler, Wrench, X,
} from 'lucide-react'
import {
  BOLT_HEAD_STYLES, GENERATED_DEFAULTS, GENERATED_META_DEFAULTS, GENERATED_PARAM_KEYS, PARAM_LABEL_KEYS, buildGeneratedPart,
  defaultSpec, generatedLabelKey, generatedMetrics, type GeneratedMeta, type GeneratedParams,
  type GeneratedPartKind, type GeneratedSpec,
} from '../../features/geometry/standardParts'
import { DRAWING_PARTS } from '../../features/geometry/drawingParts'
import { buildSteps, stepNoteKey, stepTab } from '../../features/geometry/buildSteps'
import {
  GEAR_MODULES, GEAR_TEETH_PRESETS, GEAR_TYPES, METRIC_THREADS, PULLEY_TYPES, SKETCH_PROFILES,
  TIMING_PITCHES, V_PROFILES, type GearType, type PulleyType, type SketchPlane, type SketchProfile,
  threadSizeFor,
} from '../../features/geometry/standards'
import { ActionButton } from '../settings/controls'
import QuickNumber from './QuickNumber'

interface PartBuilderDialogProps {
  initialKind: GeneratedPartKind
  /** When set, the builder edits this existing part instead of creating a new one. */
  editing?: { name: string; params: GeneratedParams; meta?: GeneratedMeta }
  /** Top of the last part in mm above the bed; pre-fills the box base height. */
  baseHeight?: number
  onClose: () => void
  onCreate: (spec: GeneratedSpec) => void
}

const COUNT_PARAMS = ['teeth', 'sides', 'turns', 'splineTeeth', 'grooves', 'planets', 'holeCount', 'wheelTeeth', 'ringTeeth', 'sunTeeth', 'pinionTeeth', 'probeCount', 'flutes', 'slotCount', 'capRibs', 'capSupportSlots']
const ANGLE_PARAMS = ['pressureAngle', 'helixAngle']

function stepFor(key: string): number {
  if (COUNT_PARAMS.includes(key)) return 1
  if (ANGLE_PARAMS.includes(key)) return 0.5
  if (key === 'module' || key === 'pitch' || key === 'borePitch' || key === 'addendum' || key === 'dedendum') return 0.05
  if (key === 'acrossFlats' || key === 'crown' || key === 'edgeRadius') return 0.5
  return 1
}

function minFor(key: string): number {
  if (key === 'teeth') return 3
  if (key === 'sides') return 3
  if (key === 'turns') return 1
  if (key === 'splineTeeth') return 1
  if (key === 'wire') return 0.2
  if (['lobeWidth', 'lobeDepth', 'lipHeight', 'knobHole', 'probeCount', 'probeDiameter', 'wireHole', 'powerHole', 'flutes', 'fluteDepth', 'recessDiameter', 'recessDepth',
    'boxLobeExtra', 'boxProbeWidth', 'boxProbeHeight', 'boxWireHole', 'boxPowerHole', 'boxScrewHole', 'boxLipInset', 'boxLipThickness', 'boxClipHole', 'boxButtonHole'].includes(key)) return 0
  if (key === 'grooves') return 1
  if (key === 'module' || key === 'pitch' || key === 'borePitch') return 0.05
  if (key === 'edgeRadius') return 0.2
  if (key === 'bore' || key === 'topDiameter' || key === 'fillet') return 0
  return 0.1
}

function Chips<T extends string | number>({ label, options, value, onSelect }: {
  label?: string
  options: { value: T; label: string; title?: string }[]
  value: T
  onSelect: (value: T) => void
}) {
  return (
    <div className="pb-chips" role="group" aria-label={label}>
      {label ? <span className="pb-chips-label">{label}</span> : null}
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          className={`pb-chip${option.value === value ? ' on' : ''}`}
          title={option.title ?? option.label}
          aria-pressed={option.value === value}
          onClick={() => onSelect(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

const FAMILIES: { id: string; labelKey: string; icon: typeof Box; kinds: { kind: GeneratedPartKind; labelKey: string; icon: typeof Box }[] }[] = [
  {
    id: 'primitives', labelKey: 'solidCreate', icon: Box,
    kinds: [
      { kind: 'box', labelKey: 'primitiveBox', icon: Box },
      { kind: 'cylinder', labelKey: 'cylinder', icon: Cylinder },
      { kind: 'sphere', labelKey: 'sphere', icon: Circle },
      { kind: 'cone', labelKey: 'cone', icon: Cone },
      { kind: 'torus', labelKey: 'torus', icon: Disc },
      { kind: 'prism', labelKey: 'prism', icon: Hexagon },
      { kind: 'coil', labelKey: 'coil', icon: Cog },
      { kind: 'splineShaft', labelKey: 'splineShaft', icon: Wrench },
      { kind: 'rib', labelKey: 'rib', icon: Layers3 },
      { kind: 'pipe', labelKey: 'pipe', icon: Circle },
    ],
  },
  {
    id: 'threads', labelKey: 'thread', icon: Wrench,
    kinds: [
      { kind: 'bolt', labelKey: 'pb_thread_external', icon: Wrench },
      { kind: 'nut', labelKey: 'pb_thread_internal', icon: Hexagon },
      { kind: 'threadedRod', labelKey: 'pb_thread_both', icon: Cylinder },
      { kind: 'threadedCylinder', labelKey: 'pb_thread_cylinder', icon: Cylinder },
    ],
  },
  {
    id: 'drives', labelKey: 'gear', icon: Cog,
    kinds: [
      { kind: 'gear', labelKey: 'gear', icon: Cog },
      { kind: 'bevelGear', labelKey: 'gear_preset_bevel', icon: Cog },
      { kind: 'wormGear', labelKey: 'gear_preset_worm', icon: Cog },
      { kind: 'planetaryGear', labelKey: 'gear_preset_planetary', icon: Cog },
      { kind: 'hypoidGear', labelKey: 'gear_preset_hypoid', icon: Cog },
      { kind: 'pulley', labelKey: 'pb_pulley', icon: Disc },
    ],
  },
  {
    id: 'sheetMetal', labelKey: 'sheet', icon: Layers3,
    kinds: [{ kind: 'sheetMetalBracket', labelKey: 'pb_sheet_bracket', icon: Layers3 }],
  },
  {
    id: 'printed', labelKey: 'pb_printed_family', icon: Boxes,
    kinds: [
      { kind: 'printedBox', labelKey: 'printed_box', icon: Boxes },
      { kind: 'printedMicrophone', labelKey: 'printed_microphone', icon: Boxes },
      { kind: 'printedTripod', labelKey: 'printed_tripod', icon: Boxes },
      { kind: 'printedCap', labelKey: 'printed_cap', icon: Boxes },
    ],
  },
  {
    id: 'handles', labelKey: 'pb_handles_family', icon: Wrench,
    kinds: [{ kind: 'universalHandle', labelKey: 'universal_handle', icon: Wrench }],
  },
  {
    id: 'drawings', labelKey: 'drawing_parts', icon: Boxes,
    kinds: DRAWING_PARTS.map((kind) => ({ kind, labelKey: `drawing_${kind}`, icon: Boxes })),
  },
  {
    id: 'sketch', labelKey: 'pickPlane', icon: PencilRuler,
    kinds: [{ kind: 'sketch', labelKey: 'pickPlane', icon: Layers3 }],
  },
]

function isParamVisible(kind: GeneratedPartKind, key: string, meta: GeneratedMeta): boolean {
  if (kind === 'gear') {
    const type = (meta.type ?? 'spur') as GearType
    if (key === 'helixAngle') return type === 'helical'
    if (key === 'rim') return type === 'internal'
    if (key === 'rackHeight') return type === 'rack'
    if (key === 'bore') return type === 'spur' || type === 'helical'
    if (key === 'pressureAngle') return type !== 'rack'
    if (key === 'teeth' || key === 'module' || key === 'thickness') return true
    if (key === 'addendum' || key === 'dedendum') return true
    return true
  }
  if (kind === 'pulley') {
    const type = (meta.type ?? 'v') as PulleyType
    if (type === 'timing') return ['teeth', 'pitch', 'width', 'bore'].includes(key)
    if (type === 'flat') return ['diameter', 'width', 'bore', 'crown'].includes(key)
    if (type === 'multi') return ['diameter', 'width', 'groove', 'bore', 'grooves'].includes(key)
    return ['diameter', 'width', 'groove', 'bore'].includes(key)
  }
  if (kind === 'sketch') {
    if (key === 'sides') return meta.profile === 'polygon'
    // Circles, squares, arcs and polygons use the width only.
    if (key === 'depth') return ['rect', 'slot', 'ellipse'].includes(meta.profile ?? 'rect')
    return true
  }
  if (kind === 'printedMicrophone') {
    const part = meta.part ?? 'body'
    if (part === 'popFilter') {
      return [
        'bodyNoseLength', 'bodyNoseDiameter', 'popDiameter', 'popLength', 'foamDiameter',
        'popSleeveWall', 'popSlitWidth', 'windowCorner', 'slotCount', 'slotWidth', 'slotLength',
      ].includes(key)
    }
    if (part === 'tripod') {
      return [
        'tripodLength', 'adapterDiameter', 'adapterBore', 'adapterSlitWidth',
        'bossDiameter', 'bossLength', 'threadDiameter', 'threadDepth', 'threadPitch',
      ].includes(key)
    }
    if (part === 'foam') return ['foamDiameter', 'foamLength'].includes(key)
    if (part === 'capsule') return ['capsuleDiameter', 'capsuleHeight'].includes(key)
    return ['bodyDiameter', 'bodyLength', 'wall', 'bodyNoseLength', 'bodyNoseDiameter', 'tailRadius', 'capsuleDiameter', 'capsuleDepth', 'cableHole'].includes(key)
  }
  if (kind === 'printedTripod') {
    const part = meta.part ?? 'housing'
    if (part === 'leg') return ['legLength', 'legWidth', 'legThickness', 'legRibWidth', 'legRibHeight', 'hingePinDiameter'].includes(key)
    if (part === 'foot') return ['footDiameter', 'footSocketDiameter', 'footSocketWidth'].includes(key)
    if (part === 'pin') return [
      'pinDiameter', 'pinLength', 'pinTabWidth', 'pinTabThickness', 'pinTabLength',
      'pinBoreDiameter', 'pinBoreBottom', 'pinLockHole', 'pinLockHeight', 'pinPocketWidth', 'hingePinDiameter',
    ].includes(key)
    if (part === 'head') return [
      'headWidth', 'headDepth', 'headBlockHeight', 'headPlateThickness', 'headEarWidth',
      'headEarGap', 'headHingeHeight', 'headScrewHole', 'hingePinDiameter',
    ].includes(key)
    if (part === 'screwMount') return [
      'headWidth', 'headDepth', 'mountThickness', 'mountWallHeight', 'mountWallRadius', 'mountCenterHole', 'mountScrewHole',
    ].includes(key)
    if (part === 'screw') return [
      'threadDiameter', 'threadLength', 'threadPitch', 'knobDiameter', 'knobThickness', 'knobTeeth', 'knobToothDepth', 'boltCenterHole',
    ].includes(key)
    return [
      'legCount', 'housingDiameter', 'housingLength', 'housingWall', 'housingFloor', 'hubDiameter',
      'bodySlotWidth', 'bodySlotBottom', 'hingeLugDiameter', 'hingePinDiameter', 'hingeGap',
    ].includes(key)
  }
  if (kind === 'printedBox') {
    const part = meta.part ?? 'body'
    if (part === 'lid') {
      return [
        'length', 'width', 'cornerRadius', 'edgeRadius', 'lidThickness', 'lipHeight',
        'boxLipInset', 'boxLipThickness', 'boxClipWidth', 'boxClipThickness', 'boxClipDrop',
        'boxClipHole', 'boxButtonHole', 'boxButtonInset',
      ].includes(key)
    }
    return [
      'length', 'width', 'height', 'wall', 'floor', 'cornerRadius', 'edgeRadius',
      'boxLobeExtra', 'boxLobeLength', 'boxLobeBlend', 'boxLobeEdgeHeight', 'boxLobeCrown', 'boxLobeBlendHeight',
      'boxProbeWidth', 'boxProbeHeight', 'boxProbeInset', 'boxProbeZ', 'boxProbeLength', 'boxProbeBend',
      'boxWireHole', 'boxWireHeight', 'boxPowerHole', 'boxPowerOffset', 'boxPowerHeight',
      'boxScrewHole', 'boxScrewHeight',
    ].includes(key)
  }
  if (kind === 'printedCap') {
    const part = meta.part ?? 'body'
    if (part === 'support') {
      return ['capHeight', 'capFloor', 'capBossDiameter', 'capBossHeight', 'capSupportWall', 'capSupportSlots', 'capSupportSlotWidth'].includes(key)
    }
    return [
      'capDiameter', 'capHeight', 'capWall', 'capFloor',
      'threadPitch', 'threadLength', 'threadDepth', 'capThreadWidth',
      'capRibs', 'capRibDiameter',
      'capBossDiameter', 'capBossWall', 'capBossHeight',
    ].includes(key)
  }
  return true
}

export default function PartBuilderDialog({ initialKind, editing, baseHeight, onClose, onCreate }: PartBuilderDialogProps) {
  const { t } = useTranslation()
  const initial = useMemo(() => {
    if (!editing) {
      const spec = defaultSpec(initialKind)
      // A new part starts on the last part's top, so parts stack without a sketch.
      if (initialKind !== 'sketch' && baseHeight) spec.params.base = baseHeight
      return spec
    }
    return {
      kind: initialKind,
      params: { ...GENERATED_DEFAULTS[initialKind], ...editing.params },
      meta: { ...(GENERATED_META_DEFAULTS[initialKind] ?? {}), ...(editing.meta ?? {}) },
    }
  }, [initialKind, editing, baseHeight])
  const [kind, setKind] = useState<GeneratedPartKind>(initialKind)
  const [params, setParams] = useState<GeneratedParams>(initial.params)
  const [meta, setMeta] = useState<GeneratedMeta>(initial.meta ?? {})
  const [error, setError] = useState('')

  const selectKind = (next: GeneratedPartKind) => {
    const spec = defaultSpec(next)
    const carry: GeneratedParams = { ...spec.params }
    // Keep the start height when switching the part kind.
    if (next !== 'sketch' && kind !== 'sketch') carry.base = params.base ?? baseHeight ?? 0
    // Keep the thread chosen so far when moving between screw/nut/both.
    const threadFamily = ['bolt', 'nut', 'threadedRod', 'threadedCylinder'].includes(next) && ['bolt', 'nut', 'threadedRod', 'threadedCylinder'].includes(kind)
    if (threadFamily) {
      carry.diameter = params.diameter ?? carry.diameter
      carry.pitch = params.pitch ?? carry.pitch
      carry.acrossFlats = params.acrossFlats ?? carry.acrossFlats
    }
    setKind(next)
    setParams(carry)
    setMeta({ ...(spec.meta ?? {}) })
  }

  const setParam = (key: string, value: number) => setParams((current) => ({ ...current, [key]: value }))
  const setMetaValue = (key: string, value: string) => setMeta((current) => ({ ...current, [key]: value }))

  const applyThreadStandard = (size: string, fine?: number) => {
    const entry = METRIC_THREADS.find((thread) => thread.size === size)
    if (!entry) return
    const pitch = fine ?? entry.coarse
    setParams((current) => ({
      ...current,
      diameter: entry.diameter,
      pitch,
      acrossFlats: entry.headAcrossFlats,
      headHeight: entry.headHeight,
      height: kind === 'nut' ? entry.nutHeight : (current.height ?? entry.nutHeight),
      boreDiameter: Math.max(0.5, entry.diameter - pitch),
      borePitch: pitch,
    }))
  }

  const activeStandard = threadSizeFor(params.diameter ?? 0)
  const gearType = (meta.type ?? 'spur') as GearType
  const pulleyType = (meta.type ?? 'v') as PulleyType
  const profile = (meta.profile ?? 'rect') as SketchProfile
  const plane = (meta.plane ?? 'xy') as SketchPlane
  const metrics = useMemo(() => generatedMetrics(kind, params, meta), [kind, params, meta])
  const steps = useMemo(() => buildSteps(kind, params, meta), [kind, params, meta])
  // Same lookup as the navigation entry: `ui.*` first (primitives, gear presets,
  // sheet-metal bracket), then `app.*`, and only then the raw identifier.
  const labelKey = generatedLabelKey(kind)
  const label = (DRAWING_PARTS as readonly string[]).includes(kind)
    ? t(`ui.drawing_${kind}`, { defaultValue: kind })
    : t(`ui.${labelKey}`, { defaultValue: t(`app.${labelKey}`, { defaultValue: kind }) })

  // Geometry is built once, only when the part is created — never while typing.
  const create = () => {
    try {
      const geometry = buildGeneratedPart(kind, params, meta)
      if ((geometry.getAttribute('position')?.count ?? 0) === 0) throw new Error('empty geometry')
      setError('')
      onCreate({ kind, params, meta })
    } catch (buildError) {
      console.error('Building the generated part failed', buildError)
      setError(t('ui.pb_build_failed'))
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="settings-modal part-builder-modal" role="dialog" aria-modal="true" aria-label={t('ui.pb_title')} onClick={(event) => event.stopPropagation()}>
        <header>
          <div>
            <span className="settings-icon"><Cog size={18} /></span>
            <div>
            <strong>{t('ui.pb_title')}{editing ? ` · ${editing.name}` : ''}</strong>
            <small>{editing ? t('ui.pb_update') : t('ui.pb_subtitle')}</small>
          </div>
          </div>
          <button type="button" aria-label={t('ui.pb_cancel')} onClick={onClose}><X size={18} /></button>
        </header>

        <div className="pb-body">
          <nav className="pb-nav" aria-label={t('ui.pb_family')}>
            {FAMILIES.map((family) => (
              <div key={family.id} className="pb-nav-family">
                <span className="pb-nav-title"><family.icon size={13} />{t(`ui.${family.labelKey}`, { defaultValue: t(`app.${family.labelKey}`, { defaultValue: family.labelKey }) })}</span>
                {family.kinds.map((entry) => (
                  <button
                    key={entry.kind}
                    type="button"
                    data-kind={entry.kind}
                    className={`pb-nav-item${entry.kind === kind ? ' on' : ''}`}
                    onClick={() => selectKind(entry.kind)}
                  >
                    <entry.icon size={15} />
                    <span>{t(`ui.${entry.labelKey}`, { defaultValue: t(`app.${entry.labelKey}`, { defaultValue: entry.kind }) })}</span>
                  </button>
                ))}
              </div>
            ))}
          </nav>

          <div className="pb-content">
            <div className="pb-head">
              <h3>{label}</h3>
              <span className="pb-hint">{t('ui.pb_hint')}</span>
            </div>

            {/* The recipe, in the order the buttons are pressed, so a part can
                be rebuilt by hand and every operation can be re-checked. */}
            {steps.length > 0 && (
              <section className="pb-block pb-steps">
                <div className="pb-block-title">{t('ui.pb_build_steps')}</div>
                <ol className="pb-step-list">
                  {steps.map((step, index) => (
                    <li key={`${step.key}-${index}`}>
                      <span className="pb-step-index">{index + 1}</span>
                      <span className="pb-step-name">{t(step.key)}</span>
                      <span className="pb-step-tab">{t(`app.${stepTab(step)}`)}</span>
                      {step.note ? <small>{stepNoteKey(step.note) ? t(stepNoteKey(step.note)!) : step.note}</small> : null}
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {kind === 'bolt' || kind === 'nut' || kind === 'threadedRod' || kind === 'threadedCylinder' ? (
              <section className="pb-block">
                {kind !== 'threadedCylinder' && (
                  <>
                    <div className="pb-block-title">{t('ui.pb_thread_kind')}</div>
                    <div className="pb-tabs">
                      {(['bolt', 'nut', 'threadedRod'] as const).map((entry) => (
                        <button key={entry} type="button" data-kind={entry} className={kind === entry ? 'on' : ''} onClick={() => selectKind(entry)}>
                          {t(entry === 'bolt' ? 'ui.pb_thread_external' : entry === 'nut' ? 'ui.pb_thread_internal' : 'ui.pb_thread_both')}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                <div className="pb-block-title">{t('ui.pb_standard')}</div>
                <Chips
                  label={t('ui.pb_size')}
                  options={METRIC_THREADS.map((thread) => ({
                    value: thread.size,
                    label: thread.size,
                    title: `${thread.diameter} mm · ${t('ui.pb_coarse')} ${thread.coarse}`,
                  }))}
                  value={activeStandard?.size ?? ''}
                  onSelect={(size) => applyThreadStandard(size)}
                />
                {activeStandard ? (
                  <Chips
                    label={t('ui.pb_pitch')}
                    options={[
                      { value: activeStandard.coarse, label: `${activeStandard.coarse} ${t('ui.pb_coarse')}` },
                      ...activeStandard.fine.map((fine) => ({ value: fine, label: `${fine} ${t('ui.pb_fine')}` })),
                    ]}
                    value={params.pitch ?? activeStandard.coarse}
                    onSelect={(pitch) => applyThreadStandard(activeStandard.size, pitch)}
                  />
                ) : null}
                {kind === 'bolt' ? (
                  <Chips
                    label={t('ui.pb_head')}
                    options={BOLT_HEAD_STYLES.map((style) => ({ value: style, label: t(`ui.pb_head_${style}`) }))}
                    value={meta.head ?? 'hex'}
                    onSelect={(head) => setMetaValue('head', head)}
                  />
                ) : null}
              </section>
            ) : null}

            {kind === 'gear' ? (
              <section className="pb-block">
                <div className="pb-block-title">{t('ui.pb_type')}</div>
                <Chips
                  options={GEAR_TYPES.map((type) => ({
                    value: type,
                    label: t(`ui.pb_gear_${type}`),
                  }))}
                  value={gearType}
                  onSelect={(type) => setMetaValue('type', type)}
                />
                <div className="pb-block-title">{t('ui.pb_module_series')}</div>
                <Chips
                  options={GEAR_MODULES.map((module) => ({ value: module, label: String(module) }))}
                  value={params.module ?? 2}
                  onSelect={(module) => setParam('module', module)}
                />
                <div className="pb-block-title">{t('ui.pb_teeth_presets')}</div>
                <Chips
                  options={GEAR_TEETH_PRESETS.map((teeth) => ({ value: teeth, label: String(teeth) }))}
                  value={params.teeth ?? 20}
                  onSelect={(teeth) => setParam('teeth', teeth)}
                />
              </section>
            ) : null}

            {kind === 'pulley' ? (
              <section className="pb-block">
                <div className="pb-block-title">{t('ui.pb_pulley_kind')}</div>
                <Chips
                  options={PULLEY_TYPES.map((type) => ({
                    value: type,
                    label: t(type === 'v' ? 'ui.pb_v_profile' : type === 'timing' ? 'ui.pb_timing' : type === 'flat' ? 'ui.pb_flat' : 'ui.pb_multi'),
                  }))}
                  value={pulleyType}
                  onSelect={(type) => {
                    setMetaValue('type', type)
                    if (type === 'timing') setParams((current) => ({ ...current, width: current.width ?? 16 }))
                  }}
                />
                {pulleyType === 'v' || pulleyType === 'multi' ? (
                  <>
                    <div className="pb-block-title">{t('ui.pb_v_profile')}</div>
                    <Chips
                      options={V_PROFILES.map((entry) => ({
                        value: entry.id,
                        label: entry.id,
                        title: `${entry.topWidth} mm · ${entry.depth} mm · ${entry.angle}°`,
                      }))}
                      value={meta.profile ?? 'SPA'}
                      onSelect={(id) => {
                        const chosen = V_PROFILES.find((entry) => entry.id === id)
                        setMetaValue('profile', id)
                        if (chosen) setParams((current) => ({ ...current, groove: chosen.depth }))
                      }}
                    />
                  </>
                ) : null}
                {pulleyType === 'timing' ? (
                  <>
                    <div className="pb-block-title">{t('ui.pb_standard')}</div>
                    <Chips
                      options={Object.entries(TIMING_PITCHES).map(([name, pitch]) => ({ value: name, label: name, title: `${pitch} mm` }))}
                      value={Object.entries(TIMING_PITCHES).find(([, pitch]) => Math.abs(pitch - (params.pitch ?? 5)) < 0.001)?.[0] ?? '5M'}
                      onSelect={(name) => setParam('pitch', TIMING_PITCHES[name])}
                    />
                  </>
                ) : null}
              </section>
            ) : null}

            {kind === 'printedBox' ? (
              <section className="pb-block">
                <div className="pb-block-title">{t('ui.printed_box_part')}</div>
                <Chips
                  options={[
                    { value: 'body', label: t('ui.printed_box_body') },
                    { value: 'lid', label: t('ui.printed_box_lid') },
                  ]}
                  value={meta.part ?? 'body'}
                  onSelect={(value) => setMetaValue('part', value)}
                />
              </section>
            ) : null}

            {kind === 'printedMicrophone' ? (
              <section className="pb-block">
                <div className="pb-block-title">{t('ui.printed_microphone_part')}</div>
                <Chips
                  options={[
                    { value: 'body', label: t('ui.mic_part_body') },
                    { value: 'popFilter', label: t('ui.mic_part_pop') },
                    { value: 'tripod', label: t('ui.mic_part_tripod') },
                    { value: 'foam', label: t('ui.mic_part_foam') },
                    { value: 'capsule', label: t('ui.mic_part_capsule') },
                  ]}
                  value={meta.part ?? 'body'}
                  onSelect={(value) => setMetaValue('part', value)}
                />
              </section>
            ) : null}

            {kind === 'printedTripod' ? (
              <section className="pb-block">
                <div className="pb-block-title">{t('ui.printed_tripod_part')}</div>
                <Chips
                  options={[
                    { value: 'housing', label: t('ui.tripod_part_housing') },
                    { value: 'leg', label: t('ui.tripod_part_leg') },
                    { value: 'foot', label: t('ui.tripod_part_foot') },
                    { value: 'pin', label: t('ui.tripod_part_pin') },
                    { value: 'head', label: t('ui.tripod_part_head') },
                    { value: 'screwMount', label: t('ui.tripod_part_mount') },
                    { value: 'screw', label: t('ui.tripod_part_screw') },
                  ]}
                  value={meta.part ?? 'housing'}
                  onSelect={(value) => setMetaValue('part', value)}
                />
              </section>
            ) : null}

            {kind === 'printedCap' ? (
              <section className="pb-block">
                <div className="pb-block-title">{t('ui.printed_cap_part')}</div>
                <Chips
                  options={[
                    { value: 'body', label: t('ui.cap_part_body') },
                    { value: 'support', label: t('ui.cap_part_support') },
                  ]}
                  value={meta.part ?? 'body'}
                  onSelect={(value) => setMetaValue('part', value)}
                />
              </section>
            ) : null}

            {kind === 'sketch' ? (
              <section className="pb-block">
                <div className="pb-block-title">{t('ui.pb_plane')}</div>
                <Chips
                  options={(['xy', 'xz', 'yz'] as const).map((value) => ({ value, label: value.toUpperCase() }))}
                  value={plane}
                  onSelect={(value) => setMetaValue('plane', value)}
                />
                <div className="pb-block-title">{t('ui.pb_profile')}</div>
                <Chips
                  options={SKETCH_PROFILES.map((value) => ({ value, label: t(`ui.pb_${value}`) }))}
                  value={profile}
                  onSelect={(value) => setMetaValue('profile', value)}
                />
              </section>
            ) : null}

            {kind !== 'sketch' ? (
              <section className="pb-block">
                <div className="pb-block-title">{t('ui.pb_base_height')}</div>
                <div className="pb-fields">
                  <QuickNumber
                    label={t('ui.pb_base_height')}
                    value={params.base ?? 0}
                    step={1}
                    min={0}
                    unit="mm"
                    onChange={(value) => setParam('base', Math.max(0, value))}
                  />
                  <button type="button" className="pb-chip" onClick={() => setParam('base', 0)}>{t('ui.pb_on_bed')}</button>
                </div>
              </section>
            ) : null}

            <section className="pb-block">
              <div className="pb-block-title">{t('ui.pb_dimensions')}</div>
              <div className="pb-fields">
                {GENERATED_PARAM_KEYS[kind]
                  .filter((key) => isParamVisible(kind, key, meta))
                  .map((key) => (
                    <QuickNumber
                      key={key}
                      label={t(kind === 'printedBox' && key === 'length' ? 'ui.p_box_length' : PARAM_LABEL_KEYS[key] ?? `ui.p_${key}`, { defaultValue: key })}
                      value={params[key] ?? GENERATED_DEFAULTS[kind][key] ?? 0}
                      step={stepFor(key)}
                      min={minFor(key)}
                      unit={COUNT_PARAMS.includes(key) || key === 'addendum' || key === 'dedendum' || key === 'taper'
                        ? ''
                        : key === 'pressureAngle' || key === 'helixAngle' ? '°' : 'mm'}
                      onChange={(value) => setParam(key, value)}
                    />
                  ))}
              </div>
            </section>

            {metrics.length > 0 ? (
              <section className="pb-block">
                <div className="pb-block-title">{t('ui.pb_calculated')}</div>
                <div className="pb-metrics">
                  {metrics.map((metric) => (
                    <div key={metric.labelKey} className="pb-metric">
                      <span>{t(`ui.${metric.labelKey}`)}</span>
                      <strong>{metric.value.toFixed(metric.decimals ?? 1)}{metric.unit ? ` ${metric.unit}` : ''}</strong>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {error ? <p className="pb-error">{error}</p> : null}
          </div>
        </div>

        <footer className="pb-footer">
          <span className="pb-footer-note">{t('ui.pb_selected_hint')}</span>
          <ActionButton onClick={onClose}>{t('ui.pb_cancel')}</ActionButton>
          <ActionButton tone="accent" dataCommand="pbCreate" onClick={create}>{editing ? t('ui.pb_update') : t('ui.pb_create')}</ActionButton>
        </footer>
      </section>
    </div>
  )
}

export type { GeneratedPartKind, GeneratedSpec, GeneratedParams, GeneratedMeta }
