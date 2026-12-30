//! The folders of the person on the three systems, `settings.json` read, written and broken, and the reports of
//! crashes.

#![cfg(test)]

use std::ffi::OsString;
use std::path::PathBuf;

use volterine_core::crash_report::{Crash, CrashReports};
use volterine_core::menu_entry::{MenuEntry, MenuState};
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
    let package = tempfile::tempdir().expect("a folder");
    std::fs::create_dir_all(package.path().join("toolchain")).expect("made");
    let program = package.path().join("bin/volterine-window");
    let unset = |_: &str| None;
    assert_eq!(Places::package(unset, &program), Some(package.path().to_path_buf()));
    assert_eq!(
        Places::package(unset, &PathBuf::from("/h/target/debug/volterine")),
        None
    );
    let named = |name: &str| (name == "VOLTERINE_HOME").then(|| package.path().into());
    assert_eq!(
        Places::package(named, &PathBuf::from("/h/x")),
        Some(package.path().to_path_buf())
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

#[test]
fn a_crash_leaves_a_report_without_the_home_folder_and_ten_are_kept() {
    let folder = tempfile::tempdir().expect("a folder");
    let home = folder.path().join("home");
    let mut places = Places::of(System::Linux, |name| (name == "HOME").then(|| home.clone().into()));
    places.reports = Some(folder.path().join("reports"));
    let reports = CrashReports::of(&places);
    assert!(reports.untold().is_none());
    // The message std gives of a text cut in the middle of a letter, and a path said without quotes.
    let message = format!(
        "byte index 1 is not a char boundary of `ção` and \"a \\\"tensão\\\" b\" in {}/x",
        home.display()
    );
    let crash = Crash {
        thread: "main",
        message: &message,
        stack: "0: here",
    };
    let before = std::time::SystemTime::now() - std::time::Duration::from_secs(1);
    let first = reports.write(&crash).expect("written");
    assert_eq!(reports.written_since(before), Some(first.clone()));
    let told = reports.untold().expect("told once");
    assert!(told.text.contains("boundary of `…` and \"…\" in ~/x"), "{}", told.text);
    assert!(!told.text.contains(&home.display().to_string()), "{}", told.text);
    assert!(reports.untold().is_none());
    for _ in 0..10 {
        std::thread::sleep(std::time::Duration::from_millis(2));
        reports.write(&crash).expect("written");
    }
    assert!(!first.exists());
    assert_eq!(
        std::fs::read_dir(folder.path().join("reports")).expect("read").count(),
        11
    );
}

#[test]
fn the_menu_entry_is_offered_written_repaired_and_removed() {
    let home = tempfile::tempdir().expect("a folder");
    let places = Places::of(System::Linux, |name| (name == "HOME").then(|| home.path().into()));
    let entry = home
        .path()
        .join(".local/share/applications/dev.volterine.editor.desktop");
    let at = |package: Option<&str>| MenuEntry::of(&places, package.map(std::path::Path::new)).expect("folders");
    let state = |menu: &MenuEntry| menu.state().expect("told");
    let shown = |offer, present| MenuState { offer, present };
    assert_eq!(state(&at(None)), shown(false, false));
    let first = at(Some("/a b/volterine-1"));
    assert_eq!(state(&first), shown(true, false));
    first.add().expect("written");
    let written = std::fs::read_to_string(&entry).expect("the entry");
    assert!(written.contains("Exec=\"/a b/volterine-1/volterine\"\n"), "{written}");
    assert!(
        home.path()
            .join(".local/share/icons/hicolor/scalable/apps/dev.volterine.editor.svg")
            .is_file()
    );
    // The folder moved: the next start from the new place repairs the entry.
    assert_eq!(state(&at(Some("/moved"))), shown(false, true));
    assert!(
        std::fs::read_to_string(&entry)
            .expect("the entry")
            .contains("\"/moved/volterine\"")
    );
    first.remove().expect("removed");
    assert!(!entry.exists());
    assert_eq!(state(&first), shown(false, false));
}
