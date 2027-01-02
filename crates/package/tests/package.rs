//! The package on a made-up compiler of a few bytes: what it holds and no more, a wrong sum, a licence not allowed.

#![cfg(test)]

use std::path::{Path, PathBuf};
use std::process::Command;

use sha2::{Digest, Sha256};
use volterine_package::delivery::Delivery;
use volterine_package::libraries::{Libraries, Library};
use volterine_package::licence::Licence;
use volterine_package::package::{Archive, Package};

/// A tree of made-up files.
struct Tree(PathBuf);

impl Tree {
    fn file(&self, path: &str) -> PathBuf {
        let path = self.0.join(path);
        std::fs::create_dir_all(path.parent().expect("a folder")).expect("made");
        std::fs::write(&path, "x").expect("written");
        path
    }

    /// The files under `folder`, each from it.
    fn listed(folder: &Path, under: &Path, found: &mut Vec<String>) {
        for entry in std::fs::read_dir(under).expect("read") {
            let path = entry.expect("an entry").path();
            if path.is_dir() {
                Tree::listed(folder, &path, found);
            } else {
                found.push(path.strip_prefix(folder).expect("under").display().to_string());
            }
        }
    }
}

#[test]
fn the_package_holds_what_it_names_and_is_refused_by_name() {
    let made = tempfile::tempdir().expect("a folder");
    let tree = Tree(made.path().to_path_buf());
    for path in [
        "bin/rustc",
        "bin/rustdoc",
        "lib/librustc_driver.so",
        "lib/rustlib/t/bin/rust-lld",
        "libexec/analyzer",
        "share/man/rustc.1",
        "share/doc/rust/COPYRIGHT.html",
        "share/doc/rust/licenses/MIT.txt",
    ] {
        tree.file(&format!("dist/rustc-1-t/rustc/{path}"));
    }
    tree.file("dist/rustc-1-t/COPYRIGHT");
    tree.file("dist/rustc-1-t/install.sh");
    let archive = tree.0.join("rustc-1-t.tar.gz");
    let mut tar = Command::new("tar");
    tar.arg("-C")
        .arg(tree.0.join("dist"))
        .arg("-czf")
        .arg(&archive)
        .arg("rustc-1-t");
    Package::run(&mut tar).expect("packed");
    let bytes = std::fs::read(&archive).expect("read");
    let sha256: String = Sha256::digest(bytes).iter().map(|byte| format!("{byte:02x}")).collect();

    let mut package = Package {
        delivery: Delivery::Linux,
        version: "9.9.9".to_string(),
        starter: tree.file("starter"),
        window: tree.file("window"),
        icon: tree.file("icon.svg"),
        readme: tree.file("note"),
        compiler: vec![Archive { path: archive, sha256 }],
        notices: vec![(tree.file("LICENSE"), "LICENSE".to_string())],
        libraries: vec![Library {
            name: "fine 1.0".to_string(),
            licence: "(MIT OR GPL-3.0) AND Unicode-3.0".to_string(),
            texts: vec!["<text>".to_string()],
        }],
    };
    let written = package.write(&tree.0.join("out")).expect("written");
    assert!(written.bytes > 0 && written.archive.ends_with("volterine-9.9.9-linux-x86_64.tar.xz"));
    let mut found = Vec::new();
    Tree::listed(&written.folder, &written.folder, &mut found);
    found.sort();
    assert_eq!(
        found,
        [
            "README.txt",
            "bin/volterine-window",
            "licenses/LICENSE",
            "licenses/libraries.html",
            "licenses/rust/COPYRIGHT",
            "licenses/rust/COPYRIGHT.html",
            "licenses/rust/licenses/MIT.txt",
            "share/volterine.svg",
            "toolchain/bin/rustc",
            "toolchain/lib/librustc_driver.so",
            "toolchain/lib/rustlib/t/bin/rust-lld",
            "volterine",
        ]
    );

    // The application of macOS: the compiler and the licences inside it.
    let mut mac = package.clone();
    mac.delivery = Delivery::MacOs;
    let written = mac.write(&tree.0.join("mac")).expect("written");
    for path in [
        "README.txt",
        "Volterine.app/Contents/Info.plist",
        "Volterine.app/Contents/MacOS/volterine",
        "Volterine.app/Contents/Resources/volterine.icns",
        "Volterine.app/Contents/Resources/licenses/libraries.html",
        "Volterine.app/Contents/toolchain/bin/rustc",
    ] {
        assert!(written.folder.join(path).is_file(), "{path}");
    }

    package.libraries[0].licence = "MIT AND GPL-3.0".to_string();
    let refused = package.write(&tree.0.join("second")).expect_err("a licence");
    assert!(refused.starts_with("fine 1.0 is under `MIT AND GPL-3.0`"), "{refused}");
    package.libraries.clear();
    package.compiler[0].sha256 = "0".repeat(64);
    let refused = package.write(&tree.0.join("third")).expect_err("a sum");
    assert!(refused.contains("not the archive Piperine pins"), "{refused}");
    assert!(!tree.0.join("third").exists());
    assert!(Licence::allowed("Apache-2.0 WITH LLVM-exception OR MIT") && !Licence::allowed("MIT OR"));
}

#[test]
fn the_notices_of_a_library_hold_those_of_the_sources_it_carries() {
    let made = tempfile::tempdir().expect("a folder");
    let tree = Tree(made.path().to_path_buf());
    for path in [
        "src/lib.rs",
        "libother/COPYING",
        "node_modules/apart/LICENSE",
        "LICENSE-MIT",
    ] {
        tree.file(path);
    }
    assert_eq!(
        Libraries::notices(&tree.0),
        Ok(vec!["x".to_string(), "libother/COPYING\n\nx".to_string()])
    );
}
