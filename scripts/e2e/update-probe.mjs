import { launch, waitFor, exitChild, killApp, log } from './lib.mjs'

const port = Number(process.env.SYMCAD_E2E_PORT ?? 13800 + (process.pid % 300))
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const main = async () => {
  const { child, client } = await launch(port, 'update-probe')
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(2500)
    const result = await client.evaluate(`window.symcad.checkForUpdates('github:Juris55/symcad-downloads')`)
    log('CHECK', JSON.stringify(result))
    const state = await client.evaluate(`window.symcad.updateState ? window.symcad.updateState() : null`)
    log('STATE', JSON.stringify(state))
  } finally {
    client.close()
    killApp(port)
    await exitChild(child)
  }
}
main().catch((error) => { log('FATAL', error?.stack || String(error)); killApp(port); process.exitCode = 1 })
