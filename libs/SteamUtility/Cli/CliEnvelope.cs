using System.Text.Json;
using System.Text.Json.Serialization.Metadata;
using SteamUtility.Core.Json;

namespace SteamUtility.Cli
{
    // JsonEnvelope for CLI commands, whose results are objects made on the spot. Only possible here:
    // CLI mode is Windows-only and never built natively.
    public static class CliEnvelope
    {
        private static readonly JsonSerializerOptions Options = new()
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
            // Not filled in by itself when asked for a type's JSON code, only when serializing.
            TypeInfoResolver = new DefaultJsonTypeInfoResolver(),
        };

        public static string Serialize(bool ok, object? result = null, string? error = null) =>
            ok && result != null
                ? JsonEnvelope.SerializeResult(
                    null,
                    result,
                    (JsonTypeInfo<object>)Options.GetTypeInfo(typeof(object))
                )
                : JsonEnvelope.SerializeResponse(null, ok, error);
    }
}
