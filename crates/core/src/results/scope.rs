//! What a scope asks of a result, one that grows included: the last instant before a place at which a signal crossed a
//! level, and what auto-set needs of the last rows. Both read the columns from their end and hold nothing.

use std::fs::File;
use std::path::{Path, PathBuf};
use std::sync::atomic::Ordering;

use serde::{Deserialize, Serialize};

use crate::host::positioned_read::PositionedRead;
use crate::refusal::Refusal;
use crate::results::ResultFolder;
use crate::results::framing::Framing;
use crate::results::reader::ResultReader;

/// The rows read at a time.
const CHUNK: usize = 8192;

/// The rows, from the last back, that auto-set looks at: all a live run keeps, so that a slow period is found.
const AUTO_ROWS: usize = 1_000_000;

/// The times its rows are kept as one that a period must be longer than to be told: a shorter one is of how the rows
/// were kept, not of the signal.
const PEAKS_TO_A_PERIOD: f64 = 8.0;

/// The share of what a signal spans that it must go below the middle before a rise through it counts.
const HYSTERESIS: f64 = 0.1;

/// Which crossing fires a trigger.
#[derive(Debug, Clone, Copy, PartialEq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Slope {
    /// From under the level to it or over.
    Rising,
    /// From over the level to it or under.
    Falling,
    /// Either of the two.
    Either,
}

/// A crossing asked of one column.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TriggerQuery {
    /// The project.
    pub directory: PathBuf,
    /// The analysis.
    pub analysis: String,
    /// The run the page knows.
    pub run: String,
    /// The column of the signal.
    pub column: usize,
    /// The level crossed.
    pub level: f64,
    /// Which way.
    pub slope: Slope,
    /// The place of the scale the crossing is at or before.
    pub before: f64,
    /// The earliest place it may be at.
    pub since: f64,
}

/// What auto-set asks: columns of one result, the first being the trigger's.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AutoQuery {
    /// The project.
    pub directory: PathBuf,
    /// The analysis.
    pub analysis: String,
    /// The run the page knows.
    pub run: String,
    /// The columns.
    pub columns: Vec<usize>,
    /// The earliest place of the scale that is measured.
    pub since: f64,
}

/// What the last rows hold.
#[derive(Debug, PartialEq, Serialize)]
pub struct Auto {
    /// The least and the greatest of each column to be on the screen, a rare peak left out; none for a column with no
    /// finite value there.
    pub spans: Vec<Option<[f64; 2]>>,
    /// The median time between two rises of the first column through its middle; none where it rose less than twice.
    pub period: Option<f64>,
    /// The least and the greatest of each column as they are, what the spans leave out among them.
    pub reaches: Vec<Option<[f64; 2]>>,
    /// Whether the signals had settled: the two halves of the time measured are framed alike.
    pub settled: bool,
}

/// A column of numbers read at any place.
struct Numbers {
    /// The file.
    file: File,
    /// Its path, for faults.
    path: PathBuf,
}

impl Numbers {
    /// Opens the file at `path`.
    fn open(path: PathBuf) -> Result<Numbers, Refusal> {
        let file = File::open(&path).map_err(|error| Refusal::file(&path, &error))?;
        Ok(Numbers { file, path })
    }

    /// The whole numbers it holds now.
    fn count(&self) -> Result<usize, Refusal> {
        let metadata = self
            .file
            .metadata()
            .map_err(|error| Refusal::file(&self.path, &error))?;
        Ok(usize::try_from(metadata.len() / 8).unwrap_or(usize::MAX))
    }

    /// The numbers from `first` up to `end`.
    fn read(&self, first: usize, end: usize) -> Result<Vec<f64>, Refusal> {
        let mut bytes = vec![0; (end - first) * 8];
        self.file
            .read_exact_from(&mut bytes, first as u64 * 8)
            .map_err(|error| Refusal::file(&self.path, &error))?;
        let (numbers, _) = bytes.as_chunks::<8>();
        Ok(numbers.iter().map(|each| f64::from_le_bytes(*each)).collect())
    }
}

/// The scale of a result and some of its columns, with the rows all of them hold.
struct Columns {
    /// The scale, which grows with the rows.
    scale: Numbers,
    /// The columns asked for.
    values: Vec<Numbers>,
    /// The rows.
    rows: usize,
}

impl Columns {
    /// The `columns` of the result in `folder`, as far as they are written now.
    fn open(folder: &Path, columns: &[usize]) -> Result<Columns, Refusal> {
        let scale = Numbers::open(ResultFolder::scale(folder))?;
        // The scale is written out after its columns, so that a row it counts has its values.
        let mut rows = scale.count()?;
        let values = columns
            .iter()
            .map(|column| Numbers::open(ResultFolder::column(folder, *column)))
            .collect::<Result<Vec<_>, _>>()?;
        for each in &values {
            rows = rows.min(each.count()?);
        }
        Ok(Columns { scale, values, rows })
    }

