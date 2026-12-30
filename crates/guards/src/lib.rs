//! The rules of `CLAUDE.md` that no linter sees, each a method that lists its findings.
//!
//! - [`source_tree`]: the source files of the repository.
//! - [`rust_rules`]: free functions, macros, suppressions and abbreviated names in Rust.
//! - [`version_rules`]: the version written once.
//! - [`style_rules`]: the scale of the stylesheet.
//! - [`text_rules`]: suppressions in TypeScript, file names, the boundaries, and parts named in the code.

pub mod rust_rules;
pub mod source_tree;
pub mod style_rules;
pub mod text_rules;
pub mod version_rules;
