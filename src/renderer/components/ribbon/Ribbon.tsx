import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Cuboid, Eye, Grid2X2, Menu, PanelLeftClose, PanelRightClose, Sparkles } from 'lucide-react'
import { TAB_GROUPS, orderEntries, type RibbonEntry, type RibbonTab } from './commands'
import { useAppStore } from '../../store/useAppStore'
import { useMeshStore, useToolStore, type ActiveTool, type MeasureMode, type ViewKind, type ViewportMode } from '../../store/useToolStore'
import { SKETCH_SOLID_COMMANDS, SKETCH_TOOL_COMMANDS, type SketchSolidOperation, type SketchTool } from '../../features/sketch/types'
import { useSketchStore } from '../../store/useSketchStore'
import { CommandGlyph } from '../../icons/registry'
import type { GeneratedPartKind } from '../../features/geometry/standardParts'
import type { SurfaceOpKind } from '../../features/geometry/surfaceOps'
import type { SheetToolKind } from '../../features/geometry/sheetTools'

export type { RibbonTab }

export interface RibbonActions {
  newDocument(): void
  openDocument(): void
  saveDocument(): void
  notify(message?: string): void
  requestView(kind: ViewKind): void
  setTool(tool: ActiveTool): void
  startMeasure(mode: MeasureMode): void
  setViewportMode(mode: ViewportMode): void
  screenshot(): void
  importMesh(): void
  exportMesh(kind: 'stl' | 'obj' | 'ply' | 'glb'): void
  deleteSelectedMesh(): void
  splitBody(): void
  /** Separate an imported STL into the bodies it contains. */
  splitMeshParts(): void
  /** Drop the selected body onto the floor plane and centre it on X/Z. */
  groundSelectedMesh(): void
  combineMeshes(mode: 'union' | 'cut' | 'intersect'): void
  toggleSection(): void
  toggleBreakView(): void
  openLibrary(): void
  /** Solid part colors: one color for all solid trees or a color per solid tree. */
  openSolidColors(): void
  /** Solid skeleton view: pick how the inside of a solid part is shown. */
  openSkeletonView(): void
  /** Assembly tools dialog: mirror plane, form subassembly or dissolve subassembly. */
  openAssemblyTools(mode: 'mirror' | 'subassembly' | 'dissolve'): void
  /** Snap the selected component to the nearest visible component and enter mate mode. */
  magneticMate(): void
  /** Toggle the selected component (or its subassembly) between rigid and flexible. */
  toggleFlexible(): void
  /** Toggle mate mode, where Alt temporarily hides the hovered or selected face. */
  toggleAltFaces(): void
  /** Surface tools dialog: delete, replace or move a face, flatten or trim a surface. */
  openSurfaceTool(kind: SurfaceOpKind): void
  /** Sheet metal tools dialog: Vent or Tab and Slot. */
  openSheetTool(kind: SheetToolKind): void
  openAssemblyKits(kitId?: string): void
  addToLibrary(): void
  clearAll(): void
  addReference(): void
  openPartBuilder(kind: GeneratedPartKind): void
  openSketch(tool: SketchTool): void
  openSketchSolid(operation: SketchSolidOperation): void
  openSolidFeature(kind: 'fillet' | 'chamfer' | 'shell' | 'hole' | 'draft' | 'thicken'): void
  /** Emboss or engrave text on the selected body. */
  openTextOnBody(): void
  /** Thread the round bores that already exist in the selected part. */
  threadExisting(): void
  toggleFlatPattern(): void
  exportDxf(): void
  patternMeshes(mode: 'mirror' | 'linear' | 'circular'): void
  explodeMeshes(): void
  checkInterference(): void
  addDatum(kind: 'axis' | 'point' | 'plane'): void
  repairMesh(): void
  recogniseFeatures(): void
  openAi(mode: 'text' | 'vision'): void
  /** Open the problem-report form (fields + attachments). */
  reportProblem(): void
  /** Show the website QR code with copy, save and link actions. */
  symcadWebsite(): void
  /** Extended tools dialog: exchange, drawings, kinematics, FEA, standards, fits, AI, configurations, surfacing, scripting, history, TNP. */
  openAdvanced(tab?: string): void
  /** Manufacturing dialog: B-Rep, CAM, nesting, mates, cost, audit and more. */
  openManufacturing(tab?: string): void
  toggleMenu(): void
}

