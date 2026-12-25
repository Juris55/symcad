import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight, Search, X } from 'lucide-react'
import { LANGUAGES } from '../../i18n/languages'
import { useAppStore } from '../../store/useAppStore'
import {
  TUTORIAL_GALLERY, TUTORIAL_GROUPS, TUTORIAL_IMAGE_KEYS, TUTORIAL_TOPICS,
  tutorialImage, type TutorialKind, type TutorialTopic,
} from '../../features/tutorial/topics'
import { STEP_KEYS } from '../../features/tutorial/tutorialSteps'

interface TutorialCenterProps {
  onClose: () => void
  /** Open straight on this topic (used by the global search). */
  initialTopic?: string | null
}

const SUMMARY_KEY: Record<TutorialKind, string> = {
  start: 's_start', view: 's_view', create: 's_create', sketch: 's_sketch', feature: 's_feature',
  pattern: 's_pattern', boolean: 's_boolean', thread: 's_thread', gear: 's_gear', pulley: 's_pulley',
  drawing: 's_drawing', tree: 's_tree', import: 's_import', export: 's_export', library: 's_library',
  settings: 's_settings', ai: 's_ai', shortcut: 's_shortcut',
  sheet: 's_sheet', sheetFlat: 's_sheetFlat', sheetApps: 's_sheetApps', assembly: 's_assembly',
  measure: 's_measure', inspect: 's_inspect', search: 's_search',
  first: 's_first', reference: 's_reference', hinge: 's_hinges', holeMark: 's_hole_thread_mark', holeRemove: 's_hole_remove',
  holeShapes: 's_hole_shapes',
  whatsNew: 's_whatsNew', whatsNew1376: 's_whatsNew_01376', whatsNew1377: 's_whatsNew_01377', new1376: 's_new_1376', mfgImage: 's_mfgImage',
  mfgOverview: 's_manufacturing', mfgFlow: 's_mfgFlow', mfgParts: 's_furniturePreset',
  mfgSides: 's_furniturePreset', mfgDoors: 's_furniturePreset', mfgShelves: 's_furniturePreset',
  mfgHeight: 's_furnitureSize', mfgJoinery: 's_joinery', mfgSim: 's_cncSim',
  mfgGate: 's_mfgGate', mfgLaser: 's_laserCut', mfgNesting: 's_nestingPro',
  mfgSettings: 's_machineSettings', mfgExtended: 's_toolsPro',
  mfgProjects: 's_mfgProjects', mfgSplit: 's_mfgSplit', mfgLabels: 's_mfgLabels', mfgQr: 's_mfgQr',
  mfgEdit: 's_mfgEdit',
  mfgHardware: 's_mfgHardware',
  adv: 's_toolsPro',
  sketchBox: 's_box_sketches', sketchHandle: 's_universal_handle',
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
  const dialogRef = useRef<HTMLElement>(null)
  const lightboxRef = useRef<HTMLDivElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const html = document.documentElement
    html.classList.add('tutorial-open')
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    dialogRef.current?.focus()
    return () => {
      html.classList.remove('tutorial-open')
      previousFocusRef.current?.focus?.()
    }
  }, [])

  useEffect(() => {
    if (zoomImage) lightboxRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
  }, [zoomImage])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (zoomImage) setZoomImage(null)
        else onClose()
        return
      }
      if (event.key !== 'Tab') return
      const container = zoomImage ? lightboxRef.current : dialogRef.current
      if (!container) return
      const focusable = [...container.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')]
        .filter((element) => element.offsetParent !== null)
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement
      if (event.shiftKey && (active === first || !container.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !container.contains(active))) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [zoomImage, onClose])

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

  const renderStep = (key: string) => t(`tutorial.${key}`, {
    command: selected.commandKey ? t(selected.commandKey) : '',
    tab: selected.tab ? t(selected.tab) : '',
  })
  const steps = STEP_KEYS[selected.kind].map(renderStep)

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
      <section ref={dialogRef} tabIndex={-1} className="tutorial-center" role="dialog" aria-modal="true" aria-label={t('tutorial.title')} onClick={(event) => event.stopPropagation()}>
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
                    <button type="button" key={topic.id} data-topic={topic.id} aria-current={topic.id === selected.id ? 'page' : undefined} className={`tutorial-nav-item${topic.id === selected.id ? ' on' : ''}`} onClick={() => setSelectedId(topic.id)}>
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
                    <button type="button" className="tutorial-shot-open" title={t('tutorial.zoom_hint')} aria-label={`${title(selected)} — ${t('tutorial.zoom_hint')}`} onClick={() => setZoomImage(entry.src)}>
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
        <div ref={lightboxRef} className="tutorial-lightbox" role="dialog" aria-modal="true" aria-label={t('tutorial.zoom_hint')} onClick={(event) => { event.stopPropagation(); setZoomImage(null) }}>
          <img src={zoomImage} alt={title(selected)} onClick={(event) => event.stopPropagation()} />
          <button type="button" aria-label={t('tutorial.close')} onClick={() => setZoomImage(null)}><X size={20} /></button>
        </div>
      )}
    </div>
  )
}
