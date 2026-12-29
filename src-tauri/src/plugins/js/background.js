// Sets up the background script's world. The script engine is the bare language: no timers, console,
// URL or fetch. This adds those on top of a few functions from runtime.rs, then the `sgi` object.
//
// None of this is a security boundary. Everything goes through `host.call`, which checks permissions
// in Rust, so a plugin that got hold of `host` would gain nothing.
;(() => {
  const host = globalThis.__host
  delete globalThis.__host
  const define = globals => {
    for (const [name, value] of Object.entries(globals)) {
      Object.defineProperty(globalThis, name, { value, writable: true, configurable: true })
    }
  }

  const describe = value => {
    if (typeof value === 'string') return value
    if (value instanceof Error)
      return `${value.name}: ${value.message}\n${value.stack ?? ''}`.trim()
    try {
      return JSON.stringify(value) ?? String(value)
    } catch {
      return String(value)
    }
  }
  const log =
    level =>
    (...args) =>
      host.log(level, args.map(describe).join(' '))
  define({
    console: {
      log: log('info'),
      info: log('info'),
      debug: log('debug'),
      warn: log('warn'),
      error: log('error'),
    },
  })

  const timers = new Map()
  let nextTimer = 1
  const startTimer = (callback, delay, args, repeat) => {
    if (typeof callback !== 'function') throw new TypeError('a timer needs a function')
    const id = nextTimer++
    // Clamped to what a browser takes. A repeating timer also gets a floor, so an interval of 0
    // can't keep the thread busy forever.
    const ms = Math.min(Math.max(Number(delay) || 0, repeat ? 10 : 0), 2147483647)
    timers.set(id, { callback, args, repeat, ms })
    host.timer(id, ms)
    return id
  }
  const stopTimer = id => void timers.delete(id)
  define({
    setTimeout: (callback, delay, ...args) => startTimer(callback, delay, args, false),
    setInterval: (callback, delay, ...args) => startTimer(callback, delay, args, true),
    clearTimeout: stopTimer,
    clearInterval: stopTimer,
    queueMicrotask: callback => void Promise.resolve().then(callback),
    structuredClone: value => (value === undefined ? undefined : JSON.parse(JSON.stringify(value))),
  })

  const latin1 = text => {
    const bytes = new Uint8Array(text.length)
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i)
      if (code > 255) throw new RangeError('btoa only takes characters up to 255')
      bytes[i] = code
    }
    return bytes
  }
  class TextEncoder {
    encoding = 'utf-8'
    encode(text = '') {
      return new Uint8Array(host.utf8Encode(String(text)))
    }
  }
  class TextDecoder {
    encoding = 'utf-8'
    decode(data = new Uint8Array()) {
      const bytes = ArrayBuffer.isView(data)
        ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
        : new Uint8Array(data)
      return host.utf8Decode(bytes)
    }
  }
  define({
    TextEncoder,
    TextDecoder,
    btoa: text => host.base64Encode(latin1(String(text))),
    atob: text => {
      const bytes = new Uint8Array(host.base64Decode(String(text)))
      let out = ''
      for (let i = 0; i < bytes.length; i += 8192) {
        out += String.fromCharCode(...bytes.subarray(i, i + 8192))
      }
      return out
    },
  })

  class URLSearchParams {
    #pairs = []
    constructor(init = '') {
      if (typeof init === 'string') {
        const decode = part => decodeURIComponent(part.replaceAll('+', ' '))
        this.#pairs = init
          .replace(/^\?/, '')
          .split('&')
          .filter(Boolean)
          .map(pair => {
            const [key, ...rest] = pair.split('=')
            return [decode(key), decode(rest.join('='))]
          })
      } else {
        const entries = typeof init[Symbol.iterator] === 'function' ? init : Object.entries(init)
        this.#pairs = [...entries].map(([key, value]) => [String(key), String(value)])
      }
    }
    append(key, value) {
      this.#pairs.push([String(key), String(value)])
    }
    delete(key) {
      this.#pairs = this.#pairs.filter(pair => pair[0] !== key)
    }
    get(key) {
      return this.#pairs.find(pair => pair[0] === key)?.[1] ?? null
    }
    getAll(key) {
      return this.#pairs.filter(pair => pair[0] === key).map(pair => pair[1])
    }
    has(key) {
      return this.#pairs.some(pair => pair[0] === key)
    }
    set(key, value) {
      const index = this.#pairs.findIndex(pair => pair[0] === key)
      if (index < 0) return this.append(key, value)
      this.#pairs = this.#pairs.filter((pair, i) => i === index || pair[0] !== key)
      this.#pairs[index] = [String(key), String(value)]
    }
    forEach(callback) {
      for (const [key, value] of this.#pairs) callback(value, key, this)
    }
    entries() {
      return this.#pairs.map(pair => [...pair])[Symbol.iterator]()
    }
    [Symbol.iterator]() {
      return this.entries()
    }
    toString() {
      const encode = text => encodeURIComponent(text).replaceAll('%20', '+')
      return this.#pairs.map(([key, value]) => `${encode(key)}=${encode(value)}`).join('&')
    }
  }

  class URL {
    constructor(url, base) {
      const parts = host.parseUrl(String(url), base === undefined ? null : String(base))
      if (!parts) throw new TypeError(`Invalid URL: ${url}`)
      Object.assign(this, JSON.parse(parts))
      this.searchParams = new URLSearchParams(this.search)
    }
    toString() {
      const query = this.searchParams.toString()
      return this.href.split(/[?#]/)[0] + (query && `?${query}`) + this.hash
    }
    toJSON() {
      return this.toString()
    }
  }

  class Headers {
    #values = new Map()
    constructor(init = {}) {
      const entries = typeof init[Symbol.iterator] === 'function' ? init : Object.entries(init)
      for (const [key, value] of entries) this.set(key, value)
    }
    get(key) {
      return this.#values.get(String(key).toLowerCase()) ?? null
    }
    set(key, value) {
      this.#values.set(String(key).toLowerCase(), String(value))
    }
    has(key) {
      return this.#values.has(String(key).toLowerCase())
    }
    delete(key) {
      this.#values.delete(String(key).toLowerCase())
    }
    entries() {
      return this.#values.entries()
    }
    [Symbol.iterator]() {
      return this.entries()
    }
  }

  define({
    URL,
    URLSearchParams,
    Headers,
    crypto: {
      getRandomValues(array) {
        const view = new Uint8Array(array.buffer, array.byteOffset, array.byteLength)
        view.set(new Uint8Array(host.random(view.length)))
        return array
      },
      randomUUID() {
        const bytes = new Uint8Array(host.random(16))
        bytes[6] = (bytes[6] & 0x0f) | 0x40
        bytes[8] = (bytes[8] & 0x3f) | 0x80
        const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('')
        return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
      },
    },
  })

  const calls = new Map()
  let nextCall = 1
  const call = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextCall++
      calls.set(id, { resolve, reject })
      host.call(id, method, JSON.stringify(params ?? {}))
    })

  const { sgi, emit } = createSgi(JSON.parse(host.info), call)

  // The last thing a script hears. The app waits a few seconds for these, but only if there are any, so it has to know.
  const lastWords = new Set()
  const { on } = sgi
  sgi.on = (event, listener) => {
    if (event !== 'stopping') return on(event, listener)
    lastWords.add(listener)
    call('stopping.listen').catch(() => {})
    return () => void lastWords.delete(listener)
  }
  const finishUp = async data => {
    const all = [...lastWords].map(async listener => listener(data))
    for (const { reason } of await Promise.allSettled(all)) {
      if (reason) console.error('stopping:', reason)
    }
    await call('stopping.done')
  }

  // The background script's side of its own pages.
  const handlers = new Map()
  sgi.ui = {
    // Answers `sgi.background.call(name, data)` from a page.
    handle: (name, handler) => void handlers.set(name, handler),
    // Sends an event to the plugin's open pages.
    send: (event, data = null) => call('ui.send', { event, data }),
    // The number beside the plugin in the sidebar, 0 to hide it.
    setBadge: count => call('ui.setBadge', { count }),
    // The dot that shows it's doing something.
    setRunning: running => call('ui.setRunning', { running }),
    // One line under the plugin's name on the Plugins page.
    setStatus: text => call('ui.setStatus', { text }),
  }
  define({ fetch: sgi.fetch })

  // The browser's WebSocket, for background scripts only: a page has to ask its background script.
  const sockets = new Map()
  let nextSocket = 1
  class WebSocket {
    static CONNECTING = 0
    static OPEN = 1
    static CLOSING = 2
    static CLOSED = 3
    CONNECTING = 0
    OPEN = 1
    CLOSING = 2
    CLOSED = 3
    readyState = 0
    protocol = ''
    binaryType = 'arraybuffer'
    bufferedAmount = 0
    onopen = null
    onmessage = null
    onerror = null
    onclose = null
    #id = nextSocket++
    #listeners = new Map()

    // `options.headers` is extra: browsers don't allow it, but some services need it.
    constructor(url, protocols = [], options = {}) {
      this.url = String(url)
      sockets.set(this.#id, this)
      call('net.connect', {
        id: this.#id,
        url: this.url,
        protocols: [protocols].flat(),
        ...options,
      }).then(
        ({ protocol }) => {
          if (this.readyState !== 0) return
          this.protocol = protocol
          this.readyState = 1
          this.#fire('open', {})
        },
        error => {
          sockets.delete(this.#id)
          this.readyState = 3
          this.#fire('error', { message: error.message, error })
          this.#fire('close', { code: 1006, reason: error.message, wasClean: false })
        },
      )
    }
    send(data) {
      if (this.readyState === 0) throw new Error("the connection isn't open yet")
      if (this.readyState !== 1) return
      const message = typeof data === 'string' ? { text: data } : { bodyB64: toBase64(data) }
      // It can close on its own at any moment, which 'close' reports.
      call('net.send', { id: this.#id, ...message }).catch(() => {})
    }
    close(code = 1000, reason = '') {
      if (this.readyState > 1) return
      this.readyState = 2
      call('net.close', { id: this.#id, code, reason }).catch(() => {})
    }
    addEventListener(type, listener) {
      if (!this.#listeners.has(type)) this.#listeners.set(type, new Set())
      this.#listeners.get(type).add(listener)
    }
    removeEventListener(type, listener) {
      this.#listeners.get(type)?.delete(listener)
    }
    #fire(type, details) {
      const event = { type, target: this, ...details }
      for (const listener of [this[`on${type}`], ...(this.#listeners.get(type) ?? [])]) {
        if (!listener) continue
        try {
          Promise.resolve(listener.call(this, event)).catch(error =>
            console.error('WebSocket:', error),
          )
        } catch (error) {
          console.error('WebSocket:', error)
        }
      }
    }
    static receive({ id, kind, text, bodyB64, code, reason }) {
      const socket = sockets.get(id)
      if (!socket) return
      if (kind === 'message') {
        socket.#fire('message', {
          data: text ?? Uint8Array.from(atob(bodyB64), c => c.charCodeAt(0)).buffer,
        })
        return
      }
      sockets.delete(id)
      socket.readyState = 3
      socket.#fire('close', { code, reason, wasClean: code !== 1006 })
    }
  }
  const toBase64 = data => {
    const bytes = ArrayBuffer.isView(data)
      ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
      : new Uint8Array(data)
    return host.base64Encode(bytes)
  }
  const receive = WebSocket.receive
  delete WebSocket.receive
  define({ WebSocket })

  // A raw connection: { host, port, type: 'tcp' | 'tls' | 'udp' }. Resolves once it's open.
  const connections = new Map()
  let nextConnection = 1
  sgi.connect = async ({ host: address, port, type = 'tcp' }) => {
    const id = nextConnection++
    const connection = {
      ondata: null,
      onclose: null,
      write: data =>
        call('net.write', {
          id,
          bodyB64: toBase64(typeof data === 'string' ? new TextEncoder().encode(data) : data),
        }),
      close: () => call('net.shut', { id }),
    }
    connections.set(id, connection)
    try {
      await call('net.open', { id, host: address, port, type })
    } catch (error) {
      connections.delete(id)
      throw error
    }
    return connection
  }
  const onConnection = ({ id, kind, bodyB64, error }) => {
    const connection = connections.get(id)
    if (!connection) return
    if (kind === 'data')
      return connection.ondata?.(Uint8Array.from(atob(bodyB64), c => c.charCodeAt(0)))
    connections.delete(id)
    connection.onclose?.(error)
  }

  const answer = async (id, name, data) => {
    try {
      const handler = handlers.get(name)
      if (!handler) throw new Error(`nothing handles "${name}"`)
      host.reply(id, true, JSON.stringify((await handler(data)) ?? null))
    } catch (error) {
      host.reply(id, false, String(error?.message ?? error))
    }
  }

  define({ sgi: Object.freeze(sgi) })

  // What runtime.rs calls into. Returned rather than left on the global object.
  return {
    settle(id, ok, json) {
      const pending = calls.get(id)
      calls.delete(id)
      if (!pending) return
      if (ok) return pending.resolve(JSON.parse(json))
      const { code, message } = JSON.parse(json)
      pending.reject(Object.assign(new Error(message), { code }))
    },
    timer(id) {
      const timer = timers.get(id)
      if (!timer) return
      if (timer.repeat) host.timer(id, timer.ms)
      else timers.delete(id)
      timer.callback(...timer.args)
    },
    event(name, json) {
      const data = JSON.parse(json)
      if (name === 'socket') receive(data)
      else if (name === 'connection') onConnection(data)
      else if (name === 'stopping') void finishUp(data)
      else emit(name, data)
    },
    ask: (id, name, json) => void answer(id, name, JSON.parse(json)),
  }
})()
