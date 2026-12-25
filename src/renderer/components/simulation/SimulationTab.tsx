import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { fileErrorMessage } from '../../i18n/fileErrors'
import type { ImportedMesh } from '../../store/useToolStore'
import { FEA_MATERIALS, analyzeStatic, type FeaResult } from '../../features/analysis/fea'
import { analyzeMotion, type MotionBody, type MotionResult } from '../../features/simulation/motion'
import { solvePoses, type Axis, type BodyBase, type Joint, type JointKind } from '../../features/assembly/kinematics'
import { APP_VERSION } from '../../utils/appVersion'

export interface SimulationExportRequest {
  data: string
  encoding: 'utf8' | 'base64'
  suggestedName: string
  title: string
}

export interface SimulationPose {
  id: string
  rotation: [number, number, number]
  position: [number, number, number]
}

interface SimulationTabProps {
  meshes: ImportedMesh[]
  selectedId?: string
  onPose: (poses: SimulationPose[]) => void
  onExport: (request: SimulationExportRequest) => void
  onToast: (message: string) => void
}

type Direction = 'down' | 'up' | 'x' | 'z'
type Fixture = 'bottom' | 'left' | 'right'
type Mode = 'strength' | 'motion' | 'operation'

interface LoadCase {
  id: string
  name: string
  force: number
  direction: Direction
  fixture: Fixture
}

const MM = 25
const unitsPerMillimetre = (mesh: ImportedMesh) => (mesh.sketchSource || mesh.labelKey?.startsWith('ui.sk_op_') ? MM : 1)
const clampResolution = (value: number) => Math.min(16, Math.max(6, Math.round(Number.isFinite(value) ? value : 10)))
const clampDuration = (value: number) => Math.max(0.1, Number.isFinite(value) ? value : 4)
const clampSteps = (value: number) => Math.min(240, Math.max(10, Math.round(Number.isFinite(value) ? value : 60)))
const validLoad = (entry: LoadCase) => Number.isFinite(entry.force) && entry.force > 0

function mmGeometry(geometry: ImportedMesh['geometry'], perUnit: number) {
  const clone = geometry.clone()
  if (perUnit !== 1) clone.scale(perUnit, perUnit, perUnit)
  return clone
}

const labelStyle = { fontSize: 12, color: 'var(--text-dim)', display: 'block', marginBottom: 3 } as const
const inputStyle = {
  width: '100%', padding: '5px 7px', fontSize: 12, borderRadius: 5,
  border: '1px solid var(--border)', background: 'var(--field-bg)', color: 'var(--text)',
} as const
const buttonStyle = {
  padding: '5px 10px', fontSize: 12, borderRadius: 5, cursor: 'pointer',
  border: '1px solid var(--border)', background: 'var(--accent-soft)', color: 'inherit',
} as const
const cardStyle = {
  border: '1px solid var(--border)', borderRadius: 8, padding: 10, marginBottom: 10,
  background: 'var(--panel-bg)',
} as const
const cellStyle = { padding: '4px 7px', borderBottom: '1px solid var(--border)', fontSize: 12, textAlign: 'left' as const }
const colors = ['#2b6cff', '#e05a2b', '#1f9d55', '#9b51e0', '#d4a017', '#008fa3']

function Field({ text, children }: { text: string; children: React.ReactNode }) {
  return <div style={{ minWidth: 92, flex: '0 0 auto' }}><span style={labelStyle}>{text}</span>{children}</div>
}

function Note({ text }: { text: string }) {
  return <p style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-dim)', margin: '0 0 10px' }}>{text}</p>
}

function Metric({ name, value, accent }: { name: string; value: string; accent?: string }) {
  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 6, padding: '7px 9px', minWidth: 125 }}>
      <div style={{ fontSize: 10.5, color: 'var(--text-dim)', marginBottom: 3 }}>{name}</div>
      <div style={{ fontSize: 14, fontWeight: 600, color: accent }}>{value}</div>
    </div>
  )
}

const stressColor = (ratio: number) => {
  const t = Math.min(1, Math.max(0, ratio))
  const hue = 235 - 235 * t
  return `hsl(${hue.toFixed(0)} 88% 48%)`
}

function StressPlot({ result, legend }: { result: FeaResult; legend: string }) {
  const field = result.field
  if (!field.length) return null
  const bounds = field.reduce((acc, point) => ({
    minX: Math.min(acc.minX, point.x), maxX: Math.max(acc.maxX, point.x),
    minY: Math.min(acc.minY, point.y), maxY: Math.max(acc.maxY, point.y),
    minZ: Math.min(acc.minZ, point.z), maxZ: Math.max(acc.maxZ, point.z),
  }), { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity })
  const center = {
    x: (bounds.minX + bounds.maxX) / 2,
    y: (bounds.minY + bounds.maxY) / 2,
    z: (bounds.minZ + bounds.maxZ) / 2,
  }
  const span = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY, bounds.maxZ - bounds.minZ, 1)
  const scale = 190 / span
  const project = (x: number, y: number, z: number) => {
    const dx = (x - center.x) * scale
    const dy = (y - center.y) * scale
    const dz = (z - center.z) * scale
    return { x: 320 + (dx - dz) * 0.866, y: 150 + (dx + dz) * 0.5 - dy }
  }
  const stride = Math.max(1, Math.ceil(field.length / 2600))
  const points = field.filter((_, index) => index % stride === 0)
    .map((point) => ({ ...project(point.x, point.y, point.z), depth: point.x + point.z - point.y, ratio: result.maxStress > 0 ? point.stress / result.maxStress : 0 }))
    .sort((a, b) => a.depth - b.depth)
  const size = Math.max(2.4, Math.min(5, 9 - Math.log2(points.length)))
  const hotspots = result.hotspots.slice(0, 5).map((spot) => project(spot.x, spot.y, spot.z))
  return (
    <div style={{ marginTop: 8 }}>
      <svg viewBox="0 0 640 300" style={{ width: '100%', maxWidth: 720, height: 'auto', display: 'block', background: 'var(--field-bg)', borderRadius: 6, border: '1px solid var(--border)' }}>
        <defs>
          <linearGradient id="sim-stress-gradient" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#2b4bd8" /><stop offset="0.25" stopColor="#00a8e8" />
            <stop offset="0.5" stopColor="#29c76f" /><stop offset="0.72" stopColor="#ffd400" />
            <stop offset="1" stopColor="#e02020" />
          </linearGradient>
        </defs>
        {points.map((point, index) => (
          <rect key={index} x={point.x - size / 2} y={point.y - size / 2} width={size} height={size} fill={stressColor(point.ratio)} opacity={0.88} />
        ))}
        {hotspots.map((spot, index) => (
          <circle key={index} cx={spot.x} cy={spot.y} r={7} fill="none" stroke="#ffffff" strokeWidth={1.6} />
        ))}
        <g transform="translate(34, 272)">
          <rect width="220" height="10" rx="2" fill="url(#sim-stress-gradient)" />
          <text x="0" y="24" fontSize="10" fill="currentColor">0</text>
          <text x="98" y="24" fontSize="10" fill="currentColor" textAnchor="middle">{legend}</text>
          <text x="220" y="24" fontSize="10" fill="currentColor" textAnchor="end">{result.maxStress.toFixed(1)} MPa</text>
        </g>
      </svg>
    </div>
  )
}

