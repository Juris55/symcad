import { defaultPart, validatePart, type ParametricPart } from '../geometry/model'
import { newFeature, type FeatureKind, type FeatureOp } from '../geometry/featureTree'

/**
 * AI orchestrator. Speaks the OpenAI-compatible `chat/completions` protocol so
 * SymCad can use a local llama.cpp/Ollama server or a remote provider, the same
 * "Skills"-style toggle approach as SolidCraft's agent settings.
 */
export interface AiSettings {
  aiEndpoint: string
  aiApiKey: string
  aiModel: string
  textToCadEnabled: boolean
  visionEnabled: boolean
  /** Creativity of the model (OpenAI temperature, 0–2). */
  aiTemperature: number
  /** Maximum reply length the model may produce (tokens). */
  aiMaxTokens: number
  /** Total seconds to wait for a text-only answer. */
  aiTimeoutSeconds: number
  /** Total seconds to wait when an image is attached. */
  aiImageTimeoutSeconds: number
  /** Stream the answer token by token (also drives the live progress bar). */
  aiStream: boolean
}

export interface AiDesignEntry {
  op?: string
  type?: string
  name?: string
  shape?: string
  params?: Record<string, unknown>
  [key: string]: unknown
}

export interface DrawingSchema {
  partName?: string
  units?: 'mm' | 'inch'
  dimensions?: { name?: string; value?: number; unit?: string }[]
  tolerances?: { feature?: string; value?: unknown }[]
  /** Operations SymCad replays as the part's feature tree. */
  design?: AiDesignEntry[]
  features?: { type?: string; params?: Record<string, unknown> }[]
  notes?: string
  confidence?: number
}

export interface AiUsage {
  /** Tokens the request consumed (0 when the provider did not report it). */
  promptTokens: number
  /** Tokens the answer consumed; estimated when the provider is silent. */
  completionTokens: number
  /** Whether the answer arrived as a live token stream. */
  streamed: boolean
}

export interface AiResult {
  schema: DrawingSchema
  part?: ParametricPart
  /** Real feature tree built from the model's "design" array. */
  ops?: FeatureOp[]
  /** Operations the model marked but could not size. */
  skipped?: SkippedAiFeature[]
  warnings: string[]
  usage?: AiUsage
  /** Total wall time of the request, milliseconds. */
  elapsedMs?: number
}

/** Live generation progress, driven by the streamed token count. */
export interface AiProgress {
  percent: number
  receivedChars: number
  streamed: boolean
  elapsedMs: number
}

const EXPECTED_REPLY_CHARS = 4200

