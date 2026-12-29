// Sets up a plugin's page: the same `sgi` object its background script has, reached through the
// channel frame.html passes in. The app answers on the other end (PluginFrame.tsx).
;(() => {
  const calls = new Map()
  const waiting = []
  let nextCall = 1
  let port = null

  const post = message => (port ? port.postMessage(message) : waiting.push(message))
  const request = message =>
    new Promise((resolve, reject) => {
      const id = nextCall++
      calls.set(id, { resolve, reject })
      post({ ...message, id })
    })

  const { sgi, emit } = createSgi({}, (method, params = {}) =>
    request({ type: 'call', method, params: params ?? {} }),
  )
  // Asks the background script, which answers with `sgi.ui.handle(name, handler)`.
  sgi.background = { call: (name, data = null) => request({ type: 'ask', name, data }) }

  // Small windows showing one of the plugin's pages: { id, page, title, width, height, data }. Opening
  // the same id again brings that one to the front. Inside one, `sgi.window` is { id, data }.
  sgi.windows = {
    open: options => request({ type: 'call', method: 'windows.open', params: options }),
  }
  sgi.window = null

  // Shows one of SGI's own pages, such as 'card-farming', or a game's achievements with
  // ('achievements', { appId }). Only from a page in SGI's main window.
  sgi.openPage = (page, options = {}) => request({ type: 'open', page, appId: options.appId })

  // Resolves once `sgi.account`, `sgi.theme` and the rest are filled in.
  let ready
  sgi.ready = new Promise(resolve => (ready = resolve))

  // A frame whose light or dark differs from the page around it gets a solid background from the
  // browser, not quite the theme's. The scrollbar is the app's own too. All of it comes first and
  // weighs nothing (`:where`), so any rule of the plugin's own wins.
  const base = document.createElement('style')
  base.textContent = `
    :where(html) { background-color: var(--background); color: var(--foreground) }
    /* Until the colours arrive, a moment after the page itself. */
    html:not([data-theme]) { visibility: hidden }
    ::-webkit-scrollbar { width: 14px; height: 14px }
    ::-webkit-scrollbar-track { background: var(--background) }
    ::-webkit-scrollbar-thumb {
      border: 3px solid transparent;
      border-radius: 14px;
      background: var(--surface-tertiary) padding-box;
    }
  `
  document.head.prepend(base)

  // The app's colours, font and light or dark, as the CSS variables its own interface uses.
  const applyTheme = theme => {
    sgi.theme = theme
    const root = document.documentElement
    root.dataset.theme = theme.scheme
    root.style.colorScheme = theme.scheme
    for (const [name, value] of Object.entries(theme.variables)) root.style.setProperty(name, value)
  }

  const receive = ({ data: message }) => {
    if (message.type === 'reply') {
      const call = calls.get(message.id)
      calls.delete(message.id)
      if (!call) return
      if (message.ok) return call.resolve(message.value)
      const code = String(message.error).split(':')[0]
      call.reject(Object.assign(new Error(message.error), { code }))
    } else if (message.type === 'theme') {
      applyTheme(message.theme)
      emit('theme-changed', message.theme)
    } else if (message.type === 'font') {
      // Sent as a file, since the page can't load anything of the app's itself.
      for (const { family, weight, style, data } of message.fonts) {
        document.fonts.add(new FontFace(family, data, { weight, style }))
      }
    } else if (message.type === 'paste') {
      pasteTarget?.focus()
      // Old, but the only way that works in every kind of field and counts as typing: the page's own
      // `input` handlers run and Ctrl+Z undoes it.
      document.execCommand('insertText', false, message.text)
    } else if (message.type === 'event') {
      emit(message.event, message.data)
    }
  }

  addEventListener('message', event => {
    if (event.source !== parent || !event.ports[0] || port) return
    const { theme, ...info } = event.data
    Object.assign(sgi, info)
    applyTheme(theme)
    port = event.ports[0]
    port.onmessage = receive
    for (const message of waiting.splice(0)) port.postMessage(message)
    ready(sgi)
  })

  // Right-clicking opens the app's menu instead of the browser's, which offers things like Reload. A
  // plugin with a menu of its own only has to call preventDefault().
  let pasteTarget = null
  addEventListener('contextmenu', event => {
    if (event.defaultPrevented) return
    event.preventDefault()
    const field = event.target instanceof Element && event.target.closest('input, textarea')
    const editable =
      field || (event.target instanceof HTMLElement && event.target.isContentEditable)
    pasteTarget = editable ? field || event.target : null
    const selected =
      field && field.type !== 'password'
        ? field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0)
        : String(getSelection())
    post({
      type: 'menu',
      x: event.clientX,
      y: event.clientY,
      selected,
      canPaste: Boolean(editable),
    })
  })

  // The app's own shortcuts, which it can't hear while the plugin's page has the keyboard. Anything
  // the plugin handles itself is left alone.
  addEventListener('keydown', event => {
    if (event.defaultPrevented) return
    const { key, ctrlKey, metaKey, shiftKey, altKey } = event
    const command = (ctrlKey || metaKey) && !altKey
    // Would reload the whole app, not just this page.
    if (key === 'F5' || (command && key.toLowerCase() === 'r')) return event.preventDefault()
    if (!command || !['k', 'w', '[', ']', ',', '+', '-', '=', '0'].includes(key.toLowerCase()))
      return
    event.preventDefault()
    post({ type: 'shortcut', key, ctrlKey, metaKey, shiftKey })
  })

  // Zooming is the app's too. Left alone, this would zoom the page without the app knowing.
  addEventListener(
    'wheel',
    event => {
      if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.deltaY === 0) return
      event.preventDefault()
      const { ctrlKey, metaKey } = event
      post({
        type: 'shortcut',
        key: event.deltaY < 0 ? '+' : '-',
        ctrlKey,
        metaKey,
        shiftKey: false,
      })
    },
    { passive: false },
  )

  // Links to other sites open in the user's browser. Left alone they'd do nothing: the frame can't
  // open windows or go anywhere else.
  addEventListener('click', event => {
    const link = event.target instanceof Element && event.target.closest('a[href^="https:"]')
    if (!link || event.defaultPrevented) return
    event.preventDefault()
    sgi.openLink(link.href).catch(error => console.error(error))
  })

  Object.defineProperty(window, 'sgi', { value: sgi })
  // A page's own fetch is blocked, so the familiar name goes through the app too.
  window.fetch = sgi.fetch
})()
