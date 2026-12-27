/**
 * What the plugin docs' Steam API pages say that isn't in Steam's own definitions, which have no
 * descriptions. Written by hand, and only for what a plugin is likely to want: a method without one
 * still gets its fields.
 *
 * Which services get a page is decided here too. The rest are listed in one table, except those SGI
 * holds back from plugins (`HELD_BACK`, the same list as SteamMessagePolicy.cs).
 */
export const HELD_BACK = [
  'Authentication',
  'AuthenticationSupport',
  'Credentials',
  'EmbeddedClient',
  'Offline',
  'Secrets',
]

/** A service whose .proto file isn't simply named after it. */
export const FILES = {
  ChatUsability: 'chat',
  ClanChatRooms: 'chat',
  ChatRoom: 'chat',
  CloudGaming: 'auth',
  CommunityLinkFilter: 'linkfilter',
  ContentBuilder: 'depotbuilder',
  ContentServerDirectory: 'contentsystem',
  DepotContentDetection: 'contentsystem',
  EconMarket: 'market',
  FovasVideo: 'video',
  LobbyMatchmakingLegacy: 'lobbymatchmaking',
  QueuedMatchmaking: 'qms',
  QueuedMatchmakingGameHost: 'qms',
  RemoteClient: 'remoteclient_service',
  SiteLicense: 'site_license',
  SiteManager: 'site_license',
  SteamNotification: 'notifications',
  GameServer: 'gameservers',
  ValveHWSurvey: 'datapublisher',
}

