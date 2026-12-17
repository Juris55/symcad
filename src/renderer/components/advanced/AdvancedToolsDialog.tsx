import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { BufferGeometry } from 'three'
import type { ImportedMesh } from '../../store/useToolStore'
import type { FeatureOp } from '../../features/geometry/featureTree'
import { solvePoses, type Joint, type JointKind, type Axis } from '../../features/assembly/kinematics'
import { buildDrawingSheet, bomToCsv, drawingToDxf, drawingToPdf, drawingToSvg, type BomCsvHeaders, type RevisionRow } from '../../features/drawings/technical'
import { FEA_MATERIALS, analyzeStatic, type FeaResult } from '../../features/analysis/fea'
import { FASTENER_STANDARDS, fastenerById, fastenerGeometry, fastenerLabel, fastenersOf } from '../../features/geometry/fasteners'
import { HOLE_LETTERS, IT_GRADES, SHAFT_LETTERS, fitResult, recommendedFits } from '../../features/geometry/fits'
import { EXAMPLE_SCRIPT, runScript, type ScriptResult } from '../../features/scripting/scripting'
import { LocalHistory, compareSnapshotChanges, summarizeDocument, type SnapshotChange } from '../../features/versioning/localHistory'
import { designTableCsv, newConfiguration, parseDesignTableCsv, type PartConfiguration } from '../../features/geometry/configurations'
import { adaptFeatureTree, baseDimensions, repairFeatureTree } from '../../features/geometry/stableFeatures'
import { buildGeneratedPart } from '../../features/geometry/standardParts'
import { buildErgonomicHandle } from '../../features/geometry/surfacing'
import { ASSISTANT_SUGGESTIONS, runAssistantCommand } from '../../features/ai/assistantCommands'

/** Millimetres per scene unit, matching the rest of the renderer. */
const MM = 25

/**
 * Millimetres per geometry unit. A sketch solid is stored at 1/25 mm while a
 * generated or imported body is authored in millimetres, so the same factor
 * the rest of the renderer uses (`meshUnit` in App) has to be applied before a
 * body is exported, drawn or analysed.
 */
function millimetresPerUnit(mesh: ImportedMesh): number {
  return mesh.sketchSource || mesh.labelKey?.startsWith('ui.sk_op_') ? MM : 1
}

export interface AdvancedExportRequest {
  data: string
  encoding: 'utf8' | 'base64'
  suggestedName: string
  title: string
}

export interface AdvancedPose {
  id: string
  rotation: [number, number, number]
  position: [number, number, number]
}

export interface AdvancedToolsDialogProps {
  meshes: ImportedMesh[]
  selectedId?: string
  getDocumentContents: () => string
  documentName: string
  onClose: () => void
  onAddGeometry: (name: string, geometry: BufferGeometry) => void
  onApplyOperations: (meshId: string, ops: FeatureOp[]) => void
  onRestoreDocument: (contents: string) => void
  onPose: (poses: AdvancedPose[]) => void
  onExport: (request: AdvancedExportRequest) => void
  onImportExchange: (kind: 'step' | 'iges') => void
  onToast: (message: string) => void
  configurations: PartConfiguration[]
  onSaveConfigurations: (configurations: PartConfiguration[]) => void
  onApplyConfiguration: (meshId: string, configuration: PartConfiguration) => void
  initialTab?: string
}

type TabKey =
  | 'exchange' | 'drawings' | 'kinematics' | 'fea' | 'standards' | 'fits'
  | 'ai' | 'config' | 'surface' | 'script' | 'history' | 'tnp'

const TABS: TabKey[] = [
  'exchange', 'drawings', 'kinematics', 'fea', 'standards', 'fits',
  'ai', 'config', 'surface', 'script', 'history', 'tnp',
]

const label = { fontSize: 12, color: 'var(--text-dim)', display: 'block', marginBottom: 3 } as const
const input = {
  width: '100%', padding: '5px 7px', fontSize: 12, borderRadius: 5,
  border: '1px solid var(--border)', background: 'var(--field-bg)', color: 'var(--text)',
} as const
const button = {
  padding: '5px 10px', fontSize: 12, borderRadius: 5, cursor: 'pointer',
  border: '1px solid var(--border)', background: 'var(--accent-soft)', color: 'inherit',
} as const
const cell = { padding: '3px 6px', borderBottom: '1px solid var(--border)', fontSize: 12 } as const

function Row({ children }: { children: React.ReactNode }) {
  return <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 8 }}>{children}</div>
}

function Field({ text, children }: { text: string; children: React.ReactNode }) {
  return <div style={{ minWidth: 96, flex: '0 0 auto' }}><span style={label}>{text}</span>{children}</div>
}

/** Rebuild the sheet once typing stops, not on every keystroke. */
function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

function Note({ text }: { text: string }) {
  return <p style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-dim)', margin: '0 0 10px' }}>{text}</p>
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index])
  return btoa(binary)
}

function mmGeometry(geometry: BufferGeometry, perUnit = 1): BufferGeometry {
  const clone = geometry.clone()
  if (perUnit !== 1) clone.scale(perUnit, perUnit, perUnit)
  return clone
}

export default function AdvancedToolsDialog(props: AdvancedToolsDialogProps) {
  const { t } = useTranslation()
  const [tab, setTab] = useState<TabKey>((props.initialTab as TabKey) ?? 'exchange')
  const tx = (key: string) => t(`ui.${key}`, { defaultValue: key })

  return (
    <div
      role="dialog"
      aria-label={tx('adv_title')}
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
          <strong style={{ fontSize: 14 }}>{tx('adv_title')}</strong>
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
            >{tx(`adv_tab_${entry}`)}</button>
          ))}
        </nav>
        <div data-adv-pane={tab} style={{ flex: 1, overflow: 'auto', padding: 14 }}>
          {tab === 'exchange' && <ExchangeTab {...props} />}
          {tab === 'drawings' && <DrawingsTab {...props} />}
          {tab === 'kinematics' && <KinematicsTab {...props} />}
          {tab === 'fea' && <FeaTab {...props} />}
          {tab === 'standards' && <StandardsTab {...props} />}
          {tab === 'fits' && <FitsTab {...props} />}
          {tab === 'ai' && <AiTab {...props} />}
          {tab === 'config' && <ConfigTab {...props} />}
          {tab === 'surface' && <SurfaceTab {...props} />}
          {tab === 'script' && <ScriptTab {...props} />}
          {tab === 'history' && <HistoryTab {...props} />}
          {tab === 'tnp' && <TnpTab {...props} />}
        </div>
      </div>
    </div>
  )
}

