// Icons are React components in the renderer; the shared module only defines data shapes.
import type { ProblemReportDelivery, ProblemReportRequest, ProblemReportResult } from './problemReport'
import type { UpdateAsset, UpdateChannel, UpdateEvent } from './update'
import type { SupportedLanguage } from '../renderer/i18n/resources'

export interface OpenFileResult {
  canceled: boolean
  filePath?: string
  contents?: string
}

export interface SaveFileRequest {
  contents: string
  suggestedName?: string
  /** How many `.bakN` copies of the previous file to keep (0 disables). */
  backupCount?: number
}

export interface SaveFileResult {
  canceled: boolean
  filePath?: string
  /** Extra information shown to the user, e.g. a fallback save location. */
  message?: string
}

export interface OpenThemeResult {
  canceled: boolean
  filePath?: string
  contents?: string
}

export interface SaveThemeRequest {
  contents: string
  suggestedName: string
}

/// Icon command ids understood by the bundled SymCad Color theme and by
/// user icon packs found in `icon-themes/` folders (userData or resources).
const ICON_COMMAND_LIST = [
  'new', 'open', 'save', 'import', 'export', 'exportObj', 'exportPly', 'exportGlb', 'print',
  'undo', 'redo', 'cut', 'copy', 'delete',
  'zoomIn', 'zoomOut', 'visibility', 'panelLeft', 'panelRight',
  'settings', 'theme', 'template', 'play', 'screenshot', 'measure',
  'grid', 'axes', 'home', 'folder', 'cube', 'help', 'website', 'select', 'exit',
  'sketch', 'line', 'circle', 'circleCenter', 'circle3pt', 'arc', 'arcCenter',
  'rect', 'rectCenter', 'square', 'squareCenter', 'polygon', 'polygonCenter',
  'polyline', 'point', 'slot', 'ellipse', 'spline', 'text', 'gear',
  'construction', 'offset', 'mirror', 'move', 'rotate', 'trim', 'extend', 'break', 'erase',
  'constrainHorizontal', 'constrainVertical', 'constrainParallel', 'constrainPerpendicular',
  'constrainEqual', 'constrainTangent', 'constrainCoincident', 'constrainConcentric', 'constrainCollinear', 'constrainMidpoint', 'constrainFix', 'constrainSymmetry', 'constrainPointOnLine',
  'fillet', 'filletAll', 'chamfer', 'dimLinear', 'dimDiameter', 'dimRadius', 'dimAngle',
  'arrayLinear', 'arrayCircular', 'project',
  'extrude', 'revolve', 'sweep', 'loft', 'box', 'cylinder', 'sphere', 'cone', 'torus',
  'prism', 'rib', 'pipe', 'hole', 'thread', 'shell', 'thicken', 'draft',
  'booleanCut', 'booleanUnion', 'booleanIntersect', 'splitBody', 'splitMeshParts', 'trimSurface', 'section', 'measureSize',
  'nut', 'screw', 'pulley', 'view', 'plane', 'datumAxis', 'datumPoint', 'pickPlane',
  'insertComponent', 'insertExisting', 'assemblyKits', 'joint', 'explode', 'ground',
  'interference', 'ai', 'recognise', 'sheet',
  'viewFront', 'viewBack', 'viewLeft', 'viewRight', 'viewTop', 'viewBottom',
  'viewIso', 'viewCube', 'dxf', 'light', 'dark', 'language', 'pan',
  'step', 'iges', 'drawing', 'fea', 'fastener', 'fits', 'script', 'advanced',
  // Unique ribbon command icon ids (one per button).
  'selectSketch',
  'sharpPoint',
  'sketchPicture',
  'moveSketch',
  'rotateSketch',
  'mirrorSketch',
  'copySketch',
  'chamferSketch',
  'patternSketch',
  'linearSketch',
  'dimPath',
  'dimAngleAxis',
  'solidColors',
  'partBuilder',
  'extrudeCut',
  'revolveCut',
  'sweepCut',
  'primitiveBox',
  'boxWithLid',
  'universalHandle',
  'textOnBody',
  'mirrorSolid',
  'solidColorsSolid',
  'viewFrontXy',
  'viewBaseXz',
  'viewSideYz',
  'viewIso3d',
  'skeletonView',
  'surfaceExtrude',
  'surfaceRevolve',
  'surfaceSweep',
  'surfaceLoft',
  'surfaceThicken',
  'sheetFromSurface',
  'surfaceDeleteFace',
  'surfaceReplaceFace',
  'surfaceMoveFace',
  'surfaceFlatten',
  'importMesh',
  'exportStl',
  'deleteMesh',
  'cutMesh',
  'mergeMeshes',
  'intersectMeshes',
  'meshRepair',
  'sheetLabel',
  'dxfLabel',
  'templateLabel',
  'viewCubeLabel',
  'sheetVent',
  'sheetTabSlot',
  'measureAngle',
  'measureRadius',
  'fitView',
  'isometric',
  'front',
  'top',
  'right',
  'symcadWebsite',
  'reportProblem',
  'exportStep',
  'exportIges',
  'exportUrdf',
  'bodyInspect',
  'technicalDrawing',
  'feaAnalysis',
  'simulation',
  'standardParts',
  'fitsTolerances',
  'scripting',
  'advancedTools',
  'manufacturing',
  'manufacturingProject',
  'manufacturingLabels',
  'manufacturingLaser',
  'measureInspect',
  'measureSizeInspect',
  'sectionInspect',
  'breakView',
  'recogniseInspect',
  'explodeView',
  'mirrorComponents',
  'magneticMate',
  'flexibleComponent',
  'formSubassembly',
  'dissolveSubassembly',
  'altHiddenFaces',
  'importMeshInsert',
  'exportStlInsert',
  'exportGlbInsert',
  'library',
  'addToLibrary',
  'clearAll',
  'reference',
  'textToCad',
  'drawingAnalysis',
  'viewportWireframe',
  'viewportGhost',
] as const

