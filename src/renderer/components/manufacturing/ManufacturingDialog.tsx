import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BoxGeometry, type BufferGeometry } from 'three'
import type { ImportedMesh } from '../../store/useToolStore'
import type { AdvancedExportRequest, AdvancedPose } from '../advanced/AdvancedToolsDialog'
import { exportStepBrep, recognizeSurfaces } from '../../features/manufacturing/brep'
import { CAM_MATERIALS, CAM_TOOLS, POSTS, planCam, toGcode, toolpathSvg, type CamJob, type PostKind } from '../../features/manufacturing/cam'
import { parseDxf, parseSvg, polylinesToGeometry, polylinesToSvg, type Polyline2 } from '../../features/manufacturing/dxfImport'
import { BEND_MATERIALS, flatPattern, flatPatternDxf, flatPatternSvg, type FlatOptions, type FlatProfile } from '../../features/manufacturing/sheetFlat'
import { solveMates, type Mate, type MateKind } from '../../features/manufacturing/mates'
import { bomTotals, explodedOffsets, interferencePairs, obbOf, rollupBom, type AssemblyItem, type BomLine } from '../../features/manufacturing/assembly'
import { stackUp, type StackMethod, type ToleranceContributor } from '../../features/manufacturing/tolerance'
import { DEFAULT_RATES, MATERIAL_PRICES, estimateQuote, stockMass } from '../../features/manufacturing/costing'
import { diffBodies, fingerprint, repairGeometry, snapshotBodies, type BodySnapshot } from '../../features/manufacturing/docAudit'
import { DEFAULT_CASES, feaReportMarkdown, runLoadCases, type CaseResult, type LoadCase } from '../../features/manufacturing/feaReport'
import { MacroRecorder, validateMacro } from '../../features/manufacturing/macro'
import type { FeaOptions } from '../../features/analysis/fea'
import { SHEET_MATERIALS, cuttingSuggestion, laserPresetFor, sheetMaterialById } from '../../features/manufacturing/materials'
import { TOOLS, toolById, type ToolChangeMode } from '../../features/manufacturing/toolLibrary'
import { FEATURE_CATALOG, SETUP_NOTES, allFeatureOps, featureSpec, opsBySetup, type FurnitureFeature, type FurnitureKind } from '../../features/manufacturing/furniture'
import { FURNITURE_PRESETS, furniturePresetById } from '../../features/manufacturing/furnitureParts'
import { DEFAULT_MACHINE, buildFurnitureProgram, type MachineSettings, type PostKind as FurnPost } from '../../features/manufacturing/toolpath'
import { LASER_POSTS, laserGcode, laserPreviewSvg, planLaser, type LaserMode, type LaserPost } from '../../features/manufacturing/laser'
import {
  SHEET_SIZES, customSheet, cutListCsv, defaultNestConfig, nestPro, nestProDxf, nestProSvg, partsFromFootprints, sheetStock,
  type NestConfig, type SheetStock,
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
  onAddGeometry: (name: string, geometry: BufferGeometry) => void
  onExport: (request: AdvancedExportRequest) => void
  onToast: (message: string) => void
  onPose: (poses: AdvancedPose[]) => void
}

type TabKey =
  | 'brep' | 'cam' | 'furniture' | 'laser' | 'import' | 'nesting' | 'sheet' | 'mates' | 'bom'
  | 'clash' | 'tolerance' | 'cost' | 'audit' | 'analysis' | 'macro' | 'settings'

const TABS: TabKey[] = [
  'brep', 'cam', 'furniture', 'laser', 'import', 'nesting', 'sheet', 'mates', 'bom',
  'clash', 'tolerance', 'cost', 'audit', 'analysis', 'macro', 'settings',
]

const label = { fontSize: 12, color: 'var(--text-dim, #94a3b8)', display: 'block', marginBottom: 3 } as const
const input = {
  width: '100%', padding: '5px 7px', fontSize: 12, borderRadius: 5,
  border: '1px solid rgba(148,163,184,0.35)', background: 'rgba(15,23,42,0.6)', color: 'inherit',
} as const
const button = {
  padding: '5px 10px', fontSize: 12, borderRadius: 5, cursor: 'pointer',
  border: '1px solid rgba(148,163,184,0.4)', background: 'rgba(56,189,248,0.14)', color: 'inherit',
} as const
const card = {
  border: '1px solid rgba(148,163,184,0.2)', borderRadius: 7, padding: '8px 10px', marginBottom: 10,
  background: 'rgba(15,23,42,0.35)',
} as const

function Row({ children }: { children: React.ReactNode }) {
  return <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 8 }}>{children}</div>
}

