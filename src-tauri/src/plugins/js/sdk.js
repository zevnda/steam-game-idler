// The `sgi` object every plugin uses. The same file runs in the background script (wrapped by
// background.js) and in the plugin's pages (wrapped by page.js); only how a call reaches the app
// differs, so each wrapper passes its own `call`.
//
// This is a public API: plugins already installed depend on every name here. Add to it freely, but
// don't rename or remove anything.
function createSgi(info, call) {
  const listeners = new Map()

  const toBase64 = data => {
    if (typeof data === 'string') return data
    const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : data
    let text = ''
    // In chunks, because a large message would pass more arguments than a call can take.
    for (let i = 0; i < bytes.length; i += 8192) {
      text += String.fromCharCode(...bytes.subarray(i, i + 8192))
    }
    return btoa(text)
  }
  const fromBase64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0))

  // For a file, text is just text, unlike in `toBase64` where it's already encoded.
  const contentsOf = data =>
    toBase64(typeof data === 'string' ? new TextEncoder().encode(data) : data)
  const isBytes = value =>
    typeof value === 'string' || value instanceof ArrayBuffer || ArrayBuffer.isView(value)
  // An empty object needs no definition, so it's sent as no bytes: some requests have no fields.
  const asMessage = value =>
    isBytes(value)
      ? { payloadB64: toBase64(value) }
      : Object.keys(value).length === 0
        ? { payloadB64: '' }
        : { message: value }
  const withReply = reply => reply && withBody(reply)

  // A Steam message body arrives as base64 and is handed over as bytes.
  const withBody = ({ payloadB64, ...rest }) => ({ ...rest, body: fromBase64(payloadB64) })

  const fetchWith =
    method =>
    async (url, options = {}) => {
      const { body, headers, ...rest } = options
      const request = {
        ...rest,
        url: String(url),
        headers: Object.fromEntries(new Headers(headers)),
      }
      if (body !== undefined && body !== null) {
        if (body instanceof URLSearchParams) {
          request.headers['content-type'] ??= 'application/x-www-form-urlencoded;charset=UTF-8'
        }
        request.bodyB64 = toBase64(
          body instanceof ArrayBuffer || ArrayBuffer.isView(body)
            ? new Uint8Array(body.buffer ?? body, body.byteOffset ?? 0, body.byteLength)
            : new TextEncoder().encode(String(body)),
        )
      }
      const { bodyB64, ...response } = await call(method, request)
      const bytes = fromBase64(bodyB64)
      return {
        ...response,
        ok: response.status >= 200 && response.status < 300,
        headers: new Headers(response.headers),
        arrayBuffer: async () => bytes.buffer,
        bytes: async () => bytes,
        text: async () => new TextDecoder().decode(bytes),
        json: async () => JSON.parse(new TextDecoder().decode(bytes)),
      }
    }

  // The one part of `info` that can change while the plugin runs.
  let { language } = info
  const sgi = {
    // { id, version, appVersion, platform, account: { steamId } | null }
    ...info,

    // SGI's language, such as 'en-US'. The 'language-changed' event says when the user picks another.
    get language() {
      return language
    },
    set language(value) {
      language = value
    },

    // Hears an event from the app. Returns a function that stops listening.
    on(event, listener) {
      if (!listeners.has(event)) listeners.set(event, new Set())
      listeners.get(event).add(listener)
      return () => listeners.get(event).delete(listener)
    },

    // Messages are plain objects with Steam's own field names. 64-bit numbers such as SteamIDs are
    // strings, bytes are base64. A reply has `eResult` (1 is success), `message`, and `body`, the same
    // thing as bytes.
    //
    // For a message SGI has no definition of, pass bytes instead of an object, or describe it with the
    // `requestType` and `replyType` options: a list of [number, name, type], where a type is
    // 'uint32', 'fixed64', 'string', '.CMsgSomething', 'repeated string' and so on. The `types` option
    // describes the messages those mention that SGI doesn't have: { CMsgSomething: [...] }.
    steam: {
      // A service method such as 'Player.GetOwnedGames#1'.
      call: (method, message = {}, options) =>
        call('steam.call', { ...options, method, ...asMessage(message) }).then(withReply),
      // Any other message, by number.
      send: (msgType, message = {}, options) =>
        call('steam.send', { ...options, msgType, ...asMessage(message) }).then(withReply),
      // A message to a game's own servers. The game has to be idling.
      sendToGame: (appId, msgType, message = '', options) =>
        call('steam.sendToGame', { ...options, appId, msgType, ...asMessage(message) }).then(
          withReply,
        ),
      // What to hear from Steam: { notifications: [method], messages: [number], games: [appId] }.
      // Replaces the previous list. They arrive as the 'steam-notification', 'steam-message' and
      // 'steam-game-message' events.
      listen: what => call('steam.listen', what),
      // For messages that arrive by themselves. `type` is a list of fields as above, or the name of a
      // message SGI has.
      decode: (bytes, type, types) =>
        call('steam.decode', { payloadB64: toBase64(bytes), type, types: types ?? {} }),
      encode: async (message, type, types) =>
        fromBase64(await call('steam.encode', { message, type, types: types ?? {} })),
      // Like fetch, but for Steam's website and Web API (api.steampowered.com), signed in as the
      // user. The Web API needs no key or token: SGI adds it. Write {sessionid} where a request
      // needs Steam's session id.
      fetch: fetchWith('steam.fetch'),
      // Whether the account has a Steam Web API key, and for which site: { exists, domain }.
      apiKey: () => call('steam.apiKey'),
      // Where the account is signed in: [{ id, name, isCurrent, firstSeen, lastSeen, country, city }].
      devices: () => call('steam.devices'),
    },

    fetch: fetchWith('net.fetch'),

    games: {
      // The account's games, as SGI's Games page shows them: [{ appId, name, playtimeMinutes,
      // lastPlayed }]. Includes family-shared games, leaves out hidden ones.
      list: () => call('games.list'),
    },

    idle: {
      // The games this plugin wants idling: [{ appId, name }]. Replaces its previous list.
      set: games => call('idle.set', { games }),
      // Change part of that list: a game or a list of them, and an app id or a list of them.
      add: games => call('idle.add', { games: [games].flat() }),
      remove: appIds => call('idle.remove', { appIds: [appIds].flat() }),
      get: () => call('idle.get'),
      stop: () => call('idle.set', { games: [] }),
    },

    // SGI's own features: 'cardFarming', 'achievementUnlocker' and 'autoIdle'.
    features: {
      // What each one is doing.
      get: () => call('features.get'),
      stop: feature => call('features.stop', { feature }),
      // The same as the user pressing Start, with the same limits. Fails with the code 'needs_cookies'
      // if card farming hasn't been connected in SGI yet.
      start: feature => call('features.start', { feature }),
    },

    history: {
      // What SGI did for the account: { today, months: { '2027-01': ... } }.
      get: () => call('history.get'),
    },

    storage: {
      get: async (key, fallback = null) => (await call('storage.get', { key })) ?? fallback,
      set: (key, value) => call('storage.set', { key, value }),
      remove: key => call('storage.remove', { key }),
      keys: (prefix = '') => call('storage.keys', { prefix }),
    },

    settings: {
      get: async key => (await call('settings.all'))[key],
      all: () => call('settings.all'),
      set: (key, value) => call('settings.set', { key, value }),
    },

    secrets: {
      get: key => call('secrets.get', { key }),
      set: (key, value) => call('secrets.set', { key, value }),
      remove: key => call('secrets.remove', { key }),
    },

    // Files and folders the user picks. A pick stays usable until `forget`, even after a restart.
    files: {
      // { folder, multiple, write, extensions: ['json'] }. Resolves with a list of
      // { id, name, folder, write }, empty if the user cancelled.
      pick: (options = {}) => call('files.pick', options),
      picked: () => call('files.picked'),
      forget: file => call('files.forget', { id: file.id }),
      // `path` is for something inside a picked folder, such as 'saves/one.json'.
      list: (folder, path = '') => call('files.list', { id: folder.id, path }),
      read: async (file, path = '') => fromBase64(await call('files.read', { id: file.id, path })),
      readText: async (file, path) => new TextDecoder().decode(await sgi.files.read(file, path)),
      write: (file, data, path = '') =>
        call('files.write', { id: file.id, path, bodyB64: contentsOf(data) }),
      remove: (folder, path) => call('files.remove', { id: folder.id, path }),
      // Asks where to save. Resolves with false if the user cancelled.
      saveAs: (name, data) => call('files.saveAs', { name, bodyB64: contentsOf(data) }),
    },

    // A status on the user's Discord profile, under the application in the manifest's `discordAppId`, or in
    // the status's `appId` if the user has their own.
    discord: {
      // Stays until it's cleared or the plugin stops, also when Discord starts later. Replaces the
      // previous one. Resolves with whether it's showing now: false if Discord isn't running.
      setStatus: status => call('discord.setStatus', status),
      clearStatus: () => call('discord.clearStatus'),
    },

    clipboard: {
      read: () => call('clipboard.read'),
      write: text => call('clipboard.write', { text }),
    },

    notify: (title, body = '') => call('notify', { title, body }),
    // Opens a web page in the user's browser. Asks them first unless the plugin has permission for
    // that site or it's Steam's.
    openLink: url => call('openLink', { url: String(url) }),
  }

  const emit = (event, data) => {
    if (event === 'language-changed') language = data
    const value =
      data && typeof data === 'object' && typeof data.payloadB64 === 'string'
        ? withBody(data)
        : data
    for (const listener of [...(listeners.get(event) ?? [])]) {
      // One listener failing mustn't stop the rest from hearing it.
      try {
        Promise.resolve(listener(value)).catch(error => console.error(`${event}:`, error))
      } catch (error) {
        console.error(`${event}:`, error)
      }
    }
  }

  return { sgi, emit }
}
