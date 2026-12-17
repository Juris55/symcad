import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber'
import { Edges, OrbitControls } from '@react-three/drei'
import {
  useEffect, useMemo, useRef, useState,
  type CSSProperties, type MutableRefObject, type ReactNode, type RefObject,
} from 'react'
import { DoubleSide, Vector3, type Camera, type PerspectiveCamera } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import type { FurnitureFeature } from '../../features/manufacturing/furniture'
import type { FurnitureProject, ProjectOptions } from '../../features/manufacturing/furnitureProjects'
import { projectBodies, projectHardwareBodies, type ProjectBody } from '../../features/manufacturing/furnitureProjectGeometry'
import { useAppStore } from '../../store/useAppStore'
import { isFrontRole, previewBodyColor, previewInfo } from '../../features/manufacturing/furniturePreview'
import {
  buildFurnitureDimensions, formatDimension, patchDividerLayout, patchShelfLayout, placeDimensionLabels, roundDimension,
  type DimensionGroup, type DimensionLabel, type DimensionLabelAnchor, type DimensionLabelLayout, type DimensionPart,
  type FurnitureDimensions,
} from '../../features/manufacturing/furnitureDimensions'

/**
 * The little 3D look inside the project dialog.
 *
 * A shop should not have to guess whether that new wardrobe has a rail or just
 * four shelves: every panel is its own body here, so a click on a front opens
 * the piece and a click on a shelf says whether it comes out. The same bodies
 * feed the library thumbnails.
 *
 * With "Izmēri" on, every size the piece is built from is written next to the
 * model: overall width/height/depth, each shelf at its height, partitions,
 * handles, hinge cups, the rail, the plinth and the legs. The panel under the
 * canvas edits the same numbers, so a size that looks wrong in 3D can be fixed
 * without leaving the review.
 */

const HIGHLIGHT = '#38bdf8'
/** Amber for the fittings that sit inside the panels. */
const HIDDEN_FITTING = '#f59e0b'

/** Small square tool button used by the zoom controls. */
const toolButton: CSSProperties = {
  fontSize: 13, lineHeight: 1, width: 26, height: 22, padding: 0, borderRadius: 5,
  border: '1px solid var(--border)', background: 'transparent', color: 'inherit', cursor: 'pointer',
}

const panelInput: CSSProperties = {
  width: 74, padding: '3px 5px', fontSize: 11, borderRadius: 4,
  border: '1px solid var(--border)', background: 'var(--field-bg)', color: 'var(--text)',
}

const panelSection: CSSProperties = {
  border: '1px solid var(--border)', borderRadius: 6, padding: '6px 8px',
  background: 'var(--panel-bg)',
}

/**
 * Frame the piece from the front right. Fitting the projected width and height
 * instead of the bounding sphere keeps a wide kitchen run from shrinking to a
 * thin strip in the middle of the canvas.
 *
 * The camera is only re-framed when the piece changes or the shop presses the
 * "fit" button. Re-computing the bounds on every render used to run this effect
 * after every wheel turn, which snapped the camera back and made zooming
 * impossible.
 */
function Rig({
  centre, size, controlsRef, fitTick,
}: {
  centre: [number, number, number]
  size: [number, number, number]
  controlsRef: RefObject<OrbitControlsImpl>
  fitTick: number
}) {
  const { camera, size: canvas } = useThree()
  useEffect(() => {
    const perspective = camera as PerspectiveCamera
    const direction = new Vector3(1.05, 0.72, 1.65).normalize()
    const right = new Vector3().crossVectors(new Vector3(0, 1, 0), direction).normalize()
    const up = new Vector3().crossVectors(direction, right).normalize()
    const half = size.map((value) => Math.max(1, value) / 2) as [number, number, number]
    const halfWidth = Math.abs(half[0] * right.x) + Math.abs(half[1] * right.y) + Math.abs(half[2] * right.z)
    const halfHeight = Math.abs(half[0] * up.x) + Math.abs(half[1] * up.y) + Math.abs(half[2] * up.z)
    const verticalFov = (perspective.fov * Math.PI) / 180
    const aspect = Math.max(0.3, canvas.width / Math.max(1, canvas.height))
    const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * aspect)
    const distance = Math.max(halfHeight / Math.tan(verticalFov / 2), halfWidth / Math.tan(horizontalFov / 2)) * 1.28
    camera.position.set(centre[0] + direction.x * distance, centre[1] + direction.y * distance, centre[2] + direction.z * distance)
    camera.lookAt(centre[0], centre[1], centre[2])
    perspective.near = Math.max(0.1, distance / 400)
    perspective.far = distance * 30
    perspective.updateProjectionMatrix()
    if (controlsRef.current) {
      controlsRef.current.target.set(centre[0], centre[1], centre[2])
      controlsRef.current.update()
    }
  }, [camera, canvas.height, canvas.width, centre, size, fitTick, controlsRef])
  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.12}
      enablePan
      screenSpacePanning
      minDistance={Math.max(60, Math.max(...size) * 0.06)}
      maxDistance={Math.max(1200, Math.max(...size) * 8)}
    />
  )
}

interface SceneProps {
  project: FurnitureProject
  bodies: ProjectBody[]
  hidden: string[]
  selected: string
  onPick: (body: ProjectBody) => void
  /** The hidden fittings are being shown, so the panels go see-through. */
  reveal: boolean
}

function Bodies({ project, bodies, hidden, selected, onPick, reveal }: SceneProps) {
  // A pull belongs to its own front. When the shop takes the fronts off, the
  // bar, the knob or the milled pull has to go with them instead of hanging in
  // the air in front of the carcass where the door used to be.
  const pullOfHiddenFront = (key: string): boolean => key.startsWith('fitting-')
    // Part codes carry their own dashes (SK-09), so match the whole prefix.
    && hidden.some((front) => key === `fitting-${front}` || key.startsWith(`fitting-${front}-`))
  return (
    <>
      {bodies.map((body) => {
        if (hidden.includes(body.key) || pullOfHiddenFront(body.key)) return null
        const fitting = body.role === 'hardware' || body.role === 'hardwareHidden'
        const colour = selected === body.key ? HIGHLIGHT : body.role === 'hardwareHidden' ? HIDDEN_FITTING : previewBodyColor(project, body)
        const plastic = body.material === 'plastic'
        const metal = !plastic && (body.role === 'rail' || body.role === 'profile' || fitting || body.material === 'aluminium')
        const glass = body.material === 'glass' || body.material === 'mirror'
        // A hinge cup sits inside a door and a runner inside a drawer side, so
        // the fronts and the drawer boxes go see-through and the carcass stays
        // solid: the piece still reads as a cabinet, with its fittings visible.
        const seeThrough = reveal && !fitting
          && (isFrontRole(body.role) || body.role === 'drawerSide' || body.role === 'drawerBack')
        const pick = (event: ThreeEvent<MouseEvent>) => {
          // A drag of the orbit must not count as opening a door.
          if (event.delta > 4) return
          event.stopPropagation()
          onPick(body)
        }
        return (
          <mesh key={body.key} geometry={body.geometry} onClick={pick}>
            <meshStandardMaterial
              color={colour}
              roughness={plastic ? 0.55 : metal ? 0.3 : glass ? 0.1 : 0.62}
              metalness={plastic ? 0.06 : metal ? 0.4 : glass ? 0.15 : 0.04}
              transparent={glass || seeThrough}
              opacity={glass ? 0.55 : seeThrough ? 0.18 : 1}
              depthWrite={!seeThrough}
              side={DoubleSide}
            />
            <Edges threshold={18} color={glass ? 'rgba(30,64,175,0.55)' : 'rgba(15,23,42,0.55)'} />
          </mesh>
        )
      })}
    </>
  )
}

