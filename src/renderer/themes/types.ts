export type Theme = 'dark' | 'light' | 'high-contrast' | 'custom'

export interface CustomTheme {
  name: string
  colors: {
    appBg: string
    panelBg: string
    panelRaised: string
    panelHover: string
    border: string
    text: string
    textMuted: string
    accent: string
    viewportBg: string
    viewportGrid: string
  }
}

export function parseCustomTheme(input: unknown): CustomTheme {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid theme file.')
  const record = input as Record<string, unknown>
  const candidate = record.format === 'symcad-theme' && record.version === 1 ? record.theme : input
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) throw new Error('Invalid theme file.')
  const theme = candidate as Record<string, unknown>
  if (typeof theme.name !== 'string' || !theme.name.trim() || theme.name.length > 40) throw new Error('Theme name must be 1–40 characters.')
  if (!theme.colors || typeof theme.colors !== 'object' || Array.isArray(theme.colors)) throw new Error('Theme color palette is missing.')
  const colors = theme.colors as Record<string, unknown>
  const colorKeys: (keyof CustomTheme['colors'])[] = ['appBg', 'panelBg', 'panelRaised', 'panelHover', 'border', 'text', 'textMuted', 'accent', 'viewportBg', 'viewportGrid']
  for (const key of colorKeys) {
    if (typeof colors[key] !== 'string' || !/^#[0-9a-f]{6}$/i.test(colors[key])) throw new Error(`Invalid theme color: ${key}.`)
  }
  return { name: theme.name.trim(), colors: Object.fromEntries(colorKeys.map((key) => [key, colors[key]])) as CustomTheme['colors'] }
}

export const defaultCustomTheme: CustomTheme = {
  name: 'My SymCad theme',
  colors: {
    appBg: '#101216', panelBg: '#17191e', panelRaised: '#1d2026', panelHover: '#252932',
    border: '#2b2e36', text: '#e8eaf0', textMuted: '#858b99', accent: '#67d7bc',
    viewportBg: '#13161a', viewportGrid: '#343941',
  },
}
