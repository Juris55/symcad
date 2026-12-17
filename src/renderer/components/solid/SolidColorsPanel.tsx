import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { ImportedMesh } from '../../store/useToolStore'
import {
  DEFAULT_SOLID_COLOR,
  SOLID_COLOR_PRESETS,
  solidColorOf,
  type SolidColorMode,
} from '../../features/geometry/solidColors'

interface SolidColorsPanelProps {
  meshes: ImportedMesh[]
  sketchCount: number
  mode: SolidColorMode
  onModeChange: (mode: SolidColorMode) => void
  onAllColor: (color: string) => void
  onBodyColor: (id: string, color: string) => void
  onReset: () => void
  /** Selected solid tree: clicking a body in the viewport or tree picks its row. */
  selectedMeshId?: string | null
  onSelectBody?: (id: string) => void
  /** The dialog already has a title bar, so it hides the inline heading. */
  compact?: boolean
}

/**
 * Colour controls for the whole solid part: one colour for every solid tree,
 * or a separate colour for each solid tree. Shown once in the properties panel.
 */
export default function SolidColorsPanel({
  meshes,
  sketchCount,
  mode,
  onModeChange,
  onAllColor,
  onBodyColor,
  onReset,
  selectedMeshId = null,
  onSelectBody,
  compact = false,
}: SolidColorsPanelProps) {
  const { t } = useTranslation()
  const panelRef = useRef<HTMLDivElement>(null)
  const labelFor = (mesh: ImportedMesh) => {
    const base = mesh.labelKey ? t(mesh.labelKey, { defaultValue: mesh.name }) : mesh.name
    return mesh.detail ? `${base} · ${mesh.detail}` : base
  }
  const allColor = meshes.length ? solidColorOf(meshes[0]) : DEFAULT_SOLID_COLOR

  // Clicking a body in the 3D view or the tree selects it. Bring its colour
  // row into view so the per-body colour can be changed right away.
  useEffect(() => {
    if (mode !== 'perPart' || !selectedMeshId) return
    const block = panelRef.current?.querySelector<HTMLElement>(`[data-solid-body-block="${selectedMeshId}"]`)
    block?.scrollIntoView({ block: 'nearest' })
  }, [mode, selectedMeshId, meshes.length])

  return (
    <div data-solid-colors-panel ref={panelRef}>
      {!compact && (
        <>
          <div className="property-heading">{t('ui.solid_colors_title')}</div>
          <small className="text-on-body-hint">{t('ui.solid_colors_note')}</small>
        </>
      )}
      <div className="property-row" style={{ marginTop: 6 }}>
        <span>{t('ui.solid_colors_tree_summary', { solids: meshes.length, sketches: sketchCount })}</span>
      </div>
      {meshes.length === 0 ? (
        <small className="text-on-body-hint" data-solid-colors-empty>{t('ui.solid_colors_empty')}</small>
      ) : (
        <>
          <div className="property-row">
            <span>{t('ui.solid_color_mode')}</span>
            <select
              className="material-select"
              data-solid-color-mode
              aria-label={t('ui.solid_color_mode')}
              value={mode}
              onChange={(event) => onModeChange(event.currentTarget.value === 'perPart' ? 'perPart' : 'single')}
            >
              <option value="single">{t('ui.solid_color_mode_single')}</option>
              <option value="perPart">{t('ui.solid_color_mode_perpart')}</option>
            </select>
          </div>

          {mode === 'single' ? (
            <>
              <div className="property-row">
                <span>{t('ui.solid_color_all')}</span>
                <input
                  type="color"
                  className="part-color-input"
                  data-solid-color-all
                  aria-label={t('ui.solid_color_all')}
                  value={allColor}
                  onChange={(event) => onAllColor(event.currentTarget.value)}
                />
              </div>
              <div className="part-swatches">
                {SOLID_COLOR_PRESETS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={`part-swatch${meshes.every((mesh) => solidColorOf(mesh).toLowerCase() === color.toLowerCase()) ? ' on' : ''}`}
                    data-solid-color-all-swatch={color}
                    style={{ background: color }}
                    title={color}
                    aria-label={color}
                    onClick={() => onAllColor(color)}
                  />
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="property-heading" style={{ marginTop: 8 }}>{t('ui.solid_color_bodies')}</div>
              <small className="text-on-body-hint" data-solid-color-click-hint>{t('ui.solid_color_click_hint')}</small>
              {meshes.map((mesh) => {
                const value = solidColorOf(mesh)
                const chosen = mesh.id === selectedMeshId
                return (
                  <div key={mesh.id} className={`solid-body-color-block${chosen ? ' chosen' : ''}`} data-solid-body-block={mesh.id}>
                    <button
                      type="button"
                      className="property-row solid-body-color-row"
                      data-solid-body-row={mesh.id}
                      aria-pressed={chosen}
                      onClick={() => onSelectBody?.(mesh.id)}
                    >
                      <span>{labelFor(mesh)}</span>
                      <span className="solid-body-color-dot" style={{ background: value }} />
                    </button>
                    {chosen && (
                      <>
                        <div className="property-row solid-body-color-picker">
                          <span>{t('ui.part_color')}</span>
                          <input
                            type="color"
                            className="part-color-input"
                            data-solid-body-color={mesh.id}
                            aria-label={`${labelFor(mesh)} ${t('ui.part_color')}`}
                            value={value}
                            onChange={(event) => onBodyColor(mesh.id, event.currentTarget.value)}
                          />
                        </div>
                        <div className="part-swatches">
                          {SOLID_COLOR_PRESETS.map((color) => (
                            <button
                              key={color}
                              type="button"
                              className={`part-swatch${value.toLowerCase() === color.toLowerCase() ? ' on' : ''}`}
                              data-solid-body-swatch={`${mesh.id}:${color}`}
                              style={{ background: color }}
                              title={color}
                              aria-label={color}
                              onClick={() => onBodyColor(mesh.id, color)}
                            />
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )
              })}
            </>
          )}

          <button type="button" className="property-action" data-solid-color-reset onClick={onReset}>
            {t('ui.solid_color_reset')}
          </button>
        </>
      )}
    </div>
  )
}
