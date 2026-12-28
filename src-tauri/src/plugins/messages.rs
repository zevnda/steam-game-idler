//! Translates Steam's messages to and from JSON, so a plugin can write
//! `sgi.steam.call('Player.GetBadges#1', { steamid })` and get an object back instead of handling
//! the binary format (protobuf) itself.
//!
//! The definitions are every message SteamKit2 knows, in `data/steam-messages.json.gz`:
//! `messages` (name to `[number, field, type]`), `methods` (name to `[request, reply]`) and `emsgs`
//! (message number to name). They only save plugins work. One that's missing or out of date can
//! still be used, by passing its fields along with the call or sending the bytes.
//!
//! In JSON, 64-bit numbers are strings, since JavaScript numbers can't hold a SteamID, and bytes are
//! base64. An absent field stays absent, except a repeated one, which is always a list.

use std::collections::HashMap;
use std::io::Read;
use std::sync::LazyLock;

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use serde::Deserialize;
use serde_json::{Map, Value};

use super::{PluginError, PluginResult};

type Field = (u32, String, String);

/// Messages a plugin describes itself, by name, for the fields of its own layouts to use as a type.
pub type Types = HashMap<String, Vec<Field>>;

#[derive(Deserialize)]
struct Definitions {
    messages: HashMap<String, Vec<Field>>,
    methods: HashMap<String, (String, Option<String>)>,
    emsgs: HashMap<u32, String>,
}

static DEFINITIONS: LazyLock<Definitions> = LazyLock::new(|| {
    let mut json = String::new();
    flate2::read::GzDecoder::new(&include_bytes!("data/steam-messages.json.gz")[..])
        .read_to_string(&mut json)
        .expect("the bundled definitions unpack");
    serde_json::from_str(&json).expect("the bundled definitions are valid")
});

/// Deeper than any real message. Stops one that contains itself from using up the stack.
const MAX_DEPTH: usize = 32;

/// How a message is laid out: one Steam already has, by name, or fields the plugin supplies.
#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum Layout {
    Named(String),
    Fields(Vec<Field>),
}

impl Layout {
    /// What a service method takes. `method` may end in its version (`#1`).
    pub fn of_request(method: &str) -> Option<Self> {
        method_entry(method).map(|(request, _)| Self::Named(request.clone()))
    }

    pub fn of_reply(method: &str) -> Option<Self> {
        method_entry(method)
            .and_then(|(_, reply)| reply.clone())
            .map(Self::Named)
    }

    pub fn of_message(msg_type: u32) -> Option<Self> {
        DEFINITIONS.emsgs.get(&msg_type).cloned().map(Self::Named)
    }

    fn fields<'a>(&'a self, types: &'a Types) -> PluginResult<&'a [Field]> {
        match self {
            Self::Fields(fields) => Ok(fields),
            Self::Named(name) => fields_of(name.trim_start_matches('.'), types),
        }
    }

    pub fn encode(&self, value: &Value, types: &Types) -> PluginResult<Vec<u8>> {
        let mut out = Vec::new();
        encode(self.fields(types)?, value, types, &mut out, 0)?;
        Ok(out)
    }

    pub fn decode(&self, bytes: &[u8], types: &Types) -> PluginResult<Value> {
        decode(self.fields(types)?, bytes, types, 0)
    }
}

fn method_entry(method: &str) -> Option<&'static (String, Option<String>)> {
    DEFINITIONS.methods.get(method.split('#').next()?)
}

fn fields_of<'a>(name: &str, types: &'a Types) -> PluginResult<&'a [Field]> {
    types
        .get(name)
        .or_else(|| DEFINITIONS.messages.get(name))
        .map(Vec::as_slice)
        .ok_or_else(|| {
            PluginError::InvalidArgument(format!("SGI has no definition for \"{name}\""))
        })
}

/// `repeated`, `packed` or neither, then the type itself.
fn split_type(kind: &str) -> (bool, bool, &str) {
    if let Some(kind) = kind.strip_prefix("packed ") {
        (true, true, kind)
    } else if let Some(kind) = kind.strip_prefix("repeated ") {
        (true, false, kind)
    } else {
        (false, false, kind)
    }
}

