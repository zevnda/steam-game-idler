//! Live connections (WebSockets) for background scripts. `js/background.js` wraps these in the same
//! `WebSocket` class browsers have, so existing libraries work.
//!
//! The script picks each connection's id, so what arrives on one can never reach the script before it
//! knows which that is.

use std::collections::{BTreeMap, HashMap};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use futures::{SinkExt, StreamExt};
use reqwest::Url;
use serde::Deserialize;
use serde_json::{json, Value};
use tokio::net::TcpStream;
use tokio::sync::mpsc;
use tokio_tungstenite::tungstenite::client::IntoClientRequest;
use tokio_tungstenite::tungstenite::http::{HeaderName, HeaderValue};
use tokio_tungstenite::tungstenite::protocol::{CloseFrame, WebSocketConfig};
use tokio_tungstenite::tungstenite::Message;

use super::api::lock;
use super::permissions::{Grants, Permission};
use super::web::find_addresses;
use super::{PluginError, PluginResult};

const MAX_OPEN: usize = 10;
const MAX_MESSAGE_BYTES: usize = 16 * 1024 * 1024;
const CONNECT_TIMEOUT: Duration = Duration::from_secs(15);

/// Hands the script what happened on a connection.
pub type Report = Arc<dyn Fn(Value) + Send + Sync>;

/// One plugin's open connections. Dropping it closes them all.
#[derive(Default)]
pub struct Sockets(Arc<Mutex<HashMap<u32, mpsc::Sender<Message>>>>);

#[derive(Deserialize)]
pub struct Connect {
    id: u32,
    url: String,
    #[serde(default)]
    protocols: Vec<String>,
    #[serde(default)]
    headers: BTreeMap<String, String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Outgoing {
    id: u32,
    #[serde(default)]
    text: Option<String>,
    #[serde(default)]
    body_b64: Option<String>,
}

#[derive(Deserialize)]
pub struct Close {
    id: u32,
    #[serde(default)]
    code: Option<u16>,
    #[serde(default)]
    reason: String,
}

impl Sockets {
    /// Resolves once connected, with the protocol the server chose.
    pub async fn connect(
        &self,
        request: Connect,
        grants: &Grants,
        report: Report,
    ) -> PluginResult<Value> {
        let url = Url::parse(&request.url)
            .ok()
            .filter(|url| matches!(url.scheme(), "ws" | "wss"))
            .ok_or_else(|| bad("url"))?;
        let host = url.host_str().ok_or_else(|| bad("url"))?.to_string();
        grants.require(Permission::Net(host.clone()))?;

        let mut handshake = url.as_str().into_client_request().map_err(failed)?;
        for (name, value) in &request.headers {
            let name = HeaderName::from_bytes(name.as_bytes()).map_err(|_| bad("header"))?;
            if name == "host" {
                return Err(bad("header"));
            }
            let value = HeaderValue::from_str(value).map_err(|_| bad("header"))?;
            handshake.headers_mut().insert(name, value);
        }
        if !request.protocols.is_empty() {
            let value = HeaderValue::from_str(&request.protocols.join(", "))
                .map_err(|_| bad("protocol"))?;
            handshake
                .headers_mut()
                .insert("sec-websocket-protocol", value);
        }

        let (outgoing, mut queue) = mpsc::channel(256);
        {
            // Counted before connecting, or many started together would all fit.
            let mut open = lock(&self.0);
            if open.len() >= MAX_OPEN || open.contains_key(&request.id) {
                return Err(PluginError::RequestFailed(format!(
                    "a plugin can have {MAX_OPEN} connections open"
                )));
            }
            open.insert(request.id, outgoing);
        }
        let id = request.id;
        // Weak, because the list holds the other end of `queue`: a task keeping the list alive would
        // keep its own connection open after the plugin has stopped.
        let list = Arc::downgrade(&self.0);
        let forget = move || {
            if let Some(list) = list.upgrade() {
                lock(&list).remove(&id);
            }
        };

        let port = url.port_or_known_default().ok_or_else(|| bad("url"))?;
        let connecting = async {
            let addresses = find_addresses(&host, port).await.map_err(failed)?;
            let stream = TcpStream::connect(addresses.as_slice())
                .await
                .map_err(failed)?;
            let mut config = WebSocketConfig::default();
            config.max_message_size = Some(MAX_MESSAGE_BYTES);
            config.max_frame_size = Some(MAX_MESSAGE_BYTES);
            tokio_tungstenite::client_async_tls_with_config(handshake, stream, Some(config), None)
                .await
                .map_err(failed)
        };
        let connected = tokio::time::timeout(CONNECT_TIMEOUT, connecting)
            .await
            .unwrap_or_else(|_| Err(failed("it took too long to connect")));
        let (stream, response) = match connected {
            Ok(connected) => connected,
            Err(e) => {
                forget();
                return Err(e);
            }
        };
        let protocol = response
            .headers()
            .get("sec-websocket-protocol")
            .and_then(|value| value.to_str().ok())
            .unwrap_or_default()
            .to_string();

        tokio::spawn(async move {
            let (mut write, mut read) = stream.split();
            // What the script is told if the connection ends without either side saying why.
            let mut ending = (1006, String::new());
            let mut closing = false;
            loop {
                tokio::select! {
                    // `None` is the plugin stopping, which drops the list.
                    message = queue.recv(), if !closing => {
                        let message = message.unwrap_or(Message::Close(None));
                        closing = matches!(message, Message::Close(_));
                        if write.send(message).await.is_err() {
                            break;
                        }
                    }
                    message = read.next() => match message {
                        Some(Ok(Message::Text(text))) => {
                            report(json!({ "id": id, "kind": "message", "text": text.as_str() }));
                        }
                        Some(Ok(Message::Binary(bytes))) => {
                            report(json!({ "id": id, "kind": "message", "bodyB64": BASE64.encode(bytes) }));
                        }
                        Some(Ok(Message::Close(frame))) => {
                            ending = frame.map_or((1005, String::new()), |frame| {
                                (frame.code.into(), frame.reason.to_string())
                            });
                        }
                        // Pings are answered by the library.
                        Some(Ok(_)) => {}
                        Some(Err(_)) | None => break,
                    },
                    // A server that never answers our goodbye.
                    () = tokio::time::sleep(Duration::from_secs(5)), if closing => break,
                }
            }
            forget();
            let (code, reason) = ending;
            report(json!({ "id": id, "kind": "close", "code": code, "reason": reason }));
        });
        Ok(json!({ "protocol": protocol }))
    }