/**
 * Compact command bar: every command of the active workspace as an icon + name
 * chip. Chips wrap onto a second line instead of scrolling sideways, so the
 * whole tab stays visible in a short strip.
 */
export default function Ribbon({ tab, actions }: { tab: RibbonTab; actions: RibbonActions }) {
  const { t } = useTranslation()
  const aiEnabled = useAppStore((state) => state.aiEnabled)
  const textToCadEnabled = useAppStore((state) => state.textToCadEnabled)
  const visionEnabled = useAppStore((state) => state.visionEnabled)
  const gridVisible = useAppStore((state) => state.gridVisible)
  const axesVisible = useAppStore((state) => state.axesVisible)
  const toggleGrid = useAppStore((state) => state.toggleGrid)
  const toggleAxes = useAppStore((state) => state.toggleAxes)
  const treeVisible = useAppStore((state) => state.treeVisible)
  const propertiesVisible = useAppStore((state) => state.propertiesVisible)
  const toggleTree = useAppStore((state) => state.toggleTree)
  const toggleProperties = useAppStore((state) => state.toggleProperties)
  const iconOrder = useAppStore((state) => state.iconOrder)
  const hiddenCommands = useAppStore((state) => state.hiddenCommands)
  const ribbonShowLabels = useAppStore((state) => state.ribbonShowLabels)
  const ribbonLabelPosition = useAppStore((state) => state.ribbonLabelPosition)
  const iconLabelMode = useAppStore((state) => state.iconLabelMode)
  const sectionEnabled = useAppStore((state) => state.sectionEnabled)
  const tool = useToolStore((state) => state.tool)
  const measureMode = useToolStore((state) => state.measureMode)
  const viewportMode = useToolStore((state) => state.viewportMode)
  const setViewportMode = useToolStore((state) => state.setViewportMode)
  const meshCount = useMeshStore((state) => state.meshes.length)
  const sketchActive = useSketchStore((state) => state.active)
  const sketchTool = useSketchStore((state) => state.tool)

  const showNames = ribbonShowLabels && iconLabelMode !== 'icons'
  const ribbonClasses = `ribbon su-commandbar${showNames ? ' with-labels' : ''}${showNames && ribbonLabelPosition === 'right' ? ' labels-right' : ''}`
  const labelFor = (entry: RibbonEntry) => t(`app.${entry.key}`, { defaultValue: entry.label })
  const isActive = (entry: RibbonEntry) => {
    // The sketch tools live here only, so show which one is running.
    if (sketchActive && SKETCH_TOOL_COMMANDS[entry.key] === sketchTool) return true
    if (entry.key === 'measure' || entry.key === 'measureInspect') return tool === 'measure' && measureMode === 'distance'
    if (entry.key === 'measureSize' || entry.key === 'measureSizeInspect') return tool === 'measure' && measureMode === 'size'
    if (entry.key === 'dimAngle' || entry.key === 'measureAngle') return tool === 'measure' && measureMode === 'angle'
    if (entry.key === 'measureRadius' || entry.key === 'dimRadius' || entry.key === 'dimDiameter') return tool === 'measure' && measureMode === 'radius'
    if (entry.key === 'section' || entry.key === 'sectionInspect') return sectionEnabled
    if (entry.key === 'skeletonView') return viewportMode === 'xray' || viewportMode === 'skeleton' || viewportMode === 'wireframe' || viewportMode === 'ghost'
    return false
  }

  const run = (entry: RibbonEntry) => runRibbonEntry(entry, actions, `${labelFor(entry)} · ${t('app.upcoming')}`)

  const groups = TAB_GROUPS[tab].map((group) => ({
    ...group,
    entries: orderEntries(group.entries, iconOrder, hiddenCommands),
  }))

  return (
    <section className={ribbonClasses} aria-label={t('app.workspace')}>
      <div className="su-commandbar-flow">
        {groups.filter((group) => group.entries.length > 0).map((group) => (
          <Fragment key={`${tab}-${group.caption}`}>
            <span className="su-commandbar-group">{t(`app.${group.caption}`, { defaultValue: group.caption })}</span>
            {group.entries.map((entry) => (
              <button
                key={`${group.caption}-${entry.key}`}
                type="button"
                className={`su-commandbar-button${isActive(entry) ? ' active' : ''}${showNames ? '' : ' icon-only'}`}
                data-command={entry.key}
                title={labelFor(entry)}
                aria-label={labelFor(entry)}
                onClick={() => run(entry)}
              >
                <CommandGlyph name={entry.name} fallback={entry.icon} role={entry.role} size={18} />
                {showNames && <span>{labelFor(entry)}</span>}
              </button>
            ))}
          </Fragment>
        ))}

        {aiEnabled && (textToCadEnabled || visionEnabled) && (
          <Fragment>
            <span className="su-commandbar-group">SymCad AI</span>
            {textToCadEnabled && (
              <button type="button" className={`su-commandbar-button${showNames ? '' : ' icon-only'}`} data-command="textToCad" title={t('app.textToCad')} onClick={() => actions.openAi('text')}>
                <CommandGlyph name="textToCad" fallback={Sparkles} role="ai" size={18} />
                {showNames && <span>{t('app.textToCad')}</span>}
              </button>
            )}
            {visionEnabled && (
              <button type="button" className={`su-commandbar-button${showNames ? '' : ' icon-only'}`} data-command="drawingAnalysis" title={t('app.drawingAnalysis')} onClick={() => actions.openAi('vision')}>
                <CommandGlyph name="drawingAnalysis" fallback={Sparkles} role="ai" size={18} />
                {showNames && <span>{t('app.drawingAnalysis')}</span>}
              </button>
            )}
          </Fragment>
        )}

        <span className="su-commandbar-group">{t('app.view')}</span>
        <button type="button" className={`su-commandbar-button icon-only${viewportMode === 'shaded' ? ' active' : ''}`} title={t('app.viewportModeShaded')} aria-label={t('app.viewportModeShaded')} onClick={() => setViewportMode('shaded')}>
          <CommandGlyph name="cube" fallback={Cuboid} role="view" size={18} />
        </button>
        <button type="button" className={`su-commandbar-button icon-only${viewportMode === 'wireframe' ? ' active' : ''}`} title={t('app.viewportModeWireframe')} aria-label={t('app.viewportModeWireframe')} onClick={() => setViewportMode('wireframe')}>
          <CommandGlyph name="viewportWireframe" fallback={Box} role="view" size={18} />
        </button>
        <button type="button" className={`su-commandbar-button icon-only${viewportMode === 'ghost' ? ' active' : ''}`} title={t('app.viewportModeGhost')} aria-label={t('app.viewportModeGhost')} onClick={() => setViewportMode('ghost')}>
          <CommandGlyph name="viewportGhost" fallback={Eye} role="view" size={18} />
        </button>
        <button type="button" className={`su-commandbar-button icon-only${gridVisible ? ' active' : ''}`} title={t('app.grid')} aria-label={t('app.grid')} onClick={toggleGrid}>
          <CommandGlyph name="grid" fallback={Grid2X2} role="view" size={18} />
        </button>
        <button type="button" className={`su-commandbar-button icon-only${axesVisible ? ' active' : ''}`} title={t('app.axes')} aria-label={t('app.axes')} onClick={toggleAxes}>
          <CommandGlyph name="axes" fallback={Grid2X2} role="view" size={18} />
        </button>
      </div>

      <div className="su-commandbar-end">
        {meshCount > 0 && <span className="su-commandbar-note">{meshCount}</span>}
        <button type="button" className={`su-commandbar-icon${treeVisible ? ' on' : ''}`} title={treeVisible ? t('app.hide') : t('app.show')} aria-label={t('app.featureTree')} onClick={toggleTree}><PanelLeftClose size={16} /></button>
        <button type="button" className={`su-commandbar-icon${propertiesVisible ? ' on' : ''}`} title={propertiesVisible ? t('app.hide') : t('app.show')} aria-label={t('app.properties')} onClick={toggleProperties}><PanelRightClose size={16} /></button>
        <button type="button" className="su-commandbar-icon" title={t('app.menu')} aria-label={t('app.menu')} onClick={actions.toggleMenu}><Menu size={16} /></button>
      </div>
    </section>
  )
}