/** All icon command ids in one place for runtime scanning and pack validation. */
export const ALL_ICON_COMMANDS: readonly IconStringName[] = ICON_COMMAND_LIST

type IconStringName = (typeof ICON_COMMAND_LIST)[number]

export type IconCommandName = IconStringName
/** Backwards-compatible alias used by the ribbon and icon settings. */
export type CommandIconName = IconCommandName

export interface IconThemeAsset {
  id: string
  label: string
  icons: Partial<Record<IconCommandName, string>>
}

export interface IconThemeImportResult {
  canceled: boolean
  /** The pack as it now reads from disk, so the UI can select it at once. */
  theme?: IconThemeAsset
  /** Why the folder was rejected (`not-a-pack`, `copy-failed`, …). */
  error?: string
}

export interface ScreenshotSaveRequest {
  /** PNG image, base64-encoded (without data URL prefix). */
  data: string
  suggestedName?: string
}

export interface BinaryFileRequest {
  /** File contents, base64-encoded for binary transfers. */
  data: string
  suggestedName?: string
  /** Save dialog title. */
  title?: string
  /** How `data` is encoded; defaults to UTF-8 text. */
  encoding?: 'utf8' | 'base64'
}

export type LastAutosaveResult = { contents?: string; savedAt?: number }

/**
 * Where Settings → Updates looks for a new build when the field is left empty.
 * The download repository publishes one GitHub release per version, so the
 * check works without any manifest to host.
 */
export const DEFAULT_UPDATE_FEED = 'github:Juris55/symcad-downloads'

export type {
  MachineInfoInput,
  ProblemReportAttachments,
  ProblemReportDelivery,
  ProblemReportFields,
  ProblemReportRequest,
  ProblemReportResult,
} from './problemReport'

export interface AutosaveEntry {
  /** File name inside the autosave history folder. */
  file: string
  savedAt: number
  size: number
}

export type AppFolder = 'userData' | 'documents'

export interface SaveAutosaveRequest {
  contents: string
  /** How many history copies to keep; 0 keeps only the latest file. */
  historyLimit?: number
}

export interface MeshOpenResult {
  canceled: boolean
  filePath?: string
  fileName?: string
  /** Raw file bytes (base64) for STL/OBJ parsing in the renderer. */
  dataBase64?: string
}

/** Parts of the downloadable tutorial truck model, in load order. */
export const TRUCK_MODEL_FILES = ['body', 'wheel-0', 'wheel-1', 'wheel-2', 'wheel-3', 'antennas'] as const
export const TRUCK_RELEASE_REPO = 'Juris55/symcad-downloads'

