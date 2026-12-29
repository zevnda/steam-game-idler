/* eslint-disable no-sync -- only used by a script, with nothing else to do meanwhile */
/**
 * The page listing everything `sgi` can do, from the types plugin developers get (`js/sgi.d.ts`).
 *
 * Also checks those types against the app's own code. They're what developers were promised, and plugins
 * already installed depend on them, so a call that's gone, renamed or never described stops here.
 */
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import ts from 'typescript'

const DOCS = 'https://steamgameidler.com/docs/plugins/'
/** The version plugins came out in, for everything without an `@since`. */
const FIRST = '6.7.0'

const dedent = (code, by) => code.replaceAll(`\n${' '.repeat(by)}`, '\n')

function readTypes(app) {
  const text = fs.readFileSync(path.join(app, 'js/sgi.d.ts'), 'utf8').replaceAll('\r\n', '\n')
  const source = ts.createSourceFile('sgi.d.ts', text, ts.ScriptTarget.Latest, true)
  const declared = source.statements.filter(
    node => ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node),
  )

  const describe = (node, inherited = {}) => {
    const tags = Object.fromEntries(
      ts.getJSDocTags(node).map(tag => [
        tag.tagName.text,
        // TypeScript reads the "https" of a `@see` as a name, so its text comes from the file.
        text
          .slice(tag.tagName.end, tag.end)
          .replace(/\*\/$/, '')
          .replace(/\s*\n\s*\*\s*/g, ' ')
          .trim(),
      ]),
    )
    const about = ts.getTextOfJSDocComment(node.jsDoc?.at(-1)?.comment) ?? ''
    return { ...inherited, ...tags, about: about.replace(/\s+/g, ' ').trim() }
  }

  const entries = []
  const read = (members, group, inherited) => {
    for (const node of members) {
      const name = node.name.getText()
      const told = describe(node, inherited)
      const isGroup =
        ts.isPropertySignature(node) &&
        ts.isTypeLiteralNode(node.type) &&
        node.type.members.some(ts.isMethodSignature)
      if (isGroup) {
        const { about, ...tags } = told
        entries.push({ kind: 'group', name, about, see: told.see })
        read(node.type.members, name, tags)
        continue
      }
      const events =
        !group && name === 'on'
          ? [...node.parameters[0].type.getText().matchAll(/'([\w-]+)'/g)].map(([, event]) => event)
          : null
      entries.push({
        ...told,
        kind: events ? 'event' : ts.isMethodSignature(node) ? 'call' : 'value',
        name: group ? `${group}.${name}` : name,
        group,
        events,
        parameters: node.parameters?.map(({ name }) => name.getText()) ?? [],
        code: dedent(node.getText(), group ? 4 : 2),
      })
    }
  }
  const sgi = declared.find(node => node.name.text === 'Sgi')
  read(sgi.members, null, {})
  return { entries, types: declared.filter(node => node !== sgi) }
}

