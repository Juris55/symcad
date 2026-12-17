import { Box3, BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'
import { ADDITION, SUBTRACTION } from 'three-bvh-csg'
import { FontLoader, TextGeometry } from 'three-stdlib'
import helvetiker from 'three/examples/fonts/helvetiker_regular.typeface.json'
import { brushOf, evaluator } from './features'

export type TextPlacement = 'top' | 'front' | 'right'
export type TextMode = 'emboss' | 'engrave'

export interface TextOnBodyOptions {
  /** One or more lines; a newline starts a new line of letters. */
  text: string
  /** Letter height in millimetres. */
  heightMm: number
  /** How far the letters stand out or sink in, in millimetres. */
  depthMm: number
  mode: TextMode
  placement: TextPlacement
  /** Slide the text across the chosen face, in millimetres from its centre. */
  offsetXMm?: number
  /** Slide the text up the chosen face, in millimetres from its centre. */
  offsetZMm?: number
  /** Turn the text in the face plane, in degrees. */
  rotationDeg?: number
  /**
   * Geometry units per millimetre. A part-builder body is already in mm (1),
   * a sketch solid is in scene units (1/25).
   */
  unit: number
}

export interface TextOnBodyResult {
  geometry?: BufferGeometry
  error?: 'empty'
}

// The font travels with the app: no network, no installed font to depend on.
const font = new FontLoader().parse(helvetiker as unknown as Parameters<FontLoader['parse']>[0])

/** Join the letter meshes of every line into one non-indexed geometry. */
function mergeLines(lines: BufferGeometry[]): BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  for (const source of lines) {
    const geometry = source.getIndex() ? source.toNonIndexed() : source
    const position = geometry.getAttribute('position')
    const normal = geometry.getAttribute('normal')
    for (let index = 0; index < position.count; index += 1) {
      positions.push(position.getX(index), position.getY(index), position.getZ(index))
      if (normal) normals.push(normal.getX(index), normal.getY(index), normal.getZ(index))
    }
    if (geometry !== source) geometry.dispose()
    source.dispose()
  }
  const merged = new BufferGeometry()
  merged.setAttribute('position', new Float32BufferAttribute(positions, 3))
  if (normals.length === positions.length) {
    merged.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  } else {
    merged.computeVertexNormals()
  }
  return merged
}

/**
 * Lay out the letter block for a face: lines, rotation and offset, without
 * touching the body. Exported so the placement can be checked on its own.
 */
export function buildTextBlock(geometry: BufferGeometry, options: TextOnBodyOptions): BufferGeometry | null {
  const lines = options.text.split(/\r?\n/).map((line) => line.trim())
  if (!lines.some((line) => line.length > 0)) return null
  const { unit } = options
  // Clamp in millimetres, then scale: a sketch solid is stored in scene units
  // (1/25 mm), so clamping after the scale would force multi-millimetre text.
  const height = Math.max(0.2, options.heightMm) * unit
  const depth = Math.max(0.04, options.depthMm) * unit
  const spacing = height * 1.3

  const glyphLines: BufferGeometry[] = []
  lines.forEach((text, lineIndex) => {
    if (!text) return
    // Helvetiker's cap height is about 1.04 em, so the em box is a little
    // smaller than the wanted letter height.
    const glyphs = new TextGeometry(text, {
      font,
      size: height / 1.04,
      height: depth,
      curveSegments: 5,
      bevelEnabled: false,
    })
    glyphs.computeBoundingBox()
    const box = glyphs.boundingBox ?? new Box3()
    // Centre each line across the face, keep the shared baseline so letters
    // with descenders do not jump up, step down one line and put the flat back
    // on z = 0.
    glyphs.translate(
      -(box.min.x + box.max.x) / 2,
      -lineIndex * spacing,
      -box.min.z,
    )
    glyphLines.push(glyphs)
  })
  if (!glyphLines.length) return null

  const glyphs = mergeLines(glyphLines)
  glyphs.computeBoundingBox()
  const block = glyphs.boundingBox ?? new Box3()
  // Centre the whole block, so a rotation turns it about its middle.
  glyphs.translate(
    -(block.min.x + block.max.x) / 2,
    -(block.min.y + block.max.y) / 2,
    0,
  )
  const rotation = ((options.rotationDeg ?? 0) * Math.PI) / 180
  if (rotation) glyphs.rotateZ(rotation)

  if (options.placement === 'top') glyphs.rotateX(-Math.PI / 2)
  else if (options.placement === 'right') glyphs.rotateY(Math.PI / 2)
  glyphs.computeBoundingBox()

  geometry.computeBoundingBox()
  const body = geometry.boundingBox ?? new Box3()
  const box = glyphs.boundingBox ?? new Box3()
  const centre = box.getCenter(new Vector3())
  const target = body.getCenter(new Vector3())
  // A tiny overlap keeps the boolean from leaving a gap where the letters meet
  // the face. Keep it well below the letter depth, or a shallow engrave would
  // cut less than the requested depth.
  const overlap = Math.min(0.05 * unit, depth / 4)
  const offset = new Vector3()
  if (options.placement === 'top') {
    offset.set(target.x - centre.x, 0, target.z - centre.z)
    offset.y = options.mode === 'emboss'
      ? body.max.y - overlap - box.min.y
      : body.max.y + overlap - box.max.y
  } else if (options.placement === 'front') {
    offset.set(target.x - centre.x, target.y - centre.y, 0)
    offset.z = options.mode === 'emboss'
      ? body.max.z - overlap - box.min.z
      : body.max.z + overlap - box.max.z
  } else {
    offset.set(0, target.y - centre.y, target.z - centre.z)
    offset.x = options.mode === 'emboss'
      ? body.max.x - overlap - box.min.x
      : body.max.x + overlap - box.max.x
  }
  // Offsets are measured on the face: X runs across it, Z runs up it.
  const across = (options.offsetXMm ?? 0) * unit
  const up = (options.offsetZMm ?? 0) * unit
  if (options.placement === 'top') offset.add(new Vector3(across, 0, up))
  else if (options.placement === 'front') offset.add(new Vector3(across, up, 0))
  else offset.add(new Vector3(0, up, across))
  glyphs.translate(offset.x, offset.y, offset.z)
  glyphs.computeBoundingBox()
  return glyphs
}

/**
 * Emboss or engrave text on a body face.
 *
 * The text lies flat on the chosen face and is unioned into the solid
 * (emboss) or cut out of it (engrave). Without the boolean the letters would be
 * a second, loose shell inside the part, and a slicer would print them as
 * separate pieces.
 *
 * A newline starts a new line. `offsetXMm` moves the block across the face
 * and `offsetZMm` moves it up the face, both from the centre. `rotationDeg`
 * turns it around the face normal.
 */
export function applyTextOnBody(geometry: BufferGeometry, options: TextOnBodyOptions): TextOnBodyResult {
  const glyphs = buildTextBlock(geometry, options)
  if (!glyphs) return { error: 'empty' }
  geometry.computeBoundingBox()
  const result = evaluator.evaluate(
    brushOf(geometry),
    brushOf(glyphs),
    options.mode === 'emboss' ? ADDITION : SUBTRACTION,
  )
  const output = result.geometry
  output.computeVertexNormals()
  output.computeBoundingBox()
  output.computeBoundingSphere()
  return { geometry: output }
}
