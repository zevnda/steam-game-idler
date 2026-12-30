//! Shows a status on the user's Discord profile ("Rich Presence"), through the Discord app running on
//! this computer. It appears under the plugin's own Discord application, named in its manifest, or one
//! the user has made and entered in the plugin.
//!
//! The same local connection can do more, so the plugin never gets it: only the fields of [`Status`] go
//! out, and all that comes back is whether Discord shows it. Discord also says who's signed in, which
//! stays here.
//!
//! Discord takes a status down by itself when the connection closes, so a plugin that stops, or SGI
//! closing, leaves nothing behind.

use std::collections::HashMap;
use std::io;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use futures::future::BoxFuture;
use serde::Deserialize;
use serde_json::{json, Map, Value};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::sync::{mpsc, oneshot};
use tokio::time::Instant;

use super::api::lock;
use super::connection::ByteStream;
use super::{PluginError, PluginResult};

const CONNECT_TIMEOUT: Duration = Duration::from_secs(5);
/// How long a plugin waits to hear whether its status is showing. More than [`SPACING`].
const ANSWER_TIMEOUT: Duration = Duration::from_secs(10);
/// Discord drops updates beyond five in 20 seconds, so a plugin's are spaced out and the last one wins.
const SPACING: Duration = Duration::from_millis(if cfg!(test) { 40 } else { 4_000 });
/// How often to look for Discord while it isn't running.
const RETRY: Duration = Duration::from_millis(if cfg!(test) { 40 } else { 15_000 });
const MAX_FRAME_BYTES: usize = 1024 * 1024;
/// The most characters Discord takes in one line of text.
const MAX_TEXT: usize = 128;

mod op {
    pub const HANDSHAKE: u32 = 0;
    pub const FRAME: u32 = 1;
    pub const CLOSE: u32 = 2;
    pub const PING: u32 = 3;
    pub const PONG: u32 = 4;
}
/// What Discord closes the connection with when it doesn't know the application.
const INVALID_CLIENT_ID: i64 = 4000;

type Stream = Box<dyn ByteStream>;
/// Opens the connection to Discord. A test passes one that leads to a pretend Discord.
type Dial = Arc<dyn Fn() -> BoxFuture<'static, io::Result<Stream>> + Send + Sync>;
/// Told `true` once Discord is there, and `false` when it's gone again.
pub type OnConnection = Arc<dyn Fn(bool) + Send + Sync>;

#[derive(Debug, Clone, Copy, Default, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Activity {
    #[default]
    Playing,
    Listening,
    Watching,
    Competing,
}

/// Which text stands beside the user's name in lists.
#[derive(Debug, Clone, Copy, Default, Deserialize)]
#[serde(rename_all = "lowercase")]
enum ShortText {
    #[default]
    Name,
    State,
    Details,
}

#[derive(Debug, Deserialize)]
struct Button {
    label: String,
    url: String,
}

/// The picture is a name from the Discord application's own pictures, or an https address.
#[derive(Debug, Deserialize)]
struct Picture {
    image: String,
    #[serde(default)]
    text: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Status {
    /// Instead of the manifest's. Empty is the same as none, for a setting nobody filled in.
    app_id: Option<String>,
    r#type: Activity,
    details: Option<String>,
    state: Option<String>,
    /// Unix milliseconds, as JavaScript counts.
    started_at: Option<f64>,
    ends_at: Option<f64>,
    large: Option<Picture>,
    small: Option<Picture>,
    buttons: Vec<Button>,
    short_text: ShortText,
}

impl Status {
    /// The application to show it under: its own, or else the manifest's.
    pub fn application(&self, manifest: Option<&str>) -> PluginResult<String> {
        let own = self.app_id.as_deref().map(str::trim);
        match own.filter(|id| !id.is_empty()) {
            Some(id) if is_application_id(id) => Ok(id.to_string()),
            Some(_) => Err(PluginError::InvalidArgument(
                "appId must be a Discord application's id, as text".to_string(),
            )),
            None => manifest.map(str::to_string).ok_or_else(|| {
                PluginError::InvalidArgument(
                    "a status needs an appId, or a discordAppId in the manifest".to_string(),
                )
            }),
        }
    }

