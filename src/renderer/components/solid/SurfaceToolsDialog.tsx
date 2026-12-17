import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LayoutGrid, Layers3, Move3D, Scissors, X } from 'lucide-react'
import type { ImportedMesh } from '../../store/useToolStore'
import {
  SURFACE_AXIS_INDEX,
  surfaceBounds,
  type SurfaceAxis,
  type SurfaceOpKind,
  type SurfaceOpParams,
  type SurfaceSide,
} from '../../features/geometry/surfaceOps'

interface SurfaceToolsDialogProps {
  kind: SurfaceOpKind
  mesh: ImportedMesh | null
  onClose: () => void
  onApply: (params: SurfaceOpParams) => void
}

const round = (value: number) => Math.round(value * 100) / 100

const TEXT_KEYS: Record<SurfaceOpKind, { title: string; note: string }> = {
  deleteFace: { title: 'ui.srf_delete_title', note: 'ui.srf_delete_note' },
  replaceFace: { title: 'ui.srf_replace_title', note: 'ui.srf_replace_note' },
  moveFace: { title: 'ui.srf_move_title', note: 'ui.srf_move_note' },
  flatten: { title: 'ui.srf_flatten_title', note: 'ui.srf_flatten_note' },
  trim: { title: 'ui.srf_trim_title', note: 'ui.srf_trim_note' },
}

/** One small dialog for the surface tools: face side, distance, plane or axis. */
export default function SurfaceToolsDialog({ kind, mesh, onClose, onApply }: SurfaceToolsDialogProps) {
  const { t } = useTranslation()
  const bounds = useMemo(() => (mesh ? surfaceBounds(mesh.geometry) : { min: [0, 0, 0] as [number, number, number], max: [0, 0, 0] as [number, number, number] }), [mesh])
  const extreme = (axis: SurfaceAxis, side: SurfaceSide) => {
    const index = SURFACE_AXIS_INDEX[axis]
    return round(side === 'positive' ? bounds.max[index] : bounds.min[index])
  }
  const middle = (axis: SurfaceAxis) => {
    const index = SURFACE_AXIS_INDEX[axis]
    return round((bounds.min[index] + bounds.max[index]) / 2)
  }
  const [axis, setAxis] = useState<SurfaceAxis>('y')
  const [side, setSide] = useState<SurfaceSide>('positive')
  const [distance, setDistance] = useState('10')
  const [target, setTarget] = useState(() => String(extreme('y', 'positive')))
  const [trimPlane, setTrimPlane] = useState(() => String(middle('y')))
  const [keepSide, setKeepSide] = useState<SurfaceSide>('positive')

  const text = TEXT_KEYS[kind]
  const Icon = kind === 'moveFace' ? Move3D : kind === 'replaceFace' ? Layers3 : kind === 'flatten' ? LayoutGrid : Scissors
  const faceOp = kind === 'deleteFace' || kind === 'replaceFace' || kind === 'moveFace'
  const numeric = kind === 'moveFace' ? distance : kind === 'replaceFace' ? target : kind === 'trim' ? trimPlane : null
  const numericValid = numeric === null || (numeric.trim() !== '' && Number.isFinite(Number(numeric)))
  const canApply = Boolean(mesh) && numericValid
  const axisIndex = SURFACE_AXIS_INDEX[axis]

  const chooseAxis = (next: SurfaceAxis) => {
    setAxis(next)
    setTarget(String(extreme(next, side)))
    setTrimPlane(String(middle(next)))
  }
  const chooseSide = (next: SurfaceSide) => {
    setSide(next)
    setTarget(String(extreme(axis, next)))
  }
  const apply = () => {
    if (!mesh || !canApply) return
    onApply({
      axis,
      side,
      distance: Number(distance),
      target: Number(kind === 'trim' ? trimPlane : target),
      keepSide,
    })
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="settings-modal text-on-body-modal surface-tools-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t(text.title)}
        data-surface-dialog={kind}
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <span className="settings-icon"><Icon size={18} /></span>
            <div><strong>{t(text.title)}</strong><small>{t(text.note)}</small></div>
          </div>
          <button type="button" aria-label={t('ui.srf_tools_close')} onClick={onClose}><X size={18} /></button>
        </header>
        <div className="text-on-body-body">
          {!mesh && <small className="text-on-body-hint" data-surface-empty>{t('ui.srf_need_selection')}</small>}
          <div className="solid-feature-field">
            <span>{t('ui.srf_axis')}</span>
            <div className="solid-feature-segment">
              {(['x', 'y', 'z'] as const).map((value) => (
                <button key={value} type="button" data-surface-axis={value} className={axis === value ? 'on' : ''} onClick={() => chooseAxis(value)}>
                  {value.toUpperCase()}
                </button>
              ))}
            </div>
            {mesh && <small className="text-on-body-hint" data-surface-bounds>{t('ui.srf_bounds', { min: round(bounds.min[axisIndex]), max: round(bounds.max[axisIndex]) })}</small>}
          </div>
          {faceOp && (
            <div className="solid-feature-field">
              <span>{t('ui.srf_side')}</span>
              <div className="solid-feature-segment">
                {(['positive', 'negative'] as const).map((value) => (
                  <button key={value} type="button" data-surface-side={value} className={side === value ? 'on' : ''} onClick={() => chooseSide(value)}>
                    {t(value === 'positive' ? 'ui.srf_side_positive' : 'ui.srf_side_negative')}
                  </button>
                ))}
              </div>
            </div>
          )}
          {kind === 'moveFace' && (
            <label className="solid-feature-field">
              <span>{t('ui.srf_distance')}</span>
              <input type="number" step="any" data-surface-value data-surface-field="distance" value={distance} onChange={(event) => setDistance(event.currentTarget.value)} />
            </label>
          )}
          {kind === 'replaceFace' && (
            <label className="solid-feature-field">
              <span>{t('ui.srf_target')}</span>
              <input type="number" step="any" data-surface-value data-surface-field="target" value={target} onChange={(event) => setTarget(event.currentTarget.value)} />
            </label>
          )}
          {kind === 'trim' && (
            <>
              <label className="solid-feature-field">
                <span>{t('ui.srf_trim_plane')}</span>
                <input type="number" step="any" data-surface-value data-surface-field="trim" value={trimPlane} onChange={(event) => setTrimPlane(event.currentTarget.value)} />
              </label>
              <div className="solid-feature-field">
                <span>{t('ui.srf_keep_side')}</span>
                <div className="solid-feature-segment">
                  {(['positive', 'negative'] as const).map((value) => (
                    <button key={value} type="button" data-surface-keep={value} className={keepSide === value ? 'on' : ''} onClick={() => setKeepSide(value)}>
                      {t(value === 'positive' ? 'ui.srf_side_positive' : 'ui.srf_side_negative')}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
        <footer>
          <span>SymCad</span>
          <button type="button" onClick={onClose}>{t('ui.srf_tools_close')}</button>
          <button type="button" className="primary" data-surface-apply disabled={!canApply} onClick={apply}>
            {t(text.title)}
          </button>
        </footer>
      </section>
    </div>
  )
}
