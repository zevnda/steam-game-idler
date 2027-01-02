import { BUY_HREF, PRICE_TEXT } from './facts'
import { Puff } from './Sky'
import Link from 'next/link'
import { Logo } from '@/app/(marketing)/_components/Logo'

// Morning: the sky the page ends on, with the price
export default function Closing() {
  return (
    <section aria-labelledby='price-title' className='cloud-closing'>
      <span aria-hidden className='cloud-closing__sun' />
      <Puff className='cloud-far top-[16%] left-[7%] w-44 opacity-60 max-md:hidden' />
      <Puff className='cloud-far top-[30%] right-[9%] w-28 opacity-50 max-md:hidden' />
      <div className='cloud-container relative z-10 text-center'>
        <h2 id='price-title' className='cloud-h1'>
          {PRICE_TEXT}/month
        </h2>
        <p className='cloud-lead mx-auto mt-6 max-w-140'>
          Cloud for up to 5 Steam accounts, with no limit on hours. Everything in Casual and Gamer
          is included. Cancel anytime.
        </p>
        <Link prefetch={false} href={BUY_HREF} className='cloud-button mt-9'>
          Get Cloud
        </Link>
        {/* The same as under the plans on the PRO page */}
        <p className='mx-auto mt-6 max-w-md text-sm text-white'>
          Prices displayed are in USD and exclude taxes and currency conversion fees which may apply
          depending on your location and payment method.
        </p>
      </div>
      <span aria-hidden className='cloud-tile cloud-tile--closing'>
        <Logo className='size-[58%]! text-white' />
      </span>
      <Puff className='-bottom-12 -left-36 w-160' />
      <Puff className='-bottom-20 left-1/2 w-184 max-w-none -translate-x-1/2' />
      <Puff className='-right-40 -bottom-8 w-160' />
    </section>
  )
}
