import type { PluginManifest } from '@/shared/stores/pluginsStore'

interface PluginIconProps {
  icon: PluginManifest['icon']
  iconUrl: string
  size: number
}

const maskStyle = (iconUrl: string) => ({
  mask: `url("${iconUrl}") center / contain no-repeat`,
  WebkitMask: `url("${iconUrl}") center / contain no-repeat`,
})

// The rounded tile. The app draws the shape, so every plugin's icon is the same one.
export const PluginIcon = ({ icon, iconUrl, size }: PluginIconProps) => {
  const shape = { width: size, height: size, borderRadius: size * 0.27 }
  if ('image' in icon) {
    // eslint-disable-next-line @next/next/no-img-element -- a data: address, nothing to optimise
    return <img alt='' className='shrink-0 object-cover' src={iconUrl} style={shape} />
  }
  return (
    <span
      aria-hidden
      className='flex shrink-0 items-center justify-center'
      style={{ ...shape, backgroundColor: icon.color }}
    >
      <span
        className='bg-white'
        style={{ width: size * 0.55, height: size * 0.55, ...maskStyle(iconUrl) }}
      />
    </span>
  )
}

// On its own, in the current text colour, to sit among the sidebar's icons. Drawn as a mask because
// an <img> can't take a colour from the page.
export const PluginSymbol = ({ icon, iconUrl, size }: PluginIconProps) =>
  'image' in icon ? (
    <PluginIcon icon={icon} iconUrl={iconUrl} size={size} />
  ) : (
    <span
      aria-hidden
      className='block shrink-0 bg-current'
      style={{ width: size, height: size, ...maskStyle(iconUrl) }}
    />
  )
