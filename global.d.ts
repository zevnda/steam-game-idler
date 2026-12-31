declare module '*.css'
interface Window {
  // Which OS this is, from `os_script` in src-tauri/src/platform.rs. Missing in an ordinary browser.
  __SGI_OS__?: 'windows' | 'linux' | 'macos'
}
