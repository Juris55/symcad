import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { GizmoHelper, GizmoViewport, Html, Line, OrbitControls } from '@react-three/drei'
import { useTranslation } from 'react-i18next'
import { viewportModeKey } from '../../i18n/labels'
import { Box3, Sphere, Vector3, type Mesh as ThreeMesh } from 'three'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useAppStore, type MouseButtonName } from '../../store/useAppStore'
import { usePartStore } from '../../features/geometry/partStore'
import { useMeshStore, useToolStore, type Coord3, type ImportedMesh, type ViewKind } from '../../store/useToolStore'
import { useSolidFeatureStore, rimOffFor } from '../../store/useSolidFeatureStore'
import { useThreadStore } from '../../store/useThreadStore'
import { buildMountingPlate } from '../../features/geometry/operations'
import { materialPreset } from '../../features/geometry/materials'

const cameraAngles: Record<Exclude<ViewKind, 'fit' | 'home' | 'zoomIn' | 'zoomOut'>, [number, number]> = {
  front: [0, Math.PI / 2], back: [Math.PI, Math.PI / 2], left: [-Math.PI / 2, Math.PI / 2],
  right: [Math.PI / 2, Math.PI / 2], top: [0, 0.002], bottom: [0, Math.PI - 0.002],
  isometric: [-Math.PI / 4, Math.PI / 3.2],
}

const unitFactor: Record<string, number> = { mm: 1, cm: 10, m: 1000, in: 25.4 }
const sceneMillimetres = 25
/** Geometry units per millimetre for this mesh: generated parts keep mm geometry
 * with a 1/25 object scale, while boolean/sketch results are already in scene
 * units. Both must place a hole marker at the same world point. */
const localPerMillimetre = (mesh: ImportedMesh) =>
  Math.abs(mesh.scale[0] - 1) > 1e-6 ? 1 : 1 / sceneMillimetres

function ParametricPart() {
  const part = usePartStore((state) => state.part)
  const visible = useToolStore((state) => state.partVisible)
  const register = useToolStore((state) => state.registerSceneObject)
  const group = useMemo(() => buildMountingPlate(part), [part])
  useEffect(() => {
    if (!visible) return
    const unregister = register(group)
    return unregister
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group, visible])
  useEffect(() => () => {
    group.traverse((object) => {
      if ('geometry' in object && object.geometry instanceof THREE.BufferGeometry) {
        object.geometry.dispose()
      }
    })
  }, [group])
  if (!visible) return null
  return <primitive object={group} rotation={[0.2, -0.55, 0]} />
}

