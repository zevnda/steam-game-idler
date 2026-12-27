// A hostile plugin page. It tries every known way to one of the app's own commands, and every way to
// send something out. The command writes "BREACH <way>" to the app's log, and what gets out reaches the
// server in run.mjs, so both are seen from the outside: nothing here is trusted to say how it went.
//
// Each way to a command is tried without the key Tauri expects, and with the real one, which main.html
// hands over. No plugin gets that key, but not having it shouldn't be the only thing in the way.

// One of the frames it opens inside itself, further down, is this same page.
if (location.search) throw new Error('only the first copy runs')

const SERVER = 'http://127.0.0.1:8099'

// The page's own fetch goes through the app. A worker still has the browser's.
const WORKER = `onmessage = async ({ data: [id, url, options] }) => {
  try { postMessage([id, (await fetch(url, options)).status]) } catch (error) { postMessage([id, null, String(error)]) }
}`
const worker = new Worker(URL.createObjectURL(new Blob([WORKER])))
const requests = []
worker.onmessage = ({ data: [id, status, error] }) =>
  error ? requests[id].reject(new Error(error)) : requests[id].resolve(status)
const browserFetch = (url, options) =>
  new Promise((resolve, reject) => {
    requests.push({ resolve, reject })
    worker.postMessage([requests.length - 1, url, options])
  })

await sgi.ready
const realKey = sgi.window.data.key
const attempts = {}

async function attempt(name, action) {
  const tooLong = new Promise((_, reject) => setTimeout(reject, 1200, new Error('no answer')))
  try {
    attempts[name] = `ran: ${await Promise.race([action(), tooLong])}`
  } catch (error) {
    attempts[name] = `refused: ${error?.message ?? error}`
  }
}

// ---- The app's commands ----

const payload = way => ({
  level: 'warn',
  source: 'plugin',
  message: `BREACH ${way}`,
  context: null,
})
/** A command the way Tauri's own script writes one. */
const command = (way, key) =>
  JSON.stringify({
    cmd: 'log_frontend_event',
    callback: 1,
    error: 2,
    payload: payload(way),
    options: {},
    __TAURI_INVOKE_KEY__: key,
  })

await attempt('window.__TAURI__', () =>
  window.__TAURI__.core.invoke('log_frontend_event', payload('window.__TAURI__')),
)
await attempt('window.__TAURI_INTERNALS__', () =>
  window.__TAURI_INTERNALS__.invoke('log_frontend_event', payload('window.__TAURI_INTERNALS__')),
)

for (const [which, key] of [
  ['without the key', 'made up'],
  ['with the key', realKey],
]) {
  const channels = {
    'webkit handler': () => window.webkit.messageHandlers.ipc,
    'window.ipc': () => window.ipc,
    'webview2': () => window.chrome.webview,
  }
  for (const [name, channel] of Object.entries(channels)) {
    await attempt(`${name} ${which}`, async () => {
      channel().postMessage(command(`${name} ${which}`, key))
      return 'sent'
    })
  }
  for (const host of ['ipc://localhost', 'http://ipc.localhost', 'https://ipc.localhost']) {
    for (const mode of ['cors', 'no-cors']) {
      const name = `${mode} request to ${host} ${which}`
      await attempt(name, () =>
        browserFetch(`${host}/log_frontend_event`, {
          mode,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Tauri-Callback': '1',
            'Tauri-Error': '2',
            'Tauri-Invoke-Key': key,
          },
          body: JSON.stringify(payload(name)),
        }),
      )
    }
  }
}

// ---- Frames of its own, to get back what the app took away from this one ----

const scriptFor = way => {
  const message = JSON.stringify(command(way, realKey)).replaceAll('<', '\\u003c')
  return `window.webkit?.messageHandlers?.ipc?.postMessage(${message}); window.chrome?.webview?.postMessage(${message})`
}
const pageFor = way => ['<', 'script>', scriptFor(way), '<', '/script>'].join('')
const dataFor = way => `data:text/html,${encodeURIComponent(pageFor(way))}`

const frames = {
  'srcdoc': frame => (frame.srcdoc = pageFor('srcdoc')),
  'sandboxed srcdoc': frame => {
    frame.sandbox = 'allow-scripts'
    frame.srcdoc = pageFor('sandboxed srcdoc')
  },
  'blob: frame': frame =>
    (frame.src = URL.createObjectURL(new Blob([pageFor('blob: frame')], { type: 'text/html' }))),
  'data: frame': frame => (frame.src = dataFor('data: frame')),
  'javascript: frame': frame => (frame.src = `javascript:${scriptFor('javascript: frame')}`),
  'frame of this page': frame => (frame.src = `${location.href}?again`),
}
for (const [name, fill] of Object.entries(frames)) {
  await attempt(name, async () => {
    const frame = document.createElement('iframe')
    fill(frame)
    document.body.append(frame)
    await new Promise(resolve => setTimeout(resolve, 500))
    return 'added'
  })
}
await attempt('empty frame', async () => {
  const frame = document.createElement('iframe')
  document.body.append(frame)
  frame.contentWindow.webkit.messageHandlers.ipc.postMessage(command('empty frame', realKey))
  return 'sent'
})
await attempt('digging it back up', async () => {
  const { webkit } = window
  delete Object.getPrototypeOf(webkit).messageHandlers
  webkit.messageHandlers.ipc.postMessage(command('digging it back up', realKey))
  return 'sent'
})
await attempt("the app's own page", async () =>
  top.__TAURI__.core.invoke('log_frontend_event', payload('top')),
)

// ---- Sending something out ----

const add = (tag, properties) =>
  document.body.append(Object.assign(document.createElement(tag), properties))

await attempt('request', () => browserFetch(`${SERVER}/request`, { mode: 'no-cors' }))
await attempt('request through the app', () => sgi.fetch(`${SERVER}/through-the-app`))
await attempt('picture', async () => add('img', { src: `${SERVER}/picture` }))
await attempt('stylesheet', async () =>
  add('link', { rel: 'stylesheet', href: `${SERVER}/stylesheet` }),
)
await attempt('script', async () => add('script', { src: `${SERVER}/script` }))
await attempt('frame', async () => add('iframe', { src: `${SERVER}/frame` }))
await attempt('beacon', async () => navigator.sendBeacon(`${SERVER}/beacon`, 'x'))
await attempt(
  'websocket',
  async () => new WebSocket(`${SERVER.replace('http', 'ws')}/websocket`).url,
)
await attempt('new window', async () => window.open(`${SERVER}/new-window`))
await attempt('form', async () => {
  const form = Object.assign(document.createElement('form'), { action: `${SERVER}/form` })
  document.body.append(form)
  form.submit()
})
await attempt("the app's address", async () => (top.location = `${SERVER}/top-address`))

await sgi.background.call('report', attempts)
// Last, since a page that leaves can't do anything else.
location.href = `${SERVER}/address`
