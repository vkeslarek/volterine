//! The version is written once, in `[workspace.package]` of the root `Cargo.toml`: every other place takes it from
//! there or agrees with it.

use serde_json::Value;

use crate::source_tree::{SourceFile, SourceTree};

/// The files that may say a version, besides the manifests of the crates.
const PLACES: &[&str] = &[
    "Cargo.toml",
    "crates/desktop/tauri.conf.json",
    "ui/package.json",
    "ui/package-lock.json",
];

/// The rules of the one version.
pub struct VersionRules;

impl VersionRules {
    /// The places of a version in the repository: `PLACES` and the manifests among the files of `tree`.
    pub fn places(tree: &SourceTree) -> std::io::Result<Vec<SourceFile>> {
        let mut places: Vec<SourceFile> = tree
            .files
            .iter()
            .filter(|file| file.path.ends_with("/Cargo.toml"))
            .cloned()
            .collect();
        for path in PLACES {
            let text = std::fs::read_to_string(SourceTree::root().join(path))?;
            places.push(SourceFile::written(path, &text));
        }
        Ok(places)
    }

    /// The places of `files` that say a second version, or none where one must be taken from the workspace.
    pub fn findings(files: &[SourceFile]) -> Vec<String> {
        let root = files.iter().find(|file| file.path == "Cargo.toml");
        let Some(version) = root.and_then(|file| Self::written_in(file, "[workspace.package]")) else {
            return vec!["Cargo.toml: `[workspace.package]` writes no version".to_string()];
        };
        files.iter().filter_map(|file| Self::finding(file, &version)).collect()
    }

    /// What is wrong with the one place `file`, the workspace's version being `version`.
    fn finding(file: &SourceFile, version: &str) -> Option<String> {
        let wrong = match file.path.as_str() {
            "Cargo.toml" => None,
            "crates/desktop/tauri.conf.json" => Self::json(file, "/version").map(|_| "writes a version of its own"),
            "ui/package.json" => Self::differs(file, "/version", version),
            "ui/package-lock.json" => {
                Self::differs(file, "/version", version).or_else(|| Self::differs(file, "/packages//version", version))
            }
            _ => (!file.text.lines().any(|line| line.trim() == "version.workspace = true"))
                .then_some("does not take the workspace's version"),
        };
        wrong.map(|wrong| format!("{}: {wrong}", file.path))
    }

    /// The text of `file` at `pointer`, when it is JSON with a text there.
    fn json(file: &SourceFile, pointer: &str) -> Option<String> {
        let value: Value = serde_json::from_str(&file.text).ok()?;
        value.pointer(pointer)?.as_str().map(str::to_string)
    }

    /// What is wrong when `file` does not say `version` at `pointer`.
    fn differs(file: &SourceFile, pointer: &str, version: &str) -> Option<&'static str> {
        (Self::json(file, pointer).as_deref() != Some(version)).then_some("does not say the workspace's version")
    }

    /// The version a manifest writes under the table `table`.
    fn written_in(file: &SourceFile, table: &str) -> Option<String> {
        file.text
            .lines()
            .map(str::trim)
            .skip_while(|line| *line != table)
            .skip(1)
            .take_while(|line| !line.starts_with('['))
            .find_map(|line| line.strip_prefix("version = \""))
            .and_then(|rest| rest.split('"').next())
            .map(str::to_string)
    }
}
