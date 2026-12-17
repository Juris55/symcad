import type { FurnitureLibraryEntry } from './furnitureLibrary'
import type { FurnitureProject, ProjectPart } from './furnitureProjects'
import { railSpecs } from './furnitureProjects'
import { hardwareBoxes, profileRailBoxes } from './furnitureProjectGeometry'
import { materialColor } from './materials'
import { normalizeWoodColor, partWoodColor, woodColorMode } from './furnitureColors'

/**
 * Small pictures and plain-language notes for a finished piece.
 *
 * The library rows are useless as a wall of names, so every piece gets an
 * isometric drawing built from its own part boxes: the same sizes the shop
 * machines, seen from the front right. The drawing is used twice — as the
 * library thumbnail and, in the project tab, as a quick look at what was just
 * created.
 *
 * Panels are coloured by the material they are cut from, so a white melamine
 * carcass with oak fronts reads as exactly that instead of one beige block.
 */
export type PreviewGroup = 'carcass' | 'front' | 'worktop' | 'plinth' | 'metal'

export function partGroup(role: string): PreviewGroup {
  if (role === 'doorLeft' || role === 'doorRight' || role === 'upperDoorLeft' || role === 'upperDoorRight'
    || role === 'drawerFront' || role === 'doorFrame') return 'front'
  if (role === 'worktop' || role === 'seat' || role === 'backrest' || role === 'lid' || role === 'slat'
    || role === 'headboard' || role === 'footboard' || role === 'bedRail' || role === 'boxFront' || role === 'boxBack') return 'worktop'
  if (role === 'plinth') return 'plinth'
  if (role === 'rail' || role === 'profile' || role === 'hardware' || role === 'hardwareHidden') return 'metal'
  return 'carcass'
}

export const GROUP_COLORS: Record<PreviewGroup, string> = {
  carcass: '#e6dfd3',
  front: '#d8dde3',
  worktop: '#9f968b',
  plinth: '#c9c0b3',
  metal: '#c3ccd6',
}

/** Lighten (positive) or darken (negative) a hex colour by `amount` 0…1. */
export function shadeColor(hex: string, amount: number): string {
  const value = hex.replace('#', '')
  const channels = [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16))
  const target = amount >= 0 ? 255 : 0
  const weight = Math.min(1, Math.abs(amount))
  const blended = channels.map((channel) => Math.round(channel + (target - channel) * weight))
  return `#${blended.map((channel) => Math.min(255, Math.max(0, channel)).toString(16).padStart(2, '0')).join('')}`
}

/** Black plastic: the adjustable kitchen leg and the plinth corner clip. */
export const PLASTIC_COLOR = '#23272e'

/**
 * The colour a machined part shows in 3D and in the isometric drawing: its own
 * material, with the front and plinth a step away from the carcass so the panel
 * joints stay readable even when every part is the same white chipboard.
 */
export function bodyColor(role: string, material: string): string {
  // A bought plastic fitting keeps the maker's black, whatever the panels are.
  if (material === 'plastic') return PLASTIC_COLOR
  const base = materialColor(material, GROUP_COLORS.carcass)
  const group = partGroup(role)
  if (group === 'front') return shadeColor(base, 0.08)
  if (group === 'plinth') return shadeColor(base, -0.22)
  if (group === 'worktop') return shadeColor(base, -0.05)
  if (group === 'metal') return GROUP_COLORS.metal
  if (role === 'back' || role === 'upperBack') return shadeColor(base, -0.12)
  return base
}

export function partColor(part: ProjectPart, project?: FurnitureProject): string {
  if (project) {
    const chosen = partWoodColor(project.options, part)
    if (chosen) return chosen
  }
  return bodyColor(part.role, part.material)
}

/** The colour of one body in the 3D review, honouring wood colour overrides. */
export function previewBodyColor(project: FurnitureProject, body: { key: string; role: string; material: string }): string {
  const chosen = partWoodColor(project.options, { code: body.key, material: body.material })
  return chosen ?? bodyColor(body.role, body.material)
}

