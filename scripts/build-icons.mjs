// Turns icons/*.svg into the components the app and the website use, and into CSS classes for plugins, see
// icons/README.md.
//
//   pnpm icons           writes them
//   pnpm icons --check   only fails if they don't match the SVG files (CI)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import prettier from 'prettier'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const ICONS = join(ROOT, 'icons')

const problems = []

const componentName = name =>
  `${name.replace(/(^|-)([a-z0-9])/g, (_, _dash, letter) => letter.toUpperCase())}Icon`

const readFolder = folder =>
  readdirSync(join(ICONS, folder))
    .filter(file => file.endsWith('.svg'))
    .map(file => {
      const name = file.slice(0, -'.svg'.length)
      const source = readFileSync(join(ICONS, folder, file), 'utf8')
      const [, attributes, content] = source.match(/<svg([^>]*)>([\s\S]*)<\/svg>/) ?? []
      const report = problem => problems.push(`icons/${folder}/${file}: ${problem}`)
      if (content === undefined) {
        report('not an SVG')
        return null
      }
      if (!attributes.includes('viewBox="0 0 24 24"')) report('the viewBox has to be 0 0 24 24')
      const colours = content
        .replace(/<mask[\s\S]*?<\/mask>/g, '')
        .match(/#[0-9a-f]{3,8}|rgba?\(/gi)
      if (colours) report(`only currentColor outside a mask, not ${colours[0]}`)
      if (/class="(?!back")[^"]*"[^>]*transform=/.test(content)) {
        report('something that moves has a transform, put that in a group inside it')
      }
      return {
        name,
        moves: attributes.match(/class="([^"]*)"/)?.[1] ?? '',
        content: content.trim(),
      }
    })
    .filter(Boolean)

const toJsx = content =>
  content
    .replace(/class="([^"]*)"/g, (_, names) => {
      return `className='${names
        .split(' ')
        .map(name => `sgi-${name}`)
        .join(' ')}'`
    })
    .replace(/id="cut"/g, 'id={id}')
    .replace(/mask="url\(#cut\)"/g, 'mask={`url(#${id})`}')
    .replace(/\b(fill|stroke)-([a-z])([a-z]+)=/g, (_, start, letter, rest) => {
      return `${start}${letter.toUpperCase()}${rest}=`
    })

const component = ({ name, moves, content }) => {
  const isAlone = (content.match(/<\w/g) ?? []).length === 1
  const jsx = isAlone ? toJsx(content) : `<>${toJsx(content)}</>`
  const classes = [
    `sgi-icon--${name}`,
    ...moves
      .split(' ')
      .filter(Boolean)
      .map(move => `sgi-${move}`),
  ]
  return `export const ${componentName(name)} = /* @__PURE__ */ createIcon('${classes.join(' ')}', ${content.includes('id="cut"') ? 'id' : '()'} => (${jsx}))`
}

const file = icons => `/* eslint-disable */
// Made from icons/*.svg by \`pnpm icons\`. Change those instead, see icons/README.md.
import type { ComponentType, ReactNode, SVGProps } from 'react'
import { useId } from 'react'

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'fontSize' | 'ref'> {
  // The size of the text around it if left out. A size in \`className\` wins over it.
  fontSize?: number | string
}

// For lists of icons
export type AppIcon = ComponentType<IconProps>

const createIcon = (classes: string, draw: (id: string) => ReactNode) => {
  const Icon = ({ fontSize = '1em', className = '', ...props }: IconProps) => {
    // A mask needs an id that's unique on the page
    const id = useId()
    return (
      <svg
        aria-hidden={props['aria-label'] ? undefined : true}
        fill='currentColor'
        height={fontSize}
        viewBox='0 0 24 24'
        width={fontSize}
        {...props}
        className={\`sgi-icon \${classes} \${className}\`}
      >
        {draw(id)}
      </svg>
    )
  }
  return Icon
}

${icons.map(component).join('\n\n')}
`

// Plugins get the icons as CSS classes, which work in any framework. Their pages can't load an SVG's parts from another
// file, so each icon is a mask over the text colour, with the part behind it see-through.
const MOVES = [
  [/\b(spin|turn)\b/, 'rotate: 45deg'],
  [/\bunwind\b/, 'rotate: -45deg'],
  [/\btilt\b/, 'rotate: 8deg'],
  [/\bnudge\b/, 'translate: 1.5px 0'],
  [/\bdrop\b/, 'translate: 0 1.5px'],
  [/\brise\b/, 'translate: 0 -1.5px'],
  [/\b(rumble|ring|swing|shackle|wave|beat)\b/, 'animation: sgi-shake 0.5s ease-in-out'],
  [/\w/, 'animation: sgi-hop 0.45s ease-out'],
]

const moveOf = ({ moves, content }) => {
  const parts = [...content.matchAll(/class="([^"]*)"/g)].map(([, names]) => names)
  const all = [moves, ...parts].join(' ').replace(/\bback\b/g, '')
  return MOVES.find(([pattern]) => pattern.test(all))?.[1]
}

