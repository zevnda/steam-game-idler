// Injected into every frame of every window, ahead of the frame's own scripts. Takes away the channel
// the app's commands travel over from any page that isn't the app's own: a plugin's, or a website shown
// inside the app.
//
// WebKit (Linux and macOS) gives that channel to every frame, and tells the app only which window a
// message came from, not which frame. Without this, the one thing between a plugin and every command
// would be not knowing the key Tauri expects with each. On Windows only the window's own page has it,
// so there's nothing to take away.
;(() => {
  if (window.top === window) return
  const { webkit } = window
  const channel = webkit?.messageHandlers?.ipc
  // `window.webkit` itself can't be replaced, so this empties what's behind it. On the prototypes and for
  // good, so the page can't dig it back up. A frame it makes inside itself gets this script too.
  const lock = (object, name, value) =>
    Object.defineProperty(Object.getPrototypeOf(object), name, {
      value,
      writable: false,
      configurable: false,
    })
  if (channel) lock(channel, 'postMessage', () => {})
  if (webkit) lock(webkit, 'messageHandlers', undefined)
})()