/** The colours the assembled view uses for its five merged bodies. */
export function projectGroupStyle(project: FurnitureProject): Record<PreviewGroup, { color: string; material: string }> {
  const carcass = materialColor(project.options.material, GROUP_COLORS.carcass)
  const front = materialColor(project.options.doorMaterial || project.options.material, GROUP_COLORS.front)
  const worktop = materialColor(project.options.worktopMaterial, GROUP_COLORS.worktop)
  // One chosen colour paints every wooden group; metal stays metal.
  const single = woodColorMode(project.options) === 'single'
    ? normalizeWoodColor(project.options.woodColor)
    : undefined
  return {
    carcass: { color: single ?? carcass, material: 'wood' },
    front: { color: single ?? shadeColor(front, 0.06), material: 'wood' },
    worktop: { color: single ?? shadeColor(worktop, -0.04), material: 'wood' },
    plinth: { color: single ?? shadeColor(carcass, -0.24), material: 'wood' },
    metal: { color: GROUP_COLORS.metal, material: 'steel' },
  }
}

/** One box in the preview: a panel, or the rail as a thin bar. */
export interface PreviewBox {
  /** Part code, or `rail` for the wardrobe rail. */
  key: string
  role: string
  group: PreviewGroup
  color: string
  /** Min corner in mm, Y up. */
  position: [number, number, number]
  /** Size in mm. */
  size: [number, number, number]
  /** A turned round top is drawn as an ellipse, not a box. */
  shape?: 'rect' | 'round'
  /** A fitting inside the piece: drawn on top, so the drawing shows it. */
  hidden?: boolean
  /** A surface pull: always drawn over the front it is screwed to. */
  front?: boolean
}

/** Amber for the fittings a shopper cannot see from outside the piece. */
export const HIDDEN_HARDWARE_COLOR = '#c2833a'

/** A milled handle pocket: the shadow inside the leaf, not a metal pull. */
const RECESS_COLOR = '#5d6470'


export function previewBoxes(project: FurnitureProject): PreviewBox[] {
  const boxes: PreviewBox[] = project.parts.map((part) => ({
    key: part.code,
    role: part.role,
    group: partGroup(part.role),
    color: partColor(part, project),
    position: [part.assembly.position[0], part.assembly.position[1], part.assembly.position[2]] as [number, number, number],
    size: [...part.assembly.size] as [number, number, number],
    shape: part.shape ?? 'rect',
  }))
  railSpecs(project).forEach((rail, index) => {
    boxes.push({
      key: index === 0 ? 'rail' : `rail-${index}`, role: 'rail', group: 'metal', color: GROUP_COLORS.metal,
      position: [rail.position[0], rail.position[1] - rail.diameter / 2, rail.position[2] - rail.diameter / 2],
      size: [rail.length, rail.diameter, rail.diameter],
    })
  })
  // The routed L profile is one rail above the base fronts and one below the
  // wall doors; the 3D body and this drawing share its placement.
  for (const strip of profileRailBoxes(project)) {
    boxes.push({
      key: strip.key, role: 'profile', group: 'metal', color: GROUP_COLORS.metal,
      position: strip.position, size: strip.size,
    })
  }
  // Handles, feet and every screw that holds the piece together: the catalogue
  // and the library show the fittings in the drawing, open and hidden alike.
  for (const fitting of hardwareBoxes(project)) {
    const plastic = fitting.nameKey === 'ui.hw_legs'
    // A milled pull is a shadow in the door, not a metal bar on it: drawn in
    // the metal colour it read as an applied handle floating beside its leaf.
    const recessed = fitting.key.endsWith('-recess')
    boxes.push({
      key: `fitting:${fitting.key}`, role: fitting.role, group: 'metal',
      color: fitting.role === 'hardwareHidden'
        ? HIDDEN_HARDWARE_COLOR
        : recessed ? RECESS_COLOR : plastic ? PLASTIC_COLOR : GROUP_COLORS.metal,
      position: fitting.position,
      size: fitting.size,
      shape: fitting.shape ?? 'rect',
      hidden: fitting.role === 'hardwareHidden',
      front: fitting.nameKey === 'ui.hw_handles',
    })
  }
  return boxes
}

const COS30 = Math.cos(Math.PI / 6)

/** Isometric projection: +X to the right, +Z to the left, +Y up. */
const iso = (x: number, y: number, z: number): [number, number] => [(x - z) * COS30, (x + z) * 0.5 - y]

const mix = shadeColor

/**
 * Front-right isometric drawing of the piece as an SVG string. Only boxes are
 * drawn, so the picture always matches the bill of parts (and the rail).
 */