/** What isn't as it should be, as text. */
function problemsWith({ entries }, app, pages) {
  const problems = []
  const js = file => fs.readFileSync(path.join(app, 'js', file), 'utf8')

  // Runs both wrappers with a stand-in for everything around them, which is anything it's asked to be.
  const anything = new Proxy(function () {}, {
    get: (_, key) => (key === Symbol.toPrimitive ? () => '' : anything),
    apply: () => anything,
    construct: () => anything,
    set: () => true,
  })
  const run = (file, globals) => {
    const context = vm.createContext(globals)
    vm.runInContext(`${js('sdk.js')}\n${js(file)}`, context)
    return context.sgi
  }
  const host = { info: '{}', log() {}, call() {}, random: () => new ArrayBuffer(16) }
  const page = {
    document: anything,
    addEventListener() {},
    Element: class {},
    HTMLElement: class {},
    console,
  }
  page.window = page
  const found = {
    'background script': run('background.js', { __host: host }),
    'page': run('page.js', page),
  }

  const calls = new Set(entries.filter(({ kind }) => kind === 'call').map(({ name }) => name))
  const at = (sgi, name) => name.split('.').reduce((value, key) => value?.[key], sgi)
  for (const { name, about, group } of entries.filter(({ kind }) => kind === 'call')) {
    const told = `${entries.find(entry => entry.kind === 'group' && entry.name === group)?.about} ${about}`
    const missing = Object.keys(found).filter(
      side =>
        !told.includes(side === 'page' ? 'Background only' : 'Pages only') &&
        typeof at(found[side], name) !== 'function',
    )
    if (missing.length > 0)
      problems.push(`sgi.${name} is in sgi.d.ts, but isn't there in a ${missing.join(' or a ')}`)
  }
  for (const sgi of Object.values(found)) {
    for (const [name, value] of Object.entries(Object.getOwnPropertyDescriptors(sgi))) {
      const inside = value.value && typeof value.value === 'object' ? Object.keys(value.value) : []
      const names = typeof value.value === 'function' ? [name] : inside.map(key => `${name}.${key}`)
      for (const call of names)
        if (call !== 'on' && !calls.has(call)) problems.push(`sgi.${call} isn't in sgi.d.ts`)
    }
  }
  // The other half of each call, which checks its permission.
  const rust = ['api.rs', 'commands.rs']
    .map(file => fs.readFileSync(path.join(app, file), 'utf8'))
    .join('\n')
  const asked = ['sdk.js', 'page.js', 'background.js'].flatMap(file =>
    [...js(file).matchAll(/(?:\bcall\(|fetchWith\(|method: )\s*'([a-z]+(?:\.\w+)?)'/gi)].map(
      ([, name]) => name,
    ),
  )
  for (const name of new Set(asked))
    if (!rust.includes(`"${name}"`)) problems.push(`nothing in api.rs answers "${name}"`)

  for (const { name, kind, about, see } of entries) {
    if (kind !== 'group' && !about) problems.push(`sgi.${name} has no description in sgi.d.ts`)
    if (!see) continue
    const [file, anchor] = see.replace(DOCS, '').split('#')
    const guide = path.join(pages, `${file}.mdx`)
    const headings = fs.existsSync(guide)
      ? [...fs.readFileSync(guide, 'utf8').matchAll(/^#+ (.+?)\r?$/gm)].map(([, text]) =>
          slug(text),
        )
      : null
    if (!headings || (anchor && !headings.includes(anchor)))
      problems.push(`sgi.${name} links to ${see}, which doesn't exist`)
  }
  return problems
}

const slug = text =>
  text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')

export function sgiApiPage({ app, pages }) {
  const read = readTypes(app)
  const problems = problemsWith(read, app, pages)
  const { entries, types } = read

  // `<Service>` would be read as a component outside of code, and a | would end the cell.
  const cell = text => (text ?? '').replaceAll('|', '\\|')
  const permission = ({ permission: needed }) => (needed ? `\`${needed}\`` : '')
  const guide = see => (see ? `[Guide](${see.replace('https://steamgameidler.com', '')})` : '')
  const row = entry => {
    const shown = `\`sgi.${entry.name}${entry.kind === 'call' ? `(${entry.parameters.join(', ')})` : ''}\``
    return `| ${shown} | ${cell(entry.about)} | ${permission(entry)} | ${entry.since ?? FIRST} |`
  }
  const table = list => `| Call | What it does | Permission | Since |
|---|---|---|---|
${list.map(row).join('\n')}`
  const code = list => `\`\`\`ts\n${list.map(entry => entry.code).join('\n')}\n\`\`\``

  const alone = kind => entries.filter(entry => entry.kind === kind && !entry.group)
  const group = ({ name, about, see }) => {
    const inside = entries.filter(entry => entry.group === name)
    const intro = [about, see && `See the ${guide(see).replace('[Guide]', '[guide]')}.`]
    return `## sgi.${name}

${intro.filter(Boolean).join(' ')}

${table(inside)}

${code(inside)}
`
  }
  const withGuide = entry => ({ ...entry, about: `${entry.about} ${guide(entry.see)}`.trim() })
  const events = alone('event').map(entry => {
    const names = entry.events.length
      ? entry.events.map(name => `\`${name}\``).join(', ')
      : 'Your own'
    return `| ${names} | ${cell(withGuide(entry).about)} | ${permission(entry)} | ${entry.since ?? FIRST} |`
  })

  const text = `---
title: Plugin API
seoTitle: 'Plugin API Reference - Steam Game Idler'
description: Every call and event a Steam Game Idler plugin can use, with its permission, types and the version that added it.
icon: Book
---

{/* Written by docs/scripts/plugin-reference.mjs from src-tauri/src/plugins/js/sgi.d.ts. Change that, not this file. */}

# Plugin API

Everything \`sgi\` can do, in one place. The guides explain each part with examples. For Steam's own services, see the [Steam API](/docs/plugins/steam-api).

* **Permission** is what your [manifest](/docs/plugins/permissions) needs for it. Empty means it needs none
* **Since** is the version of SGI that added it, for your [\`minAppVersion\`](/docs/plugins/api-versions)
* It all works in background scripts and pages, unless it says otherwise

The starter projects have the same list as \`sgi.d.ts\`, so your editor can suggest and explain all of this while you type.

## General

${table([...alone('call'), ...alone('value')].map(withGuide))}

${code([...alone('call'), ...alone('value')])}

## Events

Listen with \`sgi.on(event, listener)\`. It returns a function that stops listening.

| Event | When | Permission | Since |
|---|---|---|---|
${events.join('\n')}

${code(alone('event'))}

${entries
  .filter(({ kind }) => kind === 'group')
  .map(group)
  .join('\n')}
## Types

What the calls above take and give back.

${types.map(node => `### ${node.name.text}\n\n\`\`\`ts\n${node.getText()}\n\`\`\`\n`).join('\n')}`
  return { text, problems }
}