fn wire_type(kind: &str) -> u64 {
    match kind {
        "fixed64" | "sfixed64" | "double" => 1,
        "fixed32" | "sfixed32" | "float" => 5,
        "string" | "bytes" => 2,
        _ if kind.starts_with('.') => 2,
        _ => 0,
    }
}

fn encode(
    fields: &[Field],
    value: &Value,
    types: &Types,
    out: &mut Vec<u8>,
    depth: usize,
) -> PluginResult<()> {
    if depth > MAX_DEPTH {
        return Err(bad("the message is nested too deeply"));
    }
    let object = value
        .as_object()
        .ok_or_else(|| bad("a message has to be an object"))?;
    // A misspelt field would otherwise be left out without a word.
    if let Some(unknown) = object
        .keys()
        .find(|key| !fields.iter().any(|(_, name, _)| name == *key))
    {
        return Err(bad(&format!("this message has no \"{unknown}\" field")));
    }
    for (number, name, kind) in fields {
        let Some(value) = object.get(name).filter(|value| !value.is_null()) else {
            continue;
        };
        let (repeated, packed, kind) = split_type(kind);
        let single = std::slice::from_ref(value);
        let values = match (repeated, value.as_array()) {
            (true, Some(values)) => values.as_slice(),
            (true, None) => return Err(bad(&format!("\"{name}\" has to be a list"))),
            (false, _) => single,
        };
        let wrong = |e: PluginError| match e {
            PluginError::InvalidArgument(problem) => bad(&format!("\"{name}\": {problem}")),
            other => other,
        };
        if packed {
            let mut items = Vec::new();
            for value in values {
                encode_value(kind, value, types, &mut items, depth).map_err(wrong)?;
            }
            if !items.is_empty() {
                write_varint(u64::from(*number) << 3 | 2, out);
                write_varint(items.len() as u64, out);
                out.extend(items);
            }
        } else {
            for value in values {
                write_varint(u64::from(*number) << 3 | wire_type(kind), out);
                encode_value(kind, value, types, out, depth).map_err(wrong)?;
            }
        }
    }
    Ok(())
}

fn encode_value(
    kind: &str,
    value: &Value,
    types: &Types,
    out: &mut Vec<u8>,
    depth: usize,
) -> PluginResult<()> {
    let text = || value.as_str().ok_or_else(|| bad("it has to be text"));
    match kind {
        "bool" => write_varint(
            value
                .as_bool()
                .ok_or_else(|| bad("it has to be true or false"))?
                .into(),
            out,
        ),
        "string" => {
            let text = text()?;
            write_varint(text.len() as u64, out);
            out.extend(text.as_bytes());
        }
        "bytes" => {
            let bytes = BASE64
                .decode(text()?)
                .map_err(|_| bad("it has to be base64"))?;
            write_varint(bytes.len() as u64, out);
            out.extend(bytes);
        }
        "float" => out.extend((float(value)? as f32).to_le_bytes()),
        "double" => out.extend(float(value)?.to_le_bytes()),
        "uint32" => write_varint(integer::<u32>(value)?.into(), out),
        "uint64" => write_varint(integer(value)?, out),
        // Negative numbers are sign-extended to the full 64 bits, for 32-bit fields too.
        "int32" => write_varint(i64::from(integer::<i32>(value)?) as u64, out),
        "int64" => write_varint(integer::<i64>(value)? as u64, out),
        "sint32" => write_varint(zigzag(integer::<i32>(value)?.into()), out),
        "sint64" => write_varint(zigzag(integer(value)?), out),
        "fixed32" => out.extend(integer::<u32>(value)?.to_le_bytes()),
        "sfixed32" => out.extend(integer::<i32>(value)?.to_le_bytes()),
        "fixed64" => out.extend(integer::<u64>(value)?.to_le_bytes()),
        "sfixed64" => out.extend(integer::<i64>(value)?.to_le_bytes()),
        _ => {
            let mut inner = Vec::new();
            encode(nested(kind, types)?, value, types, &mut inner, depth + 1)?;
            write_varint(inner.len() as u64, out);
            out.extend(inner);
        }
    }
    Ok(())
}

