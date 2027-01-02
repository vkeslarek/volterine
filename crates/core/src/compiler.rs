//! Which `rustc` builds the circuits: the one that came in the package, or the machine's when Settings says so.

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::Command;

use serde::{Deserialize, Serialize};

use crate::host::linking::Linking;
use crate::places::Places;
use crate::toolchain::Toolchain;

/// The compiler a person chose, of a package that carries one.
#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum CompilerChoice {
    /// The one that came with Volterine.
    #[default]
    Carried,
    /// The one on this machine.
    Machine,
}

/// Whether the machine's compiler can be chosen.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Choosable {
    /// Whether this program came in a package: built from source there is only the machine's.
    pub packaged: bool,
    /// Why the machine's compiler cannot be chosen; none when it can.
    pub refusal: Option<String>,
}

/// The compilers of this installation.
#[derive(Debug, Clone)]
pub struct Compilers {
    /// The folder of the package, none for a program built from source.
    package: Option<PathBuf>,
    /// Where the machine's programs are looked for.
    search_path: OsString,
    /// The `rustc` the environment names.
    named: Option<PathBuf>,
}

impl Compilers {
    /// The variable that names the compiler to Piperine.
    const RUSTC: &'static str = "PIPERINE_RUSTC";
    /// The variable that names the linker to Piperine.
    const LINKER: &'static str = "PIPERINE_LINKER";

    /// The compilers of this program on this machine.
    pub fn here() -> Compilers {
        let package = std::env::current_exe()
            .ok()
            .and_then(|program| Places::package(|name| std::env::var_os(name), &program));
        let named = std::env::var_os(Compilers::RUSTC).filter(|rustc| !rustc.is_empty());
        Compilers::of(package, Toolchain::search_path(), named.map(PathBuf::from))
    }

    /// The compilers of the package in `package`, with the machine's looked for on `search_path`.
    pub fn of(package: Option<PathBuf>, search_path: OsString, named: Option<PathBuf>) -> Compilers {
        Compilers {
            package,
            search_path,
            named,
        }
    }

    /// Whether this program came in a package.
    pub fn packaged(&self) -> bool {
        self.package.is_some()
    }

    /// Whether the machine's compiler can be chosen. Where a package links with the compiler's own linker whichever is
    /// chosen, the machine's has to carry one.
    pub fn choosable(&self) -> Choosable {
        Choosable {
            packaged: self.packaged(),
            refusal: self.machine().err(),
        }
    }

    /// The `rustc` that `choice` builds with; none for a program built from source, where Piperine chooses. A machine's
    /// compiler that cannot be used gives way to the carried one: a package never has Piperine look for another.
    pub fn rustc(&self, choice: CompilerChoice) -> Option<PathBuf> {
        let program = format!("rustc{}", std::env::consts::EXE_SUFFIX);
        let carried = self.package.as_ref()?.join("toolchain").join("bin").join(program);
        match choice {
            CompilerChoice::Carried => Some(carried),
            CompilerChoice::Machine => Some(self.machine().unwrap_or(carried)),
        }
    }

    /// What the environment of a run's process holds besides the person's: nothing when built from source.
    pub fn environment(&self, choice: CompilerChoice) -> Vec<(&'static str, String)> {
        self.rustc(choice).map_or_else(Vec::new, |rustc| {
            let mut environment = vec![(Compilers::RUSTC, rustc.to_string_lossy().into_owned())];
            environment.extend(Linking::PACKAGED_SETTING.map(|linker| (Compilers::LINKER, linker.to_string())));
            environment
        })
    }

    /// What a person of a package is told where Piperine says `message`, which may advise a developer to install a
    /// compiler or to set a variable. Built from source it is Piperine's own.
    pub fn told(&self, message: String) -> String {
        if !self.packaged() {
            return message;
        }
        if let Some(said) = Linking::missing_tools(&message) {
            return said;
        }
        if message.contains("needs `rustc` and none was found") {
            return "The compiler Volterine was to use does not run. Choose \"the one that came with Volterine\" in \
                    Settings, or unpack the package again."
                .to_string();
        }
        let own = "`PIPERINE_LINKER=own`: the compiler's own linker cannot be used";
        message.replace(own, "the linker that came with Volterine cannot be used")
    }

    /// The machine's `rustc`, or why it cannot be chosen.
    fn machine(&self) -> Result<PathBuf, String> {
        let found = self
            .named
            .clone()
            .or_else(|| Toolchain::find(&self.search_path, "rustc"));
        let rustc = found.ok_or_else(|| "there is no `rustc` on this machine".to_string())?;
        if Linking::PACKAGED_SETTING.is_none() || Compilers::carries_linker(&rustc) {
            Ok(rustc)
        } else {
            Err(format!("`{}` carries no linker of its own", rustc.display()))
        }
    }

    /// Whether the compiler `rustc` has `rust-lld` in its own folder.
    pub fn carries_linker(rustc: &Path) -> bool {
        let answer = Command::new(rustc).args(["--print", "sysroot"]).output();
        let sysroot = answer.ok().filter(|answer| answer.status.success());
        sysroot.is_some_and(|answer| {
            let text = String::from_utf8_lossy(&answer.stdout);
            let system = if cfg!(windows) {
                "pc-windows-gnullvm"
            } else {
                "unknown-linux-gnu"
            };
            let target = format!("{}-{system}", std::env::consts::ARCH);
            let folder = Path::new(text.trim()).join("lib/rustlib").join(target);
            let linker = format!("rust-lld{}", std::env::consts::EXE_SUFFIX);
            folder.join("bin").join(linker).is_file()
        })
    }
}