export function buildSystemPrompt(unitLabel: string): string {
  return [
    'You are SymCad AI, a CAD manufacturing engineer. The user provides a natural-language part description',
    'or a photo/scan of a technical drawing. Analyse it and answer with ONLY one JSON object, no prose, no markdown fences.',
    'Read a drawing like a machinist: inspect every view (front, top, side, section), every dimension callout,',
    'diameter/radius leader, thread note (M6, M8x1.25), tolerance and title-block note. Transcribe dimensions',
    'exactly as written; never round them away. If a callout is in inches (or uses a fraction), convert it and set',
    'units accordingly. Put material and surface notes into "notes". Mark anything you had to estimate with a lower confidence.',
    'The JSON schema is:',
    '{',
    '  "partName": string,',
    `  "units": "mm" | "inch"  (default ${unitLabel}),`,
    '  "dimensions": [ { "name": string, "value": number, "unit": "mm"|"inch" } ],',
    '  "design": [ { "op": string, ...numbers } ],',
    '  "notes": string,',
    '  "confidence": number between 0 and 1',
    '}',
    'IMPORTANT dimension names — use exactly these English names:',
    '"width" / "length" = the larger plan size, "depth" = the other plan size, "height" = the overall height,',
    '"thickness" = a plate thickness, "hole diameter" = the largest hole diameter.',
    'The "design" array is executed by SymCad as a feature tree, top to bottom, and it is what actually builds',
    'the 3D part. Every physical feature of the drawing must appear there exactly once. Use ONLY these ops:',
    '- { "op": "base", "length": 120, "width": 80, "height": 20, "cornerRadius": 0, "chamfer": 0 } — the first op, the plate/body, bottom at y = 0.',
    '- { "op": "plate", "length": 0, "width": 0, "height": 0, "cornerRadius": 0, "x": 0, "y": 0, "z": 0 } — adds a rounded block, bottom at y.',
    '- { "op": "boxBoss", "width": 0, "depth": 0, "height": 0, "x": 0, "y": 0, "z": 0 } — adds a rectangular block, bottom at y.',
    '- { "op": "boss", "diameter": 0, "height": 0, "x": 0, "y": 0, "z": 0 } — adds a cylinder standing on y.',
    '- { "op": "slotBoss", "length": 0, "width": 0, "height": 0, "x": 0, "y": 0, "z": 0 } — adds an oval/stadium pad (length along x), bottom at y.',
    '- { "op": "hole", "diameter": 0, "x": 0, "z": 0, "depth": 999 } — cuts a hole down from the top; depth 999 means through.',
    '- { "op": "slotPocket", "length": 0, "width": 0, "depth": 0, "x": 0, "z": 0, "y": 0 } — cuts an oval/stadium recess DOWN from the top surface y.',
    '- { "op": "pocket", "width": 0, "depth": 0, "height": 0, "x": 0, "y": 0, "z": 0 } — cuts a rectangular pocket that starts at height y and rises height.',
    'Coordinates: x runs along the length, z along the depth, y is height above the bottom of the base.',
    'All numbers in "design" use the same "units" as the rest of the answer; write "units" only when the',
    'drawing actually states mm or inch, otherwise leave it out and give millimetres.',
    'x and z are the CENTRE of that feature in the top view. Add blocks, bosses and slot bosses before the',
    'holes and pockets that cut them. Chamfers and fillets cannot be cut by this tree: describe them in "notes".',
    'If information is missing, still return the JSON with your best estimate and lower confidence.',
  ].join('\n')
}

function chatCompletionsUrl(endpoint: string): string {
  const trimmed = endpoint.trim().replace(/\/+$/, '')
  if (!trimmed) throw new Error('ai.noEndpoint')
  if (/\/chat\/completions$/.test(trimmed)) return trimmed
  if (/\/v\d+$/.test(trimmed)) return `${trimmed}/chat/completions`
  return `${trimmed}/v1/chat/completions`
}

/**
 * Chat-completions content may be a plain string, or an array of content parts
 * (`[{type:'text',text:'…'}]`) from newer OpenAI-compatible gateways. Treating
 * the array as a string crashed `extractJson` with "replace is not a function".
 */
function contentText(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content.map((part) => {
    if (typeof part === 'string') return part
    if (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string') {
      return (part as { text: string }).text
    }
    return ''
  }).join('')
}

