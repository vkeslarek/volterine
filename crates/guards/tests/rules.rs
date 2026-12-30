//! The guards over the repository, and each guard over a text that breaks its rule.

use std::collections::BTreeSet;

use volterine_guards::rust_rules::RustRules;
use volterine_guards::source_tree::{SourceFile, SourceTree};
use volterine_guards::style_rules::StyleRules;
use volterine_guards::text_rules::TextRules;
use volterine_guards::version_rules::VersionRules;

#[test]
fn the_repository_keeps_its_rules() {
    let parts = TextRules::parts().expect("the palette is read");
    let tree = SourceTree::read().expect("the sources are read");
    let rust = tree
        .files
        .iter()
        .filter(|file| file.is_rust())
        .flat_map(RustRules::findings);
    let text = tree.files.iter().flat_map(|file| TextRules::findings(file, &parts));
    let places = VersionRules::places(&tree).expect("the places of the version are read");
    let style = tree.files.iter().flat_map(StyleRules::findings);
    let found = rust.chain(text).chain(style);
    let findings: Vec<String> = found.chain(VersionRules::findings(&places)).collect();
    assert!(findings.is_empty(), "\n{}", findings.join("\n"));
}

#[test]
fn a_rust_file_that_breaks_each_rule_is_found() {
    let text = "#[allow(dead_code)]\nfn loose() {}\nmacro_rules! m { () => {} }\nstruct A { ctx: u8 }\n#[test]\n#[ignore]\nfn t() {}\nfn main() {}\n";
    let findings = RustRules::findings(&SourceFile::written("crates/core/src/a.rs", text));
    let lines: Vec<&str> = findings
        .iter()
        .filter_map(|finding| finding.split(':').nth(1))
        .collect();
    assert_eq!(lines, ["2", "1", "3", "4", "6"], "{findings:#?}");
}

#[test]
fn a_text_that_breaks_each_rule_is_found() {
    let parts = BTreeSet::from(["resistor".to_string()]);
    let cases = [
        ("crates/core/src/utils.rs", ""),
        ("crates/core/src/generator.rs", "use piperine_api::Session;"),
        ("crates/core/src/generator.rs", "if part == \"resistor\" {}"),
        ("crates/core/Cargo.toml", "tauri = \"2\""),
        ("ui/src/model/Sheet.ts", "import { useState } from \"react\";"),
        ("ui/src/components/Sheet.tsx", "// eslint-disable-next-line"),
    ];
    for (path, text) in cases {
        assert_eq!(
            TextRules::findings(&SourceFile::written(path, text), &parts).len(),
            1,
            "{path}: {text}"
        );
    }
    let adapter = SourceFile::written("crates/core/src/piperine.rs", "use piperine_api::Session;");
    assert!(TextRules::findings(&adapter, &parts).is_empty());
}

#[test]
fn a_size_off_the_scale_is_found() {
    let written =
        ".a {\n  padding: 0 3px;\n  border-radius: 6px;\n  font-size: 14px;\n  gap: var(--s1) 0;\n  margin: -0px;\n}\n";
    let findings = StyleRules::findings(&SourceFile::written("ui/src/theme.css", written));
    assert_eq!(findings.len(), 3, "{findings:#?}");
}

#[test]
fn a_second_version_is_found_by_the_name_of_its_file() {
    let files = [
        ("Cargo.toml", "[workspace.package]\nversion = \"0.2.0\"\n"),
        ("crates/core/Cargo.toml", "[package]\nversion.workspace = true\n"),
        ("crates/browser/Cargo.toml", "[package]\nversion = \"0.1.0\"\n"),
        ("crates/desktop/tauri.conf.json", "{\"version\": \"0.2.0\"}"),
        ("ui/package.json", "{\"version\": \"0.1.0\"}"),
        (
            "ui/package-lock.json",
            "{\"version\": \"0.2.0\", \"packages\": {\"\": {\"version\": \"0.2.0\"}}}",
        ),
    ]
    .map(|(path, text)| SourceFile::written(path, text));
    let findings = VersionRules::findings(&files);
    let named: Vec<&str> = findings
        .iter()
        .filter_map(|finding| finding.split(':').next())
        .collect();
    assert_eq!(
        named,
        [
            "crates/browser/Cargo.toml",
            "crates/desktop/tauri.conf.json",
            "ui/package.json"
        ],
        "{findings:#?}"
    );
}
