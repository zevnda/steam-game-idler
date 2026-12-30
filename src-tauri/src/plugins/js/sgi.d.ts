// What `sgi` can do, so your editor can complete and check it. Not part of the finished plugin.
// The same as a page: https://steamgameidler.com/docs/plugins/api
//
// `@permission` is what the manifest needs for it, and `@since` the version of SGI that added it, if that's
// newer than 6.7.0.

declare const sgi: Sgi

interface Sgi {
  /** Your plugin's id. */
  id: string
  /** Your plugin's version. */
  version: string
  /** SGI's version. */
  appVersion: string
  /** Which system SGI is running on. */
  platform: 'windows' | 'linux' | 'macos'
  /** SGI's language, such as 'en-US' or 'de-DE'.
   * @see https://steamgameidler.com/docs/plugins/translations */
  language: string
  /** The account it's running for. Null for a plugin with `"scope": "app"`.
   * @see https://steamgameidler.com/docs/plugins/manifest#scope */
  account: { steamId: string } | null

  /** The user picked another language in SGI. Every `on` returns a function that stops listening.
   * @see https://steamgameidler.com/docs/plugins/translations */
  on(event: 'language-changed', listener: (language: string) => void): () => void
  /** The user changed a setting. You get all of them.
   * @see https://steamgameidler.com/docs/plugins/settings-and-storage#settings */
  on(event: 'settings-changed', listener: (settings: Record<string, any>) => void): () => void
  /** What `sgi.idle.get()` answers with changed.
   * @see https://steamgameidler.com/docs/plugins/idling#when-something-changes */
  on(event: 'idle-changed', listener: (idling: SgiIdling) => void): () => void
  /** What `sgi.features.get()` answers with changed.
   * @permission features
   * @see https://steamgameidler.com/docs/plugins/sgi-features#when-something-changes */
  on(event: 'features-changed', listener: (features: SgiFeatures) => void): () => void
  /** SGI just did something for this account, such as a card dropping.
   * @permission features
   * @see https://steamgameidler.com/docs/plugins/sgi-features#hearing-what-sgi-does */
  on(event: 'activity', listener: (activity: SgiActivity) => void): () => void
  /** Background only. SGI is closing or the account signed out. You have 3 seconds to finish up.
   * @see https://steamgameidler.com/docs/plugins/background-scripts#finishing-up */
  on(
    event: 'stopping',
    listener: (event: { reason: 'closing' | 'signed-out' }) => void | Promise<void>,
  ): () => void
  /** Steam's connection dropped, or came back after that. What happened in between isn't sent.
   * @see https://steamgameidler.com/docs/plugins/steam#when-the-connection-drops */
  on(event: 'steam-disconnected' | 'steam-connected', listener: () => void): () => void
  /** Background only. Discord started or closed. Only sent once there's been a status to show.
   * @permission discord-status
   * @since 6.7.1
   * @see https://steamgameidler.com/docs/plugins/discord-status#when-discord-isnt-running */
  on(event: 'discord-connected' | 'discord-disconnected', listener: () => void): () => void
  /** Background only. The user stopped this plugin's games from the Idling page.
   * @see https://steamgameidler.com/docs/plugins/idling#when-the-user-stops-it */
  on(event: 'idle-stopped', listener: () => void): () => void
  /** Background only. Steam sent a notification you chose with `sgi.steam.listen`.
   * @see https://steamgameidler.com/docs/plugins/steam#hearing-from-steam */
  on(
    event: 'steam-notification',
    listener: (event: SteamMessage & { method: string }) => void,
  ): () => void
  /** Background only. Steam sent a message you chose with `sgi.steam.listen`.
   * @see https://steamgameidler.com/docs/plugins/steam#hearing-from-steam */
  on(
    event: 'steam-message',
    listener: (event: SteamMessage & { msgType: number }) => void,
  ): () => void
  /** Background only. A game's servers sent something, and you chose that game with `sgi.steam.listen`.
   * @see https://steamgameidler.com/docs/plugins/steam#game-servers */
  on(
    event: 'steam-game-message',
    listener: (event: SteamMessage & { appId: number; msgType: number }) => void,
  ): () => void
  /** Pages only. The user picked another theme.
   * @see https://steamgameidler.com/docs/plugins/ui#theme-colors */
  on(event: 'theme-changed', listener: (theme: SgiTheme) => void): () => void
  /** Pages only: whatever the background script sent with `sgi.ui.send`.
   * @see https://steamgameidler.com/docs/plugins/background-scripts#talking-to-your-pages */
  on(event: string, listener: (data: any) => void): () => void

