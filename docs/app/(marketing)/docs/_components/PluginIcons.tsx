'use client'

import { useState } from 'react'
import { SearchIcon } from '@/lib/icons'
import { PLUGIN_ICONS } from '@/lib/pluginIcons'

const NAMES = Object.keys(PLUGIN_ICONS)

/** Every icon in `sgi.css`. Clicking one copies its HTML. Styled in globals.css, `.plugin-icons`. */
export default function PluginIcons() {
  const [search, setSearch] = useState('')
  const [copied, setCopied] = useState('')
  const term = search.trim().toLowerCase().replace(/\s+/g, '-')
  const shown = NAMES.filter(name => name.includes(term))

  const copy = async (name: string) => {
    await navigator.clipboard.writeText(`<i class="sgi-icon-${name}"></i>`)
    setCopied(name)
    setTimeout(() => setCopied(current => (current === name ? '' : current)), 1500)
  }

  return (
    <div className='plugin-icons not-prose'>
      <label className='plugin-icons__search'>
        <SearchIcon />
        <input
          aria-label='Search icons'
          placeholder={`Search ${NAMES.length} icons`}
          type='search'
          value={search}
          onChange={event => setSearch(event.target.value)}
        />
      </label>
      <div className='plugin-icons__grid'>
        {shown.map(name => {
          const Icon = PLUGIN_ICONS[name]
          return (
            <button key={name} title={`Copy ${name}`} type='button' onClick={() => copy(name)}>
              <Icon fontSize={24} />
              <span aria-live='polite'>{copied === name ? 'Copied' : name}</span>
            </button>
          )
        })}
      </div>
      {shown.length === 0 && <p className='plugin-icons__none'>No icons found</p>}
    </div>
  )
}
