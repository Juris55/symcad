import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight, Search, X } from 'lucide-react'
import { LANGUAGES } from '../../i18n/languages'
import { useAppStore } from '../../store/useAppStore'
import {
  TUTORIAL_GALLERY, TUTORIAL_GROUPS, TUTORIAL_IMAGE_KEYS, TUTORIAL_TOPICS,
  tutorialImage, type TutorialKind, type TutorialTopic,
} from '../../features/tutorial/topics'

interface TutorialCenterProps {
  onClose: () => void
  /** Open straight on this topic (used by the global search). */
  initialTopic?: string | null
}

const STEP_KEYS: Record<TutorialKind, string[]> = {
  start: ['st_choose', 'st_back', 'st_language'],
  view: ['st_view', 'st_fit'],
  create: ['st_tab', 'st_press', 'st_params', 'st_apply', 'st_undo'],
  sketch: ['st_tab', 'st_press', 'st_draw', 'st_dimension', 'st_finish'],
  feature: ['st_select', 'st_press', 'st_pick', 'st_params', 'st_apply', 'st_undo'],
  pattern: ['st_select', 'st_press', 'st_pattern', 'st_apply'],
  boolean: ['st_boolean', 'st_press', 'st_apply', 'st_undo'],
  thread: ['st_press', 'st_choose', 'st_params', 'st_apply'],
  gear: ['st_press', 'st_gear', 'st_params', 'st_apply'],
  pulley: ['st_press', 'st_pulley', 'st_params', 'st_apply'],
  drawing: ['st_library', 'st_search', 'st_insert', 'st_edit'],
  tree: ['st_library', 'st_insert', 'st_tree', 'st_undo'],
  import: ['st_file', 'st_formats', 'st_undo'],
  export: ['st_press', 'st_export', 'st_formats'],
  library: ['st_library', 'st_search', 'st_insert', 'st_edit'],
  settings: ['st_settings', 'st_language', 'st_apply'],
  ai: ['st_press', 'st_ai', 'st_settings'],
  shortcut: ['st_shortcut', 'st_settings'],
  sheet: ['st_tab', 'st_press', 'st_params', 'st_apply'],
  sheetFlat: ['st_select', 'st_press', 'st_fit'],
  sheetApps: ['st_tab', 'st_press', 'st_library', 'st_edit'],
  assembly: ['st_library', 'st_assemble', 'st_check'],
  measure: ['st_press', 'st_measure_pick', 'st_measure_read'],
  inspect: ['st_select', 'st_press', 'st_inspect_toggle'],
  search: ['st_search_all', 'st_search_choose'],
  first: ['st_first_1', 'st_first_2', 'st_first_3', 'st_first_4', 'st_first_5', 'st_first_6', 'st_first_7', 'st_first_8'],
  whatsNew: ['st_whats_1', 'st_whats_2', 'st_whats_3', 'st_whats_4'],
  mfgImage: ['st_img_1', 'st_img_2', 'st_img_3'],
  hinge: ['st_hinge_1', 'st_hinge_2', 'st_hinge_3', 'st_hinge_4', 'st_hinge_5'],
  holeMark: ['st_mark_1', 'st_mark_2', 'st_mark_3', 'st_mark_4', 'st_mark_5'],
  holeRemove: ['st_remove_1', 'st_remove_2', 'st_remove_3', 'st_remove_4'],
  holeShapes: ['st_shape_1', 'st_shape_2', 'st_shape_3', 'st_shape_4', 'st_shape_5'],
  mfgOverview: ['st_mfg_1', 'st_mfg_2', 'st_mfg_3', 'st_mfg_5', 'st_mfg_6'],
  mfgFlow: ['st_mfg_1', 'st_mfg_2', 'st_mfg_3', 'st_mfg_4', 'st_mfg_5', 'st_mfg_6', 'st_mfg_7', 'st_mfg_8'],
  mfgParts: ['st_mfg_1', 'st_mfg_2', 'st_mfg_3', 'st_mfg_4'],
  mfgSides: ['st_mfg_2', 'st_mfg_3', 'st_mfg_4', 'st_mfg_5'],
  mfgDoors: ['st_mfg_2', 'st_mfg_3', 'st_mfg_4', 'st_mfg_5'],
  mfgShelves: ['st_mfg_2', 'st_mfg_3', 'st_mfg_4', 'st_mfg_5'],
  mfgHeight: ['st_mfg_1', 'st_mfg_2', 'st_mfg_3', 'st_mfg_5'],
  mfgJoinery: ['st_mfg_2', 'st_mfg_4', 'st_mfg_5', 'st_mfg_9'],
  mfgSim: ['st_mfg_5', 'st_mfg_6', 'st_mfg_9', 'st_mfg_10'],
  mfgGate: ['st_mfg_9', 'st_mfg_10', 'st_mfg_11', 'st_mfg_7'],
  mfgLaser: ['st_mfg_2', 'st_mfg_4', 'st_mfg_6', 'st_mfg_9'],
  mfgNesting: ['st_mfg_2', 'st_mfg_4', 'st_mfg_5'],
  mfgSettings: ['st_mfg_1', 'st_mfg_2', 'st_mfg_9', 'st_mfg_11'],
  mfgExtended: ['st_mfg_1', 'st_mfg_2', 'st_mfg_3', 'st_mfg_5'],
  mfgProjects: ['st_mfg_12', 'st_mfg_13', 'st_mfg_14', 'st_mfg_15'],
  mfgSplit: ['st_mfg_12', 'st_mfg_14', 'st_mfg_15', 'st_mfg_7'],
  mfgLabels: ['st_mfg_16', 'st_mfg_9', 'st_mfg_11', 'st_mfg_8'],
  mfgQr: ['st_mfg_16', 'st_mfg_17', 'st_mfg_8'],
  mfgEdit: ['st_mfg_18', 'st_mfg_19', 'st_mfg_7'],
  mfgHardware: ['st_mfg_20', 'st_mfg_21', 'st_mfg_18'],
  adv: ['st_tab', 'st_press', 'st_params', 'st_apply'],
}

