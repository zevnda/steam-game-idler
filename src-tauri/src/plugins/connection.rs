//! Raw network connections (TCP, TLS and UDP) for background scripts, for anything that doesn't speak
//! HTTP or WebSocket: a game server, a chat protocol, a device on the user's network.
//!
//! Works like [`super::socket`], and takes the same `net:` permission. A UDP "connection" is a fixed
//! address to send to and hear from.

use std::collections::HashMap;
use std::io;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use serde::Deserialize;
use serde_json::json;
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};
use tokio::net::{TcpStream, UdpSocket};
use tokio::sync::mpsc;

use super::api::lock;
use super::permissions::{Grants, Permission};
use super::socket::Report;
use super::web::find_addresses;
use super::{PluginError, PluginResult};

const MAX_OPEN: usize = 10;
const CONNECT_TIMEOUT: Duration = Duration::from_secs(15);
/// Also the most a UDP message can hold.
const BUFFER_BYTES: usize = 64 * 1024;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Kind {
    #[default]
    Tcp,
    Tls,
    Udp,
}

#[derive(Deserialize)]
pub struct Open {
    id: u32,
    host: String,
    port: u16,
    #[serde(default, rename = "type")]
    kind: Kind,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Write {
    id: u32,
    body_b64: String,
}

#[derive(Deserialize)]
pub struct Shut {
    id: u32,
}

type Queue = mpsc::Sender<Vec<u8>>;

/// One plugin's open connections. Dropping it closes them all.
#[derive(Default)]
pub struct Connections(Arc<Mutex<HashMap<u32, Queue>>>);

impl Connections {
    pub async fn open(&self, request: Open, grants: &Grants, report: Report) -> PluginResult<()> {
        let host = request.host.to_ascii_lowercase();
        grants.require(Permission::Net(host.clone()))?;

        let id = request.id;
        let (queue, outgoing) = mpsc::channel(256);
        {
            // Counted before connecting, or many started together would all fit.
            let mut open = lock(&self.0);
            if open.len() >= MAX_OPEN || open.contains_key(&id) {
                return Err(PluginError::RequestFailed(format!(
                    "a plugin can have {MAX_OPEN} connections open"
                )));
            }
            open.insert(id, queue);
        }
        // Weak for the same reason as in `socket.rs`: a task holding the list would keep its own
        // connection open.
        let list = Arc::downgrade(&self.0);
        let forget = move || {
            if let Some(list) = list.upgrade() {
                lock(&list).remove(&id);
            }
        };

        let connecting = async {
            let addresses = find_addresses(&host, request.port).await?;
            Ok::<_, io::Error>(match request.kind {
                Kind::Udp => {
                    let address = addresses[0];
                    let any = if address.is_ipv4() {
                        "0.0.0.0:0"
                    } else {
                        "[::]:0"
                    };
                    let socket = UdpSocket::bind(any).await?;
                    socket.connect(address).await?;
                    Stream::Udp(socket)
                }
                Kind::Tcp => Stream::Bytes(Box::new(TcpStream::connect(&*addresses).await?)),
                Kind::Tls => {
                    let stream = TcpStream::connect(&*addresses).await?;
                    let connector = native_tls::TlsConnector::new().map_err(io::Error::other)?;
                    let stream = tokio_native_tls::TlsConnector::from(connector)
                        .connect(&host, stream)
                        .await
                        .map_err(io::Error::other)?;
                    Stream::Bytes(Box::new(stream))
                }
            })
        };
        let connected = tokio::time::timeout(CONNECT_TIMEOUT, connecting)
            .await
            .unwrap_or_else(|_| Err(io::Error::other("it took too long to connect")));
        let stream = match connected {
            Ok(stream) => stream,
            Err(e) => {
                forget();
                return Err(failed(e));
            }
        };

        tokio::spawn(async move {
            let heard = |bytes: &[u8]| {
                report(json!({ "id": id, "kind": "data", "bodyB64": BASE64.encode(bytes) }));
            };
            let result = match stream {
                Stream::Bytes(stream) => run_stream(stream, outgoing, heard).await,
                Stream::Udp(socket) => run_udp(socket, outgoing, heard).await,
            };
            forget();
            let problem = result.err().map(|e| e.to_string());
            report(json!({ "id": id, "kind": "close", "error": problem }));
        });
        Ok(())
    }

    pub async fn write(&self, write: Write) -> PluginResult<()> {
        let bytes = BASE64
            .decode(write.body_b64)
            .map_err(|_| PluginError::InvalidArgument("invalid data".to_string()))?;
        let queue = lock(&self.0).get(&write.id).cloned();
        let closed = || PluginError::RequestFailed("the connection is closed".to_string());
        queue
            .ok_or_else(closed)?
            .send(bytes)
            .await
            .map_err(|_| closed())
    }

