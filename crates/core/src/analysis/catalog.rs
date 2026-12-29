//! `catalog/analyses.json`: the fields of each analysis, the parts it cannot treat and how a source says its period.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::design::Analysis;
use crate::refusal::Refusal;

/// The text of the file.
const ANALYSES: &str = include_str!("../../../../catalog/analyses.json");

/// What a field holds.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FieldKind {
    /// A number with a suffix.
    Number,
    /// A whole number of at least one.
    Count,
    /// A source of the circuit.
    Source,
    /// A net or a voltage probe.
    Output,
    /// Some values of parts.
    Params,
    /// The period of the sources.
    Period,
}

/// One field of the form of an analysis.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FieldSpec {
    /// Its name in `design.json`.
    pub id: String,
    /// What the form calls it.
    pub title: String,
    /// Its unit, empty when it has none.
    #[serde(default)]
    pub unit: String,
    /// What it holds.
    pub kind: FieldKind,
    /// What it holds when nothing was typed, for the kinds that say so here.
    #[serde(default)]
    pub default: String,
    /// Whether it may be left empty.
    #[serde(default)]
    pub optional: bool,
    /// Whether a source is chosen only when it has a small-signal stimulus.
    #[serde(default)]
    pub stimulated: bool,
    /// Whether it is under `More`.
    #[serde(default)]
    pub more: bool,
}

/// Parts an analysis cannot treat, or may not.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Exception {
    /// Their modules.
    #[serde(default)]
    pub models: Vec<String>,
    /// Those the library says read the past of their quantities.
    #[serde(default)]
    pub keeps_past: bool,
    /// Those the library says switch by a phase that never comes back.
    #[serde(default)]
    pub phase_grows: bool,
    /// The waveforms of sources.
    #[serde(default)]
    pub waveforms: Vec<String>,
    /// Those on a closed loop that a wire of logic is part of, such as the gates of a latch.
    #[serde(default)]
    pub closed_loops: bool,
    /// Why, as a person reads it.
    pub why: String,
}

/// One analysis of the catalog.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AnalysisSpec {
    /// Which analysis.
    pub id: Analysis,
    /// What the dialog calls it.
    pub title: String,
    /// What it tells, in a sentence.
    pub about: String,
    /// Whether it is measured between the ports of the sheet.
    #[serde(default)]
    pub ports: bool,
    /// Its fields, in order.
    pub fields: Vec<FieldSpec>,
    /// The parts that stop it.
    #[serde(default)]
    pub refuses: Vec<Exception>,
    /// The parts it is warned of.
    #[serde(default)]
    pub warns: Vec<Exception>,
}

/// The param of a waveform that says how often it repeats.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PeriodRule {
    /// The param that holds a frequency.
    pub frequency: Option<String>,
    /// The param that holds a time.
    pub time: Option<String>,
}

/// The analyses the dialog offers beside the four with a form of their own.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AnalysisCatalog {
    /// The analyses, in the order they are listed.
    pub analyses: Vec<AnalysisSpec>,
    /// The waveforms that repeat.
    pub periods: BTreeMap<String, PeriodRule>,
}

impl AnalysisCatalog {
    /// Reads the file.
    pub fn written() -> Result<AnalysisCatalog, Refusal> {
        serde_json::from_str(ANALYSES).map_err(|error| Refusal::new(format!("`catalog/analyses.json`: {error}")))
    }

    /// The entry of `analysis`.
    pub fn analysis(&self, analysis: Analysis) -> Option<&AnalysisSpec> {
        self.analyses.iter().find(|spec| spec.id == analysis)
    }
}
