import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './src/renderer/App'
import packageJson from './package.json'
import './src/renderer/i18n'
import './src/renderer/styles/global.css'
import './src/renderer/styles/ui.css'
import './src/renderer/styles/extras.css'

/** Minimal stand-in for the preload bridge so the renderer can boot in a browser. */
const stub = new Proxy({}, {
  get(_target, property) {
    const name = String(property)
    if (name === 'then') return undefined
    if (name === 'listIconThemes') return () => Promise.resolve([])
    if (name === 'getAppVersion') return () => Promise.resolve(packageJson.version)
    if (name === 'getRecentDesigns' || name === 'listAutosaves' || name === 'listRecent') return () => Promise.resolve([])
    if (name === 'openDocumentPath') return async (filePath: string) => {
      const base = String(filePath).split(/[\\/]/).pop() ?? ''
      try {
        const response = await fetch(`/demo/${encodeURIComponent(base)}`)
        if (!response.ok) return { canceled: true }
        return { canceled: false, contents: await response.text(), filePath }
      } catch {
        return { canceled: true }
      }
    }
    if (name.startsWith('on')) return () => () => undefined
    return () => Promise.resolve(undefined)
  },
}) as unknown as typeof window.symcad

window.symcad = stub

// Exposed so the same checks the Run-Tests panel runs can be driven from a
// browser harness without clicking through the whole UI.
;(window as unknown as Record<string, unknown>).__symcadRunSelfTests = async () => {
  const { runSelfTests } = await import('./src/renderer/features/selfTest/suite')
  return runSelfTests()
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
