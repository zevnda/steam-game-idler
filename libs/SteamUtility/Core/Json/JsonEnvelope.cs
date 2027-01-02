using System.Buffers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization.Metadata;

namespace SteamUtility.Core.Json
{
    // Single {ok, result, error} envelope shape (with an optional id for the daemon's IPC
    // request/response correlation), used for both the CLI's one stdout line per invocation and the
    // daemon's IPC responses/events - one shared serialization point instead of the two independent
    // ad hoc JSON-building implementations the pre-merge projects had (Newtonsoft.Json anonymous
    // objects in the old CLI, a hand-built Dictionary<string,object?> in the old IpcServer).
    //
    // What goes into it always comes with its type's generated JSON code (`JsonTypeInfo`, see
    // IpcJsonContext). A native build can't make that code while running, so without it a message
    // would only fail at the moment it's sent.
    public static class JsonEnvelope
    {
        public static string SerializeResponse(string? id, bool ok, string? error = null) =>
            Write(json =>
            {
                WriteHead(json, id, ok);
                if (ok)
                {
                    json.WriteNull("result");
                }
                else
                {
                    json.WriteString("error", error);
                }
            });

        public static string SerializeResult<T>(string? id, T result, JsonTypeInfo<T> type) =>
            Write(json =>
            {
                WriteHead(json, id, true);
                json.WritePropertyName("result");
                JsonSerializer.Serialize(json, result, type);
            });

        public static string SerializeEvent(string eventName) =>
            Write(json => json.WriteString("event", eventName));

        // The payload's fields sit next to `event`, not in an object of their own.
        public static string SerializeEvent<T>(string eventName, T payload, JsonTypeInfo<T> type)
        {
            var fields = JsonSerializer.SerializeToElement(payload, type);
            return Write(json =>
            {
                json.WriteString("event", eventName);
                foreach (var field in fields.EnumerateObject())
                {
                    field.WriteTo(json);
                }
            });
        }

        private static void WriteHead(Utf8JsonWriter json, string? id, bool ok)
        {
            if (id != null)
            {
                json.WriteString("id", id);
            }
            json.WriteBoolean("ok", ok);
        }

        private static string Write(Action<Utf8JsonWriter> writeFields)
        {
            var buffer = new ArrayBufferWriter<byte>();
            using (var json = new Utf8JsonWriter(buffer))
            {
                json.WriteStartObject();
                writeFields(json);
                json.WriteEndObject();
            }
            return Encoding.UTF8.GetString(buffer.WrittenSpan);
        }
    }
}