    /// As Discord wants it. Text that's too long is cut, because it's often a game's name the plugin's
    /// developer never saw.
    fn into_activity(self) -> PluginResult<Value> {
        let invalid = |problem: &str| Err(PluginError::InvalidArgument(problem.to_string()));
        if self.buttons.len() > 2 {
            return invalid("a status can have up to 2 buttons");
        }
        let mut activity = Map::new();
        activity.insert(
            "type".into(),
            json!(match self.r#type {
                Activity::Playing => 0,
                Activity::Listening => 2,
                Activity::Watching => 3,
                Activity::Competing => 5,
            }),
        );
        activity.insert(
            "status_display_type".into(),
            json!(match self.short_text {
                ShortText::Name => 0,
                ShortText::State => 1,
                ShortText::Details => 2,
            }),
        );
        for (field, text) in [("details", self.details), ("state", self.state)] {
            if let Some(text) = text.and_then(fit) {
                activity.insert(field.into(), text.into());
            }
        }

        let mut times = Map::new();
        for (field, time) in [("start", self.started_at), ("end", self.ends_at)] {
            if let Some(time) = time {
                if !(time.is_finite() && time >= 0.0) {
                    return invalid("startedAt and endsAt must be times like Date.now()");
                }
                times.insert(field.into(), json!(time as u64));
            }
        }
        if !times.is_empty() {
            activity.insert("timestamps".into(), times.into());
        }

        let mut assets = Map::new();
        for (size, picture) in [("large", self.large), ("small", self.small)] {
            let Some(Picture { image, text }) = picture else {
                continue;
            };
            assets.insert(format!("{size}_image"), image.into());
            if let Some(text) = text.and_then(fit) {
                assets.insert(format!("{size}_text"), text.into());
            }
        }
        if !assets.is_empty() {
            activity.insert("assets".into(), assets.into());
        }

        let mut buttons = Vec::new();
        for Button { label, url } in self.buttons {
            let label = label.trim();
            if label.is_empty() || label.chars().count() > 32 {
                return invalid("a button's label must be 1-32 characters");
            }
            if !url.starts_with("https://") || url.len() > 512 {
                return invalid("a button's url must be an https link of up to 512 characters");
            }
            buttons.push(json!({ "label": label, "url": url }));
        }
        if !buttons.is_empty() {
            activity.insert("buttons".into(), buttons.into());
        }
        Ok(activity.into())
    }
}

pub fn is_application_id(id: &str) -> bool {
    (17..=20).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_digit())
}

/// `None` when there's nothing to show, which Discord would refuse.
fn fit(text: String) -> Option<String> {
    let text = text.trim();
    match text.chars().count() {
        0 => None,
        // Discord wants at least two characters, and a zero-width space counts.
        1 => Some(format!("{text}\u{200b}")),
        count if count > MAX_TEXT => {
            let start: String = text.chars().take(MAX_TEXT - 1).collect();
            Some(format!("{}…", start.trim_end()))
        }
        _ => Some(text.to_string()),
    }
}

/// Whether Discord is showing it, or what it said was wrong with it.
type Answer = oneshot::Sender<Result<bool, String>>;

struct Ask {
    activity: Option<Value>,
    answer: Answer,
}

/// One plugin's status. Dropping it takes the status down.
#[derive(Default)]
pub struct Discord(Mutex<Option<Showing>>);

/// A connection belongs to one application, so another one needs a connection of its own.
struct Showing {
    app_id: String,
    asks: mpsc::Sender<Ask>,
    /// Set when another application takes over. Its connection ends then, but Discord is still there.
    is_replaced: Arc<AtomicBool>,
}

impl Discord {
    /// Shows a status, and keeps it up: also when Discord starts later, or restarts. Answers whether
    /// it's showing now.
    pub async fn show(
        &self,
        app_id: String,
        status: Status,
        on_connection: OnConnection,
    ) -> PluginResult<bool> {
        let activity = status.into_activity()?;
        let asks = self.connection(app_id, Arc::new(dial), on_connection);
        ask(asks, Some(activity)).await
    }

    fn connection(
        &self,
        app_id: String,
        dial: Dial,
        on_connection: OnConnection,
    ) -> mpsc::Sender<Ask> {
        let mut showing = lock(&self.0);
        if let Some(old) = showing.take_if(|showing| showing.app_id != app_id) {
            old.is_replaced.store(true, Ordering::Relaxed);
        }
        showing
            .get_or_insert_with(|| {
                let (asks, asked) = mpsc::channel(16);
                let is_replaced = Arc::new(AtomicBool::new(false));
                let told = is_replaced.clone();
                let on_connection = Arc::new(move |is_connected| {
                    if !told.load(Ordering::Relaxed) {
                        on_connection(is_connected);
                    }
                });
                tokio::spawn(Keeper::new(app_id.clone(), dial, on_connection).run(asked));
                Showing {
                    app_id,
                    asks,
                    is_replaced,
                }
            })
            .asks
            .clone()
    }

