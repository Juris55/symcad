import QRCode from 'qrcode'
import i18n from '../../i18n'
import { allFeatureOps, type FurniturePart } from './furniture'
import { formatDimension } from './furnitureDimensions'
import { edgeThicknessFor, type FurnitureProject, type PartEdge, type ProjectPart } from './furnitureProjects'
import { APP_VERSION } from '../../utils/appVersion'

/**
 * Printed part labels for the shop floor.
 *
 * A label carries what the operator needs at the machine: the part number, the
 * name, the exact panel size, the material and the ABS edge banding per edge.
 * A real QR code holds the same information plus the hole and milling counts,
 * so scanning the sticker on a phone shows what the panel is and what has been
 * machined into it.
 */
export interface LabelTexts {
  projectTitle: string
  part: string
  size: string
  material: string
  edgeBanding: string
  holes: string
  milling: string
  qrHint: string
  quantity: string
  abs: string
  edges: Record<PartEdge, string>
}

export interface LabelOptions {
  /** Label width and height in mm. */
  width: number
  height: number
  /** Show the edge-banding diagram. */
  showEdges: boolean
  /** Show the QR code. */
  showQr: boolean
  /** Use the project's labels or a single part. */
  single?: ProjectPart
  /** Printed material name; falls back to the stored id. */
  materialName?: (material: string) => string
}

export const DEFAULT_LABEL_OPTIONS: LabelOptions = { width: 90, height: 55, showEdges: true, showQr: true }

const body = (part: ProjectPart): FurniturePart => ({
  width: part.width, height: part.height, thickness: part.thickness, material: part.material,
})

export function partMachining(part: ProjectPart): { holes: number; milling: number; grooveLength: number } {
  const ops = allFeatureOps(part.features, body(part))
  const holes = ops.filter((op) => op.kind === 'drill').length
  const milling = ops.filter((op) => op.kind !== 'drill').length
  const grooveLength = ops.reduce((sum, op) => sum + (op.kind === 'groove' || op.kind === 'engrave' ? (op.length ?? 0) : 0), 0)
  return { holes, milling, grooveLength: Math.round(grooveLength) }
}

/** Compact, human-readable payload for the QR code. */
export function partQrPayload(part: ProjectPart, name: string, texts: LabelTexts): string {
  const bodyPart = body(part)
  const ops = allFeatureOps(part.features, bodyPart)
  const drills = new Map<number, number>()
  for (const op of ops) {
    if (op.kind !== 'drill') continue
    drills.set(op.diameter, (drills.get(op.diameter) ?? 0) + 1)
  }
  const milling = new Map<string, number>()
  for (const op of ops) {
    if (op.kind === 'drill') continue
    const key = `${op.kind}${op.length ? ` ${Math.round(op.length)}` : ''}${op.width ? `x${Math.round(op.width)}` : ''}`
    milling.set(key, (milling.get(key) ?? 0) + 1)
  }
  const edges = (['front', 'back', 'left', 'right'] as const)
    .map((edge) => `${texts.edges[edge][0].toUpperCase()}${edgeThicknessFor(part, edge)}`)
    .join(' ')
  const drillLine = [...drills.entries()].map(([diameter, count]) => `Ø${diameter}×${count}`).join(' ')
  const millLine = [...milling.entries()].map(([key, count]) => `${key}×${count}`).join(' ')
  return [
    'SYMCAD',
    `${texts.part}: ${part.code}`,
    name,
    `${texts.size}: ${formatDimension(part.width)} x ${formatDimension(part.height)} x ${formatDimension(part.thickness)} mm`,
    `${texts.material}: ${part.material}`,
    `${texts.abs} ${texts.edgeBanding}: ${edges}`,
    `${texts.holes}: ${ops.filter((op) => op.kind === 'drill').length}${drillLine ? ` (${drillLine})` : ''}`,
    `${texts.milling}: ${ops.filter((op) => op.kind !== 'drill').length}${millLine ? ` (${millLine})` : ''}`,
  ].join('\n')
}

export async function qrSvg(text: string, size = 150): Promise<string> {
  return QRCode.toString(text, {
    type: 'svg', errorCorrectionLevel: 'M', margin: 1, width: size,
    color: { dark: '#0b1220', light: '#ffffff' },
  })
}

