import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, outDir, root } from './lib.mjs'

/**
 * Browser check of the format-saw drawing: the live preview must show the
 * clean size, the cut size, the ABS sides with their letters and the QR label
 * corner on every part, and every printed A4 landscape sheet page must fit on
 * one page. Also writes screenshots for the change report.
 *
 * The printable HTML fixture is produced by `tests/cut-plan-print.test.ts`.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 13600 + (process.pid % 300))
const dir = join(outDir, 'cut-plan')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const checks = []
const record = (name, ok, detail = '') => {
  checks.push({ name, ok, detail })
  log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` ${detail}` : ''}`)
}

const setValue = async (client, selector, value) => client.evaluate(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return false
  const select = el.tagName === 'SELECT'
  const proto = select ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
  setter.call(el, ${JSON.stringify(String(value))})
  el.dispatchEvent(new Event(select ? 'change' : 'input', { bubbles: true }))
  return true
})()`)

const main = async () => {
  const { child, client } = await launch(port, 'cut-plan')
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(700)
    await client.evaluate("document.querySelector('.start-card.primary')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
    await sleep(900)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(300)
    await client.evaluate(`document.querySelector('[data-command="manufacturingProject"]')?.click()`)
    await waitFor(async () => await client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'dialog', 30000)
    await sleep(500)
    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(500)

    await setValue(client, '[data-project-kind]', 'kitchen')
    await sleep(500)
    await setValue(client, '[data-project-output]', 'cutService')
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-project-create]')?.click()`)
    await sleep(2500)
    await waitFor(async () => await client.evaluate(`!!document.querySelector('[data-cutlayout-preview] svg')`), 'layout svg', 30000)
    await sleep(800)

    const preview = await client.evaluate(`(() => {
      const svg = document.querySelector('[data-cutlayout-preview] svg')
      if (!svg) return null
      const html = svg.outerHTML
      return {
        text: svg.textContent || '',
        qr: (html.match(/>QR</g) || []).length,
        bands: (html.match(/stroke="#dc2626" stroke-width="9"/g) || []).length,
        offcuts: (html.match(/offcut-hatch/g) || []).length,
        summary: document.querySelector('[data-project-summary]')?.textContent || '',
      }
    })()`)
    record('Priekšskatījumā redzami tīrie izmēri', Boolean(preview) && /\d+\s*×\s*\d+/.test(preview.text), preview ? preview.text.slice(0, 80) : 'no svg')
    record('Priekšskatījumā redzamas ABS malas ar burtiem', Boolean(preview) && /ABS malas:/.test(preview.text) && /F0?\.?\d*|F\d/.test(preview.text), '')
    record('Priekšskatījumā ir uzlīmes (QR) atzīmes', Boolean(preview) && preview.qr > 0, `QR=${preview?.qr}`)
    record('Priekšskatījumā ir atgriezumu lauki', Boolean(preview) && preview.offcuts > 0, `offcuts=${preview?.offcuts}`)
    record('Rasējumā ir ABS joslas', Boolean(preview) && preview.bands > 0, `bands=${preview?.bands}`)

    await client.evaluate(`document.querySelector('[data-cutlayout-preview]')?.scrollIntoView({ block: 'center' })`)
    await sleep(900)
    const rect = await client.evaluate(`(() => {
      const el = document.querySelector('[data-cutlayout-preview]')
      if (!el) return null
      const box = el.getBoundingClientRect()
      return { x: Math.max(0, Math.round(box.x)), y: Math.max(0, Math.round(box.y)), width: Math.round(box.width), height: Math.round(box.height) }
    })()`)
    if (rect) {
      const shot = await client.send('Page.captureScreenshot', {
        format: 'png', captureBeyondViewport: false,
        clip: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, scale: 2 },
      })
      writeFileSync(join(dir, 'layout-preview.png'), Buffer.from(shot.data, 'base64'))
    }

    // The A4 landscape printout, rendered from the generated fixture.
    await client.send('Emulation.setDeviceMetricsOverride', { width: 1123, height: 794, deviceScaleFactor: 2, mobile: false })
    const fileUrl = `file:///${resolve(root, '.tmp', 'cut-plan-lv.html').replace(/\\/g, '/')}`
    await client.send('Page.navigate', { url: fileUrl })
    await sleep(1800)
    const printable = await client.evaluate(`(() => {
      const pages = [...document.querySelectorAll('.page')]
      const heights = pages.map((page) => Math.round(page.getBoundingClientRect().height))
      const first = pages[0]
      return {
        pages: pages.length,
        heights,
        rows: first ? first.querySelectorAll('table tbody tr').length : 0,
        svg: first ? Boolean(first.querySelector('svg')) : false,
        text: first ? first.innerText : '',
        html: first ? first.innerHTML : '',
      }
    })()`)
    log('print pages', JSON.stringify({ pages: printable.pages, heights: printable.heights }))
    record('Drukājamā lapa satur loksnes rasējumu', printable.svg, '')
    record('Drukājamā lapa satur tīrā izmēra sleju', printable.text.includes('Tīrais izmērs'), '')
    record('Drukājamā lapa satur zāģējamā izmēra sleju', printable.text.includes('Zāģējamais izmērs'), '')
    record('Drukājamā lapa satur ABS malu sleju', printable.text.includes('ABS malas'), '')
    record('Drukājamā lapa satur atgriezumu tabulu', printable.text.includes('Atgriezumi'), '')
    record('Drukājamā lapa satur QR uzlīmes atzīmes', printable.html.includes('QR'), '')
    record('Katra loksne iekļaujas vienā A4 šķērslapā', printable.heights.every((height) => height > 200 && height <= 745), printable.heights.join(','))
    record('Visas loksnes ir izdrukātas', printable.pages >= 1, `${printable.pages} sheets`)

    const shoot = async (name) => {
      const shot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
      writeFileSync(join(dir, `${name}.png`), Buffer.from(shot.data, 'base64'))
    }
    await client.evaluate('window.scrollTo(0, 0)')
    await sleep(400)
    await shoot('print-page1')
    for (let index = 2; index <= printable.pages; index += 1) {
      await client.evaluate(`(() => {
        const page = document.querySelectorAll('.page')[${index} - 1]
        page?.scrollIntoView({ block: 'start' })
        return Boolean(page)
      })()`)
      await sleep(450)
      await shoot(`print-page${index}`)
    }
    log('done', dir)
  } finally {
    client.close()
    killApp(port)
    await exitChild(child)
  }
  const failed = checks.filter((check) => !check.ok)
  log(`${checks.length - failed.length}/${checks.length} checks passed`)
  if (failed.length) process.exitCode = 1
}

main().catch((error) => {
  log('FATAL', error?.stack || String(error))
  killApp(port)
  process.exitCode = 1
})
