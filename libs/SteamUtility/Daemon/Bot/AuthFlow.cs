using System;
using System.Text;
using System.Threading.Tasks;
using SteamKit2;
using SteamKit2.Authentication;
using SteamKit2.Internal;
using SteamUtility.Core.Errors;
using SteamUtility.Core.Logging;
using SteamUtility.Daemon.Ipc;

namespace SteamUtility.Daemon.Bot
{
    // Result of deriving a Steam Community web session directly from an already-authenticated
    // SteamKit2 connection - see AuthFlow.GetWebSessionAsync.
    public sealed class WebSessionResult
    {
        public required string SteamId { get; init; }
        public required string SteamLoginSecure { get; init; }
    }

    public sealed class AuthFlow
    {
        // How this sign-in is labelled on the user's Steam account (Security & Devices), replacing
        // SteamKit2's default of "<machine name> (SteamKit2)". Keeps the machine name so someone
        // using the app on two PCs can still tell the entries apart. Only sent when signing in, not
        // when resuming from a saved token, so an existing session isn't relabelled by an update.
        //
        // A property rather than a static field on purpose: Environment.MachineName can throw if the
        // OS won't report a name. Read here, that surfaces as one failed sign-in inside the sign-in
        // methods' own try/catch. A static field would throw while AuthFlow's type initializes,
        // taking down the whole daemon at startup, including resuming a saved session.
        private static string DeviceFriendlyName => $"{Environment.MachineName} (Steam Game Idler)";

        // A sign-in that's made here but used by SGI Cloud. It gets its own entry on the user's
        // Steam account, so they can end it there without signing out this computer.
        private const string CloudDeviceName = "Steam Game Idler (Cloud)";

        private readonly SteamBot _bot;

        // How often in a row Steam can't be asked about a sign-in before it's given up, and how long
        // to wait in between. ConnectAsync has its own tries on top of these.
        private const int MaxLostConnections = 4;
        private static readonly TimeSpan LostConnectionDelay = TimeSpan.FromSeconds(1);

        private TaskCompletionSource<string>? _pendingGuardCodeTcs;

        // Set while Steam waits for an approval in its mobile app. A code from the app works just as
        // well then, see SubmitGuardCode.
        private CredentialsAuthSession? _sessionToApprove;

        // The code the user entered last, for when the connection was gone before Steam had it.
        private string? _lastGuardCode;
        private string? _pendingLoginRequestId;
        private bool _guardResponseSent;

        public AuthFlow(SteamBot bot)
        {
            _bot = bot;
        }

        public async Task LoginWithCredentialsAsync(
            string? requestId,
            string username,
            string passwordBase64,
            bool forCloud = false
        )
        {
            _pendingLoginRequestId = requestId;
            _guardResponseSent = false;
            _pendingGuardCodeTcs = null;
            _sessionToApprove = null;
            _lastGuardCode = null;

            string password;
            try
            {
                password = Encoding.UTF8.GetString(Convert.FromBase64String(passwordBase64));
            }
            catch (Exception)
            {
                IpcServer.SendResponse(requestId, false, error: "invalid_password_encoding");
                return;
            }

            try
            {
                // BeginAuthSessionViaCredentialsAsync runs over the CM connection itself, not an
                // out-of-band call - the client must already be connected before starting it.
                await _bot.ConnectAsync();

                var authSession =
                    await _bot.Client.Authentication.BeginAuthSessionViaCredentialsAsync(
                        new AuthSessionDetails
                        {
                            Username = username,
                            Password = password,
                            IsPersistentSession = true,
                            PlatformType =
                                EAuthTokenPlatformType.k_EAuthTokenPlatformType_SteamClient,
                            ClientOSType = EOSType.Windows11,
                            DeviceFriendlyName = forCloud ? CloudDeviceName : DeviceFriendlyName,
                            Authenticator = new IpcAuthenticator(this),
                        }
                    );
                _sessionToApprove = authSession;

                // Started again after a lost connection it asks for the same things again, which
                // IpcAuthenticator answers without bothering the user.
                var pollResult = await KeepAskingAsync(() =>
                    authSession.PollingWaitForResultAsync()
                );
                _sessionToApprove = null;
                await _bot.ConnectAsync();

                if (forCloud)
                {
                    HandOverForCloud(pollResult.AccountName, pollResult.RefreshToken);
                    return;
                }

                var logOnResult = await _bot.LogOnAsync(
                    new SteamUser.LogOnDetails
                    {
                        Username = pollResult.AccountName,
                        AccessToken = pollResult.RefreshToken,
                        ShouldRememberPassword = true,
                        ChatMode = SteamUser.ChatMode.NewSteamChat,
                    }
                );

                if (logOnResult != EResult.OK)
                {
                    FailLogin($"logon_failed:{logOnResult}");
                    return;
                }

                _bot.RefreshToken = pollResult.RefreshToken;

                if (!_guardResponseSent)
                {
                    _guardResponseSent = true;
                    SendLoginStatus(requestId, "success");
                }

                SendToken("refresh_token", pollResult.AccountName, pollResult.RefreshToken);
            }
            catch (Exception ex)
            {
                FailLogin(ex.Message);
            }
        }

