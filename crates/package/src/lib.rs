//! The packager: the folder a person downloads, and its archive (RL-01, RL-22).
//!
//! - [`bundle`]: what makes a folder an application of macOS.
//! - [`delivery`]: what differs between the systems.
//! - [`licence`]: which licences may be given on.
//! - [`libraries`]: the Rust and JavaScript libraries built into the program, with their texts.
//! - [`package`]: the folder and the archive.

pub mod bundle;
pub mod delivery;
pub mod libraries;
pub mod licence;
pub mod package;
