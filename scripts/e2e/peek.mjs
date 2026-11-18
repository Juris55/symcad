import { connect } from './cdp.mjs'

const port = Number(process.argv[2] ?? 9468)
try {
  const client = await connect(port)
  const state = await client.evaluate(`(() => ({
    layer: !!document.querySelector('.solid-feature-layer'),
    apply: document.querySelector('.solid-feature-foot .sf-btn.accent')?.innerText ?? null,
    disabled: document.querySelector('.solid-feature-foot .sf-btn.accent')?.disabled ?? null,
    busy: document.body.innerText.includes('Aprēķina'),
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
  }))()`)
  console.log(JSON.stringify(state))
  client.close()
} catch (error) {
  console.error('ERR', error.message)
}
