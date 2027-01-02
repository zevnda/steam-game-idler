using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using SteamKit2;
using SteamKit2.Internal;
using SteamUtility.Core.Errors;
using SteamUtility.Core.Logging;
using SteamUtility.Daemon.Ipc;

namespace SteamUtility.Daemon.Bot
{
    // What came back for a request. `EResult` is Steam's own verdict and is passed on as-is: a failed
    // service call is still an answer, and only the caller knows what it means.
    public sealed record SteamReply(
        uint MsgType,
        bool IsProto,
        int EResult,
        string? ErrorMessage,
        string PayloadB64
    );

    // Lets the host send Steam any message and hear any message back, so a plugin can use a part of
    // Steam this app doesn't, without new code here. Bodies are opaque bytes in both directions: the
    // caller owns the message format. SteamMessagePolicy holds the few exceptions.
    //
    // Requests are matched to replies by job id, the way SteamKit2 does it for its own typed calls.
    // Those pending jobs aren't visible from outside SteamKit2, so this keeps its own list. The ids
    // come from the same SteamKit2 counter, which is what stops the two ever sharing one.
    public sealed class SteamMessageBridge : ClientMsgHandler
    {
        private static readonly TimeSpan DefaultTimeout = TimeSpan.FromSeconds(10);
        private static readonly TimeSpan MaxTimeout = TimeSpan.FromMinutes(2);

        private sealed class PendingRequest
        {
            public required TimeSpan Timeout { get; init; }
            public required CancellationTokenSource Expiry { get; init; }
            public TaskCompletionSource<SteamReply> Reply { get; } =
                new(TaskCreationOptions.RunContinuationsAsynchronously);
        }

        // Replaced as a whole by Subscribe and only ever read as a whole, so the network thread never
        // sees half of an update.
        private sealed record Subscriptions(
            bool AllMessages,
            HashSet<uint> Messages,
            HashSet<string> Notifications,
            HashSet<uint> GcApps
        );

        private readonly SteamBot _bot;
        private readonly ConcurrentDictionary<ulong, PendingRequest> _pending = new();
        private volatile Subscriptions _subscriptions = new(false, new(), new(), new());

        public SteamMessageBridge(SteamBot bot)
        {
            _bot = bot;
            // Steam forgets this connection's jobs when it drops, so no reply is coming.
            _bot.Disconnected += (_, _) => FailAll();
        }

        // Replaces the whole set, like idle_set. `allMessages` covers ordinary messages only;
        // service notifications and game coordinator messages are always asked for by name.
        public void Subscribe(
            bool allMessages,
            IEnumerable<uint> messages,
            IEnumerable<string> notifications,
            IEnumerable<uint> gcApps
        )
        {
            var next = new Subscriptions(
                allMessages,
                messages.ToHashSet(),
                notifications.ToHashSet(StringComparer.OrdinalIgnoreCase),
                gcApps.ToHashSet()
            );
            _subscriptions = next;
            Log.Info(
                "SteamMessages",
                $"Listening for {(allMessages ? "all" : next.Messages.Count)} messages, {next.Notifications.Count} notifications, {next.GcApps.Count} game coordinators"
            );
        }

        public Task<SteamReply?> SendAsync(
            uint msgType,
            bool isProto,
            byte[] body,
            bool awaitReply,
            int? timeoutMs
        )
        {
            // Masked before the check as well as for the send: the top bit only marks the format, so
            // leaving it on would let a held-back message through under a different number.
            var eMsg = MsgUtil.GetMsg(msgType);
            SteamMessagePolicy.EnsureCanSend(eMsg);
            IClientMsg message = isProto ? new RawProtobufMsg(eMsg, body) : new RawStructMsg(eMsg, body);
            return DispatchAsync(
                jobId =>
                {
                    message.SourceJobID = jobId;
                    Client.Send(message);
                },
                awaitReply,
                timeoutMs
            );
        }

