import { writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

/**
 * Records the Latvian tutorial for the Skice.png part and writes the frames
 * plus an ASS/SRT subtitle file. The MP4 is built from these files with ffmpeg.
 */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const outDir = join(root, '.tmp', 'video-run')
const framesDir = join(outDir, 'frames')
rmSync(outDir, { recursive: true, force: true })
mkdirSync(framesDir, { recursive: true })

const PORT = 9380
const SKETCH = 'C:\\Users\\daimo\\Downloads\\Skice.png'

let client
let child
let started = 0
let frameSeq = 0
const frames = []
const cues = []
const notes = []

const now = () => (started ? Date.now() - started : 0)

const shot = async (name) => {
  const result = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(outDir, `${name}.png`), Buffer.from(result.data, 'base64'))
  log('still', name)
}

/** Record one subtitle block around its actions. */
const cue = async (text, actions, tail = 600) => {
  const start = now()
  if (actions) await actions()
  await sleep(tail)
  cues.push({ start, end: now(), text })
}

const found = (selector, text) => `(() => {
  const re = new RegExp(${JSON.stringify(text)}, 'i')
  const items = [...document.querySelectorAll(${JSON.stringify(selector)})]
  const hit = items.find((el) => re.test((el.innerText || el.title || '').trim()))
  if (!hit) return null
  hit.scrollIntoView({ block: 'nearest' })
  const r = hit.getBoundingClientRect()
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, label: (hit.innerText || hit.title || '').trim().slice(0, 40) }
})()`

