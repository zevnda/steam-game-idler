import { MonitorIcon, SteamIcon } from '@/lib/icons'

interface SignInBadgeProps {
  type: 'steam' | 'local'
}

const TYPES = {
  steam: { label: 'Steam Sign-in', Icon: SteamIcon },
  local: { label: 'Local Sign-in', Icon: MonitorIcon },
}

// Marks something in a changelog entry that only works with one way of signing in:
// `<SignInBadge type='steam' />`. Shaped like the PRO plans' TierBadge but grey, since it isn't about paying.
// Where the notes are plain text it becomes its label instead, in the same two places as TierBadge.
export default function SignInBadge({ type }: SignInBadgeProps) {
  const { label, Icon } = TYPES[type]
  return (
    <span className='sign-in-badge mx-0.5 px-2 py-0.5 align-middle text-[9px] font-black leading-3.5 tracking-widest whitespace-nowrap uppercase select-none'>
      <Icon aria-hidden='true' fontSize={10} />
      {label}
    </span>
  )
}
