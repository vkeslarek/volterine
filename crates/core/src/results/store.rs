//! Answers what of a result a view sees: the samples of a span, or the least and the greatest of each of its columns of
//! pixels. The samples stay on disk; of the pyramids and of the index of the scale only what a view needs is read.

use std::cell::RefCell;
use std::collections::HashMap;
use std::fs::File;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use crate::host::positioned_read::PositionedRead;
use crate::refusal::Refusal;
use crate::results::ResultFolder;
use crate::results::column_writer::ColumnWriter;
use crate::results::derived::Answered;
use crate::results::gathering::{Chunk, Run, Which};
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

/// Numbers of the index and of the pyramids read at once and held.
const PAGE: usize = 64;

/// The pages held of a store, 64 MB, past which a window starts with none.
const MOST_PAGES: usize = 1 << 17;

/// The most places of rows of columns of pixels a store holds: plots that move together look for the same ones.
const MOST_VIEWS: usize = 4;

/// Rows up to which where a curve spends the scale is measured on the rows themselves.
const EXACT_ROWS: usize = 1 << 18;

/// The most blocks of a pyramid that a longer curve is measured on.
const MOST_BLOCKS: usize = 1 << 20;

/// The share of the range of a curve that a block may span and still be measured as a line: less than an axis shows.
const FLAT: f64 = 1.0 / 256.0;

/// Blocks between two that are measured on their rows under which theirs are read with them.
const NEAR: usize = 16;

/// What is read of the files of results, counted.
#[derive(Debug, Default)]
pub(crate) struct Counts {
    /// The numbers.
    pub(crate) numbers: AtomicU64,
    /// The reads of the disk.
    pub(crate) reads: AtomicU64,
}

/// The counts that the files of a result share.
pub(crate) type Read = Arc<Counts>;

/// The pages held of a file, by place: a view that moves or is zoomed asks for much of what the one before it did.
#[derive(Default)]
struct Pages {
    /// The pages, none where nothing was asked.
    held: Vec<Option<Box<[f64]>>>,
    /// How many there are.
    count: usize,
}

/// A file of 64-bit numbers.
struct Numbers {
    /// The file.
    file: Arc<File>,
    /// Its path, for faults.
    path: PathBuf,
    /// Where what is read of it is counted.
    counted: Read,
    /// The pages held of it, when they are.
    pages: Option<RefCell<Pages>>,
    /// What was gathered of it for the window being made: each run by its first number.
    gathered: RefCell<Vec<(usize, Vec<f64>)>>,
}

impl Numbers {
    /// Opens the file at `path`.
    fn open(path: PathBuf, counted: &Read) -> Result<Numbers, Refusal> {
        let file = Arc::new(File::open(&path).map_err(|error| Refusal::file(&path, &error))?);
        let counted = Arc::clone(counted);
        Ok(Numbers {
            file,
            path,
            counted,
            pages: None,
            gathered: RefCell::default(),
        })
    }

    /// Opens the file at `path`, what is read of it held in memory.
    fn paged(path: PathBuf, counted: &Read) -> Result<Numbers, Refusal> {
        let pages = Some(RefCell::default());
        Numbers::open(path, counted).map(|numbers| Numbers { pages, ..numbers })
    }

    /// How many pages are held of it.
    fn pages(&self) -> usize {
        self.pages.as_ref().map_or(0, |pages| pages.borrow().count)
    }

    /// Lets the pages go.
    fn forget(&self) {
        if let Some(pages) = &self.pages {
            pages.take();
        }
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
        let mut numbers = Vec::with_capacity(end.saturating_sub(first));
        self.visit(first, end, |piece| numbers.extend_from_slice(piece))?;
        Ok(numbers)
    }

    /// The number at `place`.
    fn number(&self, place: usize) -> Result<Option<f64>, Refusal> {
        let mut number = None;
        self.visit(place, place + 1, |piece| number = piece.first().copied())?;
        Ok(number)
    }

