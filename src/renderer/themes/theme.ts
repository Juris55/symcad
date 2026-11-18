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
}

export function applyTheme(theme: Theme, customTheme?: CustomTheme) {
  const root = document.documentElement
  const baseTheme = theme === 'light' ? 'light' : 'dark'
  const palette = theme === 'custom' && customTheme
    ? {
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
    : themes[baseTheme]
  root.dataset.theme = theme === 'light' ? 'light' : 'dark'
  for (const [key, value] of Object.entries(palette)) root.style.setProperty(key, value)
}

export function applyIconAccent(color: string) {
  const safeColor = /^#[0-9a-f]{6}$/i.test(color) ? color : '#388ed6'
  document.documentElement.style.setProperty('--icon-custom', safeColor)
}