        // A service method such as "Player.GetOwnedGames#1", the way Steam does nearly everything new.
        public Task<SteamReply?> CallServiceAsync(
            string method,
            byte[] body,
            bool awaitReply,
            int? timeoutMs,
            bool allowSteamGuard = false
        )
        {
            SteamMessagePolicy.EnsureCanCall(method, allowSteamGuard);
            var message = new RawProtobufMsg(EMsg.ServiceMethodCallFromClient, body);
            message.Header.Proto.target_job_name = method;
            return DispatchAsync(
                jobId =>
                {
                    message.SourceJobID = jobId;
                    Client.Send(message);
                },
                awaitReply,
                timeoutMs
            );
        }

        // Steam only connects an account to a game's servers while that game is being played, so the
        // caller has to be idling `appId` first or nothing answers.
        public Task<SteamReply?> SendGcAsync(
            uint appId,
            uint msgType,
            bool isProto,
            byte[] body,
            bool awaitReply,
            int? timeoutMs
        )
        {
            if (appId == 0)
            {
                throw new InvalidAppIdException();
            }
            var coordinator = Client.GetHandler<SteamGameCoordinator>()!;
            return DispatchAsync(
                jobId =>
                    coordinator.Send(
                        new RawGcMsg(MsgUtil.GetGCMsg(msgType), isProto, body, jobId),
                        appId
                    ),
                awaitReply,
                timeoutMs
            );
        }

        private async Task<SteamReply?> DispatchAsync(
            Action<JobID> send,
            bool awaitReply,
            int? timeoutMs
        )
        {
            if (!_bot.IsLoggedOn)
            {
                throw new NotLoggedOnException();
            }
            if (!awaitReply)
            {
                send(JobID.Invalid);
                return null;
            }

            var timeout = timeoutMs is > 0
                ? TimeSpan.FromMilliseconds(Math.Min(timeoutMs.Value, MaxTimeout.TotalMilliseconds))
                : DefaultTimeout;
            using var expiry = new CancellationTokenSource(timeout);
            var pending = new PendingRequest { Timeout = timeout, Expiry = expiry };
            var jobId = Client.GetNextJobID();
            // Registered before sending: the reply arrives on another thread and can beat us here.
            _pending[jobId] = pending;
            try
            {
                // Surfaces as TaskCanceledException, which ExceptionMapper reports as
                // steam_request_timeout like every other unanswered Steam request.
                using var registration = expiry.Token.Register(() => pending.Reply.TrySetCanceled());
                send(jobId);
                return await pending.Reply.Task;
            }
            finally
            {
                _pending.TryRemove(jobId, out _);
            }
        }

        public override void HandleMsg(IPacketMsg packetMsg)
        {
            // This runs on SteamKit2's network thread for every message the account receives, so one
            // malformed packet must not throw out of here.
            try
            {
                Handle(packetMsg);
            }
            catch (Exception ex)
            {
                Log.Warn("SteamMessages", $"Couldn't read {packetMsg.MsgType}: {ex.Message}");
            }
        }

        private void Handle(IPacketMsg packetMsg)
        {
            if (packetMsg.MsgType == EMsg.ClientFromGC)
            {
                HandleGc(packetMsg);
                return;
            }

            if (_pending.TryGetValue(packetMsg.TargetJobID, out var pending))
            {
                HandleReply(packetMsg, pending);
                return;
            }

            if (packetMsg.MsgType is EMsg.ServiceMethod or EMsg.ServiceMethodSendToClient)
            {
                HandleNotification(packetMsg);
                return;
            }

            var subscriptions = _subscriptions;
            if (
                (subscriptions.AllMessages || subscriptions.Messages.Contains((uint)packetMsg.MsgType))
                && SteamMessagePolicy.CanReceive(packetMsg.MsgType)
                && ReadPacket(packetMsg) is { } reply
            )
            {
                IpcServer.SendEvent(
                    "steam_message",
                    new SteamMessageEvent(reply.MsgType, reply.IsProto, reply.PayloadB64),
                    IpcJsonContext.Default.SteamMessageEvent
                );
            }
        }

