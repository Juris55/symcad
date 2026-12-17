import { writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

/**
 * Records the Latvian tutorial for the Detala.png part, following the
 * reference video (Video.mp4): base Kaste 110x10x40, block Kaste 80x20x40,
 * then one Caurums command on the block with four holes:
 *   - Taisnstūris 52x24, depth 15, from top, centred
 *   - Ø18, depth 20, from top, on the block's left edge (X -40)
 *   - Ø18, depth 20, from top, on the block's right edge (X +40)
 *   - Ø40, through all, from the front, axis at the block's top (R20 groove)
 * PROBE=1 skips the voice-over and the screencast and only captures stills.
 */
const PROBE = Boolean(process.env.PROBE)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const outDir = join(root, '.tmp', 'video-detala')
const framesDir = join(outDir, 'frames')
const audioDir = join(outDir, 'audio')
rmSync(framesDir, { recursive: true, force: true })
if (!PROBE) rmSync(audioDir, { recursive: true, force: true })
mkdirSync(framesDir, { recursive: true })
mkdirSync(audioDir, { recursive: true })

const PORT = 9382
const DRAWING = join(root, '.tmp', 'detala', 'Detala.png')
const VOICE = 'lv-LV-NilsNeural'

/**
 * Latvian narration. "text" is the subtitle, "say" is what the voice reads.
 * The voice reads "Simkad" for the program name so it is pronounced correctly.
 */
const NARRATION = [
  {
    text: 'Sveiki! Šajā video mēs izveidosim detaļu pēc rasējuma “Detaļa.png” programmā SymCad 0.13.75.',
    say: 'Sveiki! Šajā video mēs izveidosim detaļu pēc rasējuma Detaļa programmā Simkad nulle trīspadsmit septiņdesmit pieci.',
  },
  { text: 'Vispirms atveram jaunu detaļu.', say: 'Vispirms atveram jaunu detaļu.' },
  { text: 'Cilnē “Ievietot” atrodam komandu “Uzziņas rasējums”.', say: 'Cilnē Ievietot atrodam komandu Uzziņas rasējums.' },
  { text: 'Izvēlamies rasējuma failu “Detaļa.png”.', say: 'Izvēlamies rasējuma failu Detaļa.' },
  {
    text: 'Rasējuma izmēri: kopā 110 × 40 × 30 mm, apakšējā daļa 110 × 40 × 10 mm, augšējā daļa 80 × 40 × 20 mm. Caurumi: viens Ø40 caurejošs un divi Ø18, 20 mm dziļi. Iekšējais taisnstūra izgriezums: 52 × 24 × 15 mm.',
    say: 'Rasējuma izmēri: kopā simts desmit reiz četrdesmit reiz trīsdesmit milimetri, apakšējā daļa simts desmit reiz četrdesmit reiz desmit milimetri, augšējā daļa astoņdesmit reiz četrdesmit reiz divdesmit milimetri. Caurumi: viens ar diametru četrdesmit, caurejošs, un divi ar diametru astoņpadsmit, divdesmit milimetrus dziļi. Iekšējais taisnstūra izgriezums: piecdesmit divi reiz divdesmit četri reiz piecpadsmit milimetri.',
  },
  {
    text: 'Sākam ar apakšējo daļu. Sadaļā “Cietvielas” izvēlamies “Kasti” un ierakstām izmērus: 110 × 10 × 40.',
    say: 'Sākam ar apakšējo daļu. Sadaļā Cietvielas izvēlamies Kasti un ierakstām izmērus: simts desmit reiz desmit reiz četrdesmit.',
  },
  {
    text: 'Uz pamatnes novietojam augšējo daļu: “Kaste” 80 × 20 × 40 — programma to uzreiz paceļ uz pamatnes.',
    say: 'Uz pamatnes novietojam augšējo daļu: Kaste astoņdesmit reiz divdesmit reiz četrdesmit. Programma to uzreiz paceļ uz pamatnes.',
  },
  {
    text: 'Tagad izmantojam komandu “Caurums”: noklikšķinām uz bloka augšpuses, lai novietotu caurumu.',
    say: 'Tagad izmantojam komandu Caurums: noklikšķinām uz bloka augšpuses, lai novietotu caurumu.',
  },
  {
    text: 'Cilnē “Caurums” izvēlamies formu “Taisnstūris”, noņemam atzīmi “Cauri visam” un iestatām: kontūras platums 52, kontūras augstums 24, dziļums 15.',
    say: 'Cilnē Caurums izvēlamies formu Taisnstūris, noņemam atzīmi Cauri visam un iestatām: kontūras platums piecdesmit divi, kontūras augstums divdesmit četri, dziļums piecpadsmit.',
  },
  {
    text: 'Cilnē “Novietojums” centrējam izgriezumu: 40 mm no kreisās un 40 mm no labās malas, 20 mm no priekšējās un 20 mm no aizmugurējās malas.',
    say: 'Cilnē Novietojums centrējam izgriezumu: četrdesmit milimetri no kreisās un četrdesmit no labās malas, divdesmit no priekšējās un divdesmit no aizmugurējās malas.',
  },
  {
    text: 'Ar pogu “+ Jauns caurums” pievienojam nākamo: apaļš Ø18, dziļums 20, no augšas. Novietojam to uz bloka kreisās malas: 0 mm no kreisās malas, 20 mm no priekšējās.',
    say: 'Ar pogu Jauns caurums pievienojam nākamo: apaļš, ar diametru astoņpadsmit, dziļums divdesmit, no augšas. Novietojam to uz bloka kreisās malas: nulle milimetri no kreisās malas, divdesmit no priekšējās.',
  },
  {
    text: 'Pievienojam vēl vienu tādu pašu Ø18 caurumu un novietojam to uz bloka labās malas: 80 mm no kreisās malas jeb 0 mm no labās malas.',
    say: 'Pievienojam vēl vienu tādu pašu caurumu ar diametru astoņpadsmit un novietojam to uz bloka labās malas: astoņdesmit milimetri no kreisās malas jeb nulle no labās malas.',
  },
  {
    text: 'Pēdējais ir Ø40 caurejošais caurums: iestatām diametru 40, atzīmējam “Cauri visam” un izvēlamies urbt no Priekšas. Novietojam to centrā un 0 mm no augšas malas.',
    say: 'Pēdējais ir caurejošais caurums ar diametru četrdesmit: iestatām diametru četrdesmit, atzīmējam Cauri visam un izvēlamies urbt no Priekšas. Novietojam to centrā un nulle milimetri no augšas malas.',
  },
  {
    text: 'Nospiežam “Piemērot” — un detaļa ir gatava: Ø40 rieva, divi Ø18 caurumi un 52 × 24 × 15 mm izgriezums.',
    say: 'Nospiežam Piemērot. Un detaļa ir gatava: rieva ar diametru četrdesmit, divi caurumi ar diametru astoņpadsmit un izgriezums piecdesmit divi reiz divdesmit četri reiz piecpadsmit milimetri.',
  },
  {
    text: 'Salīdzinām gatavo detaļu ar rasējumu un apskatām to no citas puses.',
    say: 'Salīdzinām gatavo detaļu ar rasējumu un apskatām to no citas puses.',
  },
  {
    text: 'Paldies, ka skatījies! Izmēģini arī tu — SymCad strādā tavā datorā.',
    say: 'Paldies, ka skatījies! Izmēģini arī tu. Simkad strādā tavā datorā.',
  },
]

/** Generate the voice-over for every cue and measure its length. */
const audioDurations = NARRATION.map((entry, index) => {
  const name = `c${String(index + 1).padStart(2, '0')}.mp3`
  const file = join(audioDir, name)
  if (PROBE) return { file: name, duration: 500 }
  const result = existsSync(file)
    ? { status: 0, stderr: '' }
    : spawnSync('python', [
      '-m', 'edge_tts', '--voice', VOICE, '--rate=+6%', '--text', entry.say, '--write-media', file,
    ], { encoding: 'utf8', windowsHide: true })
  if (result.status !== 0 || !existsSync(file)) {
    throw new Error(`TTS failed for cue ${index + 1}: ${String(result.stderr ?? '').slice(-400)}`)
  }
  const probe = spawnSync('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file,
  ], { encoding: 'utf8', windowsHide: true })
  const seconds = Number(String(probe.stdout ?? '').trim())
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error(`no duration for ${file}`)
  log('voice', name, seconds.toFixed(2) + 's')
  return { file: name, duration: Math.round(seconds * 1000) }
})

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