/** A soft contact shadow so the piece stands on a floor instead of in space. */
function ContactShadow({ centre, size }: { centre: [number, number, number]; size: [number, number, number] }) {
  const radius = Math.max(size[0], size[2]) * 0.62
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centre[0], centre[1] - size[1] / 2 - 1, centre[2]]}>
      <circleGeometry args={[radius, 40]} />
      <meshBasicMaterial color="#020617" transparent opacity={0.32} depthWrite={false} />
    </mesh>
  )
}

/* ── Screen-space dimension callouts ─────────────────────────────────────── */

/** Every category the shop can draw, in the order the toolbar shows them. */
const DIMENSION_GROUPS: DimensionGroup[] = [
  'overall', 'shelf', 'divider', 'handle', 'hinge', 'rail', 'plinth', 'legs', 'part',
]

type DimensionGroupFlags = Record<DimensionGroup, boolean>

/**
 * What the overlay draws on opening: the sizes a shop reads off the model every
 * day. Hinges and the individual panels stay off because, on a 2200 mm wardrobe,
 * they alone would fill both margins; the toolbar turns them back on.
 */
const DEFAULT_DIMENSION_GROUPS: DimensionGroupFlags = {
  overall: true, shelf: true, divider: true, handle: true, rail: true, plinth: true, legs: true,
  hinge: false, part: false,
}

const ALL_DIMENSION_GROUPS: DimensionGroupFlags = DIMENSION_GROUPS.reduce((flags, group) => {
  flags[group] = true
  return flags
}, {} as DimensionGroupFlags)

const NO_DIMENSION_GROUPS: DimensionGroupFlags = DIMENSION_GROUPS.reduce((flags, group) => {
  flags[group] = false
  return flags
}, {} as DimensionGroupFlags)

/** A translucent box with a leader line per category, all readable at 10.5 px. */
const DIMENSION_TONES: Record<DimensionGroup, { fill: string; stroke: string; text: string; anchor: string; leader: string }> = {
  overall: { fill: 'rgba(2,132,199,0.92)', stroke: 'rgba(125,211,252,0.95)', text: '#f0f9ff', anchor: '#7dd3fc', leader: 'rgba(125,211,252,0.8)' },
  shelf: { fill: 'rgba(3,105,161,0.9)', stroke: 'rgba(125,211,252,0.75)', text: '#f0f9ff', anchor: '#7dd3fc', leader: 'rgba(125,211,252,0.65)' },
  divider: { fill: 'rgba(76,29,149,0.9)', stroke: 'rgba(196,181,253,0.8)', text: '#f5f3ff', anchor: '#c4b5fd', leader: 'rgba(196,181,253,0.7)' },
  handle: { fill: 'rgba(120,53,15,0.92)', stroke: 'rgba(251,191,36,0.85)', text: '#fffbeb', anchor: '#fbbf24', leader: 'rgba(251,191,36,0.7)' },
  hinge: { fill: 'rgba(124,45,18,0.92)', stroke: 'rgba(251,146,60,0.85)', text: '#fff7ed', anchor: '#fb923c', leader: 'rgba(251,146,60,0.7)' },
  rail: { fill: 'rgba(6,78,59,0.92)', stroke: 'rgba(110,231,183,0.8)', text: '#ecfdf5', anchor: '#6ee7b7', leader: 'rgba(110,231,183,0.7)' },
  plinth: { fill: 'rgba(22,78,99,0.92)', stroke: 'rgba(103,232,249,0.75)', text: '#ecfeff', anchor: '#67e8f9', leader: 'rgba(103,232,249,0.65)' },
  legs: { fill: 'rgba(22,78,99,0.92)', stroke: 'rgba(103,232,249,0.75)', text: '#ecfeff', anchor: '#67e8f9', leader: 'rgba(103,232,249,0.65)' },
  part: { fill: 'rgba(15,23,42,0.88)', stroke: 'rgba(148,163,184,0.55)', text: '#e2e8f0', anchor: '#94a3b8', leader: 'rgba(148,163,184,0.55)' },
}

const clampNumber = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value))

/**
 * Hands the live camera to the overlay beside the canvas.
 *
 * The camera object is mutated by the orbit controls on every drag, so the
 * overlay only needs the reference, not a React state copy. It projects the
 * anchors itself at ~15 fps, which keeps the labels glued to the model without
 * re-rendering the scene on every frame.
 */
function CameraBridge({ cameraRef }: { cameraRef: MutableRefObject<Camera | null> }) {
  const camera = useThree((state) => state.camera)
  useEffect(() => {
    cameraRef.current = camera
    return () => { if (cameraRef.current === camera) cameraRef.current = null }
  }, [camera, cameraRef])
  return null
}

/**
 * The annotation layer: an SVG over the canvas that draws each dimension as a
 * small box in the left or right margin, joined to its 3D anchor by a leader
 * line. The boxes are deconflicted by `placeDimensionLabels`, so they never pile
 * up, and the overlay takes no pointer events, so the orbit and part picks work
 * through it.
 */