/** Scene meshes baked to millimetres, as the exchange writers expect them. */
export function exchangeMeshesOf(meshes: ImportedMesh[]) {
  return meshes.map((mesh) => ({ name: mesh.name, geometry: mmGeometry(mesh.geometry, millimetresPerUnit(mesh)) }))
}

function ExchangeTab({ meshes, onExport, onImportExchange, onToast }: AdvancedToolsDialogProps) {
  const { t } = useTranslation()
  const tx = (key: string) => t(`ui.${key}`, { defaultValue: key })
  const run = async (kind: 'step' | 'iges') => {
    try {
      const { exportStep } = await import('../../features/exchange/step')
      const { exportIges } = await import('../../features/exchange/iges')
      const list = exchangeMeshesOf(meshes)
      if (!list.length) { onToast(tx('adv_need_body')); return }
      const text = kind === 'step' ? exportStep(list, { name: 'SymCad' }) : exportIges(list, { name: 'SymCad' })
      onExport({
        data: text,
        encoding: 'utf8',
        suggestedName: `symcad.${kind === 'step' ? 'step' : 'iges'}`,
        title: tx(kind === 'step' ? 'adv_export_step' : 'adv_export_iges'),
      })
      onToast(tx('adv_export_done'))
    } catch (error) {
      console.error('SymCad exchange export failed', error)
      onToast(`${tx('adv_export_failed')}: ${error instanceof Error ? error.message : ''}`)
    }
  }
  return (
    <div>
      <Note text={tx('adv_export_step_note')} />
      <Row>
        <button style={button} onClick={() => void run('step')}>{tx('adv_export_step')}</button>
        <button style={button} onClick={() => void run('iges')}>{tx('adv_export_iges')}</button>
        <button style={button} onClick={() => onImportExchange('step')}>{tx('adv_import_step')}</button>
        <button style={button} onClick={() => onImportExchange('iges')}>{tx('adv_import_iges')}</button>
      </Row>
      <Note text={tx('adv_export_iges_note')} />
      <p style={{ fontSize: 12 }}>{meshes.length} · {tx('adv_draw_parts')}</p>
    </div>
  )
}