function Field({ text, children }: { text: string; children: React.ReactNode }) {
  return <div style={{ minWidth: 96, flex: '0 0 auto' }}><span style={label}>{text}</span>{children}</div>
}

function Note({ text }: { text: string }) {
  return <p style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-dim, #94a3b8)', margin: '0 0 10px' }}>{text}</p>
}

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
      <thead>
        <tr>{head.map((title) => <th key={title} style={{ textAlign: 'left', padding: '3px 6px', borderBottom: '1px solid rgba(148,163,184,0.35)', fontSize: 11.5 }}>{title}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((cells, index) => (
          <tr key={index}>{cells.map((cell, column) => <td key={column} style={{ padding: '3px 6px', borderBottom: '1px solid rgba(148,163,184,0.16)' }}>{cell}</td>)}</tr>
        ))}
      </tbody>
    </table>
  )
}

function numberInput(value: number, onChange: (value: number) => void, step = 1) {
  return <input type="number" step={step} value={value} style={input} onChange={(event) => onChange(Number(event.target.value))} />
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
  const tx = (key: string) => t(`ui.${key}`, { defaultValue: key })
  const [tab, setTab] = useState<TabKey>((props.initialTab as TabKey) ?? 'brep')
  const [machine, setMachine] = useState<MachineSettings>(DEFAULT_MACHINE)
  const [materialId, setMaterialId] = useState('melamine')
  const recorder = useRef(new MacroRecorder())

  const exportFile = (request: AdvancedExportRequest, command: string, args?: Record<string, unknown>) => {
    recorder.current.record(command, args)
    props.onExport(request)
  }
  const addGeometry = (name: string, geometry: BufferGeometry, command = 'body', args?: Record<string, unknown>) => {
    recorder.current.record(command, args)
    props.onAddGeometry(name, geometry)
  }
  const shared = { ...props, tx, exportFile, addGeometry, recorder, machine, setMachine, materialId, setMaterialId }

  return (
    <div
      role="dialog"
      aria-label={tx('man_title')}
      style={{
        position: 'fixed', inset: 0, zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(2,6,23,0.62)', backdropFilter: 'blur(2px)',
      }}
      onMouseDown={(event) => { if (event.target === event.currentTarget) props.onClose() }}
    >
      <div style={{
        width: 'min(1040px, 95vw)', height: 'min(740px, 90vh)', display: 'flex', flexDirection: 'column',
        borderRadius: 10, background: 'var(--panel, #101827)', border: '1px solid rgba(148,163,184,0.28)',
        boxShadow: '0 24px 60px rgba(0,0,0,0.5)', color: 'inherit',
      }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderBottom: '1px solid rgba(148,163,184,0.22)' }}>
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
                background: tab === entry ? 'rgba(56,189,248,0.32)' : 'transparent',
                borderColor: tab === entry ? 'rgba(56,189,248,0.7)' : 'rgba(148,163,184,0.25)',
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
          <TabPane active={tab === 'laser'}><LaserTab {...shared} /></TabPane>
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
  tx: (key: string) => string
  exportFile: (request: AdvancedExportRequest, command: string, args?: Record<string, unknown>) => void
  addGeometry: (name: string, geometry: BufferGeometry, command?: string, args?: Record<string, unknown>) => void
  recorder: React.MutableRefObject<MacroRecorder>
  machine: MachineSettings
  setMachine: (settings: MachineSettings) => void
  materialId: string
  setMaterialId: (id: string) => void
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

function CamTab({ meshes, selectedId, tx, exportFile, onToast }: TabProps) {
  const selected = meshes.find((entry) => entry.id === selectedId)
  const [toolId, setToolId] = useState(CAM_TOOLS[1].id)
  const [materialId, setMaterialId] = useState(CAM_MATERIALS[0].id)
  const [post, setPost] = useState<PostKind>('grbl')
  const [stepdown, setStepdown] = useState(1.5)
  const [stepover, setStepover] = useState(0.45)
  const [ops, setOps] = useState({ face: true, contour: true, drill: true })
  const [job, setJob] = useState<CamJob | null>(null)
  const [svg, setSvg] = useState('')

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

  if (!sources.length) return <Note text={tx('man_need_body')} />

  const run = () => {
    try {
      const planned = planCam(sources, {
        toolId, materialId, post, stock, stepdown, stepover, ops,
      })
      setJob(planned)
      setSvg(toolpathSvg(planned))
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
            {CAM_TOOLS.map((tool) => <option key={tool.id} value={tool.id}>{tool.name}</option>)}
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
        {job && (
          <button
            style={button}
            onClick={() => {
              const gcode = toGcode(job, post, selected?.name ?? 'SYMCAD')
              exportFile({ data: gcode.text, encoding: 'utf8', suggestedName: `${selected?.name ?? 'part'}.nc`, title: tx('man_gcode') }, 'file', { name: 'part.nc' })
              onToast(tx('man_done'))
            }}
          >{tx('man_export_gcode')}</button>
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
            style={{ border: '1px solid rgba(148,163,184,0.2)', borderRadius: 7, overflow: 'hidden', background: '#0b1220' }}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        </>
      )}
    </div>
  )
}

function FurnitureTab({ tx, exportFile, addGeometry, machine, setMachine, onToast }: TabProps) {
  const [presetId, setPresetId] = useState(FURNITURE_PRESETS[0].id)
  const [features, setFeatures] = useState<FurnitureFeature[]>(FURNITURE_PRESETS[0].features)
  const [material, setMaterial] = useState(FURNITURE_PRESETS[0].material)
  const [size, setSize] = useState({
    width: FURNITURE_PRESETS[0].width, depth: FURNITURE_PRESETS[0].depth, thickness: FURNITURE_PRESETS[0].thickness,
  })
  const [kind, setKind] = useState<FurnitureKind>('shelfPin')
  const [program, setProgram] = useState<ReturnType<typeof buildFurnitureProgram> | null>(null)
  const preset = furniturePresetById(presetId)
  const part = { ...size, material }
  const ops = useMemo(() => allFeatureOps(features, part), [features, size, material])
  const setups = useMemo(() => opsBySetup(ops), [ops])
  const materialEntry = sheetMaterialById(material)

  const loadPreset = (id: string) => {
    const next = furniturePresetById(id)
    setPresetId(id)
    setFeatures(next.features)
    setMaterial(next.material)
    setSize({ width: next.width, depth: next.depth, thickness: next.thickness })
    setProgram(null)
  }

  const setMachineField = <K extends keyof MachineSettings>(key: K, value: MachineSettings[K]) => setMachine({ ...machine, [key]: value })

  return (
    <div>
      <Note text={tx('furn_note')} />
      <Row>
        <Field text={tx('furn_preset')}>
          <select value={presetId} style={input} onChange={(event) => loadPreset(event.target.value)}>
            {FURNITURE_PRESETS.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
          </select>
        </Field>
        <Field text={tx('man_material')}>
          <select value={material} style={input} onChange={(event) => { setMaterial(event.target.value); setProgram(null) }}>
            {SHEET_MATERIALS.filter((entry) => entry.group !== 'metal').map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
          </select>
        </Field>
        <Field text={tx('man_width')}>{numberInput(size.width, (value) => setSize({ ...size, width: value }), 10)}</Field>
        <Field text={tx('man_depth')}>{numberInput(size.depth, (value) => setSize({ ...size, depth: value }), 10)}</Field>
        <Field text={tx('man_thickness')}>
          <select value={size.thickness} style={input} onChange={(event) => setSize({ ...size, thickness: Number(event.target.value) })}>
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
            setFeatures([...features, { id: `f-${Date.now()}`, kind, x: Math.round(size.width / 2), y: Math.round(size.depth / 2), count: 1 }])
            setProgram(null)
          }}
        >+ {tx('furn_add_feature')}</button>
        <button
          style={button}
          onClick={() => {
            addGeometry(`${tx(preset.labelKey.replace('ui.', ''))} ${size.width}×${size.depth}`, new BoxGeometry(size.width, size.thickness, size.depth), 'body', { name: presetId })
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
            <button key={feature.id} style={button} onClick={() => { setFeatures(features.filter((_, position) => position !== index)); setProgram(null) }}>✕</button>,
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
        <p style={{ fontSize: 11.5, color: 'var(--text-dim, #94a3b8)', margin: '6px 0 0' }}>{ops.length} {tx('furn_ops_total')}</p>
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
          style={button}
          onClick={() => {
            const result = buildFurnitureProgram(presetId, material, ops, machine)
            setProgram(result)
            onToast(result.warnings.length ? result.warnings.join(', ') : tx('man_done'))
          }}
        >{tx('furn_build')}</button>
        {program && (
          <button
            style={button}
            onClick={() => exportFile({ data: program.text, encoding: 'utf8', suggestedName: `${presetId}.nc`, title: tx('man_export_gcode') }, 'file', { name: `${presetId}.nc` })}
          >{tx('man_export_gcode')}</button>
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
          <p style={{ fontSize: 11.5, margin: '6px 0 0', color: 'var(--text-dim, #94a3b8)' }}>
            {program.setups.length} {tx('furn_setups')} · {program.toolChanges} {tx('furn_changes')} · {program.minutes} min
          </p>
        </div>
      )}
    </div>
  )
}

function LaserTab({ meshes, tx, exportFile, onToast, materialId, setMaterialId }: TabProps) {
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
  const [job, setJob] = useState<ReturnType<typeof planLaser> | null>(null)
  const [svg, setSvg] = useState('')

  const parts = useMemo(() => meshes.map((mesh) => {
    const { width, depth } = footprint(mmGeometry(mesh.geometry, unitOf(mesh)))
    return { id: mesh.id, name: mesh.name, width: Math.ceil(width), depth: Math.ceil(depth), quantity: 1, grain: false }
  }), [meshes])

  const run = () => {
    const layout = nestPro(parts, {
      ...defaultNestConfig(sheetStock(SHEET_SIZES[0], materialId, thickness)),
      kerf, gap: 8, respectGrain: false,
    })
    const shapes = layout.placements.map((placement) => ({
      outer: [
        [placement.x, placement.y],
        [placement.x + placement.width, placement.y],
        [placement.x + placement.width, placement.y + placement.depth],
        [placement.x, placement.y + placement.depth],
      ] as Array<[number, number]>,
      holes: [] as Array<Array<[number, number]>>,
    }))
    const planned = planLaser(shapes, {
      material: materialId, thickness, mode, powerPct: power, speed, passes, focus,
      kerf, tabs, tabWidth, leadIn, hatchSpacing, powerScale, post,
    })
    setJob(planned)
    setSvg(laserPreviewSvg(planned))
    if (!shapes.length) onToast(tx('man_need_body'))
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
        <button style={button} onClick={run}>{tx('laser_plan')}</button>
        {job && (
          <button style={button} onClick={() => {
            const gcode = laserGcode(job, meshes[0]?.name ?? 'laser', post)
            exportFile({ data: gcode.text, encoding: 'utf8', suggestedName: 'laser.nc', title: tx('man_gcode') }, 'file', { name: 'laser.nc' })
            onToast(tx('man_done'))
          }}>{tx('man_export_gcode')}</button>
        )}
      </Row>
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
          <div style={{ background: '#0b1220', borderRadius: 7, padding: 6 }} dangerouslySetInnerHTML={{ __html: svg }} />
        </>
      )}
    </div>
  )
}

function SettingsTab({ tx, machine, setMachine, materialId }: TabProps) {
  const material = sheetMaterialById(materialId)
  const setMachineField = <K extends keyof MachineSettings>(key: K, value: MachineSettings[K]) => setMachine({ ...machine, [key]: value })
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
      </Row>
      <div style={card}>
        <Table
          head={['T', tx('furn_tool'), 'Ø', tx('man_rpm'), tx('man_feed'), tx('settings_max_depth')]}
          rows={TOOLS.map((tool) => {
            const suggestion = cuttingSuggestion(material, tool)
            return [
              `T${tool.number}`, toolKindLabel(tool.kind, tool.diameter, tx), `${tool.diameter} mm`,
              tool.kind === 'laser' ? '—' : String(suggestion.rpm),
              tool.kind === 'laser' ? '—' : `${suggestion.feed} mm/min`,
              `${tool.maxDepth} mm`,
            ]
          })}
        />
      </div>
    </div>
  )
}

function ImportTab({ tx, addGeometry, onToast }: TabProps) {
  const [text, setText] = useState('')
  const [thickness, setThickness] = useState(2)
  const [polylines, setPolylines] = useState<Polyline2[]>([])
  const [name, setName] = useState('Import')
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
            addGeometry(name || 'Import', result.geometry, 'file', { name })
            onToast(`${tx('man_import_added')}: ${result.closed}`)
          }}
        >{tx('man_import_add')}</button>
        <span style={{ fontSize: 11.5, color: 'var(--text-dim, #94a3b8)' }}>
          {tx('man_import_contours')}: {polylines.length} · {tx('man_import_closed')}: {polylines.filter((line) => line.closed).length}
        </span>
      </Row>
      {error && <p style={{ fontSize: 12, color: '#f87171', margin: '0 0 8px' }}>{error}</p>}
      {polylines.length > 0 && (
        <div style={{ background: '#0b1220', borderRadius: 7, padding: 6 }} dangerouslySetInnerHTML={{ __html: polylinesToSvg(polylines) }} />
      )}
    </div>
  )
}

