using System.Collections.Generic;
using SteamUtility.Core.Models;

namespace SteamUtility.Daemon.Ipc
{
    // One `{id, unlock}` pair for the `achievement_set_bulk` command - mirrors
    // src-tauri/src/steam_agent/ipc.rs's `AchievementChange` wire shape exactly.
    public sealed class AchievementChangeRequest
    {
        public string Id { get; set; } = "";
        public bool Unlock { get; set; }
    }

    public class IpcRequest
    {
        public string? Id { get; set; }
        public string Cmd { get; set; } = "";
        public string? User { get; set; }
        public string? PassB64 { get; set; }
        public string? RefreshTokenB64 { get; set; }
        public string? Code { get; set; }
        public List<uint>? AppIds { get; set; }
        public uint? AppId { get; set; }
        public string? AchievementId { get; set; }
        public bool? Unlock { get; set; }
        public List<StatUpdateRequest>? Stats { get; set; }
        public List<AchievementChangeRequest>? AchievementChanges { get; set; }
        public string? PersonaState { get; set; }

        // `idle_set` only - replaces the "Playing <game>" text friends see for the idling
        // announcement with this text instead. Only takes visible effect when paired with a real,
        // owned app id; Steam silently ignores it for a synthetic/unowned game_id.
        public string? GameExtraInfo { get; set; }

        // `achievements_get`/`get_owned_apps` - a Steam schema language key (e.g. "english",
        // "schinese"), pre-mapped Rust-side from the app's own locale. See
        // AchievementHandler.GetAchievementsAndStatsAsync and OwnershipManager.GetOwnedGamesAsync.
        public string? Language { get; set; }

        // `get_owned_apps` only - when true, intersect the PICS-resolved owned app ids against the
        // same curated whitelist CLI mode's SteamworksLocalBackend uses as its ownership-check
        // candidate list, so agent mode can match CLI mode's "games only" scope. See
        // OwnershipManager.GetOwnedGamesAsync.
        public bool? GamesOnly { get; set; }

        // Everything below is for the raw Steam commands (steam_send, steam_call, steam_gc_send,
        // steam_subscribe) - see SteamMessageBridge. `PayloadB64` is the message body on its own,
        // without a header.
        public uint? MsgType { get; set; }
        public string? Method { get; set; }
        public string? PayloadB64 { get; set; }

        // Defaults to true: only a few old messages aren't protobuf.
        public bool? IsProto { get; set; }

        // Defaults to true. False for a message Steam never answers, which would otherwise only time
        // out.
        public bool? AwaitReply { get; set; }
        public int? TimeoutMs { get; set; }

        // `steam_call` only - lets this one call set up or remove the account's authenticator. The
        // host sets it from the plugin's permissions, never from anything the plugin sent.
        public bool? AllowSteamGuard { get; set; }

        // `steam_subscribe` only - replaces the previous set.
        public bool? AllMessages { get; set; }
        public List<uint>? MsgTypes { get; set; }
        public List<string>? Methods { get; set; }
    }
}
