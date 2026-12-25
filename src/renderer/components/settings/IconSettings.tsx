import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, ChevronDown, ChevronUp, Eye, EyeOff, FolderOpen, RotateCcw, Search } from 'lucide-react'
import { useAppStore, type IconColorMode, type IconLabelMode } from '../../store/useAppStore'
import { CommandGlyph, type IconRole } from '../../icons/registry'
import type { CommandIconName } from '../../../shared/ipc'
import {
  RIBBON_COMMANDS, RIBBON_TABS, TAB_GROUPS, humanizeCommand, moveItem, seededOrder, type RibbonEntry,
} from '../ribbon/commands'
import { SettingsCard, SettingsRow, Segmented, Select, Slider, Switch, ColorField, ActionButton } from './controls'
import { isWebBuild } from '../../utils/platform'

const roleByCommand = new Map<CommandIconName, IconRole>()
/** First ribbon entry per icon id, so the icon list uses the same translated label as the ribbon. */
const commandByIcon = new Map<CommandIconName, RibbonEntry>()
for (const tab of RIBBON_TABS) {
  for (const group of TAB_GROUPS[tab]) {
    for (const entry of group.entries) {
      if (!roleByCommand.has(entry.name)) roleByCommand.set(entry.name, entry.role)
      if (!commandByIcon.has(entry.name)) commandByIcon.set(entry.name, entry)
    }
  }
}

