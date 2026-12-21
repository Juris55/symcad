import { RIBBON_TABS, TAB_GROUPS } from '../../../components/ribbon/commands'
import { runRibbonEntry, type RibbonActions } from '../../../components/ribbon/Ribbon'
import { check, type SelfTestCase } from '../kit'

/** Records which action a ribbon command wired itself to. */
function recorder(): { actions: RibbonActions; calls: string[] } {
  const calls: string[] = []
  const hit = (name: string) => (...args: unknown[]) => { calls.push(`${name}(${args.filter((arg) => typeof arg !== 'object').join(', ')})`) }
  const actions: RibbonActions = {
    newDocument: hit('newDocument') as RibbonActions['newDocument'],
    openDocument: hit('openDocument') as RibbonActions['openDocument'],
    saveDocument: hit('saveDocument') as RibbonActions['saveDocument'],
    notify: hit('notify') as RibbonActions['notify'],
    requestView: hit('requestView') as RibbonActions['requestView'],
    setTool: hit('setTool') as RibbonActions['setTool'],
    startMeasure: hit('startMeasure') as RibbonActions['startMeasure'],
    setViewportMode: hit('setViewportMode') as RibbonActions['setViewportMode'],
    screenshot: hit('screenshot') as RibbonActions['screenshot'],
    importMesh: hit('importMesh') as RibbonActions['importMesh'],
    exportMesh: hit('exportMesh') as RibbonActions['exportMesh'],
    deleteSelectedMesh: hit('deleteSelectedMesh') as RibbonActions['deleteSelectedMesh'],
    splitBody: hit('splitBody') as RibbonActions['splitBody'],
    splitMeshParts: hit('splitMeshParts') as RibbonActions['splitMeshParts'],
    groundSelectedMesh: hit('groundSelectedMesh') as RibbonActions['groundSelectedMesh'],
    combineMeshes: hit('combineMeshes') as RibbonActions['combineMeshes'],
    toggleSection: hit('toggleSection') as RibbonActions['toggleSection'],
    toggleBreakView: hit('toggleBreakView') as RibbonActions['toggleBreakView'],
    openLibrary: hit('openLibrary') as RibbonActions['openLibrary'],
    openSolidColors: hit('openSolidColors') as RibbonActions['openSolidColors'],
    openSkeletonView: hit('openSkeletonView') as RibbonActions['openSkeletonView'],
    openAssemblyTools: hit('openAssemblyTools') as RibbonActions['openAssemblyTools'],
    openSurfaceTool: hit('openSurfaceTool') as RibbonActions['openSurfaceTool'],
    openSheetTool: hit('openSheetTool') as RibbonActions['openSheetTool'],
    magneticMate: hit('magneticMate') as RibbonActions['magneticMate'],
    toggleFlexible: hit('toggleFlexible') as RibbonActions['toggleFlexible'],
    toggleAltFaces: hit('toggleAltFaces') as RibbonActions['toggleAltFaces'],
    openAssemblyKits: hit('openAssemblyKits') as RibbonActions['openAssemblyKits'],
    addToLibrary: hit('addToLibrary') as RibbonActions['addToLibrary'],
    clearAll: hit('clearAll') as RibbonActions['clearAll'],
    addReference: hit('addReference') as RibbonActions['addReference'],
    openPartBuilder: hit('openPartBuilder') as RibbonActions['openPartBuilder'],
    openSketch: hit('openSketch') as RibbonActions['openSketch'],
    openSketchSolid: hit('openSketchSolid') as RibbonActions['openSketchSolid'],
    openSolidFeature: hit('openSolidFeature') as RibbonActions['openSolidFeature'],
    openTextOnBody: hit('openTextOnBody') as RibbonActions['openTextOnBody'],
    threadExisting: hit('threadExisting') as RibbonActions['threadExisting'],
    toggleFlatPattern: hit('toggleFlatPattern') as RibbonActions['toggleFlatPattern'],
    exportDxf: hit('exportDxf') as RibbonActions['exportDxf'],
    patternMeshes: hit('patternMeshes') as RibbonActions['patternMeshes'],
    explodeMeshes: hit('explodeMeshes') as RibbonActions['explodeMeshes'],
    checkInterference: hit('checkInterference') as RibbonActions['checkInterference'],
    addDatum: hit('addDatum') as RibbonActions['addDatum'],
    repairMesh: hit('repairMesh') as RibbonActions['repairMesh'],
    recogniseFeatures: hit('recogniseFeatures') as RibbonActions['recogniseFeatures'],
    openAi: hit('openAi') as RibbonActions['openAi'],
    reportProblem: hit('reportProblem') as RibbonActions['reportProblem'],
    symcadWebsite: hit('symcadWebsite') as RibbonActions['symcadWebsite'],
    openAdvanced: hit('openAdvanced') as RibbonActions['openAdvanced'],
    openManufacturing: hit('openManufacturing') as RibbonActions['openManufacturing'],
    toggleMenu: hit('toggleMenu') as RibbonActions['toggleMenu'],
  }
  return { actions, calls }
}

const wiredEntries = RIBBON_TABS.flatMap((tab) =>
  TAB_GROUPS[tab].flatMap((group) => group.entries.filter((entry) => entry.wired).map((entry) => ({ tab, group: group.caption, entry }))),
)

const ribbonCases: SelfTestCase[] = [
  {
    group: 'Pogas',
    name: 'Visi aktīvie ribbon kasete savienoti ar darbību',
    run: () => {
      const dead: string[] = []
      for (const { entry } of wiredEntries) {
        const { actions, calls } = recorder()
        runRibbonEntry(entry, actions, entry.label, false)
        if (!calls.length) dead.push(`${entry.label} (${entry.key})`)
      }
      return check(dead.length === 0, `${wiredEntries.length} aktīvas komandas izsauc darbību`, `nav savienotas: ${dead.slice(0, 12).join(', ')}`)
    },
  },
  {
    group: 'Pogas',
    name: 'Katrā cilnē ir komandas',
    run: () => {
      const empty = RIBBON_TABS.filter((tab) => TAB_GROUPS[tab].every((group) => group.entries.length === 0))
      return check(empty.length === 0, `${RIBBON_TABS.length} cilnes ar komandām`, `tukšas cilnes: ${empty.join(', ')}`)
    },
  },
  {
    group: 'Pogas',
    name: 'Skices rīki atver skici',
    run: () => {
      const sketchEntries = wiredEntries.filter(({ entry }) => entry.role === 'sketch')
      const wrong: string[] = []
      for (const { entry } of sketchEntries) {
        const { actions, calls } = recorder()
        runRibbonEntry(entry, actions, entry.label, false)
        if (!calls.some((call) => call.startsWith('openSketch(') || call.startsWith('setTool(') || call.startsWith('notify('))) wrong.push(entry.label)
      }
      return check(wrong.length === 0, `${sketchEntries.length} skices komandas atver skici`, `nav saistītas ar skici: ${wrong.join(', ')}`)
    },
  },
]

export default ribbonCases
