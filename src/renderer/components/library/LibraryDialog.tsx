import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Boxes, FolderPlus, Package, Plus, Trash2, X } from 'lucide-react'
import { useLibraryStore } from '../../store/useLibraryStore'
import type { LibraryItem } from '../../../shared/ipc'
import { DRAWING_PARTS, type DrawingPartKind } from '../../features/geometry/drawingParts'
import { GEAR_PRESETS, type GearPresetKind } from '../../features/geometry/gearParts'
import { PULLEY_PRESETS, type PulleyPresetKind } from '../../features/geometry/pulleyPresets'
import type { FeatureTreePreset } from '../../features/geometry/featureTree'
import { ASSEMBLY_KITS } from '../../features/assembly/kits'
import { ActionButton } from '../settings/controls'

interface LibraryDialogProps {
  canAddSelected: boolean
  onClose: () => void
  onAddSelected: (categoryId: string) => void
  onAddFile: (categoryId: string) => void
  onInsert: (item: LibraryItem) => void
  onInsertPreset: (kind: DrawingPartKind) => void
  onInsertGear: (kind: GearPresetKind) => void
  onInsertPulley: (kind: PulleyPresetKind) => void
  onInsertFeatureTree: (kind: FeatureTreePreset) => void
  onInsertTruck: () => void
  onOpenAssembly: (kitId: string) => void
  onClearAll: () => void
}

