//! What the page asks of the results of a project: which there are, and what of their columns a view sees.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use serde::{Deserialize, Serialize};

use crate::catalog::Catalog;
use crate::design::{Analysis, Design};
use crate::generator::Generator;
use crate::refusal::Refusal;
use crate::results::ResultFolder;
use crate::results::gathering::Run;
use crate::results::kept::KeptResults;
use crate::results::manifest::{FastMark, Manifest, PeaksKept, Reading, ResultState, ScaleEntry, SignalEntry};
use crate::results::store::{Counts, ResultStore, Span};
use crate::results::table::ResultTable;
use crate::run_plan::RunPlan;

/// The analyses that may have a result, in the order they are shown.
const ANALYSES: [Analysis; 10] = [
    Analysis::Op,
    Analysis::Dc,
    Analysis::Ac,
    Analysis::Transient,
    Analysis::Noise,
    Analysis::Sp,
    Analysis::Pz,
    Analysis::Tf,
    Analysis::Sens,
    Analysis::Pss,
];

/// One result as the page sees it.
#[derive(Debug, Serialize, Default)]
pub struct ResultSummary {
    /// Its analysis.
    pub analysis: String,
    /// Which run of that analysis it is.
    pub number: u32,
    /// The name it was given, when it was.
    pub name: Option<String>,
    /// When it was run, in seconds since 1970; 0 where that was not kept.
    pub time: u64,
    /// Tells one run from another.
    pub run: String,
    /// Where the run is; none when the result cannot be read.
    pub state: Option<ResultState>,
    /// Rows each column has.
    pub rows: usize,
    /// The least and the greatest value of the scale.
    pub reach: Option<[f64; 2]>,
    /// Whether the run goes, or went, until it was stopped.
    pub endless: bool,
    /// The seconds such a run goes at a time: it keeps the last ten.
    pub stretch: Option<f64>,
    /// The time of the first row such a run keeps, once it dropped the ones before.
    pub kept_from: Option<f64>,
    /// What of a live run was kept as peaks; none where every row was.
    pub peaks: Option<PeaksKept>,
    /// The ends of the scale of the whole run asked for, while it goes.
    pub span: Option<[f64; 2]>,
    /// The scale.
    pub scale: Option<ScaleEntry>,
    /// The signals.
    pub signals: Vec<SignalEntry>,
    /// The values of an operating point.
    pub readings: Vec<Reading>,
    /// Things to tell the user.
    pub notes: Vec<String>,
    /// The table of an analysis that gives one.
    pub table: Option<ResultTable>,
    /// The reference impedance of each port of an S-parameter result, in the order of the ports.
    pub references: Vec<f64>,
    /// What a result of a fast run says of itself.
    pub fast: Option<FastMark>,
    /// Seconds the run took.
    pub elapsed: f64,
    /// Whether the circuit or the settings are no longer those that ran.
    pub stale: bool,
    /// Why the result cannot be read.
    pub gone: Option<String>,
    /// Whether a later run of this analysis failed.
    pub superseded: bool,
    /// The bytes its files take on the disk.
    pub bytes: u64,
}

/// What a request for columns names.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ColumnQuery {
    /// The project.
    pub directory: PathBuf,
    /// The analysis.
    pub analysis: String,
    /// The run the page knows.
    pub run: String,
    /// The columns wanted.
    pub columns: Vec<usize>,
    /// The left end of a window, or the place a value is read at.
    #[serde(default)]
    pub from: f64,
    /// The right end of a window.
    #[serde(default)]
    pub to: f64,
    /// Columns of pixels of a window.
    #[serde(default)]
    pub pixels: usize,
    /// Whether the scale is drawn logarithmic.
    #[serde(default)]
    pub logarithmic: bool,
    /// The first row of a table.
    #[serde(default)]
    pub first: usize,
    /// The rows of a table.
    #[serde(default)]
    pub count: usize,
    /// The plot that asks, so that a newer count of it takes the place of an older one.
    #[serde(default)]
    pub plot: u64,
}

/// What a look for a window gives.
enum Looked {
    /// The window.
    Made(Vec<f64>),
    /// What has to be read first.
    Wanting(Vec<Run>),
}

/// What was measured of a result that has ended.
#[derive(Debug, Clone)]
struct Measured {
    /// Its run.
    run: String,
    /// The bytes of its files: one gone or cut is seen by them.
    bytes: u64,
    /// Its rows.
    rows: usize,
    /// The least and the greatest value of the scale.
    reach: Option<[f64; 2]>,
}

