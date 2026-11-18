import { launch, waitFor, exitChild, log, root } from './lib.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The global search must find commands, settings and manual chapters in any of
 * the eight languages, and a modelling failure must stay visible in the red
 * issue panel instead of flashing a green toast.
 */
const port = Number(process.argv[2] ?? 9840)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const exists = (selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (selector) => client.evaluate(`(() => {
  const hit = document.querySelector(${JSON.stringify(selector)})
  if (!hit) return false
  hit.click()
  return true
})()`)
const shot = async (name) => {
  await sleep(400)
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(image.data, 'base64'))
  log('shot', name)
}
const openPalette = async () => {
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true })); return true })()")
  await waitFor(() => exists('.command-palette'), 'palette', 8000)
  await sleep(400)
}
const typeQuery = async (text) => {
  await client.evaluate(`(() => {
    const input = document.querySelector('.command-palette header input')
    if (!input) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, ${JSON.stringify(text)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  await sleep(500)
}
const rows = () => client.evaluate(`(() => {
  return [...document.querySelectorAll('.command-palette .palette-row')].map((row) => ({
    label: (row.querySelector('.palette-label')?.innerText || '').trim(),
    hint: (row.querySelector('.palette-hint')?.innerText || '').trim(),
    group: (row.closest('.palette-entry')?.querySelector('.palette-group-head')?.innerText || '').trim(),
  }))
})()`)
const clickRow = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const row = [...document.querySelectorAll('.command-palette .palette-row')].find((entry) => re.test(entry.querySelector('.palette-label')?.innerText || ''))
  if (!row) return false
  row.click()
  return true
})()`)
const closePalette = async () => {
  await client.evaluate("document.querySelector('.palette-close')?.click()")
  await sleep(400)
}

try {
  const one = await launch(port, 'search-errors')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(900)
  await client.evaluate(`(() => {
    window.__errs = []
    window.addEventListener('error', (event) => window.__errs.push(String(event.message).slice(0, 200)))
    const hit = [...document.querySelectorAll('.start-screen button, .start-screen [role=button], button')].find((b) => /Jauna detaļa/i.test(b.innerText || ''))
    if (hit) { hit.click(); return true }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    return false
  })()`)
  await waitFor(async () => !(await exists('.start-screen')), 'workspace', 30000)
  await sleep(2500)

  // Latvian search finds commands, settings and manual chapters.
  await openPalette()
  await typeQuery('caurum')
  const latvian = await rows()
  log('lv search rows', JSON.stringify(latvian.slice(0, 12)))
  const labels = latvian.map((row) => row.label)
  const groups = [...new Set(latvian.map((row) => row.group))]
  if (!labels.some((label) => /Caurums/i.test(label))) throw new Error('the hole command is missing from the search')
  if (!labels.some((label) => /Cauruma leņķis/i.test(label))) throw new Error('the hole-angle chapter is missing from the search')
  if (!groups.some((group) => /pamācība|tutorial/i.test(group))) throw new Error(`the tutorial group is missing (groups: ${groups.join(', ')})`)
  await shot('search-lv.png')
  // Open the manual chapter straight from the search.
  if (!(await clickRow('^Cauruma leņķis'))) throw new Error('cannot open the chapter from the search')
  await waitFor(() => exists('.tutorial-center'), 'tutorial centre', 15000)
  await sleep(900)
  const title = await client.evaluate("(document.querySelector('.tutorial-page h2')?.innerText || '').trim()")
  log('tutorial opened on', title)
  if (!/Cauruma leņķis/i.test(title)) throw new Error(`tutorial opened on “${title}” instead of the chapter`)
  await click('.tutorial-close')
  await sleep(600)

  // A search typed in another language finds the same buttons (aliases).
  await openPalette()
  await typeQuery('hole angle')
  const english = await rows()
  log('en alias rows', JSON.stringify(english.slice(0, 8)))
  if (!english.some((row) => /Cauruma leņķis/i.test(row.label))) throw new Error('the English alias did not find the Latvian chapter')
  await closePalette()

  // Modelling error: extrude an empty sketch. It must stay in the red panel.
  await click('[data-tab="design"]')
  await sleep(400)
  await click('[data-command="line"]')
  await waitFor(() => exists('.sketch-canvas'), 'sketch', 15000)
  await sleep(600)
  await client.evaluate("(() => { const actions=[...document.querySelectorAll('.sketch-head-actions .sketch-action')]; actions[1]?.click(); return actions.length })()")
  await waitFor(() => exists('.sketch-solid-panel'), 'solid panel', 15000)
  await sleep(400)
  await click('.sketch-solid-create')
  await waitFor(() => exists('.issue-panel'), 'issue panel', 20000)
  await sleep(600)
  const issue = await client.evaluate(`(() => {
    const panel = document.querySelector('.issue-panel')
    const text = panel?.innerText || ''
    const colour = panel ? getComputedStyle(panel.querySelector('li') ?? panel).color : ''
    return { count: Number(panel?.getAttribute('data-issue-count') ?? 0), text: text.slice(0, 200), colour }
  })()`)
  log('issue panel', JSON.stringify(issue))
  if (issue.count < 1) throw new Error('the issue panel is empty')
  if (!/nav|profil|profile/i.test(issue.text)) throw new Error(`unexpected issue text: ${issue.text}`)
  await shot('errors-sketch.png')
  // Clearing hides it again.
  await client.evaluate("(() => { const button=[...document.querySelectorAll('.issue-panel header button')][0]; button?.click(); return true })()")
  await sleep(500)
  if (await exists('.issue-panel')) throw new Error('the issue panel did not clear')

  log('errs', await client.evaluate('JSON.stringify(window.__errs ?? [])'))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  process.exit(1)
}
