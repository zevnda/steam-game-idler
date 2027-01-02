import type { TranslationKey } from '@/i18n'

// Pasted cookies Steam refused, where the cookies themselves show what's wrong with them (see
// `Reason::code` in src-tauri/src/steam_community/pasted.rs). Spread into the error map of every
// page that takes them.
export const STEAM_COOKIE_ERROR_KEYS: Record<string, TranslationKey> = {
  steam_community_session_wrong_site: 'common.manualCookies.wrongSite',
  steam_community_session_wrong_account: 'common.manualCookies.wrongAccount',
  steam_community_session_incomplete: 'common.manualCookies.incomplete',
}
