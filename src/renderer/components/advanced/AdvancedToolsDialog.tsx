import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { fileErrorMessage } from '../../i18n/fileErrors'
import type { BufferGeometry } from 'three'
import type { ImportedMesh } from '../../store/useToolStore'
import type { FeatureOp } from '../../features/geometry/featureTree'
import { solvePoses, type Joint, type JointKind, type Axis } from '../../features/assembly/kinematics'
import { buildDrawingSheet, bomToCsv, drawingToDxf, drawingToPdfPages, drawingToSvg, type BomCsvHeaders, type DimensionArrow, type DimensionTolerance, type DrawingLogo, type RevisionRow } from '../../features/drawings/technical'
import { FEA_MATERIALS, analyzeStatic, type FeaResult } from '../../features/analysis/fea'
import { bodyMetrics, compareBodies, draftAnalysis, surfaceAnalysis, type InspectAxis } from '../../features/analysis/inspect'
import { FASTENER_STANDARDS, fastenerById, fastenerGeometry, fastenerLabel, fastenersOf } from '../../features/geometry/fasteners'
import { HOLE_LETTERS, IT_GRADES, SHAFT_LETTERS, fitResult, recommendedFits } from '../../features/geometry/fits'
import { EXAMPLE_SCRIPT, SCRIPT_EXAMPLES, runScript, type ScriptResult } from '../../features/scripting/scripting'
import { LocalHistory, compareSnapshotChanges, summarizeDocument, type SnapshotChange } from '../../features/versioning/localHistory'
import { designTableCsv, newConfiguration, parseDesignTableCsv, type PartConfiguration } from '../../features/geometry/configurations'
import { adaptFeatureTree, baseDimensions, repairFeatureTree } from '../../features/geometry/stableFeatures'
import { buildGeneratedPart } from '../../features/geometry/standardParts'
import { buildErgonomicHandle } from '../../features/geometry/surfacing'
import { ASSISTANT_SUGGESTIONS, runAssistantCommand } from '../../features/ai/assistantCommands'
import SimulationTab from '../simulation/SimulationTab'
import {
  evaluateParameters, makeParameter, parameterNameProblem, parametersToCsv, parametersToJson,
  parseParametersCsv, parseParametersJson, type ParameterErrorCode, type UserParameter,
} from '../../features/parameters/parameters'
import { compareMeshVariants, editableParamNames, parseVariantLines, sweepMeshParameters, sweepValues, type VariantRow } from '../../features/parameters/apply'
import { getCurrentCameraPose, newNamedView, type CameraPose, type NamedView } from '../../features/view/views'
import type { DocumentMetadata } from '../../features/export/documentMeta'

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
  parameters?: UserParameter[]
  namedViews?: NamedView[]
  onSaveParameters?: (parameters: UserParameter[]) => void
  onSaveNamedViews?: (views: NamedView[]) => void
  onApplyParameters?: (values: Record<string, number>) => { meshes: number; names: string[] }
  onRequestPose?: (pose: CameraPose) => void
  metadata?: DocumentMetadata
  initialTab?: string
}

type TabKey =
  | 'parameters' | 'views' | 'exchange' | 'drawings' | 'kinematics' | 'fea' | 'simulation'
  | 'standards' | 'fits' | 'ai' | 'config' | 'surface' | 'script' | 'history' | 'tnp' | 'inspect'

const TABS: TabKey[] = [
  'parameters', 'views', 'exchange', 'drawings', 'kinematics', 'fea', 'simulation',
  'standards', 'fits', 'ai', 'config', 'surface', 'script', 'history', 'tnp', 'inspect',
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
          {tab === 'parameters' && <ParametersTab {...props} />}
          {tab === 'views' && <NamedViewsTab {...props} />}
          {tab === 'exchange' && <ExchangeTab {...props} />}
          {tab === 'drawings' && <DrawingsTab {...props} />}
          {tab === 'kinematics' && <KinematicsTab {...props} />}
          {tab === 'fea' && <FeaTab {...props} />}
          {tab === 'simulation' && (
            <SimulationTab meshes={props.meshes} selectedId={props.selectedId} onPose={props.onPose} onExport={props.onExport} onToast={props.onToast} />
          )}
          {tab === 'standards' && <StandardsTab {...props} />}
          {tab === 'fits' && <FitsTab {...props} />}
          {tab === 'ai' && <AiTab {...props} />}
          {tab === 'config' && <ConfigTab {...props} />}
          {tab === 'surface' && <SurfaceTab {...props} />}
          {tab === 'script' && <ScriptTab {...props} />}
          {tab === 'history' && <HistoryTab {...props} />}
          {tab === 'tnp' && <TnpTab {...props} />}
          {tab === 'inspect' && <InspectTab {...props} />}
        </div>
      </div>
    </div>
  )
}

/** Scene meshes baked to millimetres, as the exchange writers expect them. */
export function exchangeMeshesOf(meshes: ImportedMesh[]) {
  return meshes.map((mesh) => ({ name: mesh.name, geometry: mmGeometry(mesh.geometry, millimetresPerUnit(mesh)) }))
}

const PARAM_ERROR_KEYS: Record<string, string> = {
  empty: 'adv_param_err_empty',
  'invalid-name': 'adv_param_err_invalid_name',
  duplicate: 'adv_param_err_duplicate',
  reserved: 'adv_param_err_reserved',
  syntax: 'adv_param_err_syntax',
  unknown: 'adv_param_err_unknown',
  cycle: 'adv_param_err_cycle',
  'not-finite': 'adv_param_err_not_finite',
  'no-parameter': 'adv_param_err_no_param',
}

