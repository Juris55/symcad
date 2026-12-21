export interface MaterialPreset {
  id: string
  labelKey: string
  color: string
  metalness: number
  roughness: number
  /** Typical density in g/cm³, used for the mass estimate. */
  density: number
}

/** Standard material presets used by the parametric part and its properties. */
export const MATERIALS: MaterialPreset[] = [
  { id: 'steel', labelKey: 'ui.mat_steel', color: '#9aa4b2', metalness: 0.9, roughness: 0.35, density: 7.85 },
  { id: 'stainless', labelKey: 'ui.mat_stainless', color: '#c3ccd6', metalness: 0.92, roughness: 0.22, density: 8.0 },
  { id: 'aluminum', labelKey: 'ui.mat_aluminum', color: '#c9d2dc', metalness: 0.85, roughness: 0.4, density: 2.7 },
  { id: 'brass', labelKey: 'ui.mat_brass', color: '#c9a24a', metalness: 0.95, roughness: 0.3, density: 8.5 },
  { id: 'copper', labelKey: 'ui.mat_copper', color: '#b46a3c', metalness: 0.9, roughness: 0.38, density: 8.96 },
  { id: 'titanium', labelKey: 'ui.mat_titanium', color: '#8d97a3', metalness: 0.85, roughness: 0.28, density: 4.5 },
  { id: 'wood', labelKey: 'ui.mat_wood', color: '#a9793f', metalness: 0.0, roughness: 0.85, density: 0.7 },
  { id: 'plastic', labelKey: 'ui.mat_plastic', color: '#4f8fd6', metalness: 0.0, roughness: 0.5, density: 1.2 },
  { id: 'rubber', labelKey: 'ui.mat_rubber', color: '#3a3f46', metalness: 0.0, roughness: 0.95, density: 1.15 },
]

/** Extra one-click colours that are independent of the metal presets. */
export const COLOR_SWATCHES = [
  '#e05a5a', '#e6853c', '#e8d24a', '#63c47a', '#4fb3e8', '#4f7de8',
  '#9b6ee0', '#d76aa6', '#7b8794', '#2f3540', '#f0f3f7',
]

export function materialPreset(id: string): MaterialPreset {
  return MATERIALS.find((item) => item.id === id) ?? MATERIALS[0]
}
