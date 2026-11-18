import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'
const dir=join(root,'assets','tutorial');mkdirSync(dir,{recursive:true})
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const langs=['lv','ru','en','de','uk','lt','et','kk']
const shot=async(client,file)=>{await sleep(500);const r=await client.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});writeFileSync(join(dir,file),Buffer.from(r.data,'base64'));log('shot',file)}
for(let i=0;i<langs.length;i++){
 const lang=langs[i];let client,child
 try{
  const one=await launch(9420+i,'loc-'+lang);client=one.client;child=one.child
  await waitFor(async()=>(await client.evaluate('document.body.innerText.length'))>200,'ready');await sleep(600)
  await client.evaluate(`(() => { const sel=document.querySelector('.start-nav-language select'); if(!sel) return false; const setter=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set; setter.call(sel,${JSON.stringify(lang)}); sel.dispatchEvent(new Event('change',{bubbles:true})); return true })()`)
  await sleep(800)
  await shot(client,`loc-${lang}-start.png`)
  // workspace
  await client.evaluate("(() => { const b=document.querySelector('.start-card.primary'); b?.click(); return !!b })()")
  await waitFor(async()=>!(await client.evaluate("!!document.querySelector('.start-screen')")),'workspace');await sleep(700)
  await shot(client,`loc-${lang}-workspace.png`)
  // library
  await client.evaluate("(() => { const b=document.querySelectorAll('.browser-toolbar button')[3]; b?.click(); return !!b })()")
  await waitFor(async()=>await client.evaluate("!!document.querySelector('.library-modal')"),'library');await sleep(500)
  await shot(client,`loc-${lang}-library.png`)
  await client.evaluate("(() => { document.querySelector('.modal-backdrop')?.click(); return true })()");await sleep(400)
  // settings
  await client.evaluate("(() => { document.querySelector('.avatar-button')?.click(); return true })()")
  await waitFor(async()=>await client.evaluate("!!document.querySelector('.settings-modal')"),'settings');await sleep(500)
  await shot(client,`loc-${lang}-settings.png`)
  await client.evaluate("(() => { document.querySelector('.settings-modal [aria-label]')?.click(); document.querySelector('.modal-backdrop')?.click(); return true })()");await sleep(400)
  // AI
  await client.evaluate("(() => { const tabs=[...document.querySelectorAll('.workspace-tab')]; tabs[2]?.click(); return true })()");await sleep(400)
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.su-commandbar-button')].find(x=>/CAD/i.test(x.title||'')); b?.click(); return !!b })()")
  await waitFor(async()=>await client.evaluate("!!document.querySelector('.ai-modal')"),'ai');await sleep(500)
  await shot(client,`loc-${lang}-ai.png`)
  await client.evaluate("(() => { document.querySelector('.ai-modal header button')?.click(); return true })()");await sleep(400)
  // tutorial center via the second launch button (book)
  await client.evaluate("(() => { const b=document.querySelectorAll('.titlebar-right .launch-button')[1]; b?.click(); return !!b })()")
  await waitFor(async()=>await client.evaluate("!!document.querySelector('.tutorial-center')"),'tutorial');await sleep(600)
  await shot(client,`loc-${lang}-tutorial.png`)
  await exitChild(child,0)
 }catch(e){log('FAIL',lang,String(e))}
}
process.exit(0)
