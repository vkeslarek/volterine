//! The guards over the repository, and each guard over a text that breaks its rule.

use std::collections::BTreeSet;

use volterine_guards::rust_rules::RustRules;
use volterine_guards::source_tree::{SourceFile, SourceTree};
use volterine_guards::text_rules::TextRules;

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
    let findings: Vec<String> = rust.chain(text).collect();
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
