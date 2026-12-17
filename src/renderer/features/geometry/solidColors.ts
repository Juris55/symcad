import { COLOR_SWATCHES, MATERIALS } from './materials'

/** Default colour of a solid body that has no chosen colour (same as the viewport). */
export const DEFAULT_SOLID_COLOR = '#9db4d0'

/** How the colours of the solid trees in one part are chosen. */
export type SolidColorMode = 'single' | 'perPart'

/** One-click colours for solid bodies: material presets plus extra swatches. */
export const SOLID_COLOR_PRESETS: string[] = Array.from(new Set([
  ...MATERIALS.map((preset) => preset.color),
  ...COLOR_SWATCHES,
]))

/** Colour shown for a solid body, matching the 3D viewport. */
export function solidColorOf(mesh: { color?: string }): string {
  return mesh.color ?? DEFAULT_SOLID_COLOR
}
