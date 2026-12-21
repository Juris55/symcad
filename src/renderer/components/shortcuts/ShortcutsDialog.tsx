import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Keyboard, RotateCcw, X } from 'lucide-react'
import { useAppStore } from '../../store/useAppStore'
import {
  SHORTCUT_ACTIONS, resolveShortcuts, shortcutFromEvent, type ShortcutAction,
} from '../../features/shortcuts/shortcuts'

const groups: { titleKey: string; items: { action?: ShortcutAction; keys?: string; labelKey: string; fallback: string }[] }[] = [
  {
    titleKey: 'ui.shortcuts_file',
    items: [
      { action: 'new', labelKey: 'app.newDesign', fallback: 'New design' },
      { action: 'open', labelKey: 'app.open', fallback: 'Open' },
      { action: 'save', labelKey: 'app.save', fallback: 'Save' },
      { action: 'import', labelKey: 'ui.action_import_mesh', fallback: 'Import mesh' },
    ],
  },
  {
    titleKey: 'ui.shortcuts_edit',
    items: [
      { keys: 'Ctrl + Z', labelKey: 'app.undo', fallback: 'Undo' },
      { keys: 'Ctrl + Shift + Z', labelKey: 'app.redo', fallback: 'Redo' },
      { action: 'palette', labelKey: 'ui.shortcut_palette', fallback: 'Command palette' },
      { action: 'report', labelKey: 'ui.report_title', fallback: 'Report a problem' },
      { action: 'settings', labelKey: 'app.settings', fallback: 'Settings' },
    ],
  },
  {
    titleKey: 'ui.shortcuts_view',
    items: [
      { action: 'fit', labelKey: 'app.fit', fallback: 'Fit view' },
      { action: 'measure', labelKey: 'ui.action_measure', fallback: 'Measure' },
      { action: 'shortcuts', labelKey: 'ui.shortcuts_title', fallback: 'Keyboard shortcuts' },
      { keys: 'Delete', labelKey: 'ui.props_delete', fallback: 'Delete selection' },
      { keys: 'Esc', labelKey: 'ui.shortcut_close', fallback: 'Close dialog' },
      { keys: 'F12', labelKey: 'ui.advanced_devtools', fallback: 'Developer tools' },
    ],
  },
]

export default function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const custom = useAppStore((state) => state.keybindings)
  const setKeybinding = useAppStore((state) => state.setKeybinding)
  const resetKeybindings = useAppStore((state) => state.resetKeybindings)
  const bindings = resolveShortcuts(custom)
  const [recording, setRecording] = useState<ShortcutAction | null>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!recording) {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          onClose()
        }
        return
      }
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()
      if (event.key === 'Escape') { setRecording(null); return }
      const combo = shortcutFromEvent(event)
      if (!combo) return
      const previous = bindings[recording]
      const conflict = SHORTCUT_ACTIONS.find((action) => action !== recording && bindings[action] === combo)
      setKeybinding(recording, combo)
      if (conflict) setKeybinding(conflict, previous)
      setRecording(null)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [recording, bindings, setKeybinding, onClose])

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="settings-modal shortcuts-modal" role="dialog" aria-modal="true" aria-label={t('ui.shortcuts_title')} onClick={(event) => event.stopPropagation()}>
        <header>
          <div>
            <span className="settings-icon"><Keyboard size={18} /></span>
            <div><strong>{t('ui.shortcuts_title')}</strong><small>{t('ui.pro_shortcut_help')}</small></div>
          </div>
          <button type="button" aria-label={t('ui.shell_done')} onClick={onClose}><X size={18} /></button>
        </header>
        <div className="shortcuts-body">
          {groups.map((group) => (
            <div key={group.titleKey} className="shortcut-group">
              <h3>{t(group.titleKey)}</h3>
              {group.items.map((item) => (
                <div key={item.labelKey} className="shortcut-row">
                  <span>{t(item.labelKey, { defaultValue: item.fallback })}</span>
                  {item.action ? (
                    <button
                      type="button"
                      className={`shortcut-key-button${recording === item.action ? ' recording' : ''}`}
                      data-shortcut-action={item.action}
                      title={t('ui.pro_shortcut_record')}
                      onClick={() => setRecording((current) => (current === item.action ? null : item.action!))}
                    >
                      {recording === item.action ? t('ui.pro_shortcut_press') : bindings[item.action]}
                    </button>
                  ) : (
                    <kbd>{item.keys}</kbd>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
        <footer>
          <button type="button" className="shortcut-reset" onClick={resetKeybindings}><RotateCcw size={13} />{t('ui.pro_shortcut_reset')}</button>
          <button type="button" onClick={onClose}>{t('ui.shell_done')}</button>
        </footer>
      </section>
    </div>
  )
}
