import { useTranslation } from 'react-i18next'
import { Keyboard, X } from 'lucide-react'

const groups: { titleKey: string; items: { keys: string; labelKey: string; fallback: string }[] }[] = [
  {
    titleKey: 'ui.shortcuts_file',
    items: [
      { keys: 'Ctrl + N', labelKey: 'app.newDesign', fallback: 'New design' },
      { keys: 'Ctrl + O', labelKey: 'app.open', fallback: 'Open' },
      { keys: 'Ctrl + S', labelKey: 'app.save', fallback: 'Save' },
      { keys: 'Ctrl + I', labelKey: 'ui.action_import_mesh', fallback: 'Import mesh' },
    ],
  },
  {
    titleKey: 'ui.shortcuts_edit',
    items: [
      { keys: 'Ctrl + Z', labelKey: 'app.undo', fallback: 'Undo' },
      { keys: 'Ctrl + Shift + Z', labelKey: 'app.redo', fallback: 'Redo' },
      { keys: 'Ctrl + K', labelKey: 'ui.shortcut_palette', fallback: 'Command palette' },
      { keys: 'Ctrl + Shift + B', labelKey: 'ui.report_title', fallback: 'Report a problem' },
    ],
  },
  {
    titleKey: 'ui.shortcuts_view',
    items: [
      { keys: 'F', labelKey: 'app.fit', fallback: 'Fit view' },
      { keys: 'M', labelKey: 'ui.action_measure', fallback: 'Measure' },
      { keys: 'Delete', labelKey: 'ui.props_delete', fallback: 'Delete selection' },
      { keys: 'Esc', labelKey: 'ui.shortcut_close', fallback: 'Close dialog' },
      { keys: 'F12', labelKey: 'ui.advanced_devtools', fallback: 'Developer tools' },
    ],
  },
]

export default function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="settings-modal shortcuts-modal" role="dialog" aria-modal="true" aria-label={t('ui.shortcuts_title')} onClick={(event) => event.stopPropagation()}>
        <header>
          <div>
            <span className="settings-icon"><Keyboard size={18} /></span>
            <div><strong>{t('ui.shortcuts_title')}</strong><small>{t('ui.shortcuts_help')}</small></div>
          </div>
          <button type="button" aria-label={t('ui.shell_done')} onClick={onClose}><X size={18} /></button>
        </header>
        <div className="shortcuts-body">
          {groups.map((group) => (
            <div key={group.titleKey} className="shortcut-group">
              <h3>{t(group.titleKey)}</h3>
              {group.items.map((item) => (
                <div key={item.keys} className="shortcut-row">
                  <span>{t(item.labelKey, { defaultValue: item.fallback })}</span>
                  <kbd>{item.keys}</kbd>
                </div>
              ))}
            </div>
          ))}
        </div>
        <footer><span>SymCad</span><button type="button" onClick={onClose}>{t('ui.shell_done')}</button></footer>
      </section>
    </div>
  )
}
