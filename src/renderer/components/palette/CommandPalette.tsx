import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Search, X } from 'lucide-react'

export interface PaletteCommand {
  id: string
  label: string
  hint?: string
  group: string
  keywords?: string
  run: () => void
}

/** Ctrl+K quick access to every command, setting and recent design. */
const RECENT_KEY = 'symcad-recent-commands'
const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export default function CommandPalette({ open, commands, onClose }: { open: boolean; commands: PaletteCommand[]; onClose: () => void }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [recentIds, setRecentIds] = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    try {
      const stored = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
      setRecentIds(Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string').slice(0, 8) : [])
    } catch {
      setRecentIds([])
    }
  }, [open])

  const filtered = useMemo(() => {
    const tokens = normalize(query.trim()).split(/\s+/).filter(Boolean)
    if (!tokens.length) {
      if (!recentIds.length) return commands
      const recent = recentIds
        .map((id) => commands.find((command) => command.id === id))
        .filter((command): command is PaletteCommand => Boolean(command))
      const recentSet = new Set(recent.map((command) => command.id))
      return [
        ...recent.map((command) => ({ ...command, group: t('ui.palette_recent') })),
        ...commands.filter((command) => !recentSet.has(command.id)),
      ]
    }
    return commands
      .filter((command) => {
        const haystack = normalize(`${command.label} ${command.hint ?? ''} ${command.keywords ?? ''} ${command.group}`)
        return tokens.every((token) => haystack.includes(token))
      })
      .slice(0, 120)
  }, [commands, query, recentIds, t])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => { setActive(0) }, [query])

  // A hidden palette keeps its scroll position between openings.
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open || !listRef.current) return
    listRef.current.scrollTop = 0
  }, [open])

  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const row = list.querySelector<HTMLElement>(`[data-index="${active}"]`)
    row?.scrollIntoView({ block: 'nearest' })
  }, [active])

  if (!open) return null

  const run = (command: PaletteCommand | undefined) => {
    if (!command) return
    const next = [command.id, ...recentIds.filter((id) => id !== command.id)].slice(0, 8)
    setRecentIds(next)
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)) } catch { /* storage can be full or disabled */ }
    // Anonymous usage statistics: fixed command ids only. Ribbon commands are
    // counted by runRibbonEntry, and recent files may contain private paths.
    if (typeof window !== 'undefined' && !command.id.startsWith('command-') && !command.id.startsWith('recent-') && /^[a-z0-9-]{1,36}$/.test(command.id)) {
      try { window.symcad?.telemetryFeature?.(`palette.${command.id}`) } catch { /* statistics never block a command */ }
    }
    onClose()
    command.run()
  }

  const move = (step: number) => setActive((index) => Math.max(0, Math.min(filtered.length - 1, index + step)))

  return (
    <div className="modal-backdrop palette-backdrop" onClick={onClose}>
      <section className="command-palette" role="dialog" aria-modal="true" aria-label={t('ui.palette_title')} onClick={(event) => event.stopPropagation()}>
        <header>
          <Search size={16} />
          <input
            ref={inputRef}
            value={query}
            placeholder={t('ui.palette_placeholder')}
            aria-label={t('ui.palette_title')}
            onChange={(event) => setQuery(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') { event.preventDefault(); move(1) }
              else if (event.key === 'ArrowUp') { event.preventDefault(); move(-1) }
              else if (event.key === 'PageDown') { event.preventDefault(); move(10) }
              else if (event.key === 'PageUp') { event.preventDefault(); move(-10) }
              else if (event.key === 'Enter') { event.preventDefault(); run(filtered[active]) }
              else if (event.key === 'Escape') { event.preventDefault(); onClose() }
            }}
          />
          <button type="button" className="palette-close" onClick={onClose} title={t('ui.palette_close')} aria-label={t('ui.palette_close')}>
            <X size={15} />
          </button>
        </header>
        <div className="palette-list" ref={listRef}>
          {filtered.length === 0 && <div className="palette-empty">{t('ui.palette_empty')}</div>}
          {filtered.map((command, index) => {
            const previous = filtered[index - 1]
            const startsGroup = !previous || previous.group !== command.group
            return (
              <div key={command.id} className="palette-entry">
                {startsGroup && <div className="palette-group-head">{command.group}</div>}
                <button
                  type="button"
                  data-index={index}
                  className={`palette-row${index === active ? ' active' : ''}`}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => run(command)}
                >
                  <span className="palette-label">{command.label}</span>
                  {command.hint ? <span className="palette-hint">{command.hint}</span> : <span />}
                </button>
              </div>
            )
          })}
        </div>
        <footer>
          <span>{t('ui.palette_hint')}</span>
          <span className="palette-count">{filtered.length}</span>
        </footer>
      </section>
    </div>
  )
}
