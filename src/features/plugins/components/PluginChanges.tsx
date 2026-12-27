import type { ReactNode } from 'react'
import { Typography } from '@heroui/react'
import { openExternalLink } from '@/shared/utils/links'

// **bold**, `code` and [links](https://...), as React elements rather than HTML: the text was
// written by the plugin's developer.
const INLINE = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g

function inline(text: string) {
  const parts: ReactNode[] = []
  let end = 0
  for (const match of text.matchAll(INLINE)) {
    const [whole, bold, code, label, href] = match
    parts.push(text.slice(end, match.index))
    end = match.index + whole.length
    if (bold) parts.push(<strong key={end}>{bold}</strong>)
    else if (code) parts.push(<code key={end}>{code}</code>)
    else {
      parts.push(
        <button
          key={end}
          className='cursor-pointer text-accent hover:underline'
          title={href}
          type='button'
          onClick={() => openExternalLink(href)}
        >
          {label}
        </button>,
      )
    }
  }
  return [...parts, text.slice(end)]
}

/* eslint-disable react/no-array-index-key -- lines of a fixed text, which never move */
// What's new in a plugin's version. Takes the few kinds of Markdown a changelog uses (headings, lists
// and the above) and shows anything else as it was written, so the app needs no Markdown library.
export const PluginChanges = ({ text }: { text: string }) => (
  <div className='flex flex-col gap-1.5'>
    {text.split(/\r?\n/).map((line, index) => {
      const heading = /^#+\s+(.*)/.exec(line)
      const item = /^(\s*)[-*+]\s+(.*)/.exec(line)
      if (!line.trim()) return null
      if (heading) {
        return (
          <Typography key={index} className='mt-2 first:mt-0' type='body-sm' weight='semibold'>
            {inline(heading[1])}
          </Typography>
        )
      }
      return (
        <Typography
          key={index}
          className={item ? 'relative pl-4 wrap-break-word' : 'wrap-break-word'}
          color='muted'
          style={item ? { marginLeft: Math.min(item[1].length, 6) * 6 } : undefined}
          type='body-sm'
        >
          {item && <span className='absolute left-0'>•</span>}
          {inline(item ? item[2] : line)}
        </Typography>
      )
    })}
  </div>
)
