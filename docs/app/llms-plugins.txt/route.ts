import { getLLMText, isSteamApiPage, source } from '../../lib/source'

export const revalidate = false

// The plugin docs as one text file, for AI agents helping someone build a plugin.
export async function GET() {
  const pages = source
    .getPages()
    .filter(page => page.slugs[0] === 'plugins' && !isSteamApiPage(page))
  const texts = await Promise.all(
    pages.map(
      async page => `URL: https://steamgameidler.com${page.url}\n\n${await getLLMText(page)}`,
    ),
  )
  return new Response(texts.join('\n\n---\n\n'))
}
