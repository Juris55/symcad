import { useState } from 'react'
import {
  COMPOSITION_WORKTOP_OVERHANG, defaultCompositionUnit, layoutComposition,
  type CompositionRow, type CompositionUnit, type FurnitureComposition,
} from '../../features/manufacturing/furnitureComposition'
import { FURNITURE_PROJECTS, type FurnitureProjectKind, type ProjectOptions } from '../../features/manufacturing/furnitureProjects'
import { FURNITURE_MATERIALS } from '../../features/manufacturing/materials'

/**
 * The composition builder: a run of ordinary single-piece units, laid out on
 * three rows (base, upper, top box) with worktops spanning the base units.
 * Every row is built into the same project the single-piece editor builds, so
 * the 3D look, the part list, the hardware bill, the cut list and the CNC
 * programs all keep working on the whole run.
 */

const label = { fontSize: 12, color: 'var(--text-dim)', display: 'block', marginBottom: 3 } as const
const input = {
  width: '100%', padding: '5px 7px', fontSize: 12, borderRadius: 5,
  border: '1px solid var(--border)', background: 'var(--field-bg)', color: 'var(--text)',
} as const
const button = {
  padding: '5px 10px', fontSize: 12, borderRadius: 5, cursor: 'pointer',
  border: '1px solid var(--border)', background: 'var(--accent-soft)', color: 'inherit',
} as const
const card = {
  border: '1px solid var(--border)', borderRadius: 7, padding: '8px 10px', marginBottom: 10,
  background: 'var(--panel-bg)',
} as const
const unitCard = {
  border: '1px solid var(--border)', borderRadius: 6, padding: '6px 8px', marginBottom: 8,
  background: 'color-mix(in srgb, var(--panel-raised) 60%, transparent)',
} as const

function Row({ children }: { children: React.ReactNode }) {
  return <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 6 }}>{children}</div>
}

function Field({ text, children }: { text: string; children: React.ReactNode }) {
  return <div style={{ minWidth: 86, flex: '0 0 auto' }}><span style={label}>{text}</span>{children}</div>
}

function Note({ text }: { text: string }) {
  return <p style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-dim)', margin: '0 0 8px' }}>{text}</p>
}

/** Practical unit types: a kitchen run, a wardrobe row or a wall row. */
const UNIT_KINDS: FurnitureProjectKind[] = [
  'cabinet', 'kitchen', 'wardrobe', 'bookcase', 'tvStand', 'bedside', 'chest', 'shelving', 'builtIn',
]

const ROWS: CompositionRow[] = ['base', 'upper', 'top']

/** A wall row has no plinth or feet and no second cabinet row of its own. */
const wallOptions: Partial<ProjectOptions> = {
  mount: 'wall', plinthHeight: 0, legHeight: 0,
  upperHeight: 0, upperDepth: 0, upperShelfCount: 0, upperDoorCount: 0, worktop: false,
}

/** A new upper cabinet is a 600 mm tall, 350 mm deep wall unit. */
const upperOptions: Partial<ProjectOptions> = { ...wallOptions, height: 600, depth: 350, doorCount: 2, shelfCount: 1 }

/** A new antresole is a shallow 350 mm box above the tallest row. */
const topOptions: Partial<ProjectOptions> = { ...wallOptions, height: 350, depth: 350, doorCount: 2, shelfCount: 0 }

const addedOptions = (row: CompositionRow): Partial<ProjectOptions> =>
  row === 'base' ? { mount: 'floor' } : row === 'upper' ? upperOptions : topOptions

/** Row options a unit keeps when it is moved from one row to another. */
const rowOptions = (row: CompositionRow): Partial<ProjectOptions> =>
  row === 'base' ? { mount: 'floor' } : wallOptions

const kindNameKey = (kind: FurnitureProjectKind): string =>
  FURNITURE_PROJECTS.find((entry) => entry.id === kind)?.nameKey.replace('ui.', '') ?? kind

/** Worktop ids stay unique even after a board is removed and added again. */
let worktopSequence = 0

export interface FurnitureCompositionCardProps {
  tx: (key: string) => string
  /** The single-piece kind the new sections start from. */
  kind: FurnitureProjectKind
  /** The worktop material picked in the project form. */
  worktopMaterial: string
  composition: FurnitureComposition
  setComposition: (next: FurnitureComposition) => void
  onCreate: () => void
}