function NestingTab({ meshes, tx, exportFile, onToast, materialId, setMaterialId }: TabProps) {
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
          <span style={{ fontSize: 12, color: 'var(--text-dim, #94a3b8)' }}>{sheet.width} × {sheet.depth} mm</span>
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
            `${body.width} × ${body.depth}`,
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
        <p style={{ fontSize: 11.5, margin: '6px 0 0', color: 'var(--text-dim, #94a3b8)' }}>
          {tx('man_nest_sheets')}: {plan.sheets.length} · {tx('man_nest_util')}: {(plan.utilisation * 100).toFixed(1)} % · {plan.mass.toFixed(1)} kg · {plan.price.toFixed(2)} €
        </p>
        {plan.unplaced.length > 0 && <p style={{ fontSize: 12, color: '#f87171', margin: '4px 0 0' }}>{tx('man_nest_unplaced')}: {plan.unplaced.join(', ')}</p>}
      </div>
      {plan.placements.length > 0 && (
        <div style={card}>
          <Table
            head={[tx('man_sheet'), tx('man_name'), 'X', 'Y', tx('man_rotated'), tx('nest_banding')]}
            rows={plan.placements.map((placement) => [
              String(placement.sheet + 1), placement.name,
              placement.x.toFixed(1), placement.y.toFixed(1),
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
              `#${entry.index + 1}`, `${offcut.x} / ${offcut.y}`, `${offcut.width} × ${offcut.depth}`,
            ]))}
          />
        </div>
      )}
      <Row>
        <button style={button} onClick={() => {
          exportFile({ data: nestProDxf(plan, config), encoding: 'utf8', suggestedName: 'nesting.dxf', title: 'DXF' }, 'file', { name: 'nesting.dxf' })
          onToast(tx('man_done'))
        }}>{tx('man_export_dxf')}</button>
        <button style={button} onClick={() => {
          exportFile({ data: nestProSvg(plan, config), encoding: 'utf8', suggestedName: 'nesting.svg', title: 'SVG' }, 'file', { name: 'nesting.svg' })
        }}>{tx('man_export_svg')}</button>
        <button style={button} onClick={() => {
          exportFile({ data: cutListCsv(plan, config), encoding: 'utf8', suggestedName: 'cut-list.csv', title: tx('nest_cut_list') }, 'file', { name: 'cut-list.csv' })
          onToast(tx('man_done'))
        }}>{tx('nest_cut_list')}</button>
      </Row>
      <div style={{ background: '#0b1220', borderRadius: 7, padding: 6 }} dangerouslySetInnerHTML={{ __html: nestProSvg(plan, config) }} />
    </div>
  )
}