function edgeDiagram(part: ProjectPart, texts: LabelTexts): string {
  const thickness = (edge: PartEdge) => edgeThicknessFor(part, edge)
  const line = (x1: number, y1: number, x2: number, y2: number, value: number, colour: string) => value > 0
    ? `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${colour}" stroke-width="${4 + value * 3}" stroke-linecap="round"/>`
    : ''
  return `<svg viewBox="0 0 220 130" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect x="14" y="14" width="192" height="102" fill="#f8fafc" stroke="#94a3b8" stroke-width="1"/>
    ${line(14, 116, 206, 116, thickness('front'), '#f59e0b')}
    ${line(14, 14, 206, 14, thickness('back'), '#38bdf8')}
    ${line(14, 14, 14, 116, thickness('left'), '#22c55e')}
    ${line(206, 14, 206, 116, thickness('right'), '#22c55e')}
    <text x="110" y="68" text-anchor="middle" font-family="Segoe UI, Arial" font-size="15" font-weight="700" fill="#0f172a">${formatDimension(part.width)} × ${formatDimension(part.height)}</text>
    <text x="110" y="88" text-anchor="middle" font-family="Segoe UI, Arial" font-size="11" fill="#475569">${formatDimension(part.thickness)} mm</text>
    <text x="110" y="126" text-anchor="middle" font-family="Segoe UI, Arial" font-size="10" fill="#b45309">${texts.edges.front} ${thickness('front')}</text>
    <text x="110" y="11" text-anchor="middle" font-family="Segoe UI, Arial" font-size="10" fill="#0369a1">${texts.edges.back} ${thickness('back')}</text>
    <text x="10" y="68" text-anchor="middle" font-family="Segoe UI, Arial" font-size="10" fill="#15803d" transform="rotate(-90 10 68)">${texts.edges.left} ${thickness('left')}</text>
    <text x="210" y="68" text-anchor="middle" font-family="Segoe UI, Arial" font-size="10" fill="#15803d" transform="rotate(90 210 68)">${texts.edges.right} ${thickness('right')}</text>
  </svg>`
}

/** One label as HTML; `qr` is an inline SVG string from `qrSvg`. */
export function labelHtml(part: ProjectPart, name: string, texts: LabelTexts, qr: string, options: LabelOptions = DEFAULT_LABEL_OPTIONS): string {
  const machining = partMachining(part)
  const total = (part.width * part.height * part.quantity) / 1_000_000
  return `<article class="label" style="--label-w:${options.width}mm;--label-h:${options.height}mm">
    <header>
      <div>
        <span class="project">${escapeHtml(texts.projectTitle)}</span>
        <strong>${escapeHtml(part.code)}</strong>
      </div>
      <div class="name">${escapeHtml(name)}</div>
      ${part.quantity > 1 ? `<div class="qty">${escapeHtml(texts.quantity)}: ${part.quantity}</div>` : ''}
    </header>
    <div class="main">
      <div class="facts">
        <p><span>${escapeHtml(texts.size)}</span><b>${formatDimension(part.width)} × ${formatDimension(part.height)} × ${formatDimension(part.thickness)} mm</b></p>
        <p><span>${escapeHtml(texts.material)}</span><b>${escapeHtml(options.materialName?.(part.material) ?? part.material)} · ${total.toFixed(3)} m²</b></p>
        <p><span>${escapeHtml(texts.holes)}</span><b>${machining.holes}</b></p>
        <p><span>${escapeHtml(texts.milling)}</span><b>${machining.milling}</b></p>
      </div>
      ${options.showEdges ? `<div class="diagram">${edgeDiagram(part, texts)}</div>` : ''}
      ${options.showQr ? `<div class="qr">${qr}</div>` : ''}
    </div>
    <footer><span>SymCad ${APP_VERSION}</span><span>${escapeHtml(texts.qrHint)}</span></footer>
  </article>`
}

const escapeHtml = (value: string) => value.replace(/[&<>"]/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
}[character] ?? character))

