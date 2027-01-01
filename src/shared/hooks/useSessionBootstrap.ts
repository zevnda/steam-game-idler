import type { LocalSteamUser } from '@/features/local-sign-in/types'
import type { AccountKey, SignedInAccount } from '@/shared/stores/sessionStore'
import { useEffect, useState } from 'react'
import Router from 'next/router'
import {
  clearPersistedAccount,
  loadPersistedAccounts,
  useSessionStore,
} from '@/shared/stores/sessionStore'
import { peekCachedSubscriptionTier } from '@/shared/stores/subscriptionStore'
import { invoke } from '@/shared/utils/invoke'
import { computeAllowedAccountKeys } from '@/shared/utils/subscriptionAccess'

export type BootstrapPhase = 'checking' | 'idle'

// Thrown by resumeAccount only for a failure that's genuinely unrecoverable no matter how many
// times it's retried - the ONLY case that justifies deleting a persisted account (see
// clearPersistedAccount's call site below). Everything else resumeAccount can throw is treated as
// transient/ambiguous and must never delete real account data, since a resume can fail for reasons
// that have nothing to do with whether the saved credential is actually still good (see the two
// throw sites below for the specific races this covers).
class PermanentResumeFailure extends Error {}

// How long the launch loader waits for the account the app was closed on. Signing in normally takes 2 to 3
// seconds, but one Steam server that doesn't answer already costs 6 before the next is tried (see
// SteamBot.ConnectAsync), and giving up too early flashes the sign-in page at somebody who's about to be
// signed in. A refused or missing sign-in ends the wait at once, so this is only for a Steam that stays silent.
const BOOT_RESUME_TIMEOUT_MS = 15_000

// Re-validates one persisted account against real backend state - shared by every entry in the
// persisted accounts map, not just the previously-active one. Deliberately does not blindly trust
// the persisted value the way `main`'s `useInit`/`userSummary` localStorage blob does:
//
// - Agent mode: `agent_login_with_token` actually attempts a logon using the refresh token saved
//   in Windows Credential Manager - a persisted username alone proves nothing. It's also safe to
//   call for an account whose `AgentProcess` is already live and logged on (a webview-only reload
//   leaves the Rust process untouched) - `AgentManager::login_with_token` no-ops instead of
//   re-sending a logon that could disrupt an already-healthy session. That no-op only fires when
//   `AgentProcess::steam_id()` is currently `Some`, though, and a resume landing during a transient
//   reconnect (steam_id briefly nulled) can get a real `LogOnAsync` sent against a mid-reconnect
//   connection, which can legitimately come back non-OK for reasons unrelated to whether the saved
//   token is still good. A bare `false` return here is therefore genuinely ambiguous - it must NOT
//   be treated the same as "no credentials exist at all" below.
// - Local mode: confirmed against a fresh `get_users()` read of `loginusers.vdf` - a persisted
//   steamId for an account the local Steam client no longer knows about would otherwise silently
//   resume into a broken state. But `get_users()` can also fail for unrelated reasons (a transient
//   I/O error), so only a clean read that genuinely omits this steamId means it's actually gone.
async function resumeAccount(account: SignedInAccount) {
  if (account.mode === 'agent') {
    let resumed: boolean
    try {
      resumed = await invoke<boolean>('agent_login_with_token', {
        username: account.username,
      })
    } catch (error) {
      // Rust's AppError::NoSavedAccount serializes to this exact string (see
      // src-tauri/src/error.rs's `code()`) - the one agent-mode failure that really is permanent,
      // since no token existing at all can't be fixed by retrying.
      if (error === 'agent_no_saved_credentials') {
        throw new PermanentResumeFailure('agent_no_saved_credentials')
      }
      throw error
    }
    if (!resumed) {
      throw new Error('agent_resume_failed')
    }
  } else {
    const users = await invoke<LocalSteamUser[]>('get_users')
    if (!users.some(user => user.steamId === account.steamId)) {
      throw new PermanentResumeFailure('local_account_not_found')
    }
  }
}

// Only a PermanentResumeFailure deletes real account data (see `resumeAccount`'s doc comment).
function logAndMaybeClearOnFailure(key: AccountKey, error: unknown) {
  // Deliberately logs the message, not the Error object itself - Next.js dev mode's console.error
  // patch promotes any raw Error instance argument into a full-screen "Runtime Error" overlay,
  // which would make this expected/handled, non-fatal resume failure look like an app crash.
  const reason = error instanceof Error ? error.message : error
  console.error(`Error resuming persisted session for ${key}:`, reason)
  if (error instanceof PermanentResumeFailure) {
    clearPersistedAccount(key)
  }
}

// Whether the account is signed in now. Never rejects, so one account's failure stays its own.
async function tryResume(key: AccountKey, account: SignedInAccount) {
  try {
    await resumeAccount(account)
    return true
  } catch (error) {
    logAndMaybeClearOnFailure(key, error)
    return false
  }
}

