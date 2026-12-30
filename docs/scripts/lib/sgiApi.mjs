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
import { SGI_EXAMPLES } from './sgiExamples.mjs'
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

/** The section an event is about, so its page can mention it. */
const sectionOf = event =>
  ({ activity: 'features', settings: 'settings' })[event.split('-')[0]] ?? event.split('-')[0]

const ONLY = /^(Background only|Pages only, in SGI's main window|Pages only)[.:] ?/
const capital = text => text.charAt(0).toUpperCase() + text.slice(1)

/** Every page of the Plugin API, by file name, and what doesn't match the app. */
export function sgiApiPages({ app, pages }) {
  const read = readTypes(app)
  const problems = problemsWith(read, app, pages)
  const { entries, types } = read
  const groups = entries.filter(({ kind }) => kind === 'group')
  const alone = kind => entries.filter(entry => entry.kind === kind && !entry.group)

  const cell = text => (text ?? '').replaceAll('|', '\\|')
  const link = see => see.replace('https://steamgameidler.com', '')
  const short = entry => `sgi.${entry.name}${entry.kind === 'call' ? '()' : ''}`
  const anchor = entry => {
    const own = entry.name.split('.').pop()
    const twins = entries.filter(({ kind, name }) => kind === entry.kind && name === entry.name)
    return twins.indexOf(entry) > 0 ? `${own}-${twins.indexOf(entry) + 1}` : own
  }

  /** What it needs, in one line under its heading. */
  const needs = ({ permission, since, about, see }) =>
    [
      permission && `**Permission:** \`${permission}\``,
      ONLY.test(about) && `**${about.match(ONLY)[1]}**`,
      `**Since:** ${since ?? FIRST}`,
      see && `[Guide](${link(see)})`,
    ]
      .filter(Boolean)
      .join(' · ')
  const aboutOf = ({ about }) => capital(about.replace(ONLY, ''))
  const section = (entry, group) => `## ${short(entry)} [#${anchor(entry)}]

${aboutOf(entry)}

${needs(entry.see === group?.see ? { ...entry, see: null } : entry)}

\`\`\`ts
${entry.code}
\`\`\`
`

  /** The types a page's code mentions, and the ones those mention. */
  const typesIn = list => {
    const found = new Set()
    const look = code => {
      for (const node of types)
        if (!found.has(node) && new RegExp(`\\b${node.name.text}\\b`).test(code)) {
          found.add(node)
          look(node.getText())
        }
    }
    for (const { code } of list) look(code)
    if (found.size === 0) return ''
    return `
## Types

${types
  .filter(node => found.has(node))
  .map(node => `### ${node.name.text}\n\n\`\`\`ts\n${node.getText()}\n\`\`\`\n`)
  .join('\n')}`
  }

  const example = name => {
    if (!SGI_EXAMPLES[name]) problems.push(`sgiExamples.mjs has no example for ${name}`)
    return `\`\`\`js\n${SGI_EXAMPLES[name]}\n\`\`\`\n\n`
  }

  const page = ({ title, heading = title, description, body }) => `---
title: ${title}
seoTitle: '${title} - Steam Game Idler Plugin API'
description: ${JSON.stringify(description.replaceAll('`', ''))}
noindex: true
---

{/* Written by docs/scripts/plugin-reference.mjs from src-tauri/src/plugins/js/sgi.d.ts. Change that, not this file. */}

# ${heading}

${body.trim()}
`

  const eventName = event => (event.events.length ? event.events.join(', ') : 'Your own events')
  const eventAnchor = event => event.events[0] ?? 'your-own'

  const groupPage = group => {
    const inside = entries.filter(entry => entry.group === group.name)
    const events = alone('event').filter(
      ({ events }) => events[0] && sectionOf(events[0]) === group.name,
    )
    const only = group.about.match(ONLY)?.[1]
    return page({
      title: `sgi.${group.name}`,
      description: aboutOf(group),
      body: `${aboutOf(group)}${only ? ` **${only}.**` : ''} For how to use it, read the [guide](${link(group.see)}).

${example(group.name)}${inside.map(entry => section(entry, group)).join('\n')}${
        events.length > 0
          ? `
## Events

| Event | When |
|---|---|
${events.map(event => `| [${event.events.map(name => `\`${name}\``).join(', ')}](/docs/plugins/api/events#${eventAnchor(event)}) | ${cell(aboutOf(event))} |`).join('\n')}
`
          : ''
      }${typesIn(inside)}`,
    })
  }

  const general = [...alone('call'), ...alone('value')]
  const index = `---
title: Plugin API
seoTitle: 'Plugin API Reference - Steam Game Idler'
description: Every call and event a Steam Game Idler plugin can use, with its permission, types and the version that added it.
icon: Book
---

{/* Written by docs/scripts/plugin-reference.mjs from src-tauri/src/plugins/js/sgi.d.ts. Change that, not this file. */}

# Plugin API

Everything the \`sgi\` object can do. The guides explain each part with examples. For Steam's own services, see the [Steam API](/docs/plugins/steam-api).

## Sections

| Section | What it's for |
|---|---|
| [General](/docs/plugins/api/general) | Web requests, notifications, links, and information about SGI and the account |
| [Events](/docs/plugins/api/events) | Hearing when something happens, with \`sgi.on\` |
${groups.map(group => `| [\`sgi.${group.name}\`](/docs/plugins/api/${group.name}) | ${cell(aboutOf(group))}${ONLY.test(group.about) ? ` **${group.about.match(ONLY)[1]}**` : ''} |`).join('\n')}