export default function LibraryDialog({ canAddSelected, onClose, onAddSelected, onAddFile, onInsert, onInsertPreset, onInsertGear, onInsertPulley, onInsertFeatureTree, onInsertTruck, onOpenAssembly, onClearAll }: LibraryDialogProps) {
  const { t } = useTranslation()
  const categories = useLibraryStore((state) => state.categories)
  const items = useLibraryStore((state) => state.items)
  const loaded = useLibraryStore((state) => state.loaded)
  const status = useLibraryStore((state) => state.status)
  const saveError = useLibraryStore((state) => state.saveError)
  const hydrate = useLibraryStore((state) => state.hydrate)
  const addCategory = useLibraryStore((state) => state.addCategory)
  const renameCategory = useLibraryStore((state) => state.renameCategory)
  const deleteCategory = useLibraryStore((state) => state.deleteCategory)
  const deleteItem = useLibraryStore((state) => state.deleteItem)
  const restoreDefaults = useLibraryStore((state) => state.restoreDefaults)
  const [activeId, setActiveId] = useState('')
  const [newCategory, setNewCategory] = useState('')

  useEffect(() => { void hydrate() }, [hydrate])
  useEffect(() => {
    if (!activeId && categories[0]) setActiveId(categories[0].id)
    if (activeId && !categories.some((category) => category.id === activeId)) setActiveId(categories[0]?.id ?? '')
  }, [categories, activeId])

  const active = categories.find((category) => category.id === activeId)
  const visible = useMemo(() => items.filter((item) => item.categoryId === activeId), [items, activeId])

  /** Built-in parts show their name in the current language. */
  const labelFor = (item: LibraryItem) => {
    const label = item.labelKey ? t(item.labelKey, { defaultValue: item.name }) : item.name
    return [label, item.detail].filter(Boolean).join(' · ')
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="settings-modal library-modal" data-library-dialog role="dialog" aria-modal="true" aria-label={t('ui.library_title')} onClick={(event) => event.stopPropagation()}>
        <header>
          <div>
            <span className="settings-icon"><Package size={18} /></span>
            <div><strong>{t('ui.library_title')}</strong><small>{t('ui.library_subtitle')}</small></div>
          </div>
          <button type="button" data-library-close aria-label={t('ui.shell_done')} onClick={onClose}><X size={18} /></button>
        </header>

        <div className="library-body">
          <nav className="library-nav" aria-label={t('ui.library_categories')}>
            <span className="library-nav-title">{t('ui.library_categories')}</span>
            {categories.map((category) => (
              <div key={category.id} className={`library-category${category.id === activeId ? ' on' : ''}`}>
                <button type="button" className="library-category-name" data-library-category-name onClick={() => setActiveId(category.id)}>
                  {/* The first category is created with the stored name "General".
                    Show it in the interface language instead of leaving one
                    English word in every other language. */}
                <FolderPlus size={14} />{category.name === 'General' ? t('ui.nav_general') : category.name}
                  <span className="library-count">{items.filter((item) => item.categoryId === category.id).length}</span>
                </button>
                {categories.length > 1 && (
                  <button type="button" className="library-icon-button" title={t('ui.library_delete_category')} onClick={() => deleteCategory(category.id)}><Trash2 size={13} /></button>
                )}
              </div>
            ))}
            <div className="library-add-category">
              <input
                data-library-add-input
                value={newCategory}
                placeholder={t('ui.library_add_category')}
                aria-label={t('ui.library_add_category')}
                onChange={(event) => setNewCategory(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return
                  addCategory(newCategory)
                  setNewCategory('')
                }}
              />
              <button type="button" className="library-icon-button" data-library-add title={t('ui.library_add_category')} onClick={() => { addCategory(newCategory); setNewCategory('') }}><Plus size={14} /></button>
            </div>
          </nav>

          <div className="library-content">
            <div className="library-presets">
              <span className="library-presets-title">{t('ui.asm_title')}</span>
              <div className="library-preset-grid">
                {ASSEMBLY_KITS.map((kit) => (
                  <article className="library-preset" data-preset={`assembly-${kit.id}`} key={kit.id}>
                    <div className="library-card-icon"><Boxes size={20} strokeWidth={1.4} /></div>
                    <div className="library-card-text">
                      <strong>{t(kit.labelKey)}</strong>
                      <span>{t(kit.noteKey)}</span>
                    </div>
                    <ActionButton onClick={() => onOpenAssembly(kit.id)}>{t('ui.asm_open')}</ActionButton>
                  </article>
                ))}
              </div>
              <span className="library-presets-title">{t('ui.drawing_parts')}</span>
              <div className="library-preset-grid">
                {(DRAWING_PARTS.filter((kind) => kind === 'flywheelHousing' || kind === 'supportBracket' || kind === 'electronicsEnclosure')).map((kind) => (
                  <article className="library-preset" data-preset={kind} key={kind}>
                    <div className="library-card-icon"><Boxes size={20} strokeWidth={1.4} /></div>
                    <div className="library-card-text">
                      <strong>{t(`ui.drawing_${kind}`)} <em className="library-tree-badge">{t('ui.ft_badge', { defaultValue: 'TREE' })}</em></strong>
                      <span>{t(`ui.drawing_${kind}_note`)}</span>
                    </div>
                    <ActionButton onClick={() => onInsertPreset(kind)}>{t('ui.library_insert')}</ActionButton>
                  </article>
                ))}
                <article className="library-preset" data-preset="clamp-plate" key="clamp-plate">
                  <div className="library-card-icon"><Boxes size={20} strokeWidth={1.4} /></div>
                  <div className="library-card-text">
                    <strong>{t('ui.ft_preset_clamp')} <em className="library-tree-badge">{t('ui.ft_badge', { defaultValue: 'TREE' })}</em></strong>
                    <span>{t('ui.ft_preset_clamp_note')}</span>
                  </div>
                  <ActionButton onClick={() => onInsertFeatureTree('clampPlate')}>{t('ui.library_insert')}</ActionButton>
                </article>
                <article className="library-preset" data-preset="car" key="car">
                  <div className="library-card-icon"><Boxes size={20} strokeWidth={1.4} /></div>
                  <div className="library-card-text">
                    <strong>{t('ui.ft_preset_car')} <em className="library-tree-badge">{t('ui.ft_badge', { defaultValue: 'TREE' })}</em></strong>
                    <span>{t('ui.ft_preset_car_note')}</span>
                  </div>
                  <ActionButton onClick={() => onInsertFeatureTree('car')}>{t('ui.library_insert')}</ActionButton>
                </article>
                <article className="library-preset" data-preset="truck" key="truck">
                  <div className="library-card-icon"><Boxes size={20} strokeWidth={1.4} /></div>
                  <div className="library-card-text">
                    <strong>{t('ui.ft_preset_truck')} <em className="library-tree-badge">{t('ui.ft_badge', { defaultValue: 'TREE' })}</em></strong>
                    <span>{t('ui.ft_preset_truck_note')}</span>
                  </div>
                  <ActionButton onClick={onInsertTruck}>{t('ui.library_insert')}</ActionButton>
                </article>
                <article className="library-preset" data-preset="truck-param" key="truck-param">
                  <div className="library-card-icon"><Boxes size={20} strokeWidth={1.4} /></div>
                  <div className="library-card-text">
                    <strong>{t('ui.ft_preset_truck_param')} <em className="library-tree-badge">{t('ui.ft_badge', { defaultValue: 'TREE' })}</em></strong>
                    <span>{t('ui.ft_preset_truck_param_note')}</span>
                  </div>
                  <ActionButton onClick={() => onInsertFeatureTree('truckParam')}>{t('ui.library_insert')}</ActionButton>
                </article>
              </div>
              <span className="library-presets-title">{t('ui.gear_parts')}</span>
              <div className="library-preset-grid">
                {GEAR_PRESETS.map((kind) => (
                  <article className="library-preset" data-preset={`gear-${kind}`} key={kind}>
                    <div className="library-card-icon"><Boxes size={20} strokeWidth={1.4} /></div>
                    <div className="library-card-text">
                      <strong>{t(`ui.gear_preset_${kind}`)} <em className="library-tree-badge">{t('ui.ft_badge', { defaultValue: 'TREE' })}</em></strong>
                      <span>{t(`ui.gear_preset_${kind}_note`)}</span>
                    </div>
                    <ActionButton onClick={() => onInsertGear(kind)}>{t('ui.library_insert')}</ActionButton>
                  </article>
                ))}
              </div>
              <span className="library-presets-title">{t('ui.pulley_parts')}</span>
              <div className="library-preset-grid">
                {PULLEY_PRESETS.map((kind) => (
                  <article className="library-preset" data-preset={`pulley-${kind}`} key={kind}>
                    <div className="library-card-icon"><Boxes size={20} strokeWidth={1.4} /></div>
                    <div className="library-card-text">
                      <strong>{t(`ui.pulley_preset_${kind}`)} <em className="library-tree-badge">{t('ui.ft_badge', { defaultValue: 'TREE' })}</em></strong>
                      <span>{t(`ui.pulley_preset_${kind}_note`)}</span>
                    </div>
                    <ActionButton onClick={() => onInsertPulley(kind)}>{t('ui.library_insert')}</ActionButton>
                  </article>
                ))}
              </div>
            </div>
            {active && (
              <div className="library-content-head">
                <input
                  className="library-category-rename"
                  value={active.name}
                  aria-label={t('ui.library_categories')}
                  onChange={(event) => renameCategory(active.id, event.currentTarget.value)}
                />
                <span className="library-count">{visible.length}</span>
                {/* The footer button is easy to miss; the same action sits at the
                    top of the category, where a part is actually being added. */}
                <ActionButton tone="accent" onClick={() => onAddSelected(activeId)} disabled={!canAddSelected || !activeId}>
                  {t('ui.library_add_selected')}
                </ActionButton>
              </div>
            )}
            {!canAddSelected && <p className="su-note">{t('ui.library_add_selected_help')}</p>}
            {!loaded ? <p className="su-note">…</p>
              : visible.length === 0
                ? <p className="su-note">{t('ui.library_empty')}</p>
                : (
                  <div className="library-grid">
                    {visible.map((item) => (
                      <article key={item.id} className="library-card">
                        <div className="library-card-icon"><Package size={22} strokeWidth={1.4} /></div>
                        <div className="library-card-text">
                          {/* Built-in parts are labelled live in the current language. */}
                          <strong title={item.labelKey ? labelFor(item) : item.name}>
                            {item.labelKey ? labelFor(item) : item.name}
                          </strong>
                          <span>
                            {item.spec ? t('ui.library_parametric') : new Date(item.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <div className="library-card-actions">
                          <ActionButton onClick={() => onInsert(item)}>{t('ui.library_insert')}</ActionButton>
                          <ActionButton tone="danger" onClick={() => deleteItem(item.id)}><Trash2 size={13} /></ActionButton>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
          </div>
        </div>

        <footer className="library-footer">
          <ActionButton tone="accent" onClick={() => onAddSelected(activeId)} disabled={!canAddSelected || !activeId}>
            {t('ui.library_add_selected')}
          </ActionButton>
          <ActionButton onClick={() => onAddFile(activeId)} disabled={!activeId}>{t('ui.library_add_file')}</ActionButton>
          {/* Built-in parts can be re-seeded without touching the user's own items. */}
          <ActionButton onClick={restoreDefaults}>{t('ui.library_restore_defaults')}</ActionButton>
          {saveError && <span className="library-status error" title={saveError}>{saveError}</span>}
          {status && <span className="library-status" title={status.file}>{status.exists ? '✓' : '—'} {status.file}</span>}
          <span className="library-footer-spacer" />
          <ActionButton tone="danger" onClick={onClearAll}>{t('ui.library_clear_all')}</ActionButton>
        </footer>
      </section>
    </div>
  )
}
