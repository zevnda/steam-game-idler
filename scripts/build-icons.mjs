// Turns icons/*.svg into the components the app and the website use, see icons/README.md.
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

const byName = (a, b) => a.name.localeCompare(b.name, 'en')
const app = readFolder('app')
const website = readFolder('website')
const brands = readFolder('brands')
const css = readFileSync(join(ICONS, 'icons.css'), 'utf8')
const outputs = {
  'src/shared/icons/index.tsx': file([...app, ...brands].sort(byName)),
  'src/styles/icons.css': css,
  'docs/lib/icons.tsx': file([...app, ...website, ...brands].sort(byName)),
  'docs/app/icons.css': css,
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
