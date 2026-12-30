//! Builds the core again when a file of the catalog changes (the macro that takes the folder in does not say so), and
//! tells it which version and commit of Piperine it is built with.

/// The lockfile of the workspace.
struct Lockfile;

impl Lockfile {
    /// Its path from the core's folder.
    const PATH: &'static str = "../../Cargo.lock";

    /// The commit the lockfile holds Piperine at.
    fn piperine_commit(text: &str) -> Option<&str> {
        let source = text
            .lines()
            .find(|line| line.starts_with("source = \"git+") && line.contains("/piperine"))?;
        source.rsplit_once('#')?.1.strip_suffix('"')
    }

    /// The version of Piperine the lockfile holds.
    fn piperine_version(text: &str) -> Option<&str> {
        let mut lines = text.lines().skip_while(|line| *line != "name = \"piperine-api\"");
        lines.nth(1)?.strip_prefix("version = \"")?.strip_suffix('"')
    }
}

/// Names what the build depends on, and the commit.
fn main() {
    println!("cargo::rerun-if-changed=../../catalog");
    println!("cargo::rerun-if-changed={}", Lockfile::PATH);
    let text = std::fs::read_to_string(Lockfile::PATH).unwrap_or_default();
    match Lockfile::piperine_commit(&text) {
        Some(commit) => println!("cargo::rustc-env=VOLTERINE_PIPERINE_COMMIT={commit}"),
        None => println!("cargo::error=Cargo.lock names no commit of Piperine"),
    }
    match Lockfile::piperine_version(&text) {
        Some(version) => println!("cargo::rustc-env=VOLTERINE_PIPERINE_VERSION={version}"),
        None => println!("cargo::error=Cargo.lock names no version of Piperine"),
    }
}