    pub async fn clear(&self) -> PluginResult<()> {
        let asks = lock(&self.0).as_ref().map(|showing| showing.asks.clone());
        match asks {
            Some(asks) => ask(asks, None).await.map(drop),
            None => Ok(()),
        }
    }

    /// For a background script that ended by itself, with nothing left to change its status.
    pub fn stop(&self) {
        *lock(&self.0) = None;
    }
}

async fn ask(asks: mpsc::Sender<Ask>, activity: Option<Value>) -> PluginResult<bool> {
    let (answer, answered) = oneshot::channel();
    if asks.send(Ask { activity, answer }).await.is_err() {
        return Ok(false);
    }
    // Without this the call itself would keep the status up after the plugin has stopped.
    drop(asks);
    match tokio::time::timeout(ANSWER_TIMEOUT, answered).await {
        Ok(Ok(answer)) => answer.map_err(PluginError::RequestFailed),
        Ok(Err(_)) => Ok(false),
        Err(_) => Err(PluginError::RequestFailed(
            "Discord didn't answer".to_string(),
        )),
    }
}

/// Why a connection ended.
enum End {
    /// The plugin has stopped.
    Stopped,
    /// Discord isn't there, or no longer.
    Lost,
    /// Discord will never accept this application, so there's no point in trying again.
    Refused(String),
}

/// Keeps Discord showing what the plugin last asked for.
struct Keeper {
    app_id: String,
    dial: Dial,
    on_connection: OnConnection,
    wanted: Option<Value>,
    /// Whether Discord still has to hear about `wanted`.
    unsent: bool,
    waiting: Vec<Answer>,
}

impl Keeper {
    fn new(app_id: String, dial: Dial, on_connection: OnConnection) -> Self {
        Self {
            app_id,
            dial,
            on_connection,
            wanted: None,
            unsent: false,
            waiting: Vec::new(),
        }
    }

    fn take(&mut self, ask: Ask) {
        self.wanted = ask.activity;
        self.unsent = true;
        self.waiting.push(ask.answer);
    }

    fn answer(&mut self, answer: Result<bool, String>) {
        for waiting in self.waiting.drain(..) {
            let _ = waiting.send(answer.clone());
        }
    }

    async fn run(mut self, mut asked: mpsc::Receiver<Ask>) {
        loop {
            // With nothing to show there's no reason to be connected.
            while self.wanted.is_none() {
                self.answer(Ok(false));
                match asked.recv().await {
                    Some(ask) => self.take(ask),
                    None => return,
                }
            }
            let connecting = connect(&self.dial, &self.app_id);
            let end = match tokio::time::timeout(CONNECT_TIMEOUT, connecting).await {
                Ok(Ok((stream, received))) => {
                    tracing::info!(app_id = %self.app_id, "plugins: connected to Discord");
                    (self.on_connection)(true);
                    let end = self.serve(stream, received, &mut asked).await;
                    (self.on_connection)(false);
                    end
                }
                Ok(Err(end)) => end,
                Err(_) => End::Lost,
            };
            match end {
                End::Stopped => return,
                End::Refused(problem) => {
                    tracing::warn!(app_id = %self.app_id, %problem, "plugins: Discord refused the connection");
                    self.wanted = None;
                    self.answer(Err(problem));
                }
                End::Lost => {
                    self.answer(Ok(false));
                    let retry = Instant::now() + RETRY;
                    while self.wanted.is_some() {
                        tokio::select! {
                            () = tokio::time::sleep_until(retry) => break,
                            ask = asked.recv() => match ask {
                                Some(ask) => {
                                    self.take(ask);
                                    self.answer(Ok(false));
                                }
                                None => return,
                            },
                        }
                    }
                }
            }
        }
    }