    /// Hands the numbers from `first` up to `end` to `take`, a piece of pairs at a time when `first` is even.
    fn visit(&self, first: usize, end: usize, mut take: impl FnMut(&[f64])) -> Result<(), Refusal> {
        let Some(pages) = &self.pages else {
            take(&self.fetched(first, end)?);
            return Ok(());
        };
        let mut pages = pages.borrow_mut();
        let mut at = first;
        while at < end {
            let (place, start) = (at / PAGE, at / PAGE * PAGE);
            let to = (end - start).min(PAGE);
            if pages.held.len() <= place {
                pages.held.resize_with(place + 1, || None);
            }
            // A page read while the result was growing may end before what is asked of it now.
            if pages.held[place].as_ref().is_none_or(|page| page.len() < to) {
                let page = self.fetched(start, (start + PAGE).min(self.count()?.max(start + to)))?;
                if pages.held[place].replace(page.into()).is_none() {
                    pages.count += 1;
                }
            }
            if let Some(page) = &pages.held[place] {
                take(&page[at - start..to]);
            }
            at = start + to;
        }
        Ok(())
    }

    /// What of the numbers from `first` up to `end` was gathered, when all of them were.
    fn taken(&self, first: usize, end: usize) -> Option<Vec<f64>> {
        let gathered = self.gathered.borrow();
        let after = gathered.partition_point(|(start, _)| *start <= first);
        // Runs of two looks may overlap.
        gathered[..after].iter().rev().take(4).find_map(|(start, numbers)| {
            numbers
                .get(first - start..end.checked_sub(*start)?)
                .map(<[f64]>::to_vec)
        })
    }

    /// Keeps a run that was gathered.
    fn hold(&self, first: usize, numbers: Vec<f64>) {
        let mut gathered = self.gathered.borrow_mut();
        let place = gathered.partition_point(|(start, _)| *start <= first);
        gathered.insert(place, (first, numbers));
    }

    /// The runs that must be read for the `ranges` to be in memory; of a file held by pages, whole pages.
    fn missing(&self, which: Which, ranges: Vec<[usize; 2]>) -> Result<Vec<Run>, Refusal> {
        let count = self.count()?;
        let mut wanted = Vec::with_capacity(ranges.len());
        for [first, end] in ranges {
            let end = end.min(count);
            if first >= end {
                continue;
            }
            if let Some(pages) = &self.pages {
                let pages = pages.borrow();
                for place in first / PAGE..end.div_ceil(PAGE) {
                    let [start, stop] = [place * PAGE, ((place + 1) * PAGE).min(count)];
                    let whole =
                        |page: &Option<Box<[f64]>>| page.as_ref().is_some_and(|page| page.len() >= stop - start);
                    if !pages.held.get(place).is_some_and(whole) && self.taken(start, stop).is_none() {
                        wanted.push([start, stop]);
                    }
                }
            } else if self.taken(first, end).is_none() {
                wanted.push([first, end]);
            }
        }
        let run = |[first, end]: [usize; 2]| Run {
            which,
            file: Arc::clone(&self.file),
            path: self.path.clone(),
            first,
            end,
        };
        Ok(Run::joined(wanted).into_iter().map(run).collect())
    }

