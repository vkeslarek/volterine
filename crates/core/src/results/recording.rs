//! What a run records and how its rows become a result: the plan the application sends with a job, and the sink that
//! writes the rows as Piperine makes them.

use std::collections::BTreeMap;
use std::collections::HashMap;
use std::ops::ControlFlow;
use std::path::PathBuf;
use std::sync::Arc;

use serde::{Deserialize, Serialize};

use crate::host::disk_space::DiskSpace;
use crate::host::folder_lock::FolderLock;
use crate::piperine::{ColumnRole, OutputColumn, RowSink, RunControl, RunOrder, RunOutput, SimulationFault};
use crate::refusal::Refusal;
use crate::results::ResultFolder;
use crate::results::column_writer::{ColumnSource, ColumnWriter};
use crate::results::device_plan::DevicePlan;
use crate::results::level_changes::LevelChanges;
use crate::results::manifest::{
    FastMark, Manifest, PeaksKept, Reading, ResultState, ScaleEntry, SignalEntry, SignalKind, TIME,
};
use crate::results::operating::{HeldStart, OperatingFile};
use crate::results::peaks::{AskedSpan, RowPeaks};
use crate::results::short_levels::ShortLevels;
use crate::results::state_notes::StateNotes;
use crate::results::table::{ResultTable, TableValue};
use crate::wire_types::State;

/// The analyses whose last row is what they end at.
const ENDING: [&str; 2] = ["transient", "dc"];

/// Rows between two looks at the room left on the disk.
const ROWS_BETWEEN_LOOKS: usize = 1 << 14;

/// The room a run leaves free on the disk of the project.
pub const DISK_FLOOR: u64 = 2 << 30;

/// The most rows a run that goes until it is stopped keeps, however long a time it was asked to keep.
const MOST_KEPT: usize = 1_000_000;

/// One signal to record.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PlannedSignal {
    /// What it is called.
    pub name: String,
    /// `V` or `A`.
    pub unit: String,
    /// What it is of.
    pub kind: SignalKind,
    /// The terminals of its net, or the one of a current, by the identity of their parts.
    pub terminals: Vec<String>,
    /// The identity of the probe that reads it; none for a net.
    #[serde(default)]
    pub probe: Option<String>,
    /// The place of its printed signal in the order of the run.
    pub print: usize,
    /// The stream that tells each change of it, for a value that may change between two rows.
    #[serde(default)]
    pub changes: Option<String>,
    /// What it holds, when it is one of a few things, in the order of the numbers that say them.
    #[serde(default)]
    pub states: Vec<State>,
    /// The bits of a digital signal; none for an analog one.
    #[serde(default)]
    pub bits: Option<u32>,
}

/// How the answer of a run that gives a table is made into one.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum TablePlan {
    /// Poles and zeros.
    Roots,
    /// Gain and resistances.
    Transfer,
    /// Derivatives by these params, each with what it is called and its value.
    Sensitivity {
        /// The params, in the order the run is asked of them.
        params: Vec<(String, f64)>,
    },
}

/// What to make of the rows of a run.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Recording {
    /// The signals.
    pub signals: Vec<PlannedSignal>,
    /// The scale; none for an operating point.
    pub scale: Option<ScaleEntry>,
    /// The source of the circuit, probes left out.
    pub circuit: String,
    /// Things to tell the user with the result.
    pub notes: Vec<String>,
    /// The room to leave free on the disk, in bytes.
    pub disk_floor: u64,
    /// The parts an operating point reads; empty for the other analyses.
    #[serde(default)]
    pub parts: DevicePlan,
    /// Whether each column of the rows is a signal that names itself.
    #[serde(default)]
    pub from_columns: bool,
    /// The table made of the answer, for an analysis that gives one.
    #[serde(default)]
    pub table: Option<TablePlan>,
}

