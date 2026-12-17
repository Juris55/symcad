import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LayoutGrid, Layers3, X } from 'lucide-react'
import type { ImportedMesh } from '../../store/useToolStore'
import { surfaceBounds, SURFACE_AXIS_INDEX } from '../../features/geometry/surfaceOps'
import type { SheetApplyParams, SheetAxis, SheetSide, SheetToolKind } from '../../features/geometry/sheetTools'

interface SheetToolsDialogProps {
  kind: SheetToolKind
  mesh: ImportedMesh | null
  otherMeshes: ImportedMesh[]
  onClose: () => void
  onApply: (params: SheetApplyParams) => void
}

/** Dialog for the sheet-metal tools: Vent and Tab and Slot. */
export default function SheetToolsDialog({ kind, mesh, otherMeshes, onClose, onApply }: SheetToolsDialogProps) {
  const { t } = useTranslation()
  const bounds = useMemo(() => (mesh ? surfaceBounds(mesh.geometry) : { min: [0, 0, 0] as [number, number, number], max: [0, 0, 0] as [number, number, number] }), [mesh])
  const [axis, setAxis] = useState<SheetAxis>('y')
  const [side, setSide] = useState<SheetSide>('positive')
  const [length, setLength] = useState('20')
  const [width, setWidth] = useState('15')
  const [slats, setSlats] = useState('4')
  const [slotWidth, setSlotWidth] = useState('1.5')
  const [targetId, setTargetId] = useState(() => otherMeshes[0]?.id ?? '')
  const [count, setCount] = useState('3')
  const [tabWidth, setTabWidth] = useState('4')
  const [tabLength, setTabLength] = useState('5')
  const [clearance, setClearance] = useState('0.3')

  const title = t(kind === 'vent' ? 'ui.sht_vent_title' : 'ui.sht_tabs_title')
  const note = t(kind === 'vent' ? 'ui.sht_vent_note' : 'ui.sht_tabs_note')
  const Icon = kind === 'vent' ? LayoutGrid : Layers3

  const values = kind === 'vent'
    ? [length, width, slats, slotWidth]
    : [count, tabWidth, tabLength, clearance]
  const parsed = values.map(Number)
  const finite = parsed.every((value) => Number.isFinite(value))
  const positive = kind === 'vent'
    ? parsed[0] > 0 && parsed[1] > 0 && parsed[2] >= 1 && parsed[2] <= 40 && parsed[3] > 0
    : parsed[0] >= 1 && parsed[0] <= 30 && parsed[1] > 0 && parsed[2] > 0 && parsed[3] >= 0
  const canApply = Boolean(mesh) && finite && positive

  const axisIndex = SURFACE_AXIS_INDEX[axis]

  const apply = () => {
    if (!mesh || !canApply) return
    if (kind === 'vent') {
      onApply({ kind: 'vent', axis, length: Number(length), width: Number(width), slats: Number(slats), slotWidth: Number(slotWidth) })
    } else {
      onApply({ kind: 'tabSlot', axis, side, targetId: targetId || null, count: Number(count), tabWidth: Number(tabWidth), tabLength: Number(tabLength), clearance: Number(clearance) })
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="settings-modal text-on-body-modal sheet-tools-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-sheet-dialog={kind}
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <span className="settings-icon"><Icon size={18} /></span>
            <div><strong>{title}</strong><small>{note}</small></div>
          </div>
          <button type="button" aria-label={t('ui.sht_close')} onClick={onClose}><X size={18} /></button>
        </header>
        <div className="text-on-body-body">
          {!mesh && <small className="text-on-body-hint" data-sheet-empty>{t('ui.sht_need_selection')}</small>}
          <div className="solid-feature-field">
            <span>{t('ui.sht_axis')}</span>
            <div className="solid-feature-segment">
              {(['x', 'y', 'z'] as const).map((value) => (
                <button key={value} type="button" data-sheet-axis={value} className={axis === value ? 'on' : ''} onClick={() => setAxis(value)}>
                  {value.toUpperCase()}
                </button>
              ))}
            </div>
            {mesh && <small className="text-on-body-hint">{t('ui.srf_bounds', { min: Math.round(bounds.min[axisIndex] * 100) / 100, max: Math.round(bounds.max[axisIndex] * 100) / 100 })}</small>}
          </div>
          {kind === 'tabSlot' && (
            <div className="solid-feature-field">
              <span>{t('ui.sht_side')}</span>
              <div className="solid-feature-segment">
                {(['positive', 'negative'] as const).map((value) => (
                  <button key={value} type="button" data-sheet-side={value} className={side === value ? 'on' : ''} onClick={() => setSide(value)}>
                    {t(value === 'positive' ? 'ui.sht_positive' : 'ui.sht_negative')}
                  </button>
                ))}
              </div>
            </div>
          )}
          {kind === 'vent' && (
            <>
              <label className="solid-feature-field">
                <span>{t('ui.sht_slats')}</span>
                <input type="number" step="1" min="1" data-sheet-field="slats" value={slats} onChange={(event) => setSlats(event.currentTarget.value)} />
              </label>
              <label className="solid-feature-field">
                <span>{t('ui.sht_slot_length')}</span>
                <input type="number" step="any" data-sheet-field="length" value={length} onChange={(event) => setLength(event.currentTarget.value)} />
              </label>
              <label className="solid-feature-field">
                <span>{t('ui.sht_vent_width')}</span>
                <input type="number" step="any" data-sheet-field="width" value={width} onChange={(event) => setWidth(event.currentTarget.value)} />
              </label>
              <label className="solid-feature-field">
                <span>{t('ui.sht_slot_width')}</span>
                <input type="number" step="any" data-sheet-field="slotWidth" value={slotWidth} onChange={(event) => setSlotWidth(event.currentTarget.value)} />
              </label>
            </>
          )}
          {kind === 'tabSlot' && (
            <>
              <label className="solid-feature-field">
                <span>{t('ui.sht_target')}</span>
                <select data-sheet-field="target" value={targetId} onChange={(event) => setTargetId(event.currentTarget.value)}>
                  {otherMeshes.length === 0 && <option value="">{t('ui.sht_no_target')}</option>}
                  {otherMeshes.map((other) => <option key={other.id} value={other.id}>{other.name}</option>)}
                </select>
              </label>
              <label className="solid-feature-field">
                <span>{t('ui.sht_tab_count')}</span>
                <input type="number" step="1" min="1" data-sheet-field="count" value={count} onChange={(event) => setCount(event.currentTarget.value)} />
              </label>
              <label className="solid-feature-field">
                <span>{t('ui.sht_tab_width')}</span>
                <input type="number" step="any" data-sheet-field="tabWidth" value={tabWidth} onChange={(event) => setTabWidth(event.currentTarget.value)} />
              </label>
              <label className="solid-feature-field">
                <span>{t('ui.sht_tab_length')}</span>
                <input type="number" step="any" data-sheet-field="tabLength" value={tabLength} onChange={(event) => setTabLength(event.currentTarget.value)} />
              </label>
              <label className="solid-feature-field">
                <span>{t('ui.sht_clearance')}</span>
                <input type="number" step="any" data-sheet-field="clearance" value={clearance} onChange={(event) => setClearance(event.currentTarget.value)} />
              </label>
            </>
          )}
        </div>
        <footer>
          <span>SymCad</span>
          <button type="button" onClick={onClose}>{t('ui.sht_close')}</button>
          <button type="button" className="primary" data-sheet-apply disabled={!canApply} onClick={apply}>{title}</button>
        </footer>
      </section>
    </div>
  )
}