        // QR sign-in is a sibling of the credentials flow, not a separate mechanism - both go
        // through SteamAuthentication and resolve to the same AuthPollResult/LogOnAsync tail.
        // Unlike credentials, no username is known until the mobile app scan resolves one, so this
        // reuses the same _guardResponseSent one-shot-response-then-events plumbing:
        // the request's response carries the initial challenge URL, and everything after arrives
        // as async events instead, reusing the same "refresh_token"/"login_failed" events
        // LoginWithCredentialsAsync already emits.
        public async Task LoginWithQrAsync(string? requestId, bool forCloud = false)
        {
            _pendingLoginRequestId = requestId;
            _guardResponseSent = false;
            _pendingGuardCodeTcs = null;

            try
            {
                await _bot.ConnectAsync();

                var authSession = await _bot.Client.Authentication.BeginAuthSessionViaQRAsync(
                    new AuthSessionDetails
                    {
                        IsPersistentSession = true,
                        PlatformType = EAuthTokenPlatformType.k_EAuthTokenPlatformType_SteamClient,
                        ClientOSType = EOSType.Windows11,
                        DeviceFriendlyName = forCloud ? CloudDeviceName : DeviceFriendlyName,
                    }
                );

                _guardResponseSent = true;
                IpcServer.SendResult(
                    requestId,
                    new QrChallengeResult("qr_challenge", authSession.ChallengeURL),
                    IpcJsonContext.Default.QrChallengeResult
                );

                var approval = await WaitForQrApprovalAsync(authSession);

                // Logging on below takes a few seconds, and the app would otherwise look idle
                // for all of it even though the user has already approved on their phone.
                IpcServer.SendEvent("qr_approved");

                if (forCloud)
                {
                    HandOverForCloud(approval.account_name, approval.refresh_token);
                    return;
                }

                var logOnResult = await _bot.LogOnAsync(
                    new SteamUser.LogOnDetails
                    {
                        Username = approval.account_name,
                        AccessToken = approval.refresh_token,
                        ShouldRememberPassword = true,
                        ChatMode = SteamUser.ChatMode.NewSteamChat,
                    }
                );

                if (logOnResult != EResult.OK)
                {
                    FailLogin($"logon_failed:{logOnResult}");
                    return;
                }

                _bot.RefreshToken = approval.refresh_token;

                SendToken("refresh_token", approval.account_name, approval.refresh_token);
            }
            catch (Exception ex)
            {
                FailLogin(ex.Message);
            }
        }

