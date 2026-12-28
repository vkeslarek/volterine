//! Writes the rows of a run as they come: one file for the scale, one for each column, and their pyramids. Nothing of a
//! row is kept in memory, and a reader may take the rows already written at any moment.

use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::Path;
use std::time::{Duration, Instant};

use crate::results::ResultFolder;
use crate::results::pyramid::{BLOCK, Extent};

/// The longest a row waits in a buffer before a reader can see it.
const FLUSH_EVERY: Duration = Duration::from_millis(150);

/// What a column is made of.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ColumnSource {
    /// The value of the row at this place.
    Value(usize),
    /// The phase in degrees at this place, without the jumps of a whole turn.
    Unwrapped(usize),
}

/// One column as it is written.
struct Column {
    /// What it is made of.
    source: ColumnSource,
    /// The samples.
    values: BufWriter<File>,
    /// The extents of whole blocks.
    pyramid: BufWriter<File>,
    /// The extent of the block being filled.
    block: Extent,
    /// The last number written, for an unwrapped column.
    last: Option<f64>,
}

impl Column {
    /// The value this column takes from a row.
    fn value(&mut self, row: &[f64]) -> f64 {
        match self.source {
            ColumnSource::Value(place) => row.get(place).copied().unwrap_or(f64::NAN),
            ColumnSource::Unwrapped(place) => {
                let phase = row.get(place).copied().unwrap_or(f64::NAN);
                let turned = match self.last {
                    Some(last) => phase + 360.0 * ((last - phase) / 360.0).round(),
                    None => phase,
                };
                if turned.is_finite() {
                    self.last = Some(turned);
                }
                turned
            }
        }
    }

    /// Writes one sample, the `count`-th, and the extent of its block when it is full.
    fn push(&mut self, value: f64, count: usize) -> std::io::Result<()> {
        self.values.write_all(&value.to_le_bytes())?;
        self.block.take(value);
        if count.is_multiple_of(BLOCK) {
            self.pyramid.write_all(&self.block.least.to_le_bytes())?;
            self.pyramid.write_all(&self.block.greatest.to_le_bytes())?;
            self.block = Extent::EMPTY;
        }
        Ok(())
    }
}

/// The writer of one result.
pub struct ColumnWriter {
    /// The scale of the rows.
    scale: BufWriter<File>,
    /// Every sixteenth value of the scale.
    index: BufWriter<File>,
    /// The columns.
    columns: Vec<Column>,
    /// Rows written.
    rows: usize,
    /// When the buffers were last written out.
    flushed: Instant,
}

impl ColumnWriter {
    /// A writer into the folder `folder` of the columns made of `sources`.
    pub fn new(folder: &Path, sources: &[ColumnSource]) -> std::io::Result<ColumnWriter> {
        let buffered = |path| File::create(path).map(BufWriter::new);
        let columns = sources
            .iter()
            .enumerate()
            .map(|(number, source)| {
                Ok(Column {
                    source: *source,
                    values: buffered(ResultFolder::column(folder, number))?,
                    pyramid: buffered(ResultFolder::pyramid(folder, number))?,
                    block: Extent::EMPTY,
                    last: None,
                })
            })
            .collect::<std::io::Result<Vec<_>>>()?;
        Ok(ColumnWriter {
            scale: buffered(ResultFolder::scale(folder))?,
            index: buffered(ResultFolder::index(folder))?,
            columns,
            rows: 0,
            flushed: Instant::now(),
        })
    }

    /// Writes the row at `at` of the scale.
    pub fn row(&mut self, at: f64, row: &[f64]) -> std::io::Result<()> {
        if self.rows.is_multiple_of(BLOCK) {
            self.index.write_all(&at.to_le_bytes())?;
        }
        self.scale.write_all(&at.to_le_bytes())?;
        self.rows += 1;
        for column in &mut self.columns {
            let value = column.value(row);
            column.push(value, self.rows)?;
        }
        if self.flushed.elapsed() >= FLUSH_EVERY {
            self.flush()?;
        }
        Ok(())
    }

    /// Rows written.
    pub fn rows(&self) -> usize {
        self.rows
    }

    /// Writes out what is buffered: the columns first, so that a reader that sees a value of the scale has its samples.
    pub fn flush(&mut self) -> std::io::Result<()> {
        for column in &mut self.columns {
            column.values.flush()?;
            column.pyramid.flush()?;
        }
        self.index.flush()?;
        self.scale.flush()?;
        self.flushed = Instant::now();
        Ok(())
    }
}