/// The sink that writes one result.
pub struct ResultRecorder {
    /// The project it is a result of.
    project: PathBuf,
    /// The folder of the result.
    base: PathBuf,
    /// Where it goes: the base, or a folder in it once rows were dropped.
    folder: PathBuf,
    /// The folder of the results of the project while a live run writes there: it is held until the process ends.
    held: Option<FolderLock>,
    /// How often rows were dropped.
    moves: usize,
    /// What it records.
    recording: Recording,
    /// What the run holds at its start.
    start: HeldStart,
    /// What is written beside the columns.
    manifest: Manifest,
    /// The writer, once the first row came.
    writer: Option<ColumnWriter>,
    /// What each column of the writer is made of.
    sources: Vec<ColumnSource>,
    /// The place of the scale in a row.
    scale: usize,
    /// The changes between rows.
    levels: LevelChanges,
    /// The levels a fast run held for less than its step.
    short: ShortLevels,
    /// What the nets that hold one of a few things held.
    told: StateNotes,
    /// The last row written: what a run in time or a sweep ends at.
    last: Vec<f64>,
    /// The time the person watching asks a live run to keep.
    asked: Arc<AskedSpan>,
    /// The longest asked so far: a live run does not let go of what it kept for a longer screen.
    longest: f64,
    /// The rows kept as one for a long screen.
    peaks: RowPeaks,
    /// The first fault of writing.
    fault: Option<SimulationFault>,
}

impl ResultRecorder {
    /// A recorder of the run `order` of the project at `project`.
    pub fn new(project: &std::path::Path, order: &RunOrder, recording: Recording) -> ResultRecorder {
        let manifest_order = RunOrder {
            print: Vec::new(),
            held: Vec::new(),
            levels: BTreeMap::new(),
            ..order.clone()
        };
        let mut manifest = Manifest::new(&order.analysis, manifest_order, recording.circuit.clone());
        manifest.scale.clone_from(&recording.scale);
        manifest.notes.clone_from(&recording.notes);
        manifest.fast = order.fast_step.map(|step| FastMark {
            step,
            report: None,
            short_levels: Vec::new(),
        });
        let short = ShortLevels::of(order.fast_step, &recording.signals);
        ResultRecorder {
            project: project.to_path_buf(),
            base: ResultFolder::base(project, ResultFolder::name_of(order)),
            folder: ResultFolder::base(project, ResultFolder::name_of(order)),
            held: None,
            moves: 0,
            recording,
            start: HeldStart {
                held: order.held.clone(),
                levels: order.levels.clone(),
            },
            manifest,
            writer: None,
            sources: Vec::new(),
            scale: 0,
            levels: LevelChanges::default(),
            short,
            told: StateNotes::default(),
            last: Vec::new(),
            asked: Arc::default(),
            longest: 0.0,
            peaks: RowPeaks::default(),
            fault: None,
        }
    }

    /// Writes the result of a run that failed before it made one: no rows, and why. A live run that another window
    /// holds the place of is left to it.
    pub fn keep_empty(mut self, sentences: &[&str]) -> Result<(), Refusal> {
        if self.manifest.order.endless.is_some() && self.hold().is_err() {
            return Ok(());
        }
        let writer = self.start().map_err(|fault| Refusal::new(fault.message))?;
        drop(writer);
        self.manifest.state = ResultState::Failed;
        let sentences = sentences.iter().map(|sentence| (*sentence).to_string());
        self.manifest.notes.extend(sentences);
        self.manifest.write(&self.folder)
    }

    /// Keeps of a live run what `control` is asked to, as it is asked.
    pub fn follow(&mut self, control: &RunControl) {
        self.asked = control.span();
    }

    /// Whether a row has been written.
    pub fn has_rows(&self) -> bool {
        self.writer.is_some()
    }

    /// A fault of writing as Piperine's faults are given.
    fn disk_fault(&self, error: impl std::fmt::Display) -> SimulationFault {
        let message = format!("the result cannot be written in `{}`: {error}", self.folder.display());
        SimulationFault::new("host", message)
    }

