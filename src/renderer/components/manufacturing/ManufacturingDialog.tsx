import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { BufferGeometry } from 'three'
import type { ImportedMesh } from '../../store/useToolStore'
import type { AdvancedExportRequest, AdvancedPose } from '../advanced/AdvancedToolsDialog'
import { exportStepBrep, recognizeSurfaces } from '../../features/manufacturing/brep'
import { CAM_MATERIALS, CAM_TOOLS, POSTS, allCamTools, planCam, toGcode, toolpathSvg, type CamJob, type PostKind } from '../../features/manufacturing/cam'
import { parseDxf, parseSvg, polylinesToGeometry, polylinesToSvg, type Polyline2 } from '../../features/manufacturing/dxfImport'
import { BEND_MATERIALS, flatPattern, flatPatternDxf, flatPatternSvg, type FlatOptions, type FlatProfile } from '../../features/manufacturing/sheetFlat'
import { solveMates, type Mate, type MateKind } from '../../features/manufacturing/mates'
import { bomTotals, explodedOffsets, interferencePairs, obbOf, rollupBom, type AssemblyItem, type BomLine } from '../../features/manufacturing/assembly'
import { applyBomEquations, parseBomEquations } from '../../features/manufacturing/bomEquations'
import { stackUp, type StackMethod, type ToleranceContributor } from '../../features/manufacturing/tolerance'
import { DEFAULT_RATES, MATERIAL_PRICES, estimateQuote, stockMass } from '../../features/manufacturing/costing'
import { diffBodies, fingerprint, repairGeometry, snapshotBodies, type BodySnapshot } from '../../features/manufacturing/docAudit'
import { DEFAULT_CASES, feaReportMarkdown, runLoadCases, type CaseResult, type LoadCase } from '../../features/manufacturing/feaReport'
import { MacroRecorder, validateMacro } from '../../features/manufacturing/macro'
import type { FeaOptions } from '../../features/analysis/fea'
import { SHEET_MATERIALS, FURNITURE_MATERIALS, cuttingSuggestion, laserPresetFor, sheetMaterialById } from '../../features/manufacturing/materials'
import {
  addCustomTool, allTools, clearCustomTools, isCustomTool, removeCustomTool, toolById,
  type ToolChangeMode, type ToolKind, type ToolSpec,
} from '../../features/manufacturing/toolLibrary'
import { FEATURE_CATALOG, SETUP_NOTES, allFeatureOps, featureSpec, opsBySetup, type FurnitureFeature, type FurnitureKind } from '../../features/manufacturing/furniture'
import { buildFurnitureGeometry } from '../../features/manufacturing/furnitureGeometry'
import { FURNITURE_PRESET_GROUPS, FURNITURE_PRESETS, furniturePresetById } from '../../features/manufacturing/furnitureParts'
import { DEFAULT_MACHINE, buildFurnitureProgram, type MachineSettings, type PostKind as FurnPost } from '../../features/manufacturing/toolpath'
import { LASER_POSTS, addLaserOps, laserGcode, laserPreviewSvg, planLaser, type LaserJob, type LaserMode, type LaserPost } from '../../features/manufacturing/laser'
import { parseLaserGcode } from '../../features/manufacturing/laserGcode'
import { grayscaleFromRgba, imageToLaserOps, type LaserImageMode } from '../../features/manufacturing/laserImage'
import { useAppStore } from '../../store/useAppStore'
import { themeIsLight } from '../../themes/theme'
import { furnitureLaserHoles, matchesFurniturePart } from '../../features/manufacturing/laserHoles'
import {
  buildComposition, compositionHardwareLines, defaultCompositionUnit, layoutComposition,
  type FurnitureComposition,
} from '../../features/manufacturing/furnitureComposition'
import {
  EDGE_THICKNESSES, FURNITURE_PROJECTS, WALL_MOUNT_HEIGHT, buildFurnitureProject, defaultProjectOptions, projectArea,
  railBayIndexes, railBays, railSpecs,
  type DividerLayoutEntry, type FurnitureProject, type FurnitureProjectKind, type PartEdge, type ProjectOptions, type ShelfLayoutEntry,
} from '../../features/manufacturing/furnitureProjects'
import { fittingGlyph } from '../../features/manufacturing/fittingIcons'
import { formatDimension, roundDimension } from '../../features/manufacturing/furnitureDimensions'
import {
  STANDARD_FEATURES, insertDividerPart, insertShelfParts, removeFeaturesOfKind, removePartAndSelect, standardFeatureFor,
  type StandardFeatureKind,
} from '../../features/manufacturing/furnitureProjectEdits'
import { bodyColor, libraryThumbnail } from '../../features/manufacturing/furniturePreview'
import {
  DEFAULT_WOOD_COLOR, WOOD_COLOR_PRESETS, isWoodMaterial, normalizeWoodColor, partWoodColor, woodColorMode,
  type WoodColorMode,
} from '../../features/manufacturing/furnitureColors'
import { CATALOG_SECTIONS, FURNITURE_CATALOG, catalogCounts, catalogFinishText, catalogProject, catalogThumbnail, type CatalogEntry, type CatalogSection } from '../../features/manufacturing/furnitureCatalog'
import { localizeCatalogName, localizeSampleName } from '../../features/manufacturing/catalogNames'
import FurnitureInspect from './FurnitureInspect'
import FurnitureCompositionCard from './FurnitureCompositionCard'
import { assembledProjectSceneGroups, combinedProjectGcode, splitProjectGeometry, projectProgramsSummary } from '../../features/manufacturing/furnitureProjectGeometry'
import { cutServiceClipboard, cutServiceCsv, cutServiceSummary, serviceCutList, type CutListHeaders } from '../../features/manufacturing/cutService'
import {
  DEFAULT_CUT_LAYOUT, cutLayout, cutPlanHtml, cutSheetSvg,
  type CutLayoutOptions, type CutLayoutTexts,
} from '../../features/manufacturing/cutLayout'
import { addFurnitureSamples, removeFurnitureFromLibrary, saveFurnitureToLibrary, seedFurnitureLibrary, type FurnitureLibraryEntry } from '../../features/manufacturing/furnitureLibrary'
import { fittingFeatures, loadHardwareLibrary, removeFitting, saveFitting, type CustomFitting } from '../../features/manufacturing/hardwareLibrary'
import {
  DEFAULT_LABEL_OPTIONS, labelPreviewHtml, labelPrintHtml, labelSheetHtml, partMachining,
  type LabelTexts,
} from '../../features/manufacturing/partLabels'
import { CONNECTOR_SYSTEMS, DRAWER_SYSTEMS, HINGE_SYSTEMS, LIFT_SYSTEMS, PROFILE_HANDLES, hardwareLines, hingeById } from '../../features/manufacturing/furnitureHardware'
import {
  FITTING_KINDS, defaultHandleModel, fittingById, fittingCaption, fittingFor, fittingKindName, handleModelFor, handleModelsFor,
  type FittingKind,
} from '../../features/manufacturing/furnitureFittings'
import {
  attachFitting, attachedQuantity, customFittingAsModel, fittingImageData, loadFittingModels,
  removeAttachedFitting, removeFittingModel, saveFittingModel, type CustomFittingModel,
} from '../../features/manufacturing/customFittings'
import { filterTimeline, simulateCam, simulateFurniture, simulateLaser, simulationSvg, stepKindKey, type SimProcessFilter } from '../../features/manufacturing/simulation'
import { nestContourJob, parseCncGcode } from '../../features/manufacturing/cncGcode'
import { sheetSimPass as sheetSimPassPlan, sheetSimulation, sheetSimulationSvg, type SheetSimPass, type SheetSimPlan } from '../../features/manufacturing/sheetSimulation'
import {
  SHEET_SIZES, customSheet, cutListCsv, defaultNestConfig, nestPro, nestProDxf, nestProSvg, partsFromFootprints, sheetStock,
  type CutListCsvHeaders, type NestConfig, type SheetStock,
} from '../../features/manufacturing/nestPro'

/** Millimetres per scene unit, matching the rest of the renderer. */
const MM = 25

/** Millimetres per geometry unit; sketch solids are stored at 1/25 mm. */
const unitOf = (mesh: ImportedMesh) => (mesh.sketchSource || mesh.labelKey?.startsWith('ui.sk_op_') ? MM : 1)

function mmGeometry(geometry: BufferGeometry, perUnit = 1): BufferGeometry {
  const clone = geometry.clone()
  if (perUnit !== 1) clone.scale(perUnit, perUnit, perUnit)
  clone.computeBoundingBox()
  return clone
}

/** Scene position of a body expressed in the same unit as its geometry. */
const positionInGeometryUnits = (mesh: ImportedMesh): [number, number, number] => {
  const unit = unitOf(mesh)
  return [mesh.position[0] * unit, mesh.position[1] * unit, mesh.position[2] * unit]
}

const footprint = (geometry: BufferGeometry): { width: number; depth: number } => {
  geometry.computeBoundingBox()
  const box = geometry.boundingBox
  if (!box) return { width: 1, depth: 1 }
  return { width: Math.max(1, box.max.x - box.min.x), depth: Math.max(1, box.max.z - box.min.z) }
}

/** Tool label with the kind translated; the bit names stay shop-standard. */
const toolKindLabel = (kind: string, diameter: number, tx: (key: string) => string): string =>
  `${tx(`toolkind_${kind}`)} Ø${diameter}`

const massKg = (geometryMm: BufferGeometry, material: string): number => {
  const entry = MATERIAL_PRICES.find((candidate) => candidate.id === material) ?? MATERIAL_PRICES[0]
  const volumeCm3 = Math.abs(fingerprint(geometryMm).volume) / 1000
  return Math.round((volumeCm3 * entry.density) / 1000 * 10000) / 10000
}

export interface ManufacturingDialogProps {
  meshes: ImportedMesh[]
  selectedId?: string
  initialTab?: string
  onClose: () => void
  onAddGeometry: (
    name: string,
    geometry: BufferGeometry,
    appearance?: { color?: string; material?: string },
    placement?: { keepPlacement?: boolean },
  ) => string
  onRemoveGeometry: (id: string) => void
  onExport: (request: AdvancedExportRequest) => void
  onToast: (message: string) => void
  onPose: (poses: AdvancedPose[]) => void
}

type TabKey =
  | 'brep' | 'cam' | 'furniture' | 'project' | 'labels' | 'laser' | 'simulation' | 'import' | 'nesting' | 'sheet' | 'mates' | 'bom'
  | 'clash' | 'tolerance' | 'cost' | 'audit' | 'analysis' | 'macro' | 'settings'

const TABS: TabKey[] = [
  'brep', 'cam', 'furniture', 'project', 'labels', 'laser', 'simulation', 'import', 'nesting', 'sheet', 'mates', 'bom',
  'clash', 'tolerance', 'cost', 'audit', 'analysis', 'macro', 'settings',
]

/** Furniture part being edited; shared with the simulation tab. */
export interface FurnitureJob {
  presetId: string
  material: string
  width: number
  height: number
  thickness: number
  features: FurnitureFeature[]
}

const label = { fontSize: 12, color: 'var(--text-dim)', display: 'block', marginBottom: 3 } as const
const input = {
  width: '100%', padding: '5px 7px', fontSize: 12, borderRadius: 5,
  border: '1px solid var(--border)', background: 'var(--field-bg)', color: 'var(--text)',
} as const
const button = {
  padding: '5px 10px', fontSize: 12, borderRadius: 5, cursor: 'pointer',
  border: '1px solid var(--border)', background: 'var(--accent-soft)', color: 'inherit',
} as const
const card = {
  border: '1px solid var(--border)', borderRadius: 7, padding: '8px 10px', marginBottom: 10,
  background: 'var(--panel-bg)',
} as const
/** The sheet the technical drawings are printed on: paper stays paper in every theme. */
const PAPER_BG = '#e2e8f0'

function Row({ children }: { children: React.ReactNode }) {
  return <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 8 }}>{children}</div>
}

function Field({ text, children }: { text: string; children: React.ReactNode }) {
  return <div style={{ minWidth: 96, flex: '0 0 auto' }}><span style={label}>{text}</span>{children}</div>
}

function Note({ text }: { text: string }) {
  return <p style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-dim)', margin: '0 0 10px' }}>{text}</p>
}

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
      <thead>
        <tr>{head.map((title, column) => <th key={column} style={{ textAlign: 'left', padding: '3px 6px', borderBottom: '1px solid var(--border)', fontSize: 11.5 }}>{title}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((cells, index) => (
          <tr key={index}>{cells.map((cell, column) => <td key={column} style={{ padding: '3px 6px', borderBottom: '1px solid var(--border)' }}>{cell}</td>)}</tr>
        ))}
      </tbody>
    </table>
  )
}

function numberInput(value: number, onChange: (value: number) => void, step = 1) {
  return <input type="number" step={step} value={value} style={input} onChange={(event) => onChange(Number(event.target.value))} />
}

/** Print an HTML document through the system dialog, so the shop can pick a
 * label printer or an ordinary printer instead of saving a file first. */
function printDocument(html: string) {
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  frame.srcdoc = html
  frame.addEventListener('load', () => {
    const view = frame.contentWindow
    if (!view) { frame.remove(); return }
    view.addEventListener('afterprint', () => frame.remove(), { once: true })
    window.setTimeout(() => { view.focus(); view.print() }, 200)
  })
  document.body.appendChild(frame)
}

function TabPane({ active, children }: { active: boolean; children: React.ReactNode }) {
  return <div data-tab-pane={active ? 'active' : 'inactive'} style={{ display: active ? 'block' : 'none' }}>{children}</div>
}

function BodySelect({ meshes, value, onChange, labelText }: { meshes: ImportedMesh[]; value?: string; onChange: (id: string) => void; labelText: string }) {
  return (
    <Field text={labelText}>
      <select value={value ?? ''} style={input} onChange={(event) => onChange(event.target.value)}>
        {meshes.map((mesh) => <option key={mesh.id} value={mesh.id}>{mesh.name}</option>)}
      </select>
    </Field>
  )
}

