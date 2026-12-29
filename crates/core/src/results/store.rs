//! Answers what of a result a view sees: the samples of a span, or the least and the greatest of each of its columns of
//! pixels. The samples stay on disk; of the pyramids and of the index of the scale only what a view needs is read.

use std::cell::RefCell;
use std::collections::HashMap;
use std::fs::File;
use std::os::unix::fs::FileExt;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use crate::refusal::Refusal;
use crate::results::ResultFolder;
use crate::results::column_writer::ColumnWriter;
use crate::results::derived::Answered;
use crate::results::manifest::{Manifest, ResultState};
use crate::results::pyramid::{BLOCK, Extent, LEVELS, Pyramid, Sample};
use crate::results::spread::{Line, PASSES, SpreadSearch};

/// The most columns of pixels a window may ask for.
const MOST_PIXELS: usize = 8192;
/// Samples for each column of pixels under which a range is read whole rather than through the pyramid.
const READ_WHOLE: usize = 64;
/// Rows read at once when every row of a column is looked at.
const CHUNK: usize = 1 << 16;
/// The most rows one request of a table gives.
const MOST_ROWS: usize = 100_000;

/// Entries of the index read at once.
const INDEX_PART: usize = 512;

/// Rows up to which where a curve spends the scale is measured on the rows themselves.
const EXACT_ROWS: usize = 1 << 18;

/// The most blocks of a pyramid that a longer curve is measured on.
const MOST_BLOCKS: usize = 1 << 17;

/// The numbers read of the files of results, counted.
pub(crate) type Read = Arc<AtomicU64>;

/// A file of 64-bit numbers.
struct Numbers {
    /// The file.
    file: File,
    /// Its path, for faults.
    path: PathBuf,
    /// Where what is read of it is counted.
    counted: Read,
}

impl Numbers {
    /// Opens the file at `path`.
    fn open(path: PathBuf, counted: &Read) -> Result<Numbers, Refusal> {
        let file = File::open(&path).map_err(|error| Refusal::file(&path, &error))?;
        let counted = Arc::clone(counted);
        Ok(Numbers { file, path, counted })
    }

    /// Its length in bytes.
    fn length(&self) -> Result<u64, Refusal> {
        let metadata = self.file.metadata();
        Ok(metadata.map_err(|error| Refusal::file(&self.path, &error))?.len())
    }

    /// How many whole numbers it holds.
    fn count(&self) -> Result<usize, Refusal> {
        Ok(usize::try_from(self.length()? / 8).unwrap_or(usize::MAX))
    }

    /// Refuses a file that does not hold exactly the `numbers` that a result of `rows` rows gives it.
    fn agrees(&self, numbers: usize, rows: usize) -> Result<(), Refusal> {
        let length = self.length()?;
        if u64::try_from(numbers).is_ok_and(|numbers| numbers.saturating_mul(8) == length) {
            return Ok(());
        }
        let name = self.path.file_name().unwrap_or_default().to_string_lossy();
        let folder = self.path.parent().unwrap_or(&self.path);
        Err(Refusal::new(format!(
            "the result in `{}` is damaged: `{name}` holds {length} bytes, not the {numbers} numbers of {rows} rows",
            folder.display()
        )))
    }

    /// The numbers from `first` up to `end`.
    fn read(&self, first: usize, end: usize) -> Result<Vec<f64>, Refusal> {
        let mut bytes = vec![0; end.saturating_sub(first) * 8];
        let offset = u64::try_from(first).unwrap_or(u64::MAX).saturating_mul(8);
        self.file
            .read_exact_at(&mut bytes, offset)
            .map_err(|error| Refusal::file(&self.path, &error))?;
        let (chunks, _) = bytes.as_chunks::<8>();
        self.counted.fetch_add(chunks.len() as u64, Ordering::Relaxed);
        Ok(chunks.iter().map(|chunk| f64::from_le_bytes(*chunk)).collect())
    }

    /// The samples from `first` up to `end`, each as [`Sample::plain`] has it.
    fn samples(&self, first: usize, end: usize) -> Result<Vec<f64>, Refusal> {
        let numbers = self.read(first, end)?;
        Ok(numbers.into_iter().map(Sample::plain).collect())
    }

    /// The samples from `first` up to `end` as a table tells them.
    fn told(&self, first: usize, end: usize) -> Result<Vec<f64>, Refusal> {
        let numbers = self.read(first, end)?;
        Ok(numbers.into_iter().map(Sample::told).collect())
    }
}