function extractJson(content: string): DrawingSchema {
  const cleaned = content.replace(/```(?:json)?/gi, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('ai.invalidResponse')
  return JSON.parse(cleaned.slice(start, end + 1)) as DrawingSchema
}

/** 25.4 only when the model explicitly said inches; otherwise numbers are used as written. */
const unitFactor = (unit: string | undefined) =>
  (unit ?? '').toLowerCase().startsWith('in') ? 25.4 : 1

/**
 * Normalize a dimension name for matching. NFD + combining-mark strip keeps
 * Latvian diacritics as real letters — the old `replace(/[^a-z]/g, '')` deleted
 * them ("attālums" → "attlums"), so no localized name ever matched.
 */
function dimKey(name: string | undefined): string {
  return (name || '').toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')
}


const patterns = {
  width: /(^w|width|platums|breit|w$|xmax)/,
  depth: /depth|dzi[a-z]*|thirdsize|^d$/,
  height: /height|augstums|biezums|thick[a-z]*|^h$/,
  holeDiameter: /holediameter|^hole|caurum|bore|diameter|diametr/,
  holeSpacing: /holedistance|holespacing|spacing|distance|attalum|atkale|centers|rasstoyanie|pitch/,
}

/** Model op names mapped onto the feature tree kinds SymCad can replay. */
const OP_ALIASES: Record<string, FeatureKind> = {
  base: 'base',
  baseplate: 'base',
  plate: 'plate',
  boxboss: 'boxBoss',
  boss: 'boss',
  slotboss: 'slotBoss',
  hole: 'hole',
  pocket: 'pocket',
  slotpocket: 'slotPocket',
  slot: 'slotPocket',
  oval: 'slotPocket',
  wedge: 'wedge',
}

function numericParam(source: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const raw = source[key]
    if (raw === undefined || raw === null || raw === '') continue
    const value = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.'))
    if (Number.isFinite(value)) return value
  }
  return undefined
}

const positive = (value: number | undefined): number | undefined =>
  value !== undefined && Number.isFinite(value) && value > 0 ? value : undefined

/** base/plate plan size: length/width, or width/depth from a legacy extrude. */
function planSize(length?: number, width?: number, depth?: number): { length?: number; width?: number } {
  return length !== undefined ? { length, width: width ?? depth } : { length: width, width: depth }
}

/** Names of the required sizes an op entry did not supply, for the warning. */
const missingFields = (fields: [string, number | undefined][]) =>
  fields.filter(([, value]) => value === undefined).map(([name]) => name)

/** One operation the model asked for but the tree could not build. */
export interface SkippedAiFeature {
  op: string
  missing: string[]
}

interface AiFeatureDraft {
  ops: FeatureOp[]
  skipped: SkippedAiFeature[]
}

/**
 * Turn the model's "design" array into the same editable feature tree the
 * Solid panel builds. Before this a drawing analysis only ever produced a
 * rectangular plate with holes, so every extrude, boss, slot and pocket the
 * model described was silently thrown away.
 *
 * Legacy replies that only carry `features` (extrude/cut/hole) are mapped too:
 * the first extrude becomes the base, later ones rectangular bosses.
 */
function featureOpsFromSchema(schema: DrawingSchema): AiFeatureDraft {
  // Some models still answer the older `features` list next to `design`;
  // combine both so a hole is never lost just because it sat in the other key.
  const entries = [
    ...(Array.isArray(schema.design) ? schema.design : []),
    ...(Array.isArray(schema.features) ? schema.features : []),
  ]
  // Convert only when the model wrote "units": "inch" — never because the app
  // happens to be set to inches, which used to scale millimetre drawings 25.4×.
  const factor = unitFactor(schema.units)
  const scale = (value: number) => Math.round(value * factor * 100) / 100
  const ops: FeatureOp[] = []
  const skipped: SkippedAiFeature[] = []
  let hasBase = false
  let baseHeight = 0
  for (const raw of entries) {
    if (!raw || typeof raw !== 'object') continue
    const entry = raw as AiDesignEntry
    const nested = entry.params && typeof entry.params === 'object' ? entry.params : {}
    const source: Record<string, unknown> = { ...nested, ...entry }
    const label = String(entry.op ?? entry.type ?? '').toLowerCase().replace(/[^a-z]/g, '')
    const hint = String(entry.name ?? nested.name ?? entry.shape ?? '').toLowerCase()
    let kind: FeatureKind | undefined = OP_ALIASES[label]
    if (label === 'extrude') kind = hasBase ? 'boxBoss' : 'base'
    else if (label === 'cut') kind = /oval|slot|stadium|riev/.test(hint) ? 'slotPocket' : 'pocket'
    if (!kind) continue
    const opName = String(entry.op ?? entry.type ?? kind)
    const skip = (missing: string[]) => { skipped.push({ op: opName, missing }) }
    const x = scale(numericParam(source, ['x']) ?? 0)
    const z = scale(numericParam(source, ['z']) ?? 0)
    const y = numericParam(source, ['y'])
    const length = numericParam(source, ['length'])
    const width = numericParam(source, ['width'])
    const depth = numericParam(source, ['depth'])
    const height = numericParam(source, ['height', 'thickness'])
    const cornerRadius = numericParam(source, ['cornerRadius']) ?? 0
    const chamfer = numericParam(source, ['chamfer']) ?? 0
    switch (kind) {
      case 'base': {
        const plan = planSize(length, width, depth)
        const l = positive(plan.length)
        const w = positive(plan.width)
        const h = positive(height)
        if (!l || !w || !h) { skip(missingFields([['length', l], ['width', w], ['height', h]])); break }
        ops.push(newFeature('base', {
          length: scale(l), width: scale(w), height: scale(h),
          cornerRadius: scale(cornerRadius), chamfer: scale(chamfer),
        }))
        hasBase = true
        baseHeight = scale(h)
        break
      }
      case 'plate': {
        const plan = planSize(length, width, depth)
        const l = positive(plan.length)
        const w = positive(plan.width)
        const h = positive(height)
        if (!l || !w || !h) { skip(missingFields([['length', l], ['width', w], ['height', h]])); break }
        ops.push(newFeature('plate', {
          length: scale(l), width: scale(w), height: scale(h), cornerRadius: scale(cornerRadius),
          x, y: scale(y ?? 0), z,
        }))
        break
      }
      case 'boxBoss': {
        const w = positive(width)
        const d = positive(depth)
        const h = positive(height)
        if (!w || !d || !h) { skip(missingFields([['width', w], ['depth', d], ['height', h]])); break }
        ops.push(newFeature('boxBoss', { width: scale(w), depth: scale(d), height: scale(h), x, y: scale(y ?? 0), z }))
        break
      }
      case 'boss': {
        const d = positive(numericParam(source, ['diameter']))
        const h = positive(height)
        if (!d || !h) { skip(missingFields([['diameter', d], ['height', h]])); break }
        ops.push(newFeature('boss', { diameter: scale(d), height: scale(h), x, y: scale(y ?? 0), z }))
        break
      }
      case 'slotBoss': {
        const l = positive(length)
        const w = positive(width)
        const h = positive(height)
        if (!l || !w || !h) { skip(missingFields([['length', l], ['width', w], ['height', h]])); break }
        ops.push(newFeature('slotBoss', { length: scale(l), width: scale(w), height: scale(h), x, y: scale(y ?? 0), z }))
        break
      }
      case 'hole': {
        const d = positive(numericParam(source, ['diameter']))
        if (!d) { skip(['diameter']); break }
        const rawDepth = numericParam(source, ['depth'])
        const through = entry.through === true || nested.through === true
          || rawDepth === undefined || (rawDepth ?? 0) >= 999
          || /through|caurs|сквоз/.test(hint)
        ops.push(newFeature('hole', {
          diameter: scale(d), depth: through ? 999 : scale(rawDepth ?? 0), x, z,
          ...(y !== undefined ? { y: scale(y) } : {}),
        }))
        break
      }
      case 'slotPocket': {
        const l = positive(length)
        const w = positive(width)
        const cut = positive(depth)
        if (!l || !w || !cut) { skip(missingFields([['length', l], ['width', w], ['depth', cut]])); break }
        ops.push(newFeature('slotPocket', {
          length: scale(l), width: scale(w), depth: scale(cut), x, z,
          y: scale(y ?? baseHeight),
        }))
        break
      }
      case 'pocket': {
        const w = positive(width)
        const d = positive(depth)
        const h = positive(height)
        if (!w || !d || !h) { skip(missingFields([['width', w], ['depth', d], ['height', h]])); break }
        ops.push(newFeature('pocket', { width: scale(w), depth: scale(d), height: scale(h), x, y: scale(y ?? 0), z }))
        break
      }
      case 'wedge': {
        const l = positive(length)
        const h = positive(height)
        const d = positive(depth)
        if (!l || !h || !d) { skip(missingFields([['length', l], ['height', h], ['depth', d]])); break }
        ops.push(newFeature('wedge', { length: scale(l), height: scale(h), depth: scale(d), x, y: scale(y ?? 0), z }))
        break
      }
      default:
        break
    }
  }
  return { ops, skipped }
}

export function partFromSchema(schema: DrawingSchema, fallbackPart: ParametricPart): AiResult {
  const warnings: string[] = []
  // The feature tree is the real part. Only use it when it can stand on its
  // own (a base op) — otherwise the parametric plate below is the geometry.
  const draft = featureOpsFromSchema(schema)
  const ops = draft.ops.some((op) => op.kind === 'base') ? draft.ops : []
  const base = ops.find((op) => op.kind === 'base')
  // Read dimensions twice: the latin/localized name match first, then Cyrillic
  // translations. Previously only bare-ASCII names matched, so a Russian or a
  // properly diacritized Latvian drawing produced zero dimensions and the AI
  // result silently kept the demo dimensions.
  const numeric = (key: keyof typeof patterns) => dimensionValue(schema, [patterns[key]])
  const candidate: ParametricPart = {
    name: typeof schema.partName === 'string' && schema.partName.trim() ? schema.partName.trim().slice(0, 120) : fallbackPart.name,
    width: numeric('width') ?? fallbackPart.width,
    depth: numeric('depth') ?? fallbackPart.depth,
    height: numeric('height') ?? fallbackPart.height,
    holeDiameter: numeric('holeDiameter') ?? fallbackPart.holeDiameter,
    holeSpacing: numeric('holeSpacing') ?? fallbackPart.holeSpacing,
    material: fallbackPart.material,
    color: fallbackPart.color,
  }
  if (base) {
    // With a tree the plate is only a summary for the properties panel.
    candidate.width = base.params.length
    candidate.depth = base.params.width
    candidate.height = base.params.height
  } else {
    // "Length"/"garums" is the plate's plan size: when no explicit width exists
    // it becomes the width; when a smaller platums/width also exists the two
    // swap, because a plate's length is its larger plan side by definition.
    const lengthHint = dimensionValue(schema, [/length|garum/])
    if (lengthHint !== undefined) {
      const explicitWidth = numeric('width') ?? fallbackPart.width
      if (numeric('width') === undefined) {
        candidate.width = lengthHint
        warnings.push('ai.warnWidthMapped')
      } else if (lengthHint > explicitWidth && numeric('depth') === undefined) {
        candidate.width = lengthHint
        candidate.depth = explicitWidth
        warnings.push('ai.warnWidthMapped')
      }
    }
    for (const key of ['width', 'depth', 'height', 'holeDiameter', 'holeSpacing'] as const) {
      if (numeric(key) === undefined) warnings.push(`ai.warnKept${key.charAt(0).toUpperCase()}${key.slice(1)}`)
    }
  }
  // A wrong transcription used to fail validation and the detail was never
  // generated. Fit the classic hole pattern into the plate instead, with an
  // honest warning, so "Apply" always produces a part the user can correct.
  if (candidate.holeDiameter >= Math.min(candidate.width, candidate.depth)) {
    candidate.holeDiameter = Math.max(1, Math.min(candidate.width, candidate.depth) / 4)
    if (!base) warnings.push('ai.warnHoleFit')
  }
  if (candidate.holeSpacing + candidate.holeDiameter >= candidate.width) {
    candidate.holeSpacing = Math.max(1, candidate.width - candidate.holeDiameter - 2)
    if (!base) warnings.push('ai.warnHoleFit')
  }
  const holes = holesFromSchema(schema)
  if (holes.length) candidate.holes = holes
  let part: ParametricPart
  try {
    part = validatePart(candidate)
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : 'ai.invalidResponse')
  }
  if (holes.length && part.holes && part.holes.length < holes.length) warnings.push('ai.warnHoleDropped')
  if (typeof schema.confidence === 'number' && schema.confidence < 0.4) warnings.push('ai.warnLowConfidence')
  return {
    schema,
    part,
    warnings: [...new Set(warnings)].filter(Boolean),
    ...(ops.length ? { ops } : {}),
    ...(draft.skipped.length ? { skipped: draft.skipped } : {}),
  }
}

/** Every hole the model transcribed, with its real position in part coords. */
function holesFromSchema(schema: DrawingSchema): NonNullable<ParametricPart['holes']> {
  const holes: NonNullable<ParametricPart['holes']> = []
  for (const feature of schema.features ?? []) {
    if (feature.type?.toLowerCase() !== 'hole') continue
    const params = feature.params ?? {}
    const factor = unitFactor(typeof params.unit === 'string' ? params.unit : schema.units)
    const diameter = Number(params.diameter ?? 0) * factor
    if (!Number.isFinite(diameter) || diameter <= 0) continue
    const boltCircle = Number(params.boltCircleDiameter ?? params.boltCircle ?? 0)
    const count = Math.floor(Number(params.count ?? 0))
    const startAngle = Number(params.startAngle ?? 0)
    if (Number.isFinite(boltCircle) && boltCircle > 0 && Number.isFinite(count) && count > 0) {
      // One feature describes a whole bolt circle: expand it to real positions.
      for (let index = 0; index < Math.min(count, 48); index += 1) {
        const angle = ((startAngle || 0) + (index * 360) / count) * (Math.PI / 180)
        holes.push({ x: (boltCircle / 2) * Math.cos(angle), z: (boltCircle / 2) * Math.sin(angle), diameter })
      }
      continue
    }
    const positions = Array.isArray(params.positions) ? (params.positions as { x?: unknown; z?: unknown; diameter?: unknown }[]) : null
    if (positions && positions.length) {
      for (const raw of positions.slice(0, 48)) {
        const entry = raw as { x?: unknown; z?: unknown; diameter?: unknown }
        const x = Number(entry.x ?? 0) || 0
        const z = Number(entry.z ?? 0) || 0
        const own = Number(entry.diameter ?? 0)
        holes.push({ x, z, diameter: Number.isFinite(own) && own > 0 ? own * factor : diameter })
      }
      continue
    }
    holes.push({ x: Number(params.x ?? 0) || 0, z: Number(params.z ?? 0) || 0, diameter })
  }
  return holes
}

/** Latin spelling for frequent localized dimension words, so a drawing
 *  transcribed in Latvian or Russian still lands in the right slot. Applied
 *  before `dimKey` on the raw lowercase name. */
const nameTranslations: [RegExp, string][] = [
  [/ширин/, 'width'],
  [/длин/, 'length'],
  [/глубин/, 'depth'],
  [/толщин/, 'thickness'],
  [/высот/, 'height'],
  [/диаметр/, 'diameter'],
  [/отверсти/, 'hole'],
  [/расстояни/, 'distance'],
  [/garum/, 'length'],
  [/platum/, 'width'],
  [/augstum/, 'height'],
  [/biezum/, 'thickness'],
  [/dzilum/, 'depth'],
  [/caurum/, 'hole'],
  [/diametr/, 'diameter'],
  [/attālum|attalum/, 'attalum'],
  [/atkāl|atkal/, 'distance'],
]

function dimensionValue(schema: DrawingSchema, candidates: RegExp[]): number | undefined {
  const dims = schema.dimensions ?? []
  for (const pattern of candidates) {
    for (const dim of dims) {
      let name = (dim.name || '').toLowerCase()
      for (const [cyrillic, latin] of nameTranslations) {
        if (cyrillic.test(name)) { name = name.replace(cyrillic, latin); break }
      }
      const key = dimKey(name)
      if (key.length && pattern.test(key) && Number.isFinite(dim.value) && (dim.value ?? 0) > 0) {
        return (dim.value as number) * unitFactor(dim.unit ?? schema.units)
      }
    }
  }
  return undefined
}

/** A raw OpenAI-compatible usage block. */
interface RawUsage { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number }

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Abort the request controller when the outer dialog signal fires too. */
function linkSignals(outer: AbortSignal | undefined, controller: AbortController): AbortSignal {
  if (!outer) return controller.signal
  if (outer.aborted) controller.abort()
  else outer.addEventListener('abort', () => controller.abort(), { once: true })
  return controller.signal
}

interface StreamedAnswer { content: string; usage?: RawUsage }

/** Read `data:` SSE chunks token by token and report net progress. */
async function streamAnswer(response: Response, startedAt: number, onProgress?: (progress: AiProgress) => void): Promise<StreamedAnswer> {
  const body = response.body
  if (!body) throw new Error('ai.emptyResponse')
  const reader = body.getReader()
  const decoder = new TextDecoder()
  const flush = (piece: string, carry: StreamedAnswer): StreamedAnswer => {
    for (const rawLine of piece.split('\n')) {
      const line = rawLine.trim()
      if (!line.startsWith('data:')) continue
      const payload = line.slice(5).trim()
      if (payload === '[DONE]') continue
      try {
        const chunk = JSON.parse(payload) as { choices?: { delta?: { content?: unknown } }[]; usage?: RawUsage }
        const delta = contentText(chunk.choices?.[0]?.delta?.content)
        if (delta) carry.content += delta
        if (chunk.usage) carry.usage = chunk.usage
      } catch { /* half-delivered line: the next read completes it */ }
    }
    return carry
  }
  let buffer = ''
  const answer: StreamedAnswer = { content: '' }
  let lastEmit = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lastNewline = buffer.lastIndexOf('\n')
    if (lastNewline >= 0) {
      const ready = buffer.slice(0, lastNewline + 1)
      buffer = buffer.slice(lastNewline + 1)
      flush(ready, answer)
    }
    const now = Date.now()
    if (onProgress && now - lastEmit > 90) {
      lastEmit = now
      onProgress({
        percent: Math.min(97, (answer.content.length / EXPECTED_REPLY_CHARS) * 100),
        receivedChars: answer.content.length,
        streamed: true,
        elapsedMs: now - startedAt,
      })
    }
  }
  if (buffer.trim()) flush(buffer, answer)
  return answer
}

/** Single request to any OpenAI-compatible endpoint. Throws Error with i18n keys or messages. */
export async function requestAiSchema(options: {
  settings: AiSettings
  prompt: string
  unitLabel: 'mm' | 'inch'
  localeInstruction: string
  imageBase64?: string
  imageMime?: string
  signal?: AbortSignal
  onProgress?: (progress: AiProgress) => void
}): Promise<AiResult> {
  const { settings, prompt, unitLabel, localeInstruction, imageBase64, imageMime, signal, onProgress } = options
  if (!settings.aiEndpoint.trim()) throw new Error('ai.noEndpoint')
  const userContent: unknown[] = [{ type: 'text', text: `${localeInstruction}\n\nUser input: ${prompt}` || localeInstruction }]
  if (imageBase64) {
    userContent.push({ type: 'image_url', image_url: { url: `data:${imageMime || 'image/png'};base64,${imageBase64}` } })
  }
  const temperature = clamp(Number(settings.aiTemperature ?? 0.2) || 0.2, 0, 2)
  const maxTokens = Math.round(clamp(Number(settings.aiMaxTokens ?? 17000) || 17000, 256, 32000))
  const wantStream = settings.aiStream !== false
  const startedAt = Date.now()
  const controller = new AbortController()
  const seconds = Math.max(5, Number(imageBase64 ? (settings.aiImageTimeoutSeconds ?? 200) : (settings.aiTimeoutSeconds ?? 350)))
  // Remember why the controller aborted. The timeout used to look exactly like
  // the user pressing Stop, so a slow provider reported "request cancelled".
  let timedOut = false
  const timer = window.setTimeout(() => { timedOut = true; controller.abort() }, seconds * 1000)
  linkSignals(signal, controller)
  try {
    onProgress?.({ percent: 0, receivedChars: 0, streamed: false, elapsedMs: 0 })
    const url = chatCompletionsUrl(settings.aiEndpoint)
    const headers = {
      'Content-Type': 'application/json',
      ...(settings.aiApiKey.trim() ? { Authorization: `Bearer ${settings.aiApiKey.trim()}` } : {}),
    }
    const payload = {
      model: settings.aiModel || 'gpt-4o-mini',
      temperature,
      max_tokens: maxTokens,
      stream: wantStream,
      ...(wantStream ? { stream_options: { include_usage: true } } : {}),
      messages: [
        { role: 'system', content: buildSystemPrompt(unitLabel) },
        { role: 'user', content: userContent },
      ],
    }
    let response = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers,
      body: JSON.stringify(payload),
    })
    // Some OpenAI-compatible gateways reject the optional `stream_options`
    // field. Retry once without it instead of failing every streamed answer.
    if (!response.ok && wantStream && (response.status === 400 || response.status === 422)) {
      const fallback: Record<string, unknown> = { ...payload }
      delete fallback.stream_options
      response = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers,
        body: JSON.stringify(fallback),
      })
    }
    if (!response.ok) {
      throw new Error(`ai.httpError:${response.status}`)
    }
    let content = ''
    let rawUsage: RawUsage | undefined
    let usedStream = false
    const contentType = response.headers.get('content-type') ?? ''
    if (wantStream && response.body && !contentType.includes('application/json')) {
      // Some free gateways answer application/json to a stream request; in that
      // case fall through to the whole-body read below.
      const streamed = await streamAnswer(response, startedAt, onProgress)
      content = streamed.content
      rawUsage = streamed.usage
      usedStream = true
    }
    if (!content) {
      const payload = (await response.json()) as { choices?: { message?: { content?: unknown } }[]; usage?: RawUsage }
      content = contentText(payload.choices?.[0]?.message?.content)
      rawUsage = payload.usage
    }
    if (!content) throw new Error('ai.emptyResponse')
    const schema = extractJson(content)
    const result = partFromSchema(schema, defaultPart)
    const elapsedMs = Date.now() - startedAt
    result.usage = {
      promptTokens: Math.max(0, Math.round(rawUsage?.prompt_tokens ?? 0)),
      completionTokens: Math.max(1, Math.round(rawUsage?.completion_tokens ?? content.length / 3.8)),
      streamed: usedStream,
    }
    result.elapsedMs = elapsedMs
    onProgress?.({ percent: 100, receivedChars: content.length, streamed: wantStream, elapsedMs })
    return result
  } catch (error) {
    // A timeout abort is not a user cancellation: report it as a timeout so the
    // dialog and the toast can say what actually happened.
    if (timedOut) throw new Error('ai.timeout')
    throw error
  } finally {
    window.clearTimeout(timer)
  }
}

/**
 * Minimal ping used by "Pārbaudīt savienojumu" in Settings › AI. It performs a
 * real tiny completion so the status can honestly reach 100 %, or reports the
 * exact failure the endpoint answered with.
 */
export async function testAiConnection(settings: AiSettings): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const startedAt = Date.now()
  if (!settings.aiEndpoint.trim()) return { ok: false, latencyMs: 0, error: 'ai.noEndpoint' }
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 20000)
  try {
    const response = await fetch(chatCompletionsUrl(settings.aiEndpoint), {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(settings.aiApiKey.trim() ? { Authorization: `Bearer ${settings.aiApiKey.trim()}` } : {}),
      },
      body: JSON.stringify({
        model: settings.aiModel || 'gpt-4o-mini',
        temperature: clamp(Number(settings.aiTemperature ?? 0.2) || 0.2, 0, 2),
        // Some gateways reject tiny budgets (the old 8 was below their floor).
        max_tokens: 32,
        stream: false,
        messages: [{ role: 'user', content: 'ping' }],
      }),
    })
    if (!response.ok) return { ok: false, latencyMs: Date.now() - startedAt, error: `HTTP ${response.status}` }
    const payload = (await response.json()) as unknown
    const hasChoice = Array.isArray((payload as { choices?: unknown[] }).choices)
    if (!hasChoice) return { ok: false, latencyMs: Date.now() - startedAt, error: 'ai.invalidResponse' }
    return { ok: true, latencyMs: Date.now() - startedAt }
  } catch (error) {
    const message = error instanceof DOMException && error.name === 'AbortError'
      ? 'ai.timeout'
      : error instanceof Error ? error.message : String(error)
    return { ok: false, latencyMs: Date.now() - startedAt, error: message }
  } finally {
    window.clearTimeout(timer)
  }
}
