//! Runs one plugin's background script.
//!
//! Each script gets its own thread and its own QuickJS engine. The engine is only the language: it
//! has no files, network or timers of its own, so what a script can reach is exactly what's
//! handed to it here, and everything that matters goes through [`Host::call`].
//!
//! QuickJS rather than V8 (what browsers use): V8 would have nearly doubled the size of the
//! installer, takes the whole app down when a script runs out of memory, and generates machine code
//! at runtime, which macOS only allows with an extra entitlement. QuickJS is slower, but background
//! scripts mostly wait.
//!
//! The thread is an event loop. Anything slow runs on the app's async runtime and comes back as a
//! [`Message`], so the script never blocks on it.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use futures::future::BoxFuture;
use rand::RngCore;
use rquickjs::loader::{ImportAttributes, Loader, Resolver};
use rquickjs::module::Declared;
use rquickjs::{
    CatchResultExt, Context, Ctx, Exception, Function, Module, Object, Persistent,
    Runtime as Engine_, TypedArray, Value as JsValue,
};
use serde_json::{json, Value};
use tokio::sync::oneshot;

use super::PluginResult;

const SDK: &str = include_str!("js/sdk.js");
const BACKGROUND: &str = include_str!("js/background.js");

const MEMORY_LIMIT: usize = 256 * 1024 * 1024;
const STACK_LIMIT: usize = 1024 * 1024;

/// How long a script may run without giving control back. Work this long is a loop that isn't going
/// to end; anything legitimate awaits something in between.
const MAX_BUSY: Duration = Duration::from_secs(10);

/// How a script's calls reach the app.
pub trait Host: Send + Sync + 'static {
    fn call(&self, method: String, params: Value) -> BoxFuture<'static, PluginResult<Value>>;
    fn log(&self, level: &str, message: &str);
    /// The script ended on its own: it threw while starting, or ran for too long.
    fn stopped(&self, reason: String);
}

enum Message {
    Settle(u32, PluginResult<Value>),
    Timer(u32),
    Event(String, Value),
    Ask(String, Value, oneshot::Sender<Result<Value, String>>),
    Stop,
}

/// A running script. Dropping it stops the script.
pub struct Runtime {
    messages: mpsc::Sender<Message>,
    stop: Arc<AtomicBool>,
}

impl Runtime {
    /// `info` becomes the fixed part of the script's `sgi` object. `tasks` is where its calls and
    /// timers run.
    pub fn start(
        name: &str,
        code: Code,
        info: Value,
        host: Arc<dyn Host>,
        tasks: tokio::runtime::Handle,
    ) -> std::io::Result<Self> {
        let (messages, inbox) = mpsc::channel();
        let stop = Arc::new(AtomicBool::new(false));
        let runtime = Self {
            messages: messages.clone(),
            stop: stop.clone(),
        };
        std::thread::Builder::new()
            .name(format!("plugin-{name}"))
            // The engine's own limit has to run out before the thread's stack does.
            .stack_size(STACK_LIMIT * 4)
            .spawn(move || {
                let script = Script {
                    code,
                    info,
                    host: host.clone(),
                    tasks,
                    messages,
                    stop: stop.clone(),
                };
                if let Err(reason) = script.run(inbox) {
                    if !stop.load(Ordering::Relaxed) {
                        host.stopped(reason);
                    }
                }
            })?;
        Ok(runtime)
    }

    pub fn event(&self, name: &str, data: Value) {
        // A closed channel only means the script has already ended.
        let _ = self.messages.send(Message::Event(name.to_string(), data));
    }

    /// Asks the script something on behalf of one of its pages. The answer doesn't borrow the runtime,
    /// so waiting for a slow one never holds up stopping it.
    pub fn ask(
        &self,
        name: String,
        data: Value,
    ) -> impl std::future::Future<Output = Result<Value, String>> + Send + 'static {
        let (reply, answer) = oneshot::channel();
        // If the script has ended this drops `reply`, which the wait below reports.
        let _ = self.messages.send(Message::Ask(name, data, reply));
        async move {
            answer
                .await
                .map_err(|_| "the plugin isn't running".to_string())?
        }
    }
}

impl Drop for Runtime {
    fn drop(&mut self) {
        // The flag interrupts a script that's busy, the message wakes one that's waiting.
        self.stop.store(true, Ordering::Relaxed);
        let _ = self.messages.send(Message::Stop);
    }
}

/// The questions pages are waiting on, by id.
type Asked = Arc<Mutex<Vec<(u32, oneshot::Sender<Result<Value, String>>)>>>;

