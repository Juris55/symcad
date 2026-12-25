import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, X } from 'lucide-react'
import type { BufferGeometry } from 'three'
import { HOLE_SHAPES, type HoleSide, type HoleSpec, type SolidFeatureKind, type SolidFeatureOptions } from '../../features/solid/features'
import { holeCentersFromSketch } from '../../features/solid/holeCenters'
import { evaluateExpression } from '../../features/sketch/expression'
import { useMeshStore } from '../../store/useToolStore'
import { useSketchStore } from '../../store/useSketchStore'
import { useSolidFeatureStore, rimOffFor } from '../../store/useSolidFeatureStore'
import { cancelEdgePreview } from '../../features/solid/edgePreviewClient'

interface SolidFeatureDialogProps {
  kind: SolidFeatureKind
  hasGenerator: boolean
  /** Generated part kind, so edge options only appear where they rebuild geometry. */
  partKind?: string
  /** Live result the viewport shows while the dialog is open. */
  previewFor: (options: SolidFeatureOptions) => BufferGeometry | null | Promise<BufferGeometry | null>
  /** Changes whenever the target solid is rebuilt, so the preview follows it. */
  refreshKey?: string
  /** Values of an already applied feature, so it can be edited. */
  initial?: Partial<SolidFeatureOptions>
  /** Part bounds in mm, so hole offsets can also be typed from the edges. */
  holeBounds?: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }
  /** Geometry units per millimetre (1/25 for a sketch solid). */
  unit?: number
  /** Turn the camera to one face while picking its edges. */
  onViewSide?: (side: 'top' | 'bottom') => void
  /** The solid already carries this edge feature, so it can be removed. */
  canRemove?: boolean
  onRemove?: () => void
  onClose: () => void
  onApply: (options: SolidFeatureOptions) => void
}

/** Generated kinds whose rim can be rebuilt with a top/bottom or inner treatment. */
const EDGE_SCOPED_KINDS = new Set(['box', 'cylinder', 'prism'])

/** Defaults chosen so the first apply always produces a visible change. */
const DEFAULTS: Record<SolidFeatureKind, SolidFeatureOptions> = {
  fillet: { size: 3, angle: 5, through: true, openTop: false, offsetX: 0, offsetZ: 0, scope: 'all', side: 'outer', face: 'all', holeType: 'simple', headDiameter: 12, headDepth: 3, holeRim: false, holeRimRadius: 6, holeRimType: 'countersink', holeRimSide: 'top', holeRimDepth: 3, filletType: 'constant', radius2: 3, symmetric: true, filletProfile: 'circular', conicRho: 0.414, conicRadius: 2, reduce: 0, keepElements: false, throughEdges: false },
  chamfer: { size: 2, angle: 45, through: true, openTop: false, offsetX: 0, offsetZ: 0, scope: 'all', side: 'outer', face: 'all', holeType: 'simple', headDiameter: 12, headDepth: 3, holeRim: false, holeRimRadius: 6, holeRimType: 'countersink', holeRimSide: 'top', holeRimDepth: 3, chamferType: 'angleDistance', chamferDistance2: 2, keepElements: false, throughEdges: false, symmetric: true },
  shell: { size: 3, angle: 5, through: true, openTop: true, offsetX: 0, offsetZ: 0, scope: 'all', side: 'outer', face: 'all', holeType: 'simple', headDiameter: 12, headDepth: 3, holeRim: false },
  hole: { size: 8, angle: 5, through: true, depth: 10, from: 'top', holeSide: 'top', holeShape: 'round', holeWidth: 12, holeHeight: 12, holeRotation: 0, holeTilt: 0, holeTiltDir: 0, offsetY: 0, openTop: false, offsetX: 0, offsetZ: 0, scope: 'all', side: 'outer', face: 'all', holeType: 'simple', headDiameter: 14, headDepth: 3, holeRim: false, centers: [], threaded: false, pitch: 1.25 },
  draft: { size: 0, angle: 5, through: true, openTop: false, offsetX: 0, offsetZ: 0, scope: 'all', side: 'outer', face: 'all', holeType: 'simple', headDiameter: 14, headDepth: 3, holeRim: false },
  thicken: { size: 1, angle: 5, through: true, openTop: false, offsetX: 0, offsetZ: 0, scope: 'all', side: 'outer', face: 'all', holeType: 'simple', headDiameter: 14, headDepth: 3, holeRim: false },
}

/** Fields the dialog shows for each feature. */
const FIELDS: Record<SolidFeatureKind, Array<{ key: 'size' | 'angle' | 'offsetX' | 'offsetY' | 'offsetZ' | 'headDiameter' | 'headDepth' | 'pitch' | 'depth'; label: string; unit: string }>> = {
  // Only the radius belongs to an edge command. Hole offsets and head sizes
  // have no effect on a fillet/chamfer, so showing them made the panel look
  // broken when those fields were edited instead of the size.
  fillet: [{ key: 'size', label: 'solid_radius', unit: 'mm' }],
  chamfer: [
    { key: 'size', label: 'solid_chamfer_size', unit: 'mm' },
    { key: 'angle', label: 'solid_chamfer_direction', unit: '°' },
  ],
  shell: [{ key: 'size', label: 'solid_thickness', unit: 'mm' }],
  hole: [
    { key: 'size', label: 'solid_diameter', unit: 'mm' },
    { key: 'offsetX', label: 'solid_offset_x', unit: 'mm' },
    { key: 'offsetY', label: 'solid_offset_y', unit: 'mm' },
    { key: 'offsetZ', label: 'solid_offset_z', unit: 'mm' },
    { key: 'depth', label: 'solid_depth', unit: 'mm' },
    { key: 'pitch', label: 'p_pitch', unit: 'mm' },
    { key: 'headDiameter', label: 'solid_head_diameter', unit: 'mm' },
    { key: 'headDepth', label: 'solid_head_depth', unit: 'mm' },
  ],
  draft: [{ key: 'angle', label: 'solid_angle', unit: '°' }],
  thicken: [{ key: 'size', label: 'solid_thickness', unit: 'mm' }],
}

// Coarse metric thread series: choosing one fills both the hole diameter and
// the pitch, so a tapped hole takes one click instead of two typed numbers.
const METRIC_THREADS: Array<[number, number]> = [
  [3, 0.5], [4, 0.7], [5, 0.8], [6, 1], [8, 1.25], [10, 1.5], [12, 1.75], [14, 2], [16, 2],
]

function EdgeSizeField({ label, value, unit = 'mm', scale = 1, onCommit }: { label: string; value: number; unit?: string; scale?: number; onCommit: (value: number) => void }) {
  const display = (input: number) => String(Math.round((input / scale) * 100) / 100)
  const [text, setText] = useState(() => display(value))
  const [editing, setEditing] = useState(false)
  useEffect(() => { if (!editing) setText(display(value)) }, [value, editing, scale])
  const commit = () => {
    const parsed = evaluateExpression(text)
    setEditing(false)
    if (parsed !== null) onCommit(parsed * scale)
  }
  return (
    <label className="solid-feature-field solid-feature-edge-size">
      <span>{label}</span>
      <input
        type="text"
        inputMode="decimal"
        value={text}
        onChange={(event) => {
          const next = event.currentTarget.value
          setEditing(true)
          setText(next)
          // Commit while typing, so clicking Apply straight after never loses
          // the value that is already on screen.
          const parsed = evaluateExpression(next)
          if (parsed !== null) onCommit(parsed * scale)
        }}
        onFocus={() => setEditing(true)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') { event.preventDefault(); commit(); event.currentTarget.blur() }
          if (event.key === 'Escape') { setEditing(false); event.currentTarget.blur() }
        }}
      />
      <small>{unit}</small>
    </label>
  )
}

