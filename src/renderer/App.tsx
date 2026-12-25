import { Suspense, lazy, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { LANGUAGES } from './i18n/languages'
import {
  Activity, Box, Camera, ChevronDown, ChevronRight, Circle, Command, Copy, Crosshair, Cuboid, Eye, EyeOff,
  Bug, FilePlus2, FolderOpen, Grid2X2, HandHeart, HelpCircle, Keyboard, Magnet, QrCode, Layers3, Maximize2, Minimize2, Minus, MoreHorizontal, Move3D, Package, BookOpen, Download,
  PanelLeftClose, PanelRightClose, Pencil, Plus, Power, Redo2, Rocket, Rotate3D, Ruler, Save, Scissors, Search, Settings2, GitBranch, Trash2, Undo2, X, Sparkles,
} from 'lucide-react'
import { changeLanguage } from './i18n'
import { fileError, fileErrorMessage } from './i18n/fileErrors'
import { defaultThemeNames } from './i18n/ribbon'
import { translatedAliases } from './i18n/aliases'
import { viewportModeKey } from './i18n/labels'
import symcadLogo from '../../assets/icons/symcad.svg'
import { useAppStore, type MeasurementUnit } from './store/useAppStore'
import { applyIconAccent, applyTheme } from './themes/theme'
import Viewport from './components/layout/Viewport'
import SketchPad, { type SketchSolidMeta } from './components/sketch/SketchPad'
import { useSketchStore } from './store/useSketchStore'
import { SKETCH_TEXT_COLORS, type SketchSolidOperation, type SketchTool } from './features/sketch/types'
import { buildSketchSolid } from './features/sketch/solid'
import { partTopMillimetres } from './features/sketch/plane'
import { entityFieldValue, entityFields, measureDimension, setEntityField, type EntityField } from './features/sketch/edit'
import { dimensionLabel as formatDimension } from './features/sketch/geometry'
import Ribbon, { runRibbonEntry, type RibbonActions, type RibbonTab } from './components/ribbon/Ribbon'
import { RIBBON_TABS, TAB_GROUPS } from './components/ribbon/commands'
import SettingsDialog, { SETTINGS_SECTIONS, type SettingsSection } from './components/settings/SettingsDialog'
import CommandPalette, { type PaletteCommand } from './components/palette/CommandPalette'
import { TUTORIAL_TOPICS } from './features/tutorial/topics'
import ShortcutsDialog from './components/shortcuts/ShortcutsDialog'
import ExportPlaneDialog from './components/export/ExportPlaneDialog'
import type { PrintPlane } from './features/mesh/meshIo'
import AiDialog, { type AiDialogMode } from './features/ai/AiDialog'
import { useAiJobStore, subscribeAiJob } from './features/ai/useAiJobStore'
import LibraryDialog from './components/library/LibraryDialog'
import TruckLoadDialog from './components/library/TruckLoadDialog'
import AssemblyKitsDialog from './components/assembly/AssemblyKitsDialog'
import AssemblyToolsDialog, { type AssemblyDialogMode } from './components/assembly/AssemblyToolsDialog'
import { magneticSnap, mirrorTransform, withoutSubassembly, type AssemblyAxis } from './features/assembly/tools'
import { isDescendantGroup, withAssemblyParent } from './features/assembly/tree'
import { assemblyKitById } from './features/assembly/kits'
import type { LibraryItem } from '../shared/ipc'
import { defaultPart, parseSymCadDocument, serializeSymCadDocument, SymCadDocumentError, type PartDimension } from './features/geometry/model'
import { buildMountingPlate } from './features/geometry/operations'
import { COLOR_SWATCHES, MATERIALS, materialPreset } from './features/geometry/materials'
import { WOOD_COLOR_PRESETS } from './features/manufacturing/furnitureColors'
import { hingeEdgeMount, type MountSide } from './features/geometry/hingeMount'
import { HINGE_TYPES } from './features/geometry/hingeParts'
import { buildGeneratedPart, generatedLabelKey, GENERATED_DEFAULTS, GENERATED_PARAM_KEYS, PARAM_LABEL_KEYS, prismFromPlan, prismPlan, treatPrismPlan, type GeneratedPartKind, type GeneratedSpec } from './features/geometry/standardParts'
import { printedBoxSpec } from './features/geometry/printedEnclosure'
import { sheetMetalDxf } from './features/geometry/sheetMetal'
import { rebuildFromFeatures, FEATURE_TREE_PRESETS, featureTreeForGenerator, gearTreeFeatures, pulleyTreeFeatures, importedModelFeature, importedGeometryFeature, updateImportedFeatureGeometry, registerImportedModel, type FeatureOp, type FeatureTreePreset } from './features/geometry/featureTree'
import FeatureTreePanel from './components/solid/FeatureTreePanel'
import AssemblyTreePanel from './components/assembly/AssemblyTreePanel'
import SolidColorsPanel from './components/solid/SolidColorsPanel'
import SkeletonViewDialog from './components/solid/SkeletonViewDialog'
import SurfaceToolsDialog from './components/solid/SurfaceToolsDialog'
import SheetToolsDialog from './components/solid/SheetToolsDialog'
import { applySurfaceOp, type SurfaceOpKind, type SurfaceOpParams } from './features/geometry/surfaceOps'
import { applyTabAndSlot, cutVent, type SheetApplyParams, type SheetToolKind } from './features/geometry/sheetTools'
import type { SolidColorMode } from './features/geometry/solidColors'
import type { UserParameter } from './features/parameters/parameters'
import { buildMeshWithParameters } from './features/parameters/apply'
import type { CameraPose, NamedView } from './features/view/views'
import { SHORTCUT_ACTIONS, matchShortcut, resolveShortcuts, type ShortcutAction } from './features/shortcuts/shortcuts'
import { formatExportName, type DocumentMetadata } from './features/export/documentMeta'
import { massGrams, meshPhysicalMetrics } from './features/analysis/meshMetrics'
// The tutorial, advanced tools and manufacturing panels are large and used
// rarely. Loading them on first open keeps the first window responsive.
const TutorialCenter = lazy(() => import('./components/tutorial/TutorialCenter'))
import ProblemReportDialog from './components/report/ProblemReportDialog'
import UpdateBanner from './components/update/UpdateBanner'
import WebsiteDialog from './components/website/WebsiteDialog'
import DonateDialog from './components/donate/DonateDialog'
import { buildSteps, stepNoteKey } from './features/geometry/buildSteps'
import { DRAWING_PARTS, type DrawingPartKind } from './features/geometry/drawingParts'
import type { GearPresetKind } from './features/geometry/gearParts'
import type { PulleyPresetKind } from './features/geometry/pulleyPresets'
import PartBuilderDialog from './components/parts/PartBuilderDialog'
import StartScreen from './components/start/StartScreen'
import { isWebBuild } from './utils/platform'
import SolidFeatureDialog from './components/solid/SolidFeatureDialog'
import TextOnBodyDialog from './components/solid/TextOnBodyDialog'
import SplitMeshDialog from './components/solid/SplitMeshDialog'
import { applyTextOnBody, type TextOnBodyOptions } from './features/solid/textOnBody'
import { ThreadDialog } from './components/solid/ThreadDialog'
import type { ThreadAxis, ThreadBore, ThreadRequest } from './features/thread/types'
import { applyThreadSurfaces, detectThreadBores } from './features/solid/threadSurfaces'
import { useThreadStore } from './store/useThreadStore'
import { applyMeshFeature, customEdgeOptions, relieveHoleRim, relieveHoleRims, type DraftFace, type HoleSpec, type SolidFeatureKind, type SolidFeatureOptions } from './features/solid/features'
import { applyEdgeFeatures, detectEdges, type EdgeFeaturePath, type EdgeSide, type MeshEdge } from './features/solid/edges'
import { isEdgePreviewCancelled, runEdgePreviewJob } from './features/solid/edgePreviewClient'
import { serializeEdgePreviewGeometry, serializeMeshEdge, type SolidEdgePreviewJob } from './features/solid/edgePreviewProtocol'
import type { EdgeTreat } from './features/solid/boxRounding'
import { plainBoxBounds, inferHollowBox } from './features/solid/boxRounding'
import { useSolidFeatureStore } from './store/useSolidFeatureStore'
import { useSplitStore } from './store/useSplitStore'
import { usePartStore } from './features/geometry/partStore'
import { Vector2, Vector3, type BufferGeometry } from 'three'
import { mergeVertices, toCreasedNormals } from 'three-stdlib'
import { createImportedMesh, createMeshFromGeometry, exportGlbBase64, exportObjText, exportStlBase64, fromBase64, meshFormat, meshToBase64, meshToSaved, MILLIMETRES_PER_UNIT, parseMeshFile, parseMeshFileAsync, savedToMesh, type StlUnit } from './features/mesh/meshIo'
import { export3mfBase64 } from './features/mesh/threeMf'
import { repairForExport, repairStats } from './features/mesh/repair'
import { clampSeatRequests, seatHoleRims, seatSkipped } from './features/solid/seats'
import { groundPlacement, mirrorRowCentres, worldXBounds } from './features/mesh/transforms'
import { exportPlyText } from './features/mesh/ply'
import { bakeGeometry, booleanMeshes, splitMeshGeometry, worldBoundsOf } from './features/mesh/boolean'
import { splitGeometryIntoParts } from './features/mesh/splitParts'
import { recognizeMesh, rebuildRecognized, type MeshRecognition } from './features/mesh/recognize'
import { CommandGlyph, listLoadedIconThemes, registerIconThemeAssets } from './icons/registry'
import { useLibraryStore } from './store/useLibraryStore'
import { useMeshStore, useToolStore, type ImportedMesh, type MeasureMode } from './store/useToolStore'
const AdvancedToolsDialog = lazy(() => import('./components/advanced/AdvancedToolsDialog'))
const ManufacturingDialog = lazy(() => import('./components/manufacturing/ManufacturingDialog'))
import { configurationOps, type PartConfiguration } from './features/geometry/configurations'
import { importStep } from './features/exchange/step'
import { importIges } from './features/exchange/iges'

const millimetersPerUnit: Record<MeasurementUnit, number> = { mm: 1, cm: 10, m: 1000, in: 25.4 }
const sceneMillimetres = 25
const SURFACE_DONE_KEYS: Record<SurfaceOpKind, string> = {
  deleteFace: 'ui.srf_delete_done',
  replaceFace: 'ui.srf_replace_done',
  moveFace: 'ui.srf_move_done',
  flatten: 'ui.srf_flatten_done',
  trim: 'ui.srf_trim_done',
}

/**
 * Millimetres per geometry unit. Sketch solids live in scene units (1/25 mm).
 * Old documents saved before `sketchSource` was written still carry the
 * sketch-operation label, so that identifies them too. Without this fallback a
 * reopened sketch part treated a 3 mm fillet as 3 scene units (75 mm) and cut
 * the disc down to a tube.
 */
const meshUnit = (mesh: { sketchSource?: unknown; labelKey?: string }) =>
  mesh.sketchSource || mesh.labelKey?.startsWith('ui.sk_op_') ? 1 / sceneMillimetres : 1

/** Bake a mesh's transform into a copy of its geometry (world scene units). */
/**
 * Bump whenever the fillet/chamfer/seat geometry changes.
 *
 * A saved part carries the build that produced it. Without this stamp, pressing
 * Apply on an already-applied feature counted as "nothing changed" and kept the
 * old, broken mesh — the user could not get a geometry fix into their part.
 */
const EDGE_BUILD = 15
/**
 * The first build that stored real per-edge sides. Older saves (build ≤ 13)
 * broadcast 'inner' onto every convex edge by accident, so only those need the
 * sanity filter; a build-14 save already means what it says.
 */
const EDGE_SIDES_BUILD = 14

type PatternMode = 'mirror' | 'linear' | 'circular'

/** The three pattern commands only differ in their command, choices and hint. */
const PATTERN_COMMANDS: Record<PatternMode, string> = { linear: 'arrayLinear', circular: 'arrayCircular', mirror: 'mirrorSolid' }
const PATTERN_COUNT_KEYS: Record<PatternMode, 'patternLinearCount' | 'patternCircularCount' | 'patternMirrorCount'> = {
  linear: 'patternLinearCount',
  circular: 'patternCircularCount',
  mirror: 'patternMirrorCount',
}
const PATTERN_CHOICES: Record<PatternMode, number[]> = {
  linear: [4, 6, 8, 12, 16, 24],
  circular: [4, 6, 8, 12, 16, 24],
  // Two is the smallest mirror and the previous one-off "Mirror" did exactly that.
  mirror: [2, 4, 6, 8, 12, 16, 24],
}
const PATTERN_HINTS: Record<PatternMode, { key: string; text: string }> = {
  linear: { key: 'ui.pattern_count_hint_linear', text: 'Kopijas rindā pa X asi; oriģināls paliek pirmajā pozīcijā.' },
  circular: { key: 'ui.pattern_count_hint_circular', text: 'Kopijas sakārtotas pa apli ap oriģinālu.' },
  mirror: { key: 'ui.pattern_count_hint_mirror', text: 'Spoguļkopijas rindā pa kreisi; visas kopijas ir apgrieztas.' },
}

/** Optional e2e profiling: record a step duration when the harness asks for it. */
const perfRecord = (label: string, start: number): void => {
  const scope = (window as unknown as { __symcadPerf?: Record<string, number> }).__symcadPerf
  if (!scope) return
  scope[label] = Date.now() - start
}

/**
 * Editing one hole-rim radius rebuilt the whole fillet/chamfer before the new
 * radius was even used. The edge stage (fillet/chamfer + stored-hole recut)
 * only depends on the picked edges, so keep its result and reuse it while the
 * user types head sizes. Only one entry is needed: previews and apply always
 * work on the same solid.
 */
let edgeStageCache: { key: string; geometry: BufferGeometry; holeBase?: BufferGeometry; path?: EdgeFeaturePath } | null = null
/** The last fully relieved (screw-head recess) result: typing the same size
 * again and the Apply click then reuse it instead of recutting all eight
 * mouths. The stored master is never handed out — callers receive clones. */
type SeatRequest = { x: number; z: number; radius: number; headRadius: number; depth: number; from: 'top' | 'bottom' }
let reliefResultCache: { key: string; geometry: BufferGeometry; seats?: SeatRequest[] } | null = null
/** Detected sketch-hole mouths per geometry stage, so the rim previews are instant. */
const mouthCache = new Map<string, Array<{ id: string; x: number; z: number; radius: number; side: 'top' | 'bottom' }>>()
/** Edge list per geometry, so reopening the command does not rescan the mesh. */
const edgeCache = new Map<string, ReturnType<typeof detectEdges>>()

type Selection =
  | { kind: 'document' } | { kind: 'body' } | { kind: 'origin' }
  | { kind: 'construction' } | { kind: 'plate' } | { kind: 'holes' }
  | { kind: 'mesh'; id: string }

function DimensionInput({ label, value, field, unit, update, onError }: { label: string; value: number; field: PartDimension; unit: MeasurementUnit; update: (field: PartDimension, value: number) => void; onError: (message: string) => void }) {
  const factor = millimetersPerUnit[unit]
  const format = (input: number) => String(Number((input / factor).toFixed(4)))
  const [draft, setDraft] = useState(format(value))
  const [editing, setEditing] = useState(false)
  const timer = useRef<number | null>(null)
  useEffect(() => { if (!editing) setDraft(format(value)) }, [value, factor, editing])
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current) }, [])
  const apply = (next: number) => {
    if (!Number.isFinite(next) || next < 0.1) { setDraft(format(value)); return }
    try { update(field, next * factor) } catch (error) { onError(error instanceof Error ? error.message : 'Invalid dimension') }
  }
  // Typed values rebuild the plate; wait for a short pause before applying.
  const schedule = (next: number) => {
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => apply(next), 140)
  }
  const bump = (delta: number) => {
    const next = Math.max(0.1, (Number(draft.replace(',', '.')) || value / factor) + delta)
    setDraft(format(next * factor))
    if (timer.current) window.clearTimeout(timer.current)
    apply(next)
  }
  return (
    <label className="property-row dimension-input-row">
      <span>{label}</span>
      <span className="dimension-input-wrap">
        <button type="button" className="dim-step" aria-label={`${label} -1`} onClick={() => bump(-1)}>−</button>
        <input
          aria-label={label}
          type="text"
          inputMode="decimal"
          value={draft}
          onFocus={() => setEditing(true)}
          onChange={(event) => {
            const next = event.currentTarget.value
            setDraft(next)
            const parsed = Number(next.replace(',', '.'))
            if (next && Number.isFinite(parsed) && parsed >= 0.1) schedule(parsed)
          }}
          onBlur={(event) => { setEditing(false); apply(Number(event.currentTarget.value.replace(',', '.'))) }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') { apply(Number(event.currentTarget.value.replace(',', '.'))); event.currentTarget.blur() }
            else if (event.key === 'ArrowUp') { event.preventDefault(); bump(event.shiftKey ? 10 : 1) }
            else if (event.key === 'ArrowDown') { event.preventDefault(); bump(event.shiftKey ? -10 : -1) }
          }}
        />
        <button type="button" className="dim-step" aria-label={`${label} +1`} onClick={() => bump(1)}>+</button>
        <small>{unit}</small>
      </span>
    </label>
  )
}

/**
 * A built-in part's name follows the interface language: the mesh keeps the
 * translation key, so switching to German renames "Skrūve" to "Schraube"
 * without touching parts the user has named themselves.
 */
function meshLabel(mesh: ImportedMesh, translate: (key: string, options?: { defaultValue?: string }) => string): string {
  const base = mesh.labelKey ? translate(mesh.labelKey, { defaultValue: mesh.name }) : mesh.name
  return mesh.detail ? `${base} · ${mesh.detail}` : base
}

function NumberRow({ label, value, onChange, step = 0.1, unit, live = false, property }: { label: string; value: number; onChange: (value: number) => void; step?: number; unit?: string; live?: boolean; property?: string }) {
  const [draft, setDraft] = useState(String(Number(value.toFixed(3))))
  const [editing, setEditing] = useState(false)
  const timer = useRef<number | null>(null)
  useEffect(() => { if (!editing) setDraft(String(Number(value.toFixed(3)))) }, [value, editing])
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current) }, [])
  const parse = (raw: string) => Number(raw.replace(',', '.'))
  const apply = (next: number) => { if (Number.isFinite(next)) onChange(next) }
  // Live parameters rebuild geometry; debounce so fast typing never blocks on a rebuild.
  const schedule = (next: number) => {
    if (!Number.isFinite(next) || next === value) return
    if (!live) { apply(next); return }
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => { timer.current = null; apply(next) }, 140)
  }
  const bump = (delta: number) => {
    const current = Number.isFinite(parse(draft)) ? parse(draft) : value
    const next = current + delta
    setDraft(String(Number(next.toFixed(3))))
    if (timer.current) window.clearTimeout(timer.current)
    apply(next)
  }
  return (
    <label className="property-row dimension-input-row" data-property={property}>
      <span>{label}</span>
      <span className="dimension-input-wrap">
        <button type="button" className="dim-step" aria-label={`${label} -`} onClick={() => bump(-step)}>−</button>
        <input
          aria-label={label}
          type="text"
          inputMode="decimal"
          value={draft}
          onFocus={() => setEditing(true)}
          onChange={(event) => {
            const next = event.currentTarget.value
            setDraft(next)
            if (live) schedule(parse(next))
          }}
          onBlur={(event) => {
            setEditing(false)
            // The live timer would apply the same value again and add a second
            // undo step for one edit.
            if (timer.current) { window.clearTimeout(timer.current); timer.current = null }
            apply(parse(event.currentTarget.value))
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') { apply(parse(event.currentTarget.value)); event.currentTarget.blur() }
            else if (event.key === 'ArrowUp') { event.preventDefault(); bump(event.shiftKey ? step * 10 : step) }
            else if (event.key === 'ArrowDown') { event.preventDefault(); bump(event.shiftKey ? -step * 10 : -step) }
          }}
        />
        <button type="button" className="dim-step" aria-label={`${label} +`} onClick={() => bump(step)}>+</button>
        {unit ? <small>{unit}</small> : null}
      </span>
    </label>
  )
}

/**
 * While a sketch is open but no single element is selected, the right panel
 * shows the sketch itself (counts + its dimensions), never the 3D body sizes.
 */
function SketchSummaryPanel({ onNotify }: { onNotify: (message: string) => void }) {
  const { t } = useTranslation()
  const unit = useAppStore((state) => state.measurementUnit)
  const decimals = useAppStore((state) => state.decimals)
  const sketch = useSketchStore()
  return (
    <div className="property-section sketch-summary">
      <div className="property-heading">{t('ui.sk_title')}<ChevronDown size={13} /></div>
      <div className="property-row"><span>{t('ui.sk_entities')}</span><strong>{sketch.entities.length}</strong></div>
      <div className="property-row"><span>{t('ui.sk_dimensions')}</span><strong>{sketch.dimensions.length}</strong></div>
      {sketch.dimensions.length > 0 && (
        <div className="sketch-dims-list">
          {sketch.dimensions.map((dimension) => (
            <div className="sketch-dims-row" key={dimension.id}>
              <span className="sketch-dims-name">{t(`ui.sk_dim_${dimension.kind}`, { defaultValue: dimension.kind })}</span>
              <code>{dimension.kind === 'angle' ? `${Math.round(dimension.value * 10) / 10}°` : formatDimension(dimension, decimals, unit)}</code>
              <button
                type="button"
                title={t('ui.sk_delete')}
                aria-label={t('ui.sk_delete')}
                onClick={() => { sketch.removeDimension(dimension.id); onNotify(t('ui.sk_dim_deleted')) }}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
      <p className="su-note">{t('ui.sk_select_hint', { defaultValue: 'Select one element to edit its sizes.' })}</p>
    </div>
  )
}

/**
 * Dimensions of the sketch element selected in the open sketch, so the size can
 * also be typed in the "Parametri" panel (not only on the sketch overlay).
 */
function SketchElementPanel({ onNotify }: { onNotify: (message: string) => void }) {
  const { t } = useTranslation()
  const unit = useAppStore((state) => state.measurementUnit)
  const sketch = useSketchStore()
  const entity = sketch.selection.length === 1
    ? sketch.entities.find((entry) => entry.id === sketch.selection[0]) ?? null
    : null
  if (!entity) return null
  const factor = millimetersPerUnit[unit]
  const commit = (field: EntityField, value: number) => {
    const state = useSketchStore.getState()
    const next = setEntityField(entity, field, field === 'angle' ? value : value * factor)
    if (!next) { onNotify(t('ui.sk_edit_failed')); return }
    const entities = state.entities.map((entry) => (entry.id === entity.id ? next : entry))
    state.replaceAll(entities, state.dimensions.map((dimension) => measureDimension(dimension, entities)))
  }
  return (
    <div className="property-section sketch-element-props">
      <div className="property-heading">{t('ui.sk_selection')}<ChevronDown size={13} /></div>
      {entity.kind === 'text' && (
        <label className="property-row sketch-text-row">
          <span>{t('ui.sk_text')}</span>
          <input
            className="property-name-input"
            aria-label={t('ui.sk_text')}
            defaultValue={entity.text}
            key={`${entity.id}-${entity.text}`}
            onBlur={(event) => {
              const text = event.currentTarget.value
              sketch.updateEntities([entity.id], (entry) => (
                entry.kind === 'text' ? { ...entry, text } : entry
              ))
            }}
            onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }}
          />
        </label>
      )}
      {/* Also in this panel: the sketch overlay's colour row is hidden while the
          properties panel is open, so a text colour could not be changed here. */}
      {entity.kind === 'text' && (
        <div className="sketch-text-colors sketch-text-colors-props">
          <span>{t('ui.sk_text_color')}</span>
          <div>
            {SKETCH_TEXT_COLORS.map((value) => (
              <button
                key={value || 'theme'}
                type="button"
                className={`sketch-text-color${(entity.color ?? '') === value ? ' on' : ''}`}
                style={value ? { background: value } : undefined}
                title={value || t('ui.sk_text_color_default')}
                aria-label={value || t('ui.sk_text_color_default')}
                onClick={() => sketch.updateEntities([entity.id], (entry) => (
                  entry.kind === 'text' ? { ...entry, color: value || undefined } : entry
                ))}
              >
                {value ? '' : 'A'}
              </button>
            ))}
          </div>
        </div>
      )}
      {entityFields(entity).map((field) => (
        <NumberRow
          key={field}
          label={t(`ui.sk_field_${field}`, { defaultValue: field })}
          unit={field === 'angle' ? '°' : unit}
          step={field === 'angle' ? 1 : 0.5}
          value={entityFieldValue(entity, field) / (field === 'angle' ? 1 : factor)}
          onChange={(value) => commit(field, value)}
        />
      ))}
      <button type="button" className="property-action danger" onClick={() => sketch.removeEntities([entity.id])}>
        <Trash2 size={14} />{t('ui.sk_delete')}
      </button>
    </div>
  )
}

function FpsReadout() {
  const fps = useToolStore((state) => state.fps)
  return <span className="status-fps">{fps > 0 ? `${fps} FPS` : '— FPS'}</span>
}

export default function App() {
  const { t, i18n } = useTranslation()
  /** The built-in part name is stored in English, so show it translated. */
  const partDisplayName = (name: string) => name === defaultPart.name ? t('ui.default_part_name') : name
  const store = useAppStore()
  const [tab, setTab] = useState<RibbonTab>('design')
  const [selection, setSelection] = useState<Selection>({ kind: 'body' })
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [tutorialCenterOpen, setTutorialCenterOpen] = useState(false)
  /** Topic the tutorial opens on when it was started from the global search. */
  const [tutorialTopic, setTutorialTopic] = useState<string | null>(null)
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('general')
  const [menuOpen, setMenuOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  /** Emboss/engrave dialog; the body it writes to is fixed when it opens. */
  const [textOnBodyOpen, setTextOnBodyOpen] = useState(false)
  const [textTargetId, setTextTargetId] = useState<string | null>(null)
  /** Mesh waiting for a cutting plane; the plane lives in the viewport. */
  const splitMeshId = useSplitStore((state) => state.meshId)
  /** STL export asks for the bed plane before the save dialog opens. */
  const [stlPlaneOpen, setStlPlaneOpen] = useState(false)
  const [stlPlane, setStlPlane] = useState<PrintPlane>('xz')
  const [stlUnit, setStlUnit] = useState<StlUnit>('mm')
  /** "Report a problem" form; the project snapshot is taken when it opens. */
  const [reportOpen, setReportOpen] = useState(false)
  /** "SymCad website" dialog with the QR code. */
  const [websiteOpen, setWebsiteOpen] = useState(false)
  /** Voluntary PayPal donation dialog with the QR code. */
  const [donateOpen, setDonateOpen] = useState(false)
  const [reportProject, setReportProject] = useState<string | null>(null)
  const [aiMode, setAiMode] = useState<AiDialogMode | null>(null)
  const [libraryOpen, setLibraryOpen] = useState(false)
  /** Solid part colours section in the properties panel, opened from the ribbon. */
  const [solidColorMode, setSolidColorMode] = useState<SolidColorMode>('single')
  const [assemblyKitsOpen, setAssemblyKitsOpen] = useState(false)
  const [assemblyKitInitial, setAssemblyKitInitial] = useState<string | null>(null)
  const [assemblyDialog, setAssemblyDialog] = useState<AssemblyDialogMode | null>(null)
  const [skeletonOpen, setSkeletonOpen] = useState(false)
  const [surfaceTool, setSurfaceTool] = useState<SurfaceOpKind | null>(null)
  const [sheetTool, setSheetTool] = useState<SheetToolKind | null>(null)
  /** Extended tools: STEP/IGES, drawings, kinematics, FEA, standards, fits, AI, configurations, surfacing, scripting, history, TNP. */
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [advancedTab, setAdvancedTab] = useState<string | null>(null)
  const [manufacturingOpen, setManufacturingOpen] = useState(false)
  const [manufacturingTab, setManufacturingTab] = useState<string | null>(null)
  const [configurations, setConfigurations] = useState<PartConfiguration[]>([])
  const configurationsRef = useRef<PartConfiguration[]>([])
  const saveConfigurations = (list: PartConfiguration[]) => {
    configurationsRef.current = list
    setConfigurations(list)
  }
  const [parameters, setParameters] = useState<UserParameter[]>([])
  const parametersRef = useRef<UserParameter[]>([])
  const saveParameters = (list: UserParameter[]) => {
    parametersRef.current = list
    setParameters(list)
  }
  const [namedViews, setNamedViews] = useState<NamedView[]>([])
  const namedViewsRef = useRef<NamedView[]>([])
  const saveNamedViews = (list: NamedView[]) => {
    namedViewsRef.current = list
    setNamedViews(list)
  }
  const [documentMeta, setDocumentMeta] = useState<DocumentMetadata>({})
  const documentMetaRef = useRef<DocumentMetadata>({})
  const saveDocumentMeta = (metadata: DocumentMetadata) => {
    documentMetaRef.current = metadata
    setDocumentMeta(metadata)
  }
  const [builderKind, setBuilderKind] = useState<GeneratedPartKind | null>(null)
  const [solidFeature, setSolidFeature] = useState<SolidFeatureKind | null>(null)
  /** Part the open dialog belongs to, independent of the async selection. */
  const [solidTargetId, setSolidTargetId] = useState<string | null>(null)
  /** Open count prompt for the linear/circular solid pattern. */
  const [patternPrompt, setPatternPrompt] = useState<PatternMode | null>(null)
  const [patternCount, setPatternCount] = useState('4')
  /** Where the compact count popover opens (under the ribbon button). */
  const [patternAnchor, setPatternAnchor] = useState<{ left: number; top: number } | null>(null)
  const [builderEditId, setBuilderEditId] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const [truckLoad, setTruckLoad] = useState<{ loaded: number; total: number; error: string | null } | null>(null)
  /** Set while a heavy boolean rebuild runs, so the window explains the pause. */
  const [heavyJob, setHeavyJob] = useState<string | null>(null)
  const pendingRegeneration = useRef<{ target: ImportedMesh; params: Record<string, number>; meta?: Record<string, string> } | null>(null)
  const regenerationScheduled = useRef(false)
  /** Modelling failures stay on screen in red until the user clears them. */
  const [issues, setIssues] = useState<Array<{ id: number; text: string; detail?: string }>>([])
  const issueId = useRef(0)
  const reportError = (text: string, detail?: string) => {
    issueId.current += 1
    setIssues((current) => [{ id: issueId.current, text, detail }, ...current].slice(0, 8))
    setToast(text)
  }
  /** Translate a document failure into a message in the reader's language. */
  const documentErrorMessage = (error: unknown) => {
    if (error instanceof SymCadDocumentError) {
      return t(`ui.doc_err_${error.code.replace(/-/g, '_')}`, { defaultValue: error.message })
    }
    return error instanceof Error ? error.message : String(error)
  }
  // The AI job runs in a global store, so finishing while the dialog is closed
  // still reaches the user: this subscription raises a toast with the progress
  // end state (tokens, seconds, failure reason) without opening anything.
  useEffect(() => {
    return subscribeAiJob((kind, previous) => {
      if (previous !== 'running' || kind === 'running') return
      const job = useAiJobStore.getState()
      const seconds = Math.round((job.elapsedMs || 0) / 100) / 10
      if (kind === 'done' && job.result) {
        setToast(t('ai.finishedToast', {
          completion: job.result.usage?.completionTokens ?? 0,
          seconds,
          defaultValue: `MI pabeidza: ${job.result.usage?.completionTokens ?? 0} tokenu, ${seconds} s`,
        }))
      } else if (kind === 'aborted') {
        setToast(t('ai.cancelledToast', { seconds, defaultValue: `MI pieprasījums pārtraukts pēc ${seconds} s.` }))
      } else if (kind === 'error') {
        const raw = job.error.startsWith('ai.') && !job.error.includes(':')
          ? t(job.error)
          : job.error.replace('ai.httpError:', 'HTTP ')
        setToast(t('ai.failedToast', { seconds, error: raw, defaultValue: `MI pieprasījums neizdevās pēc ${seconds} s: ${raw}` }))
      }
    })
  }, [t, setToast])

  // Escape closes the compact pattern popover; the rest of the window stays
  // interactive, so this reads as a quick menu rather than a modal.
  useEffect(() => {
    if (!patternPrompt) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setPatternPrompt(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [patternPrompt])

  // Escape cancels the cutting plane without changing the model.
  useEffect(() => {
    if (!splitMeshId) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      useSplitStore.getState().close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [splitMeshId])
  /** Right-click menu position; null when closed. */
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null)
  const [version, setVersion] = useState('0.1.0')
  const [iconThemes, setIconThemes] = useState(() => listLoadedIconThemes())
  const startedFromAutosave = useRef(false)
  /** The launcher front page shows on every fresh start; Esc or a command returns to the workspace. */
  const [startScreenVisible, setStartScreenVisible] = useState(true)

  const part = usePartStore((state) => state.part)
  const documentName = usePartStore((state) => state.documentName)
  const updateDimension = usePartStore((state) => state.updateDimension)
  const setPart = usePartStore((state) => state.setPart)
  const setDocumentName = usePartStore((state) => state.setDocumentName)
  const canUndo = usePartStore((state) => state.canUndo)
  const canRedo = usePartStore((state) => state.canRedo)
  const undo = usePartStore((state) => state.undo)
  const redo = usePartStore((state) => state.redo)
  const meshCanUndo = useMeshStore((state) => state.past.length > 0)
  const meshCanRedo = useMeshStore((state) => state.future.length > 0)
  const canUndoAny = canUndo || meshCanUndo
  const canRedoAny = canRedo || meshCanRedo

  useEffect(() => {
    const localized = i18n.getFixedT(store.language)
    if (!documentName) {
      setDocumentName(localized('start.new_part'))
      return
    }
    // A default document name follows the interface language; a name typed by
    // the user is never overwritten.
    for (const entry of LANGUAGES) {
      for (const key of ['start.new_part', 'app.default_assembly']) {
        if (i18n.getFixedT(entry.code)(key) === documentName) {
          setDocumentName(localized(key))
          return
        }
      }
    }
  }, [documentName, store.language, setDocumentName, i18n])

  const meshes = useMeshStore((state) => state.meshes)
  const altHidden = useToolStore((state) => state.altHidden)
  const mateMode = useToolStore((state) => state.mateMode)
  const addMesh = useMeshStore((state) => state.addMesh)
  const updateMesh = useMeshStore((state) => state.updateMesh)
  const removeMesh = useMeshStore((state) => state.removeMesh)

  // Right-click opens a full command menu on the 3D viewport, browser and
  // properties panel (the sketch keeps right-drag for panning).
  useEffect(() => {
    const onContext = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      if (!target || typeof target.closest !== 'function') return
      if (target.closest('.sketch-canvas, .context-menu, .settings-modal, .library-modal, .tutorial-center, .part-builder-modal, .solid-feature-layer, .ai-modal, input, textarea, select')) return
      if (!target.closest('.viewport, .browser-panel, .properties-panel, .workspace-tabs, .status-bar')) return
      event.preventDefault()
      const row = target.closest('[data-mesh-id]') as HTMLElement | null
      if (row?.dataset.meshId) setSelection({ kind: 'mesh', id: row.dataset.meshId })
      setContextMenu({ x: event.clientX, y: event.clientY })
    }
    const close = (event?: Event) => {
      // Only a click outside the menu closes it. A pointerdown that bubbles from
      // inside used to dismiss the menu during the click that should run a
      // command, so "Skice" sometimes did nothing.
      const target = event?.target as HTMLElement | null
      if (target && typeof target.closest === 'function' && target.closest('.context-menu')) return
      setContextMenu(null)
    }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setContextMenu(null) }
    window.addEventListener('contextmenu', onContext)
    window.addEventListener('pointerdown', close as EventListener)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('contextmenu', onContext)
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', close)
    }
  }, [])

  const tool = useToolStore((state) => state.tool)
  const setTool = useToolStore((state) => state.setTool)
  const measureMode = useToolStore((state) => state.measureMode)
  const setMeasureMode = useToolStore((state) => state.setMeasureMode)
  const requestView = useToolStore((state) => state.requestView)
  const partVisible = useToolStore((state) => state.partVisible)
  const setPartVisible = useToolStore((state) => state.setPartVisible)
  const viewportMode = useToolStore((state) => state.viewportMode)
  const setViewportMode = useToolStore((state) => state.setViewportMode)
  const coords = useToolStore((state) => state.coords)
  const measureDistance = useToolStore((state) => state.measureDistance)
  const measureAngle = useToolStore((state) => state.measureAngle)
  const measureRadius = useToolStore((state) => state.measureRadius)
  const clearMeasure = useToolStore((state) => state.clearMeasure)
  const sceneObjects = useToolStore((state) => state.sceneObjects)
  const viewportCanvas = useToolStore((state) => state.viewportCanvas)
  const sketchActive = useSketchStore((state) => state.active)
  const sketchEntitySelected = useSketchStore((state) => state.active && state.selection.length === 1)
  const savedSketches = useSketchStore((state) => state.saved)

  useEffect(() => { void useLibraryStore.getState().hydrate() }, [])

  useEffect(() => { applyTheme(store.theme, store.customTheme) }, [store.theme, store.customTheme])
  useEffect(() => { applyIconAccent(store.iconColor) }, [store.iconColor])
  useEffect(() => { void changeLanguage(store.language) }, [store.language])
  // The default theme name is a UI label, not user data. Keep it in the active
  // language until the user types a name of their own.
  useEffect(() => {
    const state = useAppStore.getState()
    const current = state.customTheme.name.trim()
    if (current && !defaultThemeNames.has(current)) return
    const localized = t('ui.appearance_theme_default_name')
    if (!localized || localized === state.customTheme.name) return
    state.setCustomTheme({ ...state.customTheme, name: localized })
  }, [store.language, t])
  useEffect(() => { void window.symcad.getAppVersion().then(setVersion).catch(() => undefined) }, [])
  useEffect(() => {
    const root = document.documentElement
    root.dataset.density = store.uiDensity
    root.dataset.motion = store.animations ? 'full' : 'reduced'
    root.dataset.theme = store.theme === 'light' ? 'light' : 'dark'
    root.style.setProperty('--font-scale', String(store.fontScale))
  }, [store.uiDensity, store.animations, store.theme, store.fontScale])
  useEffect(() => { if (store.startMaximized) void window.symcad.setWindowMaximized(true) }, [store.startMaximized])
  useEffect(() => { void window.symcad.setLogLevel(store.logLevel) }, [store.logLevel])
  useEffect(() => { void window.symcad.setDevTools(store.devTools) }, [store.devTools])
  useEffect(() => { void window.symcad.setUiZoom(store.uiScale) }, [store.uiScale])
  // Keep the main process in step with the Settings switch. The default is on,
  // so a fresh install checks the public release without any setup.
  useEffect(() => { void window.symcad.setAutoUpdate(store.autoUpdate) }, [store.autoUpdate])
  useEffect(() => { void window.symcad.setUpdateFeed(store.updateFeed) }, [store.updateFeed])
  useEffect(() => { void window.symcad.setUpdateChannel(store.updateChannel) }, [store.updateChannel])
  // Anonymous usage statistics (Settings → Privacy). The choice saved by the
  // main process wins on startup, so clearing the browser storage or importing
  // another profile never silently switches the reports back on.
  const [telemetryReady, setTelemetryReady] = useState(false)
  useEffect(() => {
    let alive = true
    void window.symcad.getTelemetryEnabled().then((enabled) => {
      if (!alive) return
      if (enabled !== useAppStore.getState().telemetryEnabled) useAppStore.getState().set('telemetryEnabled', enabled)
      setTelemetryReady(true)
    }).catch(() => { if (alive) setTelemetryReady(true) })
    return () => { alive = false }
  }, [])
  useEffect(() => {
    if (telemetryReady) void window.symcad.setTelemetryEnabled(store.telemetryEnabled)
  }, [telemetryReady, store.telemetryEnabled])
  /** Re-read the icon packs from disk, so an imported pack applies at once. */
  const reloadIconThemes = async () => {
    try {
      const themes = await window.symcad.listIconThemes()
      registerIconThemeAssets(themes)
      setIconThemes(listLoadedIconThemes())
    } catch {
      // The bundled pack keeps working when a user pack cannot be read.
    }
  }
  useEffect(() => { void reloadIconThemes() }, [])
  useEffect(() => {
    if (!toast) return
    // Permission/export explanations run to a few sentences; 3 s was gone
    // before they could be read.
    const timer = window.setTimeout(() => setToast(''), toast.length > 90 ? 12_000 : 3000)
    return () => window.clearTimeout(timer)
  }, [toast])
  // First successful run: put a SymCad shortcut (with the logo) on the desktop
  // once, so the app can be started again with one click.
  useEffect(() => {
    if (isWebBuild() || localStorage.getItem('symcad-shortcut-offered')) return
    localStorage.setItem('symcad-shortcut-offered', '1')
    void (async () => {
      try {
        const result = await window.symcad.createDesktopShortcut()
        if (result.success) setToast(t('ui.launcher_created'))
      } catch {
        // Shortcut creation is optional; the app still runs.
      }
    })()
  }, [t])

  const selectedMesh = selection.kind === 'mesh' ? meshes.find((mesh) => mesh.id === selection.id) ?? null : null
  // Real world size of the selected body, so a cut half shows 40 x 20 x 60 mm
  // straight in the Properties panel instead of only in the measure tool.
  const selectedMeshSize = useMemo(() => {
    if (!selectedMesh) return null
    const box = worldBoundsOf(selectedMesh)
    if (!box || box.isEmpty()) return null
    const size = box.getSize(new Vector3())
    const factor = millimetersPerUnit[store.measurementUnit] || 1
    return {
      x: (size.x * sceneMillimetres) / factor,
      y: (size.y * sceneMillimetres) / factor,
      z: (size.z * sceneMillimetres) / factor,
    }
    // Geometry and transform arrays keep identity until a real edit happens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMesh?.geometry, selectedMesh?.position, selectedMesh?.rotation, selectedMesh?.scale, store.measurementUnit])
  /** Real volume, surface area and mass estimate for the selected body. */
  const selectedMeshMetrics = useMemo(() => {
    if (!selectedMesh) return null
    const metrics = meshPhysicalMetrics(selectedMesh.geometry, selectedMesh.scale)
    const preset = MATERIALS.find((entry) => entry.id === selectedMesh.material)
    const custom = store.customMaterials.find((entry) => entry.id === selectedMesh.customMaterialId)
    const density = preset?.density ?? custom?.density
    return { ...metrics, density, massG: massGrams(metrics.volumeCm3, density) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMesh?.id, selectedMesh?.geometry, selectedMesh?.scale, selectedMesh?.material, selectedMesh?.customMaterialId, store.customMaterials])
  /**
   * Part the open solid-command dialog works on. The command sets this when it
   * opens, so the dialog shows the saved feature even though `setSelection` has
   * not landed yet (reading the selection there lost the screw-head seat).
   */
  const solidTarget = (solidTargetId ? meshes.find((mesh) => mesh.id === solidTargetId) : null) ?? selectedMesh
  /** Body a solid command works on: the selected one, or the only body. */
  const commandBody = selectedMesh ?? (meshes.length === 1 ? meshes[0] : null)
  const textTarget = (textTargetId ? meshes.find((mesh) => mesh.id === textTargetId) : null) ?? selectedMesh
  const notify = (message?: string) => setToast(message || t('app.upcoming', { defaultValue: 'Coming soon' }))

  const openSettings = (section: SettingsSection = 'general') => { setSettingsSection(section); setSettingsOpen(true) }

  /** Snapshot the project so the report carries the design as it is right now. */
  const openProblemReport = () => {
    try {
      setReportProject(serializeSymCadDocument({
        name: documentName,
        part,
        partVisible,
        sketches: useSketchStore.getState().saved,
        meshes: useMeshStore.getState().meshes.map(meshToSaved),
          configurations: configurationsRef.current,
        parameters: parametersRef.current,
        namedViews: namedViewsRef.current,
        metadata: documentMetaRef.current,
        appVersion: version ?? undefined,
        units: { measurementUnit: store.measurementUnit, decimals: store.decimals, angleDecimals: store.angleDecimals },
      }))
    } catch {
      setReportProject(null)
    }
    setReportOpen(true)
    setMenuOpen(false)
  }

  const adoptDocument = (contents: string, filePath?: string) => {
    const parsed = parseSymCadDocument(contents)
    setPart(parsed.part)
    const fallback = filePath?.split(/[\\/]/).pop()?.replace(/\.[^.]+$/, '') || 'Untitled Design'
    const name = parsed.name || fallback
    setDocumentName(name)
    if (parsed.units?.measurementUnit) store.set('measurementUnit', parsed.units.measurementUnit as MeasurementUnit)
    if (typeof parsed.units?.decimals === 'number') store.set('decimals', parsed.units.decimals)
    if (typeof parsed.units?.angleDecimals === 'number') store.set('angleDecimals', parsed.units.angleDecimals)
    useSketchStore.getState().setSavedSketches(parsed.sketches ?? [])
    saveConfigurations(parsed.configurations ?? [])
    saveParameters(parsed.parameters ?? [])
    saveNamedViews(parsed.namedViews ?? [])
    saveDocumentMeta(parsed.metadata ?? {})
    // Solids come back with their transforms, generator and edge feature, so a
    // fillet can be reopened and changed after loading the file.
    const restored = (parsed.meshes ?? []).map(savedToMesh).filter((mesh): mesh is ImportedMesh => mesh !== null)
    // Very old files did not persist `sketchSource`, so their extruded solids
    // reverted to millimetre units and a 3 mm fillet became 75 mm. When the
    // document has exactly one sketch, link the sketch-labelled solids back to
    // it, which restores both the units and the "Edit sketch" command.
    const savedSketches = parsed.sketches ?? []
    if (savedSketches.length === 1) {
      for (const mesh of restored) {
        if (!mesh.sketchSource && mesh.labelKey?.startsWith('ui.sk_op_')) {
          mesh.sketchSource = { id: savedSketches[0].id, operation: mesh.labelKey.slice('ui.sk_op_'.length) }
        }
      }
    }
    // A document saved by an older build keeps the geometry rendered by that
    // build: stale 'inner' broadcasts on convex edges, toothed outlines and
    // stacked seat layers stay visible every time the file is opened. Rebuild
    // such solids from the clean base with the stored settings, so an old save
    // shows the current build the moment it opens — with no Apply needed.
    healRestoredMeshes(restored)
    useMeshStore.getState().setMeshes(restored)
    useMeshStore.getState().clearHistory()
    setPartVisible(parsed.partVisible !== false && restored.length === 0)
    useSolidFeatureStore.getState().close()
    setSolidFeature(null)
    setSelection(restored.length ? { kind: 'mesh', id: restored[0].id } : { kind: 'body' })
    if (filePath) store.addRecentFile({ path: filePath, name })
    return name
  }

  // A held/repeated Ctrl+O used to start one native dialog per keydown, leaving
  // several dialogs stacked. Only one open operation may run at a time.
  const openingDocument = useRef(false)
  const explodeAnimRef = useRef<number | null>(null)
  const openDocument = async () => {
    if (openingDocument.current) return false
    openingDocument.current = true
    try {
      const result = await window.symcad.openDocument()
      if (result.canceled || !result.contents) return false
      const name = adoptDocument(result.contents, result.filePath)
      setTab('design')
      setToast(`${t('app.open')}: ${name}`)
      setMenuOpen(false)
      return true
    } catch (error) {
      reportError(documentErrorMessage(error), t('app.open'))
      return false
    } finally {
      openingDocument.current = false
    }
  }

  const openRecent = async (filePath: string) => {
    try {
      const result = await window.symcad.openDocumentPath(filePath)
      if (result.canceled || !result.contents) {
        store.removeRecentFile(filePath)
        setToast(t('ui.recent_missing'))
        return false
      }
      adoptDocument(result.contents, result.filePath)
      setTab('design')
      setToast(`${t('app.open')}: ${result.filePath?.split(/[\\/]/).pop()}`)
      return true
    } catch (error) {
      reportError(documentErrorMessage(error), filePath.split(/[\\/]/).pop() ?? t('app.open'))
      return false
    }
  }

  // Headless checks need to open a known document without driving the native
  // file dialog, and to read back what the solids actually carry. These are
  // inert for normal use.
  const openRecentRef = useRef(openRecent)
  openRecentRef.current = openRecent
  useEffect(() => {
    const target = window as unknown as {
      symcadDebugOpen?: (path: string) => Promise<boolean>
      symcadDebugSave?: (path: string) => Promise<boolean>
      symcadDebugState?: () => unknown
    }
    target.symcadDebugOpen = (path: string) => openRecentRef.current(path)
    target.symcadDebugSave = async (path: string) => {
      const state = usePartStore.getState()
      const contents = serializeSymCadDocument({
        name: state.documentName,
        part: state.part,
        partVisible: useToolStore.getState().partVisible,
        sketches: useSketchStore.getState().saved,
        meshes: useMeshStore.getState().meshes.map(meshToSaved),
          configurations: configurationsRef.current,
        parameters: parametersRef.current,
        namedViews: namedViewsRef.current,
        metadata: documentMetaRef.current,
        appVersion: await window.symcad.getAppVersion().catch(() => undefined),
        units: { measurementUnit: useAppStore.getState().measurementUnit, decimals: useAppStore.getState().decimals, angleDecimals: useAppStore.getState().angleDecimals },
      })
      const result = await window.symcad.writeDocumentPath(path, contents)
      return result.ok
    }
    target.symcadDebugState = () => {
      const meshes = useMeshStore.getState().meshes.map((mesh) => {
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
        const bounds = mesh.geometry.boundingBox
        return {
          id: mesh.id,
          name: mesh.name,
          color: mesh.color ?? null,
          material: mesh.material ?? null,
          visible: mesh.visible,
          assemblyInfo: mesh.assemblyInfo ?? null,
          sketchSource: mesh.sketchSource?.id ?? null,
          position: mesh.position,
          rotation: mesh.rotation,
          scale: mesh.scale,
          size: bounds ? [bounds.max.x - bounds.min.x, bounds.max.y - bounds.min.y, bounds.max.z - bounds.min.z] : null,
          min: bounds ? [bounds.min.x, bounds.min.y, bounds.min.z] : null,
          vertices: mesh.geometry.getAttribute('position')?.count ?? 0,
          triangles: mesh.geometry.index ? mesh.geometry.index.count / 3 : (mesh.geometry.getAttribute('position')?.count ?? 0) / 3,
          openEdges: (() => { try { return repairStats(mesh.geometry, 1e-3).boundary } catch { return -1 } })(),
          features: mesh.features?.map((op) => ({ kind: op.kind, params: { ...op.params }, model: op.model ?? null, enabled: op.enabled !== false })) ?? null,
          recognition: mesh.recognition ? mesh.recognition.features.length : null,
        generator: mesh.generator ? { kind: mesh.generator.kind, params: mesh.generator.params, meta: mesh.generator.meta } : null,
        holeFeature: mesh.holeFeature
          ? {
            base: mesh.holeFeature.base.getAttribute('position')?.count ?? 0,
            holes: mesh.holeFeature.holes.map((hole) => ({
              id: hole.id, x: hole.x, z: hole.z, diameter: hole.diameter,
              threaded: Boolean(hole.threaded), pitch: hole.pitch, side: hole.side, from: hole.from,
              holeShape: hole.holeShape ?? 'round', holeType: hole.holeType ?? 'simple',
              holeWidth: hole.holeWidth, holeHeight: hole.holeHeight, holeRotation: hole.holeRotation,
              tilt: hole.tilt, tiltDir: hole.tiltDir,
              headDiameter: hole.headDiameter, headDepth: hole.headDepth,
            })),
          }
          : null,
        edgeFeature: mesh.edgeFeature
          ? {
            kind: mesh.edgeFeature.kind,
            build: mesh.edgeFeature.build,
            edges: mesh.edgeFeature.edges.length,
            holeRim: Boolean(mesh.edgeFeature.holeRim),
            holeRimType: mesh.edgeFeature.holeRimType,
            holeRimSide: mesh.edgeFeature.holeRimSide,
            holeRimRadius: mesh.edgeFeature.holeRimRadius,
            holeRimDepth: mesh.edgeFeature.holeRimDepth,
            rims: Object.keys(mesh.edgeFeature.rims ?? {}).length,
            rimOff: mesh.edgeFeature.rimOff ?? {},
            sides: mesh.edgeFeature.sides ?? {},
          }
          : null,
        solidFeature: mesh.solidFeature?.kind ?? null,
        threadFeature: mesh.threadFeature
          ? {
            threaded: mesh.threadFeature.surfaces.filter((surface) => surface.threaded).length,
            surfaces: mesh.threadFeature.surfaces.length,
            pitch: mesh.threadFeature.pitch ?? null,
            standard: mesh.threadFeature.standard ?? null,
          }
          : null,
        }
      })
      // The open solid dialog lives in its own store; the seat switches are the
      // usual suspect when a circle "does nothing". Kept on the same array so
      // existing probes (`state[0]`) keep working.
      const dialog = useSolidFeatureStore.getState()
      const sketches = useSketchStore.getState()
      return Object.assign(meshes, {
        dialog: {
          open: Boolean(dialog.kind),
          kind: dialog.kind,
          mouths: dialog.mouths.map((mouth) => mouth.id),
          rimOff: dialog.rimOff,
          selected: dialog.selected,
          edges: dialog.edges.length,
          preview: Boolean(dialog.preview),
        },
        sketches: sketches.saved.map((entry) => ({
          id: entry.id,
          name: entry.name,
          plane: entry.plane,
          own: meshes.some((mesh) => mesh.sketchSource === entry.id),
          hasPicture: Boolean(entry.picture),
          pictureWidth: entry.picture?.mmWidth ?? null,
          entities: entry.entities.map((entity) => ({
            kind: entity.kind,
            construction: Boolean(entity.construction),
            ...(entity.kind === 'circle' ? { x: entity.center.x, y: entity.center.y, r: entity.radius } : {}),
            ...(entity.kind === 'point' ? { x: entity.at.x, y: entity.at.y } : {}),
          })),
          dimensions: entry.dimensions.map((dimension) => ({
            id: dimension.id, kind: dimension.kind, value: dimension.value, orientLock: dimension.orientLock ?? null,
          })),
        })),
        activeSketch: sketches.active ? {
          tool: sketches.tool,
          entities: sketches.entities.length,
          entityIds: sketches.entities.map((entity) => entity.id),
          traceLines: sketches.entities.filter((entity) => entity.id.startsWith('trace-')).length,
          hasPicture: Boolean(sketches.picture),
          pictureWidth: sketches.picture?.mmWidth ?? null,
          dimensions: sketches.dimensions.map((dimension) => ({
            id: dimension.id, kind: dimension.kind, value: dimension.value, orientLock: dimension.orientLock ?? null,
          })),
        } : null,
      })
    }
    return () => { delete target.symcadDebugOpen; delete target.symcadDebugSave; delete target.symcadDebugState }
  }, [])

  const createShortcut = async (target: 'desktop' | 'startmenu') => {
    if (isWebBuild()) { setToast(t('ui.web_desktop_only')); return }
    try {
      const result = target === 'desktop' ? await window.symcad.createDesktopShortcut() : await window.symcad.createStartMenuShortcut()
      setToast(result.success ? `${t('ui.launcher_created')} — ${result.message}` : `${t('ui.launcher_failed')} — ${result.message}`)
    } catch {
      setToast(t('ui.launcher_failed'))
    }
  }

  const saveDocument = async () => {
    try {
      const result = await window.symcad.saveDocument({
        contents: serializeSymCadDocument({
          name: documentName,
          part,
          partVisible,
          sketches: useSketchStore.getState().saved,
          meshes: useMeshStore.getState().meshes.map(meshToSaved),
          configurations: configurationsRef.current,
          parameters: parametersRef.current,
          namedViews: namedViewsRef.current,
          metadata: documentMetaRef.current,
          appVersion: version ?? undefined,
          units: { measurementUnit: store.measurementUnit, decimals: store.decimals, angleDecimals: store.angleDecimals },
        }),
        suggestedName: `${documentName || t('start.new_part', { defaultValue: 'Jauna detaļa' })}.symcad`,
        backupCount: store.backupEnabled ? store.backupCount : 0,
      })
      if (result.canceled) return false
      if (result.filePath) store.addRecentFile({ path: result.filePath, name: documentName })
      // A blocked folder still saves the project: show where it went.
      setToast(result.message ?? `${t('app.save')}: ${result.filePath?.split(/[\\/]/).pop()}`)
      return true
    } catch (error) {
      reportError(t('app.error'), String((error as Error)?.message ?? error).slice(0, 200))
      return false
    }
  }

  const newDocument = () => {
    // A new part is an empty scene: no demo plate, no sketches from the old
    // document and no fake hole tree.
    setPart({ ...defaultPart }, { history: false })
    useMeshStore.getState().setMeshes([])
    useMeshStore.getState().clearHistory()
    useSketchStore.getState().setSavedSketches([])
    saveConfigurations([])
    saveParameters([])
    saveNamedViews([])
    saveDocumentMeta({})
    if (useSketchStore.getState().active) useSketchStore.getState().close()
    setDocumentName(t('start.new_part', { defaultValue: 'Jauna detaļa' }))
    setPartVisible(false)
    setSelection({ kind: 'document' })
    setTab('design')
    useAppStore.getState().set('propertiesVisible', true)
    setToast(t('app.newDesign'))
    setMenuOpen(false)
  }

  /**
   * A new assembly starts as an empty scene: the demo body stays but every
   * imported/generated mesh is cleared, so the first model placed there is
   * already a component of the assembly.
   */
  const newAssembly = () => {
    setPart({ ...defaultPart }, { history: false })
    setDocumentName(t('app.default_assembly', { defaultValue: 'Jauna montāža' }))
    useMeshStore.getState().setMeshes([])
    useMeshStore.getState().clearHistory()
    useSketchStore.getState().setSavedSketches([])
    saveConfigurations([])
    saveParameters([])
    saveNamedViews([])
    saveDocumentMeta({})
    if (useSketchStore.getState().active) useSketchStore.getState().close()
    setPartVisible(false)
    setSelection({ kind: 'document' })
    setTab('insert')
    useAppStore.getState().set('propertiesVisible', true)
    setToast(t('app.newAssembly', { defaultValue: 'Izveidota jauna montāža' }))
    setMenuOpen(false)
    // Offer the ready-made assembly kits right away; the library stays one
    // click away for single parts.
    setLibraryOpen(false)
    setAssemblyKitInitial(null)
    setAssemblyKitsOpen(true)
  }

  /** Rebuild the stage from the most recent autosave (start screen "Atjaunot"). */
  const restoreAutosave = async () => {
    try {
      const result = await window.symcad.readAutosave()
      if (!result.contents) {
        setToast(t('ui.autosave_none', { defaultValue: 'Nav automātiski saglabāta darba' }))
        return false
      }
      const name = adoptDocument(result.contents)
      setTab('design')
      setStartScreenVisible(false)
      setToast(`${t('start.nav_restore', { defaultValue: 'Atjaunot' })}: ${name}`)
      return true
    } catch (error) {
      reportError(documentErrorMessage(error), t('app.open'))
      return false
    }
  }

  const dismissStartScreen = () => setStartScreenVisible(false)

  /** Give an imported STL body its own editable tree: size X/Y/Z, position, and room for more steps. */
  const attachImportedTree = <T extends ImportedMesh>(mesh: T): T => {
    const key = `stl-${mesh.id}`
    registerImportedModel(key, mesh.geometry)
    return { ...mesh, features: [importedGeometryFeature(key)] }
  }

  const importMesh = async () => {
    try {
      const result = await window.symcad.openMeshFile()
      if (result.canceled || !result.dataBase64) return false
      const name = result.fileName || result.filePath?.split(/[\\/]/).pop() || 'mesh.stl'
      if (!meshFormat(name)) throw fileError('file_err_unsupported_type', { name })
      const geometry = await parseMeshFileAsync(name, fromBase64(result.dataBase64))
      const triangles = Math.round((geometry.getAttribute('position')?.count ?? 0) / 3)
      // An STL can hold a whole set of bodies. Put each loose shell in the tree
      // as its own editable mesh, instead of one frozen lump that cannot be
      // moved or changed part by part.
      const parts = splitGeometryIntoParts(geometry)
      // A single body can carry a plate, holes and round pockets. Recognize them
      // once here, then let the properties panel drive a parametric rebuild.
      let recognition: MeshRecognition | null = null
      if (parts.length === 1) {
        try { recognition = recognizeMesh(geometry) } catch (error) { console.warn('SymCad recognition failed', error) }
      }
      const base = createImportedMesh(name, geometry, { centerOnBed: true })
      const imported = parts.length > 1
        ? parts.map((part, index) => attachImportedTree({
          ...createMeshFromGeometry(`${base.name} ${index + 1}`, part),
          position: [...base.position] as [number, number, number],
          scale: [...base.scale] as [number, number, number],
        }))
        : [attachImportedTree(recognition ? { ...base, geometry: recognition.base, recognition } : base)]
      useMeshStore.getState().setMeshes([...useMeshStore.getState().meshes, ...imported])
      setPartVisible(false)
      setSelection({ kind: 'mesh', id: imported[0].id })
      // The imported body is editable in the Insert tab, with its size fields
      // in the Properties panel — land there instead of a bare viewport.
      setTab('insert')
      useAppStore.getState().set('propertiesVisible', true)
      window.setTimeout(() => requestView('fit'), 150)
      const recognized = recognition ? ` · ${t('ui.recognition_done', { count: recognition.features.length, defaultValue: `${recognition.features.length} features recognized` })}` : ''
      setToast(imported.length > 1
        ? `${t('ui.import_parts_done', { name: base.name, count: imported.length, defaultValue: `Imported: ${base.name} · ${imported.length} parts` })} · ${t('ui.ft_imported_parts_tree_ready', { defaultValue: 'each part has its own feature tree' })}`
        : `${t('ui.toast_import_ok')}: ${base.name} · ${triangles} tris${recognized} · ${t('ui.ft_imported_tree_ready', { defaultValue: 'feature tree ready' })}`)
      return true
    } catch (error) {
      console.error('SymCad mesh import failed', error)
      reportError(`${t('ui.toast_import_failed')}: ${fileErrorMessage(error, t)}`)
      return false
    }
  }

  const clearAll = () => {
    if (!window.confirm(t('ui.library_clear_confirm'))) return
    // Delete the whole document content: every sketch tree, solid tree,
    // generated/imported body and the open sketch, with no undo history left.
    setPart({ ...defaultPart }, { history: false })
    useMeshStore.getState().setMeshes([])
    useMeshStore.getState().clearHistory()
    useSketchStore.getState().clearAll()
    useToolStore.getState().clearMeasure()
    useToolStore.getState().clearAltHidden()
    setPartVisible(false)
    setSelection({ kind: 'document' })
    setToast(t('ui.library_cleared'))
  }

  const addSelectedToLibrary = (categoryId: string) => {
    const objects = useToolStore.getState().sceneObjects
    const fallback = partVisible && !objects.length ? [buildMountingPlate(part)] : []
    const exportable = objects.length ? objects : fallback
    if (!exportable.length) { setToast(t('ui.library_no_selection')); return }
    useLibraryStore.getState().addItem(documentName || 'Part', categoryId, exportStlBase64(exportable))
    setToast(t('ui.library_saved'))
  }

  /**
   * Saves the part that is on screen straight into the parts library.
   * The library dialog only offered this once a category was open, which made
   * the action hard to find; this runs from the properties panel on its own.
   */
  const addCurrentPartToLibrary = async () => {
    const library = useLibraryStore.getState()
    if (!library.loaded) await library.hydrate()
    const categoryId = useLibraryStore.getState().categories[0]?.id
    if (!categoryId) { setToast(t('ui.library_no_category')); return }
    // A built part (screw, nut, gear, plate) is its own mesh: store exactly
    // that, under its own name, instead of every body in the scene.
    const target = selection.kind === 'mesh'
      ? useMeshStore.getState().meshes.find((mesh) => mesh.id === selection.id)
      : undefined
    if (target) {
      // A generated part keeps its recipe alongside the mesh, so inserting it
      // from the library gives back an editable part rather than a frozen STL.
      useLibraryStore.getState().addItem(target.name, categoryId, meshToBase64(target), target.generator
        ? { kind: target.generator.kind, params: { ...target.generator.params }, meta: { ...(target.generator.meta ?? {}) } }
        : undefined)
      setToast(`${t('ui.library_saved')}: ${target.name}`)
      return
    }
    addSelectedToLibrary(categoryId)
  }

  const addFileToLibrary = async (categoryId: string) => {
    try {
      const result = await window.symcad.openMeshFile()
      if (result.canceled || !result.dataBase64) return
      const name = result.fileName || 'Part'
      if (!meshFormat(name)) throw fileError('file_err_unsupported_type', { name })
      const parsed = createImportedMesh(name, await parseMeshFileAsync(name, fromBase64(result.dataBase64)), { centerOnBed: true })
      useLibraryStore.getState().addItem(parsed.name, categoryId, meshToBase64(parsed))
      setToast(t('ui.library_saved'))
    } catch (error) {
      console.error('SymCad library import failed', error)
      reportError(`${t('ui.toast_import_failed')}: ${fileErrorMessage(error, t)}`)
    }
  }

  const insertLibraryItem = (item: LibraryItem) => {
    try {
      // Library parts follow the interface language, so a bolt inserted while the
      // Latvian UI is on is labelled "Skrūve", and in English becomes "Screw".
      const displayName = item.labelKey
        ? [t(item.labelKey, { defaultValue: item.name }), item.detail].filter(Boolean).join(' · ')
        : item.name
      // Parametric items are rebuilt from their recipe, which also keeps every
      // dimension editable after insertion; plain items still come from STL.
      const spec = item.spec
      if (spec) {
        const tree = featureTreeForGenerator(spec.kind, spec.params, spec.meta ?? {})
        if (tree) {
          const built = { ...createImportedMesh(displayName, rebuildFromFeatures(tree)), features: tree, ...(item.labelKey ? { labelKey: item.labelKey } : {}), ...(item.detail ? { detail: item.detail } : {}) }
          addMesh(built)
          setPartVisible(false)
          setSelection({ kind: 'mesh', id: built.id })
          setLibraryOpen(false)
          window.setTimeout(() => requestView('fit'), 150)
          setToast(`${t('ui.library_insert')}: ${displayName}`)
          return
        }
        const kind = spec.kind as GeneratedPartKind
        const geometry = buildGeneratedPart(kind, spec.params, spec.meta ?? {})
        if ((geometry.getAttribute('position')?.count ?? 0) === 0) throw fileError('file_err_empty_geometry')
        const built = {
          ...createImportedMesh(displayName, geometry),
          generator: { kind, params: { ...spec.params }, meta: { ...(spec.meta ?? {}) } },
          ...(item.labelKey ? { labelKey: item.labelKey } : {}),
          ...(item.detail ? { detail: item.detail } : {}),
        }
        addMesh(built)
        setPartVisible(false)
        setSelection({ kind: 'mesh', id: built.id })
        setLibraryOpen(false)
        window.setTimeout(() => requestView('fit'), 150)
        setToast(`${t('ui.library_insert')}: ${displayName}`)
        return
      }
      const geometry = parseMeshFile('library.stl', fromBase64(item.dataBase64))
      const mesh = attachImportedTree(createImportedMesh(displayName, geometry, { centerOnBed: true }))
      addMesh(mesh)
      setPartVisible(false)
      setSelection({ kind: 'mesh', id: mesh.id })
      setLibraryOpen(false)
      window.setTimeout(() => requestView('fit'), 150)
      setToast(`${t('ui.library_insert')}: ${displayName}`)
    } catch (error) {
      console.error('SymCad library insert failed', error)
      reportError(t('ui.toast_import_failed'))
    }
  }

  /** Ribbon commands open the builder so every size can be typed before the geometry is built. */
  const openPartBuilder = (kind: GeneratedPartKind, editId?: string) => {
    setBuilderEditId(editId ?? null)
    setBuilderKind(kind)
  }

  const closePartBuilder = () => {
    setBuilderKind(null)
    setBuilderEditId(null)
  }

  const createGeneratedPart = (spec: GeneratedSpec) => {
    try {
      // The same key the part builder shows in its navigation. Most names live
      // under app.*, but primitives, gear presets and the sheet-metal bracket
      // live under ui.* — looking in both keeps the tree from showing "box"
      // or "bevelGear". Drawing parts use their own ui.drawing_* keys.
      const drawing = (DRAWING_PARTS as readonly string[]).includes(spec.kind)
      const labelKey = drawing ? `drawing_${spec.kind}` : generatedLabelKey(spec.kind)
      const uiLabel = t(`ui.${labelKey}`, { defaultValue: '' })
      const label = uiLabel || t(`app.${labelKey}`, { defaultValue: spec.kind })
      const labelNamespace = uiLabel ? 'ui' : 'app'
      const geometry = buildGeneratedPart(spec.kind, spec.params, spec.meta)
      const generator = { kind: spec.kind, params: { ...spec.params }, meta: { ...(spec.meta ?? {}) } }
      // Base height lifts any part above the bed, in scene units (25 mm = 1).
      // A printed-box lid's local origin is the clip-tab tip, 4.4 mm below the
      // plate; when stacked on a body its seating face must land on the base
      // height, not the tab tips, otherwise the lid floats above the body.
      const placementBase = (kind: string, params: GeneratedSpec['params'], meta: GeneratedSpec['meta']) => {
        if (kind === 'sketch') return 0
        const mm = Number(params.base ?? 0)
        if (kind === 'printedBox' && meta?.part === 'lid' && mm > 0.01) {
          const spec = printedBoxSpec(params)
          return Math.max(0, mm - (spec.clipDrop + spec.lipHeight)) / 25
        }
        return mm / 25
      }
      const base = (value: GeneratedSpec) => placementBase(value.kind, value.params, value.meta)
      const editing = builderEditId ? useMeshStore.getState().meshes.find((mesh) => mesh.id === builderEditId) : undefined
      if (editing) {
        // Shift by the change of the base height, so the part keeps its place.
        const previous = placementBase(
          editing.generator?.kind ?? spec.kind,
          editing.generator?.params ?? spec.params,
          editing.generator?.meta ?? spec.meta,
        )
        const position = [editing.position[0], editing.position[1] - previous + base(spec), editing.position[2]] as [number, number, number]
        updateMesh(editing.id, { geometry, generator, position })
        setSelection({ kind: 'mesh', id: editing.id })
        closePartBuilder()
        window.setTimeout(() => requestView('fit'), 120)
        setToast(`${t('ui.pb_updated', { defaultValue: 'Part updated' })}: ${editing.name}`)
        return
      }
      const mesh = createImportedMesh(`${label}.stl`, geometry)
      // A part with a base height starts that far above the bed, not on it.
      mesh.position[1] += base(spec)
      mesh.generator = generator
      // Keep the built-in label so the tree renames the part on language switch.
      mesh.labelKey = `${labelNamespace}.${labelKey}`
      addMesh(mesh)
      // The demo mounting plate sits at the same origin and has the same
      // default size as a new box/cylinder. Leaving it visible made the new
      // part z-fight with it — the large black triangles users saw. Hide the
      // demo body once a real part is in the scene; the tree can show it again.
      setPartVisible(false)
      setSelection({ kind: 'mesh', id: mesh.id })
      closePartBuilder()
      // Parameters live in the Properties panel; make sure it is visible.
      useAppStore.getState().set('propertiesVisible', true)
      window.setTimeout(() => requestView('fit'), 120)
      setToast(`${t('ui.toast_import_ok')}: ${mesh.name} · ${t('ui.props_name')}/${t('app.dimensions')}`)
    } catch (error) {
      console.error('SymCad generated part failed', error)
      reportError(`${t('ui.toast_import_failed')}: ${fileErrorMessage(error, t)}`)
    }
  }

  const openAssemblyKits = (kitId?: string) => {
    setAssemblyKitInitial(kitId ?? null)
    setAssemblyKitsOpen(true)
  }

  /**
   * Build every component of a kit as its own mesh in one undo step. Each mesh
   * keeps its parametric generator and label key, so it stays editable and
   * follows the interface language like any other built-in part.
   */
  const createAssemblyKit = (kitId: string, params: Record<string, number>, options: { replace: boolean }) => {
    try {
      const kit = assemblyKitById(kitId)
      if (!kit) return
      const parts = kit.build(params)
      if (!parts.length) throw fileError('file_err_empty_assembly')
      const built = parts.map((part) => {
        const geometry = part.spec
          ? buildGeneratedPart(part.spec.kind, part.spec.params, part.spec.meta ?? {})
          : part.geometry
        if (!geometry || (geometry.getAttribute('position')?.count ?? 0) === 0) throw fileError('file_err_empty_geometry')
        const label = t(part.labelKey, { defaultValue: part.labelKey })
        const mesh = createImportedMesh(`${label}.stl`, geometry)
        if (part.spec) {
          mesh.generator = { kind: part.spec.kind, params: { ...part.spec.params }, meta: { ...(part.spec.meta ?? {}) } }
        }
        mesh.labelKey = part.labelKey
        mesh.position[0] += part.offset[0] / MILLIMETRES_PER_UNIT
        mesh.position[1] += part.offset[1] / MILLIMETRES_PER_UNIT
        mesh.position[2] += part.offset[2] / MILLIMETRES_PER_UNIT
        if (part.rotation) mesh.rotation = [...part.rotation] as [number, number, number]
        return mesh
      })
      const current = useMeshStore.getState().meshes
      useMeshStore.getState().setMeshes(options.replace ? built : [...current, ...built])
      setPartVisible(false)
      setSelection({ kind: 'mesh', id: built[0].id })
      setAssemblyKitsOpen(false)
      setTab('insert')
      useAppStore.getState().set('propertiesVisible', true)
      window.setTimeout(() => requestView('fit'), 150)
      setToast(t('ui.asm_created_toast', {
        name: t(kit.labelKey),
        count: built.length,
        defaultValue: `${t(kit.labelKey)}: ${built.length}`,
      }))
    } catch (error) {
      console.error('SymCad assembly kit failed', error)
      reportError(`${t('ui.toast_import_failed')}: ${fileErrorMessage(error, t)}`)
    }
  }

  const openSketch = (tool: SketchTool) => {
    const state = useSketchStore.getState()
    // Dimension tools need geometry: reopen the latest sketch or say what to do.
    if (tool.startsWith('dim') && !state.entities.length) {
      const latest = state.saved[state.saved.length - 1]
      if (!latest) {
        state.open('select')
        setTab('design')
        setToast(t('ui.sk_dim_need_profile'))
        return
      }
      state.openSaved(latest.id)
      useSketchStore.getState().setTool(tool)
      setTab('design')
      return
    }
    // While the sketch workspace is already open, every draw/modify/constraint
    // command just switches the active tool. Re-opening would clear the current
    // selection, which is exactly what constraint buttons need to keep.
    if (state.active) {
      state.setTool(tool)
      setTab('design')
      return
    }
    state.open(tool)
    setTab('design')
    // The right Properties panel is the single place where a sketch element's
    // size is typed, so make sure it is open when the sketch starts.
    if (!useAppStore.getState().propertiesVisible) useAppStore.getState().set('propertiesVisible', true)
  }

  /** Reopen a sketch from the tree, with all its geometry and dimensions. */
  const openSavedSketch = (id: string) => {
    useSketchStore.getState().openSaved(id)
    setTab('design')
    if (!useAppStore.getState().propertiesVisible) useAppStore.getState().set('propertiesVisible', true)
  }

  const openSketchSolid = (operation: SketchSolidOperation) => {
    const sketch = useSketchStore.getState()
    if (!sketch.active) {
      // Revolve, Sweep and Loft work on the profile the user already drew;
      // opening a blank sketch here threw it away, so the command looked dead.
      // Extrude still starts a fresh sketch, because that is also how a new
      // profile is drawn.
      const linked = selection.kind === 'mesh' ? selectedMesh?.sketchSource?.id : undefined
      const source = operation === 'extrude'
        ? undefined
        : sketch.saved.find((entry) => entry.id === linked) ?? sketch.saved[sketch.saved.length - 1]
      if (source) sketch.openSaved(source.id)
      else sketch.open(sketch.tool)
    }
    useSketchStore.getState().openSolid(operation)
    setTab('solid')
  }

  /** A finished sketch operation becomes a normal editable mesh in the scene. */
  const addSketchSolid = (
    geometry: Parameters<typeof createMeshFromGeometry>[1],
    name: string,
    meta: SketchSolidMeta,
  ): boolean => {
    try {
      const sketchStore = useSketchStore.getState()
      // Store the sketch in the tree first, so the part keeps a link to it and
      // "Edit sketch" can reopen exactly this profile.
      sketchStore.saveActive()
      const savedSketchId = useSketchStore.getState().activeId ?? ''
      const isCut = meta.operation === 'extrudeCut' || meta.operation === 'revolveCut' || meta.operation === 'sweepCut'
      if (isCut) {
        const visible = useMeshStore.getState().meshes.filter((mesh) => mesh.visible)
        const target = selection.kind === 'mesh'
          ? selectedMesh
          : visible.length === 1 ? visible[0] : undefined
        if (!target) {
          reportError(t('ui.sk_cut_need_body'))
          return false
        }
        const cutter = createMeshFromGeometry(name, geometry)
        const result = booleanMeshes([target, cutter], 'cut')
        if (!result) {
          reportError(t('ui.sk_cut_failed'))
          return false
        }
        const cutMesh = createMeshFromGeometry(target.name, result)
        cutMesh.color = target.color
        cutMesh.material = target.material
        cutMesh.labelKey = `ui.sk_op_${meta.operation}`
        const rest = useMeshStore.getState().meshes.filter((mesh) => mesh.id !== target.id)
        useMeshStore.getState().setMeshes([...rest, cutMesh])
        setSelection({ kind: 'mesh', id: cutMesh.id })
        useSketchStore.getState().close()
        useAppStore.getState().set('propertiesVisible', true)
        window.setTimeout(() => requestView('fit'), 140)
        setToast(`${t('ui.sk_cut_done')}: ${target.name}`)
        return true
      }
      if (meta.linkedMeshId) {
        // Reopened sketch → the solid updates in place instead of duplicating.
        updateMesh(meta.linkedMeshId, {
          geometry,
          sketchSource: {
            id: savedSketchId,
            operation: meta.operation,
            depth: meta.depth,
            start: meta.start,
            angle: meta.angle,
            axis: meta.axis,
            symmetric: meta.symmetric,
          },
        })
        setSelection({ kind: 'mesh', id: meta.linkedMeshId })
        useSketchStore.getState().close()
        useAppStore.getState().set('propertiesVisible', true)
        window.setTimeout(() => requestView('fit'), 140)
        setToast(t('ui.sk_rebuilt', { defaultValue: 'Part rebuilt from sketch' }))
        return true
      }
      const mesh = createMeshFromGeometry(name, geometry)
      mesh.labelKey = `ui.sk_op_${meta.operation}`
      mesh.sketchSource = {
        id: savedSketchId,
        operation: meta.operation,
        depth: meta.depth,
        start: meta.start,
        angle: meta.angle,
        axis: meta.axis,
        symmetric: meta.symmetric,
      }
      addMesh(mesh)
      setPartVisible(false)
      setSelection({ kind: 'mesh', id: mesh.id })
      useSketchStore.getState().close()
      useAppStore.getState().set('propertiesVisible', true)
      window.setTimeout(() => requestView('fit'), 140)
      setToast(`${name}: ${t('ui.toast_import_ok')}`)
      return true
    } catch (error) {
      console.error('SymCad sketch solid failed', error)
      // Keep the red panel readable: the raw exception stays in the console.
      reportError(t('ui.sk_solid_failed', { defaultValue: 'Could not create the solid' }), t(`ui.sk_op_${meta.operation}`))
      return false
    }
  }

  /** Reopen the sketch behind a solid, so its sizes can be changed and rebuilt. */
  const editSketchOfMesh = (mesh: ImportedMesh) => {
    const sketchState = useSketchStore.getState()
    const saved = sketchState.saved
    const requested = mesh.sketchSource?.id
    // Older documents may have lost the id; fall back to the newest sketch.
    const id = requested && saved.some((entry) => entry.id === requested)
      ? requested
      : saved[saved.length - 1]?.id
    if (!id || !mesh.sketchSource) {
      setToast(t('ui.sk_dim_need_profile'))
      return
    }
    sketchState.openSaved(id)
    useSketchStore.getState().openSolid(mesh.sketchSource.operation as SketchSolidOperation)
    // Reopen with the values the part was built with, so a rebuild is exact.
    const source = mesh.sketchSource
    const current = useSketchStore.getState()
    useSketchStore.setState({
      solidLink: { meshId: mesh.id, operation: source.operation as SketchSolidOperation },
      depth: source.depth ?? current.depth,
      start: source.start ?? 0,
      angle: source.angle ?? current.angle,
      axis: (source.axis as 'x' | 'y') ?? current.axis,
      symmetric: source.symmetric === true,
    })
    setTab('design')
    if (!useAppStore.getState().propertiesVisible) useAppStore.getState().set('propertiesVisible', true)
    setToast(t('ui.sk_edit_sketch_toast', { defaultValue: 'Edit the sketch and rebuild the part' }))
  }

  const regenerateMesh = (target: ImportedMesh, params: Record<string, number>, meta?: Record<string, string>) => {
    if (!target.generator) return
    // Coalesce rapid parameter edits: only the newest values are rebuilt, and
    // the overlay gets one frame to paint before the synchronous CSG work starts
    // (a piano hinge union can take tens of seconds).
    pendingRegeneration.current = { target, params, meta }
    if (regenerationScheduled.current) return
    regenerationScheduled.current = true
    setHeavyJob(t('ui.heavy_working', { defaultValue: 'Pārveido…' }))
    window.requestAnimationFrame(() => window.setTimeout(() => {
      regenerationScheduled.current = false
      const job = pendingRegeneration.current
      pendingRegeneration.current = null
      if (!job) { setHeavyJob(null); return }
      const { target: mesh, params: values, meta: extra } = job
      try {
        // A hinge united with a body is rebuilt as a whole: change the type or the
        // screw count and the union is made again, instead of leaving a dumb
        // triangle soup that can never be edited again.
        if (mesh.generator && mesh.generator.kind === 'hinge' && mesh.assembly) {
          const hingeGeometry = buildGeneratedPart('hinge', values, extra ?? mesh.generator.meta)
          const merged = booleanMeshes([
            {
              id: `${mesh.id}-body`,
              name: mesh.assembly.base.uuid,
              geometry: mesh.assembly.base,
              visible: true,
              position: [0, 0, 0],
              rotation: [0, 0, 0],
              scale: [1, 1, 1],
            },
            {
              id: `${mesh.id}-hinge`,
              name: mesh.name,
              geometry: hingeGeometry,
              visible: true,
              position: mesh.assembly.position,
              rotation: mesh.assembly.rotation,
              scale: mesh.assembly.scale,
            },
          ], 'union')
          if (!merged) {
            reportError(t('ui.boolean_failed'), t('app.union', { defaultValue: 'Savienot' }))
            return
          }
          updateMesh(mesh.id, {
            geometry: merged,
            generator: { kind: 'hinge', params: values, meta: extra ?? mesh.generator.meta },
            edgeFeature: undefined,
            holeFeature: undefined,
          })
          setToast(`${t('ui.pb_updated', { defaultValue: 'Part updated' })}: ${mesh.name}`)
          return
        }
        if (!mesh.generator) return
        const geometry = buildGeneratedPart(mesh.generator.kind as GeneratedPartKind, values, extra ?? mesh.generator.meta)
        // The geometry is rebuilt, so an earlier edge feature or hole list no
        // longer describes this shape; drop them instead of rounding or drilling
        // the old solid.
        updateMesh(mesh.id, { geometry, generator: { kind: mesh.generator.kind, params: values, meta: extra ?? mesh.generator.meta }, edgeFeature: undefined, holeFeature: undefined })
      } catch (error) {
        console.warn('SymCad generator update failed', error)
      } finally {
        setHeavyJob(null)
      }
    }, 24))
  }

  /* ------------------------------------------------------- solid features */

  const EDGE_KINDS: GeneratedPartKind[] = ['box', 'cylinder', 'prism', 'cone', 'nut', 'gear', 'sketch', 'wormPulley']

  /** Geometry an edge feature starts from, so repeated edits never stack. */
  const baseGeometryOf = (target: ImportedMesh) => target.edgeFeature?.base ?? target.geometry

  /**
   * The untouched base to cut from.
   *
   * Older builds saved an already-treated mesh as `base`, so every later Apply
   * ran on a repaired soup and the part came out with teeth. A sketch solid can
   * always be rebuilt from its sketch, so when the stored base is clearly
   * denser than the sketch's own solid it is regenerated.
   */
  const cleanBaseOf = (target: ImportedMesh): BufferGeometry => {
    const stored = baseGeometryOf(target)
    const source = target.sketchSource
    if (!source) return stored
    const sketch = useSketchStore.getState().saved.find((entry) => entry.id === source.id)
    if (!sketch) return stored
    try {
      const rebuilt = buildSketchSolid(
        sketch.entities,
        sketch.plane,
        sketch.offset,
        (source.operation as SketchSolidOperation) ?? 'extrude',
        {
          depth: source.depth ?? 10,
          start: source.start ?? 0,
          angle: source.angle ?? 0,
          axis: (source.axis as 'x' | 'y') ?? 'y',
          symmetric: source.symmetric === true,
        },
      ).geometry
      if (!rebuilt) return stored
      const storedCount = stored.getAttribute('position').count
      const cleanCount = rebuilt.getAttribute('position').count
      if (storedCount <= cleanCount * 1.4) {
        rebuilt.dispose()
        return stored
      }
      return rebuilt
    } catch {
      return stored
    }
  }

  /** Reopening a solid feature edits it from the geometry before that feature. */
  const featureSource = (target: ImportedMesh, feature: SolidFeatureKind): ImportedMesh =>
    target.solidFeature?.kind === feature
      ? { ...target, geometry: target.solidFeature.base, solidFeature: undefined }
      : target

  /** The selected mesh, but only when it is a sheet-metal generator. */
  const selectedSheetMetal = () => {
    if (selection.kind !== 'mesh') return undefined
    const target = meshes.find((mesh) => mesh.id === selection.id)
    return target?.generator?.kind === 'sheetMetalBracket' ? target : undefined
  }

  const toggleSheetMetalFlatPattern = () => {
    const target = selectedSheetMetal()
    if (!target?.generator) { setToast(t('ui.sheet_select')); return }
    const meta = { ...target.generator.meta, flat: target.generator.meta?.flat === '1' ? '0' : '1' }
    const geometry = buildGeneratedPart('sheetMetalBracket', target.generator.params, meta)
    updateMesh(target.id, { geometry, generator: { ...target.generator, meta } })
    requestView('fit')
    setToast(meta.flat === '1' ? t('ui.sheet_flat') : t('ui.sheet_folded'))
  }

  const exportSheetMetalDxf = async () => {
    const target = selectedSheetMetal()
    if (!target?.generator) { setToast(t('ui.sheet_select')); return }
    try {
      const result = await window.symcad.exportFile({
        data: sheetMetalDxf(target.generator.params, target.name),
        encoding: 'utf8',
        suggestedName: `${target.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')}-flat.dxf`,
        title: t('app.dxfLabel', { defaultValue: 'Export DXF' }),
      })
      if (!result.canceled) setToast(`${t('app.dxfLabel', { defaultValue: 'DXF' })}: ${result.filePath?.split(/[\\/]/).pop() ?? ''}`)
    } catch {
      setToast(t('app.error'))
    }
  }

  const openSolidFeature = (kind: SolidFeatureKind) => {
    // A single solid in the scene is the obvious target, so do not make the
    // user hunt for it in the tree first.
    const target = commandBody
    if (!target) { setToast(t('ui.solid_need_selection')); return }
    if (selection.kind !== 'mesh') setSelection({ kind: 'mesh', id: target.id })
    // Remember the part this command works on. The dialog reads its saved
    // feature from here, not from the current selection: the selection update
    // is asynchronous, and reading it left the dialog with defaults — the seat
    // toggle came back off and Apply rebuilt the part without the seats.
    setSolidTargetId(target.id)
    const isEdgeFeature = kind === 'fillet' || kind === 'chamfer'
    // The last relieved result belongs to the previous dialog: drop it, so
    // whole solids of different parts never share a countersink cache.
    reliefResultCache?.geometry.dispose()
    reliefResultCache = null
    // With holes present, detect edges on the clean base: the rim of the holed
    // CSG mesh is split into open chains, and a partial rim produced a ragged
    // chamfer. The holes are re-cut after the edge treatment.
    const edgeSource = target.holeFeature?.holes?.length ? target.holeFeature.base : cleanBaseOf(target)
    // A hollow part's cavity edges sit one wall inside the outline; tell the
    // detector the wall thickness so the dialog can group the tray mouth with
    // the other inner edges instead of calling it an outer edge. The shell
    // feature can be missing from an older save, so infer the tray from the
    // mesh when possible.
    const shellFeature = target.solidFeature?.kind === 'shell' ? target.solidFeature : undefined
    const explicitShell = shellFeature && plainBoxBounds(shellFeature.base)
      ? {
        thickness: Math.abs(shellFeature.options.size) * meshUnit(target),
        openTop: shellFeature.options.openTop !== false,
      }
      : undefined
    const inferredShell = explicitShell ? undefined : inferHollowBox(edgeSource)
    const shellPart = Boolean(explicitShell || inferredShell)
    const insetDepth = explicitShell?.thickness ?? inferredShell?.thickness ?? 0
    const openStartedAt = Date.now()
    let edges: MeshEdge[] = isEdgeFeature ? (edgeCache.get(edgeSource.uuid) ?? []) : []
    if (isEdgeFeature && !edgeCache.has(edgeSource.uuid)) {
      const scanned = detectEdges(edgeSource, 1000, insetDepth)
      edgeCache.set(edgeSource.uuid, scanned)
      edges = scanned
      // Keep a few geometries: delete the oldest entry when the map grows.
      if (edgeCache.size > 4) edgeCache.delete(edgeCache.keys().next().value as string)
    }
    // The part's edge feature is restored even when the user opened the other
    // command (a chamfered part, then Noapaļot): the picked edges, their sizes
    // and the screw-head seat do not depend on fillet vs chamfer, and starting
    // from an empty dialog made Apply drop the seats.
    const savedEdge = target.edgeFeature
    // Old saves listed every edge as picked (a select-all broadcast), including
    // the 16 hole rims. Restoring those rounded every mouth with the outline
    // radius, so a hole rim only survives the restore when the save came from a
    // build that stores real picks; otherwise it stays unselected and the user
    // can click it (with its seat circle off) to treat that rim.
    const rimLimit = Math.max(5, savedEdge?.holeRimRadius ?? 6, ...Object.values(savedEdge?.rims ?? {})) * meshUnit(target)
    const selected = savedEdge
      ? savedEdge.edges.filter((id) => edges.some((edge) => edge.id === id
        && ((savedEdge.build ?? 0) >= EDGE_SIDES_BUILD || !holeSizedRim(edge, rimLimit))))
      // Never pre-pick an edge: the command used to round/chamfer the longest
      // edge the moment it opened, which surprised the user and cut the wrong
      // edge. The list and the 3D view are both pick targets; Apply waits until
      // at least one edge is selected.
      : []
    // Reopening a feature restores both the picked edges and their own sizes.
    const sizes = savedEdge ? { ...savedEdge.sizes } : {}
    // A per-edge side survives only when it makes sense for that edge: an
    // 'inner' side on a convex edge used to mean a boolean groove, and an old
    // broadcast that marked every edge 'inner' turned the outline rounding into
    // a torn boolean. Since 0.13.48 the groove is rebuilt directly (surface of
    // revolution), so a save from the current build keeps the sides the user
    // picked; only older saves get the broadcast filter.
    const sides = savedEdge
      ? (savedEdge.build ?? 0) >= EDGE_SIDES_BUILD
        ? { ...savedEdge.sides }
        : Object.fromEntries(Object.entries(savedEdge.sides ?? {}).filter(([id, side]) => {
          if (side !== 'inner') return true
          return edges.some((edge) => edge.id === id && !edge.convex)
        }))
      : {}
    // On a hollow box only the natural side is buildable: the outside is
    // rounded off, the cavity mouth is carved in. A save whose mouth was left
    // "outer" (an old heal without the wall hint) would otherwise fall to a
    // torn boolean, so normalise it here.
    if (shellPart) {
      for (const edge of edges) {
        if (edge.inset && edge.convex) sides[edge.id] = 'inner'
      }
    }
    useSolidFeatureStore.getState().open(kind, target.id, edges, selected, sizes, sides)
    useSolidFeatureStore.setState({ shellPart })
    if (isEdgeFeature) {
      // One row per hole for the rim countersink: stored holes keep their ids,
      // a sketch part has none, so the mouths are detected on the clean base.
      // Without this the dialog only had one shared radius for every hole.
      const stored = target.holeFeature?.holes ?? []
      const unit = meshUnit(target)
      const round1 = (value: number) => Math.round(value * 10) / 10
      const rows = stored.length
        ? stored.map((hole) => ({
          id: hole.id,
          label: `Ø${round1(hole.diameter)} @ (${round1(hole.x)}, ${round1(hole.z)})`,
          radius: hole.headDiameter ? hole.headDiameter / 2 : undefined,
          x: hole.x,
          z: hole.z,
        }))
        : (['top', 'bottom'] as const).flatMap((side) =>
          detectHoleMouths(edgeSource, unit, undefined, edges, side)
            // Same numbering on both faces: clockwise from the +X axis.
            .sort((left, right) => Math.atan2(left.z, left.x) - Math.atan2(right.z, right.x))
            .map((mouth) => ({
              id: mouth.id,
              label: `Ø${round1(mouth.radius * 2)} @ (${round1(mouth.x)}, ${round1(mouth.z)})`,
              radius: undefined,
              side,
              x: mouth.x,
              z: mouth.z,
            })),
        )
      // Reopening an edge feature restores the seat radii the part was built
      // with; the options themselves (type, depth) come from `initial`.
      const savedRims = target.edgeFeature?.kind === kind ? target.edgeFeature.rims : undefined
      const savedRimOff = target.edgeFeature?.kind === kind ? target.edgeFeature.rimOff : undefined
      // Re-key the stored switches onto the mouths detected now: a mouth id
      // carries its rounded centre, so a new session can produce a slightly
      // different id for the same hole. Without this a row showed its yellow
      // circle while the geometry stayed plain, and clicking it could not turn
      // the seat back on.
      const restoredRimOff = savedRimOff
        ? Object.fromEntries(Object.entries(savedRimOff).flatMap(([id, off]) => {
          if (!off) return []
          const match = /^mouth-(-?\d+):(-?\d+)(?::(top|bottom))?$/.exec(id)
          if (!match) return [[id, true]] as Array<[string, boolean]>
          const x = Number(match[1]) / 1e3
          const z = Number(match[2]) / 1e3
          const side = match[3] ?? 'top'
          const row = rows.find((entry) => entry.x !== undefined && entry.z !== undefined
            && (('side' in entry ? entry.side : undefined) ?? 'top') === side
            && Math.hypot(entry.x - x, entry.z - z) < 0.5)
          return [[row?.id ?? id, true]] as Array<[string, boolean]>
        }))
        : undefined
      void window.symcad?.log?.('Seat switches restored', {
        saved: savedRimOff ?? null,
        restored: restoredRimOff ?? null,
        rows: rows.length,
      })
      useSolidFeatureStore.setState({ mouths: rows, ...(savedRims ? { rims: { ...savedRims } } : {}), ...(restoredRimOff ? { rimOff: restoredRimOff } : {}) })
      // Opening a big part used to freeze for seconds; keep the numbers in the
      // log so a slow report can be diagnosed instead of guessed at.
      const openMs = Date.now() - openStartedAt
      if (openMs > 400) {
        void window.symcad?.log?.('Solid dialog open slow', {
          kind,
          openMs,
          edges: edges.length,
          mouths: rows.length,
          vertices: edgeSource.getAttribute('position')?.count ?? 0,
        })
      }
    }
    // Reopening a draft restores the faces and angles it was applied with, so
    // the dialog shows the existing taper instead of an empty selection.
    if (kind === 'draft' && target.solidFeature?.kind === 'draft') {
      useSolidFeatureStore.setState({
        faces: target.solidFeature.options.draftFaces?.length ? [...target.solidFeature.options.draftFaces] : ['all'],
        faceAngles: { ...(target.solidFeature.options.draftAngles ?? {}) },
      })
    }
    setSolidFeature(kind)
  }

  const closeSolidFeature = () => {
    useSolidFeatureStore.getState().close()
    setSolidFeature(null)
    setSolidTargetId(null)
  }

  /** Put the solid back the way it was before its edge feature. */
  const removeSolidFeature = () => {
    const state = useSolidFeatureStore.getState()
    const target = state.meshId ? useMeshStore.getState().meshes.find((mesh) => mesh.id === state.meshId) : undefined
    const feature = target?.edgeFeature
    const solid = target?.solidFeature
    closeSolidFeature()
    if (!target) return
    if (state.kind === 'hole' && target.holeFeature) {
      // Removing the Hole feature restores the body before the bores were cut,
      // so later fillets/holes start from a clean solid again.
      updateMesh(target.id, {
        geometry: target.holeFeature.base.clone(),
        holeFeature: undefined,
        edgeFeature: undefined,
      })
      setToast(`${t('ui.solid_feature_removed', { defaultValue: 'Feature removed' })}: ${target.name}`)
      return
    }
    if (solid) {
      updateMesh(target.id, { geometry: solid.base.clone(), solidFeature: undefined })
      setToast(`${t('ui.solid_feature_removed', { defaultValue: 'Feature removed' })}: ${target.name}`)
      return
    }
    if (!feature) return
    updateMesh(target.id, { geometry: feature.base.clone(), edgeFeature: undefined })
    setToast(`${t('ui.solid_feature_removed', { defaultValue: 'Feature removed' })}: ${target.name}`)
  }

  /**
   * Picks captured from the command before it closes, so the applied geometry
   * matches exactly what the preview showed.
   */
  interface FeaturePicks {
    edges: MeshEdge[]
    selected: string[]
    sizes: Record<string, number>
    sides: Record<string, EdgeSide>
    /** Hole rim: countersink radius per hole mouth (mm), one row per hole. */
    rims: Record<string, number>
    /** Hole mouths whose seat is switched off in the dialog. */
    rimOff: Record<string, boolean>
    faces: DraftFace[]
    faceAngles: Record<string, number>
  }

  const featurePicks = (): FeaturePicks => {
    const store = useSolidFeatureStore.getState()
    return { edges: store.edges, selected: store.selected, sizes: { ...store.sizes }, sides: { ...store.sides }, rims: { ...store.rims }, rimOff: { ...store.rimOff }, faces: store.faces as DraftFace[], faceAngles: { ...store.faceAngles } }
  }

  /** Current hole list: the explicit editable list, or the single offset hole. */
  const holesFromOptions = (options: SolidFeatureOptions): HoleSpec[] => {
    // An explicitly empty list means "no holes" (for example after deleting the
    // last row). Only an absent list falls back to the legacy single offset.
    if (Array.isArray(options.holes)) return options.holes.map((hole) => ({ ...hole }))
    return [{
      id: 'hole-current',
      x: options.offsetX,
      z: options.offsetZ,
      diameter: options.size,
      through: options.through,
      depth: options.depth,
      from: options.from,
      side: options.holeSide,
      offsetY: options.offsetY,
      threaded: options.threaded,
      pitch: options.pitch,
      holeType: options.holeType,
      headDiameter: options.headDiameter,
      headDepth: options.headDepth,
      holeShape: options.holeShape,
      holeWidth: options.holeWidth,
      holeHeight: options.holeHeight,
      holeRotation: options.holeRotation,
      tilt: options.holeTilt,
      tiltDir: options.holeTiltDir,
    }]
  }

  /**
   * Cut every hole in one go. Holes with the same thread/relief share a CSG
   * pass (fast for a 4-hole flange); different threads or countersinks get
   * their own pass so each hole keeps its own settings.
   */
  const buildHoles = (
    target: ImportedMesh,
    options: SolidFeatureOptions,
  ): { geometry?: Parameters<typeof createMeshFromGeometry>[1]; base?: Parameters<typeof createMeshFromGeometry>[1]; holes?: HoleSpec[]; error?: string } => {
    const specs = holesFromOptions(options).filter((hole) => hole.diameter > 0.05)
    const base = (target.holeFeature?.base ?? target.geometry).clone()
    if (!specs.length) return { geometry: base, base, holes: [] }
    const groups = new Map<string, HoleSpec[]>()
    for (const hole of specs) {
      const key = [
        hole.threaded ? 'thread' : 'plain',
        hole.pitch ?? '',
        hole.holeType ?? 'simple',
        hole.headDiameter ?? '',
        hole.headDepth ?? '',
        hole.holeShape ?? 'round',
        hole.holeWidth ?? '',
        hole.holeHeight ?? '',
        hole.holeRotation ?? '',
        hole.tilt ?? '',
        hole.tiltDir ?? '',
        hole.through ? 'through' : 'blind',
        hole.depth ?? '',
        hole.from ?? 'top',
        hole.side ?? '',
      ].join('|')
      const group = groups.get(key) ?? []
      group.push(hole)
      groups.set(key, group)
    }
    let geometry = base
    for (const group of groups.values()) {
      const first = group[0]
      const result = applyMeshFeature(geometry, 'hole', {
        ...options,
        offsetX: 0,
        offsetZ: 0,
        size: first.diameter,
        through: first.through,
        depth: first.depth,
        from: first.from ?? 'top',
        holeSide: first.side,
        threaded: Boolean(first.threaded),
        pitch: first.pitch,
        holeType: first.holeType ?? 'simple',
        headDiameter: first.headDiameter ?? options.headDiameter,
        headDepth: first.headDepth ?? options.headDepth,
        holeShape: first.holeShape ?? options.holeShape,
        holeWidth: first.holeWidth ?? options.holeWidth,
        holeHeight: first.holeHeight ?? options.holeHeight,
        holeRotation: first.holeRotation ?? options.holeRotation,
        holeTilt: first.tilt,
        holeTiltDir: first.tiltDir,
        centers: group.map((hole) => ({
          x: hole.x,
          z: hole.z,
          diameter: hole.diameter,
          threaded: hole.threaded,
          side: hole.side,
          offsetY: hole.offsetY,
          holeShape: hole.holeShape,
          holeWidth: hole.holeWidth,
          holeHeight: hole.holeHeight,
          holeRotation: hole.holeRotation,
          tilt: hole.tilt,
          tiltDir: hole.tiltDir,
          holeType: hole.holeType,
          headDiameter: hole.headDiameter,
          headDepth: hole.headDepth,
        })),
      })
      if (!result.geometry) return { error: result.error ?? 'unsupported' }
      geometry = result.geometry
    }
    return { geometry, base, holes: specs }
  }

  /** Rebuild the hole list stored on a solid, using its own settings. */
  const storedHoleOptions = (target: ImportedMesh): SolidFeatureOptions | null => {
    const holes = target.holeFeature?.holes
    if (!holes?.length) return null
    const first = holes[0]
    return {
      size: first.diameter,
      angle: 5,
      through: first.through,
      depth: first.depth,
      from: first.from ?? 'top',
      holeSide: first.side,
      offsetY: first.offsetY ?? 0,
      openTop: false,
      offsetX: 0,
      offsetZ: 0,
      scope: 'all',
      side: 'outer',
      face: 'all',
      holeType: first.holeType ?? 'simple',
      holeShape: first.holeShape,
      holeWidth: first.holeWidth,
      holeHeight: first.holeHeight,
      holeRotation: first.holeRotation,
      holeTilt: first.tilt ?? 0,
      holeTiltDir: first.tiltDir ?? 0,
      headDiameter: first.headDiameter ?? 14,
      headDepth: first.headDepth ?? 3,
      holeRim: false,
      holes,
      threaded: Boolean(first.threaded),
      pitch: first.pitch,
    }
  }

  /**
   * Put the selected hinge on the edge of the other body and mark its screws.
   *
   * A printed hinge straddles the joint: the pin belongs on the edge, one leaf
   * on the top face and the other over the side. Doing that by hand means
   * converting scene units to millimetres, guessing the knuckle offset and then
   * retyping the screw spacing into a hole feature.
   */
  const mountHingeOnEdge = (side: MountSide) => {
    const hinge = selectedMesh
    if (!hinge?.generator || hinge.generator.kind !== 'hinge') {
      setToast(t('ui.hinge_mount_need_hinge'))
      return
    }
    const others = meshes.filter((mesh) => mesh.id !== hinge.id && mesh.visible)
    if (others.length !== 1) {
      setToast(t('ui.hinge_mount_need_body'))
      return
    }
    const body = others[0]
    if (!body.geometry.boundingBox) body.geometry.computeBoundingBox()
    const bounds = body.geometry.boundingBox
    if (!bounds) return
    const mount = hingeEdgeMount(hinge.generator.params, side, {
      position: body.position,
      rotation: body.rotation,
      scale: body.scale,
      min: [bounds.min.x, bounds.min.y, bounds.min.z],
      max: [bounds.max.x, bounds.max.y, bounds.max.z],
    })
    updateMesh(hinge.id, { position: mount.position, rotation: mount.rotation })
    if (!mount.holes.length) {
      setToast(t('ui.hinge_mount_done', { count: 0 }))
      return
    }
    const screwDiameter = Number(hinge.generator.params.screwDiameter ?? 3.4)
    // A second mount replaces the first marks instead of stacking holes.
    const kept = (body.holeFeature?.holes ?? []).filter((hole) => !hole.id.startsWith('hinge-mark-'))
    const marks: HoleSpec[] = mount.holes.map((hole, index) => ({
      id: `hinge-mark-${index}`,
      x: hole.x,
      z: hole.z,
      diameter: screwDiameter,
      through: false,
      depth: mount.depth,
      from: 'top',
    }))
    const base = (body.holeFeature?.base ?? body.geometry).clone()
    const options: SolidFeatureOptions = {
      size: screwDiameter,
      angle: 5,
      through: false,
      depth: mount.depth,
      from: 'top',
      holeSide: 'top',
      offsetY: 0,
      openTop: false,
      offsetX: 0,
      offsetZ: 0,
      scope: 'all',
      side: 'outer',
      face: 'all',
      holeType: 'simple',
      headDiameter: 14,
      headDepth: 3,
      holeRim: false,
      holes: [...kept, ...marks],
      threaded: false,
      pitch: 1.25,
    }
    const built = buildHoles({ ...body, geometry: base, holeFeature: { base, holes: options.holes ?? [] } }, options)
    if (!built.geometry) {
      reportError(t('ui.solid_failed'), t('ui.err_thread_mark'))
      return
    }
    updateMesh(body.id, {
      geometry: built.geometry,
      holeFeature: { base: built.base ?? base, holes: built.holes ?? options.holes ?? [] },
    })
    setToast(t('ui.hinge_mount_done', { count: marks.length }))
  }

  /**
   * Apply an edge treatment to the clean base, then put the stored holes back.
   * After a hole cut the mesh rim is split into open chains, so chamfering the
   * holed mesh cuts only an arc (and used to tear the top face). The base keeps
   * a full, clean rim; the holes are re-cut afterwards, exactly like a part
   * built with the chamfer first.
   */
  const withStoredHoles = (target: ImportedMesh, base: BufferGeometry): BufferGeometry | null => {
    const options = storedHoleOptions(target)
    if (!options) return base
    const built = buildHoles(
      { ...target, geometry: base, holeFeature: { base, holes: options.holes ?? [] } },
      options,
    )
    return built.geometry ?? null
  }

  /** Countersink the mouth of every stored hole (the "hole rim" option). */
  const relieveStoredHoles = (target: ImportedMesh, options: SolidFeatureOptions, base: BufferGeometry = target.geometry): BufferGeometry | null => {
    const holes = target.holeFeature?.holes
    if (!holes?.length) return null
    const unit = meshUnit(target)
    // One CSG pass for every hole: the per-hole row in the dialog
    // (holeRimSizes) overrides the stored head, so the eight small holes keep
    // their own relief while the big circle gets a different one.
    // `holeRimSizes` is a radius (the dialog field and detected mouths both
    // speak radii); `headDiameter` is a diameter and only that one is halved.
    // A recess narrower than the bore cannot cut anything, so it is widened
    // just past the bore exactly like the detected-mouth path.
    const type = options.holeRimType ?? 'countersink'
    const sides: Array<'top' | 'bottom'> = options.holeRimSide === 'both'
      ? ['top', 'bottom']
      : [options.holeRimSide === 'bottom' ? 'bottom' : 'top']
    const requests = holes.flatMap((hole) => {
      // A seat switched off in the dialog leaves this stored hole plain.
      if (options.holeRimSkip?.[hole.id]) return []
      const own = options.holeRimSizes?.[hole.id]
      const bore = (hole.diameter / 2) * unit
      const requested = (own !== undefined
        ? own
        : options.holeRimRadius ?? (hole.headDiameter ?? options.headDiameter) / 2) * unit
      return sides.map((side) => ({
        // Stored HoleSpec positions/diameters are millimetres; the base is in
        // scene units for a sketch part.
        x: hole.x * unit,
        z: hole.z * unit,
        radius: bore,
        headRadius: Math.max(bore * 1.3, requested),
        depth: Math.max(0.02, (options.holeRimDepth ?? hole.headDepth ?? options.headDepth) * unit),
        from: side,
      }))
    })
    // Both faces are merged into one CSG pass.
    const relieved = relieveHoleRims(base.clone(), requests, type)
    return relieved.geometry ?? null
  }

  /** One detected hole mouth, in part-local millimetres (x/z from the centre). */
  interface HoleMouth {
    id: string
    x: number
    z: number
    radius: number
    /** Face this mouth sits on. */
    side: 'top' | 'bottom'
  }

  /**
   * The sketch workflow makes holes as extruded profiles, so there is no stored
   * hole list. Detect the small concave loops on the top face; the screw-head
   * relief and the per-hole dialog rows both work from this list.
   */
  const detectHoleMouths = (base: BufferGeometry, unit: number, stageKey?: string, precomputedEdges?: MeshEdge[], side: 'top' | 'bottom' = 'top'): HoleMouth[] => {
    const cacheKey = `${unit}|${stageKey ?? base.uuid}${precomputedEdges ? '|scene' : ''}|${side}`
    const cached = mouthCache.get(cacheKey)
    if (cached) return cached
    // Detection is scale independent. When the caller already has the scene-unit
    // edge list (the dialog just built it), reuse it and convert the result to
    // millimetres — a second full edge pass on a big part took seconds.
    const scale = unit < 1 ? 1 / unit : 1
    const perMm = precomputedEdges ? scale : 1
    // Otherwise work in millimetres: sketch solids are stored at 1/25 mm, where
    // a 3 mm countersink is so small that the CSG evaluator can do nothing.
    const working = precomputedEdges ? base : (scale === 1 ? base : base.clone().scale(scale, scale, scale))
    working.computeBoundingBox()
    const box = working.boundingBox
    if (!box) return []
    const centreX = (box.min.x + box.max.x) / 2
    const centreZ = (box.min.z + box.max.z) / 2
    const partRadius = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2
    const faceBand = (box.max.y - box.min.y) * 0.15
    const faceLimit = side === 'top' ? box.max.y - faceBand : box.min.y + faceBand
    const nearFace = (y: number) => side === 'top' ? y >= faceLimit : y <= faceLimit
    const seen = new Set<string>()
    const mouths: HoleMouth[] = []
    const addMouth = (cx: number, cz: number, radius: number) => {
      // Ids are built from millimetres plus the face, so a row picked in the
      // dialog keeps pointing at the same hole (and the same side) later.
      const x = (cx - centreX) * perMm
      const z = (cz - centreZ) * perMm
      const millimetreRadius = radius * perMm
      const id = `mouth-${Math.round(x * 1e3)}:${Math.round(z * 1e3)}:${side}`
      if (seen.has(id)) return
      if (!(millimetreRadius > 0.01) || millimetreRadius > partRadius * perMm * 0.5) return
      seen.add(id)
      mouths.push({ id, x, z, radius: millimetreRadius, side })
    }
    const fitCircle = (points: Array<{ x: number; z: number }>) => {
      const n = points.length
      if (n < 6) return null
      let mx = 0
      let mz = 0
      for (const point of points) { mx += point.x; mz += point.z }
      mx /= n
      mz /= n
      let uu = 0; let uv = 0; let vv = 0; let uuq = 0; let uvq = 0
      for (const point of points) {
        const u = point.x - mx
        const v = point.z - mz
        const q = u * u + v * v
        uu += u * u; uv += u * v; vv += v * v; uuq += u * q; uvq += v * q
      }
      const det = uu * vv - uv * uv
      if (Math.abs(det) < 1e-12) return null
      const cx = mx + (uuq * vv - uvq * uv) / (2 * det)
      const cz = mz + (uvq * uu - uuq * uv) / (2 * det)
      let radius = 0
      let error = 0
      for (const point of points) radius += Math.hypot(point.x - cx, point.z - cz)
      radius /= n
      for (const point of points) error = Math.max(error, Math.abs(Math.hypot(point.x - cx, point.z - cz) - radius))
      if (!(radius > 0.01) || error / radius > 0.08) return null
      return { cx, cz, radius }
    }
    const edgeStart = Date.now()
    const edgeList = precomputedEdges ?? detectEdges(working)
    perfRecord('relief_detect_edges', edgeStart)
    for (const edge of edgeList) {
      let cx = 0
      let cz = 0
      let radius = 0
      if (edge.loop) {
        if (!nearFace(edge.points[0].y)) continue
        const count = edge.points.length
        for (const point of edge.points) { cx += point.x; cz += point.z }
        cx /= count
        cz /= count
        radius = edge.points.reduce((sum, point) => sum + Math.hypot(point.x - cx, point.z - cz), 0) / count
      } else {
        // Some hole rims are split into open chains by the extrusion triangulation.
        // Fit those chains to a circle, so all eight holes still get a relief.
        if (edge.points.length < 6 || edge.points.some((point) => !nearFace(point.y))) continue
        const fit = fitCircle(edge.points)
        if (!fit) continue
        cx = fit.cx
        cz = fit.cz
        radius = fit.radius
      }
      addMouth(cx, cz, radius)
    }
    // Keep a few stages: the preview and the apply both ask for the same list.
    mouthCache.set(cacheKey, mouths)
    if (mouthCache.size > 6) mouthCache.delete(mouthCache.keys().next().value as string)
    return mouths
  }

  /**
   * Centre and radius of an edge loop, or of the circle fitted to an open
   * chain. The extrusion triangulation splits some hole rims into chains, so a
   * plain loop test misses them; fitting the chain keeps every hole mouth
   * recognisable. Null when the points do not lie on a circle.
   */
  const edgeCircle = (edge: MeshEdge): { cx: number; cz: number; radius: number } | null => {
    if (edge.points.length < 6) return null
    let cx = 0
    let cz = 0
    for (const point of edge.points) { cx += point.x; cz += point.z }
    cx /= edge.points.length
    cz /= edge.points.length
    if (!edge.loop) {
      // Kåsa fit: the offset of the mean point from the true centre.
      let uu = 0; let uv = 0; let vv = 0; let uuq = 0; let uvq = 0
      for (const point of edge.points) {
        const u = point.x - cx
        const v = point.z - cz
        const q = u * u + v * v
        uu += u * u; uv += u * v; vv += v * v; uuq += u * q; uvq += v * q
      }
      const det = uu * vv - uv * uv
      if (Math.abs(det) < 1e-12) return null
      cx += (uuq * vv - uvq * uv) / (2 * det)
      cz += (uvq * uu - uuq * uv) / (2 * det)
    }
    let radius = 0
    for (const point of edge.points) radius += Math.hypot(point.x - cx, point.z - cz)
    radius /= edge.points.length
    if (!edge.loop) {
      let error = 0
      for (const point of edge.points) error = Math.max(error, Math.abs(Math.hypot(point.x - cx, point.z - cz) - radius))
      if (error / Math.max(radius, 1e-6) > 0.08) return null
    }
    return { cx, cz, radius }
  }

  /**
   * True for a rim around a hole (a bore mouth or its seat) rather than the
   * part's own outline. An old save can list every hole rim as "selected" (a
   * select-all broadcast); those must not be rounded with the outline radius.
   * From the current build on, a hole rim in the selection is a deliberate pick.
   */
  const holeSizedRim = (edge: MeshEdge, radiusLimit: number): boolean => {
    const circle = edgeCircle(edge)
    return circle !== null && circle.radius <= radiusLimit * 1.6
  }

  /**
   * Hole-mouth edges handled by the screw-head seat, not by the fillet/chamfer.
   *
   * Rounding the rim by 3 mm and then cutting a countersink into that roundover
   * produced the wide, dent-like crater users reported. With the rim relief on,
   * these edges are filtered out of the edge pass, so the seat stays a crisp
   * 90° countersink or a flat counterbore.
   *
   * `skip` carries the per-hole yellow-circle switches: a mouth whose seat is
   * switched off must NOT be filtered out, so its rim can be rounded/chamfered
   * like any other picked edge.
   */
  const holeRimEdgeIds = (
    target: ImportedMesh,
    source: BufferGeometry,
    picks: FeaturePicks,
    seatsOnly = false,
    side: 'top' | 'bottom' | 'both' = 'top',
    skip?: Record<string, boolean>,
  ): Set<string> => {
    const unit = meshUnit(target)
    // Hole positions are stored relative to the part's bounding-box centre;
    // edge points are absolute, so add the centre back before comparing.
    if (!source.boundingBox) source.computeBoundingBox()
    const bounds = source.boundingBox
    const cx0 = bounds ? (bounds.min.x + bounds.max.x) / 2 : 0
    const cz0 = bounds ? (bounds.min.z + bounds.max.z) / 2 : 0
    // `HoleSpec` positions and diameters are millimetres while edge points are
    // scene units (a sketch solid is stored at 1/25 mm). Comparing them raw put
    // every stored mouth 25x too far out, so a fillet on a sketch hole was not
    // recognised as a hole rim: it carved around the bore and the seat was cut
    // straight through it, which is the torn crater around the screw heads.
    const holes = (seatsOnly
      ? (target.holeFeature?.holes ?? []).filter((hole) => (hole.holeType && hole.holeType !== 'simple') || (hole.headDepth ?? 0) > 0)
      : (target.holeFeature?.holes ?? []))
      .filter((hole) => !skip?.[hole.id])
    const mouths = holes.length
      ? holes.map((hole) => ({ x: cx0 + hole.x * unit, z: cz0 + hole.z * unit, radius: (hole.diameter / 2) * unit }))
      : seatsOnly
        ? []
        : (side === 'both' ? (['top', 'bottom'] as const) : [side])
          .flatMap((face) => detectHoleMouths(source, unit, undefined, edgeCache.get(source.uuid), face))
          .filter((mouth) => !seatSkipped(mouth, skip))
          .map((mouth) => ({
            x: cx0 + mouth.x * unit,
            z: cz0 + mouth.z * unit,
            radius: mouth.radius * unit,
          }))
    if (!mouths.length) return new Set()
    // A mouth is detected within a fraction of a millimetre of the picked loop.
    const tolerance = 0.8 * unit
    const midY = bounds ? (bounds.min.y + bounds.max.y) / 2 : 0
    /** The yellow circle is switched off for this rim (nearest stored switch). */
    const switchedOff = (edge: MeshEdge, edgeSide: 'top' | 'bottom'): boolean => {
      if (!skip) return false
      const circle = edgeCircle(edge)
      if (!circle) return false
      for (const [id, off] of Object.entries(skip)) {
        if (!off) continue
        const match = /^mouth-(-?\d+):(-?\d+)(?::(top|bottom))?$/.exec(id)
        if (!match) continue
        if ((match[3] ?? 'top') !== edgeSide) continue
        const x = Number(match[1]) / 1e3
        const z = Number(match[2]) / 1e3
        // Both sides in millimetres relative to the part's bounding-box centre.
        if (Math.hypot((circle.cx - cx0) / unit - x, (circle.cz - cz0) / unit - z) < 0.5) return true
      }
      return false
    }
    const ids = new Set<string>()
    for (const edge of picks.edges) {
      // Only the face that receives the seat is removed from the fillet pass;
      // the opposite face's hole rims stay selectable for their own fillet or
      // chamfer radius.
      const edgeSide: 'top' | 'bottom' = edge.points.reduce((sum, point) => sum + point.y, 0) / edge.points.length >= midY ? 'top' : 'bottom'
      // A switched-off mouth is left in the edge pass on purpose: its rim can
      // be rounded or chamfered like any other picked edge.
      if (switchedOff(edge, edgeSide)) continue
      const circle = edgeCircle(edge)
      if (!circle) continue
      if (mouths.some((mouth) => (!('side' in mouth) || !mouth.side || mouth.side === edgeSide)
        && Math.hypot(circle.cx - mouth.x, circle.cz - mouth.z) < tolerance
        && Math.abs(circle.radius - mouth.radius) < tolerance)) {
        ids.add(edge.id)
      }
    }
    return ids
  }

  /**
   * Countersink every detected sketch-hole mouth. Each mouth may carry its own
   * radius (`holeRimSizes`, one typed value per hole in the dialog); without
   * one it uses the shared hole-rim radius, exactly as before.
   */
  const relieveDetectedHoles = (base: BufferGeometry, options: SolidFeatureOptions, unit: number, stageKey?: string, onSeats?: (seats: Array<{ x: number; z: number; radius: number; headRadius: number; depth: number; from: 'top' | 'bottom' }>) => void): BufferGeometry | null => {
    const scale = unit < 1 ? 1 / unit : 1
    const sides: Array<'top' | 'bottom'> = options.holeRimSide === 'both'
      ? ['top', 'bottom']
      : [options.holeRimSide === 'bottom' ? 'bottom' : 'top']
    const mouthStart = Date.now()
    const skip = options.holeRimSkip
    const mouths = sides.flatMap((side) => detectHoleMouths(base, unit, stageKey, undefined, side))
      .filter((mouth) => !seatSkipped(mouth, skip))
    perfRecord('relief_mouths', mouthStart)
    if (!mouths.length) return null
    // A row picked in the dialog is stored under its millimetre coordinates.
    // If the same hole is detected a hair differently later, match the nearest
    // stored row instead of silently falling back to the shared radius.
    const sizes = options.holeRimSizes
    const sizeFor = (mouth: HoleMouth): number | undefined => {
      const direct = sizes?.[mouth.id]
      if (direct !== undefined) return direct
      if (!sizes) return undefined
      let bestValue: number | undefined
      let bestDistance = 0.25
      for (const [id, value] of Object.entries(sizes)) {
        // Old documents only have `mouth-x:z`; those values were top seats.
        const match = /^mouth-(-?\d+):(-?\d+)(?::(top|bottom))?$/.exec(id)
        if (!match) continue
        if ((match[3] ?? 'top') !== mouth.side) continue
        const dx = Number(match[1]) / 1e3 - mouth.x
        const dz = Number(match[2]) / 1e3 - mouth.z
        const distance = dx * dx + dz * dz
        if (distance < bestDistance) { bestDistance = distance; bestValue = value }
      }
      return bestValue
    }
    const current: BufferGeometry = scale === 1 ? base.clone() : base.clone().scale(scale, scale, scale)
    const type = options.holeRimType ?? 'countersink'
    // The seat is built on the millimetre copy of the part, and the dialog is in
    // millimetres too: scaling by `unit` here made a 6.7 mm pocket 0.27 mm deep
    // on a sketch part (1/25), which is why the seats never matched the numbers.
    const requestedDepth = options.holeRimDepth ?? options.headDepth
    // Countersinks are clamped (cone depth, neighbour spacing) before anything
    // cuts; the CSG fallback must use the same numbers or it cuts the craters
    // the clamp just prevented.
    let clampedSeats: Array<{ x: number; z: number; radius: number; headRadius: number; depth: number; type?: 'countersink' | 'counterbore'; from: 'top' | 'bottom' }> = []
    const requestsFor = (side: 'top' | 'bottom') => {
      if (clampedSeats.length) {
        return clampedSeats.filter((seat) => seat.from === side).map((seat) => ({
          x: seat.x, z: seat.z, radius: seat.radius, headRadius: seat.headRadius, depth: seat.depth, from: 'bottom' as const,
        }))
      }
      return mouths.filter((mouth) => mouth.side === side).map((mouth) => {
        const requestedHead = sizeFor(mouth) ?? options.holeRimRadius ?? options.headDiameter / 2
        const headRadius = Math.max(mouth.radius * 1.3, requestedHead)
        const headDepth = requestedDepth > 0.02 ? requestedDepth : Math.max(0.02, headRadius - mouth.radius)
        return { x: mouth.x, z: mouth.z, radius: mouth.radius, headRadius, depth: headDepth, from: 'bottom' as const }
      })
    }
    const cutStart = Date.now()
    if (type === 'countersink' || type === 'counterbore') {
      // Seats are built geometrically: rebuild the face with the hole widened to
      // the head radius, drop the bore wall and bridge the two with a cone (or a
      // cylinder and a flat floor for a counterbore). The boolean path below
      // leaves T-junctions and sliver holes on every cut, which made the
      // exported STL read back as a damaged part and the seat shade as a ring.
      current.computeBoundingBox()
      const bounds = current.boundingBox
      const centreX = bounds ? (bounds.min.x + bounds.max.x) / 2 : 0
      const centreZ = bounds ? (bounds.min.z + bounds.max.z) / 2 : 0
      const seatStart = Date.now()
      const thickness = bounds ? bounds.max.y - bounds.min.y : 0
      const requested = mouths.map((mouth) => {
        const asked = sizeFor(mouth) ?? options.holeRimRadius ?? options.headDiameter / 2
        const headRadius = Math.max(mouth.radius * 1.3, asked)
        // A 90° countersink derives its depth from the radius; a counterbore is
        // a flat pocket at the depth the dialog asks for.
        const depth = type === 'counterbore'
          ? Math.max(0.05, requestedDepth > 0.02 ? requestedDepth : Math.max(0.5, (options.holeRimDepth ?? options.headDepth) || 0.5))
          : Math.max(0.05, headRadius - mouth.radius)
        return {
          x: centreX + mouth.x,
          z: centreZ + mouth.z,
          radius: mouth.radius,
          headRadius,
          depth,
          type,
          from: mouth.side,
        }
      })
      const seatRequests = clampSeatRequests(requested, thickness)
      clampedSeats = seatRequests
      onSeats?.(seatRequests)
      // Every mouth is already as wide as asked (a second Apply on a seated
      // part): leave the solid exactly as it is instead of cutting it again.
      if (!seatRequests.length) {
        if (scale !== 1) current.scale(unit, unit, unit)
        const untouched = repairForExport(current)
        current.dispose()
        untouched.computeVertexNormals()
        untouched.computeBoundingBox()
        return untouched
      }
      let seated: BufferGeometry | null = null
      try {
        seated = seatHoleRims(current, seatRequests)
      } catch {
        seated = null
      }
      perfRecord('relief_seats', seatStart)
      if (seated) {
        current.dispose()
        if (scale !== 1) seated.scale(unit, unit, unit)
        const sealed = repairForExport(seated)
        seated.dispose()
        sealed.computeVertexNormals()
        sealed.computeBoundingBox()
        return sealed
      }
    }
    let working = current
    // The bottom CSG path is the reliable one on a sketch bore. Cut the bottom
    // faces normally; for the top, flip the part upside down, cut the (now
    // bottom) mouths and flip it back. The old top CSG path could remove a
    // whole column and leave a wide crater.
    if (sides.includes('bottom')) {
      const bottom = relieveHoleRims(working, requestsFor('bottom'), type)
      if (!bottom.geometry) return null
      working = bottom.geometry
    }
    if (sides.includes('top')) {
      const flipped = working.clone()
      flipped.rotateX(Math.PI)
      const topRequests = requestsFor('top').map((request) => ({ ...request, z: -request.z }))
      const top = relieveHoleRims(flipped, topRequests, type)
      if (!top.geometry) return null
      top.geometry.rotateX(Math.PI)
      working = top.geometry
    }
    perfRecord('relief_csg', cutStart)
    const relievedGeometry = working
    if (scale !== 1) {
      relievedGeometry.scale(unit, unit, unit)
    }
    // The boolean leaves T-junctions and tiny sliver holes along each cut. Close
    // them here, so the part on screen and every later operation (and the STL
    // export) work on a watertight solid instead of a triangle soup.
    const sealed = repairForExport(relievedGeometry)
    relievedGeometry.dispose()
    sealed.computeVertexNormals()
    sealed.computeBoundingBox()
    return sealed
  }

  /**
   * Hole rims that receive a 90° countersink, with the chamfer leg per edge.
   *
   * A countersink is a 45° bevel of the hole rim. Cutting it as a chamfer edge
   * feature reuses the direct circular-rim rebuild (move the face and wall rims
   * apart and bridge them) instead of a second CSG pass. On a sketch solid the
   * bore wall is a single ring of long triangles; a cone subtraction could
   * leave the inner half of the cone wall missing, especially on the bottom
   * face. The direct bevel is watertight on both faces.
   */
  /**
   * Rounding/chamfer settings for the edge builder.
   *
   * The dialog speaks millimetres while a sketch solid lives in 1/25 scene
   * units, so every length is converted here once. `fullRound` asks for a blend
   * that consumes half of the smallest part dimension; every other style keeps
   * the typed edge size.
   */
  const edgeTreatOf = (options: SolidFeatureOptions, target: ImportedMesh, unit: number): { treat: EdgeTreat; size: number } => {
    let size = options.size
    if (options.filletType === 'fullRound') {
      target.geometry.computeBoundingBox()
      const bounds = target.geometry.boundingBox
      if (bounds) {
        const extent = bounds.getSize(new Vector3())
        size = Math.max(0.01, Math.min(extent.x, extent.y, extent.z) / 2) / (unit || 1)
      }
    }
    const second = options.chamferType === 'distanceDistance' || options.chamferType === 'edgeEdge'
      ? options.chamferDistance2
      : options.symmetric === false || options.filletType === 'variable'
        ? options.radius2
        : undefined
    const treat: EdgeTreat = {
      radius2: second !== undefined && second > 0 ? second * unit : undefined,
      variable: options.filletType === 'variable',
      profile: options.filletProfile ?? 'circular',
      rho: options.conicRho,
      conicRadius: options.conicRadius !== undefined ? options.conicRadius * unit : undefined,
      reduce: options.reduce !== undefined ? options.reduce * unit : undefined,
      keepElements: options.keepElements === true,
      // A vertex or edge-offset chamfer takes the same distance on both faces,
      // so its bevel is 45° whatever angle is typed in another style.
      angle: options.chamferType === 'vertex' || options.chamferType === 'edgeOffset' ? 45 : options.angle,
    }
    return { treat, size }
  }

  /** Build one feature result without committing it, shared by preview and apply. */
  const buildFeatureGeometry = (
    target: ImportedMesh,
    feature: SolidFeatureKind,
    options: SolidFeatureOptions,
    picks: FeaturePicks = featurePicks(),
  ): { geometry?: Parameters<typeof createMeshFromGeometry>[1]; error?: string; holeBase?: BufferGeometry; path?: EdgeFeaturePath } => {
    // Diagnostics: count geometry builds, so a UI freeze can be traced to the
    // preview (one build per click) instead of guessed at.
    const counter = window as unknown as { __symcadBuilds?: number }
    counter.__symcadBuilds = (counter.__symcadBuilds ?? 0) + 1
    const source = target.holeFeature?.holes?.length ? target.holeFeature.base : cleanBaseOf(target)
    // With a screw-head seat enabled the hole mouths are cut by the relief,
    // never rounded/chamfered first; that double treatment was the crater.
    // A hole that already carries a seat is re-cut after every edge pass too,
    // so its mouth is skipped even when the relief toggle is off.
    const reliefSide = options.holeRimSide ?? options.holeRimSide ?? 'top'
    // A part that already carries a seat keeps its mouth rims out of the
    // fillet even when the dialog opened without the checkbox: rounding those
    // rims is what produced the toothed outline.
    const seatOn = Boolean(options.holeRim) || Boolean(target.edgeFeature?.holeRim)
    // Only mouths whose yellow circle is ON get a seat, and only those are kept
    // out of the edge pass. A mouth switched off stays a plain hole, so its rim
    // can be rounded or chamfered when the user picks it (inner or outer).
    const reliefEdges = holeRimEdgeIds(target, source, picks, !seatOn, reliefSide, picks.rimOff)
    // A hole-sized rim is never treated unless the user picked it in the dialog:
    // restored selections are filtered to non-hole edges (see openSolidFeature
    // and the heal), so anything left here is a deliberate click on that rim.
    const picked = picks.edges.filter((edge) => picks.selected.includes(edge.id)
      && !reliefEdges.has(edge.id))
    // The countersink radius may be typed per hole (one row each); merge the
    // picks into the options once, so preview and apply cut the same result.
    const reliefOptions = { ...options, holeRimSizes: { ...options.holeRimSizes, ...picks.rims }, holeRimSkip: { ...options.holeRimSkip, ...picks.rimOff } }
    // Nothing picked while edges are on offer: show the untouched solid instead
    // of a whole-rim preview the apply step would refuse anyway. A hole-rim
    // countersink is independent of the edge selection, so it stays available.
    if ((feature === 'fillet' || feature === 'chamfer') && picks.edges.length > 0 && !picked.length && !options.holeRim) {
      return { error: 'unsupported' }
    }
    // The dialog's Ārējā/Iekšējā button stores the choice once for every picked
    // edge, and edges picked afterwards carry no own entry. The global choice is
    // therefore the fallback for each picked edge — without it a later pick was
    // silently rounded outward even though "Iekšējā" was selected.
    const pickedSides: Record<string, EdgeSide> = Object.fromEntries(picked.map((edge) => [edge.id, picks.sides[edge.id] ?? options.side]))
    // A hollow box (even one whose shell feature was lost from the save) can
    // only build its natural sides: outside rounds, cavity coves. Clamp a
    // forced global side so "all edges + inner" never falls into the boolean
    // path that tore the tray.
    const shellFeatureBuild = target.solidFeature?.kind === 'shell' ? target.solidFeature : undefined
    const explicitShellBuild = shellFeatureBuild && plainBoxBounds(shellFeatureBuild.base) ? shellFeatureBuild : undefined
    const inferredShellBuild = explicitShellBuild ? undefined : inferHollowBox(source)
    const shellPartBuild = Boolean(explicitShellBuild || inferredShellBuild)
    if (shellPartBuild) {
      for (const edge of picked) {
        if (edge.inset && edge.convex) pickedSides[edge.id] = 'inner'
      }
    }
    if ((feature === 'fillet' || feature === 'chamfer') && picked.length) {
      // A part-builder part knows its own exact edge treatment, and only that
      // builder implements the inner radius — but it works on the WHOLE part
      // (scope top/bottom/all). It is used only when every edge is picked and
      // they share one side/size. A box is excluded: its builder treats the top
      // and bottom rims only, so the four vertical corners would stay sharp —
      // the generic path rounds/bevels all twelve (analytically when outer).
      const generatedKind = target.generator?.kind as GeneratedPartKind | undefined
      const timingPart = generatedKind === 'pulley' && target.generator?.meta?.type === 'timing'
      const allEdgesPicked = picks.edges.length > 0 && picked.length === picks.edges.length
      const uniform = picked.every((edge) => (generatedKind === 'wormPulley' || pickedSides[edge.id] === options.side)
        && (picks.sizes[edge.id] === undefined || picks.sizes[edge.id] === options.size))
      // A box is only treated by the builder when the picked edges are exactly a
      // rim set (all top, all bottom, or both rims). Eight boolean rim coves do
      // not weld (Apply refused the result), while the builder makes them exact —
      // and it never touches the vertical corners, so unmarked sides stay sharp.
      let rimScope: 'top' | 'bottom' | 'all' | null = null
      if (generatedKind === 'box' && picked.length) {
        source.computeBoundingBox()
        const bounds = source.boundingBox
        const midY = bounds ? (bounds.min.y + bounds.max.y) / 2 : 0
        const horizontal = (edge: (typeof picked)[number]) => {
          const ys = edge.points.map((point) => point.y)
          return Math.max(...ys) - Math.min(...ys) < 1e-4
        }
        const meanY = (edge: (typeof picked)[number]) => edge.points.reduce((sum, point) => sum + point.y, 0) / edge.points.length
        const rimEdges = picks.edges.filter(horizontal)
        const topRim = rimEdges.filter((edge) => meanY(edge) >= midY)
        const bottomRim = rimEdges.filter((edge) => meanY(edge) < midY)
        const ids = new Set(picked.map((edge) => edge.id))
        const covers = (set: typeof picked) => set.length > 0 && set.length === picked.length && set.every((edge) => ids.has(edge.id))
        rimScope = covers(topRim) ? 'top' : covers(bottomRim) ? 'bottom' : covers([...topRim, ...bottomRim]) ? 'all' : null
      }
      // A box's rim set is exact in its builder; every other box selection goes
      // through the generic edge path, which now has an exact solid box loft
      // (outer arcs or inner coves) and the analytic all-12 builder.
      const verticalEdge = (edge: (typeof picked)[number]) => {
        const ys = edge.points.map((point) => point.y)
        return Math.max(...ys) - Math.min(...ys) > 1e-3
          && edge.points.every((point) => Math.abs(point.x - edge.points[0].x) < 1e-3
            && Math.abs(point.z - edge.points[0].z) < 1e-3)
      }
      // A prism's vertical edges are the corners of its plan. The plan builder
      // treats any number of them exactly, and it also handles all edges at
      // once; overlapping 3D cutters leave a torn mesh on square/octagonal
      // prisms, so never send a vertical side edge through CSG.
      const prismSideOnly = generatedKind === 'prism' && picked.length > 0 && picked.every(verticalEdge)
      const builderCovers = generatedKind === 'box'
        ? Boolean(rimScope)
        : generatedKind === 'prism'
          ? (prismSideOnly || (allEdgesPicked && uniform))
          : allEdgesPicked && uniform
      // A box with a custom blend (variable, asymmetric, conic, reduced or a
      // chamfer angle) must use the profile-aware loft instead of the plain
      // part builder, which only knows one equal-leg 45°/circle case.
      if (builderCovers && !(generatedKind === 'box' && customEdgeOptions(options))
        && target.generator && generatedKind && (EDGE_KINDS.includes(generatedKind) || timingPart)) {
        const meta = {
          ...(target.generator.meta ?? {}),
          edge: String(options.size),
          edgeRound: feature === 'fillet' ? '1' : '0',
          edgeScope: generatedKind === 'box' ? (rimScope ?? options.scope) : options.scope,
          edgeSide: options.side,
        }
        const params = { ...target.generator.params, edge: options.size }
        // A prism's side edges are the corners of its polygon plan. Treat them
        // in 2D: that is exact for any side count and for every side edge at
        // once, while overlapping 3D cutters tore square/octagonal prisms.
        if (generatedKind === 'prism' && !options.holeRim) {
          const radius = Math.max(0.5, Number(target.generator.params.diameter ?? 48) / 2)
          const sides = Math.max(3, Math.round(Number(target.generator.params.sides ?? 6)))
          const height = Math.max(0.4, Number(target.generator.params.height ?? 40))
          // Take the actual sharp plan from the builder: CylinderGeometry and
          // the polygon-plan builder can start at different angles, and a fixed
          // prismPlan then mapped no corners at all.
          const sharp = buildGeneratedPart('prism', { ...params, edge: 0 }, {})
          const sharpVertical = detectEdges(sharp).filter(verticalEdge)
          const plan = sharpVertical.length >= 3
            ? sharpVertical
              .map((edge) => new Vector2(edge.points[0].x, edge.points[0].z))
              .sort((left, right) => Math.atan2(left.y, left.x) - Math.atan2(right.y, right.x))
            : prismPlan(radius, sides)
          sharp.dispose()
          const verticalPicked = picked.filter(verticalEdge)
          const rimPicked = picked.filter((edge) => !verticalEdge(edge))
          const angleOf = (x: number, z: number) => Math.atan2(z, x)
          const angleStep = (Math.PI * 2) / Math.max(3, plan.length)
          const treatments = plan.map((point) => {
            const target = angleOf(point.x, point.y)
            let best: (typeof verticalPicked)[number] | null = null
            let bestDiff = Infinity
            for (const edge of verticalPicked) {
              const angle = angleOf(edge.points[0].x, edge.points[0].z)
              const diff = Math.abs(angle - target)
              const wrapped = Math.min(diff, Math.PI * 2 - diff)
              if (wrapped < bestDiff) { bestDiff = wrapped; best = edge }
            }
            if (!best || bestDiff > angleStep * 0.45) return null
            return {
              radius: Math.max(0.01, picks.sizes[best.id] ?? options.size),
              side: pickedSides[best.id] ?? options.side,
            }
          })
          if (verticalPicked.length > 0 && rimPicked.length === 0) {
            // Only the side edges are marked: extrude the treated plan.
            const treated = treatPrismPlan(plan, treatments, feature === 'fillet')
            const geometry = prismFromPlan(treated, height, 0, false, 'all', 'outer')
            const sealed = repairForExport(geometry)
            geometry.dispose()
            const stats = repairStats(sealed, 1e-3)
            if (stats.boundary === 0) {
              // Crisp top/bottom faces: without this, smooth normals bleed the
              // cove walls across the flat cap and shade it like a funnel.
              const shaded = toCreasedNormals(sealed, feature === 'fillet' ? Math.PI / 3.6 : Math.PI / 7.2)
              sealed.dispose()
              return { geometry: shaded }
            }
            sealed.dispose()
          } else if (allEdgesPicked && rimPicked.length > 0) {
            // All edges: the same treated plan plus a plain uniform rim
            // treatment. Fall through to the old builder when a cove plan does
            // not weld.
            const treated = treatPrismPlan(plan, treatments, feature === 'fillet')
            const geometry = prismFromPlan(treated, height, options.size, feature === 'fillet', options.scope, options.side)
            const sealed = repairForExport(geometry)
            geometry.dispose()
            const stats = repairStats(sealed, 1e-3)
            if (stats.boundary === 0) {
              const shaded = toCreasedNormals(sealed, feature === 'fillet' ? Math.PI / 3.6 : Math.PI / 7.2)
              sealed.dispose()
              return { geometry: shaded }
            }
            sealed.dispose()
          }
        }
        let geometry = buildGeneratedPart(generatedKind, params, meta)
        // The part builder rounds the top/bottom rims only. A prism's vertical
        // corners (and a box whose every edge is an inner cove) are separate
        // edges; cut those with the per-edge cutters so "all edges" really
        // treats every edge. The cutters are disjoint, so one merged boolean is
        // stable, and the result is welded before it leaves this branch.
        const vertical = allEdgesPicked
          ? picked.filter((edge) => {
            const ys = edge.points.map((point) => point.y)
            if (Math.max(...ys) - Math.min(...ys) < 1e-3) return false
            return edge.points.every((point) => Math.abs(point.x - edge.points[0].x) < 1e-3
              && Math.abs(point.z - edge.points[0].z) < 1e-3)
          })
          : []
        if (vertical.length && generatedKind === 'prism') {
          const unit = meshUnit(target)
          const verticalSizes = Object.fromEntries(vertical.map((edge) => [
            edge.id,
            (picks.sizes[edge.id] ?? options.size) * unit,
          ]))
          const verticalSides = Object.fromEntries(vertical.map((edge) => [edge.id, pickedSides[edge.id] ?? options.side]))
          const result = applyEdgeFeatures(
            geometry,
            vertical,
            feature,
            options.size * unit,
            verticalSizes,
            verticalSides,
            options.angle,
          )
          if (!result.geometry) return { error: result.error }
          const sealed = repairForExport(result.geometry)
          result.geometry.dispose()
          sealed.computeVertexNormals()
          geometry.dispose()
          geometry = sealed
        }
        if (options.holeRim) {
          const sides: Array<'top' | 'bottom'> = options.holeRimSide === 'both'
            ? ['top', 'bottom']
            : [options.holeRimSide === 'bottom' ? 'bottom' : 'top']
          for (const side of sides) {
            const relieved = relieveHoleRim(geometry, { ...options, holeRimSide: side }, options.holeRimType ?? 'countersink')
            if (!relieved.geometry) return { error: relieved.error }
            geometry = relieved.geometry
          }
        }
        return { geometry }
      }
      const buildStartedAt = Date.now()
      let edgeMs = 0
      // A sketch solid is stored in scene units (1/25 mm), while the dialog is
      // in millimetres. Without this conversion a 3 mm radius was cut as 3
      // scene units (75 mm), which melted the whole disc. Generated parts are
      // already in millimetres and keep scale 1.
      const unit = meshUnit(target)
      const edgeSettings = edgeTreatOf(options, target, unit)
      const scaledSizes = Object.fromEntries(Object.entries(picks.sizes).map(([id, value]) => [id, value * unit]))
      // Order matters: round/chamfer the outline on the clean extruded cap, then
      // cut the seats into that result. Each pass then rebuilds a clean surface;
      // cutting seats first and rounding afterwards re-triangulated the pocket
      // polygon and tore the face.
      // The fillet/chamfer itself does not depend on the hole-head radii. Key
      // the finished edge stage by everything it does depend on, so changing a
      // countersink size only recuts the eight small mouths, not the big rim.
      const stageKey = [
        source.uuid, source.uuid, feature, options.size, options.angle, options.scope, options.side,
        picked.map((edge) => edge.id).join(','), JSON.stringify(scaledSizes), JSON.stringify(pickedSides),
        JSON.stringify(edgeSettings.treat), edgeSettings.size,
        target.holeFeature?.holes?.length ?? 0, seatOn ? 'seats' : '',
      ].join('|')
      let stage = edgeStageCache?.key === stageKey ? edgeStageCache : null
      if (!stage) {
        const edgeStart = Date.now()
        const shellContext = explicitShellBuild
          ? { thickness: Math.abs(explicitShellBuild.options.size) * unit, openTop: explicitShellBuild.options.openTop !== false }
          : inferredShellBuild
            ? { thickness: inferredShellBuild.thickness, openTop: inferredShellBuild.openTop }
            : undefined
        const result = applyEdgeFeatures(source.clone(), picked, feature, edgeSettings.size * unit, scaledSizes, pickedSides, options.angle, shellContext, edgeSettings.treat)
        edgeMs = Date.now() - edgeStart
        perfRecord('edge_csg', edgeStart)
        if (!result.geometry) return { error: result.error }
        let forged = result.geometry
        // three-bvh-csg leaves T-junctions on a carved cove; weld and fill them
        // so the preview and the applied part are closed solids (a raw boolean
        // result used to be refused as "torn" and the command looked dead).
        if (result.path === 'csg') {
          const repaired = repairForExport(forged)
          forged.dispose()
          forged = repaired
        }
        let holeBase: BufferGeometry | undefined
        if (target.holeFeature?.holes?.length) {
          holeBase = result.geometry
          const recut = withStoredHoles(target, result.geometry)
          if (!recut) return { error: 'unsupported' }
          forged = recut
        }
        // Replace the previous stage; it is only ever read through this cache.
        edgeStageCache = { key: stageKey, geometry: forged, holeBase, path: result.path }
        stage = edgeStageCache
      }
      // Re-cut the rim on a copy, so the cached edge stage stays untouched.
      const geometry = stage.geometry.clone()
      const holeBase = stage.holeBase?.clone()
      let reliefMs = 0
      if (seatOn) {
        // The relief result depends only on the finished edge stage and the
        // per-hole rim sizes, so cache it: typing the same size twice loses one
        // full CSG pass, and Apply becomes instant when the preview already
        // shows the final part. The per-hole on/off switches (holeRimSkip) are
        // part of the key too — otherwise switching a seat back on returned the
        // cached result from when it was off, and the seat only came back after
        // the radius was edited (which changed holeRimSizes).
        const reliefKey = `${stage.key}|head=${options.headDepth}|rim=${options.holeRimType ?? 'countersink'}|side=${options.holeRimSide ?? 'top'}|rimDepth=${options.holeRimDepth ?? ''}|${JSON.stringify(reliefOptions.holeRimSizes)}|skip=${JSON.stringify(reliefOptions.holeRimSkip)}`
        if (reliefResultCache?.key === reliefKey) {
          return { geometry: reliefResultCache.geometry.clone(), holeBase, path: stage.path }
        }
        const reliefStart = Date.now()
        const relieved = target.holeFeature?.holes?.length
          ? relieveStoredHoles(target, reliefOptions, geometry)
          : relieveDetectedHoles(geometry, reliefOptions, unit, stageKey)
        reliefMs = Date.now() - reliefStart
        if (relieved) {
          const totalMs = Date.now() - buildStartedAt
          if (totalMs > 350) {
            void window.symcad?.log?.('Solid feature slow', {
              feature, totalMs, edgeMs, reliefMs,
              picked: picked.length,
              holes: target.holeFeature?.holes?.length ?? 0,
              vertices: source.getAttribute('position')?.count ?? 0,
            })
          }
          reliefResultCache?.geometry.dispose()
          reliefResultCache = { key: reliefKey, geometry: relieved }
          return { geometry: reliefResultCache.geometry.clone(), holeBase, path: stage.path }
        }
      }
      return { geometry, holeBase, path: stage.path }
    }
    if (feature === 'fillet' || feature === 'chamfer') {
      if (!picked.length && options.holeRim) {
        const source = target.holeFeature?.holes?.length ? target.geometry : cleanBaseOf(target)
        // Same result cache as the edge path: identical sizes, switches and
        // Apply reuse the finished geometry instead of recutting every mouth.
        const reliefKey = `rims|${source.uuid}|${target.holeFeature?.holes?.length ?? 0}|head=${options.headDepth}|rim=${options.holeRimType ?? 'countersink'}|side=${options.holeRimSide ?? 'top'}|rimDepth=${options.holeRimDepth ?? ''}|${JSON.stringify(reliefOptions.holeRimSizes)}|skip=${JSON.stringify(reliefOptions.holeRimSkip)}`
        if (reliefResultCache?.key === reliefKey) {
          return { geometry: reliefResultCache.geometry.clone() }
        }
        const geometry = target.holeFeature?.holes?.length
          ? relieveStoredHoles(target, reliefOptions)
          : relieveDetectedHoles(source, reliefOptions, meshUnit(target))
        if (!geometry) return { error: 'unsupported' }
        reliefResultCache?.geometry.dispose()
        reliefResultCache = { key: reliefKey, geometry }
        return { geometry: reliefResultCache.geometry.clone() }
      }
      const generator = target.generator
      const kind = generator?.kind as GeneratedPartKind | undefined
      const timing = kind === 'pulley' && generator?.meta?.type === 'timing'
      if (!generator || !kind || !(EDGE_KINDS.includes(kind) || timing)) return { error: 'unsupported' }
      const meta = {
        ...(generator.meta ?? {}),
        edge: String(options.size),
        edgeRound: feature === 'fillet' ? '1' : '0',
        edgeScope: options.scope,
        edgeSide: options.side,
      }
      const params = { ...generator.params, edge: options.size }
      let geometry = buildGeneratedPart(kind, params, meta)
      if (options.holeRim) {
        const sides: Array<'top' | 'bottom'> = options.holeRimSide === 'both'
          ? ['top', 'bottom']
          : [options.holeRimSide === 'bottom' ? 'bottom' : 'top']
        for (const side of sides) {
          const relieved = relieveHoleRim(geometry, { ...options, holeRimSide: side }, options.holeRimType ?? 'countersink')
          if (!relieved.geometry) return { error: relieved.error }
          geometry = relieved.geometry
        }
      }
      return { geometry }
    }
    if (feature === 'hole') {
      const built = buildHoles(target, options)
      return built.geometry ? { geometry: built.geometry } : { error: built.error }
    }
    const withFaces: SolidFeatureOptions = feature === 'draft'
      ? { ...options, draftFaces: picks.faces, draftAngles: picks.faceAngles }
      : options
    const result = applyMeshFeature(baseGeometryOf(target).clone(), feature, withFaces)
    return result.geometry ? { geometry: result.geometry } : { error: result.error }
  }

  /**
   * Build a worker job for a fillet/chamfer preview when the geometry is built
   * from the part builder or from the generic per-edge path. Returns null for
   * paths that need extra main-thread context (stored holes, prism corners,
   * hole-rim relief); those keep the synchronous preview.
   */
  const buildSolidEdgePreviewJob = (
    target: ImportedMesh,
    feature: 'fillet' | 'chamfer',
    options: SolidFeatureOptions,
  ): SolidEdgePreviewJob | null => {
    const picks = featurePicks()
    if (target.holeFeature?.holes?.length) return null
    if (options.holeRim || target.edgeFeature?.holeRim) return null
    const source = cleanBaseOf(target)
    const reliefEdges = holeRimEdgeIds(target, source, picks, true, options.holeRimSide ?? 'top', picks.rimOff)
    const picked = picks.edges.filter((edge) => picks.selected.includes(edge.id) && !reliefEdges.has(edge.id))
    if (!picked.length) return null
    if ((feature === 'fillet' || feature === 'chamfer') && picks.edges.length > 0 && !picked.length) return null
    const pickedSides: Record<string, EdgeSide> = Object.fromEntries(picked.map((edge) => [edge.id, picks.sides[edge.id] ?? options.side]))
    const shellFeatureBuild = target.solidFeature?.kind === 'shell' ? target.solidFeature : undefined
    const explicitShellBuild = shellFeatureBuild && plainBoxBounds(shellFeatureBuild.base) ? shellFeatureBuild : undefined
    const inferredShellBuild = explicitShellBuild ? undefined : inferHollowBox(source)
    const shellPartBuild = Boolean(explicitShellBuild || inferredShellBuild)
    if (shellPartBuild) {
      for (const edge of picked) {
        if (edge.inset && edge.convex) pickedSides[edge.id] = 'inner'
      }
    }
    const generatedKind = target.generator?.kind as GeneratedPartKind | undefined
    const timingPart = generatedKind === 'pulley' && target.generator?.meta?.type === 'timing'
    const allEdgesPicked = picks.edges.length > 0 && picked.length === picks.edges.length
    const uniform = picked.every((edge) => (generatedKind === 'wormPulley' || pickedSides[edge.id] === options.side)
      && (picks.sizes[edge.id] === undefined || picks.sizes[edge.id] === options.size))
    let rimScope: 'top' | 'bottom' | 'all' | null = null
    if (generatedKind === 'box' && picked.length) {
      source.computeBoundingBox()
      const bounds = source.boundingBox
      const midY = bounds ? (bounds.min.y + bounds.max.y) / 2 : 0
      const horizontal = (edge: (typeof picked)[number]) => {
        const ys = edge.points.map((point) => point.y)
        return Math.max(...ys) - Math.min(...ys) < 1e-4
      }
      const meanY = (edge: (typeof picked)[number]) => edge.points.reduce((sum, point) => sum + point.y, 0) / edge.points.length
      const rimEdges = picks.edges.filter(horizontal)
      const topRim = rimEdges.filter((edge) => meanY(edge) >= midY)
      const bottomRim = rimEdges.filter((edge) => meanY(edge) < midY)
      const ids = new Set(picked.map((edge) => edge.id))
      const covers = (set: typeof picked) => set.length > 0 && set.length === picked.length && set.every((edge) => ids.has(edge.id))
      rimScope = covers(topRim) ? 'top' : covers(bottomRim) ? 'bottom' : covers([...topRim, ...bottomRim]) ? 'all' : null
    }
    const verticalEdge = (edge: (typeof picked)[number]) => {
      const ys = edge.points.map((point) => point.y)
      return Math.max(...ys) - Math.min(...ys) > 1e-3
        && edge.points.every((point) => Math.abs(point.x - edge.points[0].x) < 1e-3
          && Math.abs(point.z - edge.points[0].z) < 1e-3)
    }
    const prismSideOnly = generatedKind === 'prism' && picked.length > 0 && picked.every(verticalEdge)
    const builderCovers = generatedKind === 'box'
      ? Boolean(rimScope)
      : generatedKind === 'prism'
        ? (prismSideOnly || (allEdgesPicked && uniform))
        : allEdgesPicked && uniform
    if (builderCovers && !(generatedKind === 'box' && customEdgeOptions(options))
      && target.generator && generatedKind && (EDGE_KINDS.includes(generatedKind) || timingPart)) {
      // Prism corners take an extra plan pass on the main thread; keep that
      // path synchronous so its exact rounding stays unchanged.
      if (generatedKind === 'prism') return null
      const meta = {
        ...(target.generator.meta ?? {}),
        edge: String(options.size),
        edgeRound: feature === 'fillet' ? '1' : '0',
        edgeScope: generatedKind === 'box' ? (rimScope ?? options.scope) : options.scope,
        edgeSide: options.side,
      }
      const params = { ...target.generator.params, edge: options.size }
      return { kind: 'generated', feature, generatedKind, params, meta }
    }
    if (generatedKind === 'prism' && (prismSideOnly || (allEdgesPicked && uniform))) return null
    const unit = meshUnit(target)
    const edgeSettings = edgeTreatOf(options, target, unit)
    const scaledSizes = Object.fromEntries(Object.entries(picks.sizes).map(([id, value]) => [id, value * unit]))
    const serialized = serializeEdgePreviewGeometry(source)
    if (!serialized) return null
    const shellContext = explicitShellBuild
      ? { thickness: Math.abs(explicitShellBuild.options.size) * unit, openTop: explicitShellBuild.options.openTop !== false }
      : inferredShellBuild
        ? { thickness: inferredShellBuild.thickness, openTop: inferredShellBuild.openTop }
        : undefined
    return {
      kind: 'edges',
      feature,
      geometry: serialized,
      edges: picked.map(serializeMeshEdge),
      size: edgeSettings.size * unit,
      sizes: scaledSizes,
      sides: pickedSides,
      angle: options.angle,
      ...(shellContext ? { shellContext } : {}),
      treat: edgeSettings.treat,
    }
  }

  const previewSolidFeature = (options: SolidFeatureOptions) => {
    const feature = solidFeature
    const state = useSolidFeatureStore.getState()
    const target = state.meshId ? meshes.find((mesh) => mesh.id === state.meshId) : undefined
    if (!feature || !target) return null
    const source = featureSource(target, feature)
    if (feature === 'fillet' || feature === 'chamfer') {
      try {
        const job = buildSolidEdgePreviewJob(source, feature, options)
        if (job) {
          return runEdgePreviewJob(job)
            .then((result) => {
              if (!result.geometry) throw new Error(result.error ?? 'edge preview failed')
              return result.geometry
            })
            .catch((error) => {
              if (isEdgePreviewCancelled(error)) return null
              return buildFeatureGeometry(source, feature, options).geometry ?? null
            })
        }
      } catch {
        // The worker can not start here; fall through to the main-thread build.
      }
    }
    return buildFeatureGeometry(source, feature, options).geometry ?? null
  }

  /**
   * Rebuild one solid whose saved edge feature was produced by an older build,
   * or whose stored mesh is torn (a boolean fallback left open edges).
   *
   * A document keeps the geometry rendered by the build that saved it: stale
   * 'inner' broadcasts on convex edges, toothed outlines and stacked seat
   * layers stay visible every time the file is opened. This rebuilds the part
   * from the clean base with the stored settings — the same rebuild an Apply
   * on the reopened command runs — so an old save shows the current build the
   * moment the document is adopted. Returns null when the rebuild fails; the
   * caller then keeps the stored geometry.
   */
  const rebuildSavedEdgeGeometry = (
    target: ImportedMesh,
  ): { geometry: BufferGeometry; edgeFeature: NonNullable<ImportedMesh['edgeFeature']> } | null => {
    const saved = target.edgeFeature
    if (!saved || (saved.kind !== 'fillet' && saved.kind !== 'chamfer') || !saved.edges?.length) return null
    if (!Number.isFinite(saved.size) || saved.size <= 0) return null
    const stepStart = Date.now()
    const baseGeometry = cleanBaseOf(target)
    const baseMs = Date.now() - stepStart
    const scanStart = Date.now()
    // Recognise a hollow tray even when the shell feature is missing from the
    // save, so the cavity mouth is tagged inner and the clean loft is used
    // instead of a torn boolean (the 0.13.63 report).
    const inferredShell = inferHollowBox(baseGeometry)
    const scanned = detectEdges(baseGeometry, 220, inferredShell?.thickness ?? 0)
    const scanMs = Date.now() - scanStart
    if (!scanned.length) return null
    const seatSide = saved.holeRimSide ?? 'top'
    const seatOn = saved.holeRim === true
    // Drop hole-rim picks from older saves (a select-all broadcast): those are
    // the seats' business, and rounding them with the outline radius ruined the
    // mouths. A current-build save keeps real per-rim picks.
    const rimLimit = Math.max(5, saved.holeRimRadius ?? 6, ...Object.values(saved.rims ?? {})) * meshUnit(target)
    const restored = saved.edges.filter((id) => scanned.some((edge) => edge.id === id
      && ((saved.build ?? 0) >= EDGE_SIDES_BUILD || !holeSizedRim(edge, rimLimit))))
    if (!restored.length) return null
    const restoredSides: Record<string, EdgeSide> = (saved.build ?? 0) >= EDGE_SIDES_BUILD
      ? { ...saved.sides }
      : Object.fromEntries(Object.entries(saved.sides ?? {}).filter(([id, side]) => {
        if (side !== 'inner') return true
        return scanned.some((edge) => edge.id === id && !edge.convex)
      }))
    if (inferredShell) {
      for (const edge of scanned) {
        if (edge.inset && edge.convex) restoredSides[edge.id] = 'inner'
      }
    }
    const fullPicks: FeaturePicks = {
      edges: scanned,
      selected: restored,
      sizes: { ...saved.sizes },
      // A save from the current build carries the sides the user actually
      // chose — including an inner radius on the disc outline. Only older
      // saves get the sanity filter: build 13 broadcast 'inner' onto every
      // convex edge by accident, which turned the outline into a torn groove.
      sides: restoredSides,
      rims: { ...(saved.rims ?? {}) },
      rimOff: { ...(saved.rimOff ?? {}) },
      faces: [],
      faceAngles: {},
    }
    const options: SolidFeatureOptions = {
      size: saved.size,
      angle: saved.angle ?? 45,
      through: true, openTop: false, offsetX: 0, offsetZ: 0,
      scope: 'all', side: 'outer', face: 'all',
      holeType: 'simple', headDiameter: 0, headDepth: saved.holeRimDepth ?? 3,
      holeRim: seatOn,
      holeRimType: saved.holeRimType ?? 'countersink',
      holeRimSide: seatSide,
      holeRimDepth: saved.holeRimDepth ?? 3,
      holeRimRadius: saved.holeRimRadius ?? 6,
      holeRimSizes: { ...(saved.rims ?? {}) },
      holeRimSkip: { ...(saved.rimOff ?? {}) },
    }
    const buildStart = Date.now()
    const built = buildFeatureGeometry(target, saved.kind, options, fullPicks)
    const buildMs = Date.now() - buildStart
    void window.symcad?.log?.('Edge feature heal timing', {
      baseMs, scanMs, buildMs,
      scanned: scanned.length, restored: restored.length,
      vertices: baseGeometry.getAttribute('position')?.count ?? 0,
      ok: Boolean(built.geometry), error: built.error ?? null,
    })
    if (!built.geometry) return null
    return {
      geometry: built.geometry,
      edgeFeature: {
        kind: saved.kind,
        size: saved.size,
        angle: saved.angle,
        // Hole mouths carry the seat instead of a rounding, exactly as an
        // Apply through the dialog stores them.
        edges: seatOn
          ? restored.filter((id) => !holeRimEdgeIds(target, baseGeometry, fullPicks, false, seatSide).has(id))
          : [...restored],
        sizes: { ...saved.sizes },
        sides: { ...restoredSides },
        build: EDGE_BUILD,
        base: baseGeometry.clone(),
        ...(seatOn ? {
          holeRim: true,
          holeRimType: saved.holeRimType ?? 'countersink',
          holeRimSide: seatSide,
          holeRimDepth: saved.holeRimDepth ?? 3,
          holeRimRadius: saved.holeRimRadius ?? 6,
          rims: { ...(saved.rims ?? {}) },
          rimOff: { ...(saved.rimOff ?? {}) },
        } : {}),
      },
    }
  }

  /**
   * True when a solid carries open edges a closed part must not have. A boolean
   * fallback that tore the mesh (the black wedge users hit with an inner radius
   * on a disc outline) leaves hundreds of boundary edges.
   */
  const looksTorn = (geometry: BufferGeometry): boolean => {
    try {
      const stats = repairStats(geometry, 1e-3)
      // A closed part has no open edges; a torn boolean leaves hundreds. Keep a
      // small allowance for slivers a valid seat/fillet can still produce.
      return stats.boundary > Math.max(64, stats.triangles * 0.01)
    } catch {
      return false
    }
  }

  /**
   * Rebuild every solid whose saved edge feature was made by an older build or
   * whose stored mesh is torn, in place, before the meshes land in the store.
   * A failed rebuild keeps the stored geometry, so a broken file still opens.
   */
  const healRestoredMeshes = (restored: ImportedMesh[]) => {
    for (const mesh of restored) {
      const saved = mesh.edgeFeature
      if (!saved) continue
      const stale = saved.build !== EDGE_BUILD
      if (!stale && !looksTorn(mesh.geometry)) continue
      try {
        const healed = rebuildSavedEdgeGeometry(mesh)
        if (!healed || looksTorn(healed.geometry)) continue
        mesh.geometry.dispose()
        mesh.geometry = healed.geometry
        mesh.edgeFeature = healed.edgeFeature
        void window.symcad?.log?.('Edge feature rebuilt on open', { mesh: mesh.name, savedBuild: saved.build, repaired: !stale })
      } catch (error) {
        // A broken save keeps its stored geometry instead of blocking the open.
        void window.symcad?.log?.('Edge feature heal failed', { mesh: mesh.name, error: String(error) })
      }
    }
  }

  const applySolidFeature = (options: SolidFeatureOptions) => {
    const feature = solidFeature
    const state = useSolidFeatureStore.getState()
    const picked = state.selected
    void window.symcad?.log?.('Solid feature apply requested', {
      feature,
      rim: Boolean(options.holeRim),
      selected: picked.length,
      edges: state.edges.length,
      open: Boolean(state.kind),
    })
    // Diagnostics: an apply that nobody asked for must be traceable from the
    // page itself (the main-process log truncates long lines).
    const trace = window as unknown as { __applyLog?: unknown[] }
    trace.__applyLog = [
      ...(trace.__applyLog ?? []),
      {
        at: new Date().toISOString(),
        feature,
        holeRim: Boolean(options.holeRim),
        selected: picked.length,
        edges: state.edges.length,
        dialogOpen: Boolean(state.kind),
        stack: (new Error().stack ?? '').split('\n').slice(1, 7).map((line) => line.trim()),
      },
    ].slice(-8)
    // Capture the picks first: closing the command clears them, and the applied
    // geometry must use the same per-edge sizes / per-face angles as the preview.
    const picks = featurePicks()
    const sizes = { ...state.sizes }
    // The side used for each picked edge: its own entry, or the dialog's global
    // Ārējā/Iekšējā choice (edges picked after that button have no own entry).
    // A hollow box only supports the natural side, so store the side that was
    // actually built (otherwise reopening showed an inner request that was
    // silently applied as an outer round).
    const shellPart = useSolidFeatureStore.getState().shellPart
    const appliedSides: Record<string, EdgeSide> = Object.fromEntries(picked.map((id) => {
      const edge = picks.edges.find((entry) => entry.id === id)
      const side = picks.sides[id] ?? options.side
      if (!shellPart || !edge) return [id, side]
      return [id, edge.inset && edge.convex ? 'inner' : side]
    }))
    if ((feature === 'fillet' || feature === 'chamfer') && picks.edges.length > 0 && !picked.length && !options.holeRim) {
      // Keep the panel open, so the user can simply pick an edge and try again.
      setToast(t('ui.solid_pick_an_edge'))
      return
    }
    const meshId = state.meshId
    state.close()
    setSolidFeature(null)
    if (!feature) return
    // Apply to the solid the command was opened for, never to whatever happens
    // to be selected now. Otherwise the edges of one solid would be cut into
    // another one, which silently rounds the wrong part.
    const target = meshId ? meshes.find((mesh) => mesh.id === meshId) : undefined
    if (!target) { setToast(t('ui.solid_need_selection')); return }
    if (selection.kind === 'mesh' && selection.id !== target.id) setSelection({ kind: 'mesh', id: target.id })

    if ((feature === 'fillet' || feature === 'chamfer') && target.edgeFeature?.kind === feature) {
      // Reopening and pressing Apply without changing anything must not repeat
      // a costly boolean. The mesh already shows this exact feature.
      const saved = target.edgeFeature
      const source = target.holeFeature?.holes?.length ? target.holeFeature.base : cleanBaseOf(target)
      const seatSide = options.holeRimSide ?? 'top'
      const seated = options.holeRim ? holeRimEdgeIds(target, source, picks, false, seatSide, picks.rimOff) : null
      const edgeIds = picked.filter((id) => !seated?.has(id))
      const only = (map: Record<string, unknown> | undefined) =>
        Object.fromEntries(Object.entries(map ?? {}).filter(([id]) => edgeIds.includes(id)))
      const sameMap = (left: Record<string, unknown>, right: Record<string, unknown>) => {
        const keys = new Set([...Object.keys(left), ...Object.keys(right)])
        for (const key of keys) if (left[key] !== right[key]) return false
        return true
      }
      const unchanged = saved.size === options.size
        && saved.build === EDGE_BUILD
        // A mesh saved by a path that stacked seat layers can carry thousands of
        // degenerate triangles; "nothing changed" must never keep that.
        && (() => {
          try {
            return repairStats(target.geometry, 1e-3).degenerate === 0
          } catch {
            return true
          }
        })()
        && (saved.kind === 'chamfer' ? (saved.angle ?? 45) === options.angle : true)
        && saved.edges.slice().sort().join(',') === edgeIds.slice().sort().join(',')
        && sameMap(only(saved.sizes), only(sizes))
        && sameMap(only(saved.sides), only({ ...appliedSides }))
        && sameMap(saved.rims ?? {}, picks.rims)
        && sameMap(saved.rimOff ?? {}, picks.rimOff)
        && Boolean(saved.holeRim) === Boolean(options.holeRim)
        && (!options.holeRim || (
          (saved.holeRimType ?? 'countersink') === (options.holeRimType ?? 'countersink')
          && (saved.holeRimSide ?? 'top') === seatSide
          && (saved.holeRimDepth ?? 3) === (options.holeRimDepth ?? 3)
          && (saved.holeRimRadius ?? 6) === (options.holeRimRadius ?? 6)
        ))
      if (unchanged) {
        setToast(`${t('ui.solid_done')}: ${target.name}`)
        return
      }
    }

    if (feature === 'fillet' || feature === 'chamfer') {
      const source = target.holeFeature?.holes?.length ? target.holeFeature.base : cleanBaseOf(target)
      const seatSide = options.holeRimSide ?? 'top'
      const seated = options.holeRim ? holeRimEdgeIds(target, source, picks, false, seatSide, picks.rimOff) : null
      const edgeIds = picked.filter((id) => !seated?.has(id))
      if (edgeIds.length) {
        const base = cleanBaseOf(target)
        const previousBase = target.edgeFeature?.base
        const keepPrevious = previousBase && previousBase.getAttribute('position').count < base.getAttribute('position').count
        const built = buildFeatureGeometry(target, feature, options, picks)
        if (!built.geometry) { reportError(t('ui.solid_failed'), t('ui.err_edge_feature')); return }
        // A torn boolean result (open edges, black wedges) must never replace a
        // closed part. Only the boolean fallback can tear a rim rebuild, so the
        // (not cheap) full-mesh check runs only after that path.
        if (built.path === 'csg' && looksTorn(built.geometry)) { reportError(t('ui.solid_failed'), t('ui.err_torn_mesh')); return }
        // A generated part keeps its edge settings in the generator meta, so a
        // later parameter edit rebuilds the same inner/outer treatment. A box is
        // rebuilt by the generic edge path (all twelve edges), not by its
        // builder, so its meta must not claim an edge treatment.
        const generatedUpdate = target.generator && target.generator.kind !== 'box'
          ? {
            generator: {
              ...target.generator,
              params: { ...target.generator.params, edge: options.size },
              meta: {
                ...(target.generator.meta ?? {}),
                edge: String(options.size),
                edgeRound: feature === 'fillet' ? '1' : '0',
                edgeScope: options.scope,
                edgeSide: options.side,
              },
            },
          }
          : {}
        updateMesh(target.id, {
          geometry: built.geometry,
          ...generatedUpdate,
          edgeFeature: {
            kind: feature,
            size: options.size,
            angle: options.angle,
            edges: edgeIds,
            build: EDGE_BUILD,
            sizes: Object.fromEntries(Object.entries(sizes).filter(([id]) => edgeIds.includes(id))),
            // Store the side actually used for every treated edge (the global
            // choice fills in for edges picked after the button was pressed), so
            // reopening the command shows "Iekšējā" again.
            sides: Object.fromEntries(Object.entries(appliedSides).filter(([id]) => edgeIds.includes(id))),
            base: (keepPrevious ? previousBase : base).clone(),
            // Persist the seat so reopening the command shows the same relief and
            // so the saved part keeps its per-hole radii. A dialog that lost its
            // checkbox must never wipe a seat the part already has.
            ...(options.holeRim || target.edgeFeature?.holeRim ? {
              holeRim: true,
              holeRimType: options.holeRim ? (options.holeRimType ?? 'countersink') : (target.edgeFeature?.holeRimType ?? 'countersink'),
              holeRimSide: options.holeRim ? seatSide : (target.edgeFeature?.holeRimSide ?? 'top'),
              holeRimDepth: options.holeRim ? (options.holeRimDepth ?? options.headDepth) : (target.edgeFeature?.holeRimDepth ?? 3),
              holeRimRadius: options.holeRim ? (options.holeRimRadius ?? 6) : (target.edgeFeature?.holeRimRadius ?? 6),
              // The dialog's maps are the whole truth: they were restored from
              // the saved feature when it opened and every seat circle edit
              // updated them. Merging the previous save back in resurrected
              // records the user had just switched on, so the circle went grey
              // again after Apply even though the seat had been cut.
              rims: { ...picks.rims },
              rimOff: { ...picks.rimOff },
            } : {}),
          },
          // A treated part with holes keeps its editable hole list, with the
          // treated but uncut body as the new base.
          holeFeature: target.holeFeature?.holes?.length && built.holeBase
            ? { base: built.holeBase, holes: target.holeFeature.holes }
            : undefined,
        })
        window.setTimeout(() => requestView('fit'), 120)
        setToast(`${t('ui.solid_rebuilt')}: ${target.name}`)
        return
      }
      if (options.holeRim) {
        const reliefOptions = { ...options, holeRimSizes: { ...options.holeRimSizes, ...picks.rims }, holeRimSkip: { ...options.holeRimSkip, ...picks.rimOff } }
        // Rebuild from the untouched base, never from the treated mesh. Cutting
        // a seat into a mouth that already carries one widens it past the
        // material, so Apply came back as "nothing happened" and the old broken
        // mesh stayed in the document. A part that already has a fillet keeps
        // it: the saved edges are restored and the whole feature is rebuilt.
        const baseGeometry = cleanBaseOf(target)
        const savedEdge = target.edgeFeature
        if (feature && savedEdge?.edges?.length) {
          const scanned = detectEdges(baseGeometry)
          const restored = savedEdge.edges.filter((id) => scanned.some((edge) => edge.id === id))
          if (restored.length) {
            const fullPicks: FeaturePicks = {
              ...picks,
              edges: scanned,
              selected: restored,
              sizes: { ...savedEdge.sizes },
              // A save from the current build carries the sides the user chose
              // (an inner radius on the outline is legitimate); only older
              // saves get the 'inner' broadcast filter.
              sides: (savedEdge.build ?? 0) >= EDGE_SIDES_BUILD
                ? { ...savedEdge.sides }
                : Object.fromEntries(Object.entries(savedEdge.sides ?? {}).filter(([id, side]) => {
                  if (side !== 'inner') return true
                  return scanned.some((edge) => edge.id === id && !edge.convex)
                })),
            }
            const built = buildFeatureGeometry(target, feature, reliefOptions, fullPicks)
            if (built.geometry && (built.path !== 'csg' || !looksTorn(built.geometry))) {
              updateMesh(target.id, {
                geometry: built.geometry,
                edgeFeature: {
                  kind: feature,
                  size: savedEdge.size,
                  angle: savedEdge.angle,
                  edges: restored.filter((id) => !holeRimEdgeIds(target, baseGeometry, fullPicks, false, options.holeRimSide ?? 'top').has(id)),
                  sizes: { ...savedEdge.sizes },
                  sides: { ...savedEdge.sides },
                  build: EDGE_BUILD,
                  base: baseGeometry.clone(),
                  ...(options.holeRim ? {
                    holeRim: true,
                    holeRimType: options.holeRimType ?? 'countersink',
                    holeRimSide: options.holeRimSide ?? 'top',
                    holeRimDepth: options.holeRimDepth ?? options.headDepth,
                    holeRimRadius: options.holeRimRadius ?? 6,
                    rims: { ...picks.rims },
                    rimOff: { ...picks.rimOff },
                  } : {}),
                },
              })
              window.setTimeout(() => requestView('fit'), 120)
              setToast(`${t('ui.solid_rebuilt')}: ${target.name}`)
              return
            }
          }
        }
        const geometry = target.holeFeature?.holes?.length
          ? relieveStoredHoles(target, reliefOptions)
          : relieveDetectedHoles(baseGeometry, reliefOptions, meshUnit(target))
        if (!geometry) { reportError(t('ui.solid_failed'), t('ui.err_rim_relief')); return }
        if (looksTorn(geometry)) { reportError(t('ui.solid_failed'), t('ui.err_torn_mesh')); return }
        updateMesh(target.id, { geometry })
        window.setTimeout(() => requestView('fit'), 120)
        setToast(`${t('ui.solid_rebuilt')}: ${target.name}`)
        return
      }
      const generator = target.generator
      const kind = generator?.kind as GeneratedPartKind | undefined
      const timing = kind === 'pulley' && generator?.meta?.type === 'timing'
      if (!generator || !kind || !(EDGE_KINDS.includes(kind) || timing)) {
        reportError(t('ui.solid_unsupported'))
        return
      }
      try {
        const meta = {
          ...(generator.meta ?? {}),
          edge: String(options.size),
          edgeRound: feature === 'fillet' ? '1' : '0',
          edgeScope: options.scope,
          edgeSide: options.side,
        }
        const params = { ...generator.params, edge: options.size }
        let geometry = buildGeneratedPart(kind, params, meta)
        if (options.holeRim) {
          const sides: Array<'top' | 'bottom'> = options.holeRimSide === 'both'
            ? ['top', 'bottom']
            : [options.holeRimSide === 'bottom' ? 'bottom' : 'top']
          for (const side of sides) {
            const relieved = relieveHoleRim(geometry, { ...options, holeRimSide: side }, options.holeRimType ?? 'countersink')
            if (!relieved.geometry) { setToast(t('ui.solid_failed')); return }
            geometry = relieved.geometry
          }
        }
        updateMesh(target.id, { geometry, generator: { ...generator, params, meta } })
        window.setTimeout(() => requestView('fit'), 120)
        setToast(`${t('ui.solid_rebuilt')}: ${target.name}`)
      } catch (error) {
        console.error('SymCad edge feature failed', error)
        reportError(t('ui.solid_failed'), `${t(`app.${feature}`)} · ${String((error as Error)?.message ?? error).slice(0, 160)}`)
      }
      return
    }

    if (feature === 'hole') {
      const built = buildHoles(target, options)
      if (!built.geometry || !built.base) {
        reportError(t('ui.solid_failed'), t('ui.err_hole_cut'))
        return
      }
      updateMesh(target.id, {
        geometry: built.geometry,
        // A generated part stays parametric: the box sizes are still in the
        // panel and a later fillet or hole starts from the same builder.
        generator: target.generator,
        edgeFeature: undefined,
        // A rebuilt hole solid has no thread feature geometry any more.
        threadFeature: undefined,
        holeFeature: { base: built.base, holes: built.holes ?? [] },
      })
      window.setTimeout(() => requestView('fit'), 120)
      setToast(`${t('ui.solid_done')}: ${t('app.hole')}`)
      return
    }

    try {
      const withFaces: SolidFeatureOptions = feature === 'draft'
        ? { ...options, draftFaces: picks.faces, draftAngles: picks.faceAngles }
        : options
      const source = featureSource(target, feature)
      const base = baseGeometryOf(source)
      const result = applyMeshFeature(base.clone(), feature, withFaces)
      if (!result.geometry) {
        reportError(result.error === 'too_small' ? t('ui.solid_failed') : t('ui.solid_unsupported'), `${t(`app.${feature}`)} · ${result.error ?? 'unsupported'}`)
        return
      }
      // A later fillet/chamfer bakes the holes into the new geometry; the hole
      // list no longer describes it, so it stops advertising editable holes.
      updateMesh(target.id, {
        geometry: result.geometry,
        generator: undefined,
        edgeFeature: undefined,
        holeFeature: undefined,
        solidFeature: feature === 'draft' || feature === 'shell' || feature === 'thicken'
          ? { kind: feature, options: withFaces, base: base.clone() }
          : undefined,
      })
      window.setTimeout(() => requestView('fit'), 120)
      setToast(`${t('ui.solid_done')}: ${t(`app.${feature}`)}`)
    } catch (error) {
      console.error('SymCad solid feature failed', error)
      reportError(t('ui.solid_failed'), `${t(`app.${feature}`)} · ${String((error as Error)?.message ?? error).slice(0, 160)}`)
    }
  }

  /* ------------------------------------------------ thread on existing holes */

  const threadOpen = useThreadStore((state) => state.meshId !== null)

  /** The plain solid a thread command starts from (without old thread ridges). */
  const threadBaseOf = (target: ImportedMesh): BufferGeometry => {
    if (target.threadFeature) return target.threadFeature.base.clone()
    if (target.holeFeature?.holes?.length) {
      // A part built with the Hole command may already carry old thread
      // ridges baked in. Re-cut its holes plain so the new thread feature
      // does not stack a second helical ridge on the same bore.
      const options = storedHoleOptions(target)
      if (options) {
        const plainHoles = target.holeFeature.holes.map((hole) => ({ ...hole, threaded: false, pitch: undefined }))
        const built = buildHoles(
          { ...target, geometry: target.holeFeature.base, holeFeature: { base: target.holeFeature.base, holes: plainHoles } },
          { ...options, holes: plainHoles, threaded: false, pitch: undefined },
        )
        if (built.geometry) return built.geometry.clone()
      }
    }
    return cleanBaseOf(target).clone()
  }

  const openThreadExisting = () => {
    const fallback = selection.kind !== 'mesh' && meshes.length === 1 ? meshes[0] : undefined
    if (fallback) setSelection({ kind: 'mesh', id: fallback.id })
    const target = selection.kind === 'mesh' ? meshes.find((mesh) => mesh.id === selection.id) : fallback
    if (!target) { setToast(t('ui.solid_need_selection')); return }
    const unit = meshUnit(target)
    const base = threadBaseOf(target)
    // Every round cylinder face is a candidate: inner bores become internal
    // threads, outer cylinders become external threads.
    let bores: ThreadBore[] = detectThreadBores(base, unit)
    // Stored holes from the Hole command keep their exact positions even when
    // the mesh scanner splits a rim into open chains.
    const stored = target.holeFeature?.holes ?? []
    if (stored.length) {
      if (!base.boundingBox) base.computeBoundingBox()
      const box = base.boundingBox!
      const extentMm = (box.max.y - box.min.y) / unit
      for (const hole of stored) {
        const side = hole.side
        if (side && side !== 'top' && side !== 'bottom') continue
        // Stored HoleSpec values are already millimetres from the part centre.
        const x = hole.x
        const z = hole.z
        const radius = hole.diameter / 2
        const found = bores.find((bore) => (bore.kind ?? 'internal') === 'internal'
          && (bore.axis ?? 'y') === 'y'
          && Math.hypot(bore.x - x, bore.z - z) < 0.6
          && Math.abs(bore.radius - radius) < 0.6)
        if (found) {
          if (hole.threaded) found.threaded = true
          if (hole.pitch && hole.pitch > 0) found.pitch = hole.pitch
          continue
        }
        const length = hole.through ? extentMm : Math.max(0.1, hole.depth ?? extentMm)
        bores.push({
          id: hole.id,
          x,
          y: 0,
          z,
          radius,
          side: hole.side ?? (hole.from === 'bottom' ? 'bottom' : 'top'),
          kind: 'internal',
          axis: 'y' as ThreadAxis,
          length,
          threaded: Boolean(hole.threaded),
          pitch: hole.pitch && hole.pitch > 0 ? hole.pitch : undefined,
        })
      }
    }
    // Restore the saved thread feature marks and settings when reopening.
    const saved = target.threadFeature
    if (saved) {
      for (const bore of bores) {
        const match = saved.surfaces.find((entry) => entry.id === bore.id)
        if (!match) continue
        bore.threaded = Boolean(match.threaded)
        if (match.pitch) bore.pitch = match.pitch
      }
    }
    if (!bores.length) {
      // Nothing to tap: keep the old helper and build a ready threaded rod.
      setToast(t('ui.solid_thread_no_holes', { defaultValue: 'No round holes found — opening the threaded cylinder instead' }))
      openPartBuilder('threadedCylinder')
      return
    }
    useThreadStore.getState().open(
      target.id,
      bores,
      saved ? { pitch: saved.pitch, standard: saved.standard } : undefined,
    )
  }

  const applyThreadExisting = (request: ThreadRequest) => {
    const pending = useThreadStore.getState()
    useThreadStore.getState().close()
    if (!pending.meshId) return
    const target = meshes.find((mesh) => mesh.id === pending.meshId)
    if (!target) { setToast(t('ui.solid_need_selection')); return }
    const unit = meshUnit(target)
    const base = threadBaseOf(target)
    const selected = pending.bores.filter((bore) => !pending.skipped.includes(bore.id))
    try {
      const result = applyThreadSurfaces(
        base,
        unit,
        selected,
        request.pitch,
        { style: request.style, headDiameterMm: request.headDiameter, headDepthMm: request.headDepth },
        pending.bores,
      )
      if (!result.geometry) { reportError(t('ui.solid_failed'), t('ui.err_thread_mark')); return }
      const chosen = new Set(selected.map((bore) => bore.id))
      const surfaces = pending.bores.map((bore) => ({
        ...bore,
        threaded: chosen.has(bore.id),
        pitch: chosen.has(bore.id) && request.pitch > 0.05 ? request.pitch : undefined,
      }))
      // The hole list stays plain: the thread feature now owns the ridges, so
      // a later edge rebuild must not merge a second copy of them.
      const holeFeature = target.holeFeature
        ? { ...target.holeFeature, holes: target.holeFeature.holes.map((hole) => ({ ...hole, threaded: false, pitch: undefined })) }
        : undefined
      updateMesh(target.id, {
        geometry: result.geometry,
        ...(target.holeFeature ? { holeFeature } : {}),
        threadFeature: selected.length
          ? {
            base: base.clone(),
            surfaces,
            ...(request.pitch > 0.05 ? { pitch: request.pitch } : {}),
            standard: request.standard,
          }
          : undefined,
      })
      window.setTimeout(() => requestView('fit'), 120)
      setToast(`${t('ui.solid_done')}: ${t('ui.solid_thread_existing', { defaultValue: 'Thread round surfaces' })}`)
    } catch (error) {
      console.error('SymCad thread failed', error)
      reportError(t('ui.solid_failed'), t('ui.err_thread_mark'))
    }
  }

  /** Open the text dialog on the selected solid, or the only solid present. */
  const openTextOnBody = () => {
    const target = commandBody
    if (!target) { setToast(t('ui.textonbody_need')); return }
    if (selection.kind !== 'mesh') setSelection({ kind: 'mesh', id: target.id })
    setTextTargetId(target.id)
    setTextOnBodyOpen(true)
  }

  /** Emboss or engrave the words into the body and keep its features usable. */
  const applyTextFeature = (options: Omit<TextOnBodyOptions, 'unit'>) => {
    if (!textTarget) return
    try {
      const result = applyTextOnBody(textTarget.geometry, { ...options, unit: meshUnit(textTarget) })
      if (!result.geometry) { setToast(t('app.error')); return }
      void window.symcad?.log?.('Text on body applied', { mode: options.mode, placement: options.placement })
      updateMesh(textTarget.id, {
        geometry: result.geometry,
        // The boolean makes the shape final, so a parametric generator can no
        // longer rebuild it. Hole and edge features keep their lists and take
        // the new geometry as their base.
        generator: undefined,
        ...(textTarget.holeFeature ? { holeFeature: { base: result.geometry, holes: textTarget.holeFeature.holes } } : {}),
        ...(textTarget.edgeFeature ? { edgeFeature: { ...textTarget.edgeFeature, base: result.geometry } } : {}),
        ...(textTarget.solidFeature ? { solidFeature: { ...textTarget.solidFeature, base: result.geometry } } : {}),
      })
      setTextOnBodyOpen(false)
      // The boolean bakes the shape, so a generated part no longer follows its
      // width and height numbers. Say so instead of dropping the link silently.
      setToast(textTarget.generator ? t('ui.textonbody_parametrics') : t('ui.textonbody_done'))
    } catch (error) {
      void window.symcad?.log?.('Text on body failed', {
        error: error instanceof Error ? error.message : String(error),
      })
      setToast(t('app.error'))
    }
  }

  /**
   * An export either lands where the user asked, or the main process already
   * moved it to a writable folder and says where. Never hide that message: the
   * old code showed a bare "failed" toast and lost the file.
   */
  const reportExport = (result: { canceled: boolean; filePath?: string; message?: string }) => {
    if (result.canceled) return
    if (result.message) { setToast(result.message); return }
    const fileName = result.filePath?.split(/[\/]/).pop() ?? ''
    setToast(fileName ? `${t('ui.toast_export_ok')}: ${fileName}` : t('ui.toast_export_ok'))
  }

  const exportMesh = async (kind: 'stl' | 'obj' | 'ply' | 'glb' | '3mf', plane?: PrintPlane, unit: StlUnit = 'mm') => {
    if (!sceneObjects.length) { setToast(t('ui.toast_nothing_to_export')); return }
    // An STL goes to a slicer, so the user picks which face lies on the bed
    // first. Every other format keeps the scene orientation.
    if (kind === 'stl' && !plane) { setStlPlaneOpen(true); return }
    const selectedBody = selection.kind === 'mesh' ? meshes.find((mesh) => mesh.id === selection.id) : undefined
    const name = formatExportName(useAppStore.getState().exportNameTemplate, {
      design: documentName || 'symcad',
      body: selectedBody?.name ?? (meshes.length === 1 ? meshes[0].name : ''),
      metadata: documentMetaRef.current,
    })
    void window.symcad?.log?.('Export requested', { kind, name, objects: sceneObjects.length, plane })
    try {
      if (kind === 'stl') {
        const result = await window.symcad.exportFile({ data: exportStlBase64(sceneObjects, plane, unit), encoding: 'base64', suggestedName: `${name}.stl`, title: t('app.exportStl') })
        if (result.canceled) void window.symcad?.log?.('Export canceled before a folder was chosen', { kind })
        reportExport(result)
      } else if (kind === '3mf') {
        const result = await window.symcad.exportFile({ data: export3mfBase64(sceneObjects), encoding: 'base64', suggestedName: `${name}.3mf`, title: t('ui.action_export_3mf') })
        reportExport(result)
      } else if (kind === 'obj') {
        const result = await window.symcad.exportFile({ data: exportObjText(sceneObjects), encoding: 'utf8', suggestedName: `${name}.obj`, title: t('app.exportObj') })
        reportExport(result)
      } else if (kind === 'glb') {
        const data = await exportGlbBase64(sceneObjects)
        const result = await window.symcad.exportFile({ data, encoding: 'base64', suggestedName: `${name}.glb`, title: t('app.exportGlb') })
        reportExport(result)
      } else {
        const result = await window.symcad.exportFile({ data: exportPlyText(sceneObjects), encoding: 'utf8', suggestedName: `${name}.ply`, title: t('app.exportPly') })
        reportExport(result)
      }
    } catch (error) {
      void window.symcad?.log?.('Export failed in the renderer', { kind, error: error instanceof Error ? error.message : String(error) })
      reportError(t('ui.toast_export_failed'), `${kind.toUpperCase()} · ${fileErrorMessage(error, t)}`.slice(0, 200))
    }
  }

  const screenshot = async () => {
    try {
      const result = await window.symcad.captureWindowShot()
      if (!result.canceled) {
        const name = result.filePath?.split(/[\\/]/).pop() ?? ''
        setToast(`${t('ui.toast_screenshot')}: ${name}${result.message ? ` · ${result.message}` : ''}`)
        return
      }
      if (result.message) { setToast(result.message); return }
    } catch (error) {
      console.warn('SymCad window screenshot failed, falling back to the viewport', error)
    }
    try {
      if (!viewportCanvas) { setToast(t('ui.toast_screenshot_failed')); return }
      const dataUrl = viewportCanvas.toDataURL('image/png')
      const result = await window.symcad.saveScreenshot({ data: dataUrl.slice(dataUrl.indexOf(',') + 1), suggestedName: `${documentName || 'SymCad'}-view.png` })
      if (!result.canceled) setToast(`${t('ui.toast_screenshot')}${result.message ? ` · ${result.message}` : ''}`)
      else if (result.message) setToast(result.message)
    } catch {
      setToast(t('ui.toast_screenshot_failed'))
    }
  }

  const addReferenceImage = async () => {
    try {
      const result = await window.symcad.openImage()
      if (result.canceled || !result.dataUrl) return false
      useToolStore.getState().setReferenceImage(result.dataUrl)
      setTab('design')
      setToast(t('ui.reference_loaded'))
      return true
    } catch {
      setToast(t('ui.toast_import_failed'))
      return false
    }
  }

  const deleteSelectedMesh = () => {
    if (!selectedMesh) { setToast(t('app.noSelection')); return }
    removeMesh(selectedMesh.id)
    setSelection({ kind: 'body' })
    setToast(`${t('ui.props_delete')}: ${selectedMesh.name}`)
  }

  const duplicateSelectedMesh = (mesh: ImportedMesh) => {
    const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `mesh-${Date.now()}`
    addMesh({
      ...mesh,
      id,
      name: `${mesh.name} · ${t('app.copy')}`,
      position: [mesh.position[0] + 0.4, mesh.position[1], mesh.position[2]],
    })
    setSelection({ kind: 'mesh', id })
    setToast(`${t('ui.props_duplicate')}: ${mesh.name}`)
  }

  /** The eye in the browser toolbar shows or hides every object at once. */
  const allObjectsVisible = partVisible && meshes.every((mesh) => mesh.visible)
  const toggleAllVisibility = () => {
    const next = !allObjectsVisible
    setPartVisible(next)
    for (const mesh of meshes) if (mesh.visible !== next) updateMesh(mesh.id, { visible: next })
  }
  const copyCurrent = () => {
    if (selectedMesh) { duplicateSelectedMesh(selectedMesh); return }
    setToast(t('app.noSelection'))
  }

  const combineMeshes = (mode: 'union' | 'cut' | 'intersect') => {
    // Only what the user can see: a hidden helper body used to be swallowed by
    // Combine without appearing anywhere in the scene.
    const list = useMeshStore.getState().meshes.filter((mesh) => mesh.visible)
    const label = t(mode === 'union' ? 'app.booleanUnion' : mode === 'cut' ? 'app.booleanCut' : 'app.booleanIntersect')
    if (list.length < 2) { reportError(`${label}: ${t('ui.boolean_need_two')}`); return }
    try {
      const geometry = booleanMeshes(list, mode)
      if (!geometry) { reportError(`${label}: ${t('ui.boolean_failed')}`); return }
      const mesh = createMeshFromGeometry(label, geometry)
      // Keep a hinge union editable: store the body and the hinge's placement,
      // so the hinge type and screw count can still be changed afterwards.
      const hinge = mode === 'union' && list.length === 2 ? list.find((entry) => entry.generator?.kind === 'hinge') : undefined
      const body = list.find((entry) => entry.generator?.kind !== 'hinge')
      if (hinge?.generator && body) {
        mesh.generator = { kind: 'hinge', params: { ...hinge.generator.params }, meta: { ...(hinge.generator.meta ?? {}) } }
        mesh.assembly = {
          base: bakeGeometry(body),
          position: [...hinge.position] as [number, number, number],
          rotation: [...hinge.rotation] as [number, number, number],
          scale: [...hinge.scale] as [number, number, number],
        }
        if (hinge.labelKey) mesh.labelKey = hinge.labelKey
      }
      // Only the bodies that went into the operation are replaced; hidden or
      // unrelated bodies stay in the scene instead of being wiped with it.
      const rest = useMeshStore.getState().meshes.filter((entry) => !list.includes(entry))
      useMeshStore.getState().setMeshes([...rest, mesh])
      setSelection({ kind: 'mesh', id: mesh.id })
      setToast(`${t('ui.boolean_done')}: ${label}`)
    } catch {
      reportError(label ? `${label}: ${t('ui.boolean_failed')}` : t('ui.boolean_failed'))
    }
  }

  const convertMeshToTree = (mesh: ImportedMesh) => {
    if (!mesh.generator) return
    const tree = featureTreeForGenerator(mesh.generator.kind, mesh.generator.params, mesh.generator.meta ?? {})
    if (!tree) {
      setToast(t('ui.ft_convert_unsupported', { defaultValue: 'This part cannot be converted to a feature tree yet' }))
      return
    }
    try {
      updateMesh(mesh.id, { geometry: rebuildFromFeatures(tree), features: tree, generator: undefined })
      setToast(t('ui.ft_converted', { defaultValue: 'Converted to a feature tree' }))
    } catch (error) {
      console.error('SymCad feature conversion failed', error)
      setToast(t('ui.solid_failed'))
    }
  }

  /** Insert one of the built-in drawing parts into the scene. */
  const insertDrawingPart = (kind: DrawingPartKind) => {
    try {
      const label = t(`ui.drawing_${kind}`)
      const ops = kind === 'flywheelHousing' ? FEATURE_TREE_PRESETS.find((preset) => preset.kind === 'housing')!.build()
        : kind === 'supportBracket' ? FEATURE_TREE_PRESETS.find((preset) => preset.kind === 'bracket')!.build()
          : kind === 'electronicsEnclosure' ? FEATURE_TREE_PRESETS.find((preset) => preset.kind === 'enclosure')!.build()
            : pulleyTreeFeatures(kind === 'vBeltPulley' ? 'v3' : 'v5')
      const mesh = createImportedMesh(label, rebuildFromFeatures(ops))
      addMesh({ ...mesh, features: ops, labelKey: `ui.drawing_${kind}` })
      setPartVisible(false)
      setSelection({ kind: 'mesh', id: mesh.id })
      setLibraryOpen(false)
      setToast(`${t('ui.library_insert')}: ${label}`)
      window.setTimeout(() => requestView('fit'), 160)
    } catch (error) {
      console.error('SymCad drawing part failed', error)
      setToast(t('ui.toast_import_failed'))
    }
  }

  const insertGearPreset = (kind: GearPresetKind) => {
    try {
      const label = t(`ui.gear_preset_${kind}`)
      const ops = gearTreeFeatures(kind)
      const mesh = createImportedMesh(label, rebuildFromFeatures(ops))
      addMesh({ ...mesh, features: ops, labelKey: `ui.gear_preset_${kind}` })
      setPartVisible(false)
      setSelection({ kind: 'mesh', id: mesh.id })
      setLibraryOpen(false)
      setToast(`${t('ui.library_insert')}: ${label}`)
      window.setTimeout(() => requestView('fit'), 160)
    } catch (error) {
      console.error('SymCad gear preset failed', error)
      setToast(t('ui.toast_import_failed'))
    }
  }

  const insertPulleyPreset = (kind: PulleyPresetKind) => {
    try {
      const label = t(`ui.pulley_preset_${kind}`)
      const ops = pulleyTreeFeatures(kind)
      const mesh = createImportedMesh(label, rebuildFromFeatures(ops))
      addMesh({ ...mesh, features: ops, labelKey: `ui.pulley_preset_${kind}` })
      setPartVisible(false)
      setSelection({ kind: 'mesh', id: mesh.id })
      setLibraryOpen(false)
      setToast(`${t('ui.library_insert')}: ${label}`)
      window.setTimeout(() => requestView('fit'), 160)
    } catch (error) {
      console.error('SymCad pulley preset failed', error)
      setToast(t('ui.toast_import_failed'))
    }
  }

  const applyFeatureTree = (target: ImportedMesh, ops: FeatureOp[]) => {
    try {
      updateMesh(target.id, { geometry: rebuildFromFeatures(ops), features: ops })
      setToast(`${t('ui.ft_rebuilt', { defaultValue: 'Feature tree rebuilt' })}: ${ops.filter((op) => op.enabled !== false).length}`)
    } catch (error) {
      console.error('SymCad feature tree failed', error)
      setToast(t('ui.solid_failed'))
    }
  }

  const insertFeatureTreePreset = (kind: FeatureTreePreset) => {
    try {
      const preset = FEATURE_TREE_PRESETS.find((entry) => entry.kind === kind)
      if (!preset) return
      const label = t(preset.labelKey)
      const ops = preset.build()
      const mesh = createImportedMesh(label, rebuildFromFeatures(ops))
      addMesh({ ...mesh, features: ops, labelKey: preset.labelKey, ...(kind === 'truckParam' ? { color: '#c2a878' } : {}) })
      setPartVisible(false)
      setSelection({ kind: 'mesh', id: mesh.id })
      setLibraryOpen(false)
      setToast(`${t('ui.library_insert')}: ${label}`)
      window.setTimeout(() => requestView('fit'), 160)
    } catch (error) {
      console.error('SymCad feature tree preset failed', error)
      setToast(t('ui.toast_import_failed'))
    }
  }

  const insertTruckModel = async () => {
    const pieces = [
      { key: 'truck-body', file: 'body', label: 'ui.ft_truck_body' },
      { key: 'truck-wheel-0', file: 'wheel-0', label: 'ui.ft_truck_wheel' },
      { key: 'truck-wheel-1', file: 'wheel-1', label: 'ui.ft_truck_wheel' },
      { key: 'truck-wheel-2', file: 'wheel-2', label: 'ui.ft_truck_wheel' },
      { key: 'truck-wheel-3', file: 'wheel-3', label: 'ui.ft_truck_wheel' },
      { key: 'truck-antennas', file: 'antennas', label: 'ui.ft_truck_antennas' },
    ]
    let completed = 0
    setToast('')
    try {
      const scale = 620 / 34765
      const tx = -8352 * scale
      const tz = 17382.5 * scale
      const ops: FeatureOp[] = new Array(pieces.length)
      // Load one part at a time so the progress window can count the finished
      // parts and the existing files are reused when the user retries.
      for (const [index, piece] of pieces.entries()) {
        setTruckLoad({ loaded: index, total: pieces.length, error: null })
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0))
        const result = await window.symcad.loadTutorialModel(piece.file)
        if (!result.ok || !result.dataBase64) throw new Error(result.error || 'download-failed')
        const geometry = await parseMeshFileAsync(`${piece.file}.stl`, fromBase64(result.dataBase64))
        // parseMeshFileAsync already stands the Z-up STL upright; the file uses
        // arbitrary units, so every piece gets the same scale and shift to keep
        // the split parts lined up exactly.
        geometry.scale(scale, scale, scale)
        geometry.translate(tx, 0, tz)
        geometry.computeBoundingBox()
        geometry.computeBoundingSphere()
        registerImportedModel(piece.key, geometry)
        const op = importedModelFeature(piece.key)
        op.label = piece.label
        ops[index] = op
        completed = index + 1
        setTruckLoad({ loaded: completed, total: pieces.length, error: null })
      }
      const label = t('ui.ft_preset_truck', { defaultValue: 'Oshkosh M-ATV (STL, 1:10)' })
      const mesh = createImportedMesh(label, rebuildFromFeatures(ops))
      addMesh({ ...mesh, features: ops })
      setPartVisible(false)
      setSelection({ kind: 'mesh', id: mesh.id })
      setLibraryOpen(false)
      setTruckLoad(null)
      setToast(`${t('ui.library_insert')}: ${label}`)
      window.setTimeout(() => requestView('fit'), 200)
    } catch (error) {
      console.error('SymCad truck import failed', error)
      setTruckLoad({ loaded: completed, total: pieces.length, error: t('ui.ft_load_failed') })
    }
  }

  /** Apply one recognized-feature edit and rebuild from the untouched base. */
  const editRecognition = (mutate: (recognition: MeshRecognition) => void) => {
    const target = selectedMesh
    if (!target?.recognition) return
    const thicknessBefore = target.recognition.plate.thickness
    const next: MeshRecognition = {
      ...target.recognition,
      plate: { ...target.recognition.plate },
      features: target.recognition.features.map((feature) => ({ ...feature })),
    }
    mutate(next)
    const centreX = (next.plate.minX + next.plate.maxX) / 2
    const centreZ = (next.plate.minZ + next.plate.maxZ) / 2
    // The plate cannot shrink past its outermost bore, or the wall would be
    // cut away from the geometry that holds it.
    const neededWidth = Math.max(10, ...next.features.map((feature) => 2 * (Math.abs(feature.x - centreX) + feature.diameter / 2) + 1))
    const neededDepth = Math.max(10, ...next.features.map((feature) => 2 * (Math.abs(feature.z - centreZ) + feature.diameter / 2) + 1))
    next.plate.width = Math.max(neededWidth, Math.min(10000, next.plate.width))
    next.plate.depth = Math.max(neededDepth, Math.min(10000, next.plate.depth))
    next.plate.thickness = Math.max(0.5, Math.min(10000, next.plate.thickness))
    for (const feature of next.features) {
      feature.diameter = Math.max(1, Math.min(Math.min(next.plate.width, next.plate.depth) * 0.9, feature.diameter))
      if (!feature.through) feature.depth = Math.max(0.5, Math.min(feature.top - next.plate.minY - 0.5, feature.depth))
    }
    // The thickness grows down from the plate top; lift the body by the same
    // amount so the part keeps standing on the bed.
    const lift = (next.plate.thickness - thicknessBefore) * target.scale[1]
    const rebuilt = rebuildRecognized(next)
    const modelOp = target.features?.find((op) => op.kind === 'importedBase' && op.model)
    const nextFeatures = modelOp?.model ? updateImportedFeatureGeometry(target.features, modelOp.model, rebuilt) : target.features
    updateMesh(target.id, {
      geometry: rebuilt,
      recognition: next,
      ...(nextFeatures && nextFeatures !== target.features ? { features: nextFeatures } : {}),
      ...(Math.abs(lift) > 1e-6 ? { position: [target.position[0], target.position[1] + lift, target.position[2]] as [number, number, number] } : {}),
    })
  }

  const requireMesh = () => {
    if (selectedMesh) return selectedMesh
    setToast(t('ui.pb_need_mesh', { defaultValue: 'Select a mesh first' }))
    return null
  }

  const cloneMesh = (source: ImportedMesh, patch: Partial<ImportedMesh>, suffix: string) => {
    const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `mesh-${Date.now()}-${Math.random()}`
    addMesh({ ...source, ...patch, id, name: `${source.name} ${suffix}` })
    return id
  }

  /** Ask for the cutting plane; a body cannot guess where the user wants it. */
  const splitSelectedMesh = () => {
    const source = requireMesh()
    if (!source) return
    useSplitStore.getState().open(source.id)
  }

  /** Cut the chosen mesh at the plane from the dialog. */
  const applySplitMesh = (axis: 'x' | 'y' | 'z', ratio: number) => {
    const splitState = useSplitStore.getState()
    const sourceId = splitState.meshId
    // Each half moves away from the cut plane by this distance (mm), so the
    // two parts are visible at once instead of looking like one whole body.
    const offset = [...splitState.offset] as [number, number, number]
    const source = useMeshStore.getState().meshes.find((mesh) => mesh.id === sourceId)
    splitState.close()
    // The source can disappear while the panel is open (delete, undo). Never
    // cut whatever happens to be selected instead.
    if (!source) return
    // Cutting a dense STL takes seconds. Show the progress note first, so the
    // window does not look frozen while the boolean runs.
    setHeavyJob(t('ui.solid_calculating', { defaultValue: 'Calculating…' }))
    window.setTimeout(() => {
      try {
        const halves = splitMeshGeometry(source, axis, ratio)
        if (!halves) { setToast(t('ui.split_failed', { defaultValue: 'Could not split this body' })); return }
        const shift: [number, number, number] = [
          offset[0] / sceneMillimetres,
          offset[1] / sceneMillimetres,
          offset[2] / sceneMillimetres,
        ]
        const cut = halves.map((geometry, index) => {
          const side = index === 0 ? -1 : 1
          return attachImportedTree({
            ...createMeshFromGeometry(`${source.name} ${index === 0 ? 'A' : 'B'}`, geometry),
            position: [side * shift[0], side * shift[1], side * shift[2]] as [number, number, number],
            ...(source.color ? { color: source.color } : {}),
            ...(source.material ? { material: source.material } : {}),
          })
        })
        const rest = useMeshStore.getState().meshes.filter((mesh) => mesh.id !== source.id)
        useMeshStore.getState().setMeshes([...rest, ...cut])
        // The demo mounting plate must never stay visible over a cut body; its
        // 84 x 12 x 62 mm size would be read as the size of the cut halves.
        setPartVisible(false)
        setSelection({ kind: 'mesh', id: cut[0].id })
        setToast(`${t('ui.split_done', { defaultValue: 'Body split into two' })}: ${source.name}`)
      } catch (error) {
        console.warn('SymCad mesh split failed', error)
        setToast(t('ui.split_failed', { defaultValue: 'Could not split this body' }))
      } finally {
        setHeavyJob(null)
      }
    }, 60)
  }

  /**
   * Break an imported STL into the separate bodies it contains: every group of
   * triangles that does not share a vertex with the rest becomes its own mesh,
   * so each tree or part can be moved, recoloured and cut on its own.
   */
  const splitMeshParts = () => {
    const source = requireMesh()
    if (!source) return
    try {
      const parts = splitGeometryIntoParts(source.geometry)
      if (parts.length < 2) {
        // No loose parts: the body is one fused mesh. Open the cutting dialog;
        // its note explains that the user must choose a cutting plane.
        useSplitStore.getState().open(source.id)
        return
      }
      const created = parts.map((geometry, index) => attachImportedTree({
        ...createMeshFromGeometry(`${source.name} ${index + 1}`, geometry),
        position: [...source.position] as [number, number, number],
        rotation: [...source.rotation] as [number, number, number],
        scale: [...source.scale] as [number, number, number],
        ...(source.color ? { color: source.color } : {}),
        ...(source.material ? { material: source.material } : {}),
      }))
      const rest = useMeshStore.getState().meshes.filter((mesh) => mesh.id !== source.id)
      useMeshStore.getState().setMeshes([...rest, ...created])
      setSelection({ kind: 'mesh', id: created[0].id })
      setToast(t('ui.split_parts_done', {
        count: created.length,
        defaultValue: `Model split into ${created.length} parts`,
      }))
    } catch (error) {
      console.warn('SymCad mesh part split failed', error)
      setToast(t('ui.split_parts_failed', { defaultValue: 'Could not split this model into parts' }))
    }
  }

  /** Drop the selected body onto the floor (Y = 0) and centre it on X/Z. */
  const groundSelectedMesh = () => {
    const source = requireMesh()
    if (!source) return
    if (!source.geometry.boundingBox) source.geometry.computeBoundingBox()
    const box = source.geometry.boundingBox
    if (!box) { setToast(t('ui.ground_failed', { defaultValue: 'Could not ground this body' })); return }
    updateMesh(source.id, { position: groundPlacement(box, source.scale, source.position) })
    setToast(t('ui.ground_done', { defaultValue: 'Body grounded on the floor' }))
  }

  const patternMeshes = (mode: PatternMode) => {
    setPatternCount(String(useAppStore.getState()[PATTERN_COUNT_KEYS[mode]]))
    // One click on a number builds the copies straight under the ribbon button,
    // with no extra full-screen dialog or "Create" step.
    const button = document.querySelector(`[data-command="${PATTERN_COMMANDS[mode]}"]`)
    const rect = button?.getBoundingClientRect()
    setPatternAnchor(rect
      ? { left: Math.min(Math.max(8, rect.left), window.innerWidth - 300), top: rect.bottom + 8 }
      : { left: Math.max(8, window.innerWidth / 2 - 140), top: 120 })
    setPatternPrompt(mode)
  }

  /** Build the copies after the count dialog confirmed. */
  const createPatternCopies = (mode: PatternMode, total: number) => {
    const source = requireMesh()
    if (!source) return
    if (!source.geometry.boundingBox) source.geometry.computeBoundingBox()
    const box = source.geometry.boundingBox
    const sizeX = ((box?.max.x ?? 40) - (box?.min.x ?? 0)) * Math.abs(source.scale[0])
    const sizeZ = ((box?.max.z ?? 40) - (box?.min.z ?? 0)) * Math.abs(source.scale[2])
    // `total` includes the original at position zero.
    const copies = Math.max(2, Math.min(999, Math.round(total)))
    let created = 0
    if (mode === 'mirror') {
      // Reflecting a body gives an exact footprint, but the row must measure
      // the *world* X extent: a part rotated about Y is wider along X than its
      // local box, which used to make the copies overlap.
      const extent = box
        ? worldXBounds(box, source.scale, source.rotation, source.position)
        : { min: source.position[0] - 0.5, max: source.position[0] + 0.5 }
      for (const [index, x] of mirrorRowCentres(extent.min, extent.max, source.position[0], copies, 2 / sceneMillimetres).entries()) {
        // Every copy is the source reflected across the boundary just left of
        // the previous body. Reflecting about the body's own centre would put
        // the copy straight on top of it.
        cloneMesh(source, {
          position: [x, source.position[1], source.position[2]],
          scale: [-source.scale[0], source.scale[1], source.scale[2]],
          rotation: [source.rotation[0], -source.rotation[1], -source.rotation[2]],
        }, `· M${index + 1}`)
        created += 1
      }
    } else if (mode === 'linear') {
      for (let index = 1; index < copies; index += 1) {
        cloneMesh(source, { position: [source.position[0] + index * (sizeX + 2), source.position[1], source.position[2]] }, `· ${index + 1}`)
        created += 1
      }
    } else {
      const radius = Math.max(2, Math.max(sizeX, sizeZ) * 1.4)
      const baseAngle = source.rotation[1]
      for (let index = 1; index < copies; index += 1) {
        const angle = (index / copies) * Math.PI * 2
        cloneMesh(source, {
          position: [source.position[0] + Math.cos(angle) * radius, source.position[1], source.position[2] + Math.sin(angle) * radius],
          rotation: [source.rotation[0], baseAngle + (angle * 180) / Math.PI, source.rotation[2]],
        }, `· ${index + 1}`)
        created += 1
      }
    }
    setToast(t('ui.pb_pattern_done', { count: created, defaultValue: `Pattern created: ${created} copies` }))
  }

  /** Validate the typed count, remember it per pattern kind, build the copies. */
  const commitPatternCount = (mode: PatternMode, total: number) => {
    if (!Number.isFinite(total) || total < 2) {
      setToast(t('ui.pattern_count_min', { defaultValue: 'Vismaz 2 kopijas' }))
      return
    }
    const rounded = Math.min(999, Math.round(total))
    useAppStore.getState().set(PATTERN_COUNT_KEYS[mode], rounded)
    setPatternPrompt(null)
    createPatternCopies(mode, rounded)
  }

  const explodeMeshes = () => {
    const list = useMeshStore.getState().meshes
    if (!list.length) { setToast(t('ui.pb_need_mesh', { defaultValue: 'Select a mesh first' })); return }
    if (explodeAnimRef.current !== null) { cancelAnimationFrame(explodeAnimRef.current); explodeAnimRef.current = null }
    const spread = 3
    const targets = list.map((mesh, index) => {
      const offset = (index - (list.length - 1) / 2) * spread
      return {
        id: mesh.id,
        from: mesh.position,
        to: [mesh.position[0] + offset, mesh.position[1], mesh.position[2]] as [number, number, number],
      }
    })
    const done = () => setToast(t('ui.pb_explode_done', { defaultValue: 'Exploded view applied' }))
    if (!useAppStore.getState().animations) {
      for (const target of targets) updateMesh(target.id, { position: target.to })
      done()
      return
    }
    const startedAt = performance.now()
    const duration = 650
    const step = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration)
      const eased = 1 - (1 - progress) ** 3
      for (const target of targets) {
        updateMesh(target.id, {
          position: [
            target.from[0] + (target.to[0] - target.from[0]) * eased,
            target.from[1],
            target.from[2],
          ],
        })
      }
      if (progress < 1) explodeAnimRef.current = requestAnimationFrame(step)
      else { explodeAnimRef.current = null; done() }
    }
    explodeAnimRef.current = requestAnimationFrame(step)
  }

  const checkInterference = () => {
    const list = useMeshStore.getState().meshes
    if (list.length < 1) { setToast(t('ui.pb_need_mesh', { defaultValue: 'Select a mesh first' })); return }
    const boxes = list.map((mesh) => {
      const geometry = mesh.geometry.clone()
      geometry.computeBoundingBox()
      const box = geometry.boundingBox!
      const radius = Math.max(Math.abs(mesh.scale[0]), Math.abs(mesh.scale[2]))
      return {
        name: mesh.name,
        min: [mesh.position[0] + box.min.x * mesh.scale[0], mesh.position[1] + box.min.y * mesh.scale[1], mesh.position[2] + box.min.z * mesh.scale[2]] as [number, number, number],
        max: [mesh.position[0] + box.max.x * mesh.scale[0], mesh.position[1] + box.max.y * mesh.scale[1], mesh.position[2] + box.max.z * mesh.scale[2]] as [number, number, number],
        radius,
      }
    })
    const hits: string[] = []
    for (let first = 0; first < boxes.length; first += 1) {
      for (let second = first + 1; second < boxes.length; second += 1) {
        const a = boxes[first]
        const b = boxes[second]
        const overlaps = a.min[0] <= b.max[0] && a.max[0] >= b.min[0]
          && a.min[1] <= b.max[1] && a.max[1] >= b.min[1]
          && a.min[2] <= b.max[2] && a.max[2] >= b.min[2]
        if (overlaps) hits.push(`${a.name} ↔ ${b.name}`)
      }
    }
    setToast(hits.length
      ? t('ui.pb_interference_found', { pairs: hits.join(', '), defaultValue: `Interference: ${hits.join(', ')}` })
      : t('ui.pb_interference_none', { defaultValue: 'No interference between meshes' }))
  }

  const addDatum = (kind: 'axis' | 'point' | 'plane') => {
    if (kind === 'plane') {
      // A new sketch plane sits on top of the selected solid, so the next profile
      // can be drawn and extruded above it (a box on top of a box). Switching
      // the ribbon tab clears the selection, so fall back to the last part.
      const target = selectedMesh ?? meshes[meshes.length - 1]
      const top = target ? partTopMillimetres(target) : 0
      const state = useSketchStore.getState()
      // Elements of an open sketch belong to the old plane. Save that sketch in
      // the tree and start a new, empty one on the new plane.
      const carryOver = state.active && (state.entities.length > 0 || state.dimensions.length > 0)
      if (carryOver) state.close()
      state.open('select', 'xz')
      state.setOffset(top)
      setToast(carryOver
        ? t('ui.pb_sketch_saved_plane', { height: top, defaultValue: `Sketch saved; new plane ${top} mm above the part` })
        : t('ui.pb_sketch_plane_added', { height: top, defaultValue: `Sketch plane ${top} mm above the part` }))
      return
    }
    try {
      const labelKey = kind === 'axis' ? 'ui.pb_datum_axis' : 'ui.pb_datum_point'
      const defaultLabel = kind === 'axis' ? 'Axis' : 'Point'
      const label = t(labelKey, { defaultValue: defaultLabel })
      const partKind = kind === 'axis' ? 'cylinder' as const : 'sphere' as const
      const params: Record<string, number> = kind === 'axis' ? { diameter: 1, height: 60 } : { diameter: 3 }
      const geometry = buildGeneratedPart(partKind, params)
      const mesh = createImportedMesh(`${label}.stl`, geometry)
      mesh.generator = { kind: partKind, params: { ...params } }
      addMesh(mesh)
      setSelection({ kind: 'mesh', id: mesh.id })
      window.setTimeout(() => requestView('fit'), 120)
      setToast(`${t('ui.pb_datum_added', { defaultValue: 'Construction geometry added' })}: ${label}`)
    } catch (error) {
      setToast(t('ui.toast_import_failed'))
      console.warn('SymCad datum failed', error)
    }
  }

  const repairMesh = () => {
    const target = requireMesh()
    if (!target) return
    try {
      const source = target.geometry.clone()
      source.deleteAttribute('normal')
      source.deleteAttribute('uv')
      const welded = mergeVertices(source)
      welded.computeVertexNormals()
      welded.computeBoundingBox()
      welded.computeBoundingSphere()
      const before = target.geometry.getAttribute('position')?.count ?? 0
      const after = welded.getAttribute('position')?.count ?? 0
      updateMesh(target.id, { geometry: welded })
      setToast(t('ui.pb_repair_done', { before, after, defaultValue: `Mesh repaired: ${before} → ${after} vertices` }))
    } catch (error) {
      console.warn('SymCad mesh repair failed', error)
      setToast(t('ui.pb_repair_failed', { defaultValue: 'Mesh repair failed' }))
    }
  }

  const recogniseFeatures = () => {
    const target = requireMesh()
    if (!target) return
    if (!target.geometry.boundingBox) target.geometry.computeBoundingBox()
    const box = target.geometry.boundingBox
    const factor = millimetersPerUnit[store.measurementUnit]
    const size = [
      ((box?.max.x ?? 0) - (box?.min.x ?? 0)) * Math.abs(target.scale[0]) * sceneMillimetres / factor,
      ((box?.max.y ?? 0) - (box?.min.y ?? 0)) * Math.abs(target.scale[1]) * sceneMillimetres / factor,
      ((box?.max.z ?? 0) - (box?.min.z ?? 0)) * Math.abs(target.scale[2]) * sceneMillimetres / factor,
    ].map((value) => value.toFixed(store.decimals))
    const triangles = Math.round((target.geometry.getAttribute('position')?.count ?? 0) / 3)
    setToast(t('ui.pb_recognise_done', {
      size: `${size[0]} × ${size[1]} × ${size[2]} ${store.measurementUnit}`,
      triangles,
      defaultValue: `Recognised: ${size[0]} × ${size[1]} × ${size[2]} ${store.measurementUnit} · ${triangles} triangles`,
    }))
  }

  const toggleSection = () => {
    const next = !useAppStore.getState().sectionEnabled
    useAppStore.getState().set('sectionEnabled', next)
  }

  const toggleBreakView = () => {
    const tools = useToolStore.getState()
    const next = !tools.breakViewEnabled
    tools.setBreakViewEnabled(next)
    setToast(t(next ? 'ui.break_view_on' : 'ui.break_view_off'))
  }

  const startMeasure = (mode: MeasureMode) => {
    if (tool === 'measure' && measureMode === mode) { setTool('orbit'); return }
    setMeasureMode(mode)
  }
  const toggleMeasure = () => startMeasure('distance')

  /** Zoom the open sketch first, the 3D camera otherwise. */
  const zoomViewportOrSketch = (kind: 'zoomIn' | 'zoomOut') => {
    const sketch = useSketchStore.getState()
    if (sketch.active) { sketch.zoomAction(kind === 'zoomIn' ? 1 : -1); return }
    requestView(kind)
  }

  const openAdvanced = (tabKey?: string) => {
    setAdvancedTab(tabKey ?? null)
    setAdvancedOpen(true)
  }

  const openManufacturing = (tabKey?: string) => {
    setManufacturingTab(tabKey ?? null)
    setManufacturingOpen(true)
  }

  const addGeometryToScene = (
    name: string,
    geometry: BufferGeometry,
    appearance?: { color?: string; material?: string },
    placement?: { keepPlacement?: boolean },
  ): string => {
    const mesh = createImportedMesh(name, geometry, placement)
    if (appearance) {
      if (appearance.color) mesh.color = appearance.color
      if (appearance.material) mesh.material = appearance.material
    }
    addMesh(mesh)
    setSelection({ kind: 'mesh', id: mesh.id })
    // Frame the new body: a machined panel or an imported exchange body must be
    // visible immediately, not hidden behind the previous camera.
    requestView('fit')
    return mesh.id
  }

  const applyFeatureOperations = (meshId: string, ops: FeatureOp[]) => {
    updateMesh(meshId, { geometry: rebuildFromFeatures(ops), features: ops, generator: undefined })
  }

  const applyConfigurationToMesh = (meshId: string, configuration: PartConfiguration) => {
    const mesh = meshes.find((entry) => entry.id === meshId)
    if (!mesh) return
    if (mesh.features?.length) {
      const ops = configurationOps(mesh.features, configuration)
      updateMesh(meshId, { geometry: rebuildFromFeatures(ops), features: ops })
      return
    }
    if (mesh.generator) {
      updateMesh(meshId, {
        geometry: buildGeneratedPart(mesh.generator.kind as GeneratedPartKind, configuration.params, configuration.meta ?? {}),
        generator: { kind: mesh.generator.kind, params: { ...configuration.params }, meta: { ...(configuration.meta ?? {}) } },
      })
    }
  }

  const restoreFromHistory = (contents: string) => {
    try {
      adoptDocument(contents)
      setAdvancedOpen(false)
      setToast(t('ui.adv_hist_restored', { defaultValue: 'Versija atjaunota' }))
    } catch (error) {
      reportError(documentErrorMessage(error), t('app.open'))
    }
  }

  const applyMotionPoses = (poses: Array<{ id: string; rotation: [number, number, number]; position: [number, number, number] }>) => {
    for (const pose of poses) updateMesh(pose.id, { rotation: pose.rotation, position: pose.position })
  }

  const importExchangeFile = async (kind: 'step' | 'iges') => {
    try {
      const result = await window.symcad.openMeshFile()
      if (result.canceled || !result.dataBase64) return
      const name = result.fileName || (kind === 'step' ? 'model.step' : 'model.iges')
      const text = new TextDecoder().decode(fromBase64(result.dataBase64))
      const imported = kind === 'step' ? importStep(text) : importIges(text)
      const mesh = createImportedMesh(name, imported.geometry, { centerOnBed: true })
      addMesh(mesh)
      setSelection({ kind: 'mesh', id: mesh.id })
      setToast(t('ui.adv_import_done', { defaultValue: 'Modelis importēts' }))
    } catch (error) {
      // A malformed user file is an expected input error: show it as a toast
      // and keep the console clean (the browser audit treats error logs as bugs).
      console.warn('SymCad exchange import failed', error)
      reportError(`${t('ui.adv_export_failed', { defaultValue: 'Eksports neizdevās' })}: ${fileErrorMessage(error, t)}`)
    }
  }

  const applySolidColorAll = (color: string) => {
    for (const mesh of meshes) updateMesh(mesh.id, { color })
  }
  const applySolidColorBody = (id: string, color: string) => updateMesh(id, { color })
  /** Rebuild every parametric body whose inputs are driven by named parameters. */
  const applyDocumentParameters = (values: Record<string, number>) => {
    const names = new Set<string>()
    let updated = 0
    for (const mesh of useMeshStore.getState().meshes) {
      try {
        const result = buildMeshWithParameters(mesh, values)
        if (!result) continue
        updateMesh(mesh.id, {
          geometry: result.geometry,
          ...(result.generator
            ? { generator: result.generator, edgeFeature: undefined, holeFeature: undefined, threadFeature: undefined }
            : {}),
          ...(result.features ? { features: result.features, generator: undefined } : {}),
        })
        for (const name of result.applied) names.add(name)
        updated += 1
      } catch (error) {
        console.warn('SymCad parameter rebuild failed', mesh.name, error)
      }
    }
    return { meshes: updated, names: [...names] }
  }
  const resetSolidColors = () => {
    for (const mesh of meshes) updateMesh(mesh.id, { color: undefined })
  }

  /** Mirror the selected component across the plane through the origin. */
  const mirrorSelectedComponent = (axis: AssemblyAxis) => {
    const source = requireMesh()
    if (!source) { setToast(t('ui.asm_need_selection')); return }
    const transform = mirrorTransform(source, axis)
    const id = cloneMesh(source, {
      ...transform,
      // The copy keeps flexibility, but not the old subassembly or mate link.
      assemblyInfo: source.assemblyInfo?.flexible ? { flexible: true } : {},
    }, t('ui.asm_mirror_suffix'))
    setSelection({ kind: 'mesh', id })
    setAssemblyDialog(null)
    setToast(t('ui.asm_mirror_done', { name: meshLabel(source, t) }))
  }

  /** Snap the selected component to the nearest visible component. */
  const applyMagneticMate = () => {
    const source = selectedMesh
    if (!source) { setToast(t('ui.asm_need_selection')); return }
    const snap = magneticSnap(source, meshes.filter((mesh) => mesh.id !== source.id && mesh.visible))
    if (!snap) { setToast(t('ui.asm_magnetic_no_target')); return }
    const target = meshes.find((mesh) => mesh.id === snap.targetId)
    updateMesh(source.id, {
      position: snap.position,
      assemblyInfo: { ...(source.assemblyInfo ?? {}), magnetic: { targetId: snap.targetId, axis: snap.axis } },
    })
    useToolStore.getState().setMateMode(true)
    setToast(t('ui.asm_magnetic_done', { target: target ? meshLabel(target, t) : '' }))
  }

  /** Toggle the selected component (or its whole subassembly) rigid / flexible. */
  const toggleFlexibleComponent = () => {
    const source = selectedMesh
    if (!source) { setToast(t('ui.asm_need_selection')); return }
    const subId = source.assemblyInfo?.subassembly?.id
    const targets = subId ? meshes.filter((mesh) => mesh.assemblyInfo?.subassembly?.id === subId) : [source]
    const next = !source.assemblyInfo?.flexible
    for (const mesh of targets) {
      updateMesh(mesh.id, { assemblyInfo: { ...(mesh.assemblyInfo ?? {}), flexible: next } })
    }
    setToast(t(next ? 'ui.asm_flexible_on' : 'ui.asm_flexible_off', { name: meshLabel(source, t) }))
  }

  /** Enter or leave mate mode, where Alt hides the hovered or selected face. */
  const toggleAltFaceMode = () => {
    const state = useToolStore.getState()
    const next = !state.mateMode
    state.setMateMode(next)
    setToast(t(next ? 'ui.asm_magnetic_mode' : 'ui.asm_magnetic_exit'))
  }

  const formSubassembly = (name: string, ids: string[]) => {
    const chosen = meshes.filter((mesh) => ids.includes(mesh.id))
    if (!chosen.length) { setToast(t('ui.asm_sub_select')); return }
    const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `sub-${Date.now()}`
    const label = name.trim() || t('ui.asm_sub_default_name', { n: 1 })
    for (const mesh of chosen) {
      updateMesh(mesh.id, { assemblyInfo: { ...(mesh.assemblyInfo ?? {}), subassembly: { id, name: label } } })
    }
    setAssemblyDialog(null)
    setSelection({ kind: 'mesh', id: chosen[0].id })
    setToast(t('ui.asm_sub_formed', { name: label, count: chosen.length }))
  }

  /** Apply one surface tool to the selected body and close the dialog on success. */
  const applySurfaceTool = (params: SurfaceOpParams) => {
    const source = selectedMesh
    const kind = surfaceTool
    if (!source || !kind) { setToast(t('ui.srf_need_selection')); return }
    try {
      const geometry = applySurfaceOp(source.geometry, kind, params)
      updateMesh(source.id, { geometry })
      setSurfaceTool(null)
      setToast(t(SURFACE_DONE_KEYS[kind]))
    } catch {
      setToast(t('ui.srf_failed'))
    }
  }

  /** Apply Vent or Tab and Slot to the selected body (and the slot target body). */
  const applySheetTool = (params: SheetApplyParams) => {
    const source = selectedMesh
    if (!source) { setToast(t('ui.sht_need_selection')); return }
    try {
      if (params.kind === 'vent') {
        const geometry = cutVent(source.geometry, params)
        updateMesh(source.id, { geometry })
        setToast(t('ui.sht_vent_done'))
      } else {
        const target = params.targetId ? meshes.find((mesh) => mesh.id === params.targetId && mesh.id !== source.id) ?? null : null
        const result = applyTabAndSlot({
          tabGeometry: source.geometry,
          tabFrame: { position: source.position, scale: source.scale },
          slotGeometry: target?.geometry ?? null,
          slotFrame: target ? { position: target.position, scale: target.scale } : null,
          params,
        })
        updateMesh(source.id, { geometry: result.tab })
        if (target && result.slot) updateMesh(target.id, { geometry: result.slot })
        setToast(t('ui.sht_tabs_done'))
      }
      setSheetTool(null)
    } catch {
      setToast(t('ui.sht_failed'))
    }
  }

  /** Rename a subassembly on every component that belongs to it. */
  const renameSubassembly = (id: string, name: string) => {
    const trimmed = name.trim()
    if (!trimmed) return
    for (const mesh of meshes) {
      const subassembly = mesh.assemblyInfo?.subassembly
      if (!subassembly || subassembly.id !== id) continue
      updateMesh(mesh.id, { assemblyInfo: { ...(mesh.assemblyInfo ?? {}), subassembly: { ...subassembly, name: trimmed } } })
    }
  }

  /** Move one component into a subassembly, or to the root when `groupId` is null. */
  const moveComponentToSubassembly = (meshId: string, groupId: string | null) => {
    const mesh = meshes.find((entry) => entry.id === meshId)
    if (!mesh) return
    if (!groupId) {
      updateMesh(mesh.id, { assemblyInfo: withoutSubassembly(mesh.assemblyInfo) })
      return
    }
    const target = meshes.find((entry) => entry.assemblyInfo?.subassembly?.id === groupId)?.assemblyInfo?.subassembly
    if (!target) return
    const source = mesh.assemblyInfo?.subassembly
    if (source?.id === groupId) return
    updateMesh(mesh.id, { assemblyInfo: { ...(mesh.assemblyInfo ?? {}), subassembly: { ...target } } })
    if (!source) return
    // When the last member leaves a group, its nested groups move up one level
    // instead of pointing at an id that no longer exists.
    const remaining = meshes.some((entry) => entry.id !== meshId && entry.assemblyInfo?.subassembly?.id === source.id)
    if (remaining) return
    for (const other of meshes) {
      const subassembly = other.assemblyInfo?.subassembly
      if (!subassembly || subassembly.parentId !== source.id) continue
      const next = withAssemblyParent(subassembly, source.parentId ?? null)
      updateMesh(other.id, { assemblyInfo: { ...(other.assemblyInfo ?? {}), subassembly: next } })
    }
  }

  /** Nest one subassembly inside another, or move it to the root when `parentId` is null. */
  const moveSubassemblyToParent = (groupId: string, parentId: string | null) => {
    if (parentId === groupId) return
    if (parentId && isDescendantGroup(meshes, groupId, parentId)) {
      setToast(t('ui.asm_sub_select'))
      return
    }
    for (const mesh of meshes) {
      const subassembly = mesh.assemblyInfo?.subassembly
      if (!subassembly || subassembly.id !== groupId) continue
      const next = withAssemblyParent(subassembly, parentId)
      updateMesh(mesh.id, { assemblyInfo: { ...(mesh.assemblyInfo ?? {}), subassembly: next } })
    }
  }

  const dissolveSubassemblies = (ids: string[]) => {
    const affected = meshes.filter((mesh) => {
      const subId = mesh.assemblyInfo?.subassembly?.id
      return Boolean(subId && ids.includes(subId))
    })
    if (!affected.length) { setToast(t('ui.asm_sub_none')); return }
    const names = [...new Set(affected.map((mesh) => mesh.assemblyInfo?.subassembly?.name ?? ''))].filter(Boolean)
    for (const mesh of affected) updateMesh(mesh.id, { assemblyInfo: withoutSubassembly(mesh.assemblyInfo) })
    setAssemblyDialog(null)
    setToast(t('ui.asm_sub_dissolved', { name: names.join(', ') }))
  }

  // Alt in mate mode hides the hovered (or selected) component's face;
  // Shift+Alt shows it again and Esc restores every face.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const state = useToolStore.getState()
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (event.key === 'Escape' && state.mateMode) {
        state.setMateMode(false)
        setToast(t('ui.asm_magnetic_exit'))
        return
      }
      if (event.key !== 'Alt' || !state.mateMode || event.repeat) return
      event.preventDefault()
      if (event.shiftKey) {
        const id = state.hoveredMeshId ?? state.lastHoveredMeshId ?? selectedMesh?.id
        if (id && state.altHidden.includes(id)) {
          state.showAltFace(id)
          setToast(t('ui.asm_alt_restore_one'))
        }
        return
      }
      const id = state.hoveredMeshId ?? selectedMesh?.id
      if (!id) return
      state.hideAltFace(id)
      setToast(t('ui.asm_alt_hidden', { count: state.altHidden.includes(id) ? state.altHidden.length : state.altHidden.length + 1 }))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedMesh?.id, setToast, t])

  const actions: RibbonActions = {
    newDocument,
    openDocument: () => void openDocument(),
    saveDocument: () => void saveDocument(),
    notify,
    // Sketch zoom: the ribbon's +/- zoom drives the open sketch first and the
    // 3D camera otherwise, so "Tuvināt" works while drawing.
    requestView: (kind) => {
      if (kind === 'zoomIn' || kind === 'zoomOut') { zoomViewportOrSketch(kind); return }
      requestView(kind)
    },
    setTool,
    startMeasure,
    setViewportMode,
    screenshot: () => void screenshot(),
    importMesh: () => void importMesh(),
    exportMesh: (kind) => void exportMesh(kind),
    deleteSelectedMesh,
    splitBody: splitSelectedMesh,
    splitMeshParts,
    groundSelectedMesh,
    combineMeshes,
    toggleSection,
    toggleBreakView,
    openLibrary: () => setLibraryOpen(true),
    openSolidColors: () => {
      // There is one colour section, in the properties panel. The ribbon
      // command reveals it and scrolls to it instead of opening a second copy.
      const appState = useAppStore.getState()
      if (!appState.propertiesVisible) appState.toggleProperties()
      window.setTimeout(() => {
        document.querySelector('[data-design-solid-colors]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      }, 60)
    },
    openAssemblyTools: (mode) => setAssemblyDialog(mode),
    openSkeletonView: () => setSkeletonOpen(true),
    openSurfaceTool: (kind) => setSurfaceTool(kind),
    openSheetTool: (kind) => setSheetTool(kind),
    magneticMate: applyMagneticMate,
    toggleFlexible: toggleFlexibleComponent,
    toggleAltFaces: toggleAltFaceMode,
    openAssemblyKits,
    addToLibrary: () => void addCurrentPartToLibrary(),
    clearAll,
    addReference: () => void addReferenceImage(),
    openPartBuilder,
    openSketch,
    openSketchSolid,
    openSolidFeature,
    openTextOnBody,
    threadExisting: openThreadExisting,
    toggleFlatPattern: toggleSheetMetalFlatPattern,
    exportDxf: () => void exportSheetMetalDxf(),
    patternMeshes,
    explodeMeshes,
    checkInterference,
    addDatum,
    repairMesh,
    recogniseFeatures,
    openAi: (mode) => setAiMode(mode),
    reportProblem: openProblemReport,
    symcadWebsite: () => setWebsiteOpen(true),
    openAdvanced,
    openManufacturing,
    toggleMenu: () => setMenuOpen((open) => !open),
  }

  // Every ribbon command is searchable by name, including sketch, solid,
  // surface, mesh and inspect tools.
  const ribbonPaletteCommands: PaletteCommand[] = []
  const seenCommands = new Set<string>()
  for (const tabKey of RIBBON_TABS) {
    for (const group of TAB_GROUPS[tabKey]) {
      for (const entry of group.entries) {
        if (seenCommands.has(entry.key)) continue
        seenCommands.add(entry.key)
        const label = t(`app.${entry.key}`, { defaultValue: entry.label })
        ribbonPaletteCommands.push({
          id: `command-${entry.key}`,
          label,
          hint: `${t(`app.${tabKey}`, { defaultValue: tabKey })} · ${t(`app.${group.caption}`, { defaultValue: group.caption })}`,
          group: t('ui.palette_group_ribbon'),
          // Search also matches the same button in every other UI language.
          keywords: `${entry.key} ${entry.name} ${tabKey} ${translatedAliases(`app.${entry.key}`)} ${translatedAliases(`app.${tabKey}`)} ${translatedAliases(`app.${group.caption}`)}`,
          run: () => {
            setTab(tabKey)
            runRibbonEntry(entry, actions, `${label} · ${t('app.upcoming')}`)
          },
        })
      }
    }
  }

  const paletteCommands: PaletteCommand[] = [
    { id: 'new', label: t('app.newDesign'), hint: 'Ctrl+N', group: t('ui.palette_group_commands'), keywords: translatedAliases('app.newDesign'), run: newDocument },
    { id: 'open', label: t('app.open'), hint: 'Ctrl+O', group: t('ui.palette_group_commands'), keywords: translatedAliases('app.open'), run: () => void openDocument() },
    { id: 'save', label: t('app.save'), hint: 'Ctrl+S', group: t('ui.palette_group_commands'), keywords: translatedAliases('app.save'), run: () => void saveDocument() },
    { id: 'import', label: t('ui.action_import_mesh'), hint: 'Ctrl+I', group: t('ui.palette_group_commands'), keywords: translatedAliases('ui.action_import_mesh'), run: () => void importMesh() },
    { id: 'export-stl', label: t('ui.action_export_stl'), group: t('ui.palette_group_commands'), keywords: translatedAliases('ui.action_export_stl'), run: () => void exportMesh('stl') },
    { id: 'export-ply', label: t('ui.action_export_ply'), group: t('ui.palette_group_commands'), keywords: translatedAliases('ui.action_export_ply'), run: () => void exportMesh('ply') },
    { id: 'export-obj', label: t('ui.action_export_obj'), group: t('ui.palette_group_commands'), keywords: translatedAliases('ui.action_export_obj'), run: () => void exportMesh('obj') },
    { id: 'export-3mf', label: t('ui.action_export_3mf'), group: t('ui.palette_group_commands'), keywords: translatedAliases('ui.action_export_3mf'), run: () => void exportMesh('3mf') },
    { id: 'screenshot', label: t('ui.action_screenshot'), group: t('ui.palette_group_commands'), keywords: translatedAliases('ui.action_screenshot'), run: () => void screenshot() },
    { id: 'advanced-tools', label: t('app.advancedTools'), group: t('ui.palette_group_tools'), keywords: `${translatedAliases('app.advancedTools')} step iges fea fits drawing kinematics surfacing script history`, run: () => openAdvanced() },
    { id: 'manufacturing', label: t('ui.man_title'), group: t('ui.palette_group_tools'), keywords: `manufacturing cam nesting dxf laser flat mates bom cost brep repair gcode`, run: () => openManufacturing() },
    { id: 'manufacturing-cam', label: t('ui.man_tab_cam'), group: t('ui.palette_group_tools'), keywords: `cam gcode toolpath frēzēšana milling contour`, run: () => openManufacturing('cam') },
    { id: 'manufacturing-project', label: t('ui.man_tab_project'), group: t('ui.palette_group_tools'), keywords: `furniture cabinet table wardrobe chest kitchen shelf project mēbeles skapis galds kumode virtuve plaukts`, run: () => openManufacturing('project') },
    { id: 'manufacturing-labels', label: t('ui.man_tab_labels'), group: t('ui.palette_group_tools'), keywords: `label sticker qr abs edge banding uzlīme etiķete maliņa`, run: () => openManufacturing('labels') },
    { id: 'manufacturing-laser', label: t('ui.man_tab_laser'), group: t('ui.palette_group_tools'), keywords: `laser engrave mark image picture raster gravēšana marķēšana attēls lāzers`, run: () => openManufacturing('laser') },
    { id: 'manufacturing-nesting', label: t('ui.man_tab_nesting'), group: t('ui.palette_group_tools'), keywords: `nesting laser cut dxf loksne sheet layout`, run: () => openManufacturing('nesting') },
    { id: 'manufacturing-flat', label: t('ui.man_tab_sheet'), group: t('ui.palette_group_tools'), keywords: `sheet metal flat pattern k-factor bend allowance išklotne`, run: () => openManufacturing('sheet') },
    { id: 'manufacturing-tolerance', label: t('ui.man_tab_tolerance'), group: t('ui.palette_group_tools'), keywords: `tolerance stack up worst case rss pielaides`, run: () => openManufacturing('tolerance') },
    { id: 'part-builder', label: t('ui.pb_title'), group: t('ui.palette_group_tools'), keywords: translatedAliases('ui.pb_title'), run: () => openPartBuilder('box') },
    { id: 'assembly-kits', label: t('app.assemblyKits'), group: t('ui.palette_group_tools'), keywords: `${translatedAliases('app.assemblyKits')} assembly kit box lid bolt nut gear`, run: () => openAssemblyKits() },
    { id: 'sketch', label: t('ui.sk_title'), hint: t('ui.sk_plane'), group: t('ui.palette_group_tools'), keywords: translatedAliases('ui.sk_title'), run: () => openSketch('select') },
    { id: 'measure-distance', label: t('ui.measure_distance_mode'), hint: 'M', group: t('ui.palette_group_tools'), run: () => startMeasure('distance') },
    { id: 'measure-angle', label: t('ui.measure_angle_mode'), group: t('ui.palette_group_tools'), run: () => startMeasure('angle') },
    { id: 'measure-plane-angle', label: t('ui.measure_plane_angle_mode'), group: t('ui.palette_group_tools'), run: () => startMeasure('planeAngle') },
    { id: 'clear-measure', label: t('ui.action_clear_measure'), group: t('ui.palette_group_tools'), run: clearMeasure },
    { id: 'fit', label: t('app.fitView'), hint: 'F', group: t('ui.palette_group_tools'), run: () => requestView('fit') },
    ...(isWebBuild() ? [] : [
      { id: 'shortcut-desktop', label: t('ui.integration_desktop'), group: t('ui.palette_group_tools'), run: () => void createShortcut('desktop') },
      { id: 'shortcut-startmenu', label: t('ui.integration_startmenu'), group: t('ui.palette_group_tools'), run: () => void createShortcut('startmenu') },
    ]),
    { id: 'shortcuts', label: t('ui.shortcuts_title'), group: t('ui.palette_group_help'), keywords: translatedAliases('ui.shortcuts_title'), run: () => setShortcutsOpen(true) },
    { id: 'report-problem', label: t('ui.report_title'), hint: 'Ctrl+Shift+B', group: t('ui.palette_group_help'), keywords: `${translatedAliases('ui.report_title')} bug kļūda error problem problemе`, run: openProblemReport },
    { id: 'symcad-website', label: t('ui.site_help'), group: t('ui.palette_group_help'), keywords: `${translatedAliases('ui.site_help')} website vietne саит svetainė veebileht qr link saite`, run: () => setWebsiteOpen(true) },
    { id: 'start-screen', label: t('start.title', { defaultValue: 'Sākums' }), group: t('ui.palette_group_layout'), keywords: `${translatedAliases('start.title')} start`, run: () => setStartScreenVisible(true) },
    { id: 'preset-default', label: `${t('ui.layout_presets')}: ${t('ui.layout_preset_default')}`, group: t('ui.palette_group_layout'), run: () => store.applyLayoutPreset('default') },
    { id: 'preset-compact', label: `${t('ui.layout_presets')}: ${t('ui.layout_preset_compact')}`, group: t('ui.palette_group_layout'), run: () => store.applyLayoutPreset('compact') },
    { id: 'preset-ai', label: `${t('ui.layout_presets')}: ${t('ui.layout_preset_ai')}`, group: t('ui.palette_group_layout'), run: () => store.applyLayoutPreset('aiFocused') },
    { id: 'preset-inspect', label: `${t('ui.layout_presets')}: ${t('ui.layout_preset_inspect')}`, group: t('ui.palette_group_layout'), run: () => store.applyLayoutPreset('inspect') },
    // Sketch trees and solid trees from the object tree are searchable by name
    // and by their translated titles in all eight UI languages.
    ...savedSketches.map((saved) => ({
      id: `tree-sketch-${saved.id}`,
      label: saved.name,
      hint: t('ui.sketch_open'),
      group: t('ui.palette_group_sketch_trees'),
      keywords: `${saved.name} ${saved.id} ${translatedAliases('ui.palette_group_sketch_trees')} ${translatedAliases('ui.tree_sketches')} ${translatedAliases('ui.sketch_open')} ${translatedAliases('app.sketch')}`,
      run: () => openSavedSketch(saved.id),
    })),
    ...meshes.map((mesh) => ({
      id: `tree-solid-${mesh.id}`,
      label: meshLabel(mesh, t),
      hint: t('ui.palette_group_solid_trees'),
      group: t('ui.palette_group_solid_trees'),
      keywords: `${meshLabel(mesh, t)} ${mesh.name} ${mesh.detail ?? ''} ${translatedAliases('ui.palette_group_solid_trees')} ${translatedAliases('ui.solid_color_bodies')} ${translatedAliases('ui.asm_tree_title')} ${translatedAliases('ui.tree_meshes')} ${translatedAliases('app.body')} ${translatedAliases('app.solid')}`,
      run: () => {
        setSelection({ kind: 'mesh', id: mesh.id })
        useAppStore.getState().set('propertiesVisible', true)
      },
    })),
    ...ribbonPaletteCommands,
    ...SETTINGS_SECTIONS.map((item) => ({
      id: `settings-${item.id}`,
      label: t(item.labelKey),
      group: t('ui.palette_group_settings'),
      keywords: `${translatedAliases(item.labelKey)} ${item.id}`,
      run: () => openSettings(item.id),
    })),
    // Every manual chapter is searchable by its title in all eight languages.
    ...TUTORIAL_TOPICS.map((topic) => ({
      id: `tutorial-${topic.id}`,
      label: t(topic.titleKey, { defaultValue: topic.id }),
      hint: t('ui.palette_group_tutorial'),
      group: t('ui.palette_group_tutorial'),
      keywords: `${translatedAliases(topic.titleKey)} ${topic.id} ${topic.kind} tutorial pamaciba manuel`,
      run: () => { setTutorialTopic(topic.id); setTutorialCenterOpen(true) },
    })),
    ...store.recentFiles.map((file) => ({
      id: `recent-${file.path}`,
      label: file.name,
      hint: file.path,
      group: t('ui.palette_group_recent'),
      run: () => void openRecent(file.path),
    })),
  ]

  // Startup: a document passed by Windows, otherwise the last autosave.
  useEffect(() => {
    if (startedFromAutosave.current) return
    startedFromAutosave.current = true
    void (async () => {
      try {
        const pending = await window.symcad.takePendingDocument()
        if (!pending.canceled && pending.contents) {
          const parsed = parseSymCadDocument(pending.contents)
          setPart(parsed.part, { history: false })
          setDocumentName(parsed.name)
          useSketchStore.getState().setSavedSketches(parsed.sketches ?? [])
          saveConfigurations(parsed.configurations ?? [])
          saveParameters(parsed.parameters ?? [])
          saveNamedViews(parsed.namedViews ?? [])
          saveDocumentMeta(parsed.metadata ?? {})
          const restored = (parsed.meshes ?? []).map(savedToMesh).filter((mesh): mesh is ImportedMesh => mesh !== null)
          healRestoredMeshes(restored)
          useMeshStore.getState().setMeshes(restored)
          useMeshStore.getState().clearHistory()
          if (pending.filePath) store.addRecentFile({ path: pending.filePath, name: parsed.name })
          setToast(`${t('app.open')}: ${pending.filePath?.split(/[\\/]/).pop()}`)
          // The file came from Windows itself, so the workspace is the view the
          // user wanted; the start screen would just cover it.
          setStartScreenVisible(false)
          return
        }
      } catch (error) {
        // A file Windows handed over could not be opened; keep the workspace and
        // say why (then try the autosave below).
        if (error instanceof SymCadDocumentError) reportError(documentErrorMessage(error), t('app.open'))
      }
      if (!store.reopenLastDesign) return
      try {
        const result = await window.symcad.readAutosave()
        if (!result.contents) return
        const parsed = parseSymCadDocument(result.contents)
        setPart(parsed.part, { history: false })
        setDocumentName(parsed.name)
        useSketchStore.getState().setSavedSketches(parsed.sketches ?? [])
        saveConfigurations(parsed.configurations ?? [])
        saveParameters(parsed.parameters ?? [])
        saveNamedViews(parsed.namedViews ?? [])
        saveDocumentMeta(parsed.metadata ?? {})
        const restored = (parsed.meshes ?? []).map(savedToMesh).filter((mesh): mesh is ImportedMesh => mesh !== null)
        healRestoredMeshes(restored)
        useMeshStore.getState().setMeshes(restored)
        useMeshStore.getState().clearHistory()
      } catch (error) {
        // A corrupt autosave is ignored, but a damaged recovery file is worth a
        // red note: the user expects last session's work to be there.
        if (error instanceof SymCadDocumentError) reportError(documentErrorMessage(error), 'autosave')
      }
    })()
  }, [store.reopenLastDesign, setPart, setDocumentName, t])

  useEffect(() => {
    if (!store.autosaveEnabled) return
    const timer = window.setInterval(() => {
      const state = usePartStore.getState()
      void window.symcad.saveAutosave({
        contents: serializeSymCadDocument({
          name: state.documentName,
          part: state.part,
          partVisible: useToolStore.getState().partVisible,
          sketches: useSketchStore.getState().saved,
          meshes: useMeshStore.getState().meshes.map(meshToSaved),
          configurations: configurationsRef.current,
          parameters: parametersRef.current,
          namedViews: namedViewsRef.current,
          metadata: documentMetaRef.current,
          appVersion: version ?? undefined,
        }),
        historyLimit: useAppStore.getState().autosaveHistory,
      })
    }, Math.max(1, store.autosaveMinutes) * 60_000)
    return () => window.clearInterval(timer)
  }, [store.autosaveEnabled, store.autosaveMinutes])

  // A body removed by undo/redo/delete must not leave the cutting panel open.
  useEffect(() => {
    if (splitMeshId && !meshes.some((mesh) => mesh.id === splitMeshId)) {
      useSplitStore.getState().close()
    }
  }, [meshes, splitMeshId])

  /** Keep the part selection valid after the mesh history moves. */
  const restoreMeshSelection = (list: ImportedMesh[]) => {
    setSelection((current) => (
      current.kind === 'mesh' && list.some((mesh) => mesh.id === current.id)
        ? current
        : list[0] ? { kind: 'mesh', id: list[0].id } : { kind: 'body' }
    ))
  }

  // Toolbar, palette and keyboard undo share one path: mesh operations first,
  // then the parametric plate history.
  const undoStep = () => {
    const meshUndo = useMeshStore.getState().undo()
    if (meshUndo) { restoreMeshSelection(meshUndo); setToast(t('app.undoMesh', { defaultValue: 'Detaļu operācija atmesta' })); return }
    undo()
  }

  const redoStep = () => {
    const meshRedo = useMeshStore.getState().redo()
    if (meshRedo) { restoreMeshSelection(meshRedo); setToast(t('app.redoMesh', { defaultValue: 'Detaļu operācija atjaunota' })); return }
    redo()
  }

  // Keyboard shortcuts.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return
      const control = event.ctrlKey || event.metaKey
      const bindings = resolveShortcuts(useAppStore.getState().keybindings)
      const runAction = (action: ShortcutAction) => {
        try { window.symcad?.telemetryFeature?.(`shortcut.${action}`) } catch { /* statistics never block a command */ }
        switch (action) {
          case 'palette': setPaletteOpen((open) => !open); break
          case 'report': openProblemReport(); break
          case 'new': newDocument(); break
          case 'save': void saveDocument(); break
          case 'open': void openDocument(); break
          case 'import': void importMesh(); break
          case 'fit': requestView('fit'); break
          case 'measure': toggleMeasure(); break
          case 'settings': openSettings(); break
          case 'shortcuts': setShortcutsOpen((open) => !open); break
        }
      }
      if (control && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) {
          redoStep()
          return
        }
        // Mesh features (fillets, booleans, patterns) undo first, then the
        // parametric part history: the screenshot-solid session works either way.
        undoStep()
        return
      }
      if (control && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        redoStep()
        return
      }
      for (const action of SHORTCUT_ACTIONS) {
        if (matchShortcut(event, bindings[action])) {
          event.preventDefault()
          runAction(action)
          return
        }
      }
      if (control && (event.key === '=' || event.key === '+')) { event.preventDefault(); store.set('uiScale', store.uiScale + 0.05); return }
      if (control && event.key === '-') { event.preventDefault(); store.set('uiScale', store.uiScale - 0.05); return }
      if (control && event.key === '0') { event.preventDefault(); store.set('uiScale', 1); return }
      if (!control && event.key === 'Delete' && selectedMesh) { deleteSelectedMesh() }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const startPanelResize = (panel: 'tree' | 'properties', event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    const startX = event.clientX
    const startWidth = panel === 'tree' ? store.treeWidth : store.propertiesWidth
    const dock = panel === 'tree' ? store.treeDock : store.propertiesDock
    const direction = (panel === 'tree' ? dock === 'left' : dock === 'right') ? 1 : -1
    const minWidth = panel === 'tree' ? 180 : 190
    const handle = event.currentTarget
    let latestWidth = startWidth
    handle.setPointerCapture(event.pointerId)
    const move = (pointerEvent: PointerEvent) => {
      latestWidth = Math.min(460, Math.max(minWidth, startWidth + (pointerEvent.clientX - startX) * direction))
      if (handle.parentElement) handle.parentElement.style.width = `${latestWidth}px`
    }
    const finish = () => {
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', finish)
      handle.removeEventListener('pointercancel', finish)
      store.setPanelWidth(panel, latestWidth)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', finish)
    handle.addEventListener('pointercancel', finish)
  }

  const togglePanelDock = (panel: 'tree' | 'properties') => {
    const currentDock = panel === 'tree' ? store.treeDock : store.propertiesDock
    store.setPanelDock(panel, currentDock === 'left' ? 'right' : 'left')
  }

  const startPanelDrag = (panel: 'tree' | 'properties', event: ReactPointerEvent<HTMLElement>) => {
    const floating = panel === 'tree' ? store.treeFloating : store.propertiesFloating
    if (!floating || event.button !== 0) return
    if ((event.target as HTMLElement).closest('button')) return
    event.preventDefault()
    const startX = event.clientX
    const startY = event.clientY
    const originX = panel === 'tree' ? store.treeFloatX : store.propertiesFloatX
    const originY = panel === 'tree' ? store.treeFloatY : store.propertiesFloatY
    const move = (moveEvent: PointerEvent) => {
      const maxX = Math.max(0, window.innerWidth - 160)
      const maxY = Math.max(0, window.innerHeight - 100)
      store.setPanelFloatPosition(
        panel,
        Math.min(maxX, Math.max(0, originX + moveEvent.clientX - startX)),
        Math.min(maxY, Math.max(0, originY + moveEvent.clientY - startY)),
      )
    }
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
  }

  const selectionLabel = sketchEntitySelected
    ? t('ui.sk_selection')
    : selectedMesh
    ? meshLabel(selectedMesh, t)
    : selection.kind === 'plate' ? t('app.basePlate') : selection.kind === 'holes' ? t('app.holePattern')
      : selection.kind === 'document' ? documentName : selection.kind === 'origin' ? t('app.origin')
        : selection.kind === 'construction' ? t('app.construction') : t('app.body')

  const parameterLabel = (key: string) => {
    const labelKey = PARAM_LABEL_KEYS[key]
    return labelKey ? t(labelKey) : key
  }

  const treeSelectedMesh = selection.kind === 'mesh' ? meshes.find((mesh) => mesh.id === selection.id) ?? null : null
  const treeSelectedSteps = treeSelectedMesh && !(treeSelectedMesh.features?.length) && treeSelectedMesh.generator
    ? buildSteps(treeSelectedMesh.generator.kind as GeneratedPartKind, treeSelectedMesh.generator.params, treeSelectedMesh.generator.meta ?? {})
    : []

  const treePanel = store.treeVisible ? (
    <aside key="tree-panel" className={`browser-panel dock-${store.treeDock}${store.treeFloating ? ' floating' : ''}`} style={store.treeFloating ? { left: store.treeFloatX, top: store.treeFloatY } : { width: store.treeWidth }}>
      <div
        className={`panel-resize-handle panel-resize-tree${store.treeDock === 'right' ? ' on-opposite-edge' : ''}`}
        role="separator"
        aria-orientation="vertical"
        aria-label={t('ui.layout_tree')}
        aria-valuenow={store.treeWidth}
        aria-valuemin={180}
        aria-valuemax={460}
        tabIndex={0}
        onPointerDown={(event) => startPanelResize('tree', event)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
          event.preventDefault()
          const sign = store.treeDock === 'left' ? (event.key === 'ArrowRight' ? 1 : -1) : (event.key === 'ArrowLeft' ? 1 : -1)
          store.setPanelWidth('tree', store.treeWidth + sign * 12)
        }}
      />
      <div className="panel-heading" onPointerDown={(event) => startPanelDrag('tree', event)}>
        <div className="panel-heading-label">
          <span className="panel-heading-title">{t('app.browser')}</span>
          <span className="panel-heading-sub">{t('app.featureTree')}</span>
        </div>
        <button type="button" className="panel-dock-action" title={store.treeFloating ? t('ui.layout_dock_back') : t('ui.layout_float')} onClick={() => store.togglePanelFloating('tree')}>
          {store.treeFloating ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
        </button>
        <button type="button" className="panel-dock-action" title={t('ui.layout_dock')} onClick={() => togglePanelDock('tree')}><Move3D size={14} /></button>
        <button type="button" title={t('app.hide', { defaultValue: 'Hide panel' })} onClick={store.toggleTree}><PanelLeftClose size={16} /></button>
      </div>
      <div className="browser-toolbar">
        <button type="button" title={t('app.newDesign')} onClick={newDocument}><Plus size={15} /></button>
        <button type="button" title={t('ui.action_import_mesh')} onClick={() => void importMesh()}><FolderOpen size={15} /></button>
        <button type="button" title={t('ui.library_clear_all')} onClick={clearAll}><Trash2 size={15} /></button>
        <button type="button" title={t('ui.library_title')} onClick={() => setLibraryOpen(true)}><Package size={15} /></button>
        <button type="button" title={t('app.copy', { defaultValue: 'Copy' })} onClick={copyCurrent}><Copy size={14} /></button>
        <div />
        <button type="button" title={t('ui.props_visible')} onClick={toggleAllVisibility}>{allObjectsVisible ? <Eye size={15} /> : <EyeOff size={15} />}</button>
        <button type="button" title={t('app.menu', { defaultValue: 'More' })} onClick={() => setMenuOpen(true)}><MoreHorizontal size={16} /></button>
      </div>
      <div className="tree-scroll">
        <button type="button" className={`tree-row tree-root${selection.kind === 'document' ? ' chosen' : ''}`} onClick={() => setSelection({ kind: 'document' })}>
          <ChevronDown size={13} /><span className="tree-document-icon"><Box size={14} /></span><span>{documentName || t('start.new_part', { defaultValue: 'Jauna detaļa' })}</span><span className="tree-unsaved">●</span>
        </button>
        {partVisible && (
          <button type="button" className={`tree-row tree-child${selection.kind === 'body' ? ' chosen' : ''}`} onClick={() => setSelection({ kind: 'body' })}>
            <ChevronDown size={13} /><Cuboid size={15} className="tree-icon-cyan" /><span>{t('app.body')}</span><span className="tree-count">1</span>
          </button>
        )}
        <button type="button" className={`tree-row tree-grandchild${selection.kind === 'origin' ? ' chosen' : ''}`} onClick={() => setSelection({ kind: 'origin' })}>
          <ChevronRight size={12} /><Crosshair size={14} className="tree-icon-muted" /><span>{t('app.origin')}</span>
        </button>
        <button type="button" className={`tree-row tree-grandchild${selection.kind === 'construction' ? ' chosen' : ''}`} onClick={() => setSelection({ kind: 'construction' })}>
          <ChevronRight size={12} /><Layers3 size={14} className="tree-icon-muted" /><span>{t('app.construction')}</span>
        </button>
        <div className="tree-divider" />
        {partVisible && (
          <>
            <button type="button" className={`tree-row tree-child${selection.kind === 'plate' ? ' chosen' : ''}`} onClick={() => setSelection({ kind: 'plate' })}>
              <ChevronRight size={13} /><Cuboid size={14} className="tree-icon-cyan" /><span>{t('app.basePlate')}</span><Eye size={13} className="tree-row-action" />
            </button>
            <button type="button" className={`tree-row tree-child${selection.kind === 'holes' ? ' chosen' : ''}`} onClick={() => setSelection({ kind: 'holes' })}>
              <ChevronRight size={13} /><Circle size={14} className="tree-icon-cyan" /><span>{t('app.holePattern')}</span><Eye size={13} className="tree-row-action" />
            </button>
          </>
        )}
        {!partVisible && meshes.length === 0 && (
          <div className="tree-empty-start">
            <span>{t('ui.tree_empty_start')}</span>
            <button type="button" data-action="tree-create-sketch" onClick={() => openSketch('rect')}><Pencil size={13} />{t('app.createSketch')}</button>
            <button type="button" data-action="tree-part-builder" onClick={() => openPartBuilder('box')}><Box size={13} />{t('ui.pb_title')}</button>
            <button type="button" data-action="tree-library" onClick={() => setLibraryOpen(true)}><Package size={13} />{t('ui.library_title')}</button>
          </div>
        )}
        <div className="tree-divider" />
        <div className="tree-section-label">{t('ui.tree_sketches')}<span className="tree-count">{savedSketches.length}</span></div>
        {savedSketches.length === 0 && <div className="tree-empty">{t('ui.tree_no_sketches')}</div>}
        {savedSketches.map((saved) => (
          <div key={saved.id} className="tree-row tree-child tree-mesh" title={t('ui.sketch_open')}>
            <button
              type="button"
              className="tree-mesh-name"
              onClick={() => openSavedSketch(saved.id)}
              onDoubleClick={() => openSavedSketch(saved.id)}
            >
              <Pencil size={14} className="tree-icon-cyan" /><span>{saved.name}</span>
            </button>
            <span className="tree-count">{saved.entities.length}</span>
            <button type="button" className="tree-row-action" title={t('ui.sketch_open')} onClick={() => openSavedSketch(saved.id)}>
              <Pencil size={13} />
            </button>
            <button type="button" className="tree-row-action" title={t('ui.props_delete')} onClick={() => useSketchStore.getState().deleteSaved(saved.id)}>
              <Trash2 size={13} />
            </button>
          </div>
        ))}
        <div className="tree-divider" />
        <AssemblyTreePanel
          meshes={meshes}
          selectedId={selection.kind === 'mesh' ? selection.id : null}
          documentName={documentName}
          altHidden={altHidden}
          onSelect={(id) => {
            setSelection({ kind: 'mesh', id })
            useAppStore.getState().set('propertiesVisible', true)
          }}
          onToggleVisible={(id) => {
            const mesh = meshes.find((entry) => entry.id === id)
            if (mesh) updateMesh(id, { visible: !mesh.visible })
          }}
          onRenameSubassembly={renameSubassembly}
          onMoveComponent={moveComponentToSubassembly}
          onMoveSubassembly={moveSubassemblyToParent}
        />
        {treeSelectedMesh && (treeSelectedMesh.features?.length ?? 0) > 0 && (
          <div className="tree-feature-host">
            <FeatureTreePanel mesh={treeSelectedMesh} onChange={(ops) => applyFeatureTree(treeSelectedMesh, ops)} />
          </div>
        )}
        {treeSelectedMesh && !((treeSelectedMesh.features?.length ?? 0) > 0) && treeSelectedSteps.length > 0 && (
          <div className="tree-feature-list">
            {treeSelectedSteps.map((step, index) => (
              <div key={`${step.key}-${index}`} className="tree-feature-row">
                <span className="tree-feature-index">{index + 1}</span>
                <span>{t(step.key)}</span>
                {step.note && <small>{stepNoteKey(step.note) ? t(stepNoteKey(step.note)!) : step.note}</small>}
              </div>
            ))}
          </div>
        )}
        <div className="tree-add"><button type="button" onClick={() => void importMesh()}><Plus size={13} />{t('ui.action_import_mesh')}</button></div>
      </div>
      <div className="browser-footer"><span className="green-dot" />{t('app.ready')}<span className="browser-footer-count">{t(viewportModeKey(viewportMode))}</span></div>
    </aside>
  ) : null

  const propertiesPanel = store.propertiesVisible ? (
    <aside key="properties-panel" className={`properties-panel dock-${store.propertiesDock}${store.propertiesFloating ? ' floating' : ''}`} style={store.propertiesFloating ? { left: store.propertiesFloatX, top: store.propertiesFloatY } : { width: store.propertiesWidth }}>
      <div
        className={`panel-resize-handle panel-resize-properties${store.propertiesDock === 'left' ? ' on-opposite-edge' : ''}`}
        role="separator"
        aria-orientation="vertical"
        aria-label={t('ui.layout_properties')}
        aria-valuenow={store.propertiesWidth}
        aria-valuemin={190}
        aria-valuemax={460}
        tabIndex={0}
        onPointerDown={(event) => startPanelResize('properties', event)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
          event.preventDefault()
          const sign = store.propertiesDock === 'left' ? (event.key === 'ArrowRight' ? 1 : -1) : (event.key === 'ArrowLeft' ? 1 : -1)
          store.setPanelWidth('properties', store.propertiesWidth + sign * 12)
        }}
      />
      <div className="panel-heading" onPointerDown={(event) => startPanelDrag('properties', event)}>
        <div className="panel-heading-label">
          <span className="panel-heading-title">{t('app.properties')}</span>
          <span className="panel-heading-sub">{selectionLabel}</span>
        </div>
        <button type="button" className="panel-dock-action" title={store.propertiesFloating ? t('ui.layout_dock_back') : t('ui.layout_float')} onClick={() => store.togglePanelFloating('properties')}>
          {store.propertiesFloating ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
        </button>
        <button type="button" className="panel-dock-action" title={t('ui.layout_dock')} onClick={() => togglePanelDock('properties')}><Move3D size={14} /></button>
        <button type="button" title={t('app.hide', { defaultValue: 'Hide panel' })} onClick={store.toggleProperties}><PanelRightClose size={16} /></button>
      </div>

      {sketchEntitySelected ? (
        <SketchElementPanel onNotify={setToast} />
      ) : sketchActive ? (
        <SketchSummaryPanel onNotify={setToast} />
      ) : selectedMesh ? (
        <>
          <div className="object-card">
            <div className="object-preview"><Layers3 size={25} strokeWidth={1.35} /></div>
            <div><strong>{meshLabel(selectedMesh, t)}</strong><span>{t('ui.props_mesh_info')} · {selectedMesh.geometry.getAttribute('position')?.count ?? 0} {t('ui.props_vertices')}</span></div>
            <button type="button" title={t('ui.props_visible')} onClick={() => updateMesh(selectedMesh.id, { visible: !selectedMesh.visible })}>{selectedMesh.visible ? <Eye size={15} /> : <EyeOff size={15} />}</button>
          </div>
          <div className="property-section">
            <div className="property-heading">{t('ui.props_name')}</div>
            <input
              className="property-name-input"
              aria-label={t('ui.props_name')}
              value={meshLabel(selectedMesh, t)}
              onChange={(event) => updateMesh(selectedMesh.id, { name: event.currentTarget.value, labelKey: undefined, detail: undefined })}
            />
          </div>
          {/* A built part is a mesh, and the library button only existed in the
              body branch, so a finished screw had no way into the library. */}
          <div className="property-section">
            <div className="property-heading">{t('ui.library_title')}<ChevronDown size={13} /></div>
            {selectedMesh.sketchSource && (
              <button type="button" className="property-action accent" data-sketch-id={selectedMesh.sketchSource.id} onClick={() => editSketchOfMesh(selectedMesh)}>
                <Pencil size={14} />{t('ui.sk_edit_sketch', { defaultValue: 'Edit sketch' })}
              </button>
            )}
            <button type="button" className="property-action" onClick={() => void addCurrentPartToLibrary()}>
              <Plus size={14} />{t('ui.library_add_current')}
            </button>
            <button type="button" className="property-action" onClick={() => setLibraryOpen(true)}>
              <Package size={14} />{t('ui.library_title')}
            </button>
          </div>
          <div className="property-section">
            <div className="property-heading">{t('app.appearance')}<ChevronDown size={13} /></div>
            <div className="property-row">
              <span>{t('app.material')}</span>
              <select
                className="material-select"
                data-material-select
                aria-label={t('app.material')}
                value={MATERIALS.some((preset) => preset.id === selectedMesh.material)
                  ? selectedMesh.material
                  : selectedMesh.customMaterialId && store.customMaterials.some((entry) => entry.id === selectedMesh.customMaterialId)
                    ? `custom:${selectedMesh.customMaterialId}`
                    : 'solid'}
                onChange={(event) => {
                  const id = event.currentTarget.value
                  if (id === 'solid') {
                    updateMesh(selectedMesh.id, { material: undefined, color: undefined, customMaterialId: undefined, metalness: undefined, roughness: undefined })
                    return
                  }
                  if (id.startsWith('custom:')) {
                    const custom = store.customMaterials.find((entry) => entry.id === id.slice(7))
                    if (!custom) return
                    updateMesh(selectedMesh.id, {
                      material: undefined,
                      customMaterialId: custom.id,
                      color: custom.color,
                      metalness: custom.metalness,
                      roughness: custom.roughness,
                      opacity: custom.opacity < 0.999 ? custom.opacity : undefined,
                    })
                    return
                  }
                  const preset = materialPreset(id)
                  updateMesh(selectedMesh.id, { material: id, color: preset.color, customMaterialId: undefined, metalness: undefined, roughness: undefined })
                }}
              >
                <option value="solid">{t('ui.mat_default')}</option>
                {MATERIALS.map((preset) => <option key={preset.id} value={preset.id}>{t(preset.labelKey)}</option>)}
                {store.customMaterials.length > 0 && (
                  <optgroup label={t('ui.pro_mat_custom_group')}>
                    {store.customMaterials.map((entry) => <option key={entry.id} value={`custom:${entry.id}`}>{entry.name}</option>)}
                  </optgroup>
                )}
              </select>
            </div>
            <div className="property-row">
              <span>{t('ui.pro_opacity')}</span>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={selectedMesh.opacity ?? 1}
                data-body-opacity
                aria-label={t('ui.pro_opacity')}
                onChange={(event) => {
                  const value = Number(event.currentTarget.value)
                  updateMesh(selectedMesh.id, { opacity: value >= 0.999 ? undefined : value })
                }}
              />
              <span className="property-value">{(selectedMesh.opacity ?? 1).toFixed(2)}</span>
            </div>
          </div>
          {selectedMeshSize && (() => {
            // Bounding box readout: overall size of the selected body on the Design page,
            // in the document unit (not the geometry's local scene units).
            const unit = store.measurementUnit
            const toMm = millimetersPerUnit[unit] || 1
            const fmt = (value: number) => value.toFixed(store.decimals)
            const { x, y, z } = selectedMeshSize
            const volume = (x * toMm * y * toMm * z * toMm) / 1000
            return (
              <div className="property-section" data-design-bbox>
                <div className="property-heading">{t('ui.bbox_title')}<ChevronDown size={13} /></div>
                <div className="property-row"><span>{t('ui.bbox_x')}</span><span data-bbox-x>{fmt(x)} {unit}</span></div>
                <div className="property-row"><span>{t('ui.bbox_y')}</span><span data-bbox-y>{fmt(y)} {unit}</span></div>
                <div className="property-row"><span>{t('ui.bbox_z')}</span><span data-bbox-z>{fmt(z)} {unit}</span></div>
                <div className="property-row"><span>{t('ui.bbox_volume')}</span><span data-bbox-volume>{fmt(volume)} cm³</span></div>
              </div>
            )
          })()}
          {selectedMeshMetrics && (
            <div className="property-section" data-quick-measure>
              <div className="property-heading">{t('ui.pro_measure_title')}<ChevronDown size={13} /></div>
              <div className="property-row"><span>{t('ui.pro_measure_volume')}</span><span data-mesh-volume>{selectedMeshMetrics.volumeCm3.toFixed(Math.max(2, store.decimals))} cm³</span></div>
              <div className="property-row"><span>{t('ui.pro_measure_area')}</span><span data-mesh-area>{selectedMeshMetrics.areaCm2.toFixed(Math.max(2, store.decimals))} cm²</span></div>
              <div className="property-row"><span>{t('ui.pro_measure_triangles')}</span><span data-mesh-triangles>{selectedMeshMetrics.triangles}</span></div>
              {selectedMeshMetrics.massG !== undefined && selectedMeshMetrics.density !== undefined && (
                <div className="property-row">
                  <span>{t('ui.pro_measure_mass')} <small>· {selectedMeshMetrics.density} g/cm³</small></span>
                  <span data-mesh-mass>{selectedMeshMetrics.massG >= 1000 ? `${(selectedMeshMetrics.massG / 1000).toFixed(Math.max(2, store.decimals))} kg` : `${selectedMeshMetrics.massG.toFixed(1)} g`}</span>
                </div>
              )}
            </div>
          )}
          {(() => {
            // Every body made of wood can take one colour at once, or each body
            // its own colour, right here on the Design page.
            const woodMeshes = meshes.filter((mesh) => mesh.material === 'wood')
            if (!woodMeshes.length) return null
            const applyAll = (color: string) => {
              for (const mesh of woodMeshes) updateMesh(mesh.id, { color })
            }
            return (
              <div className="property-section" data-design-wood-colors>
                <div className="property-heading">{t('ui.wood_colors_title')}<ChevronDown size={13} /></div>
                <small className="text-on-body-hint">{t('ui.wood_colors_note')}</small>
                <div className="property-row">
                  <span>{t('ui.wood_color_body_all')}</span>
                  <input
                    type="color"
                    className="part-color-input"
                    data-wood-body-all-color
                    aria-label={t('ui.wood_color_body_all')}
                    value={woodMeshes[0].color ?? materialPreset('wood').color}
                    onChange={(event) => applyAll(event.currentTarget.value)}
                  />
                </div>
                <div className="part-swatches">
                  {WOOD_COLOR_PRESETS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      className={`part-swatch${woodMeshes.every((mesh) => (mesh.color || '').toLowerCase() === color.toLowerCase()) ? ' on' : ''}`}
                      data-wood-body-all-swatch={color}
                      style={{ background: color }}
                      title={color}
                      aria-label={color}
                      onClick={() => applyAll(color)}
                    />
                  ))}
                </div>
                <div className="property-heading" style={{ marginTop: 8 }}>{t('ui.wood_color_parts')}<ChevronDown size={13} /></div>
                {woodMeshes.map((mesh) => (
                  <div className="property-row" key={mesh.id} data-wood-body-row={mesh.id}>
                    <span>{meshLabel(mesh, t)}</span>
                    <input
                      type="color"
                      className="part-color-input"
                      data-wood-body-color={mesh.id}
                      aria-label={`${meshLabel(mesh, t)} ${t('ui.part_color')}`}
                      value={mesh.color ?? materialPreset('wood').color}
                      onChange={(event) => updateMesh(mesh.id, { color: event.currentTarget.value })}
                    />
                  </div>
                ))}
              </div>
            )
          })()}
          {selectedMesh.recognition && !selectedMesh.generator && !selectedMesh.edgeFeature && !selectedMesh.solidFeature && !selectedMesh.holeFeature && !(selectedMesh.features ?? []).some((op) => op.kind !== 'importedBase') && (
            <div className="property-section" data-recognition>
              <div className="property-heading">{t('ui.recognition_title', { defaultValue: 'Parametric part' })}<ChevronDown size={13} /></div>
              <small className="text-on-body-hint">
                {t('ui.recognition_note', {
                  count: selectedMesh.recognition.features.length,
                  defaultValue: 'The STL was recognized as a plate with {{count}} holes and pockets. Change a size to rebuild it.',
                })}
              </small>
              <NumberRow
                property="recognition-width"
                label={t('ui.recognition_width', { defaultValue: 'Plate width' })}
                value={selectedMesh.recognition.plate.width / millimetersPerUnit[store.measurementUnit]}
                unit={store.measurementUnit}
                step={0.5}
                live
                onChange={(value) => editRecognition((rec) => { rec.plate.width = value * millimetersPerUnit[store.measurementUnit] })}
              />
              <NumberRow
                property="recognition-depth"
                label={t('ui.recognition_depth', { defaultValue: 'Plate depth' })}
                value={selectedMesh.recognition.plate.depth / millimetersPerUnit[store.measurementUnit]}
                unit={store.measurementUnit}
                step={0.5}
                live
                onChange={(value) => editRecognition((rec) => { rec.plate.depth = value * millimetersPerUnit[store.measurementUnit] })}
              />
              <NumberRow
                property="recognition-thickness"
                label={t('ui.recognition_thickness', { defaultValue: 'Plate thickness' })}
                value={selectedMesh.recognition.plate.thickness / millimetersPerUnit[store.measurementUnit]}
                unit={store.measurementUnit}
                step={0.5}
                live
                onChange={(value) => editRecognition((rec) => { rec.plate.thickness = value * millimetersPerUnit[store.measurementUnit] })}
              />
              {selectedMesh.recognition.features.map((feature, index) => (
                <div key={feature.id}>
                  <NumberRow
                    property={`recognition-${feature.id}-diameter`}
                    label={`${t(feature.kind === 'hole' ? 'ui.recognition_hole' : 'ui.recognition_pocket', { defaultValue: feature.kind === 'hole' ? 'Hole' : 'Pocket' })} ${index + 1}${feature.through ? ` · ${t('ui.recognition_through', { defaultValue: 'through' })}` : ''} · Ø`}
                    value={feature.diameter / millimetersPerUnit[store.measurementUnit]}
                    unit={store.measurementUnit}
                    step={0.1}
                    live
                    onChange={(value) => editRecognition((rec) => {
                      const entry = rec.features.find((item) => item.id === feature.id)
                      if (entry) entry.diameter = value * millimetersPerUnit[store.measurementUnit]
                    })}
                  />
                  {!feature.through && (
                    <NumberRow
                      property={`recognition-${feature.id}-depth`}
                      label={`${t('ui.recognition_depth_label', { defaultValue: 'Pocket depth' })} ${index + 1}`}
                      value={feature.depth / millimetersPerUnit[store.measurementUnit]}
                      unit={store.measurementUnit}
                      step={0.1}
                      live
                      onChange={(value) => editRecognition((rec) => {
                        const entry = rec.features.find((item) => item.id === feature.id)
                        if (entry) entry.depth = value * millimetersPerUnit[store.measurementUnit]
                      })}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
          {selectedMesh.generator && (
            <div className="property-section">
              <div className="property-heading">{t('app.dimensions')}<ChevronDown size={13} /></div>
              {selectedMesh.generator.kind === 'gear' && (
                <div className="property-row">
                  <span>{t('ui.pb_type')}</span>
                  <select
                    className="material-select"
                    aria-label={t('ui.pb_type')}
                    value={selectedMesh.generator.meta?.type ?? 'spur'}
                    onChange={(event) => regenerateMesh(selectedMesh, selectedMesh.generator!.params, { ...selectedMesh.generator!.meta, type: event.currentTarget.value })}
                  >
                    {(['spur', 'helical', 'internal', 'rack'] as const).map((type) => (
                      <option key={type} value={type}>{t(`ui.pb_gear_${type}`)}</option>
                    ))}
                  </select>
                </div>
              )}
              {selectedMesh.generator.kind === 'pulley' && (
                <div className="property-row">
                  <span>{t('ui.pb_pulley_kind')}</span>
                  <select
                    className="material-select"
                    aria-label={t('ui.pb_pulley_kind')}
                    value={selectedMesh.generator.meta?.type ?? 'v'}
                    onChange={(event) => regenerateMesh(selectedMesh, selectedMesh.generator!.params, { ...selectedMesh.generator!.meta, type: event.currentTarget.value })}
                  >
                    <option value="v">{t('ui.pb_v_profile')}</option>
                    <option value="timing">{t('ui.pb_timing')}</option>
                    <option value="flat">{t('ui.pb_flat')}</option>
                    <option value="multi">{t('ui.pb_multi')}</option>
                  </select>
                </div>
              )}
              {selectedMesh.generator.kind === 'bolt' && (
                <div className="property-row">
                  <span>{t('ui.pb_head')}</span>
                  <select
                    className="material-select"
                    aria-label={t('ui.pb_head')}
                    value={selectedMesh.generator.meta?.head ?? 'hex'}
                    onChange={(event) => regenerateMesh(selectedMesh, selectedMesh.generator!.params, { ...selectedMesh.generator!.meta, head: event.currentTarget.value })}
                  >
                    <option value="hex">{t('ui.pb_head_hex')}</option>
                    <option value="socket">{t('ui.pb_head_socket')}</option>
                    <option value="square">{t('ui.pb_head_square')}</option>
                    <option value="none">{t('ui.pb_head_none')}</option>
                  </select>
                </div>
              )}
              {(GENERATED_PARAM_KEYS[selectedMesh.generator.kind as GeneratedPartKind] ?? Object.keys(selectedMesh.generator.params)).map((paramKey) => (
                <NumberRow
                  key={paramKey}
                  label={parameterLabel(paramKey)}
                  value={selectedMesh.generator!.params[paramKey] ?? GENERATED_DEFAULTS[selectedMesh.generator!.kind as GeneratedPartKind]?.[paramKey] ?? 0}
                  step={['teeth', 'sides', 'grooves', 'planets', 'holeCount', 'wheelTeeth', 'ringTeeth', 'sunTeeth', 'pinionTeeth'].includes(paramKey) ? 1 : ['pressureAngle', 'helixAngle', 'grooveAngle'].includes(paramKey) ? 0.5 : 0.1}
                  unit={['teeth', 'sides', 'grooves', 'planets', 'holeCount', 'wheelTeeth', 'ringTeeth', 'sunTeeth', 'pinionTeeth', 'taper', 'addendum', 'dedendum'].includes(paramKey) ? '' : ['pressureAngle', 'helixAngle', 'grooveAngle'].includes(paramKey) ? '°' : 'mm'}
                  live
                  onChange={(next) => regenerateMesh(selectedMesh, { ...selectedMesh.generator!.params, [paramKey]: next })}
                />
              ))}
              {Number(selectedMesh.generator.meta?.edge ?? 0) > 0 && (
                <div className="property-row">
                  <span>{t('ui.solid_edge_feature')}</span>
                  <span className="property-value">
                    {t(selectedMesh.generator.meta?.edgeRound === '1' ? 'app.fillet' : 'app.chamfer')}
                    {' '}{selectedMesh.generator.meta?.edge} <small>mm</small>
                  </span>
                  <button
                    type="button"
                    title={t('ui.solid_edge_clear')}
                    aria-label={t('ui.solid_edge_clear')}
                    onClick={() => {
                      const meta = { ...selectedMesh.generator!.meta }
                      delete meta.edge
                      delete meta.edgeRound
                      const params = { ...selectedMesh.generator!.params }
                      delete params.edge
                      regenerateMesh(selectedMesh, params, meta)
                    }}
                  >
                    <X size={12} />
                  </button>
                </div>
              )}
              {selectedMesh.generator.kind === 'hinge' && (
                <div className="property-row">
                  <span>{t('ui.pb_type')}</span>
                  <select
                    className="material-select"
                    aria-label={t('ui.pb_type')}
                    value={selectedMesh.generator.meta?.type ?? 'butt'}
                    onChange={(event) => regenerateMesh(selectedMesh, selectedMesh.generator!.params, { ...selectedMesh.generator!.meta, type: event.currentTarget.value })}
                  >
                    {HINGE_TYPES.map((type) => (
                      <option key={type} value={type}>{t(`ui.pb_hinge_${type}`)}</option>
                    ))}
                  </select>
                </div>
              )}
              {selectedMesh.generator.kind === 'hinge' && !selectedMesh.assembly && (
                <div className="property-row hinge-mount-row">
                  <span>{t('ui.hinge_mount_title')}</span>
                  <span className="property-value hinge-mount-sides">
                    {(['back', 'front', 'left', 'right'] as const).map((side) => (
                      <button key={side} type="button" className="property-action" onClick={() => mountHingeOnEdge(side)}>
                        {t(`ui.hinge_mount_${side}`)}
                      </button>
                    ))}
                  </span>
                </div>
              )}
              <button type="button" className="property-action" onClick={() => openPartBuilder(selectedMesh.generator!.kind as GeneratedPartKind, selectedMesh.id)}>
                <Settings2 size={14} />{t('ui.pb_title')}
              </button>
              <button type="button" className="property-action" onClick={() => convertMeshToTree(selectedMesh)}>
                <GitBranch size={14} />{t('ui.ft_convert', { defaultValue: 'Convert to feature tree' })}
              </button>
            </div>
          )}
          {selectedMeshSize && (
            <div className="property-section" data-mesh-size>
              <div className="property-heading">{t('app.dimensions')}<ChevronDown size={13} /></div>
              {(['x', 'y', 'z'] as const).map((axis) => (
                <div key={axis} className="property-row" data-mesh-size-axis={axis}>
                  <span>{axis.toUpperCase()}</span>
                  <span className="property-value">{selectedMeshSize[axis].toFixed(store.decimals)} <small>{store.measurementUnit}</small></span>
                </div>
              ))}
            </div>
          )}
          <div className="property-section">
            <div className="property-heading">{t('ui.props_transform')}<ChevronDown size={13} /></div>
            {(['x', 'y', 'z'] as const).map((axis, index) => (
              <NumberRow
                key={`position-${axis}`}
                property={`position-${axis}`}
                label={`${t('ui.props_position')} ${axis.toUpperCase()}`}
                unit={store.measurementUnit}
                value={(selectedMesh.position[index] * sceneMillimetres) / millimetersPerUnit[store.measurementUnit]}
                step={0.1}
                onChange={(value) => {
                  const next = [...selectedMesh.position] as [number, number, number]
                  next[index] = (value * millimetersPerUnit[store.measurementUnit]) / sceneMillimetres
                  updateMesh(selectedMesh.id, { position: next })
                }}
              />
            ))}
            {(['x', 'y', 'z'] as const).map((axis, index) => (
              <NumberRow
                key={`rotation-${axis}`}
                property={`rotation-${axis}`}
                label={`${t('ui.props_rotation')} ${axis.toUpperCase()}`}
                unit="°"
                value={selectedMesh.rotation[index]}
                step={1}
                onChange={(value) => {
                  const next = [...selectedMesh.rotation] as [number, number, number]
                  next[index] = value
                  updateMesh(selectedMesh.id, { rotation: next })
                }}
              />
            ))}
            <NumberRow
              property="scale"
              label={t('ui.props_scale')}
              value={selectedMesh.scale[0] * sceneMillimetres}
              step={0.01}
              onChange={(value) => {
                const scale = Math.max(0.01, value) / sceneMillimetres
                updateMesh(selectedMesh.id, { scale: [scale, scale, scale] })
              }}
            />
            <button type="button" className="property-action" onClick={() => updateMesh(selectedMesh.id, { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1 / sceneMillimetres, 1 / sceneMillimetres, 1 / sceneMillimetres] })}>
              <Rotate3D size={14} />{t('ui.props_reset_transform')}
            </button>
            <button type="button" className="property-action" data-mesh-split-parts onClick={splitMeshParts}><Scissors size={14} />{t('app.splitMeshParts', { defaultValue: 'Split into parts' })}</button>
            <button type="button" className="property-action" onClick={() => duplicateSelectedMesh(selectedMesh)}><Copy size={14} />{t('ui.props_duplicate')}</button>
            <button type="button" className="property-action danger" onClick={deleteSelectedMesh}><Trash2 size={14} />{t('ui.props_delete')}</button>
          </div>
        </>
      ) : selection.kind === 'plate' || selection.kind === 'holes' || selection.kind === 'body' ? (
        <>
          <div className="object-card">
            <div className="object-preview"><Cuboid size={25} strokeWidth={1.35} /></div>
            <div><strong>{selection.kind === 'holes' ? t('app.holePattern') : partDisplayName(part.name)}</strong><span>{t('app.solidMode')}</span></div>
            <button type="button" title={t('ui.props_visible')} onClick={() => setPartVisible(!partVisible)}>{partVisible ? <Eye size={15} /> : <EyeOff size={15} />}</button>
          </div>
          <div className="property-section">
            <div className="property-heading">{t('app.dimensions')}<ChevronDown size={13} /></div>
            <DimensionInput label={t('app.width')} field="width" value={part.width} unit={store.measurementUnit} update={updateDimension} onError={setToast} />
            <DimensionInput label={t('app.height')} field="height" value={part.height} unit={store.measurementUnit} update={updateDimension} onError={setToast} />
            <DimensionInput label={t('app.depth')} field="depth" value={part.depth} unit={store.measurementUnit} update={updateDimension} onError={setToast} />
            <DimensionInput label={t('app.holeDiameter')} field="holeDiameter" value={part.holeDiameter} unit={store.measurementUnit} update={updateDimension} onError={setToast} />
            <DimensionInput label={t('app.holeSpacing')} field="holeSpacing" value={part.holeSpacing} unit={store.measurementUnit} update={updateDimension} onError={setToast} />
          </div>
          <div className="property-section">
            <div className="property-heading">{t('ui.library_title')}<ChevronDown size={13} /></div>
            <button type="button" className="property-action" onClick={() => setLibraryOpen(true)}><Package size={14} />{t('ui.library_title')}</button>
            <button type="button" className="property-action" onClick={() => void addCurrentPartToLibrary()}><Plus size={14} />{t('ui.library_add_current')}</button>
            <button type="button" className="property-action danger" onClick={clearAll}><Trash2 size={14} />{t('ui.library_clear_all')}</button>
          </div>
          <div className="property-section">
            <div className="property-heading">{t('ui.props_name')}</div>
            <input
              className="property-name-input"
              aria-label={t('ui.props_name')}
              value={partDisplayName(part.name)}
              onChange={(event) => setPart({ ...part, name: event.currentTarget.value }, { history: false })}
            />
          </div>
          <div className="property-section">
            <div className="property-heading">{t('app.appearance')}<ChevronDown size={13} /></div>
            <div className="property-row">
              <span>{t('app.material')}</span>
              <select
                className="material-select"
                aria-label={t('app.material')}
                value={MATERIALS.some((preset) => preset.id === part.material) ? part.material : 'titanium'}
                onChange={(event) => {
                  const id = event.currentTarget.value
                  setPart({ ...part, material: id, color: materialPreset(id).color }, { history: false })
                }}
              >
                {MATERIALS.map((preset) => <option key={preset.id} value={preset.id}>{t(preset.labelKey)}</option>)}
              </select>
            </div>
            <div className="property-row">
              <span>{t('ui.part_color')}</span>
              <input
                type="color"
                className="part-color-input"
                aria-label={t('ui.part_color')}
                value={part.color || '#8d97a3'}
                onChange={(event) => setPart({ ...part, color: event.currentTarget.value }, { history: false })}
              />
            </div>
            <div className="part-swatches">
              {MATERIALS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`part-swatch${(part.color || '').toLowerCase() === preset.color.toLowerCase() ? ' on' : ''}`}
                  style={{ background: preset.color }}
                  title={t(preset.labelKey)}
                  aria-label={t(preset.labelKey)}
                  onClick={() => setPart({ ...part, material: preset.id, color: preset.color }, { history: false })}
                />
              ))}
              {COLOR_SWATCHES.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`part-swatch${(part.color || '').toLowerCase() === color.toLowerCase() ? ' on' : ''}`}
                  style={{ background: color }}
                  title={color}
                  aria-label={color}
                  onClick={() => setPart({ ...part, color }, { history: false })}
                />
              ))}
            </div>
          </div>
          <div className="property-section">
            <div className="property-heading">{t('app.view')}<ChevronDown size={13} /></div>
            <button type="button" className="property-action" onClick={store.toggleGrid}><Grid2X2 size={14} />{t('app.grid')}<span className={`toggle-switch ${store.gridVisible ? 'checked' : ''}`}><i /></span></button>
            <button type="button" className="property-action" onClick={store.toggleAxes}><Crosshair size={14} />{t('app.axes')}<span className={`toggle-switch ${store.axesVisible ? 'checked' : ''}`}><i /></span></button>
          </div>
        </>
      ) : (
        <>
          <div className="property-section">
            <div className="property-heading">{t('ui.tree_document')}<ChevronDown size={13} /></div>
            <div className="property-row"><span>{t('ui.tree_document')}</span><input className="property-name-input document-name-input" aria-label={t('ui.tree_document')} value={documentName} onChange={(event) => setDocumentName(event.currentTarget.value)} /></div>
            <div className="property-row"><span>{t('ui.general_units')}</span>
              <select aria-label={t('ui.general_units')} value={store.measurementUnit} onChange={(event) => store.set('measurementUnit', event.target.value as MeasurementUnit)}>
                <option value="mm">mm</option><option value="cm">cm</option><option value="m">m</option><option value="in">in</option>
              </select>
            </div>
            <div className="property-row"><span>{t('ui.doc_decimals')}</span>
              <input type="number" min={0} max={6} aria-label={t('ui.doc_decimals')} value={store.decimals} onChange={(event) => store.set('decimals', Math.max(0, Math.min(6, Math.round(Number(event.target.value) || 0))))} />
            </div>
            <div className="property-row"><span>{t('ui.doc_angle_decimals')}</span>
              <input type="number" min={0} max={4} aria-label={t('ui.doc_angle_decimals')} value={store.angleDecimals} onChange={(event) => store.set('angleDecimals', Math.max(0, Math.min(4, Math.round(Number(event.target.value) || 0))))} />
            </div>
            <div className="property-row"><span>{t('ui.tree_meshes')}</span><code className="su-code">{meshes.length}</code></div>
            <div className="property-row"><span>{t('app.body')}</span><code className="su-code">{partDisplayName(part.name)}</code></div>
          </div>
          <div className="property-section">
            <div className="property-heading">{t('app.modify')}<ChevronDown size={13} /></div>
            <button type="button" className="property-action" onClick={undoStep} disabled={!canUndoAny}><Undo2 size={14} />{t('app.undo', { defaultValue: 'Undo' })}</button>
            <button type="button" className="property-action" onClick={redoStep} disabled={!canRedoAny}><Redo2 size={14} />{t('app.redo', { defaultValue: 'Redo' })}</button>
            <button type="button" className="property-action" onClick={() => setAiMode('text')}><Ruler size={14} />{t('ui.ai_text')}</button>
          </div>
        </>
      )}

      {meshes.length > 0 && (
        <div className="property-section" data-design-solid-colors>
          <SolidColorsPanel
            meshes={meshes}
            sketchCount={savedSketches.length}
            mode={solidColorMode}
            onModeChange={setSolidColorMode}
            onAllColor={applySolidColorAll}
            onBodyColor={applySolidColorBody}
            onReset={resetSolidColors}
            selectedMeshId={selection.kind === 'mesh' ? selection.id : null}
            onSelectBody={(id) => setSelection({ kind: 'mesh', id })}
          />
        </div>
      )}

      <div className="properties-bottom">
        <button type="button" onClick={() => openSettings()}><Settings2 size={14} />{t('app.documentSettings')}</button>
        <button type="button" title={t('app.menu', { defaultValue: 'More' })} onClick={() => setMenuOpen(true)}><MoreHorizontal size={16} /></button>
      </div>
    </aside>
  ) : null

  const viewportColumn = (
    <div className="viewport-column">
      {mateMode && (
        <div className="mate-mode-banner" data-mate-mode style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 10px', fontSize: 12, background: 'var(--panel-raised)', borderBottom: '1px solid var(--border)' }}>
          <Magnet size={13} />
          <span>{t('ui.asm_magnetic_mode')}</span>
          <button type="button" data-mate-mode-exit onClick={toggleAltFaceMode} style={{ marginLeft: 'auto' }}>{t('ui.asm_tools_close')}</button>
        </div>
      )}
      <div className="document-strip">
        <span className="design-icon"><Box size={14} /></span>
        <span>{documentName}</span>
        <span className="document-status">{t('app.unsaved')}</span>
        <button type="button" title={t('app.newDesign')} onClick={newDocument}><X size={13} /></button>
        <div className="strip-spacer" />
        <button type="button" title={t('app.hide', { defaultValue: 'Hide panel' })} onClick={store.toggleTree}><PanelLeftClose size={15} /></button>
        <button type="button" title={t('app.hide', { defaultValue: 'Hide panel' })} onClick={store.toggleProperties}><PanelRightClose size={15} /></button>
      </div>
      {sketchActive ? (
        <SketchPad onSolid={addSketchSolid} onNotify={setToast} onError={reportError} parameters={parameters} />
      ) : (
        <Viewport
          selectedMeshId={selection.kind === 'mesh' ? selection.id : null}
          onSelectMesh={(id) => {
            setSelection({ kind: 'mesh', id })
            useAppStore.getState().set('propertiesVisible', true)
          }}
        />
      )}
      {!sketchActive && <div className="viewport-toolbar">
        <button type="button" title={t('app.fitView')} onClick={() => requestView('fit')}><Maximize2 size={15} /></button>
        <button type="button" title={t('app.zoomIn', { defaultValue: 'Zoom in' })} onClick={() => zoomViewportOrSketch('zoomIn')}><Plus size={16} /></button>
        <button type="button" title={t('app.zoomOut', { defaultValue: 'Zoom out' })} onClick={() => zoomViewportOrSketch('zoomOut')}><Minus size={16} /></button>
        <i />
        <button type="button" title={t('ui.action_measure')} className={tool === 'measure' ? 'active' : ''} onClick={toggleMeasure}><Ruler size={15} /></button>
        <button type="button" title={t('app.rotate', { defaultValue: 'Orbit' })} onClick={() => requestView('isometric')}><Rotate3D size={15} /></button>
        <button type="button" title={t('ui.action_screenshot')} onClick={() => void screenshot()}><Activity size={15} /></button>
        <div className="viewport-toolbar-spacer" />
        <span className="render-label"><Grid2X2 size={13} />{t('app.rendering')}</span>
      </div>}
    </div>
  )

  const colorVisionMatrix: Record<string, string> = {
    protan: '0.567 0.433 0 0 0  0.558 0.442 0 0 0  0 0.242 0.758 0 0  0 0 0 1 0',
    deutan: '0.625 0.375 0 0 0  0.7 0.3 0 0 0  0 0.3 0.7 0 0  0 0 0 1 0',
    tritan: '0.95 0.05 0 0 0  0 0.433 0.567 0 0  0 0.475 0.525 0 0  0 0 0 1 0',
  }
  const colorVisionFilter = store.colorVision === 'off' ? undefined : 'url(#symcad-color-vision)'

  return (
    <main className={`app-shell${sketchActive ? ' sketch-mode' : ''}`} data-color-vision={store.colorVision} style={{ filter: colorVisionFilter }}>
      {store.colorVision !== 'off' && (
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
          <defs>
            <filter id="symcad-color-vision" colorInterpolationFilters="sRGB">
              <feColorMatrix type="matrix" values={colorVisionMatrix[store.colorVision]} />
            </filter>
          </defs>
        </svg>
      )}
      {startScreenVisible && (
        <StartScreen
          version={version}
          recentFiles={store.recentFiles}
          onBack={dismissStartScreen}
          onNewPart={() => { dismissStartScreen(); newDocument(); setTab('design') }}
          onNewAssembly={() => {
            dismissStartScreen()
            // The assembly card starts an empty assembly and opens the kits
            // dialog, so the first components are placed in one step.
            newAssembly()
          }}
          /* File actions only leave the launcher once the file actually
             arrived; cancelling a dialog keeps the start page, which used to
             disappear and leave an empty workspace behind. */
          onOpen={() => { void openDocument().then((opened) => { if (opened) dismissStartScreen() }) }}
          onImport={() => { void importMesh().then((imported) => { if (imported) dismissStartScreen() }) }}
          onLibrary={() => { dismissStartScreen(); setLibraryOpen(true) }}
          onTutorial={() => { dismissStartScreen(); setTutorialTopic(null); setTutorialCenterOpen(true) }}
          onWhatsNew={() => { dismissStartScreen(); setTutorialTopic('whats-new-01377'); setTutorialCenterOpen(true) }}
          onDonate={() => { dismissStartScreen(); setDonateOpen(true) }}
          onReference={() => { void addReferenceImage().then((loaded) => { if (loaded) dismissStartScreen() }) }}
          onShortcuts={() => { dismissStartScreen(); setShortcutsOpen(true) }}
          onSettings={() => { dismissStartScreen(); openSettings() }}
          onRestore={() => { void restoreAutosave() }}
          onSave={() => { void saveDocument().then((saved) => { if (saved) dismissStartScreen() }) }}
          onOpenRecent={(path) => { void openRecent(path).then((opened) => { if (opened) dismissStartScreen() }) }}
          onTogglePinRecent={(path) => useAppStore.getState().toggleRecentPin(path)}
          onExample={(kind) => { dismissStartScreen(); setTab('solid'); openPartBuilder(kind) }}
          onCloseApp={() => { void window.symcad.closeWindow() }}
        />
      )}
      <header className="titlebar">
        <div className="titlebar-brand">
          <img className="brand-logo" src={symcadLogo} alt="SymCad" draggable={false} />
          <span className="brand-name">SymCad</span>
          <span className="brand-version">{version} · Beta</span>
        </div>
        <div className="quick-access">
          <button type="button" title={t('app.newDesign')} onClick={newDocument}>{store.iconsEnabled ? <CommandGlyph name="new" fallback={FilePlus2} role="file" size={17} /> : <FilePlus2 size={17} />}</button>
          <button type="button" title={t('app.open')} onClick={() => void openDocument()}>{store.iconsEnabled ? <CommandGlyph name="open" fallback={FolderOpen} role="file" size={17} /> : <FolderOpen size={17} />}</button>
          <button type="button" title={t('app.save')} onClick={() => void saveDocument()}>{store.iconsEnabled ? <CommandGlyph name="save" fallback={Save} role="file" size={17} /> : <Save size={17} />}</button>
          <button type="button" data-action="open-library" title={t('ui.library_title')} onClick={() => setLibraryOpen(true)}><Package size={17} /></button>
          <button type="button" title={t('app.screenshot')} onClick={() => void screenshot()}><Camera size={17} /></button>
          <i />
          <button type="button" title={t('app.undo', { defaultValue: 'Undo' })} disabled={!canUndoAny} onClick={undoStep}><Undo2 /></button>
          <button type="button" title={t('app.redo', { defaultValue: 'Redo' })} disabled={!canRedoAny} onClick={redoStep}><Redo2 /></button>
        </div>
        <div className="document-title">
          <span className="unsaved-dot" />
          <input
            className="document-title-input"
            aria-label={t('ui.tree_document')}
            title={t('ui.tree_document')}
            value={documentName}
            placeholder={t('start.new_part', { defaultValue: 'Jauna detaļa' })}
            onChange={(event) => setDocumentName(event.currentTarget.value)}
          />
          <ChevronDown size={13} />
        </div>
        <div className="titlebar-right">
          {!isWebBuild() && <button type="button" className="launch-button" title={t('ui.launcher_create')} onClick={() => void createShortcut('desktop')}><Rocket size={16} /></button>}
          <button type="button" className="launch-button" title={t('tutorial.title')} data-action="open-tutorial" onClick={() => { setTutorialTopic(null); setTutorialCenterOpen(true) }}><BookOpen size={16} /></button>
          <button type="button" className="launch-button" title={t('tutorial.t_whats_new_01377')} data-action="open-whats-new" onClick={() => { setTutorialTopic('whats-new-01377'); setTutorialCenterOpen(true) }}><Sparkles size={16} /></button>
          <button type="button" className="launch-button" title={t('ui.donate_title')} data-action="open-donate" onClick={() => setDonateOpen(true)}><HandHeart size={16} /></button>
          <button type="button" className="launch-button" title={t('ui.shortcuts_title')} onClick={() => setShortcutsOpen(true)}><Keyboard size={16} /></button>
          <button type="button" className="avatar-button" title={t('app.settings')} onClick={() => openSettings()}><Settings2 size={17} /></button>
          <button type="button" className="window-control" onClick={() => void window.symcad.minimizeWindow()}><Minus size={15} /></button>
          <button type="button" className="window-control" onClick={() => void window.symcad.toggleMaximizeWindow()}><Maximize2 size={13} /></button>
          <button type="button" className="window-control close" onClick={() => void window.symcad.closeWindow()}><X size={15} /></button>
        </div>
      </header>

      <nav className="workspace-tabs" aria-label={t('app.workspace')}>
        <div className="workspace-label"><span className="workspace-indicator" />{t('app.workspace')}</div>
        {RIBBON_TABS.map((item) => (
          <button type="button" key={item} data-tab={item} className={`workspace-tab ${tab === item ? 'selected' : ''}`} onClick={() => setTab(item)}>
            {t(`app.${item}`, { defaultValue: item })}
          </button>
        ))}
        <div className="workspace-tabs-end">
          {/* The search button opens the searchable palette (every command and
              setting, in all 8 languages), not the overflow menu. */}
          <button type="button" title={t('app.search')} onClick={() => setPaletteOpen(true)}><Search size={16} /></button>
          <button type="button" title={t('app.settings')} onClick={() => openSettings()}><Settings2 size={16} /></button>
          <button type="button" title={t('app.shortcuts')} data-action="menu" onClick={() => setMenuOpen((open) => !open)}><MoreHorizontal size={18} /></button>
        </div>
      </nav>

      {store.ribbonVisible && <Ribbon tab={tab} actions={actions} />}

      <section className="work-area">
        {store.treeDock === 'left' ? treePanel : propertiesPanel}
        {viewportColumn}
        {store.treeDock === 'right' ? treePanel : propertiesPanel}
      </section>

      {store.statusBarVisible && (
        <footer className="status-bar">
          <div className="status-left">
            <span className="green-dot" />
            <span>{selectedMesh ? `${t('ui.status_selected')}: ${selectedMesh.name}` : selectionLabel}</span>
            <span className="status-divider" />
            <span><Command size={12} /> {t('app.shortcuts')}</span>
          </div>
          <div className="status-center">
            {store.statusShowCoords && (coords ? (
              <>
                <span>X&nbsp; {((coords[0] * sceneMillimetres) / millimetersPerUnit[store.measurementUnit]).toFixed(store.decimals)}</span>
                <span>Y&nbsp; {((coords[1] * sceneMillimetres) / millimetersPerUnit[store.measurementUnit]).toFixed(store.decimals)}</span>
                <span>Z&nbsp; {((coords[2] * sceneMillimetres) / millimetersPerUnit[store.measurementUnit]).toFixed(store.decimals)}</span>
              </>
            ) : <span>{t('ui.status_coords')}: —</span>)}
            {measureDistance !== null && (
              <span className="status-measure">{t('ui.status_distance')}: {((measureDistance * sceneMillimetres) / millimetersPerUnit[store.measurementUnit]).toFixed(store.decimals)} {store.measurementUnit}</span>
            )}
            {measureAngle !== null && (
              <span className="status-measure">{t('ui.measure_angle')}: {measureAngle.toFixed(store.angleDecimals)}°</span>
            )}
            {measureRadius !== null && (
              <span className="status-measure">R: {((measureRadius * sceneMillimetres) / millimetersPerUnit[store.measurementUnit]).toFixed(store.decimals)} {store.measurementUnit} · Ø: {((measureRadius * 2 * sceneMillimetres) / millimetersPerUnit[store.measurementUnit]).toFixed(store.decimals)} {store.measurementUnit}</span>
            )}
          </div>
          <div className="status-right">
            <span className="status-zoom" title={t('ui.appearance_ui_scale')}>
              <button type="button" aria-label="−" onClick={() => store.set('uiScale', store.uiScale - 0.05)}><Minus size={11} /></button>
              <button type="button" onClick={() => store.set('uiScale', 1)}>{Math.round(store.uiScale * 100)}%</button>
              <button type="button" aria-label="+" onClick={() => store.set('uiScale', store.uiScale + 0.05)}><Plus size={11} /></button>
            </span>
            {store.showFps && <FpsReadout />}
            <button type="button" onClick={store.toggleGrid}><Grid2X2 size={13} />{t('app.grid')}</button>
            <span className="status-divider" />
            <button type="button" onClick={() => openSettings('general')}>{store.measurementUnit} <ChevronDown size={12} /></button>
            <button type="button" onClick={() => openSettings('advanced')}><HelpCircle size={14} /></button>
          </div>
        </footer>
      )}

      {menuOpen && (
        <>
          <button type="button" className="menu-backdrop" aria-label={t('ui.shell_done')} onClick={() => setMenuOpen(false)} />
          <div className="quick-menu">
            <div className="quick-menu-heading">
              <span className="brand-mark small"><img className="brand-logo small" src={symcadLogo} alt="" draggable={false} /></span><strong>SymCad</strong>
              <button type="button" onClick={() => setMenuOpen(false)}><X size={15} /></button>
            </div>
            <button type="button" onClick={newDocument}><FilePlus2 size={16} />{t('app.newDesign')}<kbd>Ctrl+N</kbd></button>
            <button type="button" onClick={() => void openDocument()}><FolderOpen size={16} />{t('app.open')}<kbd>Ctrl+O</kbd></button>
            <button type="button" onClick={() => void saveDocument()}><Save size={16} />{t('app.save')}<kbd>Ctrl+S</kbd></button>
            <div className="quick-menu-divider" />
            <button type="button" onClick={() => { setMenuOpen(false); void importMesh() }}><FolderOpen size={16} />{t('ui.action_import_mesh')}<kbd>Ctrl+I</kbd></button>
            <button type="button" onClick={() => { setMenuOpen(false); void exportMesh('stl') }}><Save size={16} />{t('ui.action_export_stl')}</button>
            <button type="button" onClick={() => { setMenuOpen(false); void exportMesh('obj') }}><Save size={16} />{t('ui.action_export_obj')}</button>
            <button type="button" onClick={() => { setMenuOpen(false); void exportMesh('3mf') }}><Save size={16} />{t('ui.action_export_3mf')}</button>
            <button type="button" onClick={() => { setMenuOpen(false); void screenshot() }}><Activity size={16} />{t('ui.action_screenshot')}</button>
            <div className="quick-menu-divider" />
            <button type="button" onClick={toggleMeasure}><Ruler size={16} />{t('ui.action_measure')}<kbd>M</kbd></button>
            <button type="button" onClick={() => startMeasure('angle')}><Ruler size={16} />{t('ui.measure_angle_mode')}</button>
            <button type="button" onClick={() => startMeasure('planeAngle')}><Ruler size={16} />{t('ui.measure_plane_angle_mode')}</button>
            {(measureDistance !== null || measureAngle !== null || measureRadius !== null) && <button type="button" onClick={clearMeasure}><Trash2 size={16} />{t('ui.action_clear_measure')}</button>}
            <div className="quick-menu-divider" />
            <button type="button" onClick={() => { setMenuOpen(false); setPaletteOpen(true) }}><Search size={16} />{t('ui.palette_title')}<kbd>Ctrl+K</kbd></button>
            <button type="button" onClick={() => { setMenuOpen(false); setShortcutsOpen(true) }}><Keyboard size={16} />{t('ui.shortcuts_title')}</button>
            <button type="button" data-action="check-updates" onClick={() => { setMenuOpen(false); openSettings('updates') }}><Download size={16} />{t('ui.upd_check')}</button>
            <button type="button" data-action="report-problem" onClick={openProblemReport}><Bug size={16} />{t('ui.report_title')}</button>
            <button type="button" data-action="symcad-website" onClick={() => { setMenuOpen(false); setWebsiteOpen(true) }}><QrCode size={16} />{t('ui.site_help')}</button>
            <button type="button" data-action="open-start" onClick={() => { setMenuOpen(false); setStartScreenVisible(true) }}><FilePlus2 size={16} />{t('start.title', { defaultValue: 'Sākuma ekrāns' })}</button>
            {!isWebBuild() && <button type="button" onClick={() => { setMenuOpen(false); void createShortcut('desktop') }}><Rocket size={16} />{t('ui.launcher_create')}</button>}
            {store.recentFiles.length > 0 && <>
              <div className="quick-menu-divider" />
              <div className="quick-menu-label">{t('ui.recent_title')}</div>
              {store.recentFiles.slice(0, 4).map((file) => (
                <button key={file.path} type="button" onClick={() => { setMenuOpen(false); void openRecent(file.path) }}><FolderOpen size={16} />{file.name}</button>
              ))}
            </>}
            <div className="quick-menu-divider" />
            <button type="button" onClick={() => { setSettingsOpen(true); setMenuOpen(false) }}><Settings2 size={16} />{t('app.settings')}</button>
            <div className="quick-menu-divider" />
            <button type="button" className="quick-menu-exit" data-action="exit-app" onClick={() => { setMenuOpen(false); void window.symcad.quitApp() }}><Power size={16} />{t('ui.action_exit')}</button>
            <div className="quick-menu-foot">SymCad · {version}</div>
          </div>
        </>
      )}

      {tutorialCenterOpen && (
        <Suspense fallback={null}>
          <TutorialCenter initialTopic={tutorialTopic} onClose={() => { setTutorialCenterOpen(false); setTutorialTopic(null) }} />
        </Suspense>
      )}

      {patternPrompt && patternAnchor && (
        <>
          <div className="pattern-popover-backdrop" onClick={() => setPatternPrompt(null)} />
          <section
            className="pattern-popover"
            role="dialog"
            aria-label={t('ui.pattern_count_title', { defaultValue: 'Cik kopijas izveidot?' })}
            style={{ left: patternAnchor.left, top: patternAnchor.top }}
            onClick={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <strong>{t('ui.pattern_count_title', { defaultValue: 'Cik kopijas izveidot?' })}</strong>
                <small>{t(PATTERN_HINTS[patternPrompt].key, { defaultValue: PATTERN_HINTS[patternPrompt].text })}</small>
              </div>
              <button type="button" className="pattern-close" onClick={() => setPatternPrompt(null)} title={t('ui.pattern_count_cancel', { defaultValue: 'Atcelt' })}><X size={14} /></button>
            </header>
            {/* One click on a number builds the pattern — the common counts
                need no separate confirmation step. */}
            <div className="pattern-count-chips">
              {PATTERN_CHOICES[patternPrompt].map((value) => (
                <button key={value} type="button" onClick={() => commitPatternCount(patternPrompt, value)}>{value}</button>
              ))}
            </div>
            <div className="pattern-custom">
              <input
                type="number"
                min={2}
                max={999}
                aria-label={t('ui.pattern_count_copies', { defaultValue: 'Kopijas (skaitot ar oriģinālu)' })}
                value={patternCount}
                onChange={(event) => setPatternCount(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter') commitPatternCount(patternPrompt, Number(patternCount)) }}
              />
              <button type="button" className="accent-button" onClick={() => commitPatternCount(patternPrompt, Number(patternCount))}>
                {t('ui.pattern_count_apply', { defaultValue: 'Izveidot' })}
              </button>
            </div>
            <small className="pattern-note">{t('ui.pattern_count_copies', { defaultValue: 'Kopijas (skaitot ar oriģinālu)' })}</small>
          </section>
        </>
      )}

      {settingsOpen && (
        <SettingsDialog
          section={settingsSection}
          onSectionChange={setSettingsSection}
          onClose={() => setSettingsOpen(false)}
          onNotify={setToast}
          iconThemes={iconThemes}
          onReloadIconThemes={reloadIconThemes}
          version={version}
          metadata={documentMeta}
          onMetadataChange={saveDocumentMeta}
          onOpenDonate={() => { setSettingsOpen(false); setDonateOpen(true) }}
        />
      )}

      {websiteOpen && <WebsiteDialog onClose={() => setWebsiteOpen(false)} onNotify={setToast} />}
      {donateOpen && <DonateDialog onClose={() => setDonateOpen(false)} />}

      {reportOpen && (
        <ProblemReportDialog
          documentName={documentName}
          projectContents={reportProject}
          lastFailure={issues[0] ? [issues[0].text, issues[0].detail].filter(Boolean).join(' — ') : ''}
          appVersion={version ?? ''}
          onClose={() => setReportOpen(false)}
          onNotify={setToast}
        />
      )}

      {aiMode && <AiDialog mode={aiMode} onClose={() => setAiMode(null)} onOpenAiSettings={() => { setAiMode(null); openSettings('ai') }} />}

      {advancedOpen && (
        <Suspense fallback={null}>
          <AdvancedToolsDialog
            meshes={meshes}
            selectedId={selection.kind === 'mesh' ? selection.id : undefined}
            documentName={documentName}
            initialTab={advancedTab ?? undefined}
            configurations={configurations}
            parameters={parameters}
            namedViews={namedViews}
            metadata={documentMeta}
            onSaveParameters={saveParameters}
            onSaveNamedViews={saveNamedViews}
            onApplyParameters={applyDocumentParameters}
            onRequestPose={(pose: CameraPose) => useToolStore.getState().requestPose(pose)}
            getDocumentContents={() => serializeSymCadDocument({
              name: documentName,
              part,
              partVisible,
              sketches: useSketchStore.getState().saved,
              meshes: useMeshStore.getState().meshes.map(meshToSaved),
              configurations: configurationsRef.current,
              parameters: parametersRef.current,
              namedViews: namedViewsRef.current,
          metadata: documentMetaRef.current,
              appVersion: version ?? undefined,
            })}
            onClose={() => setAdvancedOpen(false)}
            onAddGeometry={addGeometryToScene}
            onApplyOperations={applyFeatureOperations}
            onApplyConfiguration={applyConfigurationToMesh}
            onRestoreDocument={restoreFromHistory}
            onPose={applyMotionPoses}
            onExport={(request) => void window.symcad.exportFile(request)}
            onImportExchange={(kind) => void importExchangeFile(kind)}
            onSaveConfigurations={saveConfigurations}
            onToast={setToast}
          />
        </Suspense>
      )}

      {manufacturingOpen && (
        <Suspense fallback={null}>
          <ManufacturingDialog
            meshes={meshes}
            selectedId={selection.kind === 'mesh' ? selection.id : undefined}
            initialTab={manufacturingTab ?? undefined}
            onClose={() => setManufacturingOpen(false)}
            onAddGeometry={addGeometryToScene}
            onRemoveGeometry={(id) => removeMesh(id)}
            onPose={applyMotionPoses}
            onExport={(request) => void window.symcad.exportFile(request)}
            onToast={setToast}
          />
        </Suspense>
      )}

      {skeletonOpen && <SkeletonViewDialog onClose={() => setSkeletonOpen(false)} />}

      {assemblyDialog && (
        <AssemblyToolsDialog
          key={assemblyDialog}
          mode={assemblyDialog}
          meshes={meshes}
          selectedMeshId={selection.kind === 'mesh' ? selection.id : null}
          onClose={() => setAssemblyDialog(null)}
          onMirror={mirrorSelectedComponent}
          onFormSubassembly={formSubassembly}
          onDissolveSubassemblies={dissolveSubassemblies}
        />
      )}

      {surfaceTool && (
        <SurfaceToolsDialog
          key={surfaceTool}
          kind={surfaceTool}
          mesh={selectedMesh ?? null}
          onClose={() => setSurfaceTool(null)}
          onApply={applySurfaceTool}
        />
      )}

      {sheetTool && (
        <SheetToolsDialog
          key={sheetTool}
          kind={sheetTool}
          mesh={selectedMesh ?? null}
          otherMeshes={meshes.filter((mesh) => mesh.visible && mesh.id !== selectedMesh?.id)}
          onClose={() => setSheetTool(null)}
          onApply={applySheetTool}
        />
      )}

      {libraryOpen && (
        <LibraryDialog
          canAddSelected={sceneObjects.length > 0 || partVisible}
          onClose={() => setLibraryOpen(false)}
          onAddSelected={addSelectedToLibrary}
          onAddFile={(categoryId) => void addFileToLibrary(categoryId)}
          onInsert={insertLibraryItem}
          onInsertPreset={insertDrawingPart}
          onInsertGear={insertGearPreset}
          onInsertPulley={insertPulleyPreset}
          onInsertFeatureTree={insertFeatureTreePreset}
          onInsertTruck={insertTruckModel}
          onOpenAssembly={(kitId) => { setLibraryOpen(false); openAssemblyKits(kitId) }}
          onClearAll={clearAll}
        />
      )}

      {assemblyKitsOpen && (
        <AssemblyKitsDialog
          initialKit={assemblyKitInitial}
          onClose={() => setAssemblyKitsOpen(false)}
          onCreate={createAssemblyKit}
        />
      )}

      {builderKind && (
        <PartBuilderDialog
          initialKind={builderKind}
          baseHeight={selectedMesh ? partTopMillimetres(selectedMesh) : meshes.length ? partTopMillimetres(meshes[meshes.length - 1]) : 0}
          editing={(() => {
            const target = builderEditId ? meshes.find((mesh) => mesh.id === builderEditId) : undefined
            return target?.generator
              ? { name: target.name, params: target.generator.params, meta: target.generator.meta }
              : undefined
          })()}
          onClose={closePartBuilder}
          onCreate={createGeneratedPart}
        />
      )}

      {solidFeature && (
        <SolidFeatureDialog
          key={solidFeature}
          kind={solidFeature}
          hasGenerator={!!solidTarget?.generator}
          partKind={solidTarget?.generator?.kind}
          unit={solidTarget ? meshUnit(solidTarget) : 1}
          onViewSide={(side) => requestView(side)}
          previewFor={previewSolidFeature}
          refreshKey={solidTarget?.geometry.uuid}
          initial={(() => {
            if (solidFeature === 'hole' && solidTarget?.holeFeature?.holes?.length) {
              const first = solidTarget.holeFeature.holes[0]
              return {
                size: first.diameter,
                offsetX: first.x,
                offsetZ: first.z,
                through: first.through,
                depth: first.depth,
                from: first.from,
                holeSide: first.side,
                offsetY: first.offsetY,
                threaded: first.threaded,
                pitch: first.pitch,
                holeType: first.holeType,
                headDiameter: first.headDiameter,
                headDepth: first.headDepth,
                holes: solidTarget.holeFeature.holes,
              }
            }
            const stored = solidTarget?.solidFeature
            if (stored && stored.kind === solidFeature) return { ...stored.options }
            const feature = solidTarget?.edgeFeature
            if (!feature) return undefined
            const sameKind = feature.kind === solidFeature
            // The stored per-edge sides also restore the dialog's global side:
            // a generated part records its choice on every picked edge.
            const savedSides = Object.values(feature.sides ?? {})
            const allInner = savedSides.length > 0 && savedSides.every((side) => side === 'inner')
            return {
              // Switching between Noapaļot and Šķautņot keeps the picked edges
              // and the screw-head seat; only the type changes.
              ...(sameKind ? { size: feature.size, angle: feature.angle ?? 45 } : {}),
              ...(savedSides.length ? { side: allInner ? 'inner' as const : 'outer' as const } : {}),
              ...(feature.holeRim ? {
                holeRim: true,
                holeRimType: feature.holeRimType ?? 'countersink',
                holeRimSide: feature.holeRimSide ?? 'top',
                holeRimDepth: feature.holeRimDepth ?? 3,
                holeRimRadius: feature.holeRimRadius ?? 6,
              } : {}),
            }
          })()}
          holeBounds={(() => {
            // Use the uncut base when the part already carries holes: thread
            // ridges stick out slightly and would otherwise shift the edge
            // distances by a fraction of a millimetre.
            const geometry = solidTarget?.holeFeature?.base ?? solidTarget?.geometry
            if (!geometry) return undefined
            if (!geometry.boundingBox) geometry.computeBoundingBox()
            const box = geometry.boundingBox
            return box ? { minX: box.min.x, maxX: box.max.x, minY: box.min.y, maxY: box.max.y, minZ: box.min.z, maxZ: box.max.z } : undefined
          })()}
          canRemove={(!!solidTarget?.edgeFeature && solidTarget.edgeFeature.kind === solidFeature)
            || (!!solidTarget?.solidFeature && solidTarget.solidFeature.kind === solidFeature)
            || (solidFeature === 'hole' && (solidTarget?.holeFeature?.holes?.length ?? 0) > 0)}
          onRemove={removeSolidFeature}
          onClose={closeSolidFeature}
          onApply={applySolidFeature}
        />
      )}

      {textOnBodyOpen && (
        <TextOnBodyDialog
          onClose={() => setTextOnBodyOpen(false)}
          onApply={applyTextFeature}
        />
      )}

      {splitMeshId && (
        <SplitMeshDialog
          onClose={() => useSplitStore.getState().close()}
          onApply={applySplitMesh}
        />
      )}

      {threadOpen && (
        <ThreadDialog
          onClose={() => useThreadStore.getState().close()}
          onApply={applyThreadExisting}
        />
      )}

      <CommandPalette open={paletteOpen} commands={paletteCommands} onClose={() => setPaletteOpen(false)} />
      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
      {stlPlaneOpen && (
        <ExportPlaneDialog
          plane={stlPlane}
          onPick={setStlPlane}
          unit={stlUnit}
          onPickUnit={setStlUnit}
          onClose={() => setStlPlaneOpen(false)}
          onExport={() => { setStlPlaneOpen(false); void exportMesh('stl', stlPlane, stlUnit) }}
        />
      )}

      {contextMenu && (() => {
        const menuHeight = 790
        const top = Math.max(8, Math.min(contextMenu.y, window.innerHeight - menuHeight))
        return (
        <div
          className="context-menu"
          style={{
            left: Math.min(contextMenu.x, Math.max(8, window.innerWidth - 270)),
            top,
            maxHeight: Math.max(240, window.innerHeight - top - 12),
          }}
          onPointerDown={(event) => event.stopPropagation()}
          onContextMenu={(event) => event.preventDefault()}
        >
          {[
            {
              title: t('ui.ctx_file'),
              items: [
                { label: t('start.new_part'), run: newDocument },
                { label: t('start.new_assembly'), run: newAssembly },
                { label: t('app.open'), run: () => void openDocument() },
                { label: t('app.save'), run: () => void saveDocument() },
              ],
            },
            {
              title: t('ui.ctx_sketch'),
              items: [
                { label: t('app.sketchCreate'), run: () => openSketch('rect') },
                { label: t('ui.sk_dims_title'), run: () => openSketch('dimLinear') },
              ],
            },
            {
              title: t('ui.ctx_solid'),
              items: [
                { label: t('app.extrude'), run: () => openSketchSolid('extrude') },
                { label: t('app.revolve'), run: () => openSketchSolid('revolve') },
                { label: t('app.hole'), run: () => openSolidFeature('hole') },
                { label: t('app.fillet'), run: () => openSolidFeature('fillet') },
                { label: t('app.chamfer'), run: () => openSolidFeature('chamfer') },
                { label: t('app.shell'), run: () => openSolidFeature('shell') },
              ],
            },
            {
              title: t('ui.ctx_edit'),
              items: [
                { label: t('ui.props_duplicate'), run: () => selectedMesh && duplicateSelectedMesh(selectedMesh), disabled: !selectedMesh },
                { label: t('ui.props_delete'), run: deleteSelectedMesh, disabled: !selectedMesh },
                {
                  label: t('ui.props_visible'),
                  run: () => selectedMesh && updateMesh(selectedMesh.id, { visible: !selectedMesh.visible }),
                  disabled: !selectedMesh,
                },
                { label: t('app.undo', { defaultValue: 'Undo' }), run: undoStep, disabled: !canUndoAny },
                { label: t('app.redo', { defaultValue: 'Redo' }), run: redoStep, disabled: !canRedoAny },
              ],
            },
            {
              title: t('ui.ctx_view'),
              items: [
                { label: t('app.fitView'), run: () => requestView('fit') },
                { label: t('app.isometric', { defaultValue: 'Isometric' }), run: () => requestView('isometric') },
                { label: t('app.front'), run: () => requestView('front') },
                { label: t('app.top'), run: () => requestView('top') },
                { label: t('app.measure'), run: () => startMeasure('distance') },
              ],
            },
            {
              title: t('ui.ctx_help'),
              items: [
                { label: t('ui.library_title'), run: () => setLibraryOpen(true) },
                { label: t('tutorial.title'), run: () => { setTutorialTopic(null); setTutorialCenterOpen(true) } },
                { label: t('tutorial.t_whats_new_01377'), run: () => { setTutorialTopic('whats-new-01377'); setTutorialCenterOpen(true) } },
                { label: t('app.settings'), run: () => openSettings() },
              ],
            },
          ].map((section) => (
            <div className="context-section" key={section.title}>
              <span className="context-title">{section.title}</span>
              {section.items.map((item) => (
                <button
                  key={`${section.title}-${item.label}`}
                  type="button"
                  disabled={"disabled" in item ? item.disabled : false}
                  onClick={() => { setContextMenu(null); item.run() }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ))}
        </div>
        )
      })()}

      {heavyJob && (
        <div className="heavy-overlay" role="status" aria-live="polite" data-heavy>
          <span className="ai-spinner" />
          <span>{heavyJob}</span>
        </div>
      )}

      {issues.length > 0 && (
        <aside className="issue-panel" role="alert" aria-live="assertive" data-issue-count={issues.length} aria-label={t('ui.err_title')}>
          <header>
            <strong>{t('ui.err_title', { defaultValue: 'Kļūdas' })}</strong>
            <button type="button" onClick={() => setIssues([])}>{t('ui.err_clear', { defaultValue: 'Notīrīt' })}</button>
          </header>
          <ul>
            {issues.map((issue) => (
              <li key={issue.id} data-issue={issue.id}>
                <span>{issue.text}</span>
                {issue.detail && <small>{issue.detail}</small>}
                <button type="button" aria-label={t('ui.err_close')} onClick={() => setIssues((current) => current.filter((entry) => entry.id !== issue.id))}>✕</button>
              </li>
            ))}
          </ul>
        </aside>
      )}

      {truckLoad && (
        <TruckLoadDialog
          loaded={truckLoad.loaded}
          total={truckLoad.total}
          error={truckLoad.error}
          onRetry={() => { void insertTruckModel() }}
          onClose={() => setTruckLoad(null)}
        />
      )}

      {toast && <div className="toast-message"><span className="green-dot" />{toast}</div>}

      <UpdateBanner />

      <AiProgressHud opened={aiMode !== null} />
    </main>
  )
}

/**
 * Floating chip with the live AI generation progress. It sits outside the AI
 * dialog on purpose: closing "Teksts uz CAD" or "Rasējuma analīze" used to be
 * the only way to work on the part — and the progress vanished with it. The
 * run keeps going in the job store, so the chip survives and shows percentage,
 * received characters and elapsed seconds until the answer lands.
 */
function AiProgressHud({ opened }: { opened: boolean }) {
  const { t } = useTranslation()
  const kind = useAiJobStore((state) => state.kind)
  const percent = useAiJobStore((state) => state.percent)
  const receivedChars = useAiJobStore((state) => state.receivedChars)
  const streamed = useAiJobStore((state) => state.streamed)
  const startedAt = useAiJobStore((state) => state.startedAt)
  const timeoutSeconds = useAppStore((state) => state.aiTimeoutSeconds)
  const [, tick] = useState(0)
  useEffect(() => {
    if (kind !== 'running' || streamed) return
    const timer = window.setInterval(() => tick((value) => value + 1), 500)
    return () => window.clearInterval(timer)
  }, [kind, streamed])
  if (kind !== 'running') return null
  const livePercent = streamed
    ? Math.round(percent)
    : Math.round(Math.min(95, ((Date.now() - (startedAt ?? Date.now())) / (Math.max(5, timeoutSeconds) * 1000)) * 100))
  return (
    <div className={`ai-hud${opened ? ' overlapped' : ''}`} role="status">
      <span className="ai-spinner" />
      <strong>{t('ai.progressTitle', { defaultValue: 'MI strādā' })}</strong>
      <span className="ai-hud-percent">{livePercent}%</span>
      <span>{receivedChars > 0 ? t('ai.charsReceived', { chars: receivedChars, defaultValue: `${receivedChars} rakstzīmes` }) : t('ai.streamFallback', { defaultValue: 'bez straumēšanas' })}</span>
    </div>
  )
}