function ParametersTab({ meshes, selectedId, parameters = [], onSaveParameters, onApplyParameters, onExport, onToast }: AdvancedToolsDialogProps) {
  const { t } = useTranslation()
  const tx = (key: string, options?: Record<string, unknown>) => t(`ui.${key}`, { defaultValue: key, ...(options ?? {}) })
  const [name, setName] = useState('')
  const [expression, setExpression] = useState('')
  const [comment, setComment] = useState('')
  const [sweepMeshId, setSweepMeshId] = useState(() => {
    const preferred = meshes.find((mesh) => mesh.id === selectedId && editableParamNames(mesh).length)
    return preferred?.id ?? meshes.find((mesh) => editableParamNames(mesh).length)?.id ?? ''
  })
  const [sweepParam, setSweepParam] = useState('')
  const [sweepFrom, setSweepFrom] = useState('20')
  const [sweepTo, setSweepTo] = useState('120')
  const [sweepSteps, setSweepSteps] = useState('5')
  const [sweepRows, setSweepRows] = useState<Array<{ value: number; ok: boolean; error?: string; volumeCm3?: number; triangles?: number; sizeMm?: [number, number, number] }>>([])
  const [variantText, setVariantText] = useState(() => t('ui.adv_param_variants_default', { defaultValue: 'Compact: width=40, height=6\nStandard: width=60, height=8\nWide: width=90, height=8' }))
  const [variantRows, setVariantRows] = useState<VariantRow[]>([])
  const [variantBase, setVariantBase] = useState<{ volumeCm3: number; triangles: number } | null>(null)

  const evaluation = useMemo(() => evaluateParameters(parameters), [parameters])
  const save = (list: UserParameter[]) => onSaveParameters?.(list)
  const paramErrorText = (code?: ParameterErrorCode | string) =>
    code && code in PARAM_ERROR_KEYS ? tx(PARAM_ERROR_KEYS[code as ParameterErrorCode]) : (code ?? '')

  const addParameter = () => {
    const trimmedName = name.trim()
    const problem = parameterNameProblem(trimmedName)
    if (problem) { onToast(tx(PARAM_ERROR_KEYS[problem])); return }
    if (parameters.some((parameter) => parameter.name === trimmedName)) { onToast(tx('adv_param_err_duplicate')); return }
    if (!expression.trim()) { onToast(tx('adv_param_err_empty')); return }
    const candidate = makeParameter({ name: trimmedName, expression, comment })
    const check = evaluateParameters([...parameters, candidate])
    if (check.errors[trimmedName]) { onToast(paramErrorText(check.errors[trimmedName])); return }
    save([...parameters, candidate])
    setName('')
    setExpression('')
    setComment('')
    onToast(tx('adv_param_added', { name: trimmedName, value: Number(check.values[trimmedName].toFixed(4)) }))
  }

  const updateParameter = (id: string, patch: Partial<UserParameter>) => {
    save(parameters.map((parameter) => (parameter.id === id ? { ...parameter, ...patch } : parameter)))
  }

  const importParameters = async () => {
    try {
      const file = await window.symcad.openJson()
      if (file.canceled || !file.contents) return
      const trimmed = file.contents.trim()
      const imported = trimmed.startsWith('[') || trimmed.startsWith('{')
        ? parseParametersJson(trimmed)
        : parseParametersCsv(trimmed)
      if (!imported.length) { onToast(tx('adv_param_import_failed')); return }
      save(imported)
      onToast(tx('adv_param_imported', { count: imported.length }))
    } catch {
      onToast(tx('adv_param_import_failed'))
    }
  }

  const applyToDesign = () => {
    if (!parameters.length) { onToast(tx('adv_param_none')); return }
    if (Object.keys(evaluation.errors).length) { onToast(tx('adv_param_errors_apply')); return }
    if (!onApplyParameters) return
    const result = onApplyParameters(evaluation.values)
    if (!result.meshes) { onToast(tx('adv_param_no_targets')); return }
    onToast(tx('adv_param_applied', { names: result.names.join(', ') || '—', meshes: result.meshes }))
  }

  const sweepMesh = meshes.find((mesh) => mesh.id === sweepMeshId) ?? null
  const sweepNames = useMemo(() => {
    const names: string[] = []
    const add = (entry: string) => { if (entry && !names.includes(entry)) names.push(entry) }
    for (const entry of sweepMesh ? editableParamNames(sweepMesh) : []) add(entry)
    for (const parameter of parameters) add(parameter.name)
    return names
  }, [sweepMesh, parameters])
  const activeSweepParam = sweepNames.includes(sweepParam) ? sweepParam : (sweepNames[0] ?? '')

  const runSweep = () => {
    if (!sweepMesh || !activeSweepParam) { onToast(tx('adv_param_sweep_need')); return }
    const from = Number(sweepFrom)
    const to = Number(sweepTo)
    const steps = Number(sweepSteps)
    if (!Number.isFinite(from) || !Number.isFinite(to) || !Number.isFinite(steps)) { onToast(tx('adv_param_sweep_invalid')); return }
    const rows = sweepMeshParameters(sweepMesh, parameters, activeSweepParam, sweepValues(from, to, steps))
    setSweepRows(rows)
    const failed = rows.filter((row) => !row.ok).length
    onToast(tx('adv_param_sweep_done', { count: rows.length, failed }))
  }

  const runVariants = () => {
    if (!sweepMesh) { onToast(tx('adv_param_sweep_need')); return }
    const variants = parseVariantLines(variantText)
    if (!variants.length) { onToast(tx('adv_param_variants_invalid')); return }
    const result = compareMeshVariants(sweepMesh, parameters, variants)
    setVariantRows(result.rows)
    setVariantBase(result.baseline ? { volumeCm3: result.baseline.volumeCm3, triangles: result.baseline.triangles } : null)
    onToast(tx('adv_param_variants_done', { count: result.rows.length }))
  }

  const sweepInput = { ...input, width: 90 } as const

  return (
    <div>
      <Note text={tx('adv_param_help')} />
      <Row>
        <Field text={tx('adv_param_name')}><input style={{ ...input, width: 150 }} data-param-name value={name} onChange={(event) => setName(event.target.value)} placeholder="width" /></Field>
        <Field text={tx('adv_param_expression')}><input style={{ ...input, width: 220 }} data-param-expression value={expression} onChange={(event) => setExpression(event.target.value)} placeholder="60 / 2 + 10" onKeyDown={(event) => { if (event.key === 'Enter') addParameter() }} /></Field>
        <Field text={tx('adv_param_comment')}><input style={{ ...input, width: 180 }} value={comment} onChange={(event) => setComment(event.target.value)} /></Field>
        <button style={button} data-param-add onClick={addParameter}>{tx('adv_param_add')}</button>
      </Row>
      <Row>
        <button style={button} data-param-apply onClick={applyToDesign}>{tx('adv_param_apply')}</button>
        <button style={button} onClick={() => onExport({ data: parametersToJson(parameters), encoding: 'utf8', suggestedName: 'symcad-parameters.json', title: tx('adv_param_export_json') })}>{tx('adv_param_export_json')}</button>
        <button style={button} onClick={() => onExport({ data: parametersToCsv(parameters), encoding: 'utf8', suggestedName: 'symcad-parameters.csv', title: tx('adv_param_export_csv') })}>{tx('adv_param_export_csv')}</button>
        <button style={button} data-param-import onClick={() => void importParameters()}>{tx('adv_param_import')}</button>
      </Row>
      {parameters.length ? (
        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 14 }}>
          <thead>
            <tr>
              <th style={cell}>{tx('adv_param_name')}</th>
              <th style={cell}>{tx('adv_param_expression')}</th>
              <th style={cell}>{tx('adv_param_value')}</th>
              <th style={cell}>{tx('adv_param_comment')}</th>
              <th style={cell} />
            </tr>
          </thead>
          <tbody>
            {parameters.map((parameter) => {
              const problem = parameterNameProblem(parameter.name) ?? (evaluation.errors[parameter.name] ? undefined : null)
              const error = evaluation.errors[parameter.name] ?? problem
              return (
                <tr key={parameter.id} data-param-row={parameter.name}>
                  <td style={cell}><input style={{ ...input, width: 130 }} value={parameter.name} aria-label={tx('adv_param_name')} onChange={(event) => updateParameter(parameter.id, { name: event.target.value })} /></td>
                  <td style={cell}><input style={{ ...input, width: 190 }} value={parameter.expression} aria-label={tx('adv_param_expression')} onChange={(event) => updateParameter(parameter.id, { expression: event.target.value })} /></td>
                  <td style={{ ...cell, whiteSpace: 'nowrap' }} data-param-value={parameter.name}>
                    {error ? <span style={{ color: '#ff8a8a' }}>{paramErrorText(error)}</span> : Number(evaluation.values[parameter.name]?.toFixed(4))}
                  </td>
                  <td style={cell}><input style={{ ...input, width: 150 }} value={parameter.comment ?? ''} aria-label={tx('adv_param_comment')} onChange={(event) => updateParameter(parameter.id, { comment: event.target.value })} /></td>
                  <td style={cell}><button style={button} onClick={() => save(parameters.filter((entry) => entry.id !== parameter.id))}>{tx('adv_delete')}</button></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      ) : <p style={{ fontSize: 12 }} data-param-empty>{tx('adv_param_empty')}</p>}

      <strong style={{ display: 'block', fontSize: 12.5, margin: '14px 0 4px' }}>{tx('adv_param_sweep_title')}</strong>
      <Note text={tx('adv_param_sweep_help')} />
      <Row>
        <Field text={tx('adv_param_sweep_body')}>
          <select style={{ ...input, minWidth: 170 }} value={sweepMeshId} onChange={(event) => setSweepMeshId(event.target.value)}>
            <option value="">—</option>
            {meshes.map((mesh) => <option key={mesh.id} value={mesh.id}>{mesh.name}</option>)}
          </select>
        </Field>
        <Field text={tx('adv_param_sweep_param')}>
          <select style={{ ...input, minWidth: 130 }} value={activeSweepParam} onChange={(event) => setSweepParam(event.target.value)}>
            {sweepNames.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
          </select>
        </Field>
        <Field text={tx('adv_param_sweep_from')}><input style={sweepInput} data-sweep-from value={sweepFrom} onChange={(event) => setSweepFrom(event.target.value)} /></Field>
        <Field text={tx('adv_param_sweep_to')}><input style={sweepInput} data-sweep-to value={sweepTo} onChange={(event) => setSweepTo(event.target.value)} /></Field>
        <Field text={tx('adv_param_sweep_steps')}><input style={sweepInput} data-sweep-steps value={sweepSteps} onChange={(event) => setSweepSteps(event.target.value)} /></Field>
        <button style={button} data-sweep-run onClick={runSweep}>{tx('adv_param_sweep_run')}</button>
      </Row>
      {sweepRows.length > 0 && (
        <table style={{ width: '100%', borderCollapse: 'collapse' }} data-sweep-results>
          <thead>
            <tr>
              <th style={cell}>{activeSweepParam}</th>
              <th style={cell}>{tx('adv_param_sweep_size')}</th>
              <th style={cell}>{tx('adv_param_sweep_volume')}</th>
              <th style={cell}>{tx('adv_param_sweep_triangles')}</th>
              <th style={cell}>{tx('adv_param_sweep_state')}</th>
            </tr>
          </thead>
          <tbody>
            {sweepRows.map((row) => (
              <tr key={row.value}>
                <td style={cell}>{row.value}</td>
                <td style={cell}>{row.ok && row.sizeMm ? `${row.sizeMm.map((value) => Math.round(value * 100) / 100).join(' × ')} mm` : '—'}</td>
                <td style={cell}>{row.ok && row.volumeCm3 !== undefined ? `${row.volumeCm3.toFixed(2)} cm³` : '—'}</td>
                <td style={cell}>{row.ok ? row.triangles : '—'}</td>
                <td style={{ ...cell, color: row.ok ? 'var(--text)' : '#ff8a8a' }}>{row.ok ? tx('adv_param_sweep_ok') : paramErrorText(row.error)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <strong style={{ display: 'block', fontSize: 12.5, margin: '18px 0 4px' }}>{tx('adv_param_variants_title')}</strong>
      <Note text={tx('adv_param_variants_help')} />
      <textarea
        data-variant-lines
        value={variantText}
        spellCheck={false}
        onChange={(event) => setVariantText(event.currentTarget.value)}
        placeholder={tx('adv_param_variants_placeholder')}
        style={{ ...input, minHeight: 72, fontFamily: 'var(--font-mono)', resize: 'vertical', marginBottom: 8 }}
      />
      <Row>
        <button style={button} data-variant-run onClick={runVariants}>{tx('adv_param_variants_run')}</button>
        {variantBase && (
          <span style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
            {tx('adv_param_variants_base', { volume: variantBase.volumeCm3.toFixed(2), triangles: variantBase.triangles })}
          </span>
        )}
      </Row>
      {variantRows.length > 0 && (
        <table style={{ width: '100%', borderCollapse: 'collapse' }} data-variant-results>
          <thead>
            <tr>
              <th style={cell}>{tx('adv_param_variants_name')}</th>
              <th style={cell}>{tx('adv_param_sweep_size')}</th>
              <th style={cell}>{tx('adv_param_sweep_volume')}</th>
              <th style={cell}>{tx('adv_param_variants_delta')}</th>
              <th style={cell}>{tx('adv_param_sweep_state')}</th>
            </tr>
          </thead>
          <tbody>
            {variantRows.map((row) => (
              <tr key={row.name}>
                <td style={cell}>{row.name}</td>
                <td style={cell}>{row.ok && row.sizeMm ? `${row.sizeMm.map((value) => Math.round(value * 100) / 100).join(' × ')} mm` : '—'}</td>
                <td style={cell}>{row.ok && row.volumeCm3 !== undefined ? `${row.volumeCm3.toFixed(2)} cm³` : '—'}</td>
                <td style={cell}>{row.ok && row.deltaPct !== undefined ? `${row.deltaPct >= 0 ? '+' : ''}${row.deltaPct.toFixed(1)}%` : '—'}</td>
                <td style={{ ...cell, color: row.ok ? 'var(--text)' : '#ff8a8a' }}>{row.ok ? tx('adv_param_sweep_ok') : paramErrorText(row.error)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function NamedViewsTab({ namedViews = [], onSaveNamedViews, onRequestPose, onToast }: AdvancedToolsDialogProps) {
  const { t } = useTranslation()
  const tx = (key: string, options?: Record<string, unknown>) => t(`ui.${key}`, { defaultValue: key, ...(options ?? {}) })
  const [name, setName] = useState('')
  const save = (views: NamedView[]) => onSaveNamedViews?.(views)

  const saveCurrent = () => {
    const pose = getCurrentCameraPose()
    const trimmed = name.trim()
    const existing = trimmed ? namedViews.find((view) => view.name === trimmed) : undefined
    if (existing) {
      save(namedViews.map((view) => (view.id === existing.id ? { ...view, pose } : view)))
      onToast(tx('adv_views_saved', { name: existing.name }))
    } else {
      const view = newNamedView(trimmed || `${tx('adv_views_default_name')} ${namedViews.length + 1}`, pose)
      save([...namedViews, view])
      onToast(tx('adv_views_saved', { name: view.name }))
    }
    setName('')
  }

  const apply = (view: NamedView) => {
    onRequestPose?.(view.pose)
    onToast(tx('adv_views_applied', { name: view.name }))
  }

  const standard = (kind: 'front' | 'top' | 'right' | 'isometric' | 'fit') => {
    void import('../../store/useToolStore').then(({ useToolStore }) => useToolStore.getState().requestView(kind))
  }

  return (
    <div>
      <Note text={tx('adv_views_help')} />
      <Row>
        <Field text={tx('adv_views_name')}><input style={{ ...input, width: 190 }} data-view-name value={name} onChange={(event) => setName(event.target.value)} placeholder={tx('adv_views_placeholder')} onKeyDown={(event) => { if (event.key === 'Enter') saveCurrent() }} /></Field>
        <button style={button} data-view-save onClick={saveCurrent}>{tx('adv_views_save')}</button>
      </Row>
      <Row>
        <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>{tx('adv_views_standard')}</span>
        <button style={button} onClick={() => standard('front')}>{tx('adv_views_front')}</button>
        <button style={button} onClick={() => standard('top')}>{tx('adv_views_top')}</button>
        <button style={button} onClick={() => standard('right')}>{tx('adv_views_right')}</button>
        <button style={button} onClick={() => standard('isometric')}>{tx('adv_views_iso')}</button>
        <button style={button} onClick={() => standard('fit')}>{tx('adv_views_fit')}</button>
      </Row>
      {namedViews.length ? (
        <table style={{ width: '100%', borderCollapse: 'collapse' }} data-views-table>
          <thead><tr><th style={cell}>{tx('adv_views_name')}</th><th style={cell}>{tx('adv_views_camera')}</th><th style={cell} /></tr></thead>
          <tbody>
            {namedViews.map((view) => (
              <tr key={view.id}>
                <td style={cell}>{view.name}</td>
                <td style={{ ...cell, fontSize: 11, color: 'var(--text-dim)' }}>
                  ({view.pose.position.map((value) => value.toFixed(1)).join(', ')}) → ({view.pose.target.map((value) => value.toFixed(1)).join(', ')})
                </td>
                <td style={{ ...cell, whiteSpace: 'nowrap' }}>
                  <button style={button} data-view-apply={view.name} onClick={() => apply(view)}>{tx('adv_views_apply')}</button>{' '}
                  <button style={button} onClick={() => save(namedViews.filter((entry) => entry.id !== view.id))}>{tx('adv_delete')}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p style={{ fontSize: 12 }} data-views-empty>{tx('adv_views_empty')}</p>}
    </div>
  )
}

function ExchangeTab({ meshes, onExport, onImportExchange, onToast }: AdvancedToolsDialogProps) {
  const { t } = useTranslation()
  const tx = (key: string) => t(`ui.${key}`, { defaultValue: key })
  const run = async (kind: 'step' | 'iges' | 'urdf') => {
    try {
      const list = exchangeMeshesOf(meshes)
      if (!list.length) { onToast(tx('adv_need_body')); return }
      let text: string
      if (kind === 'urdf') {
        const { exportUrdf } = await import('../../features/exchange/urdf')
        text = exportUrdf(meshes.map((mesh) => {
          const perUnit = millimetresPerUnit(mesh)
          return {
            name: mesh.name,
            geometry: mmGeometry(mesh.geometry, perUnit),
            position: mesh.position.map((value) => value * perUnit) as [number, number, number],
            rotation: mesh.rotation,
            scale: mesh.scale,
            visible: mesh.visible,
          }
        }), { name: 'SymCad' })
      } else if (kind === 'step') {
        const { exportStep } = await import('../../features/exchange/step')
        text = exportStep(list, { name: 'SymCad' })
      } else {
        const { exportIges } = await import('../../features/exchange/iges')
        text = exportIges(list, { name: 'SymCad' })
      }
      onExport({
        data: text,
        encoding: 'utf8',
        suggestedName: `symcad.${kind}`,
        title: tx(kind === 'step' ? 'adv_export_step' : kind === 'iges' ? 'adv_export_iges' : 'adv_export_urdf'),
      })
      onToast(tx('adv_export_done'))
    } catch (error) {
      console.error('SymCad exchange export failed', error)
      onToast(`${tx('adv_export_failed')}: ${fileErrorMessage(error, t)}`)
    }
  }
  return (
    <div>
      <Note text={tx('adv_export_step_note')} />
      <Row>
        <button style={button} onClick={() => void run('step')}>{tx('adv_export_step')}</button>
        <button style={button} onClick={() => void run('iges')}>{tx('adv_export_iges')}</button>
        <button style={button} onClick={() => void run('urdf')}>{tx('adv_export_urdf')}</button>
        <button style={button} onClick={() => onImportExchange('step')}>{tx('adv_import_step')}</button>
        <button style={button} onClick={() => onImportExchange('iges')}>{tx('adv_import_iges')}</button>
      </Row>
      <Note text={tx('adv_export_iges_note')} />
      <Note text={tx('adv_export_urdf_note')} />
      <p style={{ fontSize: 12 }}>{meshes.length} · {tx('adv_draw_parts')}</p>
    </div>
  )
}

function DrawingsTab({ meshes, onExport, onToast, metadata, documentName }: AdvancedToolsDialogProps) {
  const { t, i18n } = useTranslation()
  const tx = (key: string, options?: Record<string, unknown>) => t(`ui.${key}`, { defaultValue: key, ...(options ?? {}) })
  const [author, setAuthor] = useState(metadata?.author || 'SymCad')
  const [company, setCompany] = useState(metadata?.organization || '')
  const [drawingDate, setDrawingDate] = useState(new Date().toISOString().slice(0, 10))
  const [logo, setLogo] = useState<DrawingLogo | null>(null)
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null)
  const [printOpen, setPrintOpen] = useState(false)
  const [title, setTitle] = useState(metadata?.description || documentName || 'SymCad')
  const [number, setNumber] = useState(metadata?.partNumber || 'SC-001')
  const [paper, setPaper] = useState<'A4' | 'A3' | 'A2'>('A3')
  const [projection, setProjection] = useState<'first' | 'third'>('first')
  const [scale, setScale] = useState(1)
  const [sections, setSections] = useState(true)
  const [dimensions, setDimensions] = useState(true)
  const [bom, setBom] = useState(true)
  const [separatePages, setSeparatePages] = useState(true)
  const [welding, setWelding] = useState(false)
  const [roughness, setRoughness] = useState(3.2)
  const [toleranceClass, setToleranceClass] = useState<'f' | 'm' | 'c' | 'v'>('m')
  const [dimensionArrow, setDimensionArrow] = useState<DimensionArrow>('arrow')
  const [dimensionTolerance, setDimensionTolerance] = useState<DimensionTolerance>('symmetric')
  const [revisions, setRevisions] = useState<RevisionRow[]>([
    { rev: metadata?.revision || 'A', date: new Date().toISOString().slice(0, 10), description: '', author: metadata?.author || 'SymCad' },
  ])

  const drawingRevisions = useDebouncedValue(revisions)
  const partInputs = useMemo(() => meshes.map((mesh) => ({
    name: mesh.name, geometry: mmGeometry(mesh.geometry, millimetresPerUnit(mesh)), material: '—',
  })), [meshes])
  const labels = {
    front: tx('adv_draw_front'), top: tx('adv_draw_top'), right: tx('adv_draw_right'),
    section: tx('adv_draw_section'), scale: tx('adv_draw_scale'), number: tx('adv_draw_number'),
    position: tx('adv_draw_position'), name: tx('adv_draw_name'), material: tx('adv_draw_material'),
    quantity: tx('adv_draw_quantity'), mass: tx('adv_draw_mass'),
    generalTolerance: tx('adv_draw_tolerance'), weld: tx('adv_draw_welding'),
    revision: tx('adv_draw_rev'), date: tx('adv_draw_date'), description: tx('adv_draw_description'), by: tx('adv_draw_by'),
    page: tx('adv_draw_page'),
  }
  const makeOptions = (sheetTitle: string, page?: { index: number; total: number }) => ({
    title: sheetTitle, drawingNumber: number, paper, projection, scale, sections, dimensions, bom,
    roughness, toleranceClass, welding, author: author.trim() || 'SymCad',
    company: company.trim() || undefined, date: drawingDate || undefined, logo: logo ?? undefined, labels,
    dimensionStyle: { arrow: dimensionArrow, tolerance: dimensionTolerance },
    revisions: drawingRevisions.filter((row) => row.description.trim() || row.rev.trim()),
    ...(page ? { page } : {}),
  })
  const sheet = useMemo(() => {
    if (!partInputs.length) return null
    try {
      const page = separatePages && partInputs.length > 1 ? { index: 1, total: partInputs.length + 1 } : undefined
      return buildDrawingSheet(partInputs, makeOptions(title, page))
    } catch (error) {
      console.error('SymCad drawing failed', error)
      return null
    }
  }, [partInputs, title, number, paper, projection, scale, sections, dimensions, bom, roughness, toleranceClass, welding, author, company, drawingDate, logo, drawingRevisions, separatePages, dimensionArrow, dimensionTolerance, t])

  const buildSheets = () => {
    if (!sheet) return []
    if (separatePages && partInputs.length > 1) {
      const total = partInputs.length + 1
      return [
        buildDrawingSheet(partInputs, makeOptions(title, { index: 1, total })),
        ...partInputs.map((part, index) => buildDrawingSheet([part], makeOptions(`${title} — ${part.name}`, { index: index + 2, total }))),
      ]
    }
    return [sheet]
  }

  useEffect(() => () => {
    if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl)
  }, [pdfPreviewUrl])

  const svg = useMemo(() => (sheet ? drawingToSvg(sheet) : ''), [sheet])

  const onLogoFile = (file: File | undefined) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const image = new Image()
      image.onload = () => {
        const ratio = Math.min(1, 360 / Math.max(1, image.width), 180 / Math.max(1, image.height))
        const width = Math.max(1, Math.round(image.width * ratio))
        const height = Math.max(1, Math.round(image.height * ratio))
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const context = canvas.getContext('2d')
        if (!context) return
        context.fillStyle = '#ffffff'
        context.fillRect(0, 0, width, height)
        context.drawImage(image, 0, 0, width, height)
        setLogo({ dataUrl: canvas.toDataURL('image/jpeg', 0.9), pixelWidth: width, pixelHeight: height })
      }
      image.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  }

  const previewPdf = () => {
    if (!sheet) { onToast(tx('adv_need_body')); return }
    const sheets = buildSheets()
    if (!sheets.length) return
    const bytes = drawingToPdfPages(sheets)
    const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], { type: 'application/pdf' })
    const url = URL.createObjectURL(blob)
    setPdfPreviewUrl((previous) => { if (previous) URL.revokeObjectURL(previous); return url })
  }

  const printDrawing = () => {
    if (!sheet) { onToast(tx('adv_need_body')); return }
    const frame = document.createElement('iframe')
    frame.setAttribute('data-print-frame', 'true')
    frame.style.position = 'fixed'
    frame.style.right = '0'
    frame.style.bottom = '0'
    frame.style.width = '0'
    frame.style.height = '0'
    frame.style.border = '0'
    document.body.appendChild(frame)
    const doc = frame.contentDocument
    if (!doc) { frame.remove(); return }
    doc.open()
    doc.write(`<!doctype html><html><head><title>SymCad</title><style>@page { size: ${sheet.width}mm ${sheet.height}mm; margin: 0; } html, body { margin: 0; padding: 0; } svg { width: ${sheet.width}mm; height: ${sheet.height}mm; display: block; }</style></head><body>${drawingToSvg(sheet)}</body></html>`)
    doc.close()
    frame.onload = () => {
      frame.contentWindow?.focus()
      frame.contentWindow?.print()
      window.setTimeout(() => frame.remove(), 1500)
    }
    setPrintOpen(false)
    onToast(tx('adv_draw_print_started'))
  }

  const exportAs = (kind: 'pdf' | 'dxf' | 'csv') => {
    if (!sheet) { onToast(tx('adv_need_body')); return }
    if (kind === 'pdf') {
      const sheets = buildSheets()
      if (!sheets.length) { onToast(tx('adv_need_body')); return }
      onExport({ data: toBase64(drawingToPdfPages(sheets)), encoding: 'base64', suggestedName: `${number || 'drawing'}.pdf`, title: tx('adv_draw_export_pdf') })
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
          <select style={input} value={paper} onChange={(event) => setPaper(event.target.value as 'A4' | 'A3' | 'A2')}>
            <option value="A4">A4</option><option value="A3">A3</option><option value="A2">A2</option>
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
        <Field text={tx('adv_draw_company')}><input style={{ ...input, width: 180 }} value={company} onChange={(event) => setCompany(event.target.value)} /></Field>
        <Field text={tx('adv_draw_date')}><input style={{ ...input, width: 110 }} value={drawingDate} onChange={(event) => setDrawingDate(event.target.value)} /></Field>
        <Field text={tx('adv_draw_logo')}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input
              type="file"
              accept="image/*"
              data-draw-logo
              style={{ fontSize: 11, maxWidth: 160 }}
              onChange={(event) => { onLogoFile(event.target.files?.[0]); event.currentTarget.value = '' }}
            />
            {logo && (
              <>
                <img src={logo.dataUrl} alt="" data-draw-logo-preview style={{ height: 26, maxWidth: 52, objectFit: 'contain', background: 'white', border: '1px solid var(--border)', borderRadius: 3 }} />
                <button style={button} onClick={() => setLogo(null)}>{tx('adv_delete')}</button>
              </>
            )}
          </div>
        </Field>
      </Row>
      <Row>
        <label style={{ fontSize: 12 }}><input type="checkbox" checked={sections} onChange={(event) => setSections(event.target.checked)} /> {tx('adv_draw_sections')}</label>
        <label style={{ fontSize: 12 }}><input type="checkbox" checked={dimensions} onChange={(event) => setDimensions(event.target.checked)} /> {tx('adv_draw_dimensions')}</label>
        <label style={{ fontSize: 12 }}><input type="checkbox" checked={bom} onChange={(event) => setBom(event.target.checked)} /> {tx('adv_draw_bom')}</label>
        <label style={{ fontSize: 12 }}><input type="checkbox" checked={separatePages} disabled={partInputs.length < 2} onChange={(event) => setSeparatePages(event.target.checked)} /> {tx('adv_draw_multipage')}</label>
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
      <Row>
        <Field text={tx('adv_draw_arrow_style')}>
          <select style={input} value={dimensionArrow} onChange={(event) => setDimensionArrow(event.target.value as DimensionArrow)}>
            <option value="arrow">{tx('adv_draw_arrow_filled')}</option>
            <option value="open">{tx('adv_draw_arrow_open')}</option>
            <option value="tick">{tx('adv_draw_arrow_tick')}</option>
          </select>
        </Field>
        <Field text={tx('adv_draw_tolerance_style')}>
          <select style={input} value={dimensionTolerance} onChange={(event) => setDimensionTolerance(event.target.value as DimensionTolerance)}>
            <option value="symmetric">{tx('adv_draw_tol_symmetric')}</option>
            <option value="limits">{tx('adv_draw_tol_limits')}</option>
            <option value="basic">{tx('adv_draw_tol_basic')}</option>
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
              <button data-draw-rev-del style={button} title={tx('adv_delete')} aria-label={tx('adv_delete')} onClick={() => setRevisions(revisions.filter((_, position) => position !== index))}>✕</button>
            </div>
          ))}
          <button
            data-draw-rev-add
            style={button}
            onClick={() => setRevisions([...revisions, { rev: String.fromCharCode(65 + revisions.length), date: new Date().toISOString().slice(0, 10), description: '', author: 'SymCad' }])}
          >+ {tx('adv_draw_rev')}</button>
        </div>
      </div>
      <Row>
        <button data-draw-export="pdf" style={button} onClick={() => exportAs('pdf')}>{tx('adv_draw_export_pdf')}</button>
        <button data-draw-preview style={button} onClick={previewPdf}>{tx('adv_draw_preview')}</button>
        <button data-draw-print style={button} onClick={() => setPrintOpen(true)}>{tx('adv_draw_print')}</button>
        <button data-draw-export="dxf" style={button} onClick={() => exportAs('dxf')}>{tx('adv_draw_export_dxf')}</button>
        <button data-draw-export="csv" style={button} onClick={() => exportAs('csv')}>{tx('adv_draw_export_csv')}</button>
      </Row>
      {pdfPreviewUrl && (
        <div style={{ marginBottom: 10, border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 10px', borderBottom: '1px solid var(--border)' }}>
            <strong style={{ fontSize: 12 }}>{tx('adv_draw_preview_title')}</strong>
            <div style={{ display: 'flex', gap: 8 }}>
              <button style={button} onClick={() => { exportAs('pdf'); setPdfPreviewUrl(null) }}>{tx('adv_draw_preview_save')}</button>
              <button style={button} onClick={() => setPdfPreviewUrl(null)}>{tx('adv_draw_preview_close')}</button>
            </div>
          </div>
          <iframe data-pdf-preview title={tx('adv_draw_preview_title')} src={pdfPreviewUrl} style={{ width: '100%', height: 420, border: 0, background: 'white' }} />
        </div>
      )}
      {printOpen && (
        <div role="dialog" aria-label={tx('adv_draw_print_check')} style={{ position: 'fixed', inset: 0, zIndex: 80, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--overlay)' }} onClick={() => setPrintOpen(false)}>
          <div style={{ background: 'var(--panel-bg)', border: '1px solid var(--border)', borderRadius: 10, padding: 16, width: 440, maxWidth: '92vw' }} onClick={(event) => event.stopPropagation()}>
            <strong>{tx('adv_draw_print_check')}</strong>
            <p style={{ fontSize: 12, margin: '8px 0' }}>
              {sheet ? tx('adv_draw_print_check_help', { width: Math.round(sheet.width), height: Math.round(sheet.height), scale: `1:${Math.round(sheet.scale * 100) / 100}` }) : tx('adv_need_body')}
            </p>
            <div style={{ fontSize: 11, marginBottom: 4 }}>100 mm</div>
            <div data-print-ruler style={{ width: '100mm', height: 8, border: '1px solid var(--text)', borderTop: 'none', marginBottom: 12 }} />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button style={button} onClick={() => setPrintOpen(false)}>{tx('adv_draw_preview_close')}</button>
              <button style={button} onClick={printDrawing}>{tx('adv_draw_print_go')}</button>
            </div>
          </div>
        </div>
      )}
      {svg
        ? <div style={{ border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden', background: 'white' }} dangerouslySetInnerHTML={{ __html: svg }} />
        : <p style={{ fontSize: 12 }}>{tx('adv_need_body')}</p>}
    </div>
  )
}

function InspectTab({ meshes, selectedId }: AdvancedToolsDialogProps) {
  const { t } = useTranslation()
  const tx = (key: string) => t(`ui.${key}`, { defaultValue: key })
  const [bodyId, setBodyId] = useState(selectedId ?? meshes[0]?.id ?? '')
  const [compareId, setCompareId] = useState('')
  const [axis, setAxis] = useState<InspectAxis>('y')
  const [minDraft, setMinDraft] = useState(1)
  useEffect(() => {
    if (bodyId && meshes.some((mesh) => mesh.id === bodyId)) return
    setBodyId(selectedId ?? meshes[0]?.id ?? '')
  }, [meshes, selectedId, bodyId])
  const body = meshes.find((mesh) => mesh.id === bodyId) ?? null
  const other = meshes.find((mesh) => mesh.id === compareId && mesh.id !== bodyId) ?? null
  const metrics = useMemo(() => {
    if (!body) return null
    const geometry = mmGeometry(body.geometry, millimetresPerUnit(body))
    const result = bodyMetrics(geometry)
    geometry.dispose()
    return result
  }, [body])
  const draft = useMemo(() => {
    if (!body) return null
    const geometry = mmGeometry(body.geometry, millimetresPerUnit(body))
    const result = draftAnalysis(geometry, axis, minDraft)
    geometry.dispose()
    return result
  }, [body, axis, minDraft])
  const surfaces = useMemo(() => {
    if (!body) return null
    const geometry = mmGeometry(body.geometry, millimetresPerUnit(body))
    const result = surfaceAnalysis(geometry)
    geometry.dispose()
    return result
  }, [body])
  const comparison = useMemo(() => {
    if (!body || !other) return null
    const first = mmGeometry(body.geometry, millimetresPerUnit(body))
    const second = mmGeometry(other.geometry, millimetresPerUnit(other))
    const result = compareBodies({ geometry: first }, { geometry: second })
    first.dispose()
    second.dispose()
    return result
  }, [body, other])
  const fmt = (value: number, digits = 2) => (Number.isFinite(value) ? value.toFixed(digits) : '—')
  const point = (values: number[], digits = 2) => values.map((value) => fmt(value, digits)).join(', ')
  if (!body) return <p style={{ fontSize: 12 }} data-insp-empty>{tx('adv_insp_none')}</p>
  return (
    <div>
      <Note text={tx('adv_insp_help')} />
      <Row>
        <Field text={tx('adv_insp_body')}>
          <select style={input} data-insp-body value={bodyId} onChange={(event) => setBodyId(event.target.value)}>
            {meshes.map((mesh) => <option key={mesh.id} value={mesh.id}>{mesh.name}</option>)}
          </select>
        </Field>
        <Field text={tx('adv_insp_compare_with')}>
          <select style={input} data-insp-compare value={compareId} onChange={(event) => setCompareId(event.target.value)}>
            <option value="">—</option>
            {meshes.filter((mesh) => mesh.id !== bodyId).map((mesh) => <option key={mesh.id} value={mesh.id}>{mesh.name}</option>)}
          </select>
        </Field>
        <Field text={tx('adv_insp_pull_axis')}>
          <select style={input} data-insp-axis value={axis} onChange={(event) => setAxis(event.target.value as InspectAxis)}>
            {(['x', 'y', 'z'] as InspectAxis[]).map((value) => <option key={value} value={value}>{value.toUpperCase()}</option>)}
          </select>
        </Field>
        <Field text={tx('adv_insp_min_draft')}>
          <input style={{ ...input, width: 80 }} data-insp-min-draft type="number" min={0} max={89} step={0.5} value={minDraft} onChange={(event) => setMinDraft(Number(event.target.value))} />
        </Field>
      </Row>
      {metrics && (
        <section data-insp-metrics style={{ marginBottom: 12 }}>
          <strong style={{ fontSize: 12.5 }}>{tx('adv_insp_mass')}</strong>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              <tr><td style={cell}>{tx('adv_insp_volume')}</td><td style={cell} data-insp-volume>{fmt(metrics.volumeCm3)}</td></tr>
              <tr><td style={cell}>{tx('adv_insp_area')}</td><td style={cell} data-insp-area>{fmt(metrics.areaCm2)}</td></tr>
              <tr><td style={cell}>{tx('adv_insp_center')}</td><td style={cell} data-insp-center>{point(metrics.centerOfMass)}</td></tr>
              <tr><td style={cell}>{tx('adv_insp_bbox')}</td><td style={cell} data-insp-bbox>{point(metrics.bboxSize)}</td></tr>
              <tr><td style={cell}>{tx('adv_insp_triangles')}</td><td style={cell}>{metrics.triangles}</td></tr>
            </tbody>
          </table>
        </section>
      )}
      {draft && (
        <section data-insp-draft style={{ marginBottom: 12 }}>
          <strong style={{ fontSize: 12.5 }}>{tx('adv_insp_draft')}</strong>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              <tr><td style={cell}>{tx('adv_insp_positive')}</td><td style={cell} data-insp-positive>{fmt(draft.positivePct, 1)}% · {fmt(draft.positiveAreaCm2)} cm²</td></tr>
              <tr><td style={cell}>{tx('adv_insp_insufficient')}</td><td style={cell} data-insp-insufficient>{fmt(draft.insufficientPct, 1)}% · {fmt(draft.insufficientAreaCm2)} cm²</td></tr>
              <tr><td style={cell}>{tx('adv_insp_undercut')}</td><td style={cell} data-insp-undercut>{fmt(draft.undercutPct, 1)}% · {fmt(draft.undercutAreaCm2)} cm²</td></tr>
              <tr><td style={cell}>{tx('adv_insp_cap')}</td><td style={cell}>{draft.counts.cap} · {fmt(draft.capAreaCm2)} cm²</td></tr>
              <tr><td style={cell}>{tx('adv_insp_draft_range')}</td><td style={cell} data-insp-draft-range>{fmt(draft.minDraftDeg, 1)} … {fmt(draft.maxDraftDeg, 1)}</td></tr>
            </tbody>
          </table>
        </section>
      )}
      {surfaces && (
        <section data-insp-surfaces style={{ marginBottom: 12 }}>
          <strong style={{ fontSize: 12.5 }}>{tx('adv_insp_surfaces')}</strong>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              <tr><td style={cell}>{tx('adv_insp_planar_faces')}</td><td style={cell} data-insp-planar>{surfaces.planarFaces}</td></tr>
              <tr><td style={cell}>{tx('adv_insp_curved_regions')}</td><td style={cell} data-insp-curved>{surfaces.curvedRegions}</td></tr>
              <tr><td style={cell}>{tx('adv_insp_sharp_edges')}</td><td style={cell} data-insp-sharp>{surfaces.sharpEdges}</td></tr>
              <tr><td style={cell}>{tx('adv_insp_smooth_edges')}</td><td style={cell} data-insp-smooth>{surfaces.smoothEdges}</td></tr>
            </tbody>
          </table>
        </section>
      )}
      {comparison && other && (
        <section data-insp-compare-result style={{ marginBottom: 12 }}>
          <strong style={{ fontSize: 12.5 }}>{tx('adv_insp_compare')}: {other.name}</strong>
          <p data-insp-compare-status style={{ fontSize: 12, color: comparison.identical ? 'var(--accent)' : '#e0a05a', margin: '4px 0' }}>
            {tx(comparison.identical ? 'adv_insp_identical' : 'adv_insp_different')}
          </p>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              <tr><td style={cell}>{tx('adv_insp_delta_volume')}</td><td style={cell} data-insp-delta-volume>{fmt(comparison.deltaVolumeCm3)}</td></tr>
              <tr><td style={cell}>{tx('adv_insp_delta_area')}</td><td style={cell}>{fmt(comparison.deltaAreaCm2)}</td></tr>
              <tr><td style={cell}>{tx('adv_insp_delta_center')}</td><td style={cell}>{fmt(comparison.deltaCenterMm)}</td></tr>
              <tr><td style={cell}>{tx('adv_insp_delta_bbox')}</td><td style={cell}>{fmt(comparison.deltaBboxMm)}</td></tr>
            </tbody>
          </table>
        </section>
      )}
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
        onToast(`${tx('adv_fea_failed')}: ${thin ? tx('adv_fea_thin') : fileErrorMessage(error, t)}`)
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

  const scriptErrorDetail = (raw: string) => {
    const over = /^The script tried to create more than (\d+) bodies\.$/.exec(raw)
    if (over) return t('ui.adv_script_err_max_bodies', { max: over[1] })
    return t('ui.adv_script_err_runtime')
  }
  const run = () => {
    try {
      const output = runScript(code)
      setResult(output)
      if (output.error) {
        console.warn('Script failed', output.error)
        onToast(`${tx('adv_script_error')}: ${scriptErrorDetail(output.error)}`)
      } else onToast(tx('adv_script_done'))
    } catch (error) {
      console.warn('Script failed', error)
      onToast(`${tx('adv_script_error')}: ${tx('adv_script_err_runtime')}`)
    }
  }

  return (
    <div>
      <Note text={tx('adv_script_help')} />
      <div data-script-library style={{ marginBottom: 8 }}>
        <div style={{ fontSize: 12, marginBottom: 4 }}>{tx('adv_script_examples')}</div>
        <Row>
          {SCRIPT_EXAMPLES.map((example) => (
            <button key={example.id} data-script-example={example.id} style={button} onClick={() => setCode(example.code)}>{tx(example.titleKey)}</button>
          ))}
        </Row>
      </div>
      <textarea style={{ ...input, minHeight: 200, fontFamily: 'ui-monospace, monospace' }} value={code} onChange={(event) => setCode(event.target.value)} />
      <Row>
        <button data-script-run style={button} onClick={run}>{tx('adv_script_run')}</button>
        <button data-script-reset style={button} onClick={() => setCode(EXAMPLE_SCRIPT)}>{tx('adv_script_example')}</button>
        <button
          data-script-insert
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
            <button data-script-file={file.name} style={button} onClick={() => onExport({ data: file.contents, encoding: 'utf8', suggestedName: file.name, title: file.name })}>{file.name}</button>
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