function ImportedMesh({ mesh, register, selected, onSelect }: { mesh: ImportedMesh; register: (object: THREE.Object3D) => () => void; selected: boolean; onSelect: (id: string) => void }) {
  const ref = useRef<ThreeMesh>(null)
  const rotation = mesh.rotation.map((degrees) => (degrees * Math.PI) / 180) as Coord3
  const activeMeshId = useSolidFeatureStore((state) => state.meshId)
  const preview = useSolidFeatureStore((state) => state.preview)
  const hasPickEdges = useSolidFeatureStore((state) => state.edges.length > 0)
  const featureKind = useSolidFeatureStore((state) => state.kind)
  const setHolePoint = useSolidFeatureStore((state) => state.setHolePoint)
  const holeMode = featureKind === 'hole'
  const picking = activeMeshId === mesh.id && hasPickEdges
  const edges = useSolidFeatureStore((state) => state.edges)
  const toggleSelected = useSolidFeatureStore((state) => state.toggleSelected)
  const pickedEdges = useSolidFeatureStore((state) => state.selected)
  const mouths = useSolidFeatureStore((state) => state.mouths)
  const rimOff = useSolidFeatureStore((state) => state.rimOff)
  const setRimOff = useSolidFeatureStore((state) => state.setRimOff)
  const toggleRimOff = useSolidFeatureStore((state) => state.toggleRimOff)
  const requestPreview = useSolidFeatureStore((state) => state.requestPreview)
  const setHovered = useSolidFeatureStore((state) => state.setHovered)
  // Thread command: the same bores are marked in the dialog and in the 3D view.
  const threadMeshId = useThreadStore((state) => state.meshId)
  const threadBores = useThreadStore((state) => state.bores)
  const toggleThread = useThreadStore((state) => state.toggle)
  const threadMode = threadMeshId === mesh.id
  const geometry = (picking || (holeMode && activeMeshId === mesh.id)) && preview ? preview : mesh.geometry
  useEffect(() => {
    if (!ref.current) return
    const unregister = register(ref.current)
    return unregister
  }, [register, mesh.id])
  const preset = mesh.material ? materialPreset(mesh.material) : null
  /** Edge nearest to the pointer in screen space, or null. */
  const edgeAt = (event: ThreeEvent<PointerEvent>): string | null => {
    if (!picking || !edges.length || !ref.current) return null
    // Pick in screen space, the way CAD does it: a millimetre tolerance breaks
    // down on a small inner edge of a big part, and the nearest edge in 3D can
    // sit on the far side of the solid. What the user aims at is what they see,
    // so compare the projected edge to the pointer position.
    const camera = (event as unknown as { camera?: THREE.Camera }).camera ?? null
    if (!camera) return null
    const pointer = event.nativeEvent
    // Offset coordinates are canvas-relative, so measure the canvas itself and
    // fall back to its own width/height instead of the window's.
    const canvas = pointer.target instanceof HTMLElement ? pointer.target : null
    const bounds = canvas?.getBoundingClientRect()
    const width = bounds?.width || canvas?.clientWidth || window.innerWidth
    const height = bounds?.height || canvas?.clientHeight || window.innerHeight
    const pointerX = pointer.offsetX
    const pointerY = pointer.offsetY
    ref.current.updateMatrixWorld(true)
    const project = (point: THREE.Vector3) => {
      const world = point.clone().applyMatrix4(ref.current!.matrixWorld).project(camera)
      return { x: (world.x * 0.5 + 0.5) * width, y: (-world.y * 0.5 + 0.5) * height, depth: world.z }
    }
    let best: { id: string; distance: number } | null = null
    const vertex = (point: THREE.Vector3) => project(point)
    for (const edge of edges) {
      for (let index = 0; index < edge.points.length - 1; index += 1) {
        const a = vertex(edge.points[index])
        const b = vertex(edge.points[index + 1])
        // Skip edges the camera cannot see: a hidden back edge must not win
        // over the one under the cursor.
        if (a.depth > 1 || b.depth > 1) continue
        const dx = b.x - a.x
        const dy = b.y - a.y
        const lengthSq = dx * dx + dy * dy
        const t = lengthSq > 1e-9
          ? Math.min(1, Math.max(0, ((pointerX - a.x) * dx + (pointerY - a.y) * dy) / lengthSq))
          : 0
        const distance = Math.hypot(pointerX - (a.x + dx * t), pointerY - (a.y + dy * t))
        if (!best || distance < best.distance) best = { id: edge.id, distance }
      }
    }
    // A few pixels of slack, so a thin edge is still clickable; a click in the
    // middle of a face stays neutral instead of grabbing a far-away edge.
    return best && best.distance <= 22 ? best.id : null
  }
  // While a feature dialog is open, a click picks the nearest edge.
  const applyHolePoint = (event: ThreeEvent<PointerEvent>, forcedSide?: 'top' | 'bottom') => {
    if (!ref.current) return
    const local = ref.current.worldToLocal(event.point.clone())
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    const box = mesh.geometry.boundingBox
    const centreX = box ? (box.min.x + box.max.x) / 2 : 0
    const centreZ = box ? (box.min.z + box.max.z) / 2 : 0
    const centreY = box ? (box.min.y + box.max.y) / 2 : 0
    // The clicked face normal decides whether this is a top/bottom hole or one
    // drilled into a side wall, so a click on a cylinder's curved side works.
    let side: 'top' | 'bottom' | 'left' | 'right' | 'front' | 'back' | undefined = forcedSide
    const normal = event.face?.normal
    if (!side && normal) {
      const nx = Math.abs(normal.x)
      const ny = Math.abs(normal.y)
      const nz = Math.abs(normal.z)
      if (ny >= nx && ny >= nz) side = normal.y >= 0 ? 'top' : 'bottom'
      else if (nx >= nz) side = normal.x >= 0 ? 'right' : 'left'
      else side = normal.z >= 0 ? 'front' : 'back'
    }
    setHolePoint({
      x: local.x - centreX,
      z: local.z - centreZ,
      y: local.y - centreY,
      side,
      from: side === 'bottom' ? 'bottom' : side === 'top' ? 'top' : undefined,
    })
  }
  /** Mouth row under this click: the whole counterbore plus a ring marks it. */
  const mouthAt = (event: ThreeEvent<PointerEvent>) => {
    if (!mouths.length || !ref.current) return null
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    const box = mesh.geometry.boundingBox
    if (!box) return null
    const local = ref.current.worldToLocal(event.point.clone())
    const midY = (box.min.y + box.max.y) / 2
    const normal = event.face?.normal
    // A click into a bore can hit the far face or the bore wall; then the face
    // is decided by which side the camera is on, not by the hit point — otherwise
    // clicking a hole from the bottom switched the top seat and "nothing worked".
    const camera = (event as unknown as { camera?: THREE.Camera }).camera
    const cameraY = camera ? ref.current.worldToLocal(camera.position.clone()).y : null
    const face: 'top' | 'bottom' = normal && Math.abs(normal.y) >= Math.abs(normal.x) && Math.abs(normal.y) >= Math.abs(normal.z)
      ? (normal.y >= 0 ? 'top' : 'bottom')
      : cameraY !== null
        ? (cameraY >= midY ? 'top' : 'bottom')
        : (local.y >= midY ? 'top' : 'bottom')
    let best: { mouth: (typeof mouths)[number]; distance: number } | null = null
    const perMm = localPerMillimetre(mesh)
    for (const mouth of mouths) {
      if (mouth.x === undefined || mouth.z === undefined) continue
      if ((mouth.side ?? 'top') !== face) continue
      const cx = (box.min.x + box.max.x) / 2 + mouth.x * perMm
      const cz = (box.min.z + box.max.z) / 2 + mouth.z * perMm
      const distance = Math.hypot(local.x - cx, local.z - cz)
      const reach = ((mouth.radius ?? 4) + 8) * perMm
      if (distance <= reach && (!best || distance < best.distance)) best = { mouth, distance }
    }
    return best?.mouth ?? null
  }

  /** Bore under this click in the Thread command: the hole itself or its circle. */
  const threadBoreAt = (event: ThreeEvent<PointerEvent>, forcedSide?: 'top' | 'bottom') => {
    if (!threadMode || !threadBores.length || !ref.current) return null
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    const box = mesh.geometry.boundingBox
    if (!box) return null
    const local = ref.current.worldToLocal(event.point.clone())
    const perMm = localPerMillimetre(mesh)
    const midY = (box.min.y + box.max.y) / 2
    const normal = event.face?.normal
    const camera = (event as unknown as { camera?: THREE.Camera }).camera
    const cameraY = camera ? ref.current.worldToLocal(camera.position.clone()).y : null
    const face: 'top' | 'bottom' = forcedSide
      ?? (normal && Math.abs(normal.y) >= Math.abs(normal.x) && Math.abs(normal.y) >= Math.abs(normal.z)
        ? (normal.y >= 0 ? 'top' : 'bottom')
        : cameraY !== null
          ? (cameraY >= midY ? 'top' : 'bottom')
          : (local.y >= midY ? 'top' : 'bottom'))
    let best: { bore: (typeof threadBores)[number]; distance: number } | null = null
    for (const bore of threadBores) {
      if ((bore.side ?? 'top') !== face) continue
      const cx = (box.min.x + box.max.x) / 2 + bore.x * perMm
      const cz = (box.min.z + box.max.z) / 2 + bore.z * perMm
      const distance = Math.hypot(local.x - cx, local.z - cz)
      const reach = (bore.radius + 8) * perMm
      if (distance <= reach && (!best || distance < best.distance)) best = { bore, distance }
    }
    return best?.bore ?? null
  }

  /** Scanned edge that is this mouth's rim on its own face. */
  const rimEdgeOf = (mouth: (typeof mouths)[number]): string | null => {
    if (mouth.x === undefined || mouth.z === undefined) return null
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    const box = mesh.geometry.boundingBox
    if (!box) return null
    const perMm = localPerMillimetre(mesh)
    const cx = (box.min.x + box.max.x) / 2 + mouth.x * perMm
    const cz = (box.min.z + box.max.z) / 2 + mouth.z * perMm
    const expected = (mouth.radius ?? 4) * perMm
    const midY = (box.min.y + box.max.y) / 2
    const face = mouth.side ?? 'top'
    let best: { id: string; distance: number } | null = null
    for (const edge of edges) {
      let sx = 0
      let sy = 0
      let sz = 0
      for (const point of edge.points) { sx += point.x; sy += point.y; sz += point.z }
      const count = edge.points.length
      if (!count) continue
      sx /= count; sy /= count; sz /= count
      if ((sy >= midY ? 'top' : 'bottom') !== face) continue
      let radius = 0
      for (const point of edge.points) radius += Math.hypot(point.x - sx, point.z - sz)
      radius /= count
      // Same circle size as the bore, so the outline and seats never match.
      if (Math.abs(radius - expected) > Math.max(0.04, expected * 0.35)) continue
      const distance = Math.hypot(sx - cx, sz - cz)
      if (!best || distance < best.distance) best = { id: edge.id, distance }
    }
    return best && best.distance <= 0.35 ? best.id : null
  }
  const pickEdge = (event: ThreeEvent<PointerEvent>) => {
    if (threadMode) {
      // Thread command: a click on a hole (or its yellow circle) marks exactly
      // that hole; a second click unmarks it.
      event.stopPropagation()
      const bore = threadBoreAt(event)
      if (bore) toggleThread(bore.id)
      else onSelect(mesh.id)
      return
    }
    if (holeMode && activeMeshId === mesh.id) {
      // Hole command: the click point on the solid becomes the hole centre.
      event.stopPropagation()
      applyHolePoint(event)
      return
    }
    if (!picking || !edges.length) {
      // Clicking a solid selects it, so the Properties panel and the feature
      // commands have something to work on.
      onSelect(mesh.id)
      return
    }
    event.stopPropagation()
    // Marking a hole with the mouse picks its rim AND switches that hole's seat
    // circle off: a seated mouth is cut by the seat, so an edge treatment on it
    // would be ignored and the click looked dead. Clicking the marked hole again
    // drops the rim mark; clicking a plain, unmarked hole puts its counterbore
    // back — so the same yellow circle both switches the radius off and on.
    const mouth = mouthAt(event)
    const id = (mouth ? rimEdgeOf(mouth) : null) ?? edgeAt(event)
    // Diagnostics: a click that changes nothing must be traceable.
    const trace = window as unknown as { __pickLog?: unknown[] }
    trace.__pickLog = [...(trace.__pickLog ?? []), {
      at: Date.now(),
      id: id ?? null,
      mouth: mouth?.id ?? null,
      ownerSide: mouth?.side ?? null,
    }].slice(-8)
    if (!id) return
    const owner = mouth ?? mouths.find((entry) => rimEdgeOf(entry) === id) ?? null
    const natural = edges.find((edge) => edge.id === id)
    // A cavity edge (or any concave one) is naturally treated inward: picking it
    // must not silently round it outward. The global side button overrides this
    // for edges picked after it (see the store's sideOverride).
    const naturalSide: 'inner' | 'outer' = natural && (natural.inset === true || !natural.convex) ? 'inner' : 'outer'
    if (!owner) { toggleSelected(id, naturalSide); return }
    const wasSelected = pickedEdges.includes(id)
    if (wasSelected || rimOffFor(rimOff, owner.id)) {
      // Second click on the same hole restores its counterbore and drops the rim
      // mark: the yellow circle is a plain off/on switch. (A marked-but-off hole
      // used to need a third click, so "switch on" looked broken.)
      if (wasSelected) toggleSelected(id)
      if (rimOffFor(rimOff, owner.id)) {
        toggleRimOff(owner.id)
        // Show the counterbore coming back; marking stays instant.
        requestPreview()
      }
      return
    }
    toggleSelected(id)
    setRimOff({ ...rimOff, [owner.id]: true })
  }
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
  return (
    <>
      <mesh
        ref={ref}
        geometry={geometry}
        onPointerDown={pickEdge}
        onPointerMove={(event) => { if (picking) setHovered(edgeAt(event)) }}
        onPointerLeave={() => { if (picking) setHovered(null) }}
        visible={mesh.visible}
        position={mesh.position}
        rotation={rotation}
        scale={mesh.scale}
        castShadow
      >
        <meshStandardMaterial
          color={mesh.color ?? '#9db4d0'}
          metalness={preset?.metalness ?? 0.35}
          roughness={preset?.roughness ?? 0.45}
          // A live preview keeps the part colour, so the appearance stays editable
          // while a fillet/chamfer/draft is being set up.
          emissive={selected ? '#2a6ea8' : preview && (picking || holeMode) ? '#3a3320' : '#000000'}
          emissiveIntensity={selected ? 0.35 : preview && (picking || holeMode) ? 0.5 : 0}
          side={THREE.DoubleSide}
        />
      </mesh>
    </>
  )
}

