import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { LucideIcon } from 'lucide-react'
import {
  Box, Calculator, Check, CheckCheck, Cuboid, Download, Eye, EyeOff, Image as ImageIcon, Layers, Lock, LockOpen, Magnet, Maximize2, Minus, Move3D, Plus, Redo2, RotateCcw, Ruler, Scissors, Sigma, Trash2, Undo2, Upload, X,
} from 'lucide-react'
import type { BufferGeometry } from 'three'
import * as THREE from 'three'
import type { CommandIconName } from '../../../shared/ipc'
import { TAB_GROUPS } from '../ribbon/commands'
import { useAppStore } from '../../store/useAppStore'
import { useMeshStore, useToolStore } from '../../store/useToolStore'
import { useSketchStore } from '../../store/useSketchStore'
import {
  angleOf, dimensionLabel as formatDimension, dist, entityBounds, mirrorEntity, mirrorPoint, newId, offsetEntity,
  pickEntity, rotateEntity, sampleEntity, snapPoint, translateEntity,
} from '../../features/sketch/geometry'
import {
  angleBetween, breakEntity, circleOf, extendEntity, filletLines, makeEntity, nearestPolylineCorner, projectedOutline,
  treatPolylineCorners, trimEntity, type ToolOptions,
} from '../../features/sketch/operations'
import { buildSketchSolid } from '../../features/sketch/solid'
import { recommendedFits } from '../../features/geometry/fits'
import {
  alignEdgeReference, applyDimension, dimensionAnchor, entityFieldValue, entityFields, isRoundCentreRef,
  measureDimension, pickReference, refPoint, setEntityField, type EntityField,
} from '../../features/sketch/edit'
import { evaluateExpression } from '../../features/sketch/expression'
import { entityAnchor, entityLength, linearPatternCopies, virtualSharp } from '../../features/sketch/videoTools'
import { calibratePictureWidth, readImagePixels, traceImageToSketch, type RecognizedDrawingDimension } from '../../features/sketch/sketchExtras'
import { EquationCurveError, evaluateEquationNumber, sampleEquation } from '../../features/sketch/equation'
import { sketchToDxf, sketchToSvg } from '../../features/sketch/sketchExport'
import { importSketchFile } from '../../features/sketch/importGeometry'
import { evaluateParameters, type UserParameter } from '../../features/parameters/parameters'
import {
  constrainCoincident, constrainEqual, constrainHorizontal, constrainParallel, constrainPerpendicular,
  constrainConcentric, constrainCollinear, constrainMidpoint, constrainFix, constrainPointOnLine, constrainSymmetry,
  autoConstrain, constrainTangent, constrainVertical, sketchDefinition, type ConstraintError, type ConstraintResult,
} from '../../features/sketch/constraints'
import {
  CHAINED_TOOLS, SKETCH_TEXT_COLORS, SKETCH_TOOL_COMMANDS, TOOL_CLICKS, type EquationCurveSpec, type Pt, type SketchDimension,
  type SketchEntity, type SketchPicture, type SketchPlane, type SketchSolidOperation, type SketchTool,
} from '../../features/sketch/types'

const MM_PER_UNIT: Record<string, number> = { mm: 1, cm: 10, m: 1000, in: 25.4 }
const TEXT_COLORS = SKETCH_TEXT_COLORS
const PLANES: SketchPlane[] = ['xy', 'xz', 'yz']
const OPERATIONS: SketchSolidOperation[] = ['extrude', 'extrudeCut', 'revolve', 'revolveCut', 'sweep', 'sweepCut', 'loft']
const SHAPES: SketchTool[] = [
  'line', 'rect', 'rectCenter', 'square', 'squareCenter', 'circle', 'circleCenter', 'circle3pt', 'arc', 'arcCenter',
  'polygon', 'slot', 'ellipse', 'spline', 'polyline', 'point', 'text', 'gear',
]
/** Constraints that solve as soon as one entity is picked. */
const SINGLE_CONSTRAINTS: SketchTool[] = ['horizontal', 'vertical', 'fix']
/** Constraints that need two picks. */
const PAIR_CONSTRAINTS: SketchTool[] = ['parallel', 'perpendicular', 'equal', 'tangent', 'coincident', 'concentric', 'collinear', 'midpoint', 'pointOnLine']
const TRIPLE_CONSTRAINTS: SketchTool[] = ['symmetry']

/* The sketch tools live in the top ribbon only; the sketch window keeps
 * duplicate-free controls (plane, snapping, view and finish). */

interface ToolCommand {
  icon: CommandIconName
  fallback: LucideIcon
  labelKey: string
}

const COMMAND_BY_TOOL = new Map<SketchTool, ToolCommand>()
for (const group of TAB_GROUPS.design) {
  for (const entry of group.entries) {
    const tool = SKETCH_TOOL_COMMANDS[entry.key]
    if (tool && !COMMAND_BY_TOOL.has(tool)) COMMAND_BY_TOOL.set(tool, { icon: entry.name, fallback: entry.icon, labelKey: entry.key })
  }
}

interface SketchPadProps {
  onSolid: (geometry: BufferGeometry, name: string, meta: SketchSolidMeta) => boolean | void
  onNotify: (message: string) => void
  /** A modelling failure: shown in red until dismissed. */
  onError?: (message: string, detail?: string) => void
  /** Design parameters available to equation curves. */
  parameters?: UserParameter[]
}

/** Extra information the workspace needs to link/update the created solid. */
export interface SketchSolidMeta {
  operation: SketchSolidOperation
  depth: number
  /** Height above the sketch plane where the extrusion starts (mm). */
  start: number
  angle: number
  axis: 'x' | 'y'
  symmetric: boolean
  /** Set when the sketch was reopened from an existing mesh to rebuild it. */
  linkedMeshId?: string
}

interface ViewState {
  zoom: number
  x: number
  y: number
}

/**
 * Numeric field that accepts arithmetic (`4+7`, `6x8`, `7:3`, `(12+8)/2`).
 * The text is local, so typing is never interrupted by a rebuild.
 */
function CalcField({ label, value, unit, onCommit, disabled }: {
  label: string
  value: number
  unit?: string
  onCommit: (value: number) => void
  disabled?: boolean
}) {
  const [text, setText] = useState(String(Math.round(value * 1000) / 1000))
  const [editing, setEditing] = useState(false)
  const [invalid, setInvalid] = useState(false)
  useEffect(() => {
    if (!editing) setText(String(Math.round(value * 1000) / 1000))
  }, [value, editing])
  const commit = () => {
    const parsed = evaluateExpression(text)
    setEditing(false)
    if (parsed === null) { setInvalid(true); return }
    setInvalid(false)
    onCommit(parsed)
  }
  return (
    <label className={`sk-inspector-field${invalid ? ' invalid' : ''}`}>
      <span>{label}</span>
      <input
        type="text"
        inputMode="decimal"
        value={text}
        disabled={disabled}
        spellCheck={false}
        onChange={(event) => { setEditing(true); setInvalid(false); setText(event.currentTarget.value) }}
        onFocus={() => setEditing(true)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') { event.preventDefault(); commit(); event.currentTarget.blur() }
          if (event.key === 'Escape') { setEditing(false); setInvalid(false); event.currentTarget.blur() }
        }}
      />
      {unit && <small>{unit}</small>}
    </label>
  )
}