    /// Runs until the connection ends. `received` is what arrived together with Discord's greeting.
    async fn serve(
        &mut self,
        mut stream: Stream,
        mut received: Vec<u8>,
        asked: &mut mpsc::Receiver<Ask>,
    ) -> End {
        // A new connection hasn't heard anything yet.
        self.unsent = true;
        let mut next_send = Instant::now();
        let mut sent = 0_u64;
        let mut unanswered: HashMap<String, Vec<Answer>> = HashMap::new();
        let mut chunk = [0; 4096];
        let end = loop {
            // Not only after reading: some may have come with the greeting.
            match take_frame(&mut received) {
                Err(()) => break End::Lost,
                Ok(None) => {}
                Ok(Some((op::PING, body))) => {
                    if stream.write_all(&frame(op::PONG, &body)).await.is_err() {
                        break End::Lost;
                    }
                    continue;
                }
                Ok(Some((op::CLOSE, body))) => break closed(&body),
                Ok(Some((_, body))) => {
                    let reply: Value = serde_json::from_slice(&body).unwrap_or_default();
                    let answers = reply["nonce"]
                        .as_str()
                        .and_then(|nonce| unanswered.remove(nonce));
                    let answer = if reply["evt"] == "ERROR" {
                        let problem = reply["data"]["message"].as_str().unwrap_or("unknown");
                        tracing::warn!(app_id = %self.app_id, %problem, "plugins: Discord didn't accept a status");
                        Err(format!("Discord: {problem}"))
                    } else {
                        Ok(true)
                    };
                    for waiting in answers.into_iter().flatten() {
                        let _ = waiting.send(answer.clone());
                    }
                    continue;
                }
            }
            tokio::select! {
                ask = asked.recv() => match ask {
                    Some(ask) => self.take(ask),
                    None => break End::Stopped,
                },
                () = tokio::time::sleep_until(next_send), if self.unsent => {
                    sent += 1;
                    let nonce = sent.to_string();
                    let command = json!({
                        "cmd": "SET_ACTIVITY",
                        "args": { "pid": std::process::id(), "activity": self.wanted },
                        "nonce": nonce,
                    });
                    if stream.write_all(&frame(op::FRAME, command.to_string().as_bytes())).await.is_err() {
                        break End::Lost;
                    }
                    self.unsent = false;
                    unanswered.insert(nonce, std::mem::take(&mut self.waiting));
                    next_send = Instant::now() + SPACING;
                }
                count = stream.read(&mut chunk) => match count {
                    Ok(0) | Err(_) => break End::Lost,
                    Ok(count) => received.extend_from_slice(&chunk[..count]),
                },
            }
        };
        self.waiting.extend(unanswered.into_values().flatten());
        end
    }
}

/// Opens the connection and introduces the application. Discord answers with its greeting, or closes.
async fn connect(dial: &Dial, app_id: &str) -> Result<(Stream, Vec<u8>), End> {
    let lost = |_| End::Lost;
    let mut stream = dial().await.map_err(lost)?;
    let hello = json!({ "v": 1, "client_id": app_id }).to_string();
    stream
        .write_all(&frame(op::HANDSHAKE, hello.as_bytes()))
        .await
        .map_err(lost)?;
    let mut received = Vec::new();
    let mut chunk = [0; 4096];
    loop {
        match take_frame(&mut received) {
            Err(()) => return Err(End::Lost),
            Ok(Some((op::CLOSE, body))) => return Err(closed(&body)),
            // Its contents are about the user, so they go no further.
            Ok(Some((op::FRAME, _))) => return Ok((stream, received)),
            Ok(Some(_)) => {}
            Ok(None) => match stream.read(&mut chunk).await {
                Ok(0) | Err(_) => return Err(End::Lost),
                Ok(count) => received.extend_from_slice(&chunk[..count]),
            },
        }
    }
}

fn closed(body: &[u8]) -> End {
    let reason: Value = serde_json::from_slice(body).unwrap_or_default();
    if reason["code"] == INVALID_CLIENT_ID {
        End::Refused("Discord doesn't know this application id".to_string())
    } else {
        tracing::debug!(%reason, "plugins: Discord closed the connection");
        End::Lost
    }
}

/// What it is and its length, four bytes each with the lowest first, and then the JSON.
fn frame(op: u32, body: &[u8]) -> Vec<u8> {
    let mut frame = Vec::with_capacity(8 + body.len());
    frame.extend(op.to_le_bytes());
    frame.extend((body.len() as u32).to_le_bytes());
    frame.extend(body);
    frame
}