/** Yellow edge curves while a fillet/chamfer dialog picks edges. */
function SolidFeatureEdges() {
  const meshId = useSolidFeatureStore((state) => state.meshId)
  const edges = useSolidFeatureStore((state) => state.edges)
  const selected = useSolidFeatureStore((state) => state.selected)
  const hovered = useSolidFeatureStore((state) => state.hovered)
  const mesh = useMeshStore((state) => state.meshes.find((entry) => entry.id === meshId))
  if (!meshId || !edges.length || !mesh) return null
  const rotation = mesh.rotation.map((degrees) => (degrees * Math.PI) / 180) as Coord3
  return (
    <group position={mesh.position} rotation={rotation} scale={mesh.scale}>
      {edges.map((edge) => {
        const on = selected.includes(edge.id)
        const hot = hovered === edge.id
        return (
          <Line
            key={edge.id}
            points={edge.points}
            color={on ? '#ffd166' : hot ? '#9fe8ff' : '#8fa6c4'}
            lineWidth={on ? 3.4 : hot ? 2.6 : 1}
            dashed={!on && !hot}
            dashSize={0.18}
            gapSize={0.12}
            // Unpicked edges stay as faint guides: a solid yellow cage around
            // the part read as "every edge is being rounded".
            transparent
            opacity={on ? 1 : hot ? 0.95 : 0.22}
            // The guide lines must not swallow clicks: they sit exactly on the
            // solid, so an interactive line hid the part from edge picking and
            // nothing could be selected with the mouse at all.
            raycast={() => undefined}
          />
        )
      })}
    </group>
  )
}

