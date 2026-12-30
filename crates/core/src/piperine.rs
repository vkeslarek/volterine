//! The only code that names Piperine: reflection of its parts, the check of a project and its runs.

use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::ops::ControlFlow;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use piperine_analog_solver::error::{AnalogError, RunError};
use piperine_analog_solver::math::integration::Integrator;
use piperine_api::noise::{NoiseOutput, NoiseProbe};
use piperine_api::{
    Advanced, CancelToken, CircuitFaultKind, CircuitFaultText, Failure, FastReport, HostValue, Progress, Project,
    Record, RecordField, RequestOverrides, RunSink, Session, SessionState, Settings, Shown, StopReason, Table,
    TableCell,
};
use piperine_language::pom::{
    Declaration, DeclarationKind, DeclaredFieldsForm, Design, Direction, Namespace, Reflect, ReflectedExpression,
    ReflectedModule, ReflectedParam, ReflectedPort, StructData,
};
use piperine_solver::prelude::{
    AcSweepAnalysisOptions, CircuitBuilder, NoiseAnalysisOptions, NoiseContribution, Solver,
};
use piperine_transpile::BuildStep;

use crate::compiler::Compilers;
use crate::expression::waveform::{COARSE_NOISE, Points};
use crate::generator::{GUARDED, WATCHED};
use crate::library::Library;
use crate::pacer::Pacer;
use crate::quantity::Quantity;
use crate::refusal::Refusal;
use crate::results::peaks::AskedSpan;
use crate::results::table::ResultTable;

/// The type of a param as far as a form field is concerned.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ParamKind {
    /// A real number.
    Real,
    /// A whole number.
    Integer,
    /// True or false.
    Boolean,
    /// A variant of an enum.
    Choice,
    /// A list of pairs, such as of time and value.
    Points,
    /// A list of levels, written as `0110`.
    Bits,
    /// A list of numbers, such as the coefficients of a polynomial.
    Numbers,
    /// One sign, `+` or `-`, for each of a list of inputs.
    Signs,
    /// Rows of numbers: a matrix, or a table of whole numbers.
    Matrix,
    /// A list of whole numbers, the words of a memory.
    Words,
    /// The waveform of a source.
    Waveform,
    /// Words.
    Text,
    /// A type a form cannot hold.
    Unsupported,
}

/// One param of a module, as Piperine declares it.
#[derive(Debug, Clone, serde::Serialize)]
pub struct ParamSpec {
    /// Its name.
    pub name: String,
    /// What the panel calls it.
    pub title: String,
    /// Its unit, empty when it has none.
    pub unit: String,
    /// What a field may hold.
    pub kind: ParamKind,
    /// The type as written.
    pub written_type: String,
    /// The default as written, if it has one.
    pub default: Option<String>,
    /// The `where` condition, if it has one.
    pub condition: Option<String>,
    /// Its doc comment.
    pub description: String,
    /// Whether it must be given.
    pub required: bool,
    /// The variants of a choice.
    pub variants: Vec<String>,
}

/// The way a value goes through a port that says so.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PortDirection {
    /// Into the module.
    In,
    /// Out of the module.
    Out,
}

/// One port of a module, as Piperine declares it.
#[derive(Debug, Clone, serde::Serialize)]
pub struct PortSpec {
    /// Its name.
    pub name: String,
    /// The type it is written with, without the brackets of an array.
    pub nature: String,
    /// The way its value goes, when it says so.
    pub direction: Option<PortDirection>,
    /// Whether it is an array, whose length is the module's `N`.
    pub array: bool,
}

/// The solver's functions that read what a quantity was some time before.
const PAST: Calls = Calls {
    names: &["delay", "delay_within", "convolve"],
    definitions: false,
};

/// The events that come by their time alone.
const TIMERS: Calls = Calls {
    names: &["every"],
    definitions: true,
};

/// The integral that a phase is.
const PHASE: Calls = Calls {
    names: &["idt"],
    definitions: false,
};

/// The events that come by themselves: timers, and the crossings of the analog circuit.
const EVENTS: Calls = Calls {
    names: &["every", "at", "above", "cross"],
    definitions: true,
};

/// The instances within instances that are looked into for a call.
const CALL_DEPTH: usize = 4;

/// Calls looked for in a module of the library: in its behaviours, and in those of the modules it instantiates.
struct Calls {
    /// The names of what is called.
    names: &'static [&'static str],
    /// Whether what the module defines is looked into too, where its events are named. A param may bear the name of a
    /// function of the past, so those are looked for in behaviours alone.
    definitions: bool,
}

impl Calls {
    /// Whether `module` calls one of them, looking `depth` instances down.
    fn made_by(&self, module: ReflectedModule<'_>, depth: usize) -> bool {
        let statements = module
            .behaviors()
            .into_iter()
            .flat_map(|behavior| behavior.statements())
            .flat_map(|statement| statement.children());
        let named = if self.definitions { module.lets() } else { Vec::new() };
        let defined = named.into_iter().map(|each| each.value());
        let mut pending: Vec<ReflectedExpression<'_>> = statements.chain(defined).collect();
        while let Some(expression) = pending.pop() {
            let target = expression.target();
            if target
                .and_then(|found| found.name())
                .is_some_and(|name| self.names.contains(&name))
            {
                return true;
            }
            pending.extend(expression.children());
        }
        let inner = module.instances().into_iter().filter_map(|instance| instance.module());
        depth > 0 && inner.into_iter().any(|each| self.made_by(each, depth - 1))
    }
}

/// One module of the standard library.
#[derive(Debug, Clone, serde::Serialize)]
pub struct ModuleSpec {
    /// Its name.
    pub name: String,
    /// The namespace to import it from, such as `std::spice::passive`, or `crate::port` for a carried one.
    pub namespace: String,
    /// Its ports in order.
    pub ports: Vec<PortSpec>,
    /// Its params in order.
    pub params: Vec<ParamSpec>,
    /// Whether it reads what its quantities were some time before, as a line does.
    pub keeps_past: bool,
    /// Whether its own timers switch it, or its own crossings switch logic it gives, as a clock and a comparator do.
    pub switches_itself: bool,
    /// Whether it gives logic switched by events of a phase it integrates, which never comes back.
    pub phase_grows: bool,
}

impl ModuleSpec {
    /// The port that a terminal named `name` stands for: `a` for both `a` and `a[1]`.
    pub fn port(&self, name: &str) -> Option<&PortSpec> {
        let base = name.split('[').next().unwrap_or(name);
        self.ports.iter().find(|port| port.name == base)
    }

    /// The param named `name`.
    pub fn param(&self, name: &str) -> Option<&ParamSpec> {
        self.params.iter().find(|param| param.name == name)
    }
}

/// An enum a choice param takes.
#[derive(Debug, Clone, serde::Serialize)]
pub struct EnumSpec {
    /// Its name.
    pub name: String,
    /// The namespace to import it from.
    pub namespace: String,
    /// Its variants.
    pub variants: Vec<String>,
}

/// What reflection told about the modules asked for.
#[derive(Debug, Clone)]
pub struct Reflection {
    /// The modules.
    pub modules: Vec<ModuleSpec>,
    /// The enums of the files read.
    pub enums: Vec<EnumSpec>,
    /// The names of the constants and of the bare values every source sees, such as `PI`.
    pub values: Vec<String>,
}

/// A fault Piperine found.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct SimulationFault {
    /// The stage that failed, such as `typeck` or `solver`.
    pub stage: String,
    /// What went wrong.
    pub message: String,
    /// The line of `src/lib.msl`, from 1, when the fault has one.
    pub line: Option<usize>,
    /// The code Piperine gives it, such as `E0503`.
    #[serde(default)]
    pub code: Option<String>,
    /// What of the circuit it concerns, as Piperine names each: `node Top.n4 (Top.R2.p)`, `flow of Top.V1 (b0.flow)`.
    #[serde(default)]
    pub names: Vec<String>,
}

impl SimulationFault {
    /// A fault that has its stage and its text alone.
    pub fn new(stage: impl Into<String>, message: impl Into<String>) -> SimulationFault {
        SimulationFault {
            stage: stage.into(),
            message: message.into(),
            line: None,
            code: None,
            names: Vec::new(),
        }
    }
}