/// Takes the first whole one off `received`, or nothing if the rest is still on its way.
fn take_frame(received: &mut Vec<u8>) -> Result<Option<(u32, Vec<u8>)>, ()> {
    let number = |at: usize| {
        received
            .get(at..at + 4)
            .and_then(|bytes| bytes.try_into().ok())
            .map(u32::from_le_bytes)
    };
    let (Some(op), Some(length)) = (number(0), number(4)) else {
        return Ok(None);
    };
    let end = 8 + length as usize;
    if end > MAX_FRAME_BYTES {
        return Err(());
    }
    if received.len() < end {
        return Ok(None);
    }
    let body = received[8..end].to_vec();
    received.drain(..end);
    Ok(Some((op, body)))
}

/// Each running copy of Discord (stable, PTB, Canary) takes the first free number.
const COPIES: std::ops::Range<u8> = 0..10;

#[cfg(windows)]
fn dial() -> BoxFuture<'static, io::Result<Stream>> {
    use tokio::net::windows::named_pipe::ClientOptions;

    Box::pin(async {
        COPIES
            .into_iter()
            .find_map(|copy| {
                ClientOptions::new()
                    .open(format!(r"\\.\pipe\discord-ipc-{copy}"))
                    .ok()
            })
            .map(|pipe| Box::new(pipe) as Stream)
            .ok_or_else(|| io::ErrorKind::NotFound.into())
    })
}