interface Attempt {
  key: AccountKey
  account: SignedInAccount
  isResumed: Promise<boolean>
}

// The account to open the app on: the one it was closed on, and only if that one can't be signed in, the
// first other one that can.
async function firstToOpen(attempts: Attempt[], activeKey: AccountKey | null) {
  const last = attempts.find(({ key }) => key === activeKey)
  if (last && (await last.isResumed)) return last
  return Promise.any(
    attempts.map(async attempt => {
      if (await attempt.isResumed) return attempt
      throw new Error('not resumed')
    }),
  ).catch(() => null)
}

// Attempts to resume every account that was signed in the last time the app was closed (or, on a
// dev webview-only reload, the last time the page loaded), so users aren't dropped back to the
// sign-in screen - or silently missing every backgrounded account from the switcher - on restart.
// Every persisted account is resumed independently and concurrently: one account failing to
// re-validate drops only that account's persisted entry and must not block or fail the others.
//
// Mounted once at the app root (`_app.tsx`), not just the sign-in landing page - real Next.js
// routing means a hard reload can land directly on any `/dashboard/*` URL, not just `/`. Root-
// mounting this means `_app.tsx` can gate rendering of the routed page behind
// `phase !== 'checking'`, so no page's own `if (!account) router.replace('/')` guard ever fires
// against a still-empty, not-yet-hydrated session store.
export const useSessionBootstrap = () => {
  const [phase, setPhase] = useState<BootstrapPhase>('checking')

  useEffect(() => {
    let cancelled = false

    const add = async (resumed: Attempt[], preferredKey: AccountKey) => {
      const accounts = Object.fromEntries(resumed.map(({ key, account }) => [key, account]))
      useSessionStore.getState().hydrateAccounts(accounts, preferredKey)
      // A reload on e.g. `/dashboard/card-farming` stays there. `Router` instead of `useRouter`, whose
      // pathname is the one from when the app started
      if (Router.pathname.startsWith('/dashboard')) return
      try {
        // Awaited, so the loader only goes away once the dashboard is there. Otherwise `_app.tsx`
        // renders `/`'s sign-in page for one frame in between
        await Router.replace('/dashboard')
      } catch (error) {
        // Must never leave the launch loader up forever
        console.error('Error navigating to /dashboard after session resume:', error)
      }
    }

    const bootstrap = async () => {
      const { accounts: persisted, activeKey } = loadPersistedAccounts()
      const entries = Object.entries(persisted) as [AccountKey, SignedInAccount][]
      if (entries.length === 0) {
        if (!cancelled) setPhase('idle')
        return
      }

      // Never reconnect an agent-mode account's live daemon session beyond the current tier's
      // concurrent-account cap - resuming unconditionally here would keep a downgraded user's
      // over-cap automation (idling/farming/unlocking) running in the background indefinitely,
      // reconnected fresh on every restart, even though the switcher already refuses to switch to
      // it. The tier has to be read straight from the cache (not the store) since
      // subscriptionStore doesn't hydrate until DashboardShell mounts, which this hook's own
      // `phase` gates. Over-cap accounts are still added to the store below so
      // they keep appearing dimmed/upsell-only in the switcher exactly like a live-session
      // downgrade already does (see useAgentAccountCapEnforcement) - they just never get their
      // backend session re-established.
      const allowedKeys = computeAllowedAccountKeys(persisted, peekCachedSubscriptionTier())
      const overCap = entries.filter(([key]) => !allowedKeys.has(key))
      const signedIn: Attempt[] = []
      const attempts = entries
        .filter(([key]) => allowedKeys.has(key))
        .map(([key, account]): Attempt => {
          const isResumed = tryResume(key, account)
          const attempt = { key, account, isResumed }
          void isResumed.then(resumed => resumed && signedIn.push(attempt))
          return attempt
        })

      const timeout = new Promise<null>(resolve =>
        setTimeout(() => resolve(null), BOOT_RESUME_TIMEOUT_MS),
      )
      const first = (await Promise.race([firstToOpen(attempts, activeKey), timeout])) ?? signedIn[0]
      if (cancelled) return

      const added = new Set(signedIn)
      if (first) {
        added.add(first)
        await add([...added], first.key)
      }
      if (cancelled) return
      setPhase('idle')

      // The others join the switcher whenever they're ready. They only change what's on screen if that's
      // still the sign-in page
      for (const attempt of attempts) {
        if (added.has(attempt)) continue
        void attempt.isResumed.then(resumed => {
          if (resumed && !cancelled) void add([attempt], attempt.key)
        })
      }

      // Last, since until every allowed account is there, one of these would be counted among them
      const results = await Promise.all(attempts.map(({ isResumed }) => isResumed))
      if (overCap.length > 0 && results.some(Boolean) && !cancelled) {
        useSessionStore.getState().hydrateAccounts(Object.fromEntries(overCap), null)
      }
    }

    bootstrap()
    return () => {
      cancelled = true
    }
  }, [])

  return phase
}
