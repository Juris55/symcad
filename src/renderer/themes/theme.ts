import type { CustomTheme, Theme } from './types'

export const themes: Record<Exclude<Theme, 'custom'>, Record<string, string>> = {
  dark: {
    '--app-bg': '#101216', '--panel-bg': '#17191e', '--panel-raised': '#1d2026', '--panel-hover': '#252932',
    '--border': '#2b2e36', '--text': '#e8eaf0', '--text-muted': '#858b99', '--accent': '#67d7bc', '--icon-file': '#5798d2', '--icon-sketch': '#45b77b', '--icon-solid': '#388ed6', '--icon-inspect': '#e19a3b', '--icon-view': '#8c72d6', '--icon-settings': '#8091a5', '--icon-assembly': '#e0596b', '--icon-ai': '#9b6ff0',
    '--accent-strong': '#42bca2', '--viewport-bg': '#13161a', '--viewport-grid': '#343941', '--danger': '#f07878',
    '--icon-stroke': '#c6d2de',
  },
  light: {
    '--app-bg': '#edf0f4', '--panel-bg': '#f8f9fb', '--panel-raised': '#ffffff', '--panel-hover': '#edf1f5',
    '--border': '#dce1e8', '--text': '#1d2530', '--text-muted': '#687384', '--accent': '#168f78', '--icon-file': '#367db8', '--icon-sketch': '#258452', '--icon-solid': '#236da8', '--icon-inspect': '#aa6414', '--icon-view': '#7050bd', '--icon-settings': '#667487', '--icon-assembly': '#bb2e42', '--icon-ai': '#7a3fd4',
    '--accent-strong': '#087d68', '--viewport-bg': '#e7ebef', '--viewport-grid': '#ccd2da', '--danger': '#bb4343',
    '--icon-stroke': '#39424e',
  },
  'high-contrast': {
    '--app-bg': '#000000', '--panel-bg': '#0a0a0a', '--panel-raised': '#141414', '--panel-hover': '#2a2a2a',
    '--border': '#ffffff', '--text': '#ffffff', '--text-muted': '#e6e6e6', '--accent': '#ffff00', '--icon-file': '#66ccff', '--icon-sketch': '#66ff99', '--icon-solid': '#66ccff', '--icon-inspect': '#ffcc00', '--icon-view': '#cc99ff', '--icon-settings': '#dddddd', '--icon-assembly': '#ff8080', '--icon-ai': '#d0a0ff',
    '--accent-strong': '#ffff66', '--viewport-bg': '#000000', '--viewport-grid': '#777777', '--danger': '#ff6666',
    '--icon-stroke': '#ffffff',
  },
}

/** How much light a `#rrggbb` colour carries: 0 is black, 1 is white. */
function lightness(color: string) {
  const match = /^#([0-9a-f]{6})$/i.exec(color)
  if (!match) return 0
  const linear = (channel: number) => {
    const ratio = channel / 255
    return ratio <= 0.04045 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4
  }
  const value = Number.parseInt(match[1], 16)
  return 0.2126 * linear(value >> 16) + 0.7152 * linear((value >> 8) & 255) + 0.0722 * linear(value & 255)
}

/** The palette a window shows: the base theme with the shop's own colours laid over it. */
export function resolvePalette(theme: Theme, customTheme?: CustomTheme): Record<string, string> {
  const baseTheme = theme === 'light' ? 'light' : theme === 'high-contrast' ? 'high-contrast' : 'dark'
  if (theme !== 'custom' || !customTheme) return themes[baseTheme]
  return {
    ...themes[baseTheme],
    '--app-bg': customTheme.colors.appBg,
    '--panel-bg': customTheme.colors.panelBg,
    '--panel-raised': customTheme.colors.panelRaised,
    '--panel-hover': customTheme.colors.panelHover,
    '--border': customTheme.colors.border,
    '--text': customTheme.colors.text,
    '--text-muted': customTheme.colors.textMuted,
    '--accent': customTheme.colors.accent,
    '--accent-strong': customTheme.colors.accent,
    '--viewport-bg': customTheme.colors.viewportBg,
    '--viewport-grid': customTheme.colors.viewportGrid,
    '--icon-stroke': customTheme.colors.text,
  }
}

/**
 * A palette says for itself whether it is the light or the dark kind, so a pale
 * shop-made theme gets the day-time drawings and a dark one the night plate.
 */
export function paletteIsLight(palette: Record<string, string>): boolean {
  return lightness(palette['--app-bg']) > lightness(palette['--text'])
}

/** Whether the theme the user picked reads as a light window. */
export function themeIsLight(theme: Theme, customTheme?: CustomTheme): boolean {
  return paletteIsLight(resolvePalette(theme, customTheme))
}

/**
 * The older names the panels ask a surface by: `--text-dim`, `--accent-soft` and
 * friends. They are derived from the palette of the chosen theme, so a light or
 * a shop-made theme reaches the manufacturing and advanced-tools windows too.
 */
function roleVariables(palette: Record<string, string>) {
  const mix = (color: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, transparent)`
  const light = paletteIsLight(palette)
  const ok = light ? '#12805c' : '#4ade80'
  return {
    '--field-bg': palette['--panel-raised'],
    '--text-dim': palette['--text-muted'],
    '--accent-soft': mix(palette['--accent'], 15),
    '--accent-soft-strong': mix(palette['--accent'], 32),
    '--accent-line': mix(palette['--accent'], 70),
    '--ok': ok,
    '--ok-soft': mix(ok, 22),
    '--warn': light ? '#96650a' : '#fbbf24',
    // The veil behind a full-screen dialog. It stays slate even for a shop-made
    // palette, because a tinted veil lets the page behind it shine through.
    '--overlay': light ? 'rgba(38, 51, 69, 0.42)' : 'rgba(2, 6, 23, 0.62)',
  }
}

export function applyTheme(theme: Theme, customTheme?: CustomTheme) {
  const root = document.documentElement
  const palette = resolvePalette(theme, customTheme)
  root.dataset.theme = theme === 'light' ? 'light' : 'dark'
  // Native controls (scrollbars, dropdown arrows, date pickers) follow the
  // palette, not the theme name, so a pale custom theme also stays pale.
  root.style.colorScheme = paletteIsLight(palette) ? 'light' : 'dark'
  for (const [key, value] of Object.entries(palette)) root.style.setProperty(key, value)
  for (const [key, value] of Object.entries(roleVariables(palette))) root.style.setProperty(key, value)
}

export function applyIconAccent(color: string) {
  const safeColor = /^#[0-9a-f]{6}$/i.test(color) ? color : '#388ed6'
  document.documentElement.style.setProperty('--icon-custom', safeColor)
}
