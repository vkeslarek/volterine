//! The folders of the person on the three systems, and `settings.json` read, written and broken.

#![cfg(test)]

use std::ffi::OsString;
use std::path::PathBuf;

use volterine_core::places::{Places, System};
use volterine_core::settings_file::{Settings, SettingsFile};

/// The folders of `system` in an environment of `variables`.
struct Machine;

impl Machine {
    fn of(system: System, variables: &[(&str, &str)]) -> [Option<PathBuf>; 4] {
        let places = Places::of(system, |name| {
            let set = variables.iter().find(|(set, _)| *set == name);
            set.map(|(_, value)| OsString::from(value))
        });
        let projects = places.projects(None);
        [places.settings, places.cache, places.reports, projects]
    }

    fn expected(folders: [&str; 4]) -> [Option<PathBuf>; 4] {
        folders.map(|folder| Some(folder.split('|').collect()))
    }
}

#[test]
fn each_system_has_its_folders() {
    assert_eq!(
        Machine::of(System::Linux, &[("HOME", "/h")]),
        Machine::expected([
            "/h/.config/volterine",
            "/h/.cache/volterine/piperine",
            "/h/.local/state/volterine/reports",
            "/h/Volterine",
        ])
    );
    // The XDG folders are taken, a relative one is passed over.
    let moved = [
        ("HOME", "/h"),
        ("XDG_CONFIG_HOME", "/c"),
        ("XDG_CACHE_HOME", "k"),
        ("XDG_STATE_HOME", "/s"),
    ];
    assert_eq!(
        Machine::of(System::Linux, &moved),
        Machine::expected([
            "/c/volterine",
            "/h/.cache/volterine/piperine",
            "/s/volterine/reports",
            "/h/Volterine"
        ])
    );
    assert_eq!(Machine::of(System::Linux, &[("HOME", "")]), [None, None, None, None]);
    assert_eq!(
        Machine::of(
            System::Windows,
            &[("USERPROFILE", "/u"), ("APPDATA", "/r"), ("LOCALAPPDATA", "/l")]
        ),
        Machine::expected([
            "/r|Volterine",
            "/l|Volterine|cache",
            "/l|Volterine|reports",
            "/u|Documents|Volterine"
        ])
    );
    assert_eq!(
        Machine::of(System::Windows, &[("HOME", "/h")]),
        [None, None, None, None]
    );
    assert_eq!(
        Machine::of(System::MacOs, &[("HOME", "/h")]),
        Machine::expected([
            "/h/Library/Application Support/Volterine",
            "/h/Library/Caches/Volterine",
            "/h/Library/Logs/Volterine",
            "/h/Documents/Volterine",
        ])
    );
    let places = Places::of(System::Linux, |name| (name == "HOME").then(|| "/h".into()));
    assert_eq!(places.projects(Some("/d".into())), Some("/d/Volterine".into()));
    assert_eq!(places.expanded("~/a"), PathBuf::from("/h/a"));
    assert_eq!(places.expanded("/a/~"), PathBuf::from("/a/~"));
}

#[test]
fn settings_are_written_read_and_set_aside() {
    let folder = tempfile::tempdir().expect("a folder");
    let file = SettingsFile::in_folder(Some(folder.path().join("own")));
    assert_eq!(file.read(), (Settings::default(), None));
    let settings = Settings {
        recent: vec!["/p".to_string()],
        theme: "dark".to_string(),
        ..Settings::default()
    };
    file.write(&settings).expect("written");
    assert_eq!(file.read(), (settings, None));
    let path = folder.path().join("own/settings.json");
    for broken in ["not json", "{\"version\": 2}"] {
        std::fs::write(&path, broken).expect("broken");
        let (read, said) = file.read();
        assert_eq!(read, Settings::default());
        assert!(said.is_some_and(|said| said.contains("set aside")), "{broken}");
        assert!(!path.exists(), "{broken}");
    }
}
