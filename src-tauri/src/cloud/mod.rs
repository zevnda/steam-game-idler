//! Steam Game Idler Cloud: the automation running on our server, with the app as its remote control. The server holds
//! the truth. This only asks it, tells it what the user wants, and never decides anything about who may use it.
//!
//! Nothing about the user is sent before they press a button that says so. Steam Sign-in only.

mod client;
pub mod commands;
pub mod live;
pub mod sign_in;