        private static void HandleReply(IPacketMsg packetMsg, PendingRequest pending)
        {
            switch (packetMsg.MsgType)
            {
                // Steam is still working on it.
                case EMsg.JobHeartbeat:
                    try
                    {
                        pending.Expiry.CancelAfter(pending.Timeout);
                    }
                    catch (ObjectDisposedException)
                    {
                        // The request finished while this was arriving.
                    }
                    break;

                case EMsg.DestJobFailed:
                    pending.Reply.TrySetException(new SteamRequestFailedException());
                    break;

                default:
                    if (ReadPacket(packetMsg) is { } reply)
                    {
                        pending.Reply.TrySetResult(reply);
                    }
                    break;
            }
        }

        private void HandleNotification(IPacketMsg packetMsg)
        {
            var subscriptions = _subscriptions;
            if (subscriptions.Notifications.Count == 0 || !packetMsg.IsProto)
            {
                return;
            }
            var (header, payload) = ReadProtobuf(packetMsg);
            var method = header.target_job_name;
            if (
                subscriptions.Notifications.Contains(method)
                && SteamMessagePolicy.CanReceiveNotification(method)
            )
            {
                IpcServer.SendEvent(
                    "steam_notification",
                    new SteamNotificationEvent(method, payload),
                    IpcJsonContext.Default.SteamNotificationEvent
                );
            }
        }

        private void HandleGc(IPacketMsg packetMsg)
        {
            var body = new ClientMsgProtobuf<CMsgGCClient>(packetMsg, SteamKitProtobuf.Model).Body;
            var isProto = MsgUtil.IsProtoBuf(body.msgtype);
            var msgType = MsgUtil.GetGCMsg(body.msgtype);

            using var stream = new MemoryStream(body.payload);
            ulong targetJobId;
            if (isProto)
            {
                var header = new MsgGCHdrProtoBuf();
                header.Deserialize(stream);
                targetJobId = header.Proto.job_id_target;
            }
            else
            {
                var header = new MsgGCHdr();
                header.Deserialize(stream);
                targetJobId = header.TargetJobID;
            }
            var payloadB64 = Rest(stream);

            if (_pending.TryGetValue(targetJobId, out var pending))
            {
                pending.Reply.TrySetResult(
                    new SteamReply(msgType, isProto, (int)EResult.OK, null, payloadB64)
                );
            }
            else if (_subscriptions.GcApps.Contains(body.appid))
            {
                IpcServer.SendEvent(
                    "steam_gc_message",
                    new SteamGcMessageEvent(body.appid, msgType, isProto, payloadB64),
                    IpcJsonContext.Default.SteamGcMessageEvent
                );
            }
        }

        // Null for the handful of connection-setup messages that have neither header format.
        private static SteamReply? ReadPacket(IPacketMsg packetMsg)
        {
            var msgType = (uint)packetMsg.MsgType;
            if (packetMsg.IsProto)
            {
                var (header, payload) = ReadProtobuf(packetMsg);
                return new SteamReply(
                    msgType,
                    true,
                    header.eresult,
                    string.IsNullOrEmpty(header.error_message) ? null : header.error_message,
                    payload
                );
            }
            if (packetMsg is not PacketClientMsg)
            {
                return null;
            }
            using var stream = new MemoryStream(packetMsg.GetData());
            new ExtendedClientMsgHdr().Deserialize(stream);
            return new SteamReply(msgType, false, (int)EResult.OK, null, Rest(stream));
        }

        private static (CMsgProtoBufHeader Header, string PayloadB64) ReadProtobuf(IPacketMsg packetMsg)
        {
            using var stream = new MemoryStream(packetMsg.GetData());
            var header = new MsgHdrProtoBuf();
            header.Deserialize(stream);
            return (header.Proto, Rest(stream));
        }

        private static string Rest(MemoryStream stream) =>
            Convert.ToBase64String(stream.ToArray().AsSpan((int)stream.Position));

        private void FailAll()
        {
            foreach (var pending in _pending.Values)
            {
                pending.Reply.TrySetException(new NotLoggedOnException());
            }
        }
    }
}