    /// The numbers from `first` up to `end`, gathered or else from the disk.
    fn fetched(&self, first: usize, end: usize) -> Result<Vec<f64>, Refusal> {
        if let Some(numbers) = self.taken(first, end) {
            return Ok(numbers);
        }
        let mut bytes = vec![0; end.saturating_sub(first) * 8];
        let offset = u64::try_from(first).unwrap_or(u64::MAX).saturating_mul(8);
        self.file
            .read_exact_from(&mut bytes, offset)
            .map_err(|error| Refusal::file(&self.path, &error))?;
        let (chunks, _) = bytes.as_chunks::<8>();
        self.counted.numbers.fetch_add(chunks.len() as u64, Ordering::Relaxed);
        self.counted.reads.fetch_add(1, Ordering::Relaxed);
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

/// A part of what an extent is read from.
enum Piece {
    /// Rows of the samples.
    Rows(usize, usize),
    /// Blocks of a level.
    Blocks {
        /// The level.
        level: usize,
        /// The first block.
        start: usize,
        /// The one after the last.
        stop: usize,
    },
}

/// One column with its pyramid, of which only what a view needs is read.
struct Series {
    /// The samples.
    values: Numbers,
    /// The extents of whole blocks on disk, level by level. A result of an earlier build that could not be given the
    /// coarser ones has fewer, and is read through those it has.
    levels: Vec<Numbers>,
    /// The whole blocks each level had at the last look.
    whole: [usize; LEVELS],
    /// The block of samples read last: its place and its samples.
    cached: Option<(usize, Vec<f64>)>,
}

impl Series {
    /// The column `number` in `folder`.
    fn open(folder: &Path, number: usize, counted: &Read) -> Result<Series, Refusal> {
        let levels = (0..LEVELS).map(|level| ResultFolder::pyramid(folder, number, level));
        Ok(Series {
            values: Numbers::open(ResultFolder::column(folder, number), counted)?,
            levels: levels
                .enumerate()
                .take_while(|(level, path)| *level == 0 || path.exists())
                .map(|(_, path)| Numbers::paged(path, counted))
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

    /// What the extent of the samples from `first` up to `end` is read from: the whole blocks of the levels under
    /// `levels`, the coarsest first, and what is left at either end from finer ones and at last from the rows.
    fn pieces(&self, first: usize, end: usize, levels: usize, found: &mut Vec<Piece>) {
        if first >= end {
            return;
        }
        let Some(level) = levels.checked_sub(1) else {
            found.push(Piece::Rows(first, end));
            return;
        };
        let size = Pyramid::samples_of(level);
        let start = first.div_ceil(size);
        let stop = (end / size).min(self.whole[level]);
        if start >= stop {
            self.pieces(first, end, level, found);
            return;
        }
        self.pieces(first, start * size, level, found);
        found.push(Piece::Blocks { level, start, stop });
        self.pieces(stop * size, end, level, found);
    }

    /// Takes into `extent` the samples from `first` up to `end`, read through the levels under `levels`.
    fn take_range(
        &mut self,
        extent: &mut Extent,
        first: usize,
        end: usize,
        rows: usize,
        levels: usize,
    ) -> Result<(), Refusal> {
        let mut pieces = Vec::new();
        self.pieces(first, end, levels, &mut pieces);
        for piece in pieces {
            let (level, start, stop) = match piece {
                Piece::Rows(first, end) => {
                    self.take_rows(extent, first, end, rows)?;
                    continue;
                }
                Piece::Blocks { level, start, stop } => (level, start, stop),
            };
            let size = Pyramid::samples_of(level);
            let (mut at, mut unplain) = (start * size, Vec::new());
            self.levels[level].visit(start * 2, stop * 2, |piece| {
                let (pairs, _) = piece.as_chunks::<2>();
                for &[least, greatest] in pairs {
                    let block = Extent { least, greatest };
                    if block.is_plain() {
                        extent.join(block);
                    } else {
                        unplain.push(at);
                    }
                    at += size;
                }
            })?;
            // A block written with a number without end is worked out again from what is finer.
            for at in unplain {
                self.take_range(extent, at, at + size, rows, level)?;
            }
        }
        Ok(())
    }

    /// The extent of the samples from `first` up to `end`.
    fn extent(&mut self, first: usize, end: usize, rows: usize) -> Result<Extent, Refusal> {
        let mut extent = Extent::EMPTY;
        self.take_range(&mut extent, first, end, rows, LEVELS)?;
        Ok(extent)
    }
}

/// Every sixteenth value of the scale, on disk, read by pages as a search needs them.
struct Index {
    /// The file.
    file: Numbers,
    /// The entries there are for the rows seen.
    entries: usize,
}

impl Index {
    /// How many entries stand before the first that is not `within`.
    fn count(&self, within: impl Fn(&f64) -> bool) -> Result<usize, Refusal> {
        let (mut low, mut high) = (0, self.entries);
        while low < high {
            let middle = low + (high - low) / 2;
            if self.file.number(middle)?.is_some_and(|number| within(&number)) {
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
    Due(Box<Measure>),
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

/// What a long curve is measured on.
#[derive(Default)]
struct Held {
    /// The blocks that hardly move, each as one line.
    lines: Vec<Line>,
    /// The rows of the others, as the first and the last of each stretch, read at each pass.
    stretches: Vec<[usize; 2]>,
}

/// The measure of one column: it reads from files it opened itself, so that nothing waits for it. A short curve is
/// measured on its rows. Of a long one the blocks of its pyramid that hardly move are taken as lines, and the rows are
/// read where it moves: a block that a pulse crosses does not say for how long.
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
        let mut search = SpreadSearch::over(least, greatest);
        let held = match &self.blocks {
            Some(blocks) => self.held(blocks, FLAT * (greatest - least))?,
            None => Held {
                lines: Vec::new(),
                stretches: vec![[0, self.rows - 1]],
            },
        };
        for pass in 0..PASSES {
            if pass > 0 {
                search.narrow();
            }
            self.pass(&held, |line| search.add(line))?;
        }
        search.narrow();
        let mut bounds = search.finish();
        self.pass(&held, |line| bounds.add(line))?;
        let [lower, upper] = bounds.found(self.extent);
        Ok([least, greatest, lower, upper])
    }

    /// Hands every line of the curve to `take`.
    fn pass(&self, held: &Held, mut take: impl FnMut(Line)) -> Result<(), Refusal> {
        held.lines.iter().copied().for_each(&mut take);
        held.stretches
            .iter()
            .try_for_each(|stretch| self.stretch(*stretch, &mut take))
    }

    /// The blocks of a long curve that span no more than `flat`, and the rows of the others and after the last.
    fn held(&self, blocks: &Blocks, flat: f64) -> Result<Held, Refusal> {
        let count = self.rows / blocks.size;
        let pairs = blocks.extents.read(0, count * 2)?;
        let entries = blocks.index.read(0, self.rows.div_ceil(BLOCK))?;
        let place = |block: usize| entries.get(block * blocks.size / BLOCK).copied();
        let (pairs, _) = pairs.as_chunks::<2>();
        let mut held = Held::default();
        // The lines there were at the end of the last stretch: those after it are let go when it goes on over them.
        let mut since = 0;
        for (number, &[least, greatest]) in pairs.iter().enumerate() {
            let block = Extent { least, greatest };
            let next = place(number + 1).filter(|_| block.is_empty() || (block.is_plain() && greatest - least <= flat));
            if let (Some(from), Some(to)) = (place(number), next) {
                let length = SpreadSearch::length_of(self.logarithmic, from, to);
                if !block.is_empty() && length.is_finite() {
                    held.lines.push((least, greatest, length));
                }
                continue;
            }
            let first = number * blocks.size;
            let last = (first + blocks.size).min(self.rows - 1);
            match held.stretches.last_mut() {
                Some(stretch) if first <= stretch[1] + NEAR * blocks.size => {
                    held.lines.truncate(since);
                    stretch[1] = last;
                }
                _ => held.stretches.push([first, last]),
            }
            since = held.lines.len();
        }
        held.stretches
            .push([(count * blocks.size).min(self.rows - 1), self.rows - 1]);
        // Few rows are read once and kept.
        if held.stretches.iter().map(|[first, last]| last - first).sum::<usize>() <= EXACT_ROWS {
            for stretch in std::mem::take(&mut held.stretches) {
                self.stretch(stretch, &mut |line| held.lines.push(line))?;
            }
        }
        Ok(held)
    }

    /// Hands the lines between the rows from the first to the last of a stretch to `take`, read a piece at a time.
    fn stretch(&self, [mut first, last]: [usize; 2], take: &mut impl FnMut(Line)) -> Result<(), Refusal> {
        while first < last {
            let end = (first + CHUNK).min(last);
            let at = self.scale.read(first, end + 1)?;
            let values = self.values.samples(first, end + 1)?;
            SpreadSearch::lines(self.logarithmic, &at, &values).for_each(&mut *take);
            first = end;
        }
        Ok(())
    }
}

/// The rows of the columns of pixels of a view.
struct View {
    /// What it spans.
    span: Span,
    /// The rows there were in the result.
    rows: usize,
    /// The first row of each column of pixels, and the one after its last.
    pixels: Arc<[[usize; 2]]>,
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
    /// The last views looked for.
    views: Vec<View>,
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
    /// Whether it reads the files in `folder`.
    pub(crate) fn is_at(&self, folder: &Path) -> bool {
        self.folder == folder
    }

    /// The store of the result in `folder`.
    pub fn open(folder: &Path, manifest: Manifest) -> Result<ResultStore, Refusal> {
        ResultStore::counted(folder, manifest, &Read::default())
    }

    /// How many numbers were read of its files so far.
    pub fn numbers_read(&self) -> u64 {
        self.counted.numbers.load(Ordering::SeqCst)
    }

    /// How many reads of the disk they took.
    pub fn reads_made(&self) -> u64 {
        self.counted.reads.load(Ordering::SeqCst)
    }

    /// Opens the result in `folder`, whose manifest is `manifest`.
    pub(crate) fn counted(folder: &Path, manifest: Manifest, counted: &Read) -> Result<ResultStore, Refusal> {
        if manifest.state != ResultState::Running {
            ResultStore::complete(folder, &manifest);
        }
        let series = (0..manifest.columns())
            .map(|column| Series::open(folder, column, counted))
            .collect::<Result<Vec<_>, Refusal>>()?;
        let mut store = ResultStore {
            folder: folder.to_path_buf(),
            manifest,
            scale: Numbers::open(ResultFolder::scale(folder), counted)?,
            index: Index {
                file: Numbers::paged(ResultFolder::index(folder), counted)?,
                entries: 0,
            },
            counted: Arc::clone(counted),
            views: Vec::new(),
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

    /// Makes the coarser levels of the pyramids of a result that an earlier build saved without them, once. Where they
    /// cannot be written, as in a folder that is only read, the result is read through what it has.
    fn complete(folder: &Path, manifest: &Manifest) {
        for column in 0..manifest.columns() {
            let lacks = (1..LEVELS).any(|level| !ResultFolder::pyramid(folder, column, level).exists());
            if lacks {
                let _unwritten = Pyramid::coarsen(folder, column);
            }
        }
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
        let Some([start, end]) = self.sixteen(within)? else {
            return Ok(0);
        };
        let block = self.scale.read(start, end)?;
        Ok(start + block.partition_point(within))
    }

    /// The rows of the scale among which the first that is not `within` stands, as the index tells; none when it is the
    /// first of all.
    fn sixteen(&self, within: impl Fn(&f64) -> bool) -> Result<Option<[usize; 2]>, Refusal> {
        let entries = self.index.count(within)?;
        Ok((entries > 0).then(|| {
            let start = (entries - 1) * BLOCK;
            [start, (start + BLOCK).min(self.rows)]
        }))
    }

    /// The rows of the scale that are read to count those at or before `at`: see [`ResultStore::count_to`].
    fn block_of(&self, at: f64, before: bool) -> Result<Option<[usize; 2]>, Refusal> {
        let sign = self.direction;
        self.sixteen(|value| {
            if before {
                sign * value < sign * at
            } else {
                sign * value <= sign * at
            }
        })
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

    /// Lets every page go when there are too many.
    pub(crate) fn make_room(&self) {
        let levels = self.series.iter().flat_map(|series| &series.levels);
        let files = || levels.clone().chain([&self.index.file]);
        if files().map(Numbers::pages).sum::<usize>() > MOST_PAGES {
            files().for_each(Numbers::forget);
        }
    }

    /// The file `which` of the result.
    fn file(&self, which: Which) -> &Numbers {
        match which {
            Which::Scale => &self.scale,
            Which::Index => &self.index.file,
            Which::Values(column) => &self.series[column].values,
            Which::Level(column, level) => &self.series[column].levels[level],
        }
    }

    /// Every file of the result, each with its name.
    fn files(&self) -> impl Iterator<Item = (Which, &Numbers)> {
        let columns = self.series.iter().enumerate().flat_map(|(column, series)| {
            let levels = series.levels.iter().enumerate();
            let levels = levels.map(move |(level, file)| (Which::Level(column, level), file));
            levels.chain([(Which::Values(column), &series.values)])
        });
        columns.chain([(Which::Scale, &self.scale), (Which::Index, &self.index.file)])
    }

    /// Takes the chunks read for a window while it is looked at.
    pub(crate) fn hold(&self, chunks: Vec<Chunk>) {
        for chunk in chunks {
            self.file(chunk.which).hold(chunk.first, chunk.numbers);
        }
    }

    /// Gives the chunks back to the window they were read for: another may be looked for meanwhile.
    pub(crate) fn give_back(&self) -> Vec<Chunk> {
        let chunks = self.files().flat_map(|(which, file)| {
            let gathered = file.gathered.take().into_iter();
            gathered.map(move |(first, numbers)| Chunk { which, first, numbers })
        });
        chunks.collect()
    }

    /// The reads to make before the window of `span` can be made from memory; none when it can. It is asked again after
    /// they were made, for what they tell where to look: the index, then the scale, then the columns.
    pub(crate) fn wanted(&mut self, columns: &[usize], span: Span) -> Result<Vec<Run>, Refusal> {
        let (span, inside, rows) = self.seen(columns, span)?;
        let [first, last] = rows;
        if last.saturating_sub(first) <= span.pixels * 2 {
            let mut runs = self.scale.missing(Which::Scale, vec![rows])?;
            for column in columns {
                let values = &self.series[*column].values;
                runs.extend(values.missing(Which::Values(*column), vec![rows])?);
            }
            return Ok(runs);
        }
        // The index is gathered where a column of pixels falls on each of its pages, which the searches then read all of.
        let index = [(inside[0] / BLOCK).saturating_sub(1), inside[1] / BLOCK + 1];
        if index[1] - index[0] <= span.pixels * PAGE {
            let runs = self.index.file.missing(Which::Index, vec![index])?;
            if !runs.is_empty() {
                return Ok(runs);
            }
        }
        let held = self
            .views
            .iter()
            .any(|view| view.span == span && view.rows == self.rows);
        if !held {
            let count = f64::from(u32::try_from(span.pixels).unwrap_or(1));
            let mut blocks = Vec::with_capacity(span.pixels);
            for pixel in 1..span.pixels {
                let share = f64::from(u32::try_from(pixel).unwrap_or(0)) / count;
                blocks.extend(self.block_of(span.at(share), self.direction < 0.0)?);
            }
            let runs = self.scale.missing(Which::Scale, blocks)?;
            if !runs.is_empty() {
                return Ok(runs);
            }
        }
        let pixels = self.rows_of_pixels(span, inside)?;
        let whole = inside[1] - inside[0] <= span.pixels * READ_WHOLE;
        let mut runs = Vec::new();
        for column in columns {
            let series = &self.series[*column];
            let mut samples = Vec::new();
            let mut levels: [Vec<[usize; 2]>; LEVELS] = Default::default();
            if whole {
                samples.push(inside);
            } else {
                let mut pieces = Vec::new();
                for &[first, end] in pixels.iter() {
                    series.pieces(first, end, LEVELS, &mut pieces);
                }
                for piece in pieces {
                    match piece {
                        Piece::Rows(first, end) => {
                            let block = [first / BLOCK * BLOCK, end.div_ceil(BLOCK) * BLOCK];
                            samples.push([block[0], block[1].min(self.rows)]);
                        }
                        Piece::Blocks { level, start, stop } => levels[level].push([start * 2, stop * 2]),
                    }
                }
            }
            runs.extend(series.values.missing(Which::Values(*column), samples)?);
            for (level, (file, ranges)) in series.levels.iter().zip(levels).enumerate() {
                runs.extend(file.missing(Which::Level(*column, level), ranges)?);
            }
        }
        Ok(runs)
    }

    /// The span a window is made of, the rows it sees and those it reads.
    fn seen(&mut self, columns: &[usize], span: Span) -> Result<(Span, [usize; 2], [usize; 2]), Refusal> {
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
        Ok((span, [inside, end], [first, last]))
    }

    /// The window of `span`, made of what was gathered for it.
    pub(crate) fn made(&mut self, columns: &[usize], span: Span) -> Result<Vec<f64>, Refusal> {
        let (span, inside, [first, last]) = self.seen(columns, span)?;
        if last.saturating_sub(first) <= span.pixels * 2 {
            self.samples(columns, first, last)
        } else {
            self.extents(columns, span, inside)
        }
    }

    /// What a view of `span` sees of `columns`. With fewer than two rows for each column of pixels the answer is
    /// `0, n, x..., y of the first..., y of the next...`; else `1, pixels, least..., greatest..., least..., ...`, where a
    /// column of pixels without a row has the value of the line that crosses it.
    pub fn window(&mut self, columns: &[usize], span: Span) -> Result<Vec<f64>, Refusal> {
        self.make_room();
        loop {
            let runs = self.wanted(columns, span)?;
            if runs.is_empty() {
                let answer = self.made(columns, span);
                self.give_back();
                return answer;
            }
            self.hold(Run::read_all(&runs, &self.counted)?);
        }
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
    fn rows_of_pixels(&mut self, span: Span, inside: [usize; 2]) -> Result<Arc<[[usize; 2]]>, Refusal> {
        let held = self
            .views
            .iter()
            .find(|view| view.span == span && view.rows == self.rows);
        if let Some(view) = held {
            return Ok(Arc::clone(&view.pixels));
        }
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
        let found: Arc<[[usize; 2]]> = rows.into();
        if self.views.len() >= MOST_VIEWS {
            self.views.remove(0);
        }
        self.views.push(View {
            span,
            rows: self.rows,
            pixels: Arc::clone(&found),
        });
        Ok(found)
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
            let levels = self.series[column].levels.len();
            let level = (0..levels)
                .find(|level| self.rows / Pyramid::samples_of(*level) <= MOST_BLOCKS)
                .unwrap_or(levels - 1);
            Some(Blocks {
                extents: Numbers::open(ResultFolder::pyramid(&self.folder, column, level), &self.counted)?,
                index: Numbers::open(ResultFolder::index(&self.folder), &self.counted)?,
                size: Pyramid::samples_of(level),
            })
        } else {
            None
        };
        Ok(Measuring::Due(Box::new(Measure {
            scale: Numbers::open(ResultFolder::scale(&self.folder), &self.counted)?,
            values: Numbers::open(ResultFolder::column(&self.folder, column), &self.counted)?,
            blocks,
            rows: self.rows,
            column,
            extent,
            logarithmic,
        })))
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