        // Replaces SteamKit2's QrAuthSession.PollingWaitForResultAsync, which is the same loop but
        // keeps had_remote_interaction (set once the code has been scanned) to itself. Mirrors what
        // that method does, including throwing the same AuthenticationException: the frontend tells
        // an expired code from a denied one by that exception's message
        // (useAgentQrSignIn.ts's isRecoverableQrTimeout, errorMessageKey.ts's isDenied).
        private async Task<CAuthentication_PollAuthSessionStatus_Response> WaitForQrApprovalAsync(
            QrAuthSession authSession
        )
        {
            var service = _bot
                .Client.GetHandler<SteamUnifiedMessages>()!
                .CreateService<Authentication>();
            var clientId = authSession.ClientID;
            var isScanned = false;

            while (true)
            {
                var message = await KeepAskingAsync(async () =>
                    await service.PollAuthSessionStatus(
                        new CAuthentication_PollAuthSessionStatus_Request
                        {
                            client_id = clientId,
                            request_id = authSession.RequestID,
                        }
                    )
                );

                if (message.Result != EResult.OK)
                {
                    throw new AuthenticationException("Failed to poll status", message.Result);
                }

                var response = message.Body;

                if (response.new_client_id != 0)
                {
                    clientId = response.new_client_id;
                }

                // Steam rotates the code until it's scanned, and each new one must be re-rendered
                // or the code on screen goes stale. The frontend treats a new code as not scanned,
                // so the flag resets to re-announce a scan that's still in place.
                if (!string.IsNullOrEmpty(response.new_challenge_url))
                {
                    isScanned = false;
                    IpcServer.SendEvent(
                        "qr_challenge_url",
                        new QrChallengeUrlEvent(response.new_challenge_url),
                        IpcJsonContext.Default.QrChallengeUrlEvent
                    );
                }

                if (!string.IsNullOrEmpty(response.refresh_token))
                {
                    return response;
                }

                if (response.had_remote_interaction != isScanned)
                {
                    isScanned = response.had_remote_interaction;
                    IpcServer.SendEvent(
                        "qr_scan_state",
                        new QrScanStateEvent(isScanned),
                        IpcJsonContext.Default.QrScanStateEvent
                    );
                }

                await Task.Delay(authSession.PollingInterval);
            }
        }

        // Steam closes a connection nobody has signed in on after about a minute, while the sign-in
        // that's being approved stays good for longer. Finding the phone or waiting for the email
        // easily takes that long, so this connects again and goes on asking about the same one.
        private async Task<T> KeepAskingAsync<T>(Func<Task<T>> ask)
        {
            for (var lost = 0; ; lost++)
            {
                var startedAt = DateTime.UtcNow;
                try
                {
                    await _bot.ConnectAsync();
                    return await ask();
                }
                // What SteamKit2 throws when the connection closes before the answer, or none comes
                catch (Exception ex)
                    when (ex is AsyncJobFailedException or TaskCanceledException
                        && lost < MaxLostConnections
                    )
                {
                    // It worked for a while, so this is the next minute being over and not trouble
                    if (DateTime.UtcNow - startedAt > TimeSpan.FromSeconds(30))
                    {
                        lost = 0;
                    }
                    Log.Info("Daemon", "Lost the connection during a sign-in, connecting again");
                    await Task.Delay(LostConnectionDelay);
                }
            }
        }

        public async Task<bool> LoginWithRefreshTokenAsync(
            string username,
            string refreshTokenBase64
        )
        {
            string refreshToken;
            try
            {
                refreshToken = Encoding.UTF8.GetString(
                    Convert.FromBase64String(refreshTokenBase64)
                );
            }
            catch (Exception)
            {
                return false;
            }

            await _bot.ConnectAsync();

            var logOnResult = await _bot.LogOnAsync(
                new SteamUser.LogOnDetails
                {
                    Username = username,
                    AccessToken = refreshToken,
                    ShouldRememberPassword = true,
                    // Without this Steam sends chat messages in its old format only, which plugins
                    // listening for FriendMessagesClient notifications never see.
                    ChatMode = SteamUser.ChatMode.NewSteamChat,
                }
            );

            if (logOnResult == EResult.OK)
            {
                _bot.RefreshToken = refreshToken;
            }

            return logOnResult == EResult.OK;
        }

