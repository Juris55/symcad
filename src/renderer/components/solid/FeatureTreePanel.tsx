import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, Eye, EyeOff, Plus, Trash2 } from 'lucide-react'
import {
  FEATURE_DEFAULTS, FEATURE_LABEL_KEYS, FEATURE_PARAM_KEYS, newFeature,
  type FeatureKind, type FeatureOp,
} from '../../features/geometry/featureTree'
import type { ImportedMesh } from '../../store/useToolStore'
import { PARAM_LABEL_KEYS } from '../../features/geometry/standardParts'

interface FeatureTreePanelProps {
  mesh: ImportedMesh
  onChange: (ops: FeatureOp[]) => void
}

const ADDABLE: FeatureKind[] = ['boss', 'hole', 'pocket', 'ventPattern']

const PARAM_LABEL_OVERRIDES: Partial<Record<FeatureKind, Record<string, string>>> = {
  importedBase: {
    width: 'ui.ft_size_x', height: 'ui.ft_size_y', length: 'ui.ft_size_z',
    x: 'ui.p_x', y: 'ui.p_y', z: 'ui.p_z',
  },
}

/**
 * SolidWorks-style feature tree: rows are replayed top to bottom, so deleting a
 * row removes that operation from the solid and moving a row changes the order.
 */
export default function FeatureTreePanel({ mesh, onChange }: FeatureTreePanelProps) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<string | null>(null)
  const ops = mesh.features ?? []

  const commit = (next: FeatureOp[]) => onChange(next)
  const move = (index: number, delta: number) => {
    const next = [...ops]
    const target = index + delta
    if (target < 0 || target >= next.length) return
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    commit(next)
  }
  const remove = (id: string) => {
    commit(ops.filter((op) => op.id !== id))
    if (selected === id) setSelected(null)
  }
  const toggle = (id: string) => commit(ops.map((op) => (op.id === id ? { ...op, enabled: op.enabled === false } : op)))
  const setParam = (id: string, key: string, value: number) => commit(ops.map((op) => (
    op.id === id ? { ...op, params: { ...op.params, [key]: value } } : op
  )))
  const add = (kind: FeatureKind) => {
    const feature = newFeature(kind)
    setSelected(feature.id)
    commit([...ops, feature])
  }

  const summary = (op: FeatureOp) => {
    const p = op.params
    if (op.kind === 'base') return `${p.length ?? 0} × ${p.width ?? 0} × ${p.height ?? 0}`
    if (op.kind === 'shell') return `${p.wall ?? 0} / ${p.floor ?? 0}`
    if (op.kind === 'boss') return `Ø${p.diameter ?? 0} × ${p.height ?? 0}`
    if (op.kind === 'hole') return `Ø${p.diameter ?? 0} × ${p.depth ?? 0}`
    if (op.kind === 'pocket') return `${p.width ?? 0} × ${p.height ?? 0} × ${p.depth ?? 0}`
    if (op.kind === 'importedBase') return `${Math.round(p.width ?? 0)} × ${Math.round(p.height ?? 0)} × ${Math.round(p.length ?? 0)}`
    return `${p.count ?? 0} × ${p.width ?? 0} × ${p.height ?? 0}`
  }

  const active = ops.find((op) => op.id === selected)
  const hasImportedStep = ops.some((op) => op.kind === 'importedBase')

  return (
    <div className="property-section feature-tree">
      <div className="property-heading">{t('ui.ft_title', { defaultValue: 'Feature tree' })}<ChevronDown size={13} /></div>
      <p className="su-note">{t('ui.ft_hint', { defaultValue: 'Steps run top to bottom. Move, disable or delete a step and the part is rebuilt.' })}</p>
      {hasImportedStep && <p className="su-note" data-ft-imported-note>{t('ui.ft_imported_note', { defaultValue: 'STL body with editable size. Change width, height or length to resize it.' })}</p>}
      <ol className="ft-list">
        {ops.map((op, index) => (
          <li key={op.id} data-ft-kind={op.kind} className={`ft-row${selected === op.id ? ' on' : ''}${op.enabled === false ? ' off' : ''}`}>
            <button type="button" className="ft-main" onClick={() => setSelected(op.id)}>
              <span className="ft-index">{index + 1}</span>
              <span className="ft-name">{op.label ? t(op.label) : t(FEATURE_LABEL_KEYS[op.kind], { defaultValue: op.kind })}</span>
              <span className="ft-summary">{summary(op)}</span>
            </button>
            <button type="button" title={t('ui.ft_up', { defaultValue: 'Move up' })} onClick={() => move(index, -1)} disabled={index === 0}>↑</button>
            <button type="button" title={t('ui.ft_down', { defaultValue: 'Move down' })} onClick={() => move(index, 1)} disabled={index === ops.length - 1}>↓</button>
            <button type="button" title={op.enabled === false ? t('ui.ft_enable', { defaultValue: 'Enable' }) : t('ui.ft_disable', { defaultValue: 'Disable' })} onClick={() => toggle(op.id)}>
              {op.enabled === false ? <EyeOff size={12} /> : <Eye size={12} />}
            </button>
            <button type="button" title={t('ui.ft_delete', { defaultValue: 'Delete step' })} onClick={() => remove(op.id)}><Trash2 size={12} /></button>
          </li>
        ))}
      </ol>

      {active && (
        <div className="ft-params">
          <div className="ft-params-title">{t(FEATURE_LABEL_KEYS[active.kind], { defaultValue: active.kind })}</div>
          {FEATURE_PARAM_KEYS[active.kind].map((key) => (
            <label className="ft-param" key={key} data-ft-param={key}>
              <span>{t(PARAM_LABEL_OVERRIDES[active.kind]?.[key] ?? PARAM_LABEL_KEYS[key] ?? `ui.p_${key}`, { defaultValue: key })}</span>
              <input
                type="number"
                step="0.1"
                aria-label={`${t(FEATURE_LABEL_KEYS[active.kind], { defaultValue: active.kind })} ${key}`}
                value={active.params[key] ?? FEATURE_DEFAULTS[active.kind][key] ?? 0}
                onChange={(event) => setParam(active.id, key, Number(event.currentTarget.value) || 0)}
              />
            </label>
          ))}
        </div>
      )}

      <div className="ft-add">
        {ADDABLE.map((kind) => (
          <button type="button" key={kind} data-ft-add={kind} onClick={() => add(kind)}>
            <Plus size={12} />{t(FEATURE_LABEL_KEYS[kind], { defaultValue: kind })}
          </button>
        ))}
      </div>
    </div>
  )
}