    /// Makes the folder of the result: a new one, or for a live run the one of its kind emptied. The folder of results
    /// keeps itself out of git, whatever the project ignores.
    fn clear(&mut self) -> Result<(), SimulationFault> {
        if self.manifest.order.endless.is_some() {
            self.hold()?;
            if self.base.exists() {
                std::fs::remove_dir_all(&self.base).map_err(|error| self.disk_fault(error))?;
            }
        } else {
            let analysis = self.manifest.analysis.clone();
            let next = ResultFolder::next(&self.project, &analysis);
            let (number, base) = next.map_err(|error| self.disk_fault(error))?;
            self.manifest.number = number;
            self.base.clone_from(&base);
            self.folder = base;
        }
        std::fs::create_dir_all(&self.base).map_err(|error| self.disk_fault(error))?;
        let ignore = self.base.with_file_name(".gitignore");
        std::fs::write(ignore, "*\n").map_err(|error| self.disk_fault(error))
    }

    /// Holds the one place of a live run of the project, which the live run of another window may have.
    fn hold(&mut self) -> Result<(), SimulationFault> {
        if self.held.is_some() {
            return Ok(());
        }
        let root = ResultFolder::root(&self.project);
        std::fs::create_dir_all(&root).map_err(|error| self.disk_fault(error))?;
        let folder = FolderLock::of(&root).map_err(|error| self.disk_fault(error))?;
        if !folder.is_alone() {
            let message = "This project runs live in another window of Volterine. Stop it there, then start it here.";
            return Err(SimulationFault::new("host", message));
        }
        self.held = Some(folder);
        Ok(())
    }

    /// Starts the result: its folder, its columns and a manifest that says it is running.
    fn start(&mut self) -> Result<ColumnWriter, SimulationFault> {
        self.clear()?;
        let writer = ColumnWriter::new(&self.folder, &self.sources).map_err(|error| self.disk_fault(error))?;
        self.manifest
            .write(&self.folder)
            .map_err(|refusal| SimulationFault::new("host", refusal.message))?;
        Ok(writer)
    }

    /// Whether the disk keeps the room it must.
    fn has_room(&self) -> bool {
        DiskSpace::free(&self.folder).map_or(true, |free| free >= self.recording.disk_floor)
    }

    /// Writes the rows of the changes up to `values`, then `values`; answers whether the run may go on.
    fn write_row(&mut self, values: &[f64]) -> Result<bool, SimulationFault> {
        for row in self.levels.before(values, self.scale) {
            if !self.write(&row)? {
                return Ok(false);
            }
        }
        self.write(values)
    }

    /// Writes one row; answers whether the run may go on.
    fn write(&mut self, values: &[f64]) -> Result<bool, SimulationFault> {
        if self.writer.is_none() {
            self.writer = Some(self.start()?);
            if !self.has_room() {
                self.manifest.state = ResultState::Disk;
                return Ok(false);
            }
        }
        let at = values.get(self.scale).copied().unwrap_or(f64::NAN);
        self.told.see(at, values);
        self.last.clear();
        self.last.extend_from_slice(values);
        let grain = match self.manifest.order.endless {
            Some(keeps) => {
                let asked = self.asked.now();
                self.longest = self.longest.max(asked);
                AskedSpan::grain(asked, keeps)
            }
            None => 0.0,
        };
        self.tell_peaks(grain, at)?;
        self.peaks.take(grain, self.scale, values);
        self.put_ready(values.len())
    }

    /// Says in the manifest from where to where rows are kept as peaks, once that changes: `grain` is the time kept as
    /// one from `at` on.
    fn tell_peaks(&mut self, grain: f64, at: f64) -> Result<(), SimulationFault> {
        match &mut self.manifest.peaks {
            None if grain > 0.0 => {
                let (from, to) = (at, None);
                self.manifest.peaks = Some(PeaksKept { grain, from, to });
            }
            Some(told) if grain > 0.0 && (told.to.is_some() || grain > told.grain) => {
                told.to = None;
                told.grain = told.grain.max(grain);
            }
            Some(told) if grain <= 0.0 && told.to.is_none() => told.to = Some(at),
            _ => return Ok(()),
        }
        self.manifest
            .write(&self.folder)
            .map_err(|refusal| SimulationFault::new("host", refusal.message))
    }

