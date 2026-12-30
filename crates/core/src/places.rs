//! Where Volterine keeps what is the person's and what it can make again: one type names every folder, and nothing
//! else reads where the home folder is.

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::Command;

/// The systems whose folders are known.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum System {
    /// Linux, and anything else with the XDG folders.
    Linux,
    /// Windows.
    Windows,
    /// macOS.
    MacOs,
}

impl System {
    /// The system the program was built for.
    pub fn running() -> System {
        if cfg!(target_os = "windows") {
            System::Windows
        } else if cfg!(target_os = "macos") {
            System::MacOs
        } else {
            System::Linux
        }
    }
}

/// The folders of one person on one system. A folder is none when the environment does not say where it would be.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Places {
    /// Whose rules these are.
    pub system: System,
    /// The home folder.
    pub home: Option<PathBuf>,
    /// Where `settings.json` is.
    pub settings: Option<PathBuf>,
    /// Where the circuits Piperine compiles are kept.
    pub cache: Option<PathBuf>,
    /// Where crash reports are kept.
    pub reports: Option<PathBuf>,
    /// The person's data folder, where the menu entry of Linux goes.
    pub data: Option<PathBuf>,
}

impl Places {
    /// The folders on this machine.
    pub fn here() -> Places {
        Places::of(System::running(), |name| std::env::var_os(name))
    }

    /// The folders of `system` where `variable` answers for the environment.
    pub fn of(system: System, variable: impl Fn(&str) -> Option<OsString>) -> Places {
        // A relative path in a variable is passed over, as the XDG rules say.
        let folder = |name: &str| {
            variable(name)
                .map(PathBuf::from)
                .filter(|path| !path.as_os_str().is_empty())
        };
        let home = folder(if system == System::Windows {
            "USERPROFILE"
        } else {
            "HOME"
        });
        let under_home = |rest: &str| home.as_ref().map(|home| home.join(rest));
        let data = (system == System::Linux)
            .then(|| {
                let named = folder("XDG_DATA_HOME").filter(|path| path.has_root());
                named.or_else(|| under_home(".local/share"))
            })
            .flatten();
        let (settings, cache, reports) = match system {
            System::Linux => {
                let xdg = |name: &str, fallback: &str| {
                    let named = folder(name).filter(|path| path.has_root());
                    named
                        .or_else(|| under_home(fallback))
                        .map(|base| base.join("volterine"))
                };
                (
                    xdg("XDG_CONFIG_HOME", ".config"),
                    xdg("XDG_CACHE_HOME", ".cache").map(|own| own.join("piperine")),
                    xdg("XDG_STATE_HOME", ".local/state").map(|own| own.join("reports")),
                )
            }
            System::Windows => {
                let local = folder("LOCALAPPDATA").map(|base| base.join("Volterine"));
                (
                    folder("APPDATA").map(|base| base.join("Volterine")),
                    local.as_ref().map(|own| own.join("cache")),
                    local.as_ref().map(|own| own.join("reports")),
                )
            }
            System::MacOs => (
                under_home("Library/Application Support/Volterine"),
                under_home("Library/Caches/Volterine"),
                under_home("Library/Logs/Volterine"),
            ),
        };
        Places {
            system,
            home,
            settings,
            cache,
            reports,
            data,
        }
    }

    /// The folder new projects are offered in: `Volterine` in the person's documents, `documents` being what the
    /// desktop says they are; without that, in the home folder on Linux and in `Documents` elsewhere.
    pub fn projects(&self, documents: Option<PathBuf>) -> Option<PathBuf> {
        let home = self.home.as_ref();
        let usual = match self.system {
            System::Linux => home.cloned(),
            System::Windows | System::MacOs => home.map(|home| home.join("Documents")),
        };
        documents.or(usual).map(|base| base.join("Volterine"))
    }

    /// What the desktop of this machine calls the person's documents.
    pub fn documents_asked() -> Option<PathBuf> {
        if System::running() != System::Linux {
            return None;
        }
        let answer = Command::new("xdg-user-dir").arg("DOCUMENTS").output().ok()?;
        let text = String::from_utf8(answer.stdout).ok()?;
        let folder = PathBuf::from(text.trim_end_matches('\n'));
        (answer.status.success() && folder.has_root()).then_some(folder)
    }

    /// The folder of the package the program `program` belongs to: the one `VOLTERINE_HOME` names, else its own or the
    /// one above its `bin`. None for a program built from source, which has no carried `toolchain` there.
    pub fn package(variable: impl Fn(&str) -> Option<OsString>, program: &Path) -> Option<PathBuf> {
        let named = variable("VOLTERINE_HOME").map(PathBuf::from);
        let carries = |folder: &PathBuf| folder.join("toolchain").is_dir();
        match named {
            Some(folder) => Some(folder).filter(carries),
            // The program stands in the package's `bin`, or in the package's folder itself.
            None => program.ancestors().skip(1).take(2).map(Path::to_path_buf).find(carries),
        }
    }

    /// The path `text`, a leading `~` read as the home folder.
    pub fn expanded(&self, text: &str) -> PathBuf {
        match text.strip_prefix('~').zip(self.home.as_ref()) {
            Some((rest, home)) => home.join(rest.trim_start_matches('/')),
            None => PathBuf::from(text),
        }
    }
}