/** Label CSS shared by the preview and the printable sheet. */
export const LABEL_CSS = `
  .label { width: var(--label-w, 90mm); height: var(--label-h, 55mm); box-sizing: border-box;
    border: 1.2px solid #0f172a; border-radius: 2mm; padding: 2.5mm 3mm; font-family: 'Segoe UI', Arial, sans-serif;
    color: #0f172a; background: #ffffff; display: flex; flex-direction: column; gap: 1.2mm; overflow: hidden; }
  .label header { display: grid; grid-template-columns: auto 1fr auto; gap: 2mm; align-items: center; border-bottom: 0.8px solid #cbd5e1; padding-bottom: 1mm; }
  .label .project { display: block; font-size: 2.4mm; letter-spacing: 0.4mm; text-transform: uppercase; color: #64748b; }
  .label header strong { font-size: 6mm; line-height: 1; letter-spacing: 0.3mm; }
  .label .name { font-size: 3.4mm; font-weight: 700; }
  .label .qty { font-size: 2.8mm; background: #0f172a; color: #fff; padding: 0.6mm 1.6mm; border-radius: 1mm; }
  .label .main { display: grid; grid-template-columns: 1.2fr 1fr 22mm; gap: 2mm; align-items: center; flex: 1; min-height: 0; }
  .label .facts p { display: flex; justify-content: space-between; gap: 2mm; margin: 0.4mm 0; font-size: 2.7mm; }
  .label .facts span { color: #64748b; }
  .label .facts b { font-weight: 600; }
  .label .diagram { height: 100%; min-height: 0; }
  .label .qr { width: 22mm; height: 22mm; }
  .label .qr svg { width: 100%; height: 100%; display: block; }
  .label footer { display: flex; justify-content: space-between; font-size: 2.1mm; color: #94a3b8; border-top: 0.6px solid #e2e8f0; padding-top: 0.8mm; }
`

/** A complete, printable A4 sheet with one label per part. */
export async function labelSheetHtml(project: FurnitureProject, names: Record<string, string>, texts: LabelTexts, options: LabelOptions = DEFAULT_LABEL_OPTIONS): Promise<string> {
  const labels: string[] = []
  for (const part of project.parts) {
    const name = names[part.code] ?? part.code
    const qr = options.showQr ? await qrSvg(partQrPayload(part, name, texts)) : ''
    const label = labelHtml(part, name, texts, qr, options)
    for (let copy = 0; copy < Math.max(1, part.quantity); copy += 1) labels.push(label)
  }
  return `<!doctype html>
<html lang="${i18n.language || 'en'}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(texts.projectTitle)} — ${escapeHtml(texts.part)}</title>
<style>
  @page { size: A4 portrait; margin: 7mm; }
  html, body { margin: 0; padding: 0; background: #e2e8f0; }
  body { font-family: 'Segoe UI', Arial, sans-serif; }
  .sheet { display: grid; grid-template-columns: repeat(2, auto); gap: 4mm; justify-content: start; padding: 4mm; background: #fff; }
  ${LABEL_CSS}
  @media print { body { background: #fff; } .sheet { padding: 0; gap: 4mm; } .label { break-inside: avoid; } }
</style>
</head>
<body>
  <section class="sheet">${labels.join('\n')}</section>
</body>
</html>`
}

/** One label preview as a standalone HTML fragment. */
export async function labelPreviewHtml(part: ProjectPart, name: string, texts: LabelTexts, options: LabelOptions = DEFAULT_LABEL_OPTIONS): Promise<string> {
  const qr = options.showQr ? await qrSvg(partQrPayload(part, name, texts), 130) : ''
  return `<style>${LABEL_CSS}</style>${labelHtml(part, name, texts, qr, options)}`
}

/**
 * One label on its own page, sized in millimetres so a label printer gets the
 * real 90 × 55 mm (or whatever the shop set) instead of a scaled A4 sheet.
 */
export async function labelPrintHtml(part: ProjectPart, name: string, texts: LabelTexts, options: LabelOptions = DEFAULT_LABEL_OPTIONS): Promise<string> {
  const qr = options.showQr ? await qrSvg(partQrPayload(part, name, texts), 220) : ''
  return `<!doctype html>
<html lang="${i18n.language || 'en'}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(part.code)} — ${escapeHtml(name)}</title>
<style>
  @page { size: ${options.width}mm ${options.height}mm; margin: 0; }
  html, body { margin: 0; padding: 0; background: #fff; }
  body { font-family: 'Segoe UI', Arial, sans-serif; }
  ${LABEL_CSS}
</style>
</head>
<body>${labelHtml(part, name, texts, qr, options)}</body>
</html>`
}
