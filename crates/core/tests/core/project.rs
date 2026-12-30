//! Projects on disk: creating, opening and saving.

use crate::support::{Bench, Drawing};
use serde_json::json;
use std::path::PathBuf;
use volterine_core::design::Design;
use volterine_core::design_file::DesignFile;
use volterine_core::library::Library;
use volterine_core::project_folder::ProjectFolder;
use volterine_core::results::ResultFolder;

#[test]
fn a_new_project_holds_four_files() {
    let application = Bench::application();
    let parent = tempfile::tempdir().expect("a folder");
    let made = Bench::call(
        application,
        "create_project",
        json!({ "parent": parent.path(), "name": "Low-Pass 2" }),
    );
    let directory = parent.path().join("Low-Pass 2");
    assert_eq!(
        std::fs::read_to_string(directory.join("Piperine.toml")).expect("the manifest"),
        "[package]\nname = \"low_pass_2\"\nversion = \"0.1.0\"\n\n[run.main]\ntop = \"Top\"\nanalysis = \"op\"\n"
    );
    assert_eq!(
        std::fs::read_to_string(directory.join(".gitignore")).expect("the ignore file"),
        "target\ndesign.json.recovery\n"
    );
    assert!(directory.join("design.json").is_file());
    assert!(directory.join("src/lib.msl").is_file());
    assert_eq!(made["design"]["components"], json!([]));

    let again = application.call(
        "create_project",
        json!({ "parent": parent.path(), "name": "Low-Pass 2" }),
    );
    assert!(again.is_err(), "an existing folder is not written into");
    for name in ["2024", "___", "a/b", ""] {
        let refused = application.call("create_project", json!({ "parent": parent.path(), "name": name }));
        assert!(refused.is_err(), "`{name}` is refused");
    }
    assert_eq!(std::fs::read_dir(parent.path()).expect("the folder").count(), 1);
}

#[test]
fn a_file_that_is_not_ours_is_refused_and_kept() {
    let application = Bench::application();
    let parent = tempfile::tempdir().expect("a folder");
    let newer = Bench::fixture("low_pass.json").replace("\"version\": 2", "\"version\": 3");
    let unknown = Bench::fixture("low_pass.json").replace("\"version\": 2", "\"version\": 2, \"colour\": 3");
    for (text, says) in [("{ \"format\": ", "not valid"), (&newer, "newer"), (&unknown, "colour")] {
        std::fs::write(parent.path().join("design.json"), text).expect("written");
        let refused = application.call("open_project", json!({ "directory": parent.path() }));
        let message = refused.expect_err("refused").message;
        assert!(message.contains(says), "{message}");
        assert_eq!(
            std::fs::read_to_string(parent.path().join("design.json")).expect("read"),
            text
        );
    }
}

#[test]
fn a_second_save_changes_no_byte() {
    let application = Bench::application();
    let parent = tempfile::tempdir().expect("a folder");
    let design = volterine_core::design_file::DesignFile::read(&Bench::fixture("low_pass.json")).expect("a design");
    let directory = Bench::project(application, parent.path(), "low_pass", &design);
    let read = |name: &str| std::fs::read(format!("{directory}/{name}")).expect("read");
    assert_eq!(
        String::from_utf8(read("design.json")).expect("text"),
        Bench::fixture("low_pass.json"),
        "the design file reads and writes back byte for byte"
    );
    let manifest = format!("{}\n# mine\n", String::from_utf8(read("Piperine.toml")).expect("text"));
    std::fs::write(format!("{directory}/Piperine.toml"), &manifest).expect("written");
    let first = (read("design.json"), read("src/lib.msl"));
    let opened = Bench::call(application, "open_project", json!({ "directory": directory }));
    Bench::call(
        application,
        "save_project",
        json!({ "directory": directory, "design": opened["design"] }),
    );
    assert_eq!((read("design.json"), read("src/lib.msl")), first);
    assert_eq!(read("Piperine.toml"), manifest.into_bytes());
}

/// A drawing as a hand may leave its file.
struct HandEdited;

