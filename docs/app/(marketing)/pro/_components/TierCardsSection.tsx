import type { ProPriceData } from '@/app/(marketing)/pro/_components/data'
import { Planet } from '@/app/(marketing)/pro/_components/NightSky'
import PaymentMethods from '@/app/(marketing)/pro/_components/PaymentMethods'
import SectionHeading from '@/app/(marketing)/pro/_components/SectionHeading'
import TierCard from '@/app/(marketing)/pro/_components/TierCard'
import { StaggerGroup, StaggerItem } from '@/app/lib/animations'
import {
  AchievementUnlockerIcon,
  AdsIcon,
  AutoIdleIcon,
  CardFarmingIcon,
  ClockIcon,
  CoinIcon,
  DiscordIcon,
  FontIcon,
  FreeGamesIcon,
  GemIcon,
  HammerIcon,
  ImageIcon,
  KeyIcon,
  PaletteIcon,
  RefreshIcon,
  StatisticsIcon,
  SupportIcon,
  TrophyIcon,
  UserIcon,
  UsersIcon,
} from '@/lib/icons'

interface TierCardsSectionProps {
  priceData: ProPriceData
}

// Both lists below are hand-maintained to mirror src/shared/components/pro/GoProModal/index.tsx's
// two TierCard `features=` arrays field-for-field (same order - which itself matches that file's
// data.ts's getComparisonRows order) rather than derived from `allFeatures.filter()` - a filter
// inherits `allFeatures`' own feature-card order, which is why this previously drifted out
// of sync with GoProModal (and once silently dropped Custom Steam Status entirely). When
// GoProModal's index.tsx feature lists change, copy the row order here and swap each `t('proMode.
// xxx')` call for the plain English string from src/i18n/locales/en-US.json.
export default function TierCardsSection({ priceData }: TierCardsSectionProps) {
  const casualFeatures = [
    { title: '3 Concurrent Accounts', icon: UsersIcon },
    { title: 'Unlock 3 Games At Once', icon: AchievementUnlockerIcon },
    { title: 'Ad-Free Experience', icon: AdsIcon },
    { title: 'Automatic Games List Updates', icon: RefreshIcon },
    { title: 'Real-Time Live Support', icon: SupportIcon },
    { title: 'Exclusive Themes', icon: PaletteIcon },
    { title: 'Custom Background Image', icon: ImageIcon },
    { title: 'Custom Fonts', icon: FontIcon },
    { title: 'Discord PRO Role', icon: DiscordIcon },
  ]
  const gamerFeatures = [
    { title: '10 Concurrent Accounts', icon: UsersIcon },
    { title: 'Unlock 32 Games At Once', icon: AchievementUnlockerIcon },
    { title: 'Automatic Free Game Redemption', icon: FreeGamesIcon },
    { title: 'Trading Card Monitor', icon: CardFarmingIcon },
    { title: 'List Duplicate Inventory Items', icon: CoinIcon },
    { title: 'Automatic Steam Credentials Retrieval', icon: KeyIcon },
    { title: 'Rotate Automatic Idler Games', icon: AutoIdleIcon },
    { title: 'Import Achievement Unlock Timings', icon: ClockIcon },
    { title: 'Perfect Game Keeper', icon: TrophyIcon },
    { title: 'Craft All Badges At Once', icon: HammerIcon },
    { title: 'Bulk Gems & Daily Booster Packs', icon: GemIcon },
    { title: 'Detailed Statistics', icon: StatisticsIcon },
    { title: 'Custom Steam Status', icon: UserIcon },
  ]

  return (
    <section id='tiers' className='py-12 sm:py-16 relative scroll-mt-20'>
      <Planet />
      <div className='landing-container'>
        <div className='max-w-4xl mx-auto'>
          <SectionHeading label='Choose Your Tier' />

          {/* Centred, not stretched: Casual's shorter list makes a shorter card, so Gamer stands out
              above and below it. */}
          <StaggerGroup className='grid md:grid-cols-2 gap-6 items-center'>
            <StaggerItem>
              <TierCard
                tier='casual'
                name='Casual'
                tagline='Make SGI your own'
                price={priceData.tierOne.price}
                stripeUrl={priceData.tierOne.url}
                features={casualFeatures}
              />
            </StaggerItem>
            <StaggerItem>
              <TierCard
                tier='gamer'
                name='Gamer'
                tagline='SGI does the work for you'
                price={priceData.tierTwo.price}
                stripeUrl={priceData.tierTwo.url}
                features={gamerFeatures}
                isMostPopular
              />
            </StaggerItem>
          </StaggerGroup>

          <PaymentMethods />

          <p className='text-center text-text-muted text-xs mt-4 max-w-md mx-auto'>
            Prices displayed are in USD and exclude taxes and currency conversion fees which may
            apply depending on your location and payment method.
          </p>
        </div>
      </div>
    </section>
  )
}
