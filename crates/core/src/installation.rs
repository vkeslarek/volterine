//! What this installation is made of and what it keeps on the machine: the folders with their sizes, the versions, and
//! the page of the releases. Nothing here asks the network for anything.

use std::path::{Path, PathBuf};
use std::process::Command;

use serde::Serialize;

use crate::places::{Places, System};
use crate::refusal::Refusal;

/// One folder Volterine writes in.
#[derive(Debug, Clone, Serialize)]
pub struct Folder {
    /// What it holds.
    pub name: &'static str,
    /// Where it is.
    pub path: PathBuf,
    /// The bytes of the files in it.
    pub bytes: u64,
}

impl Folder {
    /// The folders of `places`, with `projects` the one new projects are offered in.
    pub fn all(places: &Places, projects: Option<PathBuf>) -> Vec<Folder> {
        let folders = [
            ("Projects", projects),
            ("Settings", places.settings.clone()),
            ("Compiled circuits (the cache)", places.cache.clone()),
            ("Crash reports", places.reports.clone()),
        ];
        folders
            .into_iter()
            .filter_map(|(name, path)| {
                path.map(|path| Folder {
                    name,
                    bytes: Folder::size(&path),
                    path,
                })
            })
            .collect()
    }

    /// The bytes of the files under `folder`; links are not followed, and what cannot be read counts nothing.
    fn size(folder: &Path) -> u64 {
        let entries = std::fs::read_dir(folder).into_iter().flatten().filter_map(Result::ok);
        entries
            .map(|entry| match entry.metadata() {
                Ok(found) if found.is_dir() => Folder::size(&entry.path()),
                Ok(found) => found.len(),
                Err(_) => 0,
            })
            .sum()
    }

    /// Removes the compiled circuits of `places`; the next run of each builds it again.
    pub fn empty_cache(places: &Places) -> Result<(), Refusal> {
        let cache = places.cache.as_ref();
        let cache = cache.ok_or_else(|| Refusal::new("no home folder: there is no cache"))?;
        match std::fs::remove_dir_all(cache) {
            // Windows removes no library that is loaded, and one this window has loaded stays so until it ends.
            Err(error) if cfg!(windows) && error.kind() == std::io::ErrorKind::PermissionDenied => Err(Refusal::new(
                "Some compiled circuits are in use. Close Volterine, open it again and empty the cache then.",
            )),
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(Refusal::file(cache, &error)),
            _ => Ok(()),
        }
    }
}

/// The versions of what this program is made of.
#[derive(Debug, Clone, Serialize)]
pub struct About {
    /// Volterine's.
    pub version: &'static str,
    /// The version of Piperine built in.
    pub simulator: &'static str,
    /// Its commit.
    pub piperine: &'static str,
    /// The compiler that builds circuits, as it names itself; none when none is found.
    pub compiler: Option<String>,
    /// The page of the releases.
    pub releases: &'static str,
}

impl About {
    /// Where new versions are published.
    const RELEASES: &'static str = "https://github.com/vkeslarek/volterine/releases";

    /// This program on this machine, which builds circuits with `rustc`.
    pub fn of(rustc: Option<PathBuf>) -> About {
        let compiler = rustc.and_then(|rustc| {
            let answer = Command::new(rustc).arg("--version").output().ok()?;
            let text = String::from_utf8(answer.stdout).ok()?;
            answer.status.success().then(|| text.trim().to_string())
        });
        About {
            version: env!("CARGO_PKG_VERSION"),
            simulator: env!("VOLTERINE_PIPERINE_VERSION"),
            piperine: env!("VOLTERINE_PIPERINE_COMMIT"),
            compiler,
            releases: About::RELEASES,
        }
    }

    /// Has the system's browser open the page of the releases.
    pub fn open_releases() -> Result<(), Refusal> {
        let opener = match System::running() {
            System::Linux => "xdg-open",
            System::Windows => "explorer",
            System::MacOs => "open",
        };
        let mut opened = Command::new(opener)
            .arg(About::RELEASES)
            .spawn()
            .map_err(|error| Refusal::new(format!("`{opener}` did not start: {error}")))?;
        // The browser outlives the opener, which is waited for so that it leaves no dead process.
        std::thread::spawn(move || opened.wait());
        Ok(())
    }
}