function TimelineChart({ motion, names }: { motion: MotionResult; names: Record<string, string> }) {
  const width = 620
  const height = 190
  const margin = { left: 38, right: 14, top: 12, bottom: 26 }
  const duration = Math.max(motion.cycleTime, 0.001)
  const xOf = (time: number) => margin.left + (time / duration) * (width - margin.left - margin.right)
  const yOf = (percent: number) => height - margin.bottom - (percent / 100) * (height - margin.top - margin.bottom)
  const lines = motion.joints.map((joint, index) => {
    const values = motion.series[joint.jointId] ?? []
    const min = values.length ? Math.min(...values) : 0
    const span = Math.max(joint.stroke, 1e-9)
    const points = values.map((value, sample) => (
      `${xOf(motion.times[sample] ?? 0).toFixed(1)},${yOf(((value - min) / span) * 100).toFixed(1)}`
    )).join(' ')
    return { id: joint.jointId, color: colors[index % colors.length], points }
  })
  return (
    <div style={{ marginTop: 8 }}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', maxWidth: 720, height: 'auto', display: 'block', background: 'var(--field-bg)', borderRadius: 6, border: '1px solid var(--border)' }}>
        {[0, 25, 50, 75, 100].map((percent) => (
          <g key={percent}>
            <line x1={margin.left} x2={width - margin.right} y1={yOf(percent)} y2={yOf(percent)} stroke="var(--border)" strokeWidth={0.7} />
            <text x={margin.left - 6} y={yOf(percent) + 3} fontSize="9" fill="currentColor" textAnchor="end">{percent}%</text>
          </g>
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => (
          <text key={fraction} x={xOf(duration * fraction)} y={height - 8} fontSize="9" fill="currentColor" textAnchor="middle">{(duration * fraction).toFixed(2)} s</text>
        ))}
        {lines.map((line) => (
          <polyline key={line.id} points={line.points} fill="none" stroke={line.color} strokeWidth={2.2} strokeLinejoin="round" />
        ))}
      </svg>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 6, fontSize: 11.5 }}>
        {motion.joints.map((joint, index) => (
          <span key={joint.jointId} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 12, height: 3, background: colors[index % colors.length], display: 'inline-block' }} />
            {names[joint.driverId] ?? joint.driverId} → {names[joint.drivenId] ?? joint.drivenId}
          </span>
        ))}
      </div>
    </div>
  )
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] ?? char
  ))
}

