//! Expressions over a result: a curve becomes columns of its own, which every view reads as any other; a measurement
//! gives one number. Both are computed here, on every row of the run.

use std::collections::HashMap;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::Ordering;

use serde::{Deserialize, Serialize};

use crate::catalog::Catalog;
use crate::design::{Design, Measures};
use crate::expression::Fault;
use crate::expression::evaluation::{Evaluation, Stop};
use crate::expression::names::{Columns, Names};
use crate::expression::syntax::{Node, Parser, Term};
use crate::expression::value::{Data, Steps, Value};
use crate::netlist::Netlist;
use crate::refusal::Refusal;
use crate::results::ResultFolder;
use crate::results::manifest::{Manifest, ResultState, SignalEntry, SignalKind};
use crate::results::pyramid::Sample;
use crate::results::reader::{ColumnQuery, ResultReader};
use crate::results::store::Computed;
use crate::results::store::Counts;

/// What is asked of a result in words.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ExpressionQuery {
    /// The project.
    pub directory: PathBuf,
    /// The analysis.
    pub analysis: String,
    /// The run the page knows.
    pub run: String,
    /// The drawing, whose names the text uses.
    pub design: Design,
    /// The text.
    pub text: String,
    /// The left end of the range of a measurement; the whole run without it.
    #[serde(default)]
    pub from: Option<f64>,
    /// Its right end.
    #[serde(default)]
    pub to: Option<f64>,
}

/// What a text gave.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Answered {
    /// A curve, as a signal of the result.
    Signal(SignalEntry),
    /// One number with its unit.
    Number {
        /// The number.
        value: f64,
        /// Its unit.
        unit: String,
        /// What is to be said beside it.
        #[serde(skip_serializing_if = "Option::is_none")]
        note: Option<String>,
    },
    /// The text is wrong.
    Fault(Fault),
    /// The text is right and there is no value.
    Reason(String),
}

impl From<Stop> for Answered {
    fn from(stop: Stop) -> Answered {
        match stop {
            Stop::Wrong(fault) => Answered::Fault(fault),
            Stop::Missing(reason) => Answered::Reason(reason),
        }
    }
}

/// The measures that the least and the greatest of a column answer by themselves.
const OF_EXTREMES: [&str; 3] = ["minimum", "maximum", "peak_to_peak"];

/// The columns of a result as two rows each, their least and greatest, over the two ends of the scale. Only what reads
/// one signal and nothing beside it can be asked of them.
struct Extremes<'manifest> {
    /// What the result holds.
    manifest: &'manifest Manifest,
    /// The least and the greatest of each signal's column that has a number.
    extents: HashMap<usize, [f64; 2]>,
    /// The first and the last value of the scale.
    ends: [f64; 2],
}

impl Columns for Extremes<'_> {
    fn column(&self, number: usize) -> Result<Vec<f64>, String> {
        let plain = |signal: &SignalEntry| signal.column == number && signal.phase.is_none() && signal.coded.is_none();
        match self.extents.get(&number) {
            Some(extent) if self.manifest.signals.iter().any(plain) => Ok(extent.to_vec()),
            _ => Err("read the rows".to_string()),
        }
    }

    fn scale(&self) -> Result<Vec<f64>, String> {
        Ok(self.ends.to_vec())
    }
}

/// The columns of a result read from its files.
struct Files {
    /// Where they are.
    folder: PathBuf,
    /// The rows of each.
    rows: usize,
    /// Whether the run goes, so that a file may already hold more.
    going: bool,
    /// Where what is read is counted.
    counted: Arc<Counts>,
}

impl Files {
    /// The numbers of the file at `path`, one for each row.
    fn read(&self, path: &Path) -> Result<Vec<f64>, String> {
        let bytes = std::fs::read(path).map_err(|error| format!("the result cannot be read: {error}"))?;
        let (chunks, rest) = bytes.as_chunks::<8>();
        let whole = chunks.len() == self.rows && rest.is_empty();
        if !(whole || self.going && chunks.len() >= self.rows) {
            return Err("the result is damaged: run again.".to_string());
        }
        self.counted.numbers.fetch_add(chunks.len() as u64, Ordering::Relaxed);
        Ok(chunks
            .iter()
            .take(self.rows)
            .map(|chunk| Sample::told(f64::from_le_bytes(*chunk)))
            .collect())
    }
}

impl Columns for Files {
    fn column(&self, number: usize) -> Result<Vec<f64>, String> {
        self.read(&ResultFolder::column(&self.folder, number))
    }

    fn scale(&self) -> Result<Vec<f64>, String> {
        self.read(&ResultFolder::scale(&self.folder))
    }
}

