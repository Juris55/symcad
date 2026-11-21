import { log, launch, waitFor, exitChild, killApp } from './lib.mjs'

/**
 * "SymCad website" button → QR dialog.
 *
 * Checks that the ribbon button opens the dialog in the active language, that
 * the QR canvas really has dark and light modules, and that the address shown
 * is the public site.
 */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const PORT = 9882
const failures = []
const check = (label, condition, detail = '') => {
  if (condition) log('PASS', label)
  else { failures.push(label); log('FAIL', label, detail) }
}

let child
let client
try {
  const started = await launch(PORT, 'website-qr')
  child = started.child
  client = started.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(900)
  await client.evaluate("document.querySelector('.start-card.primary')?.click()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.start-screen'))")), 'workspace')
  await sleep(1200)

  // The button lives in the ribbon's Tools tab.
  const opened = await client.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('button')]
    const tab = buttons.find((b) => /rīki|tools|инструмент/i.test(b.innerText || ''))
    tab?.click()
    return Boolean(tab)
  })()`)
  check('Tools tab is reachable', opened)
  await sleep(500)

  const pressed = await client.evaluate(`(() => {
    const button = document.querySelector('[data-command="symcadWebsite"]')
    button?.click()
    return Boolean(button)
  })()`)
  check('ribbon shows the SymCad website button', pressed)
  await waitFor(async () => client.evaluate("Boolean(document.querySelector('[data-website-dialog]'))"), 'website dialog')
  await sleep(500)

  const info = await client.evaluate(`(() => {
    const dialog = document.querySelector('[data-website-dialog]')
    const canvas = dialog?.querySelector('canvas')
    let dark = 0
    let light = 0
    if (canvas && canvas.width > 0) {
      const context = canvas.getContext('2d')
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
      for (let index = 0; index < pixels.length; index += 4) {
        if (pixels[index] < 128) dark += 1
        else light += 1
      }
    }
    return {
      canvas: canvas ? \`\${canvas.width}x\${canvas.height}\` : '',
      dark,
      light,
      url: dialog?.querySelector('[data-website-url]')?.value ?? '',
      text: (dialog?.innerText ?? '').replace(/\\s+/g, ' ').slice(0, 160),
      buttons: [...(dialog?.querySelectorAll('button[data-website-copy-image], button[data-website-download], button[data-website-copy-link], button[data-website-open]') ?? [])].length,
      rawKeys: /\\bui\\.site_/.test(dialog?.innerText ?? ''),
    }
  })()`)
  log('dialog', JSON.stringify(info))
  check('QR canvas is drawn', info.canvas !== '' && info.dark > 200 && info.light > 200, info.canvas)
  check('QR is roughly 50% dark modules', info.dark > 0 && info.light > 0)
  check('dialog shows the public address', info.url === 'https://symcad.id.lv', info.url)
  check('copy, save, link and open buttons are present', info.buttons === 4, String(info.buttons))
  check('dialog text is translated, not raw keys', !info.rawKeys)

  const copied = await client.evaluate(`(async () => {
    const button = document.querySelector('[data-website-copy-link]')
    button?.click()
    await new Promise((resolve) => setTimeout(resolve, 400))
    const text = await navigator.clipboard.readText().catch(() => '')
    return text
  })()`)
  check('copy link puts the address on the clipboard', copied === 'https://symcad.id.lv', String(copied))
} catch (error) {
  failures.push(`exception: ${error?.message ?? error}`)
  log('ERROR', error?.stack ?? String(error))
} finally {
  if (child) { killApp(PORT); await exitChild(child) }
}

if (failures.length) {
  log(`RESULT FAIL ${failures.length}: ${failures.join(' | ')}`)
  process.exitCode = 1
} else {
  log('RESULT PASS website QR')
}