/// One column with its pyramid, of which only what a view needs is read.
struct Series {
    /// The samples.
    values: Numbers,
    /// The extents of whole blocks on disk, level by level.
    levels: Vec<Numbers>,
    /// The whole blocks each level had at the last look.
    whole: [usize; LEVELS],
    /// The block of samples read last: its place and its samples.
    cached: Option<(usize, Vec<f64>)>,
}

impl Series {
    /// The column `number` in `folder`.
    fn open(folder: &Path, number: usize, counted: &Read) -> Result<Series, Refusal> {
        Ok(Series {
            values: Numbers::open(ResultFolder::column(folder, number), counted)?,
            levels: (0..LEVELS)
                .map(|level| Numbers::open(ResultFolder::pyramid(folder, number, level), counted))
                .collect::<Result<_, Refusal>>()?,
            whole: [0; LEVELS],
            cached: None,
        })
    }

    /// Sees how many blocks were written of the `rows` rows.
    fn grow(&mut self, rows: usize) -> Result<(), Refusal> {
        for (level, file) in self.levels.iter().enumerate() {
            self.whole[level] = (rows / Pyramid::samples_of(level)).min(file.count()? / 2);
        }
        Ok(())
    }

    /// Takes into `extent` the samples from `first` up to `end`, both in one block.
    fn take_part(&mut self, extent: &mut Extent, first: usize, end: usize, rows: usize) -> Result<(), Refusal> {
        if first >= end {
            return Ok(());
        }
        let block = first / BLOCK;
        // A block read while the result was growing may end before what is asked of it now.
        let holds = |(place, samples): &(usize, Vec<f64>)| *place == block && samples.len() >= end - block * BLOCK;
        if !self.cached.as_ref().is_some_and(holds) {
            let samples = self.values.samples(block * BLOCK, ((block + 1) * BLOCK).min(rows))?;
            self.cached = Some((block, samples));
        }
        if let Some((_, samples)) = &self.cached {
            extent.take_all(&samples[first - block * BLOCK..end - block * BLOCK]);
        }
        Ok(())
    }

    /// Takes into `extent` the samples from `first` up to `end` read from the rows themselves.
    fn take_rows(&mut self, extent: &mut Extent, first: usize, end: usize, rows: usize) -> Result<(), Refusal> {
        let mut at = first;
        while at < end {
            let next = ((at / BLOCK + 1) * BLOCK).min(end);
            self.take_part(extent, at, next, rows)?;
            at = next;
        }
        Ok(())
    }

    /// Takes into `extent` the samples from `first` up to `end`: the whole blocks of the levels under `levels`, the
    /// coarsest first, and what is left at either end from finer ones and at last from the rows.
    fn take_range(
        &mut self,
        extent: &mut Extent,
        first: usize,
        end: usize,
        rows: usize,
        levels: usize,
    ) -> Result<(), Refusal> {
        if first >= end {
            return Ok(());
        }
        let Some(level) = levels.checked_sub(1) else {
            return self.take_rows(extent, first, end, rows);
        };
        let size = Pyramid::samples_of(level);
        let start = first.div_ceil(size);
        let stop = (end / size).min(self.whole[level]);
        if start >= stop {
            return self.take_range(extent, first, end, rows, level);
        }
        self.take_range(extent, first, start * size, rows, level)?;
        let pairs = self.levels[level].read(start * 2, stop * 2)?;
        let (pairs, _) = pairs.as_chunks::<2>();
        for (place, &[least, greatest]) in pairs.iter().enumerate() {
            let block = Extent { least, greatest };
            if block.is_plain() {
                extent.join(block);
            } else {
                // A block written with a number without end is worked out again from what is finer.
                let at = (start + place) * size;
                self.take_range(extent, at, at + size, rows, level)?;
            }
        }
        self.take_range(extent, stop * size, end, rows, level)
    }

    /// The extent of the samples from `first` up to `end`.
    fn extent(&mut self, first: usize, end: usize, rows: usize) -> Result<Extent, Refusal> {
        let mut extent = Extent::EMPTY;
        self.take_range(&mut extent, first, end, rows, LEVELS)?;
        Ok(extent)
    }
}

/// Every sixteenth value of the scale, on disk, read by parts as a search needs them.
struct Index {
    /// The file.
    file: Numbers,
    /// The entries there are for the rows seen.
    entries: usize,
    /// The parts read so far.
    parts: RefCell<HashMap<usize, Vec<f64>>>,
}