/// Reads one of the plugin's own files as text.
type ReadFile = Arc<dyn Fn(&str) -> Option<String> + Send + Sync>;

/// The background script and whatever it imports.
pub struct Code {
    /// The first file's path in the plugin.
    pub main: String,
    pub read: ReadFile,
}

/// Imports of the plugin's own files, the way a browser does them: by relative path, ending included.
/// There's nothing else to find here, so a package's name can only be a mistake worth explaining.
struct OwnFiles(ReadFile);

impl Resolver for OwnFiles {
    fn resolve<'js>(
        &mut self,
        ctx: &Ctx<'js>,
        base: &str,
        name: &str,
        _: Option<ImportAttributes<'js>>,
    ) -> rquickjs::Result<String> {
        if !name.starts_with("./") && !name.starts_with("../") {
            return Err(Exception::throw_message(
                ctx,
                &format!("can't import \"{name}\": only your plugin's own files, like \"./{name}.js\". Packages have to be bundled in"),
            ));
        }
        let mut path: Vec<&str> = base.split('/').collect();
        path.pop();
        for part in name.split('/') {
            match part {
                "." | "" => {}
                // Going above the plugin stays at its top, as it does on a website.
                ".." => drop(path.pop()),
                part => path.push(part),
            }
        }
        Ok(path.join("/"))
    }
}

impl Loader for OwnFiles {
    fn load<'js>(
        &mut self,
        ctx: &Ctx<'js>,
        name: &str,
        _: Option<ImportAttributes<'js>>,
    ) -> rquickjs::Result<Module<'js, Declared>> {
        let source = (self.0)(name).ok_or_else(|| {
            Exception::throw_message(
                ctx,
                &format!("can't import \"{name}\": there's no such file"),
            )
        })?;
        Module::declare(ctx.clone(), name, source)
    }
}

struct Script {
    code: Code,
    info: Value,
    host: Arc<dyn Host>,
    tasks: tokio::runtime::Handle,
    messages: mpsc::Sender<Message>,
    stop: Arc<AtomicBool>,
}

impl Script {
    fn run(self, inbox: mpsc::Receiver<Message>) -> Result<(), String> {
        let engine = Engine_::new().map_err(|e| e.to_string())?;
        engine.set_memory_limit(MEMORY_LIMIT);
        engine.set_max_stack_size(STACK_LIMIT);
        engine.set_loader(
            OwnFiles(self.code.read.clone()),
            OwnFiles(self.code.read.clone()),
        );
        let main = (self.code.read)(&self.code.main)
            .ok_or_else(|| format!("{} can't be read", self.code.main))?;

        // Checked by the engine as it runs. Once it says stop, the script can't catch it.
        let busy_since = Arc::new(Mutex::new(Instant::now()));
        let too_long = Arc::new(AtomicBool::new(false));
        engine.set_interrupt_handler(Some(Box::new({
            let (busy_since, too_long) = (busy_since.clone(), too_long.clone());
            let stop = self.stop.clone();
            move || {
                if busy_since.lock().unwrap().elapsed() > MAX_BUSY {
                    too_long.store(true, Ordering::Relaxed);
                }
                stop.load(Ordering::Relaxed) || too_long.load(Ordering::Relaxed)
            }
        })));

        let context = Context::full(&engine).map_err(|e| e.to_string())?;
        let asked: Asked = Asked::default();
        let mut hooks = None;
        *busy_since.lock().unwrap() = Instant::now();
        context.with(|ctx| -> Result<(), String> {
            let object = self
                .set_up(&ctx, &asked)
                .catch(&ctx)
                .map_err(|e| e.to_string())?;
            hooks = Some(Persistent::save(&ctx, object));
            Module::evaluate(ctx.clone(), self.code.main.as_str(), main.as_str())
                .catch(&ctx)
                .map_err(|e| e.to_string())?
                .catch_rejection(&ctx, &self.host);
            Ok(())
        })?;
        let hooks = hooks.ok_or("the plugin couldn't start")?;

        let finish = || {
            if too_long.load(Ordering::Relaxed) {
                return Err(format!(
                    "it was stopped for running {} seconds without a pause",
                    MAX_BUSY.as_secs()
                ));
            }
            Ok(())
        };

        let mut next_ask = 0;
        loop {
            // Promise callbacks are queued, not run, until asked for.
            *busy_since.lock().unwrap() = Instant::now();
            self.run_jobs(&context, &too_long);
            finish()?;
            let message = match inbox.recv_timeout(Duration::from_secs(60)) {
                Ok(message) => message,
                Err(RecvTimeoutError::Timeout) => continue,
                Err(RecvTimeoutError::Disconnected) => return Ok(()),
            };
            if self.stop.load(Ordering::Relaxed) || matches!(message, Message::Stop) {
                break;
            }
            *busy_since.lock().unwrap() = Instant::now();
            context.with(|ctx| {
                let delivered = hooks
                    .clone()
                    .restore(&ctx)
                    .and_then(|hooks| deliver(&hooks, message, &asked, &mut next_ask))
                    .catch(&ctx)
                    .map_err(|e| e.to_string());
                // A handler that throws is the plugin's bug to see, not a reason to stop it.
                if let Err(error) = delivered {
                    self.host.log("error", &error);
                }
            });
            finish()?;
        }
        Ok(())
    }