## Reading These Pages

* **Permission** is what your [manifest](/docs/plugins/permissions) needs for it. If there isn't one, it needs none
* **Since** is the version of SGI that added it. Set your [\`minAppVersion\`](/docs/plugins/api-versions) to the highest one you use. For example, if your plugin uses something from 6.7.0 and something from 6.7.1, set it to \`6.7.1\`
* It all works in background scripts and pages, unless it says **Background only** or **Pages only**

The starter projects have the same list as \`sgi.d.ts\`, so your editor can suggest and explain all of this while you type. [Get the newest one](/docs/plugins/quick-start#updating-the-types) after an SGI update.

## When Something Fails

A call that fails throws an error. Its \`message\` says what went wrong, and its \`code\` is one you can check for:

\`\`\`js
try {
  await sgi.features.start('cardFarming')
} catch (error) {
  if (error.code === 'needs_cookies') console.log('Connect card farming in SGI first')
  else console.error(error.message)
}
\`\`\`

| Code | What it means |
|---|---|
| \`permission_denied\` | Your plugin doesn't have the permission, or the user picked a file without \`write\` |
| \`invalid_argument\` | Something you passed isn't right. The message says what |
| \`request_failed\` | A website or another program didn't answer, or it couldn't be done right now |
| \`storage_failed\` | Something couldn't be read or saved, or it's too big |
| \`needs_cookies\` | Card farming isn't connected in SGI yet |
| \`not_logged_on\` | The account isn't connected to Steam right now |
| \`steam_request_timeout\` | Steam didn't answer in time |
| \`steam_request_failed\` | Steam couldn't handle the request |
| \`steam_message_not_allowed\` | SGI never lets plugins send this to Steam |

There are a few rarer ones, so always handle a code you don't know.

An answer you didn't want isn't a failure. \`sgi.fetch\` doesn't throw for a page that wasn't found, so check \`response.ok\`. After \`sgi.steam.call\`, check that \`reply.eResult\` is 1.

## All Calls

${[
  { name: null, title: 'General', slug: 'general', list: general },
  ...groups.map(({ name }) => ({
    title: `\`sgi.${name}\``,
    slug: name,
    list: entries.filter(entry => entry.group === name),
  })),
]
  .map(
    ({ title, slug, list }) =>
      `* **${title}:** ${list.map(entry => `[${entry.name.split('.').pop()}](/docs/plugins/api/${slug}#${anchor(entry)})`).join(', ')}`,
  )
  .join('\n')}
`

  const files = {
    'index.mdx': index,
    'general.mdx': page({
      title: 'General',
      description: 'Web requests, notifications, links, and information about SGI and the account.',
      body: `Web requests, notifications, links, and information about SGI and the account.

${example('general')}${general.map(entry => section(entry)).join('\n')}${typesIn(general)}`,
    }),
    'events.mdx': page({
      title: 'Events',
      description: 'Every event a Steam Game Idler plugin can listen for.',
      body: `Listen with \`sgi.on(event, listener)\`. It returns a function that stops listening.

\`\`\`js
const stop = sgi.on('idle-changed', ({ idling }) => console.log(idling))

stop() // when you don't need it any more
\`\`\`

${alone('event')
  .map(
    event => `## ${eventName(event)} [#${eventAnchor(event)}]

${aboutOf(event)}

${needs(event)}

\`\`\`ts
${event.code}
\`\`\`
`,
  )
  .join('\n')}${typesIn(alone('event'))}`,
    }),
    ...Object.fromEntries(groups.map(group => [`${group.name}.mdx`, groupPage(group)])),
  }
  files['meta.json'] =
    `${JSON.stringify({ title: 'Plugin API', icon: 'Book', pages: ['general', 'events', ...groups.map(({ name }) => name)] }, null, 2)}\n`
  return { files, problems }
}
