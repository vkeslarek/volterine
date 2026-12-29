//! Expressions over a result: a curve becomes columns of its own, which every view reads as any other; a measurement
//! gives one number. Both are computed here, on every row of the run.

use std::hash::{DefaultHasher, Hash, Hasher};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use serde::{Deserialize, Serialize};

use crate::catalog::Catalog;
use crate::design::{Design, Measures};
use crate::expression::Fault;
use crate::expression::evaluation::{Evaluation, Stop};
use crate::expression::names::{Columns, Names};
use crate::expression::syntax::{Node, Parser};
use crate::expression::value::{Data, Steps, Value};
use crate::netlist::Netlist;
use crate::refusal::Refusal;
use crate::results::ResultFolder;
use crate::results::manifest::{Manifest, ResultState, SignalEntry, SignalKind};
use crate::results::pyramid::Sample;
use crate::results::reader::{ColumnQuery, ResultReader};
use crate::results::store::Computed;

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
#[derive(Debug, Serialize)]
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

/// The columns of a result read from its files.
struct Files {
    /// Where they are.
    folder: PathBuf,
    /// The rows of each.
    rows: usize,
    /// Where what is read is counted.
    counted: Arc<AtomicU64>,
}

impl Files {
    /// The numbers of the file at `path`, one for each row.
    fn read(&self, path: &Path) -> Result<Vec<f64>, String> {
        let bytes = std::fs::read(path).map_err(|error| format!("the result cannot be read: {error}"))?;
        let (chunks, rest) = bytes.as_chunks::<8>();
        if chunks.len() != self.rows || !rest.is_empty() {
            return Err("the result is damaged: run again.".to_string());
        }
        self.counted.fetch_add(chunks.len() as u64, Ordering::Relaxed);
        Ok(chunks
            .iter()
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

    /// The number that the text of `query` measures.
    pub fn measurement(&self, query: &ExpressionQuery, catalog: &Catalog) -> Result<Answered, Refusal> {
        let Some(manifest) = ResultReader::ended(query)? else {
            return Ok(Answered::Reason("Measured when the run ends.".to_string()));
        };
        let range = match (query.from, query.to) {
            (Some(from), Some(to)) => Some([from, to]),
            _ => None,
        };
        let (node, value) = match ResultReader::evaluated(query, &manifest, catalog, range, &self.counted) {
            Ok(done) => done,
            Err(stop) => return Ok(stop.into()),
        };
        if value.is_curve() {
            let message = "This is a curve, not one number: measure it, as in `mean(…)`, or add it as a curve.";
            return Ok(Answered::Fault(Fault::at(node.span, message)));
        }
        let number = value.at(0);
        if value.is_complex() || !number.real.is_finite() {
            return Ok(Answered::Reason("There is no finite real value.".to_string()));
        }
        Ok(Answered::Number {
            value: number.real,
            unit: value.unit.written(),
            note: value.note,
        })
    }

    /// The manifest of the run the query names; none while it is still running.
    fn ended(query: &ExpressionQuery) -> Result<Option<Manifest>, Refusal> {
        let folder = ResultFolder::of(&query.directory, &query.analysis);
        let manifest = Manifest::read(&folder)?.ok_or_else(|| Refusal::new("the result is gone"))?;
        if manifest.run != query.run {
            return Err(Refusal::new("the result was replaced by another run"));
        }
        Ok((manifest.state != ResultState::Running).then_some(manifest))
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
        counted: &Arc<AtomicU64>,
    ) -> Result<(Node, Value), Stop> {
        let node = Parser::read(&query.text).map_err(Stop::Wrong)?;
        let netlist = Netlist::of(&query.design, catalog);
        let files = Files {
            folder: ResultFolder::of(&query.directory, &query.analysis),
            rows: manifest.rows,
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