impl Index {
    /// The entry at `place`.
    fn entry(&self, place: usize) -> Result<f64, Refusal> {
        let (part, within) = (place / INDEX_PART, place % INDEX_PART);
        let mut parts = self.parts.borrow_mut();
        // A part read while the result was growing may end before the entry asked of it now.
        if parts.get(&part).is_none_or(|held| held.len() <= within) {
            let first = part * INDEX_PART;
            let end = (first + INDEX_PART).min(self.entries);
            parts.insert(part, self.file.read(first, end)?);
        }
        let held = parts.get(&part).and_then(|held| held.get(within));
        held.copied()
            .ok_or_else(|| Refusal::new("the index of the result ends before its rows"))
    }

    /// How many entries stand before the first that is not `within`.
    fn count(&self, within: impl Fn(&f64) -> bool) -> Result<usize, Refusal> {
        let (mut low, mut high) = (0, self.entries);
        while low < high {
            let middle = low + (high - low) / 2;
            if within(&self.entry(middle)?) {
                low = middle + 1;
            } else {
                high = middle;
            }
        }
        Ok(low)
    }
}

/// A range of the scale and the columns of pixels it is drawn in.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Span {
    /// Its left end.
    pub from: f64,
    /// Its right end.
    pub to: f64,
    /// Columns of pixels.
    pub pixels: usize,
    /// Whether the columns are even in the logarithm of the scale.
    pub logarithmic: bool,
}

impl Span {
    /// The value of the scale at `share` of the span, from 0 at its left to 1 at its right.
    fn at(&self, share: f64) -> f64 {
        if self.logarithmic {
            self.from * (self.to / self.from).powf(share)
        } else {
            self.from + (self.to - self.from) * share
        }
    }
}

/// What a spread is, or what will measure it.
pub(crate) enum Measuring {
    /// Already measured: `least, greatest, lower, upper`.
    Known([f64; 4]),
    /// To be measured.
    Due(Measure),
}

/// The level of a pyramid that a long curve is measured on.
struct Blocks {
    /// The extents of the level.
    extents: Numbers,
    /// Every sixteenth value of the scale.
    index: Numbers,
    /// The rows of a block.
    size: usize,
}

/// The measure of one column: it reads from files it opened itself, so that nothing waits for it. A short curve is
/// measured on its rows; a long one on the blocks of its pyramid, each taken as spread evenly from its least to its
/// greatest sample, so that the bounds are values of the curve within what one block spans.
pub(crate) struct Measure {
    /// The scale.
    scale: Numbers,
    /// The samples.
    values: Numbers,
    /// For a long curve, what it is measured on in their place.
    blocks: Option<Blocks>,
    /// The rows measured.
    rows: usize,
    /// Which column.
    column: usize,
    /// Its least and greatest value.
    extent: [f64; 2],
    /// Whether the logarithm of the scale is measured.
    logarithmic: bool,
}

impl Measure {
    /// The spread, `least, greatest, lower, upper`.
    pub(crate) fn run(&self) -> Result<[f64; 4], Refusal> {
        let [least, greatest] = self.extent;
        // A constant, or a lone row, has nothing to leave out.
        if greatest <= least || self.rows < 2 {
            return Ok([least, greatest, least, greatest]);
        }
        let mut search = SpreadSearch::over(least, greatest, self.logarithmic);
        // The blocks of a long curve are read once and passed over in memory; its rows are read at each pass.
        let held = self.blocks.as_ref().map(|blocks| self.lines(blocks)).transpose()?;
        for pass in 0..PASSES {
            if pass > 0 {
                search.narrow();
            }
            match &held {
                Some(lines) => lines.iter().for_each(|line| search.add(*line)),
                None => self.pieces(0, |at, values| search.take(at, values))?,
            }
        }
        search.narrow();
        let mut bounds = search.finish();
        match &held {
            Some(lines) => lines.iter().for_each(|line| bounds.add(*line)),
            None => self.pieces(0, |at, values| bounds.take(at, values))?,
        }
        let [lower, upper] = bounds.found(self.extent);
        Ok([least, greatest, lower, upper])
    }