impl HandEdited {
    /// A drawing whose elements carry the identities given, as a file edited by hand may.
    fn of(parts: &[(&str, Option<&str>)], probes: &[(&str, Option<&str>)]) -> serde_json::Value {
        let element = |mut value: serde_json::Value, id: &Option<&str>| {
            if let Some(id) = id {
                value["id"] = json!(id);
            }
            value
        };
        let components: Vec<_> = parts
            .iter()
            .enumerate()
            .map(|(place, (name, id))| {
                let part = json!({ "name": name, "part": "resistor", "model": "Resistor", "at": [8 * place, 0],
                                   "turn": 0, "mirror": false, "params": {} });
                element(part, id)
            })
            .collect();
        let probes: Vec<_> = probes
            .iter()
            .map(|(name, id)| element(json!({ "name": name, "measures": "voltage", "at": [0, 0] }), id))
            .collect();
        let mut design = serde_json::to_value(Design::empty()).expect("a design");
        design["components"] = json!(components);
        design["probes"] = json!(probes);
        design
    }

    /// The identity of each element of the design in `text`, by kind and name.
    fn identities(text: &str) -> std::collections::BTreeMap<String, String> {
        let design = DesignFile::read(text).expect("a design");
        let parts = design
            .components
            .iter()
            .map(|part| (format!("part {}", part.name), part.id.clone()));
        let probes = design
            .probes
            .iter()
            .map(|probe| (format!("probe {}", probe.name), probe.id.clone()));
        parts.chain(probes).collect()
    }
}

#[test]
fn an_identity_that_is_missing_or_taken_twice_is_given_anew_at_the_reading() {
    let parts = [
        ("R1", Some("kept")),
        ("R2", Some("twice")),
        ("R3", Some("twice")),
        ("R4", None),
        ("R5", Some("")),
        ("R6", Some("a.b")),
        ("R7", Some("shared")),
    ];
    let probes = [("v", Some("shared")), ("R4", None), ("w", Some("R5"))];
    let found = HandEdited::identities(&HandEdited::of(&parts, &probes).to_string());
    let distinct: std::collections::BTreeSet<&String> = found.values().collect();
    assert_eq!(distinct.len(), found.len(), "{found:?}");
    assert!(
        found.values().all(|id| !id.is_empty() && !id.contains('.')),
        "{found:?}"
    );
    assert_eq!(found["part R1"], "kept");
    assert_eq!(
        found["part R4"], "R4",
        "a file written before identities keeps its names"
    );
    assert_eq!(found["probe w"], "R5", "what the file says is not taken from it");
    // Whose a recorded signal of a repeated identity was cannot be told: no element keeps it.
    for lost in ["twice", "shared", "a.b"] {
        assert!(found.values().all(|id| id != lost), "{lost}: {found:?}");
    }
    let turned: Vec<_> = parts.iter().rev().copied().collect();
    let again = HandEdited::identities(&HandEdited::of(&turned, &probes).to_string());
    for name in ["part R2", "part R3", "part R7", "probe v"] {
        assert_eq!(
            again[name], found[name],
            "the order of the file decides nothing for {name}"
        );
    }
}

#[test]
fn the_identities_given_at_an_opening_are_written_at_the_next_save() {
    let application = Bench::application();
    let parent = tempfile::tempdir().expect("a folder");
    let arguments = json!({ "parent": parent.path(), "name": "twins" });
    Bench::call(application, "create_project", arguments);
    let directory = parent.path().join("twins");
    let text = HandEdited::of(&[("R1", Some("x")), ("R2", Some("x"))], &[("v", Some("x"))]).to_string();
    std::fs::write(directory.join("design.json"), text).expect("the file is edited");
    let opened = Bench::call(application, "open_project", json!({ "directory": directory }));
    let save = json!({ "directory": directory, "design": opened["design"] });
    Bench::call(application, "save_project", save);
    let written = std::fs::read_to_string(directory.join("design.json")).expect("the file");
    let written: serde_json::Value = serde_json::from_str(&written).expect("JSON");
    let ids = [
        &written["components"][0],
        &written["components"][1],
        &written["probes"][0],
    ]
    .map(|each| &each["id"]);
    assert_eq!(
        ids,
        [
            &opened["design"]["components"][0]["id"],
            &opened["design"]["components"][1]["id"],
            &opened["design"]["probes"][0]["id"]
        ]
    );
    assert!(ids[0] != ids[1] && ids[1] != ids[2] && ids[0] != ids[2], "{ids:?}");
}

