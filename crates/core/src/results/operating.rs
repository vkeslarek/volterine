//! `operating.json`: what an operating point gives beyond the voltages of the nets, which `result.json` holds: the
//! current of each part of two terminals, every value each model reports, and the terminals that were on ground.
//! Parts are held by their identities, so that a value follows a renamed part and never goes to another.

use std::collections::BTreeMap;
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

/// What is known of one terminal: what enters it and the voltage of its net.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TerminalValue {
    /// The port of the module.
    pub port: String,
    /// The net on it.
    #[serde(default)]
    pub net: String,
    /// The current into it.
    pub current: Option<f64>,
    /// The voltage of its net to ground.
    pub voltage: Option<f64>,
}

/// What the solved circuit says of one part.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DeviceValues {
    /// The name of its instance in the circuit that ran.
    pub name: String,
    /// The part of the palette it is.
    pub part: String,
    /// The module that models it.
    pub model: String,
    /// What enters its first terminal, for a part of two terminals.
    pub current: Option<f64>,
    /// Each terminal, for a part that has not exactly two.
    pub terminals: Vec<TerminalValue>,
}

/// What a run held to start its closed loops, which a later read of the same circuit must hold too.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct HeldStart {
    /// The flags the run set true.
    pub held: Vec<String>,
    /// The levels it set.
    pub levels: BTreeMap<String, bool>,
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
    /// What the run held at its start.
    #[serde(default)]
    pub start: HeldStart,
}

/// What `values.json` holds: every value the models report, read from the circuit of one run once someone looked.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct ValuesFile {
    /// The run of `result.json` this belongs to.
    pub run: String,
    /// The values of each part, by identity.
    pub parts: IndexMap<String, Vec<DeviceValue>>,
}

impl ValuesFile {
    /// The file of `folder`, when it is there and belongs to the run `run`.
    pub fn read(folder: &Path, run: &str) -> Option<ValuesFile> {
        let text = std::fs::read_to_string(ResultFolder::values(folder)).ok()?;
        let file: ValuesFile = serde_json::from_str(&text).ok()?;
        (file.run == run).then_some(file)
    }

    /// Writes the file into `folder`.
    pub fn write(&self, folder: &Path) -> Result<(), Refusal> {
        let path = ResultFolder::values(folder);
        let text = serde_json::to_string(self).map_err(|error| Refusal::new(error.to_string()))?;
        std::fs::write(&path, text).map_err(|error| Refusal::file(&path, &error))
    }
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
