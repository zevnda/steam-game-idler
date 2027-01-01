import type { AgentEventPayload } from '@/features/agent-sign-in/types'
import type { PlayingSession } from '@/shared/stores/playingSessionStore'
import type { AccountKey } from '@/shared/stores/sessionStore'
import { listen } from '@tauri-apps/api/event'
import { useEffect } from 'react'
import { AGENT_EVENT_NAME } from '@/features/agent-sign-in/types'
import { isFromOtherSide, useCloudStore } from '@/shared/stores/cloudStore'
import { usePlayingSessionStore } from '@/shared/stores/playingSessionStore'
import { getAccountKey, useSessionStore } from '@/shared/stores/sessionStore'
import { callCloud, invoke } from '@/shared/utils/invoke'

// Steam's own delay plus the 60 seconds SteamUtility waits before it goes on (PlayingResumeGrace)
const OTHER_SIDE_GONE_AFTER_MS = 90_000

// Shows a pause, except that the window about it stays away right after the account moved to or from
// SGI Cloud: what Steam still reports as playing then is SGI on the other side, not the user.
const showPause = (key: AccountKey, session: PlayingSession) => {
  const { set, dismiss } = usePlayingSessionStore.getState()
  set(key, session)
  const movedAt = useCloudStore.getState().movedAt[key]
  if (session.blocked && movedAt && Date.now() - movedAt < OTHER_SIDE_GONE_AFTER_MS) dismiss(key)
}

// Mounted once from DashboardShell. Keeps playingSessionStore current from the daemon's
// `playing_session` events, plus one `get_agent_playing_sessions` snapshot on mount - a block that
// started before this listener existed (the user was already mid-game when SGI launched and
// resumed its saved sessions) would otherwise never show. No log breadcrumb here: the Rust host
// already logs every transition (steam_agent::process::handle_line), this is display-only.
//
// An account that runs in SGI Cloud always looks paused from here: the other session that's playing is
// the Cloud's. So for those only what the Cloud itself says counts, which is when the user plays.
export const usePlayingSessionWatcher = () => {
  const running = useCloudStore(state => state.running)

  useEffect(() => {
    let cancelled = false
    // Accounts an event has already reported on - the snapshot below must not overwrite those,
    // since it may have been taken before that (newer) event.
    const reportedKeys = new Set<AccountKey>()

    const unlisten = listen<AgentEventPayload>(AGENT_EVENT_NAME, ({ payload }) => {
      const key = getAccountKey({ mode: 'agent', username: payload.account })

      if (payload.event === 'playing_session') {
        if (isFromOtherSide(key, payload.cloud)) return
        reportedKeys.add(key)
        const session = payload.payload as unknown as PlayingSession
        showPause(key, {
          blocked: Boolean(session.blocked),
          appId: session.appId ?? null,
          sinceMs: session.sinceMs ?? null,
        })
        return
      }

      // A session that's gone for good (signed out, or terminally replaced - see
      // useAgentReauthWatcher) can't report its own unblock anymore, so drop any pause it left.
      // "Reconnecting" deliberately doesn't clear - a "playing elsewhere" kick reconnects while
      // staying paused.
      if (payload.event === 'status_changed') {
        const result = payload.payload.result
        if (result === 'Disconnected' || result === 'LoggedInElsewhere') {
          reportedKeys.add(key)
          usePlayingSessionStore.getState().set(key, { blocked: false, appId: null, sinceMs: null })
        }
      }
    })

    for (const [key, isInCloud] of Object.entries(running)) {
      const account = useSessionStore.getState().accounts[key]
      if (!isInCloud || account?.mode !== 'agent') continue
      usePlayingSessionStore.getState().set(key, { blocked: false, appId: null, sinceMs: null })
      callCloud<Record<string, PlayingSession>>(account, 'get_agent_playing_sessions')
        .then(sessions => {
          const session = sessions[account.username.toLowerCase()]
          if (!cancelled && session && !reportedKeys.has(key)) showPause(key, session)
        })
        .catch(error => console.error('Error in (get_agent_playing_sessions) in the cloud:', error))
    }

    invoke<Record<string, PlayingSession>>('get_agent_playing_sessions')
      .then(sessions => {
        if (cancelled) return
        for (const [username, session] of Object.entries(sessions)) {
          const key = getAccountKey({ mode: 'agent', username })
          if (!reportedKeys.has(key) && !running[key]) showPause(key, session)
        }
      })
      .catch(error => {
        console.error('Error in (get_agent_playing_sessions):', error)
      })

    return () => {
      cancelled = true
      unlisten.then(stop => stop())
    }
  }, [running])
}