const rectOf = (selector) => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return null
  el.scrollIntoView({ block: 'nearest' })
  const r = el.getBoundingClientRect()
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
})()`

const moveCursor = async (x, y) => {
  await client.evaluate(`(() => {
    const el = document.getElementById('tut-cursor')
    if (el) el.style.transform = 'translate(' + ${Math.round(x)} + 'px,' + ${Math.round(y)} + 'px)'
    return true
  })()`)
  await sleep(340)
}

const clickPoint = async (x, y) => {
  await moveCursor(x, y)
  await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 })
  await sleep(120)
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await client.evaluate(`(() => {
    const ring = document.createElement('div')
    ring.style.cssText = 'position:fixed;left:${Math.round(x) - 14}px;top:${Math.round(y) - 14}px;width:28px;height:28px;border:3px solid #8de8d1;border-radius:50%;z-index:2147483646;pointer-events:none;opacity:.9;transition:transform .35s ease,opacity .35s ease'
    document.body.appendChild(ring)
    requestAnimationFrame(() => { ring.style.transform = 'scale(2.1)'; ring.style.opacity = '0' })
    setTimeout(() => ring.remove(), 450)
    return true
  })()`)
  await sleep(300)
}

const clickAt = async (selector, text) => {
  const point = text === undefined
    ? await client.evaluate(rectOf(selector))
    : await client.evaluate(found(selector, text))
  if (!point) throw new Error(`not found: ${selector} ${text ?? ''}`)
  await clickPoint(point.x, point.y)
  return point.label ?? selector
}

const key = async (keyName, code, modifiers = 0) => {
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: keyName, code, modifiers })
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: keyName, code, modifiers })
  await sleep(120)
}

const selectAll = async () => {
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', modifiers: 2 })
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', modifiers: 2 })
  await sleep(120)
  // The shortcut can be swallowed by the app's global handler; selecting the
  // field directly guarantees that typing replaces the old value.
  await client.evaluate("(() => { const el=document.activeElement; if (el && el.select) { el.select(); return true } return false })()")
  await sleep(80)
}

/** Click a field and type the value like a user, then commit with Enter. */
const typeField = async (selector, value, text) => {
  await clickAt(selector, text)
  await sleep(180)
  await selectAll()
  for (const character of String(value)) {
    await client.send('Input.insertText', { text: character })
    await sleep(65)
  }
  // Enter would apply and close a solid-feature dialog; blur commits quietly.
  await client.evaluate(`(() => { document.activeElement?.blur(); return true })()`)
  await sleep(300)
}

const typeRow = async (rootSelector, label, value) => {
  const selector = `${rootSelector} .row-${label}`
  const point = await client.evaluate(`(() => {
    const re = new RegExp('^' + ${JSON.stringify(label)})
    const rows = [...document.querySelectorAll(${JSON.stringify(rootSelector)} + ' .property-row, ' + ${JSON.stringify(rootSelector)} + ' .pb-field, ' + ${JSON.stringify(rootSelector)} + ' .sketch-solid-field')]
    const row = rows.find((el) => re.test((el.innerText || '').trim()))
    if (!row) return null
    const input = row.querySelector('input')
    if (!input) return null
    input.scrollIntoView({ block: 'nearest' })
    const r = input.getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, selector: 'X' }
  })()`)
  if (!point) throw new Error(`field not found: ${label} in ${rootSelector}`)
  await clickPoint(point.x, point.y)
  await sleep(180)
  await selectAll()
  for (const character of String(value)) {
    await client.send('Input.insertText', { text: character })
    await sleep(65)
  }
  await client.evaluate(`(() => { document.activeElement?.blur(); return true })()`)
  await sleep(320)
  void selector
}

const fillDialogAsync = (title, path) => new Promise((resolve) => {
  const proc = spawn('powershell', [
    '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(root, 'scripts', 'e2e', 'filedialog.ps1'),
    '-Title', title, '-Path', path,
  ], { windowsHide: true })
  let out = ''
  proc.stdout.on('data', (chunk) => { out += String(chunk) })
  proc.stderr.on('data', (chunk) => { out += String(chunk) })
  proc.on('exit', (status) => resolve({ status, out }))
})

const openTab = async (label) => clickAt('.workspace-tab', label)
const command = async (label) => clickAt('.su-commandbar-button', label)
const bodyRow = async () => {
  const point = await client.evaluate(`(() => {
    const rows = [...document.querySelectorAll('.tree-mesh-name')].filter((el) => !/skice/i.test((el.innerText || '').trim()))
    const hit = rows[rows.length - 1]
    if (!hit) return null
    const r = hit.getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  })()`)
  if (!point) throw new Error('body row not found')
  await clickPoint(point.x, point.y)
}

const overlayCard = (html) => client.evaluate(`(() => {
  document.getElementById('tut-card')?.remove()
  const card = document.createElement('div')
  card.id = 'tut-card'
  card.style.cssText = 'position:fixed;left:50%;bottom:64px;transform:translateX(-50%);z-index:2147483645;pointer-events:none;background:rgba(12,20,26,.92);border:1px solid #2b6f62;border-radius:16px;padding:16px 26px;color:#e8f6f2;font:600 22px/1.35 "Segoe UI",system-ui,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.55);text-align:center'
  card.innerHTML = ${JSON.stringify(html)}
  document.body.appendChild(card)
  return true
})()`)
const removeCard = () => client.evaluate(`(() => { document.getElementById('tut-card')?.remove(); return true })()`)

try {
  const one = await launch(PORT, 'tutorial-lv')
  client = one.client
  child = one.child

  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(1600)

  // A visible cursor and click rings make the actions easy to follow.
  await client.evaluate(`(() => {
    document.getElementById('tut-cursor')?.remove()
    const el = document.createElement('div')
    el.id = 'tut-cursor'
    el.style.cssText = 'position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;transition:transform .3s ease;will-change:transform;transform:translate(-200px,-200px);filter:drop-shadow(0 2px 3px rgba(0,0,0,.55))'
    el.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2 L4 19 L9 14.5 L12 21 L15 19.6 L12 13.3 L19 13 Z" fill="#ffffff" stroke="#132029" stroke-width="1.4" stroke-linejoin="round"/></svg>'
    document.body.appendChild(el)
    return true
  })()`)

  const language = await client.evaluate("(() => { const s=document.querySelector('.start-nav-language select'); return s ? s.value : null })()")
  if (language !== 'lv') {
    await client.evaluate(`(() => {
      const select = document.querySelector('.start-nav-language select')
      if (!select) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'lv')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(800)
  }

  // Start the screencast right before the first visible action.
  client.on('Page.screencastFrame', (params) => {
    const file = `f${String(++frameSeq).padStart(5, '0')}.jpg`
    try { writeFileSync(join(framesDir, file), Buffer.from(params.data, 'base64')) } catch { /* ignore */ }
    const t = now()
    if (!started) started = Date.now()
    frames.push({ file, t })
    client.send('Page.screencastFrameAck', { sessionId: params.sessionId }).catch(() => undefined)
  })
  started = Date.now()
  await client.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: 1480, maxHeight: 900, everyNthFrame: 1 })
  await sleep(800)

  await cue('Sveiki! Šajā video mēs izveidosim detaļu no rasējuma “Skice.png” programmā SymCad.', () => sleep(3600))
  await cue('Vispirms atveram jaunu detaļu.', async () => {
    await clickAt('.start-card.primary')
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')
    await sleep(1200)
  }, 600)

  await cue('Cilne “Ievietot” un komanda “Uzziņas rasējums”.', async () => {
    await openTab('Ievietot')
    await sleep(700)
    await command('Uzziņas rasējums')
    await sleep(1600)
  })

  await cue('Izvēlamies failu “Skice.png”.', async () => {
    await overlayCard('📄 &nbsp;Atveram failu &nbsp; <b>Skice.png</b>')
    const result = await fillDialogAsync('Reference drawing', SKETCH)
    notes.push({ dialog: result.status })
    await sleep(600)
    await removeCard()
    await waitFor(async () => await client.evaluate("(() => !!document.querySelector('.reference-image'))()"), 'reference image', 15000)
    await sleep(900)
  }, 900)
  await shot('50-reference')

  await cue('Rasējums ir 3D skatā. Tā izmēri: 110 × 80 × 60 mm, R20 un Ø8 caurumi.', async () => {
    await sleep(2600)
    await client.evaluate("document.querySelector('.reference-controls')?.scrollIntoView({ block: 'nearest' })").catch(() => undefined)
    await sleep(1200)
  })

  await cue('Cilne “Dizains” un rīks “Taisnstūris”. Zīmējam pamatnes kontūru.', async () => {
    await openTab('Dizains')
    await sleep(600)
    await command('Taisnstūris')
    await waitFor(async () => await client.evaluate("!!document.querySelector('.sketch-canvas')"), 'sketch pad', 20000)
    await sleep(1300)
    const canvas = await client.evaluate(`(() => { const el = document.querySelector('.sketch-canvas svg'); const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()`)
    await clickPoint(canvas.x + canvas.w * 0.31, canvas.y + canvas.h * 0.31)
    await clickPoint(canvas.x + canvas.w * 0.6, canvas.y + canvas.h * 0.62)
    await sleep(800)
  })
  await shot('51-sketch')

  await cue('Ierakstām izmērus: platums 110 mm, augstums 80 mm.', async () => {
    await typeRow('.sketch-element-props', 'Platums', 110)
    await sleep(400)
    await typeRow('.sketch-element-props', 'Augstums', 80)
    await sleep(400)
    await typeRow('.sketch-element-props', 'X', 0)
    await sleep(400)
    await typeRow('.sketch-element-props', 'Y', 0)
    await sleep(900)
  })
  await shot('52-dimensions')

  await cue('Izvēlamies “Izveidot cietvielu” un “Izspiest”.', async () => {
    await client.evaluate("(() => { const buttons=[...document.querySelectorAll('.sketch-head-actions .sketch-action')]; buttons[1]?.click(); return true })()")
    await waitFor(async () => await client.evaluate("!!document.querySelector('.sketch-solid-panel')"), 'solid panel')
    await sleep(900)
  }, 300)

  await cue('Biezums 20 mm — izspiežam pamatni.', async () => {
    await typeRow('.sketch-solid-panel', 'Dziļums', 20)
    await sleep(600)
    await clickAt('.sketch-solid-create')
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.sketch-canvas')")), 'solid created', 30000)
    await sleep(1400)
    const hide = await client.evaluate("(() => { const b=[...document.querySelectorAll('.reference-controls button')].find((el) => /paslēpt/i.test(el.innerText || '')); b?.click(); return !!b })()")
    notes.push({ hideReference: hide })
    await sleep(700)
    await openTab('Rīki')
    await sleep(400)
    await command('Ietilpināt')
    await sleep(1200)
  })
  await shot('53-plate')

  for (const [index, x] of [-40, 40].entries()) {
    await cue(index === 0 ? 'Pirmā spīle ar “Detalu veidotāju”: 30 × 40 × 80 mm.' : 'Otro spīli novietojam otrā galā.', async () => {
      await openTab('Cietvielas')
      await sleep(400)
      await command('^Kaste$')
      await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'box builder')
      await sleep(800)
      await typeRow('.part-builder-modal', 'Platums', 30)
      await typeRow('.part-builder-modal', 'Augstums', 40)
      await typeRow('.part-builder-modal', 'Dziļums', 80)
      await sleep(500)
      await clickAt('.part-builder-modal .su-accent')
      await waitFor(async () => !(await client.evaluate("!!document.querySelector('.part-builder-modal')")), 'box created')
      await sleep(1100)
      await typeField('[data-property="position-x"] input', x)
      await sleep(300)
      await typeField('[data-property="position-y"] input', 20)
      await sleep(300)
      await typeField('[data-property="position-z"] input', 0)
      await sleep(700)
    }, 500)
  }
  await shot('54-jaws')

  await cue('Apvienojam ķermeņus vienā detaļā.', async () => {
    await bodyRow()
    await sleep(400)
    await openTab('Cietvielas')
    await sleep(400)
    await command('^Apvienot$')
    await sleep(1600)
  })

  await cue('Pievienojam cilindru Ø40 × 80 — tas veidos R20 ligzdu.', async () => {
    await openTab('Cietvielas')
    await sleep(400)
    await command('^Cilindrs$')
    await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'cylinder builder')
    await sleep(700)
    await typeRow('.part-builder-modal', 'Diametrs', 40)
    await typeRow('.part-builder-modal', 'Augstums', 80)
    await sleep(500)
    await clickAt('.part-builder-modal .su-accent')
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.part-builder-modal')")), 'cylinder created')
    await sleep(1200)
  }, 400)

  await cue('Pagriežam cilindru par 90° un novietojam ligzdas centrā.', async () => {
    await typeField('[data-property="rotation-x"] input', 90)
    await sleep(300)
    await typeField('[data-property="position-x"] input', 0)
    await sleep(300)
    await typeField('[data-property="position-y"] input', 40)
    await sleep(300)
    await typeField('[data-property="position-z"] input', 0)
    await sleep(800)
  })
  await shot('56-cylinder')

  await cue('Ar “Nogriezt” noņemam cilindru — rodas U veida ligzda.', async () => {
    await openTab('Cietvielas')
    await sleep(400)
    await command('^Nogriezt$')
    await sleep(2000)
  })

  await cue('Caurumus pievieno ar komandu “Caurums”.', async () => {
    await bodyRow()
    await sleep(300)
    await openTab('Cietvielas')
    await sleep(400)
    await command('Caurums')
    await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'hole dialog', 15000)
    await sleep(1600)
  }, 400)

  await cue('Iestatām Ø8 un “cauri visam”, tad aizveram dialogu.', async () => {
    await client.evaluate("(() => { const tabs=[...document.querySelectorAll('.solid-tabs button')]; tabs[1]?.click(); return true })()")
    await sleep(700)
    await typeField('input[data-field="size"]', 8)
    await sleep(1500)
    const cancel = await client.evaluate("(() => { const b=[...document.querySelectorAll('.solid-feature-foot .sf-btn')].find((el) => /atcelt/i.test(el.innerText || '')); b?.click(); return !!b })()")
    notes.push({ holeDialogCancel: cancel })
    await sleep(900)
  })
  await shot('55-hole-dialog')

  await cue('Gatavs! Kokā redzama skice, cietviela un visas operācijas.', async () => {
    await openTab('Rīki')
    await sleep(400)
    await command('Ietilpināt')
    await sleep(1600)
    await client.evaluate("(() => { const el=document.querySelector('.tree-panel, .tree-list'); el?.scrollTo?.(0,0); return true })()").catch(() => undefined)
    await sleep(1200)
  })
  await shot('57-final')

  await cue('Paldies! Tagad tu vari izveidot detaļu “Skice.png” arī pats.', async () => {
    await sleep(2800)
  }, 1200)

  await shot('58-end')
  await client.send('Page.stopScreencast').catch(() => undefined)

  // Hold the last visible moment for two seconds.
  const last = frames[frames.length - 1]
  if (last) frames.push({ file: last.file, t: last.t + 2200 })

  writeFileSync(join(outDir, 'timeline.json'), JSON.stringify({ frames, cues, notes }, null, 2))
  log('frames', String(frames.length), 'cues', String(cues.length), 'duration', String(Math.round((frames[frames.length - 1]?.t ?? 0) / 100) / 10) + 's')

  await client.evaluate('window.close()').catch(() => undefined)
  await sleep(400)
  const code = await exitChild(child, 8000)
  if (code === 'timeout') killApp(PORT)
} catch (error) {
  log('FAIL', String(error))
  notes.push({ fail: String(error) })
  if (client) {
    try { await shot('99-fail') } catch { /* ignore */ }
    try { await client.send('Page.stopScreencast') } catch { /* ignore */ }
  }
  try { writeFileSync(join(outDir, 'timeline.json'), JSON.stringify({ frames, cues, notes }, null, 2)) } catch { /* ignore */ }
  if (child) await exitChild(child, 2500)
  killApp(PORT)
  process.exitCode = 1
}