function DimensionOverlay({
  labels, cameraRef, tx,
}: {
  labels: DimensionLabel[]
  cameraRef: MutableRefObject<Camera | null>
  tx: (key: string) => string
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const signatureRef = useRef('')
  const [layout, setLayout] = useState<DimensionLabelLayout | null>(null)
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 })

  useEffect(() => {
    let frame = 0
    let lastTick = 0
    signatureRef.current = ''
    const tick = (time: number) => {
      frame = requestAnimationFrame(tick)
      // ~15 fps: labels follow the orbit smoothly, the browser stays idle.
      if (time - lastTick < 66) return
      lastTick = time
      const host = hostRef.current
      const camera = cameraRef.current
      if (!host || !camera) return
      const width = host.clientWidth
      const height = host.clientHeight
      if (width < 40 || height < 40) return
      camera.updateMatrixWorld()
      const projected: DimensionLabelAnchor[] = []
      for (const label of labels) {
        const point = new Vector3(label.position[0], label.position[1], label.position[2]).project(camera)
        // A point behind the camera projects mirrored; keep its leader line on
        // the canvas edge instead of letting it shoot off to infinity.
        const behind = point.z < -1 || point.z > 1
        const x = (point.x * 0.5 + 0.5) * width
        const y = (-point.y * 0.5 + 0.5) * height
        projected.push({
          id: label.id, group: label.group, text: label.text,
          x: behind ? clampNumber(x, 0, width) : x,
          y: behind ? clampNumber(y, 0, height) : y,
        })
      }
      const next = placeDimensionLabels(projected, { width, height }, 14)
      const signature = `${width}x${height}:${next.labels.map((box) => (
        `${box.id}@${Math.round(box.x)},${Math.round(box.y)}`
      )).join('|')}#${next.hidden.map((label) => label.id).join(',')}`
      if (signature === signatureRef.current) return
      signatureRef.current = signature
      setCanvasSize((previous) => (
        previous.width === width && previous.height === height ? previous : { width, height }
      ))
      setLayout(next)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [labels, cameraRef])

  const hiddenCount = layout?.hidden.length ?? 0
  return (
    <div
      ref={hostRef}
      data-dimension-overlay
      data-dimension-visible-count={layout?.labels.length ?? 0}
      data-dimension-hidden-count={hiddenCount}
      style={{
        position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none',
        userSelect: 'none', WebkitUserSelect: 'none',
      }}
    >
      <svg
        data-dimension-overlay-svg
        width="100%"
        height="100%"
        viewBox={canvasSize.width && canvasSize.height ? `0 0 ${canvasSize.width} ${canvasSize.height}` : undefined}
        preserveAspectRatio="none"
        style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none' }}
      >
        {layout?.labels.map((box) => {
          const tone = DIMENSION_TONES[box.group]
          const textY = box.y + box.height / 2
          // Right-align the left-hand labels at the left margin line; start the
          // right-hand ones at the right margin line.
          const edgeX = box.side === 'left' ? box.x + box.width : box.x
          const elbowX = box.side === 'left' ? edgeX + 7 : edgeX - 7
          const textX = box.x + 5
          return (
            <g
              key={box.id}
              data-dimension-label={box.group}
              data-dimension-label-id={box.id}
              data-dimension-anchor-id={box.id}
              data-dimension-side={box.side}
            >
              <polyline
                data-dimension-leader={box.id}
                points={`${box.anchorX},${box.anchorY} ${elbowX},${textY} ${edgeX},${textY}`}
                fill="none"
                stroke={tone.leader}
                strokeWidth={1}
              />
              <circle data-dimension-anchor={box.id} cx={box.anchorX} cy={box.anchorY} r={2.4} fill={tone.anchor} />
              <rect
                data-dimension-label-box={box.id}
                x={box.x} y={box.y} width={box.width} height={box.height} rx={3.5}
                fill={tone.fill} stroke={tone.stroke} strokeWidth={1}
              />
              <text
                data-dimension-label-text={box.id}
                x={textX}
                y={textY}
                dominantBaseline="central"
                fontSize={10.5}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
                fill={tone.text}
              >
                {box.text}
              </text>
            </g>
          )
        })}
      </svg>
      {hiddenCount > 0 && (
        <div
          data-dimension-hidden-note
          data-dimension-hidden-count={hiddenCount}
          style={{
            position: 'absolute', left: 8, bottom: 6, padding: '2px 8px', borderRadius: 999,
            fontSize: 10, lineHeight: 1.35, color: '#e2e8f0',
            background: 'rgba(15,23,42,0.85)', border: '1px solid rgba(148,163,184,0.45)',
            pointerEvents: 'none',
          }}
        >
          {tx('dimension_labels_hidden').replace('{{count}}', String(hiddenCount))}
        </div>
      )}
    </div>
  )
}

/** A typed size that rebuilds on the spot but never fights the typist. */
function DimensionInput({
  value, onCommit, hook, step = 1, min = 0, disabled = false, title,
}: {
  value: number
  onCommit: (value: number) => void
  hook?: Record<string, string | number>
  step?: number
  min?: number
  disabled?: boolean
  title?: string
}) {
  const [draft, setDraft] = useState(() => String(roundDimension(value)))
  const [editing, setEditing] = useState(false)
  // A clamped rebuild (a shelf can never go below the carcass bottom) must not
  // overwrite what the shop is still typing.
  useEffect(() => {
    if (!editing) setDraft(String(roundDimension(value)))
  }, [value, editing])
  return (
    <input
      type="number"
      step={step}
      min={min}
      value={draft}
      disabled={disabled}
      title={title}
      style={{ ...panelInput, opacity: disabled ? 0.55 : 1 }}
      {...hook}
      onFocus={() => setEditing(true)}
      onBlur={() => { setEditing(false); setDraft(String(roundDimension(value))) }}
      onChange={(event) => {
        const text = event.currentTarget.value
        setDraft(text)
        const next = Number(text)
        if (Number.isFinite(next) && next >= 0) onCommit(next)
      }}
    />
  )
}

function Readout({ value, hook, suffix }: { value: number; hook?: Record<string, string | number>; suffix?: string }) {
  return (
    <span
      {...hook}
      style={{ display: 'inline-block', minWidth: 54, fontSize: 11, padding: '3px 5px', borderRadius: 4, background: 'var(--panel-raised)' }}
    >
      {formatDimension(value)}{suffix ? ` ${suffix}` : ''}
    </span>
  )
}

function PanelField({ text, children }: { text: string; children: ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 10, color: 'var(--text-dim)' }}>
      <span>{text}</span>
      {children}
    </label>
  )
}

