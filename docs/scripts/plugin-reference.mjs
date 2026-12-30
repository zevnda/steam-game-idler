/* eslint-disable no-sync -- a script, with nothing else to do meanwhile */
/**
 * Writes the parts of the plugin docs that come from the app's own files, so they can't disagree with
 * what the app does:
 *
 * - `_content/plugins/steam-api/`: a page for each Steam service, from the definitions the app
 *   translates messages with.
 * - `_content/plugins/api/`: everything `sgi` can do, from the types plugin developers get. This also
 *   fails if the app no longer has something in there.
 * - `public/plugins/sgi.css`: the stylesheet plugins get, for the previews on the UI page.
 *
 * The Permissions page is written by hand, so that one is only compared with the app.
 *
 *   node scripts/plugin-reference.mjs           writes them
 *   node scripts/plugin-reference.mjs --check   fails if they're out of date (CI)
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { permissionProblems } from './lib/permissions.mjs'
import { sgiApiPages } from './lib/sgiApi.mjs'
import { EXAMPLES, FILES, HELD_BACK, PAGES } from './lib/steamServices.mjs'

const docs = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const app = path.join(docs, '../src-tauri/src/plugins')
const PAGES_DIR = 'app/(marketing)/docs/_content/plugins/steam-api'
const PROTOS = 'https://github.com/SteamTracking/Protobufs/blob/master/steam/steammessages_'

const { messages, methods } = JSON.parse(
  gunzipSync(fs.readFileSync(path.join(app, 'data/steam-messages.json.gz'))),
)
const rules = fs.readFileSync(path.join(app, 'permissions.rs'), 'utf8')
const normal = rules.match(/const NORMAL_SERVICES[^=]*= \[([^\]]*)\]/)[1].match(/\w+/g)

/** `PlayerClient` is what Steam sends about `Player`, and has the same permission. */
const baseOf = service =>
  /^RemoteClient/.test(service) ? 'RemoteClient' : service.replace(/Client$/, '')
const services = {}
for (const [name, [request, reply]] of Object.entries(methods)) {
  const [service, method] = name.split('.')
  const base = baseOf(service)
  if (HELD_BACK.includes(base) || HELD_BACK.includes(service)) continue
  services[base] ??= { methods: [], events: [] }
  services[base][service === base ? 'methods' : 'events'].push({ service, method, request, reply })
}

const NAMES = Object.keys(PAGES).sort()
const slugOf = name => name.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()
const titleOf = name => name.replace(/([a-z])([A-Z])/g, '$1 $2')
const READING = new RegExp(
  `^(${rules
    .match(/const READING[^=]*= \[([^\]]*)\]/)[1]
    .match(/\w+/g)
    .join('|')})`,
)
/** Whether a method needs the `:write` half of its service's permission. */
const writes = ({ service, method }) => normal.includes(service) && !READING.test(method)
const permissionOf = name => (name === 'TwoFactor' ? 'steam-guard' : `steam:${name}`)
const riskOf = name =>
  name === 'TwoFactor' ? '🔴 Dangerous' : normal.includes(name) ? '⚪ Normal' : '🟠 Risky'
const protoOf = name => `${PROTOS}${FILES[name] ?? name.toLowerCase()}.steamclient.proto`

const TYPES = { bool: 'boolean', string: 'string', bytes: 'string // base64' }
const typeOf = kind =>
  TYPES[kind] ?? (/64$/.test(kind) ? 'string // 64-bit number, as text' : 'number')

/** A message as a JavaScript object with types for values. `seen` stops one that contains itself. */
function shape(name, indent = '', seen = []) {
  const fields = messages[name] ?? []
  if (fields.length === 0) return '{}'
  const lines = fields.map(([, field, kind]) => {
    const list = /^(repeated|packed) /.test(kind)
    const type = kind.replace(/^(repeated|packed) /, '')
    const inside = `${indent}  `
    if (type.startsWith('.')) {
      const nested = type.slice(1)
      const body =
        seen.includes(nested) || seen.length >= 3
          ? '{ /* ... */ }'
          : shape(nested, inside, [...seen, nested])
      return `${inside}${field}: ${list ? `[${body}]` : body},`
    }
    const [text, note] = typeOf(type).split(' // ')
    return `${inside}${field}: ${text}${list ? '[]' : ''},${note ? ` // ${note}` : ''}`
  })
  return `{\n${lines.join('\n')}\n${indent}}`
}