export default function ManufacturingDialog(props: ManufacturingDialogProps) {
  const { t } = useTranslation()
  const tx = (key: string, options?: Record<string, unknown>) => t(`ui.${key}`, { defaultValue: key, ...options })
  // The previews are real drawings on a sheet, so they follow the day theme:
  // a light window gets white paper and dark lines instead of a black panel.
  // A shop-made palette decides this for itself, so a pale custom theme is not
  // left with the night plate.
  const theme = useAppStore((state) => state.theme)
  const customTheme = useAppStore((state) => state.customTheme)
  const light = themeIsLight(theme, customTheme)
  const [tab, setTab] = useState<TabKey>((props.initialTab as TabKey) ?? 'brep')
  const [machine, setMachineState] = useState<MachineSettings>(DEFAULT_MACHINE)
  const [materialId, setMaterialId] = useState('melamine')
  const [furnitureJob, setFurnitureJobState] = useState<FurnitureJob>(() => {
    const preset = FURNITURE_PRESETS[0]
    return {
      presetId: preset.id, material: preset.material, width: preset.width, height: preset.height,
      thickness: preset.thickness, features: preset.features,
    }
  })
  const [laserPlan, setLaserPlanState] = useState<LaserJob | null>(null)
  const [cncPlan, setCncPlanState] = useState<CamJob | null>(null)
  const [simulationCheckedFor, setSimulationCheckedFor] = useState<'furniture' | 'laser' | 'cam' | null>(null)
  const [simulationSource, setSimulationSource] = useState<'furniture' | 'laser' | 'cam'>('furniture')
  const [simulationProcess, setSimulationProcess] = useState<SimProcessFilter>('all')
  const [project, setProject] = useState<FurnitureProject | null>(null)
  const [labelOptions, setLabelOptions] = useState(DEFAULT_LABEL_OPTIONS)
  const recorder = useRef(new MacroRecorder())

  // Any change to the part, the laser plan or the machine invalidates the
  // previous simulation check: the operator has to look at the new program.
  const setFurnitureJob = (job: FurnitureJob) => {
    setFurnitureJobState(job)
    setSimulationCheckedFor(null)
  }
  const setLaserPlan = (job: LaserJob | null) => {
    setLaserPlanState(job)
    setSimulationCheckedFor(null)
  }
  const setCncPlan = (job: CamJob | null) => {
    setCncPlanState(job)
    setSimulationCheckedFor(null)
  }
  const updateMachine = (settings: MachineSettings) => {
    setMachineState(settings)
    setSimulationCheckedFor(null)
  }
  // A check belongs to the program it was watched on: checking the router
  // simulation must not unlock a laser the operator has never seen.
  const setSimulationChecked = (checked: boolean) => setSimulationCheckedFor(checked ? simulationSource : null)
  const openSimulation = (source: 'furniture' | 'laser' | 'cam') => {
    setSimulationSource(source)
    // A process filter from the previous source would hide every step.
    setSimulationProcess('all')
    setTab('simulation')
  }

  const exportFile = (request: AdvancedExportRequest, command: string, args?: Record<string, unknown>) => {
    recorder.current.record(command, args)
    props.onExport(request)
  }
  const addGeometry = (
    name: string,
    geometry: BufferGeometry,
    command = 'body',
    args?: Record<string, unknown>,
    appearance?: { color?: string; material?: string },
    placement?: { keepPlacement?: boolean },
  ) => {
    recorder.current.record(command, args)
    return props.onAddGeometry(name, geometry, appearance, placement)
  }
  const shared = {
    ...props, tx, exportFile, addGeometry, removeGeometry: props.onRemoveGeometry, recorder, machine, setMachine: updateMachine, materialId, setMaterialId,
    furnitureJob, setFurnitureJob, laserPlan, setLaserPlan, cncPlan, setCncPlan,
    simulationCheckedFor, setSimulationChecked, simulationSource, setSimulationSource,
    simulationProcess, setSimulationProcess, openSimulation,
    project, setProject, labelOptions, setLabelOptions, openLabels: () => setTab('labels'),
    light,
  }

  return (
    <div
      role="dialog"
      aria-label={tx('man_title')}
      style={{
        position: 'fixed', inset: 0, zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'var(--overlay)', backdropFilter: 'blur(2px)',
      }}
      onMouseDown={(event) => { if (event.target === event.currentTarget) props.onClose() }}
    >
      <div style={{
        width: '100%', height: '100%', display: 'flex', flexDirection: 'column', boxSizing: 'border-box',
        borderRadius: 0, background: 'var(--panel-bg)', border: '1px solid var(--border)',
        boxShadow: '0 24px 60px rgba(0,0,0,0.35)', color: 'var(--text)',
      }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
          <strong style={{ fontSize: 14 }}>{tx('man_title')}</strong>
          <button style={button} onClick={props.onClose}>✕</button>
        </header>
        <nav style={{ display: 'flex', gap: 4, padding: '8px 12px 0', flexWrap: 'wrap' }}>
          {TABS.map((entry) => (
            <button
              key={entry}
              data-tab-key={entry}
              onClick={() => setTab(entry)}
              style={{
                ...button,
                background: tab === entry ? 'var(--accent-soft-strong)' : 'transparent',
                borderColor: tab === entry ? 'var(--accent-line)' : 'var(--border)',
              }}
            >{tx(`man_tab_${entry}`)}</button>
          ))}
        </nav>
        {/* Every tab stays mounted: a pasted DXF, a planned toolpath or a
            half-edited tolerance chain must survive switching tabs. */}
        <div style={{ flex: 1, overflow: 'auto', padding: 14 }}>
          <TabPane active={tab === 'brep'}><BrepTab {...shared} /></TabPane>
          <TabPane active={tab === 'cam'}><CamTab {...shared} /></TabPane>
          <TabPane active={tab === 'furniture'}><FurnitureTab {...shared} /></TabPane>
          <TabPane active={tab === 'project'}><ProjectTab {...shared} /></TabPane>
          <TabPane active={tab === 'labels'}><LabelsTab {...shared} /></TabPane>
          <TabPane active={tab === 'laser'}><LaserTab {...shared} /></TabPane>
          <TabPane active={tab === 'simulation'}><SimulationTab {...shared} /></TabPane>
          <TabPane active={tab === 'import'}><ImportTab {...shared} /></TabPane>
          <TabPane active={tab === 'nesting'}><NestingTab {...shared} /></TabPane>
          <TabPane active={tab === 'sheet'}><SheetTab {...shared} /></TabPane>
          <TabPane active={tab === 'mates'}><MatesTab {...shared} /></TabPane>
          <TabPane active={tab === 'bom'}><BomTab {...shared} /></TabPane>
          <TabPane active={tab === 'clash'}><ClashTab {...shared} /></TabPane>
          <TabPane active={tab === 'tolerance'}><ToleranceTab {...shared} /></TabPane>
          <TabPane active={tab === 'cost'}><CostTab {...shared} /></TabPane>
          <TabPane active={tab === 'audit'}><AuditTab {...shared} /></TabPane>
          <TabPane active={tab === 'analysis'}><AnalysisTab {...shared} /></TabPane>
          <TabPane active={tab === 'macro'}><MacroTab {...shared} /></TabPane>
          <TabPane active={tab === 'settings'}><SettingsTab {...shared} /></TabPane>
        </div>
      </div>
    </div>
  )
}

interface TabProps extends ManufacturingDialogProps {
  tx: (key: string, options?: Record<string, unknown>) => string
  exportFile: (request: AdvancedExportRequest, command: string, args?: Record<string, unknown>) => void
  recorder: React.MutableRefObject<MacroRecorder>
  machine: MachineSettings
  setMachine: (settings: MachineSettings) => void
  materialId: string
  setMaterialId: (id: string) => void
  furnitureJob: FurnitureJob
  setFurnitureJob: (job: FurnitureJob) => void
  laserPlan: LaserJob | null
  setLaserPlan: (job: LaserJob | null) => void
  cncPlan: CamJob | null
  setCncPlan: (job: CamJob | null) => void
  simulationCheckedFor: 'furniture' | 'laser' | 'cam' | null
  setSimulationChecked: (checked: boolean) => void
  simulationSource: 'furniture' | 'laser' | 'cam'
  setSimulationSource: (source: 'furniture' | 'laser' | 'cam') => void
  simulationProcess: SimProcessFilter
  setSimulationProcess: (process: SimProcessFilter) => void
  openSimulation: (source: 'furniture' | 'laser' | 'cam') => void
  /** True for the day theme, so previews use white paper and dark lines. */
  light: boolean
  addGeometry: (
    name: string,
    geometry: BufferGeometry,
    command?: string,
    args?: Record<string, unknown>,
    appearance?: { color?: string; material?: string },
    placement?: { keepPlacement?: boolean },
  ) => string
  removeGeometry: (id: string) => void
  project: FurnitureProject | null
  setProject: (project: FurnitureProject | null) => void
  labelOptions: typeof DEFAULT_LABEL_OPTIONS
  setLabelOptions: (options: typeof DEFAULT_LABEL_OPTIONS) => void
  openLabels: () => void
}

function BrepTab({ meshes, selectedId, tx, exportFile, onToast }: TabProps) {
  const [bodyId, setBodyId] = useState(selectedId ?? meshes[0]?.id ?? '')
  const mesh = meshes.find((entry) => entry.id === bodyId) ?? meshes[0]
  const report = useMemo(() => (mesh ? recognizeSurfaces(mmGeometry(mesh.geometry, unitOf(mesh))) : null), [mesh])
  if (!mesh || !report) return <Note text={tx('man_need_body')} />
  return (
    <div>
      <Note text={tx('man_brep_note')} />
      <Row><BodySelect meshes={meshes} value={mesh.id} onChange={setBodyId} labelText={tx('man_body')} /></Row>
      <div style={card}>
        <Table
          head={[tx('man_face_kind'), tx('man_count')]}
          rows={[
            [tx('man_planes'), String(report.counts.plane)],
            [tx('man_cylinders'), String(report.counts.cylinder)],
            [tx('man_cones'), String(report.counts.cone)],
            [tx('man_spheres'), String(report.counts.sphere)],
            [tx('man_freeform'), String(report.counts.freeform)],
            [tx('man_faces'), String(report.faces.length)],
            [tx('man_analytic'), `${Math.round(report.analyticRatio * 100)} %`],
            [tx('man_open_edges'), String(report.openFaces)],
          ]}
        />
      </div>
      <Row>
        <button
          style={button}
          onClick={() => {
            const text = exportStepBrep([{ name: mesh.name, geometry: mmGeometry(mesh.geometry, unitOf(mesh)) }], { name: mesh.name })
            exportFile({ data: text, encoding: 'utf8', suggestedName: `${mesh.name || 'part'}-brep.step`, title: tx('man_export_step') }, 'file', { name: 'brep.step' })
            onToast(tx('man_done'))
          }}
        >{tx('man_export_step')}</button>
      </Row>
    </div>
  )
}

function CamTab({ meshes, selectedId, tx, exportFile, onToast, light, machine, cncPlan, setCncPlan, simulationCheckedFor, openSimulation }: TabProps) {
  const selected = meshes.find((entry) => entry.id === selectedId)
  const [toolId, setToolId] = useState(CAM_TOOLS[1].id)
  const [materialId, setMaterialId] = useState(CAM_MATERIALS[0].id)
  const [post, setPost] = useState<PostKind>('grbl')
  const [stepdown, setStepdown] = useState(1.5)
  const [stepover, setStepover] = useState(0.45)
  const [ops, setOps] = useState({ face: true, contour: true, drill: true })
  const job = cncPlan
  const simulationChecked = simulationCheckedFor === 'cam'

  // G-code import: a program made elsewhere can be checked and simulated here.
  const [gcodeText, setGcodeText] = useState('')
  const [gcodeError, setGcodeError] = useState('')
  const [gcodeInfo, setGcodeInfo] = useState<{ lines: number; moves: number; minutes: number } | null>(null)
  const addCnc = () => {
    const parsed = parseCncGcode(gcodeText, { toolId, materialId, post })
    if (!parsed) {
      setGcodeError(tx('cam_gcode_empty'))
      return
    }
    setCncPlan(parsed.job)
    setGcodeInfo({ lines: parsed.lines, moves: parsed.moves, minutes: parsed.job.stats.minutes })
    setGcodeError('')
    onToast(tx('cam_gcode_added'))
  }

  // Nesting for sheet metal, metal, wood, plywood and panels.
  const [sizeId, setSizeId] = useState(SHEET_SIZES[0].id)
  const [customSize, setCustomSize] = useState({ width: 1000, depth: 2000 })
  const [sheetMaterialId, setSheetMaterialId] = useState('steel')
  const sheetMaterial = sheetMaterialById(sheetMaterialId)
  const [sheetThickness, setSheetThickness] = useState(2)
  const sheet = useMemo(
    () => sizeId === 'custom'
      ? customSheet(customSize.width, customSize.depth, sheetMaterialId, sheetThickness)
      : sheetStock(SHEET_SIZES.find((entry) => entry.id === sizeId) ?? SHEET_SIZES[0], sheetMaterialId, sheetThickness),
    [sizeId, customSize, sheetMaterialId, sheetThickness],
  )
  const nestParts = useMemo(() => partsFromFootprints(meshes.map((mesh) => {
    const { width, depth } = footprint(mmGeometry(mesh.geometry, unitOf(mesh)))
    return { id: mesh.id, name: mesh.name, width: Math.ceil(width * 10) / 10, depth: Math.ceil(depth * 10) / 10 }
  }), {}), [meshes])
  const nestPlan = useMemo(() => nestPro(nestParts, { ...defaultNestConfig(sheet), gap: 8 }), [nestParts, sheet])

  const sources = (selected ? [selected] : meshes).map((mesh) => ({ name: mesh.name, geometry: mmGeometry(mesh.geometry, unitOf(mesh)) }))
  const stock = useMemo(() => {
    if (!sources.length) return { width: 100, depth: 100, top: 0, bottom: -10 }
    const boxes = sources.map((source) => {
      source.geometry.computeBoundingBox()
      return source.geometry.boundingBox
    }).filter((box): box is NonNullable<typeof box> => Boolean(box))
    const minX = Math.min(...boxes.map((box) => box.min.x))
    const maxX = Math.max(...boxes.map((box) => box.max.x))
    const minZ = Math.min(...boxes.map((box) => box.min.z))
    const maxZ = Math.max(...boxes.map((box) => box.max.z))
    const maxY = Math.max(...boxes.map((box) => box.max.y))
    const minY = Math.min(...boxes.map((box) => box.min.y))
    return { width: maxX - minX + 10, depth: maxZ - minZ + 10, top: maxY, bottom: minY }
  }, [sources])

  // The backplot is rebuilt from the job when the theme changes, so a light
  // window does not keep a stale black drawing.
  const camPreview = useMemo(() => (job ? toolpathSvg(job, light) : ''), [job, light])

  if (!sources.length) return <Note text={tx('man_need_body')} />

  const run = () => {
    try {
      const planned = planCam(sources, {
        toolId, materialId, post, stock, stepdown, stepover, ops,
      })
      setCncPlan(planned)
    } catch (error) {
      console.error('CAM planning failed', error)
      onToast(`${tx('man_failed')}: ${error instanceof Error ? error.message : ''}`)
    }
  }

  return (
    <div>
      <Note text={tx('man_cam_note')} />
      <Row>
        <Field text={tx('man_tool')}>
          <select value={toolId} style={input} onChange={(event) => setToolId(event.target.value)}>
            {allCamTools().map((tool) => (
              <option key={tool.id} value={tool.id}>
                {tool.id.startsWith('custom-') ? tool.name : `${tx(`cam_tool_${tool.kind}`)} Ø${tool.diameter}`}
              </option>
            ))}
          </select>
        </Field>
        <Field text={tx('man_material')}>
          <select value={materialId} style={input} onChange={(event) => setMaterialId(event.target.value)}>
            {CAM_MATERIALS.map((material) => <option key={material.id} value={material.id}>{tx(material.labelKey.replace('ui.', ''))}</option>)}
          </select>
        </Field>
        <Field text={tx('man_post')}>
          <select value={post} style={input} onChange={(event) => setPost(event.target.value as PostKind)}>
            {POSTS.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
          </select>
        </Field>
      </Row>
      <details data-cam-gcode-section open style={{ ...card, padding: '8px 10px' }}>
        <summary style={{ cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>{tx('cam_gcode')}</summary>
        <p style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-dim)', margin: '6px 0 8px' }}>{tx('cam_gcode_note')}</p>
        <Row>
          <Field text={tx('cam_gcode_file')}>
            <input
              data-cam-gcode-file
              type="file"
              accept=".nc,.gcode,.tap,.ngc,.txt"
              style={{ fontSize: 11 }}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                if (file) {
                  void file.text().then((value) => {
                    setGcodeText(value)
                    setGcodeInfo(null)
                    setGcodeError('')
                  })
                }
                event.currentTarget.value = ''
              }}
            />
          </Field>
          <button data-cam-gcode-add style={button} onClick={addCnc}>{tx('cam_gcode_parse')}</button>
        </Row>
        <textarea
          data-cam-gcode
          value={gcodeText}
          onChange={(event) => { setGcodeText(event.currentTarget.value); setGcodeError('') }}
          rows={7}
          spellCheck={false}
          placeholder={'G21 G90\nG0 Z5\nM3 S12000\nG0 X0 Y0\nG1 Z-1.5 F600\nG1 X50 Y0\nG1 X50 Y40\nG1 X0 Y40\nG1 X0 Y0\nG0 Z5\nM5'}
          style={{ ...input, width: '100%', boxSizing: 'border-box', fontFamily: 'Consolas, monospace', fontSize: 11.5, resize: 'vertical' }}
        />
        <p style={{ fontSize: 11.5, color: 'var(--text-dim)', margin: '6px 0 0' }}>
          {tx('cam_gcode_hint')}
          {gcodeInfo ? ` · ${tx('cam_gcode_stats').replace('{{lines}}', String(gcodeInfo.lines)).replace('{{moves}}', String(gcodeInfo.moves)).replace('{{minutes}}', String(gcodeInfo.minutes))}` : ''}
        </p>
        {gcodeError && <p style={{ fontSize: 12, color: 'var(--danger)', margin: '4px 0 0' }}>{gcodeError}</p>}
      </details>
      <Row>
        <Field text={tx('man_stepdown')}>{numberInput(stepdown, setStepdown, 0.1)}</Field>
        <Field text={tx('man_stepover')}>{numberInput(stepover, setStepover, 0.05)}</Field>
        <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={ops.face} onChange={(event) => setOps({ ...ops, face: event.target.checked })} />{tx('man_face')}
        </label>
        <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={ops.contour} onChange={(event) => setOps({ ...ops, contour: event.target.checked })} />{tx('man_contour')}
        </label>
        <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={ops.drill} onChange={(event) => setOps({ ...ops, drill: event.target.checked })} />{tx('man_drill')}
        </label>
      </Row>
      <Row>
        <button style={button} onClick={run}>{tx('man_plan')}</button>
        {job && <button data-cam-simulate style={button} onClick={() => openSimulation('cam')}>{tx('cam_simulate')}</button>}
        {job && (
          <button
            data-cam-export
            style={button}
            onClick={() => {
              if (machine.requireSimulation && !simulationChecked) {
                onToast(tx('sim_required'))
                openSimulation('cam')
                return
              }
              const gcode = toGcode(job, post, selected?.name ?? 'SYMCAD')
              exportFile({ data: gcode.text, encoding: 'utf8', suggestedName: `${selected?.name ?? 'part'}.nc`, title: tx('man_gcode') }, 'file', { name: 'part.nc' })
              onToast(tx('man_done'))
            }}
          >{tx('man_export_gcode')}{machine.requireSimulation && !simulationChecked ? ' 🔒' : ''}</button>
        )}
      </Row>
      {job && (
        <>
          <div style={card}>
            <Table
              head={[tx('man_parameter'), tx('man_value')]}
              rows={[
                [tx('man_rpm'), `${job.rpm} min⁻¹`],
                [tx('man_feed'), `${job.feed} mm/min`],
                [tx('man_holes'), String(job.holes)],
                [tx('man_cut_length'), `${Math.round(job.stats.cutLength)} mm`],
                [tx('man_time'), `${job.stats.minutes.toFixed(1)} min`],
                [tx('man_plunges'), String(job.stats.plungeCount)],
              ]}
            />
          </div>
          <div
            data-cam-preview
            style={{ border: '1px solid var(--border)', borderRadius: 7, overflow: 'hidden', background: 'var(--panel-raised)' }}
            dangerouslySetInnerHTML={{ __html: camPreview }}
          />
        </>
      )}
      <div data-cam-nesting style={{ ...card, padding: '10px 12px', marginTop: 10 }}>
        <strong style={{ fontSize: 12 }}>{tx('cam_nest_title')}</strong>
        <p style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-dim)', margin: '4px 0 8px' }}>{tx('cam_nest_note')}</p>
        <Row>
          <Field text={tx('man_material')}>
            <select
              value={sheetMaterialId}
              style={input}
              onChange={(event) => {
                const id = event.currentTarget.value
                const next = sheetMaterialById(id)
                setSheetMaterialId(id)
                setSheetThickness(next.thicknesses[Math.min(2, next.thicknesses.length - 1)] ?? 2)
              }}
            >
              {SHEET_MATERIALS.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
            </select>
          </Field>
          <Field text={tx('man_thickness')}>
            <select value={sheetThickness} style={input} onChange={(event) => setSheetThickness(Number(event.currentTarget.value))}>
              {sheetMaterial.thicknesses.map((value) => <option key={value} value={value}>{value} mm</option>)}
            </select>
          </Field>
          <Field text={tx('nest_sheet_size')}>
            <select value={sizeId} style={input} onChange={(event) => setSizeId(event.currentTarget.value)}>
              {SHEET_SIZES.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
              <option value="custom">{tx('nest_custom')}</option>
            </select>
          </Field>
          {sizeId === 'custom' && (
            <>
              <Field text={tx('man_sheet_width')}>{numberInput(customSize.width, (value) => setCustomSize({ ...customSize, width: value }), 10)}</Field>
              <Field text={tx('man_sheet_depth')}>{numberInput(customSize.depth, (value) => setCustomSize({ ...customSize, depth: value }), 10)}</Field>
            </>
          )}
        </Row>
        <Row>
          <span data-cam-nest-summary style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
            {tx('cam_nest_summary')
              .replace('{{sheets}}', String(nestPlan.sheets.length))
              .replace('{{parts}}', String(nestPlan.placements.length))
              .replace('{{utilisation}}', (nestPlan.utilisation * 100).toFixed(1))}
          </span>
          <button
            data-cam-nest-gcode
            style={button}
            disabled={!nestPlan.placements.length}
            onClick={() => {
              const nesting = nestContourJob(nestPlan.placements, sheet, { toolId, materialId: sheetMaterialId, post, stepdown })
              const gcode = toGcode(nesting, post, 'nesting')
              exportFile({ data: gcode.text, encoding: 'utf8', suggestedName: 'nesting.nc', title: tx('cam_nest_gcode') }, 'file', { name: 'nesting.nc' })
              onToast(tx('cam_nest_done'))
            }}
          >{tx('cam_nest_gcode')}</button>
        </Row>
      </div>
    </div>
  )
}

function FurnitureTab({ tx, exportFile, addGeometry, machine, setMachine, onToast, furnitureJob, setFurnitureJob, simulationCheckedFor, openSimulation }: TabProps) {
  const simulationChecked = simulationCheckedFor === 'furniture'
  const { presetId, features, material, width, height, thickness } = furnitureJob
  const [kind, setKind] = useState<FurnitureKind>('shelfPin')
  const [program, setProgram] = useState<ReturnType<typeof buildFurnitureProgram> | null>(null)
  const preset = furniturePresetById(presetId)
  const size = { width, height, thickness }
  const part = { ...size, material }
  const ops = useMemo(() => allFeatureOps(features, part), [features, width, height, thickness, material])
  const setups = useMemo(() => opsBySetup(ops), [ops])
  const materialEntry = sheetMaterialById(material)
  // A program is built for one machine setup; changing the post or the tool
  // change mode must not leave the previous G-code exportable.
  useEffect(() => { setProgram(null) }, [machine])
  const update = (patch: Partial<FurnitureJob>) => { setFurnitureJob({ ...furnitureJob, ...patch }); setProgram(null) }

  const loadPreset = (id: string) => {
    const next = furniturePresetById(id)
    setFurnitureJob({
      presetId: id, material: next.material, features: next.features,
      width: next.width, height: next.height, thickness: next.thickness,
    })
    setProgram(null)
  }

  const setMachineField = <K extends keyof MachineSettings>(key: K, value: MachineSettings[K]) => setMachine({ ...machine, [key]: value })

  return (
    <div>
      <Note text={tx('furn_note')} />
      <Row>
        <Field text={tx('furn_preset')}>
          <select value={presetId} style={input} onChange={(event) => loadPreset(event.target.value)}>
            {FURNITURE_PRESET_GROUPS.map((group) => {
              const entries = FURNITURE_PRESETS.filter((entry) => entry.group === group.id)
              if (!entries.length) return null
              return (
                <optgroup key={group.id} label={tx(group.labelKey.replace('ui.', ''))}>
                  {entries.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
                </optgroup>
              )
            })}
          </select>
        </Field>
        <Field text={tx('man_material')}>
          <select value={material} style={input} onChange={(event) => update({ material: event.target.value })}>
            {SHEET_MATERIALS.filter((entry) => entry.group !== 'metal').map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
          </select>
        </Field>
        <Field text={tx('man_width')}>{numberInput(width, (value) => update({ width: value }), 10)}</Field>
        <Field text={tx('man_height')}>{numberInput(height, (value) => update({ height: value }), 10)}</Field>
        <Field text={tx('man_thickness')}>
          <select value={thickness} style={input} onChange={(event) => update({ thickness: Number(event.target.value) })}>
            {materialEntry.thicknesses.map((value) => <option key={value} value={value}>{value} mm</option>)}
          </select>
        </Field>
      </Row>
      <Row>
        <Field text={tx('furn_feature')}>
          <select value={kind} style={input} onChange={(event) => setKind(event.target.value as FurnitureKind)}>
            {FEATURE_CATALOG.map((entry) => <option key={entry.kind} value={entry.kind}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
          </select>
        </Field>
        <button
          style={button}
          onClick={() => {
            update({ features: [...features, { id: `f-${Date.now()}`, kind, x: Math.round(width / 2), y: Math.round(height / 2), count: 1 }] })
          }}
        >+ {tx('furn_add_feature')}</button>
        <button
          data-furn-part
          style={button}
          onClick={() => {
            addGeometry(`${tx(preset.labelKey.replace('ui.', ''))} ${width}×${height}`, buildFurnitureGeometry(features, part), 'body', { name: presetId })
            onToast(tx('man_done'))
          }}
        >{tx('furn_make_part')}</button>
      </Row>
      <div style={card}>
        <Table
          head={[tx('furn_feature'), tx('furn_setup'), tx('man_count'), '']}
          rows={features.map((feature, index) => [
            tx(featureSpec(feature.kind).labelKey.replace('ui.', '')),
            tx((SETUP_NOTES.find((note) => note.setup === (feature.setup ?? featureSpec(feature.kind).setup))?.labelKey ?? 'furn_setup_top').replace('ui.', '')),
            String(feature.count ?? 1),
            <button key={feature.id} style={button} onClick={() => update({ features: features.filter((_, position) => position !== index) })}>✕</button>,
          ])}
        />
      </div>
      <div style={card}>
        <Table
          head={[tx('furn_setup'), tx('furn_tool'), tx('man_holes'), tx('man_depth')]}
          rows={setups.flatMap((group) => group.ops.slice(0, 6).map((op) => [
            tx((SETUP_NOTES.find((note) => note.setup === group.setup)?.labelKey ?? 'furn_setup_top').replace('ui.', '')),
            `T${toolById(op.toolId).number} ${toolKindLabel(toolById(op.toolId).kind, toolById(op.toolId).diameter, tx)}`,
            `${op.diameter} mm`,
            `${op.depth} mm`,
          ]))}
        />
        <p style={{ fontSize: 11.5, color: 'var(--text-dim)', margin: '6px 0 0' }}>{ops.length} {tx('furn_ops_total')}</p>
      </div>
      <Row>
        <Field text={tx('furn_tool_change')}>
          <select value={machine.toolChange} style={input} onChange={(event) => setMachineField('toolChange', event.target.value as ToolChangeMode)}>
            <option value="auto">{tx('furn_change_auto')}</option>
            <option value="manual">{tx('furn_change_manual')}</option>
            <option value="none">{tx('furn_change_none')}</option>
          </select>
        </Field>
        <Field text={tx('furn_post')}>
          <select value={machine.post} style={input} onChange={(event) => setMachineField('post', event.target.value as FurnPost)}>
            {(['grbl', 'linuxcnc', 'mach3', 'fanuc'] as const).map((post) => <option key={post} value={post}>{post}</option>)}
          </select>
        </Field>
        <Field text={tx('furn_safe_z')}>{numberInput(machine.safeZ, (value) => setMachineField('safeZ', value), 1)}</Field>
        <button
          data-furn-build
          style={button}
          onClick={() => {
            const result = buildFurnitureProgram(presetId, material, ops, machine)
            setProgram(result)
            onToast(result.warnings.length ? result.warnings.join(', ') : tx('man_done'))
          }}
        >{tx('furn_build')}</button>
        <button style={button} onClick={() => openSimulation('furniture')}>{tx('furn_simulate')}</button>
        {program && (
          <button
            style={button}
            data-sim-gate={simulationChecked ? 'open' : 'blocked'}
            onClick={() => {
              if (machine.requireSimulation && !simulationChecked) {
                onToast(tx('sim_required'))
                openSimulation('furniture')
                return
              }
              exportFile({ data: program.text, encoding: 'utf8', suggestedName: `${presetId}.nc`, title: tx('man_export_gcode') }, 'file', { name: `${presetId}.nc` })
            }}
          >{tx('man_export_gcode')}{machine.requireSimulation && !simulationChecked ? ' 🔒' : ''}</button>
        )}
      </Row>
      {program && (
        <div style={card}>
          <Table
            head={[tx('furn_tool'), 'T', tx('man_count'), tx('man_time')]}
            rows={program.tools.map((tool) => {
              const spec = toolById(tool.toolId)
              return [toolKindLabel(spec.kind, spec.diameter, tx), `T${tool.number}`, String(tool.ops), `${tool.minutes.toFixed(1)} min`]
            })}
          />
          <p style={{ fontSize: 11.5, margin: '6px 0 0', color: 'var(--text-dim)' }}>
            {program.setups.length} {tx('furn_setups')} · {program.toolChanges} {tx('furn_changes')} · {program.minutes} min
          </p>
        </div>
      )}
    </div>
  )
}

function ProjectTab({ tx, addGeometry, removeGeometry, onToast, exportFile, machine, project, setProject, openLabels }: TabProps) {
  const { i18n } = useTranslation()
  const [kind, setKind] = useState<FurnitureProjectKind>('cabinet')
  const [options, setOptions] = useState<ProjectOptions>(() => defaultProjectOptions('cabinet'))
  // The composition recipe is independent of the single-piece form: it only
  // takes over the project when the user presses "Veidot sastāvu 3D".
  const [composition, setComposition] = useState<FurnitureComposition>(() => ({
    units: [defaultCompositionUnit(kind)], worktops: [],
  }))
  const [editCode, setEditCode] = useState('')
  const [newFeatureKind, setNewFeatureKind] = useState<FurnitureKind>('shelfPin')
  const [newPartRole, setNewPartRole] = useState<'shelf' | 'divider'>('shelf')
  const [newPartPosition, setNewPartPosition] = useState('')
  const [newShelfCount, setNewShelfCount] = useState(1)
  const assembled = useRef<string[]>([])
  const [lastRun, setLastRun] = useState<{ text: string; programs: ReturnType<typeof combinedProjectGcode>['programs']; minutes: number } | null>(null)
  const [library, setLibrary] = useState<FurnitureLibraryEntry[]>(() => seedFurnitureLibrary())
  const [layoutOptions, setLayoutOptions] = useState<CutLayoutOptions>(DEFAULT_CUT_LAYOUT)
  const [layoutSheet, setLayoutSheet] = useState(0)
  const [sheetSimSize, setSheetSimSize] = useState('s2800x2070')
  const [sheetSimGap, setSheetSimGap] = useState(10)
  const [sheetSimPlan, setSheetSimPlan] = useState<SheetSimPlan | null>(null)
  const [sheetSimSheet, setSheetSimSheet] = useState(0)
  const [sheetSimStep, setSheetSimStep] = useState(0)
  const [sheetSimPlaying, setSheetSimPlaying] = useState(false)
  // The face pass runs on the flat sheet, the edge pass turns the same panels
  // on edge for the side setups. The switch picks which one is walked.
  const [sheetSimPass, setSheetSimPass] = useState<SheetSimPass>('face')
  const [saveName, setSaveName] = useState('')
  const [libraryId, setLibraryId] = useState('')
  const [fittings, setFittings] = useState<CustomFitting[]>(() => loadHardwareLibrary())
  const [fittingName, setFittingName] = useState('')
  const [fittingKind, setFittingKind] = useState<FurnitureKind>('drawerSlide')
  const [fittingDiameter, setFittingDiameter] = useState(() => featureSpec('drawerSlide').diameter)
  const [fittingDepth, setFittingDepth] = useState(() => featureSpec('drawerSlide').depth)
  // The shop's own branded models: a maker the app never shipped can be added
  // here with a photo and its sizes, then ordered with any piece.
  const [ownModels, setOwnModels] = useState<CustomFittingModel[]>(() => loadFittingModels())
  const [ownBrand, setOwnBrand] = useState('')
  const [ownModel, setOwnModel] = useState('')
  const [ownKind, setOwnKind] = useState<FittingKind>('hinge')
  const [ownSize, setOwnSize] = useState('')
  const [ownImage, setOwnImage] = useState('')
  const [ownBusy, setOwnBusy] = useState(false)
  const [catalogGroup, setCatalogGroup] = useState<CatalogSection>('kitchen')
  const [catalogQuery, setCatalogQuery] = useState('')
  const [catalogId, setCatalogId] = useState(() => FURNITURE_CATALOG.find((entry) => entry.section === 'kitchen')?.id ?? '')

  const catalogCountsBySection = useMemo(() => catalogCounts(), [])
  // Model names are data, so they are translated from the Latvian source name
  // rather than through an i18n key per model.
  const catalogLabel = (entry: CatalogEntry) => localizeCatalogName(entry.name, i18n.language)
  const libraryLabel = (entry: FurnitureLibraryEntry) =>
    entry.id.startsWith('sample-') ? localizeSampleName(entry.name, i18n.language) : entry.name
  const catalogEntries = useMemo(() => {
    const query = catalogQuery.trim().toLowerCase()
    return FURNITURE_CATALOG
      .filter((entry) => entry.section === catalogGroup)
      .filter((entry) => !query
        || entry.name.toLowerCase().includes(query)
        || localizeCatalogName(entry.name, i18n.language).toLowerCase().includes(query)
        || (entry.finish ?? '').toLowerCase().includes(query))
  }, [catalogGroup, catalogQuery, i18n.language])
  const catalogEntry = catalogEntries.find((entry) => entry.id === catalogId) ?? catalogEntries[0]
  // Only the highlighted model is built into a drawing, so the list stays light.
  const catalogPreview = useMemo(() => catalogEntry ? catalogProject(catalogEntry) : null, [catalogEntry])

  const build = () => buildFurnitureProject(kind, options)
  const current = project ?? build()
  // Wood colouring applies to the whole piece at once or per wooden part.
  const woodParts = current.parts.filter((part) => isWoodMaterial(part.material))
  const woodMode = woodColorMode(options)
  const woodColorValue = normalizeWoodColor(options.woodColor) ?? DEFAULT_WOOD_COLOR
  const updateWoodOptions = (patch: Partial<ProjectOptions>) => {
    setOptions((previous) => ({ ...previous, ...patch }))
    setSheetSimPlan(null)
    setSheetSimPlaying(false)
    setLastRun(null)
    if (project) setProject({ ...project, options: { ...project.options, ...patch } })
  }
  const selectWoodMode = (mode: WoodColorMode) => {
    const patch: Partial<ProjectOptions> = { woodColorMode: mode }
    if (mode === 'single' && !normalizeWoodColor(options.woodColor)) patch.woodColor = DEFAULT_WOOD_COLOR
    updateWoodOptions(patch)
  }
  const setAllWoodColor = (color: string) => {
    const next = normalizeWoodColor(color)
    if (next) updateWoodOptions({ woodColorMode: 'single', woodColor: next })
  }
  const setPartWoodColor = (code: string, color: string) => {
    const next = normalizeWoodColor(color)
    if (!next) return
    const base = project?.options.partColors ?? options.partColors ?? {}
    updateWoodOptions({ woodColorMode: 'perPart', partColors: { ...base, [code]: next } })
  }
  const resetAllWoodColors = () => updateWoodOptions({ woodColorMode: 'material', partColors: {} })
  // The catalogue card and the hardware list read one bill, so a model and its
  // created furniture never show a different set of fittings. A composition is
  // counted unit by unit, so every section's feet, hangers and sliding gear
  // reach the same order.
  const hardwareOf = (piece: typeof current) => piece.composition
    ? compositionHardwareLines(piece.composition)
    : hardwareLines({
      parts: piece.parts,
      handleType: piece.options.handleType,
      handleProfile: piece.options.handleProfile,
      handleModel: piece.options.handleModel,
      handleSpacing: piece.options.handleSpacing,
      handleLength: piece.options.handleLength,
      longLowerHandle: piece.options.longLowerHandle,
      connectorSystem: piece.options.connectorSystem,
      liftSystem: piece.options.liftSystem,
      drawerSystem: piece.options.drawerSystem,
      hingeSystem: piece.options.hingeSystem,
      legHeight: piece.options.legHeight,
      plinthHeight: piece.options.plinthHeight,
      width: piece.options.width,
      mount: piece.options.mount,
      hangingRailLength: railSpecs(piece).reduce((sum, rail) => sum + rail.length, 0),
      hangingRailSegments: railSpecs(piece).length,
      customFittings: piece.options.customFittings,
      doorStyle: piece.options.doorStyle,
      slidingWidth: piece.options.width,
    })
  const hardwareRows = (lines: ReturnType<typeof hardwareLines>, translateType: boolean, piece?: typeof current) => lines.map((line) => {
    // A shop's own model is already named on the piece, so its row needs no
    // catalogue lookup and survives the model being deleted later.
    const attached = piece?.options.customFittings?.find((entry) => entry.id === line.fittingId)
    const model = attached ? customFittingAsModel(attached) : line.fittingId ? fittingById(line.fittingId) : undefined
    // A picture of the model: the shop's own photograph when it has one, the
    // drawing of its type otherwise — a hinge, a runner or a cam in the hand.
    const picture = line.fittingId ? ownModels.find((entry) => entry.id === line.fittingId)?.image : undefined
    return [
      picture
        ? <img key={line.key} data-hardware-picture={line.key} src={picture} alt="" style={{ width: 34, height: 34, objectFit: 'cover', borderRadius: 4 }} />
        : <span key={line.key} data-hardware-picture={line.key} style={{ display: 'inline-flex' }} dangerouslySetInnerHTML={{ __html: fittingGlyph(line.kind ?? model?.kind) }} />,
      model && (translateType || attached) ? fittingKindName(model.kind, i18n.language) : tx(line.labelKey.replace('ui.', '')),
      model ? fittingCaption(model) : '—',
      line.detail || model?.size || '',
      String(line.quantity),
    ]
  })
  // The bays a rail is cut into: a divider interrupts the tube, so a wardrobe
  // split in half carries a rod in each half, or only in the half that hangs.
  const railDraft = options.hangingRail ? build() : null
  const railBayTotal = railDraft ? railBays(railDraft).length : 0
  const railBaysChosen = railDraft ? railBayIndexes(railDraft, railBayTotal || 1) : []
  const catalogHardware = catalogPreview ? hardwareOf(catalogPreview) : []
  // The handle family and the knob family are separate lists; the type picks one.
  const handleChoices = handleModelsFor(options.handleType)
  const handleModel = handleModelFor(options.handleType, options.handleModel)
  const partName = (key: string) => tx(key.replace('ui.', ''))
  // Panel ids are stable in the model, but the shop reads the material name.
  const materialName = (id: string) => {
    const entry = SHEET_MATERIALS.find((material) => material.id === id)
    return entry ? tx(entry.labelKey.replace('ui.', '')) : id
  }

  const changeKind = (next: FurnitureProjectKind) => {
    setKind(next)
    setOptions(defaultProjectOptions(next))
    setProject(null)
    setEditCode('')
    setLastRun(null)
  }
  // A changed size rebuilds the bill of parts; manual part edits are dropped so
  // the user never gets a panel that no longer matches the carcass.
  const update = (patch: Partial<ProjectOptions>) => {
    setOptions((previous) => ({ ...previous, ...patch }))
    // Any edit rebuilds the bill of parts, so the sheet walk is out of date.
    setSheetSimPlan(null)
    setSheetSimPlaying(false)
    setProject(null)
    setEditCode('')
    setLastRun(null)
  }

  // ── Exact shelf and divider layout ─────────────────────────────────────────
  // A cabinetmaker measures every shelf and partition from the unit bottom and
  // the outer left side, not from the automatic even distribution. The rows are
  // seeded from the built bill of parts so the form opens on the current piece,
  // and only the numbers the shop types are fed back into the options.
  const layoutKinds: FurnitureProjectKind[] = ['cabinet', 'kitchen', 'wardrobe', 'builtIn', 'bookcase', 'shelving', 'hallway', 'shoe', 'bedside', 'chest', 'tvStand']
  const canLayOutInterior = layoutKinds.includes(kind)
  // A wall unit hangs 1400 mm up in the 3D look; the layout always counts from
  // the unit's own bottom, so the seed removes that mounting offset again.
  const wallOffset = options.mount === 'wall' ? WALL_MOUNT_HEIGHT : 0
  const unitLift = options.mount === 'wall'
    ? 0
    : Math.max(Math.min(options.plinthHeight || 0, options.height / 4), Math.min(options.legHeight || 0, options.height / 4))
  const interiorBottom = unitLift + options.thickness
  const interiorTop = options.height - options.thickness
  const seedShelves = (piece: FurnitureProject): ShelfLayoutEntry[] => piece.parts
    .filter((part) => part.role === 'shelf')
    .map((part) => ({
      id: part.id,
      y: roundDimension(part.assembly.position[1] - wallOffset),
      x: roundDimension(part.assembly.position[0]),
      width: roundDimension(part.assembly.size[0]),
    }))
  const seedDividers = (piece: FurnitureProject): DividerLayoutEntry[] => piece.parts
    .filter((part) => part.role === 'divider')
    .map((part) => ({ id: part.id, x: roundDimension(part.assembly.position[0]) }))
  const shelfRows = options.shelfLayout ?? seedShelves(current)
  const dividerRows = options.dividerLayout ?? seedDividers(current)
  const layoutId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
  const applyShelves = (rows: ShelfLayoutEntry[]) => update({ shelfLayout: rows })
  const updateShelf = (index: number, patch: Partial<ShelfLayoutEntry>) =>
    applyShelves(shelfRows.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row))
  const addShelf = () => {
    const lastY = shelfRows.reduce((highest, row) => Math.max(highest, row.y), interiorBottom)
    const y = shelfRows.length
      ? Math.min(interiorTop - 60, Math.max(interiorBottom + 20, Math.round(lastY + 120)))
      : Math.round((interiorBottom + interiorTop) / 2)
    applyShelves([...shelfRows, { id: layoutId('shelf'), y, x: options.thickness, width: 0 }])
  }
  const removeShelf = (index: number) => applyShelves(shelfRows.filter((_, rowIndex) => rowIndex !== index))
  /** The even distribution the automatic shelf count would build, as editable rows. */
  const evenShelves = () => {
    const automatic = buildFurnitureProject(kind, { ...options, shelfLayout: undefined })
    applyShelves(seedShelves(automatic))
  }
  const applyDividers = (rows: DividerLayoutEntry[]) => update({ dividerLayout: rows })
  const updateDivider = (index: number, x: number) =>
    applyDividers(dividerRows.map((row, rowIndex) => rowIndex === index ? { ...row, x } : row))
  const addDivider = () => applyDividers([...dividerRows, { id: layoutId('divider'), x: Math.round(options.width / 2) }])
  const removeDivider = (index: number) => applyDividers(dividerRows.filter((_, rowIndex) => rowIndex !== index))

  // The scene has a single floor, so every group of one piece must share the
  // same origin. Adding the groups one by one let the viewport ground each of
  // them separately, which put the worktop on the floor next to the carcass.
  const addAssembledToScene = (piece: FurnitureProject, label: string) =>
    assembledProjectSceneGroups(piece).map((group) => addGeometry(
      `${label} — ${tx(`project_group_${group.key}`)}`,
      group.geometry, 'body', { name: `${piece.kind}-${group.key}` },
      { color: group.color, material: group.material }, { keepPlacement: true },
    ))

  const createFurniture = () => {
    const next = build()
    setProject(next)
    setEditCode(next.parts[0]?.code ?? '')
    for (const id of assembled.current) removeGeometry(id)
    assembled.current = addAssembledToScene(next, partName(next.nameKey))
    onToast(tx('project_created'))
  }

  /** Build the whole row: every unit becomes one project, with one worktop per span. */
  const createComposition = () => {
    const laid = layoutComposition(composition)
    const next = buildComposition(laid, 'ui.project_composition')
    setComposition(laid)
    setProject(next)
    setEditCode(next.parts[0]?.code ?? '')
    setSheetSimPlan(null)
    setSheetSimPlaying(false)
    setLastRun(null)
    for (const id of assembled.current) removeGeometry(id)
    assembled.current = addAssembledToScene(next, partName(next.nameKey))
    onToast(tx('composition_created'))
  }

  const splitFurniture = () => {
    const next = project ?? build()
    setProject(next)
    for (const id of assembled.current) removeGeometry(id)
    assembled.current = []
          for (const entry of splitProjectGeometry(next)) {
        const chosen = partWoodColor(next.options, entry.part)
        const fallback = bodyColor(entry.part.role, entry.part.material)
        const color = chosen ?? (entry.part.role === 'back' || entry.part.role === 'upperBack' ? '#c9a06a' : fallback)
        addGeometry(entry.name, entry.geometry, 'body', { name: entry.part.code }, { color, material: isWoodMaterial(entry.part.material) ? 'wood' : entry.part.material })
      }
    onToast(tx('project_split_done'))
  }

  // The whole job on the sheet: nested on a 2800 × 2070 sheet (or any other
  // size the shop buys), so the operator sees the tool cross the sheet before
  // the program goes to the machine.
  const buildSheetSim = () => {
    const piece = project ?? build()
    const size = SHEET_SIZES.find((entry) => entry.id === sheetSimSize) ?? SHEET_SIZES[2]
    const config = {
      ...defaultNestConfig(sheetStock(size, piece.options.material, piece.options.thickness)),
      gap: Math.max(0, sheetSimGap),
    }
    const plan = sheetSimulation(piece, machine, config)
    setSheetSimPlan(plan)
    setSheetSimSheet(0)
    setSheetSimStep(0)
    setSheetSimPlaying(false)
    onToast(`${tx('sheetsim_run')}: ${plan.sheets.length} · ${plan.steps.length} ${tx('sheetsim_steps')}`)
    return plan
  }
  // The pass on show: the same plan filtered to the face work or to the edge
  // setups, with its own step numbering, so the slider and the playhead only
  // walk the pass the operator is checking.
  const activeSheetPlan = useMemo(
    () => (sheetSimPlan ? sheetSimPassPlan(sheetSimPlan, sheetSimPass) : null),
    [sheetSimPlan, sheetSimPass],
  )
  // The step list runs across all sheets, so the playhead moves from one sheet
  // to the next on its own.
  useEffect(() => {
    if (!sheetSimPlaying || !activeSheetPlan) return undefined
    const timer = window.setInterval(() => {
      setSheetSimStep((step) => {
        const next = step + 1
        if (next >= activeSheetPlan.steps.length) {
          setSheetSimPlaying(false)
          return Math.max(0, activeSheetPlan.steps.length - 1)
        }
        const entry = activeSheetPlan.steps[next]
        if (entry) setSheetSimSheet(entry.sheetIndex)
        return next
      })
    }, 90)
    return () => window.clearInterval(timer)
  }, [sheetSimPlaying, activeSheetPlan])
  const generateGcode = () => {
    const next = project ?? build()
    setProject(next)
    // A program leaves the office only after the sheet walk has been looked at.
    if (!sheetSimPlan) {
      buildSheetSim()
      onToast(tx('sheetsim_need'))
    }
    const projectName = tx(next.nameKey.replace('ui.', ''))
    const partName = (part: typeof next.parts[number]) => tx(part.nameKey.replace('ui.', ''))
    const run = combinedProjectGcode(next, machine, {
      projectName,
      partName,
      parts: tx('nest_parts'),
      programs: tx('furn_programs'),
      part: tx('label_part'),
      size: tx('label_size'),
      material: tx('man_material'),
      banding: tx('nest_banding'),
      nextBlank: tx('gcode_next_blank'),
    })
    setLastRun(run)
    exportFile({ data: run.text, encoding: 'utf8', suggestedName: 'furniture-run.nc', title: tx('project_gcode') }, 'file', { name: 'furniture-run.nc' })
    onToast(tx('project_gcode_done'))
  }

  const openLabelTab = () => {
    setProject(project ?? build())
    openLabels()
  }

  // Shops without a CNC send the same bill of parts to a cutting service.
  const cutHeaders: CutListHeaders = {
    code: tx('project_col_code'), name: tx('project_col_name'), width: tx('man_width'), height: tx('man_height'),
    quantity: tx('project_col_qty'), material: tx('project_col_material'), thickness: tx('man_thickness'), edge: tx('project_col_edge'),
  }

  const prepareCutList = () => {
    const next = project ?? build()
    setProject(next)
    const text = cutServiceCsv(serviceCutList(next), partName, cutHeaders)
    exportFile({ data: text, encoding: 'utf8', suggestedName: 'cut-list.csv', title: tx('service_csv') }, 'file', { name: 'cut-list.csv' })
    onToast(tx('service_csv_done'))
  }

  const copyCutList = async () => {
    const text = cutServiceClipboard(serviceCutList(project ?? build()), partName, cutHeaders)
    try {
      await navigator.clipboard.writeText(text)
      onToast(tx('service_copied'))
    } catch {
      const area = document.createElement('textarea')
      area.value = text
      document.body.appendChild(area)
      area.select()
      const copied = document.execCommand('copy')
      area.remove()
      onToast(tx(copied ? 'service_copied' : 'service_copy_failed'))
    }
  }

  const loadSamples = () => setLibrary(addFurnitureSamples())
  const cutList = serviceCutList(current)
  const layoutTexts: CutLayoutTexts = {
    title: tx('cutlayout_title'), sheet: tx('cutlayout_sheet'), material: tx('project_col_material'),
    thickness: tx('man_thickness'), finished: tx('cutlayout_finished'), cut: tx('cutlayout_cut'),
    sequence: tx('cutlayout_sequence'), trim: tx('cutlayout_trim'), rip: tx('cutlayout_rip'),
    crosscut: tx('cutlayout_crosscut'), row: tx('cutlayout_row'), grain: tx('cutlayout_grain'),
    allowance: tx('cutlayout_allowance'), oversize: tx('cutlayout_oversize'),
    code: tx('project_col_code'), name: tx('project_col_name'),
    edge: tx('project_col_edge'),
    abs: tx('cutlayout_abs'), offcuts: tx('cutlayout_offcuts'), legend: tx('cutlayout_legend'),
    legendEdge: tx('cutlayout_legend_edge'), legendRotated: tx('cutlayout_legend_rotated'),
    legendQr: tx('cutlayout_legend_qr'), rotated: tx('cutlayout_rotated'), labelHint: tx('cutlayout_label_hint'),
    piecesLabel: tx('cutlayout_pieces'), usedLabel: tx('cutlayout_used'),
  }
  const layout = cutLayout(cutList.parts, layoutOptions)
  const layoutIndex = Math.min(layoutSheet, Math.max(0, layout.sheets.length - 1))
  const layoutPercent = layout.area > 0 ? Math.round((layout.usedArea / layout.area) * 100) : 0
  const printLayout = () => printDocument(cutPlanHtml(layout, partName, layoutTexts, materialName))
  const exportLayout = () => exportFile({
    data: cutPlanHtml(layout, partName, layoutTexts, materialName), encoding: 'utf8',
    suggestedName: 'cut-layout.html', title: tx('cutlayout_save'),
  }, 'file', { name: 'cut-layout.html' })

  const saveToLibrary = () => {
    const next = project ?? build()
    setProject(next)
    const updated = saveFurnitureToLibrary(next, saveName.trim() || partName(next.nameKey), undefined, libraryId || undefined)
    setLibrary(updated)
    setLibraryId(updated[0]?.id ?? '')
    setSaveName(updated[0]?.name ?? '')
    onToast(tx('mfg_library_saved'))
  }

  const openSaved = (entry: FurnitureLibraryEntry) => {
    setKind(entry.kind)
    setOptions(entry.options)
    setProject(entry)
    // A saved composition keeps its recipe, so the card opens with the same
    // sections and worktops instead of the last hand-built one.
    if (entry.composition) setComposition(entry.composition)
    setLibraryId(entry.id)
    setSaveName(libraryLabel(entry))
    setEditCode(entry.parts[0]?.code ?? '')
    setLastRun(null)
    for (const id of assembled.current) removeGeometry(id)
    assembled.current = addAssembledToScene(entry, libraryLabel(entry))
    onToast(tx('library_opened'))
  }

  const openCatalog = (entry: CatalogEntry) => {
    const next = catalogProject(entry)
    setKind(entry.kind)
    setOptions(next.options)
    setProject(next)
    setSaveName(catalogLabel(entry))
    setLibraryId('')
    setEditCode(next.parts[0]?.code ?? '')
    setLastRun(null)
    for (const id of assembled.current) removeGeometry(id)
    assembled.current = addAssembledToScene(next, catalogLabel(entry))
    onToast(tx('project_created'))
  }

  const deleteSaved = (entry: FurnitureLibraryEntry) => {
    setLibrary(removeFurnitureFromLibrary(entry.id))
    if (libraryId === entry.id) setLibraryId('')
  }

  const saveCustomFitting = () => {
    const spec = featureSpec(fittingKind)
    const milling = fittingKind === 'groove' || fittingKind === 'edgeRebate' || fittingKind === 'pocket'
    setFittings(saveFitting({
      name: fittingName, kind: fittingKind,
      diameter: fittingDiameter || spec.diameter, depth: fittingDepth || spec.depth,
      count: 1, spacing: 32, length: milling ? 100 : undefined, width: milling ? Math.max(6, fittingDiameter) : undefined, angle: 0,
    }))
    setFittingName('')
    onToast(tx('hw_lib_saved'))
  }

  const pickOwnImage = async (file: File | null) => {
    if (!file) return
    setOwnBusy(true)
    try {
      setOwnImage(await fittingImageData(file))
    } catch (error) {
      console.error('SymCad fitting photo failed', error)
      onToast(tx('man_failed'))
    } finally {
      setOwnBusy(false)
    }
  }

  const addOwnModel = () => {
    const brand = ownBrand.trim() || ownModel.trim()
    if (!brand) return
    setOwnModels(saveFittingModel({ brand, model: ownModel, kind: ownKind, size: ownSize, image: ownImage || undefined }))
    setOwnBrand('')
    setOwnModel('')
    setOwnSize('')
    setOwnImage('')
    onToast(tx('hw_lib_saved'))
  }

  // Attaching keeps the piece as it is: only the order of fittings changes.
  const attachOwnModel = (entry: CustomFittingModel) => {
    const next = project ?? build()
    const customFittings = attachFitting(next.options.customFittings, entry)
    setOptions((previous) => ({ ...previous, customFittings }))
    setProject({ ...next, options: { ...next.options, customFittings } })
    onToast(tx('fitting_attach'))
  }

  const detachOwnModel = (id: string) => {
    const next = project ?? build()
    const customFittings = removeAttachedFitting(next.options.customFittings, id)
    setOptions((previous) => ({ ...previous, customFittings }))
    setProject({ ...next, options: { ...next.options, customFittings } })
  }

  const addCustomFitting = (fitting: CustomFitting) => {
    if (!project) { onToast(tx('hw_lib_need')); return }
    const added = fittingFeatures(fitting, Math.min(60, Math.max(10, edited.width / 2)), Math.min(60, Math.max(10, edited.height / 2)))
    updatePart(edited.code, (part) => ({ ...part, features: [...part.features, ...added] }))
    onToast(tx('hw_lib_added'))
  }

  const updatePart = (code: string, updater: (part: (typeof current.parts)[number]) => (typeof current.parts)[number]) => {
    if (!project) return
    setProject({ ...project, parts: project.parts.map((part) => part.code === code ? updater(part) : part) })
  }

  // ── Dimension edits from the 3D review ─────────────────────────────────────
  // A size typed next to the model rebuilds the same bill of parts the form
  // builds, so the 3D look, the cut list and the hardware order never disagree.
  // A composition is a whole run with synthetic options: it stays read-only.
  const applyDimensionOptions = (patch: Partial<ProjectOptions>) => {
    if (!project || project.composition) return
    const merged: ProjectOptions = { ...project.options, ...patch }
    setOptions(merged)
    setSheetSimPlan(null)
    setSheetSimPlaying(false)
    setLastRun(null)
    setProject(buildFurnitureProject(project.kind, merged))
  }
  // A hinge cup edited in the 3D review is a joinery feature on the door, not an
  // option: patch it on the built part so the part editor and the CNC agree.
  const applyDimensionFeature = (partCode: string, featureId: string, patch: Partial<FurnitureFeature>) => {
    if (!project || project.composition) return
    setProject({
      ...project,
      parts: project.parts.map((part) => part.code === partCode
        ? { ...part, features: part.features.map((feature) => feature.id === featureId ? { ...feature, ...patch } : feature) }
        : part),
    })
  }
  const edited = current.parts.find((part) => part.code === editCode) ?? current.parts[0]
  useEffect(() => {
    if (!current.parts.some((part) => part.code === editCode)) setEditCode(current.parts[0]?.code ?? '')
  }, [current.parts, editCode])
  const hingeFeature = edited?.features.find((feature) => feature.kind === 'hingeCup')
  const setEdge = (edge: PartEdge, value: number) => {
    if (!edited) return
    updatePart(edited.code, (part) => ({ ...part, edgeBanding: { ...part.edgeBanding, [edge]: value > 0 ? value : undefined } }))
  }
  const setFeature = (id: string, patch: Partial<FurnitureFeature>) => {
    if (!edited) return
    updatePart(edited.code, (part) => ({ ...part, features: part.features.map((feature) => feature.id === id ? { ...feature, ...patch } : feature) }))
  }
  const removeFeature = (id: string) => {
    if (!edited) return
    updatePart(edited.code, (part) => ({ ...part, features: part.features.filter((feature) => feature.id !== id) }))
  }
  const addFeature = () => {
    if (!edited) return
    const id = `edit-${Date.now()}`
    updatePart(edited.code, (part) => ({
      ...part,
      features: [...part.features, { id, kind: newFeatureKind, x: Math.min(60, part.width / 2), y: Math.min(60, part.height / 2), count: 1 }],
    }))
  }

  /** A typed position, or null when the shop leaves it empty for auto placement. */
  const typedPartPosition = () => {
    const text = newPartPosition.trim().replace(',', '.')
    if (!text) return null
    const value = Number(text)
    return Number.isFinite(value) ? value : null
  }

  /** Add a real shelf (one per bay) or a partition at a free centre line. */
  const addProjectPart = () => {
    if (!project) { onToast(tx('project_need')); return }
    const positionMm = typedPartPosition()
    const result = newPartRole === 'divider'
      ? insertDividerPart(project, { positionMm })
      : insertShelfParts(project, { positionMm, count: newShelfCount })
    if (!result.added.length) {
      onToast(tx('project_part_no_space'))
      return
    }
    setProject({ ...project, parts: result.parts })
    setEditCode(result.added[0].code)
    setNewPartPosition('')
    onToast(tx('project_part_added'))
  }

  const removeProjectPart = () => {
    if (!project || !edited) { onToast(tx('project_need')); return }
    if (project.parts.length <= 1) return
    const result = removePartAndSelect(project.parts, edited.code)
    if (!result.removed) return
    setProject({ ...project, parts: result.parts })
    setEditCode(result.selectedCode)
    onToast(tx('project_part_removed'))
  }

  /** One-click standard fitting on the selected part. */
  const addStandardFeature = (kind: StandardFeatureKind) => {
    if (!project || !edited) { onToast(tx('project_need')); return }
    const feature = standardFeatureFor(kind, edited)
    updatePart(edited.code, (part) => ({ ...part, features: [...part.features, feature] }))
  }

  /** Throw away every feature of the kind chosen in the feature picker. */
  const removeFeatureKind = () => {
    if (!edited) return
    updatePart(edited.code, (part) => removeFeaturesOfKind(part, newFeatureKind))
    onToast(tx('project_part_removed'))
  }
  const setHinge = (patch: Partial<FurnitureFeature>) => {
    if (!edited) return
    updatePart(edited.code, (part) => ({ ...part, features: part.features.map((feature) => feature.kind === 'hingeCup' ? { ...feature, ...patch } : feature) }))
  }
  const rebuildAssembled = () => {
    if (!project) { onToast(tx('project_need')); return }
    for (const id of assembled.current) removeGeometry(id)
    assembled.current = addAssembledToScene(project, partName(project.nameKey))
    onToast(tx('project_created'))
  }

  // Which extra construction fields make sense for the chosen model.
  const frontKinds: FurnitureProjectKind[] = ['cabinet', 'kitchen', 'wardrobe', 'builtIn', 'bookcase', 'chest', 'bedside', 'tvStand', 'hallway', 'shoe']
  const hasFronts = frontKinds.includes(kind)
  const hasWorktop = ['kitchen', 'cabinet', 'table', 'desk', 'coffee'].includes(kind)

  const edgeLabel = (part: (typeof current.parts)[number]) => (['front', 'back', 'left', 'right'] as PartEdge[])
    .map((edge) => `${tx(`label_${edge}`).slice(0, 1).toUpperCase()}${part.edgeBanding[edge] ?? 0}`)
    .join(' / ')

  return (
    <div>
      <Note text={tx('project_note')} />
      <FurnitureCompositionCard
        tx={tx}
        kind={kind}
        worktopMaterial={options.worktopMaterial}
        composition={composition}
        setComposition={setComposition}
        onCreate={createComposition}
      />
      <div style={card} data-furniture-catalog>
        <p style={{ fontSize: 12.5, fontWeight: 600, margin: '0 0 4px' }}>
          {tx('catalog_title')} · {FURNITURE_CATALOG.length} {tx('catalog_models')}
        </p>
        <Note text={tx('catalog_note')} />
        <Row>
          <Field text={tx('catalog_section')}>
            <select data-catalog-section value={catalogGroup} style={input} onChange={(event) => {
              const section = event.currentTarget.value as CatalogSection
              setCatalogGroup(section)
              setCatalogId(FURNITURE_CATALOG.find((entry) => entry.section === section)?.id ?? '')
            }}>
              {CATALOG_SECTIONS.map((section) => (
                <option key={section} value={section}>{tx(`catalog_section_${section}`)} ({catalogCountsBySection[section]})</option>
              ))}
            </select>
          </Field>
          <Field text={tx('catalog_search')}>
            <input data-catalog-search value={catalogQuery} style={input} onChange={(event) => setCatalogQuery(event.currentTarget.value)} />
          </Field>
        </Row>
        {catalogEntry && catalogPreview && (
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', margin: '8px 0' }}>
            <span
              data-catalog-preview={catalogEntry.id}
              title={catalogLabel(catalogEntry)}
              style={{ display: 'block', lineHeight: 0, background: '#f8fafc', borderRadius: 8 }}
              dangerouslySetInnerHTML={{ __html: catalogThumbnail(catalogEntry, { width: 190, height: 140 }) }}
            />
            <div style={{ fontSize: 12 }}>
              <p style={{ margin: '0 0 2px', fontWeight: 600 }}>{catalogLabel(catalogEntry)}</p>
              <p style={{ margin: '0 0 2px', color: 'var(--text-dim)' }}>
                {catalogPreview.options.width} × {catalogPreview.options.height} × {catalogPreview.options.depth} · {partName(catalogPreview.nameKey)}
              </p>
              <p style={{ margin: '0 0 6px', color: 'var(--text-dim)' }}>
                {tx('catalog_finish')}: {catalogFinishText(catalogEntry, (key) => tx(key))}
              </p>
              <button data-catalog-open={catalogEntry.id} style={button} onClick={() => openCatalog(catalogEntry)}>{tx('catalog_open')}</button>
            </div>
          </div>
        )}
        {catalogHardware.length > 0 && (
          <div data-catalog-hardware style={{ margin: '0 0 8px' }}>
            <p style={{ fontSize: 12, fontWeight: 600, margin: '0 0 4px' }}>
              {tx('catalog_hardware')} · {catalogHardware.length}
            </p>
            <Table
              head={[tx('fitting_picture'), tx('project_hardware_list'), tx('fitting_model'), tx('fitting_size'), tx('project_col_qty')]}
              rows={hardwareRows(catalogHardware, true)}
            />
          </div>
        )}
        {catalogEntries.length > 0 ? (
          <div style={{ maxHeight: 320, overflow: 'auto' }} data-catalog-list>
            <Table
              head={['', tx('project_col_name'), tx('project_col_size'), '']}
              rows={catalogEntries.map((entry) => [
                <span
                  key={`${entry.id}-preview`}
                  data-catalog-row-preview={entry.id}
                  title={catalogLabel(entry)}
                  style={{ display: 'block', lineHeight: 0 }}
                  dangerouslySetInnerHTML={{ __html: catalogThumbnail(entry, { width: 46, height: 36 }) }}
                />,
                <button
                  key={`${entry.id}-select`}
                  data-catalog-select={entry.id}
                  onClick={() => setCatalogId(entry.id)}
                  style={{ ...button, border: 'none', background: 'transparent', padding: 0, textAlign: 'left', fontWeight: entry.id === catalogEntry?.id ? 600 : 400 }}
                >{catalogLabel(entry)}</button>,
                `${entry.options.width ?? ''} × ${entry.options.height ?? ''} × ${entry.options.depth ?? ''}`,
                <button key={`${entry.id}-open`} data-catalog-open-row={entry.id} style={button} onClick={() => openCatalog(entry)}>{tx('catalog_open')}</button>,
              ])}
            />
          </div>
        ) : <p style={{ fontSize: 11.5, margin: 0, color: 'var(--text-dim)' }}>{tx('catalog_empty')}</p>}
      </div>
      <Row>
        <Field text={tx('project_type')}>
          <select data-project-kind value={kind} style={input} onChange={(event) => changeKind(event.currentTarget.value as FurnitureProjectKind)}>
            {FURNITURE_PROJECTS.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.nameKey.replace('ui.', ''))}</option>)}
          </select>
        </Field>
        <Field text={tx('man_width')}><span data-project-width>{numberInput(options.width, (value) => update({ width: value }), 10)}</span></Field>
        <Field text={tx('man_height')}><span data-project-height>{numberInput(options.height, (value) => update({ height: value }), 10)}</span></Field>
        <Field text={tx('project_depth')}><span data-project-depth>{numberInput(options.depth, (value) => update({ depth: value }), 10)}</span></Field>
        <Field text={tx('man_thickness')}><span data-project-thickness>{numberInput(options.thickness, (value) => update({ thickness: value }), 1)}</span></Field>
      </Row>
      <Row>
        <Field text={tx('project_carcass_material')}>
          <select data-project-material value={options.material} style={input} onChange={(event) => update({ material: event.currentTarget.value })}>
            {FURNITURE_MATERIALS.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
          </select>
        </Field>
        <Field text={tx('project_door_material')}>
          <select data-project-door-material value={options.doorMaterial} style={input} onChange={(event) => update({ doorMaterial: event.currentTarget.value, glassDoors: event.currentTarget.value === 'glass' })}>
            {FURNITURE_MATERIALS.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
          </select>
        </Field>
        <Field text={tx('project_worktop_material')}>
          <select data-project-worktop-material value={options.worktopMaterial} style={input} onChange={(event) => update({ worktopMaterial: event.currentTarget.value })}>
            {FURNITURE_MATERIALS.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
          </select>
        </Field>
        <span style={{ fontSize: 11.5, opacity: 0.7, maxWidth: 420 }}>{tx('catalog_materials_note')}</span>
      </Row>
      <div style={card} data-wood-colors>
        <p style={{ fontSize: 12.5, fontWeight: 600, margin: '0 0 4px' }}>{tx('wood_colors_title')}</p>
        <Note text={tx('wood_colors_note')} />
        <Row>
          <Field text={tx('wood_color_mode')}>
            <select data-wood-color-mode value={woodMode} style={input} onChange={(event) => selectWoodMode(event.currentTarget.value as WoodColorMode)}>
              <option value="material">{tx('wood_color_mode_material')}</option>
              <option value="single">{tx('wood_color_mode_single')}</option>
              <option value="perPart">{tx('wood_color_mode_perpart')}</option>
            </select>
          </Field>
          {woodMode === 'single' && (
            <>
              <Field text={tx('wood_color_all')}>
                <input
                  data-wood-color-all
                  type="color"
                  aria-label={tx('wood_color_all')}
                  value={woodColorValue}
                  style={{ ...input, width: 56, padding: 2 }}
                  onChange={(event) => setAllWoodColor(event.currentTarget.value)}
                />
              </Field>
              {WOOD_COLOR_PRESETS.map((color) => (
                <button
                  key={color}
                  type="button"
                  data-wood-swatch={color}
                  title={color}
                  aria-label={color}
                  onClick={() => setAllWoodColor(color)}
                  style={{
                    width: 24, height: 24, borderRadius: 5, cursor: 'pointer', background: color,
                    border: woodColorValue.toLowerCase() === color ? '2px solid var(--accent)' : '1px solid var(--border)',
                  }}
                />
              ))}
            </>
          )}
          <button data-wood-color-reset style={button} onClick={resetAllWoodColors}>{tx('wood_color_reset')}</button>
        </Row>
        {woodMode === 'perPart' && (
          <div data-wood-parts style={{ marginTop: 6 }}>
            <p style={{ fontSize: 11.5, margin: '0 0 4px', color: 'var(--text-dim)' }}>{tx('wood_color_parts')} · {woodParts.length}</p>
            {woodParts.map((part) => {
              const partColorValue = normalizeWoodColor(project?.options.partColors?.[part.code] ?? options.partColors?.[part.code]) ?? woodColorValue
              return (
                <div key={part.code} data-wood-part-row={part.code} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '3px 0', fontSize: 12, flexWrap: 'wrap' }}>
                  <span style={{ minWidth: 170 }}>{part.code} · {partName(part.nameKey)}</span>
                  <input
                    data-wood-part-color={part.code}
                    type="color"
                    aria-label={`${part.code} ${tx('wood_color_all')}`}
                    value={partColorValue}
                    style={{ width: 44, height: 24, padding: 1, border: '1px solid var(--border)', borderRadius: 4, background: 'transparent' }}
                    onChange={(event) => setPartWoodColor(part.code, event.currentTarget.value)}
                  />
                  {WOOD_COLOR_PRESETS.slice(0, 4).map((color) => (
                    <button
                      key={color}
                      type="button"
                      data-wood-part-swatch={`${part.code}:${color}`}
                      title={color}
                      aria-label={color}
                      onClick={() => setPartWoodColor(part.code, color)}
                      style={{ width: 18, height: 18, borderRadius: 4, cursor: 'pointer', background: color, border: partColorValue === color ? '2px solid var(--accent)' : '1px solid var(--border)' }}
                    />
                  ))}
                </div>
              )
            })}
          </div>
        )}
      </div>
      <Row>
        <Field text={tx('project_shelves')}>{numberInput(options.shelfCount, (value) => update({ shelfCount: Math.round(value) }), 1)}</Field>
        <Field text={tx('project_shelf_support')}>
          <select data-project-shelf-support value={options.shelfSupport} style={input} onChange={(event) => update({ shelfSupport: event.currentTarget.value as ProjectOptions['shelfSupport'] })}>
            <option value="pins">{tx('shelf_support_pins')}</option>
            <option value="fixed">{tx('shelf_support_fixed')}</option>
          </select>
        </Field>
        <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center', marginTop: 16 }}>
          <input data-project-rail type="checkbox" checked={options.hangingRail} onChange={(event) => update({ hangingRail: event.target.checked })} />
          {tx('project_hanging_rail')}
        </label>
        {options.hangingRail && (
          <>
            <Field text={tx('rail_height')}>
              <input
                data-rail-height
                type="number"
                min={0}
                step={10}
                value={options.hangingRailHeight}
                style={input}
                onChange={(event) => update({ hangingRailHeight: Math.max(0, Math.round(Number(event.target.value) || 0)) })}
              />
            </Field>
            <Field text={tx('rail_depth')}>
              <input
                data-rail-depth
                type="number"
                min={0}
                step={10}
                value={options.hangingRailDepth}
                style={input}
                onChange={(event) => update({ hangingRailDepth: Math.max(0, Math.round(Number(event.target.value) || 0)) })}
              />
            </Field>
            <Field text={tx('project_rail_rows')}>
              <select
                data-rail-rows
                value={options.hangingRailRows || 1}
                style={input}
                onChange={(event) => update({ hangingRailRows: Number(event.currentTarget.value) })}
              >
                <option value={1}>{tx('project_rail_rows_one')}</option>
                <option value={2}>{tx('project_rail_rows_two')}</option>
              </select>
            </Field>
            {(options.hangingRailRows || 1) > 1 && (
              <Field text={tx('project_rail_second_height')}>
                <input
                  data-rail-second-height
                  type="number"
                  min={0}
                  step={10}
                  value={options.hangingRailSecondHeight}
                  style={input}
                  onChange={(event) => update({ hangingRailSecondHeight: Math.max(0, Math.round(Number(event.target.value) || 0)) })}
                />
              </Field>
            )}
            {railBayTotal > 1 && (
              <Field text={tx('project_rail_bays')}>
                <div data-rail-bays style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <label style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 11.5 }}>
                    <input
                      data-rail-bay="all"
                      type="checkbox"
                      checked={!(options.hangingRailBays ?? []).length}
                      onChange={() => update({ hangingRailBays: [] })}
                    />
                    {tx('project_rail_all_bays')}
                  </label>
                  {Array.from({ length: railBayTotal }, (_, index) => (
                    <label key={index} style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 11.5 }}>
                      <input
                        data-rail-bay={index}
                        type="checkbox"
                        checked={railBaysChosen.includes(index)}
                        onChange={(event) => {
                          const next = new Set(railBaysChosen)
                          if (event.currentTarget.checked) next.add(index)
                          else next.delete(index)
                          update({ hangingRailBays: [...next].sort((first, second) => first - second) })
                        }}
                      />
                      {`${tx('project_rail_bay')} ${index + 1}`}
                    </label>
                  ))}
                </div>
              </Field>
            )}
          </>
        )}
        <Field text={tx('project_doors')}>{numberInput(options.doorCount, (value) => update({ doorCount: Math.round(value) }), 1)}</Field>
        <Field text={tx('project_drawers')}>{numberInput(options.drawerCount, (value) => update({ drawerCount: Math.round(value) }), 1)}</Field>
        <Field text={tx('project_plinth')}>{numberInput(options.plinthHeight, (value) => update({ plinthHeight: value }), 10)}</Field>
        <Field text={tx('project_plinth_setback')}>{numberInput(options.plinthSetback, (value) => update({ plinthSetback: value }), 5)}</Field>
        <Field text={tx('project_back')}>{numberInput(options.backThickness, (value) => update({ backThickness: value }), 1)}</Field>
        <Field text={tx('project_door_thickness')}>{numberInput(options.doorThickness, (value) => update({ doorThickness: value }), 1)}</Field>
        <Field text={tx('project_edge')}>
          <select value={options.edgeThickness} style={input} onChange={(event) => update({ edgeThickness: Number(event.currentTarget.value) })}>
            {EDGE_THICKNESSES.map((value) => <option key={value} value={value}>{value} mm</option>)}
          </select>
        </Field>
        <Field text={tx('project_output')}>
          <select data-project-output value={options.output} style={input} onChange={(event) => update({ output: event.currentTarget.value as ProjectOptions['output'] })}>
            <option value="cnc">{tx('project_output_cnc')}</option>
            <option value="cutService">{tx('project_output_service')}</option>
          </select>
        </Field>
      </Row>
      {options.hangingRail && (
        <p data-rail-hint style={{ fontSize: 11, margin: '0 0 8px', color: 'var(--text-dim)' }}>
          {tx('rail_height_hint')} · {tx('rail_depth_hint')}
        </p>
      )}
      {kind === 'kitchen' && (
        <Row>
          <Field text={tx('project_upper_height')}>{numberInput(options.upperHeight, (value) => update({ upperHeight: value }), 10)}</Field>
          <Field text={tx('project_upper_depth')}>{numberInput(options.upperDepth, (value) => update({ upperDepth: value }), 10)}</Field>
          <Field text={tx('project_upper_shelves')}>{numberInput(options.upperShelfCount, (value) => update({ upperShelfCount: Math.round(value) }), 1)}</Field>
          <Field text={tx('project_upper_doors')}>{numberInput(options.upperDoorCount, (value) => update({ upperDoorCount: Math.round(value) }), 1)}</Field>
          <Field text={tx('project_upper_gap')}>{numberInput(options.upperGap, (value) => update({ upperGap: value }), 10)}</Field>
          <Field text={tx('project_overhang')}>
            <select data-upper-overhang value={options.upperOverhang} style={input} onChange={(event) => update({ upperOverhang: Number(event.currentTarget.value) })}>
              <option value={0}>{tx('project_overhang_none')}</option>
              <option value={16}>16 mm</option>
              <option value={18}>18 mm</option>
            </select>
          </Field>
        </Row>
      )}
      {kind === 'kitchen' && options.handleType === 'none' && options.upperOverhang > 0 && <Note text={tx('project_overhang_note')} />}
      {canLayOutInterior && (
        <div style={card} data-project-layout>
          <p style={{ fontSize: 12.5, fontWeight: 600, margin: '0 0 4px' }}>{tx('shelf_layout_title')}</p>
          <Note text={tx('shelf_layout_note')} />
          {shelfRows.length === 0
            ? <p data-shelf-empty style={{ fontSize: 11.5, margin: '0 0 8px', color: 'var(--text-dim)' }}>{tx('shelf_empty')}</p>
            : shelfRows.map((row, index) => (
              <div key={row.id} data-shelf-row={row.id} style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 6 }}>
                <Field text={tx('shelf_y')}>
                  <input
                    data-shelf-y
                    type="number"
                    step={10}
                    value={row.y}
                    style={input}
                    onChange={(event) => updateShelf(index, { y: Number(event.currentTarget.value) })}
                  />
                </Field>
                <Field text={tx('shelf_x')}>
                  <input
                    data-shelf-x
                    type="number"
                    step={10}
                    value={row.x}
                    style={input}
                    onChange={(event) => updateShelf(index, { x: Number(event.currentTarget.value) })}
                  />
                </Field>
                <Field text={tx('shelf_width')}>
                  <input
                    data-shelf-width
                    type="number"
                    step={10}
                    value={row.width}
                    style={input}
                    onChange={(event) => updateShelf(index, { width: Number(event.currentTarget.value) })}
                  />
                </Field>
                <button data-shelf-remove style={button} onClick={() => removeShelf(index)}>{tx('shelf_remove')}</button>
              </div>
            ))}
          <Row>
            <button data-shelf-add style={button} onClick={addShelf}>{tx('shelf_add')}</button>
            <button data-shelf-even style={button} onClick={evenShelves}>{tx('shelf_even')}</button>
          </Row>
          <p style={{ fontSize: 12.5, fontWeight: 600, margin: '2px 0 4px' }}>{tx('divider_layout_title')}</p>
          <Note text={tx('divider_note')} />
          {dividerRows.length === 0
            ? <p data-divider-empty style={{ fontSize: 11.5, margin: '0 0 8px', color: 'var(--text-dim)' }}>{tx('divider_empty')}</p>
            : dividerRows.map((row, index) => (
              <div key={row.id} data-divider-row={row.id} style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 6 }}>
                <Field text={tx('divider_x')}>
                  <input
                    data-divider-x
                    type="number"
                    step={10}
                    value={row.x}
                    style={input}
                    onChange={(event) => updateDivider(index, Number(event.currentTarget.value))}
                  />
                </Field>
                <button data-divider-remove style={button} onClick={() => removeDivider(index)}>{tx('divider_remove')}</button>
              </div>
            ))}
          <Row>
            <button data-divider-add style={button} onClick={addDivider}>{tx('divider_add')}</button>
          </Row>
        </div>
      )}
      <Row>
        <Field text={tx('project_handle')}>
          <select data-handle-type value={options.handleType} style={input} onChange={(event) => {
            const value = event.currentTarget.value as ProjectOptions['handleType']
            const picked = value === 'bar' || value === 'knob' ? defaultHandleModel(value === 'knob' ? 'knob' : 'bar') : undefined
            update({ handleType: value, ...(picked ? { handleModel: picked } : {}), ...(value === 'recessed' || value === 'knob' || value === 'none' ? { longLowerHandle: false } : {}) })
          }}>
            <option value="bar">{tx('project_handle_bar')}</option>
            <option value="recessed">{tx('project_handle_recessed')}</option>
            <option value="profile">{tx('project_handle_profile')}</option>
            <option value="knob">{tx('project_handle_knob')}</option>
            <option value="none">{tx('project_handle_none')}</option>
          </select>
        </Field>
        {handleChoices.length > 0 && (
          <Field text={tx('project_handle_model')}>
            <select data-handle-model value={handleModel?.id ?? ''} style={input} onChange={(event) => {
              const model = fittingById(event.currentTarget.value)
              const first = model?.lengths?.[0]
              update({ handleModel: event.currentTarget.value, ...(first ? { handleSpacing: first.spacing } : {}), ...(first?.length ? { handleLength: first.length } : {}) })
            }}>
              {handleChoices.map((model) => (
                <option key={model.id} value={model.id}>{`${model.brand} · ${model.model}${model.size ? ` · ${model.size}` : ''}`}</option>
              ))}
            </select>
          </Field>
        )}
        {options.handleType === 'bar' && (
          <Field text={tx('project_handle_length')}>
            <select data-handle-length value={String(Math.round(options.handleSpacing))} style={input} onChange={(event) => {
              const spacing = Number(event.currentTarget.value)
              const choice = handleModel?.lengths?.find((entry) => entry.spacing === spacing)
              update({ handleSpacing: spacing, ...(choice?.length ? { handleLength: choice.length } : {}) })
            }}>
              {(() => {
                const lengths = handleModel?.lengths ?? []
                const listed = lengths.some((entry) => entry.spacing === Math.round(options.handleSpacing))
                return (
                  <>
                    {listed ? null : <option value={Math.round(options.handleSpacing)}>{`${Math.round(options.handleSpacing)} mm`}</option>}
                    {lengths.map((entry) => (
                      <option key={entry.spacing} value={entry.spacing}>
                        {entry.length ? `${entry.length} mm · C ${entry.spacing}` : `C ${entry.spacing}`}
                      </option>
                    ))}
                  </>
                )
              })()}
            </select>
          </Field>
        )}
        {options.handleType !== 'bar' && options.handleType !== 'knob' && (
          <Field text={tx('project_handle_length')}>{numberInput(options.handleLength, (value) => update({ handleLength: value }), 10)}</Field>
        )}
        {options.handleType === 'bar' && (
          <Field text={tx('handle_orientation')}>
            <select data-handle-orientation value={options.handleOrientation} style={input} onChange={(event) => update({ handleOrientation: event.currentTarget.value as ProjectOptions['handleOrientation'] })}>
              <option value="horizontal">{tx('handle_orientation_horizontal')}</option>
              <option value="vertical">{tx('handle_orientation_vertical')}</option>
            </select>
          </Field>
        )}
        {options.handleType === 'recessed' && (
          <>
            <Field text={tx('recessed_shape')}>
              <select data-recessed-shape value={options.recessedShape} style={input} onChange={(event) => update({ recessedShape: event.currentTarget.value as ProjectOptions['recessedShape'] })}>
                <option value="rect">{tx('recessed_rect')}</option>
                <option value="round">{tx('recessed_round')}</option>
                <option value="oval">{tx('recessed_oval')}</option>
              </select>
            </Field>
            <Field text={tx('recessed_width')}>
              <input data-recessed-width type="number" step={5} value={options.recessedWidth} style={input} onChange={(event) => update({ recessedWidth: Number(event.currentTarget.value) })} />
            </Field>
            <Field text={tx('recessed_height')}>
              <input data-recessed-height type="number" step={5} value={options.recessedHeight} style={input} onChange={(event) => update({ recessedHeight: Number(event.currentTarget.value) })} />
            </Field>
            <Field text={tx('recessed_depth')}>
              <input data-recessed-depth type="number" step={1} value={options.recessedDepth} style={input} onChange={(event) => update({ recessedDepth: Number(event.currentTarget.value) })} />
            </Field>
            <Field text={tx('recessed_radius')}>
              <input data-recessed-radius type="number" step={1} value={options.recessedRadius} style={input} onChange={(event) => update({ recessedRadius: Number(event.currentTarget.value) })} />
            </Field>
          </>
        )}
        {(options.handleType === 'bar' || options.handleType === 'knob' || options.handleType === 'recessed') && (
          <Field text={options.handleType === 'recessed' ? tx('handle_offset') : tx('handle_reference_bottom')}>
            <input
              data-handle-offset
              type="number"
              step={10}
              value={options.handleOffset}
              title={tx('handle_offset_hint')}
              style={input}
              onChange={(event) => update({ handleOffset: Number(event.currentTarget.value) })}
            />
          </Field>
        )}
        {(options.handleType === 'bar' || options.handleType === 'knob' || options.handleType === 'recessed') && (
          <Field text={tx('drawer_handle_drop')}>
            <input
              data-drawer-handle-drop
              type="number"
              step={5}
              value={options.drawerHandleDrop}
              title={tx('drawer_handle_drop_hint')}
              style={input}
              onChange={(event) => update({ drawerHandleDrop: Number(event.currentTarget.value) })}
            />
          </Field>
        )}
        {(options.handleType === 'bar' || options.handleType === 'knob' || options.handleType === 'recessed') && options.doorStyle !== 'sliding' && (
          <>
            <Field text={tx('handle_side')}>
              <select
                data-handle-side
                value={options.handleSide}
                style={input}
                onChange={(event) => update({ handleSide: event.currentTarget.value as ProjectOptions['handleSide'] })}
              >
                <option value="auto">{tx('handle_side_auto')}</option>
                <option value="left">{tx('handle_side_left')}</option>
                <option value="right">{tx('handle_side_right')}</option>
              </select>
            </Field>
            <Field text={tx('handle_side_offset')}>
              <input
                data-handle-side-offset
                type="number"
                step={10}
                min={0}
                value={options.handleSideOffset}
                title={tx('handle_side_hint')}
                style={input}
                onChange={(event) => update({ handleSideOffset: Number(event.currentTarget.value) })}
              />
            </Field>
          </>
        )}
        <Field text={tx('project_hinge_cup')}>{numberInput(options.hingeCupDiameter, (value) => update({ hingeCupDiameter: value }), 1)}</Field>
        <Field text={tx('project_hinge_depth')}>{numberInput(options.hingeCupDepth, (value) => update({ hingeCupDepth: value }), 0.5)}</Field>
        <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center', marginTop: 16 }}>
          <input type="checkbox" checked={options.longLowerHandle} onChange={(event) => update({ longLowerHandle: event.target.checked })} />
          {tx('project_long_lower')}
        </label>
      </Row>
      {(options.handleType === 'bar' || options.handleType === 'knob' || options.handleType === 'recessed') && (
        <p data-drawer-handle-note style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-dim)', margin: '0 0 6px' }}>
          {tx('drawer_handle_note')}
        </p>
      )}
      {options.doorStyle === 'sliding' && (
        <p data-sliding-handle-note style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-dim)', margin: '0 0 6px' }}>
          {tx('sliding_handle_note')}
        </p>
      )}
      {options.handleType === 'bar' && (
        <p data-handle-long-note style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-dim)', margin: '0 0 6px' }}>
          {tx('handle_long_note')}
        </p>
      )}
      {(options.handleType === 'bar' || options.handleType === 'knob') && (
        <p data-handle-reach-hint style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-dim)', margin: '0 0 6px' }}>
          {tx('handle_reach_hint')}
        </p>
      )}
      {(options.handleType === 'bar' || options.handleType === 'knob' || options.handleType === 'recessed') && (
        <p data-handle-offset-hint style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-dim)', margin: '0 0 10px' }}>
          {tx('handle_offset_hint')}
        </p>
      )}
      {(options.handleType === 'bar' || options.handleType === 'knob' || options.handleType === 'recessed') && options.doorStyle !== 'sliding' && (
        <p data-handle-side-hint style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-dim)', margin: '0 0 10px' }}>
          {tx('handle_side_hint')}
        </p>
      )}
      <div data-project-top-type><Row>
        <Field text={tx('project_carcass_top')}>
          <select data-project-carcass-top value={options.carcassTop} style={input} onChange={(event) => update({ carcassTop: event.currentTarget.value as ProjectOptions['carcassTop'] })}>
            <option value="panel">{tx('project_carcass_top_panel')}</option>
            <option value="rails">{tx('project_carcass_top_rails')}</option>
          </select>
        </Field>
        {options.carcassTop === 'rails' && (
          <>
            <Field text={tx('project_rail_width')}>{numberInput(options.railWidth, (value) => update({ railWidth: Math.round(Math.max(40, Math.min(150, value))) }), 5)}</Field>
            <Field text={tx('project_rail_state')}>
              <select data-project-rail-state value={options.railState} style={input} onChange={(event) => update({ railState: event.currentTarget.value as ProjectOptions['railState'] })}>
                <option value="flat">{tx('project_rail_flat')}</option>
                <option value="upright">{tx('project_rail_upright')}</option>
              </select>
            </Field>
            <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center', marginTop: 16 }}>
              <input data-project-rail-back type="checkbox" checked={options.railBackScrews} onChange={(event) => update({ railBackScrews: event.target.checked })} />
              {tx('project_rail_back_screws')}
            </label>
          </>
        )}
      </Row></div>
      {options.carcassTop === 'rails' && <Note text={tx('project_rail_note')} />}
      <div data-project-construction><Row>
        <Field text={tx('project_mount')}>
          <select data-project-mount value={options.mount} style={input} onChange={(event) => update({ mount: event.currentTarget.value as ProjectOptions['mount'] })}>
            <option value="floor">{tx('mount_floor')}</option>
            <option value="wall">{tx('mount_wall')}</option>
          </select>
        </Field>
        {hasFronts && (
          <Field text={tx('project_door_style')}>
            <select data-project-door-style value={options.doorStyle} style={input} onChange={(event) => update({ doorStyle: event.currentTarget.value as ProjectOptions['doorStyle'] })}>
              <option value="hinged">{tx('door_hinged')}</option>
              <option value="sliding">{tx('door_sliding')}</option>
            </select>
          </Field>
        )}
        {hasFronts && (
          <Field text={tx('project_niche')}>
            <select data-project-niche value={options.niche} style={input} onChange={(event) => update({ niche: event.currentTarget.value as ProjectOptions['niche'] })}>
              <option value="none">{tx('niche_none')}</option>
              <option value="oven">{tx('niche_oven')}</option>
              <option value="ovenMicrowave">{tx('niche_oven_microwave')}</option>
              <option value="fridge">{tx('niche_fridge')}</option>
              <option value="washer">{tx('niche_washer')}</option>
            </select>
          </Field>
        )}
        {hasFronts && (
          <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center', marginTop: 16 }}>
            <input data-project-corner type="checkbox" checked={options.corner} onChange={(event) => update({ corner: event.target.checked })} />
            {tx('project_corner')}
          </label>
        )}
        {hasFronts && options.drawerCount > 0 && (
          <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center', marginTop: 16 }}>
            <input data-project-mixed type="checkbox" checked={options.mixedFronts} onChange={(event) => update({ mixedFronts: event.target.checked })} />
            {tx('project_mixed_fronts')}
          </label>
        )}
        {hasFronts && (
          <Field text={tx('project_top_cabinet')}>{numberInput(options.topCabinetHeight, (value) => update({ topCabinetHeight: value }), 10)}</Field>
        )}
        {kind === 'desk' && (
          <>
            <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center', marginTop: 16 }}>
              <input data-project-hutch type="checkbox" checked={options.hutch} onChange={(event) => update({ hutch: event.target.checked })} />
              {tx('project_hutch')}
            </label>
            <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center', marginTop: 16 }}>
              <input data-project-modesty type="checkbox" checked={options.modesty} onChange={(event) => update({ modesty: event.target.checked })} />
              {tx('project_modesty')}
            </label>
          </>
        )}
        {kind === 'bench' && (
          <>
            <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center', marginTop: 16 }}>
              <input data-project-lower-shelf type="checkbox" checked={options.lowerShelf} onChange={(event) => update({ lowerShelf: event.target.checked })} />
              {tx('project_lower_shelf')}
            </label>
            <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center', marginTop: 16 }}>
              <input data-project-backrest type="checkbox" checked={options.backrest} onChange={(event) => update({ backrest: event.target.checked })} />
              {tx('project_backrest')}
            </label>
          </>
        )}
        {kind === 'shelving' && (
          <Field text={tx('project_columns')}>{numberInput(options.columns, (value) => update({ columns: Math.round(value) }), 1)}</Field>
        )}
        {kind === 'bed' && (
          <>
            <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center', marginTop: 16 }}>
              <input data-project-bunk type="checkbox" checked={options.bunk} onChange={(event) => update({ bunk: event.target.checked })} />
              {tx('project_bunk')}
            </label>
            <Field text={tx('project_underbed')}>{numberInput(options.underbedDrawers, (value) => update({ underbedDrawers: Math.round(value) }), 1)}</Field>
          </>
        )}
        {kind === 'box' && (
          <>
            <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center', marginTop: 16 }}>
              <input data-project-lid type="checkbox" checked={options.lid} onChange={(event) => update({ lid: event.target.checked })} />
              {tx('project_lid')}
            </label>
            <Field text={tx('project_entry_hole')}>{numberInput(options.entryHole, (value) => update({ entryHole: value }), 10)}</Field>
          </>
        )}
        {hasWorktop && (
          <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center', marginTop: 16 }}>
            <input data-project-worktop type="checkbox" checked={options.worktop} onChange={(event) => update({ worktop: event.target.checked })} />
            {tx('project_worktop')}
          </label>
        )}
        {hasWorktop && (
          <Field text={tx('project_worktop_thickness')}>{numberInput(options.worktopThickness, (value) => update({ worktopThickness: value }), 1)}</Field>
        )}
        {hasWorktop && (
          <Field text={tx('project_sink_cutout')}>{numberInput(options.sinkCutout, (value) => update({ sinkCutout: value }), 10)}</Field>
        )}
        {hasWorktop && (
          <Field text={tx('project_basin_cutout')}>{numberInput(options.basinCutout, (value) => update({ basinCutout: value }), 10)}</Field>
        )}
        {(kind === 'table' || kind === 'coffee' || kind === 'desk') && (
          <Field text={tx('project_top_shape')}>
            <select data-project-top-shape value={options.topShape} style={input} onChange={(event) => update({ topShape: event.currentTarget.value as ProjectOptions['topShape'] })}>
              <option value="rect">{tx('top_rect')}</option>
              <option value="round">{tx('top_round')}</option>
            </select>
          </Field>
        )}
      </Row></div>
      <div data-hardware-options><Row>
        <Field text={tx('project_hinge_system')}>
          <select value={options.hingeSystem} style={input} onChange={(event) => {
            const id = event.currentTarget.value as ProjectOptions['hingeSystem']
            const spec = hingeById(id)
            update({ hingeSystem: id, hingeCupDiameter: spec.cupDiameter, hingeCupDepth: spec.cupDepth })
          }}>
            {HINGE_SYSTEMS.map((entry) => {
              const brand = fittingFor('hinge', entry.id)?.brand
              return <option key={entry.id} value={entry.id}>{brand ? `${brand} · ` : ''}{tx(entry.labelKey.replace('ui.', ''))}</option>
            })}
          </select>
        </Field>
        <Field text={tx('project_drawer_system')}>
          <select value={options.drawerSystem} style={input} onChange={(event) => update({ drawerSystem: event.currentTarget.value as ProjectOptions['drawerSystem'] })}>
            {DRAWER_SYSTEMS.map((entry) => {
              const brand = fittingFor('drawer', entry.id)?.brand
              return <option key={entry.id} value={entry.id}>{brand ? `${brand} · ` : ''}{tx(entry.labelKey.replace('ui.', ''))}</option>
            })}
          </select>
        </Field>
        <Field text={tx('project_lift_system')}>
          <select value={options.liftSystem} style={input} onChange={(event) => update({ liftSystem: event.currentTarget.value as ProjectOptions['liftSystem'] })}>
            {LIFT_SYSTEMS.map((entry) => {
              const brand = fittingFor('lift', entry.id)?.brand
              return <option key={entry.id} value={entry.id}>{brand ? `${brand} · ` : ''}{tx(entry.labelKey.replace('ui.', ''))}</option>
            })}
          </select>
        </Field>
        <Field text={tx('project_connector_system')}>
          <select value={options.connectorSystem} style={input} onChange={(event) => update({ connectorSystem: event.currentTarget.value as ProjectOptions['connectorSystem'] })}>
            {CONNECTOR_SYSTEMS.map((entry) => {
              const brand = fittingFor('connector', entry.id)?.brand
              return <option key={entry.id} value={entry.id}>{brand ? `${brand} · ` : ''}{tx(entry.labelKey.replace('ui.', ''))}</option>
            })}
          </select>
        </Field>
        <Field text={tx('project_profile_model')}>
          <select value={options.handleProfile} style={input} onChange={(event) => update({ handleProfile: event.currentTarget.value as ProjectOptions['handleProfile'] })}>
            {PROFILE_HANDLES.map((entry) => {
              const brand = fittingFor('profile', entry.id)?.brand
              return <option key={entry.id} value={entry.id}>{brand ? `${brand} · ` : ''}{tx(entry.labelKey.replace('ui.', ''))}</option>
            })}
          </select>
        </Field>
        <Field text={tx('project_handle_spacing')}>{numberInput(options.handleSpacing, (value) => update({ handleSpacing: value }), 8)}</Field>
      </Row></div>
      {options.connectorSystem === 'genifix' && <Note text={tx('project_genifix_note')} />}
      {options.connectorSystem === 'cabineo' && <Note text={tx('project_cabineo_note')} />}
      {(options.connectorSystem === 'genifix' || options.connectorSystem === 'cabineo') && (
        <div data-connector-sizes style={card}>
          <p style={{ fontSize: 12, fontWeight: 600, margin: '0 0 4px' }}>{tx('conn_spec_title')}</p>
          <Note text={tx('conn_spec_note')} />
          <Row>
            {options.connectorSystem === 'genifix' ? (<>
              <Field text={`${tx('conn_spec_pocket')} ${tx('conn_spec_length')}`}>{numberInput(options.genifixPocketLength, (value) => update({ genifixPocketLength: value }), 1)}</Field>
              <Field text={`${tx('conn_spec_pocket')} ${tx('conn_spec_width')}`}>{numberInput(options.genifixPocketWidth, (value) => update({ genifixPocketWidth: value }), 1)}</Field>
              <Field text={`${tx('conn_spec_pocket')} ${tx('conn_spec_depth')}`}>{numberInput(options.genifixPocketDepth, (value) => update({ genifixPocketDepth: value }), 1)}</Field>
              <Field text={`${tx('conn_spec_cam')} Ø`}>{numberInput(options.genifixCamDiameter, (value) => update({ genifixCamDiameter: value }), 1)}</Field>
              <Field text={`${tx('conn_spec_cam')} ${tx('conn_spec_depth')}`}>{numberInput(options.genifixCamDepth, (value) => update({ genifixCamDepth: value }), 0.5)}</Field>
            </>) : (<>
              <Field text={`${tx('conn_spec_pocket')} ${tx('conn_spec_length')}`}>{numberInput(options.cabineoPocketLength, (value) => update({ cabineoPocketLength: value }), 1)}</Field>
              <Field text={`${tx('conn_spec_pocket')} ${tx('conn_spec_width')}`}>{numberInput(options.cabineoPocketWidth, (value) => update({ cabineoPocketWidth: value }), 1)}</Field>
              <Field text={`${tx('conn_spec_pocket')} ${tx('conn_spec_depth')}`}>{numberInput(options.cabineoPocketDepth, (value) => update({ cabineoPocketDepth: value }), 1)}</Field>
              <Field text={`${tx('conn_spec_pilot')} Ø`}>{numberInput(options.cabineoPilotDiameter, (value) => update({ cabineoPilotDiameter: value }), 1)}</Field>
              <Field text={`${tx('conn_spec_pilot')} ${tx('conn_spec_depth')}`}>{numberInput(options.cabineoPilotDepth, (value) => update({ cabineoPilotDepth: value }), 1)}</Field>
            </>)}
          </Row>
        </div>
      )}
      {options.output === 'cutService' && (
        <div data-project-service>
          <Note text={tx('service_note')} />
          <Row>
            <button data-project-cutlist-csv style={button} onClick={prepareCutList}>{tx('service_csv')}</button>
            <button data-project-cutlist-copy style={button} onClick={() => void copyCutList()}>{tx('service_copy')}</button>
            <button data-project-service-labels style={button} onClick={openLabelTab}>{tx('service_labels')}</button>
          </Row>
          <div data-service-summary style={{ fontSize: 12, opacity: 0.85, marginTop: 6 }}>
            {tx('service_summary')}: {cutServiceSummary(cutList)}
          </div>
          <div data-project-cutlayout style={{ marginTop: 10 }}>
            <div style={{ fontWeight: 600, fontSize: 12.5, margin: '8px 0 4px' }}>{tx('cutlayout_title')}</div>
            <Note text={tx('cutlayout_note')} />
            <Row>
              <Field text={tx('cutlayout_sheet_size')}>
                <select data-cutlayout-sheet value={`${layoutOptions.sheetWidth}x${layoutOptions.sheetHeight}`} style={input} onChange={(event) => {
                  const [width, height] = event.currentTarget.value.split('x').map(Number)
                  if (width && height) {
                    setLayoutOptions({ ...layoutOptions, sheetWidth: width, sheetHeight: height })
                    setLayoutSheet(0)
                  }
                }}>
                  {SHEET_SIZES.map((entry) => <option key={entry.id} value={`${entry.width}x${entry.depth}`}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
                </select>
              </Field>
              <Field text={tx('cutlayout_allow_w')}>
                <span data-cutlayout-allow-w>{numberInput(layoutOptions.allowanceWidth, (value) => setLayoutOptions({ ...layoutOptions, allowanceWidth: Math.max(0, value) }), 1)}</span>
              </Field>
              <Field text={tx('cutlayout_allow_h')}>
                <span data-cutlayout-allow-h>{numberInput(layoutOptions.allowanceHeight, (value) => setLayoutOptions({ ...layoutOptions, allowanceHeight: Math.max(0, value) }), 1)}</span>
              </Field>
              <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center' }}>
                <input data-cutlayout-grain type="checkbox" checked={layoutOptions.grain} onChange={(event) => setLayoutOptions({ ...layoutOptions, grain: event.target.checked })} />
                {tx('cutlayout_grain')}
              </label>
              <button data-cutlayout-print style={button} onClick={printLayout}>{tx('cutlayout_print')}</button>
              <button data-cutlayout-html style={button} onClick={exportLayout}>{tx('cutlayout_save')}</button>
            </Row>
            <div data-cutlayout-summary style={{ fontSize: 12, opacity: 0.85, marginTop: 6 }}>
              {tx('cutlayout_summary')}: {layout.sheets.length} · {layout.pieceCount} {tx('cutlayout_pieces')} · {layoutPercent}% {tx('cutlayout_used')} · {tx('cutlayout_offcuts')} {layout.sheets[layoutIndex]?.offcuts.length ?? 0} · {tx('cutlayout_allowance')} +{formatDimension(layoutOptions.allowanceWidth)}/+{formatDimension(layoutOptions.allowanceHeight)} mm
            </div>
            {layout.sheets.length > 0 && (
              <>
                {layout.sheets.length > 1 && (
                  <Row>
                    <Field text={tx('cutlayout_preview')}>
                      <select value={layoutIndex} style={input} onChange={(event) => setLayoutSheet(Number(event.currentTarget.value))}>
                        {layout.sheets.map((entry) => <option key={entry.index} value={entry.index - 1}>{tx('cutlayout_sheet')} {entry.index} — {entry.width} × {entry.height}</option>)}
                      </select>
                    </Field>
                  </Row>
                )}
                <div
                  data-cutlayout-preview
                  style={{ background: PAPER_BG, borderRadius: 8, padding: 8, marginTop: 8, overflow: 'auto' }}
                  dangerouslySetInnerHTML={{ __html: cutSheetSvg(layout.sheets[layoutIndex], layout.options, partName, layoutTexts, materialName) }}
                />
              </>
            )}
            {layout.oversized.length > 0 && (
              <p style={{ fontSize: 12, color: 'var(--danger)', margin: '6px 0 0' }}>
                {tx('cutlayout_oversize')}: {layout.oversized.map((piece) => `${piece.code} ${formatDimension(piece.cutWidth)}×${formatDimension(piece.cutHeight)}`).join(', ')}
              </p>
            )}
            <Note text={tx('cutlayout_print_hint')} />
          </div>
        </div>
      )}
      <div style={card} data-sheet-sim>
        <p style={{ fontSize: 12.5, fontWeight: 600, margin: '0 0 4px' }}>{tx('sheetsim_title')}</p>
        <Note text={tx('sheetsim_note')} />
        <Row>
          <Field text={tx('sheetsim_sheet_size')}>
            <select data-sheet-sim-size value={sheetSimSize} style={input} onChange={(event) => { setSheetSimSize(event.currentTarget.value); setSheetSimPlan(null); setSheetSimPlaying(false) }}>
              {SHEET_SIZES.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
            </select>
          </Field>
          <Field text={tx('sheetsim_gap')}>
            <span data-sheet-sim-gap>{numberInput(sheetSimGap, (value) => { setSheetSimGap(Math.max(0, value)); setSheetSimPlan(null); setSheetSimPlaying(false) }, 1)}</span>
          </Field>
          <button data-sheet-sim-run style={button} onClick={() => { buildSheetSim() }}>{tx('sheetsim_run')}</button>
          {sheetSimPlan && (
            <Field text={tx('sheetsim_pass')}>
              <div data-sheet-sim-pass-group style={{ display: 'flex', gap: 4 }}>
                {(['face', 'edge'] as SheetSimPass[]).map((entry) => (
                  <button
                    key={entry}
                    data-sheet-sim-pass={entry}
                    data-sheet-sim-pass-active={sheetSimPass === entry ? 'true' : 'false'}
                    aria-pressed={sheetSimPass === entry}
                    style={{ ...button, background: sheetSimPass === entry ? 'var(--accent-soft-strong)' : 'transparent' }}
                    onClick={() => {
                      setSheetSimPass(entry)
                      setSheetSimPlaying(false)
                      setSheetSimStep(0)
                      const first = sheetSimPassPlan(sheetSimPlan, entry).steps[0]
                      setSheetSimSheet(first ? first.sheetIndex : 0)
                    }}
                  >{tx(entry === 'face' ? 'sheetsim_pass_face' : 'sheetsim_pass_edge')} · {sheetSimPlan.passes[entry].steps}</button>
                ))}
              </div>
            </Field>
          )}
          {sheetSimPlan && sheetSimPlan.sheets.length > 1 && (
            <Field text={tx('sheetsim_sheet')}>
              <select data-sheet-sim-sheet value={sheetSimSheet} style={input} onChange={(event) => {
                const index = Number(event.currentTarget.value)
                setSheetSimSheet(index)
                const first = (activeSheetPlan ?? sheetSimPlan).steps.find((entry) => entry.sheetIndex === index)
                setSheetSimStep(first ? first.index : 0)
                setSheetSimPlaying(false)
              }}>
                {sheetSimPlan.sheets.map((entry) => <option key={entry.index} value={entry.index}>{tx('sheetsim_sheet')} {entry.index + 1}</option>)}
              </select>
            </Field>
          )}
          {activeSheetPlan && activeSheetPlan.steps.length > 0 && (
            <button data-sheet-sim-play style={button} onClick={() => setSheetSimPlaying(!sheetSimPlaying)}>{sheetSimPlaying ? tx('sheetsim_pause') : tx('sheetsim_play')}</button>
          )}
        </Row>
        {activeSheetPlan && activeSheetPlan.steps.length > 0 && sheetSimPlan ? (
          <>
            <input
              data-sheet-sim-step
              type="range"
              min={0}
              max={Math.max(0, activeSheetPlan.steps.length - 1)}
              value={Math.min(sheetSimStep, Math.max(0, activeSheetPlan.steps.length - 1))}
              onChange={(event) => {
                const index = Number(event.currentTarget.value)
                setSheetSimStep(index)
                const entry = activeSheetPlan.steps[index]
                if (entry) setSheetSimSheet(entry.sheetIndex)
                setSheetSimPlaying(false)
              }}
              style={{ width: '100%', marginTop: 8 }}
            />
            <div data-sheet-sim-summary style={{ fontSize: 12, opacity: 0.85, marginTop: 6 }}>
              {tx('sheetsim_summary')}: {sheetSimPlan.sheets.length} · {sheetSimPlan.steps.length} {tx('sheetsim_steps')} · {sheetSimPlan.minutes} min · {Math.round(sheetSimPlan.nest.utilisation * 100)}% {tx('sheetsim_utilisation')}
            </div>
            <div data-sheet-sim-passes style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>
              {tx('sheetsim_pass')}: {tx('sheetsim_pass_face')} {sheetSimPlan.passes.face.steps} · {sheetSimPlan.passes.face.minutes} min · {tx('sheetsim_pass_edge')} {sheetSimPlan.passes.edge.steps} · {sheetSimPlan.passes.edge.minutes} min
            </div>
            <div
              data-sheet-sim-view
              style={{ background: PAPER_BG, borderRadius: 8, padding: 8, marginTop: 8, overflow: 'auto' }}
              dangerouslySetInnerHTML={{ __html: sheetSimulationSvg(activeSheetPlan, sheetSimSheet, sheetSimStep, tx, sheetSimPass) }}
            />
            {sheetSimPlan.unplaced.length > 0 && (
              <p style={{ fontSize: 12, color: 'var(--danger)', margin: '6px 0 0' }}>
                {tx('sheetsim_unplaced')}: {sheetSimPlan.unplaced.join(', ')}
              </p>
            )}
            <Note text={tx('sheetsim_edge_note')} />
          </>
        ) : <p data-sheet-sim-empty style={{ fontSize: 11.5, margin: '6px 0 0', color: 'var(--text-dim)' }}>{sheetSimPlan ? tx('sheetsim_empty') : tx('sheetsim_hint')}</p>}
      </div>
      <Row>
        <button data-project-create style={button} onClick={createFurniture}>{tx('project_create')}</button>
        <button data-project-split style={button} onClick={splitFurniture}>{tx('project_split')}</button>
        <button data-project-gcode style={button} onClick={generateGcode}>{tx('project_gcode')}</button>
        <button data-project-labels style={button} onClick={openLabelTab}>{tx('project_labels')}</button>
      </Row>
      {project && (
        <div style={{ marginTop: 8 }}>
          <FurnitureInspect
            project={project}
            tx={tx}
            onEditOptions={applyDimensionOptions}
            onEditFeature={applyDimensionFeature}
          />
        </div>
      )}
      <div style={card} data-project-library>
        <p style={{ fontSize: 11.5, margin: '0 0 6px', color: 'var(--text-dim)' }}>{tx('library_note')}</p>
        <Row>
          <input data-library-name value={saveName} placeholder={tx('library_name')} style={{ ...input, width: 200 }} onChange={(event) => setSaveName(event.currentTarget.value)} />
          <button data-project-save style={button} onClick={saveToLibrary}>{tx('library_save')}</button>
          <button data-library-samples style={button} onClick={loadSamples}>{tx('library_samples')}</button>
          {libraryId && <button data-project-save-as style={button} onClick={() => { setLibraryId(''); setSaveName('') }}>{tx('library_new')}</button>}
        </Row>
        {library.length > 0 ? (
          <Table
            head={['', tx('project_col_name'), tx('library_type'), tx('project_col_size'), '']}
            rows={library.map((entry) => [
              // The drawing is built from the entry's own panels, so the row
              // shows the piece itself, not a guess from its name.
              <span
                key={`${entry.id}-preview`}
                data-library-preview={entry.id}
                title={libraryLabel(entry)}
                style={{ display: 'block', lineHeight: 0 }}
                dangerouslySetInnerHTML={{ __html: libraryThumbnail(entry, { width: 84, height: 64 }) }}
              />,
              libraryLabel(entry),
              partName(entry.nameKey),
              `${formatDimension(entry.options.width)} × ${formatDimension(entry.options.height)} × ${formatDimension(entry.options.depth)}`,
              <span key={entry.id}>
                <button data-library-open={entry.id} style={button} onClick={() => openSaved(entry)}>{tx('library_open')}</button>
                <button data-library-delete={entry.id} style={button} onClick={() => deleteSaved(entry)}>{tx('project_remove')}</button>
              </span>,
            ])}
          />
        ) : <p style={{ fontSize: 11.5, margin: 0, color: 'var(--text-dim)' }}>{tx('mfg_library_empty')}</p>}
      </div>
      <p data-project-summary style={{ fontSize: 11.5, color: 'var(--text-dim)', margin: '4px 0 8px' }}>
        {tx('project_summary')
          .replace('{{parts}}', String(current.parts.length))
          .replace('{{area}}', projectArea(current).toFixed(2))
          // A face frame is not a door: it is banded board that frames the run.
          .replace('{{doors}}', String(current.parts.filter((part) => /^(upper)?[Dd]oor(Left|Right)$/.test(part.role)).reduce((sum, part) => sum + part.quantity, 0)))
          .replace('{{drawers}}', String(current.parts.filter((part) => part.role === 'drawerFront').reduce((sum, part) => sum + part.quantity, 0)))}
      </p>
      <div style={card}>
        <Table
          head={[tx('project_col_code'), tx('project_col_name'), tx('project_col_size'), tx('project_col_material'), tx('project_col_qty'), tx('project_col_edge')]}
          rows={current.parts.map((part) => [
            part.code,
            partName(part.nameKey),
            `${formatDimension(part.width)} × ${formatDimension(part.height)} × ${formatDimension(part.thickness)}`,
            materialName(part.material),
            String(part.quantity),
            edgeLabel(part),
          ])}
        />
      </div>
      <div style={card} data-hardware-list>
        <Table
          head={[tx('fitting_picture'), tx('project_hardware_list'), tx('fitting_model'), tx('fitting_size'), tx('project_col_qty')]}
          rows={hardwareRows(hardwareOf(current), false, current)}
        />
      </div>
      <div style={card} data-own-fittings>
        <p style={{ fontSize: 12.5, fontWeight: 600, margin: '0 0 4px' }}>
          {tx('fitting_catalog')} · {ownModels.length}
        </p>
        <Note text={tx('fitting_catalog_note')} />
        <Row>
          <Field text={tx('fitting_brand')}>
            <input data-own-brand value={ownBrand} style={{ ...input, width: 140 }} onChange={(event) => setOwnBrand(event.currentTarget.value)} />
          </Field>
          <Field text={tx('fitting_model')}>
            <input data-own-model value={ownModel} style={{ ...input, width: 180 }} onChange={(event) => setOwnModel(event.currentTarget.value)} />
          </Field>
          <Field text={tx('fitting_type')}>
            <select data-own-type value={ownKind} style={input} onChange={(event) => setOwnKind(event.currentTarget.value as FittingKind)}>
              {FITTING_KINDS.map((kind) => <option key={kind} value={kind}>{fittingKindName(kind, i18n.language)}</option>)}
            </select>
          </Field>
          <Field text={tx('fitting_size')}>
            <input data-own-size value={ownSize} placeholder="Ø35 × 12" style={{ ...input, width: 150 }} onChange={(event) => setOwnSize(event.currentTarget.value)} />
          </Field>
          <Field text={tx('fitting_image')}>
            <input
              data-own-image
              type="file"
              accept="image/*"
              style={{ ...input, width: 190 }}
              onChange={(event) => void pickOwnImage(event.currentTarget.files?.[0] ?? null)}
            />
          </Field>
          <button data-own-add style={button} disabled={ownBusy} onClick={addOwnModel}>{tx('fitting_add')}</button>
          {ownImage && <img src={ownImage} alt="" style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 5, border: '1px solid var(--border)' }} />}
        </Row>
        {ownModels.length > 0 ? (
          <Table
            head={[tx('fitting_image'), tx('fitting_brand'), tx('fitting_model'), tx('fitting_type'), tx('fitting_size'), tx('project_col_qty'), '']}
            rows={ownModels.map((entry) => {
              const quantity = attachedQuantity(current.options.customFittings, entry.id)
              return [
                entry.image
                  ? <img key={`${entry.id}-image`} data-own-preview={entry.id} src={entry.image} alt="" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 4 }} />
                  : '—',
                entry.brand,
                entry.model,
                fittingKindName(entry.kind, i18n.language),
                entry.size || '—',
                String(quantity),
                <span key={entry.id}>
                  <button data-own-attach={entry.id} style={button} onClick={() => attachOwnModel(entry)}>{tx('fitting_attach')}</button>
                  {quantity > 0 && <button data-own-detach={entry.id} style={button} onClick={() => detachOwnModel(entry.id)}>×</button>}
                  <button data-own-delete={entry.id} style={button} onClick={() => setOwnModels(removeFittingModel(entry.id))}>{tx('project_remove')}</button>
                </span>,
              ]
            })}
          />
        ) : <p style={{ fontSize: 11.5, margin: 0, color: 'var(--text-dim)' }}>{tx('fitting_empty')}</p>}
        {(current.options.customFittings?.length ?? 0) > 0 && (
          <p data-own-attached style={{ fontSize: 11.5, margin: '6px 0 0', color: 'var(--text-dim)' }}>
            {tx('fitting_attached')}: {(current.options.customFittings ?? []).map((line) => `${line.brand} ${line.model} ×${line.quantity}`).join(' · ')}
          </p>
        )}
      </div>
      {project && edited && (
        <div
          style={card}
          data-part-editor
          data-part-selected={edited.code}
          data-part-role={edited.role}
          data-part-assembly={edited.assembly.position.join(',')}
          data-part-size={edited.assembly.size.join(',')}
          data-feature-list={JSON.stringify(edited.features.map((feature) => ({
            kind: feature.kind, x: feature.x, y: feature.y,
            diameter: feature.diameter ?? null,
            length: feature.length ?? null, width: feature.width ?? null, depth: feature.depth ?? null, angle: feature.angle ?? 0,
            shape: feature.shape ?? null, radius: feature.radius ?? null,
          })))}
        >
          <p style={{ fontSize: 11.5, margin: '0 0 6px', color: 'var(--text-dim)' }}>{tx('project_edit_note')}</p>
          <Row>
            <Field text={tx('project_edit_part')}>
              <select data-part-select value={edited.code} style={input} onChange={(event) => setEditCode(event.currentTarget.value)}>
                {current.parts.map((part) => <option key={part.code} value={part.code} data-part-role={part.role}>{part.code} — {partName(part.nameKey)}</option>)}
              </select>
            </Field>
            {hasFronts && (
              <>
                <Field text={tx('project_part_add')}>
                  <select data-part-new-role value={newPartRole} style={input} onChange={(event) => setNewPartRole(event.currentTarget.value as 'shelf' | 'divider')}>
                    <option value="shelf">{tx('project_part_shelf')}</option>
                    <option value="divider">{tx('project_part_divider')}</option>
                  </select>
                </Field>
                <Field text={tx('project_part_position')}>
                  <input
                    data-part-new-position
                    type="number"
                    value={newPartPosition}
                    placeholder={tx('project_part_position_auto')}
                    title={tx('project_part_position_hint')}
                    style={{ ...input, width: 110 }}
                    onChange={(event) => setNewPartPosition(event.currentTarget.value)}
                  />
                </Field>
                {newPartRole === 'shelf' && (
                  <Field text={tx('project_part_shelf_count')}>
                    <select data-part-shelf-count value={String(newShelfCount)} style={input} onChange={(event) => setNewShelfCount(Number(event.currentTarget.value))}>
                      {[1, 2, 3, 4, 5, 6].map((value) => <option key={value} value={String(value)}>{value}</option>)}
                    </select>
                  </Field>
                )}
                <button data-part-add-part style={button} onClick={addProjectPart}>{tx('project_part_add')}</button>
                <button data-part-remove-part style={button} disabled={current.parts.length <= 1} onClick={removeProjectPart}>{tx('project_part_remove')}</button>
              </>
            )}
            <Field text={tx('project_col_material')}>
              <select data-part-material value={edited.material} style={input} onChange={(event) => updatePart(edited.code, (part) => ({ ...part, material: event.currentTarget.value }))}>
                {FURNITURE_MATERIALS.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
              </select>
            </Field>
            {(['front', 'back', 'left', 'right'] as PartEdge[]).map((edge) => (
              <Field key={edge} text={`${tx(`label_${edge}`)} · ${tx('label_edge_thickness')}`}>
                <select data-part-edge={edge} value={edited.edgeBanding[edge] ?? 0} style={input} onChange={(event) => setEdge(edge, Number(event.currentTarget.value))}>
                  <option value={0}>0 mm</option>
                  {EDGE_THICKNESSES.map((value) => <option key={value} value={value}>{value} mm</option>)}
                </select>
              </Field>
            ))}
            <button data-part-rebuild style={button} onClick={rebuildAssembled}>{tx('project_edit_rebuild')}</button>
          </Row>
          <p data-part-position-hint style={{ fontSize: 11, margin: '0 0 8px', color: 'var(--text-dim)' }}>
            {tx('project_part_position_hint')}
          </p>
          <Row>
            <Field text={tx('project_hinge_cup')}>
              <div data-hinge-cup>{numberInput(hingeFeature?.diameter ?? options.hingeCupDiameter, (value) => setHinge({ diameter: value }), 1)}</div>
            </Field>
            <Field text={tx('project_hinge_depth')}>
              <div data-hinge-depth>{numberInput(hingeFeature?.depth ?? options.hingeCupDepth, (value) => setHinge({ depth: value }), 0.5)}</div>
            </Field>
            <Field text={tx('project_edit_feature')}>
              <select data-feature-kind value={newFeatureKind} style={input} onChange={(event) => setNewFeatureKind(event.currentTarget.value as FurnitureKind)}>
                {FEATURE_CATALOG.map((entry) => <option key={entry.kind} value={entry.kind}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
              </select>
            </Field>
            <button data-part-add style={button} onClick={addFeature}>{tx('project_edit_add')}</button>
            <button
              data-part-remove-kind
              style={button}
              disabled={!edited.features.some((feature) => feature.kind === newFeatureKind)}
              onClick={removeFeatureKind}
            >{tx('project_remove_kind')}</button>
          </Row>
          <Row>
            <Field text={tx('project_part_quick')}>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {STANDARD_FEATURES.map((entry) => (
                  <button key={entry.kind} data-part-quick-add={entry.kind} style={button} onClick={() => addStandardFeature(entry.kind)}>
                    {tx(entry.labelKey)}
                  </button>
                ))}
              </div>
            </Field>
          </Row>
          <Table
            head={[tx('project_edit_feature'), 'X', 'Y', tx('project_col_qty'), 'Ø', tx('project_depth'), tx('adv_surf_length'), tx('man_width'), tx('man_mate_angle'), '']}
            rows={edited.features.map((feature) => [
              tx(featureSpec(feature.kind).labelKey.replace('ui.', '')),
              numberInput(feature.x, (value) => setFeature(feature.id, { x: value }), 1),
              numberInput(feature.y, (value) => setFeature(feature.id, { y: value }), 1),
              numberInput(feature.count ?? 1, (value) => setFeature(feature.id, { count: Math.max(1, Math.round(value)) }), 1),
              numberInput(feature.diameter ?? featureSpec(feature.kind).diameter, (value) => setFeature(feature.id, { diameter: value }), 0.5),
              numberInput(feature.depth ?? featureSpec(feature.kind).depth, (value) => setFeature(feature.id, { depth: value }), 0.5),
              numberInput(feature.length ?? 0, (value) => setFeature(feature.id, { length: value > 0 ? value : undefined }), 5),
              numberInput(feature.width ?? 0, (value) => setFeature(feature.id, { width: value > 0 ? value : undefined }), 1),
              numberInput(feature.angle ?? 0, (value) => setFeature(feature.id, { angle: value }), 5),
              <button
                key={feature.id}
                style={button}
                data-part-remove-feature={feature.id}
                data-part-feature-kind={feature.kind}
                title={`${tx('project_remove')}: ${tx(featureSpec(feature.kind).labelKey.replace('ui.', ''))}`}
                onClick={() => removeFeature(feature.id)}
              >{tx('project_remove')}</button>,
            ])}
          />
          <div data-hardware-library style={{ marginTop: 8 }}>
            <p style={{ fontSize: 11.5, margin: '0 0 6px', color: 'var(--text-dim)' }}>{tx('hw_lib_note')}</p>
            <Row>
              <input data-fitting-name value={fittingName} placeholder={tx('hw_lib_name')} style={{ ...input, width: 160 }} onChange={(event) => setFittingName(event.currentTarget.value)} />
              <select data-fitting-kind value={fittingKind} style={input} onChange={(event) => {
                const next = event.currentTarget.value as FurnitureKind
                setFittingKind(next)
                setFittingDiameter(featureSpec(next).diameter)
                setFittingDepth(featureSpec(next).depth)
              }}>
                {FEATURE_CATALOG.map((entry) => <option key={entry.kind} value={entry.kind}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
              </select>
              <input data-fitting-diameter type="number" value={fittingDiameter} style={{ ...input, width: 70 }} onChange={(event) => setFittingDiameter(Number(event.currentTarget.value))} />
              <input data-fitting-depth type="number" value={fittingDepth} style={{ ...input, width: 70 }} onChange={(event) => setFittingDepth(Number(event.currentTarget.value))} />
              <button data-fitting-save style={button} onClick={saveCustomFitting}>{tx('hw_lib_save')}</button>
            </Row>
            {fittings.length > 0 ? (
              <Table
                head={[tx('hw_lib_name'), tx('project_edit_feature'), 'Ø', tx('project_depth'), '']}
                rows={fittings.map((fitting) => [
                  fitting.name,
                  tx(featureSpec(fitting.kind).labelKey.replace('ui.', '')),
                  String(fitting.diameter),
                  String(fitting.depth),
                  <span key={fitting.id}>
                    <button data-fitting-add={fitting.id} style={button} onClick={() => addCustomFitting(fitting)}>{tx('hw_lib_add')}</button>
                    <button data-fitting-delete={fitting.id} style={button} onClick={() => setFittings(removeFitting(fitting.id))}>{tx('project_remove')}</button>
                  </span>,
                ])}
              />
            ) : <p style={{ fontSize: 11.5, margin: 0, color: 'var(--text-dim)' }}>{tx('hw_lib_empty')}</p>}
          </div>
        </div>
      )}
      {!project && <Note text={tx('project_edit_note')} />}
      {lastRun && (
        <p style={{ fontSize: 11.5, margin: '6px 0 0', color: 'var(--text-dim)' }}>
          {projectProgramsSummary(lastRun.programs, { programs: tx('furn_programs'), setups: tx('furn_setups'), toolChanges: tx('furn_changes') })} · {lastRun.minutes} min
        </p>
      )}
      <Note text={tx('project_gcode_note')} />
    </div>
  )
}

function LabelsTab({ tx, exportFile, onToast, project, setProject, labelOptions, setLabelOptions }: TabProps) {
  const [selectedCode, setSelectedCode] = useState('')
  const [preview, setPreview] = useState('')
  const [busy, setBusy] = useState(false)

  const selected = project?.parts.find((part) => part.code === selectedCode) ?? project?.parts[0]
  const projectName = project ? tx(project.nameKey.replace('ui.', '')) : ''
  const nameOf = (key: string) => tx(key.replace('ui.', ''))
  const materialName = (id: string) => {
    const entry = SHEET_MATERIALS.find((material) => material.id === id)
    return entry ? tx(entry.labelKey.replace('ui.', '')) : id
  }
  const labelOptionsWithMaterial = { ...labelOptions, materialName }
  const texts = (): LabelTexts => ({
    projectTitle: projectName,
    part: tx('label_part'), size: tx('label_size'), material: tx('label_material'),
    edgeBanding: tx('label_edges'), holes: tx('label_holes'), milling: tx('label_milling'),
    qrHint: tx('label_qr_hint'), quantity: tx('label_quantity'), abs: tx('label_abs'),
    edges: { front: tx('label_front'), back: tx('label_back'), left: tx('label_left'), right: tx('label_right') },
  })

  useEffect(() => {
    if (project && !project.parts.some((part) => part.code === selectedCode)) setSelectedCode(project.parts[0]?.code ?? '')
  }, [project, selectedCode])

  useEffect(() => {
    if (!selected) { setPreview(''); return }
    let alive = true
    void labelPreviewHtml(selected, nameOf(selected.nameKey), texts(), labelOptionsWithMaterial).then((html) => {
      if (alive) setPreview(html)
    })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.code, project, labelOptions, tx])

  if (!project) return <Note text={tx('label_need')} />

  const updateEdge = (edge: PartEdge, value: number) => {
    const next = {
      ...project,
      parts: project.parts.map((part) => part.code === selected?.code
        ? { ...part, edgeBanding: { ...part.edgeBanding, ...(value > 0 ? { [edge]: value } : { [edge]: undefined }) } }
        : part),
    }
    setProject(next)
  }

  const applyToAll = () => {
    if (!selected) return
    const edges = selected.edgeBanding
    setProject({ ...project, parts: project.parts.map((part) => ({ ...part, edgeBanding: { ...edges } })) })
  }

  const printLabel = async () => {
    if (!selected) return
    setBusy(true)
    try {
      printDocument(await labelPrintHtml(selected, nameOf(selected.nameKey), texts(), labelOptionsWithMaterial))
    } finally {
      setBusy(false)
    }
  }

  const printSheet = async () => {
    setBusy(true)
    try {
      const names = Object.fromEntries(project.parts.map((part) => [part.code, nameOf(part.nameKey)]))
      printDocument(await labelSheetHtml(project, names, texts(), labelOptionsWithMaterial))
    } finally {
      setBusy(false)
    }
  }

  const exportLabels = async () => {
    if (!project) return
    setBusy(true)
    try {
      const names = Object.fromEntries(project.parts.map((part) => [part.code, nameOf(part.nameKey)]))
      const html = await labelSheetHtml(project, names, texts(), labelOptionsWithMaterial)
      exportFile({ data: html, encoding: 'utf8', suggestedName: 'part-labels.html', title: tx('label_export') }, 'file', { name: 'part-labels.html' })
      onToast(tx('label_exported'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <Note text={tx('label_note')} />
      <Row>
        <Field text={tx('label_select_part')}>
          <select value={selected?.code ?? ''} style={input} onChange={(event) => setSelectedCode(event.currentTarget.value)}>
            {project.parts.map((part) => <option key={part.code} value={part.code}>{part.code} — {nameOf(part.nameKey)}</option>)}
          </select>
        </Field>
        <Field text={tx('label_width')}>
          <span data-label-width>{numberInput(labelOptions.width, (value) => {
            if (Number.isFinite(value) && value >= 20) setLabelOptions({ ...labelOptions, width: value })
          }, 1)}</span>
        </Field>
        <Field text={tx('label_height')}>
          <span data-label-height>{numberInput(labelOptions.height, (value) => {
            if (Number.isFinite(value) && value >= 15) setLabelOptions({ ...labelOptions, height: value })
          }, 1)}</span>
        </Field>
        <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={labelOptions.showEdges} onChange={(event) => setLabelOptions({ ...labelOptions, showEdges: event.target.checked })} />
          {tx('label_edges')}
        </label>
        <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={labelOptions.showQr} onChange={(event) => setLabelOptions({ ...labelOptions, showQr: event.target.checked })} />
          QR
        </label>
        <button style={button} onClick={applyToAll}>{tx('label_all')}</button>
        <button data-label-print style={button} onClick={() => void printLabel()} disabled={busy}>{tx('label_print')}</button>
        <button data-label-print-sheet style={button} onClick={() => void printSheet()} disabled={busy}>{tx('label_print_sheet')}</button>
        <button data-label-export style={button} onClick={() => void exportLabels()} disabled={busy}>{tx('label_export')}</button>
      </Row>
      {selected && (
        <>
          <Row>
            {(['front', 'back', 'left', 'right'] as PartEdge[]).map((edge) => (
              <Field key={edge} text={`${tx(`label_${edge}`)} · ${tx('label_edge_thickness')}`}>
                <select value={selected.edgeBanding[edge] ?? 0} style={input} onChange={(event) => updateEdge(edge, Number(event.currentTarget.value))}>
                  <option value={0}>0 mm</option>
                  {EDGE_THICKNESSES.map((value) => <option key={value} value={value}>{value} mm</option>)}
                </select>
              </Field>
            ))}
          </Row>
          <div style={card}>
            <Table
              head={[tx('label_part'), tx('label_size'), tx('label_material'), tx('label_holes'), tx('label_milling')]}
              rows={[[
                `${selected.code} — ${nameOf(selected.nameKey)}`,
                `${formatDimension(selected.width)} × ${formatDimension(selected.height)} × ${formatDimension(selected.thickness)} mm`,
                materialName(selected.material),
                String(partMachining(selected).holes),
                String(partMachining(selected).milling),
              ]]}
            />
          </div>
          <div
            data-label-preview
            style={{ background: PAPER_BG, borderRadius: 8, padding: 14, marginTop: 10, overflow: 'auto' }}
            dangerouslySetInnerHTML={{ __html: preview }}
          />
          <p style={{ fontSize: 11.5, color: 'var(--text-dim)', margin: '6px 0 0' }}>
            {tx('label_qr_note')} {tx('label_edge_options')}
          </p>
          <Note text={tx('label_print_hint')} />
        </>
      )}
    </div>
  )
}

function LaserTab({ meshes, tx, exportFile, onToast, materialId, setMaterialId, setLaserPlan, simulationCheckedFor, openSimulation, furnitureJob, light }: TabProps) {
  const simulationChecked = simulationCheckedFor === 'laser'
  const material = sheetMaterialById(materialId)
  const [thickness, setThickness] = useState(material.thicknesses[Math.min(3, material.thicknesses.length - 1)])
  const [mode, setMode] = useState<LaserMode>('cut')
  const preset = laserPresetFor(materialId, thickness, mode === 'engrave' ? 'engrave' : 'cut')
  const [power, setPower] = useState(preset.powerPct)
  const [speed, setSpeed] = useState(preset.speed)
  const [passes, setPasses] = useState(preset.passes)
  const [focus, setFocus] = useState(preset.focus)
  const [kerf, setKerf] = useState(material.kerf)
  const [tabs, setTabs] = useState(0)
  const [tabWidth, setTabWidth] = useState(3)
  const [leadIn, setLeadIn] = useState(2)
  const [hatchSpacing, setHatchSpacing] = useState(0.9)
  const [powerScale, setPowerScale] = useState<255 | 1000>(1000)
  const [post, setPost] = useState<LaserPost>('grbl')
  const [sizeId, setSizeId] = useState(SHEET_SIZES[0].id)
  const [customSize, setCustomSize] = useState({ width: 1000, depth: 2000 })
  const sheet = useMemo(
    () => sizeId === 'custom'
      ? customSheet(customSize.width, customSize.depth, materialId, thickness)
      : sheetStock(SHEET_SIZES.find((entry) => entry.id === sizeId) ?? SHEET_SIZES[0], materialId, thickness),
    [sizeId, customSize, materialId, thickness],
  )
  const [gcodeText, setGcodeText] = useState('')
  const [gcodeError, setGcodeError] = useState('')
  const [gcodeInfo, setGcodeInfo] = useState<{ lines: number; motions: number; minutes: number } | null>(null)
  const [job, setJob] = useState<ReturnType<typeof planLaser> | null>(null)
  // Rebuild the preview from the job when the theme switches to day mode.
  const preview = useMemo(() => (job ? laserPreviewSvg(job, light) : ''), [job, light])
  // A picture is engraved or marked as a raster: the file is decoded in the
  // renderer, reduced to a grayscale buffer, and every scan line becomes a row
  // of burns whose power follows the darkness of the pixels.
  const [picture, setPicture] = useState<{ name: string; url: string; width: number; height: number; gray: Uint8Array } | null>(null)
  const [pictureWidth, setPictureWidth] = useState(80)
  const [pictureSpacing, setPictureSpacing] = useState(0.3)
  const [pictureThreshold, setPictureThreshold] = useState(128)
  const [pictureInvert, setPictureInvert] = useState(false)
  const [pictureMode, setPictureMode] = useState<LaserImageMode>('engrave')
  const [picturePower, setPicturePower] = useState(30)
  const [pictureSpeed, setPictureSpeed] = useState(1200)
  const [pictureX, setPictureX] = useState(10)
  const [pictureY, setPictureY] = useState(10)
  const [pictureRuns, setPictureRuns] = useState(0)
  const [pictureError, setPictureError] = useState('')
  const [pictureOpen, setPictureOpen] = useState(true)

  // The material is shared with the nesting tab, so a change there must keep
  // the laser thickness valid and refresh the preset instead of leaving a
  // thickness the new material does not have.
  useEffect(() => {
    const nextThickness = material.thicknesses.includes(thickness)
      ? thickness
      : material.thicknesses[Math.min(3, material.thicknesses.length - 1)] ?? material.thicknesses[0]
    if (nextThickness !== thickness) setThickness(nextThickness)
    setKerf(material.kerf)
    const nextPreset = laserPresetFor(materialId, nextThickness, mode === 'engrave' ? 'engrave' : 'cut')
    setPower(nextPreset.powerPct)
    setSpeed(nextPreset.speed)
    setPasses(nextPreset.passes)
    setFocus(nextPreset.focus)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [materialId])

  const parts = useMemo(() => meshes.map((mesh) => {
    const { width, depth } = footprint(mmGeometry(mesh.geometry, unitOf(mesh)))
    return { id: mesh.id, name: mesh.name, width: Math.ceil(width), depth: Math.ceil(depth), quantity: 1, grain: false }
  }), [meshes])

  const loadPicture = (file: File) => {
    setPictureError('')
    const reader = new FileReader()
    reader.onload = () => {
      const url = String(reader.result ?? '')
      const image = new window.Image()
      image.onload = () => {
        try {
          const naturalWidth = image.naturalWidth || image.width || 512
          const naturalHeight = image.naturalHeight || image.height || 512
          // Keep the buffer small enough to plan in a frame; the sheet size is
          // set in millimetres, so the preview stays sharp.
          const scale = Math.min(1, 320 / Math.max(naturalWidth, naturalHeight))
          const width = Math.max(1, Math.round(naturalWidth * scale))
          const height = Math.max(1, Math.round(naturalHeight * scale))
          const canvas = document.createElement('canvas')
          canvas.width = width
          canvas.height = height
          const context = canvas.getContext('2d', { willReadFrequently: true })
          if (!context) throw new Error('canvas')
          // Transparent PNG and SVG artwork sits on white paper, not on black.
          context.fillStyle = '#ffffff'
          context.fillRect(0, 0, width, height)
          context.drawImage(image, 0, 0, width, height)
          const pixels = context.getImageData(0, 0, width, height)
          setPicture({ name: file.name, url, width, height, gray: grayscaleFromRgba(pixels.data, width, height) })
          setPictureOpen(true)
          setJob(null)
          setLaserPlan(null)
          setPictureRuns(0)
          onToast(tx('laser_image_added'))
        } catch {
          setPictureError(tx('laser_image_error'))
        }
      }
      image.onerror = () => setPictureError(tx('laser_image_error'))
      image.src = url
    }
    reader.onerror = () => setPictureError(tx('laser_image_error'))
    reader.readAsDataURL(file)
  }

  const clearPicture = () => {
    setPicture(null)
    setPictureError('')
    setPictureRuns(0)
    setJob(null)
    setLaserPlan(null)
  }

  /** Add an existing laser program to the job, or replace the planned one. */
  const addGcode = (replace: boolean) => {
    const parsed = parseLaserGcode(gcodeText, { material: materialId, thickness, post, powerScale, kerf })
    if (!parsed) {
      setGcodeError(tx('laser_gcode_empty'))
      return
    }
    const next = replace || !job ? parsed.job : addLaserOps(job, parsed.job.ops)
    setJob(next)
    setLaserPlan(next)
    setGcodeInfo({ lines: parsed.lines, motions: parsed.motions, minutes: parsed.job.stats.minutes })
    setGcodeError('')
    onToast(tx('laser_gcode_added'))
  }

  const run = () => {
    const layout = nestPro(parts, {
      ...defaultNestConfig(sheet),
      kerf, gap: 8, respectGrain: false,
    })
    const furniturePart = {
      width: furnitureJob.width, height: furnitureJob.height,
      thickness: furnitureJob.thickness, material: furnitureJob.material,
    }
    const shapes = layout.placements.map((placement) => ({
      outer: [
        [placement.x, placement.y],
        [placement.x + placement.width, placement.y],
        [placement.x + placement.width, placement.y + placement.depth],
        [placement.x, placement.y + placement.depth],
      ] as Array<[number, number]>,
      holes: matchesFurniturePart(placement, furniturePart)
        ? furnitureLaserHoles(furnitureJob.features, furniturePart, placement)
        : [] as Array<Array<[number, number]>>,
    }))
    const planned = planLaser(shapes, {
      material: materialId, thickness, mode, powerPct: power, speed, passes, focus,
      kerf, tabs, tabWidth, leadIn, hatchSpacing, powerScale, post,
    })
    const pictureResult = picture
      ? imageToLaserOps(picture.gray, picture.width, picture.height, {
        widthMm: Math.max(5, pictureWidth),
        heightMm: Math.max(5, pictureWidth) * picture.height / picture.width,
        lineSpacing: Math.max(0.05, pictureSpacing),
        threshold: pictureThreshold,
        invert: pictureInvert,
        mode: pictureMode,
        powerPct: picturePower,
        speed: pictureSpeed,
        passes: pictureMode === 'mark' ? 1 : Math.max(1, passes),
        originX: pictureX,
        originY: pictureY,
        maxRows: 1200,
        maxRuns: 12000,
      })
      : null
    const combined = pictureResult?.ops.length ? addLaserOps(planned, pictureResult.ops) : planned
    setJob(combined)
    setLaserPlan(combined)
    setPictureRuns(pictureResult?.runs ?? 0)
    if (!shapes.length && !pictureResult?.ops.length) onToast(tx('man_need_body'))
    else if (pictureResult?.ops.length) onToast(`${tx('laser_image_planned')}: ${pictureResult.runs}`)
  }

  return (
    <div>
      <Note text={tx('laser_note')} />
      <Row>
        <Field text={tx('man_material')}>
          <select value={materialId} style={input} onChange={(event) => { setMaterialId(event.target.value); setKerf(sheetMaterialById(event.target.value).kerf) }}>
            {SHEET_MATERIALS.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
          </select>
        </Field>
        <Field text={tx('man_thickness')}>
          <select value={thickness} style={input} onChange={(event) => setThickness(Number(event.target.value))}>
            {material.thicknesses.map((value) => <option key={value} value={value}>{value} mm</option>)}
          </select>
        </Field>
        <Field text={tx('laser_mode')}>
          <select value={mode} style={input} onChange={(event) => setMode(event.target.value as LaserMode)}>
            {(['cut', 'engrave', 'mark'] as LaserMode[]).map((entry) => <option key={entry} value={entry}>{tx(`laser_mode_${entry}`)}</option>)}
          </select>
        </Field>
        <Field text={tx('laser_post')}>
          <select value={post} style={input} onChange={(event) => setPost(event.target.value as LaserPost)}>
            {LASER_POSTS.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
          </select>
        </Field>
        <Field text={tx('laser_power_scale')}>
          <select value={powerScale} style={input} onChange={(event) => setPowerScale(Number(event.target.value) as 255 | 1000)}>
            <option value={255}>S0–255</option><option value={1000}>S0–1000</option>
          </select>
        </Field>
      </Row>
      <Row>
        <Field text={tx('nest_sheet_size')}>
          <select value={sizeId} style={input} onChange={(event) => setSizeId(event.target.value)}>
            {SHEET_SIZES.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
            <option value="custom">{tx('nest_custom')}</option>
          </select>
        </Field>
        {sizeId === 'custom' ? (
          <>
            <Field text={tx('man_sheet_width')}>{numberInput(customSize.width, (value) => setCustomSize({ ...customSize, width: value }), 10)}</Field>
            <Field text={tx('man_sheet_depth')}>{numberInput(customSize.depth, (value) => setCustomSize({ ...customSize, depth: value }), 10)}</Field>
          </>
        ) : (
          <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>{sheet.width} × {sheet.depth} mm</span>
        )}
      </Row>
      <Row>
        <Field text={tx('laser_power')}>{numberInput(power, setPower, 1)}</Field>
        <Field text={tx('laser_speed')}>{numberInput(speed, setSpeed, 10)}</Field>
        <Field text={tx('laser_passes')}>{numberInput(passes, setPasses, 1)}</Field>
        <Field text={tx('laser_focus')}>{numberInput(focus, setFocus, 0.1)}</Field>
        <Field text={tx('man_kerf')}>{numberInput(kerf, setKerf, 0.01)}</Field>
        <Field text={tx('laser_tabs')}>{numberInput(tabs, setTabs, 1)}</Field>
        <Field text={tx('laser_tab_width')}>{numberInput(tabWidth, setTabWidth, 0.5)}</Field>
        <Field text={tx('laser_lead_in')}>{numberInput(leadIn, setLeadIn, 0.5)}</Field>
        <Field text={tx('laser_hatch')}>{numberInput(hatchSpacing, setHatchSpacing, 0.1)}</Field>
      </Row>
      <Row>
        <button style={button} onClick={() => {
          const next = laserPresetFor(materialId, thickness, mode === 'engrave' ? 'engrave' : 'cut')
          setPower(next.powerPct); setSpeed(next.speed); setPasses(next.passes); setFocus(next.focus)
        }}>{tx('laser_load_preset')}</button>
        <button data-laser-plan style={button} onClick={run}>{tx('laser_plan')}</button>
        <button style={button} onClick={() => openSimulation('laser')}>{tx('laser_simulate')}</button>
        {job && (
          <button style={button} data-sim-gate={simulationChecked ? 'open' : 'blocked'} onClick={() => {
            if (!simulationChecked) {
              onToast(tx('sim_required'))
              openSimulation('laser')
              return
            }
            const gcode = laserGcode(job, meshes[0]?.name ?? 'laser', post)
            exportFile({ data: gcode.text, encoding: 'utf8', suggestedName: 'laser.nc', title: tx('man_gcode') }, 'file', { name: 'laser.nc' })
            onToast(tx('man_done'))
          }}>{tx('man_export_gcode')}{simulationChecked ? '' : ' 🔒'}</button>
        )}
      </Row>
      <details
        data-laser-gcode-section
        open
        style={{ ...card, padding: '8px 10px' }}
      >
        <summary style={{ cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>{tx('laser_gcode')}</summary>
        <p style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-dim)', margin: '6px 0 8px' }}>{tx('laser_gcode_note')}</p>
        <Row>
          <Field text={tx('laser_gcode_file')}>
            <input
              data-laser-gcode-file
              type="file"
              accept=".nc,.gcode,.tap,.ngc,.txt"
              style={{ fontSize: 11 }}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                if (file) {
                  void file.text().then((value) => {
                    setGcodeText(value)
                    setGcodeInfo(null)
                    setGcodeError('')
                  })
                }
                event.currentTarget.value = ''
              }}
            />
          </Field>
          <button data-laser-gcode-add style={button} onClick={() => addGcode(false)}>{tx('laser_gcode_parse')}</button>
          <button data-laser-gcode-replace style={button} onClick={() => addGcode(true)}>{tx('laser_gcode_replace')}</button>
        </Row>
        <textarea
          data-laser-gcode
          value={gcodeText}
          onChange={(event) => { setGcodeText(event.currentTarget.value); setGcodeError('') }}
          rows={7}
          spellCheck={false}
          placeholder={'G21\nG90\nM4 S1000\nG0 X0 Y0\nG1 X10 Y0 F800'}
          style={{ ...input, width: '100%', boxSizing: 'border-box', fontFamily: 'Consolas, monospace', fontSize: 11.5, resize: 'vertical' }}
        />
        <p style={{ fontSize: 11.5, color: 'var(--text-dim)', margin: '6px 0 0' }}>
          {tx('laser_gcode_hint')}
          {gcodeInfo ? ` · ${tx('laser_gcode_stats').replace('{{lines}}', String(gcodeInfo.lines)).replace('{{motions}}', String(gcodeInfo.motions)).replace('{{minutes}}', String(gcodeInfo.minutes))}` : ''}
        </p>
        {gcodeError && <p style={{ fontSize: 12, color: 'var(--danger)', margin: '4px 0 0' }}>{gcodeError}</p>}
      </details>
      <details
        data-laser-image-section
        style={{ ...card, padding: '8px 10px' }}
        open={pictureOpen}
        onToggle={(event) => setPictureOpen(event.currentTarget.open)}
      >
        <summary style={{ cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>{tx('laser_image')}</summary>
        <p style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-dim)', margin: '6px 0 8px' }}>{tx('laser_image_note')}</p>
        <Row>
          <Field text={tx('laser_image_file')}>
            <input
              data-laser-image
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg"
              style={{ fontSize: 11 }}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                if (file) loadPicture(file)
                event.currentTarget.value = ''
              }}
            />
          </Field>
          {picture && (
            <>
              <span data-laser-image-info style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
                {picture.name} · {picture.width} × {picture.height} px
                {pictureRuns ? ` · ${pictureRuns} ${tx('laser_image_runs')}` : ''}
              </span>
              <button data-laser-image-remove style={button} onClick={clearPicture}>{tx('laser_image_remove')}</button>
            </>
          )}
        </Row>
        {pictureError && <p style={{ fontSize: 12, color: 'var(--danger)', margin: '0 0 8px' }}>{pictureError}</p>}
        {picture && (
          <>
            <Row>
              <Field text={tx('laser_image_width')}>{numberInput(pictureWidth, setPictureWidth, 5)}</Field>
              <Field text={tx('laser_image_height')}>
                <span style={{ fontSize: 12 }}>{formatDimension(Math.max(5, pictureWidth) * picture.height / picture.width)} mm</span>
              </Field>
              <Field text={tx('laser_image_spacing')}>{numberInput(pictureSpacing, setPictureSpacing, 0.05)}</Field>
              <Field text={tx('laser_image_threshold')}>{numberInput(pictureThreshold, setPictureThreshold, 5)}</Field>
              <Field text={tx('laser_image_mode')}>
                <select value={pictureMode} style={input} onChange={(event) => setPictureMode(event.currentTarget.value as LaserImageMode)}>
                  <option value="engrave">{tx('laser_mode_engrave')}</option>
                  <option value="mark">{tx('laser_mode_mark')}</option>
                </select>
              </Field>
            </Row>
            <Row>
              <Field text={tx('laser_image_power')}>{numberInput(picturePower, setPicturePower, 1)}</Field>
              <Field text={tx('laser_image_speed')}>{numberInput(pictureSpeed, setPictureSpeed, 50)}</Field>
              <Field text={tx('laser_image_x')}>{numberInput(pictureX, setPictureX, 1)}</Field>
              <Field text={tx('laser_image_y')}>{numberInput(pictureY, setPictureY, 1)}</Field>
              <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center', flexBasis: '100%' }}>
                <input data-laser-image-invert type="checkbox" checked={pictureInvert} onChange={(event) => setPictureInvert(event.currentTarget.checked)} />
                {tx('laser_image_invert')}
              </label>
            </Row>
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <img
                src={picture.url}
                alt={picture.name}
                style={{ maxWidth: 220, maxHeight: 140, borderRadius: 6, border: '1px solid var(--border)', background: '#ffffff' }}
              />
              <span style={{ fontSize: 11.5, color: 'var(--text-dim)', maxWidth: 360 }}>{tx('laser_image_hint')}</span>
            </div>
          </>
        )}
      </details>
      {job && (
        <>
          <div style={card}>
            <Table
              head={[tx('man_parameter'), tx('man_value')]}
              rows={[
                [tx('laser_cut_length'), `${job.stats.cutLength} mm`],
                [tx('laser_engrave_length'), `${job.stats.engraveLength} mm`],
                [tx('man_time'), `${job.stats.minutes} min`],
                [tx('laser_pierces'), String(job.stats.pierces)],
                [tx('laser_power'), `${job.stats.powerPct} %`],
                [tx('laser_speed'), `${job.stats.speed} mm/min`],
              ]}
            />
          </div>
          <div style={{ background: 'var(--panel-raised)', borderRadius: 7, padding: 6 }} dangerouslySetInnerHTML={{ __html: preview }} />
        </>
      )}
    </div>
  )
}

function SimulationTab({ tx, meshes, machine, furnitureJob, laserPlan, cncPlan, simulationCheckedFor, setSimulationChecked, simulationSource: source, setSimulationSource: setSource, simulationProcess, setSimulationProcess, light }: TabProps) {
  const simulationChecked = simulationCheckedFor === source
  const [stepIndex, setStepIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)

  const furnitureTimeline = useMemo(() => simulateFurniture(
    allFeatureOps(furnitureJob.features, {
      width: furnitureJob.width, height: furnitureJob.height,
      thickness: furnitureJob.thickness, material: furnitureJob.material,
    }),
    machine,
    {
      width: furnitureJob.width, height: furnitureJob.height,
      thickness: furnitureJob.thickness, materialId: furnitureJob.material,
    },
  ), [furnitureJob, machine])

  // Until the laser tab has planned a job, simulate a sample from the model.
  const demoLaser = useMemo(() => {
    const parts = meshes.map((mesh) => {
      const { width, depth } = footprint(mmGeometry(mesh.geometry, unitOf(mesh)))
      return { id: mesh.id, name: mesh.name, width: Math.ceil(width), depth: Math.ceil(depth), quantity: 1 }
    })
    const layout = nestPro(parts, { ...defaultNestConfig(sheetStock(SHEET_SIZES[0])), gap: 8 })
    const shapes = layout.placements.map((placement) => ({
      outer: [
        [placement.x, placement.y],
        [placement.x + placement.width, placement.y],
        [placement.x + placement.width, placement.y + placement.depth],
        [placement.x, placement.y + placement.depth],
      ] as Array<[number, number]>,
    }))
    return planLaser(shapes, { material: 'plywood', thickness: 6, mode: 'cut', tabs: 2, kerf: 0.2 })
  }, [meshes])

  const laserTimeline = useMemo(() => simulateLaser(laserPlan ?? demoLaser), [laserPlan, demoLaser])
  // A CNC program can come from the CAM planner or from an imported file.
  const demoCam = useMemo(() => planCam(
    meshes.map((mesh) => ({ name: mesh.name, geometry: mmGeometry(mesh.geometry, unitOf(mesh)) })),
    {
      toolId: CAM_TOOLS[1].id, materialId: 'wood', post: 'grbl',
      stock: { width: 200, depth: 200, top: 0, bottom: -18 },
      stepdown: 2, stepover: 0.45, ops: { face: false, contour: true, drill: false },
    },
  ), [meshes])
  const camTimeline = useMemo(() => simulateCam(cncPlan ?? demoCam), [cncPlan, demoCam])
  const fullTimeline = source === 'furniture' ? furnitureTimeline : source === 'laser' ? laserTimeline : camTimeline
  const timeline = useMemo(() => filterTimeline(fullTimeline, simulationProcess), [fullTimeline, simulationProcess])
  const total = timeline.steps.length

  useEffect(() => { setStepIndex(0); setPlaying(false) }, [source, simulationProcess])
  useEffect(() => {
    if (!playing) return
    if (stepIndex >= total - 1) { setPlaying(false); return }
    const delay = Math.max(25, Math.min(900, (timeline.steps[stepIndex]?.duration ?? 200) / speed))
    const timer = window.setTimeout(() => setStepIndex((index) => Math.min(total - 1, index + 1)), delay)
    return () => window.clearTimeout(timer)
  }, [playing, stepIndex, total, timeline, speed])

  const current = timeline.steps[Math.min(stepIndex, Math.max(0, total - 1))]
  const setupLabel = (setup: string) => setup === 'laser'
    ? tx('man_tab_laser')
    : setup === 'cam'
      ? tx('man_tab_cam')
      : tx((SETUP_NOTES.find((note) => note.setup === setup)?.labelKey ?? 'furn_setup_top').replace('ui.', ''))
  const toolLabel = (id: string) => {
    if (id === 'none') return '—'
    if (id === 'laser') return tx('toolkind_laser')
    if (id === 'cam') return tx('sim_tool_cam')
    const tool = toolById(id)
    return `T${tool.number} ${toolKindLabel(tool.kind, tool.diameter, tx)}`
  }
  const progress = total ? Math.round(((stepIndex + 1) / total) * 100) : 0
  const upcoming = timeline.steps.slice(stepIndex, stepIndex + 8)

  return (
    <div>
      <Note text={tx('sim_note')} />
      <Row>
        <Field text={tx('sim_source')}>
          <select value={source} style={input} onChange={(event) => setSource(event.currentTarget.value as 'furniture' | 'laser' | 'cam')}>
            <option value="furniture">{tx('sim_source_furniture')}</option>
            <option value="laser">{tx('sim_source_laser')}</option>
            <option value="cam">{tx('sim_source_cam')}</option>
          </select>
        </Field>
        <Field text={tx('sim_process')}>
          <select data-sim-process value={simulationProcess} style={input} onChange={(event) => setSimulationProcess(event.currentTarget.value as SimProcessFilter)}>
            {(['all', 'drill', 'mill', 'laser'] as SimProcessFilter[]).map((entry) => (
              <option key={entry} value={entry}>{tx(`sim_process_${entry}`)}</option>
            ))}
          </select>
        </Field>
        <Field text={tx('sim_speed')}>
          <select value={speed} style={input} onChange={(event) => setSpeed(Number(event.currentTarget.value))}>
            {[0.5, 1, 2, 4, 8].map((value) => <option key={value} value={value}>{value}×</option>)}
          </select>
        </Field>
        <button data-sim-play style={button} onClick={() => setPlaying(!playing)} disabled={!total}>{playing ? tx('sim_pause') : tx('sim_play')}</button>
        <button data-sim-back style={button} onClick={() => setStepIndex((index) => Math.max(0, index - 1))}>◀ {tx('sim_back')}</button>
        <button data-sim-forward style={button} onClick={() => setStepIndex((index) => Math.min(total - 1, index + 1))}>{tx('sim_forward')} ▶</button>
        <button style={button} onClick={() => { setStepIndex(0); setPlaying(false) }}>{tx('sim_reset')}</button>
        <button
          style={{
            ...button,
            background: simulationChecked ? 'var(--ok-soft)' : 'var(--accent-soft)',
            borderColor: simulationChecked ? 'color-mix(in srgb, var(--ok) 70%, transparent)' : 'var(--border)',
          }}
          data-sim-checked={simulationChecked ? 'true' : 'false'}
          onClick={() => setSimulationChecked(!simulationChecked)}
        >{simulationChecked ? `✓ ${tx('sim_verified')}` : tx('sim_mark_verified')}</button>
      </Row>
      <div style={{ ...card, padding: '8px 10px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
          <span>{tx('sim_current')}: {total ? stepIndex + 1 : 0} / {total}</span>
          <span>{progress} %</span>
        </div>
        <div
          data-sim-progress={progress}
          style={{ height: 7, borderRadius: 4, background: 'var(--border)', overflow: 'hidden' }}
        >
          <div style={{ width: `${progress}%`, height: '100%', background: 'var(--accent)', transition: 'width 120ms linear' }} />
        </div>
        <p style={{ fontSize: 11.5, color: 'var(--text-dim)', margin: '6px 0 0' }}>
          {tx('sim_summary')
            .replace('{{steps}}', String(total))
            .replace('{{time}}', String(timeline.minutes))
            .replace('{{setups}}', String(timeline.setups.length))
            .replace('{{tools}}', String(timeline.toolChanges))}
          {' · '}{tx('sim_elapsed')}: {current ? `${current.elapsed.toFixed(1)} s` : '0 s'}
          {' · '}{tx('sim_remaining')}: {current ? `${Math.max(0, timeline.minutes * 60 - current.elapsed).toFixed(1)} s` : `${(timeline.minutes * 60).toFixed(1)} s`}
        </p>
        {machine.requireSimulation && (
          <p style={{ fontSize: 11.5, color: simulationChecked ? 'var(--ok)' : 'var(--warn)', margin: '4px 0 0' }}>
            {simulationChecked ? `✓ ${tx('sim_verified')}` : tx('sim_gate_note')}
          </p>
        )}
      </div>
      {total > 0 && (
        <div
          data-sim-step={stepIndex}
          style={{ border: '1px solid var(--border)', borderRadius: 7, overflow: 'hidden', background: 'var(--panel-raised)', marginBottom: 10 }}
          dangerouslySetInnerHTML={{ __html: simulationSvg(timeline, stepIndex, tx, light) }}
        />
      )}
      {!total && <Note text={tx('sim_empty')} />}
      {source === 'laser' && !laserPlan && <Note text={tx('sim_no_laser')} />}
      {current && (
        <>
          <div style={card}>
            <Table
              head={[tx('sim_col_step'), tx('sim_col_setup'), tx('sim_col_tool'), tx('sim_col_kind'), tx('sim_col_position'), tx('sim_col_feed')]}
              rows={[[
                String(current.index + 1), setupLabel(current.setup), toolLabel(current.toolId),
                tx(stepKindKey(current.kind)),
                `X ${formatDimension(current.to.x)} · Y ${formatDimension(current.to.y)} · Z ${formatDimension(current.to.z)}`,
                current.feed ? `${Math.round(current.feed)} mm/min` : '—',
              ]]}
            />
          </div>
          <div style={card}>
            <Table
              head={[tx('sim_col_step'), tx('sim_col_setup'), tx('sim_col_tool'), tx('sim_col_kind'), tx('sim_col_position')]}
              rows={upcoming.map((step) => [
                String(step.index + 1), setupLabel(step.setup), toolLabel(step.toolId),
                tx(stepKindKey(step.kind)),
                `X ${formatDimension(step.to.x)} · Y ${formatDimension(step.to.y)} · Z ${formatDimension(step.to.z)}`,
              ])}
            />
          </div>
          <div style={card}>
            <Table
              head={[tx('sim_col_setup'), tx('sim_steps'), tx('sim_progress')]}
              rows={[
                ...timeline.setups.map((setup) => [
                  setupLabel(setup.setup), String(setup.steps),
                  `${setup.rotation}° · ${setup.ops} ${tx('furn_ops_total')}`,
                ]),
                [tx('sim_cut_length'), `${timeline.cutLength} mm`, `${tx('sim_rapid_length')}: ${timeline.rapidLength} mm`],
              ]}
            />
          </div>
        </>
      )}
      <Note text={tx('sim_gcode_note')} />
    </div>
  )
}

const TOOL_KINDS: ToolKind[] = ['endmill', 'compression', 'vbit', 'slot', 'cove', 'roundover', 'ballnose', 'drill', 'hinge', 'countersink', 'laser']
const TOOL_GROUPS = ['wood', 'panel', 'plastic', 'metal'] as const

function SettingsTab({ tx, onToast, machine, setMachine, materialId }: TabProps) {
  const material = sheetMaterialById(materialId)
  const setMachineField = <K extends keyof MachineSettings>(key: K, value: MachineSettings[K]) => setMachine({ ...machine, [key]: value })
  // The shop's own cutters live beside the built-in library. Adding one writes
  // it to localStorage, so it is still there after a restart and can be picked
  // in the CAM tab as well.
  const [tools, setTools] = useState<ToolSpec[]>(() => allTools())
  const [toolNumber, setToolNumber] = useState(() => Math.max(0, ...allTools().map((tool) => tool.number)) + 1)
  const [toolName, setToolName] = useState('')
  const [toolKind, setToolKind] = useState<ToolKind>('endmill')
  const [toolDiameter, setToolDiameter] = useState(6)
  const [toolFlutes, setToolFlutes] = useState(2)
  const [toolMaxDepth, setToolMaxDepth] = useState(6)
  const [toolRpmMin, setToolRpmMin] = useState(12000)
  const [toolRpmMax, setToolRpmMax] = useState(24000)
  const [toolFeed, setToolFeed] = useState(0.05)
  const [toolPlunge, setToolPlunge] = useState(0.3)
  const [toolGroups, setToolGroups] = useState<ToolSpec['groups']>(['panel', 'wood'])

  const toggleToolGroup = (group: ToolSpec['groups'][number]) => setToolGroups((current) => (
    current.includes(group) ? current.filter((entry) => entry !== group) : [...current, group]
  ))

  const addTool = () => {
    const number = Math.round(toolNumber)
    if (
      !toolName.trim() || !Number.isFinite(number) || number < 1
      || !Number.isFinite(toolDiameter) || toolDiameter <= 0
      || !Number.isFinite(toolFlutes) || toolFlutes < 0
      || !Number.isFinite(toolMaxDepth) || toolMaxDepth <= 0
      || !Number.isFinite(toolRpmMin) || !Number.isFinite(toolRpmMax) || toolRpmMin < 0 || toolRpmMax < toolRpmMin
      || !Number.isFinite(toolFeed) || toolFeed < 0
      || !Number.isFinite(toolPlunge) || toolPlunge < 0 || toolPlunge > 1
      || toolGroups.length === 0
    ) {
      onToast(tx('tool_invalid'))
      return
    }
    if (tools.some((tool) => tool.number === number)) {
      onToast(tx('tool_number_taken'))
      return
    }
    const spec: ToolSpec = {
      id: `custom-${number}-${Date.now().toString(36)}`,
      number,
      name: toolName.trim(),
      kind: toolKind,
      diameter: toolDiameter,
      flutes: Math.round(toolFlutes),
      maxDepth: toolMaxDepth,
      rpm: [toolRpmMin, toolRpmMax],
      feedPerTooth: toolFeed,
      plungeFactor: toolPlunge,
      groups: toolGroups,
    }
    setTools(addCustomTool(spec))
    setToolNumber(number + 1)
    setToolName('')
    onToast(tx('tool_added'))
  }

  const removeTool = (id: string) => {
    setTools(removeCustomTool(id))
    onToast(tx('tool_removed'))
  }

  const toolNumberInput = (field: string, value: number, setter: (value: number) => void, step = 1) => (
    <input
      data-tool-input={field}
      type="number"
      step={step}
      value={value}
      style={input}
      onChange={(event) => setter(Number(event.target.value))}
    />
  )

  return (
    <div>
      <Note text={tx('settings_note')} />
      <Row>
        <Field text={tx('furn_post')}>
          <select value={machine.post} style={input} onChange={(event) => setMachineField('post', event.target.value as FurnPost)}>
            {(['grbl', 'linuxcnc', 'mach3', 'fanuc'] as const).map((post) => <option key={post} value={post}>{post}</option>)}
          </select>
        </Field>
        <Field text={tx('furn_tool_change')}>
          <select value={machine.toolChange} style={input} onChange={(event) => setMachineField('toolChange', event.target.value as ToolChangeMode)}>
            <option value="auto">{tx('furn_change_auto')}</option>
            <option value="manual">{tx('furn_change_manual')}</option>
            <option value="none">{tx('furn_change_none')}</option>
          </select>
        </Field>
        <Field text={tx('furn_safe_z')}>{numberInput(machine.safeZ, (value) => setMachineField('safeZ', value), 1)}</Field>
        <Field text={tx('settings_warmup')}>{numberInput(machine.warmup, (value) => setMachineField('warmup', value), 1)}</Field>
        <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={machine.workOffset} onChange={(event) => setMachineField('workOffset', event.target.checked)} />G54
        </label>
        <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={machine.returnHome} onChange={(event) => setMachineField('returnHome', event.target.checked)} />{tx('settings_return_home')}
        </label>
        <label
          data-setting="require-simulation"
          style={{ ...label, display: 'flex', gap: 6, alignItems: 'center', flexBasis: '100%', marginTop: 4 }}
          title={tx('settings_require_sim_note')}
        >
          <input type="checkbox" checked={machine.requireSimulation} onChange={(event) => setMachineField('requireSimulation', event.target.checked)} />
          {tx('settings_require_sim')}
        </label>
      </Row>
      <p style={{ fontSize: 11.5, color: 'var(--text-dim)', margin: '4px 0 0' }}>{tx('settings_require_sim_note')}</p>
      <Row>
        <button
          data-settings-reset
          style={button}
          onClick={() => { setMachine(DEFAULT_MACHINE); onToast(tx('settings_reset_done')) }}
        >{tx('settings_reset')}</button>
        <button
          data-tools-clear
          style={button}
          disabled={!tools.some((tool) => isCustomTool(tool.id))}
          onClick={() => { clearCustomTools(); setTools(allTools()); onToast(tx('settings_tools_cleared')) }}
        >{tx('settings_tools_clear')}</button>
      </Row>

      <div style={card} data-tool-library>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
          <strong style={{ fontSize: 12.5 }}>{tx('settings_tools_title')}</strong>
          <span style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>{tx('tool_count').replace('{{count}}', String(tools.length))}</span>
        </div>
        <p style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-dim)', margin: '6px 0 8px' }}>{tx('settings_tools_note')}</p>
        <strong style={{ display: 'block', fontSize: 12, margin: '2px 0 2px' }}>{tx('tool_add_title')}</strong>
        <p style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-dim)', margin: '0 0 8px' }}>{tx('tool_add_note')}</p>
        <Row>
          <Field text={tx('tool_number')}>
            <input data-tool-number type="number" min={1} step={1} value={toolNumber} style={input} onChange={(event) => setToolNumber(Number(event.target.value))} />
          </Field>
          <Field text={tx('tool_name')}>
            <input data-tool-name value={toolName} style={input} placeholder={tx('tool_name_hint')} onChange={(event) => setToolName(event.target.value)} />
          </Field>
          <Field text={tx('tool_kind')}>
            <select
              data-tool-kind
              value={toolKind}
              style={input}
              onChange={(event) => {
                const next = event.target.value as ToolKind
                setToolKind(next)
                if (next === 'laser') {
                  setToolFlutes(0); setToolRpmMin(0); setToolRpmMax(0)
                  setToolFeed(0); setToolPlunge(0); setToolMaxDepth(99)
                }
              }}
            >
              {TOOL_KINDS.map((kind) => <option key={kind} value={kind}>{tx(`toolkind_${kind}`)}</option>)}
            </select>
          </Field>
          <Field text={tx('tool_diameter')}>{toolNumberInput('diameter', toolDiameter, setToolDiameter, 0.1)}</Field>
          <Field text={tx('tool_flutes')}>{toolNumberInput('flutes', toolFlutes, setToolFlutes, 1)}</Field>
          <Field text={tx('tool_max_depth')}>{toolNumberInput('max-depth', toolMaxDepth, setToolMaxDepth, 0.5)}</Field>
        </Row>
        <Row>
          <Field text={tx('tool_rpm_min')}>{toolNumberInput('rpm-min', toolRpmMin, setToolRpmMin, 100)}</Field>
          <Field text={tx('tool_rpm_max')}>{toolNumberInput('rpm-max', toolRpmMax, setToolRpmMax, 100)}</Field>
          <Field text={tx('tool_feed_tooth')}>{toolNumberInput('feed', toolFeed, setToolFeed, 0.005)}</Field>
          <Field text={tx('tool_plunge')}>{toolNumberInput('plunge', toolPlunge, setToolPlunge, 0.05)}</Field>
          <Field text={tx('tool_groups')}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', minHeight: 26 }}>
              {TOOL_GROUPS.map((group) => (
                <label key={group} style={{ ...label, display: 'flex', gap: 4, alignItems: 'center', marginBottom: 0 }}>
                  <input data-tool-group={group} type="checkbox" checked={toolGroups.includes(group)} onChange={() => toggleToolGroup(group)} />
                  {tx(`tool_group_${group}`)}
                </label>
              ))}
            </div>
          </Field>
          <button data-tool-add style={{ ...button, alignSelf: 'flex-end' }} onClick={addTool}>{tx('tool_add_button')}</button>
        </Row>
      </div>

      <div style={card}>
        <Table
          head={['T', tx('furn_tool'), 'Ø', tx('man_rpm'), tx('man_feed'), tx('settings_max_depth'), '']}
          rows={tools.map((tool) => {
            const suggestion = cuttingSuggestion(material, tool)
            const custom = isCustomTool(tool.id)
            return [
              `T${tool.number}`,
              `${tx(`toolkind_${tool.kind}`)} Ø${tool.diameter}${custom ? ` · ${tool.name}` : ''}`,
              `${tool.diameter} mm`,
              tool.kind === 'laser' ? '—' : String(suggestion.rpm),
              tool.kind === 'laser' ? '—' : `${suggestion.feed} mm/min`,
              `${tool.maxDepth} mm`,
              custom
                ? <button key={tool.id} data-tool-remove={tool.id} style={button} onClick={() => removeTool(tool.id)}>{tx('tool_remove')}</button>
                : '',
            ]
          })}
        />
      </div>
    </div>
  )
}

function ImportTab({ tx, addGeometry, onToast, light }: TabProps) {
  const [text, setText] = useState('')
  const [thickness, setThickness] = useState(2)
  const [polylines, setPolylines] = useState<Polyline2[]>([])
  const [name, setName] = useState(() => tx('man_import_default_name'))
  const [error, setError] = useState('')

  const parse = (source: string) => {
    setError('')
    try {
      const list = source.trim().startsWith('<svg') || source.includes('<svg') ? parseSvg(source) : parseDxf(source).polylines
      setPolylines(list)
      if (!list.length) setError(tx('man_import_empty'))
    } catch (caught) {
      console.error('Contour import failed', caught)
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  return (
    <div>
      <Note text={tx('man_import_note')} />
      <Row>
        <Field text={tx('man_import_name')}>
          <input value={name} style={input} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field text={tx('man_import_thickness')}>{numberInput(thickness, setThickness, 0.1)}</Field>
        <Field text={tx('man_import_file')}>
          <input
            type="file"
            accept=".dxf,.svg,text/plain,image/svg+xml"
            style={{ fontSize: 11 }}
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (!file) return
              setName(file.name.replace(/\.[^.]+$/, ''))
              void file.text().then((contents) => { setText(contents); parse(contents) })
            }}
          />
        </Field>
      </Row>
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={tx('man_import_placeholder')}
        style={{ ...input, height: 130, fontFamily: 'monospace', fontSize: 11, marginBottom: 8 }}
      />
      <Row>
        <button style={button} onClick={() => parse(text)}>{tx('man_import_parse')}</button>
        <button
          style={button}
          disabled={!polylines.length}
          onClick={() => {
            const result = polylinesToGeometry(polylines, thickness)
            if (!result.geometry) { onToast(tx('man_import_empty')); return }
            addGeometry(name || tx('man_import_default_name'), result.geometry, 'file', { name })
            onToast(`${tx('man_import_added')}: ${result.closed}`)
          }}
        >{tx('man_import_add')}</button>
        <span style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
          {tx('man_import_contours')}: {polylines.length} · {tx('man_import_closed')}: {polylines.filter((line) => line.closed).length}
        </span>
      </Row>
      {error && <p style={{ fontSize: 12, color: 'var(--danger)', margin: '0 0 8px' }}>{error}</p>}
      {polylines.length > 0 && (
        <div style={{ background: 'var(--panel-raised)', borderRadius: 7, padding: 6 }} dangerouslySetInnerHTML={{ __html: polylinesToSvg(polylines, light) }} />
      )}
    </div>
  )
}

function NestingTab({ meshes, tx, exportFile, onToast, materialId, setMaterialId, light }: TabProps) {
  const [sizeId, setSizeId] = useState(SHEET_SIZES[0].id)
  const [custom, setCustom] = useState({ width: 2440, depth: 1220 })
  const [thickness, setThickness] = useState(18)
  const [options, setOptions] = useState<NestConfig>(() => defaultNestConfig(sheetStock(SHEET_SIZES[0])))
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [grainIds, setGrainIds] = useState<string[]>([])

  const sheet: SheetStock = sizeId === 'custom'
    ? customSheet(custom.width, custom.depth, materialId, thickness)
    : sheetStock(SHEET_SIZES.find((entry) => entry.id === sizeId) ?? SHEET_SIZES[0], materialId, thickness)
  const config = useMemo(() => ({ ...options, sheet }), [options, sheet])
  const bodies = useMemo(() => meshes.map((mesh) => {
    const { width, depth } = footprint(mmGeometry(mesh.geometry, unitOf(mesh)))
    return { id: mesh.id, name: mesh.name, width: Math.ceil(width * 10) / 10, depth: Math.ceil(depth * 10) / 10 }
  }), [meshes])
  const parts = useMemo(() => partsFromFootprints(bodies, quantities, grainIds), [bodies, quantities, grainIds])
  const plan = useMemo(() => nestPro(parts, config), [parts, config])
  const set = (patch: Partial<NestConfig>) => setOptions({ ...options, ...patch })
  const csvHeaders: CutListCsvHeaders = {
    sheet: tx('man_sheet'), pos: tx('nest_col_pos'), part: tx('project_col_name'),
    length: tx('nest_col_length'), width: tx('man_width'), rotated: tx('man_rotated'),
    grain: tx('nest_col_grain'), banding: tx('nest_banding'), material: tx('project_col_material'),
    thickness: tx('man_thickness'), yes: tx('nest_yes'), no: tx('nest_no'),
  }
  // Panel ids are stable in the model, but the shop reads the material name.
  const materialName = (id: string) => tx(sheetMaterialById(id).labelKey.replace('ui.', ''))

  if (!meshes.length) return <Note text={tx('man_need_body')} />

  return (
    <div>
      <Note text={tx('nest_note')} />
      <Row>
        <Field text={tx('nest_sheet_size')}>
          <select value={sizeId} style={input} onChange={(event) => setSizeId(event.target.value)}>
            {SHEET_SIZES.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
            <option value="custom">{tx('nest_custom')}</option>
          </select>
        </Field>
        {sizeId === 'custom' ? (
          <>
            <Field text={tx('man_sheet_width')}>{numberInput(custom.width, (value) => setCustom({ ...custom, width: value }), 10)}</Field>
            <Field text={tx('man_sheet_depth')}>{numberInput(custom.depth, (value) => setCustom({ ...custom, depth: value }), 10)}</Field>
          </>
        ) : (
          <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>{sheet.width} × {sheet.depth} mm</span>
        )}
        <Field text={tx('man_material')}>
          <select value={materialId} style={input} onChange={(event) => { setMaterialId(event.target.value); setThickness(sheetMaterialById(event.target.value).thicknesses[2] ?? 18) }}>
            {SHEET_MATERIALS.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
          </select>
        </Field>
        <Field text={tx('man_thickness')}>
          <select value={thickness} style={input} onChange={(event) => setThickness(Number(event.target.value))}>
            {sheetMaterialById(materialId).thicknesses.map((value) => <option key={value} value={value}>{value} mm</option>)}
          </select>
        </Field>
      </Row>
      <Row>
        <Field text={tx('man_kerf')}>{numberInput(options.kerf, (value) => set({ kerf: value }), 0.05)}</Field>
        <Field text={tx('man_gap')}>{numberInput(options.gap, (value) => set({ gap: value }), 1)}</Field>
        <Field text={tx('man_margin')}>{numberInput(options.margin, (value) => set({ margin: value }), 1)}</Field>
        <Field text={tx('nest_trim')}>{numberInput(options.trim, (value) => set({ trim: value }), 1)}</Field>
        <Field text={tx('nest_min_offcut')}>{numberInput(options.minOffcut, (value) => set({ minOffcut: value }), 10)}</Field>
        <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={options.rotate} onChange={(event) => set({ rotate: event.target.checked })} />{tx('nest_rotate')}
        </label>
        <label style={{ ...label, display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={options.respectGrain} onChange={(event) => set({ respectGrain: event.target.checked })} />{tx('nest_grain')}
        </label>
      </Row>
      <div style={card}>
        <Table
          head={[tx('man_name'), tx('man_size'), tx('man_qty'), tx('nest_grain')]}
          rows={bodies.map((body) => [
            body.name,
            `${formatDimension(body.width)} × ${formatDimension(body.depth)}`,
            <input
              key={body.id}
              type="number"
              min={1}
              value={quantities[body.id] ?? 1}
              style={{ ...input, width: 70 }}
              onChange={(event) => setQuantities({ ...quantities, [body.id]: Math.max(1, Number(event.target.value)) })}
            />,
            <input
              key={`${body.id}-grain`}
              type="checkbox"
              checked={grainIds.includes(body.id)}
              onChange={(event) => setGrainIds(event.target.checked ? [...grainIds, body.id] : grainIds.filter((id) => id !== body.id))}
            />,
          ])}
        />
      </div>
      <div style={card}>
        <Table
          head={[tx('man_sheet'), tx('nest_parts'), tx('man_nest_util'), tx('nest_offcuts'), tx('man_price')]}
          rows={plan.sheets.map((entry) => [
            `#${entry.index + 1}`,
            String(entry.placements.length),
            `${(entry.utilisation * 100).toFixed(1)} %`,
            String(entry.offcuts.length),
            `${entry.price.toFixed(2)} €`,
          ])}
        />
        <p style={{ fontSize: 11.5, margin: '6px 0 0', color: 'var(--text-dim)' }}>
          {tx('man_nest_sheets')}: {plan.sheets.length} · {tx('man_nest_util')}: {(plan.utilisation * 100).toFixed(1)} % · {plan.mass.toFixed(1)} kg · {plan.price.toFixed(2)} €
        </p>
        {plan.unplaced.length > 0 && <p style={{ fontSize: 12, color: 'var(--danger)', margin: '4px 0 0' }}>{tx('man_nest_unplaced')}: {plan.unplaced.join(', ')}</p>}
      </div>
      {plan.placements.length > 0 && (
        <div style={card}>
          <Table
            head={[tx('man_sheet'), tx('man_name'), 'X', 'Y', tx('man_rotated'), tx('nest_banding')]}
            rows={plan.placements.map((placement) => [
              String(placement.sheet + 1), placement.name,
              formatDimension(placement.x), formatDimension(placement.y),
              placement.rotated ? '90°' : '—', placement.banding || '—',
            ])}
          />
        </div>
      )}
      {plan.sheets.some((entry) => entry.offcuts.length) && (
        <div style={card}>
          <Table
            head={[tx('man_sheet'), tx('nest_offcuts'), tx('man_size')]}
            rows={plan.sheets.flatMap((entry) => entry.offcuts.map((offcut) => [
              `#${entry.index + 1}`, `${formatDimension(offcut.x)} / ${formatDimension(offcut.y)}`,
              `${formatDimension(offcut.width)} × ${formatDimension(offcut.depth)}`,
            ]))}
          />
        </div>
      )}
      <Row>
        <button data-nest-gcode style={button} onClick={() => {
          const shapes = plan.placements.map((placement) => ({
            outer: [
              [placement.x, placement.y],
              [placement.x + placement.width, placement.y],
              [placement.x + placement.width, placement.y + placement.depth],
              [placement.x, placement.y + placement.depth],
            ] as Array<[number, number]>,
          }))
          const job = planLaser(shapes, { material: materialId, thickness, mode: 'cut', kerf: config.kerf })
          const gcode = laserGcode(job, 'nesting', 'grbl')
          exportFile({ data: gcode.text, encoding: 'utf8', suggestedName: 'nesting.nc', title: tx('nest_gcode') }, 'file', { name: 'nesting.nc' })
          onToast(tx('nest_gcode_done'))
        }}>{tx('nest_gcode')}</button>
        <button style={button} onClick={() => {
          exportFile({ data: nestProDxf(plan, config), encoding: 'utf8', suggestedName: 'nesting.dxf', title: 'DXF' }, 'file', { name: 'nesting.dxf' })
          onToast(tx('man_done'))
        }}>{tx('man_export_dxf')}</button>
        <button style={button} onClick={() => {
          exportFile({ data: nestProSvg(plan, config), encoding: 'utf8', suggestedName: 'nesting.svg', title: 'SVG' }, 'file', { name: 'nesting.svg' })
        }}>{tx('man_export_svg')}</button>
        <button style={button} onClick={() => {
          exportFile({ data: cutListCsv(plan, config, csvHeaders, materialName), encoding: 'utf8', suggestedName: 'cut-list.csv', title: tx('nest_cut_list') }, 'file', { name: 'cut-list.csv' })
          onToast(tx('man_done'))
        }}>{tx('nest_cut_list')}</button>
      </Row>
      <div style={{ background: 'var(--panel-raised)', borderRadius: 7, padding: 6 }} dangerouslySetInnerHTML={{ __html: nestProSvg(plan, config, light) }} />
    </div>
  )
}

function SheetTab({ tx, exportFile, onToast, light }: TabProps) {
  const [options, setOptions] = useState<FlatOptions>({
    profile: 'U', legA: 60, legB: 40, legC: 60, width: 200, thickness: 2, radius: 2, angle: 90, material: 'steel',
  })
  const pattern = useMemo(() => flatPattern(options), [options])
  const set = (patch: Partial<FlatOptions>) => setOptions({ ...options, ...patch })

  return (
    <div>
      <Note text={tx('man_sheet_note')} />
      <Row>
        <Field text={tx('man_profile')}>
          <select value={options.profile} style={input} onChange={(event) => set({ profile: event.target.value as FlatProfile })}>
            {(['L', 'U', 'Z'] as FlatProfile[]).map((profile) => <option key={profile} value={profile}>{profile}</option>)}
          </select>
        </Field>
        <Field text={tx('man_material')}>
          <select value={options.material} style={input} onChange={(event) => set({ material: event.target.value })}>
            {BEND_MATERIALS.map((material) => <option key={material.id} value={material.id}>{tx(material.labelKey.replace('ui.', ''))}</option>)}
          </select>
        </Field>
        <Field text={tx('man_width')}>{numberInput(options.width, (value) => set({ width: value }), 1)}</Field>
        <Field text={tx('man_thickness')}>{numberInput(options.thickness, (value) => set({ thickness: value }), 0.1)}</Field>
      </Row>
      <Row>
        <Field text={tx('man_leg_a')}>{numberInput(options.legA, (value) => set({ legA: value }), 1)}</Field>
        <Field text={tx('man_leg_b')}>{numberInput(options.legB, (value) => set({ legB: value }), 1)}</Field>
        {options.profile !== 'L' && <Field text={tx('man_leg_c')}>{numberInput(options.legC ?? 60, (value) => set({ legC: value }), 1)}</Field>}
        <Field text={tx('man_radius')}>{numberInput(options.radius, (value) => set({ radius: value }), 0.1)}</Field>
        <Field text={tx('man_angle')}>{numberInput(options.angle, (value) => set({ angle: value }), 1)}</Field>
      </Row>
      <div style={card}>
        <Table
          head={[tx('man_parameter'), tx('man_value')]}
          rows={[
            [tx('man_flat_len'), `${pattern.totalLength.toFixed(2)} mm`],
            [tx('man_allowance'), `${pattern.bendAllowance.toFixed(3)} mm`],
            [tx('man_deduction'), `${pattern.bendDeduction.toFixed(3)} mm`],
            [tx('man_k_factor'), pattern.k.toFixed(2)],
            [tx('man_bends'), String(pattern.bends.length)],
          ]}
        />
      </div>
      <Row>
        <button
          style={button}
          onClick={() => {
            exportFile({ data: flatPatternDxf(pattern), encoding: 'utf8', suggestedName: 'flat-pattern.dxf', title: 'DXF' }, 'file', { name: 'flat-pattern.dxf' })
            onToast(tx('man_done'))
          }}
        >{tx('man_export_dxf')}</button>
      </Row>
      <div style={{ background: 'var(--panel-raised)', borderRadius: 7, padding: 6 }} dangerouslySetInnerHTML={{ __html: flatPatternSvg(pattern, light) }} />
    </div>
  )
}

function MatesTab({ meshes, tx, onPose, onToast }: TabProps) {
  const [a, setA] = useState(meshes[0]?.id ?? '')
  const [b, setB] = useState(meshes[1]?.id ?? meshes[0]?.id ?? '')
  const [kind, setKind] = useState<MateKind>('concentric')
  const [axis, setAxis] = useState<'x' | 'y' | 'z'>('z')
  const [value, setValue] = useState(0)
  const [mates, setMates] = useState<Mate[]>([])
  const [result, setResult] = useState<ReturnType<typeof solveMates> | null>(null)

  if (meshes.length < 2) return <Note text={tx('man_need_two')} />

  return (
    <div>
      <Note text={tx('man_mates_note')} />
      <Row>
        <BodySelect meshes={meshes} value={a} onChange={setA} labelText={tx('man_mate_a')} />
        <BodySelect meshes={meshes} value={b} onChange={setB} labelText={tx('man_mate_b')} />
        <Field text={tx('man_mate_kind')}>
          <select value={kind} style={input} onChange={(event) => setKind(event.target.value as MateKind)}>
            {(['coincident', 'concentric', 'distance', 'angle', 'gear'] as MateKind[]).map((entry) => (
              <option key={entry} value={entry}>{tx(`man_mate_${entry}`)}</option>
            ))}
          </select>
        </Field>
        <Field text={tx('man_mate_axis')}>
          <select value={axis} style={input} onChange={(event) => setAxis(event.target.value as 'x' | 'y' | 'z')}>
            {(['x', 'y', 'z'] as const).map((entry) => <option key={entry} value={entry}>{entry.toUpperCase()}</option>)}
          </select>
        </Field>
        <Field text={tx('man_mate_value')}>{numberInput(value, setValue, 1)}</Field>
        <button
          style={button}
          onClick={() => {
            if (!a || !b || a === b) { onToast(tx('man_mate_same_body')); return }
            setMates([...mates, { id: `mate-${mates.length + 1}`, kind, a, b, axis, value }])
          }}
        >{tx('man_add_mate')}</button>
      </Row>
      {mates.length > 0 && (
        <div style={card}>
          <Table
            head={[tx('man_mate_kind'), tx('man_mate_a'), tx('man_mate_b'), tx('man_mate_axis'), tx('man_mate_value'), '']}
            rows={mates.map((mate) => [
              tx(`man_mate_${mate.kind}`),
              meshes.find((mesh) => mesh.id === mate.a)?.name ?? '—',
              meshes.find((mesh) => mesh.id === mate.b)?.name ?? '—',
              (mate.axis ?? 'z').toUpperCase(),
              String(mate.value ?? 0),
              <button key={mate.id} style={button} onClick={() => setMates(mates.filter((entry) => entry.id !== mate.id))}>✕</button>,
            ])}
          />
        </div>
      )}
      <Row>
        <button
          style={button}
          onClick={() => {
            const parts = meshes.map((mesh) => ({
              id: mesh.id,
              position: positionInGeometryUnits(mesh),
              rotation: [...mesh.rotation] as [number, number, number],
              fixed: mesh.id === a,
            }))
            const solved = solveMates(parts, mates)
            setResult(solved)
            onPose(solved.parts.map((part) => ({
              id: part.id,
              rotation: part.rotation,
              position: (() => {
                const source = meshes.find((mesh) => mesh.id === part.id)
                const unit = source ? unitOf(source) : 1
                return [part.position[0] / unit, part.position[1] / unit, part.position[2] / unit] as [number, number, number]
              })(),
            })))
            onToast(solved.converged ? tx('man_converged') : tx('man_residual'))
          }}
        >{tx('man_solve')}</button>
      </Row>
      {result && (
        <div style={card}>
          <Table
            head={[tx('man_parameter'), tx('man_value')]}
            rows={[
              [tx('man_converged'), result.converged ? '✓' : '✗'],
              [tx('man_residual'), result.residual.toFixed(4)],
              [tx('man_dof'), String(result.dof)],
              [tx('man_iterations'), String(result.iterations)],
            ]}
          />
        </div>
      )}
    </div>
  )
}

function BomTab({ meshes, tx, exportFile, onToast }: TabProps) {
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [materials, setMaterials] = useState<Record<string, string>>({})
  const [equationsText, setEquationsText] = useState('')
  const items: AssemblyItem[] = useMemo(() => meshes.map((mesh) => {
    const geometry = mmGeometry(mesh.geometry, unitOf(mesh))
    const material = materials[mesh.id] ?? 'steel'
    return {
      id: mesh.id, name: mesh.name, material,
      quantity: quantities[mesh.id] ?? 1,
      massKg: massKg(geometry, material),
    }
  }), [meshes, quantities, materials])
  const lines: BomLine[] = useMemo(() => rollupBom(items), [items])
  const totals = bomTotals(lines)
  const translateEquation = (key: string, params?: Record<string, string | number>) => tx(key, params)
  const parsedEquations = useMemo(() => parseBomEquations(equationsText, translateEquation), [equationsText, tx])
  const baseRows = useMemo(() => lines.map((line) => ({ Qty: line.quantity, Mass: line.massKg, Total: line.totalMass })), [lines])
  const computed = useMemo(() => applyBomEquations(parsedEquations.equations, baseRows, translateEquation), [parsedEquations.equations, baseRows, tx])
  const equationErrors = [...parsedEquations.errors, ...computed.errors]
  const formatValue = (value: number | null | undefined) => (value === null || value === undefined ? '—' : String(Math.round(value * 1000) / 1000))

  if (!meshes.length) return <Note text={tx('man_need_body')} />

  const extraColumns = computed.columns
  const csvHeader = [
    tx('nest_col_pos'), tx('man_name'), tx('man_material'), tx('man_qty'),
    `${tx('man_mass')} kg`, `${tx('man_bom_total')} kg`,
    ...extraColumns,
  ].join(';')
  const quote = (value: string) => `"${value.replace(/"/g, '""')}"`
  const csv = [
    csvHeader,
    ...lines.map((line, rowIndex) => [
      line.position, quote(line.name), quote(line.material), line.quantity, line.massKg, line.totalMass,
      ...extraColumns.map((column) => formatValue(computed.rows[rowIndex]?.[column])),
    ].join(';')),
  ].join('\n')

  return (
    <div>
      <Note text={tx('man_bom_note')} />
      <div style={{ ...card, display: 'grid', gap: 6, marginBottom: 10 }}>
        <strong data-bom-equations-title style={{ fontSize: 12 }}>{tx('man_bom_equations')}</strong>
        <Note text={tx('man_bom_equations_hint')} />
        <textarea
          data-bom-equations
          value={equationsText}
          onChange={(event) => setEquationsText(event.currentTarget.value)}
          placeholder={tx('man_bom_equations_placeholder')}
          spellCheck={false}
          style={{ width: '100%', minHeight: 58, resize: 'vertical', fontFamily: 'monospace', fontSize: 12, background: 'var(--panel-raised)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 5, padding: 6, boxSizing: 'border-box' }}
        />
        {equationErrors.length > 0 && (
          <span data-bom-equation-error style={{ fontSize: 11.5, color: '#f87171' }}>{tx('man_bom_equations_error')}: {equationErrors.join('; ')}</span>
        )}
        {extraColumns.length > 0 && (
          <span data-bom-computed style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
            {extraColumns.map((column) => `${column}: ${computed.rows.map((row) => formatValue(row[column])).join(', ')}`).join(' · ')}
          </span>
        )}
      </div>
      <div style={card}>
        <Table
          head={[tx('man_name'), tx('man_material'), tx('man_qty'), tx('man_mass'), ...extraColumns]}
          rows={meshes.map((mesh, rowIndex) => [
            mesh.name,
            <select
              key={mesh.id}
              value={materials[mesh.id] ?? 'steel'}
              style={input}
              onChange={(event) => setMaterials({ ...materials, [mesh.id]: event.target.value })}
            >
              {MATERIAL_PRICES.map((material) => <option key={material.id} value={material.id}>{tx(material.labelKey.replace('ui.', ''))}</option>)}
            </select>,
            <input
              key={`${mesh.id}-qty`}
              type="number"
              min={1}
              value={quantities[mesh.id] ?? 1}
              style={{ ...input, width: 70 }}
              onChange={(event) => setQuantities({ ...quantities, [mesh.id]: Math.max(1, Number(event.target.value)) })}
            />,
            `${massKg(mmGeometry(mesh.geometry, unitOf(mesh)), materials[mesh.id] ?? 'steel').toFixed(3)} kg`,
            ...extraColumns.map((column) => formatValue(computed.rows[rowIndex]?.[column])),
          ])}
        />
      </div>
      <Row>
        <span style={{ fontSize: 12 }}>{tx('man_bom_total')}: {totals.mass.toFixed(3)} kg · {totals.quantity} {tx('man_pieces')}</span>
        <button
          style={button}
          onClick={() => {
            exportFile({ data: csv, encoding: 'utf8', suggestedName: 'bom.csv', title: 'CSV' }, 'file', { name: 'bom.csv' })
            onToast(tx('man_done'))
          }}
        >{tx('man_export_csv')}</button>
      </Row>
    </div>
  )
}

function ClashTab({ meshes, tx, onPose, onToast }: TabProps) {
  const [distance, setDistance] = useState(30)
  const [pairs, setPairs] = useState<ReturnType<typeof interferencePairs> | null>(null)

  if (meshes.length < 2) return <Note text={tx('man_need_two')} />

  const boxes = meshes.map((mesh) => obbOf(
    mesh.id,
    mesh.name,
    mmGeometry(mesh.geometry, unitOf(mesh)),
    positionInGeometryUnits(mesh),
    mesh.rotation,
    mesh.scale,
  )).filter((box): box is NonNullable<typeof box> => Boolean(box))

  return (
    <div>
      <Note text={tx('man_clash_note')} />
      <Row>
        <button style={button} onClick={() => setPairs(interferencePairs(boxes))}>{tx('man_check')}</button>
        <Field text={tx('man_explode_distance')}>{numberInput(distance, setDistance, 5)}</Field>
        <button
          style={button}
          onClick={() => {
            const offsets = explodedOffsets(meshes.map((mesh) => ({
              id: mesh.id,
              position: [mesh.position[0], mesh.position[1], mesh.position[2]] as [number, number, number],
            })), distance / MM)
            onPose(meshes.map((mesh) => {
              const offset = offsets.find((entry) => entry.id === mesh.id)?.offset ?? [0, 0, 0]
              return {
                id: mesh.id,
                rotation: mesh.rotation,
                position: [mesh.position[0] + offset[0], mesh.position[1] + offset[1], mesh.position[2] + offset[2]] as [number, number, number],
              }
            }))
            onToast(tx('man_done'))
          }}
        >{tx('man_explode')}</button>
      </Row>
      {pairs && (
        <div style={card}>
          {pairs.length === 0
            ? <p style={{ fontSize: 12, color: 'var(--ok)', margin: 0 }}>{tx('man_clash_none')}</p>
            : <Table
                head={[tx('man_mate_a'), tx('man_mate_b'), tx('man_depth')]}
                rows={pairs.map((pair) => [pair.aName, pair.bName, `${pair.depth.toFixed(2)} mm`])}
              />}
        </div>
      )}
    </div>
  )
}

function ToleranceTab({ tx }: TabProps) {
  const [method, setMethod] = useState<StackMethod>('worst')
  const [contributors, setContributors] = useState<ToleranceContributor[]>([
    { name: 'A', nominal: 20, tolerance: 0.1 },
    { name: 'B', nominal: 15, tolerance: 0.05 },
    { name: 'C', nominal: 8, tolerance: 0.08 },
  ])
  const result = stackUp(contributors, method)
  const set = (index: number, patch: Partial<ToleranceContributor>) =>
    setContributors(contributors.map((entry, position) => (position === index ? { ...entry, ...patch } : entry)))

  return (
    <div>
      <Note text={tx('man_tol_note')} />
      <Row>
        <Field text={tx('man_method')}>
          <select value={method} style={input} onChange={(event) => setMethod(event.target.value as StackMethod)}>
            <option value="worst">{tx('man_worst')}</option>
            <option value="rss">{tx('man_rss')}</option>
          </select>
        </Field>
        <button style={button} onClick={() => setContributors([...contributors, { name: String.fromCharCode(65 + contributors.length), nominal: 0, tolerance: 0.1 }])}>
          + {tx('man_add_row')}
        </button>
      </Row>
      <div style={card}>
        <Table
          head={[tx('man_name'), tx('man_nominal'), tx('man_tol'), '']}
          rows={contributors.map((entry, index) => [
            <input key={`${entry.name}-n`} value={entry.name} style={input} onChange={(event) => set(index, { name: event.target.value })} />,
            <input key={`${entry.name}-v`} type="number" value={entry.nominal} style={input} onChange={(event) => set(index, { nominal: Number(event.target.value) })} />,
            <input key={`${entry.name}-t`} type="number" step={0.01} value={entry.tolerance} style={input} onChange={(event) => set(index, { tolerance: Math.abs(Number(event.target.value)) })} />,
            <button key={`${entry.name}-x`} style={button} onClick={() => setContributors(contributors.filter((_, position) => position !== index))}>✕</button>,
          ])}
        />
      </div>
      <div style={card}>
        <Table
          head={[tx('man_parameter'), tx('man_value')]}
          rows={[
            [tx('man_nominal'), `${result.nominal.toFixed(3)} mm`],
            [tx('man_min'), `${result.min.toFixed(3)} mm`],
            [tx('man_max'), `${result.max.toFixed(3)} mm`],
            [tx('man_band'), `± ${result.band.toFixed(3)} mm`],
          ]}
        />
      </div>
    </div>
  )
}

function CostTab({ meshes, selectedId, tx }: TabProps) {
  const selected = meshes.find((entry) => entry.id === selectedId) ?? meshes[0]
  const [material, setMaterial] = useState('steel')
  const [quantity, setQuantity] = useState(1)
  const [camMinutes, setCamMinutes] = useState(12)
  const [laserMetres, setLaserMetres] = useState(1.5)
  const [setupMinutes, setSetupMinutes] = useState(15)
  const [rates, setRates] = useState(DEFAULT_RATES)
  const geometry = selected ? mmGeometry(selected.geometry, unitOf(selected)) : null
  const mass = geometry ? massKg(geometry, material) : 0
  const quote = estimateQuote({
    material, massKg: mass, camMinutes, laserMetres, quantity, setupMinutes, rates,
  })
  const stock = geometry?.boundingBox
    ? stockMass(
        geometry.boundingBox.max.x - geometry.boundingBox.min.x,
        geometry.boundingBox.max.y - geometry.boundingBox.min.y,
        geometry.boundingBox.max.z - geometry.boundingBox.min.z,
        material,
      )
    : 0

  return (
    <div>
      <Note text={tx('man_cost_note')} />
      <Row>
        <Field text={tx('man_material')}>
          <select value={material} style={input} onChange={(event) => setMaterial(event.target.value)}>
            {MATERIAL_PRICES.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
          </select>
        </Field>
        <Field text={tx('man_qty')}>{numberInput(quantity, setQuantity)}</Field>
        <Field text={tx('man_cam_min')}>{numberInput(camMinutes, setCamMinutes)}</Field>
        <Field text={tx('man_laser_m')}>{numberInput(laserMetres, setLaserMetres, 0.1)}</Field>
        <Field text={tx('man_setup_min')}>{numberInput(setupMinutes, setSetupMinutes)}</Field>
      </Row>
      <Row>
        <Field text={tx('man_machine_rate')}>{numberInput(rates.machinePerHour, (value) => setRates({ ...rates, machinePerHour: value }), 1)}</Field>
        <Field text={tx('man_laser_rate')}>{numberInput(rates.laserPerMetre, (value) => setRates({ ...rates, laserPerMetre: value }), 0.1)}</Field>
        <Field text={tx('man_setup_rate')}>{numberInput(rates.setupPerHour, (value) => setRates({ ...rates, setupPerHour: value }), 1)}</Field>
        <Field text={tx('man_margin_pct')}>{numberInput(rates.margin, (value) => setRates({ ...rates, margin: value }), 1)}</Field>
      </Row>
      <div style={card}>
        <Table
          head={[tx('man_parameter'), tx('man_value')]}
          rows={[
            [tx('man_mass'), `${mass.toFixed(3)} kg`],
            [tx('man_stock_mass'), `${stock.toFixed(3)} kg`],
            ...quote.lines.map((line) => [tx(line.labelKey.replace('ui.', '')), `€ ${line.amount.toFixed(2)}`]),
            [tx('man_unit_cost'), `€ ${quote.unitCost.toFixed(2)}`],
            [tx('man_quote_total'), `€ ${quote.total.toFixed(2)}`],
          ]}
        />
      </div>
    </div>
  )
}

function AuditTab({ meshes, selectedId, tx, addGeometry, onToast }: TabProps) {
  const [baseline, setBaseline] = useState<BodySnapshot[] | null>(null)
  const snapshots = useMemo(() => snapshotBodies(meshes.map((mesh) => ({
    id: mesh.id,
    name: mesh.name,
    geometry: mmGeometry(mesh.geometry, unitOf(mesh)),
  }))), [meshes])
  const changes = baseline ? diffBodies(baseline, snapshots) : null
  const selected = meshes.find((entry) => entry.id === selectedId) ?? meshes[0]

  if (!meshes.length) return <Note text={tx('man_need_body')} />

  return (
    <div>
      <Note text={tx('man_audit_note')} />
      <Row>
        <button style={button} onClick={() => { setBaseline(snapshots); onToast(tx('man_capture')) }}>{tx('man_capture')}</button>
        <button
          style={button}
          disabled={!selected}
          onClick={() => {
            if (!selected) return
            const repaired = repairGeometry(mmGeometry(selected.geometry, unitOf(selected)))
            addGeometry(`${selected.name} ${tx('man_repaired')}`, repaired.geometry, 'body', { name: selected.name })
            onToast(`${tx('man_repair_done')}: ${repaired.welded} / ${repaired.removed}`)
          }}
        >{tx('man_repair')}</button>
      </Row>
      {changes && (
        <div style={card}>
          <Table
            head={[tx('man_name'), tx('man_change'), tx('man_detail')]}
            rows={changes.map((change) => [
              change.name,
              tx(`man_${change.kind}`),
              change.detail,
            ])}
          />
          {!changes.length && <p style={{ fontSize: 12, color: 'var(--ok)', margin: 0 }}>{tx('man_no_changes')}</p>}
        </div>
      )}
    </div>
  )
}

function AnalysisTab({ meshes, selectedId, tx, exportFile }: TabProps) {
  const selected = meshes.find((entry) => entry.id === selectedId) ?? meshes[0]
  const [cases, setCases] = useState<LoadCase[]>(DEFAULT_CASES)
  const [rows, setRows] = useState<CaseResult[] | null>(null)
  const report = rows
    ? feaReportMarkdown(rows.map((row) => ({
        ...row,
        case: {
          ...row.case,
          labelKey: undefined,
          id: row.case.labelKey ? tx(row.case.labelKey.replace('ui.', '')) : row.case.id,
        },
      })), {
        partName: selected?.name ?? '—',
        labels: {
          title: tx('man_report_title'),
          caseName: tx('man_case'),
          force: tx('man_force'),
          direction: tx('man_direction'),
          fixture: tx('man_fixture'),
          material: tx('man_material'),
          stress: tx('man_stress'),
          displacement: tx('man_displacement'),
          safety: tx('man_safety'),
          elements: tx('man_elements'),
          mass: tx('man_mass'),
          failed: tx('man_failed'),
          tooThin: tx('man_too_thin'),
          note: tx('man_report_note'),
          generated: tx('man_generated'),
        },
      })
    : ''

  if (!selected) return <Note text={tx('man_need_body')} />

  return (
    <div>
      <Note text={tx('man_cases_note')} />
      <div style={card}>
        <Table
          head={[tx('man_case'), tx('man_force'), tx('man_direction'), tx('man_fixture'), tx('man_material')]}
          rows={cases.map((entry, index) => [
            tx(entry.labelKey?.replace('ui.', '') ?? entry.id),
            <input
              key={`${entry.id}-force`}
              type="number"
              value={entry.force}
              style={input}
              onChange={(event) => setCases(cases.map((item, position) => position === index ? { ...item, force: Number(event.target.value) } : item))}
            />,
            <select
              key={`${entry.id}-dir`}
              value={entry.direction}
              style={input}
              onChange={(event) => setCases(cases.map((item, position) => position === index ? { ...item, direction: event.target.value as NonNullable<FeaOptions['direction']> } : item))}
            >
              {(['down', 'up', 'x', 'z'] as const).map((direction) => <option key={direction} value={direction}>{tx(`fea_dir_${direction}`)}</option>)}
            </select>,
            <select
              key={`${entry.id}-fix`}
              value={entry.fixture}
              style={input}
              onChange={(event) => setCases(cases.map((item, position) => position === index ? { ...item, fixture: event.target.value as NonNullable<FeaOptions['fixture']> } : item))}
            >
              {(['bottom', 'left', 'right'] as const).map((fixture) => <option key={fixture} value={fixture}>{tx(`fea_fix_${fixture}`)}</option>)}
            </select>,
            <select
              key={`${entry.id}-mat`}
              value={entry.material}
              style={input}
              onChange={(event) => setCases(cases.map((item, position) => position === index ? { ...item, material: event.target.value } : item))}
            >
              {MATERIAL_PRICES.map((material) => <option key={material.id} value={material.id}>{tx(material.labelKey.replace('ui.', ''))}</option>)}
            </select>,
          ])}
        />
      </div>
      <Row>
        <button
          style={button}
          onClick={() => setRows(runLoadCases(mmGeometry(selected.geometry, unitOf(selected)), cases))}
        >{tx('man_run_cases')}</button>
        {rows && (
          <button
            style={button}
            onClick={() => exportFile({ data: report, encoding: 'utf8', suggestedName: 'fea-report.md', title: tx('man_export_report') }, 'file', { name: 'fea-report.md' })}
          >{tx('man_export_report')}</button>
        )}
      </Row>
      {rows && (
        <pre style={{ ...card, whiteSpace: 'pre-wrap', fontSize: 11.5, fontFamily: 'monospace' }}>{report}</pre>
      )}
    </div>
  )
}

function MacroTab({ tx, recorder, exportFile, onToast }: TabProps) {
  const [text, setText] = useState(() => recorder.current.toScript())
  const check = validateMacro(text)
  return (
    <div>
      <Note text={tx('man_macro_note')} />
      <Row>
        <button style={button} onClick={() => setText(recorder.current.toScript())}>{tx('man_record')}</button>
        <button style={button} onClick={() => { recorder.current.clear(); setText('') }}>{tx('man_clear')}</button>
        <button
          style={button}
          disabled={!check.ok}
          onClick={() => {
            if (!check.ok) { onToast(tx('man_failed')); return }
            exportFile({ data: text, encoding: 'utf8', suggestedName: 'macro.js', title: tx('man_export_script') }, 'file', { name: 'macro.js' })
            onToast(tx('man_done'))
          }}
        >{tx('man_export_script')}</button>
        {text.trim().length > 0 && (
          <span style={{ fontSize: 11.5, color: check.ok ? 'var(--ok)' : 'var(--danger)' }}>
            {check.ok ? '✓' : `${tx('man_failed')}: ${tx(check.message === 'braces' ? 'macro_err_braces' : check.message === 'parentheses' ? 'macro_err_parentheses' : 'macro_err_empty')}`}
          </span>
        )}
      </Row>
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        style={{ ...input, height: 260, fontFamily: 'monospace', fontSize: 11.5 }}
      />
    </div>
  )
}
