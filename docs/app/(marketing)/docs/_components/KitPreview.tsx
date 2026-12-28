'use client'

import { useEffect, useRef, useState } from 'react'
import { KIT_EXAMPLES } from './kitExamples'
import { DynamicCodeBlock } from 'fumadocs-ui/components/dynamic-codeblock'
import { ChevronDownIcon, MoonIcon, SunIcon } from '@/lib/icons'

// The app's own colors, from its two kinds of theme: src/shared/theme/ (the default) and HeroUI's
// stock light one. What a plugin's page gets as CSS variables (PluginFrame.tsx).
const THEMES = {
  Dark: `color-scheme: dark; --accent: oklch(0.63 0.15 254); --accent-foreground: #fcfcfc; --background: #0b0c0e;
    --foreground: #fcfcfc; --muted: oklch(70.5% 0.015 286.067); --surface: #16171b; --surface-hover: #1c1d21;
    --overlay: #131418; --default: #212328; --default-hover: #35373c; --surface-secondary: #212328;
    --surface-tertiary: #2c2e34; --separator: #17181c; --border: #1b1c20; --field-background: #212328;
    --success: oklch(0.7329 0.1935 150.81); --warning: oklch(0.8203 0.1388 76.34); --danger: oklch(0.594 0.1967 24.63);`,
  Light: `color-scheme: light; --accent: oklch(0.6204 0.195 253.83); --accent-foreground: #fcfcfc; --background: #f5f5f5;
    --foreground: #18181b; --muted: oklch(0.5517 0.0138 285.94); --surface: #ffffff; --surface-hover: #f4f4f5;
    --overlay: #ffffff; --default: #ebebec; --default-hover: #dededf; --surface-secondary: #efeff0;
    --surface-tertiary: #dcdcde; --separator: #e4e4e7; --border: #dedee0; --field-background: #ebebec;
    --success: oklch(0.63 0.17 150.81); --warning: oklch(0.65 0.15 65); --danger: oklch(0.6532 0.2328 25.74);`,
}
type Theme = keyof typeof THEMES

// For something small. (`#_` matches nothing: it only makes this outrank sgi.css's own rule.) Only here, not in the code shown: where it goes on a page is up to its developer.
const CENTERED = `.sgi-page { min-height: 100vh; box-sizing: border-box; align-items: center; justify-content: center }
main.sgi-page > :not(dialog, #_) { align-self: center }`

const pageOf = (code: string, theme: Theme, isCentered: boolean) => `<!doctype html><html><head>
<link rel="stylesheet" href="/plugins/sgi.css">
<style>:root { ${THEMES[theme]} --font-sans: Inter; } html { background: var(--background); color: var(--foreground) }
body { margin: 0 }
.sgi-page { max-width: 608px; padding: 48px 24px }
${isCentered ? CENTERED : ''}</style></head>
<body>${code.startsWith('<main') ? code : `<main class="sgi-page">${code}</main>`}
<script>
  // Measured when asked too: a frame that's out of view isn't laid out, so the observer stays quiet.
  const main = document.querySelector('main')
  const tell = () => parent.postMessage({ kitPreview: main.offsetHeight }, '*')
  new ResizeObserver(tell).observe(main)
  addEventListener('message', tell)
  addEventListener('load', tell)
</script>
</body></html>`

interface KitPreviewProps {
  /** The HTML a developer would write, shown and run as it is. */
  example: keyof typeof KIT_EXAMPLES
  /** Room for something that opens over the page, like a dialog. */
  minHeight?: number
  isCentered?: boolean
}

/**
 * Some of `sgi.css`, working, above the code for it, which starts folded if it's long (with CSS, so
 * it's in the page for search and agents either way). Styled in globals.css, `.kit-preview`. In a frame with only that stylesheet, so nothing
 * of the website's reaches it and it looks as it would in the app. `public/plugins/sgi.css` is a copy
 * of the app's own (scripts/plugin-reference.mjs).
 */
export default function KitPreview({
  example,
  minHeight = 0,
  isCentered = false,
}: KitPreviewProps) {
  const [theme, setTheme] = useState<Theme>('Dark')
  const [height, setHeight] = useState(120)
  const [isOpen, setIsOpen] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)
  const text = KIT_EXAMPLES[example]
  // Shorter ones are shown whole: folding them would hide less than the button takes up.
  const isLong = text.split('\n').length > 6
  const other: Theme = theme === 'Dark' ? 'Light' : 'Dark'

  useEffect(() => {
    const listen = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return
      if (typeof event.data?.kitPreview === 'number') setHeight(event.data.kitPreview)
    }
    addEventListener('message', listen)
    // It may have loaded, and said so, before this page was ready to listen.
    frame.current?.contentWindow?.postMessage('measure', '*')
    return () => removeEventListener('message', listen)
  }, [])

  return (
    <div className='kit-preview not-prose'>
      <div className='kit-preview__stage'>
        <iframe
          ref={frame}
          className='block w-full'
          sandbox='allow-scripts allow-forms'
          srcDoc={pageOf(text, theme, isCentered)}
          style={{ height: Math.max(height, minHeight) }}
          title='Preview'
          onLoad={() => frame.current?.contentWindow?.postMessage('measure', '*')}
        />
        <button
          type='button'
          className='kit-preview__theme'
          data-theme={theme}
          aria-label={`Show in ${other === 'Light' ? 'a light' : 'a dark'} theme`}
          title={`Show in ${other === 'Light' ? 'a light' : 'a dark'} theme`}
          onClick={() => setTheme(other)}
        >
          {other === 'Light' ? <SunIcon aria-hidden /> : <MoonIcon aria-hidden />}
        </button>
      </div>
      <div className='kit-preview__code' data-folded={isLong && !isOpen}>
        <DynamicCodeBlock code={text} codeblock={{ 'data-line-numbers': true }} lang='html' />
        {isLong && (
          <button
            type='button'
            aria-expanded={isOpen}
            className='kit-preview__toggle'
            onClick={() => setIsOpen(open => !open)}
          >
            {isOpen ? 'Hide code' : 'View code'}
            <ChevronDownIcon aria-hidden />
          </button>
        )}
      </div>
    </div>
  )
}
