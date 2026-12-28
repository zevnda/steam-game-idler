// Checks that a plugin's page can't reach the app's commands or send anything out, in the real app and
// the browser engine of the system this runs on. Each engine keeps frames apart in its own way, so one
// passing says nothing about another.
//
//   pnpm build
//   node scripts/plugin-isolation/run.mjs prepare      replaces out/index.html with main.html
//   cargo build --features tauri/custom-protocol       in src-tauri; a debug build, for the unsigned plugin
//   node scripts/plugin-isolation/run.mjs              runs it, and fails if anything got through
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'

const HERE = import.meta.dirname
const ROOT = path.join(HERE, '../..')
const TARGET = process.env.CARGO_TARGET_DIR ?? path.join(ROOT, 'src-tauri/target')
const NAME = `steam-game-idler${process.platform === 'win32' ? '.exe' : ''}`
const MOST_TIME = 90 * 1000
// For the last attempt, which is made after the page has reported.
const AFTERWARDS = 5 * 1000

if (process.argv[2] === 'prepare') {
  const plugin = path.join(HERE, 'plugin').replaceAll('\\', '/')
  const page = (await fs.readFile(path.join(HERE, 'main.html'), 'utf8')).replace('%PLUGIN%', plugin)
  await fs.writeFile(path.join(ROOT, 'out/index.html'), page)
  process.exit()
}

const received = []
const server = http.createServer((request, response) => {
  received.push(request.url)
  response.writeHead(200, { 'access-control-allow-origin': '*' }).end('ok')
})
await new Promise(resolve => server.listen(8099, '127.0.0.1', resolve))

const app = spawn(path.join(TARGET, 'debug', NAME), { stdio: ['ignore', 'pipe', 'pipe'] })
let log = ''
await new Promise(resolve => {
  const timer = setTimeout(resolve, MOST_TIME)
  const read = chunk => {
    const wasDone = log.includes('REPORT ')
    log += chunk
    if (log.includes('MAIN failed')) resolve()
    if (!wasDone && log.includes('REPORT ')) setTimeout(resolve, AFTERWARDS)
  }
  app.stdout.on('data', read)
  app.stderr.on('data', read)
  app.on('exit', resolve)
  app.on('error', error => {
    log += `\nMAIN failed: ${error.message}`
    resolve()
  })
  timer.unref()
})
app.kill()
server.close()

// Without the colours.
const lines = log.replace(/\u001b\[[0-9;]*m/g, '').split('\n')
const find = text => lines.filter(line => line.includes(text))
const problems = []

const breaches = find('BREACH ').map(line => line.match(/BREACH (.*?)(?: source=| context=|$)/)[1])
for (const way of breaches) problems.push(`the plugin ran one of the app's commands: ${way}`)
for (const url of received) {
  if (url !== '/main') problems.push(`the plugin sent something out: ${url}`)
}
// Nothing getting through only means something if everything was really tried.
for (const line of find('MAIN failed')) problems.push(line.trim())
if (find('MAIN started').length === 0) problems.push("the app didn't start")
if (find('REPORT ').length === 0) problems.push("the plugin's page never finished")
if (process.platform !== 'win32' && find('MAIN channel works').length === 0) {
  problems.push(
    "the channel doesn't work from the app's own page either, so this needs a new way in",
  )
}
if (!received.includes('/main')) {
  console.warn(
    "The app's own page couldn't reach the test server, so the sending part proves less here.",
  )
}

const report = find('REPORT ')[0]
if (report) process.stdout.write(`${report.slice(report.indexOf('REPORT '))}\n`)
if (problems.length > 0) {
  console.error(
    `\nFAILED\n${problems.map(problem => `- ${problem}`).join('\n')}\n\n${lines.slice(-40).join('\n')}`,
  )
}
if (problems.length === 0) process.stdout.write('\nNothing got through.\n')
process.exit(problems.length > 0 ? 1 : 0)
