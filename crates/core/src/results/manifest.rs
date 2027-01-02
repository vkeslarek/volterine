//! `result.json`: what the columns of a result are, and how the run that made them ended.

use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use crate::piperine::FastCounts;
use crate::piperine::RunOrder;
use crate::refusal::Refusal;
use crate::results::ResultFolder;
use crate::results::column_writer::ColumnWriter;
use crate::results::table::ResultTable;

/// The text of [`Manifest::format`].
const FORMAT: &str = "volterine-result";
/// The version this program writes and reads.
const VERSION: u32 = 1;

/// Where the run of a result is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ResultState {
    /// Rows are still coming.
    Running,
    /// All rows are there.
    Done,
    /// Ended before its end by the user; what came stays.
    Stopped,
    /// Ended because the disk was nearly full.
    Disk,
    /// The analysis failed after some rows.
    Failed,
}

/// The name of the scale of a run in time.
pub const TIME: &str = "time";

/// What a signal is of.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SignalKind {
    /// The voltage of a net.
    Net,
    /// The voltage a probe reads.
    Voltage,
    /// The current a probe reads.
    Current,
    /// What an analysis computes, such as a density or an S parameter.
    Quantity,
}

/// One signal of a result.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SignalEntry {
    /// What it is called: a net's label or first terminal, or a probe's name.
    pub name: String,
    /// `V` or `A`.
    pub unit: String,
    /// What it is of.
    pub kind: SignalKind,
    /// The terminals of the net it was on, or the one a current was read at, each as `identity of the part.port`.
    pub terminals: Vec<String>,
    /// The identity of the probe that reads it; none for a net.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub probe: Option<String>,
    /// What it holds, when it is one of a few things, in the order of the numbers that say them.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub states: Vec<String>,
    /// The column of its values, or of its magnitudes in an AC sweep. With states, the number its wires hold, and none
    /// where one of them holds neither 0 nor 1.
    pub column: usize,
    /// With states, the column of what each wire holds, as [`crate::wire_types::State::digits`] reads it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub coded: Option<usize>,
    /// The column of its phase in degrees, in an AC sweep.
    pub phase: Option<usize>,
    /// The column of its phase without jumps, in an AC sweep.
    pub unwrapped: Option<usize>,
    /// The bits of a digital signal; none for an analog one. With states, `coded` holds a state for each.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bits: Option<u32>,
}

/// One value of an operating point.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Reading {
    /// The signal.
    pub signal: SignalEntry,
    /// Its value; absent when it is not finite, and for wires with states when one holds neither 0 nor 1.
    pub value: Option<f64>,
    /// With states, what each wire holds.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub coded: Option<f64>,
}

/// The scale the rows stand on.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ScaleEntry {
    /// `time`, `frequency` or the swept param.
    pub name: String,
    /// Its unit, empty when unknown.
    pub unit: String,
    /// Whether it is drawn logarithmic.
    pub logarithmic: bool,
}

/// What a result of a fast run says of itself.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct FastMark {
    /// The smallest detail in seconds: the fast step the run was given.
    pub step: f64,
    /// Piperine's counts; none for a run that did not get to its end.
    pub report: Option<FastCounts>,
    /// The recorded logic signals that kept a level for less than the step, each with the shortest such time.
    pub short_levels: Vec<(String, f64)>,
}

/// What a live run kept as the peaks of its rows, for a long screen.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PeaksKept {
    /// The longest time whose rows were kept as what they reached.
    pub grain: f64,
    /// Where that began.
    pub from: f64,
    /// Where every row was kept again; none while it goes on.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub to: Option<f64>,
}

impl PeaksKept {
    /// Whether rows from `since` on may be such peaks.
    pub(crate) fn reach(&self, since: f64) -> bool {
        self.to.is_none_or(|to| to > since)
    }
}

/// What `result.json` holds.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Manifest {
    /// Always `volterine-result`.
    pub format: String,
    /// The version of the format.
    pub version: u32,
    /// Tells one run from another: a request names it, so that it never reads another run's columns.
    pub run: String,
    /// `op`, `dc`, `ac` or `transient`.
    pub analysis: String,
    /// Which run of that analysis in the project it is.
    #[serde(default = "Manifest::first")]
    pub number: u32,
    /// The name it was given, when it was.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    /// When it was run, in seconds since 1970; 0 where that was not kept.
    #[serde(default)]
    pub time: u64,
    /// Where the run is.
    pub state: ResultState,
    /// What the run was asked, signals left out.
    pub order: RunOrder,
    /// The source of the circuit that ran, probes left out: a drawing that gives another one has changed.
    pub circuit: String,
    /// The time of the first row kept, once a run that goes until it is stopped has dropped the ones before.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kept_from: Option<f64>,
    /// What of a live run was kept as peaks; none where every row was.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub peaks: Option<PeaksKept>,
    /// The rows of each column; 0 while they are still coming.
    pub rows: usize,
    /// The scale; none for an operating point.
    pub scale: Option<ScaleEntry>,
    /// The signals, in the order they are listed.
    pub signals: Vec<SignalEntry>,
    /// The values of an operating point.
    pub readings: Vec<Reading>,
    /// Things to tell the user.
    pub notes: Vec<String>,
    /// The table of an analysis that gives one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub table: Option<ResultTable>,
    /// What a result of a fast run says of itself; none for a precise one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fast: Option<FastMark>,
    /// Seconds the run took.
    pub elapsed: f64,
    /// Whether a later run of this analysis failed and gave nothing in its place.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub superseded: bool,
}

