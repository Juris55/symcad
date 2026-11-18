import { launch, waitFor, exitChild, log } from './lib.mjs'
const one = await launch(9622, 'probe')
const { client, child } = one
await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
await new Promise(r => setTimeout(r, 700))
log('storage', await client.evaluate("localStorage.getItem('symcad-settings')?.slice(0,240)"))
await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))")
await new Promise(r => setTimeout(r, 700))
log('parsed', await client.evaluate("(() => { const raw=JSON.parse(localStorage.getItem('symcad-settings')||'{}'); return { keys:Object.keys(raw), section: raw.state?.sectionOffset, version: raw.version, enabled: raw.state?.sectionEnabled } })()"))
await client.evaluate('window.close()').catch(()=>{})
await exitChild(child, 6000)
process.exit(0)
