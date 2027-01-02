//! The folder of the package and its archive: the two programs, the compiler kept to what a run uses, the licences,
//! the icon and the note.

use std::path::{Path, PathBuf};
use std::process::Command;

use sha2::{Digest, Sha256};

use crate::bundle::Bundle;
use crate::delivery::Delivery;
use crate::libraries::Library;
use crate::licence::Licence;

/// One archive of the compiler and the sum it must have.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Archive {
    /// The `.tar.gz` on disk.
    pub path: PathBuf,
    /// Its SHA-256.
    pub sha256: String,
}

/// What a package is made of.
#[derive(Debug, Clone, Default)]
pub struct Package {
    /// The version, which names the folder and the archive.
    pub version: String,
    /// The system it is made for.
    pub delivery: Delivery,
    /// The starter, which becomes `volterine` on Linux; Windows has none.
    pub starter: PathBuf,
    /// The window's program.
    pub window: PathBuf,
    /// The icon.
    pub icon: PathBuf,
    /// The note.
    pub readme: PathBuf,
    /// The compiler's archives.
    pub compiler: Vec<Archive>,
    /// Notices copied whole: each file and its place under `licenses/`.
    pub notices: Vec<(PathBuf, String)>,
    /// The libraries built into the programs.
    pub libraries: Vec<Library>,
}

/// What was written.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Written {
    /// The folder.
    pub folder: PathBuf,
    /// The archive.
    pub archive: PathBuf,
    /// The bytes of the archive.
    pub bytes: u64,
}

