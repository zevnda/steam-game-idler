import type { TranslationKey } from '@/i18n'

interface PermissionText {
  key: TranslationKey
  values?: Record<string, string>
  hintKey?: TranslationKey
}

const FIXED: Record<string, PermissionText> = {
  'notifications': { key: 'dashboard.plugins.permissions.notifications' },
  'clipboard': { key: 'dashboard.plugins.permissions.clipboard' },
  'idle': { key: 'dashboard.plugins.permissions.idle' },
  'features': { key: 'dashboard.plugins.permissions.features' },
  'features-start': { key: 'dashboard.plugins.permissions.featuresStart' },
  'discord-status': { key: 'dashboard.plugins.permissions.discordStatus' },
  'secrets': { key: 'dashboard.plugins.permissions.secrets' },
  'net:*': { key: 'dashboard.plugins.permissions.netAny' },
  'steam:FriendMessages': { key: 'dashboard.plugins.permissions.steamChat' },
  'steam:FriendsList': { key: 'dashboard.plugins.permissions.steamFriends' },
  'steam:FriendsList:write': { key: 'dashboard.plugins.permissions.steamFriendsWrite' },
  'steam:Player:write': { key: 'dashboard.plugins.permissions.steamPlayerWrite' },
  'steam:ChatRoom': { key: 'dashboard.plugins.permissions.steamGroups' },
  'steam:SteamNotification': { key: 'dashboard.plugins.permissions.steamNotifications' },
  'steam:Player': { key: 'dashboard.plugins.permissions.steamPlayer' },
  'steam:Econ': { key: 'dashboard.plugins.permissions.steamEcon' },
  'steam:*': { key: 'dashboard.plugins.permissions.steamAny' },
  'steam-messages': { key: 'dashboard.plugins.permissions.steamMessages' },
  'steam-game-servers': {
    key: 'dashboard.plugins.permissions.steamGameServers',
    hintKey: 'dashboard.plugins.permissions.steamGameServersHint',
  },
  'steam-web-read': { key: 'dashboard.plugins.permissions.steamWebRead' },
  'steam-web': {
    key: 'dashboard.plugins.permissions.steamWeb',
    hintKey: 'dashboard.plugins.permissions.steamWebHint',
  },
  'steam-guard': {
    key: 'dashboard.plugins.permissions.steamGuard',
    hintKey: 'dashboard.plugins.permissions.steamGuardHint',
  },
}

// The permission strings themselves are src-tauri/src/plugins/permissions.rs's `Permission`.
export function permissionText(permission: string) {
  if (Object.hasOwn(FIXED, permission)) return FIXED[permission]
  const [kind, value, write] = permission.split(':')
  const text: PermissionText =
    kind === 'net'
      ? { key: 'dashboard.plugins.permissions.net', values: { host: value } }
      : {
          key: write
            ? 'dashboard.plugins.permissions.steamWrite'
            : 'dashboard.plugins.permissions.steam',
          // "FriendMessages" reads better as "Friend Messages".
          values: { service: (value ?? kind).replace(/([a-z])([A-Z])/g, '$1 $2') },
        }
  return text
}
