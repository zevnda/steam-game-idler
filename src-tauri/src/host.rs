//! What the automation needs from whatever it runs in: shared state, events and a folder for its files.
//!
//! In the app (feature `desktop`, on by default) these are Tauri's own types, only passed on. Without that
//! feature the crate is built without Tauri or a window, and the small versions below take their place.
//! Code that both builds share imports them from here and not from `tauri`.

#[cfg(feature = "desktop")]
pub use tauri::{async_runtime, AppHandle, Emitter, Manager, State};

#[cfg(not(feature = "desktop"))]
pub use without_window::*;

#[cfg(not(feature = "desktop"))]
mod without_window {
    use std::any::{Any, TypeId};
    use std::collections::HashMap;
    use std::ops::Deref;
    use std::path::PathBuf;
    use std::sync::{Arc, RwLock};

    use serde::Serialize;

    /// Runs what Tauri's `async_runtime` runs, on the runtime the program was started with.
    pub mod async_runtime {
        pub use tokio::task::{spawn, spawn_blocking};
    }

    type OnEvent = dyn Fn(&str, serde_json::Value) + Send + Sync;

    struct Inner {
        states: RwLock<HashMap<TypeId, &'static (dyn Any + Send + Sync)>>,
        data_dir: PathBuf,
        on_event: Box<OnEvent>,
    }

    #[derive(Clone)]
    pub struct AppHandle(Arc<Inner>);

    impl AppHandle {
        /// `data_dir` is where every file goes, `on_event` gets what the app's page would `listen` to.
        pub fn new(
            data_dir: PathBuf,
            on_event: impl Fn(&str, serde_json::Value) + Send + Sync + 'static,
        ) -> Self {
            Self(Arc::new(Inner {
                states: RwLock::default(),
                data_dir,
                on_event: Box::new(on_event),
            }))
        }
    }

    pub struct State<'r, T: Send + Sync + 'static>(&'r T);

    impl<T: Send + Sync + 'static> Clone for State<'_, T> {
        fn clone(&self) -> Self {
            *self
        }
    }

    impl<T: Send + Sync + 'static> Copy for State<'_, T> {}

    impl<'r, T: Send + Sync + 'static> State<'r, T> {
        pub fn inner(&self) -> &'r T {
            self.0
        }
    }

    impl<T: Send + Sync + 'static> Deref for State<'_, T> {
        type Target = T;
        fn deref(&self) -> &T {
            self.0
        }
    }

    pub trait Manager {
        /// Kept until the program ends, like Tauri's own. Returns `false` when there already is one.
        fn manage<T: Send + Sync + 'static>(&self, state: T) -> bool;
        fn try_state<T: Send + Sync + 'static>(&self) -> Option<State<'_, T>>;
        /// Panics when nothing of this type was given to `manage`, like Tauri's own.
        fn state<T: Send + Sync + 'static>(&self) -> State<'_, T>;
        fn data_dir(&self) -> PathBuf;
    }

    impl Manager for AppHandle {
        fn manage<T: Send + Sync + 'static>(&self, state: T) -> bool {
            let mut states = self.0.states.write().unwrap();
            if states.contains_key(&TypeId::of::<T>()) {
                return false;
            }
            states.insert(TypeId::of::<T>(), Box::leak(Box::new(state)));
            true
        }

        fn try_state<T: Send + Sync + 'static>(&self) -> Option<State<'_, T>> {
            let states = self.0.states.read().unwrap();
            let state: &'static (dyn Any + Send + Sync) = *states.get(&TypeId::of::<T>())?;
            state.downcast_ref::<T>().map(State)
        }

        fn state<T: Send + Sync + 'static>(&self) -> State<'_, T> {
            self.try_state()
                .unwrap_or_else(|| panic!("no state of type {}", std::any::type_name::<T>()))
        }

        fn data_dir(&self) -> PathBuf {
            self.0.data_dir.clone()
        }
    }

    pub trait Emitter {
        fn emit<S: Serialize + Clone>(&self, event: &str, payload: S) -> serde_json::Result<()>;
    }

    impl Emitter for AppHandle {
        fn emit<S: Serialize + Clone>(&self, event: &str, payload: S) -> serde_json::Result<()> {
            (self.0.on_event)(event, serde_json::to_value(payload)?);
            Ok(())
        }
    }
}