    /// The blocks of a long curve, and the rows after the last, as lines: the least and the greatest value of each and
    /// the length of the scale it spans.
    fn lines(&self, blocks: &Blocks) -> Result<Vec<Line>, Refusal> {
        let count = self.rows / blocks.size;
        let pairs = blocks.extents.read(0, count * 2)?;
        let entries = blocks.index.read(0, self.rows.div_ceil(BLOCK))?;
        // The last block ends where the rows after it begin, which is measured with them.
        let last = self.scale.read(
            (count * blocks.size).min(self.rows - 1),
            self.rows.min(count * blocks.size + 1),
        )?;
        let place = |block: usize| match entries.get(block * blocks.size / BLOCK) {
            Some(at) if block < count => *at,
            _ => last.first().copied().unwrap_or(f64::NAN),
        };
        let (pairs, _) = pairs.as_chunks::<2>();
        let mut lines = Vec::with_capacity(pairs.len());
        for (number, &[least, greatest]) in pairs.iter().enumerate() {
            let length = SpreadSearch::length_of(self.logarithmic, place(number), place(number + 1));
            let block = Extent { least, greatest };
            if !block.is_plain() {
                // A block written with a number without end is measured on its rows.
                let (first, end) = (number * blocks.size, (number + 1) * blocks.size);
                lines.extend(SpreadSearch::lines(
                    self.logarithmic,
                    &self.scale.read(first, end)?,
                    &self.values.samples(first, end)?,
                ));
            } else if !block.is_empty() && length.is_finite() {
                lines.push((least, greatest, length));
            }
        }
        let tail = |at: &[f64], values: &[f64]| lines.extend(SpreadSearch::lines(self.logarithmic, at, values));
        self.pieces(count * blocks.size, tail)?;
        Ok(lines)
    }

    /// Hands the rows from `first` to `take` a piece at a time.
    fn pieces(&self, mut first: usize, mut take: impl FnMut(&[f64], &[f64])) -> Result<(), Refusal> {
        while first + 1 < self.rows {
            let end = (first + CHUNK + 1).min(self.rows);
            let at = self.scale.read(first, end)?;
            take(&at, &self.values.samples(first, end)?);
            first = end - 1;
        }
        Ok(())
    }
}

/// The columns computed from others, and the unit of the first.
#[derive(Debug, Clone)]
pub(crate) struct Computed {
    /// Their numbers.
    pub(crate) columns: Vec<usize>,
    /// The unit.
    pub(crate) unit: String,
    /// The bits, when they are the levels of a digital signal.
    pub(crate) bits: Option<u32>,
    /// With states, what a wire can hold; the second column then holds what each does.
    pub(crate) states: Vec<String>,
}

/// A result being read.
pub struct ResultStore {
    /// Where it is.
    folder: PathBuf,
    /// What it holds.
    pub manifest: Manifest,
    /// The scale of the rows.
    scale: Numbers,
    /// Every sixteenth value of the scale.
    index: Index,
    /// The numbers read of its files.
    counted: Read,
    /// The columns.
    series: Vec<Series>,
    /// The measurements answered so far, by what was asked.
    answers: HashMap<String, Answered>,
    /// The columns computed from others, by what computed them.
    derived: HashMap<String, Computed>,
    /// The spreads answered so far, by column and measure of the scale, with the rows they were made of.
    spreads: HashMap<(usize, bool), (usize, [f64; 4])>,
    /// Rows every column holds.
    pub rows: usize,
    /// 1 when the scale grows with the rows, -1 when it falls, as in a sweep downwards.
    direction: f64,
}

impl ResultStore {
    /// The store of the result in `folder`.
    pub fn open(folder: &Path, manifest: Manifest) -> Result<ResultStore, Refusal> {
        ResultStore::counted(folder, manifest, &Read::default())
    }

    /// How many numbers were read of its files so far.
    pub fn numbers_read(&self) -> u64 {
        self.counted.load(Ordering::SeqCst)
    }

    /// Opens the result in `folder`, whose manifest is `manifest`.
    pub(crate) fn counted(folder: &Path, manifest: Manifest, counted: &Read) -> Result<ResultStore, Refusal> {
        if manifest.state != ResultState::Running {
            ResultStore::complete(folder, &manifest)?;
        }
        let series = (0..manifest.columns())
            .map(|column| Series::open(folder, column, counted))
            .collect::<Result<Vec<_>, Refusal>>()?;
        let mut store = ResultStore {
            folder: folder.to_path_buf(),
            manifest,
            scale: Numbers::open(ResultFolder::scale(folder), counted)?,
            index: Index {
                file: Numbers::open(ResultFolder::index(folder), counted)?,
                entries: 0,
                parts: RefCell::new(HashMap::new()),
            },
            counted: Arc::clone(counted),
            series,
            answers: HashMap::new(),
            derived: HashMap::new(),
            spreads: HashMap::new(),
            rows: 0,
            direction: 1.0,
        };
        store.grow()?;
        Ok(store)
    }