impl ResultReader {
    /// The curve that the text of `query` names, as columns of the result.
    pub fn curve(&self, query: &ExpressionQuery, catalog: &Catalog) -> Result<Answered, Refusal> {
        let columns = ResultReader::columns_of(query);
        let key = ResultReader::key(query, catalog);
        let manifest = ResultReader::ended(query)?;
        let Some(manifest) = manifest else {
            return Ok(Answered::Reason(
                "A curve of an expression is made when the run ends.".to_string(),
            ));
        };
        if let Some(found) = self.with(&columns, |store| Ok(store.derived(&key)))? {
            return Ok(Answered::Signal(ResultReader::entry(query, &found)));
        }
        let (node, value) = match ResultReader::evaluated(query, &manifest, catalog, None, &self.counted) {
            Ok(done) => done,
            Err(stop) => return Ok(stop.into()),
        };
        if !value.is_curve() {
            let fault = Fault::at(node.span, "This is one number: add it as a measurement.");
            return Ok(Answered::Fault(fault));
        }
        let unit = value.unit.written();
        let mut samples = ResultReader::samples(&value);
        // What the wires hold is kept beside the number, as a recorded signal keeps it.
        let states = value.wires.as_ref().map_or_else(Vec::new, |held| held.states.clone());
        samples.extend(value.wires.as_ref().map(|held| held.codes.clone()));
        let bits = match value.steps {
            Some(Steps::Signal(bits)) => Some(bits),
            _ => None,
        };
        let found = self.with(&columns, |store| store.derive(key, unit, bits, states, &samples))?;
        Ok(Answered::Signal(ResultReader::entry(query, &found)))
    }

    /// The number that the text of `query` measures. It is asked of the rows once for each text, range and run; of a run
    /// that goes it is worked out each time, over the rows that came.
    pub fn measurement(&self, query: &ExpressionQuery, catalog: &Catalog) -> Result<Answered, Refusal> {
        let mut manifest = ResultReader::manifest(query)?;
        let going = manifest.state == ResultState::Running;
        let columns = ResultReader::columns_of(query);
        if going {
            manifest.rows = self.with(&columns, |store| Ok(store.rows))?;
            if manifest.rows == 0 {
                return Ok(Answered::Reason("Nothing has come yet.".to_string()));
            }
        }
        let range = match (query.from, query.to) {
            (Some(from), Some(to)) => Some([from, to]),
            _ => None,
        };
        let key = format!("{} {range:?}", ResultReader::key(query, catalog));
        if !going && let Some(answered) = self.with(&columns, |store| Ok(store.answered(&key)))? {
            return Ok(answered);
        }
        let answered = match self.of_extremes(query, &manifest, catalog, range)? {
            Some(answered) => answered,
            None => self.of_rows(query, &manifest, catalog, range),
        };
        if !going {
            self.with(&columns, |store| {
                store.answer(key, answered.clone());
                Ok(())
            })?;
        }
        Ok(answered)
    }

    /// The answer of a least, a greatest or a peak to peak of one signal over the whole run, from the pyramid of its
    /// column; none for anything else.
    fn of_extremes(
        &self,
        query: &ExpressionQuery,
        manifest: &Manifest,
        catalog: &Catalog,
        range: Option<[f64; 2]>,
    ) -> Result<Option<Answered>, Refusal> {
        let Ok(node) = Parser::read(&query.text) else {
            return Ok(None);
        };
        let one_name = |node: &Node| matches!(node.term, Term::Name(_));
        let one_signal = |node: &Node| match &node.term {
            Term::Name(_) => true,
            Term::Call(of, names) => (of == "v" || of == "i") && names.len() == 1 && names.iter().all(one_name),
            Term::Number(_) | Term::Negated(_) | Term::Joined(..) => false,
        };
        let fits = matches!(&node.term, Term::Call(name, arguments)
            if OF_EXTREMES.contains(&name.as_str()) && arguments.len() == 1 && arguments.iter().all(one_signal));
        if !fits || range.is_some() || manifest.rows < 2 {
            return Ok(None);
        }
        let netlist = Netlist::of(&query.design, catalog);
        let extremes = self.with(&ResultReader::columns_of(query), |store| {
            let mut extents = HashMap::new();
            for signal in &manifest.signals {
                // The pyramid leaves out what is not a finite number, which a measure of the column must see.
                if store.all_finite(signal.column)
                    && let Some(extent) = store.extent(signal.column)?
                {
                    extents.insert(signal.column, extent);
                }
            }
            Ok((extents, store.ends()?))
        })?;
        let (extents, ends) = extremes;
        let columns = Extremes {
            manifest,
            extents,
            ends,
        };
        let names = Names {
            manifest,
            design: &query.design,
            catalog,
            netlist: &netlist,
            columns: &columns,
            gaps: std::cell::Cell::default(),
        };
        let evaluated = Evaluation { names, range }.value(&node);
        Ok(evaluated.ok().map(|value| ResultReader::number(&node, &value)))
    }

    /// The answer read from every row.
    fn of_rows(
        &self,
        query: &ExpressionQuery,
        manifest: &Manifest,
        catalog: &Catalog,
        range: Option<[f64; 2]>,
    ) -> Answered {
        match ResultReader::evaluated(query, manifest, catalog, range, &self.counted) {
            Ok((node, value)) => ResultReader::number(&node, &value),
            Err(stop) => stop.into(),
        }
    }