function DrawingsTab({ meshes, onExport, onToast }: AdvancedToolsDialogProps) {
  const { t, i18n } = useTranslation()
  const tx = (key: string) => t(`ui.${key}`, { defaultValue: key })
  const [author, setAuthor] = useState('SymCad')
  const [title, setTitle] = useState('SymCad')
  const [number, setNumber] = useState('SC-001')
  const [paper, setPaper] = useState<'A4' | 'A3'>('A3')
  const [projection, setProjection] = useState<'first' | 'third'>('first')
  const [scale, setScale] = useState(1)
  const [sections, setSections] = useState(true)
  const [dimensions, setDimensions] = useState(true)
  const [bom, setBom] = useState(true)
  const [welding, setWelding] = useState(false)
  const [roughness, setRoughness] = useState(3.2)
  const [toleranceClass, setToleranceClass] = useState<'f' | 'm' | 'c' | 'v'>('m')
  const [revisions, setRevisions] = useState<RevisionRow[]>([
    { rev: 'A', date: new Date().toISOString().slice(0, 10), description: '', author: 'SymCad' },
  ])

  const drawingRevisions = useDebouncedValue(revisions)
  const sheet = useMemo(() => {
    if (!meshes.length) return null
    const labels = {
      front: tx('adv_draw_front'), top: tx('adv_draw_top'), right: tx('adv_draw_right'),
      section: tx('adv_draw_section'), scale: tx('adv_draw_scale'), number: tx('adv_draw_number'),
      position: tx('adv_draw_position'), name: tx('adv_draw_name'), material: tx('adv_draw_material'),
      quantity: tx('adv_draw_quantity'), mass: tx('adv_draw_mass'),
      generalTolerance: tx('adv_draw_tolerance'), weld: tx('adv_draw_welding'),
      revision: tx('adv_draw_rev'), date: tx('adv_draw_date'), description: tx('adv_draw_description'), by: tx('adv_draw_by'),
    }
    try {
      return buildDrawingSheet(
        meshes.map((mesh) => ({ name: mesh.name, geometry: mmGeometry(mesh.geometry, millimetresPerUnit(mesh)), material: '—' })),
        {
          title, drawingNumber: number, paper, projection, scale, sections, dimensions, bom,
          roughness, toleranceClass, welding, author: author.trim() || 'SymCad', labels,
          revisions: drawingRevisions.filter((row) => row.description.trim() || row.rev.trim()),
        },
      )
    } catch (error) {
      console.error('SymCad drawing failed', error)
      return null
    }
  }, [meshes, title, number, paper, projection, scale, sections, dimensions, bom, roughness, toleranceClass, welding, author, drawingRevisions, t])

  const svg = useMemo(() => (sheet ? drawingToSvg(sheet) : ''), [sheet])

  const exportAs = (kind: 'pdf' | 'dxf' | 'csv') => {
    if (!sheet) { onToast(tx('adv_need_body')); return }
    if (kind === 'pdf') {
      onExport({ data: toBase64(drawingToPdf(sheet)), encoding: 'base64', suggestedName: `${number || 'drawing'}.pdf`, title: tx('adv_draw_export_pdf') })
    } else if (kind === 'dxf') {
      onExport({ data: drawingToDxf(sheet), encoding: 'utf8', suggestedName: `${number || 'drawing'}.dxf`, title: tx('adv_draw_export_dxf') })
    } else {
      const headers: BomCsvHeaders = {
        position: tx('adv_draw_position'), name: tx('adv_draw_name'), material: tx('adv_draw_material'),
        quantity: tx('adv_draw_quantity'), mass: tx('adv_draw_mass'),
      }
      const decimal = i18n.language === 'en' ? '.' : ','
      onExport({ data: bomToCsv(sheet.bom, headers, decimal), encoding: 'utf8', suggestedName: `${number || 'bom'}-bom.csv`, title: tx('adv_draw_export_csv') })
    }
    onToast(tx('adv_export_done'))
  }

  return (
    <div>
      <Note text={tx('adv_draw_help')} />
      <Row>
        <Field text={tx('adv_draw_title')}><input style={input} value={title} onChange={(event) => setTitle(event.target.value)} /></Field>
        <Field text={tx('adv_draw_author')}><input style={{ ...input, width: 150 }} value={author} onChange={(event) => setAuthor(event.target.value)} /></Field>
        <Field text={tx('adv_draw_number')}><input style={{ ...input, width: 110 }} value={number} onChange={(event) => setNumber(event.target.value)} /></Field>
        <Field text={tx('adv_draw_paper')}>
          <select style={input} value={paper} onChange={(event) => setPaper(event.target.value as 'A4' | 'A3')}>
            <option value="A4">A4</option><option value="A3">A3</option>
          </select>
        </Field>
        <Field text={tx('adv_draw_scale')}>
          <select style={input} value={scale} onChange={(event) => setScale(Number(event.target.value))}>
            {[1, 2, 2.5, 5, 10].map((value) => <option key={value} value={value}>{`${value}:1`}</option>)}
            {[0.5, 0.25].map((value) => <option key={value} value={value}>{`1:${1 / value}`}</option>)}
          </select>
        </Field>
        <Field text={tx('adv_draw_tolerance')}>
          <select style={input} value={toleranceClass} onChange={(event) => setToleranceClass(event.target.value as 'f' | 'm' | 'c' | 'v')}>
            {['f', 'm', 'c', 'v'].map((value) => <option key={value} value={value}>{`ISO 2768-${value}`}</option>)}
          </select>
        </Field>
      </Row>
      <Row>
        <label style={{ fontSize: 12 }}><input type="checkbox" checked={sections} onChange={(event) => setSections(event.target.checked)} /> {tx('adv_draw_sections')}</label>
        <label style={{ fontSize: 12 }}><input type="checkbox" checked={dimensions} onChange={(event) => setDimensions(event.target.checked)} /> {tx('adv_draw_dimensions')}</label>
        <label style={{ fontSize: 12 }}><input type="checkbox" checked={bom} onChange={(event) => setBom(event.target.checked)} /> {tx('adv_draw_bom')}</label>
        <label style={{ fontSize: 12 }}><input type="checkbox" checked={welding} onChange={(event) => setWelding(event.target.checked)} /> {tx('adv_draw_welding')}</label>
        <Field text={tx('adv_draw_roughness')}>
          <select style={{ ...input, width: 90 }} value={roughness} onChange={(event) => setRoughness(Number(event.target.value))}>
            {[0.8, 1.6, 3.2, 6.3, 12.5].map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </Field>
        <Field text={tx('adv_draw_projection')}>
          <select style={input} value={projection} onChange={(event) => setProjection(event.target.value as 'first' | 'third')}>
            <option value="first">ISO-E</option><option value="third">ISO-A</option>
          </select>
        </Field>
      </Row>
      <div style={{ marginBottom: 10 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          {revisions.map((row, index) => (
            <div key={index} style={{ display: 'flex', gap: 4, alignItems: 'flex-end', padding: '4px 6px', border: '1px solid var(--border)', borderRadius: 6 }}>
              <Field text={tx('adv_draw_rev')}>
                <input style={{ ...input, width: 56 }} value={row.rev} onChange={(event) => setRevisions(revisions.map((entry, position) => position === index ? { ...entry, rev: event.target.value } : entry))} />
              </Field>
              <Field text={tx('adv_draw_date')}>
                <input style={{ ...input, width: 110 }} value={row.date} onChange={(event) => setRevisions(revisions.map((entry, position) => position === index ? { ...entry, date: event.target.value } : entry))} />
              </Field>
              <Field text={tx('adv_draw_description')}>
                <input style={{ ...input, width: 190 }} value={row.description} onChange={(event) => setRevisions(revisions.map((entry, position) => position === index ? { ...entry, description: event.target.value } : entry))} />
              </Field>
              <Field text={tx('adv_draw_by')}>
                <input style={{ ...input, width: 90 }} value={row.author} onChange={(event) => setRevisions(revisions.map((entry, position) => position === index ? { ...entry, author: event.target.value } : entry))} />
              </Field>
              <button style={button} title={tx('adv_delete')} aria-label={tx('adv_delete')} onClick={() => setRevisions(revisions.filter((_, position) => position !== index))}>✕</button>
            </div>
          ))}
          <button
            style={button}
            onClick={() => setRevisions([...revisions, { rev: String.fromCharCode(65 + revisions.length), date: new Date().toISOString().slice(0, 10), description: '', author: 'SymCad' }])}
          >+ {tx('adv_draw_rev')}</button>
        </div>
      </div>
      <Row>
        <button style={button} onClick={() => exportAs('pdf')}>{tx('adv_draw_export_pdf')}</button>
        <button style={button} onClick={() => exportAs('dxf')}>{tx('adv_draw_export_dxf')}</button>
        <button style={button} onClick={() => exportAs('csv')}>{tx('adv_draw_export_csv')}</button>
      </Row>
      {svg
        ? <div style={{ border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden', background: 'white' }} dangerouslySetInnerHTML={{ __html: svg }} />
        : <p style={{ fontSize: 12 }}>{tx('adv_need_body')}</p>}
    </div>
  )
}

function KinematicsTab({ meshes, selectedId, onPose, onToast }: AdvancedToolsDialogProps) {
  const { t } = useTranslation()
  const tx = (key: string) => t(`ui.${key}`, { defaultValue: key })
  const [joints, setJoints] = useState<Joint[]>([])
  const [driverId, setDriverId] = useState(selectedId ?? meshes[0]?.id ?? '')
  const [drivenId, setDrivenId] = useState(meshes[1]?.id ?? '')
  const [kind, setKind] = useState<JointKind>('revolute')
  const [axis, setAxis] = useState<Axis>('y')
  const [speed, setSpeed] = useState(45)
  const [ratio, setRatio] = useState(1)
  const [min, setMin] = useState(-180)
  const [max, setMax] = useState(180)
  const [playing, setPlaying] = useState(false)
  const [elapsedReadout, setElapsedReadout] = useState(0)
  const lastReadout = useRef(0)
  // The animation must keep one start time and one base pose while it plays.
  // Updating the pose changes the meshes prop and re-creates the onPose
  // callback; depending on those in the effect would restart the clock every
  // frame and freeze the mechanism. The refs carry the latest data instead.
  const meshesRef = useRef(meshes)
  meshesRef.current = meshes
  const onPoseRef = useRef(onPose)
  onPoseRef.current = onPose
  const jointsRef = useRef(joints)
  jointsRef.current = joints
  const baseRef = useRef<Record<string, { rotation: [number, number, number]; position: [number, number, number] }> | null>(null)
  const initialPoseRef = useRef<Array<{ id: string; rotation: [number, number, number]; position: [number, number, number] }> | null>(null)

  useEffect(() => {
    if (!playing) return undefined
    if (!baseRef.current) {
      const base: Record<string, { rotation: [number, number, number]; position: [number, number, number] }> = {}
      for (const mesh of meshesRef.current) {
        base[mesh.id] = {
          rotation: [mesh.rotation[0], mesh.rotation[1], mesh.rotation[2]],
          position: [mesh.position[0], mesh.position[1], mesh.position[2]],
        }
      }
      baseRef.current = base
      if (!initialPoseRef.current) {
        initialPoseRef.current = Object.entries(base).map(([id, pose]) => ({
          id,
          rotation: [pose.rotation[0], pose.rotation[1], pose.rotation[2]],
          position: [pose.position[0], pose.position[1], pose.position[2]],
        }))
      }
    }
    let raf = 0
    const start = performance.now()
    const tick = () => {
      const elapsed = (performance.now() - start) / 1000
      onPoseRef.current([...solvePoses(jointsRef.current, baseRef.current ?? {}, elapsed).values()])
      if (elapsed - lastReadout.current >= 0.1) {
        lastReadout.current = elapsed
        setElapsedReadout(elapsed)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); baseRef.current = null }
  }, [playing])

  const resetPose = () => {
    setPlaying(false)
    lastReadout.current = 0
    setElapsedReadout(0)
    if (initialPoseRef.current) {
      onPoseRef.current(initialPoseRef.current.map((pose) => ({
        id: pose.id,
        rotation: [pose.rotation[0], pose.rotation[1], pose.rotation[2]],
        position: [pose.position[0], pose.position[1], pose.position[2]],
      })))
      initialPoseRef.current = null
    }
  }

  const addJoint = () => {
    if (!driverId || !drivenId || driverId === drivenId) { onToast(tx('adv_kin_need_two')); return }
    setJoints((list) => [...list, {
      id: `joint-${Date.now().toString(36)}-${list.length}`,
      kind, driverId, drivenId, axis, speed, ratio, min, max, phase: 0,
    }])
    onToast(tx('adv_kin_add'))
  }

  return (
    <div>
      <Note text={tx('adv_kin_help')} />
      <Row>
        <Field text={tx('adv_kin_driver')}>
          <select style={input} value={driverId} onChange={(event) => setDriverId(event.target.value)}>
            {meshes.map((mesh) => <option key={mesh.id} value={mesh.id}>{mesh.name}</option>)}
          </select>
        </Field>
        <Field text={tx('adv_kin_driven')}>
          <select style={input} value={drivenId} onChange={(event) => setDrivenId(event.target.value)}>
            {meshes.map((mesh) => <option key={mesh.id} value={mesh.id}>{mesh.name}</option>)}
          </select>
        </Field>
        <Field text={tx('adv_kin_kind')}>
          <select style={input} value={kind} onChange={(event) => setKind(event.target.value as JointKind)}>
            {(['revolute', 'prismatic', 'gear', 'rack'] as JointKind[]).map((value) => (
              <option key={value} value={value}>{tx(`adv_kin_${value}`)}</option>
            ))}
          </select>
        </Field>
        <Field text={tx('adv_kin_axis')}>
          <select style={input} value={axis} onChange={(event) => setAxis(event.target.value as Axis)}>
            {(['x', 'y', 'z'] as Axis[]).map((value) => <option key={value} value={value}>{value.toUpperCase()}</option>)}
          </select>
        </Field>
      </Row>
      <Row>
        <Field text={tx('adv_kin_speed')}><input style={{ ...input, width: 90 }} type="number" value={speed} onChange={(event) => setSpeed(Number(event.target.value))} /></Field>
        <Field text={tx('adv_kin_ratio')}><input style={{ ...input, width: 80 }} type="number" step="0.1" value={ratio} onChange={(event) => setRatio(Number(event.target.value))} /></Field>
        <Field text={tx('man_min')}><input style={{ ...input, width: 80 }} type="number" value={min} onChange={(event) => setMin(Number(event.target.value))} /></Field>
        <Field text={tx('man_max')}><input style={{ ...input, width: 80 }} type="number" value={max} onChange={(event) => setMax(Number(event.target.value))} /></Field>
        <button style={button} onClick={addJoint}>{tx('adv_kin_add')}</button>
        <button style={button} onClick={() => setPlaying((value) => !value)}>{playing ? tx('adv_kin_stop') : tx('adv_kin_play')}</button>
        <button style={button} onClick={resetPose}>{tx('adv_kin_reset')}</button>
        <span data-kin-time style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>{tx('adv_kin_time')}: {elapsedReadout.toFixed(1)} s</span>
      </Row>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr><th style={cell}>{tx('adv_kin_joints')}</th><th style={cell}>{tx('adv_kin_kind')}</th><th style={cell}>{tx('adv_kin_ratio')}</th><th style={cell} /></tr></thead>
        <tbody>
          {joints.map((joint) => (
            <tr key={joint.id}>
              <td style={cell}>{meshes.find((mesh) => mesh.id === joint.driverId)?.name} → {meshes.find((mesh) => mesh.id === joint.drivenId)?.name}</td>
              <td style={cell}>{tx(`adv_kin_${joint.kind}`)}</td>
              <td style={cell}>{joint.ratio}</td>
              <td style={cell}>
                <button style={button} onClick={() => setJoints((list) => list.filter((entry) => entry.id !== joint.id))}>{tx('adv_delete')}</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {ratio > 0 && kind === 'gear' ? <Note text={`${tx('adv_kin_ratio')}: 1:${(1 / (ratio || 1)).toFixed(2)}`} /> : null}
    </div>
  )
}

function FeaTab({ meshes, selectedId, onToast }: AdvancedToolsDialogProps) {
  const { t } = useTranslation()
  const tx = (key: string) => t(`ui.${key}`, { defaultValue: key })
  const [meshId, setMeshId] = useState(selectedId ?? meshes[0]?.id ?? '')
  const [force, setForce] = useState(500)
  const [direction, setDirection] = useState<'down' | 'up' | 'x' | 'z'>('down')
  const [fixture, setFixture] = useState<'bottom' | 'left' | 'right'>('bottom')
  const [material, setMaterial] = useState('steel')
  const [resolution, setResolution] = useState(10)
  const [result, setResult] = useState<FeaResult | null>(null)
  const [busy, setBusy] = useState(false)

  const run = () => {
    const mesh = meshes.find((entry) => entry.id === meshId)
    if (!mesh) { onToast(tx('adv_fea_selection')); return }
    if (!Number.isFinite(force) || force <= 0) { onToast(tx('adv_fea_invalid')); return }
    const safeResolution = Math.min(16, Math.max(6, Math.round(Number.isFinite(resolution) ? resolution : 10)))
    if (safeResolution !== resolution) setResolution(safeResolution)
    setBusy(true)
    window.setTimeout(() => {
      try {
        setResult(analyzeStatic(mmGeometry(mesh.geometry, millimetresPerUnit(mesh)), { force, direction, fixture, material, resolution: safeResolution }))
      } catch (error) {
        console.error('SymCad FEA failed', error)
        const thin = error instanceof Error && (error as { code?: string }).code === 'too-thin'
        onToast(`${tx('adv_fea_failed')}: ${thin ? tx('adv_fea_thin') : error instanceof Error ? error.message : ''}`)
      } finally {
        setBusy(false)
      }
    }, 30)
  }

  return (
    <div>
      <Note text={tx('adv_fea_help')} />
      <Row>
        <Field text={tx('adv_fea_body')}>
          <select style={input} value={meshId} onChange={(event) => setMeshId(event.target.value)}>
            {meshes.map((mesh) => <option key={mesh.id} value={mesh.id}>{mesh.name}</option>)}
          </select>
        </Field>
        <Field text={tx('adv_fea_force')}><input style={{ ...input, width: 100 }} type="number" value={force} onChange={(event) => setForce(Number(event.target.value))} /></Field>
        <Field text={tx('adv_fea_direction')}>
          <select style={input} value={direction} onChange={(event) => setDirection(event.target.value as 'down' | 'up' | 'x' | 'z')}>
            {(['down', 'up', 'x', 'z'] as const).map((value) => (
              <option key={value} value={value}>{tx(value === 'down' ? 'adv_fea_down' : value === 'up' ? 'adv_fea_up' : value === 'x' ? 'adv_fea_x' : 'adv_fea_z')}</option>
            ))}
          </select>
        </Field>
        <Field text={tx('adv_fea_fixture')}>
          <select style={input} value={fixture} onChange={(event) => setFixture(event.target.value as 'bottom' | 'left' | 'right')}>
            {(['bottom', 'left', 'right'] as const).map((value) => (
              <option key={value} value={value}>{tx(`adv_fea_${value}`)}</option>
            ))}
          </select>
        </Field>
        <Field text={tx('adv_fea_material')}>
          <select style={input} value={material} onChange={(event) => setMaterial(event.target.value)}>
            {FEA_MATERIALS.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
          </select>
        </Field>
        <Field text={tx('adv_fea_resolution')}>
          <input style={{ ...input, width: 70 }} type="number" min={6} max={16} value={resolution} onChange={(event) => setResolution(Number(event.target.value))} />
        </Field>
        <button style={button} disabled={busy} onClick={run}>{busy ? tx('adv_fea_running') : tx('adv_fea_run')}</button>
      </Row>
      {result ? (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <tbody>
            {[
              [tx('adv_fea_max_stress'), `${result.maxStress.toFixed(1)} MPa`],
              [tx('adv_fea_max_displacement'), `${result.maxDisplacement.toFixed(3)} mm`],
              [tx('adv_fea_safety'), result.safetyFactor.toFixed(2)],
              [tx('adv_fea_elements'), `${result.elements} / ${result.nodes}`],
              [tx('adv_fea_mass'), `${result.massKg.toFixed(3)} kg`],
            ].map(([name, value]) => (
              <tr key={name}><td style={cell}>{name}</td><td style={{ ...cell, fontWeight: 600 }}>{value}</td></tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {result && result.hotspots.length ? (
        <Note text={tx('adv_fea_hotspot') + ': ' + result.hotspots.slice(0, 3).map((spot) => spot.stress.toFixed(0) + ' MPa').join(', ')} />
      ) : null}
    </div>
  )
}

function StandardsTab({ onAddGeometry, onToast }: AdvancedToolsDialogProps) {
  const { t } = useTranslation()
  const tx = (key: string) => t(`ui.${key}`, { defaultValue: key })
  const [standard, setStandard] = useState(FASTENER_STANDARDS[0]?.standard ?? 'ISO 4762')
  const sizes = useMemo(() => fastenersOf(standard), [standard])
  const [specId, setSpecId] = useState(sizes[0]?.id ?? '')

  useEffect(() => setSpecId(fastenersOf(standard)[0]?.id ?? ''), [standard])

  const insert = () => {
    const spec = fastenerById(specId)
    if (!spec) { onToast(tx('adv_std_count')); return }
    // Catalogue geometry is modelled in millimetres, like every other
    // generated body in the scene, so it is added without a 1/25 shrink.
    onAddGeometry(fastenerLabel(spec), fastenerGeometry(spec))
    onToast(tx('adv_std_insert'))
  }

  return (
    <div>
      <Row>
        <Field text={tx('adv_std_category')}>
          <select style={{ ...input, minWidth: 260 }} value={standard} onChange={(event) => setStandard(event.target.value)}>
            {FASTENER_STANDARDS.map((entry) => <option key={entry.key} value={entry.standard}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
          </select>
        </Field>
        <Field text={tx('adv_std_size')}>
          <select style={input} value={specId} onChange={(event) => setSpecId(event.target.value)}>
            {sizes.map((spec) => <option key={spec.id} value={spec.id}>{spec.designation}</option>)}
          </select>
        </Field>
        <button style={button} onClick={insert}>{tx('adv_std_insert')}</button>
      </Row>
      <p style={{ fontSize: 12 }}>{tx('adv_std_count')}: {sizes.length} · {standard}</p>
    </div>
  )
}

function FitsTab({ onToast }: AdvancedToolsDialogProps) {
  const { t } = useTranslation()
  const tx = (key: string) => t(`ui.${key}`, { defaultValue: key })
  const [nominal, setNominal] = useState(20)
  const [hole, setHole] = useState('H7')
  const [shaft, setShaft] = useState('g6')
  const result = useMemo(() => fitResult(nominal, hole, shaft), [nominal, hole, shaft])
  const recommendations = useMemo(() => recommendedFits(nominal), [nominal])

  const copy = async (designation: string) => {
    try {
      if (!navigator.clipboard) throw new Error('clipboard unavailable')
      await navigator.clipboard.writeText(designation)
      onToast(`${tx('adv_fit_applied')}: ${designation}`)
    } catch {
      onToast(tx('adv_copy_failed'))
    }
  }

  return (
    <div>
      <Note text={tx('adv_fit_hint')} />
      <Row>
        <Field text={tx('adv_fit_nominal')}><input style={{ ...input, width: 100 }} type="number" min={1} max={500} value={nominal} onChange={(event) => {
          const value = Number(event.target.value)
          if (Number.isFinite(value)) setNominal(Math.min(500, Math.max(1, value)))
        }} /></Field>
        <Field text={tx('adv_fit_hole')}>
          <select style={input} value={hole} onChange={(event) => setHole(event.target.value)}>
            {HOLE_LETTERS.flatMap((letter) => IT_GRADES.map((grade) => `${letter}${grade}`)).map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </Field>
        <Field text={tx('adv_fit_shaft')}>
          <select style={input} value={shaft} onChange={(event) => setShaft(event.target.value)}>
            {SHAFT_LETTERS.flatMap((letter) => IT_GRADES.map((grade) => `${letter}${grade}`)).map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </Field>
      </Row>
      {result ? (
        <>
          <p style={{ fontSize: 12.5 }}>
            <strong>{result.designation}</strong> · {tx(`adv_fit_${result.kind}`)} · {result.minClearance.toFixed(3)} … {result.maxClearance.toFixed(3)} mm
          </p>
          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 10 }}>
            <thead><tr><th style={cell}>{tx('adv_fit_limits')}</th><th style={cell}>{tx('man_min')}</th><th style={cell}>{tx('man_max')}</th><th style={cell}>{tx('adv_fit_hole')}/{tx('adv_fit_shaft')}</th></tr></thead>
            <tbody>
              <tr><td style={cell}>{tx('adv_fit_hole')} {result.hole.designation}</td><td style={cell}>{result.hole.lower}</td><td style={cell}>{result.hole.upper}</td><td style={cell}>{result.hole.tolerance.toFixed(3)}</td></tr>
              <tr><td style={cell}>{tx('adv_fit_shaft')} {result.shaft.designation}</td><td style={cell}>{result.shaft.lower}</td><td style={cell}>{result.shaft.upper}</td><td style={cell}>{result.shaft.tolerance.toFixed(3)}</td></tr>
            </tbody>
          </table>
        </>
      ) : <p style={{ fontSize: 12 }}>—</p>}
      <strong style={{ fontSize: 12.5 }}>{tx('adv_fit_recommendations')}</strong>
      <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 6 }}>
        <tbody>
          {recommendations.map((entry) => (
            <tr key={`${entry.hole}/${entry.shaft}`}>
              <td style={cell}>{tx(entry.useKey.replace('ui.', ''))}</td>
              <td style={cell}>{entry.hole}/{entry.shaft}</td>
              <td style={cell}>{entry.result.minClearance.toFixed(3)} … {entry.result.maxClearance.toFixed(3)} mm</td>
              <td style={cell}>{tx(`adv_fit_${entry.result.kind}`)}</td>
              <td style={cell}><button style={button} onClick={() => void copy(`${entry.hole}/${entry.shaft}`)}>{tx('adv_fit_apply')}</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function AiTab({ meshes, selectedId, onAddGeometry, onApplyOperations, onPose, onToast }: AdvancedToolsDialogProps) {
  const { t } = useTranslation()
  const tx = (key: string) => t(`ui.${key}`, { defaultValue: key })
  const [text, setText] = useState('')
  const [log, setLog] = useState<string[]>([])

  const run = () => {
    if (!text.trim()) { onToast(tx('adv_ai_empty')); return }
    const result = runAssistantCommand(text, { meshes, selectedId })
    if (result.kind === 'sketch') {
      const geometry = buildGeneratedPart(result.part.kind, result.part.params, result.part.meta)
      onAddGeometry(result.name, geometry)
      setLog((lines) => [tx(result.messageKey.replace('ui.', '')), ...lines])
    } else if (result.kind === 'repair') {
      onApplyOperations(result.meshId, result.ops)
      setLog((lines) => [`${tx(result.messageKey.replace('ui.', ''))} (${result.repaired.length})`, ...lines])
    } else if (result.kind === 'print') {
      const rotation = result.orientation.rotation
      const target = meshes.find((mesh) => mesh.id === result.meshId)
      if (target) {
        onPose([{
          id: result.meshId,
          rotation: [
            target.rotation[0] + rotation[0],
            target.rotation[1] + rotation[1],
            target.rotation[2] + rotation[2],
          ],
          position: [target.position[0], target.position[1], target.position[2]],
        }])
      }
      setLog((lines) => [
        `${tx('adv_ai_print_done')} · ${tx('adv_surf_normal')} ${result.orientation.overhangFraction.toFixed(1)}% · ${tx('adv_surf_length')} ${result.orientation.height.toFixed(1)} mm`,
        ...lines,
      ])
    } else {
      setLog((lines) => [tx(result.messageKey.replace('ui.', '')), ...lines])
    }
    onToast(tx(result.messageKey.replace('ui.', '')))
  }

  return (
    <div>
      <Note text={tx('adv_ai_help')} />
      <Row>
        <div style={{ flex: 1, minWidth: 260 }}>
          <input style={input} value={text} placeholder={tx('adv_ai_placeholder')} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') run() }} />
        </div>
        <button style={button} onClick={run}>{tx('adv_ai_run')}</button>
      </Row>
      <Row>
        {ASSISTANT_SUGGESTIONS.map((entry) => (
          <button key={entry.promptKey} style={button} onClick={() => setText(tx(entry.promptKey.replace('ui.', '')))}>{tx(entry.promptKey.replace('ui.', ''))}</button>
        ))}
      </Row>
      <strong style={{ fontSize: 12.5 }}>{tx('adv_script_logs')}</strong>
      <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 12 }}>
        {log.map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}
      </ul>
    </div>
  )
}

function ConfigTab({ meshes, selectedId, configurations, onSaveConfigurations, onApplyConfiguration, onExport, onToast }: AdvancedToolsDialogProps) {
  const { t } = useTranslation()
  const tx = (key: string) => t(`ui.${key}`, { defaultValue: key })
  const [name, setName] = useState('')
  const [table, setTable] = useState('')
  const selected = meshes.find((mesh) => mesh.id === selectedId)

  const add = () => {
    if (!selected) { onToast(tx('adv_fea_selection')); return }
    if (!selected.generator && !selected.features?.length) { onToast(tx('adv_cfg_not_parametric')); return }
    const params = selected.generator?.params ?? { width: 100, height: 40, depth: 60 }
    const config = newConfiguration(name || selected.name, params, selected.generator?.meta ?? {})
    onSaveConfigurations([...configurations, config])
    setName('')
    onToast(tx('adv_cfg_add'))
  }

  return (
    <div>
      <Note text={tx('adv_cfg_help')} />
      <Row>
        <Field text={tx('adv_draw_name')}><input style={input} value={name} onChange={(event) => setName(event.target.value)} /></Field>
        <button style={button} onClick={add}>{tx('adv_cfg_from_current')}</button>
        <button style={button} onClick={() => onExport({ data: designTableCsv(configurations, tx('adv_draw_name')), encoding: 'utf8', suggestedName: 'design-table.csv', title: tx('adv_cfg_export') })}>{tx('adv_cfg_export')}</button>
      </Row>
      {configurations.length ? (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={cell}>{tx('adv_draw_name')}</th><th style={cell}>{tx('adv_cfg_diff')}</th><th style={cell} /></tr></thead>
          <tbody>
            {configurations.map((config) => (
              <tr key={config.id}>
                <td style={cell}>{config.name}</td>
                <td style={cell}>{Object.entries(config.params).map(([key, value]) => `${key}=${value}`).join(', ')}</td>
                <td style={{ ...cell, whiteSpace: 'nowrap' }}>
                  <button style={button} onClick={() => {
                    if (!selected) { onToast(tx('adv_fea_selection')); return }
                    if (!selected.generator && !selected.features?.length) { onToast(tx('adv_cfg_not_parametric')); return }
                    onApplyConfiguration(selected.id, config)
                    onToast(tx('adv_cfg_applied'))
                  }}>{tx('adv_cfg_apply')}</button>{' '}
                  <button style={button} onClick={() => onSaveConfigurations(configurations.filter((entry) => entry.id !== config.id))}>{tx('adv_cfg_delete')}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p style={{ fontSize: 12 }}>{tx('adv_cfg_empty')}</p>}
      <Row>
        <textarea style={{ ...input, minHeight: 70, width: '100%' }} value={table} placeholder={tx('adv_cfg_import')} onChange={(event) => setTable(event.target.value)} />
      </Row>
      <button style={button} onClick={() => {
        try {
          const parsed = parseDesignTableCsv(table)
          if (parsed.length) { onSaveConfigurations(parsed); onToast(tx('adv_cfg_imported')) }
          else onToast(tx('adv_cfg_import_failed'))
        } catch (error) {
          console.error('SymCad design table import failed', error)
          onToast(tx('adv_cfg_import_failed'))
        }
      }}>{tx('adv_cfg_import')}</button>
    </div>
  )
}

function SurfaceTab({ onAddGeometry, onToast }: AdvancedToolsDialogProps) {
  const { t } = useTranslation()
  const tx = (key: string) => t(`ui.${key}`, { defaultValue: key })
  const [length, setLength] = useState(120)
  const [radius, setRadius] = useState(16)
  const [bulge, setBulge] = useState(0.18)
  const [curvature, setCurvature] = useState(0.8)

  const create = () => {
    if (!Number.isFinite(length) || !Number.isFinite(radius) || !Number.isFinite(bulge) || !Number.isFinite(curvature)
      || length < 20 || radius < 4 || bulge < 0 || curvature < 0 || curvature > 1.5) {
      onToast(tx('adv_surf_invalid'))
      return
    }
    const geometry = buildErgonomicHandle({ length, radius, bulge, curvature })
    onAddGeometry(`${tx('adv_surf_create')} ${length}`, geometry)
    onToast(tx('adv_surf_created'))
  }

  return (
    <div>
      <Note text={tx('adv_surf_help')} />
      <Row>
        <Field text={tx('adv_surf_length')}><input style={{ ...input, width: 90 }} type="number" value={length} onChange={(event) => setLength(Number(event.target.value))} /></Field>
        <Field text={tx('adv_surf_radius')}><input style={{ ...input, width: 90 }} type="number" value={radius} onChange={(event) => setRadius(Number(event.target.value))} /></Field>
        <Field text={tx('adv_surf_bulge')}><input style={{ ...input, width: 90 }} type="number" step="0.02" value={bulge} onChange={(event) => setBulge(Number(event.target.value))} /></Field>
        <Field text={tx('adv_surf_curvature')}><input style={{ ...input, width: 90 }} type="number" step="0.05" value={curvature} onChange={(event) => setCurvature(Number(event.target.value))} /></Field>
        <button style={button} onClick={create}>{tx('adv_surf_create')}</button>
      </Row>
    </div>
  )
}

function ScriptTab({ onAddGeometry, onExport, onToast }: AdvancedToolsDialogProps) {
  const { t } = useTranslation()
  const tx = (key: string) => t(`ui.${key}`, { defaultValue: key })
  const [code, setCode] = useState(EXAMPLE_SCRIPT)
  const [result, setResult] = useState<ScriptResult | null>(null)

  const run = () => {
    try {
      const output = runScript(code)
      setResult(output)
      if (output.error) onToast(`${tx('adv_script_error')}: ${output.error}`)
      else onToast(tx('adv_script_done'))
    } catch (error) {
      onToast(`${tx('adv_script_error')}: ${error instanceof Error ? error.message : ''}`)
    }
  }

  return (
    <div>
      <Note text={tx('adv_script_help')} />
      <textarea style={{ ...input, minHeight: 200, fontFamily: 'ui-monospace, monospace' }} value={code} onChange={(event) => setCode(event.target.value)} />
      <Row>
        <button style={button} onClick={run}>{tx('adv_script_run')}</button>
        <button style={button} onClick={() => setCode(EXAMPLE_SCRIPT)}>{tx('adv_script_example')}</button>
        <button
          style={{ ...button, opacity: result?.meshes.length ? 1 : 0.5, cursor: result?.meshes.length ? 'pointer' : 'default' }}
          disabled={!result?.meshes.length}
          onClick={() => {
            for (const mesh of result?.meshes ?? []) onAddGeometry(mesh.name, mesh.geometry)
            if (result?.meshes.length) onToast(tx('adv_script_insert'))
          }}
        >{tx('adv_script_insert')}</button>
      </Row>
      <strong style={{ fontSize: 12.5 }}>{tx('adv_script_logs')}</strong>
      <pre style={{ fontSize: 11.5, maxHeight: 120, overflow: 'auto', margin: '4px 0 10px' }}>{result?.logs.join('\n') ?? '—'}</pre>
      <strong style={{ fontSize: 12.5 }}>{tx('adv_script_files')}</strong>
      <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: 12 }}>
        {(result?.files ?? []).map((file) => (
          <li key={file.name}>
            <button style={button} onClick={() => onExport({ data: file.contents, encoding: 'utf8', suggestedName: file.name, title: file.name })}>{file.name}</button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function TnpTab({ meshes, selectedId, onApplyOperations, onToast }: AdvancedToolsDialogProps) {
  const { t } = useTranslation()
  const tx = (key: string) => t(`ui.${key}`, { defaultValue: key })
  const selected = meshes.find((mesh) => mesh.id === selectedId)
  const [changes, setChanges] = useState<string[]>([])

  const run = () => {
    if (!selected) { onToast(tx('adv_fea_selection')); return }
    const ops = selected.features ?? []
    if (!ops.length) { onToast(tx('adv_ai_no_features')); return }
    const repaired = repairFeatureTree(ops)
    const base = baseDimensions(repaired.ops)
    const adapted = adaptFeatureTree(repaired.ops, base, base)
    onApplyOperations(selected.id, adapted.ops)
    setChanges([
      ...repaired.repaired.map((id) => `${tx('adv_tnp_changes')}: ${id}`),
      ...adapted.changes.map((change) => `${change.kind} ${change.field}: ${change.from} → ${change.to} · ${tx(change.reasonKey.replace('ui.', ''))}`),
    ])
    onToast(tx('adv_tnp_result'))
  }

  return (
    <div>
      <Note text={tx('adv_tnp_help')} />
      <Row><button style={button} onClick={run}>{tx('adv_tnp_run')}</button></Row>
      {changes.length
        ? <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12 }}>{changes.map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}</ul>
        : <p style={{ fontSize: 12 }}>{tx('adv_tnp_clean')}</p>}
    </div>
  )
}

function HistoryTab({ getDocumentContents, documentName, onRestoreDocument, onToast }: AdvancedToolsDialogProps) {
  const { t } = useTranslation()
  const tx = (key: string) => t(`ui.${key}`, { defaultValue: key })
  const history = useMemo(() => new LocalHistory(documentName), [documentName])
  const [snapshots, setSnapshots] = useState(() => history.list())
  const [label, setLabel] = useState('')
  const [diff, setDiff] = useState<SnapshotChange[]>([])

  const partLabel = (key: string) => {
    const labels: Record<string, string> = {
      width: tx('adv_hist_width'), depth: tx('adv_hist_depth'), height: tx('adv_hist_height'),
      holeDiameter: tx('adv_hist_hole_diameter'), holeSpacing: tx('adv_hist_hole_spacing'),
    }
    return labels[key] ?? key
  }

  const diffText = diff.map((change) => {
    switch (change.kind) {
      case 'meshes': return `${tx('adv_hist_meshes')}: ${change.before} → ${change.after}`
      case 'triangles': return `${tx('adv_hist_triangles')}: ${change.before} → ${change.after}`
      case 'sketches': return `${tx('adv_hist_sketches')}: ${change.before} → ${change.after}`
      case 'configurations': return `${tx('adv_hist_configurations')}: ${change.before} → ${change.after}`
      case 'part': return `${partLabel(change.key ?? '')}: ${change.before} → ${change.after}`
      default: return tx('adv_hist_geometry')
    }
  }).join('\n')

     const save = () => {
    const saved = history.add(label, getDocumentContents())
    setSnapshots(history.list())
    onToast(tx(saved ? 'adv_hist_saved' : 'adv_export_failed'))
    setLabel('')
  }

  return (
    <div>
      <Note text={tx('adv_hist_help')} />
      <Row>
        <Field text={tx('adv_hist_label')}><input style={input} value={label} onChange={(event) => setLabel(event.target.value)} /></Field>
        <button style={button} onClick={save}>{tx('adv_hist_save')}</button>
        <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>{tx('adv_hist_storage')}</span>
      </Row>
      {snapshots.length ? (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={cell}>{tx('adv_hist_label')}</th><th style={cell}>{tx('adv_hist_summary')}</th><th style={cell} /></tr></thead>
          <tbody>
            {snapshots.map((snapshot) => (
              <tr key={snapshot.id}>
                <td style={cell}>{snapshot.label}<br /><span style={{ fontSize: 10.5, opacity: 0.7 }}>{new Date(snapshot.savedAt).toLocaleString()}</span></td>
                <td style={cell}>{snapshot.summary.meshes} / {snapshot.summary.triangles} / {snapshot.summary.sketches} / {snapshot.summary.configurations}</td>
                <td style={{ ...cell, whiteSpace: 'nowrap' }}>
                  <button style={button} onClick={() => { onRestoreDocument(snapshot.contents); onToast(tx('adv_hist_restored')) }}>{tx('adv_hist_restore')}</button>{' '}
                  <button style={button} onClick={() => {
                    const contents = getDocumentContents()
                    const current = { ...snapshot, contents, summary: summarizeDocument(contents) }
                    setDiff(compareSnapshotChanges(snapshot, current))
                  }}>{tx('adv_hist_compare')}</button>{' '}
                  <button style={button} onClick={() => setSnapshots(history.remove(snapshot.id))}>{tx('adv_hist_delete')}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p style={{ fontSize: 12 }}>{tx('adv_hist_empty')}</p>}
      {diff.length ? <pre style={{ fontSize: 11.5, marginTop: 8, whiteSpace: 'pre-wrap' }}>{diffText}</pre> : null}
    </div>
  )
}
