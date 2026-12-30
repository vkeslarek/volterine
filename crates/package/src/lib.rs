//! The packager: the folder a person downloads, and its archive (RL-01, RL-22).
//!
//! - [`licence`]: which licences may be given on.
//! - [`libraries`]: the Rust and JavaScript libraries built into the program, with their texts.
//! - [`package`]: the folder and the archive.

pub mod libraries;
pub mod licence;
pub mod package;
