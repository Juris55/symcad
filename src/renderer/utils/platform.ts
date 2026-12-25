/** True in the browser build, where web bridge replaces the Electron preload. */
export function isWebBuild(): boolean {
  return typeof window !== 'undefined' && Boolean(window.symcad?.isWeb)
}