const dataUri = ({ content }) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${content}</svg>`
    .replace(/class="([^"]*)"/g, (_, names) => (/\bback\b/.test(names) ? 'opacity=".55"' : ''))
    .replaceAll('currentColor', '#000')
    .replace(/\s+/g, ' ')
    .replace(/> </g, '><')
    .replace(/ (\/?>)/g, '$1')
    .replaceAll('"', "'")
  return `url("data:image/svg+xml,${svg.replace(/[%#<>]/g, encodeURIComponent)}")`
}

const pluginCss = icons => {
  const any = ":is([class^='sgi-icon-'], [class*=' sgi-icon-'])"
  const movers = new Map()
  for (const [name, icon] of icons) {
    const move = moveOf(icon)
    if (move) movers.set(move, [...(movers.get(move) ?? []), `.sgi-icon-${name}`])
  }
  return `/* SGI's icons, as <i class="sgi-icon-trophy"></i>. Part of /sgi.css, after kit.css. As big as the text around them, and
   in its colour. \`sgi-still\` on one, or on anything around it, stops it moving on hover. The names are public too, so add to them but don't rename or remove any.
   Made from icons/*.svg by \`pnpm icons\`. Change those instead, see icons/README.md. */
${any} {
  display: inline-block;
  width: 1em;
  height: 1em;
  flex-shrink: 0;
  background: currentColor;
  forced-color-adjust: none;
  mask: var(--sgi-icon) center / contain no-repeat;
  vertical-align: -0.125em;
}
.sgi-button ${any} {
  width: 18px;
  height: 18px;
}
@media (prefers-reduced-motion: no-preference) {
  ${any} {
    transition:
      rotate 0.4s cubic-bezier(0.3, 1.3, 0.5, 1),
      translate 0.4s cubic-bezier(0.3, 1.3, 0.5, 1);
  }
  ${[...movers].map(([move, names]) => `:is(a, button):not(:disabled):hover > :is(${names.join(', ')}):not(.sgi-still, .sgi-still *) { ${move}; }`).join('\n')}
}
@keyframes sgi-hop {
  35% { transform: translateY(-2px); }
  75% { transform: scale(1.02, 0.97); }
}
@keyframes sgi-shake {
  25% { transform: rotate(-7deg); }
  60% { transform: rotate(5deg); }
  85% { transform: rotate(-2deg); }
}
${icons.map(([name, icon]) => `.sgi-icon-${name} { --sgi-icon: ${dataUri(icon)}; }`).join('\n')}
`
}

const pluginNames = icons => {
  const components = [...new Set(icons.map(([, { name }]) => componentName(name)))].sort()
  return `// Made from icons/plugins.json by \`pnpm icons\`. Change that instead, see icons/README.md.
import type { AppIcon } from './icons'
import { ${components.join(', ')} } from './icons'

/** What plugins can use as \`sgi-icon-<name>\`. */
export const PLUGIN_ICONS: Record<string, AppIcon> = {
${icons.map(([name, icon]) => `'${name}': ${componentName(icon.name)},`).join('\n')}
}
`
}

const byName = (a, b) => a.name.localeCompare(b.name, 'en')
const app = readFolder('app')
const website = readFolder('website')
const brands = readFolder('brands')
const css = readFileSync(join(ICONS, 'icons.css'), 'utf8')
const all = [...app, ...website, ...brands]
const pluginIcons = Object.entries(JSON.parse(readFileSync(join(ICONS, 'plugins.json'), 'utf8')))
  .map(([name, file]) => {
    const icon = all.find(other => other.name === file)
    if (!icon) problems.push(`icons/plugins.json: there's no ${file}.svg for "${name}"`)
    return [name, icon]
  })
  .filter(([, icon]) => icon)
const outputs = {
  'src/shared/icons/index.tsx': file([...app, ...brands].sort(byName)),
  'src/styles/icons.css': css,
  'docs/lib/icons.tsx': file([...app, ...website, ...brands].sort(byName)),
  'docs/app/icons.css': css,
  'src-tauri/src/plugins/js/icons.css': pluginCss(pluginIcons),
  'docs/lib/pluginIcons.ts': pluginNames(pluginIcons),
}

if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}

const isCheck = process.argv.includes('--check')
const outdated = []
for (const [path, content] of Object.entries(outputs)) {
  const target = join(ROOT, path)
  const options = await prettier.resolveConfig(target)
  const formatted = await prettier.format(content, { ...options, filepath: target })
  let current = ''
  try {
    current = readFileSync(target, 'utf8').replaceAll('\r\n', '\n')
  } catch {
    // Not made yet
  }
  if (current === formatted) continue
  if (isCheck) outdated.push(relative(ROOT, target))
  else writeFileSync(target, formatted)
}

if (outdated.length > 0) {
  console.error(`Out of date, run "pnpm icons":\n${outdated.join('\n')}`)
  process.exit(1)
}
// eslint-disable-next-line no-console
console.log(`${app.length + website.length + brands.length} icons`)