  /** Talks to Steam as the signed-in account.
   * @see https://steamgameidler.com/docs/plugins/steam */
  steam: {
    /** Calls a service method, such as 'Player.GetOwnedGames#1'. Changing something with a service that's
     * otherwise read-only needs `steam:<Service>:write`.
     * @permission steam:<Service>
     * @see https://steamgameidler.com/docs/plugins/steam#calling-a-service */
    call(method: string, message?: object | Uint8Array, options?: SteamOptions): Promise<SteamReply>
    /** Sends any other Steam message, by number. For 9330, `steam:Player` is enough.
     * @permission steam-messages
     * @see https://steamgameidler.com/docs/plugins/steam#other-messages */
    send(
      msgType: number,
      message?: object | Uint8Array,
      options?: SteamOptions,
    ): Promise<SteamReply>
    /** Sends a message to a game's servers while it's idling.
     * @permission steam-game-servers
     * @see https://steamgameidler.com/docs/plugins/steam#game-servers */
    sendToGame(
      appId: number,
      msgType: number,
      message?: object | Uint8Array,
      options?: SteamOptions,
    ): Promise<SteamReply>
    /** Chooses what to hear from Steam. Replaces the previous choice. Needs the same permissions as
     * calling those services, `steam-messages` or `steam-game-servers`.
     * @see https://steamgameidler.com/docs/plugins/steam#hearing-from-steam */
    listen(what: {
      /** Such as 'FriendMessagesClient.IncomingMessage#1'. They arrive as `steam-notification`. */
      notifications?: string[]
      /** Message numbers. They arrive as `steam-message`. */
      messages?: number[]
      /** App ids, to hear from those games' servers. They arrive as `steam-game-message`. */
      games?: number[]
    }): Promise<void>
    /** Reads a message that arrived as bytes, such as a game server's. `type` describes it, or is the
     * name of one SGI knows.
     * @see https://steamgameidler.com/docs/plugins/steam#messages-you-hear */
    decode(
      bytes: Uint8Array,
      type: string | SteamField[],
      types?: Record<string, SteamField[]>,
    ): Promise<any>
    /** The other way around: turns an object into bytes.
     * @see https://steamgameidler.com/docs/plugins/steam#messages-you-hear */
    encode(
      message: object,
      type: string | SteamField[],
      types?: Record<string, SteamField[]>,
    ): Promise<Uint8Array>
    /** Like fetch, for Steam's website and Web API, signed in as the user. Anything more than reading
     * needs `steam-web`.
     * @permission steam-web-read
     * @see https://steamgameidler.com/docs/plugins/steam#steams-website */
    fetch(url: string | URL, options?: SgiFetchOptions): Promise<SgiResponse>
    /** Whether the account has a Steam Web API key, never the key itself.
     * @permission steam-web-read */
    apiKey(): Promise<{ exists: boolean; domain: string | null }>
    /** Where the account is signed in.
     * @permission steam-web-read */
    devices(): Promise<SgiDevice[]>
  }

  /** Like the browser's fetch, for the sites in your permissions.
   * @permission net:<host>
   * @see https://steamgameidler.com/docs/plugins/web-requests#fetch */
  fetch(url: string | URL, options?: SgiFetchOptions): Promise<SgiResponse>

  /** The games the user owns.
   * @see https://steamgameidler.com/docs/plugins/steam#the-users-games */
  games: {
    /** The account's games, without hidden ones.
     * @permission steam:Player */
    list(): Promise<{ appId: number; name: string; playtimeMinutes: number; lastPlayed: number }[]>
  }

  /** Idles games for the user.
   * @see https://steamgameidler.com/docs/plugins/idling */
  idle: {
    /** Starts idling a game, or a list of them.
     * @permission idle */
    add(games: SgiIdleGame | SgiIdleGame[]): Promise<SgiIdling>
    /** Stops idling a game, or a list of them.
     * @permission idle */
    remove(appIds: number | number[]): Promise<SgiIdling>
    /** Replaces this plugin's whole list.
     * @permission idle */
    set(games: SgiIdleGame[]): Promise<SgiIdling>
    /** What's idling now. */
    get(): Promise<SgiIdling>
    /** Stops all of this plugin's games.
     * @permission idle */
    stop(): Promise<SgiIdling>
  }