/** Yellow rings on the hole seats: one per hole whose seat is switched on. */
function HoleRimMarker() {
  const meshId = useSolidFeatureStore((state) => state.meshId)
  const mouths = useSolidFeatureStore((state) => state.mouths)
  const hoveredMouth = useSolidFeatureStore((state) => state.hoveredMouth)
  const rims = useSolidFeatureStore((state) => state.rims)
  const rimOff = useSolidFeatureStore((state) => state.rimOff)
  const mesh = useMeshStore((state) => state.meshes.find((entry) => entry.id === meshId))
  if (!mesh || (!hoveredMouth && !mouths.some((mouth) => !rimOff[mouth.id]))) return null
  const geometry = mesh.geometry
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const box = geometry.boundingBox
  if (!box) return null
  const ring = (mouth: (typeof mouths)[number], hot: boolean, rotation: Coord3) => {
    if (!mouth || mouth.x === undefined || mouth.z === undefined) return null
    const perMm = localPerMillimetre(mesh)
    const radius = Math.max(0.01, (rims[mouth.id] ?? mouth.radius ?? 6) * perMm)
    const bottom = mouth.side === 'bottom'
    const y = (bottom ? box.min.y : box.max.y) + (bottom ? -0.18 : 0.18) * perMm
    const cx = (box.min.x + box.max.x) / 2 + mouth.x * perMm
    const cz = (box.min.z + box.max.z) / 2 + mouth.z * perMm
    const points: Array<[number, number, number]> = []
    for (let index = 0; index <= 64; index += 1) {
      const angle = (index / 64) * Math.PI * 2
      points.push([cx + Math.cos(angle) * radius, y, cz + Math.sin(angle) * radius])
    }
    return (
      <group key={`${mouth.id}-${hot ? 'hot' : 'on'}`} position={mesh.position} rotation={rotation} scale={mesh.scale}>
        {hot && (
          <mesh position={[cx, y, cz]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => undefined}>
            <circleGeometry args={[radius, 64]} />
            <meshBasicMaterial color="#ffd166" transparent opacity={0.22} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        )}
        <Line
          points={points}
          color="#ffd166"
          lineWidth={hot ? 3 : 2}
          dashed={!hot}
          dashSize={0.14}
          gapSize={0.1}
          transparent
          opacity={hot ? 0.95 : 0.75}
          raycast={() => undefined}
        />
      </group>
    )
  }
  const hovered = mouths.find((entry) => entry.id === hoveredMouth)
  const rotation = mesh.rotation.map((degrees) => (degrees * Math.PI) / 180) as Coord3
  return (
    <>
      {mouths.filter((mouth) => mouth.id !== hoveredMouth && !rimOff[mouth.id]).map((mouth) => ring(mouth, false, rotation))}
      {hovered ? ring(hovered, true, rotation) : null}
    </>
  )
}