export default function SolidFeatureDialog({ kind, hasGenerator, partKind, previewFor, refreshKey, initial, holeBounds, unit = 1, onViewSide, canRemove = false, onRemove, onClose, onApply }: SolidFeatureDialogProps) {
  const { t } = useTranslation()
  // A sketch solid stores its geometry in 1/25 scene units while every label
  // says millimetres. The hole dialog converts at its boundary, so a Ø80
  // cylinder takes an 8 mm hole the user types instead of a 200 mm one, and
  // the sketch positions read as the millimetres they were drawn in.
  const mmDialog = kind === 'hole' && unit !== 1
  const toMm = (value: number) => (mmDialog ? value / unit : value)
  const toUnits = (value: number) => (mmDialog ? value * unit : value)
  const lengthText = (value: number) => String(Math.round(toMm(value) * 100) / 100)
  const [options, setOptions] = useState<SolidFeatureOptions>({ ...DEFAULTS[kind], ...initial })
  const [fields, setFields] = useState<Record<string, string>>(() => {
    const values: Record<string, string> = {}
    for (const field of FIELDS[kind]) {
      const raw = initial?.[field.key] ?? DEFAULTS[kind][field.key]
      values[field.key] = String(initial && field.key !== 'angle' ? Math.round(toMm(Number(raw)) * 100) / 100 : raw)
    }
    return values
  })
  const [invalid, setInvalid] = useState(false)
  // Geometry builds are synchronous and can take a second on a seated disc. A
  // busy flag painted one tick before the build keeps the window from looking
  // hung while the preview/apply runs.
  const [busy, setBusy] = useState(false)
  // Preview for a large edge selection runs only when asked, with its own
  // busy flag so the button shows progress while the boolean works.
  const [previewing, setPreviewing] = useState(false)
  const edges = useSolidFeatureStore((state) => state.edges)
  const selected = useSolidFeatureStore((state) => state.selected)
  const toggleSelected = useSolidFeatureStore((state) => state.toggleSelected)
  const setSelected = useSolidFeatureStore((state) => state.setSelected)
  const setPreview = useSolidFeatureStore((state) => state.setPreview)
  const requestPreview = useSolidFeatureStore((state) => state.requestPreview)
  const setThrough = useSolidFeatureStore((state) => state.setThrough)
  const edgeSizes = useSolidFeatureStore((state) => state.sizes)
  const edgeSides = useSolidFeatureStore((state) => state.sides)
  const setEdgeSide = useSolidFeatureStore((state) => state.setSide)
  const setEdgeSize = useSolidFeatureStore((state) => state.setSize)
  const setEdgeSizes = useSolidFeatureStore((state) => state.setSizes)
  const setEdgeSides = useSolidFeatureStore((state) => state.setSides)
  const setSideOverride = useSolidFeatureStore((state) => state.setSideOverride)
  const sideOverride = useSolidFeatureStore((state) => state.sideOverride)
  const shellPart = useSolidFeatureStore((state) => state.shellPart)
  // One row per hole for the rim relief, so each hole can keep its own
  // countersink radius (the eight small ones 3 mm, the big circle 2 mm).
  const mouthRows = useSolidFeatureStore((state) => state.mouths)
  const rimSizes = useSolidFeatureStore((state) => state.rims)
  const setHoveredMouth = useSolidFeatureStore((state) => state.setHoveredMouth)
  const rimSide = options.holeRimSide ?? 'top'
  const visibleMouths = rimSide === 'both'
    ? mouthRows
    : mouthRows.filter((mouth) => !mouth.side || mouth.side === rimSide)
  const rimGroups = rimSide === 'both' && mouthRows.some((mouth) => mouth.side)
    ? (['top', 'bottom'] as const).map((side) => ({
      side,
      mouths: mouthRows.filter((mouth) => mouth.side === side),
    }))
    : [{ side: rimSide, mouths: visibleMouths }]
  // The edge list is the reliable way to reach the bottom hole rims when the
  // camera is above the part: label each rim with its face and diameter, and
  // offer one-click "all hole rims on this face".
  const midY = holeBounds ? (holeBounds.minY + holeBounds.maxY) / 2 : 0
  const centreX = holeBounds ? (holeBounds.minX + holeBounds.maxX) / 2 : 0
  const centreZ = holeBounds ? (holeBounds.minZ + holeBounds.maxZ) / 2 : 0
  const edgeSideOf = (edge: (typeof edges)[number]): 'top' | 'bottom' =>
    edge.points.reduce((sum, point) => sum + point.y, 0) / edge.points.length >= midY ? 'top' : 'bottom'
  // Cavity edges of a hollow part are "inner" even when the edge itself is
  // convex (the mouth of an open tray). `inset` comes from the detector.
  const isInnerEdge = (edge: (typeof edges)[number]) => edge.inset === true || !edge.convex
  /** True when the current selection is exactly this group. */
  const sameSelection = (ids: string[]) => ids.length === selected.length && ids.every((id) => selected.includes(id))
  const edgeHole = (edge: (typeof edges)[number]) => {
    if (edge.points.length < 6) return null
    const cx = edge.points.reduce((sum, point) => sum + point.x, 0) / edge.points.length
    const cz = edge.points.reduce((sum, point) => sum + point.z, 0) / edge.points.length
    const radius = edge.points.reduce((sum, point) => sum + Math.hypot(point.x - cx, point.z - cz), 0) / edge.points.length
    const millimetres = radius / unit
    if (!(millimetres > 0.5) || millimetres > 20) return null
    return {
      side: edgeSideOf(edge),
      label: `Ø${(millimetres * 2).toFixed(1)} @ (${((cx - centreX) / unit).toFixed(1)}, ${((cz - centreZ) / unit).toFixed(1)})`,
    }
  }
  /** Rim edges of one mouth row, so switching its seat on can drop the mark. */
  const mouthEdgeIds = (mouth: { x?: number; z?: number; side?: 'top' | 'bottom' }): string[] => {
    if (mouth.x === undefined || mouth.z === undefined) return []
    const side = mouth.side ?? 'top'
    return edges.filter((edge) => {
      if (edgeSideOf(edge) !== side) return false
      let sx = 0
      let sz = 0
      for (const point of edge.points) { sx += point.x; sz += point.z }
      sx /= edge.points.length
      sz /= edge.points.length
      return Math.hypot((sx - centreX) / unit - mouth.x!, (sz - centreZ) / unit - mouth.z!) < 0.5
    }).map((edge) => edge.id)
  }
  const sideLabel = (side: 'top' | 'bottom') =>
    t(side === 'bottom' ? 'ui.solid_hole_rim_bottom' : 'ui.solid_hole_rim_top')
  /** Translated edge name; the detector stores a plain "Edge N" label. */
  const edgeName = (edge: (typeof edges)[number]) => {
    const id = /(\d+)$/.exec(edge.id)?.[1] ?? /(\d+)$/.exec(edge.label)?.[1]
    return id ? t('ui.solid_edge_number', { number: id, defaultValue: edge.label }) : edge.label
  }
  // The edge list stays visible with a seat on: the part outline is still an
  // edge the user rounds, and hiding the list made a disc impossible to round.
  const rimPanelRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!options.holeRim) return
    const timer = window.setTimeout(() => rimPanelRef.current?.scrollIntoView({ block: 'nearest' }), 80)
    return () => window.clearTimeout(timer)
  }, [options.holeRim, rimSide])
  const setRimSize = useSolidFeatureStore((state) => state.setRim)
  const rimOff = useSolidFeatureStore((state) => state.rimOff)
  const toggleRimOff = useSolidFeatureStore((state) => state.toggleRimOff)
  const draftFaces = useSolidFeatureStore((state) => state.faces)
  const draftAngles = useSolidFeatureStore((state) => state.faceAngles)
  const toggleFace = useSolidFeatureStore((state) => state.toggleFace)
  const setFaceAngle = useSolidFeatureStore((state) => state.setFaceAngle)
  const setFaceAngles = useSolidFeatureStore((state) => state.setFaceAngles)
  const needsGenerator = kind === 'fillet' || kind === 'chamfer'
  const isEdge = needsGenerator

  // Hole positions come from the sketch that is on screen, so a circle drawn in
  // a sketch is exactly one drilled hole (see features/solid/holeCenters).
  // Each selector returns a reference that already lives in the store: building
  // the fallback array inside the selector made every render a new snapshot and
  // React re-rendered forever ("Maximum update depth exceeded").
  const sketchActive = useSketchStore((state) => state.active)
  const liveEntities = useSketchStore((state) => state.entities)
  const livePlane = useSketchStore((state) => state.plane)
  const savedSketches = useSketchStore((state) => state.saved)
  const meshes = useMeshStore((state) => state.meshes)
  // The sketch that built this part is its profile: its circles are the
  // outline, not hole positions. Drilling them again turned a Ø80 cylinder
  // into a thin ring (the profile circle was seeded as an Ø80 "hole"), so the
  // profile sketch never places holes. Positions come from a sketch drawn
  // separately for them — one no part claims as its profile — or from the
  // sketch being edited.
  const ownSketch = useMemo(() => {
    const claimed = new Set(meshes.map((mesh) => mesh.sketchSource?.id))
    return [...savedSketches].reverse().find((entry) => !claimed.has(entry.id))
  }, [meshes, savedSketches])
  const sketchEntities = sketchActive ? liveEntities : (ownSketch?.entities ?? [])
  const sketchPlane = sketchActive ? livePlane : (ownSketch?.plane ?? livePlane)
  // Sketch geometry is drawn in millimetres while a sketch solid lives in
  // 1/25 scene units, so the positions and diameters are converted with the
  // part's own unit before they become holes.
  const sketchHoles = useMemo(() => holeCentersFromSketch(sketchEntities, sketchPlane).map((hole) => ({
    ...hole,
    x: hole.x * unit,
    z: hole.z * unit,
    diameter: hole.diameter === undefined ? undefined : hole.diameter * unit,
  })), [sketchEntities, sketchPlane, unit])
  const centers = options.centers ?? []
  // Sketch circles already added are no longer "new": the button hides once
  // everything is placed, so it never looks like a click that does nothing.
  const pendingSketchHoles = sketchHoles.filter((hole) => !centers.some((entry) => (
    Math.abs(entry.x - hole.x) < 0.05 && Math.abs(entry.z - hole.z) < 0.05
    && (entry.diameter ?? 0) === (hole.diameter ?? 0)
  )))
  const removeCenter = (index: number) => setOptions((current) => ({
    ...current,
    centers: (current.centers ?? []).filter((_, position) => position !== index),
  }))
  const toggleCenterThread = (index: number) => setOptions((current) => ({
    ...current,
    centers: (current.centers ?? []).map((entry, position) => (
      position === index ? { ...entry, threaded: !(entry.threaded ?? current.threaded) } : entry
    )),
  }))
  const addSketchCenters = () => setOptions((current) => {
    const merged = [...(current.centers ?? [])]
    for (const hole of sketchHoles) {
      const duplicate = merged.some((entry) => (
        Math.abs(entry.x - hole.x) < 0.05 && Math.abs(entry.z - hole.z) < 0.05
        && (entry.diameter ?? 0) === (hole.diameter ?? 0)
      ))
      if (!duplicate) merged.push(hole)
    }
    return { ...current, centers: merged }
  })

  // Circles drawn in a sketch are holes the moment the Hole command opens: the
  // positions used to stay "preview only" until a small button was pressed, so
  // a sketch full of circles cut nothing and the workflow looked broken. The
  // seed runs once per opening, so "Clear positions" stays honored.
  const seededSketchHoles = useRef(false)
  useEffect(() => {
    if (kind !== 'hole' || seededSketchHoles.current) return
    if ((options.centers?.length ?? 0) > 0) { seededSketchHoles.current = true; return }
    if (!sketchHoles.length) return
    seededSketchHoles.current = true
    setOptions((current) => ({
      ...current,
      centers: sketchHoles.map((hole) => ({ ...hole })),
    }))
  }, [kind, options.centers, sketchHoles, setOptions])

  const [holes, setHoles] = useState<HoleSpec[]>(() => (initial?.holes ?? []).map((hole) => ({ ...hole })))
  // Nothing is selected on open: the shape, angle and size then describe the
  // outline of the NEXT hole. Auto-selecting the first row made every later
  // shape or angle silently rewrite that row instead of adding a new bore.
  const [activeHole, setActiveHole] = useState<number | null>(null)
  const [pendingHole, setPendingHole] = useState(false)
  const [holeTab, setHoleTab] = useState<'position' | 'shape' | 'thread'>('position')
  /** True after a delete, so Apply commits the empty list instead of re-adding the pending hole. */
  const deletedHole = useRef(false)
  const [ringCount, setRingCount] = useState(8)
  const [ringRadius, setRingRadius] = useState(30)
  const holePoint = useSolidFeatureStore((state) => state.holePoint)
  const lastPicked = useRef('')

  /** The hole described by the current fields. */
  const currentHole = (overrides: Partial<HoleSpec> = {}): HoleSpec => ({
    id: `hole-${Date.now().toString(36)}-${Math.round(Math.random() * 1e6)}`,
    x: options.offsetX,
    z: options.offsetZ,
    diameter: options.size,
    through: options.through,
    depth: options.depth ?? 10,
    from: options.from ?? 'top',
    side: options.holeSide ?? (options.from === 'bottom' ? 'bottom' : 'top'),
    offsetY: options.offsetY ?? 0,
    threaded: Boolean(options.threaded),
    pitch: options.pitch,
    holeType: options.holeType ?? 'simple',
    headDiameter: options.headDiameter,
    headDepth: options.headDepth,
    holeShape: options.holeShape ?? 'round',
    holeWidth: options.holeWidth ?? options.size,
    holeHeight: options.holeHeight ?? options.size,
    holeRotation: options.holeRotation ?? 0,
    tilt: options.holeTilt ?? 0,
    tiltDir: options.holeTiltDir ?? 0,
    ...overrides,
  })

  /** Sketch-circle positions as editable holes, so a bolt circle drawn in the
   *  sketch really cuts (and threads) every position — the positions used to
   *  be preview-only and applying cut nothing at all. */
  const centersToHoles = (): HoleSpec[] => centers.map((entry, index) => ({
    id: `sketch-hole-${index}`, // Stable per apply, so undo/delete keeps rows apart.
    x: entry.x,
    z: entry.z,
    diameter: entry.diameter ?? options.size,
    through: options.through,
    depth: options.depth ?? 10,
    from: options.from ?? 'top',
    side: entry.side ?? options.holeSide ?? (options.from === 'bottom' ? 'bottom' : 'top'),
    offsetY: entry.offsetY ?? 0,
    threaded: entry.threaded ?? Boolean(options.threaded),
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
  }))
  /** Holes the build uses: the explicit list, or the sketch-circle positions. */
  const effectiveHoles = holes.length ? holes : centers.length ? centersToHoles() : holes

  // The selected hole follows the fields live, so a size or position change is
  // reflected in the preview and in the list before Apply.
  useEffect(() => {
    if (kind !== 'hole' || activeHole === null) return
    setHoles((current) => current.map((hole, index) => (index === activeHole
      ? {
        ...hole,
        x: options.offsetX,
        z: options.offsetZ,
        diameter: options.size,
        through: options.through,
        depth: options.depth ?? 10,
        from: options.from ?? 'top',
        side: options.holeSide ?? (options.from === 'bottom' ? 'bottom' : 'top'),
        offsetY: options.offsetY ?? 0,
        threaded: Boolean(options.threaded),
        pitch: options.pitch,
        holeType: options.holeType ?? 'simple',
        headDiameter: options.headDiameter,
        headDepth: options.headDepth,
        holeShape: options.holeShape ?? 'round',
        holeWidth: options.holeWidth ?? options.size,
        holeHeight: options.holeHeight ?? options.size,
        holeRotation: options.holeRotation ?? 0,
        tilt: options.holeTilt ?? 0,
        tiltDir: options.holeTiltDir ?? 0,
      }
      : hole)))
  }, [kind, activeHole, options.offsetX, options.offsetZ, options.offsetY, options.size, options.through, options.depth, options.from, options.holeSide, options.threaded, options.pitch, options.holeType, options.headDiameter, options.headDepth, options.holeShape, options.holeWidth, options.holeHeight, options.holeRotation, options.holeTilt, options.holeTiltDir])

  // A field edit without a selected hole means "this is a new hole".
  // (Kept out of an effect: an automatic pending hole at the centre would cover
  // the middle of the model and block the very click used to place the hole.)

  // A click on the 3D part either moves the selected hole or adds a new one.
  useEffect(() => {
    if (kind !== 'hole' || !holePoint) return
    const side = holePoint.side ?? (holePoint.from === 'bottom' ? 'bottom' : 'top')
    const height = Math.round((holePoint.y ?? 0) * 100) / 100
    const key = `${holePoint.x.toFixed(2)}:${holePoint.z.toFixed(2)}:${height.toFixed(2)}:${side}`
    if (lastPicked.current === key) return
    lastPicked.current = key
    const x = Math.round(holePoint.x * 100) / 100
    const z = Math.round(holePoint.z * 100) / 100
    deletedHole.current = false
    setOptions((current) => ({
      ...current,
      offsetX: x,
      offsetZ: z,
      offsetY: height,
      holeSide: side,
      from: side === 'bottom' ? 'bottom' : side === 'top' ? 'top' : current.from ?? 'top',
    }))
    setFields((current) => ({ ...current, offsetX: lengthText(x), offsetZ: lengthText(z), offsetY: lengthText(height) }))
    if (activeHole === null) {
      const hole = currentHole({ x, z, side, offsetY: height })
      setHoles((current) => {
        const next = [...current, hole]
        setActiveHole(next.length - 1)
        return next
      })
      setPendingHole(false)
    }
  }, [holePoint, kind, activeHole])

  const selectHole = (index: number) => {
    const hole = holes[index]
    if (!hole) return
    setActiveHole(index)
    setPendingHole(false)
    setOptions((current) => ({
      ...current,
      offsetX: hole.x,
      offsetZ: hole.z,
      offsetY: hole.offsetY ?? 0,
      holeSide: hole.side ?? (hole.from === 'bottom' ? 'bottom' : 'top'),
      size: hole.diameter,
      through: hole.through,
      depth: hole.depth ?? current.depth,
      from: hole.from ?? current.from ?? 'top',
      threaded: Boolean(hole.threaded),
      pitch: hole.pitch,
      holeType: hole.holeType ?? 'simple',
      headDiameter: hole.headDiameter ?? current.headDiameter,
      headDepth: hole.headDepth ?? current.headDepth,
      holeShape: hole.holeShape ?? current.holeShape ?? 'round',
      holeWidth: hole.holeWidth ?? current.holeWidth,
      holeHeight: hole.holeHeight ?? current.holeHeight,
      holeRotation: hole.holeRotation ?? current.holeRotation ?? 0,
      holeTilt: hole.tilt ?? 0,
      holeTiltDir: hole.tiltDir ?? 0,
    }))
    setFields((current) => ({
      ...current,
      offsetX: lengthText(hole.x),
      offsetZ: lengthText(hole.z),
      offsetY: lengthText(hole.offsetY ?? 0),
      size: lengthText(hole.diameter),
      ...(hole.depth !== undefined ? { depth: lengthText(hole.depth) } : {}),
      ...(hole.pitch !== undefined ? { pitch: lengthText(hole.pitch) } : {}),
      ...(hole.headDiameter !== undefined ? { headDiameter: lengthText(hole.headDiameter) } : {}),
      ...(hole.headDepth !== undefined ? { headDepth: lengthText(hole.headDepth) } : {}),
    }))
  }

  /** A screw-head style applies to every hole in the list, including a bolt circle. */
  const styleAllHoles = (patch: Partial<HoleSpec>) => {
    setHoles((current) => current.map((hole) => ({ ...hole, ...patch })))
  }

  const removeHole = (id: string) => {
    const index = holes.findIndex((hole) => hole.id === id)
    // Filter by id, not by the index captured in the row's closure: several
    // quick clicks used to leave half the rows behind because every handler
    // still pointed at the original positions.
    setHoles((current) => current.filter((hole) => hole.id !== id))
    deletedHole.current = true
    setPendingHole(false)
    setActiveHole((current) => (current === null ? null : current === index ? null : current > index ? current - 1 : current))
  }

  const newHole = () => {
    deletedHole.current = false
    setPendingHole(false)
    setOptions((current) => ({ ...current, offsetX: 0, offsetZ: 0 }))
    setFields((current) => ({ ...current, offsetX: '0', offsetZ: '0' }))
    // Add the row straight away and select it: the next outline, head or size
    // then belongs to this hole, which is how a part ends up with three
    // different bores instead of one shared style.
    setHoles((current) => {
      const next = [...current, currentHole({ x: 0, z: 0 })]
      setActiveHole(next.length - 1)
      return next
    })
  }

  /** Add a full bolt circle of holes with the current size, thread and depth. */
  const addRing = () => {
    const count = Math.max(2, Math.min(48, Math.round(ringCount)))
    const side: HoleSide = options.holeSide ?? (options.from === 'bottom' ? 'bottom' : 'top')
    const vertical = side === 'top' || side === 'bottom'
    const axis = vertical ? 'y' : side === 'left' || side === 'right' ? 'x' : 'z'
    // Keep the whole bolt circle on the part: a radius outside the outline used
    // to leave a floating ring of thread ridges because nothing was cut.
    const halfX = holeBounds ? (holeBounds.maxX - holeBounds.minX) / 2 : 0
    const halfZ = holeBounds ? (holeBounds.maxZ - holeBounds.minZ) / 2 : 0
    const limit = holeBounds
      ? Math.max(0.5, Math.min(halfX, halfZ) - options.size / 2 - 0.5)
      : Number.POSITIVE_INFINITY
    const radius = Math.min(Math.max(0.5, ringRadius), limit)
    if (radius !== ringRadius) setRingRadius(radius)
    const ring: HoleSpec[] = Array.from({ length: count }, (_, index) => {
      const angle = (Math.PI * 2 * index) / count
      const a = Math.round(Math.cos(angle) * radius * 100) / 100
      const b = Math.round(Math.sin(angle) * radius * 100) / 100
      // The two offsets live in the plane of the chosen face: X/Z for a top or
      // bottom hole, X/height for front/back, Z/height for left/right. Earlier
      // the top ring stored 0/0 for every hole, so all eight stacked in the
      // centre and applied as one hole.
      if (vertical) return currentHole({ side, x: a, z: b, offsetY: 0 })
      if (axis === 'z') return currentHole({ side, x: a, z: 0, offsetY: b })
      return currentHole({ side, x: 0, z: a, offsetY: b })
    })
    // A bolt circle is a complete layout: replace any single pending hole so
    // the ring is exactly the requested 6/8/… holes, not one extra. Select the
    // first hole and load its values, so a head-radius edit changes only that
    // hole; the explicit "apply to all holes" button changes the whole ring.
    const first = ring[0]
    setHoles(ring)
    setOptions((current) => ({
      ...current,
      offsetX: first.x,
      offsetZ: first.z,
      offsetY: first.offsetY ?? 0,
      size: first.diameter,
      through: first.through,
      depth: first.depth ?? current.depth,
      from: first.from ?? current.from ?? 'top',
      holeSide: first.side ?? current.holeSide,
      threaded: Boolean(first.threaded),
      pitch: first.pitch,
      holeType: first.holeType ?? 'simple',
      headDiameter: first.headDiameter ?? current.headDiameter,
      headDepth: first.headDepth ?? current.headDepth,
    }))
    setFields((current) => ({
      ...current,
      offsetX: lengthText(first.x),
      offsetZ: lengthText(first.z),
      offsetY: lengthText(first.offsetY ?? 0),
      size: lengthText(first.diameter),
      ...(first.depth !== undefined ? { depth: lengthText(first.depth) } : {}),
      ...(first.pitch !== undefined ? { pitch: lengthText(first.pitch) } : {}),
      ...(first.headDiameter !== undefined ? { headDiameter: lengthText(first.headDiameter) } : {}),
      ...(first.headDepth !== undefined ? { headDepth: lengthText(first.headDepth) } : {}),
    }))
    setActiveHole(0)
    setPendingHole(false)
    deletedHole.current = false
  }

  const halfWidth = holeBounds ? (holeBounds.maxX - holeBounds.minX) / 2 : 0
  const halfDepth = holeBounds ? (holeBounds.maxZ - holeBounds.minZ) / 2 : 0
  const halfHeight = holeBounds ? (holeBounds.maxY - holeBounds.minY) / 2 : 0
  const holeSide: HoleSide = options.holeSide ?? (options.from === 'bottom' ? 'bottom' : 'top')
  const holeAxis = holeSide === 'left' || holeSide === 'right' ? 'x' : holeSide === 'front' || holeSide === 'back' ? 'z' : 'y'
  const holePositionText = (hole: HoleSpec) => {
    const side = hole.side ?? (hole.from === 'bottom' ? 'bottom' : 'top')
    const axis = side === 'left' || side === 'right' ? 'x' : side === 'front' || side === 'back' ? 'z' : 'y'
    const horizontal = Math.round(toMm(axis === 'x' ? hole.z : hole.x) * 10) / 10
    const height = Math.round(toMm(hole.offsetY ?? 0) * 10) / 10
    const face = side === 'top' || side === 'bottom'
      ? t(`ui.solid_from_${side}`, { defaultValue: side })
      : t(`ui.solid_face_${side}`, { defaultValue: side })
    return axis === 'y' ? `${horizontal}, ${Math.round(toMm(hole.z) * 10) / 10} mm` : `${face} · ${horizontal}, ${height} mm`
  }
  const setEdge = (edge: 'left' | 'right' | 'front' | 'back' | 'top' | 'bottom', value: number) => {
    const offsetX = edge === 'left' ? value - halfWidth : edge === 'right' ? halfWidth - value : options.offsetX
    const offsetZ = edge === 'front' ? value - halfDepth : edge === 'back' ? halfDepth - value : options.offsetZ
    const offsetY = edge === 'top' ? halfHeight - value : edge === 'bottom' ? value - halfHeight : options.offsetY ?? 0
    setOptions((current) => ({ ...current, offsetX, offsetZ, offsetY }))
    setFields((current) => ({ ...current, offsetX: lengthText(offsetX), offsetZ: lengthText(offsetZ), offsetY: lengthText(offsetY) }))
    if (kind === 'hole' && activeHole === null) { deletedHole.current = false; setPendingHole(true) }
  }
  // A side hole is measured in the plane of its wall: height plus one
  // horizontal direction. Show exactly those four distances from the edges.
  const edgeFields: Array<['left' | 'right' | 'front' | 'back' | 'top' | 'bottom', number, string]> = holeAxis === 'y'
    ? [
      ['left', options.offsetX + halfWidth, t('ui.solid_edge_left')],
      ['right', halfWidth - options.offsetX, t('ui.solid_edge_right')],
      ['front', options.offsetZ + halfDepth, t('ui.solid_edge_front')],
      ['back', halfDepth - options.offsetZ, t('ui.solid_edge_back')],
    ]
    : holeAxis === 'z'
      ? [
        ['left', options.offsetX + halfWidth, t('ui.solid_edge_left')],
        ['right', halfWidth - options.offsetX, t('ui.solid_edge_right')],
        ['top', halfHeight - (options.offsetY ?? 0), t('ui.solid_edge_top', { defaultValue: 'From top' })],
        ['bottom', (options.offsetY ?? 0) + halfHeight, t('ui.solid_edge_bottom', { defaultValue: 'From bottom' })],
      ]
      : [
        ['front', options.offsetZ + halfDepth, t('ui.solid_edge_front')],
        ['back', halfDepth - options.offsetZ, t('ui.solid_edge_back')],
        ['top', halfHeight - (options.offsetY ?? 0), t('ui.solid_edge_top', { defaultValue: 'From top' })],
        ['bottom', (options.offsetY ?? 0) + halfHeight, t('ui.solid_edge_bottom', { defaultValue: 'From bottom' })],
      ]

  // Live preview: rebuild the solid whenever a value or edge changes, so the
  // rounding, chamfer or draft is visible before it is applied.
  const previewTimer = useRef<number | null>(null)
  const previewRun = useRef(0)
  const previewForRef = useRef(previewFor)
  previewForRef.current = previewFor
  useEffect(() => () => {
    previewRun.current += 1
    if (previewTimer.current) window.clearTimeout(previewTimer.current)
    cancelEdgePreview()
  }, [])
  // Reopening an applied feature already shows its result in the viewport. A
  // fresh preview used to re-cut every restored edge synchronously and could
  // freeze the window for half a minute on a dense saved part; wait for the
  // first real edit instead.
  const skipFirstPreview = useRef(Boolean(initial))
  // Marking one hole after another used to rebuild the whole part after every
  // click: with the screw-head seats on, each rebuild re-cuts all 16 mouths
  // (~1 s on this disc), so marking eight holes froze the window eight times.
  // A pure selection change is only a yellow mark now; a seat on/off click asks
  // for one preview explicitly (forcePreview), so the counterbore visibly
  // appears/disappears in the 3D view.
  const lastShape = useRef('')
  const lastRequest = useRef(0)
  const previewRequest = useSolidFeatureStore((state) => state.previewRequest)
  useEffect(() => {
    const shape = JSON.stringify({
      options, kind, holes, activeHole, pendingHole,
      draftFaces, draftAngles, edgeSides, edgeSizes, rimSizes, refreshKey,
    })
    // `selected` and `rimOff` are marking state only: a click that marks a hole
    // must not rebuild the 16 mouths. A seat switch asks for one preview
    // explicitly (previewRequest), so the counterbore visibly appears/disappears.
    const selectionOnly = shape === lastShape.current
    lastShape.current = shape
    const forced = previewRequest !== lastRequest.current
    lastRequest.current = previewRequest
    if (skipFirstPreview.current) { skipFirstPreview.current = false; return }
    if (selectionOnly && options.holeRim && !forced) return
    // Picking many edges at once must stay instant: automatic previews are
    // paused for a large selection and run only from the Preview button, so
    // each click cannot trigger a multi-second boolean.
    if (isEdge && selected.length > 6 && !forced) {
      previewRun.current += 1
      if (previewTimer.current) window.clearTimeout(previewTimer.current)
      cancelEdgePreview()
      setPreviewing(false)
      return
    }
    if (previewTimer.current) window.clearTimeout(previewTimer.current)
    const runId = previewRun.current + 1
    previewRun.current = runId
    cancelEdgePreview()
    previewTimer.current = window.setTimeout(() => {
      const withHoles = kind === 'hole'
        ? { ...options, holes: activeHole === null && pendingHole ? [...effectiveHoles, currentHole()] : effectiveHoles }
        : options
      // Paint the busy label before the build. Edge previews finish in a Web
      // Worker, so the window stays responsive while the geometry is made.
      setPreviewing(true)
      previewTimer.current = window.setTimeout(() => {
        if (runId !== previewRun.current) return
        void Promise.resolve()
          .then(() => previewForRef.current(withHoles))
          .then((geometry) => {
            if (runId !== previewRun.current) return
            setPreview(geometry ?? null)
            setPreviewing(false)
          })
          .catch(() => {
            if (runId !== previewRun.current) return
            setPreviewing(false)
          })
      }, 24)
    }, 220)
    return () => { if (previewTimer.current) window.clearTimeout(previewTimer.current) }
  }, [options, selected, setPreview, refreshKey, draftFaces, draftAngles, edgeSides, edgeSizes, rimSizes, rimOff, previewRequest, kind, holes, activeHole, pendingHole, isEdge])
  // Once specific edges are picked they carry their own outer/inner nature, so
  // the legacy whole-rim controls stay out of the way.
  const rimMode = edges.length === 0
  const canScope = isEdge && rimMode && !!partKind && EDGE_SCOPED_KINDS.has(partKind)
  const scope = options.scope
  const side = options.side

  /** Apply one text field. `broadcast` pushes the size to every picked edge. */
  const commit = (
    key: 'size' | 'angle' | 'offsetX' | 'offsetY' | 'offsetZ' | 'headDiameter' | 'headDepth' | 'pitch' | 'depth',
    text: string,
    broadcast = false,
  ) => {
    const parsed = evaluateExpression(text)
    if (parsed === null) { setInvalid(true); return false }
    setInvalid(false)
    // Angles pass through; every other field is a millimetre length. A chamfer
    // direction is limited to the 1…90° the bevel builder can produce.
    const value = key === 'angle'
      ? (kind === 'chamfer' ? Math.max(1, Math.min(90, parsed)) : parsed)
      : toUnits(parsed)
    setOptions((current) => ({ ...current, [key]: value }))
    if (kind === 'hole' && (key === 'headDiameter' || key === 'headDepth') && holes.length && activeHole === null) {
      styleAllHoles({ [key]: value })
    }
    if (kind === 'hole' && activeHole === null) { deletedHole.current = false; setPendingHole(true) }
    // Typing in the main size field re-values every picked edge that carries
    // no size of its own yet, or that still holds the previous command size.
    // An edge the user already typed a different radius for (for example the
    // big circle at 2 mm while the eight small holes sit at 3 mm) keeps its
    // own value; its row below is the place to change it again.
    if (broadcast && key === 'size' && isEdge && selected.length) {
      const previous = options.size
      const nextSizes = { ...edgeSizes }
      for (const id of selected) {
        const known = nextSizes[id]
        if (known === undefined || Math.abs(known - previous) < 1e-9) nextSizes[id] = value
      }
      setEdgeSizes(nextSizes)
    }
    // Same for a draft: the main angle applies to every picked face, then a
    // single face can be overridden in its own row.
    if (broadcast && key === 'angle' && kind === 'draft' && draftFaces.length) {
      setFaceAngles(Object.fromEntries(draftFaces.map((face) => [face, parsed])))
    }
    return true
  }

  const close = () => {
    setPreview(null)
    onClose()
  }

  const apply = () => {
    // Capture this before the field commits below: committing a value marks a
    // new pending hole, but a deliberate delete must still apply an empty list.
    const includePending = kind === 'hole' && activeHole === null && pendingHole && !deletedHole.current
    let ok = true
    for (const field of FIELDS[kind]) {
      if (!commit(field.key, fields[field.key] ?? '0')) ok = false
    }
    if (!ok) return
    const next: SolidFeatureOptions = { ...options }
    for (const field of FIELDS[kind]) {
      const parsed = evaluateExpression(fields[field.key] ?? '0')
      if (parsed !== null) next[field.key] = parsed
    }
    if (kind === 'hole') {
      next.holes = includePending ? [...effectiveHoles, currentHole()] : effectiveHoles
    }
    // Paint the busy state before the synchronous build, so a slow apply shows
    // "calculating" instead of a frozen window. The flag is always cleared: an
    // apply that returns a toast (e.g. "pick an edge") must not leave the button
    // disabled for good.
    setBusy(true)
    window.setTimeout(() => {
      try {
        onApply(next)
      } finally {
        window.setTimeout(() => setBusy(false), 0)
      }
    }, 24)
  }

  return (
    <div className="solid-feature-layer" data-hole-point={holePoint ? `${holePoint.x}:${holePoint.z}:${holePoint.from}` : ''} data-holes={holes.length} data-hole-relief={holes.filter((hole) => hole.holeType && hole.holeType !== 'simple').length} data-hole-heads={holes.map((hole) => hole.headDiameter ?? '').join(',')}>
      <section
        className="settings-modal solid-feature-modal solid-feature-dock"
        role="dialog"
        aria-modal="false"
        aria-label={t(`app.${kind}`)}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="settings-head">
          <div className="settings-title">
            <span className="settings-icon"><Check size={18} /></span>
            <div>
              <strong>{t(`app.${kind}`)}</strong>
              <small>{t(`ui.solid_${kind}_hint`)}</small>
            </div>
          </div>
          <button type="button" className="settings-close" onClick={close} aria-label={t('ui.pb_cancel')}><X size={16} /></button>
        </header>

        <div className="solid-feature-body">
          {kind === 'hole' && (
            <div className="solid-tabs" role="tablist">
              {(['position', 'shape', 'thread'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={holeTab === tab}
                  className={holeTab === tab ? 'on' : ''}
                  onClick={() => setHoleTab(tab)}
                >
                  {t(`ui.solid_tab_${tab}`, { defaultValue: tab })}
                </button>
              ))}
            </div>
          )}
          {isEdge && (
            <div className="solid-feature-edges">
              <div className="solid-feature-edges-head">
                <span>{t('ui.solid_edges_title', { defaultValue: 'Edges to treat' })}</span>
                <small>{selected.length
                  ? t('ui.solid_edges_count', { count: selected.length, defaultValue: `${selected.length} selected` })
                  : t('ui.solid_edges_none', { defaultValue: 'Pick an edge in the 3D view or in this list' })}</small>
              </div>
              <p className="su-help solid-feature-edge-hint">{t('ui.solid_edge_pick_hint', { defaultValue: 'Click the edges in the 3D view — selected ones turn yellow. Pick as many as needed, then Apply.' })}</p>
              <div className="solid-feature-edge-picks">
                {(['top', 'bottom'] as const).map((side) => {
                  const ids = edges.filter((edge) => edgeHole(edge)?.side === side).map((edge) => edge.id)
                  if (!ids.length) return null
                  return (
                    <button
                      key={side}
                      type="button"
                      onClick={() => {
                        setSelected([...new Set([...selected, ...ids])])
                        // Turn to that face so the yellow selection is visible,
                        // even for the bottom hole rims.
                        onViewSide?.(side)
                      }}
                    >{sideLabel(side)} · {ids.length}</button>
                  )
                })}
                {/* Outer and inner edges as two groups: on a hollow box the
                    inside corners sit behind the walls and are hard to hit with
                    the mouse, so one click marks every one of them yellow. A
                    second click unmarks the group, and the click also chooses
                    the matching side — otherwise an "inner edges" group would
                    still be rounded outward. */}
                {(['inner', 'outer'] as const).map((group) => {
                  const ids = edges
                    .filter((edge) => !edgeHole(edge) && isInnerEdge(edge) === (group === 'inner'))
                    .map((edge) => edge.id)
                  if (!ids.length) return null
                  return (
                    <button
                      key={group}
                      type="button"
                      onClick={() => {
                        if (sameSelection(ids)) { setSelected([]); return }
                        setSelected(ids)
                        setEdgeSides({ ...edgeSides, ...Object.fromEntries(ids.map((id) => [id, group])) })
                        setOptions((current) => ({ ...current, side: group }))
                        setSideOverride(true, group)
                      }}
                    >
                      {group === 'inner'
                        ? t('ui.solid_edges_inner_all', { defaultValue: 'Inner corners' })
                        : t('ui.solid_edges_outer_all', { defaultValue: 'Outer edges' })} · {ids.length}
                    </button>
                  )
                })}
                {/* Every edge at once. Each edge keeps its natural side, so a
                    hollow part gets outer rounds outside and inner coves in the
                    cavity; a solid part is all outer. A second click unmarks. */}
                {edges.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const ids = edges.map((edge) => edge.id)
                      if (sameSelection(ids)) { setSelected([]); return }
                      // If the user already pressed Ārējā/Iekšējā, that choice
                      // wins for every edge; otherwise each edge keeps its
                      // natural side (outside round, cavity cove).
                      const sides = Object.fromEntries(edges.map((edge) => [
                        edge.id,
                        sideOverride ? options.side : (isInnerEdge(edge) ? 'inner' : 'outer'),
                      ])) as Record<string, 'inner' | 'outer'>
                      setSelected(ids)
                      setEdgeSides({ ...edgeSides, ...sides })
                      if (!sideOverride) {
                        setOptions((current) => ({ ...current, side: edges.some((edge) => !isInnerEdge(edge)) ? 'outer' : 'inner' }))
                      }
                    }}
                  >
                    {t('ui.solid_edges_all', { defaultValue: 'All edges' })} · {edges.length}
                  </button>
                )}
                {selected.length > 0 && (
                  <button type="button" className="clear" onClick={() => setSelected([])}>
                    {t('ui.solid_edges_clear', { defaultValue: 'Clear' })}
                  </button>
                )}
                {isEdge && selected.length > 6 && (
                  <button type="button" className="preview" onClick={() => requestPreview()} disabled={previewing} data-edge-preview>
                    {previewing ? t('ui.solid_calculating', { defaultValue: 'Aprēķina…' }) : t('ui.solid_preview', { defaultValue: 'Priekšskatīt' })}
                  </button>
                )}
              </div>
              {isEdge && selected.length > 6 && (
                <p className="su-help solid-feature-edge-hint" data-edge-preview-hint>{t('ui.solid_preview_many', { defaultValue: 'Many edges: preview is paused so the app stays responsive. Click Preview.' })}</p>
              )}
              <div className="solid-feature-edge-list" onWheel={(event) => event.stopPropagation()}>
                {edges.map((edge) => {
                  const hole = edgeHole(edge)
                  return (
                    <button
                      key={edge.id}
                      type="button"
                      className={`solid-feature-edge${selected.includes(edge.id) ? ' on' : ''}`}
                      onClick={() => toggleSelected(edge.id, isInnerEdge(edge) ? 'inner' : 'outer')}
                    >
                      <i className={isInnerEdge(edge) ? 'inner' : 'outer'} />
                      <span>{hole?.label ?? edgeName(edge)}</span>
                      <small>
                        {(edge.length / unit).toFixed(1)} mm · {sideLabel(hole?.side ?? edgeSideOf(edge))} · {isInnerEdge(edge) ? t('ui.solid_side_inner') : t('ui.solid_side_outer')}
                      </small>
                    </button>
                  )
                })}
                {!edges.length && <small className="solid-feature-edge-empty">{t('ui.solid_edges_empty', { defaultValue: 'No edges found on this solid' })}</small>}
              </div>
            </div>
          )}
          {isEdge && selected.length > 0 && (
            <div className="solid-feature-edge-sizes">
              <div className="solid-feature-edges-head">
                <span>{t('ui.solid_edge_size_each')}</span>
                <small>{t('ui.solid_edge_size_all')}</small>
              </div>
              {selected.map((id) => {
                const edge = edges.find((entry) => entry.id === id)
                // Each edge carries its own direction, so a box face can take an
                // inner radius while the corner next to it stays a normal round.
                // A plain radius is the default for both kinds of edge: it rounds
                // an outside corner off and fills an inside corner round.
                const fallback = edge ? (isInnerEdge(edge) ? 'inner' : 'outer') : options.side
                // A hollow box can only build its natural side: an outside
                // round or a cavity cove. Pin that side so a global "inner"
                // cannot turn it into a torn boolean.
                const locked = Boolean(shellPart && edge && edge.inset && edge.convex)
                // After pressing the global Ārējā/Iekšējā button, every edge
                // picked later must show and use that side — otherwise the
                // button looked dead until each row was toggled by hand.
                const side = locked ? fallback : edgeSides[id] ?? (sideOverride ? options.side : fallback)
                return (
                  <div className="solid-feature-edge-row" key={id}>
                    <EdgeSizeField
                      label={edge ? edgeHole(edge)?.label ?? edgeName(edge) : id}
                      value={edgeSizes[id] ?? options.size}
                      onCommit={(value) => setEdgeSize(id, value)}
                    />
                    <button
                      type="button"
                      className={`solid-side-toggle ${side}`}
                      title={t('ui.solid_edge_side')}
                      aria-label={`${edge ? edgeHole(edge)?.label ?? edgeName(edge) : id} ${side === 'outer' ? t('ui.solid_side_outer') : t('ui.solid_side_inner')}`}
                      disabled={locked}
                      onClick={() => {
                        if (locked) return
                        // A manual row choice is an exception to the global
                        // mode; end the mode so a reselect keeps this side.
                        setEdgeSide(id, side === 'outer' ? 'inner' : 'outer')
                        setSideOverride(false)
                      }}
                    >
                      {side === 'outer' ? t('ui.solid_side_outer') : t('ui.solid_side_inner')}
                    </button>
                  </div>
                )
              })}
            </div>
          )}
          {needsGenerator && !hasGenerator && !edges.length && (
            <p className="solid-feature-warning">{t('ui.solid_need_generator')}</p>
          )}
          {FIELDS[kind].map((field) => {
            // Head-relief sizes only matter for a counterbore/countersink, or
            // when a hole rim is treated by the fillet/chamfer command.
            const headField = field.key === 'headDiameter' || field.key === 'headDepth'
              || ((field.key === 'offsetX' || field.key === 'offsetZ') && (kind === 'fillet' || kind === 'chamfer'))
            const relief = kind === 'hole' ? options.holeType !== 'simple' : options.holeRim
            if (headField && !relief) return null
            // Sketch positions replace the single-hole offsets, and a pitch only
            // matters once a thread is being cut.
            if (kind === 'hole' && centers.length > 0 && (field.key === 'offsetX' || field.key === 'offsetZ')) return null
            if (kind === 'hole' && field.key === 'pitch' && !(options.threaded || centers.some((entry) => entry.threaded))) return null
            if (kind === 'hole' && field.key === 'depth' && options.through) return null
            if (kind === 'hole') {
              if (field.key === 'offsetY' && holeAxis === 'y') return null
              if (field.key === 'offsetX' && holeAxis === 'x') return null
              if (field.key === 'offsetZ' && holeAxis === 'z') return null
              const group = field.key === 'offsetX' || field.key === 'offsetY' || field.key === 'offsetZ'
                ? 'position'
                : field.key === 'size' || field.key === 'depth' || field.key === 'headDiameter' || field.key === 'headDepth'
                  ? 'shape'
                  : 'thread'
              if (group !== holeTab) return null
            }
            return (
            <label key={field.key} className="solid-feature-field">
              <span>{t(`ui.${field.label}`, { defaultValue: field.label })}</span>
              <input
                data-field={field.key}
                type="text"
                inputMode="decimal"
                value={fields[field.key] ?? String(DEFAULTS[kind][field.key])}
                onChange={(event) => {
                  const text = event.currentTarget.value
                  setFields((current) => ({ ...current, [field.key]: text }))
                  commit(field.key, text, true)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') { event.preventDefault(); apply() }
                  if (event.key === 'Escape') close()
                }}
              />
              <small>{field.unit}</small>
            </label>
            )
          })}

          {kind === 'fillet' && (
            <>
              <div className="solid-feature-choice">
                <span>{t('ui.solid_fillet_type', { defaultValue: 'Noapaļošanas veids' })}</span>
                <div className="solid-feature-segment solid-feature-segment-wrap">
                  {(['constant', 'variable', 'edges', 'fullRound'] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      data-fillet-type={value}
                      className={(options.filletType ?? 'constant') === value ? 'on' : ''}
                      onClick={() => setOptions((current) => ({ ...current, filletType: value }))}
                    >
                      {t(`ui.solid_fillet_${value}`, { defaultValue: value })}
                    </button>
                  ))}
                </div>
                <small>{t('ui.solid_fillet_type_hint', { defaultValue: 'Pastāvīgs izmērs noapaļo visu malu vienādi; mainīgais izmērs mainās no apakšas uz augšu; pilna noapaļošana aizņem pusi no mazākā izmēra.' })}</small>
              </div>
              <div className="solid-feature-choice">
                <span>{t('ui.solid_fillet_profile', { defaultValue: 'Profils' })}</span>
                <div className="solid-feature-segment solid-feature-segment-wrap">
                  {(['circular', 'conic', 'conicRadius', 'continuous'] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      data-fillet-profile={value}
                      className={(options.filletProfile ?? 'circular') === value ? 'on' : ''}
                      onClick={() => setOptions((current) => ({ ...current, filletProfile: value }))}
                    >
                      {t(`ui.solid_profile_${value}`, { defaultValue: value })}
                    </button>
                  ))}
                </div>
              </div>
              {(options.filletProfile ?? 'circular') === 'conic' && (
                <label className="solid-feature-field">
                  <span>{t('ui.solid_fillet_rho', { defaultValue: 'Konusa diskriminants' })}</span>
                  <input
                    type="number"
                    min={0.05}
                    max={0.95}
                    step={0.01}
                    data-field="conic-rho"
                    value={options.conicRho ?? 0.414}
                    onChange={(event) => {
                      const value = Math.max(0.05, Math.min(0.95, Number(event.currentTarget.value) || 0.414))
                      setOptions((current) => ({ ...current, conicRho: value }))
                    }}
                  />
                  <small>0.05…0.95</small>
                </label>
              )}
              {(options.filletProfile ?? 'circular') === 'conicRadius' && (
                <label className="solid-feature-field">
                  <span>{t('ui.solid_fillet_conic_radius', { defaultValue: 'Konusa rādiuss' })}</span>
                  <input
                    type="number"
                    min={0.1}
                    step={0.5}
                    data-field="conic-radius"
                    value={options.conicRadius ?? 2}
                    onChange={(event) => {
                      const value = Math.max(0.1, Number(event.currentTarget.value) || 0.1)
                      setOptions((current) => ({ ...current, conicRadius: value }))
                    }}
                  />
                  <small>mm</small>
                </label>
              )}
              <label className="solid-feature-check">
                <input
                  type="checkbox"
                  data-field="symmetric"
                  checked={options.symmetric !== false}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked
                    setOptions((current) => ({ ...current, symmetric: checked }))
                  }}
                />
                {t('ui.solid_fillet_symmetric', { defaultValue: 'Simetrisks (vienāds rādiuss abās malās)' })}
              </label>
              {(options.symmetric === false || options.filletType === 'variable') && (
                <label className="solid-feature-field">
                  <span>{options.filletType === 'variable'
                    ? t('ui.solid_fillet_variable_end', { defaultValue: 'Rādiuss augšā' })
                    : t('ui.solid_fillet_second', { defaultValue: 'Otrais rādiuss (asimetrisks)' })}</span>
                  <input
                    type="number"
                    min={0.1}
                    step={0.5}
                    data-field="radius2"
                    value={options.radius2 ?? options.size}
                    onChange={(event) => {
                      const value = Math.max(0.1, Number(event.currentTarget.value) || 0.1)
                      setOptions((current) => ({ ...current, radius2: value }))
                    }}
                  />
                  <small>mm</small>
                </label>
              )}
              <label className="solid-feature-check">
                <input
                  type="checkbox"
                  data-field="reduce"
                  checked={(options.reduce ?? 0) > 0}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked
                    setOptions((current) => ({ ...current, reduce: checked ? (current.reduce && current.reduce > 0 ? current.reduce : 1) : 0 }))
                  }}
                />
                {t('ui.solid_fillet_reduced', { defaultValue: 'Samazināts noapaļojums stūros' })}
              </label>
              {(options.reduce ?? 0) > 0 && (
                <label className="solid-feature-field">
                  <span>{t('ui.solid_fillet_reduce', { defaultValue: 'Stūra samazinājums' })}</span>
                  <input
                    type="number"
                    min={0.1}
                    step={0.5}
                    data-field="reduce"
                    value={options.reduce ?? 1}
                    onChange={(event) => {
                      const value = Math.max(0.1, Number(event.currentTarget.value) || 0.1)
                      setOptions((current) => ({ ...current, reduce: value }))
                    }}
                  />
                  <small>mm</small>
                </label>
              )}
            </>
          )}
          {kind === 'chamfer' && (
            <>
              <div className="solid-feature-choice">
                <span>{t('ui.solid_chamfer_type', { defaultValue: 'Šķautņošanas veids' })}</span>
                <div className="solid-feature-segment solid-feature-segment-wrap">
                  {(['angleDistance', 'distanceDistance', 'vertex', 'edgeOffset', 'edgeEdge'] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      data-chamfer-type={value}
                      className={(options.chamferType ?? 'angleDistance') === value ? 'on' : ''}
                      onClick={() => setOptions((current) => ({ ...current, chamferType: value }))}
                    >
                      {t(`ui.solid_chamfer_${value}`, { defaultValue: value })}
                    </button>
                  ))}
                </div>
              </div>
              {(options.chamferType === 'distanceDistance' || options.chamferType === 'edgeEdge') && (
                <label className="solid-feature-field">
                  <span>{t('ui.solid_chamfer_second', { defaultValue: 'Otrais attālums' })}</span>
                  <input
                    type="number"
                    min={0.1}
                    step={0.5}
                    data-field="chamfer-distance2"
                    value={options.chamferDistance2 ?? options.size}
                    onChange={(event) => {
                      const value = Math.max(0.1, Number(event.currentTarget.value) || 0.1)
                      setOptions((current) => ({ ...current, chamferDistance2: value }))
                    }}
                  />
                  <small>mm</small>
                </label>
              )}
              <label className="solid-feature-check">
                <input
                  type="checkbox"
                  data-field="keep-elements"
                  checked={options.keepElements === true}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked
                    setOptions((current) => ({ ...current, keepElements: checked }))
                  }}
                />
                {t('ui.solid_chamfer_keep', { defaultValue: 'Atstāt elementus (stūri paliek asi)' })}
              </label>
              <label className="solid-feature-check">
                <input
                  type="checkbox"
                  data-field="through-edges"
                  checked={options.throughEdges === true}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked
                    setOptions((current) => ({ ...current, throughEdges: checked }))
                    setThrough(checked)
                  }}
                />
                {t('ui.solid_chamfer_through', { defaultValue: 'Izvēlēties caur malām' })}
              </label>
              <small className="su-note">{t('ui.solid_chamfer_through_hint', { defaultValue: 'Ieslēgts: viens klikšķis atzīmē visu malu joslu — visu augšas/apakšas loku vai visus četrus stūrus.' })}</small>
            </>
          )}
          {canScope && (
            <div className="solid-feature-choice">
              <span>{t('ui.solid_edge_scope')}</span>
              <div className="solid-feature-segment">
                {(['all', 'top', 'bottom'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={scope === value ? 'on' : ''}
                    onClick={() => setOptions((current) => ({ ...current, scope: value }))}
                  >
                    {t(`ui.solid_scope_${value}`)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {isEdge && (
            <div className="solid-feature-choice">
              <span>{t('ui.solid_edge_side')}{selected.length > 0 ? ` · ${t('ui.solid_side_selected', { defaultValue: 'all picked edges' })}` : ''}</span>
              <div className="solid-feature-segment">
                {(['outer', 'inner'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={side === value ? 'on' : ''}
                    onClick={() => {
                      setOptions((current) => ({ ...current, side: value }))
                      // The global choice is a one-click way to set every picked
                      // edge; each edge can still be flipped on its own row below.
                      // It is also an explicit mode: edges picked later inherit
                      // this side instead of their natural one. On a hollow box
                      // the natural side of each skin is pinned.
                      setSideOverride(true, value)
                      if (selected.length > 0) {
                        const next = Object.fromEntries(selected.map((id) => {
                          const edge = edges.find((entry) => entry.id === id)
                          if (!shellPart || !edge) return [id, value] as [string, 'inner' | 'outer']
                          return [id, edge.inset && edge.convex ? 'inner' : value] as [string, 'inner' | 'outer']
                        }))
                        setEdgeSides({ ...edgeSides, ...next })
                      }
                    }}
                  >
                    {t(`ui.solid_side_${value}`)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {kind === 'hole' && holeTab === 'shape' && (
            <div className="solid-feature-choice">
              <span>{t('ui.solid_hole_type', { defaultValue: 'Hole type' })}</span>
              <div className="solid-feature-segment">
                {(['simple', 'counterbore', 'countersink'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={options.holeType === value ? 'on' : ''}
                    onClick={() => {
                      setOptions((current) => ({ ...current, holeType: value }))
                      // With a selected hole, change only that hole; with a
                      // whole bolt circle and no selection, apply it to all.
                      if (activeHole === null) {
                        styleAllHoles({
                          holeType: value,
                          headDiameter: options.headDiameter,
                          headDepth: options.headDepth,
                        })
                      }
                    }}
                  >
                    {t(`ui.solid_hole_${value}`, { defaultValue: value })}
                  </button>
                ))}
              </div>
            </div>
          )}
          {kind === 'hole' && holeTab === 'shape' && (
            <div className="solid-feature-choice solid-hole-shape">
              <span>{t('ui.solid_hole_shape', { defaultValue: 'Hole shape' })}</span>
              <div className="solid-feature-segment solid-shape-segment">
                {HOLE_SHAPES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={(options.holeShape ?? 'round') === value ? 'on' : ''}
                    onClick={() => {
                      // Every hole keeps its own outline: with a row selected
                      // this changes that hole, otherwise it is the outline the
                      // next hole is cut with. That is what lets one part carry
                      // a round, a hex and a square bore at the same time.
                      const patch = {
                        holeShape: value,
                        // A new outline starts as wide as the bore is, so nothing
                        // jumps in the preview until the user types a size.
                        holeWidth: options.holeWidth ?? Math.max(0.5, options.size),
                        holeHeight: options.holeHeight ?? Math.max(0.5, options.size),
                        holeRotation: options.holeRotation ?? 0,
                      }
                      setOptions((current) => ({ ...current, ...patch }))
                      // With no row selected the outline belongs to the next
                      // hole, so Apply includes it at the current offset.
                      if (activeHole === null) { deletedHole.current = false; setPendingHole(true) }
                    }}
                  >
                    {t(`ui.solid_shape_${value}`, { defaultValue: value })}
                  </button>
                ))}
              </div>
            </div>
          )}
          {kind === 'hole' && holeTab === 'shape' && (
            <div className="solid-hole-shape-sizes">
              {(options.holeShape ?? 'round') !== 'round' && <p className="su-note">{t('ui.hole_shape_thread_note')}</p>}
              {([
                // A circle has no outline width of its own, but every hole takes
                // an angle: the fields are shown for all shapes so nothing
                // looks missing. Rotation spins the outline around the bore
                // axis; tilt slants the whole bore off the face normal.
                ...((options.holeShape ?? 'round') !== 'round'
                  ? ([
                    ['holeWidth', 'ui.solid_hole_shape_width', 'Width'],
                    ['holeHeight', 'ui.solid_hole_shape_height', 'Height'],
                  ] as const)
                  : []),
                ['holeRotation', 'ui.solid_hole_shape_rotation', 'Rotation'],
                ['holeTilt', 'ui.solid_hole_shape_tilt', 'Tilt'],
                ['holeTiltDir', 'ui.solid_hole_shape_tilt_dir', 'Tilt direction'],
              ] as const).map(([key, label, fallback]) => {
                const angleField = key === 'holeRotation' || key === 'holeTilt' || key === 'holeTiltDir'
                return (
                <label className="solid-feature-field" key={key} data-field={key}>
                  <span>{t(label, { defaultValue: fallback })}</span>
                  <input
                    type="number"
                    min={key === 'holeRotation' ? -180 : 0}
                    max={key === 'holeTilt' ? 90 : key === 'holeTiltDir' ? 360 : undefined}
                    step={key === 'holeWidth' || key === 'holeHeight' ? 0.5 : 1}
                    value={angleField ? options[key] ?? 0 : Math.round(toMm(options[key] ?? 0) * 100) / 100}
                    onChange={(event) => {
                      const value = Number(event.currentTarget.value) || 0
                      setOptions((current) => ({ ...current, [key]: angleField ? value : toUnits(value) }))
                      // The outline and its angle describe the next hole when
                      // no row is selected.
                      if (activeHole === null) { deletedHole.current = false; setPendingHole(true) }
                    }}
                  />
                  <small>{key === 'holeWidth' || key === 'holeHeight' ? 'mm' : '°'}</small>
                </label>
                )
              })}
              {holes.length > 0 && activeHole === null && (
                <p className="su-note">{t('ui.solid_shape_next_hint')}</p>
              )}
              <p className="su-note">{t('ui.solid_tilt_hint', { defaultValue: 'Tilt 0° is a hole square to the face; 90° is almost parallel, so the bore becomes a groove along the surface.' })}</p>
            </div>
          )}
          {kind === 'hole' && holeTab === 'shape' && options.holeType !== 'simple' && holes.length > 0 && (
            <button
              type="button"
              className="sf-btn solid-relief-all"
              onClick={() => styleAllHoles({
                holeType: options.holeType,
                headDiameter: options.headDiameter,
                headDepth: options.headDepth,
              })}
            >
              {t('ui.solid_relief_all', { defaultValue: 'Apply this head to all holes' })}
            </button>
          )}
          {kind === 'hole' && holeTab === 'shape' && (
            <div className="solid-feature-choice">
              <span>{t('ui.solid_hole_side', { defaultValue: 'Drill from' })}</span>
              <div className="solid-feature-segment solid-face-segment">
                {(['top', 'bottom', 'front', 'back', 'left', 'right'] as HoleSide[]).map((side) => (
                  <button
                    key={side}
                    type="button"
                    className={holeSide === side ? 'on' : ''}
                    onClick={() => {
                      setOptions((current) => ({
                        ...current,
                        holeSide: side,
                        from: side === 'bottom' ? 'bottom' : side === 'top' ? 'top' : current.from ?? 'top',
                      }))
                      if (activeHole === null) { deletedHole.current = false; setPendingHole(true) }
                    }}
                  >
                    {side === 'top' || side === 'bottom'
                      ? t(`ui.solid_from_${side}`, { defaultValue: side })
                      : t(`ui.solid_face_${side}`, { defaultValue: side })}
                  </button>
                ))}
              </div>
            </div>
          )}
          {kind === 'hole' && holeTab === 'thread' && options.threaded && (
            <p className="su-note solid-tap-drill">
              {t('ui.hole_tap_drill')}: Ø{Math.max(0.1, (options.size ?? 0) - (options.pitch ?? 1.25)).toFixed(2)} mm
            </p>
          )}
          {kind === 'hole' && holeTab === 'thread' && options.threaded && (
            <div className="solid-feature-choice solid-thread-quick">
              <span>{t('ui.solid_thread_quick', { defaultValue: 'Quick thread' })}</span>
              <div className="solid-feature-segment">
                {METRIC_THREADS.map(([size, pitch]) => (
                  <button
                    key={size}
                    type="button"
                    className={Math.abs((options.size ?? 0) - size) < 0.01 && Math.abs((options.pitch ?? 0) - pitch) < 0.001 ? 'on' : ''}
                    title={`M${size} × ${pitch}`}
                    onClick={() => {
                      const headDiameter = Math.max(options.headDiameter ?? 0, Math.round(size * 1.8 * 10) / 10)
                      setFields((current) => ({
                        ...current,
                        size: lengthText(size),
                        pitch: lengthText(pitch),
                        headDiameter: lengthText(headDiameter),
                      }))
                      setOptions((current) => ({
                        ...current,
                        size,
                        pitch,
                        headDiameter: Math.max(current.headDiameter ?? 0, headDiameter),
                      }))
                    }}
                  >
                    M{size}
                  </button>
                ))}
              </div>
            </div>
          )}
          {kind === 'hole' && holeTab === 'position' && (
            <div className="solid-hole-editor">
              <p className="solid-hole-hint">{t('ui.solid_click_part')}</p>
              <div className="solid-feature-edges-head">
                <span>{t('ui.solid_holes')}<small>{holes.length ? ` · ${holes.length}×` : ''}</small></span>
                <button type="button" className="sf-btn" onClick={newHole} data-action="new-hole">+ {t('ui.solid_new_hole')}</button>
              </div>
              {holes.length > 1 && (
                <small className="solid-hole-edit-hint">{t('ui.solid_hole_edit_hint', { defaultValue: 'Click a row to edit only that hole; use the button on the Hole tab to change all.' })}</small>
              )}
              <div className="solid-hole-list">
                {holes.map((hole, index) => (
                  <div className={`solid-hole-row${activeHole === index ? ' on' : ''}`} key={hole.id}>
                    <button type="button" className="solid-hole-main" onClick={() => selectHole(index)}>
                      <strong>Ø{Math.round(toMm(hole.diameter) * 100) / 100}{hole.threaded ? ' · M' : ''}</strong>
                      <small>
                        {holePositionText(hole)}
                        {hole.holeShape && hole.holeShape !== 'round' ? ` · ${t(`ui.solid_shape_${hole.holeShape}`, { defaultValue: hole.holeShape })}${hole.holeWidth ? ` ${Math.round(toMm(hole.holeWidth) * 10) / 10}×${Math.round(toMm(hole.holeHeight ?? hole.holeWidth) * 10) / 10}` : ''}` : ''}
                        {hole.holeShape && hole.holeShape !== 'round' && (hole.holeRotation ?? 0) ? ` · ${Math.round(hole.holeRotation ?? 0)}°` : ''}
                        {hole.tilt ? ` · ↗${Math.round(hole.tilt)}°` : ''}
                        {hole.holeType && hole.holeType !== 'simple' ? ` · ${t(`ui.solid_hole_${hole.holeType}`, { defaultValue: hole.holeType })}` : ''}
                      </small>
                      {hole.threaded && <em>{hole.pitch ?? ''}</em>}
                    </button>
                    <button type="button" className="solid-hole-delete" title={t('ui.props_delete')} aria-label={t('ui.props_delete')} onClick={() => removeHole(hole.id)}>✕</button>
                  </div>
                ))}
                {!holes.length && <small className="solid-feature-edge-empty">{t('ui.solid_click_part')}</small>}
              </div>
              <div className="solid-feature-edges-head">
                <span>{t('ui.solid_ring_title')}</span>
                <small>{ringCount}×</small>
              </div>
              <div className="solid-ring-grid">
                <label>{t('ui.solid_ring_count')}
                  <input type="number" min={2} max={48} value={ringCount} onChange={(event) => setRingCount(Math.max(2, Math.min(48, Math.round(Number(event.currentTarget.value) || 8))))} />
                </label>
                <label>{t('ui.solid_ring_radius')}
                  <input type="number" min={0.5} step={0.5} value={ringRadius} onChange={(event) => setRingRadius(Math.max(0.5, Number(event.currentTarget.value) || 30))} />
                </label>
                <button type="button" className="sf-btn" onClick={addRing}>+ {t('ui.solid_ring_apply')}</button>
              </div>
              {holeBounds && (
                <div className="solid-hole-edges">
                  {edgeFields.map(([edge, value, label]) => (
                    <EdgeSizeField key={edge} label={label} value={value} scale={mmDialog ? unit : 1} onCommit={(nextValue) => setEdge(edge, nextValue)} />
                  ))}
                </div>
              )}
            </div>
          )}
          {kind === 'hole' && holeTab === 'position' && (
            <div className="solid-feature-edge-sizes solid-feature-hole-positions">
              <div className="solid-feature-edges-head">
                <span>{t('ui.solid_hole_positions', { defaultValue: 'Hole positions (from the sketch)' })}</span>
                <small>{centers.length ? `${centers.length}×` : t('ui.solid_hole_single', { defaultValue: 'offset below' })}</small>
              </div>
              {ownSketch && (
                <p className="su-note" data-sketch-source={ownSketch.name}>
                  {t('ui.solid_hole_from_named', { sketch: ownSketch.name, defaultValue: 'Positions from sketch “{{sketch}}”. A profile sketch never places holes.' })}
                </p>
              )}
              {centers.map((entry, index) => (
                <div className="solid-feature-edge-row" key={`hole-${index}`}>
                  <span className="solid-feature-hole-label">
                    ⌀{Math.round(toMm(entry.diameter ?? options.size) * 100) / 100}
                    {' '}@ ({Math.round(toMm(entry.x) * 10) / 10}, {Math.round(toMm(entry.z) * 10) / 10})
                  </span>
                  <button
                    type="button"
                    className={`solid-side-toggle ${(entry.threaded ?? options.threaded) ? 'inner' : 'outer'}`}
                    title={t('ui.solid_hole_thread', { defaultValue: 'Thread this hole' })}
                    onClick={() => toggleCenterThread(index)}
                  >
                    {t('ui.solid_hole_thread_short', { defaultValue: 'Vītne' })}
                  </button>
                  <button type="button" className="solid-side-toggle outer" title={t('ui.props_delete')} onClick={() => removeCenter(index)}>✕</button>
                </div>
              ))}
              <div className="solid-feature-choice">
                {pendingSketchHoles.length > 0 && (
                  <button type="button" className="sf-btn" onClick={addSketchCenters} data-action="add-sketch-holes">
                    + {t('ui.solid_hole_from_sketch', { defaultValue: 'Add sketch holes' })} ({pendingSketchHoles.length})
                  </button>
                )}
                {centers.length > 0 && (
                  <button type="button" className="sf-btn" onClick={() => setOptions((current) => ({ ...current, centers: [] }))}>
                    {t('ui.solid_hole_clear_positions', { defaultValue: 'Clear positions' })}
                  </button>
                )}
              </div>
              {!sketchHoles.length && (
                <small className="solid-feature-edge-empty">
                  {t('ui.solid_hole_sketch_hint', { defaultValue: 'Draw circles or points in a sketch to place holes.' })}
                </small>
              )}
            </div>
          )}
          {kind === 'hole' && holeTab === 'thread' && (
            <label className="solid-feature-check">
              <input
                type="checkbox"
                checked={Boolean(options.threaded)}
                onChange={(event) => { const checked = event.currentTarget.checked; setOptions((current) => ({ ...current, threaded: checked })) }}
              />
              {t('ui.solid_hole_thread', { defaultValue: 'Cut a real thread into every hole' })}
            </label>
          )}
          {kind === 'draft' && (
            <div className="solid-feature-choice">
              <span>{t('ui.solid_draft_face', { defaultValue: 'Faces to draft' })}</span>
              <div className="solid-feature-segment solid-feature-segment-wrap">
                {(['top', 'bottom', 'front', 'back', 'left', 'right', 'all'] as const).map((value) => {
                  const on = draftFaces.includes(value)
                  return (
                    <button
                      key={value}
                      type="button"
                      className={on ? 'on' : ''}
                      onClick={() => {
                        toggleFace(value)
                        // Keep the single-face option in step, for older paths.
                        setOptions((current) => ({ ...current, face: value }))
                      }}
                    >
                      {t(`ui.solid_face_${value}`, { defaultValue: value })}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          {kind === 'draft' && draftFaces.length > 0 && (
            <div className="solid-feature-edge-sizes solid-feature-face-angles">
              <div className="solid-feature-edges-head">
                <span>{t('ui.solid_draft_face_angles')}</span>
                <small>{t('ui.solid_draft_angle_all')}</small>
              </div>
              {draftFaces.map((face) => (
                <EdgeSizeField
                  key={face}
                  label={t(`ui.solid_face_${face}`, { defaultValue: face })}
                  unit="°"
                  value={draftAngles[face] ?? options.angle}
                  onCommit={(value) => setFaceAngle(face, value)}
                />
              ))}
            </div>
          )}
          {(kind === 'fillet' || kind === 'chamfer') && (
            <label className="solid-feature-check">
              <input
                type="checkbox"
                checked={options.holeRim}
                onChange={(event) => { const checked = event.currentTarget.checked; setOptions((current) => ({ ...current, holeRim: checked })) }}
              />
              {t('ui.solid_hole_rim', { defaultValue: 'Also countersink a hole rim (screw head)' })}
            </label>
          )}
          {(kind === 'fillet' || kind === 'chamfer') && options.holeRim && (
            <div className="solid-hole-rim-type">
              <span>{t('ui.solid_hole_rim_side', { defaultValue: 'Seat side' })}</span>
              <div className="solid-hole-rim-choice">
                <button
                  type="button"
                  className={(options.holeRimSide ?? 'top') === 'top' ? 'on' : ''}
                  onClick={() => setOptions((current) => ({ ...current, holeRimSide: 'top' }))}
                >
                  {t('ui.solid_hole_rim_top', { defaultValue: 'Top face' })}
                </button>
                <button
                  type="button"
                  className={options.holeRimSide === 'bottom' ? 'on' : ''}
                  onClick={() => setOptions((current) => ({ ...current, holeRimSide: 'bottom' }))}
                >
                  {t('ui.solid_hole_rim_bottom', { defaultValue: 'Bottom face' })}
                </button>
                <button
                  type="button"
                  className={options.holeRimSide === 'both' ? 'on' : ''}
                  onClick={() => setOptions((current) => ({ ...current, holeRimSide: 'both' }))}
                >
                  {t('ui.solid_hole_rim_both', { defaultValue: 'Both faces' })}
                </button>
              </div>
              <small>
                {rimSide === 'both'
                  ? t('ui.solid_hole_rim_both_hint', { defaultValue: 'Seats are cut on both faces in one go.' })
                  : t('ui.solid_hole_rim_side_hint', { defaultValue: 'The seat is cut from this face only.' })}
              </small>
            </div>
          )}
          {(kind === 'fillet' || kind === 'chamfer') && options.holeRim && (
            <div className="solid-hole-rim-type">
              <span>{t('ui.solid_hole_rim_type', { defaultValue: 'Screw-head seat' })}</span>
              <div className="solid-hole-rim-choice">
                <button
                  type="button"
                  className={(options.holeRimType ?? 'countersink') === 'countersink' ? 'on' : ''}
                  onClick={() => setOptions((current) => ({ ...current, holeRimType: 'countersink' }))}
                >
                  {t('ui.solid_hole_rim_sink', { defaultValue: 'Countersink 90°' })}
                </button>
                <button
                  type="button"
                  className={options.holeRimType === 'counterbore' ? 'on' : ''}
                  onClick={() => setOptions((current) => ({ ...current, holeRimType: 'counterbore', holeRimDepth: current.holeRimDepth ?? 3 }))}
                >
                  {t('ui.solid_hole_rim_bore', { defaultValue: 'Flat counterbore' })}
                </button>
              </div>
              <small>
                {(options.holeRimType ?? 'countersink') === 'countersink'
                  ? t('ui.solid_hole_rim_sink_hint', { defaultValue: 'A true 90° seat: depth follows from the radius minus the bore radius.' })
                  : t('ui.solid_hole_rim_bore_hint', { defaultValue: 'A flat seat with a sharp floor at the depth below.' })}
              </small>
            </div>
          )}
          {(kind === 'fillet' || kind === 'chamfer') && options.holeRim && options.holeRimType === 'counterbore' && (
            <label className="solid-feature-field solid-hole-rim-depth">
              <span>{t('ui.solid_hole_rim_depth', { defaultValue: 'Seat depth' })}</span>
              <input
                type="number"
                min={0.2}
                step={0.5}
                value={options.holeRimDepth ?? 3}
                onChange={(event) => {
                  const value = Math.max(0.2, Number(event.currentTarget.value) || 3)
                  setOptions((current) => ({ ...current, holeRimDepth: value }))
                }}
              />
              <small>mm</small>
            </label>
          )}
          {(kind === 'fillet' || kind === 'chamfer') && options.holeRim && (
            <label className="solid-feature-field solid-hole-rim-radius">
              <span>{t('ui.solid_hole_rim_radius', { defaultValue: 'Screw-head seat radius' })}</span>
              <input
                type="number"
                min={0.2}
                step={0.5}
                value={options.holeRimRadius ?? 6}
                onChange={(event) => {
                  const value = Math.max(0.2, Number(event.currentTarget.value) || 6)
                  const previous = options.holeRimRadius ?? 6
                  setOptions((current) => ({ ...current, holeRimRadius: value }))
                  // The shared radius reaches every hole row that has no value
                  // of its own yet. A row typed separately (the big bore at
                  // 2 mm while the bolt circle stays at 3 mm) keeps its value.
                  for (const mouth of visibleMouths) {
                    const own = rimSizes[mouth.id]
                    if (own === undefined || Math.abs(own - previous) < 1e-9) setRimSize(mouth.id, value)
                  }
                }}
              />
              <small>mm · Ø{((options.holeRimRadius ?? 6) * 2).toFixed(1)}</small>
            </label>
          )}
          {(kind === 'fillet' || kind === 'chamfer') && options.holeRim && visibleMouths.length > 0 && (
            <p className="su-help solid-feature-rim-note">{t('ui.solid_rim_pick_note')}</p>
          )}
          {(kind === 'fillet' || kind === 'chamfer') && options.holeRim && visibleMouths.length > 0 && (
            <div ref={rimPanelRef} className="solid-feature-edge-sizes solid-feature-rim-sizes" data-rim-side={rimSide} data-rim-count={visibleMouths.length}>
              <div className="solid-feature-edges-head">
                <span>
                  {t('ui.solid_rim_each')} · {visibleMouths.length} · {t(rimSide === 'bottom' ? 'ui.solid_hole_rim_bottom' : 'ui.solid_hole_rim_top')}
                </span>
                <small>{t('ui.solid_rim_each_hint')}</small>
              </div>
              {rimGroups.map((group) => (
                <div className="solid-hole-rim-group" key={group.side}>
                  {rimSide === 'both' && (
                    <div className="solid-hole-rim-group-head">
                      <span>{t(group.side === 'bottom' ? 'ui.solid_hole_rim_bottom' : 'ui.solid_hole_rim_top')}</span>
                      <small>{group.mouths.length}</small>
                    </div>
                  )}
                  <div className="solid-hole-rim-grid">
                    {group.mouths.map((mouth, index) => {
                      // A seat can be switched off per hole, so one, two or any
                      // number of holes can be seated while the rest stay plain.
                      // The effective state (any record for this mouth) is shown,
                      // so the circle always matches what Apply will do.
                      const on = !rimOffFor(rimOff, mouth.id)
                      return (
                      <label
                        className={`solid-hole-rim-card${on ? '' : ' off'}`}
                        key={mouth.id}
                        data-hole={mouth.id}
                        data-seat={on ? 'on' : 'off'}
                        // Hovering a row marks that hole in the viewport with a
                        // yellow ring at its own seat radius.
                        onMouseEnter={() => setHoveredMouth(mouth.id)}
                        onMouseLeave={() => setHoveredMouth(null)}
                        onFocus={() => setHoveredMouth(mouth.id)}
                        onBlur={() => setHoveredMouth(null)}
                      >
                        <button
                          type="button"
                          className={`solid-hole-rim-toggle${on ? ' on' : ''}`}
                          title={t('ui.solid_rim_toggle', { defaultValue: 'Seat on/off for this hole' })}
                          aria-label={`${mouth.label} ${on ? t('ui.solid_rim_seat_on', { defaultValue: 'seat on' }) : t('ui.solid_rim_seat_off', { defaultValue: 'seat off' })}`}
                          onClick={(event) => {
                            event.preventDefault()
                            const turningOn = rimOffFor(rimOff, mouth.id)
                            toggleRimOff(mouth.id)
                            // A seat that is switched back on replaces that rim's
                            // rounding/chamfer: drop the yellow rim mark, so the
                            // row and the 3D view agree on what will be applied.
                            if (turningOn) {
                              const own = mouthEdgeIds(mouth)
                              if (own.length) setSelected(selected.filter((id) => !own.includes(id)))
                            }
                            // Ask for one preview: the counterbore must visibly
                            // appear or disappear in the 3D view.
                            requestPreview()
                          }}
                        />
                        <span className="solid-hole-rim-index">{index + 1}</span>
                        <span className="solid-hole-rim-name" title={mouth.label}>{mouth.label}</span>
                        {(() => {
                          const value = rimSizes[mouth.id] ?? options.holeRimRadius ?? mouth.radius ?? 6
                          return (
                            <span className="solid-hole-rim-input" title={t('ui.solid_hole_rim_radius')}>
                              <small>r</small>
                              <input
                                type="number"
                                min={0.2}
                                step={0.5}
                                aria-label={`${mouth.label} ${t('ui.solid_hole_rim_radius')}`}
                                value={value}
                                disabled={!on}
                                onChange={(event) => {
                                  const next = Math.max(0.2, Number(event.currentTarget.value) || 6)
                                  setRimSize(mouth.id, next)
                                }}
                              />
                              {/* The field is a RADIUS, but heads are sold by
                                  diameter: show both so 8 never reads as Ø8. */}
                              <small>mm · Ø{(value * 2).toFixed(1)}</small>
                            </span>
                          )
                        })()}
                      </label>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
          {(kind === 'fillet' || kind === 'chamfer') && options.holeRim && (
            <p className="su-help solid-feature-rim-note">
              {t('ui.solid_hole_rim_skip_note', { defaultValue: 'Hole rims get this seat instead of the rounding above, so no dent forms around the screw head.' })}
            </p>
          )}
          {kind === 'hole' && holeTab === 'shape' && (
            <label className="solid-feature-check">
              <input
                type="checkbox"
                checked={options.through}
                onChange={(event) => { const checked = event.currentTarget.checked; setOptions((current) => ({ ...current, through: checked })) }}
              />
              {t('ui.solid_through')}
            </label>
          )}
          {kind === 'shell' && (
            <label className="solid-feature-check">
              <input
                type="checkbox"
                checked={options.openTop}
                onChange={(event) => { const checked = event.currentTarget.checked; setOptions((current) => ({ ...current, openTop: checked })) }}
              />
              {t('ui.solid_open_top')}
            </label>
          )}

          {invalid && <p className="solid-feature-warning">{t('ui.sk_bad_expression')}</p>}
          <p className="solid-feature-note">{t('ui.solid_calc_note')}</p>
          <p className="solid-feature-note">{t('ui.solid_preview_note', { defaultValue: 'The 3D view shows the result before you apply it. Cancel keeps the solid unchanged.' })}</p>
        </div>

        <footer className="solid-feature-foot">
          {canRemove && onRemove && (
            <button type="button" className="sf-btn danger" onClick={onRemove}>
              {t('ui.solid_remove_feature', { defaultValue: 'Remove feature' })}
            </button>
          )}
          <button type="button" className="sf-btn" onClick={close}>{t('ui.pb_cancel')}</button>
          <button
            type="button"
            className="sf-btn accent"
            onClick={apply}
            disabled={isEdge && edges.length > 0 && selected.length === 0 && !options.holeRim}
            title={isEdge && edges.length > 0 && selected.length === 0 && !options.holeRim ? t('ui.solid_pick_an_edge') : undefined}
          ><Check size={14} />{busy || previewing ? t('ui.solid_calculating', { defaultValue: 'Aprēķina…' }) : t('ui.solid_apply')}</button>
        </footer>
      </section>
    </div>
  )
}




