//! The entry of Volterine in the applications menu: a desktop entry and the icon under the person's own data folder,
//! naming the starter of the package by its full path.

use std::path::{Path, PathBuf};

use serde::Serialize;

use crate::places::Places;
use crate::refusal::Refusal;

/// The icon, the one of the repository.
const ICON: &str = include_str!("../../../assets/icon.svg");

/// What the page shows of the menu entry.
#[derive(Debug, Clone, Copy, Default, Serialize, PartialEq, Eq)]
pub struct MenuState {
    /// Whether the card is to be shown: a packaged program, no entry, never answered.
    pub offer: bool,
    /// Whether there is an entry, which may be removed.
    pub present: bool,
}

impl MenuState {
    /// What the page shows of `entry`. A system with no menu entry of this kind, as Windows and macOS, has none:
    /// nothing is offered and there is nothing to remove.
    pub fn of(entry: Option<&MenuEntry>) -> Result<MenuState, Refusal> {
        entry.map_or_else(|| Ok(MenuState::default()), MenuEntry::state)
    }
}

/// The entry of one person.
#[derive(Debug, Clone)]
pub struct MenuEntry {
    /// The desktop entry.
    entry: PathBuf,
    /// The icon.
    icon: PathBuf,
    /// The mark that the card was answered.
    answered: PathBuf,
    /// The starter the entry names; none for a program built from source, which offers no entry.
    starter: Option<PathBuf>,
}

impl MenuEntry {
    /// The name the window, the entry and the icon share.
    const NAME: &'static str = "dev.volterine.editor";

    /// The entry of the folders `places` for the package in `package`; none where the person has no data folder.
    pub fn of(places: &Places, package: Option<&Path>) -> Option<MenuEntry> {
        let data = places.data.as_ref()?;
        let settings = places.settings.as_ref()?;
        Some(MenuEntry {
            entry: data.join(format!("applications/{}.desktop", MenuEntry::NAME)),
            icon: data.join(format!("icons/hicolor/scalable/apps/{}.svg", MenuEntry::NAME)),
            answered: settings.join("menu-answered"),
            starter: package.map(|folder| folder.join("volterine")),
        })
    }

    /// What the page shows. An entry that names another folder's starter is written again first.
    pub fn state(&self) -> Result<MenuState, Refusal> {
        let written = std::fs::read_to_string(&self.entry).ok();
        if let (Some(written), Some(starter)) = (&written, &self.starter)
            && *written != MenuEntry::text(starter)
        {
            self.write()?;
        }
        Ok(MenuState {
            offer: self.starter.is_some() && written.is_none() && !self.answered.exists(),
            present: written.is_some(),
        })
    }

    /// Writes the entry and the icon.
    pub fn add(&self) -> Result<(), Refusal> {
        self.write()?;
        self.answer()
    }

    /// Marks the card as answered, so that it is not shown again.
    pub fn answer(&self) -> Result<(), Refusal> {
        MenuEntry::put(&self.answered, "")
    }

    /// Removes the entry and the icon; the card stays answered.
    pub fn remove(&self) -> Result<(), Refusal> {
        for path in [&self.entry, &self.icon] {
            match std::fs::remove_file(path) {
                Err(error) if error.kind() != std::io::ErrorKind::NotFound => {
                    return Err(Refusal::file(path, &error));
                }
                _ => {}
            }
        }
        self.answer()
    }

    /// Writes the two files.
    fn write(&self) -> Result<(), Refusal> {
        let starter = self.starter.as_ref();
        let starter = starter.ok_or_else(|| Refusal::new("Volterine was built from source: it has no menu entry"))?;
        MenuEntry::put(&self.icon, ICON)?;
        MenuEntry::put(&self.entry, &MenuEntry::text(starter))
    }

    /// Writes `text` to `path`, with the folders above it.
    fn put(path: &Path, text: &str) -> Result<(), Refusal> {
        let failed = |error: std::io::Error| Refusal::file(path, &error);
        if let Some(folder) = path.parent() {
            std::fs::create_dir_all(folder).map_err(failed)?;
        }
        std::fs::write(path, text).map_err(failed)
    }

    /// The desktop entry that starts `starter`.
    fn text(starter: &Path) -> String {
        format!(
            "[Desktop Entry]\nType=Application\nName=Volterine\nComment=Draw a circuit and run it\nExec={}\n\
             Icon={}\nTerminal=false\nCategories=Development;Electronics;\nStartupWMClass=volterine-window\n",
            MenuEntry::quoted(&starter.display().to_string()),
            MenuEntry::NAME
        )
    }

    /// `path` as one argument of `Exec`: quoted, with what the specification reserves escaped, once for the argument
    /// and once more for the value of the key.
    fn quoted(path: &str) -> String {
        let mut argument = String::from("\"");
        for character in path.chars() {
            match character {
                '"' | '`' | '$' => argument.extend(['\\', '\\', character]),
                '\\' => argument.push_str("\\\\\\\\"),
                '%' => argument.push_str("%%"),
                _ => argument.push(character),
            }
        }
        argument.push('"');
        argument
    }
}