  /** SGI's own features: Card Farming, the Achievement Unlocker and the Automatic Idler.
   * @see https://steamgameidler.com/docs/plugins/sgi-features */
  features: {
    /** What SGI's own features are doing.
     * @permission features */
    get(): Promise<SgiFeatures>
    /** Stops one of them.
     * @permission features */
    stop(feature: keyof SgiFeatures): Promise<void>
    /** The same as the user pressing Start, with the same limits. Fails with the code `needs_cookies` if
     * card farming isn't connected in SGI yet.
     * @permission features-start */
    start(feature: keyof SgiFeatures): Promise<void>
  }

  /** What SGI has done for the account, such as cards dropped and hours idled.
   * @see https://steamgameidler.com/docs/plugins/sgi-features#statistics */
  history: {
    /** What SGI did for the account. `months` goes by the user's clock, such as '2027-01'.
     * @permission features */
    get(): Promise<{ today: SgiCounts; months: Record<string, SgiCounts> }>
  }

  /** Saves your plugin's data between sessions. It's a normal file, so tokens and keys go in
   * `sgi.secrets`.
   * @see https://steamgameidler.com/docs/plugins/settings-and-storage#storage */
  storage: {
    /** Reads something you saved, or `fallback` if there's nothing. */
    get<T = any>(key: string, fallback?: T): Promise<T>
    /** Saves anything that works in JSON. */
    set(key: string, value: unknown): Promise<void>
    /** Deletes something you saved. */
    remove(key: string): Promise<void>
    /** The keys of everything you saved, or only the ones that begin with `prefix`. */
    keys(prefix?: string): Promise<string[]>
  }

  /** The settings from your manifest, with what the user chose.
   * @see https://steamgameidler.com/docs/plugins/settings-and-storage#settings */
  settings: {
    /** One of your plugin's settings. */
    get(key: string): Promise<any>
    /** All of them. */
    all(): Promise<Record<string, any>>
    /** Changes one. */
    set(key: string, value: unknown): Promise<void>
  }

  /** The system's secure storage, for tokens and keys.
   * @permission secrets
   * @see https://steamgameidler.com/docs/plugins/settings-and-storage#secrets */
  secrets: {
    /** Reads a secret, or null if there isn't one. */
    get(key: string): Promise<string | null>
    /** Saves a secret. */
    set(key: string, value: string): Promise<void>
    /** Deletes a secret. */
    remove(key: string): Promise<void>
  }

  /** Files and folders the user picks.
   * @see https://steamgameidler.com/docs/plugins/files-and-notifications#files */
  files: {
    /** Asks the user to pick. Empty if they cancelled. */
    pick(options?: {
      /** Pick a folder instead of a file. */
      folder?: boolean
      /** Let the user pick more than one. */
      multiple?: boolean
      /** Ask to change it too. Without this, `write` and `remove` fail. */
      write?: boolean
      /** Which kinds of file to show, such as ['json', 'txt']. */
      extensions?: string[]
    }): Promise<SgiFile[]>
    /** Everything picked before and not forgotten. */
    picked(): Promise<SgiFile[]>
    /** Lets go of something they picked, so your plugin can't use it any more. */
    forget(file: SgiFile): Promise<void>
    /** What's in a picked folder, or in a folder inside it. */
    list(folder: SgiFile, path?: string): Promise<{ name: string; folder: boolean; size: number }[]>
    /** Reads a file as bytes. `path` is for one inside a picked folder. */
    read(file: SgiFile, path?: string): Promise<Uint8Array>
    /** Reads a file as text. */
    readText(file: SgiFile, path?: string): Promise<string>
    /** Replaces a file's contents. `path` is for one inside a picked folder. It has to be picked with
     * `write: true`. */
    write(file: SgiFile, data: string | Uint8Array | ArrayBuffer, path?: string): Promise<void>
    /** Deletes a file inside a picked folder. It has to be picked with `write: true`. */
    remove(folder: SgiFile, path: string): Promise<void>
    /** Asks where to save. False if the user cancelled. */
    saveAs(name: string, data: string | Uint8Array | ArrayBuffer): Promise<boolean>
  }

  /** A status on the user's Discord profile. It needs a Discord application: yours, as `discordAppId` in the
   * manifest, or the user's own, as the status's `appId`.
   * @permission discord-status
   * @since 6.7.1
   * @see https://steamgameidler.com/docs/plugins/discord-status */
  discord: {
    /** Replaces the previous one, and stays until it's cleared or the plugin stops. Resolves with whether
     * it's showing now. False means Discord isn't running, and SGI shows it once it is. */
    setStatus(status: SgiDiscordStatus): Promise<boolean>
    /** Takes the status down. */
    clearStatus(): Promise<void>
  }

