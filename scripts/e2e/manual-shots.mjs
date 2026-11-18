/**
 * Captures the second revision of the illustrated manual. Every chapter gets
 * its own scene instead of reusing the sketch/workspace screenshot, and each
 * scene is captured in all eight interface languages.
 *
 *   node scripts/e2e/manual-shots.mjs [lv ru en de uk lt et kk]
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

const dir = join(root, 'assets', 'tutorial')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const ALL = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']
const requested = process.argv.slice(2).filter((value) => ALL.includes(value))
const languages = requested.length ? requested : ALL
const port = Number(process.env.SYMCAD_SHOT_PORT ?? 9610)

let client
let child

const evaluate = (expression) => client.evaluate(expression)
const exists = (selector) => evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (selector) => evaluate(`(() => { const hit=document.querySelector(${JSON.stringify(selector)}); hit?.click(); return Boolean(hit) })()`)
const clickText = (selector, text) => evaluate(`(() => {
  const hit=[...document.querySelectorAll(${JSON.stringify(selector)})].find((el)=>(el.innerText||'').toLowerCase().includes(${JSON.stringify(text)}.toLowerCase()))
  hit?.click(); return Boolean(hit)
})()`)
const clickTab = (tab) => click(`[data-tab="${tab}"]`)
const clickCommand = (key) => click(`[data-command="${key}"]`)
const toastText = () => evaluate("(() => [...document.querySelectorAll('.toast-message')].map((el) => el.innerText.trim()).slice(-1)[0] ?? '')()")

const shot = async (language, key) => {
  await evaluate("(() => { window.dispatchEvent(new Event('resize')); return true })()")
  await sleep(450)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, `loc-${language}-${key}.png`), Buffer.from(result.data, 'base64'))
}

const waitStart = () => waitFor(async () => await exists('.start-screen'), 'start screen', 20000)
const waitWorkspace = () => waitFor(async () => !(await exists('.start-screen')), 'workspace', 12000)
const waitModalGone = (selector) => waitFor(async () => !(await exists(selector)), `${selector} closed`, 15000)

const newPart = async () => {
  await waitStart()
  await sleep(350)
  await click('.start-card.primary')
  await waitWorkspace()
  await sleep(650)
}

const reset = async () => {
  await client.send('Page.reload', { ignoreCache: false })
  await waitStart()
  await sleep(450)
  await newPart()
}

const openStart = async () => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (await exists('.start-screen')) return true
    await evaluate("(() => { const end=document.querySelector('.su-commandbar-end'); const buttons=[...end.querySelectorAll('button')]; buttons[buttons.length-1]?.click(); return true })()")
    await sleep(250)
    if (await click('[data-action="open-start"]')) {
      await waitStart()
      return true
    }
    await sleep(300)
  }
  return false
}

const switchLanguage = async (language) => {
  const opened = await openStart()
  if (!opened) throw new Error('start screen did not open')
  await sleep(250)
  const localizedName = await evaluate("document.querySelector('.start-card.primary strong')?.innerText ?? ''")
  await evaluate(`(() => {
    const select=document.querySelector('.start-nav-language select')
    if (!select) return false
    const setter=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set
    setter.call(select, ${JSON.stringify(language)})
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(450)
  await click('[data-action="back"]')
  await waitWorkspace()
  if (localizedName) {
    await evaluate(`(() => {
      const input=document.querySelector('.document-title-input')
      if(!input) return false
      const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
      setter.call(input, ${JSON.stringify(localizedName)})
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
      input.blur()
      return true
    })()`)
  }
  await sleep(500)
}

const capture = async (key) => {
  for (const language of languages) {
    await switchLanguage(language)
    await shot(language, key)
    log('shot', `loc-${language}-${key}.png`)
  }
}

const canvasClick = async (fx, fy) => {
  const rect = await evaluate("(() => { const el=document.querySelector('.sketch-canvas svg'); if(!el) return null; const r=el.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height} })()")
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(220)
  return true
}

const viewClick = async (fx, fy) => {
  const rect = await evaluate("(() => { const el=document.querySelector('.viewport canvas'); if(!el) return null; const r=el.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height} })()")
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(320)
  return true
}

const createPart = async (command) => {
  await clickTab('solid')
  await sleep(260)
  await clickCommand(command)
  await waitFor(async () => await exists('.part-builder-modal'), `${command} builder`, 12000)
  await sleep(320)
  await click('.part-builder-modal .su-accent')
  await waitModalGone('.part-builder-modal')
  await sleep(900)
  // The new mesh is already selected, but clicking its row makes sure the
  // Properties panel belongs to it before the next step writes a number.
  await evaluate("(() => { const rows=[...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length-1]?.click(); return rows.length })()")
  await sleep(450)
}

const createSketch = async (command) => {
  await clickTab('design')
  await sleep(260)
  await clickCommand(command)
  await waitFor(async () => await exists('.sketch-canvas'), `${command} sketch`, 12000)
  await sleep(500)
}

const finishSketch = async () => {
  await evaluate("(() => { const buttons=[...document.querySelectorAll('button')]; const hit=buttons.find((b)=>/aizvērt skici|finish sketch|закрыть эскиз|skizze schließen|закрити ескіз|uždaryti eskizą|sulge visand|эскизді жабу/i.test((b.title||'')+' '+(b.getAttribute('aria-label')||''))); hit?.click(); return !!hit })()")
  await sleep(700)
}

const fit = async () => {
  await clickTab('tools')
  await sleep(220)
  await clickCommand('fitView')
  await sleep(1200)
}

const setNumber = async (property, value) => {
  // A freshly generated part is selected a moment after its builder closes, so
  // wait for its row instead of writing into the previous part's field.
  await waitFor(async () => await exists(`[data-property="${property}"] input`), `${property} field`, 8000).catch(() => null)
  return evaluate(`(() => {
    const input=document.querySelector('[data-property="${property}"] input')
    if(!input) return false
    // NumberRow commits on blur, and blur only fires when the field is focused.
    input.focus()
    const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
    setter.call(input, ${JSON.stringify(String(value))})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    input.blur()
    return true
  })()`)
}

const scenes = [
  {
    key: 'sketch-dimension',
    run: async () => {
      await createSketch('rect')
      await canvasClick(0.35, 0.35)
      await canvasClick(0.65, 0.65)
      await clickCommand('dimLinear')
      await sleep(300)
      await canvasClick(0.35, 0.65)
      await canvasClick(0.65, 0.65)
      await sleep(400)
      await evaluate(`(() => {
        const hit=document.querySelector('.sketch-dimension-hit')
        if(!hit) return false
        const r=hit.getBoundingClientRect()
        return { x:r.x + r.width/2, y:r.y + r.height/2 }
      })()`).then(async (point) => {
        if (!point) return
        await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y })
        await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', buttons: 1, clickCount: 1 })
        await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', buttons: 0, clickCount: 1 })
      })
      await sleep(500)
    },
  },
  {
    key: 'sketch-constraints',
    run: async () => {
      // Two separate lines: a rectangle is one polyline, so equal/parallel
      // cannot bind two of its edges to each other.
      await createSketch('line')
      await canvasClick(0.3, 0.42)
      await canvasClick(0.62, 0.44)
      await clickCommand('line')
      await sleep(250)
      await canvasClick(0.32, 0.62)
      await canvasClick(0.58, 0.66)
      await clickCommand('constrainHorizontal')
      await sleep(250)
      await canvasClick(0.46, 0.43)
      await clickCommand('constrainParallel')
      await sleep(250)
      await canvasClick(0.46, 0.43)
      await canvasClick(0.45, 0.64)
      await clickCommand('constrainEqual')
      await sleep(250)
      await canvasClick(0.46, 0.43)
      await canvasClick(0.45, 0.64)
      await sleep(500)
      log('constraints toast:', await toastText())
    },
  },
  {
    key: 'sketch-trim',
    run: async () => {
      await createSketch('rect')
      await canvasClick(0.3, 0.3)
      await canvasClick(0.7, 0.7)
      await clickCommand('circle')
      await sleep(250)
      await canvasClick(0.5, 0.5)
      await canvasClick(0.66, 0.5)
      await clickCommand('trim')
      await sleep(250)
      // The rectangle is one polyline; cutting its top edge is the clearest
      // demonstration, and the second click retries if the first missed.
      await canvasClick(0.5, 0.3)
      await sleep(300)
      log('trim toast:', await toastText())
      await canvasClick(0.5, 0.7)
      await sleep(400)
    },
  },
  {
    key: 'sketch-text',
    run: async () => {
      await createSketch('text')
      await evaluate(`(() => {
        const input=document.querySelector('.sketch-text-panel input')
        if(!input) return false
        const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
        setter.call(input, 'SymCad')
        input.dispatchEvent(new Event('input', { bubbles: true }))
        return true
      })()`)
      await sleep(300)
      await canvasClick(0.5, 0.5)
      await sleep(300)
      await clickCommand('selectSketch')
      await sleep(250)
      await canvasClick(0.53, 0.49)
      await sleep(500)
    },
  },
  {
    key: 'sweep-loft',
    run: async () => {
      await createSketch('rect')
      await canvasClick(0.32, 0.32)
      await canvasClick(0.68, 0.6)
      await clickTab('solid')
      await sleep(250)
      await clickCommand('sweep')
      await sleep(800)
    },
  },
  {
    key: 'primitive-family',
    run: async () => {
      const items = [['cylinder', -90], ['sphere', 0], ['torus', 90]]
      for (const [command] of items) await createPart(command)
      // Position in a second pass: every row is clicked explicitly so the
      // number cannot land on the part created before it.
      for (let index = 0; index < items.length; index += 1) {
        await evaluate(`(() => { const rows=[...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[${index}]?.click(); return rows.length })()`)
        await sleep(400)
        await setNumber('position-x', items[index][1])
        await sleep(500)
      }
      await fit()
    },
  },
  {
    key: 'array-linear',
    run: async () => {
      await createPart('primitiveBox')
      await clickTab('solid')
      await sleep(220)
      await clickCommand('arrayLinear')
      await sleep(1100)
      await fit()
    },
  },
  {
    key: 'array-circular',
    run: async () => {
      await createPart('cylinder')
      await clickTab('solid')
      await sleep(220)
      await clickCommand('arrayCircular')
      await sleep(1200)
      await fit()
    },
  },
  {
    key: 'boolean',
    run: async () => {
      await createPart('primitiveBox')
      await setNumber('position-x', -12)
      await createPart('primitiveBox')
      await setNumber('position-x', 12)
      await clickTab('solid')
      await sleep(220)
      await clickCommand('booleanUnion')
      await sleep(1500)
      await fit()
    },
  },
  {
    key: 'sheet-bracket',
    run: async () => {
      await clickTab('sheet')
      await sleep(260)
      await clickCommand('templateLabel')
      await waitFor(async () => await exists('.part-builder-modal'), 'bracket builder', 12000)
      await sleep(400)
      await click('.part-builder-modal .su-accent')
      await waitModalGone('.part-builder-modal')
      await sleep(1500)
      await fit()
    },
  },
  {
    key: 'add-to-library',
    run: async () => {
      await createPart('primitiveBox')
      await clickTab('insert')
      await sleep(260)
      await clickCommand('addToLibrary')
      await sleep(450)
    },
  },
  {
    key: 'measure',
    run: async () => {
      await createPart('primitiveBox')
      await fit()
      await clickTab('tools')
      await sleep(250)
      await clickCommand('measure')
      await sleep(300)
      await viewClick(0.46, 0.5)
      await sleep(300)
      await viewClick(0.56, 0.5)
      await sleep(600)
    },
  },
  {
    key: 'section',
    run: async () => {
      await createPart('cylinder')
      await fit()
      // The default 20 mm plane only grazes a 40 mm part. Set the section height
      // through the real Settings slider so the clip is unambiguous.
      await click('.avatar-button')
      await waitFor(async () => await exists('.settings-modal'), 'settings', 8000)
      await sleep(400)
      await click('[data-section="view"]')
      await sleep(450)
      await evaluate(`(() => {
        const input=[...document.querySelectorAll('.settings-modal input[type=range]')].find((el)=>el.max==='300')
        if(!input) return false
        const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
        setter.call(input, '32')
        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      })()`)
      await sleep(400)
      await click('.settings-modal > header button')
      await waitModalGone('.settings-modal')
      await sleep(500)
      await clickTab('inspect')
      await sleep(250)
      await clickCommand('sectionInspect')
      await sleep(1200)
    },
  },
  {
    key: 'interference',
    run: async () => {
      await createPart('primitiveBox')
      await setNumber('position-x', -10)
      await createPart('primitiveBox')
      await setNumber('position-x', 10)
      await fit()
      await clickTab('inspect')
      await sleep(250)
      await clickCommand('interference')
      await sleep(700)
      log('interference toast:', await toastText())
    },
  },
  {
    key: 'search',
    run: async () => {
      await evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true, cancelable: true })); return true })()")
      await waitFor(async () => await exists('.command-palette'), 'palette', 8000)
      await sleep(350)
      await evaluate(`(() => {
        const input=document.querySelector('.command-palette header input')
        if(!input) return false
        const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
        setter.call(input, 'R')
        input.dispatchEvent(new Event('input', { bubbles: true }))
        return true
      })()`)
      await sleep(500)
    },
  },
]

const closeOverlays = async () => {
  for (const selector of ['.command-palette', '.tutorial-center', '.part-builder-modal', '.solid-feature-layer', '.library-modal']) {
    if (await exists(selector)) await evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); return true })()")
    await sleep(150)
  }
}

try {
  const one = await launch(port, 'manual-shots')
  client = one.client
  child = one.child
  await waitFor(async () => (await evaluate('document.body.innerText.length')) > 200, 'app ready', 30000)
  await sleep(700)

  // Start from Latvian so the first setup needs no language switch.
  if (await exists('.start-screen')) {
    await evaluate(`(() => {
      const select=document.querySelector('.start-nav-language select')
      if(!select) return false
      const setter=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set
      setter.call(select, 'lv')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(400)
  }

  const only = (process.env.SYMCAD_SHOT_SCENES ?? '').split(',').map((value) => value.trim()).filter(Boolean)
  const selected = only.length ? scenes.filter((scene) => only.includes(scene.key)) : scenes

  for (const scene of selected) {
    log('scene', scene.key)
    try {
      await reset()
      await scene.run()
      await capture(scene.key)
    } catch (error) {
      log('FAIL', scene.key, String(error).slice(0, 300))
      try { await closeOverlays() } catch { /* ignore */ }
    }
  }

  await evaluate('window.close()').catch(() => undefined)
  await sleep(400)
  const exitCode = await exitChild(child, 8000)
  if (exitCode === 'timeout') killApp(port)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error))
  if (client) { try { await closeOverlays() } catch { /* ignore */ } }
  if (child) await exitChild(child, 2500)
  killApp(port)
  process.exit(1)
}