export default function SketchPad({ onSolid, onNotify, onError, parameters = [] }: SketchPadProps) {
  const { t } = useTranslation()
  const unit = useAppStore((state) => state.measurementUnit)
  const decimals = useAppStore((state) => state.decimals)
  const angleDecimals = useAppStore((state) => state.angleDecimals)
  const measureTool = useToolStore((state) => state.tool)
  const measureMode = useToolStore((state) => state.measureMode)
  const measurePoints = useToolStore((state) => state.measurePoints)
  const measureDistance = useToolStore((state) => state.measureDistance)
  const measureAngle = useToolStore((state) => state.measureAngle)
  const measureRadius = useToolStore((state) => state.measureRadius)
  const addMeasurePoint = useToolStore((state) => state.addMeasurePoint)
  const clearMeasure = useToolStore((state) => state.clearMeasure)
  const sketch = useSketchStore()
  // The picture lives in the sketch store, so it is saved with the sketch.
  const sketchPicture = sketch.picture
  const setSketchPicture = sketch.setPicture
  const propertiesVisible = useAppStore((state) => state.propertiesVisible)
  const constructionVisible = useAppStore((state) => state.constructionVisible)
  const meshes = useMeshStore((state) => state.meshes)

  const containerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 800, h: 520 })
  const [view, setView] = useState<ViewState>({ zoom: 4, x: 0, y: 0 })
  const [clicks, setClicksState] = useState<Pt[]>([])
  // A ref mirrors the pending clicks so a fast second click never reads a stale list.
  const clicksRef = useRef<Pt[]>([])
  const setClicks = useCallback((next: Pt[]) => {
    clicksRef.current = next
    setClicksState(next)
  }, [])
  const [cursor, setCursor] = useState<Pt | null>(null)
  const [snapKind, setSnapKind] = useState<string>('free')
  const [filletPicks, setFilletPicks] = useState<{ first?: string; second?: string }>({})
  const sharpPick = useRef<{ id: string; point: Pt } | null>(null)
  /** True when a right/middle drag panned the view, so right click does not undo a trim. */
  const panMoved = useRef(false)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [dimensionEdit, setDimensionEdit] = useState<{ id: string; x: number; y: number; text: string } | null>(null)
  /**
   * Quick size popup: opens right where the element was drawn (or on a
   * double-click), so its size is typed in place instead of in the side panel.
   */
  const [quickSize, setQuickSize] = useState<{ id: string; field: EntityField; text: string; sx: number; sy: number } | null>(null)
  /** The dimension list is a panel of its own, so it stays closed until asked for. */
  const [dimsOpen, setDimsOpen] = useState(false)
  /** Equation curve panel: formulas create a sampled polyline in one click. */
  const [equationOpen, setEquationOpen] = useState(false)
  const [equationMode, setEquationMode] = useState<'parametric' | 'function'>('parametric')
  const [equationX, setEquationX] = useState('40 * cos(t)')
  const [equationY, setEquationY] = useState('40 * sin(t)')
  const [equationFrom, setEquationFrom] = useState('0')
  const [equationTo, setEquationTo] = useState('2 * pi')
  const [equationSamples, setEquationSamples] = useState('96')
  const [equationClosed, setEquationClosed] = useState(false)
  const [equationConstruction, setEquationConstruction] = useState(false)
  const [equationError, setEquationError] = useState('')
  const importInputRef = useRef<HTMLInputElement>(null)
  const [pictureBusy, setPictureBusy] = useState(false)
  const [autoTraceOn, setAutoTraceOn] = useState(false)
  /** The AutoTrace settings panel can be hidden without touching the picture or traced lines. */
  const [picturePanelOpen, setPicturePanelOpen] = useState(true)
  /** Traced lines and dimensions stay in the sketch but can be hidden from view. */
  const [traceVisible, setTraceVisible] = useState(true)
  /** Mirrors autoTraceOn for async callbacks (image load, width timer). */
  const autoTraceOnRef = useRef(false)
  const autoTraceIds = useRef<string[]>([])
  const autoTraceDimIds = useRef<string[]>([])
  const [traceSummary, setTraceSummary] = useState<{ lines: number; circles: number; points: number; dimensions: number } | null>(null)
  /** Drawing dimension labels read from the picture (OCR). */
  const [recognizedDims, setRecognizedDims] = useState<RecognizedDrawingDimension[]>([])
  const [calibrateDimId, setCalibrateDimId] = useState('')
  const [calibrateValue, setCalibrateValue] = useState('')
  const [calibrateError, setCalibrateError] = useState('')
  const retraceTimer = useRef<number | null>(null)
  /** Bumped whenever a pending trace becomes stale (new picture, off, clear, unmount). */
  const traceToken = useRef(0)
  const traceDimensions = useMemo(
    () => sketch.dimensions.filter((dimension) => autoTraceDimIds.current.includes(dimension.id)),
    [sketch.dimensions],
  )

  useEffect(() => {
    if (!traceDimensions.length) {
      if (calibrateDimId) setCalibrateDimId('')
      return
    }
    if (!traceDimensions.some((dimension) => dimension.id === calibrateDimId)) {
      // Preselect the largest traced size; it gives the most accurate 1:1 scale.
      const largest = [...traceDimensions].sort((first, second) => second.value - first.value)[0]
      setCalibrateDimId(largest.id)
    }
  }, [traceDimensions, calibrateDimId])

  useEffect(() => {
    setCalibrateValue('')
    setCalibrateError('')
  }, [sketchPicture?.dataUrl])
  const panning = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null)
  const dragging = useRef<{ ids: string[]; last: Pt; moved: boolean } | null>(null)

  const options: ToolOptions = {
    sides: sketch.sides,
    teeth: sketch.teeth,
    text: sketch.text,
    textHeight: sketch.textHeight,
  }

  /* ---------------------------------------------------------------- sizing */

  useEffect(() => {
    const element = containerRef.current
    if (!element) return
    const observer = new ResizeObserver(() => {
      const rect = element.getBoundingClientRect()
      setSize({ w: Math.max(320, rect.width), h: Math.max(240, rect.height) })
    })
    observer.observe(element)
    const rect = element.getBoundingClientRect()
    setSize({ w: Math.max(320, rect.width), h: Math.max(240, rect.height) })
    return () => observer.disconnect()
  }, [])

  const toScreen = useCallback((point: Pt): [number, number] => [
    size.w / 2 + view.x + point.x * view.zoom,
    size.h / 2 + view.y - point.y * view.zoom,
  ], [size.w, size.h, view])

  const toWorld = useCallback((sx: number, sy: number): Pt => ({
    x: (sx - size.w / 2 - view.x) / view.zoom,
    y: -(sy - size.h / 2 - view.y) / view.zoom,
  }), [size.w, size.h, view])

  const toDisplay = useCallback((millimetres: number) => millimetres / (MM_PER_UNIT[unit] || 1), [unit])

  const selectAllCircles = () => {
    const state = useSketchStore.getState()
    const ids = state.entities.filter((entity) => entity.kind === 'circle').map((entity) => entity.id)
    if (!ids.length) { onNotify(t('ui.sk_need_selection')); return }
    state.select(ids)
    onNotify(`${t('ui.sk_selected_circles')}: ${ids.length}`)
  }

  const fitView = useCallback(() => {
    const entities = useSketchStore.getState().entities
    if (!entities.length) { setView({ zoom: 4, x: 0, y: 0 }); return }
    const bounds = entities.map(entityBounds).reduce((accumulator, box) => ({
      minX: Math.min(accumulator.minX, box.minX),
      minY: Math.min(accumulator.minY, box.minY),
      maxX: Math.max(accumulator.maxX, box.maxX),
      maxY: Math.max(accumulator.maxY, box.maxY),
    }), { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity })
    const width = Math.max(1, bounds.maxX - bounds.minX)
    const height = Math.max(1, bounds.maxY - bounds.minY)
    const zoom = Math.max(0.15, Math.min(40, Math.min((size.w - 120) / width, (size.h - 120) / height)))
    const centerX = (bounds.minX + bounds.maxX) / 2
    const centerY = (bounds.minY + bounds.maxY) / 2
    setView({ zoom, x: -centerX * zoom, y: centerY * zoom })
  }, [size.w, size.h])

  const zoomStep = useCallback((direction: 1 | -1) => {
    setView((current) => {
      const zoom = Math.max(0.15, Math.min(60, current.zoom * (direction === 1 ? 1.25 : 0.8)))
      const factor = zoom / current.zoom
      // Zoom about the centre of the window, so the sketch stays in view.
      return { zoom, x: current.x * factor, y: current.y * factor }
    })
  }, [])

  // The ribbon's Design-tab zoom commands route here while the sketch is open.
  const zoomTicks = useSketchStore((state) => state.zoomTicks)
  const lastZoomTick = useRef(zoomTicks)
  useEffect(() => {
    if (zoomTicks !== lastZoomTick.current) {
      zoomStep(zoomTicks > lastZoomTick.current ? 1 : -1)
      lastZoomTick.current = zoomTicks
    }
  }, [zoomTicks, zoomStep])

  /* ------------------------------------------------------------- mutations */

  const finishChain = useCallback((closed = false) => {
    const state = useSketchStore.getState()
    const pending = clicksRef.current
    if (!CHAINED_TOOLS.includes(state.tool) || pending.length < 2) { setClicks([]); return }
    const points = [...pending]
    const id = newId()
    state.addEntities([{ id, kind: state.tool === 'spline' ? 'spline' : 'polyline', points, closed: closed && points.length >= 3, ...(state.construction ? { construction: true } : {}) }])
    // Select what was just drawn so its size can be typed straight away.
    state.select([id])
    setClicks([])
  }, [setClicks])

  const selectEntityAt = (point: Pt, additive: boolean) => {
    const tolerance = 9 / view.zoom
    const hit = pickEntity(point, sketch.entities, tolerance)
    if (!hit) { if (!additive) sketch.select([]); return }
    sketch.select(additive
      ? sketch.selection.includes(hit.entity.id)
        ? sketch.selection.filter((id) => id !== hit.entity.id)
        : [...sketch.selection, hit.entity.id]
      : [hit.entity.id])
  }

  /** First entity picked for a two-entity constraint. */
  const constraintPick = useRef<string | null>(null)
  /** Picked entities for a three-entity constraint (two shapes and a mirror axis). */
  const triplePick = useRef<string[]>([])

  const constraintMessage = (error?: ConstraintError) => {
    if (!error) return
    onNotify(t(error === 'need_line_circle' ? 'ui.sk_constraint_need_circle' : error === 'need_circles' ? 'ui.sk_constraint_need_circles' : 'ui.sk_constraint_need_lines'))
  }

  const autoConstrainSketch = () => {
    const state = useSketchStore.getState()
    const result = autoConstrain(state.entities)
    if (!result.applied) { onNotify(t('ui.sk_auto_none')); return }
    state.replaceEntities(result.entities)
    onNotify(t('ui.sk_auto_done', { count: result.applied }))
  }

  const applyConstraint = (tool: SketchTool, ids: string[]) => {
    const state = useSketchStore.getState()
    const [first, second] = ids
    let result: ConstraintResult | null = null
    if (tool === 'horizontal') result = constrainHorizontal(state.entities, first)
    else if (tool === 'vertical') result = constrainVertical(state.entities, first)
    else if (tool === 'parallel') result = constrainParallel(state.entities, first, second)
    else if (tool === 'perpendicular') result = constrainPerpendicular(state.entities, first, second)
    else if (tool === 'equal') result = constrainEqual(state.entities, first, second)
    else if (tool === 'tangent') result = constrainTangent(state.entities, first, second)
    else if (tool === 'coincident') result = constrainCoincident(state.entities, first, second)
    else if (tool === 'concentric') result = constrainConcentric(state.entities, first, second)
    else if (tool === 'collinear') result = constrainCollinear(state.entities, first, second)
    else if (tool === 'midpoint') result = constrainMidpoint(state.entities, first, second)
    else if (tool === 'fix') result = constrainFix(state.entities, first)
    else if (tool === 'pointOnLine') result = constrainPointOnLine(state.entities, first, second)
    else if (tool === 'symmetry') result = constrainSymmetry(state.entities, first, second, ids[2])
    if (!result) return
    if (result.error || !result.entities) { constraintMessage(result.error); return }
    state.replaceEntities(result.entities)
    onNotify(`${t('ui.sk_constraint_done')}: ${toolLabel(tool)}`)
  }

  const projectMeshes = () => {
    if (!meshes.length) { onNotify(t('ui.sk_project_none')); return }
    const basis = sketch.plane === 'xy'
      ? { u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 1, 0) }
      : sketch.plane === 'yz'
        ? { u: new THREE.Vector3(0, 1, 0), v: new THREE.Vector3(0, 0, 1) }
        : { u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 0, -1) }
    const points: Pt[] = []
    for (const mesh of meshes) {
      if (!mesh.visible) continue
      const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
      const position = geometry.getAttribute('position')
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(...mesh.position),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(
          (mesh.rotation[0] * Math.PI) / 180,
          (mesh.rotation[1] * Math.PI) / 180,
          (mesh.rotation[2] * Math.PI) / 180,
        )),
        new THREE.Vector3(...mesh.scale),
      )
      const vertex = new THREE.Vector3()
      for (let index = 0; index < position.count; index += 1) {
        vertex.set(position.getX(index), position.getY(index), position.getZ(index)).applyMatrix4(matrix)
        points.push({ x: vertex.dot(basis.u) * 25, y: vertex.dot(basis.v) * 25 })
      }
      if (geometry !== mesh.geometry) geometry.dispose()
    }
    const outline = projectedOutline(points)
    if (!outline) { onNotify(t('ui.sk_project_none')); return }
    sketch.addEntities([{ id: newId(), kind: 'polyline', points: outline, closed: true, construction: true }])
    onNotify(t('ui.sk_projected'))
  }

  /* ----------------------------------------------------------------- input */

  const handleClick = (point: Pt, additive: boolean) => {
    const state = useSketchStore.getState()
    const tool = state.tool
    const clicks = clicksRef.current
    const selectedIds = state.selection
    const selected = state.entities.filter((entity) => selectedIds.includes(entity.id))
    const tolerance = 9 / view.zoom

    if (tool === 'select') { selectEntityAt(point, additive); setClicks([]); return }

    // Delete tool: one click removes the entity under the cursor.
    if (tool === 'erase') {
      const hit = pickEntity(point, state.entities, tolerance)
      if (!hit) { onNotify(t('ui.sk_pick_entity')); return }
      state.removeEntities([hit.entity.id])
      onNotify(t('ui.sk_deleted'))
      return
    }

    if (SINGLE_CONSTRAINTS.includes(tool) || PAIR_CONSTRAINTS.includes(tool)) {
      const hit = pickEntity(point, state.entities, tolerance)
      if (!hit) { onNotify(t('ui.sk_pick_entity')); return }
      if (SINGLE_CONSTRAINTS.includes(tool)) { applyConstraint(tool, [hit.entity.id]); return }
      const first = constraintPick.current
      if (!first) {
        constraintPick.current = hit.entity.id
        state.select([hit.entity.id])
        return
      }
      if (first === hit.entity.id) { onNotify(t('ui.sk_need_second_entity')); return }
      constraintPick.current = null
    triplePick.current = []
      applyConstraint(tool, [first, hit.entity.id])
      return
    }

    if (TRIPLE_CONSTRAINTS.includes(tool)) {
      const hit = pickEntity(point, state.entities, tolerance)
      if (!hit) { onNotify(t('ui.sk_pick_entity')); return }
      const picks = triplePick.current
      if (picks.includes(hit.entity.id)) { onNotify(t('ui.sk_need_second_entity')); return }
      picks.push(hit.entity.id)
      state.select([...picks])
      if (picks.length === 3) {
        const [firstShape, secondShape, axis] = picks
        triplePick.current = []
        applyConstraint(tool, [firstShape, secondShape, axis])
      }
      return
    }

    if (CHAINED_TOOLS.includes(tool)) {
      if (clicks.length >= 3 && dist(point, clicks[0]) <= tolerance) { finishChain(true); return }
      if (clicks.length && dist(point, clicks[clicks.length - 1]) < 0.001) return
      setClicks([...clicks, point])
      return
    }

    if (tool === 'trim' || tool === 'extend' || tool === 'break') {
      const hit = pickEntity(point, state.entities, tolerance)
      if (!hit) { onNotify(t('ui.sk_pick_entity')); return }
      const result = tool === 'trim'
        ? trimEntity(state.entities, hit.entity.id, point)
        : tool === 'extend' ? extendEntity(state.entities, hit.entity.id, point) : breakEntity(state.entities, hit.entity.id, point)
      if (result === state.entities) { onNotify(t('ui.sk_edit_failed')); return }
      state.replaceEntities(result)
      onNotify(t(tool === 'trim' ? 'ui.sk_trim_done' : tool === 'extend' ? 'ui.sk_extend_done' : 'ui.sk_break_done'))
      return
    }

    if (tool === 'construction') {
      const hit = pickEntity(point, state.entities, tolerance)
      if (hit) state.updateEntities([hit.entity.id], (entity) => ({ ...entity, construction: !entity.construction }))
      else state.toggleConstruction()
      return
    }

    // Virtual sharp point: pick two entities and place a point where they
    // would meet if the corner between them were sharp.
    if (tool === 'sharpPoint') {
      const hit = pickEntity(point, state.entities, tolerance)
      if (!hit) { onNotify(t('ui.sk_pick_entity')); return }
      const first = sharpPick.current
      if (!first) {
        sharpPick.current = { id: hit.entity.id, point }
        state.select([hit.entity.id])
        onNotify(t('ui.sk_virtual_sharp_pick'))
        return
      }
      if (first.id === hit.entity.id) { onNotify(t('ui.sk_need_second_entity')); return }
      const hint = { x: (first.point.x + point.x) / 2, y: (first.point.y + point.y) / 2 }
      const at = virtualSharp(state.entities, first.id, hit.entity.id, hint)
      sharpPick.current = null
      if (!at) { onNotify(t('ui.sk_virtual_sharp_failed')); return }
      state.addEntities([{ id: newId('sharp'), kind: 'point', at, virtualSharp: true }])
      onNotify(t('ui.sk_virtual_sharp_added'))
      return
    }

    if (tool === 'fillet' || tool === 'chamfer') {
      const hit = pickEntity(point, state.entities, tolerance)
      if (!hit) { onNotify(t('ui.sk_pick_entity')); return }
      // A polyline (rectangle, polygon, closed profile) is rounded/chamfered at
      // the clicked corner, or at every corner when "All corners" is on.
      if (hit.entity.kind === 'polyline') {
        const corner = nearestPolylineCorner(hit.entity, point)
        const indices = state.allCorners
          ? hit.entity.points.map((_, index) => index)
          : [corner]
        const result = treatPolylineCorners(hit.entity, state.filletRadius, tool === 'chamfer' ? 'chamfer' : 'fillet', indices, state.filletSide)
        if (result.error || !result.entity) {
          onNotify(t(result.error === 'parallel' ? 'ui.sk_fillet_parallel' : 'ui.sk_fillet_failed'))
          return
        }
        state.replaceEntities(state.entities.map((entity) => (entity.id === hit.entity.id ? result.entity! : entity)))
        onNotify(t(tool === 'chamfer' ? 'ui.sk_chamfer_done' : 'ui.sk_fillet_done'))
        return
      }
      if (tool === 'chamfer') { onNotify(t('ui.sk_chamfer_profile')); return }
      const first = filletPicks.first
      if (!first) { setFilletPicks({ first: hit.entity.id }); return }
      if (first === hit.entity.id) { setFilletPicks({}); return }
      const result = filletLines(state.entities, first, hit.entity.id, state.filletRadius, state.filletSide)
      setFilletPicks({})
      if (result.error || !result.entities) {
        onNotify(t(result.error === 'parallel' ? 'ui.sk_fillet_parallel' : 'ui.sk_fillet_failed'))
        return
      }
      state.replaceEntities(result.entities)
      onNotify(t('ui.sk_fillet_done'))
      return
    }

    if (tool === 'project') { projectMeshes(); return }

    if (tool === 'dimRadius' || tool === 'dimDiameter') {
      const hit = pickEntity(point, state.entities, tolerance)
      if (!hit) { onNotify(t('ui.sk_pick_entity')); return }
      const circle = circleOf(hit.entity)
      if (!circle) { onNotify(t('ui.sk_pick_entity')); return }
      const edge = { x: circle.center.x + circle.radius, y: circle.center.y }
      state.addEntities([], [{
        id: newId('dim'),
        kind: tool === 'dimRadius' ? 'radius' : 'diameter',
        points: [circle.center, edge],
        value: tool === 'dimRadius' ? circle.radius : circle.radius * 2,
        // Bound to the circle, so a typed value drives this exact entity.
        refs: [{ entity: hit.entity.id, anchor: 'center' }],
      }])
      return
    }

    // Path length dimension: one click on an entity measures its full length.
    if (tool === 'dimPath') {
      const hit = pickEntity(point, state.entities, tolerance)
      if (!hit) { onNotify(t('ui.sk_pick_entity')); return }
      const length = entityLength(hit.entity)
      if (!(length > 0.01)) { onNotify(t('ui.sk_dim_need_profile')); return }
      state.addEntities([], [{
        id: newId('dim'), kind: 'path', points: [entityAnchor(hit.entity)], value: length,
        refs: [{ entity: hit.entity.id, anchor: 'edge' }],
      }])
      return
    }

    // Angle to the horizontal axis: one click on a line. Hold Shift for a
    // symmetric (doubled) angle around the axis.
    if (tool === 'dimAngleAxis') {
      const hit = pickEntity(point, state.entities, tolerance)
      if (!hit) { onNotify(t('ui.sk_pick_entity')); return }
      if (hit.entity.kind !== 'line') { onNotify(t('ui.sk_angle_axis_line')); return }
      const line = hit.entity
      const vertex = line.a
      const other = line.b
      const length = dist(vertex, other)
      if (!(length > 0.01)) return
      const axis = { x: vertex.x + length, y: vertex.y }
      state.addEntities([], [{
        id: newId('dim'), kind: 'angle', points: [axis, vertex, other],
        value: Math.abs(angleOf(vertex, other)),
        refs: [{ entity: line.id, anchor: 'edge' }],
        ...(additive ? { doubled: true } : {}),
      }])
      return
    }

    if (tool === 'dimLinear' || tool === 'dimAngle') {
      const need = tool === 'dimLinear' ? 2 : 3
      if (clicks.length + 1 < need) { setClicks([...clicks, point]); return }
      const points = [...clicks, point]
      setClicks([])
      // Dimensions bind to the nearest endpoints/vertices, so they drive geometry.
      if (tool === 'dimLinear') {
        let first = pickReference(state.entities, points[0], tolerance)
        let second = pickReference(state.entities, points[1], tolerance)
        // Edge ↔ circle: measure perpendicular to the edge, so a side-to-centre
        // dimension really is the distance from that side.
        if (first && second) {
          if (first.entity !== second.entity) {
            const firstCircle = isRoundCentreRef(state.entities, first)
            const secondCircle = isRoundCentreRef(state.entities, second)
            if (firstCircle && second.anchor === 'edge') {
              second = alignEdgeReference(state.entities, second, refPoint(state.entities, first) ?? points[0])
            } else if (secondCircle && first.anchor === 'edge') {
              first = alignEdgeReference(state.entities, first, refPoint(state.entities, second) ?? points[1])
            }
          }
        }
        const boundStart = first ? refPoint(state.entities, first) : null
        const boundEnd = second ? refPoint(state.entities, second) : null
        const dimensionPoints = boundStart && boundEnd ? [boundStart, boundEnd] : points
        state.addEntities([], [{
          id: newId('dim'), kind: 'linear', points: dimensionPoints, value: dist(dimensionPoints[0], dimensionPoints[1]),
          ...(first && second ? { refs: [first, second] } : {}),
        }])
      } else {
        const vertex = pickReference(state.entities, points[1], tolerance)
        const third = pickReference(state.entities, points[2], tolerance)
        state.addEntities([], [{
          id: newId('dim'), kind: 'angle', points, value: angleBetween(points[0], points[1], points[2]),
          ...(vertex && third ? { refs: [vertex, third] } : {}),
        }])
      }
      return
    }

    if (tool === 'circularPattern') {
      if (!selected.length) {
        const hit = pickEntity(point, state.entities, tolerance)
        if (hit) state.select([hit.entity.id])
        else onNotify(t('ui.sk_need_selection'))
        return
      }
      // One click on the centre is enough: the copies appear immediately.
      const center = point
      const count = Math.max(2, Math.min(48, Math.round(state.patternCount)))
      // Clicking the centre of the source circle itself would stack every copy
      // exactly on top of it (and the next click would double them again). Ask
      // for the pattern centre instead: the middle of the bolt circle.
      const onOwnCentre = selected.every((entity) => entity.kind === 'circle' && dist(entity.center, center) <= tolerance * 0.5)
      if (onOwnCentre) {
        // Clear the selection instead of leaving the wrong circle selected:
        // the user can then click the small circle and continue, instead of
        // hitting the same warning forever.
        state.select([])
        onNotify(t('ui.sk_pattern_pick_source'))
        return
      }
      // If the source sits inside a larger circle (a bolt hole in a flange),
      // never place copies outside that outline: they used to become separate
      // little cylinders after the sketch was extruded.
      const largest = state.entities
        .filter((entity): entity is Extract<SketchEntity, { kind: 'circle' }> => entity.kind === 'circle')
        .sort((left, right) => right.radius - left.radius)[0]
      // Patterning "all circles" keeps the outer profile as the body and copies
      // only the holes; a second outer circle used to become another cylinder.
      const patternSource = selected.length > 1 && largest ? selected.filter((entity) => entity.id !== largest.id) : selected
      const sourceInsideLargest = !!largest && patternSource.every((entity) => (
        entity.kind !== 'circle'
        || dist(entity.center, largest.center) + entity.radius <= largest.radius + 0.01
      ))
      const insideLargest = (entity: SketchEntity) => !sourceInsideLargest || !largest || entity.kind !== 'circle'
        || dist(entity.center, largest.center) + entity.radius <= largest.radius + 0.01
      if (count * selected.length > 400) {
        onNotify(t('ui.sk_pattern_too_many'))
        return
      }
      const copies: SketchEntity[] = []
      for (let step = 1; step < count; step += 1) {
        const angle = (360 * step) / count
        for (const entity of patternSource) {
          const copy = rotateEntity({ ...entity, id: newId() }, center, angle)
          if (insideLargest(copy)) copies.push(copy)
        }
      }
      setClicks([])
      state.addEntities(copies)
      // Leave the copies unselected, so another click cannot multiply a pattern
      // that is already there and freeze the sketch with thousands of circles.
      state.select([])
      onNotify(`${t('ui.sk_pattern_done')}: ${count}`)
      return
    }

    // Linear sketch pattern: select the entities, then click the origin and the
    // direction of the pattern. Count and spacing come from the footer fields.
    if (tool === 'linearPattern') {
      if (!selected.length) {
        const hit = pickEntity(point, state.entities, tolerance)
        if (hit) { state.select([hit.entity.id]); onNotify(t('ui.sk_linear_pattern_pick')) }
        else onNotify(t('ui.sk_need_selection'))
        return
      }
      if (!clicks.length) { setClicks([point]); return }
      const origin = clicks[0]
      setClicks([])
      const count = Math.max(2, Math.min(48, Math.round(state.patternCount)))
      const spacing = Math.max(0.1, state.patternSpacing)
      if (count * selected.length > 400) { onNotify(t('ui.sk_pattern_too_many')); return }
      const copies = linearPatternCopies(selected, origin, point, count, spacing)
      if (!copies.length) { onNotify(t('ui.sk_linear_pattern_direction')); return }
      state.addEntities(copies)
      state.select([])
      onNotify(`${t('ui.sk_pattern_done')}: ${count}`)
      return
    }

    if (tool === 'move' || tool === 'copy' || tool === 'rotate' || tool === 'mirror' || tool === 'offset') {
      if (tool === 'offset') {
        if (!clicks.length) {
          const hit = pickEntity(point, state.entities, tolerance)
          if (!hit) { onNotify(t('ui.sk_pick_entity')); return }
          state.select([hit.entity.id])
          setClicks([point])
          return
        }
        const target = state.entities.find((entity) => entity.id === state.selection[0])
        setClicks([])
        if (!target) { onNotify(t('ui.sk_pick_entity')); return }
        const offset = offsetEntity(target, state.offsetDistance, point)
        if (!offset) { onNotify(t('ui.sk_edit_failed')); return }
        state.addEntities([offset])
        return
      }
      if (!selected.length) {
        const hit = pickEntity(point, state.entities, tolerance)
        if (hit) state.select(additive ? [...selectedIds, hit.entity.id] : [hit.entity.id])
        else onNotify(t('ui.sk_need_selection'))
        return
      }
      if (!clicks.length) { setClicks([point]); return }
      if (tool === 'move' || tool === 'copy') {
        const delta = { x: point.x - clicks[0].x, y: point.y - clicks[0].y }
        setClicks([])
        if (tool === 'move') {
          state.updateEntities(selectedIds, (entity) => translateEntity(entity, delta))
        } else {
          state.addEntities(selected.map((entity) => translateEntity({ ...entity, id: newId() }, delta)))
        }
        return
      }
      if (tool === 'mirror') {
        const axisEnd = point
        if (dist(clicks[0], axisEnd) < 0.01) return
        setClicks([])
        // The mirror count lets a bolt circle of 6/8 holes be mirrored without
        // having to shift-click every single one again: 0 means the whole
        // selection, any other value mirrors the first N selected holes.
        const wanted = Math.max(0, Math.min(48, Math.round(state.mirrorCount)))
        const source = wanted > 0 ? selected.slice(0, wanted) : selected
        // One small circle + a count of 6/8 means "make a symmetric ring of
        // holes around the large circle", which is what users expect from the
        // mirror count. A plain mirror of one circle can only ever make two.
        const bigCircle = state.entities
          .filter((entity): entity is Extract<SketchEntity, { kind: 'circle' }> => entity.kind === 'circle' && entity.id !== source[0]?.id)
          .sort((left, right) => right.radius - left.radius)[0]
        if (wanted >= 3 && source.length === 1 && source[0].kind === 'circle' && bigCircle
          && bigCircle.radius > source[0].radius * 1.2
          && dist(bigCircle.center, source[0].center) + source[0].radius <= bigCircle.radius + 0.01) {
          const circle = source[0] as Extract<SketchEntity, { kind: 'circle' }>
          const centre = bigCircle.center
          const radius = dist(centre, circle.center)
          const start = angleOf(centre, circle.center)
          const copies = Array.from({ length: wanted - 1 }, (_, index) => {
            const angle = ((start + (360 * (index + 1)) / wanted) * Math.PI) / 180
            return {
              ...circle,
              id: newId(),
              center: { x: centre.x + Math.cos(angle) * radius, y: centre.y + Math.sin(angle) * radius },
            }
          })
          state.addEntities(copies)
          state.select([])
          onNotify(`${t('ui.sk_mirrored', { defaultValue: 'Mirrored' })}: ${wanted}`)
          return
        }
        // The mirrors carry their dimensions: any dimension whose references
        // sit only on mirrored entities is duplicated and rebound to the
        // copies, so the mirrored circles show up with the SAME labelled sizes.
        const largest = state.entities
          .filter((entity): entity is Extract<SketchEntity, { kind: 'circle' }> => entity.kind === 'circle')
          .sort((left, right) => right.radius - left.radius)[0]
        // Mirroring "all circles" on a flange must not duplicate the outer
        // profile: keep the outer circle as the body and mirror the holes.
        const mirrorSource = source.length > 1 && largest ? source.filter((entity) => entity.id !== largest.id) : source
        const sourceInsideLargest = !!largest && mirrorSource.every((entity) => (
          entity.kind !== 'circle'
          || dist(entity.center, largest.center) + entity.radius <= largest.radius + 0.01
        ))
        const staysInside = (entity: SketchEntity) => !sourceInsideLargest || !largest || entity.kind !== 'circle'
          || dist(entity.center, largest.center) + entity.radius <= largest.radius + 0.01
        const pairs = mirrorSource
          .map((entity) => ({ source: entity, copy: mirrorEntity(entity, clicks[0], axisEnd) }))
          .filter((pair) => staysInside(pair.copy))
        const idMap = new Map<string, string>()
        const mirrors = pairs.map((pair) => {
          idMap.set(pair.source.id, pair.copy.id)
          return pair.copy
        })
        const mirroredDims = state.dimensions
          .filter((dimension) => (dimension.refs ?? []).every((ref) => idMap.has(ref.entity)))
          .map((dimension) => {
            const remap = (entityId: string) => idMap.get(entityId) ?? entityId
            const refs = dimension.refs?.map((ref) => ({ ...ref, entity: remap(ref.entity) }))
            const points = dimension.points.map((anchor) => mirrorPoint(anchor, clicks[0], axisEnd))
            const copy = { ...dimension, id: newId('dim'), points, refs }
            return measureDimension(copy, [...state.entities, ...mirrors])
          })
        state.addEntities(mirrors, mirroredDims)
        // Keep the source and the copies selected: mirroring a second time
        // (the other axis) then turns one circle into the expected four.
        state.select([...source.map((entity) => entity.id), ...mirrors.map((entity) => entity.id)])
        onNotify(`${t('ui.sk_mirrored', { defaultValue: 'Mirrored' })}: ${mirrors.length}`)
        return
      }
      // rotate: center → reference → target
      if (clicks.length === 1) { setClicks([...clicks, point]); return }
      const center = clicks[0]
      const from = angleOf(center, clicks[1])
      const to = angleOf(center, point)
      setClicks([])
      state.updateEntities(selectedIds, (entity) => rotateEntity(entity, center, to - from))
      return
    }

    // Drawing tools: an entity appears as soon as the last needed point is set.
    const need = TOOL_CLICKS[tool]
    if (!need) return
    const points = [...clicks, point]
    if (points.length < need) { setClicks(points); return }
    setClicks([])
    // Text comes from the field in the footer, so no modal prompt is needed.
    const entity = tool === 'text'
      ? makeEntity(tool, points, { ...options, text: state.text }, state.construction)
      : makeEntity(tool, points, options, state.construction)
    if (!entity) { onNotify(t('ui.sk_edit_failed')); return }
    state.addEntities([entity])
    // Keep the new element selected: the right Properties panel is the single
    // size editor, so its length/angle/position are immediately available and
    // the element can be dragged without a second click.
    state.select([entity.id])
    // Back to Select, so a click on the element edits it instead of drawing again.
    state.setTool('select')
  }

  /* --------------------------------------------------------------- pointer */

  const pointerPosition = (event: ReactPointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return { sx: event.clientX - rect.left, sy: event.clientY - rect.top }
  }

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    const { sx, sy } = pointerPosition(event)
    if (event.button === 1 || event.button === 2) {
      panning.current = { startX: sx, startY: sy, originX: view.x, originY: view.y }
      panMoved.current = false
      event.currentTarget.setPointerCapture(event.pointerId)
      return
    }
    if (event.button !== 0) return
    // A left click elsewhere in the sketch closes the quick size popup; the
    // popup itself stops pointer events, so its own clicks never reach here.
    if (quickSize) setQuickSize(null)
    const world = toWorld(sx, sy)
    const snapped = snapPoint(world, sketch.entities, sketch.gridStep, { grid: sketch.snapGrid, entity: sketch.snapEntity }, 10 / view.zoom)
    // The ribbon Measure command must work in the sketch too: pick snapped
    // sketch points and show the value in the drawing, not in the 3D viewport
    // that is not rendered while the sketch is open.
    if (measureTool === 'measure') {
      setCursor(snapped.point)
      setSnapKind(snapped.kind)
      if (measureMode !== 'size') addMeasurePoint([snapped.point.x, snapped.point.y, 0])
      return
    }
    // Dragging with the Select tool moves what is under the cursor: press on an
    // element (text notes included) and pull it. Before, elements could only be
    // moved with the two-click Move tool, so a placed text could not be nudged.
    if (sketch.tool === 'select' && !event.shiftKey) {
      const hit = pickEntity(world, sketch.entities, 10 / view.zoom)
      if (hit) {
        const ids = sketch.selection.includes(hit.entity.id) ? sketch.selection : [hit.entity.id]
        if (!sketch.selection.includes(hit.entity.id)) sketch.select([hit.entity.id])
        dragging.current = { ids: [...ids], last: world, moved: false }
        event.currentTarget.setPointerCapture(event.pointerId)
        return
      }
    }
    handleClick(snapped.point, event.shiftKey)
  }

  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const { sx, sy } = pointerPosition(event)
    if (measureTool === 'measure') {
      const world = toWorld(sx, sy)
      const snapped = snapPoint(world, sketch.entities, sketch.gridStep, { grid: sketch.snapGrid, entity: sketch.snapEntity }, 10 / view.zoom)
      setCursor(snapped.point)
      setSnapKind(snapped.kind)
      setHoverId(null)
      return
    }
    if (dragging.current) {
      const world = toWorld(sx, sy)
      const delta = { x: world.x - dragging.current.last.x, y: world.y - dragging.current.last.y }
      if (Math.abs(delta.x) > 1e-6 || Math.abs(delta.y) > 1e-6) {
        const ids = dragging.current.ids
        sketch.updateEntities(ids, (entity) => translateEntity(entity, delta))
        dragging.current.last = world
        dragging.current.moved = true
      }
      return
    }
    if (panning.current) {
      if (Math.abs(sx - panning.current.startX) > 2 || Math.abs(sy - panning.current.startY) > 2) panMoved.current = true
      setView((current) => ({
        ...current,
        x: panning.current!.originX + (sx - panning.current!.startX),
        y: panning.current!.originY + (sy - panning.current!.startY),
      }))
      return
    }
    const world = toWorld(sx, sy)
    const snapped = snapPoint(world, sketch.entities, sketch.gridStep, { grid: sketch.snapGrid, entity: sketch.snapEntity }, 10 / view.zoom)
    setCursor(snapped.point)
    setSnapKind(snapped.kind)
    const hit = pickEntity(world, sketch.entities, 10 / view.zoom)
    setHoverId(hit?.entity.id ?? null)
  }

  const onPointerUp = () => {
    panning.current = null
    dragging.current = null
  }

  // Escape clears a measure pick; choosing a sketch tool leaves measure mode.
  useEffect(() => {
    if (measureTool !== 'measure') return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      clearMeasure()
      useToolStore.getState().setTool('orbit')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [measureTool, clearMeasure])
  // Opening a sketch leaves 3D measure mode behind. Otherwise the first draw
  // clicks would be consumed as measure picks and the rectangle would never
  // appear. The user can start Measure again from the sketch ribbon.
  useEffect(() => {
    if (useToolStore.getState().tool === 'measure') useToolStore.getState().setTool('orbit')
  }, [])
  const lastSketchTool = useRef(sketch.tool)
  useEffect(() => {
    if (lastSketchTool.current !== sketch.tool && measureTool === 'measure') {
      useToolStore.getState().setTool('orbit')
    }
    lastSketchTool.current = sketch.tool
  }, [sketch.tool, measureTool])

  // Tool changes start a fresh constraint / dimension pick.
  useEffect(() => {
    constraintPick.current = null
    triplePick.current = []
    sharpPick.current = null
    setClicks([])
    setFilletPicks({})
    setDimensionEdit(null)
    // Drawing sets the tool back to Select in the same click that opens the
    // quick size field, so only leaving Select closes it.
    if (sketch.tool !== 'select') setQuickSize(null)
  }, [sketch.tool])

  // Constraint buttons act on the current selection, so a line (or two lines)
  // picked with Select can be constrained straight from the ribbon/strip.
  useEffect(() => {
    const state = useSketchStore.getState()
    if (SINGLE_CONSTRAINTS.includes(state.tool) && state.selection.length === 1) {
      applyConstraint(state.tool, [state.selection[0]])
      return
    }
    if (PAIR_CONSTRAINTS.includes(state.tool) && state.selection.length >= 2) {
      applyConstraint(state.tool, state.selection.slice(0, 2))
      return
    }
    if (TRIPLE_CONSTRAINTS.includes(state.tool) && state.selection.length >= 3) {
      applyConstraint(state.tool, state.selection.slice(0, 3))
    }
    // applyConstraint reads the live store, so only the tool needs to trigger it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sketch.tool])

  useEffect(() => {
    const element = containerRef.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const rect = element.getBoundingClientRect()
      const sx = event.clientX - rect.left
      const sy = event.clientY - rect.top
      setView((current) => {
        const before = {
          x: (sx - rect.width / 2 - current.x) / current.zoom,
          y: -(sy - rect.height / 2 - current.y) / current.zoom,
        }
        const zoom = Math.max(0.15, Math.min(60, current.zoom * Math.exp(-event.deltaY * 0.0016)))
        return {
          zoom,
          x: sx - rect.width / 2 - before.x * zoom,
          y: sy - rect.height / 2 + before.y * zoom,
        }
      })
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [])

  /* -------------------------------------------------------------- keyboard */

  useEffect(() => {
    if (!sketch.active) return
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      const state = useSketchStore.getState()
      if (event.key === 'Escape') {
        if (dimensionEdit) { setDimensionEdit(null); return }
        if (clicksRef.current.length) { setClicks([]); setFilletPicks({}); return }
        if (state.solidOp) { state.closeSolid(); return }
        if (state.tool !== 'select') { state.setTool('select'); return }
        state.close()
        return
      }
      if (event.key === 'Enter') {
        // Finishing a chain returns to Select, so the element can be clicked and its size typed.
        if (CHAINED_TOOLS.includes(state.tool)) {
          finishChain(false)
          setClicks([])
          setFilletPicks({})
          constraintPick.current = null
    triplePick.current = []
          state.setTool('select')
        }
        return
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        const ids = state.selection.length ? state.selection : hoverId ? [hoverId] : []
        if (!ids.length) return
        event.preventDefault()
        state.removeEntities(ids)
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) state.redo(); else state.undo()
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        state.redo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [sketch.active, finishChain, setClicks, hoverId, dimensionEdit])

  /* --------------------------------------------------------------- preview */

  const previewEntities = useMemo(() => {
    if (!cursor) return []
    const tool = sketch.tool
    if (CHAINED_TOOLS.includes(tool)) {
      if (!clicks.length) return []
      return [{
        id: 'preview', kind: (tool === 'spline' ? 'spline' : 'polyline') as 'spline' | 'polyline',
        points: [...clicks, cursor], closed: false,
      }]
    }
    if (!SHAPES.includes(tool)) return []
    const need = TOOL_CLICKS[tool]
    if (!need) return []
    const points = [...clicks, cursor]
    if (points.length < need) return []
    const entity = makeEntity(tool, points, { ...options, text: sketch.text }, sketch.construction)
    return entity ? [{ ...entity, id: 'preview' }] : []
  }, [cursor, sketch.tool, sketch.construction, sketch.text, clicks, options])

  /* ---------------------------------------------------------------- render */

  const gridLines = useMemo(() => {
    let step = Math.max(0.001, sketch.gridStep)
    while (step * view.zoom < 9) step *= 5
    const left = toWorld(0, 0).x
    const right = toWorld(size.w, 0).x
    const top = toWorld(0, 0).y
    const bottom = toWorld(0, size.h).y
    const vertical: Array<[number, number]> = []
    const horizontal: Array<[number, number]> = []
    const major = step * 5
    for (let x = Math.ceil(left / step) * step; x <= right; x += step) {
      const [sx] = toScreen({ x, y: 0 })
      vertical.push([sx, Math.abs(x % major) < step / 2 ? 1 : 0])
    }
    for (let y = Math.ceil(bottom / step) * step; y <= top; y += step) {
      const [, sy] = toScreen({ x: 0, y })
      horizontal.push([sy, Math.abs(y % major) < step / 2 ? 1 : 0])
    }
    return { vertical, horizontal }
  }, [sketch.gridStep, view.zoom, size.w, size.h, toScreen, toWorld])

  const selectedSet = useMemo(() => new Set(sketch.selection), [sketch.selection])

  const renderEntity = (entity: SketchEntity, isPreview = false) => {
    const selected = selectedSet.has(entity.id)
    const hovered = hoverId === entity.id
    const stroke = isPreview ? '#ffd166' : selected ? '#ffd166' : hovered ? '#9ad0ff' : entity.construction ? 'var(--text-muted)' : 'var(--accent)'
    const width = isPreview ? 1.4 : selected ? 2.4 : hovered ? 2.2 : 1.6
    const dash = entity.construction || isPreview ? '7 4' : undefined
    const common = { stroke, strokeWidth: width, strokeDasharray: dash, fill: 'none', vectorEffect: 'non-scaling-stroke' as const }

    switch (entity.kind) {
      case 'line': {
        const [x1, y1] = toScreen(entity.a)
        const [x2, y2] = toScreen(entity.b)
        return <line key={entity.id} x1={x1} y1={y1} x2={x2} y2={y2} {...common} />
      }
      case 'circle': {
        const [cx, cy] = toScreen(entity.center)
        return <circle key={entity.id} cx={cx} cy={cy} r={Math.max(0.5, entity.radius * view.zoom)} {...common} />
      }
      case 'point': {
        const [cx, cy] = toScreen(entity.at)
        if (entity.virtualSharp) {
          return (
            <g key={entity.id}>
              <circle cx={cx} cy={cy} r={4.5} fill="none" stroke={stroke} strokeWidth={1.4} strokeDasharray="2 2" />
              <line x1={cx - 4} y1={cy} x2={cx + 4} y2={cy} stroke={stroke} strokeWidth={1.2} />
              <line x1={cx} y1={cy - 4} x2={cx} y2={cy + 4} stroke={stroke} strokeWidth={1.2} />
            </g>
          )
        }
        return <circle key={entity.id} cx={cx} cy={cy} r={3} fill={stroke} stroke="none" />
      }
      case 'text': {
        const [x, y] = toScreen(entity.at)
        return (
          <text key={entity.id} x={x} y={y} fill={entity.color ?? stroke} fontSize={Math.max(8, entity.height * view.zoom)} fontFamily="DM Sans, sans-serif">
            {entity.text}
          </text>
        )
      }
      default: {
        const points = sampleEntity(entity)
        if (points.length < 2) return null
        const closed = entity.kind === 'polyline' || entity.kind === 'spline' ? entity.closed : entity.kind === 'ellipse'
        const screenPoints = points.map((point) => toScreen(point))
        if (closed) screenPoints.push(screenPoints[0])
        return <polyline key={entity.id} points={screenPoints.map(([x, y]) => `${x},${y}`).join(' ')} {...common} />
      }
    }
  }

  /* ------------------------------------------------------- dimension editing */

  const openDimensionEditor = (dimension: SketchDimension, x: number, y: number) => {
    // One editor at a time: the dimension field replaces the element size popup
    // and the dimension list, so three size windows never sit on top of the
    // drawing at once.
    setQuickSize(null)
    setDimsOpen(false)
    setDimensionEdit({ id: dimension.id, x, y, text: String(Math.round(dimension.value * 1000) / 1000) })
  }

  const commitDimensionEditor = () => {
    if (!dimensionEdit) return
    const dimension = useSketchStore.getState().dimensions.find((entry) => entry.id === dimensionEdit.id)
    const parsed = evaluateExpression(dimensionEdit.text)
    if (!dimension) { setDimensionEdit(null); return }
    // Keep the field open with the typed text when it cannot be read: closing it
    // and restoring the old number made the edit look like it was ignored.
    if (parsed === null) { onNotify(t('ui.sk_bad_expression')); return }
    setDimensionEdit(null)
    commitDimensionValue(dimension, parsed)
  }

  /** Applying a dimension drives the geometry, so the profile is rebuilt. */
  const commitDimensionValue = (dimension: SketchDimension, value: number) => {
    if (!Number.isFinite(value) || value <= 0) { onNotify(t('ui.sk_bad_expression')); return }
    const state = useSketchStore.getState()
    const applied = applyDimension(state.entities, dimension, value)
    state.replaceAll(applied.entities, state.dimensions.map((entry) => (entry.id === dimension.id ? applied.dimension : entry)))
    onNotify(`${t('ui.sk_dimension_set')}: ${formatDimension(applied.dimension, decimals, unit)}`)
  }

  /** Finishes a chained element (line/polyline/spline) and returns to Select. */
  const finishElement = () => {
    const state = useSketchStore.getState()
    if (CHAINED_TOOLS.includes(state.tool) && clicksRef.current.length >= 2) {
      finishChain(false)
      state.setTool('select')
      return
    }
    setClicks([])
    setFilletPicks({})
    constraintPick.current = null
    triplePick.current = []
    state.setTool('select')
  }

  /* ------------------------------------------------------- selection panel */

  const selectedEntity = sketch.selection.length === 1
    ? sketch.entities.find((entity) => entity.id === sketch.selection[0]) ?? null
    : null

  const commitEntityField = (entity: SketchEntity, field: EntityField, value: number) => {
    const state = useSketchStore.getState()
    const next = setEntityField(entity, field, value)
    if (!next) { onNotify(t('ui.sk_edit_failed')); return }
    const entities = state.entities.map((entry) => (entry.id === entity.id ? next : entry))
    state.replaceAll(entities, state.dimensions.map((dimension) => measureDimension(dimension, entities)))
  }

  /* ------------------------------------------------------------ quick size */

  /** Size fields of an entity, i.e. everything except its X/Y position. */
  const sizeFields = (entity: SketchEntity): EntityField[] =>
    entityFields(entity).filter((field) => field !== 'x' && field !== 'y')

  const openQuickSize = (entity: SketchEntity, sx: number, sy: number, field?: EntityField) => {
    const fields = sizeFields(entity)
    if (!fields.length) { setQuickSize(null); return }
    const active = field && fields.includes(field) ? field : fields[0]
    const raw = entityFieldValue(entity, active)
    const shown = active === 'angle' ? raw : toDisplay(raw)
    // One size window at a time: the popup replaces the inspector, the
    // dimension list and the calculator, so three editors never stack up.
    setDimensionEdit(null)
    setDimsOpen(false)
    setQuickSize({ id: entity.id, field: active, text: String(Math.round(shown * 1000) / 1000), sx, sy })
  }

  const quickSizeEntity = quickSize
    ? sketch.entities.find((entity) => entity.id === quickSize.id) ?? null
    : null

  const commitQuickSize = () => {
    if (!quickSize || !quickSizeEntity) { setQuickSize(null); return }
    const parsed = evaluateExpression(quickSize.text)
    if (parsed === null) { onNotify(t('ui.sk_bad_expression')); return }
    const mm = quickSize.field === 'angle' ? parsed : parsed * (MM_PER_UNIT[unit] || 1)
    if (!Number.isFinite(mm) || (quickSize.field === 'angle' ? false : mm <= 0)) {
      onNotify(t('ui.sk_bad_expression'))
      return
    }
    commitEntityField(quickSizeEntity, quickSize.field, mm)
    setQuickSize(null)
  }

  /** Text entities are edited through a plain text box (typing, Enter, blur). */
  const commitEntityText = (entity: SketchEntity, text: string) => {
    if (entity.kind !== 'text' || entity.text === text) return
    useSketchStore.getState().updateEntities([entity.id], (entry) => (
      entry.kind === 'text' ? { ...entry, text } : entry
    ))
  }

  const fieldLabel = (field: EntityField) => t(`ui.sk_field_${field}`, { defaultValue: field })

  const renderDimension = (dimension: SketchDimension) => {
    const label = formatDimension(dimension, decimals, unit)
    if (dimension.kind === 'path') {
      const anchor = dimension.points[0]
      if (!anchor) return null
      const at = toScreen(anchor)
      return (
        <g key={dimension.id} className="sketch-dimension">
          <g className="sketch-dimension-hit" onPointerDown={(event) => { event.stopPropagation(); openDimensionEditor(dimension, at[0] + 6, at[1] - 6) }}>
            <rect className="sketch-dim-chip" x={at[0] - 4} y={at[1] - 22} width={Math.max(34, label.length * 7) + 16} height={16} rx={4} />
            <text x={at[0] + 6} y={at[1] - 10} className="sketch-dimension-label" fontSize={10.5}>{label}</text>
          </g>
          <g className="sketch-dim-delete" onPointerDown={(event) => { event.stopPropagation(); sketch.removeDimension(dimension.id); onNotify(t('ui.sk_dim_deleted')) }}>
            <title>{t('ui.sk_delete')}</title>
            <rect className="sketch-dim-chip" x={at[0] + Math.max(34, label.length * 7) - 2} y={at[1] - 22} width={14} height={16} rx={4} />
            <text className="sketch-dim-delete-cross" x={at[0] + Math.max(34, label.length * 7) + 5} y={at[1] - 10} fontSize={9}>✕</text>
          </g>
        </g>
      )
    }
    if (dimension.kind === 'angle') {
      const [first, vertex, third] = dimension.points
      if (!first || !vertex || !third) return null
      const points = [first, vertex, third].map((point) => toScreen(point))
      const [lx, ly] = points[1]
      return (
        <g key={dimension.id} className="sketch-dimension">
          <polyline points={points.map(([x, y]) => `${x},${y}`).join(' ')} className="sketch-dim-guide" />
          <g className="sketch-dimension-hit" onPointerDown={(event) => { event.stopPropagation(); openDimensionEditor(dimension, lx + 8, ly - 8) }}>
            <rect className="sketch-dim-chip" x={lx + 2} y={ly - 24} width={Math.max(34, label.length * 7) + 18} height={18} rx={4} />
            <text x={lx + 8} y={ly - 11} className="sketch-dimension-label" fontSize={11}>{label}</text>
          </g>
          <g className="sketch-dim-delete" onPointerDown={(event) => { event.stopPropagation(); sketch.removeDimension(dimension.id); onNotify(t('ui.sk_dim_deleted')) }}>
            <title>{t('ui.sk_delete')}</title>
            <rect className="sketch-dim-chip" x={lx + Math.max(34, label.length * 7) + 4} y={ly - 24} width={16} height={18} rx={4} />
            <text className="sketch-dim-delete-cross" x={lx + Math.max(34, label.length * 7) + 12} y={ly - 10} fontSize={10}>✕</text>
          </g>
        </g>
      )
    }
    const [start, end] = dimension.points
    if (!start || !end) return null
    const a = toScreen(start)
    const b = toScreen(end)
    const anchor = dimensionAnchor(dimension)
    const at = anchor ? toScreen(anchor) : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    // A vertical size label sits at the top quarter, so it does not cover the
    // centre of a hole or a diameter label on the same horizontal line.
    if (dimension.kind === 'linear' && Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0])) {
      at[1] = Math.min(a[1], b[1]) + Math.abs(b[1] - a[1]) * 0.25
    }
    return (
      <g key={dimension.id} className="sketch-dimension">
        <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className="sketch-dim-guide" />
        <circle className="sketch-dim-dot" cx={a[0]} cy={a[1]} r={1.6} />
        <circle className="sketch-dim-dot" cx={b[0]} cy={b[1]} r={1.6} />
        <g className="sketch-dimension-hit" onPointerDown={(event) => { event.stopPropagation(); openDimensionEditor(dimension, at[0] + 6, at[1] - 6) }}>
          <rect className="sketch-dim-chip" x={at[0] - 4} y={at[1] - 22} width={Math.max(34, label.length * 7) + 16} height={16} rx={4} />
          <text x={at[0] + 6} y={at[1] - 10} className="sketch-dimension-label" fontSize={10.5}>{label}</text>
        </g>
        <g className="sketch-dim-delete" onPointerDown={(event) => { event.stopPropagation(); sketch.removeDimension(dimension.id); onNotify(t('ui.sk_dim_deleted')) }}>
          <title>{t('ui.sk_delete')}</title>
          <rect className="sketch-dim-chip" x={at[0] + Math.max(34, label.length * 7) - 2} y={at[1] - 22} width={14} height={16} rx={4} />
          <text className="sketch-dim-delete-cross" x={at[0] + Math.max(34, label.length * 7) + 5} y={at[1] - 10} fontSize={9}>✕</text>
        </g>
      </g>
    )
  }

  const guide = () => {
    if (!cursor || !clicks.length) return null
    const last = clicks[clicks.length - 1]
    const a = toScreen(last)
    const b = toScreen(cursor)
    return (
      <g pointerEvents="none">
        <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#ffd166" strokeWidth={1} strokeDasharray="3 3" />
        <text x={b[0] + 10} y={b[1] + 16} fontSize={10} fill="var(--text-muted)">
          {toDisplay(dist(last, cursor)).toFixed(decimals)}
        </text>
      </g>
    )
  }

  const renderMeasure = () => {
    if (measureTool !== 'measure') return null
    const chip = (text: string, x: number, y: number) => {
      const width = Math.max(40, text.length * 6.2 + 14)
      return (
        <g>
          <rect x={x + 7} y={y - 25} width={width} height={18} rx={4} className="sketch-measure-chip" />
          <text x={x + 14} y={y - 12} className="sketch-measure-text">{text}</text>
        </g>
      )
    }
    if (measureMode === 'size') {
      if (!sketch.entities.length) return null
      const bounds = sketch.entities.map(entityBounds).reduce((box, next) => ({
        minX: Math.min(box.minX, next.minX), minY: Math.min(box.minY, next.minY),
        maxX: Math.max(box.maxX, next.maxX), maxY: Math.max(box.maxY, next.maxY),
      }), { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity })
      const [x1, y1] = toScreen({ x: bounds.minX, y: bounds.maxY })
      const [x2, y2] = toScreen({ x: bounds.maxX, y: bounds.minY })
      const label = `${toDisplay(bounds.maxX - bounds.minX).toFixed(decimals)} × ${toDisplay(bounds.maxY - bounds.minY).toFixed(decimals)} ${unit}`
      return (
        <g pointerEvents="none" className="sketch-measure">
          <rect x={x1} y={y1} width={x2 - x1} height={y2 - y1} className="sketch-measure-box" />
          {chip(label, (x1 + x2) / 2 - 30, Math.min(y1, y2) + 6)}
        </g>
      )
    }
    if (!measurePoints.length) return null
    const points = measurePoints.map((point) => toScreen({ x: point[0], y: point[1] }))
    const dot = ([x, y]: [number, number], key: number) => <circle key={key} cx={x} cy={y} r={3} className="sketch-measure-dot" />
    if (measureMode === 'angle') {
      const label = points.length < 2 ? t('app.pickSecondPoint')
        : points.length < 3 ? t('ui.measure_pick_third')
          : `${(measureAngle ?? 0).toFixed(angleDecimals)}°`
      return (
        <g pointerEvents="none" className="sketch-measure">
          {points.length > 1 && <line x1={points[0][0]} y1={points[0][1]} x2={points[1][0]} y2={points[1][1]} />}
          {points.length > 2 && <line x1={points[1][0]} y1={points[1][1]} x2={points[2][0]} y2={points[2][1]} />}
          {points.map(dot)}
          {chip(label, points[Math.min(1, points.length - 1)][0], points[Math.min(1, points.length - 1)][1])}
        </g>
      )
    }
    if (measureMode === 'radius') {
      const label = points.length < 2 ? t('app.pickSecondPoint')
        : points.length < 3 ? t('ui.measure_pick_third')
          : measureRadius === null || measureRadius === 0 ? t('ui.measure_pick_third')
            : `R ${toDisplay(measureRadius).toFixed(decimals)} ${unit} · Ø ${toDisplay(measureRadius * 2).toFixed(decimals)} ${unit}`
      return (
        <g pointerEvents="none" className="sketch-measure">
          {points.length > 1 && <line x1={points[0][0]} y1={points[0][1]} x2={points[1][0]} y2={points[1][1]} />}
          {points.length > 2 && <line x1={points[1][0]} y1={points[1][1]} x2={points[2][0]} y2={points[2][1]} />}
          {points.length > 2 && <line x1={points[2][0]} y1={points[2][1]} x2={points[0][0]} y2={points[0][1]} />}
          {points.map(dot)}
          {chip(label, points[Math.min(1, points.length - 1)][0], points[Math.min(1, points.length - 1)][1])}
        </g>
      )
    }
    const label = measureDistance === null ? t('app.pickSecondPoint') : `${toDisplay(measureDistance).toFixed(decimals)} ${unit}`
    return (
      <g pointerEvents="none" className="sketch-measure">
        {points.length > 1 && <line x1={points[0][0]} y1={points[0][1]} x2={points[1][0]} y2={points[1][1]} />}
        {points.map(dot)}
        {chip(label, (points[0][0] + (points[1]?.[0] ?? points[0][0])) / 2 - 20, (points[0][1] + (points[1]?.[1] ?? points[0][1])) / 2)}
      </g>
    )
  }

  const createSolid = () => {
    const state = useSketchStore.getState()
    const operation = state.solidOp
    if (!operation) return
    const result = buildSketchSolid(state.entities, state.plane, state.offset, operation, {
      depth: state.depth,
      start: state.start,
      angle: state.angle,
      axis: state.axis,
      symmetric: state.symmetric,
    })
    if (!result.geometry) {
      const error = result.error ?? 'no_profile'
      const key = error === 'sweep_path' ? 'ui.sk_sweep_path'
        : error === 'loft_loops' ? 'ui.sk_loft_loops'
          : error === 'construction_only' ? 'ui.sk_construction_only'
            : error === 'axis_cross' ? 'ui.sk_axis_cross'
              : error === 'build_failed' ? 'ui.sk_build_failed' : 'ui.sk_no_profile'
      // A profile that cannot become a solid is a real modelling error, not a
      // friendly hint: it stays in the red error list. Both lines are
      // translated; the raw error code stays in the console only.
      if (onError) onError(t(key), `${t(`ui.sk_op_${operation}`)} · ${t(`ui.sk_err_detail_${error}`, { defaultValue: error })}`)
      else onNotify(t(key))
      return
    }
    const linked = state.solidLink?.operation === operation
    const accepted = onSolid(result.geometry, t(`ui.sk_op_${operation}`), {
      operation,
      depth: state.depth,
      start: state.start,
      angle: state.angle,
      axis: state.axis,
      symmetric: state.symmetric,
      linkedMeshId: linked ? state.solidLink!.meshId : undefined,
    })
    if (accepted === false) return
    const isCut = operation === 'extrudeCut' || operation === 'revolveCut' || operation === 'sweepCut'
    if (!isCut) onNotify(linked ? t('ui.sk_rebuilt') : `${t('ui.sk_created')}: ${t(`ui.sk_op_${operation}`)}`)
    state.closeSolid()
  }

  const toolLabel = (tool: SketchTool) => {
    const command = COMMAND_BY_TOOL.get(tool)
    if (command) return t(`app.${command.labelKey}`, { defaultValue: tool })
    return t(tool === 'gear' ? 'app.gear' : `ui.sk_${tool}`, { defaultValue: tool })
  }

  const cursorLabel = cursor
    ? `${toDisplay(cursor.x).toFixed(decimals)}, ${toDisplay(cursor.y).toFixed(decimals)} ${unit}`
    : '—'
  const planeLabel = (plane: SketchPlane) => t(`ui.sk_plane_${plane}`)

  const operationIcon = (operation: SketchSolidOperation) => {
    if (operation === 'extrude') return <Cuboid size={14} />
    if (operation === 'extrudeCut') return <Scissors size={14} />
    if (operation === 'revolve') return <RotateCcw size={14} />
    if (operation === 'revolveCut') return <Scissors size={14} />
    if (operation === 'sweep') return <Move3D size={14} />
    if (operation === 'sweepCut') return <Scissors size={14} />
    return <Layers size={14} />
  }

  useEffect(() => () => {
    if (retraceTimer.current !== null) window.clearTimeout(retraceTimer.current)
    traceToken.current += 1
  }, [])

  const setAutoTrace = (on: boolean) => {
    autoTraceOnRef.current = on
    setAutoTraceOn(on)
    // A new trace starts visible; turning AutoTrace off also clears the hidden state.
    setTraceVisible(true)
  }

  const cancelRetrace = () => {
    if (retraceTimer.current !== null) {
      window.clearTimeout(retraceTimer.current)
      retraceTimer.current = null
    }
  }

  /** Cancel pending timers and ignore results of traces already in flight. */
  const invalidateTrace = () => {
    cancelRetrace()
    traceToken.current += 1
    setPictureBusy(false)
  }

  const removeTracedLines = () => {
    const state = useSketchStore.getState()
    if (autoTraceDimIds.current.length) {
      for (const id of autoTraceDimIds.current) state.removeDimension(id)
      autoTraceDimIds.current = []
    }
    if (autoTraceIds.current.length) {
      state.removeEntities(autoTraceIds.current)
      autoTraceIds.current = []
    }
    setTraceSummary(null)
  }

  const tracePicture = async (picture: SketchPicture, notifyEmpty = true, readLabels = false) => {
    const token = ++traceToken.current
    setPictureBusy(true)
    try {
      // Read at 640 px and trace on a 640 px grid (one pixel per cell). This
      // keeps thin CAD and drawing lines, without a second mean downsample.
      const pixels = await readImagePixels(picture.dataUrl, 640)
      // A sharper raster is used only to read the dimension labels for display.
      const ocrImage = readLabels ? await readImagePixels(picture.dataUrl, 1000) : undefined
      if (token !== traceToken.current) return false
      const existing = useSketchStore.getState().entities
      const traced = traceImageToSketch(pixels, {
        widthMm: picture.mmWidth, maxGrid: 640, threshold: 140, minLength: 0.4, existing, ocrImage, readLabels,
      })
      const recognized = traced.recognizedDimensions
      if (!traced.entities.length) {
        if (notifyEmpty) onNotify(t('ui.pic_no_new'))
        return false
      }
      useSketchStore.getState().addEntities(traced.entities, traced.dimensions)
      autoTraceIds.current = traced.entities.map((entry) => entry.id)
      autoTraceDimIds.current = traced.dimensions.map((entry) => entry.id)
      setTraceSummary({
        lines: traced.lines.length,
        circles: traced.circles.length,
        points: traced.keyPointCount,
        dimensions: traced.dimensions.length,
      })
      if (readLabels) setRecognizedDims(recognized)
      setAutoTrace(true)
      if (readLabels && recognized.length) {
        onNotify(t('ui.pic_ocr_done', {
          values: [...new Set(recognized.map((entry) => entry.text))].join(', '),
        }))
      } else {
        onNotify(t('ui.pic_detected', {
          points: traced.keyPointCount, lines: traced.lines.length, circles: traced.circles.length,
        }))
      }
      return true
    } catch {
      if (token === traceToken.current) onNotify(t('ui.pic_no_contour'))
      return false
    } finally {
      if (token === traceToken.current) setPictureBusy(false)
    }
  }

  const onPictureFile = (file: File | undefined) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '')
      if (!dataUrl) { onNotify(t('ui.pic_none')); return }
      const image = new Image()
      image.onload = () => {
        const next: SketchPicture = { dataUrl, width: image.naturalWidth || 64, height: image.naturalHeight || 64, mmWidth: 80, visible: true, opacity: 0.45 }
        invalidateTrace()
        removeTracedLines()
        setRecognizedDims([])
        setSketchPicture(next)
        setPicturePanelOpen(true)
        onNotify(t('ui.pic_loaded'))
        // Attaching a sketch or drawing starts precise detection straight away
        // and reads the drawing dimensions for display.
        void tracePicture(next, true, true)
      }
      image.onerror = () => onNotify(t('ui.pic_none'))
      image.src = dataUrl
    }
    reader.onerror = () => onNotify(t('ui.pic_none'))
    reader.readAsDataURL(file)
  }

  const runAutoTrace = async () => {
    if (!sketchPicture) { onNotify(t('ui.pic_none')); return }
    if (autoTraceOnRef.current) {
      invalidateTrace()
      removeTracedLines()
      setAutoTrace(false)
      onNotify(t('ui.pic_autotrace_off'))
      return
    }
    await tracePicture(sketchPicture)
  }

  const changePictureWidth = (value: number) => {
    if (!sketchPicture) return
    const next: SketchPicture = { ...sketchPicture, mmWidth: Math.max(1, value || 1) }
    setSketchPicture(next)
    if (!autoTraceOnRef.current) return
    cancelRetrace()
    retraceTimer.current = window.setTimeout(() => {
      retraceTimer.current = null
      removeTracedLines()
      void tracePicture(next, false)
    }, 250)
  }

  const clearPicture = () => {
    invalidateTrace()
    removeTracedLines()
    setRecognizedDims([])
    setAutoTrace(false)
    setSketchPicture(null)
  }

  const calibrateDimensionLabel = (dimension: SketchDimension) => {
    const value = formatDimension(dimension, decimals, unit)
    if (dimension.kind === 'linear') return `${t(dimension.orientLock === 'vertical' ? 'ui.pic_cal_height' : 'ui.pic_cal_width')}: ${value}`
    return value
  }

  const applyCalibration = () => {
    const dimension = traceDimensions.find((entry) => entry.id === calibrateDimId)
    if (!sketchPicture || !dimension) return
    const known = Number(calibrateValue.replace(',', '.'))
    const nextWidth = calibratePictureWidth(sketchPicture.mmWidth, dimension.value, known)
    if (nextWidth === null) {
      setCalibrateError(t('ui.pic_cal_invalid'))
      return
    }
    setCalibrateError('')
    const next: SketchPicture = { ...sketchPicture, mmWidth: nextWidth }
    invalidateTrace()
    removeTracedLines()
    setSketchPicture(next)
    setCalibrateValue('')
    onNotify(t('ui.pic_cal_done', { width: nextWidth.toFixed(2) }))
    void tracePicture(next, false)
  }

  /** Show or hide the reference picture only; traced geometry stays in the sketch. */
  const pictureVisible = sketchPicture ? sketchPicture.visible !== false : true
  const pictureOpacity = sketchPicture?.opacity ?? 0.45
  const setPictureVisible = (visible: boolean) => {
    if (!sketchPicture) return
    setSketchPicture({ ...sketchPicture, visible })
    onNotify(t(visible ? 'ui.pic_shown' : 'ui.pic_hidden'))
  }
  const toggleTraceVisibility = () => {
    if (!autoTraceOnRef.current) return
    const next = !traceVisible
    setTraceVisible(next)
    onNotify(t(next ? 'ui.pic_trace_shown' : 'ui.pic_trace_hidden'))
  }
  /** Hide traced lines and dimensions in the canvas without deleting them. */
  const hiddenTraceIds = !traceVisible && autoTraceOn
    ? new Set([...autoTraceIds.current, ...autoTraceDimIds.current])
    : null
  const setPictureOpacity = (value: number) => {
    if (!sketchPicture) return
    setSketchPicture({ ...sketchPicture, opacity: Math.min(1, Math.max(0.05, value)) })
  }

  const toggleDimensionLock = (dimension: SketchDimension) => {
    if (dimension.kind !== 'linear') return
    const state = useSketchStore.getState()
    if (dimension.orientLock) {
      const unlocked = { ...dimension, orientLock: undefined }
      state.setDimensions(state.dimensions.map((entry) => entry.id === dimension.id
        ? measureDimension(unlocked, state.entities) : entry))
      onNotify(t('ui.dim_locked_off'))
      return
    }
    const [start, end] = dimension.points
    const horizontal = !start || !end || Math.abs(end.x - start.x) >= Math.abs(end.y - start.y)
    const locked = measureDimension({ ...dimension, orientLock: horizontal ? 'horizontal' : 'vertical' }, state.entities)
    state.setDimensions(state.dimensions.map((entry) => entry.id === dimension.id ? locked : entry))
    onNotify(t('ui.dim_locked_on', { axis: t(horizontal ? 'ui.dim_axis_h' : 'ui.dim_axis_v') }))
  }

  const insertEquationCurve = () => {
    setEquationError('')
    try {
      const scope = evaluateParameters(parameters).values
      const from = evaluateEquationNumber(equationFrom, scope)
      const to = evaluateEquationNumber(equationTo, scope)
      const samples = Math.round(evaluateEquationNumber(equationSamples, scope))
      const spec: EquationCurveSpec = {
        mode: equationMode,
        xExpr: equationX,
        yExpr: equationY,
        from,
        to,
        samples,
        ...(equationClosed ? { closed: true } : {}),
      }
      const points = sampleEquation(spec, scope)
      const state = useSketchStore.getState()
      const id = newId('eq')
      state.addEntities([{
        id,
        kind: 'polyline',
        points,
        closed: equationClosed || (points.length > 2 && Math.hypot(points[0].x - points[points.length - 1].x, points[0].y - points[points.length - 1].y) < 0.01),
        ...(equationConstruction || state.construction ? { construction: true } : {}),
        equation: spec,
      }])
      state.select([id])
      state.setTool('select')
      onNotify(t('ui.pro_equation_inserted', { count: points.length }))
    } catch (error) {
      setEquationError(error instanceof EquationCurveError ? error.code : 'bad-expression')
    }
  }

  const exportSketch = async (kind: 'dxf' | 'svg') => {
    const state = useSketchStore.getState()
    if (!state.entities.length) { onNotify(t('ui.pro_sketch_export_empty')); return }
    const name = state.saved.find((entry) => entry.id === state.activeId)?.name
      || t('ui.sketch_default_name', { n: state.saved.length + 1 })
    const source = { name, plane: state.plane, offset: state.offset, entities: state.entities }
    const data = kind === 'dxf' ? sketchToDxf(source) : sketchToSvg(source)
    if (!data) { onNotify(t('ui.pro_sketch_export_empty')); return }
    try {
      const result = await window.symcad.exportFile({
        data,
        encoding: 'utf8',
        suggestedName: `${name}.${kind}`,
        title: t(kind === 'dxf' ? 'ui.pro_sketch_export_dxf' : 'ui.pro_sketch_export_svg'),
      })
      if (result && !result.canceled) onNotify(t('ui.pro_sketch_export_done'))
    } catch {
      onNotify(t('ui.pro_sketch_export_failed'))
    }
  }

  const onImportSketchFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const text = await file.text()
      const result = importSketchFile(file.name, text, { chord: 100, pivot: 0.25, angle: 0 })
      if (!result.entities.length) {
        onNotify(t(result.skipped ? 'ui.pro_sketch_import_none' : 'ui.pro_sketch_import_empty'))
        return
      }
      const state = useSketchStore.getState()
      state.addEntities(result.entities)
      state.select(result.entities.map((entity) => entity.id))
      state.setTool('select')
      onNotify(result.skipped
        ? t('ui.pro_sketch_import_done_skipped', { count: result.entities.length, skipped: result.skipped })
        : t('ui.pro_sketch_import_done', { count: result.entities.length }))
      window.setTimeout(fitView, 0)
    } catch {
      onNotify(t('ui.pro_sketch_import_failed'))
    }
  }

  const equationErrorKey = (code: string) => (
    code === 'bad-range' ? 'ui.pro_equation_err_range'
      : code === 'bad-samples' ? 'ui.pro_equation_err_samples'
        : code === 'empty' ? 'ui.pro_equation_err_empty'
          : 'ui.pro_equation_err_expression'
  )

  return (
    <section className="sketch-pad" aria-label={t('ui.sk_title')}>
      <header className="sketch-head">
        <span className="sketch-title"><Box size={15} />{t('ui.sk_title')}</span>
        <div className="sketch-plane-group">
          <span>{t('ui.sk_plane')}</span>
          {PLANES.map((plane) => (
            <button key={plane} type="button" className={sketch.plane === plane ? 'on' : ''} onClick={() => sketch.setPlane(plane)}>
              {planeLabel(plane)}
            </button>
          ))}
          <label className="sketch-inline-field">
            {t('ui.sk_offset')}
            <input
              type="number"
              step={1}
              value={Math.round(toDisplay(sketch.offset) * 1000) / 1000}
              onChange={(event) => sketch.setOffset((Number(event.currentTarget.value) || 0) * (MM_PER_UNIT[unit] || 1))}
            />
            <small>{unit}</small>
          </label>
        </div>
        <div className="sketch-head-actions">
          <button type="button" className={`sketch-icon${sketch.snapGrid ? ' on' : ''}`} title={t('ui.sk_snap')} onClick={() => sketch.setOption('snapGrid', !sketch.snapGrid)}><Magnet size={15} /></button>
          <label className="sketch-inline-field">
            {t('ui.sk_grid')}
            <input type="number" min={0.1} step={0.5} value={sketch.gridStep} onChange={(event) => sketch.setOption('gridStep', Math.max(0.1, Number(event.currentTarget.value) || 1))} />
            <small>mm</small>
          </label>
          <button type="button" data-sketch-dims-toggle className={`sketch-icon${dimsOpen && sketch.dimensions.length > 0 ? ' on' : ''}`} title={t('ui.sk_dims_title')} onClick={() => setDimsOpen((open) => !open)}><Ruler size={15} /></button>
          <button
            type="button"
            data-sketch-picture-toggle
            className={`sketch-action sketch-picture-visibility${picturePanelOpen ? ' on' : ''}`}
            title={t(picturePanelOpen ? 'ui.pic_panel_hide' : 'ui.pic_panel_show')}
            aria-pressed={picturePanelOpen}
            onClick={() => setPicturePanelOpen((open) => !open)}
          >
            {picturePanelOpen ? <Eye size={14} /> : <EyeOff size={14} />}
            {t('ui.pic_toggle_label')}
          </button>
          <button type="button" data-sketch-equation-toggle className={`sketch-icon${equationOpen ? ' on' : ''}`} title={t('ui.pro_equation_title')} aria-pressed={equationOpen} onClick={() => setEquationOpen((open) => !open)}><Sigma size={15} /></button>
          <button type="button" data-sketch-export-dxf className="sketch-icon" title={t('ui.pro_sketch_export_dxf')} aria-label={t('ui.pro_sketch_export_dxf')} onClick={() => void exportSketch('dxf')}><Download size={15} /></button>
          <button type="button" data-sketch-export-svg className="sketch-icon" title={t('ui.pro_sketch_export_svg')} aria-label={t('ui.pro_sketch_export_svg')} onClick={() => void exportSketch('svg')}><Download size={15} /></button>
          <input
            ref={importInputRef}
            data-sketch-import-input
            type="file"
            accept=".dat,.dxf,.svg,.txt"
            style={{ display: 'none' }}
            onChange={(event) => { void onImportSketchFile(event.currentTarget.files?.[0]); event.currentTarget.value = '' }}
          />
          <button type="button" data-sketch-import className="sketch-icon" title={t('ui.pro_sketch_import')} aria-label={t('ui.pro_sketch_import')} onClick={() => importInputRef.current?.click()}><Upload size={15} /></button>
          <button type="button" className="sketch-icon" title={t('ui.sk_zoom_fit')} onClick={fitView}><Maximize2 size={15} /></button>
          <button type="button" className="sketch-icon" title={t('ui.sk_zoom_in', { defaultValue: 'Zoom in' })} onClick={() => zoomStep(1)}><Plus size={15} /></button>
          <button type="button" className="sketch-icon" title={t('ui.sk_zoom_out', { defaultValue: 'Zoom out' })} onClick={() => zoomStep(-1)}><Minus size={15} /></button>
          <button type="button" className="sketch-action" title={t('ui.sk_finish_element')} onClick={finishElement}><CheckCheck size={14} />{t('ui.sk_finish_element')}</button>
          <button type="button" className="sketch-icon" title={t('ui.sk_undo')} onClick={sketch.undo} disabled={!sketch.past.length}><Undo2 size={15} /></button>
          <button type="button" className="sketch-icon" title={t('ui.sk_redo')} onClick={sketch.redo} disabled={!sketch.future.length}><Redo2 size={15} /></button>
          <button type="button" className="sketch-action" onClick={() => sketch.openSolid('extrude')}><Cuboid size={14} />{t('ui.sk_create_solid')}</button>
          <button type="button" className="sketch-icon" title={t('ui.sk_finish')} onClick={() => sketch.close()}><Check size={16} /></button>
          <button type="button" className="sketch-icon" title={t('ui.sk_close')} onClick={() => sketch.close()}><X size={16} /></button>
        </div>
      </header>

      <div className="sketch-body">
        <div className="sketch-canvas" ref={containerRef}>
          <svg
            width={size.w}
            height={size.h}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={() => { panning.current = null; setCursor(null) }}
            onDoubleClick={(event) => {
              if (CHAINED_TOOLS.includes(sketch.tool)) { finishChain(false); return }
              const rect = event.currentTarget.getBoundingClientRect()
              const world = toWorld(event.clientX - rect.left, event.clientY - rect.top)
              const hit = pickEntity(world, sketch.entities, 10 / view.zoom)
              if (hit) {
                sketch.select([hit.entity.id])
                sketch.setTool('select')
                openQuickSize(hit.entity, event.clientX - rect.left, event.clientY - rect.top)
              }
            }}
            onContextMenu={(event) => {
              event.preventDefault()
              // Right click in Trim mode undoes the last trim without leaving the tool.
              if (sketch.tool === 'trim' && !panMoved.current) {
                const state = useSketchStore.getState()
                if (state.past.length) { state.undo(); onNotify(t('ui.sk_trim_undo')) }
              }
            }}
          >
            <rect width={size.w} height={size.h} fill="transparent" />
            {gridLines.vertical.map(([x, major], index) => (
              <line key={`v-${index}`} x1={x} y1={0} x2={x} y2={size.h} stroke="var(--border)" strokeWidth={major ? 0.9 : 0.5} opacity={major ? 0.85 : 0.4} />
            ))}
            {gridLines.horizontal.map(([y, major], index) => (
              <line key={`h-${index}`} x1={0} y1={y} x2={size.w} y2={y} stroke="var(--border)" strokeWidth={major ? 0.9 : 0.5} opacity={major ? 0.85 : 0.4} />
            ))}
            {(() => {
              const origin = toScreen({ x: 0, y: 0 })
              return (
                <g>
                  <line x1={0} y1={origin[1]} x2={size.w} y2={origin[1]} stroke="#e07878" strokeWidth={1} opacity={0.55} />
                  <line x1={origin[0]} y1={0} x2={origin[0]} y2={size.h} stroke="#70cb91" strokeWidth={1} opacity={0.55} />
                  <circle cx={origin[0]} cy={origin[1]} r={3} fill="var(--text-muted)" />
                </g>
              )
            })()}
            {sketchPicture && pictureVisible && (() => {
              const pictureHeight = sketchPicture.mmWidth * sketchPicture.height / Math.max(1, sketchPicture.width)
              const [px1, py1] = toScreen({ x: -sketchPicture.mmWidth / 2, y: pictureHeight / 2 })
              const [px2, py2] = toScreen({ x: sketchPicture.mmWidth / 2, y: -pictureHeight / 2 })
              return (
                <image
                  data-sketch-picture-image
                  href={sketchPicture.dataUrl}
                  x={Math.min(px1, px2)}
                  y={Math.min(py1, py2)}
                  width={Math.abs(px2 - px1)}
                  height={Math.abs(py2 - py1)}
                  opacity={pictureOpacity}
                  preserveAspectRatio="none"
                  pointerEvents="none"
                />
              )
            })()}
            {sketch.entities.filter((entity) => (constructionVisible || !entity.construction) && (!hiddenTraceIds || !hiddenTraceIds.has(entity.id))).map((entity) => renderEntity(entity))}
            {sketch.dimensions.filter((dimension) => !hiddenTraceIds || !hiddenTraceIds.has(dimension.id)).map(renderDimension)}
            {previewEntities.map((entity) => renderEntity(entity as SketchEntity, true))}
            {guide()}
            {renderMeasure()}
            {cursor && (
              <g pointerEvents="none">
                <circle cx={toScreen(cursor)[0]} cy={toScreen(cursor)[1]} r={snapKind === 'free' ? 2.2 : 3.2} fill="none" stroke="#ffd166" strokeWidth={1.3} />
                {snapKind !== 'free' && <circle cx={toScreen(cursor)[0]} cy={toScreen(cursor)[1]} r={1.4} fill="#ffd166" />}
                {filletPicks.first && <text x={12} y={size.h - 14} fontSize={11} fill="#ffd166">{t('ui.sk_pick_second')}</text>}
              </g>
            )}
          </svg>
          <div className="sketch-hint">{measureTool === 'measure'
            ? measureMode === 'size' ? t('ui.measure_size_sketch')
              : measureMode === 'angle' ? t('ui.measure_angle_hint')
                : measureMode === 'radius' ? t('ui.measure_radius_hint') : t('app.measureHint')
            : t('ui.sk_hint')}</div>
          {picturePanelOpen && (
            <div className="sketch-picture-panel" data-sketch-picture>
              <div className="sketch-picture-head">
                <strong><ImageIcon size={12} /> {t('ui.pic_title')}</strong>
                <button type="button" data-sketch-picture-panel-hide title={t('ui.pic_panel_hide')} aria-label={t('ui.pic_panel_hide')} onClick={() => setPicturePanelOpen(false)}>
                  <EyeOff size={12} />
                </button>
              </div>
              <label>
                <input
                  data-sketch-picture-input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(event) => { onPictureFile(event.currentTarget.files?.[0]); event.currentTarget.value = '' }}
                />
                <span className="sketch-picture-choose">{t('ui.pic_choose')}</span>
              </label>
              {sketchPicture && (
                <>
                  <label>
                    {t('ui.pic_width')}
                    <input
                      data-sketch-picture-width
                      type="number"
                      min={1}
                      value={sketchPicture.mmWidth}
                      onChange={(event) => changePictureWidth(Number(event.currentTarget.value))}
                    />
                  </label>
                  <label className="sketch-picture-opacity">
                    {t('ui.pic_opacity')}
                    <input
                      data-sketch-picture-opacity
                      type="range"
                      min={0.05}
                      max={1}
                      step={0.05}
                      value={pictureOpacity}
                      onChange={(event) => setPictureOpacity(Number(event.currentTarget.value))}
                    />
                    <small>{Math.round(pictureOpacity * 100)}%</small>
                  </label>
                </>
              )}
              <button
                type="button"
                data-sketch-autotrace
                aria-pressed={autoTraceOn}
                className={`sketch-picture-toggle${autoTraceOn ? ' on' : ''}`}
                disabled={!sketchPicture || pictureBusy}
                onClick={() => void runAutoTrace()}
              >
                {autoTraceOn ? t('ui.pic_autotrace_on') : t('ui.pic_autotrace_off')}
              </button>
              {sketchPicture && (
                <div className="sketch-picture-actions">
                  <button
                    type="button"
                    data-sketch-picture-hide
                    aria-pressed={pictureVisible}
                    onClick={() => setPictureVisible(!pictureVisible)}
                  >
                    {pictureVisible ? <EyeOff size={12} /> : <Eye size={12} />}
                    {t(pictureVisible ? 'ui.pic_hide' : 'ui.pic_show')}
                  </button>
                  {autoTraceOn && (
                    <button
                      type="button"
                      data-sketch-trace-visibility
                      aria-pressed={traceVisible}
                      className={traceVisible ? 'on' : ''}
                      onClick={toggleTraceVisibility}
                    >
                      {traceVisible ? <EyeOff size={12} /> : <Eye size={12} />}
                      {t(traceVisible ? 'ui.pic_trace_hide' : 'ui.pic_trace_show')}
                    </button>
                  )}
                  <button type="button" data-sketch-picture-clear onClick={clearPicture}>{t('ui.pic_clear')}</button>
                </div>
              )}
              {traceSummary && (
                <small className="sketch-picture-summary" data-sketch-trace-summary>
                  {t('ui.pic_summary', traceSummary)}
                </small>
              )}
              {recognizedDims.length > 0 && (
                <small className="sketch-picture-summary" data-sketch-ocr-values>
                  {t('ui.pic_ocr_read', { values: [...new Set(recognizedDims.map((entry) => entry.text))].join(', ') })}
                </small>
              )}
              <small className="sketch-picture-hint" data-sketch-picture-hint>{t('ui.pic_hint_auto')}</small>
              {autoTraceOn && sketchPicture && traceDimensions.length > 0 && (
                <div className="sketch-picture-calibrate" data-sketch-calibrate>
                  <strong><Ruler size={12} />{t('ui.pic_cal_title')}</strong>
                  <select
                    data-sketch-calibrate-dim
                    aria-label={t('ui.pic_cal_title')}
                    value={calibrateDimId}
                    onChange={(event) => { setCalibrateDimId(event.currentTarget.value); setCalibrateError('') }}
                  >
                    {traceDimensions.map((dimension) => (
                      <option key={dimension.id} value={dimension.id}>{calibrateDimensionLabel(dimension)}</option>
                    ))}
                  </select>
                  <label>
                    {t('ui.pic_cal_known')}
                    <input
                      data-sketch-calibrate-value
                      type="number"
                      min={0.0001}
                      step="any"
                      value={calibrateValue}
                      onChange={(event) => { setCalibrateValue(event.currentTarget.value); setCalibrateError('') }}
                      onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); applyCalibration() } }}
                    />
                  </label>
                  <button
                    type="button"
                    data-sketch-calibrate-apply
                    disabled={pictureBusy || !calibrateDimId || !calibrateValue.trim()}
                    onClick={applyCalibration}
                  >
                    {t('ui.pic_cal_apply')}
                  </button>
                  {calibrateError && <small className="sketch-picture-calibrate-error" data-sketch-calibrate-error>{calibrateError}</small>}
                </div>
              )}
            </div>
          )}
          {equationOpen && (
            <div className="sketch-equation-panel" data-sketch-equation onPointerDown={(event) => event.stopPropagation()}>
              <header>
                <strong><Sigma size={13} /> {t('ui.pro_equation_title')}</strong>
                <button type="button" title={t('ui.sk_close')} onClick={() => setEquationOpen(false)}><X size={13} /></button>
              </header>
              <div className="sketch-equation-mode">
                <button type="button" className={equationMode === 'parametric' ? 'on' : ''} onClick={() => setEquationMode('parametric')}>{t('ui.pro_equation_parametric')}</button>
                <button type="button" className={equationMode === 'function' ? 'on' : ''} onClick={() => setEquationMode('function')}>{t('ui.pro_equation_function')}</button>
              </div>
              {equationMode === 'parametric' && (
                <label>
                  <span>{t('ui.pro_equation_x')}</span>
                  <input data-equation-x value={equationX} spellCheck={false} onChange={(event) => { setEquationX(event.currentTarget.value); setEquationError('') }} />
                </label>
              )}
              <label>
                <span>{equationMode === 'parametric' ? t('ui.pro_equation_y') : t('ui.pro_equation_fx')}</span>
                <input data-equation-y value={equationY} spellCheck={false} onChange={(event) => { setEquationY(event.currentTarget.value); setEquationError('') }} />
              </label>
              <div className="sketch-equation-row">
                <label>
                  <span>{equationMode === 'parametric' ? t('ui.pro_equation_from_t') : t('ui.pro_equation_from_x')}</span>
                  <input data-equation-from value={equationFrom} spellCheck={false} onChange={(event) => { setEquationFrom(event.currentTarget.value); setEquationError('') }} />
                </label>
                <label>
                  <span>{equationMode === 'parametric' ? t('ui.pro_equation_to_t') : t('ui.pro_equation_to_x')}</span>
                  <input data-equation-to value={equationTo} spellCheck={false} onChange={(event) => { setEquationTo(event.currentTarget.value); setEquationError('') }} />
                </label>
                <label>
                  <span>{t('ui.pro_equation_samples')}</span>
                  <input data-equation-samples type="number" min={2} max={2000} value={equationSamples} onChange={(event) => { setEquationSamples(event.currentTarget.value); setEquationError('') }} />
                </label>
              </div>
              <label className="sketch-equation-check">
                <input type="checkbox" checked={equationClosed} onChange={(event) => setEquationClosed(event.currentTarget.checked)} />
                {t('ui.pro_equation_closed')}
              </label>
              <label className="sketch-equation-check">
                <input type="checkbox" checked={equationConstruction} onChange={(event) => setEquationConstruction(event.currentTarget.checked)} />
                {t('ui.pro_equation_construction')}
              </label>
              <small className="sketch-equation-hint">{t('ui.pro_equation_hint')}</small>
              {equationError && <small className="invalid" data-equation-error>{t(equationErrorKey(equationError))}</small>}
              <button type="button" className="sketch-equation-insert" data-equation-insert onClick={insertEquationCurve}>
                <Check size={14} />{t('ui.pro_equation_insert')}
              </button>
            </div>
          )}
          {sketch.tool === 'text' && (
            <div className="sketch-text-panel">
              <label>
                <span>{t('ui.sk_text')}</span>
                <input
                  autoFocus
                  value={sketch.text}
                  placeholder={t('ui.sk_text_placeholder', { defaultValue: 'Type the text, then click in the sketch to place it' })}
                  onChange={(event) => sketch.setOption('text', event.currentTarget.value)}
                />
              </label>
              <label>
                <span>{t('ui.sk_text_height')}</span>
                <input
                  type="number"
                  min={1}
                  step={0.5}
                  value={sketch.textHeight}
                  onChange={(event) => sketch.setOption('textHeight', Math.max(1, Number(event.currentTarget.value) || 8))}
                />
                <small>{unit}</small>
              </label>
            </div>
          )}
          {selectedEntity && !sketch.solidOp && !quickSize && !dimensionEdit && !propertiesVisible && (
            <div className="sketch-inspector">
              <header>
                <strong>{t('ui.sk_selection')}</strong>
                <button type="button" onClick={() => sketch.select([])}><X size={13} /></button>
              </header>
              {selectedEntity.kind === 'text' && (
                <label className="sketch-inspector-field sketch-text-field">
                  <span>{t('ui.sk_text')}</span>
                  <input
                    key={`${selectedEntity.id}-${selectedEntity.text}`}
                    defaultValue={selectedEntity.text}
                    spellCheck={false}
                    onBlur={(event) => commitEntityText(selectedEntity, event.currentTarget.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() }
                    }}
                  />
                </label>
              )}
              {selectedEntity.kind === 'text' && (
                <div className="sketch-text-colors">
                  <span>{t('ui.sk_text_color')}</span>
                  <div>
                    {TEXT_COLORS.map((value) => (
                      <button
                        key={value || 'theme'}
                        type="button"
                        className={`sketch-text-color${(selectedEntity.color ?? '') === value ? ' on' : ''}`}
                        style={value ? { background: value } : undefined}
                        title={value || t('ui.sk_text_color_default')}
                        aria-label={value || t('ui.sk_text_color_default')}
                        onClick={() => sketch.updateEntities([selectedEntity.id], (entry) => (
                          entry.kind === 'text' ? { ...entry, color: value || undefined } : entry
                        ))}
                      >
                        {value ? '' : 'A'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {entityFields(selectedEntity).map((field) => (
                <CalcField
                  key={field}
                  label={fieldLabel(field)}
                  value={toDisplay(entityFieldValue(selectedEntity, field))}
                  unit={field === 'angle' ? '°' : unit}
                  onCommit={(value) => commitEntityField(
                    selectedEntity,
                    field,
                    field === 'angle' ? value : value * (MM_PER_UNIT[unit] || 1),
                  )}
                />
              ))}
              <div className="sketch-inspector-actions">
                <button type="button" className="danger" onClick={() => sketch.removeEntities([selectedEntity.id])}>
                  <Trash2 size={13} />{t('ui.sk_delete')}
                </button>
              </div>
              <small>{t('ui.sk_calc_hint')}</small>
            </div>
          )}
          {dimensionEdit && (() => {
            const dimension = sketch.dimensions.find((entry) => entry.id === dimensionEdit.id)
            const parsed = evaluateExpression(dimensionEdit.text)
            // ISO 286 hints for the size being typed, in millimetres.
            const nominalMm = parsed === null || dimension?.kind === 'angle' ? null : parsed * (MM_PER_UNIT[unit] || 1)
            const fitHints = nominalMm && nominalMm > 0.5 && nominalMm <= 500 ? recommendedFits(nominalMm).slice(0, 3) : []
            const press = (key: string) => {
              setDimensionEdit((current) => {
                if (!current) return current
                if (key === 'C') return { ...current, text: '' }
                if (key === 'back') return { ...current, text: current.text.slice(0, -1) }
                return { ...current, text: current.text + key }
              })
            }
            return (
              <div
                className="sketch-calc"
                style={{
                  left: Math.min(Math.max(8, size.w - 232), Math.max(8, dimensionEdit.x)),
                  top: Math.max(8, Math.min(size.h - 360, Math.max(8, dimensionEdit.y))),
                  maxHeight: Math.max(200, size.h - 16),
                }}
                onPointerDown={(event) => event.stopPropagation()}
              >
                <header>
                  <Calculator size={13} />
                  <span>{dimension ? t(`ui.sk_dim_${dimension.kind}`) : t('ui.sk_dims_title')}</span>
                  <button type="button" onClick={() => setDimensionEdit(null)}><X size={12} /></button>
                </header>
                <input
                  className="sketch-calc-input"
                  autoFocus
                  value={dimensionEdit.text}
                  onChange={(event) => setDimensionEdit({ ...dimensionEdit, text: event.currentTarget.value })}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') { event.preventDefault(); commitDimensionEditor() }
                    if (event.key === 'Escape') { event.preventDefault(); setDimensionEdit(null) }
                  }}
                />
                <div className="sketch-calc-keys">
                  {[['7', '7'], ['8', '8'], ['9', '9'], ['/', '÷'], ['4', '4'], ['5', '5'], ['6', '6'], ['*', '×'], ['1', '1'], ['2', '2'], ['3', '3'], ['-', '−'], ['0', '0'], ['.', '.'], ['+', '+'], ['back', '⌫']].map(([key, label]) => (
                    <button key={key} type="button" onClick={() => press(key)}>{label}</button>
                  ))}
                  <button type="button" className="wide" onClick={() => press('C')}>{t('ui.sk_calc_clear')}</button>
                </div>
                <div className={`sketch-calc-preview${parsed === null ? ' invalid' : ''}`}>
                  <span>=</span>
                  <b>{parsed === null ? t('ui.sk_bad_expression') : parsed}</b>
                  <small>{dimension?.kind === 'angle' ? '°' : unit}</small>
                </div>
                {fitHints.length > 0 && (
                  <div className="sketch-calc-fits">
                    <small>{t('ui.adv_fit_recommendations')}</small>
                    <div>
                      {fitHints.map((hint) => (
                        <button
                          key={`${hint.hole}/${hint.shaft}`}
                          type="button"
                          title={t(hint.useKey)}
                          onClick={() => void navigator.clipboard?.writeText(`${hint.hole}/${hint.shaft}`).catch(() => undefined)}
                        >{hint.hole}/{hint.shaft}</button>
                      ))}
                    </div>
                  </div>
                )}
                <button type="button" className="sketch-calc-apply" onClick={commitDimensionEditor}>
                  <Check size={13} />{t('ui.solid_apply')}
                </button>
              </div>
            )
          })()}
          {quickSize && quickSizeEntity && (() => {
            const fields = sizeFields(quickSizeEntity)
            const parsed = evaluateExpression(quickSize.text)
            const suffix = quickSize.field === 'angle' ? '°' : unit
            const pickField = (field: EntityField) => {
              const raw = entityFieldValue(quickSizeEntity, field)
              const shown = field === 'angle' ? raw : toDisplay(raw)
              setQuickSize({ ...quickSize, field, text: String(Math.round(shown * 1000) / 1000) })
            }
            return (
              <div
                className="sketch-quick-size"
                style={{
                  left: Math.min(Math.max(8, size.w - 232), Math.max(8, quickSize.sx + 14)),
                  top: Math.min(Math.max(8, size.h - 132), Math.max(8, quickSize.sy + 14)),
                }}
                onPointerDown={(event) => event.stopPropagation()}
              >
                <header>
                  <Calculator size={13} />
                  <span>{t('ui.sk_quick_size', { defaultValue: 'Element size' })}</span>
                  <button type="button" title={t('ui.sk_close')} onClick={() => setQuickSize(null)}><X size={12} /></button>
                </header>
                <div className="sketch-quick-size-fields">
                  {fields.map((field) => (
                    <button
                      key={field}
                      type="button"
                      className={field === quickSize.field ? 'on' : ''}
                      onClick={() => pickField(field)}
                    >
                      {fieldLabel(field)}
                    </button>
                  ))}
                </div>
                <div className="sketch-quick-size-row">
                  <input
                    autoFocus
                    value={quickSize.text}
                    onChange={(event) => setQuickSize({ ...quickSize, text: event.currentTarget.value })}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') { event.preventDefault(); commitQuickSize() }
                      if (event.key === 'Escape') { event.preventDefault(); setQuickSize(null) }
                    }}
                  />
                  <small>{suffix}</small>
                  <button type="button" className="apply" onClick={commitQuickSize}>
                    <Check size={14} />
                  </button>
                </div>
                <small className={parsed === null ? 'invalid' : ''}>
                  {parsed === null ? t('ui.sk_bad_expression') : `${Math.round(parsed * 1000) / 1000} ${suffix}`}
                </small>
                {/* The same colour swatches as the inspector, so a text colour
                    can be changed while its size is being typed. */}
                {quickSizeEntity.kind === 'text' && (
                  <div className="sketch-text-colors sketch-text-colors-quick">
                    <span>{t('ui.sk_text_color')}</span>
                    <div>
                      {TEXT_COLORS.map((value) => (
                        <button
                          key={value || 'theme'}
                          type="button"
                          className={`sketch-text-color${(quickSizeEntity.color ?? '') === value ? ' on' : ''}`}
                          style={value ? { background: value } : undefined}
                          title={value || t('ui.sk_text_color_default')}
                          aria-label={value || t('ui.sk_text_color_default')}
                          onClick={() => sketch.updateEntities([quickSizeEntity.id], (entry) => (
                            entry.kind === 'text' ? { ...entry, color: value || undefined } : entry
                          ))}
                        >
                          {value ? '' : 'A'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          })()}
          {(constraintPick.current || triplePick.current.length > 0) && <div className="sketch-pick-hint">{t('ui.sk_pick_second')}</div>}
          {dimsOpen && sketch.dimensions.length > 0 && !sketch.solidOp && !quickSize && !dimensionEdit && (
            <div className="sketch-dims-panel">
              <header>
                <strong>{t('ui.sk_dims_title')}</strong>
                <button type="button" onClick={() => setDimsOpen(false)}><X size={13} /></button>
              </header>
              <div className="sketch-dims-list">
                {sketch.dimensions.map((dimension) => (
                  <div className="sketch-dims-row" key={dimension.id}>
                    <CalcField
                      label={t(`ui.sk_dim_${dimension.kind}`, { defaultValue: dimension.kind })}
                      value={dimension.kind === 'angle' ? dimension.value : toDisplay(dimension.value)}
                      unit={dimension.kind === 'angle' ? '°' : unit}
                      onCommit={(value) => commitDimensionValue(
                        dimension,
                        dimension.kind === 'angle' ? value : value * (MM_PER_UNIT[unit] || 1),
                      )}
                    />
                    {dimension.kind === 'linear' && (
                      <button
                        type="button"
                        data-dim-lock={dimension.id}
                        className={`sketch-dim-lock${dimension.orientLock ? ' on' : ''}`}
                        title={t(dimension.orientLock ? 'ui.dim_unlock' : 'ui.dim_lock')}
                        aria-label={t(dimension.orientLock ? 'ui.dim_unlock' : 'ui.dim_lock')}
                        aria-pressed={Boolean(dimension.orientLock)}
                        onClick={() => toggleDimensionLock(dimension)}
                      >{dimension.orientLock ? <Lock size={12} /> : <LockOpen size={12} />}</button>
                    )}
                    <button
                      type="button"
                      title={t('ui.sk_calc_hint')}
                      aria-label={t('ui.sk_calc_hint')}
                      onClick={() => openDimensionEditor(dimension, size.w / 2 - 100, 60)}
                    ><Calculator size={12} /></button>
                    <button type="button" title={t('ui.sk_delete')} onClick={() => sketch.removeDimension(dimension.id)}><Trash2 size={12} /></button>
                  </div>
                ))}
              </div>
              <small>{t('ui.sk_calc_hint')}</small>
            </div>
          )}
          {sketch.solidOp && (
            <div className="sketch-solid-panel">
              <header><strong>{t('ui.sk_solid_title')}</strong><button type="button" onClick={() => sketch.closeSolid()}><X size={14} /></button></header>
              <div className="sketch-solid-ops">
                {OPERATIONS.map((operation) => (
                  <button key={operation} type="button" className={sketch.solidOp === operation ? 'on' : ''} onClick={() => sketch.openSolid(operation)}>
                    {operationIcon(operation)}{t(`ui.sk_op_${operation}`)}
                  </button>
                ))}
              </div>
              {(sketch.solidOp === 'extrude' || sketch.solidOp === 'extrudeCut') && (
                <>
                  <label className="sketch-solid-field">{t('ui.sk_depth')}
                    <input type="number" step={1} value={toDisplay(sketch.depth)} onChange={(event) => sketch.setOption('depth', Math.max(0.2, (Number(event.currentTarget.value) || 1) * (MM_PER_UNIT[unit] || 1)))} />
                    <small>{unit}</small>
                  </label>
                  <label className="sketch-solid-field">{t('ui.sk_start')}
                    <input type="number" step={1} value={toDisplay(sketch.start)} onChange={(event) => sketch.setOption('start', (Number(event.currentTarget.value) || 0) * (MM_PER_UNIT[unit] || 1))} />
                    <small>{unit}</small>
                  </label>
                  <p className="sketch-solid-note">{t('ui.sk_start_hint')}</p>
                  {sketch.solidOp === 'extrudeCut' && <p className="sketch-solid-note">{t('ui.sk_cut_note')}</p>}
                </>
              )}
              {(sketch.solidOp === 'revolve' || sketch.solidOp === 'revolveCut') && (
                <>
                  <label className="sketch-solid-field">{t('ui.sk_angle')}
                    <input type="number" step={5} min={1} max={360} value={sketch.angle} onChange={(event) => sketch.setOption('angle', Math.min(360, Math.max(1, Number(event.currentTarget.value) || 360)))} />
                    <small>°</small>
                  </label>
                  <div className="sketch-solid-field">{t('ui.sk_axis')}
                    <button type="button" className={sketch.axis === 'x' ? 'on' : ''} onClick={() => sketch.setOption('axis', 'x')}>{t('ui.sk_axis_x')}</button>
                    <button type="button" className={sketch.axis === 'y' ? 'on' : ''} onClick={() => sketch.setOption('axis', 'y')}>{t('ui.sk_axis_y')}</button>
                  </div>
                </>
              )}
              {sketch.solidOp === 'revolveCut' && <p className="sketch-solid-note">{t('ui.sk_cut_note')}</p>}
              {(sketch.solidOp === 'sweep' || sketch.solidOp === 'sweepCut') && <p className="sketch-solid-note">{t('ui.sk_sweep_note')}</p>}
              {sketch.solidOp === 'sweepCut' && <p className="sketch-solid-note">{t('ui.sk_cut_note')}</p>}
              {sketch.solidOp === 'loft' && <p className="sketch-solid-note">{t('ui.sk_loft_note')}</p>}
              <label className="sketch-solid-check">
                <input type="checkbox" checked={sketch.symmetric} onChange={(event) => sketch.setOption('symmetric', event.currentTarget.checked)} disabled={sketch.solidOp !== 'extrude' && sketch.solidOp !== 'extrudeCut'} />
                {t('ui.sk_symmetric')}
              </label>
              <button type="button" className="sketch-solid-create" onClick={createSolid}>
                <Check size={14} />{sketch.solidLink ? t('ui.sk_rebuild_solid', { defaultValue: 'Rebuild part' }) : t('ui.sk_create_solid')}
              </button>
            </div>
          )}
        </div>
      </div>

      <footer className="sketch-foot">
        <span className="sketch-tool-name">{toolLabel(sketch.tool)}</span>
        {(() => {
          const definition = sketchDefinition(sketch.entities, sketch.dimensions)
          const label = definition.status === 'fully' ? t('ui.sk_defined_fully')
            : definition.status === 'under' ? t('ui.sk_defined_under', { count: definition.remaining })
              : definition.status === 'over' ? t('ui.sk_defined_over') : t('ui.sk_defined_empty')
          return <span className="sketch-foot-item" data-sketch-definition={definition.status}>{label}</span>
        })()}
        <button type="button" className="sketch-foot-item" data-sketch-auto-constraints onClick={autoConstrainSketch}>{t('ui.sk_auto_constraints')}</button>
        <span className="sketch-foot-item">{t('ui.sk_cursor')}: {cursorLabel}</span>
        <span className="sketch-foot-item">{t('ui.sk_entities')}: {sketch.entities.length}</span>
        <span className="sketch-foot-item">{t('ui.sk_dimensions')}: {sketch.dimensions.length}</span>
        {sketch.tool === 'mirror' && <span className="sketch-foot-item sketch-foot-hint">{t('ui.sk_mirror_hint')}</span>}
        {sketch.tool === 'polygon' && (
          <label className="sketch-inline-field">{t('ui.sk_sides')}
            <input type="number" min={3} max={64} value={sketch.sides} onChange={(event) => sketch.setOption('sides', Math.max(3, Math.round(Number(event.currentTarget.value) || 6)))} />
          </label>
        )}
        {sketch.tool === 'gear' && (
          <label className="sketch-inline-field">{t('ui.sk_teeth')}
            <input type="number" min={6} max={200} value={sketch.teeth} onChange={(event) => sketch.setOption('teeth', Math.max(6, Math.round(Number(event.currentTarget.value) || 20)))} />
          </label>
        )}
        {sketch.tool === 'text' && (
          <label className="sketch-inline-field">{t('ui.sk_text')}
            <input value={sketch.text} onChange={(event) => sketch.setOption('text', event.currentTarget.value)} />
          </label>
        )}
        {sketch.tool === 'offset' && (
          <label className="sketch-inline-field">{t('ui.sk_offset_distance')}
            <input type="number" step={0.5} value={sketch.offsetDistance} onChange={(event) => sketch.setOption('offsetDistance', Math.max(0.1, Number(event.currentTarget.value) || 5))} />
            <small>{unit}</small>
          </label>
        )}
        {(sketch.tool === 'fillet' || sketch.tool === 'chamfer') && (
          <>
            <label className="sketch-inline-field">{t(sketch.tool === 'chamfer' ? 'ui.sk_chamfer_size' : 'ui.sk_fillet_radius')}
              <input type="number" min={0.1} step={0.5} value={sketch.filletRadius} onChange={(event) => sketch.setOption('filletRadius', Math.max(0.1, Number(event.currentTarget.value) || 4))} />
              <small>{unit}</small>
            </label>
            {sketch.tool === 'fillet' && (
              <div className="sketch-side-toggle">
                {(['outer', 'inner'] as const).map((side) => (
                  <button key={side} type="button" className={sketch.filletSide === side ? 'on' : ''} onClick={() => sketch.setOption('filletSide', side)}>
                    {t(`ui.sk_fillet_${side}`, { defaultValue: side === 'outer' ? 'Outer' : 'Inner' })}
                  </button>
                ))}
              </div>
            )}
            <label className="sketch-inline-field">
              <input type="checkbox" checked={sketch.allCorners} onChange={(event) => sketch.setOption('allCorners', event.currentTarget.checked)} />
              {t('ui.sk_all_corners')}
            </label>
          </>
        )}
        {sketch.tool === 'circularPattern' && (
          <label className="sketch-inline-field">{t('ui.sk_pattern_count')}
            <input type="number" min={2} max={48} step={1} value={sketch.patternCount} onChange={(event) => sketch.setOption('patternCount', Math.max(2, Math.min(48, Math.round(Number(event.currentTarget.value) || 6))))} />
          </label>
        )}
        {sketch.tool === 'mirror' && (
          <>
            <label className="sketch-inline-field" title={t('ui.sk_mirror_count_hint')}>{t('ui.sk_mirror_count')}
              <input type="number" min={0} max={48} step={1} value={sketch.mirrorCount} onChange={(event) => sketch.setOption('mirrorCount', Math.max(0, Math.min(48, Math.round(Number(event.currentTarget.value) || 0))))} />
            </label>
            <button type="button" onClick={selectAllCircles}>{t('ui.sk_select_circles')}</button>
            <span className="sketch-foot-item sketch-foot-hint">{t('ui.sk_mirror_pattern_hint')}</span>
          </>
        )}
        {sketch.tool === 'circularPattern' && (
          <span className="sketch-foot-item sketch-foot-hint">{t('ui.sk_pattern_hint')}</span>
        )}
        {sketch.tool === 'linearPattern' && (
          <>
            <label className="sketch-inline-field">{t('ui.sk_pattern_count')}
              <input type="number" min={2} max={48} step={1} value={sketch.patternCount} onChange={(event) => sketch.setOption('patternCount', Math.max(2, Math.min(48, Math.round(Number(event.currentTarget.value) || 2))))} />
            </label>
            <label className="sketch-inline-field">{t('ui.sk_pattern_spacing')}
              <input type="number" min={0.1} step={1} value={sketch.patternSpacing} onChange={(event) => sketch.setOption('patternSpacing', Math.max(0.1, Number(event.currentTarget.value) || 10))} />
              <small>{unit}</small>
            </label>
            <span className="sketch-foot-item sketch-foot-hint">{t('ui.sk_linear_pattern_hint')}</span>
          </>
        )}
        {(sketch.tool === 'dimPath' || sketch.tool === 'dimAngleAxis' || sketch.tool === 'sharpPoint') && (
          <span className="sketch-foot-item sketch-foot-hint">{t(`ui.sk_${sketch.tool}_hint`)}</span>
        )}
        {sketch.tool === 'trim' && <span className="sketch-foot-item sketch-foot-hint">{t('ui.sk_trim_undo_hint')}</span>}
        <span className="sketch-foot-spacer" />
        {sketch.selection.length > 0 && (
          <>
            <button type="button" onClick={() => sketch.removeEntities(sketch.selection)}><Trash2 size={13} />{t('ui.sk_delete')}</button>
            <button type="button" onClick={() => sketch.select([])}>{t('ui.sk_deselect')}</button>
          </>
        )}
        <button type="button" className="danger" onClick={() => { if (window.confirm(t('ui.sk_clear_confirm'))) sketch.clearSketch() }}><Trash2 size={13} />{t('ui.sk_clear')}</button>
      </footer>
    </section>
  )
}
