import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Boxes, Cog, Cylinder, Disc, Hexagon, Layers3, Package, Wrench, X } from 'lucide-react'
import { ASSEMBLY_KITS, assemblyKitById, type AssemblyKit } from '../../features/assembly/kits'
import { ActionButton } from '../settings/controls'
import QuickNumber from '../parts/QuickNumber'

interface AssemblyKitsDialogProps {
  initialKit?: string | null
  onClose: () => void
  onCreate: (kitId: string, params: Record<string, number>, options: { replace: boolean }) => void
}

const KIT_ICONS: Record<string, typeof Box> = {
  boxLid: Boxes,
  boxScrews: Package,
  bracketScrews: Wrench,
  boltNut: Hexagon,
  boltWasherNut: Disc,
  gearPair: Cog,
  pulleyShaft: Cylinder,
  table: Boxes,
  shelf: Layers3,
}

function groupKits(): Array<{ categoryKey: string; kits: AssemblyKit[] }> {
  const groups: Array<{ categoryKey: string; kits: AssemblyKit[] }> = []
  for (const kit of ASSEMBLY_KITS) {
    const existing = groups.find((group) => group.categoryKey === kit.categoryKey)
    if (existing) existing.kits.push(kit)
    else groups.push({ categoryKey: kit.categoryKey, kits: [kit] })
  }
  return groups
}

export default function AssemblyKitsDialog({ initialKit, onClose, onCreate }: AssemblyKitsDialogProps) {
  const { t } = useTranslation()
  const initial = initialKit ? assemblyKitById(initialKit) : undefined
  const [selectedId, setSelectedId] = useState(initial?.id ?? ASSEMBLY_KITS[0].id)
  const [params, setParams] = useState<Record<string, number>>(() => ({ ...(initial ?? ASSEMBLY_KITS[0]).defaults }))
  const [replace, setReplace] = useState(false)

  const kit = assemblyKitById(selectedId) ?? ASSEMBLY_KITS[0]
  const groups = useMemo(() => groupKits(), [])
  const parts = useMemo(() => {
    try { return kit.build(params) } catch { return [] }
  }, [kit, params])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const selectKit = (next: AssemblyKit) => {
    setSelectedId(next.id)
    setParams({ ...next.defaults })
  }

  const Icon = KIT_ICONS[kit.id] ?? Box

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="settings-modal assembly-modal" role="dialog" aria-modal="true" aria-label={t('ui.asm_title')} onClick={(event) => event.stopPropagation()}>
        <header>
          <div>
            <span className="settings-icon"><Layers3 size={18} /></span>
            <div>
              <strong>{t('ui.asm_title')}</strong>
              <small>{t('ui.asm_subtitle')}</small>
            </div>
          </div>
          <button type="button" aria-label={t('ui.asm_cancel')} onClick={onClose}><X size={18} /></button>
        </header>

        <div className="asm-body">
          <nav className="asm-nav" aria-label={t('ui.asm_categories')}>
            {groups.map((group) => (
              <div key={group.categoryKey} className="asm-nav-group">
                <span className="asm-nav-title">{t(group.categoryKey)}</span>
                {group.kits.map((entry) => {
                  const EntryIcon = KIT_ICONS[entry.id] ?? Box
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      data-kit={entry.id}
                      className={`asm-nav-item${entry.id === kit.id ? ' on' : ''}`}
                      title={t(entry.noteKey)}
                      onClick={() => selectKit(entry)}
                    >
                      <EntryIcon size={15} />
                      <span>{t(entry.labelKey)}</span>
                    </button>
                  )
                })}
              </div>
            ))}
          </nav>

          <div className="asm-content">
            <div className="asm-head">
              <span className="asm-head-icon"><Icon size={22} strokeWidth={1.5} /></span>
              <div>
                <h3>{t(kit.labelKey)}</h3>
                <p>{t(kit.noteKey)}</p>
              </div>
              <span className="asm-badge">{t('ui.asm_count', { count: parts.length })}</span>
            </div>

            <section className="pb-block">
              <div className="pb-block-title">{t('ui.asm_params')}</div>
              <div className="pb-fields asm-fields">
                {kit.params.map((param) => (
                  <QuickNumber
                    key={`${kit.id}-${param.key}`}
                    label={t(param.labelKey, { defaultValue: param.key })}
                    value={params[param.key] ?? kit.defaults[param.key] ?? param.min}
                    min={param.min}
                    max={param.max}
                    step={param.step}
                    unit={param.unit}
                    className="asm-field"
                    dataParam={param.key}
                    onChange={(value) => setParams((current) => ({ ...current, [param.key]: value }))}
                  />
                ))}
              </div>
            </section>

            <section className="pb-block">
              <div className="pb-block-title">{t('ui.asm_parts')} · {parts.length}</div>
              <div className="asm-parts">
                {parts.map((part, index) => {
                  const PartIcon = part.labelKey.includes('gear') ? Cog
                    : part.labelKey.includes('screw') || part.labelKey.includes('bolt') || part.labelKey.includes('nut') || part.labelKey.includes('washer') ? Wrench
                      : part.labelKey.includes('pulley') || part.labelKey.includes('shaft') ? Disc
                        : part.labelKey.includes('lid') || part.labelKey.includes('body') ? Boxes : Box
                  return (
                    <span key={`${part.labelKey}-${index}`} className="asm-part-chip">
                      <PartIcon size={13} />{t(part.labelKey)}
                    </span>
                  )
                })}
              </div>
              <p className="asm-hint">{t('ui.asm_hint')}</p>
            </section>

            <section className="pb-block">
              <div className="pb-block-title">{t('ui.asm_options')}</div>
              <label className="asm-check">
                <input type="checkbox" data-option="replace" checked={replace} onChange={(event) => setReplace(event.currentTarget.checked)} />
                <span>
                  <strong>{t('ui.asm_replace_scene')}</strong>
                  <small>{t('ui.asm_replace_help')}</small>
                </span>
              </label>
            </section>
          </div>
        </div>

        <footer className="pb-footer">
          <span className="pb-footer-note">{t(kit.labelKey)} · {t('ui.asm_count', { count: parts.length })}</span>
          <ActionButton onClick={onClose}>{t('ui.asm_cancel')}</ActionButton>
          <ActionButton tone="accent" dataAction="assembly-create" onClick={() => onCreate(kit.id, params, { replace })} disabled={parts.length === 0}>
            {t('ui.asm_create')}
          </ActionButton>
        </footer>
      </section>
    </div>
  )
}
