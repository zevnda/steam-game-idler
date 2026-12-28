using System.IO;
using SteamKit2;
using SteamKit2.GC;
using SteamKit2.Internal;

namespace SteamUtility.Daemon.Bot
{
    // SteamKit2's own message classes are typed: each needs a C# class for its body. These carry the
    // body as the bytes the caller supplied, so a message SteamKit2 has no class for (or that Valve
    // adds later) can still be sent. Only the header is ours to fill in.

    // A protobuf message, which is nearly everything Steam uses today.
    public sealed class RawProtobufMsg : MsgBase<MsgHdrProtoBuf>, IClientMsg
    {
        private readonly byte[] _body;

        public RawProtobufMsg(EMsg eMsg, byte[] body)
        {
            _body = body;
            Header.Msg = eMsg;
        }

        public override bool IsProto => true;
        public override EMsg MsgType => Header.Msg;

        public override int SessionID
        {
            get => Header.Proto.client_sessionid;
            set => Header.Proto.client_sessionid = value;
        }

        public override SteamID? SteamID
        {
            get => Header.Proto.steamid;
            set => Header.Proto.steamid = value ?? 0;
        }

        public override JobID TargetJobID
        {
            get => Header.Proto.jobid_target;
            set => Header.Proto.jobid_target = value;
        }

        public override JobID SourceJobID
        {
            get => Header.Proto.jobid_source;
            set => Header.Proto.jobid_source = value;
        }

        public override byte[] Serialize()
        {
            using var stream = new MemoryStream();
            Header.Serialize(stream);
            stream.Write(_body);
            return stream.ToArray();
        }
    }

    // An older fixed-layout message.
    public sealed class RawStructMsg : MsgBase<ExtendedClientMsgHdr>, IClientMsg
    {
        private readonly byte[] _body;

        public RawStructMsg(EMsg eMsg, byte[] body)
        {
            _body = body;
            Header.SetEMsg(eMsg);
        }

        public override bool IsProto => false;
        public override EMsg MsgType => Header.Msg;

        public override int SessionID
        {
            get => Header.SessionID;
            set => Header.SessionID = value;
        }

        public override SteamID? SteamID
        {
            get => Header.SteamID;
            set => Header.SteamID = value ?? new SteamID();
        }

        public override JobID TargetJobID
        {
            get => Header.TargetJobID;
            set => Header.TargetJobID = value;
        }

        public override JobID SourceJobID
        {
            get => Header.SourceJobID;
            set => Header.SourceJobID = value;
        }

        public override byte[] Serialize()
        {
            using var stream = new MemoryStream();
            Header.Serialize(stream);
            stream.Write(_body);
            return stream.ToArray();
        }
    }

    // A message to one game's own servers (its Game Coordinator), in either format.
    public sealed class RawGcMsg : IClientGCMsg
    {
        private readonly byte[] _body;

        public RawGcMsg(uint msgType, bool isProto, byte[] body, JobID sourceJobId)
        {
            MsgType = msgType;
            IsProto = isProto;
            _body = body;
            SourceJobID = sourceJobId;
        }

        public bool IsProto { get; }
        public uint MsgType { get; }
        public JobID TargetJobID { get; set; } = JobID.Invalid;
        public JobID SourceJobID { get; set; }

        public byte[] Serialize()
        {
            using var stream = new MemoryStream();
            if (IsProto)
            {
                var header = new MsgGCHdrProtoBuf { Msg = MsgType };
                header.Proto.job_id_source = SourceJobID;
                header.Proto.job_id_target = TargetJobID;
                header.Serialize(stream);
            }
            else
            {
                new MsgGCHdr { SourceJobID = SourceJobID, TargetJobID = TargetJobID }.Serialize(stream);
            }
            stream.Write(_body);
            return stream.ToArray();
        }

        // Only outgoing messages use this class.
        public void Deserialize(byte[] data) => throw new System.NotSupportedException();
    }
}