    /// Makes the coarser levels of the pyramids of a result that an earlier build saved without them, once.
    fn complete(folder: &Path, manifest: &Manifest) -> Result<(), Refusal> {
        for column in 0..manifest.columns() {
            let lacks = (1..LEVELS).any(|level| !ResultFolder::pyramid(folder, column, level).exists());
            if lacks && ResultFolder::pyramid(folder, column, 0).exists() {
                Pyramid::coarsen(folder, column).map_err(|error| {
                    Refusal::new(format!(
                        "the result in `{}` was saved without what long results are read through, and it cannot be \
                         made: {error}",
                        folder.display()
                    ))
                })?;
            }
        }
        Ok(())
    }

    /// What `key` computed, when it did.
    pub(crate) fn derived(&self, key: &str) -> Option<Computed> {
        self.derived.get(key).cloned()
    }

    /// Writes `columns`, computed from others, as columns of their own with their pyramids, and keeps them under `key`;
    /// answers their numbers, with the `unit` of the first.
    pub(crate) fn derive(
        &mut self,
        key: String,
        unit: String,
        bits: Option<u32>,
        states: Vec<String>,
        columns: &[Vec<f64>],
    ) -> Result<Computed, Refusal> {
        let mut numbers = Vec::with_capacity(columns.len());
        for samples in columns {
            let number = self.series.len();
            ColumnWriter::whole(&self.folder, number, samples).map_err(|error| Refusal::file(&self.folder, &error))?;
            let mut series = Series::open(&self.folder, number, &self.counted)?;
            series.grow(self.rows)?;
            self.series.push(series);
            numbers.push(number);
        }
        let computed = Computed {
            columns: numbers,
            unit,
            bits,
            states,
        };
        self.derived.insert(key, computed.clone());
        Ok(computed)
    }

    /// Whether the files are still in the folder: an open file is read even after it was removed.
    pub fn is_present(&self) -> bool {
        let columns = 0..self.series.len();
        let mut files = columns.map(|column| ResultFolder::column(&self.folder, column));
        ResultFolder::scale(&self.folder).exists() && files.all(|file| file.exists())
    }

    /// Refuses a file of an ended result whose length is not the one its rows give.
    fn agrees(&self) -> Result<(), Refusal> {
        let rows = self.manifest.rows;
        self.scale.agrees(rows, rows)?;
        self.index.file.agrees(rows.div_ceil(BLOCK), rows)?;
        for series in &self.series {
            series.values.agrees(rows, rows)?;
            for (level, file) in series.levels.iter().enumerate() {
                file.agrees(rows / Pyramid::samples_of(level) * 2, rows)?;
            }
        }
        Ok(())
    }

    /// The rows every file holds of a result that is still being written.
    fn written(&self) -> Result<usize, Refusal> {
        let mut rows = self.scale.count()?;
        for series in &self.series {
            rows = rows.min(series.values.count()?);
        }
        Ok(rows.min(self.index.file.count()?.saturating_mul(BLOCK)))
    }

    /// Reads what was written since the last look. A result that ended and whose files disagree with it is damaged.
    pub fn grow(&mut self) -> Result<(), Refusal> {
        let rows = if self.manifest.state == ResultState::Running {
            self.written()?
        } else {
            self.agrees()?;
            self.manifest.rows
        };
        self.index.entries = rows.div_ceil(BLOCK);
        for series in &mut self.series {
            series.grow(rows)?;
        }
        self.rows = rows;
        if rows > 1 {
            let ends = [self.scale.read(0, 1)?, self.scale.read(rows - 1, rows)?];
            self.direction = if ends[1] < ends[0] { -1.0 } else { 1.0 };
        }
        Ok(())
    }

    /// Whether every sample of `column` was said to be a finite number as it was written; of a result of an earlier
    /// build nothing was said.
    pub(crate) fn all_finite(&self, column: usize) -> bool {
        ResultFolder::finite(&self.folder, column).exists()
    }

    /// What was answered for `key`, when it was asked.
    pub(crate) fn answered(&self, key: &str) -> Option<Answered> {
        self.answers.get(key).cloned()
    }

    /// Keeps what was answered for `key`.
    pub(crate) fn answer(&mut self, key: String, answered: Answered) {
        self.answers.insert(key, answered);
    }

