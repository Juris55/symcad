// Minimal WebDriver BiDi client for Firefox. Firefox exposes BiDi on
// `ws://127.0.0.1:<port>/session` when it is started with
// `--remote-debugging-port=<port>`; no extra package is needed.
import { setTimeout as sleep } from 'node:timers/promises'

async function openSocket(port, timeoutMs = 40000) {
  const deadline = Date.now() + timeoutMs
  let lastError = 'not started'
  while (Date.now() < deadline) {
    try {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/session`)
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('websocket timeout')), 3000)
        ws.onopen = () => { clearTimeout(timer); resolve() }
        ws.onerror = () => { clearTimeout(timer); reject(new Error('websocket error')) }
      })
      return ws
    } catch (error) {
      lastError = String(error?.message ?? error)
      await sleep(250)
    }
  }
  throw new Error(`Firefox BiDi endpoint not reachable (${lastError})`)
}

export async function connectBidi(port, url) {
  const ws = await openSocket(port)
  const listeners = new Map()
  const pending = new Map()
  let seq = 0
  ws.onmessage = (event) => {
    let message
    try { message = JSON.parse(String(event.data)) } catch { return }
    if (message.id) {
      const entry = pending.get(message.id)
      if (!entry) return
      pending.delete(message.id)
      entry(message)
      return
    }
    if (message.type === 'event') {
      const set = listeners.get(message.method)
      if (set) for (const handler of set) { try { handler(message.params ?? {}) } catch { /* ignore */ } }
    }
  }
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq
    const timer = setTimeout(() => {
      if (!pending.has(id)) return
      pending.delete(id)
      reject(new Error(`BiDi ${method} timed out`))
    }, 60000)
    pending.set(id, (message) => {
      clearTimeout(timer)
      if (message.type === 'error') reject(new Error(`${message.error}: ${message.message ?? ''}`))
      else resolve(message.result)
    })
    try { ws.send(JSON.stringify({ id, method, params })) } catch (error) { pending.delete(id); clearTimeout(timer); reject(error) }
  })

  await send('session.new', { capabilities: {} })
  await send('session.subscribe', { events: ['log.entryAdded'] }).catch(() => undefined)
  const tree = await send('browsingContext.getTree')
  const context = tree.contexts?.[0]?.context
  if (!context) throw new Error('Firefox BiDi did not return a browsing context')
  await send('browsingContext.navigate', { context, url, wait: 'complete' })

  const on = (method, handler) => {
    if (!listeners.has(method)) listeners.set(method, new Set())
    listeners.get(method).add(handler)
  }
  const evaluate = async (expression) => {
    // Serialize the value inside the page so BiDi returns plain JSON.
    const wrapped = `(async () => { const value = await (${expression}); return JSON.stringify(value === undefined ? null : value) })()`
    const result = await send('script.evaluate', {
      expression: wrapped,
      target: { context },
      awaitPromise: true,
      resultOwnership: 'none',
    })
    if (result?.type === 'exception') {
      const details = result.exceptionDetails
      throw new Error(details?.exception?.description ?? details?.exception?.value ?? details?.text ?? 'evaluate failed')
    }
    const raw = result?.result?.value
    return raw === undefined ? null : JSON.parse(raw)
  }
  const setFiles = async (selector, files) => {
    const located = await send('script.evaluate', {
      expression: `document.querySelector(${JSON.stringify(selector)})`,
      target: { context },
      awaitPromise: false,
      resultOwnership: 'none',
    })
    const node = located?.result
    if (!node || node.type !== 'node') throw new Error(`File input not found: ${selector}`)
    await send('input.setFiles', { context, element: node, files })
  }
  return { send, evaluate, on, setFiles, url, close: () => ws.close() }
}