/**
 * Execute one ribbon entry. Shared by the ribbon and the command palette so
 * both always offer exactly the same commands.
 */
export function runRibbonEntry(entry: RibbonEntry, actions: RibbonActions, label: string, track = true) {
  // Anonymous usage statistics: only the fixed command key is counted, never
  // anything the user typed or opened. Self-tests pass track = false.
  if (track && typeof window !== 'undefined') {
    try { window.symcad?.telemetryFeature?.(entry.key) } catch { /* statistics never block a command */ }
  }
  const generated: Record<string, 'box' | 'cylinder' | 'sphere' | 'cone' | 'torus' | 'prism' | 'rib' | 'pipe' | 'bolt' | 'nut' | 'threadedRod' | 'threadedCylinder' | 'gear' | 'pulley' | 'sketch' | 'sheetMetalBracket' | 'universalHandle'> = {
      primitiveBox: 'box', cylinder: 'cylinder', sphere: 'sphere', cone: 'cone', torus: 'torus', prism: 'prism',
      rib: 'rib',
      pipe: 'pipe',
      nut: 'nut', gear: 'gear', pulley: 'pulley', universalHandle: 'universalHandle',
    }
    if (generated[entry.key]) {
      actions.openPartBuilder(generated[entry.key])
      return
    }
    // Sketch commands open the sketch workspace with that tool active.
    const sketchTool = SKETCH_TOOL_COMMANDS[entry.key]
    if (sketchTool) {
      actions.openSketch(sketchTool)
      return
    }
    // Extrude and friends turn the current sketch into a solid.
    const solidOperation = SKETCH_SOLID_COMMANDS[entry.key]
    if (solidOperation) {
      actions.openSketchSolid(solidOperation)
      return
    }
    const advancedTabs: Record<string, string> = {
      exportStep: 'exchange', exportIges: 'exchange', exportUrdf: 'exchange', technicalDrawing: 'drawings',
      bodyInspect: 'inspect',
      feaAnalysis: 'fea', simulation: 'simulation', standardParts: 'standards', fitsTolerances: 'fits',
      scripting: 'script', advancedTools: 'exchange',
    }
    if (advancedTabs[entry.key]) {
      actions.openAdvanced(advancedTabs[entry.key])
      return
    }
    if (entry.key === 'manufacturing') {
      actions.openManufacturing('brep')
      return
    }
    if (entry.key === 'manufacturingProject') {
      actions.openManufacturing('project')
      return
    }
    if (entry.key === 'manufacturingLabels') {
      actions.openManufacturing('labels')
      return
    }
    if (entry.key === 'manufacturingLaser') {
      actions.openManufacturing('laser')
      return
    }
    switch (entry.key) {
      case 'dimLinear': actions.startMeasure('distance'); break
      case 'dimAngle': actions.startMeasure('angle'); break
      case 'mirrorSolid': actions.patternMeshes('mirror'); break
      case 'arrayLinear': actions.patternMeshes('linear'); break
      case 'arrayCircular': actions.patternMeshes('circular'); break
      case 'insertComponent': case 'insertExisting': actions.openLibrary(); break
      case 'assemblyKits': actions.openAssemblyKits(); break
      case 'boxWithLid': actions.openAssemblyKits('boxLid'); break
      case 'viewCubeLabel': actions.requestView('isometric'); break
      case 'explodeView': actions.explodeMeshes(); break
      case 'interference': actions.checkInterference(); break
      case 'datumAxis': actions.addDatum('axis'); break
      case 'datumPoint': actions.addDatum('point'); break
      case 'plane': case 'pickPlane': actions.addDatum('plane'); break
      case 'trimSurface': actions.openSurfaceTool('trim'); break
      case 'surfaceDeleteFace': actions.openSurfaceTool('deleteFace'); break
      case 'surfaceReplaceFace': actions.openSurfaceTool('replaceFace'); break
      case 'surfaceMoveFace': actions.openSurfaceTool('moveFace'); break
      case 'surfaceFlatten': actions.openSurfaceTool('flatten'); break
      case 'sheetVent': actions.openSheetTool('vent'); break
      case 'sheetTabSlot': actions.openSheetTool('tabSlot'); break
      case 'sheetFromSurface': actions.openPartBuilder('sheetMetalBracket'); break
      // "Joint" assembles the selected bodies into one solid.
      case 'joint': actions.combineMeshes('union'); break
      case 'ground': actions.groundSelectedMesh(); break
      case 'surfaceSweep': case 'surfaceLoft':
        actions.notify(label); break
      case 'meshRepair': actions.repairMesh(); break
      case 'recognise': case 'recogniseInspect': actions.recogniseFeatures(); break
      case 'measure': case 'measureInspect': actions.startMeasure('distance'); break
      case 'measureSize': actions.startMeasure('size'); break
      case 'measureAngle': actions.startMeasure('angle'); break
      case 'measureRadius': actions.startMeasure('radius'); break
      case 'dimRadius': case 'dimDiameter': actions.startMeasure('radius'); break
      case 'sheetLabel': actions.toggleFlatPattern(); break
      case 'dxfLabel': actions.exportDxf(); break
      case 'templateLabel': actions.openPartBuilder('sheetMetalBracket'); break
      case 'partBuilder': actions.openPartBuilder('box'); break
      case 'fillet': actions.openSolidFeature('fillet'); break
      case 'chamfer': actions.openSolidFeature('chamfer'); break
      case 'shell': actions.openSolidFeature('shell'); break
      case 'hole': actions.openSolidFeature('hole'); break
      case 'textOnBody': actions.openTextOnBody(); break
      case 'thread': actions.threadExisting(); break
      case 'draft': actions.openSolidFeature('draft'); break
      case 'thicken': case 'surfaceThicken': actions.openSolidFeature('thicken'); break
      case 'screenshot': actions.screenshot(); break
      case 'reportProblem': actions.reportProblem(); break
      case 'symcadWebsite': actions.symcadWebsite(); break
      case 'importMesh': case 'importMeshInsert': actions.importMesh(); break
      case 'exportStl': actions.exportMesh('stl'); break
      case 'exportObj': actions.exportMesh('obj'); break
      case 'exportPly': actions.exportMesh('ply'); break
      case 'exportGlb': actions.exportMesh('glb'); break
      case 'deleteMesh': actions.deleteSelectedMesh(); break
      case 'splitBody': actions.splitBody(); break
      case 'splitMeshParts': actions.splitMeshParts(); break
      case 'cutMesh': actions.combineMeshes('cut'); break
      case 'mergeMeshes': actions.combineMeshes('union'); break
      case 'intersectMeshes': actions.combineMeshes('intersect'); break
      case 'booleanCut': actions.combineMeshes('cut'); break
      case 'booleanUnion': actions.combineMeshes('union'); break
      case 'booleanIntersect': actions.combineMeshes('intersect'); break
      case 'section': case 'sectionInspect': actions.toggleSection(); break
      case 'breakView': actions.toggleBreakView(); break
      case 'sketchPicture': actions.openSketch('select'); break
      case 'library': actions.openLibrary(); break
      case 'solidColors': actions.openSolidColors(); break
      case 'skeletonView': actions.openSkeletonView(); break
      case 'mirrorComponents': actions.openAssemblyTools('mirror'); break
      case 'formSubassembly': actions.openAssemblyTools('subassembly'); break
      case 'dissolveSubassembly': actions.openAssemblyTools('dissolve'); break
      case 'magneticMate': actions.magneticMate(); break
      case 'flexibleComponent': actions.toggleFlexible(); break
      case 'altHiddenFaces': actions.toggleAltFaces(); break
      case 'addToLibrary': actions.addToLibrary(); break
      case 'clearAll': actions.clearAll(); break
      case 'reference': actions.addReference(); break
      case 'fitView': actions.requestView('fit'); break
      case 'zoomIn': actions.requestView('zoomIn'); break
      case 'zoomOut': actions.requestView('zoomOut'); break
      case 'isometric': actions.requestView('isometric'); break
      case 'front': actions.requestView('front'); break
      case 'top': actions.requestView('top'); break
      case 'right': actions.requestView('right'); break
      // Solid-tab printer-bed views (same cameras as the home-tab buttons).
      case 'viewFrontXy': actions.requestView('front'); break
      case 'viewBaseXz': actions.requestView('top'); break
      case 'viewSideYz': actions.requestView('right'); break
      case 'viewBottom': actions.requestView('bottom'); break
      case 'viewIso3d': actions.requestView('isometric'); break
      default: actions.notify(label)
    }
  }