    /// The first and the last value of the scale, in the order of the rows.
    pub(crate) fn ends(&self) -> Result<[f64; 2], Refusal> {
        let last = self.rows.saturating_sub(1);
        Ok([self.scale.read(0, 1)?[0], self.scale.read(last, self.rows)?[0]])
    }

    /// The least and the greatest value of the scale; none without rows.
    pub fn reach(&self) -> Result<Option<[f64; 2]>, Refusal> {
        if self.rows == 0 {
            return Ok(None);
        }
        let first = self.scale.read(0, 1)?[0];
        let last = self.scale.read(self.rows - 1, self.rows)?[0];
        Ok(Some([first.min(last), first.max(last)]))
    }

    /// How many rows stand at or before `at`, in the order of the rows; with `before`, strictly before it.
    fn count_to(&self, at: f64, before: bool) -> Result<usize, Refusal> {
        let sign = self.direction;
        let within = |value: &f64| {
            if before {
                sign * value < sign * at
            } else {
                sign * value <= sign * at
            }
        };
        let entries = self.index.count(within)?;
        if entries == 0 {
            return Ok(0);
        }
        let start = (entries - 1) * BLOCK;
        let block = self.scale.read(start, (start + BLOCK).min(self.rows))?;
        Ok(start + block.partition_point(within))
    }

    /// Whether the rows reach `at`; a place that only rounding puts beyond an end is at that end.
    fn reaches(&self, at: f64) -> Result<bool, Refusal> {
        /// The part of the size of the ends that rounding may move a place by.
        const ROUNDING: f64 = 1e-12;
        let Some([least, greatest]) = self.reach()? else {
            return Ok(false);
        };
        let slack = least.abs().max(greatest.abs()) * ROUNDING;
        Ok(at >= least - slack && at <= greatest + slack)
    }

    /// The value of the column `column` at `at`, between the rows around it; in the logarithm of the scale when asked.
    /// Where the rows do not reach there is none: `NaN`.
    fn value_at(&self, column: usize, at: f64, logarithmic: bool) -> Result<f64, Refusal> {
        if !self.reaches(at)? {
            return Ok(f64::NAN);
        }
        let after = self.count_to(at, false)?.clamp(1, self.rows);
        let next = after.min(self.rows - 1);
        let ends = self.scale.read(after - 1, next + 1)?;
        let values = self.series[column].values.samples(after - 1, next + 1)?;
        let (Some(&low), Some(&high)) = (ends.first(), ends.last()) else {
            return Ok(f64::NAN);
        };
        let (Some(&left), Some(&right)) = (values.first(), values.last()) else {
            return Ok(f64::NAN);
        };
        if high.total_cmp(&low).is_eq() {
            return Ok(left);
        }
        let share = if logarithmic {
            (at / low).ln() / (high / low).ln()
        } else {
            (at - low) / (high - low)
        };
        let share = share.clamp(0.0, 1.0);
        Ok(if share <= 0.0 {
            left
        } else if share >= 1.0 {
            right
        } else {
            left + (right - left) * share
        })
    }

    /// The values of `columns` at `at`.
    pub fn values(&self, columns: &[usize], at: f64, logarithmic: bool) -> Result<Vec<f64>, Refusal> {
        self.check(columns)?;
        columns
            .iter()
            .map(|column| self.value_at(*column, at, logarithmic))
            .collect()
    }

    /// Refuses a column the result does not have.
    fn check(&self, columns: &[usize]) -> Result<(), Refusal> {
        match columns.iter().find(|column| **column >= self.series.len()) {
            Some(column) => Err(Refusal::new(format!("the result has no column {column}"))),
            None => Ok(()),
        }
    }

    /// What a view of `span` sees of `columns`. With fewer than two rows for each column of pixels the answer is
    /// `0, n, x..., y of the first..., y of the next...`; else `1, pixels, least..., greatest..., least..., ...`, where a
    /// column of pixels without a row has the value of the line that crosses it.
    pub fn window(&mut self, columns: &[usize], span: Span) -> Result<Vec<f64>, Refusal> {
        self.check(columns)?;
        let pixels = span.pixels.clamp(1, MOST_PIXELS);
        let ordered = span.from.is_finite() && span.to.is_finite() && span.from < span.to;
        if !ordered || (span.logarithmic && span.from <= 0.0) {
            return Err(Refusal::new(format!("no range from {} to {}", span.from, span.to)));
        }
        let span = Span { pixels, ..span };
        let [low, high] = if self.direction > 0.0 {
            [span.from, span.to]
        } else {
            [span.to, span.from]
        };
        let inside = self.count_to(low, true)?;
        let end = self.count_to(high, false)?;
        let first = inside.saturating_sub(1);
        let last = (end + 1).min(self.rows);
        if last.saturating_sub(first) <= pixels * 2 {
            return self.samples(columns, first, last);
        }
        self.extents(columns, span, [inside, end])
    }