        // Derives a Steam Community web session (steamLoginSecure) directly from the live
        // SteamKit2 connection, no interactive login/webview needed: mint a short-lived access
        // token subordinate to the already-possessed refresh token via
        // SteamAuthentication.GenerateAccessTokenForAppAsync, then build steamLoginSecure in the
        // same "{steamId}||{accessToken}" (URL-escaped) shape real Steam Community cookies use.
        // CLI mode has no equivalent, hence Rust's card_farming::session module only ever calls
        // this for agent-mode accounts.
        // Tells Steam that this sign-in isn't used any more, so it's over for good and a copy of it
        // would be worthless. Only for SGI Cloud, when the user takes their account out of it.
        public async Task<bool> EndSignInAsync()
        {
            if (!_bot.IsLoggedOn)
            {
                throw new NotLoggedOnException();
            }

            if (string.IsNullOrEmpty(_bot.RefreshToken))
            {
                throw new NoRefreshTokenException();
            }

            var response = await _bot
                .UnifiedMessagesHandler.CreateService<Authentication>()
                .RevokeToken(
                    new CAuthentication_Token_Revoke_Request
                    {
                        token = _bot.RefreshToken,
                        revoke_action = EAuthTokenRevokeAction.k_EAuthTokenRevokePermanent,
                    }
                );
            Log.Info("Daemon", $"Ended this sign-in at Steam: {response.Result}");
            return response.Result == EResult.OK;
        }

        public async Task<WebSessionResult> GetWebSessionAsync()
        {
            if (!_bot.IsLoggedOn || _bot.SteamID == null)
            {
                throw new NotLoggedOnException();
            }

            if (string.IsNullOrEmpty(_bot.RefreshToken))
            {
                throw new NoRefreshTokenException();
            }

            var result = await _bot.Client.Authentication.GenerateAccessTokenForAppAsync(
                _bot.SteamID,
                _bot.RefreshToken,
                allowRenewal: false
            );

            var steamId = ((ulong)_bot.SteamID).ToString();
            var steamLoginSecure = Uri.EscapeDataString($"{steamId}||{result.AccessToken}");

            return new WebSessionResult { SteamId = steamId, SteamLoginSecure = steamLoginSecure };
        }

        public void SubmitGuardCode(string? requestId, string code)
        {
            if (_pendingGuardCodeTcs != null)
            {
                _pendingGuardCodeTcs.TrySetResult(code);
                IpcServer.SendResponse(requestId, true);
                return;
            }

            if (_sessionToApprove is { } session)
            {
                IpcServer.SendResponse(requestId, true);
                _ = SendCodeInsteadAsync(session, code);
                return;
            }

            IpcServer.SendResponse(requestId, false, error: "no_pending_guard_code");
        }

        // A code from the mobile app instead of approving there. Once Steam has accepted it, the
        // sign-in that's being waited for goes through like an approved one.
        private async Task SendCodeInsteadAsync(CredentialsAuthSession session, string code)
        {
            try
            {
                await KeepAskingAsync(async () =>
                {
                    await session.SendSteamGuardCodeAsync(
                        code,
                        EAuthSessionGuardType.k_EAuthSessionGuardType_DeviceCode
                    );
                    return true;
                });
            }
            // It arrived the first time, and only the answer got lost
            catch (AuthenticationException ex) when (ex.Result == EResult.DuplicateRequest) { }
            catch (Exception ex)
            {
                Log.Warn("Daemon", $"Steam didn't take the code: {ex.Message}");
                IpcServer.SendEvent(
                    "guard_code_incorrect",
                    new GuardCodeIncorrectEvent("device", null),
                    IpcJsonContext.Default.GuardCodeIncorrectEvent
                );
            }
        }