/** The editable side of the dimension overlay: the numbers, outside the canvas. */
function DimensionPanel({
  project, dimensions, tx, onEditOptions, onEditFeature,
}: {
  project: FurnitureProject
  dimensions: FurnitureDimensions
  tx: (key: string) => string
  onEditOptions?: (patch: Partial<ProjectOptions>) => void
  onEditFeature?: (partCode: string, featureId: string, patch: Partial<FurnitureFeature>) => void
}) {
  const { options, overall, editable } = dimensions
  const canEdit = editable && Boolean(onEditOptions)
  const editOptions = (patch: Partial<ProjectOptions>) => { if (canEdit) onEditOptions?.(patch) }
  const partName = (part: DimensionPart) => tx(part.nameKey.replace('ui.', ''))
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
  const editShelf = (index: number, patch: { y?: number; x?: number; width?: number }) => {
    if (!onEditOptions) return
    onEditOptions({ shelfLayout: patchShelfLayout(project, index, patch) })
  }
  const editDivider = (index: number, x: number) => {
    if (!onEditOptions) return
    onEditOptions({ dividerLayout: patchDividerLayout(project, index, { x }) })
  }
  const editHinge = (partCode: string, featureId: string, bottom: number) => {
    const part = project.parts.find((candidate) => candidate.code === partCode)
    if (!part || !onEditFeature) return
    const top = part.assembly.position[1] + part.assembly.size[1]
    const y = clamp(top - (dimensions.pieceBottom + bottom), 0, part.height)
    onEditFeature(partCode, featureId, { y })
  }
  const editHingeEdge = (partCode: string, featureId: string, edge: number) => {
    const part = project.parts.find((candidate) => candidate.code === partCode)
    if (!part || !onEditFeature) return
    const fromLeft = part.role.endsWith('Left')
    const x = clamp(fromLeft ? edge : part.width - edge, 0, part.width)
    onEditFeature(partCode, featureId, { x })
  }
  const firstHandle = dimensions.handles[0]

  return (
    <div
      data-preview-dimension-panel
      data-preview-dimensions-panel
      style={{
        display: 'flex', flexDirection: 'column', gap: 7, padding: '8px 8px 10px',
        borderTop: '1px solid var(--border)', maxHeight: 380, overflow: 'auto',
        fontSize: 11.5,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 12 }}>{tx('dimensions_title')}</strong>
        <span style={{ fontSize: 10.5, opacity: 0.72 }}>
          {editable ? tx('dimension_edit_hint') : tx('dimension_readonly')}
        </span>
      </div>

      {/* ── Overall size ─────────────────────────────────────────────────── */}
      <div data-dimension-section="overall" style={panelSection}>
        <strong style={{ fontSize: 11.5 }}>{tx('dimension_overall')}</strong>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4, alignItems: 'flex-end' }}>
          <PanelField text={tx('dimension_width')}>
            {canEdit
              ? <DimensionInput value={options.width} hook={{ 'data-dimension-overall-width': 'true' }} onCommit={(value) => editOptions({ width: value })} />
              : <Readout value={overall.optionWidth} hook={{ 'data-dimension-overall-width': 'true' }} />}
          </PanelField>
          <PanelField text={tx('dimension_height')}>
            {canEdit
              ? <DimensionInput value={options.height} hook={{ 'data-dimension-overall-height': 'true' }} onCommit={(value) => editOptions({ height: value })} />
              : <Readout value={overall.optionHeight} hook={{ 'data-dimension-overall-height': 'true' }} />}
          </PanelField>
          <PanelField text={tx('dimension_depth')}>
            {canEdit
              ? <DimensionInput value={options.depth} hook={{ 'data-dimension-overall-depth': 'true' }} onCommit={(value) => editOptions({ depth: value })} />
              : <Readout value={overall.optionDepth} hook={{ 'data-dimension-overall-depth': 'true' }} />}
          </PanelField>
          <span style={{ fontSize: 10.5, opacity: 0.7 }}>
            {tx('dimension_measured')}: {formatDimension(overall.width)} × {formatDimension(overall.height)} × {formatDimension(overall.depth)} mm
          </span>
        </div>
      </div>

      {/* ── Plinth and legs ──────────────────────────────────────────────── */}
      <div data-dimension-section="plinth" style={panelSection}>
        <strong style={{ fontSize: 11.5 }}>{tx('dimension_plinth')} · {tx('dimension_legs')}</strong>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4, alignItems: 'flex-end' }}>
          <PanelField text={tx('dimension_plinth_height')}>
            {canEdit
              ? <DimensionInput value={dimensions.plinth.height} hook={{ 'data-dimension-plinth-height': 'true' }} onCommit={(value) => editOptions({ plinthHeight: value })} />
              : <Readout value={dimensions.plinth.height} hook={{ 'data-dimension-plinth-height': 'true' }} />}
          </PanelField>
          <PanelField text={tx('dimension_leg_height')}>
            {canEdit
              ? <DimensionInput value={dimensions.legs.height} hook={{ 'data-dimension-leg-height': 'true' }} onCommit={(value) => editOptions({ legHeight: value })} />
              : <Readout value={dimensions.legs.height} hook={{ 'data-dimension-leg-height': 'true' }} />}
          </PanelField>
          <span style={{ fontSize: 10.5, opacity: 0.7 }}>
            {tx('dimension_legs')}: {dimensions.legs.count}
          </span>
        </div>
      </div>

      {/* ── Shelves ──────────────────────────────────────────────────────── */}
      <div data-dimension-section="shelves" style={panelSection}>
        <strong style={{ fontSize: 11.5 }}>{tx('dimension_shelf')} ({dimensions.shelves.length})</strong>
        {dimensions.shelves.length === 0 && <span style={{ display: 'block', marginTop: 3, opacity: 0.65 }}>{tx('dimension_none')}</span>}
        {dimensions.shelves.map((shelf) => (
          <div key={shelf.index} data-dimension-shelf-row={shelf.index} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4, alignItems: 'flex-end' }}>
            <span style={{ minWidth: 92, fontSize: 10.5 }}>
              {tx('dimension_shelf')} {shelf.index + 1}
              {shelf.codes.length > 1 ? ` · ${shelf.codes.length}×` : ''}
            </span>
            <PanelField text={tx('dimension_shelf_y')}>
              {canEdit
                ? <DimensionInput value={shelf.y} hook={{ [`data-dimension-shelf-y-${shelf.index}`]: 'true' }} onCommit={(value) => editShelf(shelf.index, { y: value })} />
                : <Readout value={shelf.y} hook={{ [`data-dimension-shelf-y-${shelf.index}`]: 'true' }} />}
            </PanelField>
            <PanelField text={tx('dimension_shelf_x')}>
              {canEdit
                ? <DimensionInput value={shelf.x} hook={{ [`data-dimension-shelf-x-${shelf.index}`]: 'true' }} onCommit={(value) => editShelf(shelf.index, { x: value })} />
                : <Readout value={shelf.x} hook={{ [`data-dimension-shelf-x-${shelf.index}`]: 'true' }} />}
            </PanelField>
            <PanelField text={tx('dimension_shelf_width')}>
              {canEdit
                ? <DimensionInput value={shelf.width} hook={{ [`data-dimension-shelf-width-${shelf.index}`]: 'true' }} onCommit={(value) => editShelf(shelf.index, { width: value })} />
                : <Readout value={shelf.width} hook={{ [`data-dimension-shelf-width-${shelf.index}`]: 'true' }} />}
            </PanelField>
          </div>
        ))}
      </div>

      {/* ── Partitions ───────────────────────────────────────────────────── */}
      <div data-dimension-section="dividers" style={panelSection}>
        <strong style={{ fontSize: 11.5 }}>{tx('dimension_divider')} ({dimensions.dividers.length})</strong>
        {dimensions.dividers.length === 0 && <span style={{ display: 'block', marginTop: 3, opacity: 0.65 }}>{tx('dimension_none')}</span>}
        {dimensions.dividers.map((divider) => (
          <div key={divider.index} data-dimension-divider-row={divider.index} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4, alignItems: 'flex-end' }}>
            <span style={{ minWidth: 92, fontSize: 10.5 }}>{tx('dimension_divider')} {divider.index + 1}</span>
            <PanelField text={tx('dimension_divider_x')}>
              {canEdit
                ? <DimensionInput value={divider.x} hook={{ [`data-dimension-divider-x-${divider.index}`]: 'true' }} onCommit={(value) => editDivider(divider.index, value)} />
                : <Readout value={divider.x} hook={{ [`data-dimension-divider-x-${divider.index}`]: 'true' }} />}
            </PanelField>
          </div>
        ))}
      </div>

      {/* ── Rail ─────────────────────────────────────────────────────────── */}
      <div data-dimension-section="rail" style={panelSection}>
        <strong style={{ fontSize: 11.5 }}>{tx('dimension_rail')}</strong>
        {dimensions.rail ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4, alignItems: 'flex-end' }}>
            <PanelField text={tx('dimension_rail_height')}>
              {canEdit
                ? <DimensionInput value={dimensions.rail.height} hook={{ 'data-dimension-rail-height': 'true' }} onCommit={(value) => editOptions({ hangingRailHeight: value })} />
                : <Readout value={dimensions.rail.height} hook={{ 'data-dimension-rail-height': 'true' }} />}
            </PanelField>
            <PanelField text={tx('dimension_rail_depth')}>
              {canEdit
                ? <DimensionInput value={dimensions.rail.depth} hook={{ 'data-dimension-rail-depth': 'true' }} onCommit={(value) => editOptions({ hangingRailDepth: value })} />
                : <Readout value={dimensions.rail.depth} hook={{ 'data-dimension-rail-depth': 'true' }} />}
            </PanelField>
            <span style={{ fontSize: 10.5, opacity: 0.7 }}>
              Ø{formatDimension(dimensions.rail.diameter)} mm · {dimensions.rail.count} × {formatDimension(dimensions.rail.length)} mm
              {dimensions.rail.automaticHeight || dimensions.rail.automaticDepth ? ` · ${tx('dimension_auto')}` : ''}
            </span>
          </div>
        ) : (
          <span data-dimension-rail-none style={{ display: 'block', marginTop: 3, opacity: 0.65 }}>{tx('dimension_none')}</span>
        )}
      </div>

      {/* ── Handles ──────────────────────────────────────────────────────── */}
      <div
        data-dimension-section="handles"
        data-handle-count={dimensions.handles.length}
        data-handle-drawers={dimensions.handles.filter((handle) => handle.drawer).length}
        data-handle-vertical={dimensions.handles.filter((handle) => handle.orientation === 'vertical').length}
        style={panelSection}
      >
        <strong style={{ fontSize: 11.5 }}>{tx('dimension_handle')} ({dimensions.handles.length})</strong>
        {firstHandle ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4, alignItems: 'flex-end' }}>
            {/* A drawer measures its pull down from the front top, a door measures
                it up from the unit bottom: the field edits whichever one the
                first handle really uses, so the number never lies. */}
            <PanelField text={firstHandle.drawer ? tx('drawer_handle_drop') : tx('dimension_handle_offset')}>
              {canEdit
                ? <DimensionInput
                    value={firstHandle.drawer ? firstHandle.drop : firstHandle.offset}
                    hook={{ 'data-dimension-handle-offset': 'true' }}
                    onCommit={(value) => editOptions(firstHandle.drawer ? { drawerHandleDrop: value } : { handleOffset: value })}
                  />
                : <Readout value={firstHandle.drawer ? firstHandle.drop : firstHandle.offset} hook={{ 'data-dimension-handle-offset': 'true' }} />}
            </PanelField>
            {firstHandle.type === 'bar' && (
              <>
                <PanelField text={tx('dimension_handle_spacing')}>
                  {canEdit
                    ? <DimensionInput value={firstHandle.spacing} hook={{ 'data-dimension-handle-spacing': 'true' }} onCommit={(value) => editOptions({ handleSpacing: value })} />
                    : <Readout value={firstHandle.spacing} hook={{ 'data-dimension-handle-spacing': 'true' }} />}
                </PanelField>
                <PanelField text={tx('dimension_handle_length')}>
                  {canEdit
                    ? <DimensionInput value={options.handleLength} hook={{ 'data-dimension-handle-length': 'true' }} onCommit={(value) => editOptions({ handleLength: value })} />
                    : <Readout value={options.handleLength} hook={{ 'data-dimension-handle-length': 'true' }} />}
                </PanelField>
              </>
            )}
            {/* The distance across the front: which edge it is measured from and
                how far in the pull centre sits. A drawer is always centred, so
                these two fields only appear when the piece has a door — even if
                the first handle in the list belongs to a drawer. */}
            {options.doorStyle !== 'sliding' && dimensions.handles.some((handle) => !handle.drawer) && (options.handleType === 'bar' || options.handleType === 'knob' || options.handleType === 'recessed') && (
              <>
                <PanelField text={tx('handle_side')}>
                  {canEdit ? (
                    <select
                      data-handle-side
                      value={options.handleSide}
                      style={{ ...panelInput, width: 96 }}
                      onChange={(event) => editOptions({ handleSide: event.currentTarget.value as ProjectOptions['handleSide'] })}
                    >
                      <option value="auto">{tx('handle_side_auto')}</option>
                      <option value="left">{tx('handle_side_left')}</option>
                      <option value="right">{tx('handle_side_right')}</option>
                    </select>
                  ) : (
                    <span data-handle-side={options.handleSide} style={{ fontSize: 11 }}>{options.handleSide}</span>
                  )}
                </PanelField>
                <PanelField text={tx('handle_side_offset')}>
                  {canEdit
                    ? <DimensionInput
                        value={options.handleSideOffset}
                        hook={{ 'data-handle-side-offset': 'true' }}
                        title={tx('handle_side_hint')}
                        onCommit={(value) => editOptions({ handleSideOffset: value })}
                      />
                    : <Readout value={options.handleSideOffset} hook={{ 'data-handle-side-offset': 'true' }} />}
                </PanelField>
              </>
            )}
            {options.doorStyle === 'sliding' && (
              <span data-handle-sliding-note style={{ fontSize: 10.5, opacity: 0.7, maxWidth: 320 }}>
                {tx('sliding_handle_note')}
              </span>
            )}
            <span
              data-handle-orientation={firstHandle.orientation}
              data-handle-drawer={firstHandle.drawer ? 'true' : 'false'}
              style={{ fontSize: 10.5, opacity: 0.7 }}
            >
              {firstHandle.type} · {firstHandle.partCode}
            </span>
          </div>
        ) : (
          <span data-dimension-handle-none style={{ display: 'block', marginTop: 3, opacity: 0.65 }}>{tx('dimension_none')}</span>
        )}
      </div>

      {/* ── Hinges ───────────────────────────────────────────────────────── */}
      <div data-dimension-section="hinges" style={panelSection}>
        <strong style={{ fontSize: 11.5 }}>{tx('dimension_hinge')} ({dimensions.hinges.length})</strong>
        {dimensions.hinges.length === 0 && <span style={{ display: 'block', marginTop: 3, opacity: 0.65 }}>{tx('dimension_none')}</span>}
        {dimensions.hinges.map((hinge, index) => (
          <div key={`${hinge.partCode}-${hinge.featureId}`} data-dimension-hinge-row={index} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4, alignItems: 'flex-end' }}>
            <span style={{ minWidth: 92, fontSize: 10.5 }}>{tx('dimension_hinge')} {index + 1} · {hinge.partCode}</span>
            <PanelField text={tx('dimension_hinge_bottom')}>
              {canEdit && onEditFeature
                ? <DimensionInput value={hinge.bottom} hook={{ [`data-dimension-hinge-bottom-${index}`]: 'true' }} onCommit={(value) => editHinge(hinge.partCode, hinge.featureId, value)} />
                : <Readout value={hinge.bottom} hook={{ [`data-dimension-hinge-bottom-${index}`]: 'true' }} />}
            </PanelField>
            <PanelField text={tx('dimension_hinge_edge')}>
              {canEdit && onEditFeature
                ? <DimensionInput value={hinge.edge} step={0.5} hook={{ [`data-dimension-hinge-edge-${index}`]: 'true' }} onCommit={(value) => editHingeEdge(hinge.partCode, hinge.featureId, value)} />
                : <Readout value={hinge.edge} hook={{ [`data-dimension-hinge-edge-${index}`]: 'true' }} />}
            </PanelField>
          </div>
        ))}
      </div>

      {/* ── The complete bill of parts ───────────────────────────────────── */}
      <div data-dimension-section="parts" style={panelSection}>
        <strong style={{ fontSize: 11.5 }}>{tx('dimension_parts')} ({dimensions.parts.length})</strong>
        <table data-dimension-parts-table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10.5, marginTop: 4 }}>
          <thead>
            <tr>
              <th style={{ textAlign: 'left', padding: '2px 4px', borderBottom: '1px solid var(--border)' }}>{tx('project_col_code')}</th>
              <th style={{ textAlign: 'left', padding: '2px 4px', borderBottom: '1px solid var(--border)' }}>{tx('dimension_part_name')}</th>
              <th style={{ textAlign: 'left', padding: '2px 4px', borderBottom: '1px solid var(--border)' }}>{tx('dimension_part_size')}</th>
            </tr>
          </thead>
          <tbody>
            {dimensions.parts.map((part) => (
              <tr
                key={part.code}
                data-dimension-part-row="true"
                data-dimension-part-code={part.code}
                data-dimension-part-size={`${formatDimension(part.width)}×${formatDimension(part.height)}×${formatDimension(part.thickness)}`}
              >
                <td style={{ padding: '2px 4px', borderBottom: '1px solid var(--border)' }}>{part.code}</td>
                <td style={{ padding: '2px 4px', borderBottom: '1px solid var(--border)' }}>{partName(part)}</td>
                <td style={{ padding: '2px 4px', borderBottom: '1px solid var(--border)' }}>
                  {formatDimension(part.width)} × {formatDimension(part.height)} × {formatDimension(part.thickness)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default function FurnitureInspect({
  project, tx, onEditOptions, onEditFeature,
}: {
  project: FurnitureProject
  tx: (key: string) => string
  /** Rebuild the piece from a dimension edit; the project tab owns the state. */
  onEditOptions?: (patch: Partial<ProjectOptions>) => void
  /** Patch one joinery feature (a hinge cup) on the built part. */
  onEditFeature?: (partCode: string, featureId: string, patch: Partial<FurnitureFeature>) => void
}) {
  // The little 3D look follows the chosen look of the program, exactly as the
  // main viewport does: a light window shows a light canvas, and a shop-made
  // theme shows its own background instead of a fixed dark slate.
  const theme = useAppStore((state) => state.theme)
  const customTheme = useAppStore((state) => state.customTheme)
  const canvasBackdrop = theme === 'custom'
    ? customTheme.colors.viewportBg
    : theme === 'light'
      ? 'radial-gradient(circle at 50% 35%, #f7f9fb, #dfe4ea)'
      : 'radial-gradient(circle at 50% 35%, rgba(51,65,85,0.85), rgba(15,23,42,0.98))'
  const bodies = useMemo(() => [...projectBodies(project), ...projectHardwareBodies(project)], [project])
  const [hidden, setHidden] = useState<string[]>([])
  const [selected, setSelected] = useState('')
  // The shop has to check the piece it is about to build: the hinges in the
  // doors and the runners in the drawers are shown from the start, and the
  // fronts go see-through so nothing hides them. Both switches turn that off.
  const [showHardware, setShowHardware] = useState(true)
  // Off on opening: a shop wants to see the piece as it stands, with solid
  // fronts and the pulls on them. Tick it to look inside at the hidden fittings.
  const [showHiddenFittings, setShowHiddenFittings] = useState(false)
  // The dimension overlay is opt-in: the plain model stays the opening view.
  const [showDimensions, setShowDimensions] = useState(false)
  // Which categories are drawn; the dense ones start hidden so the first view
  // is readable instead of a wall of badges.
  const [dimensionGroups, setDimensionGroups] = useState<DimensionGroupFlags>(DEFAULT_DIMENSION_GROUPS)
  // A taller canvas leaves room for the two label margins beside the model.
  const [largePreview, setLargePreview] = useState(false)
  const cameraRef = useRef<Camera | null>(null)
  // A new piece must not inherit the previous one's open doors.
  useEffect(() => { setHidden([]); setSelected('') }, [project])
  useEffect(() => () => { for (const body of bodies) body.geometry.dispose() }, [bodies])
  // The filter result is kept between renders: a fresh array here made the
  // camera re-frame on every wheel turn, so zooming never took effect.
  const shown = useMemo(
    () => bodies.filter((body) => body.role === 'hardware' ? showHardware : body.role === 'hardwareHidden' ? showHiddenFittings : true),
    [bodies, showHardware, showHiddenFittings],
  )
  // The report is only needed while the overlay is visible, so a plain 3D look
  // does not pay for it.
  const dimensions = useMemo(
    () => (showDimensions ? buildFurnitureDimensions(project, tx) : null),
    [showDimensions, project, tx],
  )
  // Only the chosen categories are projected; every number is still in the
  // panel, so switching a category off never hides a value for good.
  const activeLabels = useMemo(
    () => (dimensions ? dimensions.labels.filter((label) => dimensionGroups[label.group]) : []),
    [dimensions, dimensionGroups],
  )
  const toggleDimensionGroup = (group: DimensionGroup) => {
    setDimensionGroups((previous) => ({ ...previous, [group]: !previous[group] }))
  }
  // The review lives in a scrollable dialog, so it can use much more height
  // than the old 340 px strip; the size button grows it further.
  const canvasHeight = showDimensions ? (largePreview ? 760 : 560) : (largePreview ? 640 : 460)

  const { centre, size } = useMemo(() => {
    const min = new Vector3(Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY)
    const max = new Vector3(Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY)
    for (const body of bodies) {
      body.geometry.computeBoundingBox()
      const box = body.geometry.boundingBox
      if (!box) continue
      min.min(box.min)
      max.max(box.max)
    }
    if (!Number.isFinite(min.x)) return {
      centre: [0, 0, 0] as [number, number, number],
      size: [500, 500, 500] as [number, number, number],
    }
    const middle = min.clone().add(max).multiplyScalar(0.5)
    const extent = max.clone().sub(min)
    return {
      centre: [middle.x, middle.y, middle.z] as [number, number, number],
      size: [Math.max(60, extent.x), Math.max(60, extent.y), Math.max(60, extent.z)] as [number, number, number],
    }
  }, [bodies])

  const controlsRef = useRef<OrbitControlsImpl>(null)
  const [fitTick, setFitTick] = useState(0)
  const [shotMessage, setShotMessage] = useState('')
  // The wheel and the two buttons share one rule: move the camera towards or
  // away from its target, never past the control's own near/far limits.
  const zoomBy = (factor: number) => {
    const controls = controlsRef.current
    if (!controls) return
    const offset = controls.object.position.clone().sub(controls.target)
    const distance = Math.min(controls.maxDistance, Math.max(controls.minDistance, offset.length() * factor))
    offset.setLength(distance)
    controls.object.position.copy(controls.target).add(offset)
    controls.update()
  }
  // A picture of the piece exactly as the shop has turned it: the canvas is
  // saved as a PNG through the same file dialog the main viewport uses.
  const savePicture = async () => {
    const canvas = document.querySelector('[data-preview-canvas] canvas') as HTMLCanvasElement | null
    if (!canvas) return
    try {
      // The WebGL buffer has a transparent background; paint the same dark
      // gradient the panel shows, so the customer gets a finished picture and
      // not a piece floating on white.
      const picture = document.createElement('canvas')
      picture.width = canvas.width
      picture.height = canvas.height
      const context = picture.getContext('2d')
      if (!context) return
      const gradient = context.createRadialGradient(
        picture.width / 2, picture.height * 0.35, 0,
        picture.width / 2, picture.height * 0.35, Math.max(picture.width, picture.height) * 0.72,
      )
      gradient.addColorStop(0, theme === 'custom' ? customTheme.colors.viewportBg : theme === 'light' ? '#f7f9fb' : '#334155')
      gradient.addColorStop(1, theme === 'custom' ? customTheme.colors.viewportBg : theme === 'light' ? '#dfe4ea' : '#0f172a')
      context.fillStyle = gradient
      context.fillRect(0, 0, picture.width, picture.height)
      context.drawImage(canvas, 0, 0)
      const dataUrl = picture.toDataURL('image/png')
      const result = await window.symcad?.saveScreenshot?.({
        data: dataUrl.slice(dataUrl.indexOf(',') + 1),
        suggestedName: `SymCad-${project.kind}-${new Date().toISOString().slice(0, 10)}.png`,
      })
      if (result?.canceled) return
      const savedName = result?.filePath?.split(/[\\/]/).pop() ?? ''
      setShotMessage(savedName ? `${tx('preview_image_saved')}: ${savedName}` : tx('preview_image_saved'))
    } catch {
      setShotMessage(tx('preview_image_failed'))
    }
  }

  const fronts = shown.filter((body) => isFrontRole(body.role))
  const openAll = () => setHidden(fronts.map((body) => body.key))
  const closeAll = () => setHidden([])
  const toggle = (body: ProjectBody) => {
    if (isFrontRole(body.role)) {
      setHidden((previous) => previous.includes(body.key) ? previous.filter((key) => key !== body.key) : [...previous, body.key])
    }
    setSelected(body.key)
  }
  const current = bodies.find((body) => body.key === selected)
  const info = current ? previewInfo(current, project) : null

  return (
    <div
      data-furniture-inspect
      data-preview-dimensions-on={showDimensions ? 'true' : 'false'}
      style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', background: 'var(--panel-bg)' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 8px', flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 12 }}>{tx('preview_title')}</strong>
        <span style={{ fontSize: 11, opacity: 0.72 }}>{tx('preview_hint')}</span>
      </div>
      <div
        data-preview-canvas
        data-preview-canvas-height={canvasHeight}
        style={{
          position: 'relative', height: canvasHeight, width: '100%', overflow: 'hidden',
          background: canvasBackdrop,
          transition: 'height 160ms ease',
        }}
      >
        <Canvas camera={{ fov: 38 }} dpr={[1, 1.5]} gl={{ antialias: true, preserveDrawingBuffer: true }} style={{ width: '100%', height: '100%' }}>
          <ambientLight intensity={0.9} />
          <directionalLight position={[600, 900, 700]} intensity={1.15} />
          <directionalLight position={[-500, 300, -400]} intensity={0.5} />
          <ContactShadow centre={centre} size={size} />
          <Bodies project={project} bodies={shown} hidden={hidden} selected={selected} onPick={toggle} reveal={showHiddenFittings} />
          <CameraBridge cameraRef={cameraRef} />
          <Rig centre={centre} size={size} controlsRef={controlsRef} fitTick={fitTick} />
        </Canvas>
        {showDimensions && <DimensionOverlay labels={activeLabels} cameraRef={cameraRef} tx={tx} />}
      </div>
      <div style={{ display: 'flex', gap: 6, padding: '6px 8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <button data-preview-zoom-out title={tx('preview_zoom_out')} aria-label={tx('preview_zoom_out')} style={toolButton} onClick={() => zoomBy(1.22)}>−</button>
        <button data-preview-zoom-in title={tx('preview_zoom_in')} aria-label={tx('preview_zoom_in')} style={toolButton} onClick={() => zoomBy(0.82)}>+</button>
        <button data-preview-zoom-fit title={tx('preview_zoom_fit')} aria-label={tx('preview_zoom_fit')} style={toolButton} onClick={() => setFitTick((value) => value + 1)}>⤢</button>
        <button
          data-preview-size
          data-preview-dimensions-size
          aria-pressed={largePreview}
          title={tx('dimension_larger')}
          style={{ ...toolButton, width: 'auto', padding: '0 8px', fontSize: 10.5 }}
          onClick={() => setLargePreview((value) => !value)}
        >
          {largePreview ? tx('dimension_smaller') : tx('dimension_larger')}
        </button>
        <button data-preview-save title={tx('preview_save_image')} aria-label={tx('preview_save_image')} style={{ ...toolButton, width: 'auto', padding: '0 8px' }} onClick={() => void savePicture()}>📷 {tx('preview_save_image')}</button>
        <button data-preview-open style={{ fontSize: 11, padding: '3px 7px', borderRadius: 5, border: '1px solid var(--border)', background: 'transparent', color: 'inherit', cursor: 'pointer' }} onClick={openAll}>
          {tx('preview_fronts_off')}
        </button>
        <button data-preview-close style={{ fontSize: 11, padding: '3px 7px', borderRadius: 5, border: '1px solid var(--border)', background: 'transparent', color: 'inherit', cursor: 'pointer' }} onClick={closeAll}>
          {tx('preview_fronts_on')}
        </button>
        <label style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}>
          <input data-preview-hardware type="checkbox" checked={showHardware} onChange={(event) => setShowHardware(event.target.checked)} />
          {tx('preview_hardware_show')}
        </label>
        <label style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}>
          <input data-preview-hidden type="checkbox" checked={showHiddenFittings} onChange={(event) => setShowHiddenFittings(event.target.checked)} />
          {tx('preview_hidden_show')}
        </label>
        <button
          data-preview-dimensions
          data-preview-dimensions-active={showDimensions ? 'true' : 'false'}
          aria-pressed={showDimensions}
          title={tx('dimensions_hint')}
          style={{
            fontSize: 11, padding: '3px 9px', borderRadius: 5, cursor: 'pointer', color: 'inherit',
            border: `1px solid ${showDimensions ? HIGHLIGHT : 'var(--border)'}`,
            background: showDimensions ? 'var(--accent-soft-strong)' : 'transparent',
          }}
          onClick={() => setShowDimensions((value) => !value)}
        >
          📐 {showDimensions ? tx('dimensions_hide') : tx('dimensions_show')}
        </button>
        <span data-preview-info style={{ fontSize: 11.5, opacity: info ? 0.95 : 0.65 }}>
          {info ? `${tx(info.title.replace('ui.', ''))} — ${tx(info.note.replace('ui.', ''))}` : tx('preview_none')}
        </span>
        {shotMessage && <span data-preview-shot-info style={{ fontSize: 10.5, opacity: 0.9, color: 'var(--ok)' }}>{shotMessage}</span>}
      </div>
      {showDimensions && (
        <div
          data-dimension-groups
          style={{
            display: 'flex', gap: 4, padding: '0 8px 8px', flexWrap: 'wrap', alignItems: 'center',
          }}
        >
          <span style={{ fontSize: 10.5, opacity: 0.72 }}>{tx('dimension_groups')}:</span>
          {DIMENSION_GROUPS.map((group) => {
            const active = dimensionGroups[group]
            return (
              <button
                key={group}
                data-dimension-group={group}
                data-dimension-group-active={active ? 'true' : 'false'}
                aria-pressed={active}
                title={tx(`dimension_group_${group}`)}
                style={{
                  fontSize: 10.5, padding: '2px 7px', borderRadius: 999, cursor: 'pointer', color: 'inherit',
                  border: `1px solid ${active ? HIGHLIGHT : 'var(--border)'}`,
                  background: active ? 'var(--accent-soft)' : 'transparent',
                  opacity: active ? 1 : 0.62,
                }}
                onClick={() => toggleDimensionGroup(group)}
              >
                {tx(`dimension_group_${group}`)}
              </button>
            )
          })}
          <button
            data-dimension-groups-all
            style={{ ...toolButton, width: 'auto', padding: '0 7px', fontSize: 10.5, height: 22 }}
            onClick={() => setDimensionGroups(ALL_DIMENSION_GROUPS)}
          >
            {tx('dimension_all')}
          </button>
          <button
            data-dimension-groups-none
            style={{ ...toolButton, width: 'auto', padding: '0 7px', fontSize: 10.5, height: 22 }}
            onClick={() => setDimensionGroups(NO_DIMENSION_GROUPS)}
          >
            {tx('dimension_none')}
          </button>
        </div>
      )}
      <div style={{ display: 'flex', gap: 4, padding: '0 8px 8px', flexWrap: 'wrap', maxHeight: 64, overflow: 'auto' }}>
        {shown.map((body) => (
          <button
            key={body.key}
            data-preview-part={body.key}
            title={tx(body.nameKey.replace('ui.', ''))}
            onClick={() => toggle(body)}
            style={{
              fontSize: 10.5, padding: '2px 6px', borderRadius: 999, cursor: 'pointer', color: 'inherit',
              border: `1px solid ${selected === body.key ? HIGHLIGHT : 'var(--border)'}`,
              background: selected === body.key ? 'var(--accent-soft-strong)' : 'transparent',
              opacity: hidden.includes(body.key) ? 0.45 : 1,
            }}
          >
            {tx(body.nameKey.replace('ui.', ''))}
          </button>
        ))}
      </div>
      {dimensions && (
        <DimensionPanel
          project={project}
          dimensions={dimensions}
          tx={tx}
          onEditOptions={onEditOptions}
          onEditFeature={onEditFeature}
        />
      )}
    </div>
  )
}
