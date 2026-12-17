import type { ViewportMode } from '../store/useToolStore'

const viewportModeKeys: Record<ViewportMode, string> = {
  shaded: 'app.viewportModeShaded',
  wireframe: 'app.viewportModeWireframe',
  ghost: 'app.viewportModeGhost',
  xray: 'app.viewportModeXray',
  skeleton: 'app.viewportModeSkeleton',
}

/** Translation key for a viewport display mode. */
export function viewportModeKey(mode: ViewportMode): string {
  return viewportModeKeys[mode]
}