    /// The answer that the value of a measurement is.
    fn number(node: &Node, value: &Value) -> Answered {
        if value.is_curve() {
            let message = "This is a curve, not one number: measure it, as in `mean(…)`, or add it as a curve.";
            return Answered::Fault(Fault::at(node.span, message));
        }
        let number = value.at(0);
        if value.is_complex() || !number.real.is_finite() {
            return Answered::Reason("There is no finite real value.".to_string());
        }
        Answered::Number {
            value: number.real,
            unit: value.unit.written(),
            note: value.note.clone(),
        }
    }

    /// The manifest of the run the query names; none while it is still running.
    fn ended(query: &ExpressionQuery) -> Result<Option<Manifest>, Refusal> {
        let manifest = ResultReader::manifest(query)?;
        Ok((manifest.state != ResultState::Running).then_some(manifest))
    }

    /// The manifest of the run the query names.
    fn manifest(query: &ExpressionQuery) -> Result<Manifest, Refusal> {
        let folder = ResultFolder::of(&query.directory, &query.analysis);
        let manifest = Manifest::read(&folder)?.ok_or_else(|| Refusal::new("the result is gone"))?;
        if manifest.run != query.run {
            return Err(Refusal::new("the result was replaced by another run"));
        }
        Ok(manifest)
    }

    /// The query of columns of the same result.
    fn columns_of(query: &ExpressionQuery) -> ColumnQuery {
        ColumnQuery {
            directory: query.directory.clone(),
            analysis: query.analysis.clone(),
            run: query.run.clone(),
            columns: Vec::new(),
            from: 0.0,
            to: 0.0,
            pixels: 0,
            logarithmic: false,
            first: 0,
            count: 0,
            plot: 0,
        }
    }

    /// What tells a computed curve from the others: its text and the names the drawing gave it. Moving a part changes
    /// neither, and computes nothing again.
    fn key(query: &ExpressionQuery, catalog: &Catalog) -> String {
        let mut hasher = DefaultHasher::new();
        for net in Netlist::of(&query.design, catalog).nets {
            (net.name, net.made, net.terminals).hash(&mut hasher);
        }
        for part in &query.design.components {
            (&part.name, part.identity()).hash(&mut hasher);
        }
        for probe in &query.design.probes {
            (&probe.name, probe.identity(), probe.measures == Measures::Current).hash(&mut hasher);
        }
        format!("{:x} {}", hasher.finish(), query.text)
    }

    /// The tree and the value of the text of `query` over the result of `manifest`.
    fn evaluated(
        query: &ExpressionQuery,
        manifest: &Manifest,
        catalog: &Catalog,
        range: Option<[f64; 2]>,
        counted: &Arc<Counts>,
    ) -> Result<(Node, Value), Stop> {
        let node = Parser::read(&query.text).map_err(Stop::Wrong)?;
        let netlist = Netlist::of(&query.design, catalog);
        let files = Files {
            folder: ResultFolder::of(&query.directory, &query.analysis),
            rows: manifest.rows,
            going: manifest.state == ResultState::Running,
            counted: Arc::clone(counted),
        };
        let names = Names {
            manifest,
            design: &query.design,
            catalog,
            netlist: &netlist,
            columns: &files,
            gaps: std::cell::Cell::default(),
        };
        let value = Evaluation { names, range }.value(&node)?;
        Ok((node, value))
    }

    /// The entry of the computed curve of `query`: its values, or magnitude, phase and unwrapped phase.
    fn entry(query: &ExpressionQuery, computed: &Computed) -> SignalEntry {
        let columns = &computed.columns;
        SignalEntry {
            bits: computed.bits,
            name: query.text.clone(),
            unit: computed.unit.clone(),
            kind: SignalKind::Quantity,
            terminals: Vec::new(),
            probe: None,
            column: columns.first().copied().unwrap_or_default(),
            coded: columns.get(1).copied().filter(|_| !computed.states.is_empty()),
            states: computed.states.clone(),
            phase: columns.get(1).copied().filter(|_| computed.states.is_empty()),
            unwrapped: columns.get(2).copied(),
        }
    }

    /// The columns a curve is written as.
    fn samples(value: &Value) -> Vec<Vec<f64>> {
        let rows = match &value.data {
            Data::Number(_) => return Vec::new(),
            Data::Real(samples) => return vec![samples.clone()],
            Data::Complex(real, _) => real.len(),
        };
        let numbers = (0..rows).map(|row| value.at(row));
        let magnitude = numbers.clone().map(|number| number.magnitude()).collect();
        let phase: Vec<f64> = numbers.map(|number| number.degrees()).collect();
        let mut last = 0.0;
        let unwrapped = phase
            .iter()
            .map(|phase| {
                let turned = phase + 360.0 * ((last - phase) / 360.0_f64).round();
                if turned.is_finite() {
                    last = turned;
                }
                turned
            })
            .collect();
        vec![magnitude, phase, unwrapped]
    }
}