    /// Writes the rows the peaks have ready, each of `width` numbers; answers whether the run may go on.
    fn put_ready(&mut self, width: usize) -> Result<bool, SimulationFault> {
        let rows = std::mem::take(&mut self.peaks.ready);
        let went = self.put(&rows, width);
        self.peaks.ready = rows;
        went
    }

    /// Writes `rows`, each of `width` numbers, one after another; answers whether the run may go on.
    fn put(&mut self, rows: &[f64], width: usize) -> Result<bool, SimulationFault> {
        for values in rows.chunks_exact(width.max(1)) {
            let at = values.get(self.scale).copied().unwrap_or(f64::NAN);
            let Some(writer) = self.writer.as_mut() else {
                return Ok(false);
            };
            let written = writer.row(at, values);
            let rows = writer.rows();
            written.map_err(|error| self.disk_fault(error))?;
            if rows.is_multiple_of(ROWS_BETWEEN_LOOKS) {
                if !self.has_room() {
                    self.manifest.state = ResultState::Disk;
                    return Ok(false);
                }
                self.drop_oldest(at)?;
            }
        }
        Ok(true)
    }

    /// Writes the rows still held for a long screen.
    fn put_rest(&mut self) -> Result<(), SimulationFault> {
        self.peaks.rest(self.scale);
        self.put_ready(self.last.len())?;
        Ok(())
    }

    /// Of a run that goes until it is stopped, at the time `at`: once it holds twice what it keeps, writes what it
    /// keeps into a new folder and names that one as the result. The one before stays for a look that began in it.
    fn drop_oldest(&mut self, at: f64) -> Result<(), SimulationFault> {
        let longest = self.longest;
        let Some(keep) = self.manifest.order.endless.map(|keeps| keeps.max(longest)) else {
            return Ok(());
        };
        let Some(writer) = self.writer.as_ref() else {
            return Ok(());
        };
        let long = writer.first().is_some_and(|first| at - first > 2.0 * keep);
        if !long && writer.rows() <= 2 * MOST_KEPT {
            return Ok(());
        }
        let from = writer.row_of(at - keep, MOST_KEPT);
        if from == 0 {
            return Ok(());
        }
        let next = self.base.join((self.moves + 1).to_string());
        std::fs::create_dir_all(&next).map_err(|error| self.disk_fault(error))?;
        let Some(writer) = self.writer.take() else {
            return Ok(());
        };
        let writer = writer
            .moved(&self.folder, &next, &self.sources, from)
            .map_err(|error| self.disk_fault(error))?;
        self.manifest.kept_from = writer.first();
        let first = writer.first().unwrap_or(at);
        self.manifest.peaks = self.manifest.peaks.take().filter(|peaks| peaks.reach(first));
        self.writer = Some(writer);
        self.manifest
            .write(&next)
            .map_err(|refusal| SimulationFault::new("host", refusal.message))?;
        let named = self.base.join("current.next");
        std::fs::write(&named, (self.moves + 1).to_string())
            .and_then(|()| std::fs::rename(&named, ResultFolder::current(&self.base)))
            .map_err(|error| self.disk_fault(error))?;
        // The folder before the one just left goes; of the base, its columns do.
        if self.moves > 1 {
            std::fs::remove_dir_all(self.base.join((self.moves - 1).to_string()))
                .map_err(|error| self.disk_fault(error))?;
        } else if self.moves == 1 {
            ResultFolder::drop_columns(&self.base).map_err(|error| self.disk_fault(error))?;
        }
        self.moves += 1;
        self.folder = next;
        Ok(())
    }