function methodSection(call, about) {
  const { service, method, request, reply } = call
  const message = shape(request, '', [request])
  const start = `sgi.steam.call('${service}.${method}#1'${message === '{}' ? '' : `, ${message}`}`
  const code = reply
    ? `const reply = await ${start})\n\n// reply.message\n${shape(reply, '', [reply])}`
    : `// Steam doesn't answer this one\nawait ${start}${message === '{}' ? ', {}' : ''}, { awaitReply: false })`
  const needs = `**Permission:** \`${permissionOf(baseOf(service))}${writes(call) ? ':write' : ''}\``
  return `## ${service}.${method} [#${method.toLowerCase()}]\n\n${about ? `${about}\n\n` : ''}${needs}\n\n\`\`\`ts\n${code}\n\`\`\`\n`
}

const eventSection = ({ service, method, request }, about) =>
  `### ${service}.${method} [#${method.toLowerCase()}]\n\n${about ? `${about}\n\n` : ''}\`\`\`ts\n// '${service}.${method}#1'\n${shape(request, '', [request])}\n\`\`\`\n`

/** Described ones first, since those are the ones most people came for. */
const sorted = (list, about = {}) =>
  [...list].sort((a, b) => Number(b.method in about) - Number(a.method in about))

function page(name) {
  const { about, methods: told = {}, events: heard = {} } = PAGES[name]
  const { methods: calls, events } = services[name]
  for (const method of [...Object.keys(told), ...Object.keys(heard)]) {
    if (![...calls, ...events].some(known => known.method === method)) {
      throw new Error(`steamServices.mjs describes ${name}.${method}, which doesn't exist`)
    }
  }
  const plain = about.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replaceAll('`', '')
  return `---
title: ${titleOf(name)}
description: ${JSON.stringify(plain)}
noindex: true
---

{/* Written by docs/scripts/plugin-reference.mjs. Change that, not this file. */}

# ${titleOf(name)}

${about} For how to use it, read the [guide](/docs/plugins/steam).

| Permission | Level | Steam's definition |
|---|---|---|
| \`${permissionOf(name)}\` | ${riskOf(name)} | [${name}](${protoOf(name)}) |
${calls.some(writes) ? `| \`${permissionOf(name)}:write\`, to change things | 🟠 Risky | |\n` : ''}
${EXAMPLES[name] ? `\`\`\`js\n${EXAMPLES[name]}\n\`\`\`\n\n` : ''}${sorted(calls, told)
    .map(call => methodSection(call, told[call.method]))
    .join('\n')}${
    events.length > 0
      ? `
## Events

Choose what to hear with [\`sgi.steam.listen\`](/docs/plugins/steam#hearing-from-steam), using the name at the top of each one:

\`\`\`js
sgi.on('steam-notification', ({ method, message }) => console.log(method, message))
await sgi.steam.listen({ notifications: ['${sorted(events, heard)[0].service}.${sorted(events, heard)[0].method}#1'] })
\`\`\`

${sorted(events, heard)
  .map(event => eventSection(event, heard[event.method]))
  .join('\n')}`
      : ''
  }`
}

function index() {
  const row = name =>
    `| [${titleOf(name)}](/docs/plugins/steam-api/${slugOf(name)}) | \`${permissionOf(name)}\` | ${riskOf(name).split(' ')[0]} | ${PAGES[name].about.split('. ')[0].replace(/\.$/, '')} |`
  const others = Object.keys(services)
    .filter(name => !PAGES[name])
    .sort()
  return `---
title: Steam API
seoTitle: 'Steam API Reference for Plugins - Steam Game Idler'
description: Every Steam service a Steam Game Idler plugin can use, with its permission, methods, fields and responses.
icon: Connect
---

{/* Written by docs/scripts/plugin-reference.mjs. Change that, not this file. */}

# Steam API

Every Steam service SGI knows, with its methods, what to send and what comes back. New to this? Read [Using Steam](/docs/plugins/steam) first.

## Services

| Service | Permission | Level | What it's for |
|---|---|---|---|
${NAMES.map(row).join('\n')}

⚪ is normal, 🟠 is risky and 🔴 is dangerous. A ⚪ permission only covers reading. [Changing something](/docs/plugins/permissions#steam-services) needs its \`:write\` version, which is 🟠.

## Reading These Pages

Each method shows what you can send and what you get back, with the type of each field in place of its value:

\`\`\`ts
const reply = await sgi.steam.call('Player.GetNicknameList#1')

// reply.message
${shape('CPlayer_GetNicknameList_Response')}
\`\`\`

* **Everything you send is optional** as far as SGI knows, but Steam may refuse a request that leaves out something it needs. Check \`reply.eResult\`
* **Fields Steam didn't fill in are missing** from the reply, except lists, which are empty
* **Numbers in place of names**, such as a type or status, are explained in Steam's definition, linked at the top of each page

Steam doesn't document these services, so descriptions here are ours. A method without one is there because SGI supports it, not because we've tried it.

## Other Services

SGI knows these too, but they're rarely useful to a plugin. All of them are 🟠 risky.

| Service | Permission |
|---|---|
${others.map(name => `| [${name}](${protoOf(name)}) | \`${permissionOf(name)}\` |`).join('\n')}

