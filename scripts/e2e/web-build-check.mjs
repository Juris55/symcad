// Permanent browser check for the web build in out/web/.
//
//   npm run test:web
//   node scripts/e2e/web-build-check.mjs edge
//   node scripts/e2e/web-build-check.mjs firefox
//
// The script serves out/web/ itself, starts a headless browser and checks real
// user paths: open and reject .symcad files, save with Ctrl+S, download exports
// with cleaned names, autosave and restore after a page reload, browser-only UI
// guards and the sketch AutoTrace image upload. Chrome and Edge use CDP;
// Firefox uses its built-in WebDriver BiDi endpoint so a second engine is
// tested for file open and download behaviour.
import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { extname, join, normalize, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { deflateSync } from 'node:zlib'
import { connectBidi } from './bidi.mjs'
import { connect as connectCdp } from './cdp.mjs'
import { log, root } from './lib.mjs'

const NOISE = /WebGL|ResizeObserver|GPU stall|Electron Security|favicon|Failed to load resource|localstorage-file/i
const OPEN_DOC_NAME = 'Web Open Test'
const LIBRARY_CATEGORY = 'WebTestCat'
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
}

process.env.SYMCAD_CDP_TIMEOUT ??= '120000'
const webDir = resolve(root, 'out', 'web')
const requestedBrowser = (process.argv[2] ?? process.env.SYMCAD_WEB_BROWSER ?? 'chrome').toLowerCase()
const browserName = requestedBrowser === 'edge' ? 'edge' : requestedBrowser === 'firefox' ? 'firefox' : 'chrome'
const browserLabel = browserName === 'firefox' ? 'Mozilla Firefox' : browserName === 'edge' ? 'Microsoft Edge' : 'Google Chrome'
const debugPort = Number(process.env.SYMCAD_CDP_PORT ?? 9400 + (process.pid % 300))
const failures = []
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 500))
  if (!ok) failures.push(`${label}${detail === undefined ? '' : `: ${JSON.stringify(detail).slice(0, 300)}`}`)
}

const waitFor = async (test, label, timeoutMs = 30000) => {
  const deadline = Date.now() + timeoutMs
  let last
  while (Date.now() < deadline) {
    try {
      last = await test()
      if (last) return last
    } catch (error) {
      last = String(error?.message ?? error)
    }
    await sleep(200)
  }
  throw new Error(`timeout: ${label} (last=${JSON.stringify(last)})`)
}

const findChrome = () => [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe') : '',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/opt/google/chrome/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean).find((path) => existsSync(path))

const findEdge = () => [
  process.env.EDGE_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Microsoft/Edge/Application/msedge.exe') : '',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/microsoft-edge',
  '/usr/bin/microsoft-edge-stable',
  '/opt/microsoft/msedge/msedge',
].filter(Boolean).find((path) => existsSync(path))
const playwrightFirefox = () => {
  const bases = [
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'ms-playwright') : '',
    join(homedir(), '.cache', 'ms-playwright'),
    join(homedir(), 'Library', 'Caches', 'ms-playwright'),
  ].filter(Boolean)
  for (const base of bases) {
    if (!existsSync(base)) continue
    try {
      for (const entry of readdirSync(base).filter((name) => name.startsWith('firefox-')).sort().reverse()) {
        for (const relative of ['firefox/firefox.exe', 'firefox/firefox']) {
          const candidate = join(base, entry, relative)
          if (existsSync(candidate)) return candidate
        }
      }
    } catch { /* ignore unreadable cache folders */ }
  }
  return ''
}

const findFirefox = () => [
  process.env.FIREFOX_PATH,
  'C:/Program Files/Mozilla Firefox/firefox.exe',
  'C:/Program Files (x86)/Mozilla Firefox/firefox.exe',
  '/Applications/Firefox.app/Contents/MacOS/firefox',
  '/usr/bin/firefox',
  '/usr/bin/firefox-esr',
  '/snap/bin/firefox',
  playwrightFirefox(),
].filter(Boolean).find((path) => existsSync(path))
const findBrowser = () => browserName === 'firefox' ? findFirefox() : browserName === 'edge' ? findEdge() : findChrome()

