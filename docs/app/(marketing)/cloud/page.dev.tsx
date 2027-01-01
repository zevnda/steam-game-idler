import Calculator from './_components/Calculator'
import Closing from './_components/Closing'
import Day from './_components/Day'
import Hero from './_components/Hero'
import Phone from './_components/Phone'
import Questions from './_components/Questions'
import SignIn from './_components/SignIn'
import WhatRuns from './_components/WhatRuns'
import LandingFooter from '@/app/(marketing)/(home)/_components/landing/LandingFooter'
import LandingNav from '@/app/(marketing)/(home)/_components/landing/LandingNav'
import './_components/cloud.css'

const title = 'Steam Game Idler Cloud: idle Steam games with your PC off'
const description =
  'Steam Game Idler Cloud keeps your Steam games idling, cards farming and achievements unlocking on our server while your PC is off. Check on it from your phone.'

export const metadata = {
  title: { absolute: title },
  description,
  openGraph: {
    url: 'https://steamgameidler.com/cloud',
    siteName: 'Steam Game Idler',
    title,
    description,
    images: 'https://steamgameidler.com/og-image.png',
    type: 'website',
  },
  twitter: { title, description, image: 'https://steamgameidler.com/og-image.png' },
  alternates: { canonical: '/cloud' },
}

export default function CloudPage() {
  return (
    <div className='landing cloud min-h-screen'>
      <LandingNav />
      <main>
        <Hero />
        <Day />
        <Phone />
        <Calculator />
        <WhatRuns />
        <SignIn />
        <Questions />
        <Closing />
      </main>
      <LandingFooter />
    </div>
  )
}