/** Yellow rings for the Thread command: one clickable circle per bore. */
function ThreadMarkers() {
  const meshId = useThreadStore((state) => state.meshId)
  const bores = useThreadStore((state) => state.bores)
  const skipped = useThreadStore((state) => state.skipped)
  const hovered = useThreadStore((state) => state.hovered)
  const toggle = useThreadStore((state) => state.toggle)
  const setHovered = useThreadStore((state) => state.setHovered)
  const mesh = useMeshStore((state) => state.meshes.find((entry) => entry.id === meshId))
  if (!mesh || !bores.length) return null
  const geometry = mesh.geometry
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const box = geometry.boundingBox
  if (!box) return null
  const perMm = localPerMillimetre(mesh)
  const rotation = mesh.rotation.map((degrees) => (degrees * Math.PI) / 180) as Coord3
  const lift = 0.18 * perMm
  return (
    <group position={mesh.position} rotation={rotation} scale={mesh.scale}>
      {bores.map((bore) => {
        if (bore.side === 'front' || bore.side === 'back' || bore.side === 'left' || bore.side === 'right') return null
        const on = !skipped.includes(bore.id)
        const hot = hovered === bore.id
        const radius = Math.max(0.02, (bore.radius + 2) * perMm)
        const bottom = bore.side === 'bottom'
        const y = (bottom ? box.min.y - lift : box.max.y + lift)
        const cx = (box.min.x + box.max.x) / 2 + bore.x * perMm
        const cz = (box.min.z + box.max.z) / 2 + bore.z * perMm
        return (
          <mesh
            key={bore.id}
            position={[cx, y, cz]}
            rotation={[-Math.PI / 2, 0, 0]}
            renderOrder={12}
            onClick={(event) => {
              event.stopPropagation()
              toggle(bore.id)
            }}
            onPointerOver={(event) => { event.stopPropagation(); setHovered(bore.id) }}
            onPointerOut={() => setHovered(null)}
          >
            <torusGeometry args={[radius, Math.max(0.006, (hot ? 0.7 : 0.5) * perMm), 10, 48]} />
            <meshBasicMaterial
              color="#ffd166"
              transparent
              opacity={on ? (hot ? 1 : 0.95) : (hot ? 0.75 : 0.4)}
              depthTest={false}
              depthWrite={false}
            />
          </mesh>
        )
      })}
    </group>
  )
}

function ImportedMeshes({ selectedMeshId, onSelectMesh }: { selectedMeshId: string | null; onSelectMesh: (id: string) => void }) {
  const meshes = useMeshStore((state) => state.meshes)
  const register = useToolStore((state) => state.registerSceneObject)
  return <>{meshes.map((mesh) => (
    <ImportedMesh
      key={mesh.id}
      mesh={mesh}
      register={register}
      selected={selectedMeshId === mesh.id}
      onSelect={onSelectMesh}
    />
  ))}</>
}

function MeasureOverlay({ unit }: { unit: string }) {
  const { t } = useTranslation()
  const points = useToolStore((state) => state.measurePoints)
  const distance = useToolStore((state) => state.measureDistance)
  const angle = useToolStore((state) => state.measureAngle)
  const radius = useToolStore((state) => state.measureRadius)
  const mode = useToolStore((state) => state.measureMode)
  const decimals = useAppStore((state) => state.decimals)
  const angleDecimals = useAppStore((state) => state.angleDecimals)
  if (!points.length) return null
  const vectors = points.map((point) => new Vector3(...point))

  if (mode === 'angle') {
    const label = points.length < 2
      ? t('app.pickSecondPoint')
      : points.length < 3 ? t('ui.measure_pick_third') : `${(angle ?? 0).toFixed(angleDecimals)}°`
    return <>
      {vectors.length > 1 && <Line points={[vectors[0], vectors[1]]} color="#ffd166" lineWidth={2.5} />}
      {vectors.length > 2 && <Line points={[vectors[1], vectors[2]]} color="#ffd166" lineWidth={2.5} />}
      {vectors.map((vector, index) => <mesh key={index} position={vector}><sphereGeometry args={[0.13, 12, 12]} /><meshBasicMaterial color="#ffd166" /></mesh>)}
      <Html position={vectors[Math.min(1, vectors.length - 1)]} center zIndexRange={[60, 0]}>
        <div className="measure-badge">{label}</div>
      </Html>
    </>
  }

  if (mode === 'radius') {
    const toUnit = (value: number) => (value * sceneMillimetres) / (unitFactor[unit] || 1)
    const label = points.length < 2
      ? t('app.pickSecondPoint')
      : points.length < 3 ? t('ui.measure_pick_third')
        : radius === null || radius === 0
          ? t('ui.measure_pick_third')
          : `R ${toUnit(radius).toFixed(decimals)} ${unit} · Ø ${toUnit(radius * 2).toFixed(decimals)} ${unit}`
    return <>
      {vectors.length > 1 && <Line points={[vectors[0], vectors[1]]} color="#ffd166" lineWidth={2.5} />}
      {vectors.length > 2 && <Line points={[vectors[1], vectors[2]]} color="#ffd166" lineWidth={2.5} />}
      {vectors.length > 2 && <Line points={[vectors[2], vectors[0]]} color="#ffd166" lineWidth={2.5} />}
      {vectors.map((vector, index) => <mesh key={index} position={vector}><sphereGeometry args={[0.13, 12, 12]} /><meshBasicMaterial color="#ffd166" /></mesh>)}
      <Html position={vectors[Math.min(1, vectors.length - 1)]} center zIndexRange={[60, 0]}>
        <div className="measure-badge">{label}</div>
      </Html>
    </>
  }

  const first = vectors[0]
  const second = vectors.length > 1 ? vectors[1] : first
  const label = distance === null
    ? t('app.pickSecondPoint')
    : `${((distance * sceneMillimetres) / (unitFactor[unit] || 1)).toFixed(decimals)} ${unit}`
  return <>
    <Line points={[first, second]} color="#ffd166" lineWidth={2.5} />
    <mesh position={first}><sphereGeometry args={[0.13, 12, 12]} /><meshBasicMaterial color="#ffd166" /></mesh>
    {vectors.length > 1 && <mesh position={second}><sphereGeometry args={[0.13, 12, 12]} /><meshBasicMaterial color="#ffd166" /></mesh>}
    <Html position={first.clone().add(second).multiplyScalar(0.5)} center zIndexRange={[60, 0]}>
      <div className="measure-badge">{label}</div>
    </Html>
  </>
}

