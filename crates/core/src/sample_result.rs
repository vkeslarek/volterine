//! A project with a long transient that a program writes, not a simulation: what the speed of the results area is
//! measured on. The rows go through the recorder of a run, so that the files are those a run leaves.

use std::f64::consts::TAU;
use std::ops::ControlFlow;
use std::path::{Path, PathBuf};
use std::time::Instant;

use crate::catalog::Catalog;
use crate::design::{Analysis, Design};
use crate::generator::Generator;
use crate::piperine::{ColumnRole, OutputColumn, RowSink, RunOutput};
use crate::project_folder::ProjectFolder;
use crate::refusal::Refusal;
use crate::results::derived::ExpressionQuery;
use crate::results::manifest::SignalKind;
use crate::results::reader::{ColumnQuery, ResultReader};
use crate::results::recording::{PlannedSignal, ResultRecorder};
use crate::run_plan::RunPlan;

/// The signals of the sample: the curves of the one plot the speed targets speak of.
const SIGNALS: usize = 6;

/// The seconds between two rows.
const STEP: f64 = 1e-9;

/// Rows between two peaks of one row.
const BETWEEN_PEAKS: usize = 1_000_003;

/// The circuit of the sample: a source and a resistor, with a probe for each curve. The curves are made up.
const DESIGN: &str = include_str!("../sample/design.json");

/// The parts added to the sheet of a measure of gestures, so that a zoom of it costs what a full sheet's does.
const CROWD: usize = 200;

/// The file a measure of gestures leaves its figures in, beside where the sample was.
const GESTURES: &str = "volterine-gestures.txt";

/// Making the sample.
pub struct SampleResult;

impl SampleResult {
    /// Makes the project `speed` in `parent` with a transient of `rows` rows, and answers its folder.
    pub fn write(parent: &Path, rows: usize, crowd: usize, catalog: &Catalog) -> Result<PathBuf, Refusal> {
        let since = Instant::now();
        let design: Design = serde_json::from_str(DESIGN).map_err(|error| Refusal::new(error.to_string()))?;
        let folder = ProjectFolder::create(parent, "speed")?;
        let source = folder.save(&design, catalog)?;
        let generator = Generator::new(catalog).reading(&folder.directory);
        let plan = RunPlan::of(&design, Analysis::Transient, &source, &generator, None)
            .map_err(|issues| Refusal::new(format!("the sample cannot be planned: {issues:?}")))?;
        let mut recording = plan.recording;
        recording.signals = (0..SIGNALS).map(SampleResult::signal).collect();
        let mut recorder = ResultRecorder::new(&folder.directory, &plan.order, recording);
        recorder.columns(&SampleResult::columns());
        let mut row = [0.0; SIGNALS + 1];
        for place in 0..rows {
            SampleResult::fill(&mut row, place);
            if recorder.row(&row) == ControlFlow::Break(()) {
                break;
            }
        }
        let output = RunOutput {
            stopped: false,
            fast: None,
            notes: Vec::new(),
            columns: SampleResult::columns(),
            rows: Vec::new(),
            row_prints: Vec::new(),
            emitted: Vec::new(),
            table: None,
        };
        recorder
            .finish(Some(&output), since.elapsed().as_secs_f64())
            .map_err(|fault| Refusal::new(fault.message))?;
        if crowd > 0 {
            folder.save(&SampleResult::crowded(design, crowd), catalog)?;
        }
        Ok(folder.directory)
    }

