import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber'
import { Edges, OrbitControls } from '@react-three/drei'
import { useEffect, useMemo, useRef, useState } from 'react'
import { DoubleSide, Vector3, type PerspectiveCamera } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import type { FurnitureProject } from '../../features/manufacturing/furnitureProjects'
import { projectBodies, projectHardwareBodies, type ProjectBody } from '../../features/manufacturing/furnitureProjectGeometry'
import { bodyColor, isFrontRole, previewInfo } from '../../features/manufacturing/furniturePreview'

/**
 * The little 3D look inside the project dialog.
 *
 * A shop should not have to guess whether that new wardrobe has a rail or just
 * four shelves: every panel is its own body here, so a click on a front opens
 * the piece and a click on a shelf says whether it comes out. The same bodies
 * feed the library thumbnails.
 */

const HIGHLIGHT = '#38bdf8'
/** Amber for the fittings that sit inside the panels. */
const HIDDEN_FITTING = '#f59e0b'

/**
 * Frame the piece from the front right. Fitting the projected width and height
 * instead of the bounding sphere keeps a wide kitchen run from shrinking to a
 * thin strip in the middle of the canvas.
 */
function Rig({ centre, size }: { centre: [number, number, number]; size: [number, number, number] }) {
  const controls = useRef<OrbitControlsImpl>(null)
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
    if (controls.current) {
      controls.current.target.set(centre[0], centre[1], centre[2])
      controls.current.update()
    }
  }, [camera, canvas.height, canvas.width, centre, size])
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.12}
      enablePan={false}
      minDistance={Math.max(120, Math.max(...size) * 0.4)}
      maxDistance={Math.max(1200, Math.max(...size) * 8)}
    />
  )
}

interface SceneProps {
  bodies: ProjectBody[]
  hidden: string[]
  selected: string
  onPick: (body: ProjectBody) => void
  /** The hidden fittings are being shown, so the panels go see-through. */
  reveal: boolean
}

function Bodies({ bodies, hidden, selected, onPick, reveal }: SceneProps) {
  return (
    <>
      {bodies.map((body) => {
        if (hidden.includes(body.key)) return null
        const fitting = body.role === 'hardware' || body.role === 'hardwareHidden'
        const colour = selected === body.key ? HIGHLIGHT : body.role === 'hardwareHidden' ? HIDDEN_FITTING : bodyColor(body.role, body.material)
        const metal = body.role === 'rail' || body.role === 'profile' || fitting || body.material === 'aluminium'
        const glass = body.material === 'glass' || body.material === 'mirror'
        // A hinge cup lives inside the door: it only makes sense to look at the
        // hidden fittings when the panels stop hiding them.
        const seeThrough = reveal && !fitting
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
              roughness={metal ? 0.3 : glass ? 0.1 : 0.62}
              metalness={metal ? 0.4 : glass ? 0.15 : 0.04}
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

export default function FurnitureInspect({ project, tx }: { project: FurnitureProject; tx: (key: string) => string }) {
  const bodies = useMemo(() => [...projectBodies(project), ...projectHardwareBodies(project)], [project])
  const [hidden, setHidden] = useState<string[]>([])
  const [selected, setSelected] = useState('')
  // Both settings start on the shop's everyday view: the fittings it can see,
  // with the hidden ones one click away.
  const [showHardware, setShowHardware] = useState(true)
  const [showHiddenFittings, setShowHiddenFittings] = useState(false)
  // A new piece must not inherit the previous one's open doors.
  useEffect(() => { setHidden([]); setSelected('') }, [project])
  useEffect(() => () => { for (const body of bodies) body.geometry.dispose() }, [bodies])
  const shown = bodies.filter((body) => body.role === 'hardware' ? showHardware : body.role === 'hardwareHidden' ? showHiddenFittings : true)

  const { centre, size } = useMemo(() => {
    const min = new Vector3(Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY)
    const max = new Vector3(Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY)
    for (const body of shown) {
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
  }, [shown])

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
    <div data-furniture-inspect style={{ border: '1px solid rgba(148,163,184,0.28)', borderRadius: 8, overflow: 'hidden', background: 'rgba(15,23,42,0.45)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 8px', flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 12 }}>{tx('preview_title')}</strong>
        <span style={{ fontSize: 11, opacity: 0.72 }}>{tx('preview_hint')}</span>
      </div>
      <div data-preview-canvas style={{ height: 340, width: '100%', background: 'radial-gradient(circle at 50% 35%, rgba(51,65,85,0.85), rgba(15,23,42,0.98))' }}>
        <Canvas camera={{ fov: 38 }} dpr={[1, 1.5]} gl={{ antialias: true }} style={{ width: '100%', height: '100%' }}>
          <ambientLight intensity={0.9} />
          <directionalLight position={[600, 900, 700]} intensity={1.15} />
          <directionalLight position={[-500, 300, -400]} intensity={0.5} />
          <ContactShadow centre={centre} size={size} />
          <Bodies bodies={shown} hidden={hidden} selected={selected} onPick={toggle} reveal={showHiddenFittings} />
          <Rig centre={centre} size={size} />
        </Canvas>
      </div>
      <div style={{ display: 'flex', gap: 6, padding: '6px 8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <button data-preview-open style={{ fontSize: 11, padding: '3px 7px', borderRadius: 5, border: '1px solid rgba(148,163,184,0.4)', background: 'transparent', color: 'inherit', cursor: 'pointer' }} onClick={openAll}>
          {tx('preview_fronts_off')}
        </button>
        <button data-preview-close style={{ fontSize: 11, padding: '3px 7px', borderRadius: 5, border: '1px solid rgba(148,163,184,0.4)', background: 'transparent', color: 'inherit', cursor: 'pointer' }} onClick={closeAll}>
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
        <span data-preview-info style={{ fontSize: 11.5, opacity: info ? 0.95 : 0.65 }}>
          {info ? `${tx(info.title.replace('ui.', ''))} — ${tx(info.note.replace('ui.', ''))}` : tx('preview_none')}
        </span>
      </div>
      <div style={{ display: 'flex', gap: 4, padding: '0 8px 8px', flexWrap: 'wrap', maxHeight: 64, overflow: 'auto' }}>
        {shown.map((body) => (
          <button
            key={body.key}
            data-preview-part={body.key}
            title={tx(body.nameKey.replace('ui.', ''))}
            onClick={() => toggle(body)}
            style={{
              fontSize: 10.5, padding: '2px 6px', borderRadius: 999, cursor: 'pointer', color: 'inherit',
              border: `1px solid ${selected === body.key ? HIGHLIGHT : 'rgba(148,163,184,0.32)'}`,
              background: selected === body.key ? 'rgba(56,189,248,0.22)' : 'transparent',
              opacity: hidden.includes(body.key) ? 0.45 : 1,
            }}
          >
            {tx(body.nameKey.replace('ui.', ''))}
          </button>
        ))}
      </div>
    </div>
  )
}