    /// Runs everything that's ready. Stops early when the script is being stopped, since a job that
    /// was interrupted is followed by whatever it left queued.
    fn run_jobs(&self, context: &Context, too_long: &AtomicBool) {
        context.with(|ctx| {
            while !self.stop.load(Ordering::Relaxed) && !too_long.load(Ordering::Relaxed) {
                match ctx.drain_jobs() {
                    Ok(()) => break,
                    Err(_) => self.host.log("error", "an async function failed"),
                }
            }
        });
    }

    /// Defines the globals and returns the functions `deliver` calls.
    fn set_up<'js>(&self, ctx: &Ctx<'js>, asked: &Asked) -> rquickjs::Result<Object<'js>> {
        let host = Object::new(ctx.clone())?;
        host.set("info", self.info.to_string())?;

        let (api, tasks, messages) = (self.host.clone(), self.tasks.clone(), self.messages.clone());
        host.set(
            "call",
            Function::new(
                ctx.clone(),
                move |id: u32, method: String, params: String| {
                    let params = serde_json::from_str(&params).unwrap_or(Value::Null);
                    let (call, messages) = (api.call(method, params), messages.clone());
                    tasks.spawn(async move {
                        let _ = messages.send(Message::Settle(id, call.await));
                    });
                },
            )?,
        )?;

        let (tasks, messages) = (self.tasks.clone(), self.messages.clone());
        host.set(
            "timer",
            Function::new(ctx.clone(), move |id: u32, ms: f64| {
                let messages = messages.clone();
                tasks.spawn(async move {
                    tokio::time::sleep(Duration::from_millis(ms as u64)).await;
                    let _ = messages.send(Message::Timer(id));
                });
            })?,
        )?;

        let log = self.host.clone();
        host.set(
            "log",
            Function::new(ctx.clone(), move |level: String, message: String| {
                log.log(&level, &message);
            })?,
        )?;

        let asked = asked.clone();
        host.set(
            "reply",
            Function::new(ctx.clone(), move |id: u32, ok: bool, body: String| {
                let mut asked = asked.lock().unwrap();
                if let Some(index) = asked.iter().position(|(asked, _)| *asked == id) {
                    let answer = if ok {
                        serde_json::from_str(&body).map_err(|e| e.to_string())
                    } else {
                        Err(body)
                    };
                    let _ = asked.swap_remove(index).1.send(answer);
                }
            })?,
        )?;

        host.set(
            "utf8Encode",
            Function::new(ctx.clone(), |ctx: Ctx<'js>, text: String| {
                TypedArray::new(ctx, text.into_bytes())
            })?,
        )?;
        host.set(
            "utf8Decode",
            Function::new(ctx.clone(), |bytes: TypedArray<'js, u8>| {
                String::from_utf8_lossy(&copy_bytes(&bytes)).into_owned()
            })?,
        )?;
        host.set(
            "base64Encode",
            Function::new(ctx.clone(), |bytes: TypedArray<'js, u8>| {
                BASE64.encode(copy_bytes(&bytes))
            })?,
        )?;
        host.set(
            "base64Decode",
            Function::new(ctx.clone(), |ctx: Ctx<'js>, text: String| {
                match BASE64.decode(text.trim()) {
                    Ok(bytes) => TypedArray::new(ctx, bytes),
                    Err(_) => Err(rquickjs::Exception::throw_type(&ctx, "invalid base64")),
                }
            })?,
        )?;
        host.set(
            "random",
            Function::new(ctx.clone(), |ctx: Ctx<'js>, length: usize| {
                // The same cap browsers put on one request.
                let mut bytes = vec![0; length.min(65536)];
                rand::thread_rng().fill_bytes(&mut bytes);
                TypedArray::new(ctx, bytes)
            })?,
        )?;
        host.set("parseUrl", Function::new(ctx.clone(), parse_url)?)?;

        ctx.globals().set("__host", host)?;
        ctx.eval::<JsValue, _>(SDK)?;
        ctx.eval(BACKGROUND)
    }
}