#[cfg(unix)]
fn dial() -> BoxFuture<'static, io::Result<Stream>> {
    Box::pin(async {
        let base = ["XDG_RUNTIME_DIR", "TMPDIR", "TMP", "TEMP"]
            .into_iter()
            .find_map(std::env::var_os)
            .map_or_else(|| "/tmp".into(), std::path::PathBuf::from);
        // The Flatpak and Snap versions of Discord have folders of their own.
        for folder in ["", "app/com.discordapp.Discord", "snap.discord"] {
            for copy in COPIES {
                let path = base.join(folder).join(format!("discord-ipc-{copy}"));
                if let Ok(socket) = tokio::net::UnixStream::connect(path).await {
                    return Ok(Box::new(socket) as Stream);
                }
            }
        }
        Err(io::ErrorKind::NotFound.into())
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::DuplexStream;

    fn activity(status: Value) -> PluginResult<Value> {
        serde_json::from_value::<Status>(status)
            .unwrap()
            .into_activity()
    }

    #[test]
    fn a_full_status_is_translated_for_discord() {
        let shown = activity(json!({
            "type": "watching",
            "details": "Portal 2",
            "state": "Chapter 4",
            "startedAt": 1_800_000_000_000.7,
            "large": { "image": "logo", "text": "Aperture" },
            "small": { "image": "https://example.com/a.png" },
            "buttons": [{ "label": "Site", "url": "https://example.com" }],
            "shortText": "details",
        }));
        assert_eq!(
            shown.unwrap(),
            json!({
                "type": 3,
                "status_display_type": 2,
                "details": "Portal 2",
                "state": "Chapter 4",
                "timestamps": { "start": 1_800_000_000_000_u64 },
                "assets": {
                    "large_image": "logo",
                    "large_text": "Aperture",
                    "small_image": "https://example.com/a.png",
                },
                "buttons": [{ "label": "Site", "url": "https://example.com" }],
            })
        );
    }

    #[test]
    fn text_is_made_to_fit() {
        assert_eq!(fit("  ".into()), None);
        assert_eq!(fit("N".into()).unwrap().chars().count(), 2);
        let long = fit("é".repeat(200)).unwrap();
        assert_eq!(long.chars().count(), MAX_TEXT);
        assert!(long.ends_with('…'));
    }

    #[test]
    fn bad_buttons_and_times_are_refused() {
        let button = |label: &str, url: &str| json!({ "label": label, "url": url });
        let good = button("Site", "https://example.com");
        for status in [
            json!({ "buttons": [good, good, good] }),
            json!({ "buttons": [button("", "https://example.com")] }),
            json!({ "buttons": [button("Site", "javascript:alert(1)")] }),
            json!({ "startedAt": -1 }),
        ] {
            assert!(activity(status.clone()).is_err(), "{status} was accepted");
        }
    }

    #[test]
    fn frames_arrive_in_any_pieces() {
        let mut received = Vec::new();
        let sent = [frame(op::PING, b"{}"), frame(op::FRAME, b"[1]")].concat();
        let mut found = Vec::new();
        for byte in sent {
            received.push(byte);
            found.extend(take_frame(&mut received).unwrap());
        }
        assert_eq!(
            found,
            [(op::PING, b"{}".to_vec()), (op::FRAME, b"[1]".to_vec())]
        );
        assert!(received.is_empty());
        assert!(take_frame(&mut [1, 0, 0, 0, 255, 255, 255, 255].to_vec()).is_err());
    }

    /// Discord's end of a connection.
    struct Pretend {
        stream: DuplexStream,
        received: Vec<u8>,
    }

    impl Pretend {
        async fn hear(&mut self) -> Option<(u32, Value)> {
            loop {
                if let Some((op, body)) = take_frame(&mut self.received).unwrap() {
                    return Some((op, serde_json::from_slice(&body).unwrap()));
                }
                let mut chunk = [0; 512];
                match self.stream.read(&mut chunk).await.unwrap() {
                    0 => return None,
                    count => self.received.extend_from_slice(&chunk[..count]),
                }
            }
        }

        async fn say(&mut self, op: u32, body: Value) {
            let frame = frame(op, body.to_string().as_bytes());
            self.stream.write_all(&frame).await.unwrap();
        }

        async fn greet(&mut self) {
            let (op, hello) = self.hear().await.unwrap();
            assert_eq!((op, &hello["client_id"]), (op::HANDSHAKE, &json!("123")));
            self.say(op::FRAME, json!({ "evt": "READY" })).await;
        }

        /// The same for any application. Gives back which.
        async fn greet_any(&mut self) -> Value {
            let (_, hello) = self.hear().await.unwrap();
            self.say(op::FRAME, json!({ "evt": "READY" })).await;
            hello["client_id"].clone()
        }

        /// Hears a status and says it's fine. Gives back its first line.
        async fn accept(&mut self) -> Value {
            let (_, command) = self.hear().await.unwrap();
            assert_eq!(command["cmd"], "SET_ACTIVITY");
            let answer = json!({ "cmd": "SET_ACTIVITY", "nonce": command["nonce"] });
            self.say(op::FRAME, answer).await;
            command["args"]["activity"]["details"].clone()
        }
    }

    /// A plugin's side, and each connection it makes. Connecting fails while `running` is false.
    fn start(
        running: Arc<Mutex<bool>>,
    ) -> (
        mpsc::Sender<Ask>,
        mpsc::UnboundedReceiver<Pretend>,
        Arc<Mutex<Vec<bool>>>,
    ) {
        let (made, connections) = mpsc::unbounded_channel();
        let dial: Dial = Arc::new(move || {
            let (ours, stream) = tokio::io::duplex(64);
            let up = *lock(&running);
            if up {
                let received = Vec::new();
                let _ = made.send(Pretend { stream, received });
            }
            Box::pin(async move {
                up.then(|| Box::new(ours) as Stream)
                    .ok_or_else(|| io::ErrorKind::NotFound.into())
            })
        });
        let told = Arc::new(Mutex::new(Vec::new()));
        let on_connection = {
            let told = told.clone();
            Arc::new(move |connected| lock(&told).push(connected))
        };
        let (asks, asked) = mpsc::channel(16);
        tokio::spawn(Keeper::new("123".into(), dial, on_connection).run(asked));
        (asks, connections, told)
    }

    fn named(name: &str) -> Option<Value> {
        Some(json!({ "details": name }))
    }

    #[tokio::test]
    async fn a_status_is_shown_changed_and_cleared() {
        let (asks, mut connections, told) = start(Arc::new(Mutex::new(true)));
        let discord = tokio::spawn(async move {
            let mut discord = connections.recv().await.unwrap();
            discord.greet().await;
            let mut shown = vec![discord.accept().await];
            discord.say(op::PING, json!({ "n": 1 })).await;
            assert_eq!(discord.hear().await.unwrap(), (op::PONG, json!({ "n": 1 })));
            shown.push(discord.accept().await);
            shown.push(discord.accept().await);
            // Hangs up once the plugin is gone.
            assert!(discord.hear().await.is_none());
            shown
        });
        assert_eq!(ask(asks.clone(), named("one")).await, Ok(true));
        // Both at once, so only the last is sent, and both hear that it worked.
        let (two, three) = tokio::join!(
            ask(asks.clone(), named("two")),
            ask(asks.clone(), named("three"))
        );
        assert_eq!((two, three), (Ok(true), Ok(true)));
        assert_eq!(ask(asks.clone(), None).await, Ok(true));
        drop(asks);
        assert_eq!(
            discord.await.unwrap(),
            [json!("one"), json!("three"), json!(null)]
        );
        assert_eq!(*lock(&told), [true, false]);
    }

    #[test]
    fn a_status_can_name_its_own_application() {
        let manifest = Some("111111111111111111");
        let of = |status: Value| {
            let status: Status = serde_json::from_value(status).unwrap();
            status.application(manifest)
        };
        assert_eq!(of(json!({})).unwrap(), "111111111111111111");
        // A setting nobody filled in.
        assert_eq!(of(json!({ "appId": " " })).unwrap(), "111111111111111111");
        let own = json!({ "appId": " 222222222222222222 " });
        assert_eq!(of(own).unwrap(), "222222222222222222");
        for wrong in ["123", "abcdefghijklmnopqr", "2222222222222222222222"] {
            assert!(of(json!({ "appId": wrong })).is_err(), "{wrong}");
        }
    }

    #[tokio::test]
    async fn another_application_takes_over() {
        let (made, mut connections) = mpsc::unbounded_channel();
        let dial: Dial = Arc::new(move || {
            let (ours, stream) = tokio::io::duplex(1024);
            let received = Vec::new();
            let _ = made.send(Pretend { stream, received });
            Box::pin(async move { Ok(Box::new(ours) as Stream) })
        });
        let told = Arc::new(Mutex::new(Vec::new()));
        let on_connection: OnConnection = {
            let told = told.clone();
            Arc::new(move |connected| lock(&told).push(connected))
        };
        let plugin = Discord::default();
        let show = |id: &str| {
            let asks = plugin.connection(id.to_string(), dial.clone(), on_connection.clone());
            ask(asks, named(id))
        };

        let discord = tokio::spawn(async move {
            let mut first = connections.recv().await.unwrap();
            assert_eq!(first.greet_any().await, "one");
            assert_eq!(first.accept().await, "one");
            let mut second = connections.recv().await.unwrap();
            assert_eq!(second.greet_any().await, "two");
            assert_eq!(second.accept().await, "two");
            // The first one's status is gone with its connection.
            assert!(first.hear().await.is_none());
            second
        });
        assert_eq!(show("one").await, Ok(true));
        assert_eq!(show("two").await, Ok(true));
        let _second = discord.await.unwrap();
        tokio::time::sleep(SPACING).await;
        // Discord was there all along, so nobody hears that it closed.
        assert_eq!(*lock(&told), [true, true]);
    }

    #[tokio::test]
    async fn it_is_shown_once_discord_starts_and_again_when_it_restarts() {
        let running = Arc::new(Mutex::new(false));
        let (asks, mut connections, _) = start(running.clone());
        assert_eq!(ask(asks.clone(), named("one")).await, Ok(false));
        *lock(&running) = true;
        for _ in 0..2 {
            let mut discord = connections.recv().await.unwrap();
            discord.greet().await;
            assert_eq!(discord.accept().await, "one");
        }
        drop(asks);
    }

    #[tokio::test]
    async fn what_discord_refuses_is_passed_on() {
        let (asks, mut connections, _) = start(Arc::new(Mutex::new(true)));
        tokio::spawn(async move {
            let mut discord = connections.recv().await.unwrap();
            discord.greet().await;
            let (_, command) = discord.hear().await.unwrap();
            let data = json!({ "message": "bad image" });
            let answer = json!({ "evt": "ERROR", "data": data, "nonce": command["nonce"] });
            discord.say(op::FRAME, answer).await;
            drop(discord);

            // The next one doesn't know the application.
            let mut discord = connections.recv().await.unwrap();
            discord.hear().await.unwrap();
            discord.say(op::CLOSE, json!({ "code": 4000 })).await;
            assert!(discord.hear().await.is_none());
            // It doesn't try again.
            assert!(tokio::time::timeout(RETRY * 3, connections.recv())
                .await
                .is_err());
        });
        let said = |answer: PluginResult<bool>| answer.unwrap_err().to_string();
        assert!(said(ask(asks.clone(), named("one")).await).contains("bad image"));
        tokio::time::sleep(RETRY / 2).await;
        // Answered either straight away (Discord is gone) or by the refusal.
        let _ = ask(asks.clone(), named("two")).await;
        tokio::time::sleep(RETRY * 4).await;
        assert!(!asks.is_closed());
    }
}
