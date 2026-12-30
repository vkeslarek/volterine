//! The changes of a level: the instant of the next one, of the one before, or of the one nearest to a place. A level
//! changes between two rows that stand at the same instant, so an edge is found where it is, whatever the steps were.

use std::ops::ControlFlow;
use std::path::PathBuf;

use serde::Deserialize;

use crate::refusal::Refusal;
use crate::results::ResultFolder;
use crate::results::manifest::Manifest;
use crate::results::reader::ResultReader;
use crate::results::rows::Rows;

/// Which change is asked for.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Toward {
    /// The first after the place.
    Next,
    /// The last before it.
    Previous,
    /// The closest to it, of those no farther than the request says.
    Nearest,
}

/// A change asked of one column.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct EdgeQuery {
    /// The project.
    pub directory: PathBuf,
    /// The analysis.
    pub analysis: String,
    /// The run the page knows.
    pub run: String,
    /// The column of the level.
    pub column: usize,
    /// The place of the scale it is asked from.
    pub at: f64,
    /// Which one.
    pub toward: Toward,
    /// How far from the place the nearest may be.
    #[serde(default)]
    pub within: f64,
}

impl ResultReader {
    /// The place of the scale of the change that `query` asks for; none when there is none.
    pub fn edge(&self, query: &EdgeQuery) -> Result<Option<f64>, Refusal> {
        let folder = ResultFolder::of(&query.directory, &query.analysis);
        let manifest = Manifest::read(&folder)?.ok_or_else(|| Refusal::new("the result is gone"))?;
        if manifest.run != query.run {
            return Err(Refusal::new("the result was replaced by another run"));
        }
        let files = [
            ResultFolder::scale(&folder),
            ResultFolder::column(&folder, query.column),
        ];
        let (at, mut before, mut found) = (query.at, f64::NAN, None);
        Rows::each(&files, manifest.rows, &self.counted.numbers, |values| {
            let (place, value) = (values[0], values[1]);
            let changed = !before.is_nan() && value.to_bits() != before.to_bits();
            before = value;
            if changed {
                match query.toward {
                    Toward::Next if place > at => {
                        found = Some(place);
                        return ControlFlow::Break(());
                    }
                    Toward::Previous if place < at => found = Some(place),
                    Toward::Previous => return ControlFlow::Break(()),
                    Toward::Nearest => {
                        let near = (place - at).abs();
                        if near <= query.within && found.is_none_or(|held: f64| near < (held - at).abs()) {
                            found = Some(place);
                        }
                    }
                    Toward::Next => {}
                }
            }
            ControlFlow::Continue(())
        })?;
        Ok(found)
    }
}

/// What the levels of some columns passed through at one instant.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct InstantQuery {
    /// The project.
    pub directory: PathBuf,
    /// The analysis.
    pub analysis: String,
    /// The run the page knows.
    pub run: String,
    /// The columns of the levels.
    pub columns: Vec<usize>,
    /// The instant.
    pub at: f64,
}

impl ResultReader {
    /// For each column of `query` the values it held at its instant, the one before and the one after among them, in
    /// order; empty where no row stands at it.
    pub fn instant(&self, query: &InstantQuery) -> Result<Vec<Vec<f64>>, Refusal> {
        let folder = ResultFolder::of(&query.directory, &query.analysis);
        let manifest = Manifest::read(&folder)?.ok_or_else(|| Refusal::new("the result is gone"))?;
        if manifest.run != query.run {
            return Err(Refusal::new("the result was replaced by another run"));
        }
        let mut files = vec![ResultFolder::scale(&folder)];
        files.extend(
            query
                .columns
                .iter()
                .map(|column| ResultFolder::column(&folder, *column)),
        );
        let mut held: Vec<Vec<f64>> = vec![Vec::new(); query.columns.len()];
        Rows::each(&files, manifest.rows, &self.counted.numbers, |values| {
            if values[0] > query.at {
                return ControlFlow::Break(());
            }
            if values[0].to_bits() == query.at.to_bits() {
                for (column, value) in held.iter_mut().zip(&values[1..]) {
                    if column.last().is_none_or(|last| last.to_bits() != value.to_bits()) {
                        column.push(*value);
                    }
                }
            }
            ControlFlow::Continue(())
        })?;
        Ok(held)
    }
}