function ReferenceOverlay() {
  const { t } = useTranslation()
  const image = useToolStore((state) => state.referenceImage)
  const opacity = useToolStore((state) => state.referenceOpacity)
  const scale = useToolStore((state) => state.referenceScale)
  const visible = useToolStore((state) => state.referenceVisible)
  const setOpacity = useToolStore((state) => state.setReferenceOpacity)
  const setScale = useToolStore((state) => state.setReferenceScale)
  const toggle = useToolStore((state) => state.toggleReference)
  const setImage = useToolStore((state) => state.setReferenceImage)
  if (!image) return null
  return (
    <>
      {visible && (
        <img
          className="reference-image"
          src={image}
          alt=""
          draggable={false}
          style={{ opacity, transform: `translate(-50%, -50%) scale(${scale})` }}
        />
      )}
      <div className="reference-controls">
        <strong>{t('ui.reference_image')}</strong>
        <label>{t('ui.reference_opacity')}
          <input type="range" min={0.05} max={1} step={0.05} value={opacity} onChange={(event) => setOpacity(Number(event.currentTarget.value))} />
        </label>
        <label>{t('ui.reference_scale')}
          <input type="range" min={0.2} max={3} step={0.05} value={scale} onChange={(event) => setScale(Number(event.currentTarget.value))} />
        </label>
        <div className="reference-actions">
          <button type="button" onClick={toggle}>{visible ? t('ui.reference_hide') : t('ui.reference_show')}</button>
          <button type="button" className="danger" onClick={() => setImage(null)}>{t('ui.reference_remove')}</button>
        </div>
      </div>
    </>
  )
}

function SectionPlane() {  const enabled = useAppStore((state) => state.sectionEnabled)
  const offset = useAppStore((state) => state.sectionOffset)
  const { gl } = useThree()
  useEffect(() => {
    gl.localClippingEnabled = true
    gl.clippingPlanes = enabled
      ? [new THREE.Plane(new THREE.Vector3(0, -1, 0), offset / sceneMillimetres)]
      : []
  }, [gl, enabled, offset])
  return null
}

function FpsReporter() {
  const setFps = useToolStore((state) => state.setFps)
  const frames = useRef(0)
  const last = useRef(0)
  useFrame(() => {
    frames.current += 1
    const now = performance.now()
    if (last.current === 0) { last.current = now; return }
    if (now - last.current >= 800) {
      setFps(Math.round((frames.current * 1000) / (now - last.current)))
      frames.current = 0
      last.current = now
    }
  })
  return null
}

