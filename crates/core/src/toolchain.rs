//! What Piperine needs on the machine to build a design: `rustc`, and `cc` or a `rustc` that carries its own linker.

use std::ffi::OsString;
use std::path::PathBuf;

use serde::Serialize;

use crate::compiler::Compilers;
use crate::places::Places;

/// What of the toolchain was found.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Toolchain {
    /// The `rustc` Piperine will use, if one is found.
    pub rustc: Option<PathBuf>,
    /// The C compiler that links, if one is found.
    pub linker: Option<PathBuf>,
    /// What to tell the user before a run; empty when both are there.
    pub advice: Vec<String>,
}

impl Toolchain {
    /// The `PATH` with `~/.cargo/bin` added when it exists: a program started from the desktop often lacks it.
    pub fn search_path() -> OsString {
        let path = std::env::var_os("PATH").unwrap_or_default();
        let cargo = Places::here().home.map(|home| home.join(".cargo/bin"));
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

    /// The program `program` on `search_path`.
    pub fn find(search_path: &OsString, program: &str) -> Option<PathBuf> {
        std::env::split_paths(search_path)
            .map(|folder| folder.join(format!("{program}{}", std::env::consts::EXE_SUFFIX)))
            .find(|path| path.is_file())
    }

    /// What a package has: the compiler `rustc` it is to build with, which links by itself. Its advice never asks for
    /// anything to be installed.
    pub fn carried(rustc: PathBuf) -> Toolchain {
        let advice = if rustc.is_file() {
            Vec::new()
        } else {
            vec!["The compiler that came with Volterine is not there: unpack the package again.".to_string()]
        };
        Toolchain {
            rustc: Some(rustc).filter(|rustc| rustc.is_file()),
            linker: None,
            advice,
        }
    }

    /// Looks for the programs on `search_path`; `chosen` is the `rustc` the environment names.
    pub fn look_on(search_path: &OsString, chosen: Option<PathBuf>) -> Toolchain {
        let rustc = chosen.or_else(|| Toolchain::find(search_path, "rustc"));
        let linker = Toolchain::find(search_path, "cc");
        let mut advice = Vec::new();
        if rustc.is_none() {
            advice.push(
                "No `rustc` on PATH. Piperine will download a Rust toolchain of its own on the first run; to use yours, \
                 install Rust (https://rustup.rs)."
                    .to_string(),
            );
        }
        if linker.is_none() && !rustc.as_deref().is_some_and(Compilers::carries_linker) {
            advice.push(
                "No `cc` on PATH and no `rustc` with a linker of its own: install a C compiler (Debian: `sudo apt \
                 install build-essential`)."
                    .to_string(),
            );
        }
        Toolchain { rustc, linker, advice }
    }
}
