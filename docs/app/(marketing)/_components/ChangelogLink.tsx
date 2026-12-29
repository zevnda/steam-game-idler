import type { ComponentProps } from 'react'
import Link from 'fumadocs-core/link'
import { ArrowRightIcon } from '@/lib/icons'

const LEARN_MORE = 'Learn more'

// The links in a changelog entry. A `[Learn more](...)` is drawn as a small button, and stays an ordinary
// link in the text because the same notes are also posted to Discord and in the RSS feed.
export default function ChangelogLink({ children, ...props }: ComponentProps<typeof Link>) {
  if (children !== LEARN_MORE) return <Link {...props}>{children}</Link>
  return (
    <Link {...props} className='changelog-learn-more not-prose'>
      {children}
      <ArrowRightIcon aria-hidden='true' fontSize={11} />
    </Link>
  )
}