/// What a run is asked to do.
#[derive(Debug, Clone, Default, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct RunOrder {
    /// The analysis as Piperine knows it, such as `op`, `ac`, `noise` or `pss`.
    pub analysis: String,
    /// Temperature in degrees Celsius.
    pub temperature: Option<f64>,
    /// End of a transient.
    pub stop: Option<f64>,
    /// The largest step of a transient or of a periodic steady state.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_step: Option<f64>,
    /// The fast step of a fast transient: the smallest detail it keeps. None for a precise run.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fast_step: Option<f64>,
    /// A transient that goes until it is stopped: the simulated seconds it keeps, `stop` being the stretch it goes at
    /// a time. None for a run that ends at its stop.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub endless: Option<f64>,
    /// The param of a DC sweep, such as `V1.dc`.
    pub sweep: Option<String>,
    /// Start of a sweep.
    pub from: Option<f64>,
    /// End of a sweep.
    pub to: Option<f64>,
    /// Increment of a DC sweep.
    pub step: Option<f64>,
    /// Points per decade of a sweep over frequency.
    pub per_decade: Option<u32>,
    /// The source a noise, transfer or pole-zero analysis takes as its input, by its path.
    #[serde(default)]
    pub input: Option<String>,
    /// The net it takes as its output.
    #[serde(default)]
    pub output: Option<String>,
    /// The params a sensitivity is taken against, each `instance.param`.
    #[serde(default)]
    pub wrt: Vec<String>,
    /// The period of a periodic steady state.
    #[serde(default)]
    pub period: Option<f64>,
    /// How long it settles before it looks for the period.
    #[serde(default)]
    pub tstab: Option<f64>,
    /// The nets of the S-parameter ports, in the order of their numbers.
    #[serde(default)]
    pub ports: Vec<String>,
    /// The reference impedance of each.
    #[serde(default)]
    pub z0: Vec<f64>,
    /// The number the person gave each, which the names of the S parameters carry.
    #[serde(default)]
    pub port_numbers: Vec<u32>,
    /// The unit of what the input source gives, `V` or `A`; none without one.
    #[serde(default)]
    pub input_unit: Option<String>,
    /// The signals to print.
    pub print: Vec<String>,
    /// The steps a transient may take, `MOST_STEPS` when not given: a test gives a few to see that the limit is the
    /// one Piperine holds.
    #[serde(default)]
    pub max_steps: Option<u32>,
    /// Whether to keep what the design emits, to compare with the table.
    pub keep_emitted: bool,
    /// Flags of the source, such as `U1.looped`, that this run sets true; what is compiled is the same.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub held: Vec<String>,
    /// Levels of the source, such as `U1.starts`, that this run sets.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub levels: BTreeMap<String, bool>,
}

impl RunOrder {
    /// Whether `other` asks the same analysis with the same settings, whatever signals each prints and however fast
    /// each runs: a fast result says so by itself.
    pub fn same_settings(&self, other: &RunOrder) -> bool {
        let bare = |order: &RunOrder| RunOrder {
            print: Vec::new(),
            keep_emitted: false,
            fast_step: None,
            endless: None,
            ..order.clone()
        };
        bare(self) == bare(other)
    }
}

/// A value a model reports at an operating point.
#[derive(Debug, Clone, PartialEq)]
pub struct ModelVariable {
    /// The instance it is of.
    pub instance: String,
    /// Its name in the model.
    pub name: String,
    /// How a run is asked to print it.
    pub path: String,
    /// What the model says of it.
    pub about: String,
}

/// How far a run got.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum RunEvent {
    /// `rustc` is building the design.
    Compiling,
    /// What every circuit shares is being built, the first time on this machine.
    Preparing,
    /// The analysis runs.
    Running,
    /// A transient goes this many simulated seconds in a second.
    Pace(f64),
    /// A transient reached `share` of its stop time.
    Share(f64),
    /// A transient holds at this time, in seconds, until it is told to go on.
    Paused(f64),
    /// A transient that held goes on.
    Going,
}

/// What a column of a result shows.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ColumnRole {
    /// The scale: time, swept value or frequency; or a name in an operating point.
    Scale,
    /// A value.
    Value,
    /// The magnitude of a phasor.
    Magnitude,
    /// The phase of a phasor, in degrees.
    Phase,
}

/// A column of a result.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct OutputColumn {
    /// Its name.
    pub name: String,
    /// What it shows.
    pub role: ColumnRole,
    /// The printed signal it shows, by place.
    pub print: Option<usize>,
    /// What the signal is called and its unit, for a column that answers no printed signal.
    #[serde(default)]
    pub named: Option<(String, String)>,
}

/// One value of a result.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(untagged)]
pub enum OutputCell {
    /// A number; a value that is not finite is absent.
    Number(f64),
    /// A name.
    Text(String),
    /// Nothing.
    Absent,
}

/// What takes the rows of a sweep or a transient as they are made.
pub trait RowSink {
    /// The columns of the rows that follow, the scale first.
    fn columns(&mut self, columns: &[OutputColumn]);

    /// One row, a number for each column; `NaN` where there is none. `Break` ends the run.
    fn row(&mut self, values: &[f64]) -> ControlFlow<()>;

    /// A value that changed at `time`, which may fall between two rows, told before the rows after it. `stream` is
    /// the name the source gave the change; `Break` ends the run.
    fn change(&mut self, time: f64, stream: &str, value: f64) -> ControlFlow<()>;

    /// Makes everything given so far readable: the run holds.
    fn held(&mut self) {}
}

/// What a run gave besides the rows handed to its sink.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct RunOutput {
    /// The columns.
    pub columns: Vec<OutputColumn>,
    /// The rows of an operating point; those of the other analyses went to the sink.
    pub rows: Vec<Vec<OutputCell>>,
    /// In an operating point, the printed signal of each row.
    pub row_prints: Vec<Option<usize>>,
    /// The fields of each `probe` record, when they were kept.
    pub emitted: Vec<Vec<(String, f64)>>,
    /// The table an analysis gives beside its curves, such as the noise of each part.
    #[serde(default)]
    pub table: Option<ResultTable>,
    /// What the run has to tell: the words of a part that ended it.
    #[serde(default)]
    pub notes: Vec<String>,
    /// Whether a transient was ended before its stop because it was asked to.
    #[serde(default)]
    pub stopped: bool,
    /// What a fast run did not check, as Piperine counted it; none for a precise run.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fast: Option<FastCounts>,
}

/// What a fast run accepted without testing it.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct FastCounts {
    /// Steps accepted without the test of their error.
    pub untested_steps: usize,
    /// Steps accepted in all.
    pub steps: usize,
    /// The share of the run's time the untested steps cover, from 0 to 1.
    pub untested_time: f64,
    /// Steps taken under a bound that was raised to the fast step.
    pub raised_bounds: usize,
    /// Steps shorter than the fast step: instants closer together than it.
    pub close_points: usize,
    /// The shortest of those distances in seconds; 0 when there is none.
    pub closest: f64,
    /// Pulses shorter than the fast step; 0 does not say that the run is right.
    pub pulses: usize,
    /// The first of them.
    pub first_pulse: Option<FirstPulse>,
}

/// The first pulse shorter than the fast step.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct FirstPulse {
    /// When, in seconds.
    pub time: f64,
    /// The path of its node, the top left out.
    pub path: String,
}

impl FastCounts {
    /// Our copy of a report of Piperine.
    fn of(report: &FastReport) -> FastCounts {
        let first_pulse = report.first_pulse.as_ref().map(|(time, path)| FirstPulse {
            time: *time,
            path: path.strip_prefix("Top.").unwrap_or(path).to_string(),
        });
        FastCounts {
            untested_steps: report.untested_steps,
            steps: report.steps,
            untested_time: report.untested_time,
            raised_bounds: report.raised_bounds,
            close_points: report.close_points,
            closest: report.closest,
            pulses: report.pulses,
            first_pulse,
        }
    }
}

impl OutputCell {
    /// The number of the cell, when it holds one.
    pub fn number(&self) -> Option<f64> {
        match self {
            OutputCell::Number(value) => Some(*value),
            OutputCell::Text(_) | OutputCell::Absent => None,
        }
    }

    /// The number the cell holds or spells, which is how a model's integer comes.
    fn read(&self) -> Option<f64> {
        match self {
            OutputCell::Text(text) => text.parse().ok(),
            OutputCell::Number(_) | OutputCell::Absent => self.number(),
        }
    }
}

