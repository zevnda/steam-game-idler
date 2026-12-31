import type { TFunction } from 'i18next'
import type { CardDef, ComparisonRowDef } from './types'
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
  TrophyIcon,
  UserIcon,
  UsersIcon,
} from '@/shared/icons'

export const PRO_DOCS_URL = 'https://steamgameidler.com/pro'

// How many feature cards show before "Show more"
export const INITIAL_FEATURE_CARDS = 9

// Every PRO feature needs a card here, most valuable to a customer first, since only the first
// `INITIAL_FEATURE_CARDS` show until "Show more", with the customization features (themes, background,
// fonts) together on one row at 3 columns. This is separate from the comparison table's order.
// 18 cards fill whole rows at both 3 and 2 columns, and the last one has a row to itself (`isWide`).
// With one more or less, there's a gap.
export function getFeatureCards(t: TFunction) {
  return [
    {
      title: t('proMode.cards.multiAccount.title'),
      description: t('proMode.cards.multiAccount.description'),
      imgBg: '/pro-modal/multi-account.svg',
      tier: 'casual',
      learnMoreUrl: `${PRO_DOCS_URL}#multi-account-support`,
    },
    {
      title: t('proMode.cards.multipleUnlockerGames.title'),
      description: t('proMode.cards.multipleUnlockerGames.description'),
      imgBg: '/pro-modal/achievements.svg',
      adLayout: 'poster',
      tier: 'casual',
      learnMoreUrl: `${PRO_DOCS_URL}#unlock-achievements-for-multiple-games`,
    },
    {
      title: t('proMode.cards.freeGames.title'),
      description: t('proMode.cards.freeGames.description'),
      imgBg: '/pro-modal/free-games.svg',
      adLayout: 'poster',
      tier: 'gamer',
      learnMoreUrl: `${PRO_DOCS_URL}#free-game-redemption`,
    },
    {
      title: t('proMode.cards.autoFarmCards.title'),
      description: t('proMode.cards.autoFarmCards.description'),
      imgBg: '/pro-modal/trading-card-monitor.svg',
      adLayout: 'poster',
      tier: 'gamer',
      learnMoreUrl: `${PRO_DOCS_URL}#automatic-card-farming`,
    },
    {
      title: t('proMode.cards.sellDupes.title'),
      description: t('proMode.cards.sellDupes.description'),
      imgBg: '/pro-modal/duplicates.svg',
      adLayout: 'poster',
      tier: 'gamer',
      learnMoreUrl: `${PRO_DOCS_URL}#sell-duplicate-items`,
    },
    {
      title: t('proMode.cards.adFree.title'),
      description: t('proMode.cards.adFree.description'),
      imgBg: '/pro-modal/ad-free.svg',
      adLayout: 'poster',
      tier: 'casual',
      learnMoreUrl: `${PRO_DOCS_URL}#ad-free-experience`,
    },
    {
      title: t('proMode.cards.credentials.title'),
      description: t('proMode.cards.credentials.description'),
      imgBg: '/pro-modal/steam-credentials.svg',
      tier: 'gamer',
      learnMoreUrl: `${PRO_DOCS_URL}#automatic-steam-credentials-retrieval`,
    },
    {
      title: t('proMode.tier.gamer.autoIdleRotation'),
      description: t('proMode.cards.autoIdleRotation.description'),
      imgBg: '/pro-modal/auto-idle-rotation.svg',
      tier: 'gamer',
      learnMoreUrl: `${PRO_DOCS_URL}#auto-idle-rotation`,
    },
    {
      title: t('dashboard.achievementUnlocker.settings.perfectGames.title'),
      description: t('proMode.cards.perfectGames.description'),
      imgBg: '/pro-modal/perfect-games.svg',
      tier: 'gamer',
      learnMoreUrl: `${PRO_DOCS_URL}#perfect-game-keeper`,
    },
    {
      title: t('proMode.tier.gamer.importTimings'),
      description: t('proMode.cards.importTimings.description'),
      imgBg: '/pro-modal/import-timings.svg',
      tier: 'gamer',
      learnMoreUrl: `${PRO_DOCS_URL}#import-achievement-unlock-timings`,
    },
    {
      title: t('proMode.tier.gamer.craftAll'),
      description: t('proMode.cards.craftAll.description'),
      imgBg: '/pro-modal/craft-all.svg',
      adLayout: 'poster',
      tier: 'gamer',
      learnMoreUrl: `${PRO_DOCS_URL}#craft-all-badges`,
    },
    {
      title: t('proMode.tier.gamer.gems'),
      description: t('proMode.cards.gems.description'),
      imgBg: '/pro-modal/gems.svg',
      tier: 'gamer',
      learnMoreUrl: `${PRO_DOCS_URL}#gems-and-booster-packs`,
    },
    {
      title: t('proMode.cards.themes.title'),
      description: t('proMode.cards.themes.description'),
      imgBg: '/pro-modal/themes.svg',
      adLayout: 'poster',
      tier: 'casual',
      learnMoreUrl: `${PRO_DOCS_URL}#exclusive-themes`,
    },
    {
      title: t('proMode.cards.customBackground.title'),
      description: t('proMode.cards.customBackground.description'),
      imgBg: '/pro-modal/custom-background.svg',
      tier: 'casual',
      learnMoreUrl: `${PRO_DOCS_URL}#custom-background-image`,
    },
    {
      title: t('proMode.cards.customFont.title'),
      description: t('proMode.cards.customFont.description'),
      imgBg: '/pro-modal/custom-fonts.svg',
      tier: 'casual',
      learnMoreUrl: `${PRO_DOCS_URL}#custom-fonts`,
    },
    {
      title: t('proMode.cards.gamesList.title'),
      description: t('proMode.cards.gamesList.description'),
      imgBg: '/pro-modal/games-list.svg',
      adLayout: 'poster',
      tier: 'casual',
      learnMoreUrl: `${PRO_DOCS_URL}#automatic-games-list-updates`,
    },
    {
      title: t('proMode.tier.casual.discordRole'),
      description: t('proMode.cards.discordRole.description'),
      imgBg: '/pro-modal/discord-role.svg',
      adLayout: 'poster',
      tier: 'casual',
      learnMoreUrl: `${PRO_DOCS_URL}#unique-discord-chat-role`,
    },
    {
      title: t('proMode.cards.customPresence.title'),
      description: t('dashboard.settings.general.customIdleStatus.description'),
      imgBg: '/pro-modal/custom-status.svg',
      adLayout: 'top',
      tier: 'gamer',
      learnMoreUrl: `${PRO_DOCS_URL}#custom-online-status`,
    },
    {
      title: t('proMode.tier.gamer.stats'),
      description: t('proMode.cards.stats.description'),
      isWide: true,
      imgBg: '/pro-modal/stats.svg',
      adLayout: 'top',
      tier: 'gamer',
      learnMoreUrl: `${PRO_DOCS_URL}#statistics`,
    },
  ] satisfies CardDef[]
}

