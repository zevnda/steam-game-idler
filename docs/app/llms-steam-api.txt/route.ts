import { getLLMText, isSteamApiPage, source } from '../../lib/source'

export const revalidate = false

// The generated Steam API pages as one text file. Apart from llms-plugins.txt because it's much longer.
export async function GET() {
  const pages = source.getPages().filter(isSteamApiPage)
  const texts = await Promise.all(
    pages.map(
      async page => `URL: https://steamgameidler.com${page.url}\n\n${await getLLMText(page)}`,
    ),
  )
  return new Response(texts.join('\n\n---\n\n'))
}