const killTree = (child) => {
  if (!child?.pid) return
  if (process.platform === 'win32') {
    try { spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' }) } catch { /* already gone */ }
  } else {
    try { child.kill('SIGTERM') } catch { /* already gone */ }
  }
}

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
  return value >>> 0
})
const crc32 = (buffer) => {
  let value = 0xffffffff
  for (const byte of buffer) value = CRC_TABLE[(value ^ byte) & 0xff] ^ (value >>> 8)
  return (value ^ 0xffffffff) >>> 0
}
const pngChunk = (type, data) => {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}
/** A small black rectangle outline on white, written as a real PNG. */
const rectanglePng = (width, height, left, top, right, bottom, stroke) => {
  const raw = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 3 + 1)
    for (let x = 0; x < width; x += 1) {
      const inside = x >= left && x <= right && y >= top && y <= bottom
      const outline = inside && (x < left + stroke || x > right - stroke || y < top + stroke || y > bottom - stroke)
      const offset = row + 1 + x * 3
      raw[offset] = outline ? 0 : 255
      raw[offset + 1] = outline ? 0 : 255
      raw[offset + 2] = outline ? 0 : 255
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 2
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

const startStaticServer = async () => {
  const server = createServer((request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname)
      const relative = normalize(pathname === '/' ? '/index.html' : pathname).replace(/^[/\\]+/, '')
      const file = resolve(webDir, relative)
      if (!file.startsWith(webDir) || !existsSync(file) || !statSync(file).isFile()) {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
        response.end('not found')
        return
      }
      response.writeHead(200, { 'Content-Type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream' })
      createReadStream(file).pipe(response)
    } catch {
      response.writeHead(500)
      response.end('error')
    }
  })
  await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen))
  return { server, port: server.address().port }
}

const partDefaults = {
  name: 'Mounting plate', width: 84, depth: 62, height: 12,
  holeDiameter: 8, holeSpacing: 34, material: 'titanium', color: '#8d97a3',
}
const symcadDocument = (name) => JSON.stringify({
  format: 'symcad', version: 2, name, part: partDefaults, sketches: [], meshes: [], partVisible: false,
})