  /** Reads and changes the text on the user's clipboard.
   * @permission clipboard
   * @see https://steamgameidler.com/docs/plugins/files-and-notifications#clipboard */
  clipboard: {
    /** The text on the clipboard. Empty if there isn't any. */
    read(): Promise<string>
    /** Copies text. */
    write(text: string): Promise<void>
  }

  /** Shows a notification, with your plugin's name at the top.
   * @permission notifications
   * @see https://steamgameidler.com/docs/plugins/files-and-notifications#notifications */
  notify(title: string, body?: string): Promise<void>

  /** Opens an https link in the user's browser.
   * @see https://steamgameidler.com/docs/plugins/files-and-notifications#links */
  openLink(url: string | URL): Promise<void>

  /** Background only. Talks to your plugin's pages, and changes how it looks in SGI's sidebar and on the
   * Plugins page.
   * @see https://steamgameidler.com/docs/plugins/background-scripts */
  ui: {
    /** Answers `sgi.background.call(name, data)` from a page. */
    handle(name: string, handler: (data: any) => unknown): void
    /** Sends an event to the plugin's open pages. */
    send(event: string, data?: unknown): Promise<void>
    /** The number beside the plugin in the sidebar. 0 hides it. */
    setBadge(count: number): Promise<void>
    /** The dot that shows it's doing something. */
    setRunning(running: boolean): Promise<void>
    /** One line under the plugin's name on the Plugins page. */
    setStatus(text: string | null): Promise<void>
  }

  /** Background only. A raw connection.
   * @permission net:<host>
   * @see https://steamgameidler.com/docs/plugins/web-requests#raw-connections */
  connect(options: { host: string; port: number; type?: 'tcp' | 'tls' | 'udp' }): Promise<{
    ondata: ((data: Uint8Array) => void) | null
    onclose: ((error?: string) => void) | null
    write(data: string | Uint8Array | ArrayBuffer): Promise<void>
    close(): Promise<void>
  }>

  /** Pages only. Talks to your plugin's background script.
   * @see https://steamgameidler.com/docs/plugins/background-scripts#talking-to-your-pages */
  background: {
    /** Asks the background script, which answers with `sgi.ui.handle`. */
    call<T = any>(name: string, data?: unknown): Promise<T>
  }
  /** Pages only, in SGI's main window. Shows one of SGI's own pages.
   * @see https://steamgameidler.com/docs/plugins/pages#opening-sgis-pages */
  openPage(
    page:
      | 'games'
      | 'idling'
      | 'favorites'
      | 'free-games'
      | 'card-farming'
      | 'achievement-unlocker'
      | 'auto-idle'
      | 'inventory-manager'
      | 'leaderboard',
  ): Promise<void>
  /** Pages only, in SGI's main window. A game's achievements. The account has to have the game.
   * @see https://steamgameidler.com/docs/plugins/pages#opening-sgis-pages */
  openPage(page: 'achievements', options: { appId: number }): Promise<void>
  /** Pages only. A promise that resolves once `sgi.account`, `sgi.theme` and the rest are filled in.
   * @see https://steamgameidler.com/docs/plugins/pages */
  ready: Promise<Sgi>
  /** Pages only. SGI's colors, and whether it's light or dark.
   * @see https://steamgameidler.com/docs/plugins/ui#theme-colors */
  theme: SgiTheme
  /** Pages only. Small windows, each showing one of the plugin's pages.
   * @see https://steamgameidler.com/docs/plugins/pages#small-windows */
  windows: {
    /** Opens one. Opening the same `id` again brings that window to the front. */
    open(options: {
      id: string
      /** The id of a page in the manifest. The first one unless you say. */
      page?: string
      title?: string
      /** 420 unless you say. */
      width?: number
      /** 600 unless you say. */
      height?: number
      /** What the page inside gets as `sgi.window.data`. */
      data?: unknown
    }): Promise<void>
  }
  /** Pages only. The small window this page is in, or null in SGI's main one.
   * @see https://steamgameidler.com/docs/plugins/pages#small-windows */
  window: { id: string; data: any } | null
}

interface SgiTheme {
  scheme: 'light' | 'dark'
  variables: Record<string, string>
}

interface SgiIdleGame {
  appId: number
  name: string
}

interface SgiIdling {
  /** App ids this plugin asked for. */
  mine: number[]
  /** App ids that are idling, for the whole account. */
  idling: number[]
  /** The user is playing on another device, so nothing counts until they stop. */
  paused: boolean
}