export default function IconSettings({ iconThemes, onReloadIconThemes }: { iconThemes: { id: string; label: string }[]; onReloadIconThemes: () => Promise<void> }) {
  const { t, i18n } = useTranslation()
  const store = useAppStore()
  const web = isWebBuild()
  const [query, setQuery] = useState('')
  const [packBusy, setPackBusy] = useState<'import' | 'reload' | ''>('')
  const [packStatus, setPackStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const order = seededOrder(store.iconOrder, RIBBON_COMMANDS) as CommandIconName[]
  const commandLabel = (name: CommandIconName) => {
    const entry = commandByIcon.get(name)
    if (!entry) return humanizeCommand(name)
    return t(`app.${entry.key}`, { defaultValue: entry.label })
  }
  const filterText = (name: CommandIconName) => {
    const entry = commandByIcon.get(name)
    return `${commandLabel(name)} ${entry?.label ?? ''} ${entry?.key ?? ''} ${name} ${humanizeCommand(name)}`.toLowerCase()
  }
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return needle ? order.filter((name) => filterText(name).includes(needle)) : order
    // Labels change with the active language, so the filter follows it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order, query, t, i18n.language])

  const importPack = async () => {
    setPackBusy('import')
    setPackStatus(null)
    try {
      const result = await window.symcad.importIconTheme()
      if (result.canceled) return
      await onReloadIconThemes()
      if (!result.theme || result.error) {
        setPackStatus({ kind: 'error', text: t('ui.icons_import_fail') })
        return
      }
      // Select the fresh pack, so the ribbon shows the new artwork right away.
      store.setIconTheme(result.theme.id)
      setPackStatus({
        kind: 'ok',
        text: t('ui.icons_import_ok', { name: result.theme.label, count: Object.keys(result.theme.icons).length }),
      })
    } catch {
      setPackStatus({ kind: 'error', text: t('ui.icons_import_fail') })
    } finally {
      setPackBusy('')
    }
  }
  const openPackFolder = async () => {
    try {
      const opened = await window.symcad.openIconThemeFolder()
      if (!opened) setPackStatus({ kind: 'error', text: t('ui.icons_folder_fail') })
    } catch {
      setPackStatus({ kind: 'error', text: t('ui.icons_folder_fail') })
    }
  }
  const reloadPacks = async () => {
    setPackBusy('reload')
    setPackStatus(null)
    try {
      await onReloadIconThemes()
      setPackStatus({ kind: 'ok', text: t('ui.icons_reload_ok') })
    } catch {
      setPackStatus({ kind: 'error', text: t('ui.icons_import_fail') })
    } finally {
      setPackBusy('')
    }
  }

  const move = (name: string, delta: number) => store.setIconOrder(moveItem(order, name, delta))
  const hiddenCount = RIBBON_COMMANDS.filter((name) => store.hiddenCommands.includes(name)).length
  const packOptions = [
    { value: 'symcad', label: t('app.symcadIcons', { defaultValue: 'SymCad Color' }) },
    { value: 'lucide', label: t('app.lucideIcons', { defaultValue: 'Line icons' }) },
    ...iconThemes.filter((item) => item.id !== 'symcad' && item.id !== 'lucide').map((item) => ({ value: item.id, label: item.label })),
  ]

  return (
    <>
      <SettingsCard title={t('ui.icons_packs')} wide>
        {web ? (
          <p className="su-note" data-web-note>{t('ui.web_desktop_only')}</p>
        ) : (
        <>
        <p className="su-help">{t('ui.icons_import_help')}</p>
        <div className="su-inline-actions">
          <ActionButton data-icons-import tone="accent" disabled={packBusy !== ''} onClick={() => void importPack()}>
            {packBusy === 'import' ? '…' : t('ui.icons_import')}
          </ActionButton>
          <ActionButton data-icons-open-folder disabled={packBusy !== ''} onClick={() => void openPackFolder()}>
            <FolderOpen size={13} />{t('ui.icons_open_folder')}
          </ActionButton>
          <ActionButton data-icons-reload disabled={packBusy !== ''} onClick={() => void reloadPacks()}>
            {packBusy === 'reload' ? '…' : t('ui.icons_reload')}
          </ActionButton>
        </div>
        {packStatus && (
          <p className={packStatus.kind === 'error' ? 'su-error-text' : 'su-ok-text'} data-icon-pack-status={packStatus.kind}>
            {packStatus.text}
          </p>
        )}
        <p className="su-note">{t('ui.icons_pack_note')}</p>
        </>
        )}
      </SettingsCard>

      <SettingsCard title={t('ui.icons_enable')}>
        <SettingsRow label={t('ui.icons_enable')} help={t('ui.icons_enable_help')}>
          <Switch label={t('ui.icons_enable')} checked={store.iconsEnabled} onChange={store.setIconsEnabled} />
        </SettingsRow>
        <SettingsRow label={t('ui.icons_pack')} help={t('ui.icons_pack_help')}>
          <Select label={t('ui.icons_pack')} value={store.iconTheme} options={packOptions} onChange={store.setIconTheme} />
        </SettingsRow>
        <SettingsRow label={t('ui.icons_labels')} help={t('ui.icons_labels_help')}>
          <Segmented<IconLabelMode>
            label={t('ui.icons_labels')}
            value={store.iconLabelMode}
            onChange={store.setIconLabelMode}
            options={[
              { value: 'both', label: t('ui.icons_labels_both') },
              { value: 'icons', label: t('ui.icons_labels_icons') },
              { value: 'labels', label: t('ui.icons_labels_labels') },
            ]}
          />
        </SettingsRow>
        <SettingsRow label={t('ui.icons_size')} help={t('ui.icons_size_help')}>
          <Slider
            label={t('ui.icons_size')}
            min={13}
            max={26}
            step={1}
            value={store.iconSize}
            onChange={(value) => store.set('iconSize', Math.round(value))}
            format={(value) => `${Math.round(value)} px`}
          />
        </SettingsRow>
      </SettingsCard>

      <SettingsCard title={t('ui.icons_color_mode')}>
        <SettingsRow label={t('ui.icons_color_mode')} help={t('ui.icons_color_mode_help')}>
          <Segmented<IconColorMode>
            label={t('ui.icons_color_mode')}
            value={store.iconColorMode}
            onChange={store.setIconColorMode}
            options={[
              { value: 'multicolor', label: t('ui.icons_multicolor') },
              { value: 'custom', label: t('ui.icons_custom_color') },
            ]}
          />
        </SettingsRow>
        {store.iconColorMode === 'custom' && (
          <SettingsRow label={t('ui.icons_accent')}>
            <ColorField label={t('ui.icons_accent')} value={store.iconColor} onChange={store.setIconColor} />
          </SettingsRow>
        )}
      </SettingsCard>

      <SettingsCard title={t('ui.icons_order')} wide>
        <div className="su-order-toolbar">
          <span className="su-search">
            <Search size={13} />
            <input
              aria-label={t('app.search', { defaultValue: 'Search' })}
              placeholder={t('app.search', { defaultValue: 'Search' })}
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
            />
          </span>
          <span className="su-order-counts">{hiddenCount > 0 ? `${t('ui.icons_hidden')}: ${hiddenCount}` : ''}</span>
          <ActionButton onClick={store.resetIconOrder} title={t('ui.icons_reset')}>
            <RotateCcw size={13} />
            {t('ui.icons_reset')}
          </ActionButton>
        </div>
        <p className="su-help">{t('ui.icons_order_help')}</p>
        <ul className="su-order-list">
          {filtered.map((name) => {
            const hidden = store.hiddenCommands.includes(name)
            const position = order.indexOf(name)
            return (
              <li key={name} className={hidden ? 'su-order-row hidden' : 'su-order-row'}>
                <span className="su-order-glyph">
                  <CommandGlyph name={name} fallback={Box} role={roleByCommand.get(name) ?? 'solid'} size={18} />
                </span>
                <span className="su-order-label" title={commandLabel(name)}>{commandLabel(name)}</span>
                <span className="su-order-moves">
                  <button type="button" title={t('ui.icons_move_up')} aria-label={t('ui.icons_move_up')} disabled={position <= 0} onClick={() => move(name, -1)}><ChevronUp size={14} /></button>
                  <button type="button" title={t('ui.icons_move_down')} aria-label={t('ui.icons_move_down')} disabled={position >= order.length - 1} onClick={() => move(name, 1)}><ChevronDown size={14} /></button>
                  <button
                    type="button"
                    className={hidden ? 'su-eye off' : 'su-eye'}
                    title={hidden ? t('ui.icons_show') : t('ui.icons_hide')}
                    aria-label={hidden ? t('ui.icons_show') : t('ui.icons_hide')}
                    onClick={() => store.toggleHiddenCommand(name)}
                  >
                    {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </span>
              </li>
            )
          })}
        </ul>
      </SettingsCard>
    </>
  )
}