function mouseButtonMap(orbit: MouseButtonName, pan: MouseButtonName) {
  const code = (action: 'orbit' | 'pan' | 'dolly') =>
    action === 'orbit' ? THREE.MOUSE.ROTATE : action === 'pan' ? THREE.MOUSE.PAN : THREE.MOUSE.DOLLY
  if (orbit === pan) {
    return { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
  }
  const remaining = (['left', 'middle', 'right'] as MouseButtonName[]).find((button) => button !== orbit && button !== pan) ?? 'middle'
  const actions: Record<MouseButtonName, 'orbit' | 'pan' | 'dolly'> = { left: 'dolly', middle: 'dolly', right: 'dolly' }
  actions[orbit] = 'orbit'
  actions[pan] = 'pan'
  actions[remaining] = 'dolly'
  return { LEFT: code(actions.left), MIDDLE: code(actions.middle), RIGHT: code(actions.right) }
}

/**
 * The build grid sits just below the part. From underneath, its lines pass in
 * front of the bottom face and read as a semi-transparent part, so the floor
 * is hidden once the camera drops below it.
 */
function GroundGrid({ divisions }: { divisions: number }) {
  const ref = useRef<THREE.GridHelper>(null)
  useFrame(({ camera }) => {
    if (ref.current) ref.current.visible = camera.position.y > -0.35
  })
  return <gridHelper ref={ref} args={[20, divisions, '#414850', '#292e35']} position={[0, -0.4, 0]} />
}

function Scene({ selectedMeshId, onSelectMesh }: { selectedMeshId: string | null; onSelectMesh: (id: string) => void }) {
  const unit = useAppStore((state) => state.measurementUnit)
  const viewRequest = useToolStore((state) => state.viewRequest)
  const tool = useToolStore((state) => state.tool)
  const setCoords = useToolStore((state) => state.setCoords)
  const addMeasurePoint = useToolStore((state) => state.addMeasurePoint)
  const viewportMode = useToolStore((state) => state.viewportMode)
  const sceneObjects = useToolStore((state) => state.sceneObjects)
  const zoomDirection = useAppStore((state) => state.zoomDirection)
  const zoomToCursor = useAppStore((state) => state.zoomToCursor)
  const orbitSensitivity = useAppStore((state) => state.orbitSensitivity)
  const orbitButton = useAppStore((state) => state.orbitButton)
  const panButton = useAppStore((state) => state.panButton)
  const { camera } = useThree()
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const handledView = useRef(0)

  // Large assemblies (trucks, 6 m castings) sit far beyond the default 2000 mm
  // far plane. Force a roomy projection once, independent of Canvas defaults.
  useEffect(() => {
    const perspective = camera as THREE.PerspectiveCamera
    perspective.near = 0.1
    perspective.far = 100000
    perspective.updateProjectionMatrix()
  }, [camera])

  useEffect(() => {
    // When the scene gains a mesh after the last fit request, let the fit effect
    // run again so a freshly inserted part is actually framed. This was why
    // large imports (trucks, 6 m castings) sometimes opened to a blank view.
    if (viewRequest?.kind === 'fit') handledView.current = 0
    for (const object of sceneObjects) {
      object.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return
        const material = child.material as THREE.MeshStandardMaterial | undefined
        if (!material) return
        material.wireframe = viewportMode === 'wireframe'
        const ghost = viewportMode === 'ghost'
        material.transparent = ghost
        material.opacity = ghost ? 0.45 : 1
        material.needsUpdate = false
      })
    }
  }, [sceneObjects, viewportMode, viewRequest])

  useEffect(() => {
    if (!viewRequest || viewRequest.n === handledView.current || !controlsRef.current) return
    handledView.current = viewRequest.n
    const impl = controlsRef.current
    if (viewRequest.kind === 'fit') {
      const box = new Box3()
      for (const object of sceneObjects) box.expandByObject(object)
      if (box.isEmpty()) return
      const center = box.getCenter(new Vector3())
      const sphere = box.getBoundingSphere(new Sphere())
      const fov = (camera as THREE.PerspectiveCamera).fov
      // A fit distance much smaller than the part itself would put the camera
      // inside the solid (blank view); keep at least 2.6 radii of clearance.
      const fitDistance = Math.max(1.4, (sphere.radius / Math.sin((fov * Math.PI) / 360)) * 1.15, sphere.radius * 2.6)
      let direction = camera.position.clone().sub(impl.target).normalize()
      // A nearly vertical view direction makes lookAt degenerate (up parallel
      // to the view), which rendered a blank viewport. Fall back to an
      // isometric direction instead of trusting it.
      if (!Number.isFinite(direction.x) || !Number.isFinite(direction.y) || !Number.isFinite(direction.z) || Math.abs(direction.y) > 0.94) {
        direction = new Vector3(0.72, 0.62, 0.9).normalize()
      }
      camera.position.copy(center.clone().add(direction.multiplyScalar(fitDistance)))
      impl.target.copy(center)
      impl.update()
      return
    }
    if (viewRequest.kind === 'zoomIn' || viewRequest.kind === 'zoomOut') {
      const direction = camera.position.clone().sub(impl.target)
      const factor = viewRequest.kind === 'zoomIn' ? 0.8 : 1.25
      camera.position.copy(impl.target.clone().add(direction.multiplyScalar(factor)))
      impl.update()
      return
    }
    if (viewRequest.kind === 'home') {
      camera.position.set(7, 5.4, 8)
      impl.target.set(0, 0.4, 0)
    } else {
      const [azimuth, polar] = cameraAngles[viewRequest.kind]
      // Centre the standard view on the part itself: the view used to stare at
      // the fixed point (0, 0.4, 0), so a part parked anywhere else ended up
      // half off-screen in the XY/XZ/YZ views. Keep the exact direction of the
      // standard view but use the part's bbox centre and its fit distance.
      const box = new Box3()
      for (const object of sceneObjects) box.expandByObject(object)
      const sphere = box.isEmpty() ? null : box.getBoundingSphere(new Sphere())
      const fov = (camera as THREE.PerspectiveCamera).fov
      const radius = !sphere
        ? Math.max(6, camera.position.distanceTo(impl.target))
        : Math.max(1.4, (sphere.radius / Math.sin((fov * Math.PI) / 360)) * 1.15, sphere.radius * 2.6)
      const center = sphere ? box.getCenter(new Vector3()) : new Vector3(0, 0.4, 0)
      // Keep the true view direction: clamping the height to a positive value
      // folded the bottom view back above the part, so it showed a close-up of
      // the top instead of the underside. `radius` already clears the part.
      camera.position.set(
        radius * Math.sin(polar) * Math.sin(azimuth),
        radius * Math.cos(polar),
        radius * Math.sin(polar) * Math.cos(azimuth),
      ).add(center)
      impl.target.copy(center)
    }
    impl.update()
  }, [viewRequest, camera, sceneObjects])

  const pick = (event: ThreeEvent<PointerEvent>) => {
    if (tool !== 'measure') return
    event.stopPropagation()
    addMeasurePoint([event.point.x, event.point.y, event.point.z])
  }

  const reportCoords = (event: ThreeEvent<PointerEvent>) => {
    setCoords([event.point.x, event.point.y, event.point.z])
  }

  const mouseButtons = useMemo(() => mouseButtonMap(orbitButton, panButton), [orbitButton, panButton])

  return <>
    {/* Invisible ground plane for pointer coordinates and measure picks */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]} visible={false} onPointerMove={reportCoords} onPointerDown={pick}>
      <planeGeometry args={[240, 240]} />
    </mesh>
    <group onPointerDown={pick}>
      <ParametricPart />
      <ImportedMeshes selectedMeshId={selectedMeshId} onSelectMesh={onSelectMesh} />
      <SolidFeatureEdges />
      <HoleRimMarker />
      <ThreadMarkers />
    </group>
    <MeasureOverlay unit={unit} />
    <SectionPlane />
    <FpsReporter />
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={0.4}
      // Large castings (Ø210 housing, 160 mm enclosures) need a roomy cap;
      // 90 mm used to leave the camera inside any part bigger than a bolt.
      maxDistance={20000}
      rotateSpeed={0.85 * orbitSensitivity}
      zoomSpeed={zoomDirection === 'reverse' ? -1.2 : 1.2}
      zoomToCursor={zoomToCursor}
      mouseButtons={mouseButtons}
    />
  </>
}

const themeBackgrounds: Record<'dark' | 'light', string> = { dark: '#13161a', light: '#e7ebef' }
const backgroundOverrides: Record<string, string> = { graphite: '#15181c', slate: '#1b2530', light: '#e9edf2' }

