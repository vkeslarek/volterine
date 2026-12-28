//! What Piperine needs on the machine: `rustc` to build a design and `cc` to link it.

use std::ffi::OsString;
use std::path::{Path, PathBuf};

use serde::Serialize;

/// What of the toolchain was found, and where the user's folders are.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Toolchain {
    /// The `rustc` Piperine will use, if one is found.
    pub rustc: Option<PathBuf>,
    /// The C compiler that links, if one is found.
    pub linker: Option<PathBuf>,
    /// What to tell the user before a run; empty when both are there.
    pub advice: Vec<String>,
    /// The home folder.
    pub home: Option<PathBuf>,
}

impl Toolchain {
    /// The `PATH` with `~/.cargo/bin` added when it exists: a program started from the desktop often lacks it.
    pub fn search_path() -> OsString {
        let path = std::env::var_os("PATH").unwrap_or_default();
        let cargo = std::env::var_os("HOME").map(|home| Path::new(&home).join(".cargo/bin"));
        let Some(cargo) = cargo.filter(|cargo| cargo.is_dir()) else {
            return path;
        };
        let folders = std::env::split_paths(&path).chain([cargo]);
        std::env::join_paths(folders).unwrap_or(path)
    }

    /// Looks at this machine.
    pub fn look() -> Toolchain {
        let chosen = std::env::var_os("PIPERINE_RUSTC")
            .filter(|rustc| !rustc.is_empty())
            .map(PathBuf::from);
        Toolchain::look_on(&Toolchain::search_path(), chosen)
    }

    /// Looks for the programs on `search_path`; `chosen` is the `rustc` the environment names.
    pub fn look_on(search_path: &OsString, chosen: Option<PathBuf>) -> Toolchain {
        let find = |program: &str| {
            std::env::split_paths(search_path)
                .map(|folder| folder.join(program))
                .find(|path| path.is_file())
        };
        let rustc = chosen.or_else(|| find("rustc"));
        let linker = find("cc");
        let mut advice = Vec::new();
        if rustc.is_none() {
            advice.push(
                "No `rustc` on PATH. Piperine will download a Rust toolchain of its own on the first run; to use yours, \
                 install Rust (https://rustup.rs)."
                    .to_string(),
            );
        }
        if linker.is_none() {
            advice.push(
                "No `cc` on PATH. Piperine cannot link a design and will refuse to run: install a C compiler \
                 (Debian: `sudo apt install build-essential`)."
                    .to_string(),
            );
        }
        let home = std::env::var_os("HOME").map(PathBuf::from);
        Toolchain {
            rustc,
            linker,
            advice,
            home,
        }
    }
}
