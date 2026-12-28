interface TierBadgeProps {
  tier: 'casual' | 'gamer'
}

const LABELS = { casual: 'Casual', gamer: 'Gamer' }

// Marks something as part of a PRO plan in a changelog entry: `<TierBadge tier='gamer' />`. Looks like
// the app's own TierBadge, which matters because the app shows these pages in its changelog window.
// Where the notes are plain text (Discord, RSS, search) it becomes the plan's name instead - see
// scripts/discord-changelog.mjs and changelog/releases.ts.
export default function TierBadge({ tier }: TierBadgeProps) {
  return (
    <span
      className={`tier-badge tier-badge--${tier} mx-0.5 px-2 py-0.5 align-middle text-[9px] font-black leading-3.5 tracking-widest whitespace-nowrap uppercase select-none`}
    >
      {LABELS[tier]}
    </span>
  )
}
