export interface FontFile {
  family: string
  weight: string
  style: string
  data: ArrayBuffer
}

const loaded = new Map<string, Promise<FontFile[]>>()

// The files behind the app's current font, for a plugin's page to use: it runs apart from the app and
// can't load them itself. next/font splits a font by alphabet, and only the Latin part is bundled
// here (see font.ts), so that's all there is to send.
export function loadAppFont() {
  const families = getComputedStyle(document.documentElement).getPropertyValue('--font-sans')
  const family = families
    .split(',')[0]
    .trim()
    .replace(/^['"]|['"]$/g, '')
  let files = loaded.get(family)
  if (!files) {
    files = readFont(family)
    loaded.set(family, files)
    // Not remembered, so the next page tries again.
    files.catch(() => loaded.delete(family))
  }
  return files
}

// Empty for a stylesheet from another site (the help desk widget's), which can't be read.
function rulesOf(sheet: CSSStyleSheet) {
  try {
    return [...sheet.cssRules]
  } catch {
    return []
  }
}

async function readFont(family: string) {
  const files: Promise<FontFile>[] = []
  for (const sheet of document.styleSheets) {
    for (const rule of rulesOf(sheet)) {
      if (!(rule instanceof CSSFontFaceRule)) continue
      const name = rule.style.getPropertyValue('font-family').replace(/^['"]|['"]$/g, '')
      const range = rule.style.getPropertyValue('unicode-range').toUpperCase()
      const address = /url\(["']?([^"')]+)/.exec(rule.style.getPropertyValue('src'))?.[1]
      const isLatin = !range || /U\+0(000)?(-|0)/.test(range)
      if (name !== family || !address || !isLatin) continue
      const url = new URL(address, sheet.href ?? document.baseURI)
      files.push(
        fetch(url)
          .then(response => response.arrayBuffer())
          .then(data => ({
            family,
            weight: rule.style.getPropertyValue('font-weight') || '400',
            style: rule.style.getPropertyValue('font-style') || 'normal',
            data,
          })),
      )
    }
  }
  return Promise.all(files)
}
