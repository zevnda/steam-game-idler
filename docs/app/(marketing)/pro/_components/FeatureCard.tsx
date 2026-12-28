import type { Feature } from '@/app/(marketing)/pro/_components/data'
import Image from 'next/image'
import LearnMoreLink from '@/app/(marketing)/pro/_components/LearnMoreLink'

interface FeatureCardProps {
  feature: Feature
  className?: string
  // Its picture is loaded already, so it's shown straight away instead of waiting to be scrolled to.
  isPreloaded?: boolean
}

export default function FeatureCard({
  feature: f,
  className = '',
  isPreloaded = false,
}: FeatureCardProps) {
  return (
    <div
      className={`relative rounded-3xl overflow-hidden h-full min-h-95 ${className}`}
      style={{ background: '#131313' }}
    >
      {/* Same artwork and crop as the app's GoProModal/FeatureCard.tsx */}
      <Image
        src={f.imgBg}
        alt=''
        fill
        className='object-cover object-[100%_70%]'
        decoding={isPreloaded ? 'sync' : 'async'}
        loading={isPreloaded ? 'eager' : 'lazy'}
      />

      {/* Explicit colour: inheriting the page colour made the text near-black when the visitor's OS
          is in light mode (Fumadocs follows the system theme). */}
      <div className='relative z-10 p-4 flex flex-col h-full text-white'>
        <p className='text-xl font-black mb-1.5'>{f.title}</p>
        <p className='text-sm font-semibold leading-relaxed flex-1'>{f.description}</p>

        <LearnMoreLink feature={f} />
      </div>
    </div>
  )
}