        // Never logs on with it: that would be a second session of the account on this computer, next to
        // the one SGI already has.
        private void HandOverForCloud(string username, string refreshToken)
        {
            if (!_guardResponseSent)
            {
                _guardResponseSent = true;
                SendLoginStatus(_pendingLoginRequestId, "success");
            }

            SendToken("cloud_sign_in", username, refreshToken);
        }

        private static void SendToken(string eventName, string username, string refreshToken) =>
            IpcServer.SendEvent(
                eventName,
                new SignInTokenEvent(
                    username,
                    Convert.ToBase64String(Encoding.UTF8.GetBytes(refreshToken))
                ),
                IpcJsonContext.Default.SignInTokenEvent
            );

        private static void SendLoginStatus(string? requestId, string status) =>
            IpcServer.SendResult(
                requestId,
                new LoginStatusResult(status),
                IpcJsonContext.Default.LoginStatusResult
            );

        private void FailLogin(string error)
        {
            if (_guardResponseSent)
            {
                IpcServer.SendEvent(
                    "login_failed",
                    new LoginFailedEvent(error),
                    IpcJsonContext.Default.LoginFailedEvent
                );
                return;
            }

            _guardResponseSent = true;
            IpcServer.SendResponse(_pendingLoginRequestId, false, error);
        }

        private async Task<string> WaitForGuardCodeAsync(
            string guardType,
            string? detail,
            bool wasIncorrect
        )
        {
            // Asked again without the last one being wrong: Steam never got it
            if (!wasIncorrect && _lastGuardCode is { } undelivered)
            {
                return undelivered;
            }

            _pendingGuardCodeTcs = new TaskCompletionSource<string>(
                TaskCreationOptions.RunContinuationsAsynchronously
            );

            if (!_guardResponseSent)
            {
                _guardResponseSent = true;
                IpcServer.SendResult(
                    _pendingLoginRequestId,
                    new GuardCodeNeededResult("need_guard_code", guardType, detail),
                    IpcJsonContext.Default.GuardCodeNeededResult
                );
            }
            else
            {
                IpcServer.SendEvent(
                    "guard_code_incorrect",
                    new GuardCodeIncorrectEvent(guardType, detail),
                    IpcJsonContext.Default.GuardCodeIncorrectEvent
                );
            }

            _lastGuardCode = await _pendingGuardCodeTcs.Task;
            // The user may have needed longer than Steam keeps the connection open
            await _bot.ConnectAsync();
            return _lastGuardCode;
        }

        private void NotifyGuardConfirmationNeeded()
        {
            if (_guardResponseSent)
            {
                return;
            }

            _guardResponseSent = true;
            SendLoginStatus(_pendingLoginRequestId, "need_guard_confirmation");
        }

        // Bridges SteamKit2's interactive 2FA prompts to the IPC protocol: instead of blocking on
        // console input like SteamKit2's own UserConsoleAuthenticator, it relays the prompt as an
        // IPC response/event and waits for the frontend to round-trip a code via submit_guard_code.
        private sealed class IpcAuthenticator : IAuthenticator
        {
            private readonly AuthFlow _owner;

            public IpcAuthenticator(AuthFlow owner)
            {
                _owner = owner;
            }

            public Task<string> GetDeviceCodeAsync(bool previousCodeWasIncorrect) =>
                _owner.WaitForGuardCodeAsync("device", null, previousCodeWasIncorrect);

            public Task<string> GetEmailCodeAsync(string email, bool previousCodeWasIncorrect) =>
                _owner.WaitForGuardCodeAsync("email", email, previousCodeWasIncorrect);

            public Task<bool> AcceptDeviceConfirmationAsync()
            {
                _owner.NotifyGuardConfirmationNeeded();
                return Task.FromResult(true);
            }
        }
    }
}