export default function SimulationTab({ meshes, selectedId, onPose, onExport, onToast }: SimulationTabProps) {
  const { t, i18n } = useTranslation()
  const tx = (key: string, options?: Record<string, unknown>) => t(`ui.${key}`, { defaultValue: key, ...(options ?? {}) }) as string
  const language = i18n.language

  const [mode, setMode] = useState<Mode>('strength')
  const [meshId, setMeshId] = useState(selectedId ?? meshes[0]?.id ?? '')
  const mesh = meshes.find((entry) => entry.id === meshId) ?? meshes[0]

  // ---- Part strength ----
  const [material, setMaterial] = useState('steel')
  const [resolution, setResolution] = useState(10)
  const [requiredFactor, setRequiredFactor] = useState(2)
  const caseCounter = useRef(1)
  const [cases, setCases] = useState<LoadCase[]>([
    { id: 'case-1', name: tx('sim_default_case'), force: 500, direction: 'down', fixture: 'bottom' },
  ])
  const [results, setResults] = useState<Record<string, FeaResult>>({})
  const [caseErrors, setCaseErrors] = useState<Record<string, string>>({})
  const [plotCaseId, setPlotCaseId] = useState('')
  const [strengthBusy, setStrengthBusy] = useState(false)
  const mountedRef = useRef(true)

  // ---- Assembly motion ----
  const baseRef = useRef<Record<string, BodyBase>>({})
  const jointCounter = useRef(1)
  const [joints, setJoints] = useState<Joint[]>([])
  const [driverId, setDriverId] = useState(meshes[0]?.id ?? '')
  const [drivenId, setDrivenId] = useState(meshes[1]?.id ?? meshes[0]?.id ?? '')
  const [kind, setKind] = useState<JointKind>('revolute')
  const [axis, setAxis] = useState<Axis>('y')
  const [speed, setSpeed] = useState(45)
  const [ratio, setRatio] = useState(1)
  const [minValue, setMinValue] = useState(-90)
  const [maxValue, setMaxValue] = useState(90)
  const [phase, setPhase] = useState(0)
  const [duration, setDuration] = useState(4)
  const [steps, setSteps] = useState(60)
  const [includeJointedPairs, setIncludeJointedPairs] = useState(false)
  const [motionResult, setMotionResult] = useState<MotionResult | null>(null)
  const [motionBusy, setMotionBusy] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [frameIndex, setFrameIndex] = useState(0)

  // ---- Operation check ----
  const [operationBusy, setOperationBusy] = useState(false)

  // Updating the pose changes the meshes prop and re-creates onPose. The ref
  // lets playback keep one clock and one base pose while it runs.
  const onPoseRef = useRef(onPose)
  onPoseRef.current = onPose

  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  useEffect(() => {
    if (!selectedId) return
    if (meshes.some((entry) => entry.id === selectedId)) setMeshId(selectedId)
  }, [selectedId, meshes])

  useEffect(() => {
    setResults({})
    setCaseErrors({})
    setPlotCaseId('')
    setMotionResult(null)
    setFrameIndex(0)
  }, [meshId])

  const rememberBases = (): Record<string, BodyBase> => {
    for (const entry of meshes) {
      if (!baseRef.current[entry.id]) {
        baseRef.current[entry.id] = {
          position: [entry.position[0], entry.position[1], entry.position[2]],
          rotation: [entry.rotation[0], entry.rotation[1], entry.rotation[2]],
        }
      }
    }
    return baseRef.current
  }

  const basePoseList = (): SimulationPose[] => {
    const base = rememberBases()
    return meshes.map((entry) => {
      const start = base[entry.id]
      return {
        id: entry.id,
        position: [start.position[0], start.position[1], start.position[2]],
        rotation: [start.rotation[0], start.rotation[1], start.rotation[2]],
      }
    })
  }

  const motionBodies = (): MotionBody[] => {
    const base = rememberBases()
    return meshes.map((entry) => {
      const start = base[entry.id]
      return {
        id: entry.id,
        name: entry.name,
        geometry: entry.geometry,
        position: [start.position[0], start.position[1], start.position[2]],
        rotation: [start.rotation[0], start.rotation[1], start.rotation[2]],
        scale: [entry.scale[0], entry.scale[1], entry.scale[2]],
      }
    })
  }

  const meshNames = useMemo(() => Object.fromEntries(meshes.map((entry) => [entry.id, entry.name])), [meshes])

  // ---- Strength computation ----
  const computeStrength = (list: LoadCase[]): { next: Record<string, FeaResult>; errors: Record<string, string> } => {
    const next: Record<string, FeaResult> = {}
    const errors: Record<string, string> = {}
    if (!mesh) return { next, errors }
    for (const entry of list) {
      if (!validLoad(entry)) {
        errors[entry.id] = tx('sim_invalid_load')
        continue
      }
      try {
        next[entry.id] = analyzeStatic(mmGeometry(mesh.geometry, unitsPerMillimetre(mesh)), {
          force: entry.force, direction: entry.direction, fixture: entry.fixture, material, resolution: clampResolution(resolution),
        })
      } catch (error) {
        const thin = error instanceof Error && (error as { code?: string }).code === 'too-thin'
        errors[entry.id] = thin ? tx('sim_too_thin') : `${tx('sim_failed')}: ${fileErrorMessage(error, t)}`
      }
    }
    return { next, errors }
  }

  const runStrength = () => {
    if (!mesh) { onToast(tx('sim_need_body')); return }
    if (cases.some((entry) => !validLoad(entry))) { onToast(tx('sim_invalid_load')); return }
    const safeResolution = clampResolution(resolution)
    if (safeResolution !== resolution) setResolution(safeResolution)
    setStrengthBusy(true)
    window.setTimeout(() => {
      const outcome = computeStrength(cases)
      if (!mountedRef.current) return
      setResults(outcome.next)
      setCaseErrors(outcome.errors)
      setPlotCaseId((current) => (current && outcome.next[current] ? current : cases.find((entry) => outcome.next[entry.id])?.id ?? ''))
      const firstError = cases.find((entry) => outcome.errors[entry.id])
      if (firstError) onToast(outcome.errors[firstError.id])
      setStrengthBusy(false)
    }, 30)
  }

  // ---- Motion computation ----
  const computeMotion = (): MotionResult | null => {
    if (meshes.length < 2) return null
    return analyzeMotion(joints, motionBodies(), {
      duration: clampDuration(duration), steps: clampSteps(steps), includeJointedPairs,
    })
  }

  const runMotion = () => {
    if (meshes.length < 2) { onToast(tx('sim_motion_needs_bodies')); return }
    if (!joints.length) { onToast(tx('sim_no_joints')); return }
    const safeDuration = clampDuration(duration)
    const safeSteps = clampSteps(steps)
    if (safeDuration !== duration) setDuration(safeDuration)
    if (safeSteps !== steps) setSteps(safeSteps)
    setMotionBusy(true)
    setPlaying(false)
    window.setTimeout(() => {
      const result = computeMotion()
      if (!mountedRef.current) return
      if (result) {
        setMotionResult(result)
        setFrameIndex(0)
      }
      setMotionBusy(false)
    }, 30)
  }

  const addJoint = () => {
    if (!driverId || !drivenId || driverId === drivenId) { onToast(tx('sim_need_two')); return }
    const id = `joint-${jointCounter.current++}`
    setJoints((list) => [...list, {
      id, kind, driverId, drivenId, axis,
      speed: Number.isFinite(speed) ? speed : 45,
      ratio: Number.isFinite(ratio) && ratio !== 0 ? ratio : 1,
      min: Number.isFinite(minValue) ? minValue : -90,
      max: Number.isFinite(maxValue) ? maxValue : 90,
      phase: Number.isFinite(phase) ? phase : 0,
    }])
    setMotionResult(null)
    onToast(tx('sim_joint_added'))
  }

  const removeJoint = (id: string) => {
    setJoints((list) => list.filter((entry) => entry.id !== id))
    setMotionResult(null)
  }

  useEffect(() => {
    if (!playing) return
    const base = rememberBases()
    const safeDuration = clampDuration(duration)
    const safeSteps = clampSteps(steps)
    const start = performance.now()
    let raf = 0
    const tick = () => {
      const elapsed = (performance.now() - start) / 1000
      const time = elapsed % safeDuration
      const poses = solvePoses(joints, base, time)
      onPoseRef.current([...poses.values()].map((pose) => ({ id: pose.id, rotation: [...pose.rotation] as [number, number, number], position: [...pose.position] as [number, number, number] })))
      setFrameIndex(Math.min(safeSteps, Math.round((time / safeDuration) * safeSteps)))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, joints, duration, steps])

  const stopPlayback = () => setPlaying(false)

  const resetPose = () => {
    setPlaying(false)
    onPose(basePoseList())
    setFrameIndex(0)
    onToast(tx('sim_reset_done'))
  }

  const scrubTo = (index: number) => {
    if (!motionResult) return
    const clamped = Math.min(motionResult.frames.length - 1, Math.max(0, index))
    setFrameIndex(clamped)
    setPlaying(false)
    const frame = motionResult.frames[clamped]
    if (frame) {
      onPose(frame.poses.map((pose) => ({ id: pose.id, rotation: [...pose.rotation] as [number, number, number], position: [...pose.position] as [number, number, number] })))
    }
  }

  // ---- Operation check ----
  const canMotion = meshes.length >= 2 && joints.length > 0
  const runFullCheck = () => {
    if (!mesh) { onToast(tx('sim_need_body')); return }
    if (cases.some((entry) => !validLoad(entry))) { onToast(tx('sim_invalid_load')); return }
    const safeResolution = clampResolution(resolution)
    if (safeResolution !== resolution) setResolution(safeResolution)
    setOperationBusy(true)
    setStrengthBusy(true)
    setMotionBusy(canMotion)
    setPlaying(false)
    window.setTimeout(() => {
      const outcome = computeStrength(cases)
      const motion = canMotion ? computeMotion() : null
      if (!mountedRef.current) return
      setResults(outcome.next)
      setCaseErrors(outcome.errors)
      setPlotCaseId((current) => (current && outcome.next[current] ? current : cases.find((entry) => outcome.next[entry.id])?.id ?? ''))
      const firstError = cases.find((entry) => outcome.errors[entry.id])
      if (firstError) onToast(outcome.errors[firstError.id])
      if (motion) {
        setMotionResult(motion)
        setFrameIndex(0)
      }
      setOperationBusy(false)
      setStrengthBusy(false)
      setMotionBusy(false)
    }, 30)
  }

  const casesPassed = cases.filter((entry) => {
    const result = results[entry.id]
    return Boolean(result && result.converged && result.safetyFactor >= requiredFactor)
  }).length
  const strengthRun = Object.keys(results).length > 0
  const strengthOk = cases.length > 0 && casesPassed === cases.length
  const motionRun = Boolean(motionResult)
  const collisionCount = motionResult?.collisions.length ?? 0
  const limitHits = motionResult?.joints.reduce((sum, entry) => sum + (entry.limitHits > 0 ? 1 : 0), 0) ?? 0
  const incomplete = !strengthRun || !motionRun
  const verdictKey = incomplete ? 'sim_verdict_incomplete' : strengthOk && collisionCount === 0 && limitHits === 0 ? 'sim_verdict_ready' : 'sim_verdict_changes'
  const verdictColor = verdictKey === 'sim_verdict_ready' ? '#1f9d55' : verdictKey === 'sim_verdict_changes' ? '#e05a2b' : '#d4a017'
  const activeResult = results[plotCaseId] ?? results[cases.find((entry) => results[entry.id])?.id ?? '']
  const activeCase = cases.find((entry) => results[entry.id] === activeResult)

  const buildReportHtml = (): string => {
    const rows: string[] = []
    for (const entry of cases) {
      const result = results[entry.id]
      const status = caseErrors[entry.id] ? caseErrors[entry.id] : result
        ? `${result.converged && result.safetyFactor >= requiredFactor ? tx('sim_pass') : tx('sim_fail')}`
        : tx('sim_not_run')
      rows.push(`<tr><td>${escapeHtml(entry.name || entry.id)}</td><td>${escapeHtml(entry.force.toFixed(1))}</td><td>${result ? result.maxStress.toFixed(1) : '—'}</td><td>${result ? result.maxDisplacement.toFixed(3) : '—'}</td><td>${result ? result.safetyFactor.toFixed(2) : '—'}</td><td>${result ? result.massKg.toFixed(3) : '—'}</td><td>${escapeHtml(status)}</td></tr>`)
    }
    const motionRows = motionResult
      ? motionResult.joints.map((entry) => `<tr><td>${escapeHtml(meshNames[entry.driverId] ?? entry.driverId)}</td><td>${escapeHtml(meshNames[entry.drivenId] ?? entry.drivenId)}</td><td>${escapeHtml(entry.kind)}</td><td>${escapeHtml(entry.axis)}</td><td>${entry.stroke.toFixed(1)}</td><td>${entry.maxSpeed.toFixed(1)}</td><td>${entry.maxAcceleration.toFixed(2)}</td><td>${entry.limitHits}</td></tr>`).join('')
      : ''
    const collisionRows = motionResult?.collisions.length
      ? motionResult.collisions.map((entry) => `<tr><td>${escapeHtml(entry.aName)}</td><td>${escapeHtml(entry.bName)}</td><td>${entry.maxPenetration.toFixed(2)}</td><td>${entry.firstTime.toFixed(2)}</td></tr>`).join('')
      : ''
    const motionSection = motionResult
      ? `<table><thead><tr><th>${escapeHtml(tx('sim_driver'))}</th><th>${escapeHtml(tx('sim_driven'))}</th><th>${escapeHtml(tx('sim_joint_kind'))}</th><th>${escapeHtml(tx('sim_axis'))}</th><th>${escapeHtml(tx('sim_stroke'))}</th><th>${escapeHtml(tx('sim_max_speed'))}</th><th>${escapeHtml(tx('sim_max_accel'))}</th><th>${escapeHtml(tx('sim_limit_hits'))}</th></tr></thead><tbody>${motionRows}</tbody></table>
        <p><strong>${escapeHtml(tx('sim_collisions'))}:</strong> ${collisionCount === 0 ? escapeHtml(tx('sim_no_collisions')) : collisionCount}</p>
        ${collisionRows ? `<table><thead><tr><th>${escapeHtml(tx('sim_driver'))}</th><th>${escapeHtml(tx('sim_driven'))}</th><th>${escapeHtml(tx('sim_penetration'))}, mm</th><th>${escapeHtml(tx('sim_timeline'))}, s</th></tr></thead><tbody>${collisionRows}</tbody></table>` : ''}
        <p>${escapeHtml(tx('sim_clearance'))}: ${motionResult.minClearance.toFixed(2)} mm · ${escapeHtml(tx('sim_cycle_time'))}: ${motionResult.cycleTime.toFixed(2)} s</p>
        <p><strong>${escapeHtml(tx('sim_check_jointed'))}:</strong> ${escapeHtml(motionResult.includeJointedPairs ? tx('sim_jointed_checked') : tx('sim_jointed_skipped'))}</p>`
      : `<p>${escapeHtml(tx('sim_no_motion'))}</p>`
    return `<!doctype html><html lang="${escapeHtml(language)}"><head><meta charset="utf-8"><title>${escapeHtml(tx('sim_report_title'))}</title>
<style>body{font-family:Segoe UI,Arial,sans-serif;color:#1b2330;margin:32px;line-height:1.5}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:24px 0 8px;border-bottom:2px solid #d7dde6;padding-bottom:4px}.meta{color:#5b6675;font-size:12px;margin-bottom:16px}.verdict{display:inline-block;padding:8px 14px;border-radius:6px;font-weight:700;color:#fff;background:${verdictColor}}table{border-collapse:collapse;width:100%;font-size:12.5px;margin:8px 0}th,td{border:1px solid #ccd4df;padding:5px 8px;text-align:left}th{background:#eef2f7}footer{margin-top:28px;color:#6b7685;font-size:11px;border-top:1px solid #d7dde6;padding-top:8px}</style></head>
<body><h1>${escapeHtml(tx('sim_report_title'))}</h1><div class="meta">${escapeHtml(tx('sim_report_generated'))}: ${new Date().toLocaleString()}</div>
<p>${escapeHtml(tx('sim_subtitle'))}</p>
<h2>${escapeHtml(tx('sim_overall'))}</h2><div class="verdict">${escapeHtml(tx(verdictKey))}</div>
<p>${escapeHtml(tx('sim_cases_passed', { passed: casesPassed, total: cases.length }))} · ${escapeHtml(tx('sim_required_sf'))}: ${requiredFactor.toFixed(2)}</p>
<h2>${escapeHtml(tx('sim_section_strength'))}</h2>
<table><thead><tr><th>${escapeHtml(tx('sim_case'))}</th><th>${escapeHtml(tx('sim_load_force'))}</th><th>${escapeHtml(tx('sim_max_stress'))}, MPa</th><th>${escapeHtml(tx('sim_max_disp'))}, mm</th><th>${escapeHtml(tx('sim_safety'))}</th><th>${escapeHtml(tx('sim_mass'))}, kg</th><th>${escapeHtml(tx('sim_status'))}</th></tr></thead><tbody>${rows.join('')}</tbody></table>
<h2>${escapeHtml(tx('sim_section_motion'))}</h2>${motionSection}
<h2>${escapeHtml(tx('sim_check_limits'))}</h2><p>${escapeHtml(motionRun ? (limitHits === 0 ? tx('sim_limits_ok') : tx('sim_limits_hit', { count: limitHits })) : tx('sim_no_motion'))}</p>
<p style="font-size:11.5px;color:#5b6675">${escapeHtml(tx('sim_disclaimer'))}</p>
<footer>SymCad ${APP_VERSION} · ${escapeHtml(tx('sim_report_title'))}</footer></body></html>`
  }

  const exportReport = () => {
    onExport({ data: buildReportHtml(), encoding: 'utf8', suggestedName: 'symcad-simulation-report.html', title: tx('sim_export_report') })
    onToast(tx('sim_export_done'))
  }

  const directionLabel = (value: Direction) => value === 'down' ? tx('sim_direction_down') : value === 'up' ? tx('sim_direction_up') : value === 'x' ? tx('sim_direction_x') : tx('sim_direction_z')
  const fixtureLabel = (value: Fixture) => value === 'bottom' ? tx('sim_fixture_bottom') : value === 'left' ? tx('sim_fixture_left') : tx('sim_fixture_right')
  const kindLabel = (value: JointKind) => value === 'revolute' ? tx('sim_kind_revolute') : value === 'prismatic' ? tx('sim_kind_prismatic') : value === 'gear' ? tx('sim_kind_gear') : tx('sim_kind_rack')

  const modeButton = (key: Mode, text: string) => (
    <button
      data-sim-mode={key}
      onClick={() => { setMode(key); setPlaying(false) }}
      style={{ ...buttonStyle, background: mode === key ? 'var(--accent-soft-strong)' : 'transparent', borderColor: mode === key ? 'var(--accent-line)' : 'var(--border)' }}
    >{text}</button>
  )

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
        <div>
          <strong style={{ fontSize: 14 }}>{tx('sim_title')}</strong>
          <p style={{ fontSize: 11.5, color: 'var(--text-dim)', margin: '3px 0 0' }}>{tx('sim_subtitle')}</p>
        </div>
        <button style={buttonStyle} onClick={exportReport}>{tx('sim_export_report')}</button>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
        {modeButton('strength', tx('sim_mode_strength'))}
        {modeButton('motion', tx('sim_mode_motion'))}
        {modeButton('operation', tx('sim_mode_operation'))}
      </div>

      {mode === 'strength' && (
        <div>
          <Note text={tx('sim_strength_help')} />
          <div style={{ ...cardStyle, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <Field text={tx('sim_body')}>
              <select style={{ ...inputStyle, minWidth: 150 }} value={mesh?.id ?? ''} onChange={(event) => setMeshId(event.target.value)}>
                {meshes.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>
            </Field>
            <Field text={tx('sim_material')}>
              <select style={{ ...inputStyle, minWidth: 130 }} value={material} onChange={(event) => setMaterial(event.target.value)}>
                {FEA_MATERIALS.map((entry) => <option key={entry.id} value={entry.id}>{tx(entry.labelKey.replace('ui.', ''))}</option>)}
              </select>
            </Field>
            <Field text={tx('sim_mesh_res')}>
              <input style={{ ...inputStyle, width: 70 }} type="number" min={6} max={16} value={resolution} onChange={(event) => setResolution(Number(event.target.value))} />
            </Field>
            <Field text={tx('sim_required_sf')}>
              <input style={{ ...inputStyle, width: 76 }} type="number" min={1} step={0.1} value={requiredFactor} onChange={(event) => setRequiredFactor(Math.max(1, Number(event.target.value) || 1))} />
            </Field>
          </div>

          <div style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <strong style={{ fontSize: 12.5 }}>{tx('sim_load_cases')}</strong>
              <button style={buttonStyle} onClick={() => {
                const id = `case-${caseCounter.current++}`
                setCases((list) => [...list, { id, name: `${tx('sim_default_case')} ${caseCounter.current}`, force: 500, direction: 'down', fixture: 'bottom' }])
              }}>{tx('sim_add_case')}</button>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={cellStyle}>{tx('sim_load_name')}</th>
                    <th style={cellStyle}>{tx('sim_load_force')}</th>
                    <th style={cellStyle}>{tx('sim_direction')}</th>
                    <th style={cellStyle}>{tx('sim_fixture')}</th>
                    <th style={cellStyle} />
                  </tr>
                </thead>
                <tbody>
                  {cases.map((entry) => (
                    <tr key={entry.id}>
                      <td style={cellStyle}><input style={inputStyle} value={entry.name} onChange={(event) => setCases((list) => list.map((item) => item.id === entry.id ? { ...item, name: event.target.value } : item))} /></td>
                      <td style={cellStyle}><input style={{ ...inputStyle, width: 90 }} type="number" value={entry.force} onChange={(event) => setCases((list) => list.map((item) => item.id === entry.id ? { ...item, force: Number(event.target.value) } : item))} /></td>
                      <td style={cellStyle}>
                        <select style={{ ...inputStyle, minWidth: 100 }} value={entry.direction} onChange={(event) => setCases((list) => list.map((item) => item.id === entry.id ? { ...item, direction: event.target.value as Direction } : item))}>
                          {(['down', 'up', 'x', 'z'] as const).map((value) => <option key={value} value={value}>{directionLabel(value)}</option>)}
                        </select>
                      </td>
                      <td style={cellStyle}>
                        <select style={{ ...inputStyle, minWidth: 110 }} value={entry.fixture} onChange={(event) => setCases((list) => list.map((item) => item.id === entry.id ? { ...item, fixture: event.target.value as Fixture } : item))}>
                          {(['bottom', 'left', 'right'] as const).map((value) => <option key={value} value={value}>{fixtureLabel(value)}</option>)}
                        </select>
                      </td>
                      <td style={cellStyle}>
                        <button style={buttonStyle} disabled={cases.length <= 1} onClick={() => setCases((list) => list.filter((item) => item.id !== entry.id))}>{tx('sim_remove_case')}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
              <button data-sim-run-strength style={buttonStyle} disabled={strengthBusy || operationBusy} onClick={runStrength}>{strengthBusy ? tx('sim_running') : tx('sim_run_strength')}</button>
              {cases.filter((entry) => caseErrors[entry.id]).map((entry) => <span key={entry.id} style={{ fontSize: 11.5, color: '#e05a2b' }}>{entry.name}: {caseErrors[entry.id]}</span>)}
            </div>
          </div>

          <div style={cardStyle}>
            <strong style={{ fontSize: 12.5, display: 'block', marginBottom: 8 }}>{tx('sim_results')}</strong>
            {Object.keys(results).length ? (
              <>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                  {cases.filter((entry) => results[entry.id]).map((entry) => (
                    <button key={entry.id} data-sim-result-case={entry.id} style={{ ...buttonStyle, background: plotCaseId === entry.id ? 'var(--accent-soft-strong)' : 'transparent' }} onClick={() => setPlotCaseId(entry.id)}>
                      {entry.name}: {results[entry.id].converged && results[entry.id].safetyFactor >= requiredFactor ? tx('sim_pass') : tx('sim_fail')}
                    </button>
                  ))}
                </div>
                {activeResult && (
                  <>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                      <Metric name={tx('sim_max_stress')} value={`${activeResult.maxStress.toFixed(1)} MPa`} />
                      <Metric name={tx('sim_max_disp')} value={`${activeResult.maxDisplacement.toFixed(3)} mm`} />
                      <Metric name={tx('sim_safety')} value={activeResult.safetyFactor.toFixed(2)} accent={activeResult.safetyFactor >= requiredFactor ? '#1f9d55' : '#e05a2b'} />
                      <Metric name={tx('sim_status')} value={activeResult.converged && activeResult.safetyFactor >= requiredFactor ? tx('sim_pass') : tx('sim_fail')} accent={activeResult.converged && activeResult.safetyFactor >= requiredFactor ? '#1f9d55' : '#e05a2b'} />
                      <Metric name={tx('sim_recommended_load')} value={`${(activeCase ? activeCase.force * (activeResult.safetyFactor / Math.max(1, requiredFactor)) : 0).toFixed(0)} N`} />
                      <Metric name={tx('sim_mass')} value={`${activeResult.massKg.toFixed(3)} kg`} />
                      <Metric name={tx('sim_mesh')} value={`${activeResult.elements} / ${activeResult.nodes}`} />
                      <Metric name={tx('sim_grid')} value={`${activeResult.gridSize.toFixed(2)} mm`} />
                      <Metric name={tx('sim_iterations')} value={`${activeResult.iterations} · ${activeResult.converged ? tx('sim_converged') : tx('sim_not_converged')}`} />
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 2 }}>{tx('sim_field_title')}</div>
                    <StressPlot result={activeResult} legend={tx('sim_field_legend')} />
                    {activeResult.hotspots.length > 0 && (
                      <Note text={`${tx('sim_hotspots')}: ${activeResult.hotspots.slice(0, 3).map((spot) => `${spot.stress.toFixed(1)} MPa`).join(', ')}`} />
                    )}
                  </>
                )}
              </>
            ) : <Note text={tx('sim_no_results')} />}
          </div>
        </div>
      )}

      {mode === 'motion' && (
        <div>
          <Note text={tx('sim_motion_help')} />
          <div style={{ ...cardStyle, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <Field text={tx('sim_driver')}>
              <select style={{ ...inputStyle, minWidth: 115 }} value={driverId} onChange={(event) => setDriverId(event.target.value)}>
                {meshes.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>
            </Field>
            <Field text={tx('sim_driven')}>
              <select style={{ ...inputStyle, minWidth: 115 }} value={drivenId} onChange={(event) => setDrivenId(event.target.value)}>
                {meshes.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>
            </Field>
            <Field text={tx('sim_joint_kind')}>
              <select style={{ ...inputStyle, minWidth: 125 }} value={kind} onChange={(event) => setKind(event.target.value as JointKind)}>
                {(['revolute', 'prismatic', 'gear', 'rack'] as const).map((value) => <option key={value} value={value}>{kindLabel(value)}</option>)}
              </select>
            </Field>
            <Field text={tx('sim_axis')}>
              <select style={{ ...inputStyle, width: 62 }} value={axis} onChange={(event) => setAxis(event.target.value as Axis)}>
                {(['x', 'y', 'z'] as const).map((value) => <option key={value} value={value}>{value.toUpperCase()}</option>)}
              </select>
            </Field>
            <Field text={tx('sim_motion_speed')}><input style={{ ...inputStyle, width: 78 }} type="number" value={speed} onChange={(event) => setSpeed(Number(event.target.value))} /></Field>
            <Field text={tx('sim_ratio')}><input style={{ ...inputStyle, width: 68 }} type="number" step={0.1} value={ratio} onChange={(event) => setRatio(Number(event.target.value))} /></Field>
            <Field text={tx('sim_min')}><input style={{ ...inputStyle, width: 74 }} type="number" value={minValue} onChange={(event) => setMinValue(Number(event.target.value))} /></Field>
            <Field text={tx('sim_max')}><input style={{ ...inputStyle, width: 74 }} type="number" value={maxValue} onChange={(event) => setMaxValue(Number(event.target.value))} /></Field>
            <Field text={tx('sim_phase')}><input style={{ ...inputStyle, width: 70 }} type="number" value={phase} onChange={(event) => setPhase(Number(event.target.value))} /></Field>
            <button data-sim-add-joint style={buttonStyle} onClick={addJoint}>{tx('sim_add_joint')}</button>
          </div>

          <div style={cardStyle}>
            <strong style={{ fontSize: 12.5, display: 'block', marginBottom: 8 }}>{tx('sim_joints')}</strong>
            {joints.length ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={cellStyle}>{tx('sim_driver')}</th><th style={cellStyle}>{tx('sim_driven')}</th>
                      <th style={cellStyle}>{tx('sim_joint_kind')}</th><th style={cellStyle}>{tx('sim_axis')}</th>
                      <th style={cellStyle}>{tx('sim_motion_speed')}</th><th style={cellStyle}>{tx('sim_ratio')}</th>
                      <th style={cellStyle}>{tx('sim_min')}</th><th style={cellStyle}>{tx('sim_max')}</th>
                      <th style={cellStyle}>{tx('sim_phase')}</th><th style={cellStyle} />
                    </tr>
                  </thead>
                  <tbody>
                    {joints.map((entry) => (
                      <tr key={entry.id}>
                        <td style={cellStyle}>{meshNames[entry.driverId] ?? entry.driverId}</td>
                        <td style={cellStyle}>{meshNames[entry.drivenId] ?? entry.drivenId}</td>
                        <td style={cellStyle}>{kindLabel(entry.kind)}</td>
                        <td style={cellStyle}>{entry.axis.toUpperCase()}</td>
                        <td style={cellStyle}>{entry.speed}</td><td style={cellStyle}>{entry.ratio}</td>
                        <td style={cellStyle}>{entry.min}</td><td style={cellStyle}>{entry.max}</td>
                        <td style={cellStyle}>{entry.phase}</td>
                        <td style={cellStyle}><button style={buttonStyle} onClick={() => removeJoint(entry.id)}>{tx('sim_remove_case')}</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <Note text={tx('sim_no_joints')} />}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', marginTop: 10 }}>
              <Field text={tx('sim_duration')}><input style={{ ...inputStyle, width: 80 }} type="number" min={0.1} step={0.5} value={duration} onChange={(event) => setDuration(Number(event.target.value))} /></Field>
              <Field text={tx('sim_samples')}><input style={{ ...inputStyle, width: 80 }} type="number" min={10} max={240} value={steps} onChange={(event) => setSteps(Number(event.target.value))} /></Field>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, paddingBottom: 6, flex: '0 1 auto' }}>
                <input data-sim-check-jointed type="checkbox" checked={includeJointedPairs} onChange={(event) => {
                  setIncludeJointedPairs(event.target.checked)
                  setMotionResult(null)
                  setFrameIndex(0)
                  setPlaying(false)
                }} />
                {tx('sim_check_jointed')}
              </label>
              <button data-sim-run-motion style={buttonStyle} disabled={motionBusy || operationBusy} onClick={runMotion}>{motionBusy ? tx('sim_running_motion') : tx('sim_run_motion')}</button>
              <button data-sim-play style={buttonStyle} onClick={() => { if (!joints.length) { onToast(tx('sim_no_joints')); return } setPlaying(true) }}>{tx('sim_play_view')}</button>
              <button style={buttonStyle} onClick={stopPlayback}>{tx('sim_stop')}</button>
              <button data-sim-reset style={buttonStyle} onClick={resetPose}>{tx('sim_reset_pose')}</button>
            </div>
            {motionResult && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10 }}>
                <span style={{ fontSize: 11.5, color: 'var(--text-dim)', whiteSpace: 'nowrap' }}>{tx('sim_timeline')}</span>
                <input
                  data-sim-scrub type="range" min={0} max={Math.max(0, motionResult.frames.length - 1)} value={Math.min(frameIndex, Math.max(0, motionResult.frames.length - 1))}
                  onChange={(event) => scrubTo(Number(event.target.value))} style={{ flex: 1 }} />
                <span style={{ fontSize: 11.5, minWidth: 70, textAlign: 'right' }}>
                  {(motionResult.times[Math.min(frameIndex, motionResult.times.length - 1)] ?? 0).toFixed(2)} / {motionResult.cycleTime.toFixed(2)} s
                </span>
              </div>
            )}
            <div style={{ marginTop: 8 }}><Note text={tx('sim_motion_note')} /></div>
          </div>

          <div style={cardStyle}>
            <strong style={{ fontSize: 12.5, display: 'block', marginBottom: 8 }}>{tx('sim_motion_results')}</strong>
            {motionResult ? (
              <>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                  <Metric name={tx('sim_cycle_time')} value={`${motionResult.cycleTime.toFixed(2)} s`} />
                  <Metric name={tx('sim_max_speed')} value={`${motionResult.maxSpeed.toFixed(1)} /s`} />
                  <Metric name={tx('sim_max_accel')} value={`${motionResult.maxAcceleration.toFixed(1)} /s²`} />
                  <Metric name={tx('sim_collisions')} value={collisionCount === 0 ? tx('sim_no_collisions') : String(collisionCount)} accent={collisionCount === 0 ? '#1f9d55' : '#e05a2b'} />
                  <Metric name={tx('sim_penetration')} value={`${motionResult.collisions.reduce((best, entry) => Math.max(best, entry.maxPenetration), 0).toFixed(2)} mm`} />
                  <Metric name={tx('sim_clearance')} value={`${motionResult.minClearance.toFixed(2)} mm`} />
                  <Metric name={tx('sim_limit_hits')} value={String(motionResult.joints.reduce((sum, entry) => sum + entry.limitHits, 0))} />
                </div>
                {motionResult.collisions.length > 0 && (
                  <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 10 }}>
                    <thead><tr><th style={cellStyle}>{tx('sim_driver')}</th><th style={cellStyle}>{tx('sim_driven')}</th><th style={cellStyle}>{tx('sim_penetration')}, mm</th><th style={cellStyle}>{tx('sim_timeline')}, s</th><th style={cellStyle}>{tx('sim_samples')}</th></tr></thead>
                    <tbody>
                      {motionResult.collisions.map((entry) => (
                        <tr key={`${entry.aId}-${entry.bId}`}>
                          <td style={cellStyle}>{entry.aName}</td><td style={cellStyle}>{entry.bName}</td>
                          <td style={{ ...cellStyle, color: '#e05a2b', fontWeight: 600 }}>{entry.maxPenetration.toFixed(2)}</td>
                          <td style={cellStyle}>{entry.firstTime.toFixed(2)}</td><td style={cellStyle}>{entry.frames}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 8 }}>
                  <thead><tr><th style={cellStyle}>{tx('sim_driver')}</th><th style={cellStyle}>{tx('sim_driven')}</th><th style={cellStyle}>{tx('sim_stroke')}</th><th style={cellStyle}>{tx('sim_max_speed')}</th><th style={cellStyle}>{tx('sim_max_accel')}</th><th style={cellStyle}>{tx('sim_limit_hits')}</th></tr></thead>
                  <tbody>
                    {motionResult.joints.map((entry) => (
                      <tr key={entry.jointId}>
                        <td style={cellStyle}>{meshNames[entry.driverId] ?? entry.driverId}</td>
                        <td style={cellStyle}>{meshNames[entry.drivenId] ?? entry.drivenId}</td>
                        <td style={cellStyle}>{entry.stroke.toFixed(1)}</td>
                        <td style={cellStyle}>{entry.maxSpeed.toFixed(1)} /s</td>
                        <td style={cellStyle}>{entry.maxAcceleration.toFixed(1)} /s²</td>
                        <td style={{ ...cellStyle, color: entry.limitHits > 0 ? '#d4a017' : undefined }}>{entry.limitHits}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {motionResult.bodies.some((entry) => entry.maxTravel > 0.001 || entry.maxRotation > 0.001) && (
                  <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 8 }}>
                    <thead><tr><th style={cellStyle}>{tx('sim_moving_bodies')}</th><th style={cellStyle}>{tx('sim_max_travel')}, mm</th><th style={cellStyle}>{tx('sim_max_rotation')}, °</th></tr></thead>
                    <tbody>
                      {motionResult.bodies.map((entry) => (
                        <tr key={entry.id}>
                          <td style={cellStyle}>{entry.name}</td><td style={cellStyle}>{entry.maxTravel.toFixed(1)}</td><td style={cellStyle}>{entry.maxRotation.toFixed(1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <div style={{ fontSize: 12, fontWeight: 600 }}>{tx('sim_chart_title')}</div>
                <TimelineChart motion={motionResult} names={meshNames} />
              </>
            ) : <Note text={tx('sim_not_run')} />}
          </div>
        </div>
      )}

      {mode === 'operation' && (
        <div>
          <Note text={tx('sim_operation_help')} />
          <div style={{ ...cardStyle, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button data-sim-run-all style={buttonStyle} disabled={operationBusy} onClick={runFullCheck}>{operationBusy ? tx('sim_running_all') : tx('sim_run_all')}</button>
            <span style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>{tx('sim_section_summary')}</span>
          </div>
          <div style={{ ...cardStyle, borderColor: verdictColor }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>{tx('sim_overall')}</div>
                <div data-sim-verdict style={{ fontSize: 18, fontWeight: 700, color: verdictColor }}>{tx(verdictKey)}</div>
              </div>
              <Metric name={tx('sim_required_sf')} value={requiredFactor.toFixed(2)} />
              <Metric name={tx('sim_cases_passed', { passed: casesPassed, total: cases.length })} value={`${casesPassed} / ${cases.length}`} accent={strengthOk ? '#1f9d55' : strengthRun ? '#e05a2b' : '#d4a017'} />
              <Metric name={tx('sim_collisions')} value={motionRun ? String(collisionCount) : tx('sim_not_run')} accent={motionRun && collisionCount === 0 ? '#1f9d55' : motionRun ? '#e05a2b' : undefined} />
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr><th style={cellStyle}>{tx('sim_section_summary')}</th><th style={cellStyle}>{tx('sim_status')}</th><th style={cellStyle}>{tx('sim_overall')}</th></tr></thead>
              <tbody>
                <tr>
                  <td style={cellStyle}>{tx('sim_check_strength')}</td>
                  <td style={cellStyle}>{strengthRun ? tx('sim_cases_passed', { passed: casesPassed, total: cases.length }) : tx('sim_no_strength')}</td>
                  <td style={{ ...cellStyle, fontWeight: 600, color: strengthOk ? '#1f9d55' : strengthRun ? '#e05a2b' : '#d4a017' }}>
                    {strengthRun ? (strengthOk ? tx('sim_pass') : tx('sim_fail')) : tx('sim_verdict_incomplete')}
                  </td>
                </tr>
                <tr>
                  <td style={cellStyle}>{tx('sim_check_motion')}</td>
                  <td style={cellStyle}>{motionRun ? (collisionCount === 0 ? tx('sim_no_collisions') : tx('sim_collisions') + `: ${collisionCount}`) : tx('sim_no_motion')}</td>
                  <td style={{ ...cellStyle, fontWeight: 600, color: motionRun ? (collisionCount === 0 ? '#1f9d55' : '#e05a2b') : '#d4a017' }}>
                    {motionRun ? (collisionCount === 0 ? tx('sim_pass') : tx('sim_fail')) : tx('sim_verdict_incomplete')}
                  </td>
                </tr>
                <tr>
                  <td style={cellStyle}>{tx('sim_check_limits')}</td>
                  <td style={cellStyle}>{motionRun ? (limitHits === 0 ? tx('sim_limits_ok') : tx('sim_limits_hit', { count: limitHits })) : tx('sim_no_motion')}</td>
                  <td style={{ ...cellStyle, fontWeight: 600, color: motionRun ? (limitHits === 0 ? '#1f9d55' : '#d4a017') : '#d4a017' }}>
                    {motionRun ? (limitHits === 0 ? tx('sim_pass') : tx('sim_fail')) : tx('sim_verdict_incomplete')}
                  </td>
                </tr>
              </tbody>
            </table>
            {motionResult && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                <Metric name={tx('sim_cycle_time')} value={`${motionResult.cycleTime.toFixed(2)} s`} />
                <Metric name={tx('sim_max_speed')} value={`${motionResult.maxSpeed.toFixed(1)} /s`} />
                <Metric name={tx('sim_max_accel')} value={`${motionResult.maxAcceleration.toFixed(1)} /s²`} />
                <Metric name={tx('sim_clearance')} value={`${motionResult.minClearance.toFixed(2)} mm`} />
              </div>
            )}
            <div style={{ marginTop: 10 }}><Note text={tx('sim_disclaimer')} /></div>
          </div>
        </div>
      )}
    </div>
  )
}