    /// The rows from `first` up to `end` of the scale and of `columns`.
    fn samples(&self, columns: &[usize], first: usize, end: usize) -> Result<Vec<f64>, Refusal> {
        let count = end.saturating_sub(first);
        let mut answer = vec![0.0, f64::from(u32::try_from(count).unwrap_or(u32::MAX))];
        answer.extend(self.scale.read(first, first + count)?);
        for column in columns {
            answer.extend(self.series[*column].values.samples(first, first + count)?);
        }
        Ok(answer)
    }

    /// The rows of each column of pixels, as places among all rows: its first and the one after its last.
    fn rows_of_pixels(&self, span: Span, inside: [usize; 2]) -> Result<Vec<[usize; 2]>, Refusal> {
        let pixels = span.pixels;
        let count = f64::from(u32::try_from(pixels).unwrap_or(1));
        let mut edges = (1..pixels)
            .map(|pixel| {
                let share = f64::from(u32::try_from(pixel).unwrap_or(0)) / count;
                self.count_to(span.at(share), self.direction < 0.0)
            })
            .collect::<Result<Vec<_>, Refusal>>()?;
        // A falling scale has the rows of the leftmost column of pixels last.
        let mut bounds = vec![inside[0]];
        if self.direction < 0.0 {
            edges.reverse();
        }
        bounds.extend(edges.iter().map(|edge| (*edge).clamp(inside[0], inside[1])));
        bounds.push(inside[1]);
        let mut rows: Vec<[usize; 2]> = bounds.windows(2).map(|pair| [pair[0], pair[1].max(pair[0])]).collect();
        if self.direction < 0.0 {
            rows.reverse();
        }
        Ok(rows)
    }

    /// The least and the greatest of each column of pixels, for each of `columns`.
    fn extents(&mut self, columns: &[usize], span: Span, inside: [usize; 2]) -> Result<Vec<f64>, Refusal> {
        let pixels = self.rows_of_pixels(span, inside)?;
        let width = u32::try_from(span.pixels).unwrap_or(u32::MAX);
        let mut answer = vec![1.0, f64::from(width)];
        let whole = inside[1] - inside[0] <= span.pixels * READ_WHOLE;
        for column in columns {
            let samples = if whole {
                Some(self.series[*column].values.samples(inside[0], inside[1])?)
            } else {
                None
            };
            let mut least = Vec::with_capacity(span.pixels);
            let mut greatest = Vec::with_capacity(span.pixels);
            for (pixel, [first, end]) in pixels.iter().copied().enumerate() {
                let extent = if first == end {
                    let middle = (f64::from(u32::try_from(pixel).unwrap_or(0)) + 0.5) / f64::from(width);
                    let value = self.value_at(*column, span.at(middle), span.logarithmic)?;
                    let mut extent = Extent::EMPTY;
                    extent.take(value);
                    extent
                } else if let Some(samples) = &samples {
                    let mut extent = Extent::EMPTY;
                    extent.take_all(&samples[first - inside[0]..end - inside[0]]);
                    extent
                } else {
                    let rows = self.rows;
                    self.series[*column].extent(first, end, rows)?
                };
                let empty = extent.is_empty();
                least.push(if empty { f64::NAN } else { extent.least });
                greatest.push(if empty { f64::NAN } else { extent.greatest });
            }
            answer.extend(least);
            answer.extend(greatest);
        }
        Ok(answer)
    }

    /// The least and the greatest value of the column `column`; none when it has no number.
    pub fn extent(&mut self, column: usize) -> Result<Option<[f64; 2]>, Refusal> {
        self.check(&[column])?;
        let rows = self.rows;
        let extent = self.series[column].extent(0, rows, rows)?;
        Ok((!extent.is_empty()).then_some([extent.least, extent.greatest]))
    }