    /// Ends the result of a run that gave `output` after `elapsed` seconds, or `failed`.
    pub fn finish(mut self, output: Option<&RunOutput>, elapsed: f64) -> Result<(), SimulationFault> {
        if let Some(fault) = self.fault.take() {
            return Err(fault);
        }
        for row in self.levels.rest() {
            self.write(&row)?;
        }
        self.put_rest()?;
        let failed = output.is_none();
        if output.is_some_and(|output| output.stopped) && self.manifest.state == ResultState::Running {
            self.manifest.state = ResultState::Stopped;
        }
        if self.writer.is_none() {
            // One that failed or was stopped before its first row made nothing: the result before it stays.
            if failed || output.is_some_and(|output| output.stopped) {
                return Ok(());
            }
            self.writer = Some(self.start()?);
        }
        if let Some(output) = output {
            self.manifest.table = self.tabulated(output);
            let notes = self.table_notes();
            self.manifest.notes.extend(notes);
            self.manifest.notes.extend(output.notes.iter().cloned());
            let numbers = output.numbers();
            self.manifest.readings = self.readings(&numbers);
            if self.is_operating_point() {
                self.watch_at_rest(&numbers);
            }
            self.write_operating(&numbers)?;
        }
        if let Some(mark) = &mut self.manifest.fast {
            mark.report = output.and_then(|output| output.fast.clone());
            mark.short_levels = self.short.told();
        }
        let time = self.manifest.scale.as_ref().is_some_and(|scale| scale.name == TIME);
        self.manifest.notes.extend(self.told.notes(time));
        if let Some(writer) = self.writer.as_mut() {
            let flushed = writer.flush();
            self.manifest.rows = writer.rows();
            flushed.map_err(|error| self.disk_fault(error))?;
        }
        if self.manifest.state == ResultState::Running {
            self.manifest.state = if failed { ResultState::Failed } else { ResultState::Done };
        }
        self.manifest.elapsed = elapsed;
        self.manifest
            .write(&self.folder)
            .map_err(|refusal| SimulationFault::new("host", refusal.message))
    }

    /// The table of the answer `output`.
    fn tabulated(&self, output: &RunOutput) -> Option<ResultTable> {
        match &self.recording.table {
            Some(TablePlan::Roots) => Some(ResultTable::roots(output)),
            Some(TablePlan::Transfer) => Some(ResultTable::transfer(output, self.manifest.order.input_unit.as_deref())),
            Some(TablePlan::Sensitivity { params }) => Some(ResultTable::sensitivity(output, params)),
            None => output.table.clone(),
        }
    }

    /// What to tell with the table.
    fn table_notes(&self) -> Vec<String> {
        let Some(table) = &self.manifest.table else {
            return Vec::new();
        };
        let gainless = |row: &Vec<TableValue>| {
            matches!(row.as_slice(), [TableValue::Text(quantity), TableValue::Number(gain), _]
                if quantity == "Gain" && *gain == 0.0)
        };
        if self.recording.table == Some(TablePlan::Transfer) && table.rows.iter().any(gainless) {
            let note = "The gain is 0. This is a DC analysis: a capacitor is open and an inductor is a wire, so what \
                        passes a signal only as it changes passes nothing here.";
            return vec![note.to_string()];
        }
        let unmoved = |row: &Vec<TableValue>| matches!(row.as_slice(), [.., TableValue::Number(derivative), _] if *derivative == 0.0);
        if matches!(self.recording.table, Some(TablePlan::Sensitivity { .. })) && table.rows.iter().all(unmoved) {
            let note = "Every derivative is 0. Sensitivity is of the DC value of the output: with no DC source that \
                        drives it, or with a capacitor in the way, no param moves it.";
            return vec![note.to_string()];
        }
        Vec::new()
    }

    /// Whether the run is an operating point, which alone reads its parts and gives a value for each signal.
    fn is_operating_point(&self) -> bool {
        self.manifest.analysis == "op"
    }