impl RunOutput {
    /// The number of each printed signal of an operating point, by its place in the order.
    pub fn numbers(&self) -> HashMap<usize, f64> {
        let value = self.columns.iter().position(|column| column.role == ColumnRole::Value);
        let Some(value) = value else {
            return HashMap::new();
        };
        self.rows
            .iter()
            .zip(&self.row_prints)
            .filter_map(|(row, print)| Some(((*print)?, row.get(value)?.read()?)))
            .collect()
    }

    /// The value of the printed signal `print` in an operating point.
    pub fn reading(&self, print: usize) -> Option<f64> {
        self.numbers().remove(&print)
    }

    /// The answer of a run whose rows all went to its sink.
    fn without_rows(emitted: Vec<Vec<(String, f64)>>) -> RunOutput {
        RunOutput {
            columns: Vec::new(),
            rows: Vec::new(),
            row_prints: Vec::new(),
            emitted,
            table: None,
            notes: Vec::new(),
            stopped: false,
            fast: None,
        }
    }
}

/// What is wanted of the run under way.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum Wanted {
    /// That it go to its end.
    #[default]
    Go,
    /// That it hold where it is.
    Hold,
    /// That it end where it is.
    End,
}

/// How a run under way is spoken to from another thread: it holds, goes on or ends at its next accepted step.
#[derive(Debug, Default)]
pub struct RunControl {
    /// What is wanted, and the token of the attempt under way.
    asked: Mutex<(Wanted, CancelToken)>,
    /// Told when what is wanted changes.
    told: Condvar,
    /// The simulated seconds a transient goes in a second; none goes as fast as it can.
    pace: Mutex<Option<f64>>,
    /// The simulated time a live run is asked to keep.
    span: Arc<AskedSpan>,
}

impl RunControl {
    /// Asks a transient to hold.
    pub fn hold(&self) {
        self.ask(Wanted::Hold);
    }

    /// Asks a held transient to go on.
    pub fn go(&self) {
        self.ask(Wanted::Go);
    }

    /// Asks the run to end with what it has made; nothing takes this back.
    pub fn end(&self) {
        self.ask(Wanted::End);
    }

    /// Holds a transient to `rate` simulated seconds in a second, or lets it go as fast as it can.
    pub fn pace(&self, rate: Option<f64>) {
        *self.pace.lock().unwrap_or_else(PoisonError::into_inner) = rate.filter(|rate| *rate > 0.0);
    }

    /// Asks a live run to keep `seconds` of simulated time.
    pub fn keep(&self, seconds: f64) {
        self.span.ask(seconds);
    }

    /// The time asked to be kept, which what records the run follows.
    pub(crate) fn span(&self) -> Arc<AskedSpan> {
        Arc::clone(&self.span)
    }

    /// The pace asked now.
    fn rate(&self) -> Option<f64> {
        *self.pace.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Whether the run is wanted to go.
    pub(crate) fn goes(&self) -> bool {
        self.wanted() == Wanted::Go
    }

    /// What is asked, also after a panic of another thread.
    fn asked(&self) -> MutexGuard<'_, (Wanted, CancelToken)> {
        self.asked.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Takes what is wanted now.
    fn ask(&self, wanted: Wanted) {
        let mut asked = self.asked();
        if asked.0 != Wanted::End {
            asked.0 = wanted;
        }
        if asked.0 != Wanted::Go {
            asked.1.cancel();
        }
        self.told.notify_all();
    }

    /// What is wanted now.
    fn wanted(&self) -> Wanted {
        self.asked().0
    }

    /// The token of a new attempt, already cancelled when the run is not wanted to go.
    fn attempt(&self) -> CancelToken {
        let mut asked = self.asked();
        asked.1 = CancelToken::new();
        if asked.0 != Wanted::Go {
            asked.1.cancel();
        }
        asked.1.clone()
    }

    /// Waits while the run is to hold; a run that goes on has its token reset.
    fn wait(&self) -> Wanted {
        let held = |asked: &mut (Wanted, CancelToken)| asked.0 == Wanted::Hold;
        let asked = self
            .told
            .wait_while(self.asked(), held)
            .unwrap_or_else(PoisonError::into_inner);
        if asked.0 == Wanted::Go {
            asked.1.reset();
        }
        asked.0
    }
}

/// What watches a run of Piperine.
struct Watch<'events, 'rows> {
    /// Where events go.
    events: &'events mut dyn FnMut(RunEvent),
    /// Where the rows of a transient go.
    rows: &'rows mut dyn RowSink,
    /// The row being handed over.
    row: Vec<f64>,
    /// Whether the run is a transient, whose columns the sink already has.
    transient: bool,
    /// Whether the run goes until it is stopped, so that no share of it is done.
    endless: bool,
    /// Whether the run is a sweep whose rows are handed over as they are made.
    sweep: Option<&'rows RunOrder>,
    /// The columns told to the sink for a sweep.
    told: Vec<OutputColumn>,
    /// Asks the run to stop.
    cancel: CancelToken,
    /// What holds a transient and its pace.
    control: &'rows RunControl,
    /// The pace of a transient.
    pacer: Pacer,
    /// Whether the sink took no more, so that the run cannot go on.
    broken: bool,
    /// The records kept.
    emitted: Vec<Vec<(String, f64)>>,
    /// Whether records are kept.
    keep: bool,
    /// Why a model stopped the run, when one did: its instance and what it said.
    fatal: Option<(String, String)>,
    /// What a part said as it ended the run, or logged on its way.
    said: Vec<String>,
    /// The parts and words of what was logged, each told once.
    logged: BTreeSet<(String, String)>,
}

impl RunSink for Watch<'_, '_> {
    fn record(&mut self, record: &Record) {
        self.fatal = self.fatal.take().or_else(|| Watch::stopped_by(record));
        self.said.extend(Watch::ended_by(record));
        self.tell(record);
        self.changed(record);
        if !self.keep || record.stream != "probe" {
            return;
        }
        let real = |(name, value): &(String, RecordField)| match value {
            RecordField::Real(value) => Some((name.clone(), *value)),
            RecordField::Bool(_)
            | RecordField::Integer(_)
            | RecordField::Float(_)
            | RecordField::Wide(_)
            | RecordField::Text(_)
            | RecordField::Variant(_)
            | RecordField::Composite(_) => None,
        };
        self.emitted.push(record.fields.iter().filter_map(real).collect());
    }

    fn row(&mut self, cells: &[TableCell]) {
        // The rows of the other analyses are read from their finished table, which names what each column shows.
        if !self.transient && self.sweep.is_none() {
            return;
        }
        self.row.clear();
        self.row.extend(cells.iter().map(Piperine::number));
        if self.rows.row(&self.row).is_break() {
            self.broken = true;
            self.cancel.cancel();
        }
        if self.transient
            && let Some(at) = self.row.first().copied()
        {
            self.paced(at);
        }
    }

    fn columns(&mut self, names: &[String]) {
        if let Some(order) = self.sweep {
            self.told = Piperine::sweep_columns(order, names);
            self.rows.columns(&self.told);
        }
    }

    fn progress(&mut self, progress: &Progress) {
        if progress.stop > 0.0 && !self.endless {
            (self.events)(RunEvent::Share((progress.at.time / progress.stop).clamp(0.0, 1.0)));
        }
    }
}

impl Watch<'_, '_> {
    /// Holds the run at the row of time `at` to its pace, and tells the pace reached.
    fn paced(&mut self, at: f64) {
        let paced = self.pacer.row(at, self.control.rate());
        if let Some(reached) = paced.reached {
            (self.events)(RunEvent::Pace(reached));
        }
        if let Some(wait) = paced.wait {
            // What came is written out before a wait a watcher would see.
            if wait > Duration::from_millis(50) {
                self.rows.held();
            }
            self.control.idle(wait);
        }
    }

    /// The instance and the words of a model that ended the run as failed, when `record` is of that.
    fn stopped_by(record: &Record) -> Option<(String, String)> {
        let field = |wanted: &str| {
            record
                .fields
                .iter()
                .find(|(name, _)| name == wanted)
                .map(|(_, value)| value)
        };
        if record.stream != "sim" || !matches!(field("failed"), Some(RecordField::Bool(true))) {
            return None;
        }
        let said = match field("msg") {
            Some(RecordField::Text(said)) => said.clone(),
            _ => "the run was stopped".to_string(),
        };
        Some((record.instance.clone(), said))
    }