    /// Where each of `columns` spends the scale: `least, greatest, lower, upper` for each, `NaN` when it has no number.
    /// Only a small share of the scale is spent under `lower` and over `upper`, which are values of the curve; with
    /// `logarithmic` the scale is measured in its logarithm.
    pub fn spread(&mut self, columns: &[usize], logarithmic: bool) -> Result<Vec<f64>, Refusal> {
        self.check(columns)?;
        let mut answer = Vec::with_capacity(columns.len() * 4);
        for column in columns {
            let spread = match self.measuring(*column, logarithmic)? {
                Measuring::Known(spread) => spread,
                Measuring::Due(measure) => {
                    let spread = measure.run()?;
                    self.keep(&measure, spread);
                    spread
                }
            };
            answer.extend(spread);
        }
        Ok(answer)
    }

    /// The spread of `column` when it is known, else what measures it from files of its own, without this store.
    pub(crate) fn measuring(&mut self, column: usize, logarithmic: bool) -> Result<Measuring, Refusal> {
        self.check(&[column])?;
        let known = self.spreads.get(&(column, logarithmic));
        if let Some((_, spread)) = known.filter(|(of, _)| *of == self.rows) {
            return Ok(Measuring::Known(*spread));
        }
        if let Some(spread) = self.kept(column, logarithmic) {
            self.spreads.insert((column, logarithmic), (self.rows, spread));
            return Ok(Measuring::Known(spread));
        }
        let Some(extent) = self.extent(column)? else {
            return Ok(Measuring::Known([f64::NAN; 4]));
        };
        let blocks = if self.rows > EXACT_ROWS {
            let level = (0..LEVELS)
                .find(|level| self.rows / Pyramid::samples_of(*level) <= MOST_BLOCKS)
                .unwrap_or(LEVELS - 1);
            Some(Blocks {
                extents: Numbers::open(ResultFolder::pyramid(&self.folder, column, level), &self.counted)?,
                index: Numbers::open(ResultFolder::index(&self.folder), &self.counted)?,
                size: Pyramid::samples_of(level),
            })
        } else {
            None
        };
        Ok(Measuring::Due(Measure {
            scale: Numbers::open(ResultFolder::scale(&self.folder), &self.counted)?,
            values: Numbers::open(ResultFolder::column(&self.folder, column), &self.counted)?,
            blocks,
            rows: self.rows,
            column,
            extent,
            logarithmic,
        }))
    }

    /// Keeps what `measure` found.
    pub(crate) fn keep(&mut self, measure: &Measure, spread: [f64; 4]) {
        let key = (measure.column, measure.logarithmic);
        self.spreads.insert(key, (measure.rows, spread));
        if self.is_kept(measure.column) {
            let rows = f64::from(u32::try_from(measure.rows).unwrap_or(u32::MAX));
            let numbers: Vec<u8> = std::iter::once(rows).chain(spread).flat_map(f64::to_le_bytes).collect();
            // What is kept only saves measuring again: a folder that cannot be written is measured at each opening.
            let path = ResultFolder::spread(&self.folder, measure.column, measure.logarithmic);
            let _unwritten = std::fs::write(path, numbers);
        }
    }

    /// Whether what is measured of `column` is kept beside the result: a column of the run that has ended, not one
    /// computed later, whose number another expression may take another day.
    fn is_kept(&self, column: usize) -> bool {
        self.manifest.state != ResultState::Running && column < self.manifest.columns()
    }

    /// What was kept of where `column` spends the scale, when it was made of the rows there are.
    fn kept(&self, column: usize, logarithmic: bool) -> Option<[f64; 4]> {
        if !self.is_kept(column) {
            return None;
        }
        let bytes = std::fs::read(ResultFolder::spread(&self.folder, column, logarithmic)).ok()?;
        let (chunks, _) = bytes.as_chunks::<8>();
        let numbers: Vec<f64> = chunks.iter().map(|chunk| f64::from_le_bytes(*chunk)).collect();
        match numbers[..] {
            [rows, least, greatest, lower, upper] if rows.to_bits() == (self.rows as f64).to_bits() => {
                Some([least, greatest, lower, upper])
            }
            _ => None,
        }
    }

    /// The rows from `first`, `count` of them: `n, x..., y of the first column..., y of the next...`.
    pub fn table(&self, columns: &[usize], first: usize, count: usize) -> Result<Vec<f64>, Refusal> {
        self.check(columns)?;
        let first = first.min(self.rows);
        let end = first.saturating_add(count.min(MOST_ROWS)).min(self.rows);
        let mut answer = vec![f64::from(u32::try_from(end - first).unwrap_or(u32::MAX))];
        answer.extend(self.scale.read(first, end)?);
        for column in columns {
            answer.extend(self.series[*column].values.told(first, end)?);
        }
        Ok(answer)
    }
}