export function getComparisonRows(t: TFunction) {
  return [
    {
      label: t('proMode.cards.multiAccount.title'),
      icon: UsersIcon,
      tier: 'casual',
      freeValue: '1',
      casualValue: '3',
      gamerValue: '10',
    },
    {
      label: t('proMode.cards.multipleUnlockerGames.title'),
      icon: AchievementUnlockerIcon,
      tier: 'casual',
      freeValue: '1',
      casualValue: '3',
      gamerValue: '32',
    },
    { label: t('proMode.cards.adFree.title'), icon: AdsIcon, tier: 'casual' },
    {
      label: t('proMode.cards.gamesList.title'),
      icon: RefreshIcon,
      tier: 'casual',
    },
    { label: t('proMode.cards.themes.title'), icon: PaletteIcon, tier: 'casual' },
    {
      label: t('proMode.cards.customBackground.title'),
      icon: ImageIcon,
      tier: 'casual',
    },
    {
      label: t('proMode.cards.customFont.title'),
      icon: FontIcon,
      tier: 'casual',
    },
    {
      label: t('proMode.tier.casual.discordRole'),
      icon: DiscordIcon,
      tier: 'casual',
    },
    { label: t('proMode.tier.gamer.freeGames'), icon: FreeGamesIcon, tier: 'gamer' },
    {
      label: t('proMode.cards.autoFarmCards.title'),
      icon: CardFarmingIcon,
      tier: 'gamer',
    },
    {
      label: t('proMode.tier.gamer.sellDupes'),
      icon: CoinIcon,
      tier: 'gamer',
    },
    { label: t('proMode.cards.credentials.title'), icon: KeyIcon, tier: 'gamer' },
    {
      label: t('proMode.tier.gamer.autoIdleRotation'),
      icon: AutoIdleIcon,
      tier: 'gamer',
    },
    {
      label: t('proMode.tier.gamer.importTimings'),
      icon: ClockIcon,
      tier: 'gamer',
    },
    {
      label: t('dashboard.achievementUnlocker.settings.perfectGames.title'),
      icon: TrophyIcon,
      tier: 'gamer',
    },
    { label: t('proMode.tier.gamer.craftAll'), icon: HammerIcon, tier: 'gamer' },
    { label: t('proMode.tier.gamer.gems'), icon: GemIcon, tier: 'gamer' },
    { label: t('proMode.tier.gamer.stats'), icon: StatisticsIcon, tier: 'gamer' },
    {
      label: t('proMode.cards.customPresence.title'),
      icon: UserIcon,
      tier: 'gamer',
    },
  ] satisfies ComparisonRowDef[]
}
