import { launch, waitFor, exitChild, log, root } from './lib.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Beta data-safety check: a format-1 design opens (migrated), and a file from a
 * newer format is refused with the translated red error instead of a reset.
 */
const port = Number(process.argv[2] ?? 9900)
const dir = join(root, '.tmp', 'document-format')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const part = { name: 'Mounting plate', width: 84, depth: 62, height: 12, holeDiameter: 8, holeSpacing: 34, material: 'titanium', color: '#8d97a3' }
const legacyPath = join(dir, 'legacy.symcad')
const futurePath = join(dir, 'future.symcad')
writeFileSync(legacyPath, JSON.stringify({ format: 'symcad', version: 1, name: 'Vecais fails', part, sketches: [], meshes: [] }, null, 2))
writeFileSync(futurePath, JSON.stringify({ format: 'symcad', version: 99, name: 'Nākotnes fails', part, sketches: [], meshes: [] }, null, 2))

try {
  const one = await launch(port, 'document-format')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(900)
  await client.evaluate(`(() => {
    const hit = [...document.querySelectorAll('.start-screen button, .start-screen [role=button], button')].find((b) => /Jauna detaļa/i.test(b.innerText || ''))
    if (hit) { hit.click(); return true }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    return false
  })()`)
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(2000)

  // The app's debug opener returns a promise; do not await it through CDP
  // (Chromium collects it), just start it and watch the UI.
  const startOpen = (path) => client.send('Runtime.evaluate', {
    expression: `window.symcadDebugOpen(${JSON.stringify(path)})`,
    awaitPromise: false,
    returnByValue: false,
  })

  await startOpen(legacyPath)
  await waitFor(async () => (await client.evaluate("document.body.innerText.includes('Vecais fails')")), 'legacy opened', 20000)
  const legacy = await client.evaluate(`(() => ({
    issues: document.querySelector('.issue-panel')?.innerText ?? '',
  }))()`)
  log('legacy document', JSON.stringify(legacy))
  if (legacy.issues) throw new Error(`opening a valid design raised an error: ${legacy.issues.slice(0, 120)}`)

  await startOpen(futurePath)
  await waitFor(async () => (await client.evaluate("(document.querySelector('.issue-panel')?.innerText ?? '').includes('jaunāku SymCad versiju')")), 'future refused', 20000)
  const future = await client.evaluate(`(() => ({
    body: document.body.innerText.includes('Nākotnes fails'),
    issue: document.querySelector('.issue-panel')?.innerText ?? '',
    status: document.querySelector('[data-issue-count]')?.getAttribute('data-issue-count') ?? '0',
  }))()`)
  log('future document', JSON.stringify(future))
  if (future.body) throw new Error('the refused document replaced the open design')

  // Clear the red panel and make sure it disappears.
  await client.evaluate("(() => { [...document.querySelectorAll('.issue-panel header button')][0]?.click(); return true })()")
  await sleep(500)
  if (await client.evaluate("!!document.querySelector('.issue-panel')")) throw new Error('the error panel did not clear')

  log('errs', await client.evaluate('JSON.stringify(window.__errs ?? [])'))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  process.exit(1)
}
