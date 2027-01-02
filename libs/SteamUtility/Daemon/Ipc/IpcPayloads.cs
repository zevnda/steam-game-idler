using System.Collections.Generic;
using System.Text.Json.Serialization;
using SteamUtility.Core.Models;
using SteamUtility.Daemon.Bot;

namespace SteamUtility.Daemon.Ipc
{
    // Everything the daemon sends besides the models it shares with CLI mode. Field names are
    // camelCase on the wire and have to match src-tauri/src/steam_agent/ipc.rs.

    public sealed record StatusChangedEvent(bool LoggedOn, string Result, string? SteamId);

    public sealed record SessionRejectedEvent(string Result);

    public sealed record PlayingSessionEvent(bool Blocked, uint? AppId);

    public sealed record IdleStateEvent(
        IReadOnlyList<uint> AppIds,
        IReadOnlyList<uint> FamilyLockedAppIds
    );

    // `refresh_token` and `cloud_sign_in`
    public sealed record SignInTokenEvent(string Username, string TokenB64);

    public sealed record QrChallengeUrlEvent(string ChallengeUrl);

    public sealed record QrScanStateEvent(bool Scanned);

    public sealed record GuardCodeIncorrectEvent(string GuardType, string? Detail);

    public sealed record LoginFailedEvent(string? Error);

    public sealed record SteamMessageEvent(uint MsgType, bool IsProto, string PayloadB64);

    public sealed record SteamNotificationEvent(string Method, string PayloadB64);

    public sealed record SteamGcMessageEvent(uint AppId, uint MsgType, bool IsProto, string PayloadB64);

    // How far a sign-in is. Only `need_guard_code` and `qr_challenge` have more to say than that.
    public sealed record LoginStatusResult(string Status);

    public sealed record GuardCodeNeededResult(string Status, string GuardType, string? Detail);

    public sealed record QrChallengeResult(string Status, string ChallengeUrl);

    public sealed record EndSignInResult(bool Ended);

    public sealed record OwnedGamesResult(IReadOnlyList<OwnedGame> Games);

    public sealed record AchievementProgressResult(IReadOnlyList<AchievementProgressDto> Progress);

    public sealed record AchievementsResult(
        IReadOnlyList<AchievementDto> Achievements,
        IReadOnlyList<StatDto> Stats,
        IReadOnlyList<AchievementGroupDto> Groups
    );

    public sealed record SuccessResult(bool Success);

    public sealed record BulkAchievementsResult(
        IReadOnlyList<string> Succeeded,
        IReadOnlyList<string> Failed
    );

    // The JSON code for all of it, made while compiling. Something new that's sent or read needs a
    // line here, and the compiler says so.
    [JsonSourceGenerationOptions(
        PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    )]
    [JsonSerializable(typeof(IpcRequest))]
    [JsonSerializable(typeof(StatusChangedEvent))]
    [JsonSerializable(typeof(SessionRejectedEvent))]
    [JsonSerializable(typeof(PlayingSessionEvent))]
    [JsonSerializable(typeof(IdleStateEvent))]
    [JsonSerializable(typeof(SignInTokenEvent))]
    [JsonSerializable(typeof(QrChallengeUrlEvent))]
    [JsonSerializable(typeof(QrScanStateEvent))]
    [JsonSerializable(typeof(GuardCodeIncorrectEvent))]
    [JsonSerializable(typeof(LoginFailedEvent))]
    [JsonSerializable(typeof(SteamMessageEvent))]
    [JsonSerializable(typeof(SteamNotificationEvent))]
    [JsonSerializable(typeof(SteamGcMessageEvent))]
    [JsonSerializable(typeof(LoginStatusResult))]
    [JsonSerializable(typeof(GuardCodeNeededResult))]
    [JsonSerializable(typeof(QrChallengeResult))]
    [JsonSerializable(typeof(EndSignInResult))]
    [JsonSerializable(typeof(WebSessionResult))]
    [JsonSerializable(typeof(OwnedGamesResult))]
    [JsonSerializable(typeof(AchievementProgressResult))]
    [JsonSerializable(typeof(FreeLicenseResult))]
    [JsonSerializable(typeof(AchievementsResult))]
    [JsonSerializable(typeof(SuccessResult))]
    [JsonSerializable(typeof(BulkAchievementsResult))]
    [JsonSerializable(typeof(SteamReply))]
    // StatDto.Value is an `object` that holds one of these two. The compiler can't see that, so
    // another kind of number there needs a line as well.
    [JsonSerializable(typeof(int))]
    [JsonSerializable(typeof(float))]
    internal sealed partial class IpcJsonContext : JsonSerializerContext { }
}