Something newer than SGI isn't listed, but you can [still use it](/docs/plugins/steam#messages-sgi-doesnt-know).
`
}

const GUIDES = 'app/(marketing)/docs/_content/plugins'
const API_DIR = `${GUIDES}/api`
const sgiApi = sgiApiPages({ app, pages: path.join(docs, GUIDES) })
const problems = [
  ...sgiApi.problems,
  ...permissionProblems(
    rules,
    fs.readFileSync(path.join(docs, GUIDES, 'permissions.mdx'), 'utf8'),
    normal,
  ),
]
if (problems.length > 0) {
  process.stderr.write(`The plugin docs or types don't match the app:\n${problems.join('\n')}\n`)
  process.exit(1)
}

const files = {
  ...Object.fromEntries(
    Object.entries(sgiApi.files).map(([name, text]) => [`${API_DIR}/${name}`, text]),
  ),
  'public/plugins/sgi.css': ['kit.css', 'icons.css']
    .map(file => fs.readFileSync(path.join(app, 'js', file), 'utf8'))
    .join('\n'),
  [`${PAGES_DIR}/index.mdx`]: index(),
  [`${PAGES_DIR}/meta.json`]: `${JSON.stringify({ title: 'Steam API', icon: 'Connect', pages: [...NAMES.map(slugOf)] }, null, 2)}\n`,
  ...Object.fromEntries(NAMES.map(name => [`${PAGES_DIR}/${slugOf(name)}.mdx`, page(name)])),
}

const read = file =>
  fs.existsSync(path.join(docs, file))
    ? fs.readFileSync(path.join(docs, file), 'utf8').replaceAll('\r\n', '\n')
    : null
const changed = Object.keys(files).filter(
  file => read(file) !== files[file].replaceAll('\r\n', '\n'),
)
const extra = [PAGES_DIR, API_DIR]
  .filter(folder => fs.existsSync(path.join(docs, folder)))
  .flatMap(folder => fs.readdirSync(path.join(docs, folder)).map(name => `${folder}/${name}`))
  .filter(file => !files[file])

if (process.argv.includes('--check')) {
  if (changed.length + extra.length > 0) {
    process.stderr.write(
      `Out of date with the app. Run \`pnpm docs:plugins\`:\n${[...changed, ...extra].join('\n')}\n`,
    )
    process.exitCode = 1
  }
} else {
  for (const file of extra) fs.rmSync(path.join(docs, file))
  for (const file of changed) {
    fs.mkdirSync(path.dirname(path.join(docs, file)), { recursive: true })
    fs.writeFileSync(path.join(docs, file), files[file])
  }
  process.stdout.write(`${changed.length} written, ${extra.length} removed\n`)
}