let server
let chrome
let client
let tempDir
const consoleErrors = []
try {
  if (!existsSync(join(webDir, 'index.html'))) {
    throw new Error('out/web/index.html is missing. Run "npm run build:web" first.')
  }
  const chromePath = findBrowser()
  if (!chromePath) {
    if (browserName === 'edge' || browserName === 'firefox') {
      const envName = browserName === 'edge' ? 'EDGE_PATH' : 'FIREFOX_PATH'
      log(`SKIP ${browserLabel} is not installed (set ${envName} to run the check with this browser).`)
      process.exit(0)
    }
    throw new Error('Chrome not found. Set CHROME_PATH to the browser executable.')
  }
  log('browser', browserLabel, chromePath)

  const started = await startStaticServer()
  server = started.server
  const baseUrl = `http://127.0.0.1:${started.port}/`
  log('serving', baseUrl)

  tempDir = mkdtempSync(join(tmpdir(), 'symcad-web-check-'))
  const profile = join(tempDir, 'profile')
  const downloads = join(tempDir, 'downloads')
  const openPath = join(tempDir, 'web-open-test.symcad')
  writeFileSync(openPath, symcadDocument(OPEN_DOC_NAME))
  const brokenPath = join(tempDir, 'broken.symcad')
  writeFileSync(brokenPath, '{"format":"symcad",')
  const stepText = 'ISO-10303-21;\nEND-ISO-10303-21;\n'
  const igesText = 'IGES test file\n'
  const stepPath = join(tempDir, 'part.step')
  const igesPath = join(tempDir, 'part.iges')
  writeFileSync(stepPath, stepText)
  writeFileSync(igesPath, igesText)
  const platePath = join(tempDir, 'plate.png')
  writeFileSync(platePath, rectanglePng(120, 90, 15, 15, 105, 75, 3))
  mkdirSync(downloads, { recursive: true })

  if (browserName === 'firefox') {
    mkdirSync(profile, { recursive: true })
    const prefs = {
      'browser.download.folderList': 2,
      'browser.download.dir': downloads,
      'browser.download.useDownloadDir': true,
      'browser.download.always_ask_before_handling_new_types': false,
      'browser.download.manager.showWhenStarting': false,
      'browser.helperApps.neverAsk.saveToDisk': 'application/octet-stream,application/json,text/plain,image/png',
      'browser.aboutwelcome.enabled': false,
      'browser.shell.checkDefaultBrowser': false,
      'datareporting.policy.dataSubmissionEnabled': false,
      'app.update.enabled': false,
      'browser.sessionstore.resume_from_crash': false,
      // Keep the interface in Latvian like the Chrome runs so the note checks
      // compare the same translated text in every browser.
      'intl.locale.requested': 'lv',
      'intl.accept_languages': 'lv, lv-LV, en-US, en',
    }
    writeFileSync(join(profile, 'user.js'), Object.entries(prefs)
      .map(([key, value]) => `user_pref(${JSON.stringify(key)}, ${JSON.stringify(value)});`)
      .join('\n'))
    chrome = spawn(chromePath, [
      '--headless', '--no-remote', '--profile', profile,
      `--remote-debugging-port=${debugPort}`, 'about:blank',
    ], { stdio: ['ignore', 'pipe', 'pipe'] })
  } else {
    chrome = spawn(chromePath, [
      '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
      '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
      '--disable-component-update', '--disable-sync', '--metrics-recording-only', '--mute-audio',
      '--window-size=1600,1000', `--user-data-dir=${profile}`,
      `--remote-debugging-port=${debugPort}`, baseUrl,
    ], { stdio: ['ignore', 'pipe', 'pipe'] })
  }
  chrome.stderr.on('data', (chunk) => {
    const text = String(chunk).trim()
    if (!text) return
    if (/DevTools listening|WebDriver BiDi listening/.test(text)) return
    if (browserName === 'firefox' && /JavaScript error|console\.error|Crash Annotation|Dynamically enable window occlusion|GFX1|NS_ERROR_|nsresult|Missing value path/.test(text)) return
    log(`[${browserName}!]`, text.slice(0, 180))
  })

  if (browserName === 'firefox') {
    client = await connectBidi(debugPort, baseUrl)
    client.on('log.entryAdded', (entry) => {
      if (entry.level === 'error') consoleErrors.push(`${entry.text ?? ''} ${entry.url ?? ''}`.trim())
    })
  } else {
    client = await connectCdp(debugPort)
    await client.send('Runtime.enable').catch(() => undefined)
    await client.send('Log.enable').catch(() => undefined)
    client.on('Runtime.consoleAPICalled', (params) => {
      if (params.type !== 'error' && params.type !== 'assert') return
      consoleErrors.push((params.args ?? []).map((arg) => arg.value ?? arg.description ?? '').join(' '))
    })
    client.on('Runtime.exceptionThrown', (params) => {
      const details = params.exceptionDetails
      consoleErrors.push(details?.exception?.description ?? details?.text ?? 'exception')
    })
    client.on('Log.entryAdded', (params) => {
      if (params.entry?.level === 'error') consoleErrors.push(`${params.entry.text ?? ''} ${params.entry.url ?? ''}`.trim())
    })
    try {
      await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads, eventsEnabled: true })
    } catch {
      await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads })
    }
  }
  log('attached', client.url)
  const ev = (expression) => client.evaluate(expression)
  const setFilesForSelector = async (selector, files) => {
    if (browserName === 'firefox') {
      await client.setFiles(selector, files)
      return
    }
    const dom = await client.send('DOM.getDocument', {})
    const node = await client.send('DOM.querySelector', { nodeId: dom.root.nodeId, selector })
    if (!node.nodeId) throw new Error(`File input not found: ${selector}`)
    await client.send('DOM.setFileInputFiles', { nodeId: node.nodeId, files })
  }

  const appReady = async () => {
    const state = await ev(`(async () => ({
      text: document.body.innerText.length,
      bridge: Boolean(window.symcad),
      version: window.symcad ? await window.symcad.getAppVersion().catch(() => '') : '',
    }))()`)
    return state.text > 200 && state.bridge && state.version ? state : null
  }
  const ready = await waitFor(appReady, 'app ready', 120000)

  // 1. Web bridge and version.
  const packageVersion = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version
  check(ready.version === packageVersion, 'web bridge reports the package version', { got: ready.version, expected: packageVersion })

  // 2. Library category added through the UI survives a reload.
  await ev(`(() => { document.querySelector('[data-action="card-library"]')?.click(); return true })()`)
  await waitFor(() => ev(`Boolean(document.querySelector('[data-library-add-input]'))`), 'library dialog')
  await ev(`(() => {
    const input = document.querySelector('[data-library-add-input]')
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, ${JSON.stringify(LIBRARY_CATEGORY)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return input.value
  })()`)
  await sleep(120)
  await ev(`(() => { document.querySelector('[data-library-add]')?.click(); return true })()`)
  const categoryShown = await waitFor(
    () => ev(`[...document.querySelectorAll('[data-library-category-name]')].some((button) => (button.textContent || '').includes(${JSON.stringify(LIBRARY_CATEGORY)}))`),
    'library category shown',
  ).catch(() => false)
  check(Boolean(categoryShown), 'library category appears in the dialog')
  const libraryStored = await waitFor(
    () => ev(`(localStorage.getItem('symcad-web-library') || '').includes(${JSON.stringify(LIBRARY_CATEGORY)})`),
    'library stored in localStorage',
    10000,
  ).catch(() => false)
  check(Boolean(libraryStored), 'library category is saved to localStorage')
  const libraryData = await ev('window.symcad.loadLibrary()')
  check(
    Array.isArray(libraryData?.categories) && libraryData.categories.some((category) => category.name === LIBRARY_CATEGORY),
    'loadLibrary returns the saved category',
    libraryData?.categories?.map((category) => category.name),
  )
  await ev(`(() => { document.querySelector('[data-library-close]')?.click(); return true })()`)
  await waitFor(() => ev(`!document.querySelector('[data-library-dialog]')`), 'library dialog closed')

  // 3. Open a real .symcad file through the start screen and the file picker.
  // Chrome/Edge intercept the file chooser through CDP; Firefox receives the
  // chosen files through the BiDi input.setFiles command.
  let chooser = null
  if (browserName !== 'firefox') {
    await client.send('Page.enable')
    await client.send('Page.setInterceptFileChooserDialog', { enabled: true })
    client.on('Page.fileChooserOpened', (params) => { chooser = params })
  }
  const pressCtrl = async (key, code, virtualKey) => {
    if (browserName === 'firefox') {
      await ev(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', {
          key: ${JSON.stringify(key)}, code: ${JSON.stringify(code)}, ctrlKey: true, bubbles: true, cancelable: true,
        }))
        return true
      })()`)
      return
    }
    const base = { modifiers: 2, key, code, windowsVirtualKeyCode: virtualKey, nativeVirtualKeyCode: virtualKey }
    await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base })
    await client.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
  }
  const chooseFile = async (trigger, files) => {
    if (browserName === 'firefox') {
      await trigger()
      const accept = await waitFor(
        () => ev(`document.querySelector('input[type="file"]')?.accept || ''`),
        'file chooser',
        10000,
      )
      await setFilesForSelector('input[type="file"]', files)
      return accept
    }
    chooser = null
    await trigger()
    const opened = await waitFor(() => (chooser && (chooser.backendNodeId || chooser.nodeId) ? chooser : null), 'file chooser', 10000)
    const accept = await ev(`document.querySelector('input[type="file"]')?.accept || ''`)
    const target = opened.backendNodeId ? { backendNodeId: opened.backendNodeId } : { nodeId: opened.nodeId }
    await client.send('DOM.setFileInputFiles', { ...target, files })
    return accept
  }
  await chooseFile(() => pressCtrl('o', 'KeyO', 79), [openPath])
  const openedTitle = await waitFor(
    () => ev(`document.querySelector('.document-title-input')?.value === ${JSON.stringify(OPEN_DOC_NAME)}`),
    'opened document title',
    15000,
  ).catch(() => false)
  check(Boolean(openedTitle), 'open shows the .symcad file name in the document title')

  // 3b. Cancelling the file picker leaves the open document untouched.
  if (browserName === 'firefox') {
    await pressCtrl('o', 'KeyO', 79)
    await waitFor(() => ev(`Boolean(document.querySelector('input[type="file"]'))`), 'file chooser for cancel', 10000)
  } else {
    chooser = null
    await pressCtrl('o', 'KeyO', 79)
    await waitFor(() => chooser && (chooser.backendNodeId || chooser.nodeId), 'file chooser for cancel', 10000)
  }
  await ev(`(() => { document.querySelector('input[type="file"]')?.dispatchEvent(new Event('cancel')); return true })()`)
  const pickerClosed = await waitFor(() => ev(`!document.querySelector('input[type="file"]')`), 'file picker closed', 5000).catch(() => false)
  const afterCancel = await ev(`document.querySelector('.document-title-input')?.value || ''`)
  check(Boolean(pickerClosed) && afterCancel === OPEN_DOC_NAME, 'cancelling the file picker leaves the document unchanged', { pickerClosed, title: afterCancel })

  // 3c. A damaged .symcad file is rejected with a message and keeps the current document.
  await chooseFile(() => pressCtrl('o', 'KeyO', 79), [brokenPath])
  const brokenToast = await waitFor(
    () => ev(`(() => {
      const text = document.querySelector('.toast-message')?.textContent?.trim() || ''
      return /bojāts|nav derīgs JSON|damaged|not valid JSON/i.test(text) ? text : ''
    })()`),
    'damaged file message',
    10000,
  ).catch(() => '')
  check(Boolean(brokenToast), 'a damaged .symcad file is rejected with a message', brokenToast)
  const afterBroken = await ev(`document.querySelector('.document-title-input')?.value || ''`)
  check(afterBroken === OPEN_DOC_NAME, 'a damaged file keeps the current document open', afterBroken)

  // 3d. The mesh picker accepts STEP and IGES files.
  const pickMesh = async (path) => {
    const accept = await chooseFile(
      () => ev(`(() => {
        window.__webMeshResult = null
        window.symcad.openMeshFile().then((result) => { window.__webMeshResult = result }).catch((error) => { window.__webMeshResult = { error: String(error?.message ?? error) } })
        return true
      })()`),
      [path],
    )
    const result = await waitFor(() => ev('window.__webMeshResult'), 'mesh picker result', 10000)
    return { accept, result }
  }
  const stepPick = await pickMesh(stepPath)
  check(
    stepPick.accept.includes('.step') && stepPick.accept.includes('.iges'),
    'mesh file picker accepts STEP and IGES',
    stepPick.accept,
  )
  check(
    stepPick.result?.canceled === false && stepPick.result?.fileName === 'part.step'
      && stepPick.result?.dataBase64 === Buffer.from(stepText).toString('base64'),
    'openMeshFile reads a .step file',
    stepPick.result?.fileName ?? stepPick.result,
  )
  const igesPick = await pickMesh(igesPath)
  check(
    igesPick.result?.canceled === false && igesPick.result?.fileName === 'part.iges'
      && igesPick.result?.dataBase64 === Buffer.from(igesText).toString('base64'),
    'openMeshFile reads an .iges file',
    igesPick.result?.fileName ?? igesPick.result,
  )

  // 4. Ctrl+S downloads the document.
  await pressCtrl('s', 'KeyS', 83)
  const savedName = `${OPEN_DOC_NAME}.symcad`
  const savedFile = join(downloads, savedName)
  const savedContents = await waitFor(() => {
    if (!existsSync(savedFile) || existsSync(`${savedFile}.crdownload`)) return null
    try {
      const parsed = JSON.parse(readFileSync(savedFile, 'utf8'))
      return parsed?.format === 'symcad' && parsed?.name === OPEN_DOC_NAME ? parsed : null
    } catch {
      return null
    }
  }, 'Ctrl+S download', 15000).catch(() => null)
  check(Boolean(savedContents), 'Ctrl+S downloads a valid .symcad document', savedContents?.name)

  // 5. Base64 export keeps exact bytes and cleans the file name.
  const exported = await ev(`window.symcad.exportFile({ data: btoa('Hello WEB'), encoding: 'base64', suggestedName: 'A/B:C*D?.bin' })`)
  check(exported?.filePath === 'A-B-C-D-.bin', 'exportFile cleans reserved file name characters', exported?.filePath)
  const exportPath = join(downloads, 'A-B-C-D-.bin')
  const exportContents = await waitFor(() => {
    if (!existsSync(exportPath) || existsSync(`${exportPath}.crdownload`)) return null
    return readFileSync(exportPath, 'utf8') === 'Hello WEB' ? 'Hello WEB' : null
  }, 'base64 export download', 10000).catch(() => null)
  check(exportContents === 'Hello WEB', 'base64 export downloads the exact bytes', exportContents)

  // 6. Autosave API and startup restore after a reload.
  const beforeAutosave = await ev(`(async () => ({ list: await window.symcad.listAutosaves(), read: await window.symcad.readAutosave() }))()`)
  check(
    Array.isArray(beforeAutosave.list) && beforeAutosave.list.length === 0 && !beforeAutosave.read?.contents,
    'autosave is empty before the first save',
    beforeAutosave,
  )
  const saveAutosave = async (contents, historyLimit) => {
    const result = await ev(`window.symcad.saveAutosave({ contents: ${JSON.stringify(contents)}, historyLimit: ${historyLimit} })`)
    await sleep(10)
    return result
  }
  const docA = symcadDocument('Web Autosave A')
  const docB = symcadDocument('Web Autosave B')
  const docC = symcadDocument('Web Autosave C')
  const docD = symcadDocument('Web Autosave Test')
  check((await saveAutosave(docA, 2)) === true, 'saveAutosave returns true')
  await saveAutosave(docB, 2)
  await saveAutosave(docC, 2)
  await saveAutosave(docD, 0)
  const afterAutosave = await ev(`(async () => ({ list: await window.symcad.listAutosaves(), read: await window.symcad.readAutosave() }))()`)
  check(afterAutosave.read?.contents === docD, 'readAutosave returns the latest contents')
  const autosaveStorage = await ev(`(() => {
    const history = JSON.parse(localStorage.getItem('symcad-web-autosave-history') || '[]')
    const copies = []
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index)
      if (key && (localStorage.getItem(key) || '').includes('Web Autosave C')) copies.push(key)
    }
    return {
      historyKeys: history.map((entry) => Object.keys(entry).sort().join(',')),
      copies,
    }
  })()`)
  check(
    autosaveStorage.historyKeys.length === 2 && autosaveStorage.historyKeys.every((keys) => keys === 'file,savedAt'),
    'history index stores only references and times',
    autosaveStorage.historyKeys,
  )
  check(
    autosaveStorage.copies.length === 1 && autosaveStorage.copies[0].startsWith('symcad-web-autosave-copy:'),
    'each autosave copy is stored once',
    autosaveStorage.copies,
  )
  check(
    Array.isArray(afterAutosave.list) && afterAutosave.list.length === 2
      && afterAutosave.list.every((entry) => /^auto-.*\.symcad$/.test(entry.file)),
    'historyLimit keeps only the newest history copies',
    afterAutosave.list,
  )
  const newestCopy = await ev(`window.symcad.readAutosave(${JSON.stringify(afterAutosave.list?.[0]?.file ?? '')})`)
  const olderCopy = await ev(`window.symcad.readAutosave(${JSON.stringify(afterAutosave.list?.[1]?.file ?? '')})`)
  check(newestCopy?.contents === docC && olderCopy?.contents === docB, 'history copies can be read and restored', {
    newest: newestCopy?.contents === docC,
    older: olderCopy?.contents === docB,
  })
  check(
    afterAutosave.list?.length === 2 && afterAutosave.list.every((entry) => entry.size > 0),
    'history entries carry the copy size',
    afterAutosave.list,
  )

  await ev('location.reload()').catch(() => undefined)
  await sleep(500)
  await waitFor(appReady, 'app ready after reload', 120000)
  const restoredTitle = await waitFor(
    () => ev(`document.querySelector('.document-title-input')?.value === 'Web Autosave Test'`),
    'autosave restored title',
    15000,
  ).catch(() => false)
  check(Boolean(restoredTitle), 'reload restores the autosaved document')

  // Settings → Files shows the history copies and restores the selected one.
  await ev(`(() => { document.querySelector('[data-action="card-settings"]')?.click(); return true })()`)
  await waitFor(() => ev(`Boolean(document.querySelector('.settings-modal'))`), 'settings dialog')
  await ev(`(() => { document.querySelector('.settings-modal [data-section="files"]')?.click(); return true })()`)
  const historyList = await waitFor(() => ev(`(() => {
    const rows = [...document.querySelectorAll('.settings-modal [data-autosave-file]')]
    return rows.length ? rows.map((row) => ({
      date: row.querySelector('[data-autosave-date]')?.textContent?.trim() || '',
      size: row.querySelector('[data-autosave-size]')?.textContent?.trim() || '',
      button: row.querySelector('[data-autosave-restore]')?.textContent?.trim() || '',
    })) : null
  })()`), 'history copies list', 10000)
  check(
    historyList.length === 2 && historyList.every((row) => row.date && row.size && row.button),
    'settings list shows the saved history copies',
    historyList,
  )
  await ev(`(() => { const rows = [...document.querySelectorAll('.settings-modal [data-autosave-file]')]; rows[1]?.querySelector('[data-autosave-restore]')?.click(); return Boolean(rows[1]) })()`)
  const restoredCopy = await waitFor(
    () => ev(`document.querySelector('.document-title-input')?.value === 'Web Autosave B'`),
    'history copy restored',
    10000,
  ).catch(() => false)
  check(Boolean(restoredCopy), 'history copy button restores that copy')
  const filesWeb = await ev(`({
    openFolder: Boolean(document.querySelector('[data-files-open-folder]')),
    chooseFolder: Boolean(document.querySelector('[data-files-choose-folder]')),
    note: document.querySelector('.settings-modal')?.innerText.includes('SymCad datora versijā') || false,
  })`)
  check(!filesWeb.openFolder && !filesWeb.chooseFolder && filesWeb.note, 'folder actions are hidden in the browser build', filesWeb)

  await ev(`(() => { document.querySelector('.settings-modal [data-section="integration"]')?.click(); return true })()`)
  const integrationWeb = await waitFor(() => ev(`(() => {
    const note = document.querySelector('.settings-modal [data-web-note]')?.textContent?.trim() || ''
    if (!note) return null
    const shortcutButtons = [...document.querySelectorAll('.settings-modal button')]
      .filter((button) => /SymCad\.lnk|Start → SymCad/.test(button.textContent || '')).length
    return { note, shortcutButtons }
  })()`), 'integration web note', 10000)
  check(
    integrationWeb.note.includes('SymCad datora versijā') && integrationWeb.shortcutButtons === 0,
    'integration actions are hidden in the browser build',
    integrationWeb,
  )

  await ev(`(() => { document.querySelector('.settings-modal [data-section="reports"]')?.click(); return true })()`)
  const reportsWeb = await waitFor(() => ev(`(() => {
    const note = [...document.querySelectorAll('.settings-modal [data-web-note]')]
      .some((element) => (element.textContent || '').includes('SymCad datora versijā'))
    if (!note) return null
    return { note, testButton: Boolean(document.querySelector('.settings-modal [data-report-test-button]')) }
  })()`), 'reports web note', 10000)
  check(reportsWeb.note && !reportsWeb.testButton, 'report test action is hidden in the browser build', reportsWeb)

  await ev(`(() => { document.querySelector('.settings-modal [data-section="updates"]')?.click(); return true })()`)
  const updatesWeb = await waitFor(() => ev(`(() => {
    const note = [...document.querySelectorAll('.settings-modal [data-web-note]')]
      .some((element) => (element.textContent || '').includes('SymCad datora versijā'))
    if (!note) return null
    return { note, checkButton: Boolean(document.querySelector('.settings-modal [data-update-check]')) }
  })()`), 'updates web note', 10000)
  check(updatesWeb.note && !updatesWeb.checkButton, 'update check is hidden in the browser build', updatesWeb)

  await ev(`(() => { document.querySelector('.settings-modal [data-section="icons"]')?.click(); return true })()`)
  const iconsWeb = await waitFor(() => ev(`(() => {
    const note = [...document.querySelectorAll('.settings-modal [data-web-note]')]
      .some((element) => (element.textContent || '').includes('SymCad datora versijā'))
    if (!note) return null
    return {
      note,
      importButton: Boolean(document.querySelector('.settings-modal [data-icons-import]')),
      folderButton: Boolean(document.querySelector('.settings-modal [data-icons-open-folder]')),
      reloadButton: Boolean(document.querySelector('.settings-modal [data-icons-reload]')),
    }
  })()`), 'icons web note', 10000)
  check(
    iconsWeb.note && !iconsWeb.importButton && !iconsWeb.folderButton && !iconsWeb.reloadButton,
    'icon pack actions are hidden in the browser build',
    iconsWeb,
  )

  await ev(`(() => { document.querySelector('.settings-modal header button')?.click(); return true })()`)
  await waitFor(() => ev(`!document.querySelector('.settings-modal')`), 'settings dialog closed')

  // The problem report dialog explains the desktop-only actions and disables sending.
  await ev(`(() => { document.querySelector('[data-action="menu"]')?.click(); return true })()`)
  await waitFor(() => ev(`Boolean(document.querySelector('[data-action="report-problem"]'))`), 'quick menu', 5000)
  await ev(`(() => { document.querySelector('[data-action="report-problem"]')?.click(); return true })()`)
  const reportWeb = await waitFor(() => ev(`(() => {
    const note = document.querySelector('[data-report-dialog] [data-web-note]')?.textContent?.trim() || ''
    if (!note) return null
    return {
      note,
      whatsapp: document.querySelector('[data-report-whatsapp]')?.disabled ?? null,
      email: document.querySelector('[data-report-send]')?.disabled ?? null,
      collect: document.querySelector('[data-report-collect]')?.disabled ?? null,
    }
  })()`), 'report web note', 10000)
  check(
    reportWeb.whatsapp === true && reportWeb.email === true && reportWeb.collect === true,
    'problem report actions are disabled in the browser build',
    reportWeb,
  )
  await ev(`(() => { document.querySelector('[data-report-dialog] header button')?.click(); return true })()`)
  await waitFor(() => ev(`!document.querySelector('[data-report-dialog]')`), 'report dialog closed')

  // With a small simulated storage budget the oldest copies are deleted to
  // keep the new autosave, and the new copy is written only once.
  const quotaResult = await ev(`(async () => {
    const docE = ${JSON.stringify(symcadDocument('Web Autosave E'))}
    const prefix = 'symcad-web-autosave'
    const prototype = Storage.prototype
    const originalSet = prototype.setItem
    const budget = docE.length * 3 + 120
    const used = () => {
      let total = 0
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index)
        if (key && key.startsWith(prefix)) total += key.length + (localStorage.getItem(key) || '').length
      }
      return total
    }
    prototype.setItem = function (key, value) {
      if (String(key).startsWith(prefix)) {
        const old = this.getItem(key)
        const next = used() - (old === null ? 0 : String(key).length + old.length) + String(key).length + String(value).length
        if (next > budget) throw new DOMException('quota', 'QuotaExceededError')
      }
      return originalSet.call(this, key, value)
    }
    try {
      const saved = await window.symcad.saveAutosave({ contents: docE, historyLimit: 2 })
      const latest = await window.symcad.readAutosave()
      const list = await window.symcad.listAutosaves()
      let copies = 0
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index)
        if (key && key.startsWith(prefix) && (localStorage.getItem(key) || '').includes('Web Autosave E')) copies += 1
      }
      const latestKeys = Object.keys(JSON.parse(localStorage.getItem('symcad-web-autosave') || '{}')).sort().join(',')
      return { saved, latestMatches: latest?.contents === docE, files: list.map((entry) => entry.file), copies, latestKeys }
    } finally {
      prototype.setItem = originalSet
    }
  })()`)
  check(quotaResult.saved === true && quotaResult.latestMatches, 'when storage is full the new autosave is kept', quotaResult)
  check(quotaResult.files.length === 1, 'old history copies are deleted to free space', quotaResult.files)
  check(quotaResult.copies === 1 && quotaResult.latestKeys === 'file,savedAt', 'the new copy is stored once with a latest reference', quotaResult)

  const reloadedLibrary = await ev('window.symcad.loadLibrary()')
  check(
    Array.isArray(reloadedLibrary?.categories) && reloadedLibrary.categories.some((category) => category.name === LIBRARY_CATEGORY),
    'library category survives the reload',
    reloadedLibrary?.categories?.map((category) => category.name),
  )
  await ev(`(() => { document.querySelector('[data-action="open-library"]')?.click(); return true })()`)
  await waitFor(() => ev(`Boolean(document.querySelector('[data-library-dialog]'))`), 'library dialog after reload')
  const reloadedShown = await ev(`[...document.querySelectorAll('[data-library-category-name]')].some((button) => (button.textContent || '').includes(${JSON.stringify(LIBRARY_CATEGORY)}))`)
  check(Boolean(reloadedShown), 'library category is visible in the dialog after reload')
  await ev(`(() => { document.querySelector('[data-library-close]')?.click(); return true })()`)
  await waitFor(() => ev(`!document.querySelector('[data-library-dialog]')`), 'library dialog closed after reload')

  // 7. Sketch AutoTrace panel and image upload.
  const sketchOpened = await waitFor(() => ev(`(() => {
    const button = document.querySelector('[data-action="tree-create-sketch"]')
      ?? [...document.querySelectorAll('[data-command]')].find((item) => /sketch/i.test(item.dataset.command || ''))
    if (!button) return ''
    button.click()
    return button.dataset.action || button.dataset.command || 'sketch'
  })()`), 'sketch create button', 15000)
  check(Boolean(sketchOpened), 'sketch opens for the AutoTrace check', sketchOpened)
  await waitFor(() => ev(`Boolean(document.querySelector('[data-sketch-picture]'))`), 'AutoTrace panel', 15000)
  const tracePanel = await ev(`({
    input: Boolean(document.querySelector('[data-sketch-picture-input]')),
    button: document.querySelector('[data-sketch-autotrace]')?.textContent?.trim() || '',
    disabled: document.querySelector('[data-sketch-autotrace]')?.disabled ?? null,
  })`)
  check(
    tracePanel.input && tracePanel.button.length > 0 && tracePanel.disabled === true,
    'AutoTrace panel is ready before an image is loaded',
    tracePanel,
  )
  await setFilesForSelector('[data-sketch-picture-input]', [platePath])
  const traced = await waitFor(() => ev(`(() => {
    const image = document.querySelector('[data-sketch-picture-image]')
    const button = document.querySelector('[data-sketch-autotrace]')
    const summary = document.querySelector('[data-sketch-trace-summary]')?.textContent?.trim() || ''
    return image && summary ? {
      width: document.querySelector('[data-sketch-picture-width]')?.value || '',
      pressed: button?.getAttribute('aria-pressed'),
      button: button?.textContent?.trim() || '',
      summary,
    } : null
  })()`), 'image upload and AutoTrace', 20000)
  check(Number(traced.width) > 0, 'uploaded drawing appears on the sketch canvas', traced.width)
  check(
    traced.pressed === 'true' && /\d/.test(traced.summary),
    'image upload turns AutoTrace on and finds geometry',
    traced.summary,
  )
  await ev(`document.querySelector('[data-sketch-autotrace]')?.click()`)
  const traceOff = await waitFor(() => ev(`document.querySelector('[data-sketch-autotrace]')?.getAttribute('aria-pressed') === 'false'`), 'AutoTrace off', 5000).catch(() => false)
  check(Boolean(traceOff), 'AutoTrace button turns tracing off')
  await ev(`document.querySelector('[data-sketch-autotrace]')?.click()`)
  const tracedAgain = await waitFor(() => ev(`(() => {
    const button = document.querySelector('[data-sketch-autotrace]')
    const summary = document.querySelector('[data-sketch-trace-summary]')?.textContent?.trim() || ''
    return button?.getAttribute('aria-pressed') === 'true' && summary ? summary : ''
  })()`), 'AutoTrace on again', 15000)
  check(tracedAgain === traced.summary, 'AutoTrace button traces the same drawing again', tracedAgain)

  // 8. Console and page errors.
  const errors = consoleErrors.filter((message) => !NOISE.test(message))
  check(errors.length === 0, 'no console or page errors', errors.slice(0, 3))
} catch (error) {
  check(false, 'web build check failed', String(error?.stack ?? error).slice(0, 1000))
} finally {
  try { client?.close() } catch { /* ignore */ }
  killTree(chrome)
  try { server?.close() } catch { /* ignore */ }
  if (tempDir) {
    try { rmSync(tempDir, { recursive: true, force: true }) } catch { /* Chrome may still hold a file */ }
  }
}

log(failures.length ? `${browserLabel}: ${failures.length} FAILED` : `${browserLabel}: ALL CHECKS PASSED`)
process.exit(failures.length ? 1 : 0)
