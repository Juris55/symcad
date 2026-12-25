import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import {
  BookOpen, Box, ChevronRight, FilePlus2, FolderOpen, Globe, HandHeart, HelpCircle, History, Keyboard, Layers,
  Layers3, Package, Pin, RotateCcw, Save, Settings2, Sparkles, X,
} from 'lucide-react'
import symcadLogo from '../../../../assets/icons/symcad.svg'
import { LANGUAGES } from '../../i18n/languages'
import { useAppStore, type RecentFile } from '../../store/useAppStore'

export interface StartScreenActions {
  version: string
  recentFiles: RecentFile[]
  onBack: () => void
  onNewPart: () => void
  onNewAssembly: () => void
  onOpen: () => void
  onImport: () => void
  onLibrary: () => void
  onTutorial: () => void
  onWhatsNew: () => void
  onDonate: () => void
  onReference: () => void
  onShortcuts: () => void
  onSettings: () => void
  onRestore: () => void
  onSave: () => void
  onOpenRecent: (path: string) => void
  onTogglePinRecent: (path: string) => void
  onCloseApp: () => void
  onExample: (kind: 'bolt' | 'nut' | 'gear') => void
}

/** Simple line previews for the start-screen examples. */
function ExampleThumb({ kind }: { kind: 'bolt' | 'nut' | 'gear' }) {
  if (kind === 'bolt') {
    return (
      <svg viewBox="0 0 140 64" aria-hidden="true">
        <polygon points="8,16 22,8 36,16 36,44 22,52 8,44" />
        <rect x="36" y="21" width="94" height="18" rx="2" />
        {Array.from({ length: 12 }, (_, index) => (
          <line key={index} x1={44 + index * 7} y1="22" x2={39 + index * 7} y2="38" />
        ))}
        <line x1="130" y1="21" x2="136" y2="30" /><line x1="136" y1="30" x2="130" y2="39" />
      </svg>
    )
  }
  if (kind === 'nut') {
    return (
      <svg viewBox="0 0 140 64" aria-hidden="true">
        <polygon points="36,10 58,10 69,30 58,50 36,50 25,30" />
        <circle cx="47" cy="30" r="10" />
        <path d="M40 25c6-4 13 1 12 7" /><path d="M40 31c6-4 13 1 12 7" />
        <circle cx="94" cy="30" r="13" />
        <circle cx="94" cy="30" r="5" />
        {Array.from({ length: 8 }, (_, index) => {
          const angle = (index / 8) * Math.PI * 2
          return <line key={index} x1={94 + Math.cos(angle) * 13} y1={30 + Math.sin(angle) * 13} x2={94 + Math.cos(angle) * 17} y2={30 + Math.sin(angle) * 17} />
        })}
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 140 64" aria-hidden="true">
      <circle cx="70" cy="32" r="20" />
      <circle cx="70" cy="32" r="7" />
      {Array.from({ length: 12 }, (_, index) => {
        const angle = (index / 12) * Math.PI * 2
        return <line key={index} x1={70 + Math.cos(angle) * 20} y1={32 + Math.sin(angle) * 20} x2={70 + Math.cos(angle) * 26} y2={32 + Math.sin(angle) * 26} />
      })}
      <line x1="50" y1="32" x2="63" y2="32" /><line x1="77" y1="32" x2="90" y2="32" />
    </svg>
  )
}

/**
 * The start screen the app opens with: a branded launcher front page like the
 * classic CAD start tabs. Every action the user asked for sits here — new
 * part, new assembly, open, import, library, tutorial, reference, shortcuts,
 * settings, recent files, language and close — so a fresh start always finds
 * what it needs before the workspace is needed.
 */
export default function StartScreen(props: StartScreenActions) {
  const { t } = useTranslation()
  const language = useAppStore((state) => state.language)
  const setLanguage = useAppStore((state) => state.setLanguage)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Modal dialogs above the start screen own Escape first.
      if (event.key === 'Escape' && !document.querySelector('.modal-backdrop')) {
        event.preventDefault()
        props.onBack()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [props])

  const navigate = (action: () => void) => () => action()

  return (
    <main className="start-screen" role="dialog" aria-label={t('start.title', { defaultValue: 'Starts' })}>
      <aside className="start-side">
        <div className="start-brand">
          <img className="brand-logo" src={symcadLogo} alt="SymCad" draggable={false} />
          <strong>SymCad</strong>
          <span className="start-version">{props.version} · Beta</span>
        </div>
        <button type="button" className="start-back" data-action="back" onClick={props.onBack}>
          <ChevronRight size={13} />{t('start.back', { defaultValue: 'Uz darbvietu' })}
          <kbd>Esc</kbd>
        </button>
        <nav className="start-nav" aria-label={t('start.title')}>
          <button type="button" className="start-nav-item on" data-action="nav-home" onClick={() => document.querySelector('.start-body')?.scrollTo({ top: 0, behavior: 'smooth' })}>
            <Layers3 size={15} />{t('start.nav_home', { defaultValue: 'Sākums' })}
          </button>
          <button type="button" className="start-nav-item" data-action="nav-new-part" onClick={navigate(props.onNewPart)}>
            <FilePlus2 size={15} />{t('app.newDesign', { defaultValue: 'Izveidot' })}<kbd>Ctrl+N</kbd>
          </button>
          <button type="button" className="start-nav-item" data-action="nav-open" onClick={navigate(props.onOpen)}>
            <FolderOpen size={15} />{t('app.open', { defaultValue: 'Atvērt' })}<kbd>Ctrl+O</kbd>
          </button>
          <button type="button" className="start-nav-item" data-action="nav-restore" onClick={navigate(props.onRestore)}>
            <RotateCcw size={15} />{t('start.nav_restore', { defaultValue: 'Atjaunot' })}
          </button>
          <button type="button" className="start-nav-item" data-action="nav-save" onClick={navigate(props.onSave)}>
            <Save size={15} />{t('app.save', { defaultValue: 'Saglabāt' })}<kbd>Ctrl+S</kbd>
          </button>
          <button
            type="button"
            className="start-nav-item"
            data-action="nav-recent"
            onClick={() => {
              // With nothing in the list there is nothing to scroll to, so the
              // button opens a project instead of silently doing nothing.
              if (!props.recentFiles.length) { props.onOpen(); return }
              document.getElementById('start-recent')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }}
          >
            <History size={15} />{t('start.nav_recent', { defaultValue: 'Nesenie' })}
          </button>
          <div className="start-nav-sep" />
          <button type="button" className="start-nav-item" data-action="nav-settings" onClick={navigate(props.onSettings)}>
            <Settings2 size={15} />{t('app.settings', { defaultValue: 'Iestatījumi' })}<kbd>Ctrl+,</kbd>
          </button>
          <button type="button" className="start-nav-item" data-action="nav-shortcuts" onClick={navigate(props.onShortcuts)}>
            <Keyboard size={15} />{t('start.shortcuts', { defaultValue: 'Īsinājumtaustiņi' })}
          </button>
          <button type="button" className="start-nav-item" data-action="nav-library" onClick={navigate(props.onLibrary)}>
            <Package size={15} />{t('start.library_title', { defaultValue: 'Izstrādājumu bibliotēka' })}
          </button>
          <button type="button" className="start-nav-item" data-action="nav-tutorial" onClick={props.onTutorial}>
            <BookOpen size={15} />{t('start.tutorial', { defaultValue: 'Pirmā pamācība' })}
          </button>
          <button type="button" className="start-nav-item" data-action="nav-whats-new" onClick={props.onWhatsNew}>
            <Sparkles size={15} />{t('tutorial.t_whats_new_01377', { defaultValue: 'Kas jauns 0.13.77' })}
          </button>
          <button type="button" className="start-nav-item" data-action="nav-donate" onClick={props.onDonate}>
            <HandHeart size={15} />{t('ui.donate_title', { defaultValue: 'Atbalstīt SymCad' })}
          </button>
          <button type="button" className="start-nav-item" data-action="nav-reference" onClick={navigate(props.onReference)}>
            <BookOpen size={15} />{t('start.nav_reference', { defaultValue: 'Atsauce (rasējums)' })}
          </button>
          <div className="start-nav-language">
            <Globe size={15} />
            <select
              aria-label={t('start.language', { defaultValue: 'Valoda' })}
              value={language}
              onChange={(event) => setLanguage(event.currentTarget.value as typeof language)}
            >
              {LANGUAGES.map((entry) => <option key={entry.code} value={entry.code}>{entry.label}</option>)}
            </select>
          </div>
        </nav>
        <div className="start-side-foot">
          <button type="button" className="start-close" data-action="close" onClick={props.onCloseApp}>
            <X size={15} />{t('start.close', { defaultValue: 'Aizvērt' })}
          </button>
        </div>
      </aside>

      <section className="start-body">
        <h1>{t('start.title', { defaultValue: 'Sākums' })}</h1>
        <p className="start-subtitle">{t('start.subtitle', { defaultValue: 'Izveidojiet jaunu detaļu vai montāžu, atveriet neseno projektu vai importējiet STL modeli.' })}</p>

        <button type="button" className="start-whats-new" data-action="card-whats-new" onClick={props.onWhatsNew}>
          <span className="start-whats-new-icon"><Sparkles size={22} /></span>
          <span className="start-whats-new-copy">
            <strong>{t('tutorial.t_whats_new_01377', { defaultValue: 'Kas jauns 0.13.77' })}</strong>
            <small>{t('start.whats_new_note', { defaultValue: '9 jaunās 0.13.77 funkcijas: montāžas koks, WASM kodoli, AutoTrace izmēri, pārlūka versija' })}</small>
          </span>
          <ChevronRight size={18} />
        </button>

        <div className="start-heading">
          <h2>{t('start.create_heading', { defaultValue: 'Izveidot' })}</h2>
        </div>
        <div className="start-card-row">
          <button type="button" className="start-card primary" data-action="card-new-part" onClick={props.onNewPart}>
            <span className="start-card-icon"><FilePlus2 size={22} /></span>
            <strong>{t('start.new_part', { defaultValue: 'Jauna detaļa' })}</strong>
            <span className="start-card-note">{t('start.new_part_note', { defaultValue: 'Milimetru darbvieta ar tukšu kermeni un skicēm' })}</span>
          </button>
          <button type="button" className="start-card" data-action="card-new-assembly" onClick={props.onNewAssembly}>
            <span className="start-card-icon"><Layers size={22} /></span>
            <strong>{t('start.new_assembly', { defaultValue: 'Jauna montāža' })}</strong>
            <span className="start-card-note">{t('start.new_assembly_note', { defaultValue: 'Apvienojiet vairākas detaļas vienā modelī' })}</span>
          </button>
          <button type="button" className="start-card" data-action="card-open" onClick={props.onOpen}>
            <span className="start-card-icon"><FolderOpen size={22} /></span>
            <strong>{t('app.open', { defaultValue: 'Atvērt' })}</strong>
            <span className="start-card-note">.symcad · Ctrl+O</span>
          </button>
          <button type="button" className="start-card" data-action="card-import" onClick={props.onImport}>
            <span className="start-card-icon"><Box size={22} /></span>
            <strong>{t('start.import', { defaultValue: 'Importēt STL un citus failus' })}</strong>
            <span className="start-card-note">STL · OBJ · PLY · GLB · 3MF · STEP · IGES</span>
          </button>
        </div>

        <div className="start-heading">
          <h2>{t('start.tools_heading', { defaultValue: 'Rīki' })}</h2>
        </div>
        <div className="start-card-row">
          <button type="button" className="start-card" data-action="card-library" onClick={props.onLibrary}>
            <span className="start-card-icon"><Package size={22} /></span>
            <strong>{t('start.library_title', { defaultValue: 'Izstrādājumu bibliotēka' })}</strong>
            <span className="start-card-note">{t('start.library_note', { defaultValue: 'Saglabātās detaļas un montāžas ātrai ievietošanai' })}</span>
          </button>
          <button type="button" className="start-card" data-action="card-tutorial" onClick={props.onTutorial}>
            <span className="start-card-icon"><HelpCircle size={22} /></span>
            <strong>{t('start.tutorial', { defaultValue: 'Pirmā pamācība' })}</strong>
            <span className="start-card-note">{t('start.tutorial_note', { defaultValue: 'Pirmie soļi un 0.13.75 jaunumi: detaļa, mēbeles, 3D attēls' })}</span>
          </button>
          <button type="button" className="start-card" data-action="card-reference" onClick={props.onReference}>
            <span className="start-card-icon"><BookOpen size={22} /></span>
            <strong>{t('start.nav_reference', { defaultValue: 'Atsauce' })}</strong>
            <span className="start-card-note">{t('start.reference_note', { defaultValue: 'Ielādējiet rasējumu kā caurspīdīgu palīgu 3D skatā' })}</span>
          </button>
          <button type="button" className="start-card" data-action="card-shortcuts" onClick={props.onShortcuts}>
            <span className="start-card-icon"><Keyboard size={22} /></span>
            <strong>{t('start.shortcuts', { defaultValue: 'Īsinājumtaustiņi' })}</strong>
            <span className="start-card-note">{t('start.shortcuts_note', { defaultValue: 'Visu komandu taustiņu saraksts' })}</span>
          </button>
          <button type="button" className="start-card" data-action="card-settings" onClick={props.onSettings}>
            <span className="start-card-icon"><Settings2 size={22} /></span>
            <strong>{t('app.settings', { defaultValue: 'Iestatījumi' })}</strong>
            <span className="start-card-note">{t('start.settings_note', { defaultValue: 'Valoda, izskats, mērvienības un panelis' })}</span>
          </button>
        </div>

        <div className="start-heading" id="start-recent">
          <h2>{t('start.recent_heading', { defaultValue: 'Nesenie projekti' })}</h2>
        </div>
        {props.recentFiles.length === 0 ? (
          <p className="start-recent-empty">{t('start.recent_empty', { defaultValue: 'Šeit parādīsies projekti, kurus atvērsiet vai saglabāsiet.' })}</p>
        ) : (
          <div className="start-recent-list">
            {[...props.recentFiles]
              .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.openedAt - a.openedAt)
              .slice(0, 8)
              .map((file) => (
              <div className={`start-recent-row${file.pinned ? ' pinned' : ''}`} key={file.path} data-pinned={file.pinned ? 'true' : 'false'} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <button type="button" className="start-recent-item" data-action="recent-file" onClick={() => props.onOpenRecent(file.path)} title={file.path} style={{ flex: 1, minWidth: 0 }}>
                  <span className="start-recent-icon"><Box size={15} /></span>
                  <strong>{file.name}</strong>
                  <span className="start-recent-path">{file.path}</span>
                </button>
                <button
                  type="button"
                  className={`start-recent-pin${file.pinned ? ' on' : ''}`}
                  data-action="pin-recent"
                  data-path={file.path}
                  data-pinned={file.pinned ? 'true' : 'false'}
                  title={t(file.pinned ? 'ui.unpin_document' : 'ui.pin_document')}
                  aria-label={t(file.pinned ? 'ui.unpin_document' : 'ui.pin_document')}
                  aria-pressed={Boolean(file.pinned)}
                  onClick={() => props.onTogglePinRecent(file.path)}
                ><Pin size={14} /></button>
              </div>
            ))}
          </div>
        )}

        <div className="start-heading">
          <h2>{t('start.examples_heading', { defaultValue: 'Piemēri' })}</h2>
          <span>{t('start.examples_hint', { defaultValue: 'Gatavas detaļas vienā klikšķī — tās var mainīt pēc saviem izmēriem.' })}</span>
        </div>
        <div className="start-example-row">
          {([
            ['bolt', t('start.example_bolt', { defaultValue: 'Skrūve M12' }), t('start.example_bolt_note', { defaultValue: 'Sešstūra galva un ārējā vītne' })],
            ['nut', t('start.example_nut', { defaultValue: 'Uzgrieznis M12' }), t('start.example_nut_note', { defaultValue: 'Iekšējā vītne ar iegremdētu malu' })],
            ['gear', t('start.example_gear', { defaultValue: 'Zobrats' }), t('start.example_gear_note', { defaultValue: 'Parametrisks zobrats ar 20 zobiem' })],
          ] as const).map(([kind, label, note]) => (
            <button type="button" key={kind} className="start-example" data-action={`example-${kind}`} onClick={() => props.onExample(kind)}>
              <span className="start-example-thumb"><ExampleThumb kind={kind} /></span>
              <strong>{label}</strong>
              <span>{note}</span>
            </button>
          ))}
        </div>
      </section>
    </main>
  )
}
