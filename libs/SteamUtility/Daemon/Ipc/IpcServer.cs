using System;
using System.Text.Json.Serialization.Metadata;
using SteamUtility.Core.Json;

namespace SteamUtility.Daemon.Ipc
{
    public static class IpcServer
    {
        private static readonly object WriteLock = new();

        public static void SendResponse(string? id, bool ok, string? error = null) =>
            WriteLine(JsonEnvelope.SerializeResponse(id, ok, error));

        public static void SendResult<T>(string? id, T result, JsonTypeInfo<T> type) =>
            WriteLine(JsonEnvelope.SerializeResult(id, result, type));

        public static void SendEvent(string eventName) =>
            WriteLine(JsonEnvelope.SerializeEvent(eventName));

        public static void SendEvent<T>(string eventName, T payload, JsonTypeInfo<T> type) =>
            WriteLine(JsonEnvelope.SerializeEvent(eventName, payload, type));

        private static void WriteLine(string json)
        {
            lock (WriteLock)
            {
                Console.Out.WriteLine(json);
                Console.Out.Flush();
            }
        }
    }
}
