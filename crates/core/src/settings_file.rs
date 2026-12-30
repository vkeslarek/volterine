//! `settings.json`: what the person had open and how the window looks, written whole and renamed, set aside when it
//! does not read.

use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use crate::compiler::CompilerChoice;
use crate::refusal::Refusal;

/// What is kept between windows, each project by its folder.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(default)]
pub struct Settings {
    /// The projects opened last, the latest first.
    pub recent: Vec<String>,
    /// Those in the tabs, in their order.
    pub open: Vec<String>,
    /// The one in view, empty when none was.
    pub active: String,
    /// The colours chosen, empty when none were.
    pub theme: String,
    /// The compiler chosen, of a package that carries one.
    pub compiler: CompilerChoice,
}

/// The file as it is written: the settings and the version of their shape.
#[derive(Debug, Serialize, Deserialize)]
struct Written {
    /// The version of the shape.
    version: u32,
    /// The settings.
    #[serde(flatten)]
    settings: Settings,
}

/// The `settings.json` of one folder.
#[derive(Debug, Clone)]
pub struct SettingsFile {
    /// Its folder; none when this machine gives no place for it.
    folder: Option<PathBuf>,
}

impl SettingsFile {
    /// The version this Volterine writes, and the newest it reads.
    const VERSION: u32 = 1;
    /// The name of the file.
    const NAME: &'static str = "settings.json";

    /// The settings of `folder`.
    pub fn in_folder(folder: Option<PathBuf>) -> SettingsFile {
        SettingsFile { folder }
    }

    /// The settings kept, and what to tell the person when there was a file that could not be taken.
    pub fn read(&self) -> (Settings, Option<String>) {
        let Some(path) = self.folder.as_ref().map(|folder| folder.join(SettingsFile::NAME)) else {
            return (Settings::default(), None);
        };
        let text = match std::fs::read_to_string(&path) {
            Ok(text) => text,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return (Settings::default(), None),
            Err(error) if error.kind() == std::io::ErrorKind::InvalidData => String::new(),
            Err(error) => return (Settings::default(), Some(Refusal::file(&path, &error).message)),
        };
        let taken = serde_json::from_str::<Written>(&text)
            .ok()
            .filter(|written| written.version <= SettingsFile::VERSION);
        match taken {
            Some(written) => (written.settings, None),
            None => (Settings::default(), Some(SettingsFile::set_aside(&path))),
        }
    }

    /// Writes `settings`, whole to a neighbour that then takes the file's name.
    pub fn write(&self, settings: &Settings) -> Result<(), Refusal> {
        let folder = self.folder.as_ref();
        let folder = folder.ok_or_else(|| Refusal::new("no home folder: the settings cannot be kept"))?;
        let written = Written {
            version: SettingsFile::VERSION,
            settings: settings.clone(),
        };
        let text = serde_json::to_string_pretty(&written).map_err(|error| Refusal::new(error.to_string()))?;
        std::fs::create_dir_all(folder).map_err(|error| Refusal::file(folder, &error))?;
        let path = folder.join(SettingsFile::NAME);
        let partial = path.with_extension("json.partial");
        std::fs::write(&partial, text).map_err(|error| Refusal::file(&partial, &error))?;
        std::fs::rename(&partial, &path).map_err(|error| Refusal::file(&path, &error))
    }

    /// Moves a file that does not read out of the way, and says where to.
    fn set_aside(path: &Path) -> String {
        let seconds = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |since| since.as_secs());
        let aside = path.with_file_name(format!("settings.not-read-{seconds}.json"));
        match std::fs::rename(path, &aside) {
            Ok(()) => format!(
                "The settings did not read and were set aside as `{}`: Volterine starts with none.",
                aside.display()
            ),
            Err(error) => Refusal::file(path, &error).message,
        }
    }
}
