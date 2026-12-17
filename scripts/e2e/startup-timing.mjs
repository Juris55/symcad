import { launch, waitFor, log, killApp } from './lib.mjs'

/**
 * Measure how long the workspace takes to appear after the process starts.
 * Prints one line per run plus the median, so a change to the bundle can be
 * compared before and after.
 */
const runs = Number(process.argv[2] ?? 5)
const basePort = Number(process.argv[3] ?? 9601)
const times = []

for (let run = 0; run < runs; run += 1) {
  const port = basePort + run
  const started = Date.now()
  let client
  try {
    const app = await launch(port, `startup-${Date.now()}-${run}`)
    client = app.client
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready', 30000)
    const ms = Date.now() - started
    times.push(ms)
    log(`run ${run + 1}: ${ms} ms`)
  } catch (error) {
    log(`run ${run + 1}: FAILED ${error instanceof Error ? error.message : String(error)}`)
  } finally {
    if (client) {
      try { await client.close() } catch { /* ignore */ }
    }
    killApp(port)
  }
}

if (times.length) {
  const sorted = [...times].sort((a, b) => a - b)
  const median = sorted[Math.floor(sorted.length / 2)]
  log(`median: ${median} ms`, JSON.stringify(times))
}