export function furnitureIsoSvg(project: FurnitureProject, size: { width?: number; height?: number; hidden?: boolean } = {}): string {
  const width = Math.max(40, Math.round(size.width ?? 96))
  const height = Math.max(32, Math.round(size.height ?? 76))
  // A thumbnail shows the piece as it stands: the joinery inside the panels
  // stays inside. Drawing it on top painted orange pegs at every corner, which
  // read as handles; the 3D look has its own switch for them.
  // A hanging rail behind closed fronts is inside the piece and cannot be seen;
  // a flat drawing has no depth test, so leaving it in painted the chrome tube
  // on the roof of every wardrobe. An open or glazed piece keeps its rail.
  const covered = ((project.options.doorCount ?? 0) > 0 || (project.options.upperDoorCount ?? 0) > 0)
    && !project.options.glassDoors
  const boxes = [...previewBoxes(project)]
    .filter((box) => (size.hidden || !box.hidden) && !(covered && box.role === 'rail'))
    .sort((first, second) => {
    // A pull stands 28 mm off the front on two posts, but a wide drawer front
    // still has a larger box, so a depth-only sort painted the front over its
    // own handle. Pulls therefore draw after every panel. Runners, hinges and
    // legs keep their real depth so they stay inside the carcass.
    // Inner parts, then the shell around them, then the fronts, then the surface
    // pulls. A plain depth sort put a hanging rail on the roof of a wardrobe and
    // a back panel over a closed sliding front, because a long body's depth grows
    // with its length: the shell is drawn over what it encloses instead.
    const layer = (box: PreviewBox) => (box.front ? 2 : box.group === 'front' ? 1 : 0)
    if (layer(first) !== layer(second)) return layer(first) - layer(second)
    // Painter's order along the isometric view: the centre of the body decides.
    // Measuring to a corner let the size of a panel outweigh its distance - a
    // full back panel landed after the doors and painted a wedge of carcass over
    // a closed sliding front - while the centre keeps every far panel behind the
    // near ones.
    const depth = (box: PreviewBox) => box.position[0] + box.position[1] + box.position[2]
      + (box.size[0] + box.size[1] + box.size[2]) / 2
    return depth(first) - depth(second)
  })
  if (!boxes.length) return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true"></svg>`

  const points: Array<[number, number]> = []
  const faces: Array<{ path: string; fill: string; stroke: string }> = []
  for (const box of boxes) {
    const [x, y, z] = box.position
    const [w, h, d] = box.size
    const addFace = (corners: Array<[number, number, number]>, fill: string) => {
      const projected = corners.map(([px, py, pz]) => iso(px, py, pz))
      points.push(...projected)
      faces.push({
        path: projected.map(([px, py]) => `${px.toFixed(2)},${py.toFixed(2)}`).join(' '),
        fill,
        // A darker outline on a front edge is what makes a door read as a door.
        stroke: box.group === 'front' ? 'rgba(15,23,42,0.55)' : 'rgba(15,23,42,0.32)',
      })
    }
    if (box.shape === 'round') {
      // A turned top: a ring of quads for the edge and an ellipse for the face.
      const cx = x + w / 2
      const cz = z + d / 2
      const radius = Math.min(w, d) / 2
      const segments = 24
      const ring = (yy: number) => Array.from({ length: segments }, (_, index) => {
        const angle = (index / segments) * Math.PI * 2
        return [cx + radius * Math.cos(angle), yy, cz + radius * Math.sin(angle)] as [number, number, number]
      })
      const top = ring(y + h)
      const bottom = ring(y)
      for (let index = 0; index < segments; index += 1) {
        const next = (index + 1) % segments
        addFace([top[index], top[next], bottom[next], bottom[index]], mix(box.color, -0.16))
      }
      addFace(top, mix(box.color, 0.28))
      continue
    }
    // Top, front (+Z, toward the viewer's left) and right (+X) faces.
    addFace([[x, y + h, z], [x + w, y + h, z], [x + w, y + h, z + d], [x, y + h, z + d]], mix(box.color, 0.28))
    addFace([[x, y, z + d], [x + w, y, z + d], [x + w, y + h, z + d], [x, y + h, z + d]], box.color)
    addFace([[x + w, y, z], [x + w, y + h, z], [x + w, y + h, z + d], [x + w, y, z + d]], mix(box.color, -0.2))
  }

  const xs = points.map(([px]) => px)
  const ys = points.map(([, py]) => py)
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const spanX = Math.max(1, Math.max(...xs) - minX)
  const spanY = Math.max(1, Math.max(...ys) - minY)
  const pad = 4
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY)
  const offsetX = (width - spanX * scale) / 2 - minX * scale
  const offsetY = (height - spanY * scale) / 2 - minY * scale

  const polygons = faces
    .map((face) => `<polygon points="${face.path}" fill="${face.fill}" stroke="${face.stroke}" stroke-width="0.4"/>`)
    .join('')
  return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-hidden="true">`
    + `<g transform="translate(${offsetX.toFixed(2)} ${offsetY.toFixed(2)}) scale(${scale.toFixed(4)})">${polygons}</g></svg>`
}

/**
 * A drawing kept until its stamp changes, shared by the catalogue and the
 * library.
 *
 * The project tab re-renders on every keystroke in its own inputs, and drawing
 * its rows again each time costs several milliseconds. So a picture is stored
 * under a key the caller controls, together with the stamp of the thing drawn:
 * a catalogue model never changes, while a saved piece is stamped with its own
 * identity and redrawn when that identity moves on. The same key must always
 * describe the same picture, so callers namespace their keys.
 */
const drawings = new Map<string, { stamp: string; svg: string }>()

export function keptDrawing(key: string, stamp: string, draw: () => string): string {
  const kept = drawings.get(key)
  if (kept?.stamp === stamp) return kept.svg
  const svg = draw()
  drawings.set(key, { stamp, svg })
  return svg
}

/**
 * The drawing of a saved piece. Its stamp is the piece's identity, not the
 * object: a new id is a different piece, `savedAt` moves on every overwrite,
 * and `version` catches a shipped sample rebuilt in place with its save time
 * kept. An edited cabinet therefore never keeps its old drawing.
 */
export function libraryThumbnail(entry: FurnitureLibraryEntry, size: { width: number; height: number }): string {
  const stamp = `${entry.savedAt}:${entry.version ?? 0}`
  return keptDrawing(`library:${entry.id}:${size.width}x${size.height}`, stamp, () => furnitureIsoSvg(entry, size))
}

/**
 * What the shop wants to know when it clicks a part in the 3D look: the part
 * name, and how it sits in the piece (removable shelf, drawer behind a front,
 * rail for coats).
 */
export interface PartInfoKeys {
  /** `ui.` translation key for the part name. */
  title: string
  /** `ui.` translation key for the note under it. */
  note: string
}

export function previewInfo(part: { role: string; nameKey: string }, project: FurnitureProject): PartInfoKeys {
  const shelf = part.role === 'shelf' || part.role === 'upperShelf'
  if (shelf) {
    return { title: part.nameKey, note: project.options.shelfSupport === 'fixed' ? 'ui.preview_shelf_fixed' : 'ui.preview_shelf_pins' }
  }
  if (part.role === 'drawerFront') return { title: part.nameKey, note: 'ui.preview_drawer_front' }
  if (part.role === 'drawerSide' || part.role === 'drawerBottom' || part.role === 'drawerBack') {
    return { title: part.nameKey, note: 'ui.preview_drawer_box' }
  }
  if (part.role === 'doorLeft' || part.role === 'doorRight' || part.role === 'upperDoorLeft' || part.role === 'upperDoorRight') {
    return { title: part.nameKey, note: 'ui.preview_door' }
  }
  if (part.role === 'worktop') return { title: part.nameKey, note: 'ui.preview_worktop' }
  if (part.role === 'profile') return { title: part.nameKey, note: 'ui.preview_profile' }
  if (part.role === 'leg') return { title: part.nameKey, note: 'ui.preview_hardware_note' }
  if (part.role === 'hardware') return { title: part.nameKey, note: 'ui.preview_hardware_note' }
  if (part.role === 'hardwareHidden') return { title: part.nameKey, note: 'ui.preview_hidden_note' }
  return { title: part.nameKey, note: 'ui.preview_carcass' }
}

/** Fronts that can be opened in the 3D look to see the inside. */
export const isFrontRole = (role: string): boolean =>
  role === 'doorLeft' || role === 'doorRight' || role === 'upperDoorLeft' || role === 'upperDoorRight' || role === 'drawerFront'
