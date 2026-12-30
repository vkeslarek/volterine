//! Writes the rows of a run as they come: one file for the scale, one for each column, and their pyramids. Nothing of a
//! row is kept in memory, and a reader may take the rows already written at any moment.

use std::fs::File;
use std::io::{BufReader, BufWriter, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use crate::refusal::Refusal;
use crate::results::ResultFolder;
use crate::results::manifest::{Manifest, ResultState};
use crate::results::pyramid::{BLOCK, Pyramid, Sample};
use crate::wire_types::State;

/// The longest a row waits in a buffer before a reader can see it.
const FLUSH_EVERY: Duration = Duration::from_millis(150);

/// What a column is made of.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ColumnSource {
    /// The value of the row at this place.
    Value(usize),
    /// The phase in degrees at this place, without the jumps of a whole turn.
    Unwrapped(usize),
    /// The number that the states at this place say, of `bits` wires with `count` states each; no number where a wire
    /// holds neither 0 nor 1.
    Number {
        /// The place of the states.
        place: usize,
        /// How many states a wire has.
        count: usize,
        /// How many wires.
        bits: u32,
    },
}

impl ColumnSource {
    /// What a column of this takes of `row`; of a phase without jumps, the phase as the row has it.
    pub(crate) fn of(self, row: &[f64]) -> Option<f64> {
        let (ColumnSource::Value(place) | ColumnSource::Unwrapped(place) | ColumnSource::Number { place, .. }) = self;
        let held = row.get(place).copied()?;
        match self {
            ColumnSource::Number { count, bits, .. } => State::number(count, bits, held).map(|number| number as f64),
            ColumnSource::Value(_) | ColumnSource::Unwrapped(_) => Some(held),
        }
    }
}

/// One column as it is written.
struct Column {
    /// What it is made of.
    source: ColumnSource,
    /// The samples.
    values: BufWriter<File>,
    /// The extents of whole blocks, level by level.
    pyramid: Pyramid,
    /// The file that says every sample so far is finite, taken away at the first that is not.
    finite: Option<PathBuf>,
    /// The last number written, for an unwrapped column.
    last: Option<f64>,
}

impl Column {
    /// The value this column takes from a row.
    fn value(&mut self, row: &[f64]) -> f64 {
        let value = self.source.of(row).unwrap_or(f64::NAN);
        let ColumnSource::Unwrapped(_) = self.source else {
            return value;
        };
        let turned = match self.last {
            Some(last) => value + 360.0 * ((last - value) / 360.0).round(),
            None => value,
        };
        if turned.is_finite() {
            self.last = Some(turned);
        }
        turned
    }

    /// Says of the column `number` in `folder`, which holds no sample yet, that all of its samples are finite.
    fn said_finite(folder: &Path, number: usize) -> std::io::Result<PathBuf> {
        let path = ResultFolder::finite(folder, number);
        File::create(&path)?;
        Ok(path)
    }

