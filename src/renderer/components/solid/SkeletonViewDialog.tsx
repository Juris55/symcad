import { useTranslation } from 'react-i18next'
import { Bone, Box, Eye, Grid3X3, ScanEye, X } from 'lucide-react'
import { useToolStore, type ViewportMode } from '../../store/useToolStore'

const VARIANTS: Array<{ mode: ViewportMode; label: string; desc: string; Icon: typeof Box }> = [
  { mode: 'shaded', label: 'app.skeletonShaded', desc: 'app.skeletonShadedDesc', Icon: Box },
  { mode: 'xray', label: 'app.skeletonXray', desc: 'app.skeletonXrayDesc', Icon: ScanEye },
  { mode: 'skeleton', label: 'app.skeletonSkeleton', desc: 'app.skeletonSkeletonDesc', Icon: Bone },
  { mode: 'wireframe', label: 'app.skeletonWireframe', desc: 'app.skeletonWireframeDesc', Icon: Grid3X3 },
  { mode: 'ghost', label: 'app.skeletonGhost', desc: 'app.skeletonGhostDesc', Icon: Eye },
]

/** Solid skeleton view: pick how the inside of a solid part is shown. */
export default function SkeletonViewDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const mode = useToolStore((state) => state.viewportMode)
  const setViewportMode = useToolStore((state) => state.setViewportMode)
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="settings-modal skeleton-view-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('app.skeletonTitle')}
        data-skeleton-dialog
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <span className="settings-icon"><Bone size={18} /></span>
            <div><strong>{t('app.skeletonTitle')}</strong><small>{t('app.skeletonHint')}</small></div>
          </div>
          <button type="button" aria-label={t('app.skeletonClose')} onClick={onClose}><X size={18} /></button>
        </header>
        <div className="skeleton-view-body">
          {VARIANTS.map(({ mode: item, label, desc, Icon }) => {
            const active = mode === item
            return (
              <button
                key={item}
                type="button"
                className={`skeleton-view-card${active ? ' is-active' : ''}`}
                data-skeleton-mode={item}
                aria-pressed={active}
                onClick={() => setViewportMode(item)}
              >
                <span className="skeleton-view-icon" aria-hidden="true"><Icon size={21} /></span>
                <span className="skeleton-view-copy">
                  <strong className="skeleton-view-name">{t(label)}</strong>
                  <small className="skeleton-view-desc">{t(desc)}</small>
                  {active && <em className="skeleton-view-badge" data-skeleton-active>{t('app.skeletonActive')}</em>}
                </span>
              </button>
            )
          })}
        </div>
        <footer>
          <button type="button" onClick={onClose}>{t('app.skeletonClose')}</button>
        </footer>
      </section>
    </div>
  )
}