export const PAGES = {
  FriendsList: {
    about: "The user's friends, friend requests and favorites.",
    methods: {
      GetFriendsList:
        'Everyone on the friends list. `efriendrelationship` is 3 for a friend, 2 for a request to answer and 4 for one the user sent.',
      GetFavorites: 'The friends and groups pinned to the top of Steam Chat.',
      SetFavorites: 'Replaces that list.',
      FavoritesChanged: 'The list changed, here or on another device.',
    },
  },
  Player: {
    about: 'Profiles, games, playtime, badges, achievements, nicknames and friend requests.',
    methods: {
      AddFriend: 'Sends or accepts a friend request.',
      RemoveFriend: 'Removes a friend.',
      IgnoreFriend: 'Ignores or stops ignoring someone.',
      GetOwnedGames:
        "An account's games and playtime. For the user's own, `sgi.games.list()` is simpler.",
      ClientGetLastPlayedTimes: 'When the user last played each game, and for how long.',
      GetAchievementsProgress: 'How many achievements the account has in each game.',
      GetGameAchievements: "A game's achievements, with names, icons and how rare they are.",
      GetTopAchievementsForGames: 'The rarest achievements an account has in each game.',
      GetPlayerLinkDetails: 'Names, avatars, status and current game for a list of accounts.',
      GetFriendsGameplayInfo: 'Which friends own, play or have played a game.',
      GetNicknameList: 'The nicknames the user has given to friends.',
      GetGameBadgeLevels: "The account's Steam level and its badge for one game.",
      GetCommunityBadgeProgress: "Progress towards one of Steam's own badges.",
      GetFavoriteBadge: "The badge shown on an account's profile.",
      GetProfileItemsOwned: 'Backgrounds, frames and avatars the user owns.',
      GetProfileItemsEquipped: "Backgrounds, frames and avatars on an account's profile.",
      SetProfileBackground: "Changes the user's profile background.",
      SetAvatarFrame: "Changes the user's avatar frame.",
      SetAnimatedAvatar: "Changes the user's animated avatar.",
      GetEmoticonList: 'Emoticons and stickers the user can use in chat.',
      GetPrivacySettings: "The user's profile privacy settings.",
      PostStatusToFriends: 'Posts a status to the activity feed.',
    },
  },
  FriendMessages: {
    about: 'Chat messages between friends.',
    methods: {
      SendMessage:
        'Sends a message to a friend. `chat_entry_type` 1 is text, and 2 shows "is typing".',
      GetRecentMessages: 'The latest messages with one friend.',
      GetActiveMessageSessions: 'Which chats have messages, and how many are unread.',
      AckMessage: 'Marks a chat as read.',
      UpdateMessageReaction: 'Adds or removes a reaction.',
    },
    events: {
      IncomingMessage: 'A friend sent a message, or the user sent one from somewhere else.',
      MessageReaction: 'Someone reacted to a message.',
      NotifyAckMessageEcho: 'The user read a chat somewhere else.',
    },
  },
  ChatRoom: {
    about: 'Group chats: messages, members, roles and invites.',
    methods: {
      GetMyChatRoomGroups: "The user's group chats.",
      SendChatMessage: 'Sends a message to a group chat.',
      GetMessageHistory: 'Older messages in a group chat.',
      AckChatMessage: 'Marks a group chat as read.',
      JoinChatRoomGroup: 'Joins a group chat.',
      LeaveChatRoomGroup: 'Leaves a group chat.',
      CreateInviteLink: 'Makes a link to join a group chat.',
      InviteFriendToChatRoomGroup: 'Invites a friend to a group chat.',
      UpdateMessageReaction: 'Adds or removes a reaction.',
    },
    events: { NotifyIncomingChatMessage: 'Someone sent a message in a group chat.' },
  },
  ClanChatRooms: { about: "Steam groups' chat rooms." },
  Econ: {
    about:
      'Inventories and trade offers. Listing, accepting and declining offers is in the [Web API](/docs/plugins/steam#steams-website) version of this service, `IEconService`, with the same permission.',
    methods: {
      GetInventoryItemsWithDescriptions: "An account's items in one game, with names and pictures.",
      GetAssetClassInfo: 'Names, pictures and details for a list of items.',
      GetTradeOfferAccessToken: "The token in the user's trade link. Can also make a new one.",
    },
  },
  EconMarket: { about: 'Whether the account can use the Community Market.' },
  FamilyGroups: {
    about: "The user's Steam Family: members, shared games, playtime and purchase requests.",
    methods: {
      GetFamilyGroupForUser: "The user's family, or their invites to one.",
      GetFamilyGroup: "A family's members and details.",
      GetSharedLibraryApps: 'Every game the family shares, and who owns it.',
      GetPlaytimeSummary: 'How much each member has played the shared games.',
      GetPurchaseRequests: "Children's requests to buy something.",
      RespondToRequestedPurchase: 'Approves or declines a purchase request.',
      GetChangeLog: 'What has changed in the family.',
      SetPreferredLender: 'Chooses whose copy of a game is borrowed.',
    },
    events: {
      NotifyRunningApps: 'What family members are playing now.',
      NotifyGroupChanged: 'Something about the family changed.',
    },
  },
  StoreBrowse: {
    about: 'Store pages: prices, descriptions, tags and reviews.',
    methods: {
      GetItems: 'Store details for a list of games. Choose what to include with `data_request`.',
      GetDLCForApps: "A list of games' DLC.",
      GetStoreCategories: "The store's categories, like Single-player.",
      GetPriceStops: "The prices the store's price filter uses.",
    },
  },
  Store: {
    about: "The user's store preferences, tags and discovery queue.",
    methods: {
      GetTagList: 'Every store tag and its name.',
      GetMostPopularTags: 'The most used store tags.',
      GetLocalizedNameForTags: 'Tag names in one language.',
      GetDiscoveryQueue: "The user's discovery queue.",
      SkipDiscoveryQueueItem: 'Skips a game in the discovery queue.',
      GetGamesFollowed: 'Games an account follows.',
      GetTrendingAppsAmongFriends: 'What friends are playing the most.',
      RegisterCDKey: 'Activates a product key on the account.',
    },
  },
  PublishedFile: {
    about: 'The Steam Workshop: searching, subscribing, voting and publishing.',
    methods: {
      QueryFiles: "Searches a game's Workshop.",
      GetDetails: 'Details for a list of Workshop items.',
      GetUserFiles: 'Items someone has published, subscribed to or favorited.',
      Subscribe: 'Subscribes to an item.',
      Unsubscribe: 'Unsubscribes from an item.',
      Vote: 'Votes an item up or down.',
      GetChangeHistory: "An item's change notes.",
      Publish: 'Publishes an item.',
      Update: "Changes one of the user's items.",
      Delete: "Deletes one of the user's items.",
    },
  },
  UserAccount: {
    about: 'The Steam Wallet, country and friend invite links.',
    methods: {
      GetClientWalletDetails: "The user's wallet balance and currency.",
      GetUserCountry: "The account's country.",
      CreateFriendInviteToken: 'Makes a quick friend invite link.',
      GetFriendInviteTokens: "The user's friend invite links.",
      RevokeFriendInviteToken: 'Cancels a friend invite link.',
      CancelLicenseForApp: 'Permanently removes a free game from the account.',
    },
  },
  SteamNotification: {
    about: "The notifications behind Steam's bell icon.",
    events: { NotificationsReceived: 'A new notification arrived.' },
  },
  GameNotifications: { about: 'Turn notifications from games that take turns, like chess.' },
  Inventory: {
    about: "Items in games that use Steam's own inventory service.",
    methods: {
      GetInventory: "The user's items in one of these games.",
      ConsumeItem: 'Uses up an item.',
      ExchangeItem: 'Swaps items for another, like crafting.',
      CombineItemStacks: 'Joins two stacks of an item.',
      SplitItemStack: 'Splits a stack of an item.',
    },
  },
  Cloud: {
    about: 'Steam Cloud saves.',
    methods: {
      EnumerateUserFiles: "The user's cloud files for a game.",
      ClientGetAppQuotaUsage: 'How much cloud space a game uses.',
      GetFileDetails: 'Details of one shared file.',
      Delete: 'Deletes a cloud file.',
    },
  },
  Parental: { about: 'Parental controls: settings, playtime and requests.' },
  Parties: { about: 'Party beacons, for finding people to play with.' },
  Broadcast: { about: 'Watching and managing Steam broadcasts.' },
  SteamTV: { about: 'Broadcast channels: searching, following and moderating.' },
  GameServers: { about: 'Looking up game servers by address or SteamID.' },
  RemoteClient: { about: 'Remote Play and Remote Play Together.' },
  Video: { about: 'Steam videos and where the user stopped watching.' },
  AccountHardware: { about: 'Controllers and Steam Deck parts registered to the account.' },
  CommunityLinkFilter: { about: "Steam's list of blocked links." },
  TwoFactor: {
    about:
      "The account's authenticator. This needs the dangerous `steam-guard` permission, because a mistake can lock the user out of their account.",
    methods: {
      QueryStatus: 'Whether the account has an authenticator, and since when.',
      QueryTime: "Steam's clock, for making codes.",
      AddAuthenticator: 'Starts adding an authenticator.',
      FinalizeAddAuthenticator: 'Finishes adding it, with a code from a text message or email.',
      RemoveAuthenticator: 'Removes it, with the recovery code.',
    },
  },
}

/** A complete, working example for the top of a page. */
export const EXAMPLES = {
  Player: `const reply = await sgi.steam.call('Player.GetPlayerLinkDetails#1', {
  steamids: [sgi.account.steamId],
})
const [account] = reply.message.accounts
console.log(account.public_data.persona_name)`,
  FriendMessages: `await sgi.steam.call('FriendMessages.SendMessage#1', {
  steamid: '76561197960287930',
  message: 'Hello!',
  chat_entry_type: 1,
})`,
  FamilyGroups: `const { message } = await sgi.steam.call('FamilyGroups.GetFamilyGroupForUser#1', {
  steamid: sgi.account.steamId,
  include_family_group_response: true,
})
for (const member of message.family_group?.members ?? []) console.log(member.steamid)`,
  StoreBrowse: `const { message } = await sgi.steam.call('StoreBrowse.GetItems#1', {
  ids: [{ appid: 440 }],
  context: { language: 'english', country_code: 'US' },
  data_request: { include_basic_info: true },
})
console.log(message.store_items[0].name)`,
}