/// The results being read.
#[derive(Default)]
pub struct ResultReader {
    /// Those opened, by their folder.
    stores: Mutex<HashMap<PathBuf, ResultStore>>,
    /// What the list says of each result that has ended, by its folder: its files are opened only to be looked at.
    measures: Mutex<HashMap<PathBuf, Measured>>,
    /// What is read of the files of results.
    pub(crate) counted: Arc<Counts>,
}

impl ResultReader {
    /// How many numbers were read of the files of results so far: what the work of an answer is counted by.
    pub fn numbers_read(&self) -> u64 {
        self.counted.numbers.load(Ordering::SeqCst)
    }

    /// How many reads of the disk they took.
    pub fn reads_made(&self) -> u64 {
        self.counted.reads.load(Ordering::SeqCst)
    }

    /// The stores.
    fn stores(&self) -> MutexGuard<'_, HashMap<PathBuf, ResultStore>> {
        self.stores.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// What was measured of the results that have ended.
    fn measures(&self) -> MutexGuard<'_, HashMap<PathBuf, Measured>> {
        self.measures.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Lets go of what is held of the results of the project at `directory` whose files are gone, or, with `whole`, of
    /// all of them: a file held open keeps its room on the disk.
    pub fn forget(&self, directory: &Path, whole: bool) {
        self.stores()
            .retain(|folder, store| !folder.starts_with(directory) || (!whole && store.is_present()));
        self.measures()
            .retain(|folder, _| !folder.starts_with(directory) || (!whole && folder.exists()));
    }

    /// Does `work` on the folders of the results of the project at `directory` with none of their files held: Windows
    /// refuses to move a folder that holds an open file. None is opened until `work` is over; what is looked at after it
    /// is opened again.
    pub fn released<T>(&self, directory: &Path, work: impl FnOnce() -> T) -> T {
        let mut stores = self.stores();
        stores.retain(|folder, _| !folder.starts_with(directory));
        let done = work();
        self.measures()
            .retain(|folder, _| !folder.starts_with(directory) || folder.exists());
        done
    }

    /// The rows and the reach of the result in `folder`, which has ended and whose files take `bytes`: measured once.
    fn measured(&self, folder: &Path, manifest: &Manifest, bytes: u64) -> Result<Measured, Refusal> {
        let known = self.measures().get(folder).cloned();
        if let Some(known) = known.filter(|known| known.run == manifest.run && known.bytes == bytes) {
            return Ok(known);
        }
        let store = ResultStore::counted(folder, manifest.clone(), &self.counted)?;
        let ended = Measured {
            run: manifest.run.clone(),
            bytes,
            rows: store.rows,
            reach: store.reach()?,
        };
        self.measures().insert(folder.to_path_buf(), ended.clone());
        Ok(ended)
    }

    /// The results of the project at `directory`, told against `design`; `running` are the analyses a job is doing now.
    pub fn list(&self, directory: &Path, design: &Design, catalog: &Catalog, running: &[String]) -> Vec<ResultSummary> {
        let circuit = RunPlan::circuit(design, &Generator::new(catalog).reading(directory));
        let mut found = Vec::new();
        for analysis in ANALYSES {
            let name = analysis.simulator_name();
            let numbers = ResultFolder::numbers(directory, name);
            let newest = numbers.last().copied();
            let going = running.iter().any(|each| each == name);
            for number in numbers {
                let folder = ResultFolder::within(ResultFolder::numbered(directory, name, number));
                let alive = going && Some(number) == newest;
                // A run that has just made its folder has no result there yet.
                if alive && !ResultFolder::manifest(&folder).exists() {
                    continue;
                }
                let summary = self.summary(&folder, name, alive);
                let mut summary = summary.unwrap_or_else(|refusal| ResultSummary {
                    analysis: name.to_string(),
                    number,
                    run: KeptResults::run_of(&ResultFolder::numbered(directory, name, number)),
                    gone: Some(ResultReader::within(directory, &refusal.message)),
                    bytes: KeptResults::bytes(&folder),
                    ..ResultSummary::default()
                });
                if summary.gone.is_none() {
                    summary.stale = self.is_stale(&folder, &circuit);
                }
                found.push(summary);
            }
        }
        found
    }

    /// The live run of the project at `directory`, which is none of its results, told against the circuit of `design`;
    /// `alive` while a job makes it.
    pub fn live(&self, directory: &Path, design: &Design, catalog: &Catalog, alive: bool) -> Option<ResultSummary> {
        let folder = ResultFolder::of(directory, ResultFolder::LIVE);
        if !ResultFolder::manifest(&folder).exists() {
            return None;
        }
        let summary = self
            .summary(&folder, Analysis::Transient.simulator_name(), alive)
            .ok()?;
        let manifest = Manifest::read(&folder).ok()??;
        let circuit = RunPlan::circuit(design, &Generator::new(catalog).reading(directory));
        Some(ResultSummary {
            stale: manifest.circuit != circuit,
            ..summary
        })
    }

