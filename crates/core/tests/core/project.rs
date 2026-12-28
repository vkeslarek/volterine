//! Projects on disk: creating, opening and saving.

use crate::support::Bench;
use serde_json::json;

#[test]
fn a_new_project_holds_four_files() {
    let application = Bench::application();
    let parent = tempfile::tempdir().expect("a folder");
    let made = Bench::call(
        &application,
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
        "target\n"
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
    let newer = Bench::fixture("low_pass.json").replace("\"version\": 1", "\"version\": 2");
    let unknown = Bench::fixture("low_pass.json").replace("\"version\": 1", "\"version\": 1, \"colour\": 3");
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
    let directory = Bench::project(&application, parent.path(), "low_pass", &design);
    let read = |name: &str| std::fs::read(format!("{directory}/{name}")).expect("read");
    assert_eq!(
        String::from_utf8(read("design.json")).expect("text"),
        Bench::fixture("low_pass.json"),
        "the design file reads and writes back byte for byte"
    );
    let manifest = format!("{}\n# mine\n", String::from_utf8(read("Piperine.toml")).expect("text"));
    std::fs::write(format!("{directory}/Piperine.toml"), &manifest).expect("written");
    let first = (read("design.json"), read("src/lib.msl"));
    let opened = Bench::call(&application, "open_project", json!({ "directory": directory }));
    Bench::call(
        &application,
        "save_project",
        json!({ "directory": directory, "design": opened["design"] }),
    );
    assert_eq!((read("design.json"), read("src/lib.msl")), first);
    assert_eq!(read("Piperine.toml"), manifest.into_bytes());
}