    /// The value of each signal at the end of a run in time or of a sweep, which have one.
    fn ends(&self) -> Vec<Reading> {
        if !ENDING.contains(&self.manifest.analysis.as_str()) {
            return Vec::new();
        }
        let last = |column: usize| {
            let source = self.sources.get(column)?;
            source.of(&self.last).filter(|value| value.is_finite())
        };
        let reading = |signal: &SignalEntry| Reading {
            signal: signal.clone(),
            value: last(signal.column),
            coded: signal.coded.and_then(last),
        };
        self.manifest.signals.iter().map(reading).collect()
    }

    /// The values of an operating point, a reading for each signal.
    fn readings(&self, numbers: &HashMap<usize, f64>) -> Vec<Reading> {
        if !self.is_operating_point() {
            return self.ends();
        }
        let reading = |signal: &PlannedSignal| {
            let held = numbers.get(&signal.print).copied();
            let (value, coded) = if signal.states.is_empty() {
                (held, None)
            } else {
                let number = held.and_then(|held| State::number(signal.states.len(), signal.bits.unwrap_or(1), held));
                (number.map(|number| number as f64), held)
            };
            Reading {
                signal: ResultRecorder::entry(signal, 0, None),
                value,
                coded,
            }
        };
        self.recording.signals.iter().map(reading).collect()
    }

    /// Watches the one value of each net of an operating point, which gives no rows.
    fn watch_at_rest(&mut self, numbers: &HashMap<usize, f64>) {
        let nets = self.recording.signals.iter().filter(|signal| signal.probe.is_none());
        let (watched, values): (Vec<_>, Vec<f64>) = nets
            .filter_map(|signal| {
                let value = *numbers.get(&signal.print)?;
                Some((
                    (signal.name.clone(), signal.states.clone(), signal.bits.unwrap_or(1)),
                    value,
                ))
            })
            .unzip();
        let columns = watched.into_iter().enumerate();
        self.told = StateNotes::of(columns.map(|(column, (name, states, bits))| (name, column, states, bits)));
        self.told.see(0.0, &values);
    }

    /// Writes what an operating point gives of the parts.
    fn write_operating(&self, numbers: &HashMap<usize, f64>) -> Result<(), SimulationFault> {
        if !self.is_operating_point() {
            return Ok(());
        }
        let file = OperatingFile {
            run: self.manifest.run.clone(),
            grounded: self.recording.parts.grounded.clone(),
            parts: self.recording.parts.values(|print| numbers.get(&print).copied()),
            start: self.start.clone(),
        };
        file.write(&self.folder)
            .map_err(|refusal| SimulationFault::new("host", refusal.message))
    }

    /// The entry of a planned signal whose values are in `column`.
    fn entry(signal: &PlannedSignal, column: usize, phase: Option<[usize; 2]>) -> SignalEntry {
        SignalEntry {
            name: signal.name.clone(),
            unit: signal.unit.clone(),
            kind: signal.kind,
            terminals: signal.terminals.clone(),
            probe: signal.probe.clone(),
            column,
            coded: None,
            states: signal.states.iter().map(|state| state.text.clone()).collect(),
            bits: signal.bits,
            phase: phase.map(|[wrapped, _]| wrapped),
            unwrapped: phase.map(|[_, unwrapped]| unwrapped),
        }
    }

    /// The place of the column of source `source`, added when new.
    fn column_of(sources: &mut Vec<ColumnSource>, source: ColumnSource) -> usize {
        sources.iter().position(|each| *each == source).unwrap_or_else(|| {
            sources.push(source);
            sources.len() - 1
        })
    }
}