    /// The first row past the place `at`.
    fn past(&self, at: f64) -> Result<usize, Refusal> {
        let (mut low, mut high) = (0, self.rows);
        while low < high {
            let middle = low + (high - low) / 2;
            if self
                .scale
                .read(middle, middle + 1)?
                .first()
                .is_some_and(|held| *held <= at)
            {
                low = middle + 1;
            } else {
                high = middle;
            }
        }
        Ok(low)
    }
}

impl Slope {
    /// Whether going from `before` to `after` crosses `level` this way.
    fn crosses(self, before: f64, after: f64, level: f64) -> bool {
        let rises = before < level && after >= level;
        let falls = before > level && after <= level;
        match self {
            Slope::Rising => rises,
            Slope::Falling => falls,
            Slope::Either => rises || falls,
        }
    }
}

impl ResultReader {
    /// The place of the scale of the last crossing `query` asks for; none where there is none.
    pub fn trigger(&self, query: &TriggerQuery) -> Result<Option<f64>, Refusal> {
        let folder = ResultReader::named(&query.directory, &query.analysis, &query.run)?.0;
        let files = Columns::open(&folder, &[query.column])?;
        let mut end = files.past(query.before)?;
        while end > 1 {
            // A row is shared with the piece before it, so that a crossing between two pieces is seen.
            let first = end.saturating_sub(CHUNK);
            let places = files.scale.read(first, end)?;
            let values = files.values[0].read(first, end)?;
            self.counted
                .numbers
                .fetch_add(2 * places.len() as u64, Ordering::Relaxed);
            for row in (1..places.len()).rev() {
                let (left, right) = (values[row - 1], values[row]);
                if !query.slope.crosses(left, right, query.level) {
                    continue;
                }
                let share = (query.level - left) / (right - left);
                let at = places[row - 1] + (places[row] - places[row - 1]) * share;
                if at <= query.before {
                    return Ok((at >= query.since).then_some(at));
                }
            }
            if places.first().is_some_and(|place| *place < query.since) || first == 0 {
                break;
            }
            end = first + 1;
        }
        Ok(None)
    }

    /// What the last rows of the columns of `query` hold.
    pub fn auto(&self, query: &AutoQuery) -> Result<Auto, Refusal> {
        let (folder, manifest) = ResultReader::named(&query.directory, &query.analysis, &query.run)?;
        let peaks = manifest.peaks.filter(|peaks| peaks.reach(query.since));
        let grain = peaks.map_or(0.0, |peaks| peaks.grain);
        let files = Columns::open(&folder, &query.columns)?;
        let first = files.past(query.since)?.max(files.rows.saturating_sub(AUTO_ROWS));
        let places = files.scale.read(first, files.rows)?;
        let mut spans = Vec::new();
        let mut period = None;
        let mut settled = true;
        let mut reaches = Vec::new();
        for (number, column) in files.values.iter().enumerate() {
            let values = column.read(first, files.rows)?;
            let framing = Framing::of(&places, &values);
            let finite = values.iter().copied().filter(|value| value.is_finite());
            reaches.push(finite.fold(None, |reach: Option<[f64; 2]>, value| {
                let [least, greatest] = reach.unwrap_or([value, value]);
                Some([least.min(value), greatest.max(value)])
            }));
            spans.push(framing.map(|framing| framing.span));
            settled &= framing.is_none_or(|framing| framing.settled);
            if number == 0
                && let Some(Framing {
                    span: [least, greatest],
                    ..
                }) = framing
                && greatest > least
            {
                period = ResultReader::period(&places, &values, [least, greatest]);
            }
        }
        let period = period.filter(|period| *period > PEAKS_TO_A_PERIOD * grain);
        Ok(Auto {
            spans,
            period,
            reaches,
            settled,
        })
    }

    /// The median time between the rises of `values` through the middle of their span, which one spike or one crossing
    /// missed does not move.
    fn period(places: &[f64], values: &[f64], [least, greatest]: [f64; 2]) -> Option<f64> {
        let middle = f64::midpoint(least, greatest);
        let under = middle - (greatest - least) * HYSTERESIS;
        let mut armed = false;
        let mut rises = Vec::new();
        for (ends, steps) in places.windows(2).zip(values.windows(2)) {
            let (&[from, to], &[left, right]) = (ends, steps) else {
                continue;
            };
            armed |= left < under;
            if armed && right >= middle {
                armed = false;
                // Between the two rows, as the trigger is: a row away is much of a period that few rows are of.
                let share = (middle - left) / (right - left);
                rises.push(if share.is_finite() {
                    from + (to - from) * share
                } else {
                    to
                });
            }
        }
        let mut gaps: Vec<f64> = rises
            .windows(2)
            .filter_map(|pair| Some(pair.get(1)? - pair.first()?))
            .collect();
        gaps.sort_by(f64::total_cmp);
        let middle = gaps.len() / 2;
        match gaps.len() % 2 {
            0 => Some(f64::midpoint(*gaps.get(middle.checked_sub(1)?)?, *gaps.get(middle)?)),
            _ => gaps.get(middle).copied(),
        }
    }
}
