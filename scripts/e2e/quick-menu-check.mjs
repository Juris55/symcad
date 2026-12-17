// Browser regression check for the left quick menu with four recent designs.
// Previously the fixed menu grew past the window bottom, hiding Settings and
// Exit with no way to scroll. It must stay inside the viewport at desktop and
// smaller heights and its own list must reach the last action.
//
//   npm run test:quick-menu
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { startHarness } from './harness.mjs'
import { root } from './lib.mjs'

const failures = []
const check = (ok, label, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${detail === undefined ? '' : ` ${JSON.stringify(detail).slice(0, 700)}`}`)
  if (!ok) failures.push(label)
}
const waitFor = async (test, label, timeoutMs = 30000) => {
  const end = Date.now() + timeoutMs
  let last
  while (Date.now() < end) {
    try { last = await test(); if (last) return last } catch (error) { last = String(error?.message ?? error) }
    await sleep(150)
  }
  throw new Error(`timeout ${label}: ${JSON.stringify(last)}`)
}
let harness
try {
  harness = await startHarness({ prefix: 'symcad-quick-menu', windowSize: '1600,1000' })
  const ev = harness.client.evaluate
  await waitFor(() => ev("Boolean(document.querySelector('.start-card.primary') || document.querySelector('.workspace-tab'))"), 'app ready')
  await ev(`(() => {
    const raw=localStorage.getItem('symcad-settings');const parsed=raw?JSON.parse(raw):{state:{},version:0};
    parsed.state={...(parsed.state||{}), recentFiles:[
      {path:'C:/designs/Kastite_ar_vacinu.symcad',name:'Kastīte ar vāciņu — zenera diodes testeris.symcad',openedAt:Date.now()-1000},
      {path:'C:/designs/Universalais_rokturis.symcad',name:'Universālais rokturis — no skicēm.symcad',openedAt:Date.now()-2000},
      {path:'C:/designs/Mikrofons_ar_pop_filtru.symcad',name:'Mikrofons ar pop filtru — no skicēm.symcad',openedAt:Date.now()-3000},
      {path:'C:/designs/Mini_stativs_no_skicem.symcad',name:'Mini fotostatīvs — no skicēm.symcad',openedAt:Date.now()-4000}
    ]};localStorage.setItem('symcad-settings',JSON.stringify(parsed));return true })()`)
  await ev('location.reload()')
  await sleep(1000)
  await waitFor(() => ev("Boolean(document.querySelector('.start-card.primary'))"), 'start after reload')
  await ev("document.querySelector('.start-card.primary').click()")
  await waitFor(() => ev("Boolean(document.querySelector('[data-action=\"menu\"]'))"), 'workspace menu button')
  await sleep(800)

  const readMenu = () => ev(`(() => {
    const menu=document.querySelector('.quick-menu'); if(!menu) return null; const r=menu.getBoundingClientRect()
    const recent=menu.querySelector('.quick-menu-label')
    const recentButtons=recent ? [...menu.querySelectorAll('.quick-menu-label ~ button')].filter((b) => !b.matches('.quick-menu-exit')).slice(0,4) : []
    return { top:r.top, bottom:r.bottom, height:r.height, width:r.width, innerHeight, innerWidth, clientHeight:menu.clientHeight, scrollHeight:menu.scrollHeight, scrollTop:menu.scrollTop, overflowY:getComputedStyle(menu).overflowY, recentLabel:recent?.textContent?.trim() ?? '', recentCount:recentButtons.length, totalButtons:menu.querySelectorAll(':scope > button').length }
  })()`)
  const openMenu = async () => {
    for (let attempt = 0; attempt < 50; attempt++) {
      if (!(await ev("Boolean(document.querySelector('.quick-menu'))"))) {
        await ev("document.querySelector('[data-action=\"menu\"]')?.click()")
      }
      await sleep(40)
      const snapshot = await readMenu()
      if (snapshot) return snapshot
    }
    throw new Error('quick menu did not open')
  }
  const geometry = await openMenu()
  check(geometry.recentCount === 4, 'All four recent designs are shown in the quick menu', geometry)
  check(geometry.bottom <= geometry.innerHeight + 1 && geometry.top >= 0, 'Quick menu no longer extends below the window', { top: geometry.top, bottom: geometry.bottom, viewport: geometry.innerHeight })
  check(geometry.overflowY === 'auto' && geometry.scrollHeight > geometry.clientHeight, 'Quick menu uses its own scroll area when content is taller than the window', { overflowY: geometry.overflowY, client: geometry.clientHeight, content: geometry.scrollHeight })
  const reach = await ev(`(() => {
    const menu=document.querySelector('.quick-menu'); const scan=(el)=>{ menu.scrollTop=el.offsetTop; const r=el.getBoundingClientRect(); const center=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2); return {text:(el.textContent||'').trim().slice(0,80), top:r.top,bottom:r.bottom, inside:r.top>=menu.getBoundingClientRect().top-1 && r.bottom<=innerHeight+1 && r.bottom<=menu.getBoundingClientRect().bottom+1, hittable:Boolean(center && (el===center || el.contains(center)))} }
    const buttons=[...menu.querySelectorAll(':scope > button')]; const exit=menu.querySelector('[data-action="exit-app"]'); const settings=exit?.previousElementSibling?.matches('button') ? exit.previousElementSibling : [...menu.querySelectorAll(':scope > button')].at(-2)
    const last=buttons.at(-1); const footer=menu.querySelector('.quick-menu-foot')
    menu.scrollTop=menu.scrollHeight
    const reset=buttons[0]; menu.scrollTop=0
    const firstScan=reset? {top:reset.getBoundingClientRect().top,bottom:reset.getBoundingClientRect().bottom}:null
    return { settings: settings ? scan(settings):null, exit:exit ? scan(exit):null, footer:footer? {bottom:footer.getBoundingClientRect().bottom,text:footer.textContent}:null, exitedButtons:buttons.length, firstScan }
  })()`)
  check(reach.settings?.hittable && reach.settings?.inside, 'Settings below the recent designs can be scrolled into view and clicked', reach.settings)
  check(reach.exit?.hittable && reach.exit?.inside, 'Exit below the recent designs can be scrolled into view and clicked', reach.exit)
  check(reach.footer?.bottom <= geometry.innerHeight - 1, 'Menu footer is reachable after scrolling to the bottom', reach.footer)
  await mkdir(join(root, '.tmp', 'quick-menu-qa'), { recursive: true })
  const { data: shot } = await harness.client.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false })
  await writeFile(join(root, '.tmp', 'quick-menu-qa', 'scrolled-fixed.png'), Buffer.from(shot, 'base64'))

  // Clicking Settings must work after scrolling, not be swallowed by a clipped menu.
  await ev("(() => { const buttons=[...document.querySelectorAll('.quick-menu > button')]; buttons[buttons.length-2]?.click(); return buttons.length })()")
  await waitFor(() => ev("Boolean(document.querySelector('.settings-modal'))"), 'settings opened from scrolled quick menu')
  check(true, 'Settings button actually opens the settings dialog from the scrolled menu')
  await ev("document.querySelector('.settings-modal > header button')?.click()")
  await sleep(200)

  // Smaller desktop window: the same menu must still fit and scroll.
  await harness.client.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 640, deviceScaleFactor: 1, mobile: false })
  await sleep(350)
  const small = await openMenu()
  check(small.bottom <= small.innerHeight + 1, 'Quick menu fits a 640 px tall window', { top: small.top, bottom: small.bottom, viewport: small.innerHeight })
  check(small.overflowY === 'auto' && small.scrollHeight > small.clientHeight, 'Small-window menu remains scrollable', { content: small.scrollHeight, client: small.clientHeight })
  const smallReach = await ev(`(() => { const menu=document.querySelector('.quick-menu'); const exit=menu.querySelector('[data-action="exit-app"]'); menu.scrollTop=menu.scrollHeight; const r=exit.getBoundingClientRect(); const center=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2); return {bottom:r.bottom,viewport:innerHeight,hittable:Boolean(center && (exit===center || exit.contains(center)))} })()`)
  check(smallReach.hittable && smallReach.bottom <= smallReach.viewport, 'Exit is reachable in the small-window scrolled menu', smallReach)
  await harness.client.send('Emulation.clearDeviceMetricsOverride')
} catch (error) {
  check(false, 'Quick menu check crashed', String(error?.stack ?? error).slice(0, 1000))
} finally {
  harness?.close()
}
console.log(failures.length ? `${failures.length} FAILED` : 'ALL CHECKS PASSED')
process.exit(failures.length ? 1 : 0)