fn decode(fields: &[Field], bytes: &[u8], types: &Types, depth: usize) -> PluginResult<Value> {
    if depth > MAX_DEPTH {
        return Err(bad("the message is nested too deeply"));
    }
    let mut object: Map<String, Value> = fields
        .iter()
        .filter(|(_, _, kind)| split_type(kind).0)
        .map(|(_, name, _)| (name.clone(), Value::Array(Vec::new())))
        .collect();
    let mut reader = Reader(bytes);
    while !reader.0.is_empty() {
        let tag = reader.varint()?;
        let (number, wire) = (tag >> 3, tag & 7);
        let field = fields
            .iter()
            .find(|(known, _, _)| u64::from(*known) == number);
        let Some((_, name, kind)) = field else {
            // Something Steam added since. The rest of the message still reads fine.
            reader.skip(wire)?;
            continue;
        };
        let (repeated, _, kind) = split_type(kind);
        let expected = wire_type(kind);
        let mut values = Vec::new();
        if wire == expected {
            values.push(reader.value(kind, types, depth)?);
        } else if repeated && wire == 2 && expected != 2 {
            // A list of numbers can arrive in one piece whichever way it's declared.
            let mut items = Reader(reader.block()?);
            while !items.0.is_empty() {
                values.push(items.value(kind, types, depth)?);
            }
        } else {
            return Err(bad(&format!("\"{name}\" isn't the type SGI expected")));
        }
        match object.get_mut(name) {
            Some(Value::Array(list)) if repeated => list.extend(values),
            _ => {
                if let Some(value) = values.pop() {
                    object.insert(name.clone(), value);
                }
            }
        }
    }
    Ok(Value::Object(object))
}

struct Reader<'a>(&'a [u8]);

impl<'a> Reader<'a> {
    fn take(&mut self, count: usize) -> PluginResult<&'a [u8]> {
        if count > self.0.len() {
            return Err(bad("the message ends too soon"));
        }
        let (taken, rest) = self.0.split_at(count);
        self.0 = rest;
        Ok(taken)
    }

    fn varint(&mut self) -> PluginResult<u64> {
        let mut value = 0;
        for shift in (0..64).step_by(7) {
            let byte = self.take(1)?[0];
            value |= u64::from(byte & 0x7f) << shift;
            if byte & 0x80 == 0 {
                return Ok(value);
            }
        }
        Err(bad("the message has a number that never ends"))
    }

    fn block(&mut self) -> PluginResult<&'a [u8]> {
        let length = self.varint()?;
        self.take(usize::try_from(length).map_err(|_| bad("the message ends too soon"))?)
    }

    fn fixed<const N: usize>(&mut self) -> PluginResult<[u8; N]> {
        Ok(self.take(N)?.try_into().expect("exactly N bytes"))
    }

    fn skip(&mut self, wire: u64) -> PluginResult<()> {
        match wire {
            0 => self.varint().map(drop),
            1 => self.take(8).map(drop),
            2 => self.block().map(drop),
            5 => self.take(4).map(drop),
            _ => Err(bad("the message isn't in Steam's format")),
        }
    }

    fn value(&mut self, kind: &str, types: &Types, depth: usize) -> PluginResult<Value> {
        Ok(match kind {
            "bool" => (self.varint()? != 0).into(),
            "string" => String::from_utf8_lossy(self.block()?).into(),
            "bytes" => BASE64.encode(self.block()?).into(),
            "float" => f32::from_le_bytes(self.fixed()?).into(),
            "double" => f64::from_le_bytes(self.fixed()?).into(),
            "uint32" => (self.varint()? as u32).into(),
            "int32" => (self.varint()? as i32).into(),
            "sint32" => (unzigzag(self.varint()?) as i32).into(),
            "uint64" => self.varint()?.to_string().into(),
            "int64" => (self.varint()? as i64).to_string().into(),
            "sint64" => unzigzag(self.varint()?).to_string().into(),
            "fixed32" => u32::from_le_bytes(self.fixed()?).into(),
            "sfixed32" => i32::from_le_bytes(self.fixed()?).into(),
            "fixed64" => u64::from_le_bytes(self.fixed()?).to_string().into(),
            "sfixed64" => i64::from_le_bytes(self.fixed()?).to_string().into(),
            _ => decode(nested(kind, types)?, self.block()?, types, depth + 1)?,
        })
    }
}

