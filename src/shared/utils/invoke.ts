import type { SignedInAccount } from '@/shared/stores/sessionStore'
import type { InvokeArgs, InvokeOptions } from '@tauri-apps/api/core'
import { invoke as tauriInvoke } from '@tauri-apps/api/core'
import { logFrontendError } from './frontendLogging'
import { useCloudStore } from '@/shared/stores/cloudStore'
import { getAccountKey } from '@/shared/stores/sessionStore'

// Stable `AppError` codes (see src-tauri/src/error.rs's `AppError::code()`) that represent an
// expected/user-caused outcome - a private profile, a not-yet-set API key, a rate limit already
// handled with backoff - rather than an app bug. Every call site already surfaces these via a
// toast or inline UI state, so logging them too would just bury the failures that actually need
// investigating when a user reports a bug. Anything NOT in this set reaching a `catch` block below
// is unexpected (an IO/network/parse/process failure) and gets written to the log file.
const EXPECTED_ERROR_CODES = new Set([
  'agent_no_saved_credentials',
  'agent_session_not_found',
  'player_profile_private',
  'player_no_timestamps',
  'player_profile_not_found',
  'market_price_rate_limited',
  'inventory_item_not_found',
  'steam_api_key_missing',
  'custom_background_invalid',
  // Expired-credentials outcome - Rust already logs the lifecycle event itself (session.rs's
  // `ensure_valid`) when it clears the saved cookies, so logging it again here as an unexpected
  // frontend failure would just duplicate that line.
  'steam_community_session_expired',
  // Badly pasted cookies - Rust logs what's wrong with them (pasted.rs)
  'steam_community_session_wrong_site',
  'steam_community_session_wrong_account',
  'steam_community_session_incomplete',
  // Family View blocking a cookie-authenticated fetch - Rust already logs this via
  // `is_family_view_blocked`'s call sites (inventory/card-farming/market scrapers), and it's a
  // real Steam-account-configuration outcome, not an app bug.
  'family_view_restricted',
  // CLI-mode pre-flight rejection (`require_steam_running`) - Rust already logs the warn itself,
  // and every call site surfaces this via a toast, so it's an expected/user-caused outcome too.
  'steam_not_running',
  // The rest of the local Steam client's states (see `LOCAL_STEAM_ERROR_KEYS`) - SteamUtility logs
  // each one with Steam's own message, forwarded into the app log, before it gets here.
  'steam_not_ready',
  'steam_client_outdated',
  'game_not_owned',
  'steam_game_unavailable',
])

// For an account that runs in the Cloud, these go there. The commands and their answers are the same,
// see src-tauri/src/engine.rs for what it knows.
const IN_CLOUD = new Set([
  'get_free_games_settings',
  'set_free_games_settings',
  'get_perfect_games',
  'get_idle_state',
  'get_family_locked_games',
  'toggle_manual_idle',
  'stop_all_idling',
  'get_idle_claims',
  'get_idle_start_times',
  'stop_owner_idling',
  'get_idling_global_max_idle_time',
  'set_idling_global_max_idle_time',
  'get_idling_max_idle_time',
  'set_idling_max_idle_time',
  'get_idling_customized_app_ids',
  'get_global_max_playtime',
  'set_global_max_playtime',
  'get_max_playtime',
  'set_max_playtime',
  'get_max_playtime_customized_app_ids',
  'get_games_with_drops',
  'start_farming',
  'stop_farming',
  'get_farming_state',
  'get_card_farming_settings',
  'set_card_farming_settings',
  'get_card_farming_whitelist',
  'add_to_card_farming_whitelist',
  'remove_from_card_farming_whitelist',
  'clear_card_farming_whitelist',
  'get_card_farming_blacklist',
  'add_to_card_farming_blacklist',
  'remove_from_card_farming_blacklist',
  'clear_card_farming_blacklist',
  'get_achievement_unlocker_queue',
  'add_to_achievement_unlocker_queue',
  'remove_from_achievement_unlocker_queue',
  'set_achievement_unlocker_queue_order',
  'get_achievement_unlocker_settings',
  'set_achievement_unlocker_settings',
  'get_achievement_unlocker_max_unlocks',
  'set_achievement_unlocker_max_unlocks',
  'get_achievement_unlocker_customized_app_ids',
  'get_achievement_order',
  'save_achievement_order',
  'start_achievement_unlocker',
  'update_achievement_unlocker_concurrency',
  'stop_achievement_unlocker',
  'get_achievement_unlocker_state',
  'get_auto_idle_list',
  'add_to_auto_idle_list',
  'add_many_to_auto_idle_list',
  'remove_from_auto_idle_list',
  'set_auto_idle_list_order',
  'set_auto_idle_enabled',
  'set_auto_idle_pinned',
  'start_auto_idle_games',
  'get_auto_idle_running',
  'get_auto_idle_settings',
  'set_auto_idle_settings',
])