export default function Viewport({ selectedMeshId = null, onSelectMesh = () => undefined }: { selectedMeshId?: string | null; onSelectMesh?: (id: string) => void }) {
  const { t } = useTranslation()
  const theme = useAppStore((state) => state.theme)
  const customTheme = useAppStore((state) => state.customTheme)
  const gridVisible = useAppStore((state) => state.gridVisible)
  const axesVisible = useAppStore((state) => state.axesVisible)
  const gizmoVisible = useAppStore((state) => state.gizmoVisible)
  const viewCubeVisible = useAppStore((state) => state.viewCubeVisible)
  const groundShadow = useAppStore((state) => state.groundShadow)
  const graphicsQuality = useAppStore((state) => state.graphicsQuality)
  const antialias = useAppStore((state) => state.antialias)
  const gridSpacing = useAppStore((state) => state.gridSpacing)
  const viewportBackground = useAppStore((state) => state.viewportBackground)
  const measurementUnit = useAppStore((state) => state.measurementUnit)
  const setViewportCanvas = useToolStore((state) => state.setViewportCanvas)
  const tool = useToolStore((state) => state.tool)
  const measureMode = useToolStore((state) => state.measureMode)
  const viewportMode = useToolStore((state) => state.viewportMode)
  const background = viewportBackground !== 'theme' && backgroundOverrides[viewportBackground]
    ? backgroundOverrides[viewportBackground]
    : theme === 'custom' ? customTheme.colors.viewportBg : themeBackgrounds[theme === 'light' ? 'light' : 'dark']
  const dpr: [number, number] = graphicsQuality === 'fastest' ? [0.6, 1] : graphicsQuality === 'quality' ? [1, 2] : [1, 1.6]
  const gridStep = Math.max(0.08, gridSpacing / sceneMillimetres)
  const gridDivisions = Math.min(160, Math.max(8, Math.round(20 / gridStep)))
  const hint = tool !== 'measure'
    ? t('app.viewportHint')
    : measureMode === 'angle'
      ? t('ui.measure_angle_hint')
      : measureMode === 'radius' ? t('ui.measure_radius_hint') : t('app.measureHint')
  // A lost WebGL context (for example after many instances shared the GPU) can
  // be recovered without restarting the app.
  const [viewportKey, setViewportKey] = useState(0)
  // The canvas can mount while the flex workspace still measures 0, leaving it
  // at three.js' default 300×150 and showing the WebGL fallback even though the
  // GPU is fine. Nudge the renderer only while the canvas is still unsized, and
  // stop as soon as it has a real size (a resize event also closes the menu).
  const canvasNudges = useRef(0)
  useEffect(() => {
    const bump = () => {
      if (canvasNudges.current >= 3) return
      const canvas = document.querySelector<HTMLCanvasElement>('.viewport canvas')
      if (!canvas) return
      const rect = canvas.getBoundingClientRect()
      if (rect.width > 320 && rect.height > 170) return
      canvasNudges.current += 1
      window.dispatchEvent(new Event('resize'))
    }
    const timers = [60, 300, 900].map((delay) => window.setTimeout(bump, delay))
    return () => { for (const timer of timers) window.clearTimeout(timer) }
  }, [viewportKey])


  return (
    <section className={`viewport${tool !== 'orbit' ? ' tool-measure' : ''}`} aria-label="3D viewport">
      <div className="viewport-topline">
        <span className="viewport-mode">
          <i />
          {tool === 'measure'
            ? `${t('app.measureTool')} · ${measureMode === 'angle' ? t('ui.measure_angle_mode') : t('ui.measure_distance_mode')}`
            : t('app.solidMode')} · {t(viewportModeKey(viewportMode))}
        </span>
        <span>{measurementUnit} · 1:1</span>
      </div>
      <Canvas
        key={`viewport-${viewportKey}`}
        camera={{ position: [7, 5.4, 8], fov: 38, near: 0.1, far: 100000 }}
        shadows={groundShadow}
        dpr={dpr}
        gl={{ preserveDrawingBuffer: true, antialias: antialias && graphicsQuality !== 'fastest' }}
        onCreated={({ gl }) => setViewportCanvas(gl.domElement)}
        fallback={(
          <div className="viewport-fallback">
            <strong>{t('app.error')}</strong>
            <span>{t('ui.viewport_webgl')}</span>
            <button type="button" className="viewport-retry" onClick={() => setViewportKey((value) => value + 1)}>
              {t('ui.viewport_retry', { defaultValue: 'Retry' })}
            </button>
          </div>
        )}
      >
        <color attach="background" args={[background]} />
        <ambientLight intensity={1.15} />
        <directionalLight position={[6, 8, 5]} intensity={groundShadow ? 3 : 2.2} castShadow={groundShadow} />
        <directionalLight position={[-5, 3, -4]} intensity={1.1} color="#7e9bbd" />
        {/* A weak fill from below: the two lights above leave the underside in
            shadow, so seats cut on the bottom face were nearly invisible. */}
        <directionalLight position={[0, -6, 3]} intensity={0.85} color="#9fb3c8" />
        {gridVisible && <GroundGrid divisions={gridDivisions} />}
        {axesVisible && <axesHelper args={[2.2]} position={[-4.6, -0.38, -4.6]} />}
        {gizmoVisible && <GizmoHelper alignment="bottom-right" margin={[64, 64]}><GizmoViewport axisColors={['#ec7676', '#7dd6a7', '#76a9ec']} labelColor="white" /></GizmoHelper>}
        <Scene selectedMeshId={selectedMeshId} onSelectMesh={onSelectMesh} />
      </Canvas>
      <ReferenceOverlay />
      {viewCubeVisible && <div className="viewport-cube"><span>{t('app.viewCube')}</span><strong>{t('app.front').slice(0, 1)}</strong><small>{t('app.home')}</small></div>}
      <div className="viewport-compass"><span className="compass-n">Z</span><div /><span className="compass-x">X</span></div>
      <div className="viewport-bottomline"><span className="viewport-hint">{hint}</span></div>
    </section>
  )
}