fn nested<'a>(kind: &str, types: &'a Types) -> PluginResult<&'a [Field]> {
    match kind.strip_prefix('.') {
        Some(name) => fields_of(name, types),
        None => Err(bad(&format!("\"{kind}\" isn't a type"))),
    }
}

fn write_varint(mut value: u64, out: &mut Vec<u8>) {
    while value >= 0x80 {
        out.push(value as u8 | 0x80);
        value >>= 7;
    }
    out.push(value as u8);
}

fn zigzag(value: i64) -> u64 {
    ((value << 1) ^ (value >> 63)) as u64
}

fn unzigzag(value: u64) -> i64 {
    (value >> 1) as i64 ^ -((value & 1) as i64)
}

/// Takes a number, or the same as text. Anything that doesn't fit is refused rather than wrapped.
fn integer<T: std::str::FromStr>(value: &Value) -> PluginResult<T> {
    let text = match value {
        Value::Number(number) => number.to_string(),
        Value::String(text) => text.clone(),
        _ => return Err(bad("it has to be a whole number")),
    };
    text.parse()
        .map_err(|_| bad("it has to be a whole number that fits the field"))
}

fn float(value: &Value) -> PluginResult<f64> {
    value.as_f64().ok_or_else(|| bad("it has to be a number"))
}