    /// The numbers a reader of its own reads of the sample's files for a summary, a window and a spread of two curves
    /// and the mean of one, as a line for each.
    fn work(directory: &Path, rows: usize, catalog: &Catalog) -> Result<Vec<String>, Refusal> {
        let design: Design = serde_json::from_str(DESIGN).map_err(|error| Refusal::new(error.to_string()))?;
        let reader = ResultReader::default();
        let mut lines = Vec::new();
        let mut read = |name: &str, before: u64| {
            lines.push(format!("{name}: {} numbers read", reader.numbers_read() - before));
        };
        let listed = reader.list(directory, &design, catalog, &[]);
        read("summary", 0);
        let Some(summary) = listed.first() else {
            return Err(Refusal::new("the sample has no result"));
        };
        let query = ColumnQuery {
            directory: directory.to_path_buf(),
            analysis: summary.analysis.clone(),
            run: summary.run.clone(),
            columns: vec![0, 1],
            from: 0.0,
            to: rows as f64 * STEP,
            pixels: 858,
            logarithmic: false,
            first: 0,
            count: 0,
            plot: 0,
        };
        let before = reader.numbers_read();
        reader.window(&query)?;
        read("window, 2 curves", before);
        let before = reader.numbers_read();
        reader.spread(&query)?;
        read("spread, 2 curves", before);
        let before = reader.numbers_read();
        let mean = ExpressionQuery {
            directory: query.directory,
            analysis: query.analysis,
            run: query.run,
            design,
            text: "mean(out1)".to_string(),
            from: None,
            to: None,
        };
        reader.measurement(&mean, catalog)?;
        read("mean", before);
        Ok(lines)
    }

    /// `design` with `crowd` copies of its first part beside it, joined to nothing: the run is already made.
    fn crowded(mut design: Design, crowd: usize) -> Design {
        if let Some(first) = design.components.first().cloned() {
            for place in 0..crowd {
                let mut part = first.clone();
                part.id = String::new();
                part.name = format!("R{}", place + 100);
                let (column, row) = (place % 20, place / 20);
                part.at = [column as i32 * 8, 20 + row as i32 * 6];
                design.components.push(part);
            }
        }
        design
    }

    /// The signal of place `place`.
    fn signal(place: usize) -> PlannedSignal {
        let number = place + 1;
        PlannedSignal {
            bits: None,
            name: format!("out{number}"),
            unit: "V".to_string(),
            kind: SignalKind::Voltage,
            // Each is what a probe of the sample's drawing reads, so that the window finds it on the drawing.
            terminals: vec!["R1.p".to_string()],
            probe: Some(format!("out{number}")),
            print: place,
            changes: None,
            states: Vec::new(),
        }
    }

    /// The columns of the rows: the time and each signal.
    fn columns() -> Vec<OutputColumn> {
        let time = OutputColumn {
            name: "time".to_string(),
            role: ColumnRole::Scale,
            print: None,
            named: None,
        };
        let signals = (0..SIGNALS).map(|place| OutputColumn {
            name: format!("out{}", place + 1),
            role: ColumnRole::Value,
            print: Some(place),
            named: None,
        });
        std::iter::once(time).chain(signals).collect()
    }

    /// The row of place `place`: sines of different frequencies, each with a peak of one row now and then.
    fn fill(row: &mut [f64; SIGNALS + 1], place: usize) {
        let time = place as f64 * STEP;
        let mut frequency = 300.0;
        for (column, value) in row.iter_mut().enumerate() {
            if column == 0 {
                *value = time;
                continue;
            }
            let peak = if place % BETWEEN_PEAKS == column * 1000 {
                1.5
            } else {
                0.0
            };
            *value = column as f64 * 0.5 + (TAU * frequency * time).sin() + peak;
            frequency *= 2.3;
        }
    }
}

/// The memory a program holds, as the system counts it.
pub struct ProcessMemory;

impl ProcessMemory {
    /// The resident memory of this process and of each process it started, in bytes: of this one first. Nothing where
    /// the system has no `/proc`.
    pub fn resident() -> Option<(u64, u64)> {
        let own = std::process::id();
        let mine = ProcessMemory::of(own)?;
        let children = std::fs::read_dir("/proc")
            .ok()?
            .filter_map(|entry| entry.ok()?.file_name().to_str()?.parse::<u32>().ok())
            .filter(|number| ProcessMemory::field(*number, "PPid:") == Some(u64::from(own)))
            .filter_map(ProcessMemory::of)
            .sum();
        Some((mine, children))
    }