    pub async fn send(&self, message: Outgoing) -> PluginResult<()> {
        let content = match (message.text, message.body_b64) {
            (Some(text), _) => Message::text(text),
            (None, Some(body)) => Message::binary(BASE64.decode(body).map_err(|_| bad("message"))?),
            (None, None) => return Err(bad("message")),
        };
        self.queue(message.id, content).await
    }

    pub async fn close(&self, close: Close) -> PluginResult<()> {
        // The same codes a browser lets a page send.
        let code = close.code.unwrap_or(1000);
        if code != 1000 && !(3000..5000).contains(&code) || close.reason.len() > 123 {
            return Err(bad("close code"));
        }
        let frame = CloseFrame {
            code: code.into(),
            reason: close.reason.into(),
        };
        self.queue(close.id, Message::Close(Some(frame))).await
    }

    async fn queue(&self, id: u32, message: Message) -> PluginResult<()> {
        let outgoing = lock(&self.0).get(&id).cloned();
        let closed = || PluginError::RequestFailed("the connection is closed".to_string());
        outgoing
            .ok_or_else(closed)?
            .send(message)
            .await
            .map_err(|_| closed())
    }
}

fn failed(e: impl std::fmt::Display) -> PluginError {
    PluginError::RequestFailed(e.to_string())
}

fn bad(what: &str) -> PluginError {
    PluginError::InvalidArgument(format!("invalid {what}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A server on this computer that repeats what it hears, and hangs up when told "bye".
    async fn echo_server() -> u16 {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        tokio::spawn(async move {
            while let Ok((stream, _)) = listener.accept().await {
                tokio::spawn(async move {
                    let mut socket = tokio_tungstenite::accept_async(stream).await.unwrap();
                    while let Some(Ok(message)) = socket.next().await {
                        if message == Message::text("bye") {
                            let frame = CloseFrame {
                                code: 4004.into(),
                                reason: "told to".into(),
                            };
                            let _ = socket.close(Some(frame)).await;
                        } else if !message.is_close() {
                            let _ = socket.send(message).await;
                        }
                    }
                });
            }
        });
        port
    }

    fn reports() -> (Report, mpsc::UnboundedReceiver<Value>) {
        let (sender, receiver) = mpsc::unbounded_channel();
        (Arc::new(move |event| drop(sender.send(event))), receiver)
    }

    fn connect(id: u32, url: String) -> Connect {
        serde_json::from_value(json!({ "id": id, "url": url })).unwrap()
    }

    fn text(id: u32, text: &str) -> Outgoing {
        serde_json::from_value(json!({ "id": id, "text": text })).unwrap()
    }

    async fn next(events: &mut mpsc::UnboundedReceiver<Value>) -> Value {
        tokio::time::timeout(Duration::from_secs(5), events.recv())
            .await
            .expect("an event in time")
            .expect("the connection is still reporting")
    }

    #[tokio::test]
    async fn messages_go_both_ways_and_the_close_reason_arrives() {
        let url = format!("ws://127.0.0.1:{}/", echo_server().await);
        let grants = Grants::new(vec!["net:127.0.0.1".parse().unwrap()]);
        let (sockets, (report, mut events)) = (Sockets::default(), reports());
        sockets
            .connect(connect(7, url), &grants, report)
            .await
            .unwrap();
        sockets.send(text(7, "héllo")).await.unwrap();
        assert_eq!(
            next(&mut events).await,
            json!({ "id": 7, "kind": "message", "text": "héllo" })
        );
        sockets.send(text(7, "bye")).await.unwrap();
        assert_eq!(
            next(&mut events).await,
            json!({ "id": 7, "kind": "close", "code": 4004, "reason": "told to" })
        );
        assert!(sockets.send(text(7, "x")).await.is_err());
    }

    #[tokio::test]
    async fn stopping_the_plugin_closes_its_connections() {
        let url = format!("ws://127.0.0.1:{}/", echo_server().await);
        let grants = Grants::new(vec!["net:127.0.0.1".parse().unwrap()]);
        let (sockets, (report, mut events)) = (Sockets::default(), reports());
        sockets
            .connect(connect(1, url), &grants, report)
            .await
            .unwrap();
        drop(sockets);
        assert_eq!(next(&mut events).await["kind"], "close");
    }

    #[tokio::test]
    async fn connections_need_permission_and_have_a_limit() {
        let url = format!("ws://127.0.0.1:{}/", echo_server().await);
        let (sockets, (report, _events)) = (Sockets::default(), reports());
        for refused in ["net:example.com", "net:*"] {
            let grants = Grants::new(vec![refused.parse().unwrap()]);
            let result = sockets
                .connect(connect(1, url.clone()), &grants, report.clone())
                .await;
            assert!(matches!(result, Err(PluginError::PermissionDenied(_))));
        }
        let grants = Grants::new(vec!["net:127.0.0.1".parse().unwrap()]);
        // Failed connections must give their places back. All at once, as each takes a while to fail.
        let dead = (0..MAX_OPEN as u32).map(|id| {
            let dead = connect(id, "ws://127.0.0.1:1/".to_string());
            sockets.connect(dead, &grants, report.clone())
        });
        assert!(futures::future::join_all(dead)
            .await
            .iter()
            .all(Result::is_err));
        for id in 0..MAX_OPEN as u32 {
            sockets
                .connect(connect(id, url.clone()), &grants, report.clone())
                .await
                .unwrap();
        }
        let one_more = connect(50, url);
        assert!(sockets.connect(one_more, &grants, report).await.is_err());
    }
}