interface SgiFeatures {
  cardFarming: {
    running: boolean
    /** Unix milliseconds, 0 if it isn't running. */
    startedAt: number
    cardsDropped: number
    games: { appId: number; name: string; dropsLeft: number }[]
    /** How many more games are in line. */
    waiting: number
  }
  achievementUnlocker: {
    running: boolean
    startedAt: number
    unlocked: number
    games: { appId: number; name: string; achievementsLeft: number }[]
    waiting: number
  }
  autoIdle: { running: boolean; games: number[] }
}

interface SgiActivity {
  /** More can be added, so ignore the ones you don't know. */
  type:
    | 'cards'
    | 'achievements'
    | 'freeGames'
    | 'badges'
    | 'boosters'
    | 'gems'
    | 'itemsListed'
    | 'gamesRotated'
    | (string & {})
  /** Null when it isn't about one game. */
  appId: number | null
  count: number
  /** For `achievements`: their names in Steam's own data. */
  achievementIds?: string[]
}

interface SgiCounts {
  /** Two games idling for an hour count as two hours. */
  idleSeconds: number
  cards: number
  achievements: number
  freeGames: number
  /** Badge levels. */
  badges: number
  boosters: number
  gems: number
  itemsListed: number
}

interface SgiDevice {
  /** Only good for telling devices apart. */
  id: string
  name: string
  /** The one SGI is using. */
  isCurrent: boolean
  /** Unix seconds, 0 if Steam doesn't say. */
  firstSeen: number
  lastSeen: number
  country: string | null
  city: string | null
}

interface SgiDiscordStatus {
  /** Since 6.7.2, and ignored before that. The user's own Discord application, which they enter in your
   * settings. If it's empty or left out, SGI uses the manifest's `discordAppId`, and fails if there's none. */
  appId?: string
  /** 'playing' unless you change it. */
  type?: 'playing' | 'listening' | 'watching' | 'competing'
  /** The first line under your application's name. Cut off after 128 characters, like all text here. */
  details?: string
  /** The second line. */
  state?: string
  /** Shows how long it's been, from a time like `Date.now()`. */
  startedAt?: number
  /** Shows how long is left. */
  endsAt?: number
  /** `image` is the name of a picture you uploaded to your Discord application, or an https link. */
  large?: { image: string; text?: string }
  /** A small round one in the corner of the large one. */
  small?: { image: string; text?: string }
  /** Up to 2. Only other people can see and click them. */
  buttons?: { label: string; url: string }[]
  /** What to show beside the user's name in lists. Your application's name unless you change it. */
  shortText?: 'name' | 'details' | 'state'
}

interface SgiFile {
  id: string
  name: string
  /** It's a folder, not a file. */
  folder: boolean
  /** Your plugin can change it. */
  write: boolean
}

interface SteamMessage {
  /** The message as an object, if SGI has a definition of it. */
  message?: any
  /** The same thing as bytes. */
  body: Uint8Array
}

interface SteamReply extends SteamMessage {
  /** 1 is success. */
  eResult: number
}

/** Such as [1, 'appid', 'uint32'], [2, 'tags', 'repeated string'] or [3, 'item', '.Item']. */
type SteamField = [number: number, name: string, type: string]

interface SteamOptions {
  /** How long to wait for a reply. 10 seconds unless you change it, 2 minutes at most. */
  timeoutMs?: number
  /** False to send without waiting for a reply. */
  awaitReply?: boolean
  /** False for the few old messages that aren't in Steam's newer format (protobuf). */
  isProto?: boolean
  /** What you send, field by field. Only for a message SGI doesn't know. */
  requestType?: SteamField[]
  /** The same for what comes back. */
  replyType?: SteamField[]
  /** Messages those two mention that SGI doesn't know, by name. */
  types?: Record<string, SteamField[]>
}

interface SgiFetchOptions {
  method?: string
  headers?: Record<string, string>
  body?: string | URLSearchParams | Uint8Array | ArrayBuffer
  /** 30 seconds unless you change it, 2 minutes at most. */
  timeoutMs?: number
}

interface SgiResponse {
  /** The status is 200 to 299. */
  ok: boolean
  status: number
  /** Where it ended up, after any redirects. */
  url: string
  headers: Headers
  json(): Promise<any>
  text(): Promise<string>
  bytes(): Promise<Uint8Array>
  arrayBuffer(): Promise<ArrayBuffer>
}
