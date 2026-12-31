// Injected into every frame of the main webview (see `lib.rs`'s `build_main_window`), but it only
// does anything inside the one website page the app embeds: the per-release changelog
// (`ChangelogModal.tsx`, served from steamgameidler.com's `docs/app/(embed)/changelog/[slug]`).
//
// Plain `<a target="_blank">` clicks inside a cross-origin iframe never reach WebView2's
// NewWindowRequested event, so `build_main_window`'s browser hand-off never sees them and the
// click silently does nothing. That hit every external link in the changelog (Fumadocs renders
// those as `target="_blank"`). `window.open` called from the same iframe *does* raise that event,
// so this rewrites those anchor clicks into `window.open` calls. A capture-phase listener on
// `window` runs before any of the page's own handlers, and those handlers still run afterwards
// (only the default navigation is stopped).
;(() => {
  if (window.top === window) return

  const { hostname, pathname } = window.location
  const isChangelog =
    (hostname === 'steamgameidler.com' || hostname === 'www.steamgameidler.com') &&
    pathname.startsWith('/changelog/')
  if (!isChangelog) return

  window.addEventListener(
    'click',
    event => {
      if (!event.isTrusted || event.defaultPrevented || event.button !== 0) return

      const anchor = event.composedPath().find(node => node instanceof HTMLAnchorElement)
      if (!anchor) return

      let url
      try {
        url = new URL(anchor.href)
      } catch {
        return
      }
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return

      // The changelog page is a fixed embed, so every link leaves it - including internal ones
      // (`/docs/...`, rendered as same-tab Next links), which would otherwise load the whole docs
      // site inside the modal's iframe. Same-page fragment links (heading anchors) are the one
      // exception and stay in place.
      const isSamePageFragment =
        url.hash !== '' &&
        url.origin === window.location.origin &&
        url.pathname === pathname &&
        url.search === window.location.search
      if (isSamePageFragment) return

      event.preventDefault()
      window.open(url.href, '_blank')
    },
    true,
  )
})()