function SheetTab({ tx, exportFile, onToast }: TabProps) {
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
      <div style={{ background: '#0b1220', borderRadius: 7, padding: 6 }} dangerouslySetInnerHTML={{ __html: flatPatternSvg(pattern) }} />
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
          onClick={() => setMates([...mates, { id: `mate-${mates.length + 1}`, kind, a, b, axis, value }])}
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

  if (!meshes.length) return <Note text={tx('man_need_body')} />

  const csv = [
    ['Pos', 'Name', 'Material', 'Qty', 'Mass kg', 'Total kg'].join(';'),
    ...lines.map((line) => [line.position, line.name, line.material, line.quantity, line.massKg, line.totalMass].join(';')),
  ].join('\n')

  return (
    <div>
      <Note text={tx('man_bom_note')} />
      <div style={card}>
        <Table
          head={[tx('man_name'), tx('man_material'), tx('man_qty'), tx('man_mass')]}
          rows={meshes.map((mesh) => [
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
            ? <p style={{ fontSize: 12, color: '#4ade80', margin: 0 }}>{tx('man_clash_none')}</p>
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
          {!changes.length && <p style={{ fontSize: 12, color: '#4ade80', margin: 0 }}>{tx('man_no_changes')}</p>}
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
              {(['down', 'up', 'x', 'z'] as const).map((direction) => <option key={direction} value={direction}>{direction}</option>)}
            </select>,
            <select
              key={`${entry.id}-fix`}
              value={entry.fixture}
              style={input}
              onChange={(event) => setCases(cases.map((item, position) => position === index ? { ...item, fixture: event.target.value as NonNullable<FeaOptions['fixture']> } : item))}
            >
              {(['bottom', 'left', 'right'] as const).map((fixture) => <option key={fixture} value={fixture}>{fixture}</option>)}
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
          <span style={{ fontSize: 11.5, color: check.ok ? '#4ade80' : '#f87171' }}>
            {check.ok ? '✓' : `${tx('man_failed')}: ${check.message}`}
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
