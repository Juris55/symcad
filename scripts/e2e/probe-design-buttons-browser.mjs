// Browser harness sweep for the "Design / Skici un Dizains" ribbon tab.
// Drives the Vite app-harness in a real Chrome over CDP, clicks every command
// in the design tab (the one that holds the sketch tools), opens the sketch
// workspace and clicks its toolbar too, then reports dead or stuck commands.
import { writeFileSync } from 'node:fs'
import { connect } from './cdp.mjs'

const PORT = Number(process.argv[2] ?? 9333)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const client = await connect(PORT)
const log = (...parts) => console.log(...parts)

const exists = (selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (selector) => client.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el?.click(); return Boolean(el) })()`)
const toast = () => client.evaluate("document.querySelector('.toast-message')?.innerText ?? ''")
const meshCount = () => client.evaluate("document.querySelectorAll('.tree-mesh').length")

const SKIP = new Set([
  'importMesh', 'importMeshInsert', 'insertExisting',
  'exportStl', 'exportObj', 'exportPly', 'exportGlb', 'dxfLabel',
  'reference', 'deleteMesh', 'clearAll', 'save', 'open', 'newDesign',
])

async function escape() {
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await sleep(80)
}

async function dismissEverything() {
  if (await exists('.sketch-canvas')) {
    await client.evaluate("(() => { const buttons=[...document.querySelectorAll('.sketch-head-actions button')]; buttons[buttons.length-1]?.click(); return true })()")
    await sleep(140)
  }
  if (await exists('.settings-modal')) {
    await client.evaluate("document.querySelector('.settings-modal > header button')?.click()")
    await sleep(120)
  }
  if (await exists('.solid-feature-layer')) {
    await client.evaluate("(() => { const b=[...document.querySelectorAll('.solid-feature-foot .sf-btn')].find((el)=>/cancel|atcelt/i.test(el.innerText)); b?.click(); return true })()")
    await sleep(120)
  }
  if (await exists('.pattern-popover')) await escape()
  const active = await client.evaluate("(() => [...document.querySelectorAll('.su-commandbar-button.active')].map((b)=>b.dataset.command))()")
  for (const key of active) {
    if (!SKIP.has(key)) {
      await client.evaluate(`(() => { document.querySelector('.su-commandbar-button[data-command=${JSON.stringify(key)}]')?.click(); return true })()`)
      await sleep(70)
    }
  }
  await escape()
}

const results = []
const issues = []

async function auditCommands(tab, selector) {
  await dismissEverything()
  await client.evaluate(`(() => { document.querySelector('.workspace-tab[data-tab=${JSON.stringify(tab)}]')?.click(); return true })()`)
  await sleep(250)
  const commands = await client.evaluate(`(() => [...document.querySelectorAll(${JSON.stringify(selector)})].map((b)=>({ key: b.dataset.command, label: (b.getAttribute('aria-label')||b.title||'').trim() })))()`)
  const seen = new Set()
  for (const command of commands) {
    if (!command.key || seen.has(command.key)) continue
    seen.add(command.key)
    if (SKIP.has(command.key)) { results.push({ tab, ...command, status: 'skipped' }); continue }
    await client.evaluate(`(() => { document.querySelector('.workspace-tab[data-tab=${JSON.stringify(tab)}]')?.click(); return true })()`)
    await sleep(80)
    const beforeMeshes = await meshCount()
    const clicked = await click(`.su-commandbar-button[data-command=${JSON.stringify(command.key)}]`)
    if (!clicked) {
      issues.push(`${tab}/${command.key}: button vanished`)
      results.push({ tab, ...command, status: 'missing' })
      continue
    }
    await sleep(200)
    const message = await toast()
    const dead = /upcoming|coming soon|drīzumā|nav pieejam|not available/i.test(message)
    if (dead) issues.push(`${tab}/${command.key} (${command.label}): still "coming soon"`)
    await dismissEverything()
    const stuck = await client.evaluate("Boolean(document.querySelector('.modal-backdrop'))")
    let afterMeshes = await meshCount()
    let undoAttempts = 0
    while (afterMeshes > beforeMeshes && undoAttempts < 4) {
      await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 })
      await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 })
      undoAttempts += 1
      await sleep(130)
      afterMeshes = await meshCount()
    }
    results.push({ tab, ...command, status: dead ? 'dead' : stuck ? 'stuck' : 'ok', toast: message.slice(0, 120) })
  }
  log('audited', tab, 'commands', seen.size)
  return seen.size
}

try {
  await sleep(600)
  await client.evaluate(`(() => {
    window.__symAuditErrors = []
    window.addEventListener('error', (event) => window.__symAuditErrors.push(String(event.message)))
    window.addEventListener('unhandledrejection', (event) => window.__symAuditErrors.push(String(event.reason)))
    return true
  })()`)
  // Start screen -> workspace.
  if (await exists('.start-card.primary')) {
    await click('.start-card.primary')
    await sleep(700)
  }
  const tabs = await client.evaluate("(() => [...document.querySelectorAll('.workspace-tab[data-tab]')].map((b)=>b.dataset.tab))()")
  log('tabs', JSON.stringify(tabs))
  const designTabs = tabs.filter((tab) => tab === 'design')
  if (!designTabs.length) throw new Error(`no design tab in ${JSON.stringify(tabs)}`)
  let count = 0
  for (const tab of designTabs) count += await auditCommands(tab, '.su-commandbar-button[data-command]')

  // Open the sketch workspace through the sketch command, then audit its own
  // toolbar. The command may ask for a plane; click the first plane entry.
  await client.evaluate(`(() => { document.querySelector('.workspace-tab[data-tab="design"]')?.click(); return true })()`)
  await sleep(200)
  const openedSketch = await click('.su-commandbar-button[data-command="sketch"]')
  await sleep(400)
  if (!(await exists('.sketch-canvas'))) {
    const planeClicked = await client.evaluate(`(() => {
      const item = [...document.querySelectorAll('.tree-item, .plane-chip, .plane-row, button')]
        .find((el) => /^(XY|XZ|YZ)\\b/i.test((el.innerText || '').trim()))
      item?.click()
      return Boolean(item)
    })()`)
    await sleep(500)
    log('sketch plane click', planeClicked)
  }
  if (await exists('.sketch-canvas')) {
    log('sketch workspace open')
    const sketchButtons = await client.evaluate(`(() => [...document.querySelectorAll('.sketch-head-actions button, .sketch-toolbar button, .sketch-tools button')].map((b)=>({ label:(b.getAttribute('aria-label')||b.title||b.innerText||'').trim() })))()`)
    for (const button of sketchButtons) {
      if (!button.label) continue
      if (/close|aizvērt|finish|pabeigt|cancel|atcelt/i.test(button.label)) { results.push({ tab: 'sketch', key: button.label, status: 'skipped' }); continue }
      const clicked = await client.evaluate(`(() => {
        const b=[...document.querySelectorAll('.sketch-head-actions button, .sketch-toolbar button, .sketch-tools button')]
          .find((el)=>((el.getAttribute('aria-label')||el.title||el.innerText||'').trim()) === ${JSON.stringify(button.label)})
        b?.click()
        return Boolean(b)
      })()`)
      await sleep(160)
      const message = await toast()
      const dead = /upcoming|coming soon|drīzumā|nav pieejam|not available/i.test(message)
      if (dead) issues.push(`sketch/${button.label}: still "coming soon"`)
      results.push({ tab: 'sketch', key: button.label, status: dead ? 'dead' : clicked ? 'ok' : 'missing', toast: message.slice(0, 120) })
      await escape()
    }
    count += sketchButtons.length
  } else {
    issues.push('sketch workspace did not open from the sketch command')
  }

  const errors = await client.evaluate('window.__symAuditErrors ?? []')
  if (errors.length) issues.push(`renderer errors: ${errors.slice(0, 8).join(' | ')}`)
  const summary = {
    commands: results.length,
    ok: results.filter((entry) => entry.status === 'ok').length,
    skipped: results.filter((entry) => entry.status === 'skipped').length,
    dead: results.filter((entry) => entry.status === 'dead').length,
    stuck: results.filter((entry) => entry.status === 'stuck').length,
    missing: results.filter((entry) => entry.status === 'missing').length,
  }
  writeFileSync('.tmp/design-buttons-browser.json', JSON.stringify({ summary, results, issues, errors }, null, 1), 'utf8')
  log('summary', JSON.stringify(summary))
  log('ISSUES', issues.length ? JSON.stringify(issues.slice(0, 12), null, 1) : 'none')
  log(issues.length ? 'BROWSER DESIGN AUDIT FAIL' : 'BROWSER DESIGN AUDIT OK')
  client.close()
  process.exit(issues.length ? 1 : 0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  client.close()
  process.exit(1)
}
