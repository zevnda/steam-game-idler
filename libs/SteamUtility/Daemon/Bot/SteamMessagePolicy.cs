using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using SteamKit2;
using SteamUtility.Core.Errors;

namespace SteamUtility.Daemon.Bot
{
    // The only things SteamMessageBridge won't pass through. Everything else is allowed here, and
    // whether a particular plugin may use it is the host's decision (its permissions).
    //
    // Two groups are held back:
    // - Anything that signs in or out, or carries a sign-in secret (password, token, login key). A
    //   plugin acts through the signed-in session and must never be able to take it elsewhere.
    // - The "games being played" announcement. Steam keeps one list per connection and each announce
    //   replaces it, so it has to go through the host's shared idle claims or it would stop
    //   everything else that's idling.
    //
    // Checked here rather than in the host because this is the last point before Steam, so there's no
    // second route around it.
    public static class SteamMessagePolicy
    {
        private static readonly HashSet<EMsg> SignInMessages = new()
        {
            EMsg.ClientLogon,
            EMsg.ClientLogonGameServer,
            EMsg.ClientLogOff,
            EMsg.ClientLogOnResponse,
            EMsg.ClientSessionToken,
            EMsg.ClientNewLoginKey,
            EMsg.ClientNewLoginKeyAccepted,
            EMsg.ClientRequestWebAPIAuthenticateUserNonce,
            EMsg.ClientRequestWebAPIAuthenticateUserNonceResponse,
            EMsg.ClientUpdateMachineAuth,
            EMsg.ClientUpdateMachineAuthResponse,
            EMsg.ClientReadMachineAuth,
            EMsg.ClientReadMachineAuthResponse,
            EMsg.ClientRequestMachineAuth,
            EMsg.ClientRequestMachineAuthResponse,
            EMsg.ClientAuthorizeLocalDeviceRequest,
            EMsg.ClientAuthorizeLocalDeviceResponse,
            EMsg.ClientAuthorizeLocalDeviceNotification,
            EMsg.ClientUseLocalDeviceAuthorizations,
            EMsg.ClientPasswordChange3,
            EMsg.ClientEmailChange3,
            EMsg.ClientVerifyPassword,
            EMsg.ClientResetPassword,
            EMsg.ClientCheckPassword,
            EMsg.ClientResetForgottenPassword,
            EMsg.ClientResetForgottenPassword3,
            EMsg.ClientResetForgottenPassword4,
            EMsg.ClientRequestForgottenPasswordEmail,
            EMsg.ClientRequestForgottenPasswordEmail3,
        };

        // Envelopes that carry another message or service call inside their body, where the checks
        // here couldn't see it. Service calls have their own command. The responses are only ever
        // handed to whoever made the call: AuthFlow's own token requests are answered this way too.
        private static readonly HashSet<EMsg> EnvelopeMessages = new()
        {
            EMsg.Multi,
            EMsg.ServiceMethod,
            EMsg.ServiceMethodResponse,
            EMsg.ServiceMethodCallFromClient,
            EMsg.ServiceMethodCallFromClientNonAuthed,
            EMsg.ServiceMethodSendToClient,
            EMsg.ClientServiceMethodLegacy,
            EMsg.ClientServiceMethodLegacyResponse,
            EMsg.ClientServiceCall,
            EMsg.ClientServiceCallResponse,
        };

        private static readonly HashSet<EMsg> PlayingMessages = new()
        {
            EMsg.ClientGamesPlayed,
            EMsg.ClientGamesPlayedNoDataBlob,
            EMsg.ClientGamesPlayedWithDataBlob,
        };

        private static readonly HashSet<string> SignInServices = new(StringComparer.OrdinalIgnoreCase)
        {
            "Authentication",
            "AuthenticationSupport",
            "Credentials",
            "EmbeddedClient",
            "OAuthToken",
            "Offline",
            "Secrets",
        };

        // Sets up or removes the account's authenticator, which hands out its secret and can lock the
        // user out. Unlike the services above this has a real use (an authenticator plugin), so the
        // host can allow it per request, for a plugin the user has given that permission.
        private const string SteamGuardService = "TwoFactor";

        // The harmless half of it, which needs no permission.
        private static readonly HashSet<string> OpenSteamGuardMethods = new(
            StringComparer.OrdinalIgnoreCase
        )
        {
            "TwoFactor.QueryStatus#1",
            "TwoFactor.QueryTime#1",
        };

        // "Service.Method#1". `\z` rather than `$`, which also matches before a trailing line break.
        private static readonly Regex MethodName = new(@"^(\w+)\.\w+#\d+\z", RegexOptions.ECMAScript);

        public static void EnsureCanSend(EMsg eMsg)
        {
            if (PlayingMessages.Contains(eMsg))
            {
                throw new SteamMessageNotAllowedException("steam_message_use_idling", eMsg.ToString());
            }
            if (EnvelopeMessages.Contains(eMsg))
            {
                throw new SteamMessageNotAllowedException(
                    "steam_message_use_service_call",
                    eMsg.ToString()
                );
            }
            if (SignInMessages.Contains(eMsg))
            {
                throw new SteamMessageNotAllowedException("steam_message_not_allowed", eMsg.ToString());
            }
        }

        public static void EnsureCanCall(string method, bool allowSteamGuard)
        {
            var match = MethodName.Match(method);
            if (!match.Success)
            {
                throw new InvalidSteamMethodException(method);
            }
            var service = match.Groups[1].Value;
            if (SignInServices.Contains(service))
            {
                throw new SteamMessageNotAllowedException("steam_message_not_allowed", method);
            }
            if (!allowSteamGuard && IsProtectedSteamGuardMethod(service, method))
            {
                throw new SteamMessageNotAllowedException("steam_guard_not_allowed", method);
            }
        }

        public static bool CanReceive(EMsg eMsg) =>
            !SignInMessages.Contains(eMsg) && !EnvelopeMessages.Contains(eMsg);

        public static bool CanReceiveNotification(string method)
        {
            var match = MethodName.Match(method);
            return match.Success && !SignInServices.Contains(match.Groups[1].Value);
        }

        private static bool IsProtectedSteamGuardMethod(string service, string method) =>
            string.Equals(service, SteamGuardService, StringComparison.OrdinalIgnoreCase)
            && !OpenSteamGuardMethods.Contains(method);
    }
}