/// The first line of the carried files of the earliest builds, which did not hold a digest.
const OLD_HEADER: &str =
    "// Carried by Volterine for the parts of `design.json`. A change made here is lost at the next save.\n";

#[test]
fn a_carried_file_of_an_earlier_build_is_written_over_and_a_changed_one_is_kept() {
    // The transformer as the first builds that carried files wrote it.
    let earliest = Bench::fixture("earliest/port.msl");
    let design = Drawing::new()
        .part("P1", "port", [0, 0])
        .part("R1", "resistor", [20, 0])
        .net("a", &["P1.p", "R1.p"])
        .net("gnd", &["R1.n"])
        .design;
    for (text, ours) in [
        (format!("{OLD_HEADER}\n{earliest}"), true),
        (format!("{OLD_HEADER}\n{earliest}").replace('\n', "\r\n"), true),
        (format!("{OLD_HEADER}\n{earliest}\n// mine\n"), false),
    ] {
        let folder = tempfile::tempdir().expect("a folder");
        let made = ProjectFolder::create(folder.path(), "old").expect("a project");
        let path = made.directory.join("src/port.msl");
        std::fs::write(&path, &text).expect("written");
        let source = made.save(&design, Bench::catalog()).expect("saved");
        assert_eq!(source.issues.is_empty(), ours, "{:?}", source.issues);
        let now = std::fs::read_to_string(&path).expect("read");
        assert_eq!(now != text, ours, "written over only when it is ours");
    }
}

#[test]
fn every_content_the_earliest_builds_carried_is_known_as_theirs() {
    for name in [
        "port",
        "transformer",
        "centre_tapped_transformer",
        "logic",
        "converters",
    ] {
        let text = format!("{OLD_HEADER}\n{}", Bench::fixture(&format!("earliest/{name}.msl")));
        assert!(Library::wrote(&text), "{name}");
        assert!(!Library::wrote(&format!("{text}// mine\n")), "{name}, changed");
    }
}

#[test]
fn a_project_may_be_called_a_word_of_the_language() {
    let named = |name: &str| ProjectFolder::package_name(name);
    let packages = [named("loop"), named("Module"), named("low pass")];
    let expected = ["loop_project", "module_project", "low_pass"].map(|each| Some(each.to_string()));
    assert_eq!(packages, expected);
}

#[test]
fn a_drawing_not_saved_is_offered_while_it_is_newer_and_a_save_removes_it() {
    let parent = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    let catalog = Bench::catalog();
    let design = Design::empty();
    let directory = Bench::project(application, parent.path(), "kept", &design);
    let folder = ProjectFolder::at(PathBuf::from(&directory));
    assert!(folder.recovery().expect("read").is_none());
    let changed = Drawing::new().part("R1", "resistor", [0, 0]).design;
    folder.keep_recovery(&changed, catalog).expect("kept");
    let (offered, _) = folder.recovery().expect("read").expect("offered");
    assert_eq!(offered.components.len(), 1);
    // What a crash leaves of the results goes as the project opens, and the copy stays to be taken, also beside a
    // result of the old folder of an analysis.
    let results = ResultFolder::root(&folder.directory);
    for left in ["closed", "live", "transient"] {
        std::fs::create_dir_all(results.join(left)).expect("a folder");
    }
    let opened = Bench::call(application, "open_project", json!({ "directory": directory }));
    assert_eq!(opened["recovery"]["design"]["components"][0]["name"], "R1", "{opened}");
    let there = ["closed", "live", "transient"].map(|each| results.join(each).exists());
    assert_eq!(there, [false, false, true]);
    assert!(folder.recovery().expect("read").is_some());

    // One older than the drawing saved is not offered.
    let file = std::fs::File::options()
        .write(true)
        .open(folder.directory.join("design.json.recovery"))
        .expect("opened");
    file.set_modified(std::time::UNIX_EPOCH).expect("made old");
    assert!(folder.recovery().expect("read").is_none());
    folder.keep_recovery(&changed, catalog).expect("kept");
    Bench::call(
        application,
        "save_project",
        json!({ "directory": directory, "design": changed }),
    );
    assert!(!folder.directory.join("design.json.recovery").exists());
}