/// Reports a script that fails after its first `await`, which `Module::evaluate` can't return.
trait CatchRejection<'js> {
    fn catch_rejection(self, ctx: &Ctx<'js>, host: &Arc<dyn Host>);
}

impl<'js> CatchRejection<'js> for rquickjs::Promise<'js> {
    fn catch_rejection(self, ctx: &Ctx<'js>, host: &Arc<dyn Host>) {
        let host = host.clone();
        let report = Function::new(ctx.clone(), move |error: JsValue<'js>| {
            let message = error
                .as_exception()
                .and_then(|error| error.message())
                .or_else(|| error.as_string().and_then(|text| text.to_string().ok()))
                .unwrap_or_else(|| "unknown error".to_string());
            host.stopped(message);
        });
        if let (Ok(report), Ok(catch)) = (report, self.get::<_, Function>("catch")) {
            let _ = catch.call::<_, JsValue>((rquickjs::function::This(self.clone()), report));
        }
    }
}

fn deliver<'js>(
    hooks: &Object<'js>,
    message: Message,
    asked: &Asked,
    next_ask: &mut u32,
) -> rquickjs::Result<()> {
    match message {
        Message::Settle(id, result) => {
            let (ok, body) = match result {
                Ok(value) => (true, value),
                Err(error) => (
                    false,
                    json!({ "code": error.code(), "message": error.to_string() }),
                ),
            };
            hooks
                .get::<_, Function>("settle")?
                .call((id, ok, body.to_string()))
        }
        Message::Timer(id) => hooks.get::<_, Function>("timer")?.call((id,)),
        Message::Event(name, data) => hooks
            .get::<_, Function>("event")?
            .call((name, data.to_string())),
        Message::Ask(name, data, reply) => {
            *next_ask = next_ask.wrapping_add(1);
            asked.lock().unwrap().push((*next_ask, reply));
            hooks
                .get::<_, Function>("ask")?
                .call((*next_ask, name, data.to_string()))
        }
        Message::Stop => Ok(()),
    }
}

fn copy_bytes(array: &TypedArray<'_, u8>) -> Vec<u8> {
    // SAFETY: the slice is copied before any script can run again, so it can't change underneath us.
    unsafe { array.as_bytes() }.unwrap_or_default().to_vec()
}

