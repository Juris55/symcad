import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, waitDialog, fillDialog, exitChild, killApp, log, outDir } from './lib.mjs'

const port = Number(process.argv[2] ?? 9471)
const files = process.argv.slice(3)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function run(client, file, tag) {
  if (await client.evaluate("!!document.querySelector('.start-screen')")) {
    await client.evaluate("document.querySelector('[data-action=card-import]')?.click()")
    await waitDialog('Import mesh')
    const filled = fillDialog('Import mesh', file)
    log('dialog', JSON.stringify(filled).slice(0, 300))
  } else {
    log('no start screen; quitting run')
    return
  }
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh').length")) > 0, 'mesh imported')
  await sleep(1500)
  const info = await client.evaluate(`(() => ({
    rows: [...document.querySelectorAll('.tree-mesh')].map((r) => (r.innerText || '').replace(/\\s+/g, ' ').trim()),
    card: document.querySelector('.object-card')?.innerText?.replace(/\\s+/g, ' ').trim() ?? null,
    position: ['x','y','z'].map((a) => document.querySelector('[data-property=position-'+a+'] input')?.value ?? null),
    rotation: ['x','y','z'].map((a) => document.querySelector('[data-property=rotation-'+a+'] input')?.value ?? null),
    scale: document.querySelector('.properties-panel input[type=number]')?.value ?? null,
    toast: [...document.querySelectorAll('[class*=toast]')].map((e) => e.innerText.trim()).slice(-2),
  }))()`)
  log('INFO', tag, JSON.stringify(info))
  const shot = await client.send('Page.captureScreenshot', { format: 'png' })
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, `import-${tag}.png`), Buffer.from(shot.data, 'base64'))
  log('shot', join(outDir, `import-${tag}.png`))
}

let client
let child
try {
  const app = await launch(port, `import-bed-${Date.now()}`)
  client = app.client
  child = app.child
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(800)
  for (const file of files) {
    const tag = file.split(/[\\/]/).pop().replace(/\.stl$/i, '')
    await run(client, file, tag)
    await client.send('Page.reload', { ignoreCache: true })
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'reload ready')
    await sleep(900)
  }
} catch (error) {
  log('PROBE FAILED', String(error?.stack ?? error).slice(0, 1200))
} finally {
  try { await client?.evaluate('window.close()') } catch { /* ignore */ }
  if (child) await exitChild(child, 6000)
  killApp(port)
}
