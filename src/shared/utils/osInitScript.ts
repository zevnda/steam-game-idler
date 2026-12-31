// Runs before the page is drawn, for the OS-specific CSS in globals.css: the macOS traffic-light
// keep-out area, and hiding our own window buttons there. React only takes over a moment later (see
// usePlatform.ts), and until then the exported HTML would show Windows' title bar on a Mac.
export const buildOsInitScript = () =>
  'if (window.__SGI_OS__) document.documentElement.dataset.os = window.__SGI_OS__'