export default function FurnitureCompositionCard({
  tx, kind, worktopMaterial, composition, setComposition, onCreate,
}: FurnitureCompositionCardProps) {
  const [rangeStart, setRangeStart] = useState('')
  const [rangeEnd, setRangeEnd] = useState('')
  const baseUnits = composition.units.filter((unit) => unit.row === 'base')
  const startId = baseUnits.some((unit) => unit.id === rangeStart) ? rangeStart : baseUnits[0]?.id ?? ''
  // A short worktop starts over one section until the shop widens the range.
  const endId = baseUnits.some((unit) => unit.id === rangeEnd)
    ? rangeEnd
    : baseUnits[0]?.id ?? ''

  const changeUnits = (units: CompositionUnit[]) => setComposition({ ...composition, units })
  const updateUnit = (id: string, patch: Partial<CompositionUnit>) =>
    changeUnits(composition.units.map((unit) => (unit.id === id ? { ...unit, ...patch } : unit)))
  const updateOptions = (id: string, patch: Partial<ProjectOptions>) =>
    changeUnits(composition.units.map((unit) => (
      unit.id === id ? { ...unit, options: { ...unit.options, ...patch } } : unit
    )))

  const addUnit = (row: CompositionRow) => {
    const unit = defaultCompositionUnit(kind)
    unit.row = row
    unit.options = { ...unit.options, ...addedOptions(row) }
    changeUnits([...composition.units, unit])
  }

  const removeUnit = (id: string) => {
    const units = composition.units.filter((unit) => unit.id !== id)
    const worktops = composition.worktops
      .map((worktop) => ({ ...worktop, unitIds: worktop.unitIds.filter((unitId) => unitId !== id) }))
      .filter((worktop) => worktop.unitIds.length > 0)
    setComposition({ units, worktops })
  }

  const updateWorktop = (id: string, patch: Partial<FurnitureComposition['worktops'][number]>) =>
    setComposition({
      ...composition,
      worktops: composition.worktops.map((worktop) => (worktop.id === id ? { ...worktop, ...patch } : worktop)),
    })

  /** The base units a worktop covers, from its first and last covered section. */
  const rangeIds = (first: string, last: string): string[] => {
    const from = baseUnits.findIndex((unit) => unit.id === first)
    const to = baseUnits.findIndex((unit) => unit.id === last)
    if (from < 0 || to < 0) return []
    return baseUnits.slice(Math.min(from, to), Math.max(from, to) + 1).map((unit) => unit.id)
  }

  const addWorktop = (mode: 'long' | 'short') => {
    if (!baseUnits.length) return
    const unitIds = mode === 'long'
      ? baseUnits.map((unit) => unit.id)
      : rangeIds(startId || baseUnits[0].id, endId || baseUnits[0].id)
    if (!unitIds.length) return
    worktopSequence += 1
    setComposition({
      ...composition,
      worktops: [...composition.worktops, {
        id: `worktop-${worktopSequence}`,
        unitIds,
        material: worktopMaterial || 'solidOak',
        thickness: 38,
        overhang: COMPOSITION_WORKTOP_OVERHANG,
      }],
    })
  }

  /** Editing one end of a worktop keeps the other covered section where it is. */
  const setWorktopEdge = (id: string, edge: 'start' | 'end', unitId: string) => {
    const worktop = composition.worktops.find((entry) => entry.id === id)
    if (!worktop) return
    const covered = baseUnits.filter((unit) => worktop.unitIds.includes(unit.id))
    const first = edge === 'start' ? unitId : covered[0]?.id ?? baseUnits[0]?.id ?? ''
    const last = edge === 'end' ? unitId : covered[covered.length - 1]?.id ?? baseUnits[baseUnits.length - 1]?.id ?? ''
    const unitIds = rangeIds(first, last)
    if (unitIds.length) updateWorktop(id, { unitIds })
  }

  /** Sections are numbered the way they are listed, so the worktop pickers are readable. */
  const unitLabel = (unit: CompositionUnit): string =>
    `${tx('composition_unit')} ${composition.units.findIndex((entry) => entry.id === unit.id) + 1}`
  const worktopMaterialOptions = FURNITURE_MATERIALS.map((entry) => (
    <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>
  ))
  const unitSelectOptions = baseUnits.map((unit) => (
    <option key={unit.id} value={unit.id}>{unitLabel(unit)}</option>
  ))

  return (
    <div style={card} data-project-composition data-composition-units={composition.units.length}>
      <p style={{ fontSize: 12.5, fontWeight: 600, margin: '0 0 4px' }}>{tx('composition_title')}</p>
      <Note text={tx('composition_note')} />
      {composition.units.length === 0 && <Note text={tx('composition_empty')} />}
      {composition.units.map((unit, index) => {
        const options = unit.options
        return (
          <div key={unit.id} style={unitCard} data-composition-unit={unit.id} data-composition-unit-row={unit.row}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 5 }}>
              <strong style={{ fontSize: 12 }}>
                {tx('composition_unit')} {index + 1} · {tx(`composition_row_${unit.row}`)} · {tx(kindNameKey(unit.kind))}
              </strong>
              <button data-composition-remove={unit.id} style={button} onClick={() => removeUnit(unit.id)}>
                {tx('composition_remove')}
              </button>
            </div>
            <Row>
              <Field text={tx('composition_kind')}>
                <select
                  data-composition-kind={unit.id}
                  value={unit.kind}
                  style={input}
                  onChange={(event) => updateUnit(unit.id, { kind: event.currentTarget.value as FurnitureProjectKind })}
                >
                  {UNIT_KINDS.map((id) => <option key={id} value={id}>{tx(kindNameKey(id))}</option>)}
                </select>
              </Field>
              <Field text={tx('composition_row')}>
                <select
                  data-composition-row={unit.id}
                  value={unit.row}
                  style={input}
                  onChange={(event) => {
                    const row = event.currentTarget.value as CompositionRow
                    updateUnit(unit.id, { row })
                    updateOptions(unit.id, rowOptions(row))
                  }}
                >
                  {ROWS.map((row) => <option key={row} value={row}>{tx(`composition_row_${row}`)}</option>)}
                </select>
              </Field>
              <Field text={tx('composition_width')}>
                <input
                  data-composition-width={unit.id}
                  type="number"
                  step={10}
                  value={options.width ?? ''}
                  style={input}
                  onChange={(event) => updateOptions(unit.id, { width: Math.max(50, Number(event.currentTarget.value)) })}
                />
              </Field>
              <Field text={tx('composition_height')}>
                <input
                  data-composition-height={unit.id}
                  type="number"
                  step={10}
                  value={options.height ?? ''}
                  style={input}
                  onChange={(event) => updateOptions(unit.id, { height: Math.max(50, Number(event.currentTarget.value)) })}
                />
              </Field>
              <Field text={tx('composition_depth')}>
                <input
                  data-composition-depth={unit.id}
                  type="number"
                  step={10}
                  value={options.depth ?? ''}
                  style={input}
                  onChange={(event) => updateOptions(unit.id, { depth: Math.max(50, Number(event.currentTarget.value)) })}
                />
              </Field>
            </Row>
            <Row>
              <Field text={tx('composition_doors')}>
                <input
                  data-composition-doors={unit.id}
                  type="number"
                  step={1}
                  value={options.doorCount ?? 0}
                  style={input}
                  onChange={(event) => updateOptions(unit.id, { doorCount: Math.max(0, Math.round(Number(event.currentTarget.value))) })}
                />
              </Field>
              <Field text={tx('composition_drawers')}>
                <input
                  data-composition-drawers={unit.id}
                  type="number"
                  step={1}
                  value={options.drawerCount ?? 0}
                  style={input}
                  onChange={(event) => updateOptions(unit.id, { drawerCount: Math.max(0, Math.round(Number(event.currentTarget.value))) })}
                />
              </Field>
              <Field text={tx('composition_shelves')}>
                <input
                  data-composition-shelves={unit.id}
                  type="number"
                  step={1}
                  value={options.shelfCount ?? 0}
                  style={input}
                  onChange={(event) => updateOptions(unit.id, { shelfCount: Math.max(0, Math.round(Number(event.currentTarget.value))) })}
                />
              </Field>
              <Field text={tx('composition_door_style')}>
                <select
                  data-composition-door-style={unit.id}
                  value={options.doorStyle ?? 'hinged'}
                  style={input}
                  onChange={(event) => updateOptions(unit.id, { doorStyle: event.currentTarget.value as ProjectOptions['doorStyle'] })}
                >
                  <option value="hinged">{tx('door_hinged')}</option>
                  <option value="sliding">{tx('door_sliding')}</option>
                </select>
              </Field>
              <Field text={tx('composition_pos_x')}>
                <input
                  data-composition-x={unit.id}
                  type="number"
                  step={10}
                  value={unit.x}
                  style={input}
                  onChange={(event) => updateUnit(unit.id, { x: Number(event.currentTarget.value) })}
                />
              </Field>
            </Row>
          </div>
        )
      })}
      <Row>
        <button data-composition-add-base style={button} onClick={() => addUnit('base')}>{tx('composition_add_base')}</button>
        <button data-composition-add-upper style={button} onClick={() => addUnit('upper')}>{tx('composition_add_upper')}</button>
        <button data-composition-add-top style={button} onClick={() => addUnit('top')}>{tx('composition_add_top')}</button>
        <button data-composition-layout style={button} onClick={() => setComposition(layoutComposition(composition))}>
          {tx('composition_layout')}
        </button>
      </Row>

      <p style={{ fontSize: 12, fontWeight: 600, margin: '4px 0 4px' }}>
        {tx('composition_worktops')} · {composition.worktops.length}
      </p>
      {composition.worktops.map((worktop, index) => {
        const covered = baseUnits.filter((unit) => worktop.unitIds.includes(unit.id))
        const first = covered[0]
        const last = covered[covered.length - 1]
        const isLong = baseUnits.length > 0 && worktop.unitIds.length >= baseUnits.length
        return (
          <div key={worktop.id} style={unitCard} data-composition-worktop={worktop.id}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 5 }}>
              <strong style={{ fontSize: 12 }}>
                {index + 1} · {isLong ? tx('composition_worktop_long') : tx('composition_worktop_short')}
              </strong>
              <button data-composition-remove-worktop={worktop.id} style={button} onClick={() => setComposition({
                ...composition,
                worktops: composition.worktops.filter((entry) => entry.id !== worktop.id),
              })}>
                {tx('composition_remove_worktop')}
              </button>
            </div>
            <Row>
              <Field text={tx('composition_worktop_start')}>
                <select
                  data-composition-worktop-start={worktop.id}
                  value={first?.id ?? ''}
                  style={input}
                  onChange={(event) => setWorktopEdge(worktop.id, 'start', event.currentTarget.value)}
                >
                  {unitSelectOptions}
                </select>
              </Field>
              <Field text={tx('composition_worktop_end')}>
                <select
                  data-composition-worktop-end={worktop.id}
                  value={last?.id ?? ''}
                  style={input}
                  onChange={(event) => setWorktopEdge(worktop.id, 'end', event.currentTarget.value)}
                >
                  {unitSelectOptions}
                </select>
              </Field>
              <Field text={tx('composition_worktop_material')}>
                <select
                  data-composition-worktop-material={worktop.id}
                  value={worktop.material}
                  style={input}
                  onChange={(event) => updateWorktop(worktop.id, { material: event.currentTarget.value })}
                >
                  {worktopMaterialOptions}
                </select>
              </Field>
              <Field text={tx('composition_worktop_thickness')}>
                <input
                  data-composition-worktop-thickness={worktop.id}
                  type="number"
                  step={1}
                  value={worktop.thickness}
                  style={input}
                  onChange={(event) => updateWorktop(worktop.id, { thickness: Math.max(12, Number(event.currentTarget.value)) })}
                />
              </Field>
              <Field text={tx('composition_worktop_overhang')}>
                <input
                  data-composition-worktop-overhang={worktop.id}
                  type="number"
                  step={5}
                  value={worktop.overhang ?? COMPOSITION_WORKTOP_OVERHANG}
                  style={input}
                  onChange={(event) => updateWorktop(worktop.id, { overhang: Math.max(0, Number(event.currentTarget.value)) })}
                />
              </Field>
            </Row>
          </div>
        )
      })}
      <Row>
        <Field text={tx('composition_worktop_start')}>
          <select data-composition-range-start value={startId} style={input} onChange={(event) => setRangeStart(event.currentTarget.value)}>
            {unitSelectOptions}
          </select>
        </Field>
        <Field text={tx('composition_worktop_end')}>
          <select data-composition-range-end value={endId} style={input} onChange={(event) => setRangeEnd(event.currentTarget.value)}>
            {unitSelectOptions}
          </select>
        </Field>
        <button data-composition-add-long-worktop style={button} onClick={() => addWorktop('long')}>
          {tx('composition_add_worktop')} · {tx('composition_worktop_long')}
        </button>
        <button data-composition-add-short-worktop style={button} onClick={() => addWorktop('short')}>
          {tx('composition_add_worktop')} · {tx('composition_worktop_short')}
        </button>
      </Row>
      <Row>
        <button data-composition-create style={button} disabled={composition.units.length === 0} onClick={onCreate}>
          {tx('composition_create')}
        </button>
      </Row>
    </div>
  )
}