    /// Writes one sample, the `count`-th, and the extents of the blocks it fills.
    fn push(&mut self, value: f64, count: usize) -> std::io::Result<()> {
        self.values.write_all(&value.to_le_bytes())?;
        if !Sample::plain(value).is_finite()
            && let Some(path) = self.finite.take()
        {
            std::fs::remove_file(path)?;
        }
        self.pyramid.push(value, count)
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
    /// Every sixteenth value of the scale, as the index file has them.
    marks: Vec<f64>,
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
                    pyramid: Pyramid::create(folder, number)?,
                    finite: Some(Column::said_finite(folder, number)?),
                    last: None,
                })
            })
            .collect::<std::io::Result<Vec<_>>>()?;
        Ok(ColumnWriter {
            scale: buffered(ResultFolder::scale(folder))?,
            index: buffered(ResultFolder::index(folder))?,
            columns,
            rows: 0,
            marks: Vec::new(),
            flushed: Instant::now(),
        })
    }

    /// Writes into `folder` the whole column `number` of `samples`, with its pyramid.
    pub(crate) fn whole(folder: &Path, number: usize, samples: &[f64]) -> std::io::Result<()> {
        let mut column = Column {
            source: ColumnSource::Value(0),
            values: BufWriter::new(File::create(ResultFolder::column(folder, number))?),
            pyramid: Pyramid::create(folder, number)?,
            finite: Some(Column::said_finite(folder, number)?),
            last: None,
        };
        for (place, sample) in samples.iter().enumerate() {
            column.push(*sample, place + 1)?;
        }
        column.values.flush()?;
        column.pyramid.flush()
    }

    /// Ends the result in `folder` whose run was stopped from outside, its writer gone: every file is cut to the rows
    /// all of them hold, and `manifest` is written stopped with that many.
    pub fn settle(folder: &Path, mut manifest: Manifest) -> Result<(), Refusal> {
        let columns = 0..manifest.columns();
        let values: Vec<PathBuf> = columns.clone().map(|each| ResultFolder::column(folder, each)).collect();
        let pyramids: Vec<PathBuf> = columns.map(|each| ResultFolder::pyramid(folder, each, 0)).collect();
        let mut rows = ColumnWriter::numbers(&ResultFolder::scale(folder))?
            .min(ColumnWriter::numbers(&ResultFolder::index(folder))?.saturating_mul(BLOCK));
        for path in &values {
            rows = rows.min(ColumnWriter::numbers(path)?);
        }
        for path in &pyramids {
            let blocks = ColumnWriter::numbers(path)? / 2;
            rows = rows.min(blocks.saturating_mul(BLOCK).saturating_add(BLOCK - 1));
        }
        ColumnWriter::cut(&ResultFolder::scale(folder), rows)?;
        ColumnWriter::cut(&ResultFolder::index(folder), rows.div_ceil(BLOCK))?;
        for path in &values {
            ColumnWriter::cut(path, rows)?;
        }
        for (column, path) in pyramids.iter().enumerate() {
            ColumnWriter::cut(path, rows / BLOCK * 2)?;
            // The coarser levels are made again from the finest, which holds the rows kept.
            Pyramid::coarsen(folder, column).map_err(|error| Refusal::file(folder, &error))?;
        }
        manifest.rows = rows;
        manifest.state = ResultState::Stopped;
        manifest.write(folder)
    }

    /// The whole numbers the file at `path` holds.
    fn numbers(path: &Path) -> Result<usize, Refusal> {
        let length = std::fs::metadata(path)
            .map_err(|error| Refusal::file(path, &error))?
            .len();
        Ok(usize::try_from(length / 8).unwrap_or(usize::MAX))
    }

    /// Cuts the file at `path` to `numbers` numbers.
    fn cut(path: &Path, numbers: usize) -> Result<(), Refusal> {
        let length = u64::try_from(numbers).unwrap_or(u64::MAX).saturating_mul(8);
        let file = std::fs::OpenOptions::new().write(true).open(path);
        file.and_then(|file| file.set_len(length))
            .map_err(|error| Refusal::file(path, &error))
    }

    /// Writes the row at `at` of the scale.
    pub fn row(&mut self, at: f64, row: &[f64]) -> std::io::Result<()> {
        if self.rows.is_multiple_of(BLOCK) {
            self.marks.push(at);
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

    /// The first value of the scale.
    pub fn first(&self) -> Option<f64> {
        self.marks.first().copied()
    }

    /// The first row of the block that holds the value `at` of a growing scale, and no earlier than leaves `most` rows.
    pub fn row_of(&self, at: f64, most: usize) -> usize {
        let block = self.marks.partition_point(|mark| *mark <= at).saturating_sub(1);
        block.max(self.rows.saturating_sub(most).div_ceil(BLOCK)) * BLOCK
    }

    /// Writes the rows from `from`, the first of a block, out of `old` into the folder `new`, and goes on there.
    pub fn moved(
        mut self,
        old: &Path,
        new: &Path,
        sources: &[ColumnSource],
        from: usize,
    ) -> std::io::Result<ColumnWriter> {
        self.flush()?;
        let mut next = ColumnWriter::new(new, sources)?;
        let kept = self.rows.saturating_sub(from);
        let samples = |path: PathBuf| -> std::io::Result<BufReader<File>> {
            let mut file = File::open(path)?;
            file.seek(SeekFrom::Start(from as u64 * 8))?;
            Ok(BufReader::new(file))
        };
        let number = |file: &mut BufReader<File>| -> std::io::Result<f64> {
            let mut bytes = [0; 8];
            file.read_exact(&mut bytes)?;
            Ok(f64::from_le_bytes(bytes))
        };
        let mut scale = samples(ResultFolder::scale(old))?;
        for place in 0..kept {
            let at = number(&mut scale)?;
            if place.is_multiple_of(BLOCK) {
                next.marks.push(at);
                next.index.write_all(&at.to_le_bytes())?;
            }
            next.scale.write_all(&at.to_le_bytes())?;
        }
        for (place, (column, before)) in next.columns.iter_mut().zip(&self.columns).enumerate() {
            let mut values = samples(ResultFolder::column(old, place))?;
            for count in 1..=kept {
                column.push(number(&mut values)?, count)?;
            }
            column.last = before.last;
        }
        next.rows = kept;
        next.flush()?;
        Ok(next)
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
