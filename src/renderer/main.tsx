import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import AppErrorBoundary from './components/AppErrorBoundary'
import { initFeaKernel } from './features/analysis/feaKernel'
import { initMeshKernel } from './features/mesh/meshKernel'
import { installWebBridge } from './webBridge'
import './i18n'
import './styles/global.css'
import './styles/ui.css'
import './styles/extras.css'

// Electron has a preload bridge; the browser build installs its own.
installWebBridge()

// Warm up the Rust/WASM kernels in the background so the first analysis and repair are fast.
void initFeaKernel()
void initMeshKernel()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>,
)