/** Result of loading one part of the downloadable tutorial model. */
export interface TutorialModelResult {
  ok: boolean
  /** STL bytes, base64-encoded. */
  dataBase64?: string
  /** Where the bytes came from: local cache, dev files or the download. */
  source?: 'cache' | 'local' | 'download'
  error?: string
}

/** Release asset name on the download repository, e.g. `model-truck-body.stl`. */
export function tutorialModelAssetName(file: string): string {
  return `model-truck-${file}.stl`
}

/** Release URL for one tutorial model part. */
export function tutorialModelUrl(file: string, version: string, baseUrl?: string): string {
  const base = baseUrl?.trim()
    ? baseUrl.trim().replace(/\/+$/, '')
    : `https://github.com/${TRUCK_RELEASE_REPO}/releases/download/v${version}`
  return `${base}/${tutorialModelAssetName(file)}`
}

export interface LibraryCategory {
  id: string
  name: string
}

export interface LibraryItem {
  id: string
  name: string
  categoryId: string
  createdAt: number
  /** STL bytes (base64) baked into world space. */
  dataBase64: string
  /** Built-in catalogue entries keep their translation key + spec detail, so the
   *  name re-renders in every interface language instead of freezing at hydrate. */
  labelKey?: string
  detail?: string
  /**
   * Parametric recipe of a part made by SymCad's own generators. When it is
   * present the item is rebuilt from parameters instead of the baked mesh, so
   * a part inserted from the library can be edited exactly like a new one.
   */
  spec?: { kind: string; params: Record<string, number>; meta?: Record<string, string> }
}

export interface LibraryData {
  version: 1
  categories: LibraryCategory[]
  items: LibraryItem[]
}

export interface ImageOpenResult {
  canceled: boolean
  filePath?: string
  /** `data:` URL ready for an `<img>` element. */
  dataUrl?: string
}

export type LogLevelName = 'error' | 'warn' | 'info' | 'debug'

/** How the checked release was found. */
export type UpdateCheckSource = 'github-api' | 'github-atom' | 'github-html' | 'manifest' | 'cache'

export interface UpdateCheckResult {
  ok: boolean
  /** Version this build reports. */
  current: string
  /** Newest published version, when the feed answered. */
  latest?: string
  /** Page the user can open to download the new build. */
  url?: string
  /** Release notes / changelog excerpt. */
  notes?: string
  /** Machine-readable failure reason (`no-feed`, `http-404`, `timeout`, …). */
  error?: string
  checkedAt?: number
  /** Files attached to the release, when the feed lists them. */
  assets?: UpdateAsset[]
  /** The file that fits this machine, when one could be picked. */
  asset?: UpdateAsset
  /** Which reader produced `latest` (API, feed fallback, manifest or cache). */
  source?: UpdateCheckSource
  /**
   * True when every online source failed and the last known release was used.
   * The check still reports `ok: true`, so Settings shows data instead of a
   * permanent HTTP error.
   */
  cached?: boolean
}