    /// `message` with the paths under the project at `directory` told from it.
    pub(crate) fn within(directory: &Path, message: &str) -> String {
        let root = format!("{}{}", directory.display(), std::path::MAIN_SEPARATOR);
        message.replace(&root, "")
    }

    /// Whether the circuit changed since the run in `folder`: what the setup says of a run is not the circuit.
    fn is_stale(&self, folder: &Path, circuit: &str) -> bool {
        Manifest::read(folder).is_ok_and(|found| found.is_some_and(|manifest| manifest.circuit != circuit))
    }

    /// What the page sees of the result in `folder`.
    fn summary(&self, folder: &Path, analysis: &str, alive: bool) -> Result<ResultSummary, Refusal> {
        let manifest =
            Manifest::read(folder)?.ok_or_else(|| Refusal::new(format!("the result of `{analysis}` is gone")))?;
        let dropped = manifest.state == ResultState::Running && !alive;
        let state = if dropped { ResultState::Stopped } else { manifest.state };
        let going = state == ResultState::Running;
        let bytes = KeptResults::bytes(folder);
        let mut readings = manifest.readings.clone();
        let (rows, reach) = if going {
            let mut stores = self.stores();
            let store = ResultReader::current(&mut stores, folder, manifest.clone(), &self.counted)?;
            let reach = store.reach()?;
            // What a run in time ends at is told as it goes, from the last row that came.
            if let Some([_, last]) = reach.filter(|_| analysis == "transient") {
                readings = ResultReader::at(store, last)?;
            }
            (store.rows, reach)
        } else {
            let ended = self.measured(folder, &manifest, bytes)?;
            (ended.rows, ended.reach)
        };
        let order = &manifest.order;
        // A run that goes until it is stopped has no end to be drawn up to: its plots go with what it keeps.
        let span = (going && order.endless.is_none())
            .then(|| match order.stop {
                Some(stop) => Some([0.0, stop]),
                None => order.from.zip(order.to).map(|(from, to)| [from.min(to), from.max(to)]),
            })
            .flatten();
        Ok(ResultSummary {
            span,
            analysis: analysis.to_string(),
            number: manifest.number,
            name: manifest.name.clone(),
            time: manifest.time,
            run: manifest.run.clone(),
            state: Some(state),
            rows,
            reach,
            endless: order.endless.is_some(),
            stretch: order.endless.and(order.stop),
            kept_from: manifest.kept_from,
            peaks: manifest.peaks.clone(),
            scale: manifest.scale.clone(),
            signals: manifest.signals.clone(),
            readings,
            notes: manifest.notes.clone(),
            table: manifest.table.clone(),
            references: manifest.order.z0.clone(),
            fast: manifest.fast.clone(),
            elapsed: manifest.elapsed,
            stale: false,
            gone: None,
            superseded: manifest.superseded,
            bytes,
        })
    }

    /// The value of each signal of `store` at `at`.
    fn at(store: &ResultStore, at: f64) -> Result<Vec<Reading>, Refusal> {
        let signals = store.manifest.signals.iter();
        let value = |column: usize| -> Result<Option<f64>, Refusal> {
            let values = store.values(&[column], at, false)?;
            Ok(values.first().copied().filter(|value| value.is_finite()))
        };
        signals
            .map(|signal| {
                Ok(Reading {
                    signal: signal.clone(),
                    value: value(signal.column)?,
                    coded: signal.coded.map(value).transpose()?.flatten(),
                })
            })
            .collect()
    }