    /// What to tell of a part that ended the run, when `record` is of that: its name, the time and its words.
    fn ended_by(record: &Record) -> Option<String> {
        let field = |wanted: &str| {
            record
                .fields
                .iter()
                .find(|(name, _)| name == wanted)
                .map(|(_, value)| value)
        };
        let ends = |name: &str| matches!(field(name), Some(RecordField::Bool(true)));
        let Some(RecordField::Text(words)) = field("msg") else {
            return None;
        };
        if record.stream != "sim" || !ends("finish") || ends("failed") {
            return None;
        }
        let name = Watch::part_of(&record.instance);
        let at = record
            .time
            .map_or_else(String::new, |time| format!(" at {}", Quantity::said(time, "s")));
        Some(format!("{name} stopped the run{at}: {words}"))
    }

    /// The part or net that the instance `instance` is of: one that watches or guards says whose it is.
    fn part_of(instance: &str) -> &str {
        let name = instance.strip_prefix("Top.").unwrap_or(instance);
        let name = name.strip_suffix(WATCHED).unwrap_or(name);
        name.strip_suffix(GUARDED).unwrap_or(name)
    }

    /// Keeps the words a part logged, with its name and the time, the first time it says them.
    fn tell(&mut self, record: &Record) {
        let words = record.fields.iter().find(|(name, _)| name == "msg");
        let Some((_, RecordField::Text(words))) = words.filter(|_| record.stream == "log") else {
            return;
        };
        let name = Watch::part_of(&record.instance);
        if self.logged.insert((name.to_string(), words.clone())) {
            let at = record
                .time
                .map_or_else(String::new, |time| format!(" at {}", Quantity::said(time, "s")));
            self.said.push(format!("{name}{at}: {words}"));
        }
    }

    /// Hands the sink a change of a value, which is a record of one field `value` of a level at a time.
    fn changed(&mut self, record: &Record) {
        let (Some(time), [(name, value)]) = (record.time, record.fields.as_slice()) else {
            return;
        };
        let level = match value {
            RecordField::Bool(value) => f64::from(u8::from(*value)),
            RecordField::Real(value) => *value,
            RecordField::Integer(value) => Piperine::number(&TableCell::Integer(*value)),
            RecordField::Wide(value) => value.nearest_f64(),
            RecordField::Float(_) | RecordField::Text(_) | RecordField::Variant(_) | RecordField::Composite(_) => {
                return;
            }
        };
        if name == "value" && self.rows.change(time, &record.stream, level).is_break() {
            self.broken = true;
            self.cancel.cancel();
        }
    }
}

/// The steps a transient may take. Piperine's own limit is 2 000 000, which a person cannot raise from here; this one
/// leaves the room on the disk and Cancel as what ends a long run.
const MOST_STEPS: u32 = 100_000_000;

/// The steps of a transient that goes until it is stopped: all that Piperine counts, a day of running and more.
const ENDLESS_STEPS: u32 = 4_000_000_000;
const _: () = assert!(
    MOST_STEPS > 2_000_000,
    "a run goes past the limit Piperine has by itself"
);

/// The steps of the finest an edge of a source asks for, to a run or a period.
const FINEST_EDGE_PARTS: f64 = 1e6;

/// The sweeps, whose points reach the sink as they are made. A periodic steady state, whose orbit is whole once found,
/// hands its rows at its end.
const SWEPT: [&str; 3] = ["dc", "ac", "sp"];

/// How many steps of a period a periodic steady state takes at first, and at the second try.
const PSS_STEPS: [f64; 2] = [500.0, 2000.0];

/// What a failed periodic steady state says.
const PSS_FAILED: &str = "The circuit did not settle into a periodic state. Try a longer settling time or a smaller \
                          largest step, and check that every source repeats with the period and that no part of it \
                          changes state.";

/// Piperine, used as a library.
pub struct Piperine;

/// The noise one part puts on the output, all its sources together.
struct NoisyPart {
    /// The part's name in the circuit.
    name: String,
    /// The power of its density at each frequency.
    powers: Vec<f64>,
    /// The integral of its power over the sweep.
    integrated: f64,
}

impl NoisyPart {
    /// The parts that `contributions` come from, each source added to the part it is inside.
    fn of(contributions: &[NoiseContribution], frequencies: &[f64]) -> Vec<NoisyPart> {
        let mut parts: Vec<NoisyPart> = Vec::new();
        for contribution in contributions {
            // By the rule the totals are integrated with, so that the parts add up to them.
            let integrated = Integrator::power_law(frequencies, &contribution.psd);
            let inside = contribution
                .element
                .split_once('.')
                .map_or(contribution.element.as_str(), |(_, path)| path);
            let name = inside.split('.').next().unwrap_or(inside);
            match parts.iter_mut().find(|part| part.name == name) {
                Some(part) => {
                    part.powers
                        .iter_mut()
                        .zip(&contribution.psd)
                        .for_each(|(sum, power)| *sum += power);
                    part.integrated += integrated;
                }
                None => parts.push(NoisyPart {
                    name: name.to_string(),
                    powers: contribution.psd.clone(),
                    integrated,
                }),
            }
        }
        parts
    }
}

impl Piperine {
    /// The archives of the compiler Piperine pins for Linux x86-64, each a file of the Rust distribution and its
    /// SHA-256.
    pub fn compiler_archives() -> Option<Vec<(String, String)>> {
        let toolchain = piperine_transpile::Toolchain::pinned("x86_64-unknown-linux-gnu")?;
        let components = toolchain.components().iter();
        Some(
            components
                .map(|each| (each.file.clone(), each.sha256.clone()))
                .collect(),
        )
    }

    /// Reflects the modules `wanted`, each as `(namespace under std::spice, name)`.
    pub fn reflect(wanted: &[(String, String)]) -> Result<Reflection, Refusal> {
        let source: String = wanted
            .iter()
            .map(|(namespace, name)| format!("use std::spice::{namespace}::{name};\n"))
            .collect();
        let design = Design::builder().source("lib.msl", source).build();
        if let Some(found) = design.diagnostics().first() {
            return Err(Refusal::new(format!(
                "Piperine lacks a part: {}",
                found.diagnostic.message
            )));
        }
        let library = design.std_crate();
        let enums: Vec<EnumSpec> = Piperine::enums(library.declarations())
            .into_iter()
            .map(|choice| EnumSpec {
                namespace: Piperine::namespace(&choice.namespace),
                ..choice
            })
            .collect();
        let names: HashSet<&str> = wanted.iter().map(|(_, name)| name.as_str()).collect();
        let modules = library
            .modules()
            .into_iter()
            .filter(|module| module.is_pub() && module.name().is_some_and(|name| names.contains(name)))
            .map(|module| Piperine::module(module, &enums))
            .collect::<Vec<_>>();
        let values = Piperine::values(library.root());
        Ok(Reflection { modules, enums, values })
    }

    /// The names of `library` that stand for a value wherever they are written: the constants of its files and the
    /// structs with no field.
    fn values(library: Namespace<'_>) -> Vec<String> {
        let files = library.submodules().into_iter();
        files
            .flat_map(|file| file.items())
            .filter(|declaration| {
                let bare = matches!(
                    declaration.kind(),
                    DeclarationKind::Struct(StructData {
                        form: DeclaredFieldsForm::Unit,
                        ..
                    })
                );
                declaration.is_pub() && (declaration.as_const().is_some() || bare)
            })
            .filter_map(|declaration| declaration.name().map(str::to_string))
            .collect()
    }

    /// Reflects the carried modules `wanted`, each as `(file of the library, name)`.
    pub fn reflect_carried(wanted: &[(String, String)]) -> Result<Reflection, Refusal> {
        let files = Library::files(wanted.iter().map(|(file, _)| file.as_str()));
        let root: String = files.iter().map(|file| format!("mod {};\n", file.name)).collect();
        let mut builder = Design::builder().source("lib.msl", root);
        for file in &files {
            builder = builder.source(format!("{}.msl", file.name), file.text.clone());
        }
        let design = builder.build();
        if let Some(found) = design.diagnostics().first() {
            let message = &found.diagnostic.message;
            return Err(Refusal::new(format!("A carried module does not read: {message}")));
        }
        let enums: Vec<EnumSpec> = Piperine::enums(design.root_crate().declarations())
            .into_iter()
            .map(|choice| EnumSpec {
                namespace: Piperine::carried_namespace(&choice.namespace),
                ..choice
            })
            .collect();
        let modules = design.modules();
        let modules = wanted
            .iter()
            .map(|(file, name)| {
                let found = modules.iter().find(|module| module.name() == Some(name.as_str()));
                let found = found.ok_or_else(|| Refusal::new(format!("The library has no module `{name}`")))?;
                Ok(ModuleSpec {
                    namespace: format!("crate::{file}"),
                    ..Piperine::module(*found, &enums)
                })
            })
            .collect::<Result<Vec<_>, Refusal>>()?;
        Ok(Reflection {
            modules,
            enums,
            values: Vec::new(),
        })
    }