const SUMMARY_KEY: Record<TutorialKind, string> = {
  start: 's_start', view: 's_view', create: 's_create', sketch: 's_sketch', feature: 's_feature',
  pattern: 's_pattern', boolean: 's_boolean', thread: 's_thread', gear: 's_gear', pulley: 's_pulley',
  drawing: 's_drawing', tree: 's_tree', import: 's_import', export: 's_export', library: 's_library',
  settings: 's_settings', ai: 's_ai', shortcut: 's_shortcut',
  sheet: 's_sheet', sheetFlat: 's_sheetFlat', sheetApps: 's_sheetApps', assembly: 's_assembly',
  measure: 's_measure', inspect: 's_inspect', search: 's_search',
  first: 's_first', hinge: 's_hinges', holeMark: 's_hole_thread_mark', holeRemove: 's_hole_remove',
  holeShapes: 's_hole_shapes',
  whatsNew: 's_whatsNew', mfgImage: 's_mfgImage',
  mfgOverview: 's_manufacturing', mfgFlow: 's_mfgFlow', mfgParts: 's_furniturePreset',
  mfgSides: 's_furniturePreset', mfgDoors: 's_furniturePreset', mfgShelves: 's_furniturePreset',
  mfgHeight: 's_furnitureSize', mfgJoinery: 's_joinery', mfgSim: 's_cncSim',
  mfgGate: 's_mfgGate', mfgLaser: 's_laserCut', mfgNesting: 's_nestingPro',
  mfgSettings: 's_machineSettings', mfgExtended: 's_toolsPro',
  mfgProjects: 's_mfgProjects', mfgSplit: 's_mfgSplit', mfgLabels: 's_mfgLabels', mfgQr: 's_mfgQr',
  mfgEdit: 's_mfgEdit',
  mfgHardware: 's_mfgHardware',
  adv: 's_toolsPro',
}

/**
 * The illustrated in-app manual. Every topic is built from the already translated
 * ribbon labels and a small set of step templates, so all 40 topics exist in all
 * eight languages without duplicating hundreds of paragraphs.
 */