// These change something on both sides: it's kept here, and what runs in the Cloud has to follow it
const ALSO_IN_CLOUD = new Set([
  'hide_game',
  'unhide_game',
  'unhide_all_games',
  'agent_set_presence_settings',
])

interface AccountArgs {
  account?: SignedInAccount
  username?: string
  manualCookies?: unknown
}

export const callCloud = async <T>(account: SignedInAccount, command: string, args?: object) =>
  await tauriInvoke<T>('call_cloud', { account, command, args: { account, ...args } })

// Copies the lists and settings of an account in the Cloud to this computer. It can be stopped from a
// phone at any time, and then this computer has to go on with the same ones.
export const copySetupFromCloud = async (account: SignedInAccount) => {
  const setup = await callCloud<object | null>(account, 'export_setup')
  // None from a Cloud that never got one of its own
  if (setup) await tauriInvoke('import_setup', { account, setup, timeZone: null })
}

const IS_EDIT = /^(add|clear|remove|save|set)_/
const copyTimers = new Map<string, ReturnType<typeof setTimeout>>()

const copySetupSoon = (account: SignedInAccount) => {
  const key = getAccountKey(account)
  clearTimeout(copyTimers.get(key))
  const copy = () => {
    if (!useCloudStore.getState().running[key]) return
    copySetupFromCloud(account).catch(error =>
      logFrontendError('invoke', "couldn't copy the setup from the cloud", {
        error: String(error),
      }),
    )
  }
  copyTimers.set(key, setTimeout(copy, 3000))
}

// The account a command is for, if that runs in the Cloud
const cloudAccount = (args?: InvokeArgs) => {
  const { account, username } = (args ?? {}) as AccountArgs
  const target = account ?? (username ? { mode: 'agent' as const, username } : null)
  return target && useCloudStore.getState().running[getAccountKey(target)] ? target : null
}

const run = async <T>(cmd: string, args?: InvokeArgs, options?: InvokeOptions) => {
  if (IN_CLOUD.has(cmd)) {
    const account = cloudAccount(args)
    // It has its own Steam Community session, so the user's cookies stay on this computer
    if (account) {
      const result = await callCloud<T>(account, cmd, { ...args, manualCookies: null })
      if (IS_EDIT.test(cmd)) copySetupSoon(account)
      return result
    }
  }
  const result = await tauriInvoke<T>(cmd, args, options)
  if (ALSO_IN_CLOUD.has(cmd)) {
    const account = cloudAccount(args)
    if (account) {
      await callCloud(account, cmd, args as object).catch(error =>
        logFrontendError('invoke', `${cmd} failed in the cloud`, { error: String(error) }),
      )
    }
  }
  return result
}

// Thin wrapper around `@tauri-apps/api/core`'s `invoke` that logs unexpected command failures to
// the backend's log file before rethrowing - a drop-in replacement (same name/signature) so every
// existing call site and its own try/catch/toast handling keeps working unchanged. Centralized here
// rather than added to each of the ~50 hooks that call `invoke` individually.
export async function invoke<T>(cmd: string, args?: InvokeArgs, options?: InvokeOptions) {
  try {
    return await run<T>(cmd, args, options)
  } catch (error) {
    if (!EXPECTED_ERROR_CODES.has(String(error))) {
      logFrontendError('invoke', `${cmd} failed`, { error: String(error) })
    }
    throw error
  }
}
