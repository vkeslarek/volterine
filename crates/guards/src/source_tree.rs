//! The source files of the repository.

use std::path::{Path, PathBuf};

/// One source file: its path from the root of the repository, and its text.
#[derive(Debug, Clone)]
pub struct SourceFile {
    /// The path, with `/` between its parts.
    pub path: String,
    /// The whole text.
    pub text: String,
}

impl SourceFile {
    /// A file that is not on disk, for the tests of the rules themselves.
    pub fn written(path: &str, text: &str) -> SourceFile {
        SourceFile {
            path: path.to_string(),
            text: text.to_string(),
        }
    }

    /// Whether the file is Rust.
    pub fn is_rust(&self) -> bool {
        self.path.ends_with(".rs")
    }

    /// Whether the file is a test: under a `tests` folder, or a `.test.ts` file.
    pub fn is_test(&self) -> bool {
        self.path.contains("/tests/") || self.path.contains(".test.")
    }
}

/// The repository as its source files.
#[derive(Debug, Clone, Default)]
pub struct SourceTree {
    /// Every `.rs`, `.ts`, `.tsx` and `.css` file under `crates` and `ui`, and every `Cargo.toml` of a crate.
    pub files: Vec<SourceFile>,
}

impl SourceTree {
    /// The root of the repository.
    pub fn root() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
    }

    /// Reads the repository.
    pub fn read() -> std::io::Result<SourceTree> {
        let mut tree = SourceTree::default();
        for folder in ["crates", "ui"] {
            tree.add_folder(&SourceTree::root(), Path::new(folder))?;
        }
        tree.files.sort_by(|left, right| left.path.cmp(&right.path));
        Ok(tree)
    }

    /// Adds the source files under `folder`, a path from `root`; built and downloaded folders are passed over.
    fn add_folder(&mut self, root: &Path, folder: &Path) -> std::io::Result<()> {
        for entry in std::fs::read_dir(root.join(folder))? {
            let entry = entry?;
            let path = folder.join(entry.file_name());
            let name = entry.file_name().to_string_lossy().into_owned();
            if entry.file_type()?.is_dir() {
                if !["node_modules", "dist", "target", "gen"].contains(&name.as_str()) {
                    self.add_folder(root, &path)?;
                }
            } else if name == "Cargo.toml" || [".rs", ".ts", ".tsx", ".css"].iter().any(|end| name.ends_with(end)) {
                let text = std::fs::read_to_string(root.join(&path))?;
                self.files.push(SourceFile {
                    path: path.to_string_lossy().replace('\\', "/"),
                    text,
                });
            }
        }
        Ok(())
    }
}