export default function TutorialCenter({ onClose, initialTopic }: TutorialCenterProps) {
  const { t } = useTranslation()
  const language = useAppStore((state) => state.language)
  const setLanguage = useAppStore((state) => state.setLanguage)
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState(() => (
    initialTopic && TUTORIAL_TOPICS.some((topic) => topic.id === initialTopic) ? initialTopic : TUTORIAL_TOPICS[0].id
  ))
  const [zoomImage, setZoomImage] = useState<string | null>(null)

  const title = (topic: TutorialTopic) => t(topic.titleKey, { defaultValue: topic.id })
  const detailFor = (topic: TutorialTopic) => t(`tutorial.${topic.detailKey ?? `detail_${topic.kind}`}`, { defaultValue: '' })

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return TUTORIAL_TOPICS
    return TUTORIAL_TOPICS.filter((topic) => `${title(topic)} ${t(`tutorial.${SUMMARY_KEY[topic.kind]}`)} ${detailFor(topic)}`.toLowerCase().includes(needle))
  }, [query, language])

  const selected = filtered.find((topic) => topic.id === selectedId) ?? filtered[0] ?? TUTORIAL_TOPICS[0]
  const index = filtered.findIndex((topic) => topic.id === selected.id)
  const detail = detailFor(selected)

  const steps = STEP_KEYS[selected.kind].map((key) => t(`tutorial.${key}`, {
    command: selected.commandKey ? t(selected.commandKey) : '',
    tab: selected.tab ? t(selected.tab) : '',
  }))

  const gallery = (TUTORIAL_GALLERY[selected.id] ?? (selected.image ? [selected.image] : []))
    .map((key, imageIndex) => ({ key: `${key}-${imageIndex}`, src: tutorialImage(language, TUTORIAL_IMAGE_KEYS[key] ?? '') }))
    .filter((entry): entry is { key: string; src: string } => Boolean(entry.src))

  const go = (delta: number) => {
    if (!filtered.length) return
    const next = (index + delta + filtered.length) % filtered.length
    setSelectedId(filtered[next].id)
  }

  return (
    <div className="tutorial-backdrop" onClick={onClose}>
      <section className="tutorial-center" role="dialog" aria-modal="true" aria-label={t('tutorial.title')} onClick={(event) => event.stopPropagation()}>
        <header>
          <div className="tutorial-brand">
            <span className="tutorial-brand-icon"><BookOpen size={18} /></span>
            <div>
              <strong>{t('tutorial.title')}</strong>
              <small>{t('tutorial.subtitle')}</small>
            </div>
          </div>
          <div className="tutorial-tools">
            <label className="tutorial-search">
              <Search size={14} />
              <input value={query} onChange={(event) => setQuery(event.currentTarget.value)} placeholder={t('tutorial.search')} aria-label={t('tutorial.search')} />
            </label>
            <select aria-label={t('start.language')} value={language} onChange={(event) => setLanguage(event.currentTarget.value as typeof language)}>
              {LANGUAGES.map((entry) => <option key={entry.code} value={entry.code}>{entry.label}</option>)}
            </select>
            <button type="button" className="tutorial-close" aria-label={t('tutorial.close')} onClick={onClose}><X size={17} /></button>
          </div>
        </header>

        <div className="tutorial-body">
          <nav className="tutorial-nav" aria-label={t('tutorial.title')}>
            {TUTORIAL_GROUPS.map((group) => {
              const items = filtered.filter((topic) => topic.group === group)
              if (!items.length) return null
              return (
                <div key={group} className="tutorial-group">
                  <span className="tutorial-group-title">{t(`tutorial.g_${group}`)}</span>
                  {items.map((topic) => (
                    <button type="button" key={topic.id} data-topic={topic.id} className={`tutorial-nav-item${topic.id === selected.id ? ' on' : ''}`} onClick={() => setSelectedId(topic.id)}>
                      <ChevronRight size={12} />{title(topic)}
                    </button>
                  ))}
                </div>
              )
            })}
            {!filtered.length && <p className="tutorial-empty">{t('tutorial.empty')}</p>}
          </nav>

          <article className="tutorial-page">
            <div className="tutorial-page-head">
              <span className="tutorial-group-badge">{t(`tutorial.g_${selected.group}`)}</span>
              <h2>{title(selected)}</h2>
              <p>{t(`tutorial.${SUMMARY_KEY[selected.kind]}`)}</p>
            </div>
            {detail && (
              <aside className="tutorial-insight">
                <strong>{t('tutorial.good_to_know')}</strong>
                <p>{detail}</p>
              </aside>
            )}
            {gallery.length > 0 && (
              <div className={`tutorial-gallery${gallery.length > 1 ? ' multi' : ''}`}>
                {gallery.map((entry, imageIndex) => (
                  <figure className="tutorial-shot" key={entry.key}>
                    <button type="button" className="tutorial-shot-open" title={t('tutorial.zoom_hint')} onClick={() => setZoomImage(entry.src)}>
                      <img src={entry.src} alt={title(selected)} />
                    </button>
                    <figcaption>{title(selected)}{gallery.length > 1 ? ` · ${imageIndex + 1}/${gallery.length}` : ''}</figcaption>
                  </figure>
                ))}
              </div>
            )}
            {gallery.length > 0 && <p className="tutorial-gallery-hint">{t('tutorial.zoom_hint')}</p>}
            <div className="tutorial-steps">
              <h3>{t('tutorial.steps')}</h3>
              <ol>
                {steps.map((step, stepIndex) => (
                  <li key={stepIndex}><span>{stepIndex + 1}</span><p>{step}</p></li>
                ))}
              </ol>
            </div>
            <footer className="tutorial-page-foot">
              <button type="button" onClick={() => go(-1)}><ArrowLeft size={13} />{t('tutorial.prev')}</button>
              <span>{t('tutorial.page', { current: index + 1, total: filtered.length })}</span>
              <button type="button" onClick={() => go(1)}>{t('tutorial.next')}<ArrowRight size={13} /></button>
            </footer>
          </article>
        </div>
      </section>
      {zoomImage && (
        <div className="tutorial-lightbox" role="dialog" aria-modal="true" aria-label={t('tutorial.zoom_hint')} onClick={(event) => { event.stopPropagation(); setZoomImage(null) }}>
          <img src={zoomImage} alt={title(selected)} onClick={(event) => event.stopPropagation()} />
          <button type="button" aria-label={t('tutorial.close')} onClick={() => setZoomImage(null)}><X size={20} /></button>
        </div>
      )}
    </div>
  )
}
