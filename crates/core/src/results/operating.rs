//! `operating.json`: what an operating point gives beyond the voltages of the nets, which `result.json` holds: the
//! current of each part of two terminals, every value each model reports, and the terminals that were on ground.
//! Parts are held by their identities, so that a value follows a renamed part and never goes to another.

use std::path::Path;

use indexmap::IndexMap;
use serde::{Deserialize, Serialize};

use crate::refusal::Refusal;
use crate::results::ResultFolder;

/// One value a model reports.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DeviceValue {
    /// Its name in the model, such as `gm`.
    pub name: String,
    /// The value; absent when it is not finite.
    pub value: Option<f64>,
    /// What the model says of it, when it says something.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub about: String,
}

/// What is known of one part.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DeviceValues {
    /// The module that models it.
    pub model: String,
    /// What enters its first terminal, for a part of two terminals.
    pub current: Option<f64>,
    /// Every value its model reports.
    pub values: Vec<DeviceValue>,
}

impl DeviceValues {
    /// The number of the value `name`.
    pub fn number(&self, name: &str) -> Option<f64> {
        self.values.iter().find(|each| each.name == name)?.value
    }
}

/// What `operating.json` holds.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct OperatingFile {
    /// The run of `result.json` this belongs to.
    pub run: String,
    /// The terminals that were on ground, each as `identity of the part.port`.
    pub grounded: Vec<String>,
    /// The parts, by identity.
    pub parts: IndexMap<String, DeviceValues>,
}

impl OperatingFile {
    /// Reads the file of `folder` that belongs to the run `run`.
    pub fn read(folder: &Path, run: &str) -> Result<OperatingFile, Refusal> {
        let path = ResultFolder::operating(folder);
        let text = std::fs::read_to_string(&path).map_err(|error| Refusal::file(&path, &error))?;
        let file: OperatingFile = serde_json::from_str(&text)
            .map_err(|error| Refusal::new(format!("`{}` is damaged: {error}", path.display())))?;
        if file.run != run {
            let message = format!("`{}` belongs to another run", path.display());
            return Err(Refusal::new(message));
        }
        Ok(file)
    }

    /// Writes the file into `folder`.
    pub fn write(&self, folder: &Path) -> Result<(), Refusal> {
        let path = ResultFolder::operating(folder);
        let text = serde_json::to_string(self).map_err(|error| Refusal::new(error.to_string()))?;
        std::fs::write(&path, text).map_err(|error| Refusal::file(&path, &error))
    }
}