/** Record one subtitle block around its actions and hold it for the voice. */
const cue = async (index, actions, tail = 450) => {
  const entry = NARRATION[index]
  const voice = audioDurations[index]
  const start = now()
  if (actions) await actions()
  const minEnd = start + voice.duration + (PROBE ? 100 : 900)
  while (now() < minEnd) await sleep(100)
  await sleep(tail)
  cues.push({ index, start, end: now(), text: entry.text, audio: voice.file, audioDuration: voice.duration })
  log('cue', String(index + 1), `${((now() - start) / 1000).toFixed(1)}s`, entry.text.slice(0, 48))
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

const selectAll = async () => {
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', modifiers: 2 })
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', modifiers: 2 })
  await sleep(120)
  // The shortcut can be swallowed by the app's global handler; selecting the
  // field directly guarantees that typing replaces the old value.
  await client.evaluate("(() => { const el=document.activeElement; if (el && el.select) { el.select(); return true } return false })()")
  await sleep(80)
}

/** Click a field and type the value like a user, then leave the field. */
const typeField = async (selector, value, text) => {
  await clickAt(selector, text)
  await sleep(180)
  await selectAll()
  for (const character of String(value)) {
    await client.send('Input.insertText', { text: character })
    await sleep(65)
  }
  await client.evaluate(`(() => { document.activeElement?.blur(); return true })()`)
  await sleep(300)
}

const typeRow = async (rootSelector, label, value) => {
  const point = await client.evaluate(`(() => {
    const re = new RegExp('^' + ${JSON.stringify(label)})
    const rows = [...document.querySelectorAll(${JSON.stringify(rootSelector)} + ' .property-row, ' + ${JSON.stringify(rootSelector)} + ' .pb-field, ' + ${JSON.stringify(rootSelector)} + ' .sketch-solid-field')]
    const row = rows.find((el) => re.test((el.innerText || '').trim()))
    if (!row) return null
    const input = row.querySelector('input')
    if (!input) return null
    input.scrollIntoView({ block: 'nearest' })
    const r = input.getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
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

/** Open the Part builder dialog from the Solid ribbon, fill the rows, create. */
const createPrimitive = async (label, values) => {
  await openTab('Cietvielas')
  await sleep(350)
  await command(label)
  await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), `${label} builder`)
  await sleep(700)
  for (const [name, value] of values) await typeRow('.part-builder-modal', name, value)
  await sleep(400)
  await clickAt('.part-builder-modal .su-accent')
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.part-builder-modal')")), `${label} created`, 30000)
  await sleep(900)
}

const fitView = async () => {
  await clickAt('.su-commandbar-button', 'Ietilpināt')
  await sleep(1200)
}

const holeEdge = async (index, value) => {
  await typeField(`.solid-hole-edges .solid-feature-edge-size:nth-child(${index}) input`, value)
  await sleep(300)
}

const holeTab = async (label) => clickAt('.solid-tabs button', label)
const holeShape = async (label) => clickAt('.solid-shape-segment button', label)
const holeSide = async (label) => clickAt('.solid-face-segment button', label)
const holeSize = async (value) => typeField('.solid-feature-field input[data-field="size"]', value)
const holeDepth = async (value) => typeField('.solid-feature-field input[data-field="depth"]', value)
const holeThrough = async () => clickAt('.solid-feature-check input')
const newHole = async () => clickAt('button[data-action="new-hole"]')

const holeState = () => client.evaluate(`(() => {
  const rows = [...document.querySelectorAll('.solid-hole-row')].map((el) => (el.innerText || '').replace(/\\s+/g, ' ').trim())
  const edges = [...document.querySelectorAll('.solid-hole-edges .solid-feature-edge-size')].map((el) => (el.innerText || '').replace(/\\s+/g, ' ').trim() + ' = ' + (el.querySelector('input')?.value ?? ''))
  const tabs = [...document.querySelectorAll('.solid-tabs button')].map((el) => (el.innerText || '').trim() + (el.className.includes('on') ? '*' : ''))
  const shapes = [...document.querySelectorAll('.solid-shape-segment button')].map((el) => (el.innerText || '').trim() + (el.className.includes('on') ? '*' : ''))
  const sides = [...document.querySelectorAll('.solid-face-segment button')].map((el) => (el.innerText || '').trim() + (el.className.includes('on') ? '*' : ''))
  const through = document.querySelector('.solid-feature-check input')?.checked
  const size = document.querySelector('.solid-feature-field input[data-field="size"]')?.value
  const depth = document.querySelector('.solid-feature-field input[data-field="depth"]')?.value
  const width = document.querySelector('label[data-field="holeWidth"] input')?.value
  const height = document.querySelector('label[data-field="holeHeight"] input')?.value
  return { rows, edges, tabs, shapes, sides, through, size, depth, width, height }
})()`)

try {
  const one = await launch(PORT, 'detala-lv')
  client = one.client
  child = one.child

  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(1600)

  // A visible cursor and click rings make the actions easy to follow.
  await client.evaluate(`(() => {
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

  if (!PROBE) {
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
  }

  started = Date.now()
  await cue(0, () => sleep(PROBE ? 100 : 2400), 100)

  await cue(1, async () => {
    await clickAt('.start-card.primary')
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')
    await sleep(1200)
  }, 100)

  await cue(2, async () => {
    await openTab('Ievietot')
    await sleep(700)
    await command('Uzziņas rasējums')
    await sleep(1500)
  }, 100)

  await cue(3, async () => {
    if (!PROBE) await overlayCard('📄 &nbsp;Atveram failu &nbsp; <b>Detaļa.png</b>')
    const result = await fillDialogAsync('Reference drawing', DRAWING)
    notes.push({ dialog: result.status })
    await sleep(600)
    await removeCard()
    await waitFor(async () => await client.evaluate("(() => !!document.querySelector('.reference-image'))()"), 'reference image', 15000)
    await sleep(900)
  }, 100)

  await cue(4, async () => {
    await sleep(PROBE ? 200 : 1200)
    await client.evaluate("document.querySelector('.reference-controls')?.scrollIntoView({ block: 'nearest' })").catch(() => undefined)
    await sleep(PROBE ? 200 : 1500)
  }, 100)
  await shot('51-drawing')

  await cue(5, async () => {
    // Base plate: Kaste 110 x 10 x 40 on the bed.
    await createPrimitive('^Kaste$', [['Platums', 110], ['Augstums', 10], ['Dziļums', 40]])
    await openTab('Rīki')
    await sleep(350)
    await fitView()
  }, 100)
  await shot('52-base')

  await cue(6, async () => {
    // Upper block: Kaste 80 x 20 x 40; the builder lifts it onto the base top.
    await createPrimitive('^Kaste$', [['Platums', 80], ['Augstums', 20], ['Dziļums', 40]])
    await openTab('Rīki')
    await sleep(350)
    await fitView()
  }, 100)
  await shot('53-block')

  // Caurums on the block: click its top face, then build the four holes.
  await cue(7, async () => {
    await openTab('Cietvielas')
    await sleep(400)
    await command('^Caurums$')
    await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'hole dialog')
    await sleep(900)
    const rect = await client.evaluate("(() => { const r = document.querySelector('.viewport').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()")
    await clickPoint(rect.x + rect.w * 0.5, rect.y + rect.h * 0.47)
    await sleep(900)
    notes.push({ afterClick: await holeState() })
  }, 100)
  await shot('54-hole-open')

  await cue(8, async () => {
    // Hole 1: rectangle 52 x 24, depth 15 from the top.
    await holeTab('Caurums')
    await sleep(600)
    await holeShape('^Taisnstūris$')
    await sleep(500)
    notes.push({ afterShape: await holeState() })
    await holeThrough()
    await sleep(500)
    await typeField('label[data-field="holeWidth"] input', 52)
    await sleep(400)
    await typeField('label[data-field="holeHeight"] input', 24)
    await sleep(400)
    await holeDepth(15)
    await sleep(600)
    notes.push({ afterRect: await holeState() })
  }, 100)
  await shot('55-hole-rect')

  await cue(9, async () => {
    await holeTab('Novietojums')
    await sleep(600)
    await holeEdge(1, 40) // from left  -> centre X
    await holeEdge(3, 20) // from front -> centre Z
    await sleep(600)
    notes.push({ rectCentred: await holeState() })
  }, 100)
  await shot('56-hole-rect-centred')

  await cue(10, async () => {
    // Hole 2: round Ø18, depth 20 from the top, on the block's left edge.
    await newHole()
    await sleep(700)
    await holeTab('Caurums')
    await sleep(600)
    await holeShape('^Apaļš$')
    await sleep(500)
    await holeSize(18)
    await sleep(400)
    await holeDepth(20)
    await sleep(500)
    await holeTab('Novietojums')
    await sleep(600)
    await holeEdge(1, 0) // from left -> X = -40
    await sleep(500)
    notes.push({ hole2: await holeState() })
  }, 100)
  await shot('57-hole18-left')

  await cue(11, async () => {
    // Hole 3: round Ø18, depth 20 from the top, on the block's right edge.
    await newHole()
    await sleep(700)
    await holeEdge(1, 80) // from left -> X = +40
    await sleep(600)
    notes.push({ hole3: await holeState() })
  }, 100)
  await shot('58-hole18-right')

  await cue(12, async () => {
    // Hole 4: Ø40 through all, drilled from the front, axis at the block top.
    await newHole()
    await sleep(700)
    await holeTab('Caurums')
    await sleep(600)
    await holeSize(40)
    await sleep(400)
    await holeThrough()
    await sleep(500)
    await holeSide('^Priekša$')
    await sleep(800)
    await holeTab('Novietojums')
    await sleep(700)
    notes.push({ hole4fields: await holeState() })
    await holeEdge(3, 0) // "No augšas malas" -> axis at Y = 30
    await sleep(600)
    notes.push({ hole4: await holeState() })
  }, 100)
  await shot('59-hole40-front')

  await cue(13, async () => {
    await clickAt('.solid-feature-foot .sf-btn.accent')
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'holes applied', 60000)
    await sleep(2000)
    await openTab('Rīki')
    await sleep(350)
    await fitView()
    await sleep(600)
    notes.push({ tree: await client.evaluate("[...document.querySelectorAll('.tree-mesh-name')].map((el) => (el.innerText || '').trim())") })
  }, 100)
  await shot('60-holes-applied')

  await cue(14, async () => {
    // Show the finished part without the reference overlay, then orbit it.
    const hidden = await client.evaluate("(() => { const b=[...document.querySelectorAll('.reference-controls button')].find((el) => /paslēpt/i.test(el.innerText || '')); b?.click(); return !!b })()")
    notes.push({ hideReference: hidden })
    await sleep(600)
    await fitView()
    const rect = await client.evaluate("(() => { const r = document.querySelector('.viewport').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()")
    await clickPoint(rect.x + rect.w * 0.06, rect.y + rect.h * 0.92)
    await sleep(800)
    // Orbit the camera slowly so the hole side of the finished part is seen.
    const x0 = rect.x + rect.w * 0.5
    const y0 = rect.y + rect.h * 0.14
    const dx = 300
    await moveCursor(x0, y0)
    await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0, button: 'none', buttons: 0 })
    await sleep(150)
    await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', buttons: 1, clickCount: 1 })
    const steps = 30
    for (let i = 1; i <= steps; i += 1) {
      const x = x0 + (dx * i) / steps
      await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: y0, button: 'left', buttons: 1 })
      await moveCursor(x, y0)
      await sleep(90)
    }
    await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x0 + dx, y: y0, button: 'left', buttons: 0, clickCount: 1 })
    await sleep(800)
  }, 100)
  await shot('61-orbit')

  await cue(15, async () => {
    await sleep(PROBE ? 100 : 2600)
  }, PROBE ? 100 : 1000)
  await shot('62-end')

  if (!PROBE) {
    await client.send('Page.stopScreencast').catch(() => undefined)

    // Hold the last visible moment for two seconds.
    const last = frames[frames.length - 1]
    if (last) frames.push({ file: last.file, t: last.t + 2200 })

    writeFileSync(join(outDir, 'timeline.json'), JSON.stringify({ frames, cues, notes }, null, 2))
    log('frames', String(frames.length), 'cues', String(cues.length), 'duration', String(Math.round((frames[frames.length - 1]?.t ?? 0) / 100) / 10) + 's')
  } else {
    writeFileSync(join(outDir, 'probe-notes.json'), JSON.stringify({ notes, cues }, null, 2))
    log('probe notes', JSON.stringify(notes))
  }

  await client.evaluate('window.close()').catch(() => undefined)
  await sleep(400)
  const code = await exitChild(child, 8000)
  if (code === 'timeout') killApp(PORT)
} catch (error) {
  log('FAIL', String(error))
  notes.push({ fail: String(error) })
  if (client) {
    try { await client.send('Page.captureScreenshot', { format: 'png' }).then((r) => writeFileSync(join(outDir, '99-fail.png'), Buffer.from(r.data, 'base64'))) } catch { /* ignore */ }
    try { await client.send('Page.stopScreencast') } catch { /* ignore */ }
  }
  try { writeFileSync(join(outDir, 'timeline.json'), JSON.stringify({ frames, cues, notes }, null, 2)) } catch { /* ignore */ }
  if (child) await exitChild(child, 2500)
  killApp(PORT)
  process.exitCode = 1
}
