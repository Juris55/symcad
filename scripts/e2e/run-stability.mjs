import { spawnSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Runs the quick stability suite (save → reopen, 55 holes, nested booleans).
 * The 30-minute soak is separate: `npm run test:soak`.
 */
const here = dirname(fileURLToPath(import.meta.url))
const probes = [
  ['save-reopen', 'probe-save-reopen-all.mjs'],
  ['save-reopen threads/draft/shell', 'probe-save-reopen-features.mjs'],
  ['55 holes', 'probe-stress-55-holes.mjs'],
  ['nested booleans', 'probe-stress-booleans.mjs'],
  ['document format', 'probe-document-format.mjs'],
]
let failed = 0
const started = Date.now()
for (const [name, script] of probes) {
  const port = 9950 + probes.findIndex(([, file]) => file === script)
  console.log(`\n=== ${name} (${script})`)
  const result = spawnSync(process.execPath, [join(here, script), String(port)], { stdio: 'inherit' })
  if (result.status !== 0) {
    failed += 1
    console.log(`FAILED: ${name}`)
  } else {
    console.log(`ok: ${name}`)
  }
}
const seconds = Math.round((Date.now() - started) / 1000)
console.log(`\nStability suite: ${probes.length - failed}/${probes.length} passed in ${seconds}s`)
process.exit(failed ? 1 : 0)