fn bad(problem: &str) -> PluginError {
    PluginError::InvalidArgument(problem.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn named(name: &str) -> Layout {
        Layout::Named(name.to_string())
    }

    #[test]
    fn a_request_matches_the_bytes_steam_accepted() {
        // The same request the Steam Check plugin built by hand and Steam answered.
        let layout = Layout::of_request("Player.GetOwnedGames#1").unwrap();
        let bytes = layout
            .encode(
                &json!({
                    "steamid": "76561198000000001",
                    "include_appinfo": true,
                    "include_played_free_games": true,
                }),
                &Types::new(),
            )
            .unwrap();
        assert_eq!(
            bytes,
            [8, 129, 152, 249, 146, 144, 128, 128, 136, 1, 16, 1, 24, 1]
        );
    }

    #[test]
    fn messages_survive_a_round_trip() {
        let persona = json!({
            "status_flags": 863,
            "friends": [
                { "friendid": "76561199999999999", "player_name": "Marlow 🎮", "gameid": "440" },
                { "friendid": "1", "avatar_hash": "AQID" },
            ],
        });
        let layout = Layout::of_message(766).unwrap();
        let decoded = layout
            .decode(
                &layout.encode(&persona, &Types::new()).unwrap(),
                &Types::new(),
            )
            .unwrap();
        assert_eq!(decoded["friends"][0]["friendid"], "76561199999999999");
        assert_eq!(decoded["friends"][0]["player_name"], "Marlow 🎮");
        assert_eq!(decoded["friends"][1]["avatar_hash"], "AQID");
    }

    #[test]
    fn every_number_type_keeps_its_value() {
        let fields = [
            ("uint32", json!(u32::MAX)),
            ("int32", json!(-5)),
            ("sint32", json!(i32::MIN)),
            ("fixed32", json!(7)),
            ("sfixed32", json!(-7)),
            ("uint64", json!(u64::MAX.to_string())),
            ("int64", json!("-9")),
            ("sint64", json!(i64::MIN.to_string())),
            ("fixed64", json!("76561199999999999")),
            ("sfixed64", json!("-1")),
            ("float", json!(1.5)),
            ("double", json!(-0.1)),
            ("bool", json!(true)),
            ("packed uint32", json!([1, 300, 70000])),
            ("repeated string", json!(["a", ""])),
        ];
        for (index, (kind, value)) in fields.into_iter().enumerate() {
            let layout = Layout::Fields(vec![(index as u32 + 1, "x".into(), kind.into())]);
            let bytes = layout
                .encode(&json!({ "x": value }), &Types::new())
                .unwrap();
            assert_eq!(
                layout.decode(&bytes, &Types::new()).unwrap()["x"],
                value,
                "{kind}"
            );
        }
    }

    #[test]
    fn a_plugin_can_supply_a_message_sgi_doesnt_have() {
        let layout: Layout =
            serde_json::from_value(json!([[1, "friendslist", ".CMsgClientFriendsList"]])).unwrap();
        let friends = json!({
            "friendslist": { "friends": [{ "ulfriendid": "5", "efriendrelationship": 3 }] },
        });
        assert_eq!(
            layout
                .decode(
                    &layout.encode(&friends, &Types::new()).unwrap(),
                    &Types::new()
                )
                .unwrap(),
            friends
        );
    }

    #[test]
    fn a_plugin_can_describe_messages_inside_messages() {
        let types: Types = serde_json::from_value(json!({
            "Item": [[1, "appid", "uint32"], [2, "tags", "repeated .Tag"]],
            "Tag": [[1, "name", "string"]],
        }))
        .unwrap();
        let layout: Layout =
            serde_json::from_value(json!([[1, "items", "repeated .Item"]])).unwrap();
        let wishlist = json!({ "items": [
            { "appid": 620, "tags": [{ "name": "puzzle" }] },
            { "appid": 400, "tags": [] },
        ] });
        let bytes = layout.encode(&wishlist, &types).unwrap();
        assert_eq!(layout.decode(&bytes, &types).unwrap(), wishlist);
        assert!(layout.decode(&bytes, &Types::new()).is_err());

        // One that contains itself is refused at some depth instead of never ending.
        let endless: Types = serde_json::from_value(json!({ "A": [[1, "a", ".A"]] })).unwrap();
        let mut value = json!({});
        for _ in 0..40 {
            value = json!({ "a": value });
        }
        assert!(named("A").encode(&value, &endless).is_err());
    }

    #[test]
    fn mistakes_are_named() {
        let layout = named("CFriendMessages_SendMessage_Request");
        for (value, problem) in [
            (json!({ "steamId": "1" }), "steamId"),
            (json!({ "steamid": "abc" }), "steamid"),
            (
                json!({ "chat_entry_type": 3_000_000_000_u32 }),
                "chat_entry_type",
            ),
            (json!({ "message": 5 }), "message"),
            (json!("text"), "object"),
        ] {
            let error = layout
                .encode(&value, &Types::new())
                .unwrap_err()
                .to_string();
            assert!(error.contains(problem), "{value}: {error}");
        }
        assert!(named("CMsgNope").encode(&json!({}), &Types::new()).is_err());
    }

    #[test]
    fn unknown_fields_are_skipped_and_broken_messages_refused() {
        let layout = Layout::Fields(vec![(1, "x".into(), "uint32".into())]);
        // Field 9 as text, then field 1.
        assert_eq!(
            layout.decode(&[74, 2, 1, 2, 8, 5], &Types::new()).unwrap()["x"],
            5
        );
        for broken in [
            &[8][..],
            &[74, 200, 1],
            &[8, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255],
            &[11],
        ] {
            assert!(layout.decode(broken, &Types::new()).is_err(), "{broken:?}");
        }
    }

    #[test]
    fn every_definition_refers_only_to_ones_that_exist() {
        for (name, fields) in &DEFINITIONS.messages {
            for (_, field, kind) in fields {
                let (_, _, kind) = split_type(kind);
                if kind.starts_with('.') {
                    assert!(
                        nested(kind, &Types::new()).is_ok(),
                        "{name}.{field}: {kind}"
                    );
                }
            }
        }
        for (method, (request, reply)) in &DEFINITIONS.methods {
            for message in std::iter::once(request).chain(reply) {
                assert!(
                    fields_of(message, &Types::new()).is_ok(),
                    "{method}: {message}"
                );
            }
        }
    }
}
