/** One for each page of the Plugin API, short enough to read at a glance. The guides have longer ones. */
export const SGI_EXAMPLES = {
  general: `const response = await sgi.fetch('https://api.example.com/status')
const { message } = await response.json()

await sgi.notify('New status', message)`,
  steam: `const reply = await sgi.steam.call('Player.GetOwnedGames#1', {
  steamid: sgi.account.steamId,
  include_appinfo: true,
})

if (reply.eResult === 1) {
  for (const game of reply.message.games) console.log(game.name)
}`,
  games: `const games = await sgi.games.list()
const unplayed = games.filter(game => game.playtimeMinutes === 0)

console.log(\`\${unplayed.length} games you've never played\`)`,
  idle: `await sgi.idle.add({ appId: 440, name: 'Team Fortress 2' })

const { idling } = await sgi.idle.get()
console.log(idling.includes(440) ? 'Idling' : 'Waiting for a free place')`,
  features: `const { cardFarming } = await sgi.features.get()

if (cardFarming.running) {
  console.log(\`\${cardFarming.cardsDropped} cards so far\`)
}`,
  history: `const { today, months } = await sgi.history.get()

console.log(\`\${today.cards} cards today, \${months['2027-01']?.cards ?? 0} in January\`)`,
  storage: `await sgi.storage.set('seen', ['a', 'b'])

const seen = await sgi.storage.get('seen', []) // [] if nothing is saved yet`,
  settings: `const { notify, minutes } = await sgi.settings.all()

if (notify) console.log(\`Checking every \${minutes} minutes\`)`,
  secrets: `await sgi.secrets.set('token', 'abc123')

const token = await sgi.secrets.get('token') // null if it isn't saved`,
  files: `const [file] = await sgi.files.pick({ extensions: ['json'] })

if (file) {
  const data = JSON.parse(await sgi.files.readText(file))
}`,
  discord: `await sgi.discord.setStatus({
  details: 'Portal 2',
  state: '3 cards left',
  startedAt: Date.now(),
})`,
  clipboard: `await sgi.clipboard.write('Copied!')

const text = await sgi.clipboard.read()`,
  ui: `sgi.ui.handle('get-count', () => 3) // for sgi.background.call('get-count')

await sgi.ui.setBadge(3)
await sgi.ui.setStatus('3 new messages')`,
  background: `// The background script answers this with sgi.ui.handle('get-count', ...)
const count = await sgi.background.call('get-count')`,
  windows: `await sgi.windows.open({
  id: 'chat',
  title: 'Chat',
  width: 400,
  height: 600,
  data: { friend: 'Juno' }, // sgi.window.data on the page inside
})`,
}