impl Package {
    /// The notices at the top of an archive.
    const ARCHIVE_NOTICES: [&'static str; 3] = ["COPYRIGHT", "LICENSE-APACHE", "LICENSE-MIT"];

    /// Writes the folder and the archive into `out`, which holds neither yet. Nothing is written when a licence is not
    /// allowed or a sum is wrong.
    pub fn write(&self, out: &Path) -> Result<Written, String> {
        self.check_licences()?;
        for archive in &self.compiler {
            Package::check_sum(archive)?;
        }
        let name = format!("volterine-{}", self.version);
        let folder = out.join(&name);
        Package::make(out)?;
        std::fs::create_dir(&folder).map_err(|error| Package::said(&folder, &error))?;
        if self.delivery == Delivery::Linux {
            Package::copy(&self.starter, &folder.join("volterine"))?;
        }
        Package::copy(&self.window, &folder.join(self.delivery.window()))?;
        let licences = folder.join(self.delivery.licences());
        match self.delivery {
            Delivery::Linux | Delivery::Windows => Package::copy(&self.icon, &folder.join("share/volterine.svg"))?,
            Delivery::MacOs => Bundle::write(&folder.join(self.delivery.content()), &self.version, &self.icon)?,
        }
        Package::copy(&self.readme, &folder.join("README.txt"))?;
        for (notice, place) in &self.notices {
            Package::copy(notice, &licences.join(place))?;
        }
        self.write_libraries(&licences.join("libraries.html"))?;
        self.write_compiler(&folder, &out.join(format!("{name}.unpacked")))?;
        let archive = out.join(self.delivery.archive(&name));
        let mut tar = Package::tar();
        let how = match self.delivery {
            Delivery::Linux => "-cJf",
            Delivery::MacOs => "-czf",
            // By the archive's name: a `.zip`.
            Delivery::Windows => "-acf",
        };
        tar.arg("-C").arg(out).arg(how).arg(&archive).arg(&name);
        Package::run(tar.env("XZ_OPT", "-T0").env("COPYFILE_DISABLE", "1"))?;
        let found = std::fs::metadata(&archive).map_err(|error| Package::said(&archive, &error))?;
        Ok(Written {
            folder,
            archive,
            bytes: found.len(),
        })
    }

    /// Refuses the first library whose licence is not allowed, by name.
    fn check_licences(&self) -> Result<(), String> {
        match self
            .libraries
            .iter()
            .find(|library| !Licence::allowed(&library.licence))
        {
            Some(library) => Err(format!(
                "{} is under `{}`, which is not in the list of allowed licences",
                library.name, library.licence
            )),
            None => Ok(()),
        }
    }

    /// Refuses an archive whose bytes are not those of its sum.
    pub fn check_sum(archive: &Archive) -> Result<(), String> {
        let mut file = std::fs::File::open(&archive.path).map_err(|error| Package::said(&archive.path, &error))?;
        let mut hasher = Sha256::new();
        std::io::copy(&mut file, &mut hasher).map_err(|error| Package::said(&archive.path, &error))?;
        let found: String = hasher.finalize().iter().map(|byte| format!("{byte:02x}")).collect();
        if found == archive.sha256 {
            return Ok(());
        }
        Err(format!(
            "`{}` has the sum {found} and not {}: it is not the archive Piperine pins",
            archive.path.display(),
            archive.sha256
        ))
    }

    /// Unpacks each archive aside, takes what a run uses into `toolchain/` and its notices into `licenses/rust/`.
    fn write_compiler(&self, folder: &Path, aside: &Path) -> Result<(), String> {
        for archive in &self.compiler {
            let _removed = std::fs::remove_dir_all(aside);
            Package::make(aside)?;
            let mut tar = Package::tar();
            tar.arg("-C").arg(aside).arg("-xzf").arg(&archive.path);
            Package::run(tar.arg("--strip-components=1"))?;
            let notices = folder.join(self.delivery.licences()).join("rust");
            let toolchain = folder.join(self.delivery.content()).join("toolchain");
            for notice in Package::ARCHIVE_NOTICES {
                Package::copy_there(&aside.join(notice), &notices.join(notice))?;
            }
            let entries = std::fs::read_dir(aside).map_err(|error| Package::said(aside, &error))?;
            for component in entries.filter_map(Result::ok).map(|entry| entry.path()) {
                if component.is_dir() {
                    for kept in self.delivery.kept() {
                        Package::copy_there(&component.join(kept), &toolchain.join(kept))?;
                    }
                    Package::copy_there(&component.join("share/doc/rust"), &notices)?;
                }
            }
        }
        for dropped in self.delivery.dropped() {
            let path = folder.join(self.delivery.content()).join("toolchain").join(dropped);
            if path.is_dir() {
                std::fs::remove_dir_all(&path).map_err(|error| Package::said(&path, &error))?;
            } else if path.is_file() {
                std::fs::remove_file(&path).map_err(|error| Package::said(&path, &error))?;
            }
        }
        std::fs::remove_dir_all(aside).map_err(|error| Package::said(aside, &error))
    }

    /// The system's `tar`. Windows has one of its own that writes a `.zip`; a shell there may hold another, which does
    /// not.
    fn tar() -> Command {
        match std::env::var_os("SystemRoot").filter(|_| cfg!(windows)) {
            Some(root) => Command::new(PathBuf::from(root).join("System32").join("tar.exe")),
            None => Command::new("tar"),
        }
    }

    /// Writes the page that lists the libraries, each with its texts.
    fn write_libraries(&self, path: &Path) -> Result<(), String> {
        let escaped = |text: &str| text.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;");
        let mut page = String::from(
            "<!doctype html>\n<meta charset=\"utf-8\">\n<title>Libraries built into Volterine</title>\n\
             <h1>Libraries built into Volterine</h1>\n",
        );
        for library in &self.libraries {
            page.push_str(&format!(
                "<h2>{} ({})</h2>\n",
                escaped(&library.name),
                escaped(&library.licence)
            ));
            for text in &library.texts {
                page.push_str(&format!("<pre>{}</pre>\n", escaped(text)));
            }
        }
        Package::make(path.parent().unwrap_or(path))?;
        std::fs::write(path, page).map_err(|error| Package::said(path, &error))
    }

    /// Copies the file or the folder `from`, when there is one, onto `to`.
    fn copy_there(from: &Path, to: &Path) -> Result<(), String> {
        if from.is_file() {
            return Package::copy(from, to);
        }
        if !from.is_dir() {
            return Ok(());
        }
        let entries = std::fs::read_dir(from).map_err(|error| Package::said(from, &error))?;
        for entry in entries.filter_map(Result::ok) {
            Package::copy_there(&entry.path(), &to.join(entry.file_name()))?;
        }
        Ok(())
    }

    /// Copies the file `from`, with its permissions, to `to`.
    fn copy(from: &Path, to: &Path) -> Result<(), String> {
        Package::make(to.parent().unwrap_or(to))?;
        std::fs::copy(from, to)
            .map(|_| ())
            .map_err(|error| Package::said(from, &error))
    }

    /// Makes `folder` and those above it.
    fn make(folder: &Path) -> Result<(), String> {
        std::fs::create_dir_all(folder).map_err(|error| Package::said(folder, &error))
    }

    /// Runs `command`, which must end well.
    pub fn run(command: &mut Command) -> Result<(), String> {
        let status = command.status().map_err(|error| format!("{command:?}: {error}"))?;
        status
            .success()
            .then_some(())
            .ok_or_else(|| format!("{command:?}: {status}"))
    }

    /// The refusal of a file.
    fn said(path: &Path, error: &std::io::Error) -> String {
        format!("`{}`: {error}", path.display())
    }
}