impl Manifest {
    /// The number of the only result a version before this one kept of an analysis.
    fn first() -> u32 {
        1
    }

    /// A manifest of a run that just began.
    pub fn new(analysis: &str, order: RunOrder, circuit: String) -> Manifest {
        let since = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default();
        Manifest {
            format: FORMAT.to_string(),
            version: VERSION,
            run: format!("{:x}", since.as_nanos()),
            analysis: analysis.to_string(),
            number: Manifest::first(),
            name: None,
            time: since.as_secs(),
            state: ResultState::Running,
            order,
            circuit,
            kept_from: None,
            peaks: None,
            rows: 0,
            scale: None,
            signals: Vec::new(),
            readings: Vec::new(),
            notes: Vec::new(),
            table: None,
            fast: None,
            elapsed: 0.0,
            superseded: false,
        }
    }

    /// How many columns its signals name.
    pub fn columns(&self) -> usize {
        self.signals
            .iter()
            .flat_map(|signal| [Some(signal.column), signal.coded, signal.phase, signal.unwrapped])
            .flatten()
            .map(|column| column + 1)
            .max()
            .unwrap_or(0)
    }

    /// Reads the manifest of `folder`; none when there is no result there.
    pub fn read(folder: &Path) -> Result<Option<Manifest>, Refusal> {
        let path = ResultFolder::manifest(folder);
        if !path.exists() {
            return Ok(None);
        }
        let text = std::fs::read_to_string(&path).map_err(|error| Refusal::file(&path, &error))?;
        let manifest: Manifest = serde_json::from_str(&text)
            .map_err(|error| Refusal::new(format!("`{}` is damaged: {error}", path.display())))?;
        if manifest.format != FORMAT || manifest.version > VERSION {
            let message = format!("`{}` was written by another Volterine", path.display());
            return Err(Refusal::new(message));
        }
        // Before a column held the number of wires with states, it held what each wire holds: not to be read as one.
        let coded = |signal: &SignalEntry, held: bool| signal.states.is_empty() || held;
        let signals = manifest
            .signals
            .iter()
            .all(|signal| coded(signal, signal.coded.is_some()));
        // A run stopped before its first row has readings with neither.
        let readings = &manifest.readings;
        let readings = readings
            .iter()
            .all(|each| coded(&each.signal, each.coded.is_some() || each.value.is_none()));
        if !(signals && readings) {
            let message = "an earlier Volterine wrote it, and kept shared wires another way: run it again";
            return Err(Refusal::new(message));
        }
        Ok(Some(manifest))
    }

    /// Notes in the result of `folder`, when there is one, that a later run failed.
    pub fn supersede(folder: &Path) -> Result<(), Refusal> {
        let Some(mut manifest) = Manifest::read(folder)? else {
            return Ok(());
        };
        manifest.superseded = true;
        manifest.write(folder)
    }

    /// Says in the result of `folder` why the run that began at `began` failed, so that the project says it when it is
    /// opened again; answers whether that run made the result there. A result of an earlier run is left as it is. The
    /// rows of a simulator that died are cut to those that every column holds.
    pub fn keep_failure(folder: &Path, began: SystemTime, sentences: &[&str]) -> Result<bool, Refusal> {
        let Some(manifest) = Manifest::read(folder)? else {
            return Ok(false);
        };
        let began = began.duration_since(UNIX_EPOCH).unwrap_or_default().as_nanos();
        let ours = u128::from_str_radix(&manifest.run, 16).is_ok_and(|made| made >= began);
        if !ours || !matches!(manifest.state, ResultState::Running | ResultState::Failed) {
            return Ok(ours);
        }
        if manifest.state == ResultState::Running {
            ColumnWriter::settle(folder, manifest)?;
        }
        let Some(mut manifest) = Manifest::read(folder)? else {
            return Ok(false);
        };
        manifest.state = ResultState::Failed;
        for sentence in sentences {
            if !manifest.notes.iter().any(|note| note == sentence) {
                manifest.notes.push((*sentence).to_string());
            }
        }
        manifest.write(folder)?;
        Ok(true)
    }

    /// Writes the manifest into `folder`, whole or not at all.
    pub fn write(&self, folder: &Path) -> Result<(), Refusal> {
        let path = ResultFolder::manifest(folder);
        let failed = |error: std::io::Error| Refusal::file(&path, &error);
        let text = serde_json::to_string(self).map_err(|error| Refusal::new(error.to_string()))?;
        let partial = folder.join("result.json.partial");
        std::fs::write(&partial, text).map_err(failed)?;
        std::fs::rename(&partial, &path).map_err(failed)
    }
}