export interface SymCadBridge {
  /** True only in the browser build, where webBridge.ts replaces the preload. */
  isWeb?: boolean
  getAppVersion(): Promise<string>
  /** Read the newest version from a JSON manifest or a `github:owner/repo` feed. */
  checkForUpdates(feed: string, channel?: UpdateChannel): Promise<UpdateCheckResult>
  /** Turn the background check/download on or off (persisted by the main process). */
  setAutoUpdate(enabled: boolean): Promise<void>
  /** Use a different feed for the background check (persisted by the main process). */
  setUpdateFeed(feed: string): Promise<boolean>
  /** Choose the stable or beta update channel (persisted by the main process). */
  setUpdateChannel(channel: UpdateChannel): Promise<boolean>
  /** Latest background update event, so a late subscriber sees the current state. */
  getUpdateState(): Promise<UpdateEvent | null>
  /** Subscribe to background update events; returns an unsubscribe function. */
  onUpdateEvent(callback: (event: UpdateEvent) => void): () => void
  /** Download the file picked for this machine. */
  downloadUpdate(): Promise<{ ok: boolean; error?: string }>
  /** Run the downloaded installer / open the downloaded package. */
  installUpdate(): Promise<{ ok: boolean; error?: string }>
  /** Check the feed right now instead of waiting for the next interval. */
  checkUpdateNow(): Promise<UpdateEvent | null>
  /** Do not offer this version again. */
  skipUpdate(version: string): Promise<boolean>
  /** Open a download page in the system browser (http/https only). */
  openExternalUrl(url: string): Promise<boolean>
  /** Headless/self-test save to an explicit `.symcad` path (no dialog). */
  writeDocumentPath(filePath: string, contents: string): Promise<{ ok: boolean; message?: string }>
  openDocument(): Promise<OpenFileResult>
  openDocumentPath(filePath: string): Promise<OpenFileResult>
  takePendingDocument(): Promise<OpenFileResult>
  saveDocument(request: SaveFileRequest): Promise<SaveFileResult>
  openJson(): Promise<OpenFileResult>
  saveJson(request: SaveFileRequest): Promise<SaveFileResult>
  openTheme(): Promise<OpenThemeResult>
  saveTheme(request: SaveThemeRequest): Promise<SaveFileResult>
  listIconThemes(): Promise<IconThemeAsset[]>
  /** Pick a folder with theme.json + mapping.json + icons/ and install it.
   *  A path given here skips the picker (automation and self-tests). */
  importIconTheme(sourceDir?: string): Promise<IconThemeImportResult>
  /** Open the writable user icon-pack folder in Explorer. */
  openIconThemeFolder(): Promise<boolean>
  createDesktopShortcut(): Promise<{ success: boolean; message: string }>
  createStartMenuShortcut(): Promise<{ success: boolean; message: string }>
  /** Collect a problem report into a folder and deliver it. */
  submitProblemReport(request: ProblemReportRequest): Promise<ProblemReportResult>
  /** Collect the report, copy its text and open the WhatsApp support group. */
  submitProblemReportToWhatsApp(request: ProblemReportRequest): Promise<ProblemReportResult>
  /** Open a report folder created by `submitProblemReport`. */
  openProblemReportFolder(folder: string): Promise<boolean>
  /** Send a tiny test message through the configured endpoint. */
  testProblemReport(endpoint: string): Promise<{ delivery: ProblemReportDelivery; detail?: string }>
  saveScreenshot(request: ScreenshotSaveRequest): Promise<SaveFileResult>
  captureWindowShot(): Promise<SaveFileResult>
  openImage(): Promise<ImageOpenResult>
  openMeshFile(): Promise<MeshOpenResult>
  /** Load one part of the tutorial truck model (cached, or downloaded on demand). */
  loadTutorialModel(file: string): Promise<TutorialModelResult>
  loadLibrary(): Promise<LibraryData>
  saveLibrary(data: LibraryData): Promise<{ success: boolean; message?: string }>
  libraryStatus(): Promise<{ file: string; exists: boolean; size: number }>
  exportFile(request: BinaryFileRequest): Promise<SaveFileResult>
  saveAutosave(request: SaveAutosaveRequest): Promise<boolean>
  readAutosave(file?: string): Promise<LastAutosaveResult>
  listAutosaves(): Promise<AutosaveEntry[]>
  openAppFolder(kind: AppFolder): Promise<boolean>
  setUiZoom(factor: number): Promise<void>
  minimizeWindow(): Promise<void>
  toggleMaximizeWindow(): Promise<void>
  setWindowMaximized(maximized: boolean): Promise<void>
  closeWindow(): Promise<void>
  /** Quit the whole application (saves the window state and applies a ready update). */
  quitApp(): Promise<void>
  setLogLevel(level: LogLevelName): Promise<void>
  setDevTools(enabled: boolean): Promise<void>
  /** Tell the main process which interface language native dialogs and menus use. */
  setLanguage(language: SupportedLanguage): Promise<void>
  /** Count one command/feature use for the anonymous usage statistics. */
  telemetryFeature(key: string): void
  /** Whether anonymous usage statistics are enabled (persisted by the main process). */
  getTelemetryEnabled(): Promise<boolean>
  /** Turn anonymous usage statistics on or off (persisted by the main process). */
  setTelemetryEnabled(enabled: boolean): Promise<void>
  /** Renderer diagnostics (performance timings) in the same log file. */
  log(message: string, data?: Record<string, unknown>): Promise<void>
  /** Folder used by every file dialog; remembered across sessions. */
  getDefaultFolder(): Promise<string>
  chooseDefaultFolder(): Promise<{ canceled: boolean; folder?: string }>
}
