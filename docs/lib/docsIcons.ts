import type { LoaderPlugin } from 'fumadocs-core/source'
import type { ComponentType } from 'react'
import { createElement } from 'react'
import {
  AchievementUnlockerIcon,
  AutoIdleIcon,
  BellIcon,
  BookIcon,
  BrushIcon,
  BugIcon,
  CardFarmingIcon,
  CloudIcon,
  CodeIcon,
  ConnectIcon,
  CreditCardIcon,
  CrownIcon,
  DatabaseIcon,
  DiscordIcon,
  DocumentIcon,
  DownloadIcon,
  EyeOffIcon,
  FavoritesIcon,
  FreeGamesIcon,
  GlobeIcon,
  HammerIcon,
  HelpIcon,
  HistoryIcon,
  IdlingIcon,
  InventoryIcon,
  KeyboardIcon,
  KeyIcon,
  LanguageIcon,
  LayersIcon,
  LayoutIcon,
  PaletteIcon,
  PluginsIcon,
  PlusIcon,
  RobotIcon,
  RocketIcon,
  SendIcon,
  SettingsIcon,
  ShieldIcon,
  SlidersIcon,
  StatisticsIcon,
  SteamIcon,
  TerminalIcon,
  TrophyIcon,
  UserCheckIcon,
  UsersIcon,
  WrenchIcon,
} from './icons'

/**
 * The docs sidebar's icons, by the name a page's frontmatter `icon:` (or a folder's meta.json
 * `icon`) gives. SGI's own set, so a feature or settings tab carries the same icon here as in the app's
 * sidebar (src/shared/components/dashboard/Sidebar.tsx) and settings
 * (src/features/settings/components/SettingsModal.tsx) - match those when they change. Pages with no
 * app counterpart use the nearest fitting one. Pages inside a feature folder (How It Works, Special
 * Flags...) deliberately have none - only the folder carries one.
 */
export const DOCS_ICONS: Record<string, ComponentType> = {
  AchievementUnlocker: AchievementUnlockerIcon,
  AutoIdle: AutoIdleIcon,
  Bell: BellIcon,
  Book: BookIcon,
  Brush: BrushIcon,
  Bug: BugIcon,
  CardFarming: CardFarmingIcon,
  Cloud: CloudIcon,
  Code: CodeIcon,
  Connect: ConnectIcon,
  CreditCard: CreditCardIcon,
  Crown: CrownIcon,
  Database: DatabaseIcon,
  Discord: DiscordIcon,
  Document: DocumentIcon,
  Download: DownloadIcon,
  EyeOff: EyeOffIcon,
  Favorites: FavoritesIcon,
  FreeGames: FreeGamesIcon,
  Globe: GlobeIcon,
  Hammer: HammerIcon,
  Help: HelpIcon,
  History: HistoryIcon,
  Idling: IdlingIcon,
  Inventory: InventoryIcon,
  Key: KeyIcon,
  Keyboard: KeyboardIcon,
  Language: LanguageIcon,
  Layers: LayersIcon,
  Layout: LayoutIcon,
  Palette: PaletteIcon,
  Plugins: PluginsIcon,
  Plus: PlusIcon,
  Robot: RobotIcon,
  Rocket: RocketIcon,
  Send: SendIcon,
  Settings: SettingsIcon,
  Shield: ShieldIcon,
  Sliders: SlidersIcon,
  Statistics: StatisticsIcon,
  Terminal: TerminalIcon,
  Trophy: TrophyIcon,
  UserCheck: UserCheckIcon,
  Users: UsersIcon,
  Wrench: WrenchIcon,
  Steam: SteamIcon,
}

/**
 * Resolves the page tree's icon names into components - the same shape as fumadocs' own
 * lucideIconsPlugin (its generic icon plugin isn't exported), over this file's list.
 */
export function docsIconsPlugin() {
  const resolve = <T extends { icon?: unknown }>(node: T) => {
    if (typeof node.icon !== 'string') return node
    const Icon = DOCS_ICONS[node.icon]
    if (!Icon) console.warn(`[docs icons] Unknown icon "${node.icon}" - add it to lib/docsIcons.ts`)
    node.icon = Icon ? createElement(Icon) : undefined
    return node
  }

  return {
    name: 'sgi:docs-icons',
    transformPageTree: { file: resolve, folder: resolve, separator: resolve },
  } satisfies LoaderPlugin
}