    /// The enums among `declarations`, each with its namespace as Piperine qualifies it.
    fn enums(declarations: Vec<Declaration<'_>>) -> Vec<EnumSpec> {
        declarations
            .into_iter()
            .filter_map(|declaration| {
                let found = declaration.as_enum()?;
                Some(EnumSpec {
                    name: declaration.name()?.to_string(),
                    namespace: declaration.qualified_name(),
                    variants: found
                        .variants()
                        .iter()
                        .filter_map(|variant| variant.name())
                        .map(str::to_string)
                        .collect(),
                })
            })
            .collect()
    }

    /// `crate::file` for a qualified name of a carried declaration, `file::Name`.
    fn carried_namespace(qualified: &str) -> String {
        let file = qualified.split("::").next().unwrap_or_default();
        format!("crate::{file}")
    }

    /// `std::spice::x` for a qualified name under `spice::x`.
    fn namespace(qualified: &str) -> String {
        let parts: Vec<&str> = qualified.split("::").take(2).collect();
        format!("std::{}", parts.join("::"))
    }

    /// The spec of one reflected module.
    fn module(module: ReflectedModule<'_>, enums: &[EnumSpec]) -> ModuleSpec {
        let ports: Vec<PortSpec> = module.ports().into_iter().map(Piperine::port).collect();
        let gives_logic = ports.iter().any(|port| port.direction == Some(PortDirection::Out));
        let events = gives_logic && EVENTS.made_by(module, CALL_DEPTH);
        ModuleSpec {
            keeps_past: PAST.made_by(module, CALL_DEPTH),
            switches_itself: TIMERS.made_by(module, CALL_DEPTH) || events,
            phase_grows: events && PHASE.made_by(module, CALL_DEPTH),
            name: module.name().unwrap_or_default().to_string(),
            namespace: Piperine::namespace(&module.qualified_name()),
            ports,
            params: module
                .params()
                .into_iter()
                .map(|param| Piperine::param(param, enums))
                .map(|param| Piperine::sized(param, &module))
                .collect(),
        }
    }

    /// A list of `bool` as long as a list of terminals says which way each of them is taken: its signs. One whose
    /// length sizes no port is the levels of a pattern.
    fn sized(mut param: ParamSpec, module: &ReflectedModule<'_>) -> ParamSpec {
        if param.kind == ParamKind::Signs {
            let length = param
                .written_type
                .rsplit_once("; ")
                .map(|(_, length)| format!("; {length}"));
            let sizes_a_port = module.ports().into_iter().any(|port| {
                let written = port.value_type().text().to_string();
                length.as_deref().is_some_and(|length| written.ends_with(length))
            });
            if !sizes_a_port {
                param.kind = ParamKind::Bits;
            }
        }
        param
    }

    /// The spec of one reflected port.
    fn port(port: ReflectedPort<'_>) -> PortSpec {
        let written = port.value_type().text().to_string();
        let element = written.strip_prefix('[').and_then(|inner| inner.split(';').next());
        PortSpec {
            name: port.name().unwrap_or_default().to_string(),
            array: element.is_some(),
            nature: element.map_or_else(|| written.clone(), str::to_string),
            direction: port.direction().map(|direction| match direction {
                Direction::In => PortDirection::In,
                Direction::Out => PortDirection::Out,
            }),
        }
    }

    /// The spec of one reflected param.
    fn param(param: ReflectedParam<'_>, enums: &[EnumSpec]) -> ParamSpec {
        let written = param.value_type().text().to_string();
        let optional = written
            .strip_prefix("Option<")
            .and_then(|inner| inner.strip_suffix('>'));
        let base = optional.unwrap_or(&written);
        let choice = enums.iter().find(|choice| choice.name == base);
        let kind = match base {
            "f64" => ParamKind::Real,
            "bool" => ParamKind::Boolean,
            "str" => ParamKind::Text,
            "u32" | "i32" | "u64" | "i64" | "usize" => ParamKind::Integer,
            _ if choice.is_some() => ParamKind::Choice,
            _ if base.starts_with("[(f64, f64);") => ParamKind::Points,
            _ if base.starts_with("[[") => ParamKind::Matrix,
            _ if base.starts_with("[u64;") => ParamKind::Words,
            _ if base.starts_with("[f64;") => ParamKind::Numbers,
            _ if base.starts_with("[bool;") => ParamKind::Signs,
            _ => ParamKind::Unsupported,
        };
        // Words are held as a person writes them, without the quotes of the source.
        let default = param
            .default()
            .map(|expression| expression.text().trim_matches('"').to_string());
        ParamSpec {
            name: param.name().unwrap_or_default().to_string(),
            title: String::new(),
            unit: String::new(),
            kind,
            required: default.is_none() && optional.is_none(),
            written_type: written.clone(),
            default,
            condition: param.where_clause().map(|expression| expression.text().to_string()),
            description: param
                .docs()
                .iter()
                .map(|doc| doc.text.trim())
                .collect::<Vec<_>>()
                .join(" "),
            variants: choice.map(|choice| choice.variants.clone()).unwrap_or_default(),
        }
    }

    /// Checks the project at `directory`, without compiling.
    pub fn check(directory: &Path) -> Result<(), Vec<SimulationFault>> {
        let project = Project::at(directory).map_err(|failure| Piperine::faults(&failure))?;
        match project.check() {
            Ok(_) => Ok(()),
            Err(failures) => {
                let mut faults: Vec<SimulationFault> = Vec::new();
                for fault in failures.iter().flat_map(Piperine::faults) {
                    if !faults.contains(&fault) {
                        faults.push(fault);
                    }
                }
                Err(faults)
            }
        }
    }