fn parse_url(url: String, base: Option<String>) -> Option<String> {
    let url = match base {
        Some(base) => tauri::Url::parse(&base).ok()?.join(&url).ok()?,
        None => tauri::Url::parse(&url).ok()?,
    };
    let prefixed = |mark: &str, part: Option<&str>| {
        part.filter(|part| !part.is_empty())
            .map(|part| format!("{mark}{part}"))
            .unwrap_or_default()
    };
    let port = url.port().map(|port| port.to_string()).unwrap_or_default();
    let hostname = url.host_str().unwrap_or_default();
    Some(
        json!({
            "href": url.as_str(),
            "origin": url.origin().ascii_serialization(),
            "protocol": format!("{}:", url.scheme()),
            "hostname": hostname,
            "host": if port.is_empty() { hostname.to_string() } else { format!("{hostname}:{port}") },
            "port": port,
            "pathname": url.path(),
            "search": prefixed("?", url.query()),
            "hash": prefixed("#", url.fragment()),
        })
        .to_string(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::plugins::PluginError;

    /// Answers `echo` with its input and remembers everything else it hears.
    #[derive(Default)]
    struct TestHost {
        heard: Mutex<Vec<String>>,
    }

    impl Host for TestHost {
        fn call(&self, method: String, params: Value) -> BoxFuture<'static, PluginResult<Value>> {
            Box::pin(async move {
                match method.as_str() {
                    "storage.get" => Ok(params["key"].clone()),
                    "net.connect" if params["url"] == "wss://example.com" => {
                        Ok(json!({ "protocol": "" }))
                    }
                    _ => Err(PluginError::PermissionDenied(method)),
                }
            })
        }

        fn log(&self, level: &str, message: &str) {
            self.heard
                .lock()
                .unwrap()
                .push(format!("{level}: {message}"));
        }

        fn stopped(&self, reason: String) {
            self.heard
                .lock()
                .unwrap()
                .push(format!("stopped: {reason}"));
        }
    }

    fn start(script: &str) -> (Runtime, Arc<TestHost>) {
        start_with(&[("background.js", script)])
    }

    /// The first file is the background script.
    fn start_with(files: &[(&str, &str)]) -> (Runtime, Arc<TestHost>) {
        let main = files[0].0.to_string();
        let files: std::collections::HashMap<String, String> = files
            .iter()
            .map(|(name, text)| (name.to_string(), text.to_string()))
            .collect();
        let host = Arc::new(TestHost::default());
        let runtime = Runtime::start(
            "test",
            Code {
                main,
                read: Arc::new(move |name| files.get(name).cloned()),
            },
            json!({ "id": "test", "account": { "steamId": "1" } }),
            host.clone(),
            tokio::runtime::Handle::current(),
        )
        .unwrap();
        (runtime, host)
    }

    async fn heard(host: &TestHost, text: &str, within: Duration) -> bool {
        let start = Instant::now();
        while start.elapsed() < within {
            if host
                .heard
                .lock()
                .unwrap()
                .iter()
                .any(|line| line.contains(text))
            {
                return true;
            }
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
        eprintln!("heard: {:?}", host.heard.lock().unwrap());
        false
    }

    const SOON: Duration = Duration::from_secs(5);

    #[tokio::test(flavor = "multi_thread")]
    async fn calls_events_timers_and_pages_all_work() {
        let (runtime, host) = start(
            r#"
            sgi.ui.handle('double', async n => { await new Promise(r => setTimeout(r, 20)); return n * 2 })
            sgi.ui.handle('fail', () => { throw new Error('nope') })
            sgi.on('steam-notification', e => console.log('body', e.body.length, e.body[1]))
            console.log('got', await sgi.storage.get('hello'), sgi.account.steamId)
            try { await sgi.idle.stop() } catch (e) { console.log('refused', e.code) }
            let ticks = 0
            const timer = setInterval(() => { if (++ticks === 3) { clearInterval(timer); console.log('ticked') } }, 10)
            "#,
        );
        assert!(heard(&host, "got hello 1", SOON).await);
        assert!(heard(&host, "refused permission_denied", SOON).await);
        assert!(heard(&host, "ticked", SOON).await);
        runtime.event("steam-notification", json!({ "payloadB64": "AQID" }));
        assert!(heard(&host, "body 3 2", SOON).await);
        assert_eq!(runtime.ask("double".into(), json!(21)).await, Ok(json!(42)));
        assert_eq!(
            runtime.ask("fail".into(), json!(0)).await,
            Err("nope".into())
        );
        assert!(runtime.ask("missing".into(), json!(0)).await.is_err());
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn a_script_starts_with_no_way_out() {
        let (_runtime, host) = start(
            r#"
            const names = ['process', 'require', 'Deno', 'std', 'os', '__host', 'window', 'XMLHttpRequest', '__TAURI__']
            console.log('found:' + names.filter(n => n in globalThis).join() + ':')
            try { await import('./other.js'); console.log('imported') } catch { console.log('no imports') }
            "#,
        );
        assert!(heard(&host, "found::", SOON).await);
        assert!(heard(&host, "no imports", SOON).await);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn a_script_can_be_split_over_files() {
        let (_runtime, host) = start_with(&[
            (
                "src/background.js",
                "import { hello } from './lib/hello.js'
                 console.log(hello())
                 const { late } = await import('../late.js')
                 console.log(late)",
            ),
            (
                "src/lib/hello.js",
                "import { name } from '../name.js'\nexport const hello = () => `hello ${name}`",
            ),
            ("src/name.js", "export const name = 'plugin'"),
            ("late.js", "export const late = 'loaded later'"),
        ]);
        assert!(heard(&host, "hello plugin", SOON).await);
        assert!(heard(&host, "loaded later", SOON).await);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn a_script_can_finish_up() {
        let (runtime, host) = start(
            "sgi.on('stopping', async ({ reason }) => {
                await new Promise(done => setTimeout(done, 20))
                console.log(`goodbye, ${reason}`)
             })
             sgi.on('stopping', () => { throw new Error('oops') })
             console.log('ready')",
        );
        assert!(heard(&host, "ready", SOON).await);
        runtime.event("stopping", json!({ "reason": "closing" }));
        assert!(heard(&host, "goodbye, closing", SOON).await);
        assert!(heard(&host, "oops", SOON).await);
    }

    #[tokio::test]
    async fn a_wrong_import_says_why() {
        let (_runtime, host) = start("import _ from 'lodash'");
        assert!(heard(&host, "Packages have to be bundled in", SOON).await);
        let (_runtime, host) = start("import './missing.js'");
        assert!(heard(&host, "there's no such file", SOON).await);
        // Out of the plugin's folder is still only the plugin's folder.
        let (_runtime, host) = start("import '../../../../secrets.js'");
        assert!(heard(&host, "can't import \"secrets.js\"", SOON).await);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn the_usual_web_helpers_behave() {
        let (_runtime, host) = start(
            r#"
            const u = new URL('/a b?x=1&y=%C3%A9#z', 'https://example.com:8080/q')
            const checks = {
                url: u.host === 'example.com:8080' && u.pathname === '/a%20b' && u.searchParams.get('y') === 'é' && u.hash === '#z',
                query: new URLSearchParams({ a: '1 2', b: 'é&' }).toString() === 'a=1+2&b=%C3%A9%26',
                text: new TextDecoder().decode(new TextEncoder().encode('héllo 🎮')) === 'héllo 🎮',
                base64: atob(btoa('\x00\xff abc')) === '\x00\xff abc',
                uuid: /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(crypto.randomUUID()),
                headers: new Headers({ 'Content-Type': 'x' }).get('content-type') === 'x',
                badUrl: (() => { try { new URL('nope') } catch { return true } })(),
            }
            console.log('failed:' + Object.keys(checks).filter(k => !checks[k]).join() + ':')
            "#,
        );
        assert!(heard(&host, "failed::", SOON).await);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn a_websocket_behaves_like_a_browsers() {
        let (runtime, host) = start(
            r#"
            const s = new WebSocket('wss://example.com')
            try { s.send('early') } catch { console.log('not open yet') }
            s.onopen = () => console.log('opened', s.readyState)
            s.onmessage = e => console.log('got', typeof e.data === 'string' ? e.data : new Uint8Array(e.data)[1])
            s.addEventListener('close', e => console.log('closed', e.code, e.wasClean, s.readyState))
            const refused = new WebSocket('wss://refused.com')
            refused.onclose = e => console.log('refused', e.code)
            console.log('leak:' + ('receive' in WebSocket))
            "#,
        );
        assert!(heard(&host, "not open yet", SOON).await);
        assert!(heard(&host, "opened 1", SOON).await);
        assert!(heard(&host, "refused 1006", SOON).await);
        assert!(heard(&host, "leak:false", SOON).await);
        runtime.event(
            "socket",
            json!({ "id": 1, "kind": "message", "text": "hi" }),
        );
        runtime.event(
            "socket",
            json!({ "id": 1, "kind": "message", "bodyB64": "AQID" }),
        );
        runtime.event(
            "socket",
            json!({ "id": 1, "kind": "close", "code": 4004, "reason": "" }),
        );
        assert!(heard(&host, "got hi", SOON).await);
        assert!(heard(&host, "got 2", SOON).await);
        assert!(heard(&host, "closed 4004 true 3", SOON).await);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn mistakes_are_reported() {
        let (_syntax, host) = start("this is not javascript");
        assert!(heard(&host, "stopped:", SOON).await);
        let (_late, host) = start("await null; throw new Error('late')");
        assert!(heard(&host, "stopped: late", SOON).await);
        let (runtime, host) = start("sgi.on('x', () => { throw new Error('in handler') })");
        runtime.event("x", json!(null));
        assert!(heard(&host, "in handler", SOON).await);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn running_out_of_memory_only_hurts_the_plugin() {
        let (_runtime, host) = start("const a = []; for (;;) a.push(new Array(1e5).fill(1))");
        assert!(heard(&host, "stopped:", Duration::from_secs(9)).await);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn a_script_that_never_pauses_is_stopped() {
        let (_runtime, host) = start("for (;;) { try { for (;;) {} } catch {} }");
        assert!(heard(&host, "without a pause", MAX_BUSY + SOON).await);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn stopping_a_busy_script_is_immediate() {
        let (runtime, host) = start("console.log('up'); for (;;) {}");
        assert!(heard(&host, "up", SOON).await);
        let weak = Arc::downgrade(&host);
        drop((runtime, host));
        // The thread lets go of its host once it has really ended.
        let start = Instant::now();
        while weak.strong_count() > 0 && start.elapsed() < Duration::from_secs(2) {
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
        assert_eq!(weak.strong_count(), 0);
    }
}
