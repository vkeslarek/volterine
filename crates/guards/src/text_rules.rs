//! What the text and the place of a file show: suppressions, file names, boundaries and parts named in the code.

use std::collections::BTreeSet;

use crate::source_tree::{SourceFile, SourceTree};

/// File names that say nothing of what is in them.
const EMPTY_NAMES: &[&str] = &["util", "utils", "helper", "helpers", "common", "misc", "shared"];

/// Comments that switch a check off in TypeScript or CSS.
const SUPPRESSIONS: &[&str] = &[
    "eslint-disable",
    "@ts-ignore",
    "@ts-expect-error",
    "@ts-nocheck",
    "prettier-ignore",
];

/// A text only some files may hold.
struct Boundary {
    /// Where the rule holds: a path from the root starts with it.
    folder: &'static str,
    /// The text.
    text: &'static str,
    /// The one place inside `folder` that may hold it; empty for none.
    except: &'static str,
}

/// The dependency arrows of `CLAUDE.md`.
const BOUNDARIES: &[Boundary] = &[
    Boundary {
        folder: "crates/core/",
        text: "tauri",
        except: "",
    },
    Boundary {
        folder: "crates/core/",
        text: "tiny_http",
        except: "",
    },
    Boundary {
        folder: "crates/core/src/",
        text: "piperine_",
        except: "crates/core/src/piperine.rs",
    },
    Boundary {
        folder: "ui/src/",
        text: "@tauri-apps",
        except: "ui/src/backend/",
    },
    Boundary {
        folder: "ui/src/model/",
        text: "from \"react",
        except: "",
    },
];

/// The rules read from text.
pub struct TextRules;

impl TextRules {
    /// The findings of `file`, the names of `parts` being those only the catalog may hold.
    pub fn findings(file: &SourceFile, parts: &BTreeSet<String>) -> Vec<String> {
        let mut findings = Vec::new();
        let name = file.path.rsplit('/').next().unwrap_or_default();
        if EMPTY_NAMES.contains(&name.split('.').next().unwrap_or_default()) {
            findings.push(format!("{}: the file name says nothing of its role", file.path));
        }
        for boundary in BOUNDARIES.iter().filter(|boundary| boundary.holds_in(&file.path)) {
            if file.text.contains(boundary.text) {
                findings.push(format!("{}: `{}` may not be here", file.path, boundary.text));
            }
        }
        for suppression in SUPPRESSIONS
            .iter()
            .filter(|text| !file.is_rust() && file.text.contains(**text))
        {
            findings.push(format!("{}: `{suppression}` switches a check off", file.path));
        }
        if !file.is_test() && !file.path.starts_with("crates/guards/") {
            for part in parts.iter().filter(|part| TextRules::names(&file.text, part)) {
                findings.push(format!(
                    "{}: names the part `{part}`: put what differs in the catalog",
                    file.path
                ));
            }
        }
        findings
    }

    /// Whether `text` holds `part` as a string literal.
    fn names(text: &str, part: &str) -> bool {
        ['"', '\'']
            .iter()
            .any(|quote| text.contains(&format!("{quote}{part}{quote}")))
    }

    /// The ids and the models of every part of `catalog/palette/`; none while there is no catalog.
    pub fn parts() -> Result<BTreeSet<String>, Box<dyn std::error::Error>> {
        let folder = SourceTree::root().join("catalog/palette");
        let mut names = BTreeSet::new();
        if !folder.exists() {
            return Ok(names);
        }
        for file in std::fs::read_dir(folder)? {
            let path = file?.path();
            let group: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&path)?)?;
            let parts = group["parts"]
                .as_array()
                .ok_or_else(|| format!("`{}` has no list `parts`", path.display()))?;
            let models = parts.iter().filter_map(|part| part["models"].as_array()).flatten();
            let ids = parts.iter().map(|part| &part["id"]);
            names.extend(ids.chain(models).filter_map(|name| name.as_str()).map(str::to_string));
        }
        Ok(names)
    }
}

impl Boundary {
    /// Whether the rule holds for the file at `path`.
    fn holds_in(&self, path: &str) -> bool {
        path.starts_with(self.folder) && (self.except.is_empty() || !path.starts_with(self.except))
    }
}