    /// The store of the run `manifest` tells of, with every row written so far.
    fn current<'stores>(
        stores: &'stores mut HashMap<PathBuf, ResultStore>,
        folder: &Path,
        manifest: Manifest,
        counted: &Arc<Counts>,
    ) -> Result<&'stores mut ResultStore, Refusal> {
        // One store for an analysis, so that a folder left behind is let go.
        let held = if folder.join("..").join("current").exists() {
            folder.parent().unwrap_or(folder)
        } else {
            folder
        };
        let kept = stores
            .remove(held)
            .filter(|store| store.manifest.run == manifest.run && store.is_at(folder) && store.is_present());
        let store = match kept {
            Some(mut store) => {
                store.manifest = manifest;
                store.grow()?;
                store
            }
            None => ResultStore::counted(folder, manifest, counted)?,
        };
        Ok(stores.entry(held.to_path_buf()).or_insert(store))
    }

    /// The folder and manifest of the run `run`: a result of `analysis` of the project at `directory`, or its live
    /// run; refused when none is that run any more.
    pub(crate) fn named(directory: &Path, analysis: &str, run: &str) -> Result<(PathBuf, Manifest), Refusal> {
        if analysis == Analysis::Transient.simulator_name() {
            let folder = ResultFolder::of(directory, ResultFolder::LIVE);
            if let Ok(Some(manifest)) = Manifest::read(&folder)
                && manifest.run == run
            {
                return Ok((folder, manifest));
            }
        }
        let mut fault = Refusal::new("the result is gone");
        for number in ResultFolder::numbers(directory, analysis).into_iter().rev() {
            let folder = ResultFolder::within(ResultFolder::numbered(directory, analysis, number));
            // One that cannot be read stands in the way of no other.
            match Manifest::read(&folder) {
                Ok(Some(manifest)) if manifest.run == run => return Ok((folder, manifest)),
                Ok(Some(_)) => fault = Refusal::new("the result was replaced by another run"),
                Ok(None) => {}
                Err(refusal) => fault = refusal,
            }
        }
        Err(fault)
    }

    /// Does `work` on the store a query names.
    pub(crate) fn with<T>(
        &self,
        query: &ColumnQuery,
        work: impl FnOnce(&mut ResultStore) -> Result<T, Refusal>,
    ) -> Result<T, Refusal> {
        let known = ANALYSES.iter().any(|each| each.simulator_name() == query.analysis);
        if !known {
            return Err(Refusal::new(format!("no analysis `{}`", query.analysis)));
        }
        let (folder, manifest) = ResultReader::named(&query.directory, &query.analysis, &query.run)?;
        let mut stores = self.stores();
        work(ResultReader::current(&mut stores, &folder, manifest, &self.counted)?)
    }

    /// What a view of a span sees, as [`ResultStore::window`] gives it.
    pub fn window(&self, query: &ColumnQuery) -> Result<Vec<f64>, Refusal> {
        let span = Span {
            from: query.from,
            to: query.to,
            pixels: query.pixels,
            logarithmic: query.logarithmic,
        };
        let columns = &query.columns;
        self.with(query, |store| {
            store.make_room();
            Ok(())
        })?;
        // The disk is read while the stores are free for others; what a look finds to read tells where to look next.
        let mut chunks = Vec::new();
        loop {
            let held = std::mem::take(&mut chunks);
            let (looked, back) = self.with(query, |store| {
                store.hold(held);
                let looked = store.wanted(columns, span).and_then(|runs| {
                    Ok(if runs.is_empty() {
                        Looked::Made(store.made(columns, span)?)
                    } else {
                        Looked::Wanting(runs)
                    })
                });
                Ok((looked, store.give_back()))
            })?;
            match looked? {
                Looked::Made(answer) => return Ok(answer),
                Looked::Wanting(runs) => {
                    chunks = back;
                    chunks.extend(Run::read_all(&runs, &self.counted)?);
                }
            }
        }
    }

    /// The least and the greatest of each column over the rows the result holds now, `NaN` for one with no number: of a
    /// run that drops its oldest rows, of those it keeps. Read from the extents of the blocks of rows, which are written
    /// as the rows come, so that the look costs no more for a long run.
    pub fn reach(&self, query: &ColumnQuery) -> Result<Vec<f64>, Refusal> {
        self.with(query, |store| {
            let mut answer = Vec::with_capacity(query.columns.len() * 2);
            for column in &query.columns {
                answer.extend(store.extent(*column)?.unwrap_or([f64::NAN; 2]));
            }
            Ok(answer)
        })
    }

    /// Where the columns spend the scale, as [`ResultStore::spread`] gives it. The columns are read while the stores are
    /// free for others.
    pub fn spread(&self, query: &ColumnQuery) -> Result<Vec<f64>, Refusal> {
        let mut answer = Vec::with_capacity(query.columns.len() * 4);
        for column in &query.columns {
            let measuring = self.with(query, |store| store.measuring(*column, query.logarithmic))?;
            let spread = match measuring {
                crate::results::store::Measuring::Known(spread) => spread,
                crate::results::store::Measuring::Due(measure) => {
                    let spread = measure.run()?;
                    self.with(query, |store| {
                        store.keep(&measure, spread);
                        Ok(())
                    })?;
                    spread
                }
            };
            answer.extend(spread);
        }
        Ok(answer)
    }

    /// The rows of a table, as [`ResultStore::table`] gives them.
    pub fn table(&self, query: &ColumnQuery) -> Result<Vec<f64>, Refusal> {
        self.with(query, |store| store.table(&query.columns, query.first, query.count))
    }

    /// The values of the columns at one place of the scale.
    pub fn values(&self, query: &ColumnQuery) -> Result<Vec<f64>, Refusal> {
        self.with(query, |store| {
            store.values(&query.columns, query.from, query.logarithmic)
        })
    }
}