    /// The numbers each instance of the top of the project at `directory` reports at an operating point.
    #[expect(
        clippy::result_large_err,
        reason = "the signature of the closure that gives the settings is Piperine's"
    )]
    pub fn model_variables(directory: &Path, order: &RunOrder) -> Result<Vec<ModelVariable>, Vec<SimulationFault>> {
        let failed = |failure: Failure| Piperine::faults(&failure);
        let project = Project::at(directory).map_err(failed)?;
        let bare = RunOrder {
            print: Vec::new(),
            ..order.clone()
        };
        let request = project
            .request(Some("main"), &Piperine::overrides(&bare))
            .map_err(failed)?;
        let settings = || Settings::from_environment().map_err(|error| Failure::Backend(error.to_string()));
        let (top, declared) = Session::describe(&project, &request, &settings).map_err(failed)?;
        let prefix = format!("{top}.");
        let numbers = ["f64", "i32", "u32", "i64", "u64", "usize"];
        let variables = declared
            .operating_point_variables
            .into_iter()
            .filter(|variable| numbers.contains(&variable.value_type.as_str()))
            .filter_map(|variable| {
                let (instance, name) = variable.path.strip_prefix(&prefix)?.split_once('.')?;
                Some(ModelVariable {
                    instance: instance.to_string(),
                    name: name.to_string(),
                    about: variable.docs.iter().map(|doc| doc.trim()).collect::<Vec<_>>().join(" "),
                    path: variable.path,
                })
            })
            .collect();
        Ok(variables)
    }

    /// Where the rows Piperine would write to a file go: nowhere. Naming one is what makes it keep none.
    fn nowhere() -> PathBuf {
        PathBuf::from(if cfg!(windows) { "NUL" } else { "/dev/null" })
    }

    /// Runs `order` on the run `main` of the project at `directory`. The rows of a transient reach `rows` as they are
    /// made and are not kept; those of a sweep reach it when the sweep ends; an operating point and a table are in the
    /// answer.
    pub fn run(
        directory: &Path,
        order: &RunOrder,
        events: &mut dyn FnMut(RunEvent),
        rows: &mut dyn RowSink,
        control: &RunControl,
    ) -> Result<RunOutput, Vec<SimulationFault>> {
        if order.analysis == "pss" {
            return Piperine::periodic(directory, order, events, rows, control);
        }
        Piperine::once(directory, order, events, rows, control)
    }

    /// The largest steps a periodic steady state is tried with, in order: the one asked for, or a part of the period,
    /// and then the finer ones.
    fn periodic_steps(period: f64, asked: Option<f64>) -> Vec<f64> {
        let finer = PSS_STEPS.iter().map(|count| period / count);
        match asked {
            Some(step) => std::iter::once(step).chain(finer.filter(|each| *each < step)).collect(),
            None => finer.collect(),
        }
    }

    /// A periodic steady state: it is sensitive to its step, so a failure is tried once more with a finer one, and
    /// what still fails is told in plain words.
    fn periodic(
        directory: &Path,
        order: &RunOrder,
        events: &mut dyn FnMut(RunEvent),
        rows: &mut dyn RowSink,
        control: &RunControl,
    ) -> Result<RunOutput, Vec<SimulationFault>> {
        let period = order.period.unwrap_or_default();
        let steps = Piperine::periodic_steps(period, order.max_step);
        let mut failed = Vec::new();
        for step in steps {
            let tried = RunOrder {
                max_step: Some(step),
                ..order.clone()
            };
            match Piperine::once(directory, &tried, events, rows, control) {
                Ok(output) => return Ok(output),
                Err(faults) => failed = faults,
            }
        }
        for fault in &mut failed {
            fault.message = format!("{PSS_FAILED} ({})", fault.message);
        }
        Err(failed)
    }

    /// One attempt at `order`.
    fn once(
        directory: &Path,
        order: &RunOrder,
        events: &mut dyn FnMut(RunEvent),
        rows: &mut dyn RowSink,
        control: &RunControl,
    ) -> Result<RunOutput, Vec<SimulationFault>> {
        let failed = |failure: Failure| Piperine::faults(&failure);
        let project = Project::at(directory).map_err(failed)?;
        let transient = order.analysis == "transient";
        let overrides = Piperine::overrides(order);
        let mut request = project.request(Some("main"), &overrides).map_err(failed)?;
        let cancel = control.attempt();
        request.options.cancel = Some(cancel.clone());
        let settings =
            Settings::from_environment().map_err(|error| vec![SimulationFault::new("host", error.to_string())])?;
        let mut compiling = |_: &str, step| {
            // The libraries every circuit shares are built once for a compiler.
            events(match step {
                BuildStep::Runtime => RunEvent::Preparing,
                BuildStep::Started | BuildStep::Design => RunEvent::Compiling,
            })
        };
        let mut session = Session::open_announced(&project, &request, &settings, &mut compiling).map_err(failed)?;
        events(RunEvent::Running);
        if order.analysis == "noise" {
            let output = Piperine::noise(&mut session, order)?;
            return Ok(Piperine::sent(output, rows));
        }
        if transient {
            rows.columns(&Piperine::transient_columns(&order.print));
        }
        let mut watch = Watch {
            events,
            rows,
            row: Vec::new(),
            transient,
            endless: order.endless.is_some(),
            sweep: SWEPT.contains(&order.analysis.as_str()).then_some(order),
            told: Vec::new(),
            control,
            pacer: Pacer::NEW,
            cancel,
            broken: false,
            emitted: Vec::new(),
            keep: order.keep_emitted,
            fatal: None,
            said: Vec::new(),
            logged: BTreeSet::new(),
        };
        // A transient gives its rows as it makes them; any other analysis gives a table at its end.
        let ran = if transient {
            let stretch = order.endless.and(order.stop);
            Piperine::go_through(&mut session, &mut watch, control, stretch)
                .map(|()| None)
                .map_err(|failure| *failure)
        } else {
            session.run(&mut watch).map(Some)
        };
        let fast = session.outcome().fast.as_ref().map(FastCounts::of);
        let Watch {
            rows,
            cancel,
            emitted,
            fatal,
            said,
            told,
            ..
        } = watch;
        if let Some((instance, said)) = fatal {
            let name = Watch::part_of(&instance);
            return Err(vec![SimulationFault {
                names: vec![instance.clone()],
                ..SimulationFault::new("solver", format!("{name}: {said}"))
            }]);
        }
        let stopped = control.wanted() == Wanted::End;
        let table = match ran {
            Ok(table) => table,
            Err(_) if cancel.is_cancelled() => None,
            Err(failure) => return Err(failed(failure)),
        };
        let Some(table) = table else {
            let mut output = RunOutput::without_rows(emitted);
            output.notes = said;
            output.fast = fast;
            output.stopped = stopped;
            return Ok(output);
        };
        let mut output = Piperine::output(&table, emitted);
        output.notes = said;
        if order.analysis == "sp" {
            Piperine::number_the_ports(&mut output, &order.port_numbers);
        }
        if SWEPT.contains(&order.analysis.as_str()) {
            return Piperine::handed(output, &told);
        }
        if order.analysis == "pss" {
            return Ok(Piperine::sent(output, rows));
        }
        Ok(output)
    }

    /// Runs a transient to its end, holding and going on as it is told; one told to end is ended where it is. With a
    /// `stretch` it has no end: at each stop the stop is moved that much on.
    fn go_through(
        session: &mut Session,
        watch: &mut Watch<'_, '_>,
        control: &RunControl,
        stretch: Option<f64>,
    ) -> Result<(), Box<Failure>> {
        let mut until = stretch.unwrap_or(0.0);
        loop {
            let stop = session.run_until(&[], None, watch)?;
            if let Some(stretch) = stretch
                && stop.reason == StopReason::StopTime
            {
                until += stretch;
                session.continue_to(until)?;
                continue;
            }
            if stop.reason != StopReason::Cancelled || watch.broken || control.wanted() == Wanted::End {
                break;
            }
            if control.wanted() == Wanted::Hold {
                // A run held before its first step is at 0.
                let at = match session.state() {
                    SessionState::Suspended(at) => at.time,
                    SessionState::Ready | SessionState::Finished(_) | SessionState::Failed => 0.0,
                };
                watch.rows.held();
                (watch.events)(RunEvent::Paused(at));
            }
            if control.wait() != Wanted::Go {
                break;
            }
            (watch.events)(RunEvent::Going);
        }
        if control.wanted() == Wanted::End && matches!(session.state(), SessionState::Suspended(_)) {
            session.end_here(watch)?;
        }
        Ok(())
    }

    /// The columns of a sweep, from the names Piperine tells before its first point: the scale, then each printed signal,
    /// for `ac` as its magnitude and phase, and for `sp` the entries of the matrix by the numbers of the ports. The
    /// finished table says the same, and is held to it.
    fn sweep_columns(order: &RunOrder, names: &[String]) -> Vec<OutputColumn> {
        let matrix = order.analysis == "sp";
        let mut printed = 0;
        let column = |(place, name): (usize, &String)| {
            let phasor = name.strip_suffix(')').and_then(|name| {
                let magnitude = name.strip_prefix("mag(").map(|signal| (ColumnRole::Magnitude, signal));
                magnitude.or_else(|| name.strip_prefix("phase(").map(|signal| (ColumnRole::Phase, signal)))
            });
            let role = match phasor {
                _ if place == 0 => ColumnRole::Scale,
                Some((role, _)) => role,
                None => ColumnRole::Value,
            };
            let print = (!matrix && place > 0).then(|| {
                // A phase is of the probe of the magnitude before it.
                printed += usize::from(role != ColumnRole::Phase);
                printed - 1
            });
            let named = phasor.filter(|_| matrix).map(|(_, signal)| {
                let numbered = Piperine::numbered(signal, &order.port_numbers);
                (numbered.unwrap_or_else(|| signal.to_string()), String::new())
            });
            OutputColumn {
                name: name.clone(),
                role,
                print,
                named,
            }
        };
        names.iter().enumerate().map(column).collect()
    }

    /// What is left of the table of a sweep whose rows the sink has as `told`; a table that shows something else is a
    /// fault, for the rows were then read wrong.
    fn handed(mut output: RunOutput, told: &[OutputColumn]) -> Result<RunOutput, Vec<SimulationFault>> {
        let shows = |column: &OutputColumn| (column.role, column.print, column.named.clone());
        if !output.columns.iter().map(shows).eq(told.iter().map(shows)) {
            let message = format!(
                "the points of the sweep were told as {told:?}, its table as {:?}",
                output.columns
            );
            return Err(vec![SimulationFault::new("host", message)]);
        }
        output.rows.clear();
        output.row_prints.clear();
        Ok(output)
    }

    /// Names each S parameter of `output` by the numbers of its ports; Piperine counts them from 1 in their order.
    fn number_the_ports(output: &mut RunOutput, numbers: &[u32]) {
        for column in &mut output.columns {
            let renamed = |name: &str| Piperine::numbered(name, numbers).unwrap_or_else(|| name.to_string());
            if let Some((signal, _)) = &mut column.named {
                *signal = renamed(signal);
            }
        }
    }

    /// `S21`, or `S10_1`, with each place of a port replaced by its number.
    fn numbered(name: &str, numbers: &[u32]) -> Option<String> {
        let places = name.strip_prefix('S')?;
        let (to, from) = places.split_once('_').or_else(|| places.split_at_checked(1))?;
        let number = |place: &str| {
            let place = place.parse::<usize>().ok()?.checked_sub(1)?;
            numbers.get(place).copied()
        };
        let (to, from) = (number(to)?, number(from)?);
        let between = if to > 9 || from > 9 { "_" } else { "" };
        Some(format!("S{to}{between}{from}"))
    }

    /// The noise of the session, told for each part: Piperine's report adds the sources of all parts by their names, so
    /// the solver is asked itself.
    fn noise(session: &mut Session, order: &RunOrder) -> Result<RunOutput, Vec<SimulationFault>> {
        let refused = |message: String| vec![SimulationFault::new("solver", message)];
        let probe: NoiseProbe = session
            .noise_probe()
            .cloned()
            .ok_or_else(|| refused("Piperine resolved no noise output".to_string()))?;
        let NoiseOutput::Potential { plus, minus } = probe.output else {
            return Err(refused("the output of a noise analysis is a net".to_string()));
        };
        let context = session.context().clone();
        let spent = CircuitBuilder::new("spent")
            .build()
            .map_err(|error| refused(error.to_string()))?;
        let Some(circuit) = Advanced::circuit(session) else {
            return Err(refused("the session has no circuit".to_string()));
        };
        let circuit = std::mem::replace(circuit, spent);
        let (from, to) = (order.from.unwrap_or_default(), order.to.unwrap_or_default());
        let decades = (to / from).log10() * f64::from(order.per_decade.unwrap_or(10));
        let options = NoiseAnalysisOptions {
            sweep_options: AcSweepAnalysisOptions {
                start_frequency: from,
                stop_frequency: to,
                steps: Piperine::points(decades),
                logarithmic: true,
            },
            output_node: plus,
            reference_node: minus,
            input_source_name: probe.input,
            output_flow: None,
        };
        let mut solver = Solver::new(circuit).with_context(context);
        let mut noise = solver.noise(options).map_err(|error| refused(error.to_string()))?;
        let result = noise.solve().map_err(|error| refused(error.to_string()))?;
        let roots = |powers: &[f64]| powers.iter().map(|power| power.sqrt()).collect::<Vec<_>>();
        let parts = NoisyPart::of(result.contributions(), &result.frequencies);
        let mut curves = vec![("Output noise".to_string(), roots(&result.out_noise_squared))];
        if let Some(input) = &result.input_noise_squared {
            curves.push(("Input noise".to_string(), roots(input)));
        }
        curves.extend(parts.iter().map(|part| (part.name.clone(), roots(&part.powers))));
        let input_unit = order.input_unit.as_deref().unwrap_or("V");
        let table = ResultTable::noise(
            parts.iter().map(|part| (part.name.as_str(), part.integrated)),
            result.output_total,
            result.input_total,
            input_unit,
        );
        let density = |unit: &str| format!("{unit}/\u{221a}Hz");
        let mut output = Piperine::curves(&result.frequencies, curves, &density("V"), table);
        if Points::may_hide_a_peak(result.out_noise_squared.iter().copied()) {
            output.notes.push(COARSE_NOISE.to_string());
        }
        for column in &mut output.columns {
            if let Some((signal, unit)) = &mut column.named
                && signal == "Input noise"
            {
                *unit = density(input_unit);
            }
        }
        Ok(output)
    }

    /// The number of frequencies of a sweep that has `decades` times its points of a decade in all.
    fn points(decades: f64) -> usize {
        let rounded = decades.round().clamp(0.0, 1e6);
        format!("{rounded:.0}").parse::<usize>().unwrap_or_default() + 1
    }

    /// The output of curves over frequency.
    fn curves(frequencies: &[f64], curves: Vec<(String, Vec<f64>)>, unit: &str, table: ResultTable) -> RunOutput {
        let scale = OutputColumn {
            name: "freq".to_string(),
            role: ColumnRole::Scale,
            print: None,
            named: None,
        };
        let columns = std::iter::once(scale)
            .chain(curves.iter().map(|(name, _)| OutputColumn {
                name: name.clone(),
                role: ColumnRole::Value,
                print: None,
                named: Some((name.clone(), unit.to_string())),
            }))
            .collect();
        let rows = (0..frequencies.len())
            .map(|row| {
                let values = curves
                    .iter()
                    .map(|(_, values)| values.get(row).copied().unwrap_or(f64::NAN));
                std::iter::once(frequencies.get(row).copied().unwrap_or(f64::NAN))
                    .chain(values)
                    .map(OutputCell::Number)
                    .collect()
            })
            .collect();
        RunOutput {
            columns,
            rows,
            row_prints: Vec::new(),
            emitted: Vec::new(),
            table: Some(table),
            notes: Vec::new(),
            stopped: false,
            fast: None,
        }
    }

    /// What Piperine is asked for `order`.
    fn overrides(order: &RunOrder) -> RequestOverrides {
        let transient = order.analysis == "transient";
        let some = |list: &[String]| (!list.is_empty()).then(|| list.to_vec());
        let ports = (order.analysis == "sp").then(|| ("port_measurement".to_string(), 1.0));
        // No edge of a source is stepped finer than a millionth of the run, or of a period.
        let span = order.stop.filter(|_| transient).or(order.period);
        let edges = span.map(|span| ("finest_edge_step".to_string(), span / FINEST_EDGE_PARTS));
        let at_rest = order.analysis == "op";
        // The operating point of a sweep is that of its first point.
        let from = order.sweep.clone().zip(order.from).filter(|_| at_rest);
        let from = from.map(|(path, from)| (path, HostValue::Real(from)));
        let held = order.held.iter().map(|path| (path.clone(), HostValue::Bool(true)));
        let levels = order.levels.iter();
        let levels = levels.map(|(path, level)| (path.clone(), HostValue::Bool(*level)));
        RequestOverrides {
            analysis: Some(order.analysis.clone()),
            temp: order.temperature,
            stop: order.stop,
            max_step: order.max_step,
            fast_step: order.fast_step,
            sweep: order.sweep.clone().filter(|_| !at_rest),
            from: order.from.filter(|_| !at_rest),
            to: order.to.filter(|_| !at_rest),
            step: order.step.filter(|_| !at_rest),
            per_decade: order.per_decade.filter(|_| !at_rest),
            print: order.print.clone(),
            input: order.input.clone(),
            output: order.output.clone(),
            with_respect_to: order.wrt.clone(),
            period: order.period,
            tstab: order.tstab,
            ports: some(&order.ports),
            z0: (!order.z0.is_empty()).then(|| order.z0.clone()),
            simparam: ports.into_iter().chain(edges).collect(),
            params: held.chain(levels).chain(from).collect(),
            table_file: transient.then(Piperine::nowhere),
            max_steps: Some(order.max_steps.unwrap_or(if order.endless.is_some() {
                ENDLESS_STEPS
            } else {
                MOST_STEPS
            })),
            ..RequestOverrides::default()
        }
    }

    /// Hands the rows of `output` to `rows`, and gives what is left of it.
    fn sent(mut output: RunOutput, rows: &mut dyn RowSink) -> RunOutput {
        rows.columns(&output.columns);
        for row in &output.rows {
            let values: Vec<f64> = row.iter().map(Piperine::value).collect();
            if rows.row(&values).is_break() {
                break;
            }
        }
        output.rows.clear();
        output.row_prints.clear();
        output
    }

    /// The columns of the rows of a transient that prints `print`: the time, then each signal.
    fn transient_columns(print: &[String]) -> Vec<OutputColumn> {
        let time = OutputColumn {
            name: "time".to_string(),
            role: ColumnRole::Scale,
            print: None,
            named: None,
        };
        let signals = print.iter().enumerate().map(|(place, name)| OutputColumn {
            name: name.clone(),
            role: ColumnRole::Value,
            print: Some(place),
            named: None,
        });
        std::iter::once(time).chain(signals).collect()
    }

    /// The number of one value; `NaN` for what is none.
    fn number(cell: &TableCell) -> f64 {
        Piperine::value(&Piperine::cell(cell))
    }

    /// The number of one of our cells; `NaN` for what is none.
    fn value(cell: &OutputCell) -> f64 {
        match cell {
            OutputCell::Number(value) => *value,
            OutputCell::Text(text) => text.parse().unwrap_or(f64::NAN),
            OutputCell::Absent => f64::NAN,
        }
    }

    /// Our copy of a table of Piperine.
    fn output(table: &Table, emitted: Vec<Vec<(String, f64)>>) -> RunOutput {
        let columns = table
            .columns
            .iter()
            .enumerate()
            .map(|(place, name)| {
                let shown = table.shown(place);
                let role = match shown {
                    Shown::Probe(_) => ColumnRole::Value,
                    Shown::Magnitude { .. } => ColumnRole::Magnitude,
                    Shown::Phase { .. } => ColumnRole::Phase,
                    Shown::Other if name == "value" => ColumnRole::Value,
                    Shown::Other => ColumnRole::Scale,
                };
                let named = match shown {
                    Shown::Magnitude { signal, probe: None } | Shown::Phase { signal, probe: None } => {
                        Some((signal.clone(), String::new()))
                    }
                    Shown::Magnitude { .. } | Shown::Phase { .. } | Shown::Probe(_) | Shown::Other => None,
                };
                OutputColumn {
                    name: name.clone(),
                    role,
                    print: shown.probe(),
                    named,
                }
            })
            .collect();
        let rows = table
            .rows
            .iter()
            .map(|row| row.iter().map(Piperine::cell).collect())
            .collect::<Vec<Vec<OutputCell>>>();
        let row_prints = (0..rows.len()).map(|row| table.row_shown(row).probe()).collect();
        RunOutput {
            columns,
            rows,
            row_prints,
            emitted,
            table: None,
            notes: Vec::new(),
            stopped: false,
            fast: None,
        }
    }

    /// Our copy of one value.
    fn cell(cell: &TableCell) -> OutputCell {
        match cell {
            TableCell::Real(value) if value.is_finite() => OutputCell::Number(*value),
            TableCell::Real(_) | TableCell::Absent => OutputCell::Absent,
            TableCell::Bool(value) => OutputCell::Number(f64::from(u8::from(*value))),
            TableCell::Integer(value) => OutputCell::Text(value.to_string()),
            TableCell::Text(text) | TableCell::Logic(text) => OutputCell::Text(text.clone()),
            TableCell::Float(_) | TableCell::Wide(_) | TableCell::Composite(_) => OutputCell::Absent,
        }
    }

    /// The run error of the solver under a failure, which carries a code and the names of what it concerns.
    fn run_error(failure: &Failure) -> Option<&RunError> {
        if let Failure::Structure { cause, .. } = failure {
            return Piperine::run_error(cause);
        }
        let Failure::Solver { error, .. } = failure else {
            return None;
        };
        let mut error = error;
        loop {
            if let AnalogError::Run(run) = error {
                return Some(run);
            }
            error = if let AnalogError::Scattering { cause, .. } = error {
                cause
            } else if let AnalogError::WithCause { cause, .. } = error {
                cause.downcast_ref()?
            } else {
                return None;
            };
        }
    }

    /// The faults of one failure.
    fn faults(failure: &Failure) -> Vec<SimulationFault> {
        let stage = failure.stage().to_string();
        if let Failure::Structure { cause, .. } = failure
            && let Failure::Circuit { .. } = cause.as_ref()
        {
            return Piperine::faults(cause);
        }
        if let Failure::Circuit { faults } = failure {
            // A circuit no value can cure comes with its parts and nodes and no run error: each is one fault, naming the
            // current of each part of a loop or the voltage of each node of an island.
            return faults
                .iter()
                .map(|fault| {
                    let names = if fault.kind == CircuitFaultKind::NoPathToGround {
                        fault.nets.iter().map(|net| format!("node {net}")).collect()
                    } else {
                        fault.instances.iter().map(|part| format!("flow of {part}")).collect()
                    };
                    SimulationFault {
                        code: Some("E0503".to_string()),
                        names,
                        ..SimulationFault::new(stage.clone(), format!("E0503: {}", CircuitFaultText(fault)))
                    }
                })
                .collect();
        }
        let Failure::Diagnostics { design, found, .. } = failure else {
            let found = Piperine::run_error(failure);
            return vec![SimulationFault {
                code: found.map(|error| error.code.as_str().to_string()),
                names: found.map(|error| error.names.clone()).unwrap_or_default(),
                ..SimulationFault::new(stage, Compilers::here().told(failure.to_string()))
            }];
        };
        found
            .iter()
            .map(|found| {
                let file = &design.files()[found.file.index()];
                let start = found.diagnostic.primary.0.start;
                let is_source = file.name().ends_with("lib.msl");
                let line = is_source.then(|| file.text().bytes().take(start).filter(|byte| *byte == b'\n').count() + 1);
                let code = found.diagnostic.code.to_string();
                SimulationFault {
                    line,
                    code: Some(code.clone()),
                    ..SimulationFault::new(stage.clone(), format!("{code} {}", found.diagnostic.message))
                }
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use std::ops::ControlFlow;

    use super::{OutputColumn, Piperine, RowSink, RunControl, RunOrder};

    /// What keeps the changes a run tells.
    #[derive(Default)]
    struct Told(Vec<(String, f64)>);

    impl RowSink for Told {
        fn columns(&mut self, _: &[OutputColumn]) {}

        fn row(&mut self, _: &[f64]) -> ControlFlow<()> {
            ControlFlow::Continue(())
        }

        fn change(&mut self, _: f64, stream: &str, value: f64) -> ControlFlow<()> {
            self.0.push((stream.to_string(), value));
            ControlFlow::Continue(())
        }
    }

    #[test]
    fn a_periodic_run_that_fails_is_tried_again_with_a_finer_step() {
        // Every run also goes with the application's limit of steps when its order names none.
        assert_eq!(Piperine::overrides(&RunOrder::default()).max_steps, Some(100_000_000));
        assert_eq!(Piperine::periodic_steps(1.0, None), vec![2e-3, 5e-4]);
        assert_eq!(Piperine::periodic_steps(1.0, Some(1e-3)), vec![1e-3, 5e-4]);
        assert_eq!(Piperine::periodic_steps(1.0, Some(1e-4)), vec![1e-4]);
    }

    #[test]
    fn a_change_of_a_net_wider_than_one_bit_is_told() {
        let folder = tempfile::tempdir().expect("a folder");
        std::fs::create_dir(folder.path().join("src")).expect("a folder");
        let manifest = "[package]\nname = \"wide\"\nversion = \"0.1.0\"\n\n[run.main]\ntop = \"Top\"\n\
                        analysis = \"transient\"\nstop = 3e-6\n";
        std::fs::write(folder.path().join("Piperine.toml"), manifest).expect("written");
        let source = "module Count(in clk: Bit, out q: Bit<UInt<4>> = 0, out wide: Bit<UInt<80>> = 0) {}\n\
                      digital for Count { on clk.rise() { q <- q + 1; wide <- wide + 1; } }\n\
                      module Ticks(out q: Bit = false) { let t = every(1u, 1u); }\n\
                      digital for Ticks { on t { q <- !q; } }\n\
                      pub module Top() { signal c: Bit; signal n: Bit<UInt<4>>; signal w: Bit<UInt<80>>;\n\
                      let k = Ticks(c); let u = Count(c, n, w); }\n\
                      digital for Top { on n.changed() { emit(\"level_n\", value: n); }\n\
                      on w.changed() { emit(\"level_w\", value: w); } }\n";
        std::fs::write(folder.path().join("src/lib.msl"), source).expect("written");
        let order = RunOrder {
            analysis: "transient".to_string(),
            stop: Some(3e-6),
            ..RunOrder::default()
        };
        let mut told = Told::default();
        Piperine::run(folder.path(), &order, &mut |_| {}, &mut told, &RunControl::default()).expect("it runs");
        for stream in ["level_n", "level_w"] {
            assert!(told.0.contains(&(stream.to_string(), 1.0)), "{stream}: {:?}", told.0);
        }
    }
}
