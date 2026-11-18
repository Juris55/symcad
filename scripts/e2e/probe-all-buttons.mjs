// Clicks every ribbon command in every workspace tab, closes whatever dialog
// it opens, and reports commands that still answer "coming soon", throw, or
// leave a modal behind. Native file pickers and destructive commands are
// skipped by design (they are covered by their own probes/tests).
import { writeFileSync } from 'node:fs'
import { launch, waitFor, exitChild, killApp, log } from './lib.mjs'

const PORT = 9862
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const el=document.querySelector(${JSON.stringify(s)}); el?.click(); return Boolean(el) })()`)
const escape = async () => {
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await sleep(80)
}
const toast = () => client.evaluate("document.querySelector('.toast-message')?.innerText ?? ''")
const meshCount = () => client.evaluate("document.querySelectorAll('.tree-mesh').length")

// Commands that legitimately open a native picker or destroy the document.
const SKIP = new Set([
  'importMesh', 'importMeshInsert', 'insertExisting',
  'exportStl', 'exportObj', 'exportPly', 'exportGlb', 'dxfLabel',
  'reference', 'deleteMesh', 'clearAll',
])

async function dismissEverything() {
  // Sketch workspace: last header button is Close.
  if (await exists('.sketch-canvas')) {
    await client.evaluate("(() => { const buttons=[...document.querySelectorAll('.sketch-head-actions button')]; buttons[buttons.length-1]?.click(); return true })()")
    await sleep(120)
  }
  // Modal dialogs all share `.settings-modal`; their header X closes them.
  if (await exists('.settings-modal')) {
    await client.evaluate("document.querySelector('.settings-modal > header button')?.click()")
    await sleep(100)
  }
  if (await exists('.solid-feature-layer')) {
    await client.evaluate("(() => { const b=[...document.querySelectorAll('.solid-feature-foot .sf-btn')].find((el)=>/atcelt|cancel/i.test(el.innerText)); b?.click(); return true })()")
    await sleep(100)
  }
  if (await exists('.pattern-popover')) await escape()
  // Toggle-style commands (section, explode, measure) can stay active.
  const active = await client.evaluate("(() => [...document.querySelectorAll('.su-commandbar-button.active')].map((b)=>b.dataset.command))()")
  for (const key of active) {
    if (!SKIP.has(key)) {
      await client.evaluate(`(() => { document.querySelector('.su-commandbar-button[data-command=${JSON.stringify(key)}]')?.click(); return true })()`)
      await sleep(80)
    }
  }
  await escape()
}

try {
  const one = await launch(PORT, 'all-buttons')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(600)
  await client.evaluate(`(() => {
    window.__symAuditErrors = []
    window.addEventListener('error', (event) => window.__symAuditErrors.push(String(event.message)))
    window.addEventListener('unhandledrejection', (event) => window.__symAuditErrors.push(String(event.reason)))
    return true
  })()`)

  const tabs = await client.evaluate("(() => [...document.querySelectorAll('.workspace-tab[data-tab]')].map((b)=>b.dataset.tab))()")
  const results = []
  const issues = []
  for (const tab of tabs) {
    await dismissEverything()
    await client.evaluate(`(() => { document.querySelector('.workspace-tab[data-tab=${JSON.stringify(tab)}]')?.click(); return true })()`)
    await sleep(250)
    const commands = await client.evaluate("(() => [...document.querySelectorAll('.su-commandbar-button[data-command]')].map((b)=>({ key:b.dataset.command, label:(b.getAttribute('aria-label')||b.title||'').trim() })))()")
    const seen = new Set()
    for (const command of commands) {
      if (!command.key || seen.has(command.key)) continue
      seen.add(command.key)
      if (SKIP.has(command.key)) { results.push({ tab, ...command, status: 'skipped' }); continue }
      // Some commands (sketch tools, part builder) switch the active tab or
      // workspace, so restore the tab before looking the next button up.
      await client.evaluate(`(() => { document.querySelector('.workspace-tab[data-tab=${JSON.stringify(tab)}]')?.click(); return true })()`)
      await sleep(100)
      const beforeMeshes = await meshCount()
      const clicked = await client.evaluate(`(() => { const el=document.querySelector('.su-commandbar-button[data-command=${JSON.stringify(command.key)}]'); el?.click(); return Boolean(el) })()`)
      if (!clicked) { issues.push(`${tab}/${command.key}: button vanished`); results.push({ tab, ...command, status: 'missing' }); continue }
      await sleep(170)
      const message = await toast()
      const dead = /drīzumā|upcoming|coming soon|nav pieejam|not available/i.test(message)
      if (dead) issues.push(`${tab}/${command.key} (${command.label}): still "coming soon"`)
      // A modal that will not close would poison every later command. Opening
      // one is expected; leaving it behind after the cleanup is the failure.
      await dismissEverything()
      const stuck = await client.evaluate("Boolean(document.querySelector('.modal-backdrop'))")
      // Undo primitives/pattern/boolean geometry created by the command.
      let afterMeshes = await meshCount()
      let undoAttempts = 0
      while (afterMeshes > beforeMeshes && undoAttempts < 4) {
        await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 })
        await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 })
        undoAttempts += 1
        await sleep(120)
        afterMeshes = await meshCount()
      }
      results.push({ tab, ...command, status: dead ? 'dead' : stuck ? 'stuck' : 'ok', toast: message.slice(0, 100) })
    }
    log('tab', tab, 'commands', seen.size)
  }

  const errors = await client.evaluate('window.__symAuditErrors ?? []')
  if (errors.length) issues.push(`renderer errors: ${errors.slice(0, 8).join(' | ')}`)
  const ok = results.filter((entry) => entry.status === 'ok').length
  const skipped = results.filter((entry) => entry.status === 'skipped').length
  const dead = results.filter((entry) => entry.status === 'dead').length
  const stuck = results.filter((entry) => entry.status === 'stuck').length
  writeFileSync('.tmp/all-buttons.json', JSON.stringify({ results, issues, errors }, null, 1), 'utf8')
  log('commands', results.length, 'ok', ok, 'skipped', skipped, 'dead', dead, 'stuck', stuck)
  log('ISSUES', issues.length ? JSON.stringify(issues.slice(0, 10), null, 1) : 'none')
  log(issues.length ? 'BUTTON AUDIT FAIL' : 'BUTTON AUDIT OK')

  await client.evaluate('window.close()').catch(() => undefined)
  await sleep(500)
  await exitChild(one.child, 1500)
  process.exit(issues.length ? 1 : 0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  killApp(PORT)
  process.exit(1)
}