impl ResultRecorder {
    /// The signals of columns that name themselves: a value with its phase when the next columns give it.
    fn name_from(&mut self, columns: &[OutputColumn]) {
        for (place, column) in columns.iter().enumerate() {
            let Some((name, unit)) = column.named.as_ref().filter(|_| column.role != ColumnRole::Phase) else {
                continue;
            };
            let value = ResultRecorder::column_of(&mut self.sources, ColumnSource::Value(place));
            let paired = columns
                .get(place + 1)
                .is_some_and(|next| next.role == ColumnRole::Phase);
            let phase = paired.then(|| {
                [
                    ResultRecorder::column_of(&mut self.sources, ColumnSource::Value(place + 1)),
                    ResultRecorder::column_of(&mut self.sources, ColumnSource::Unwrapped(place + 1)),
                ]
            });
            let signal = PlannedSignal {
                name: name.clone(),
                unit: unit.clone(),
                kind: SignalKind::Quantity,
                terminals: Vec::new(),
                probe: None,
                print: 0,
                changes: None,
                states: Vec::new(),
                bits: None,
            };
            self.manifest.signals.push(ResultRecorder::entry(&signal, value, phase));
        }
    }
}

impl RowSink for ResultRecorder {
    fn columns(&mut self, columns: &[OutputColumn]) {
        self.scale = columns
            .iter()
            .position(|column| column.role == ColumnRole::Scale)
            .unwrap_or(0);
        let place = |print: usize, phase: bool| {
            columns
                .iter()
                .position(|column| column.print == Some(print) && (column.role == ColumnRole::Phase) == phase)
        };
        self.sources.clear();
        self.manifest.signals.clear();
        if self.recording.from_columns {
            self.name_from(columns);
            return;
        }
        let watched = self.recording.signals.iter().filter(|signal| signal.probe.is_none());
        self.told = StateNotes::of(watched.filter_map(|signal| {
            let column = place(signal.print, false)?;
            Some((
                signal.name.clone(),
                column,
                signal.states.clone(),
                signal.bits.unwrap_or(1),
            ))
        }));
        self.levels = LevelChanges::of(&self.recording.signals, |print| place(print, false), columns.len());
        for signal in &self.recording.signals {
            let Some(value) = place(signal.print, false) else {
                continue;
            };
            // What has states is kept as its number, which every view reads, and as what each wire holds.
            let states = (!signal.states.is_empty()).then_some(ColumnSource::Number {
                place: value,
                count: signal.states.len(),
                bits: signal.bits.unwrap_or(1),
            });
            let source = states.unwrap_or(ColumnSource::Value(value));
            let column = ResultRecorder::column_of(&mut self.sources, source);
            let coded = states.map(|_| ResultRecorder::column_of(&mut self.sources, ColumnSource::Value(value)));
            let phase = place(signal.print, true).map(|phase| {
                [
                    ResultRecorder::column_of(&mut self.sources, ColumnSource::Value(phase)),
                    ResultRecorder::column_of(&mut self.sources, ColumnSource::Unwrapped(phase)),
                ]
            });
            let entry = ResultRecorder::entry(signal, column, phase);
            self.manifest.signals.push(SignalEntry { coded, ..entry });
        }
    }

    fn row(&mut self, values: &[f64]) -> ControlFlow<()> {
        let written = self.write_row(values);
        self.go_on(written)
    }

    fn change(&mut self, time: f64, stream: &str, value: f64) -> ControlFlow<()> {
        self.short.see(time, stream, value);
        let mut written = Ok(true);
        for row in self.levels.take(time, stream, value) {
            written = self.write(&row);
            if !matches!(written, Ok(true)) {
                break;
            }
        }
        self.go_on(written)
    }

    fn held(&mut self) {
        if let Err(fault) = self.put_rest() {
            self.fault = Some(fault);
        }
        let Some(writer) = self.writer.as_mut() else {
            return;
        };
        if let Err(error) = writer.flush() {
            self.fault = Some(self.disk_fault(error));
        }
    }
}

impl ResultRecorder {
    /// Whether a run may go on after a write that gave `written`; a fault is kept for the end.
    fn go_on(&mut self, written: Result<bool, SimulationFault>) -> ControlFlow<()> {
        match written {
            Ok(true) => ControlFlow::Continue(()),
            Ok(false) => ControlFlow::Break(()),
            Err(fault) => {
                self.fault = Some(fault);
                ControlFlow::Break(())
            }
        }
    }
}
