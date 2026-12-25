import { setTimeout as sleep } from 'node:timers/promises'

export async function waitTargets(port, timeoutMs = 40000) {
  const deadline = Date.now() + timeoutMs
  let lastError = 'no answer'
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`)
      const targets = await response.json()
      // Skip the splash window: it is a data: URL and closes itself once the
      // editor renderer is ready, taking any pending CDP call with it.
      const pages = targets.filter((target) => target.type === 'page' && target.webSocketDebuggerUrl)
      const page = pages.find((target) => /index\.html$/.test(target.url) || target.url.startsWith('http://localhost') || target.url.startsWith('http://127.0.0.1'))
      if (page) return page
      lastError = `targets: ${pages.map((target) => target.url.slice(0, 40)).join(',') || targets.map((target) => target.type).join(',')}`
    } catch (error) {
      lastError = String(error?.message ?? error)
    }
    await sleep(250)
  }
  throw new Error(`CDP target not found (${lastError})`)
}

export async function connect(port) {
  const target = await waitTargets(port)
  const evalTimeout = Number(process.env.SYMCAD_CDP_TIMEOUT ?? 25000)
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.onopen = () => resolve()
    ws.onerror = () => reject(new Error('CDP websocket failed'))
    setTimeout(() =>    reject(new Error('CDP websocket timeout')), 10000)
  })
  let seq = 0
  const pending = new Map()
  const listeners = new Map()
  ws.onmessage = (event) => {
    let message
    try { message = JSON.parse(event.data) } catch { return }
    if (!message.id) {
      const set = listeners.get(message.method)
      if (set) for (const handler of set) { try { handler(message.params ?? {}) } catch { /* ignore */ } }
      return
    }
    const entry = pending.get(message.id)
    if (!entry) return
    pending.delete(message.id)
    if (message.error) entry.reject(new Error(`${message.error.message} (${message.error.code})`))
    else entry.resolve(message.result)
  }
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq
    const timer = setTimeout(() => {
      if (!pending.has(id)) return
      pending.delete(id)
      reject(new Error(`CDP ${method} timed out`))
    }, evalTimeout)
    const settle = { resolve: (value) => { clearTimeout(timer); resolve(value) }, reject: (error) => { clearTimeout(timer); reject(error) } }
    pending.set(id, settle)
    try { ws.send(JSON.stringify({ id, method, params })) } catch (error) { pending.delete(id); clearTimeout(timer); reject(error) }
  })
  await send('Runtime.enable')
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true })
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description ?? JSON.stringify(result.exceptionDetails))
    }
    return result.result.value
  }
  /** Subscribe to a CDP event such as Page.screencastFrame. */
  const on = (method, handler) => {
    if (!listeners.has(method)) listeners.set(method, new Set())
    listeners.get(method).add(handler)
  }
  return { send, evaluate, on, url: target.url, close: () => ws.close() }
}
