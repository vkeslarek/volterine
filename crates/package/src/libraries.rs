//! The libraries built into the program, read from the two lockfiles' own tools, and the page that lists them.

use crate::delivery::Delivery;
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::process::Command;

use serde_json::Value;

/// One library and what its licence asks to travel with it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Library {
    /// Its name and version.
    pub name: String,
    /// The licence expression it declares.
    pub licence: String,
    /// The texts of its licence files; the standard text when it brings none.
    pub texts: Vec<String>,
}

/// Gathers the libraries of one tree of the repository.
pub struct Libraries {
    /// The root of the repository.
    root: PathBuf,
    /// The system the programs are built for.
    delivery: Delivery,
}

impl Libraries {
    /// The programs of the package, whose dependencies are built into it; the starter is Linux's alone.
    const PROGRAMS: [&'static str; 2] = ["volterine", "volterine-starter"];

    /// The libraries of the repository at `root`, of the programs built for `delivery`.
    pub fn of(root: &Path, delivery: Delivery) -> Libraries {
        Libraries {
            root: root.to_path_buf(),
            delivery,
        }
    }

    /// The Rust and the JavaScript libraries, by name.
    pub fn all(&self) -> Result<Vec<Library>, String> {
        let mut libraries = self.crates()?;
        libraries.extend(self.pages()?);
        libraries.sort_by(|left, right| left.name.cmp(&right.name));
        Ok(libraries)
    }

    /// The text of Piperine's licence, which its crates do not declare, from the pinned source.
    pub fn piperine_licence(&self) -> Result<String, String> {
        let metadata = self.metadata()?;
        let manifest = metadata["packages"]
            .as_array()
            .into_iter()
            .flatten()
            .find(|package| package["name"] == "piperine-api")
            .and_then(|package| package["manifest_path"].as_str())
            .ok_or("Piperine is not in the build")?;
        let found = Path::new(manifest)
            .ancestors()
            .map(|folder| folder.join("LICENSE"))
            .find(|path| path.is_file())
            .ok_or("Piperine's source holds no LICENSE")?;
        std::fs::read_to_string(&found).map_err(|error| format!("`{}`: {error}", found.display()))
    }

    /// What Cargo knows of the build for the system.
    fn metadata(&self) -> Result<Value, String> {
        let answer = Command::new("cargo")
            .args(["metadata", "--locked", "--format-version", "1"])
            .args(["--filter-platform", self.delivery.target()])
            .current_dir(&self.root)
            .output()
            .map_err(|error| format!("`cargo metadata` did not start: {error}"))?;
        if !answer.status.success() {
            return Err(String::from_utf8_lossy(&answer.stderr).into_owned());
        }
        serde_json::from_slice(&answer.stdout).map_err(|error| error.to_string())
    }

    /// The crates the programs are built from, but for Volterine's own.
    fn crates(&self) -> Result<Vec<Library>, String> {
        let metadata = self.metadata()?;
        let list = |value: &Value| value.as_array().cloned().unwrap_or_default();
        let packages: BTreeMap<String, Value> = list(&metadata["packages"])
            .into_iter()
            .map(|package| (Libraries::text(&package["id"]), package))
            .collect();
        let needs: BTreeMap<String, Vec<String>> = list(&metadata["resolve"]["nodes"])
            .iter()
            .map(|node| {
                let normal = list(&node["deps"])
                    .into_iter()
                    .filter(|need| list(&need["dep_kinds"]).iter().any(|kind| kind["kind"].is_null()))
                    .map(|need| Libraries::text(&need["pkg"]))
                    .collect();
                (Libraries::text(&node["id"]), normal)
            })
            .collect();
        let mut waiting: Vec<String> = packages
            .iter()
            .filter(|(_, package)| {
                let programs = match self.delivery {
                    Delivery::Linux => &Libraries::PROGRAMS[..],
                    Delivery::Windows | Delivery::MacOs => &Libraries::PROGRAMS[..1],
                };
                programs.iter().any(|program| package["name"] == *program)
            })
            .map(|(id, _)| id.clone())
            .collect();
        let mut seen = BTreeSet::new();
        while let Some(id) = waiting.pop() {
            if seen.insert(id.clone()) {
                waiting.extend(needs.get(&id).into_iter().flatten().cloned());
            }
        }
        seen.iter()
            .filter_map(|id| packages.get(id))
            .filter(|package| !Libraries::text(&package["name"]).starts_with("volterine"))
            .map(|package| self.one_crate(package))
            .collect()
    }

    /// The library of one package of Cargo.
    fn one_crate(&self, package: &Value) -> Result<Library, String> {
        let name = Libraries::text(&package["name"]);
        let manifest = Libraries::text(&package["manifest_path"]);
        let folder = Path::new(&manifest).parent().ok_or("a manifest with no folder")?;
        let name_and_version = format!("{name} {}", Libraries::text(&package["version"]));
        if name.starts_with("piperine-") && package["license"].is_null() {
            return Ok(Library {
                name: name_and_version,
                licence: "MIT".to_string(),
                texts: vec!["The licence of Piperine: piperine/LICENSE.".to_string()],
            });
        }
        let licence = Libraries::text(&package["license"]);
        let authors: Vec<String> = package["authors"]
            .as_array()
            .into_iter()
            .flatten()
            .map(Libraries::text)
            .collect();
        self.library(name_and_version, licence, folder, &authors.join(", "))
    }

    /// The JavaScript packages the page is built from.
    fn pages(&self) -> Result<Vec<Library>, String> {
        let path = self.root.join("ui/package-lock.json");
        let text = std::fs::read_to_string(&path).map_err(|error| format!("`{}`: {error}", path.display()))?;
        let lock: Value = serde_json::from_str(&text).map_err(|error| error.to_string())?;
        let packages = lock["packages"].as_object().ok_or("the lockfile lists no packages")?;
        packages
            .iter()
            .filter(|(at, package)| !at.is_empty() && package["dev"] != true)
            .map(|(at, package)| {
                let name = at.rsplit("node_modules/").next().unwrap_or(at);
                let name = format!("{name} {}", Libraries::text(&package["version"]));
                let folder = self.root.join("ui").join(at);
                self.library(name, Libraries::text(&package["license"]), &folder, "its authors")
            })
            .collect()
    }

    /// The library in `folder`, with the texts of its licence files, else the standard text of its licence.
    fn library(&self, name: String, licence: String, folder: &Path, authors: &str) -> Result<Library, String> {
        let mut texts = Libraries::notices(folder)?;
        if texts.is_empty() {
            texts.push(format!("Authors: {authors}\n\n{}", self.standard(&name, &licence)?));
        }
        Ok(Library { name, licence, texts })
    }

    /// The texts of the licence files of `folder`, and after them those of the sources of others it carries in folders
    /// of its own, each under its path: a crate such as `libgit2-sys` declares its own licence alone.
    pub fn notices(folder: &Path) -> Result<Vec<String>, String> {
        let read = |path: &Path| {
            let bytes = std::fs::read(path).map_err(|error| format!("`{}`: {error}", path.display()))?;
            Ok(String::from_utf8_lossy(&bytes).into_owned())
        };
        let mut files = Vec::new();
        let mut carried = Vec::new();
        let mut waiting = vec![folder.to_path_buf()];
        while let Some(at) = waiting.pop() {
            let entries = std::fs::read_dir(&at).map_err(|error| format!("`{}`: {error}", at.display()))?;
            for path in entries.filter_map(Result::ok).map(|entry| entry.path()) {
                if path.is_dir() && !path.is_symlink() && !path.ends_with("node_modules") {
                    waiting.push(path);
                } else if Libraries::is_notice(&path) {
                    let place = if at == folder { &mut files } else { &mut carried };
                    place.push(path);
                }
            }
        }
        files.sort();
        carried.sort();
        let own = files.iter().map(|file| read(file));
        let others = carried.iter().map(|file| {
            let place = file.strip_prefix(folder).unwrap_or(file);
            Ok(format!("{}\n\n{}", place.display(), read(file)?))
        });
        own.chain(others).collect()
    }

    /// The standard text of one of the licences `licence` names.
    fn standard(&self, name: &str, licence: &str) -> Result<String, String> {
        let folder = self.root.join("packaging/licenses");
        licence
            .split([' ', '/', '(', ')'])
            .find_map(|word| std::fs::read_to_string(folder.join(format!("{word}.txt"))).ok())
            .ok_or_else(|| format!("{name} brings no licence file and there is no standard text for `{licence}`"))
    }

    /// Whether `path` is a file a licence asks to travel.
    fn is_notice(path: &Path) -> bool {
        let name = path.file_name().and_then(|name| name.to_str()).unwrap_or_default();
        let upper = name.to_uppercase();
        let starts = ["LICENSE", "LICENCE", "COPYING", "COPYRIGHT", "NOTICE", "UNLICENSE"];
        path.is_file() && starts.iter().any(|start| upper.starts_with(start))
    }

    /// The text of a JSON value, empty when it is none.
    fn text(value: &Value) -> String {
        value.as_str().unwrap_or_default().to_string()
    }
}