    /// The resident memory of the process `number`, in bytes.
    fn of(number: u32) -> Option<u64> {
        ProcessMemory::field(number, "VmRSS:").map(|kibibytes| kibibytes * 1024)
    }

    /// The first number of the line of the state of the process `number` that begins with `name`.
    fn field(number: u32, name: &str) -> Option<u64> {
        let state = std::fs::read_to_string(format!("/proc/{number}/status")).ok()?;
        let line = state.lines().find(|line| line.starts_with(name))?;
        line.split_whitespace().nth(1)?.parse().ok()
    }
}

/// A measure of speed under way: the sample on the disk, and the memory before the window showed it.
pub struct SpeedSample {
    /// The folder the sample's project is in, removed at the end.
    parent: PathBuf,
    /// The project.
    pub directory: PathBuf,
    /// The rows it has.
    rows: usize,
    /// Whether the gestures of the window are measured, not the speed of the results area alone.
    gestures: bool,
    /// What the core reads to answer each thing the window asks of it first.
    work: Vec<String>,
    /// The memory before, of this process and of those it started.
    before: std::sync::Mutex<Option<(u64, u64)>>,
}

impl SpeedSample {
    /// Writes a sample of `rows` rows under the system's temporary folder.
    pub fn make(rows: usize, gestures: bool, catalog: &Catalog) -> Result<SpeedSample, Refusal> {
        // On a disk, as a project is: the temporary folder of many systems is memory.
        let disk = Path::new("/var/tmp");
        let base = if disk.is_dir() {
            disk.to_path_buf()
        } else {
            std::env::temp_dir()
        };
        let parent = base.join(format!("volterine-speed-{}", std::process::id()));
        std::fs::create_dir_all(&parent).map_err(|error| Refusal::file(&parent, &error))?;
        let directory = SampleResult::write(&parent, rows, if gestures { CROWD } else { 0 }, catalog)?;
        Ok(SpeedSample {
            parent,
            work: SampleResult::work(&directory, rows, catalog)?,
            directory,
            rows,
            gestures,
            before: std::sync::Mutex::new(None),
        })
    }

    /// What the window is told when it asks what to measure.
    pub fn order(&self) -> serde_json::Value {
        if let Ok(mut before) = self.before.lock() {
            before.get_or_insert_with(|| ProcessMemory::resident().unwrap_or_default());
        }
        serde_json::json!({
            "directory": self.directory,
            "rows": self.rows,
            "signals": SIGNALS,
            "gestures": self.gestures,
        })
    }

    /// The figures of the window with those of the memory, as the lines to print. The sample is removed.
    pub fn report(&self, lines: &[String]) -> String {
        let mut printed = vec![format!(
            "Speed of the results area, {} rows of {SIGNALS} signals",
            self.rows
        )];
        printed.extend(self.work.iter().cloned());
        printed.extend_from_slice(lines);
        let before = self.before.lock().ok().and_then(|before| *before);
        if let (Some((own, started)), Some((own_now, started_now))) = (before, ProcessMemory::resident()) {
            let grown = |now: u64, then: u64| now.saturating_sub(then) as f64 / 1e6;
            let signal = grown(own_now, own) / SIGNALS as f64;
            printed.push(format!(
                "AR-43 memory of the app: grew {:.0} MB, {signal:.1} MB a signal (target 15 MB a signal)",
                grown(own_now, own)
            ));
            if started > 0 || started_now > 0 {
                printed.push(format!(
                    "AR-43 memory of the processes of the page: grew {:.0} MB (target 50 MB, of a board of six plots)",
                    grown(started_now, started)
                ));
            }
        }
        if let Err(error) = std::fs::remove_dir_all(&self.parent) {
            printed.push(format!("the sample stays in {}: {error}", self.parent.display()));
        }
        if self.gestures {
            let path = self.parent.with_file_name(GESTURES);
            match std::fs::write(&path, printed.join("\n")) {
                Ok(()) => printed.push(format!("written to {}", path.display())),
                Err(error) => printed.push(format!("{} was not written: {error}", path.display())),
            }
        }
        printed.join("\n")
    }
}
