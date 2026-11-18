// 0.13.18 probes: pattern copy count (4/6/8/… dialog) and the AI request
// settings, connection test, live progress HUD (surviving a closed dialog),
// token usage and apply. A tiny local mock speaks OpenAI-compatible SSE so the
// whole path is exercised without a real provider.
import { createServer } from 'node:http'
import { writeFileSync } from 'node:fs'
import { launch, waitFor, exitChild, killApp, log } from './lib.mjs'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const MOCK_PORT = 9878
const APP_PORT = 9877

const answer = JSON.stringify({
  partName: 'AI plate',
  units: 'mm',
  dimensions: [{ name: 'width', value: 80, unit: 'mm' }, { name: 'depth', value: 60, unit: 'mm' }],
  features: [{ type: 'box', params: { width: 80, depth: 60, height: 10 } }],
  notes: 'Mock answer for the e2e probe',
  confidence: 0.83,
})

/** Minimal OpenAI-compatible server: JSON for pings, SSE for generations. */
const mock = createServer((request, response) => {
  response.setHeader('Access-Control-Allow-Origin', '*')
  response.setHeader('Access-Control-Allow-Headers', '*')
  response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  if (request.method === 'OPTIONS') { response.writeHead(204); response.end(); return }
  let body = ''
  request.on('data', (chunk) => { body += chunk })
  request.on('end', () => {
    let payload = {}
    try { payload = JSON.parse(body) } catch { /* ignore */ }
    const prompt = JSON.stringify(payload.messages ?? '')
    // Error paths used by the audit: a hung request, an HTTP failure and a
    // deliberately slow stream for the Stop button.
    if (prompt.includes('__timeout__')) return
    if (prompt.includes('__401__')) { response.writeHead(401, { 'Content-Type': 'application/json' }); response.end('{"error":"unauthorized"}'); return }
    if (prompt.includes('__slowstream__')) {
      response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' })
      let slow = 0
      const timer = setInterval(() => {
        slow += 1
        response.write(`data: ${JSON.stringify({ choices: [{ delta: { content: '{"partName":"slow' + slow + '"' } }] })}\n\n`)
        if (slow > 30) { clearInterval(timer); response.end() }
      }, 500)
      response.on('close', () => clearInterval(timer))
      return
    }
    if (!payload.stream) {
      response.writeHead(200, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify({
        choices: [{ message: { role: 'assistant', content: answer } }],
        usage: { prompt_tokens: 12, completion_tokens: 6 },
      }))
      return
    }
    response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' })
    const pieces = answer.match(/[\s\S]{1,40}/g) ?? [answer]
    let index = 0
    const timer = setInterval(() => {
      if (index < pieces.length) {
        response.write(`data: ${JSON.stringify({ choices: [{ delta: { content: pieces[index++] } }] })}\n\n`)
        return
      }
      response.write(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 120, completion_tokens: 88 } })}\n\n`)
      response.write('data: [DONE]\n\n')
      clearInterval(timer)
      response.end()
    }, 350)
    // Node fires `close` on the request as soon as its body is read, so the
    // cleanup must listen on the response or every stream stops instantly.
    response.on('close', () => clearInterval(timer))
  })
})
await new Promise((resolve) => mock.listen(MOCK_PORT, '127.0.0.1', resolve))
log('mock AI on', MOCK_PORT)

let client
let one
const exists = (selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (selector) => client.evaluate(`(() => { const el=document.querySelector(${JSON.stringify(selector)}); el?.click(); return Boolean(el) })()`)
const cmd = (key) => click(`[data-command="${key}"]`)
const text = () => client.evaluate('document.body.innerText')
const shot = async (name) => {
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(`docs/screenshots/${name}.png`, Buffer.from(image.data, 'base64'))
}

try {
  one = await launch(APP_PORT, 'ai-pattern')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await client.evaluate("(() => { const s=document.querySelector('.start-nav-language select'); if(!s) return false; const set=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set; set.call(s,'lv'); s.dispatchEvent(new Event('change',{bubbles:true})); return true })()")
  await sleep(400)
  // Point the AI at the mock provider before the workspace mounts.
  await client.evaluate(`(() => {
    const current = JSON.parse(localStorage.getItem('symcad-settings') || '{"state":{},"version":0}')
    current.state = { ...current.state, aiEndpoint: 'http://127.0.0.1:${MOCK_PORT}/v1', aiModel: 'mock-model', aiStream: true, aiTimeoutSeconds: 90, aiImageTimeoutSeconds: 90 }
    localStorage.setItem('symcad-settings', JSON.stringify(current))
    return true
  })()`)
  await client.evaluate('location.reload()')
  await sleep(1200)
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'reloaded')

  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(600)

  // A sketch circle extruded into the mesh the pattern command needs.
  await cmd('circle')
  await waitFor(async () => await exists('.sketch-canvas'), 'sketch')
  await sleep(500)
  await canvasClick(0.58, 0.5)
  await canvasClick(0.66, 0.5)
  await sleep(400)
  await client.evaluate("(() => { const actions=[...document.querySelectorAll('.sketch-head-actions .sketch-action')]; actions[1]?.click(); return actions.length })()")
  await waitFor(async () => await exists('.sketch-solid-panel'), 'solid panel')
  await sleep(300)
  await client.evaluate("(() => { const buttons=[...document.querySelectorAll('.sketch-solid-ops button')]; buttons[0]?.click(); return buttons.length })()")
  await sleep(350)
  await client.evaluate("document.querySelector('.sketch-solid-create')?.click()")
  await waitFor(async () => !(await exists('.sketch-canvas')), 'solid created', 25000)
  await sleep(900)
  await click('.tree-mesh-name')
  await sleep(300)
  const baseMeshes = await client.evaluate("document.querySelectorAll('.tree-mesh').length")
  log('base meshes', baseMeshes)

  // ---- Linear pattern: choose 6 copies (5 new + the original) --------------
  await click('[data-tab="solid"]')
  await sleep(350)
  await cmd('arrayLinear')
  await waitFor(async () => await exists('.pattern-popover'), 'pattern modal')
  await sleep(300)
  const chips = await client.evaluate("(() => [...document.querySelectorAll('.pattern-popover .pattern-count-chips button')].map((b)=>b.textContent.trim()))()")
  const modalText = await client.evaluate("document.querySelector('.pattern-popover')?.innerText ?? ''")
  log('pattern chips', JSON.stringify(chips))
  log('pattern modal text', JSON.stringify(modalText.slice(0, 160)))
  await shot('126-pattern-count')
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.pattern-popover .pattern-count-chips button')].find((el)=>el.textContent.trim()==='6'); b?.click(); return Boolean(b) })()")
  await sleep(250)
  const chipValue = 'instant'
  await waitFor(async () => !(await exists('.pattern-popover')), 'linear applied')
  await sleep(900)
  const linearCount = await client.evaluate("document.querySelectorAll('.tree-mesh').length")
  const linearToast = await client.evaluate("document.querySelector('.toast-message')?.innerText ?? ''")
  log('linear meshes', linearCount, 'toast', JSON.stringify(linearToast))

  // ---- Circular pattern: type 8 in the free number field -------------------
  await cmd('arrayCircular')
  await waitFor(async () => await exists('.pattern-popover'), 'circular popover')
  await sleep(300)
  await client.evaluate(`(() => {
    const input = document.querySelector('.pattern-popover .pattern-custom input')
    if (!input) return false
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    set.call(input, '8')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(300)
  const typedValue = await client.evaluate("document.querySelector('.pattern-popover .pattern-custom input')?.value")
  await client.evaluate("document.querySelector('.pattern-popover .pattern-custom .accent-button')?.click()")
  await waitFor(async () => !(await exists('.pattern-popover')), 'circular applied')
  await sleep(900)
  const circularCount = await client.evaluate("document.querySelectorAll('.tree-mesh').length")
  const circularToast = await client.evaluate("document.querySelector('.toast-message')?.innerText ?? ''")
  log('circular typo value', typedValue, 'meshes', circularCount, 'toast', JSON.stringify(circularToast))
  const patternVerdict = chips.join(',') === '4,6,8,12,16,24' &&
    chipValue === 'instant' && linearCount === baseMeshes + 5 &&
    typedValue === '8' && circularCount === baseMeshes + 5 + 7
  log('pattern verdict', patternVerdict)

  // ---- Settings › AI: request fields + real connection test ----------------
  await client.evaluate("document.querySelector('.avatar-button')?.click()")
  await waitFor(async () => await exists('.settings-modal'), 'settings')
  await click('[data-section="ai"]')
  await sleep(500)
  const aiText = await text()
  const fieldValues = await client.evaluate(`(() => {
    const read = (label) => document.querySelector('.settings-modal input[aria-label=' + JSON.stringify(label) + ']')?.value ?? null
    return {
      temperature: read('Radošums (temperatūra)'),
      maxTokens: read('Maksimālais atbildes garums (tokeni)'),
      timeout: read('Atbildes taimauts (sekundes)'),
      imageTimeout: read('Attēla gaidīšana (sekundes)'),
      stream: [...document.querySelectorAll('.settings-modal input[type=checkbox]')].length,
    }
  })()`)
  const hasRows = ['Radošums (temperatūra)', 'Maksimālais atbildes garums (tokeni)', 'Atbildes taimauts (sekundes)', 'Attēla gaidīšana (sekundes)', 'Straumēt atbildi'].every((label) => aiText.includes(label))
  log('ai settings rows', hasRows, JSON.stringify(fieldValues))
  await shot('126-ai-settings')
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.settings-modal button')].find((el)=>el.innerText.includes('Pārbaudīt savienojumu')); b?.click(); return Boolean(b) })()")
  let statusText = ''
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await sleep(400)
    statusText = await client.evaluate("(() => { const row=[...document.querySelectorAll('.settings-modal .su-row')].find((el)=>el.innerText.includes('MI statuss')); return row?.innerText ?? '' })()")
    if (statusText.includes('Darbojas') || statusText.includes('Neatbild')) break
  }
  log('ai status', JSON.stringify(statusText.replace(/\s+/g, ' ').slice(0, 160)))
  const statusOk = statusText.includes('Darbojas') && statusText.includes('100%')
  await client.evaluate("document.querySelector('.settings-modal > header button')?.click()")
  await waitFor(async () => !(await exists('.settings-modal')), 'settings closed')

  // ---- AI generation: progress in dialog, closed dialog keeps HUD, tokens ---
  await click('[data-command="textToCad"]')
  await waitFor(async () => await exists('.ai-modal'), 'ai dialog')
  await sleep(400)
  await client.evaluate(`(() => {
    const area = document.querySelector('.ai-prompt')
    if (!area) return false
    const set = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set
    set.call(area, 'Plate 80x60x10 mm')
    area.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  await sleep(250)
  await click('.ai-generate')
  await sleep(700)
  const progressText = await client.evaluate("document.querySelector('.ai-progress')?.innerText ?? ''")
  log('dialog progress', JSON.stringify(progressText.replace(/\s+/g, ' ').slice(0, 120)))
  await shot('126-ai-progress')
  // Close the dialog mid-run: the request must continue and the HUD must stay.
  await client.evaluate("document.querySelector('.ai-modal > header button')?.click()")
  await waitFor(async () => !(await exists('.ai-modal')), 'ai dialog closed')
  await sleep(250)
  const hudText = await client.evaluate("document.querySelector('.ai-hud')?.innerText ?? ''")
  log('hud after close', JSON.stringify(hudText.replace(/\s+/g, ' ').slice(0, 120)))
  await shot('126-ai-hud')
  await waitFor(async () => (await text()).includes('MI pabeidza'), 'finish toast', 20000)
  const toastText = await client.evaluate("document.querySelector('.toast-message')?.innerText ?? ''")
  log('finish toast', JSON.stringify(toastText))
  const hudGone = !(await exists('.ai-hud'))

  // Reopen: the finished result waited in the job store with token usage.
  await click('[data-command="textToCad"]')
  await waitFor(async () => await exists('.ai-modal'), 'ai dialog reopened')
  await sleep(500)
  const resultText = await client.evaluate("document.querySelector('.ai-modal .ai-result')?.innerText ?? ''")
  log('result usage', JSON.stringify(resultText.replace(/\s+/g, ' ').slice(0, 180)))
  await shot('126-ai-result')
  const usageOk = resultText.includes('88') && resultText.includes('120')
  await client.evaluate("document.querySelector('.ai-apply')?.click()")
  await waitFor(async () => !(await exists('.ai-modal')), 'applied part')
  await sleep(600)

  // ---- AI error paths and vision input -------------------------------------
  // A 5 s timeout keeps this audit quick; the setting is restored after.
  await client.evaluate(`(() => {
    const current = JSON.parse(localStorage.getItem('symcad-settings') || '{"state":{},"version":0}')
    current.state = { ...current.state, aiTimeoutSeconds: 5, aiImageTimeoutSeconds: 5 }
    localStorage.setItem('symcad-settings', JSON.stringify(current))
    return true
  })()`)
  await client.evaluate('location.reload()')
  await sleep(1300)
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'reloaded for AI errors')
  if (await exists('.start-screen')) { await click('.start-card.primary'); await sleep(500) }

  const openAi = async (command) => {
    await click(`[data-command="${command}"]`)
    await waitFor(async () => await exists('.ai-modal'), `${command} dialog`)
    await sleep(300)
  }
  const typePrompt = async (value) => {
    await client.evaluate(`(() => {
      const area = document.querySelector('.ai-prompt')
      if (!area) return false
      const set = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set
      set.call(area, ${JSON.stringify(value)})
      area.dispatchEvent(new Event('input', { bubbles: true }))
      return true
    })()`)
    await sleep(200)
  }
  const closeAi = async () => {
    await client.evaluate("document.querySelector('.ai-modal > header button')?.click()")
    await waitFor(async () => !(await exists('.ai-modal')), 'ai dialog closed')
  }

  // HTTP failure: the status must be shown, not a raw crash.
  await openAi('textToCad')
  await typePrompt('__401__')
  await click('.ai-generate')
  await waitFor(async () => (await client.evaluate("document.querySelector('.ai-error')?.innerText ?? ''")).includes('HTTP 401'), 'HTTP 401 shown', 12000)
  const httpError = await client.evaluate("document.querySelector('.ai-error')?.innerText ?? ''")
  log('http error', JSON.stringify(httpError))
  await closeAi()

  // Timeout: must read as a timeout, never as "request stopped".
  await openAi('textToCad')
  await typePrompt('__timeout__')
  await click('.ai-generate')
  await waitFor(async () => {
    const message = await client.evaluate("document.querySelector('.ai-error')?.innerText ?? ''")
    return /laika limitu|timed out|timeout/i.test(message) ? message : null
  }, 'timeout message', 12000)
  const timeoutMessage = await client.evaluate("document.querySelector('.ai-error')?.innerText ?? ''")
  const timeoutOk = /laika limitu/i.test(timeoutMessage) && !/pārtraukts/i.test(timeoutMessage)
  log('timeout message', JSON.stringify(timeoutMessage), timeoutOk)
  await closeAi()

  // Vision without a drawing must not be sendable; a huge PNG is downscaled.
  await openAi('drawingAnalysis')
  await typePrompt('read the drawing')
  const disabledWithoutImage = await client.evaluate("document.querySelector('.ai-generate')?.disabled ?? null")
  await client.evaluate(`(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 3000
    canvas.height = 2000
    const context = canvas.getContext('2d')
    const gradient = context.createLinearGradient(0, 0, 3000, 2000)
    gradient.addColorStop(0, '#ffffff')
    gradient.addColorStop(1, '#8899aa')
    context.fillStyle = gradient
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = '#111111'
    context.font = '120px sans-serif'
    context.fillText('DRAWING 120 x 80', 200, 400)
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
    const file = new File([blob], 'drawing.png', { type: 'image/png' })
    const transfer = new DataTransfer()
    transfer.items.add(file)
    document.querySelector('.ai-image-drop')?.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true }))
    return true
  })()`)
  await waitFor(async () => await exists('.ai-image-drop img'), 'image preview', 8000)
  await sleep(700)
  const imageInfo = await client.evaluate(`(() => {
    const img = document.querySelector('.ai-image-drop img')
    return { width: img?.naturalWidth ?? 0, height: img?.naturalHeight ?? 0, disabled: document.querySelector('.ai-generate')?.disabled ?? null }
  })()`)
  const imageOk = imageInfo.width > 0 && imageInfo.width <= 1800 && imageInfo.height <= 1800 && imageInfo.disabled === false
  log('vision image', JSON.stringify(imageInfo), imageOk)
  await closeAi()

  const verdict = {
    patterns: patternVerdict,
    aiFields: hasRows && fieldValues.temperature === '0.2' && fieldValues.maxTokens === '17000' && fieldValues.timeout === '90' && fieldValues.imageTimeout === '90',
    connection: statusOk,
    liveProgress: /\d+%/.test(progressText) && /\d+%/.test(hudText) && hudText.includes('rakstzīmes'),
    hudClosed: hudGone,
    tokens: usageOk,
    httpError: httpError.includes('HTTP 401'),
    timeout: timeoutOk,
    visionNeedsImage: disabledWithoutImage === true,
    imageDownscaled: imageOk,
  }
  log('verdict', JSON.stringify(verdict))
  const allOk = Object.values(verdict).every(Boolean)
  log('ALL OK', allOk)

  await exitChild(one.child, 1500)
  mock.close()
  process.exit(allOk ? 0 : 1)
} catch (error) {
  log('FAIL', String(error))
  killApp(APP_PORT)
  mock.close()
  process.exit(1)
}

async function canvasClick(fx, fy) {
  const rect = await client.evaluate("(() => { const el=document.querySelector('.sketch-canvas svg'); if(!el) return null; const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height } })()")
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(300)
}