    /// What's already been written still goes out first.
    pub fn close(&self, shut: Shut) {
        lock(&self.0).remove(&shut.id);
    }
}

enum Stream {
    Bytes(Box<dyn ByteStream>),
    Udp(UdpSocket),
}

pub(super) trait ByteStream: AsyncRead + AsyncWrite + Send + Unpin {}
impl<T: AsyncRead + AsyncWrite + Send + Unpin> ByteStream for T {}

/// Runs until either side closes. The queue ending is this side closing.
async fn run_stream(
    stream: Box<dyn ByteStream>,
    mut outgoing: mpsc::Receiver<Vec<u8>>,
    heard: impl Fn(&[u8]),
) -> io::Result<()> {
    let (mut read, mut write) = tokio::io::split(stream);
    let mut buffer = vec![0; BUFFER_BYTES];
    loop {
        tokio::select! {
            bytes = outgoing.recv() => match bytes {
                Some(bytes) => {
                    write.write_all(&bytes).await?;
                    write.flush().await?;
                }
                None => return write.shutdown().await,
            },
            count = read.read(&mut buffer) => match count? {
                0 => return Ok(()),
                count => heard(&buffer[..count]),
            },
        }
    }
}

async fn run_udp(
    socket: UdpSocket,
    mut outgoing: mpsc::Receiver<Vec<u8>>,
    heard: impl Fn(&[u8]),
) -> io::Result<()> {
    let mut buffer = vec![0; BUFFER_BYTES];
    loop {
        tokio::select! {
            bytes = outgoing.recv() => match bytes {
                Some(bytes) => drop(socket.send(&bytes).await?),
                None => return Ok(()),
            },
            // Windows reports "nobody's listening" as an error on the next read. The address may
            // still answer later, so it's not the end.
            count = socket.recv(&mut buffer) => match count {
                Ok(count) => heard(&buffer[..count]),
                Err(e) if e.kind() == io::ErrorKind::ConnectionReset => {}
                Err(e) => return Err(e),
            },
        }
    }
}

fn failed(e: io::Error) -> PluginError {
    PluginError::RequestFailed(e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    fn local() -> Grants {
        Grants::new(vec!["net:127.0.0.1".parse().unwrap()])
    }

    fn reports() -> (Report, mpsc::UnboundedReceiver<Value>) {
        let (sender, receiver) = mpsc::unbounded_channel();
        (Arc::new(move |event| drop(sender.send(event))), receiver)
    }

    fn open(id: u32, port: u16, kind: &str) -> Open {
        serde_json::from_value(json!({ "id": id, "host": "127.0.0.1", "port": port, "type": kind }))
            .unwrap()
    }

    fn write(id: u32, text: &str) -> Write {
        serde_json::from_value(json!({ "id": id, "bodyB64": BASE64.encode(text) })).unwrap()
    }

    async fn next(events: &mut mpsc::UnboundedReceiver<Value>) -> Value {
        tokio::time::timeout(Duration::from_secs(5), events.recv())
            .await
            .expect("an event in time")
            .expect("the connection is still reporting")
    }

    #[tokio::test]
    async fn tcp_goes_both_ways_and_closing_sends_what_was_written() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let server = tokio::spawn(async move {
            let (mut stream, _) = listener.accept().await.unwrap();
            stream.write_all(b"hello").await.unwrap();
            let mut heard = String::new();
            stream.read_to_string(&mut heard).await.unwrap();
            heard
        });
        let (connections, (report, mut events)) = (Connections::default(), reports());
        connections
            .open(open(3, port, "tcp"), &local(), report)
            .await
            .unwrap();
        assert_eq!(
            next(&mut events).await,
            json!({ "id": 3, "kind": "data", "bodyB64": BASE64.encode("hello") })
        );
        connections.write(write(3, "one ")).await.unwrap();
        connections.write(write(3, "two")).await.unwrap();
        connections.close(Shut { id: 3 });
        assert_eq!(server.await.unwrap(), "one two");
        assert_eq!(next(&mut events).await["kind"], "close");
        assert!(connections.write(write(3, "x")).await.is_err());
    }

    #[tokio::test]
    async fn udp_sends_and_hears() {
        let server = UdpSocket::bind("127.0.0.1:0").await.unwrap();
        let port = server.local_addr().unwrap().port();
        let (connections, (report, mut events)) = (Connections::default(), reports());
        connections
            .open(open(1, port, "udp"), &local(), report)
            .await
            .unwrap();
        connections.write(write(1, "ping")).await.unwrap();
        let mut buffer = [0; 10];
        let (count, from) = server.recv_from(&mut buffer).await.unwrap();
        assert_eq!(&buffer[..count], b"ping");
        server.send_to(b"pong", from).await.unwrap();
        assert_eq!(next(&mut events).await["bodyB64"], BASE64.encode("pong"));
        drop(connections);
        assert_eq!(next(&mut events).await["kind"], "close");
    }

    #[tokio::test]
    async fn a_connection_needs_permission_for_its_host() {
        let (connections, (report, _events)) = (Connections::default(), reports());
        let anywhere = Grants::new(vec!["net:*".parse().unwrap()]);
        assert!(matches!(
            connections
                .open(open(1, 80, "tcp"), &anywhere, report)
                .await,
            Err(PluginError::PermissionDenied(_))
        ));
    }
}
