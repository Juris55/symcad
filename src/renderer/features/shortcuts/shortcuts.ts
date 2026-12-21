/** Rebindable keyboard shortcuts (SolidCraft-style Preferences › Keyboard Shortcuts). */

export type ShortcutAction = 'palette' | 'report' | 'new' | 'save' | 'open' | 'import' | 'fit' | 'measure' | 'settings' | 'shortcuts'

export const SHORTCUT_ACTIONS: ShortcutAction[] = [
  'new', 'open', 'save', 'import', 'palette', 'report', 'settings', 'shortcuts', 'fit', 'measure',
]

export const DEFAULT_SHORTCUTS: Record<ShortcutAction, string> = {
  palette: 'Ctrl+K',
  report: 'Ctrl+Shift+B',
  new: 'Ctrl+N',
  save: 'Ctrl+S',
  open: 'Ctrl+O',
  import: 'Ctrl+I',
  fit: 'F',
  measure: 'M',
  settings: 'Ctrl+,',
  shortcuts: '?',
}

export function resolveShortcuts(custom: Record<string, string> | undefined): Record<ShortcutAction, string> {
  const result = { ...DEFAULT_SHORTCUTS }
  if (custom) {
    for (const action of SHORTCUT_ACTIONS) {
      if (typeof custom[action] === 'string') result[action] = custom[action]
    }
  }
  return result
}

/** Normalise a single key from a keyboard event into the stored combo text. */
export function shortcutFromEvent(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): string | null {
  const key = event.key
  if (!key || ['Control', 'Meta', 'Alt', 'Shift', 'OS'].includes(key)) return null
  const ctrl = event.ctrlKey || event.metaKey
  const alt = event.altKey
  const isLetter = /^[A-Za-z]$/.test(key)
  const shift = event.shiftKey && (isLetter || key.length > 1)
  let name = key === ' ' ? 'Space' : key.length === 1 ? key.toUpperCase() : key
  if (!ctrl && !alt && !shift && name === 'Space') name = 'Space'
  const mods: string[] = []
  if (ctrl) mods.push('Ctrl')
  if (alt) mods.push('Alt')
  if (shift) mods.push('Shift')
  mods.push(name)
  return mods.join('+')
}

export function matchShortcut(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>, combo: string | undefined): boolean {
  if (!combo) return false
  const parts = combo.split('+').filter(Boolean)
  const key = parts.pop()
  if (!key) return false
  const wantCtrl = parts.includes('Ctrl')
  const wantAlt = parts.includes('Alt')
  const wantShift = parts.includes('Shift')
  const eventCtrl = event.ctrlKey || event.metaKey
  if (eventCtrl !== wantCtrl || event.altKey !== wantAlt) return false
  const isLetter = /^[A-Za-z]$/.test(key)
  if (isLetter && event.shiftKey !== wantShift) return false
  if (!isLetter && wantShift && !event.shiftKey) return false
  const eventKey = event.key.length === 1 ? event.key.toUpperCase() : event.key
  return eventKey === (key.length === 1 ? key.toUpperCase() : key)
}
