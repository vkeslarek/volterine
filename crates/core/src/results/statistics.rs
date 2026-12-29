//! The histogram of a curve and the scatter of one against another, computed on every row of an ended run.
//!
//! The files are read a piece at a time, so that the memory it takes does not grow with the rows.
//!
//! One rule weighs both: a curve is the straight line between its rows, and each piece counts for the width of the
//! scale it takes (of the logarithm of a logarithmic scale). Rows that are uneven therefore change nothing.

use std::io::Read;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use crate::refusal::Refusal;
use crate::results::ResultFolder;
use crate::results::manifest::{Manifest, ResultState};
use crate::results::reader::ResultReader;

/// The most bins of a histogram.
const MOST_BINS: usize = 500;

/// The most points of a scatter that a plot is given.
const MOST_POINTS: usize = 4000;

/// What is asked of the columns of a result.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct StatisticsQuery {
    /// The project.
    pub directory: PathBuf,
    /// The analysis.
    pub analysis: String,
    /// The run the page knows.
    pub run: String,
    /// The curve of a histogram; the horizontal and the vertical one of a scatter.
    pub columns: Vec<usize>,
    /// How many bins a histogram has.
    #[serde(default)]
    pub bins: usize,
    /// The left end of the range; the whole run without both ends.
    #[serde(default)]
    pub from: Option<f64>,
    /// Its right end.
    #[serde(default)]
    pub to: Option<f64>,
}

/// The bins of a curve.
#[derive(Debug, PartialEq, Serialize)]
pub struct Histogram {
    /// The left edge of the first bin.
    pub low: f64,
    /// The right edge of the last.
    pub high: f64,
    /// The share of the scale in each bin: they add to 1.
    pub shares: Vec<f64>,
    /// The share of the scale where the curve has no value, left out of the bins.
    pub gaps: f64,
}

/// The least squares line of a scatter.
#[derive(Debug, PartialEq, Serialize)]
pub struct Line {
    /// Its rise for each unit of the horizontal curve.
    pub slope: f64,
    /// Its height at zero.
    pub intercept: f64,
    /// The correlation; none where the vertical curve does not move.
    pub correlation: Option<f64>,
}

/// One curve against another.
#[derive(Debug, PartialEq, Serialize)]
pub struct Scatter {
    /// The horizontal values of the points given.
    pub x: Vec<f64>,
    /// Their vertical values.
    pub y: Vec<f64>,
    /// How many points there are, given or not.
    pub points: usize,
    /// None where the horizontal curve does not move.
    pub line: Option<Line>,
}

/// What a plot of statistics is given.
#[derive(Debug, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Statistics {
    /// Bins.
    Histogram(Histogram),
    /// Points.
    Scatter(Scatter),
    /// There is nothing to draw, and why.
    Reason(String),
}

/// The rows read at a time.
const CHUNK: usize = 8192;

/// A row of the scale with the values of the curves asked: one, or two.
#[derive(Debug, Clone, Copy)]
struct Row {
    /// The place of the scale.
    at: f64,
    /// The value of the first curve.
    first: f64,
    /// The value of the second; of the first where there is one.
    second: f64,
}

impl Row {
    /// Whether both curves have a value.
    fn whole(&self) -> bool {
        self.first.is_finite() && self.second.is_finite()
    }
}

/// A piece of the curves between two rows, and the width of the scale it takes.
#[derive(Debug, Clone, Copy)]
struct Piece {
    /// The row it starts at.
    from: Row,
    /// The row it ends at.
    to: Row,
    /// The width of the scale between them.
    width: f64,
}

impl Piece {
    /// Whether both curves have values at both ends.
    fn whole(&self) -> bool {
        self.from.whole() && self.to.whole()
    }

    /// The part of the line from `from` to `to` that lies from `low` to `high`; none outside.
    fn cut(from: Row, to: Row, low: f64, high: f64) -> Option<(Row, Row)> {
        if from.at.max(to.at) < low || from.at.min(to.at) > high {
            return None;
        }
        let at = |place: f64| {
            let share = (place - from.at) / (to.at - from.at);
            let value = |left: f64, right: f64| left + (right - left) * share;
            Row {
                at: place,
                first: value(from.first, to.first),
                second: value(from.second, to.second),
            }
        };
        let held = |row: Row| {
            if row.at < low {
                at(low)
            } else if row.at > high {
                at(high)
            } else {
                row
            }
        };
        Some((held(from), held(to)))
    }
}

/// The columns of one request, read from the start as often as asked.
struct Scan {
    /// The files of the scale, the first curve and, of a scatter, the second.
    files: Vec<PathBuf>,
    /// The rows each holds.
    rows: usize,
    /// The ends of the range, the lower first; none for the whole run.
    range: Option<[f64; 2]>,
    /// Whether a piece is as wide as the logarithm of the scale.
    logarithmic: bool,
}

impl Scan {
    /// Gives `seen` each row in order.
    fn rows(&self, mut seen: impl FnMut(Row)) -> Result<(), Refusal> {
        let damaged = || Refusal::new("the result is damaged: run again.");
        let mut open = Vec::with_capacity(self.files.len());
        for path in &self.files {
            let file = std::fs::File::open(path).map_err(|error| Refusal::file(path, &error))?;
            let length = file.metadata().map_err(|error| Refusal::file(path, &error))?.len();
            if length != 8 * self.rows as u64 {
                return Err(damaged());
            }
            open.push(file);
        }
        let mut buffers = vec![vec![0_u8; 8 * CHUNK]; open.len()];
        let mut left = self.rows;
        while left > 0 {
            let count = left.min(CHUNK);
            for (file, buffer) in open.iter_mut().zip(&mut buffers) {
                file.read_exact(&mut buffer[..8 * count]).map_err(|_| damaged())?;
            }
            for place in 0..count {
                let value = |column: usize| {
                    let mut bytes = [0; 8];
                    bytes.copy_from_slice(&buffers[column][8 * place..8 * place + 8]);
                    f64::from_le_bytes(bytes)
                };
                let first = value(1);
                let second = if buffers.len() > 2 { value(2) } else { first };
                seen(Row {
                    at: value(0),
                    first,
                    second,
                });
            }
            left -= count;
        }
        Ok(())
    }

    /// Gives `seen` each piece between two rows, cut to the range.
    fn pieces(&self, mut seen: impl FnMut(Piece)) -> Result<(), Refusal> {
        let measure = |at: f64| if self.logarithmic { at.ln() } else { at };
        let mut before: Option<Row> = None;
        self.rows(|row| {
            let Some(from) = before.replace(row) else { return };
            let cut = match self.range {
                Some([low, high]) => Piece::cut(from, row, low, high),
                None => Some((from, row)),
            };
            if let Some((from, to)) = cut {
                let width = (measure(to.at) - measure(from.at)).abs();
                seen(Piece { from, to, width });
            }
        })
    }

    /// Whether `row` is in the range and has its values.
    fn holds(&self, row: &Row) -> bool {
        self.range.is_none_or(|[low, high]| row.at >= low && row.at <= high) && row.whole()
    }
}

impl Histogram {
    /// The bins of the first curve of `scan`; none where it has no value anywhere.
    fn of(scan: &Scan, bins: usize) -> Result<Option<Histogram>, Refusal> {
        let (mut least, mut greatest) = (f64::INFINITY, f64::NEG_INFINITY);
        let (mut total, mut gaps) = (0.0, 0.0);
        scan.pieces(|piece| {
            if piece.width <= 0.0 {
                return;
            }
            total += piece.width;
            if piece.whole() {
                least = least.min(piece.from.first).min(piece.to.first);
                greatest = greatest.max(piece.from.first).max(piece.to.first);
            } else {
                gaps += piece.width;
            }
        })?;
        if least > greatest {
            return Ok(None);
        }
        // A curve that holds one value stands in the middle of a range around it.
        let spread = if greatest > least {
            0.0
        } else {
            least.abs().max(1.0) / 2.0
        };
        let (low, high) = (least - spread, greatest + spread);
        let step = (high - low) / bins as f64;
        let mut shares = vec![0.0; bins];
        scan.pieces(|piece| {
            if piece.width <= 0.0 || !piece.whole() {
                return;
            }
            let bottom = piece.from.first.min(piece.to.first);
            let top = piece.from.first.max(piece.to.first);
            let place = |value: f64| (((value - low) / step) as usize).min(bins - 1);
            if top - bottom <= step * 1e-9 {
                shares[place(bottom)] += piece.width;
                return;
            }
            let first = place(bottom);
            for (bin, share) in shares.iter_mut().enumerate().take(place(top) + 1).skip(first) {
                let left = low + step * bin as f64;
                let inside = (top.min(left + step) - bottom.max(left)).max(0.0);
                *share += piece.width * inside / (top - bottom);
            }
        })?;
        let filled = total - gaps;
        shares.iter_mut().for_each(|share| *share /= filled);
        Ok(Some(Histogram {
            low,
            high,
            shares,
            gaps: gaps / total,
        }))
    }
}

impl Line {
    /// The line of the second curve of `scan` against the first, integrated over each straight piece.
    fn of(scan: &Scan) -> Result<Option<Line>, Refusal> {
        let (mut total, mut sum_x, mut sum_y) = (0.0, 0.0, 0.0);
        let weighed = |piece: &Piece| piece.width > 0.0 && piece.whole();
        scan.pieces(|piece| {
            if weighed(&piece) {
                total += piece.width;
                sum_x += piece.width * (piece.from.first + piece.to.first) / 2.0;
                sum_y += piece.width * (piece.from.second + piece.to.second) / 2.0;
            }
        })?;
        let (middle_x, middle_y) = (sum_x / total, sum_y / total);
        let (mut xx, mut xy, mut yy) = (0.0, 0.0, 0.0);
        scan.pieces(|piece| {
            if weighed(&piece) {
                let [a, b] = [piece.from.first - middle_x, piece.to.first - middle_x];
                let [c, d] = [piece.from.second - middle_y, piece.to.second - middle_y];
                xx += piece.width * (a * a + a * b + b * b) / 3.0;
                yy += piece.width * (c * c + c * d + d * d) / 3.0;
                xy += piece.width * ((a * c + b * d) / 3.0 + (a * d + b * c) / 6.0);
            }
        })?;
        // What is left of a curve that does not move is rounding.
        let still = |moment: f64, middle: f64| moment <= total * (middle * 1e-12).powi(2);
        if total <= 0.0 || still(xx, middle_x) {
            return Ok(None);
        }
        let slope = xy / xx;
        Ok(Some(Line {
            slope,
            intercept: middle_y - slope * middle_x,
            correlation: (!still(yy, middle_y)).then(|| (xy / (xx * yy).sqrt()).clamp(-1.0, 1.0)),
        }))
    }
}

/// The rows of one stretch of a thinned scatter that reach furthest, each with its number: least and greatest of each
/// curve, so that a peak of one row is among the points.
#[derive(Debug, Default, Clone, Copy)]
struct Reach([Option<(usize, Row)>; 4]);

impl Reach {
    /// Takes the row of number `number` where it reaches further than those held.
    fn take(&mut self, number: usize, row: Row) {
        let further = [
            |new: &Row, old: &Row| new.first < old.first,
            |new: &Row, old: &Row| new.first > old.first,
            |new: &Row, old: &Row| new.second < old.second,
            |new: &Row, old: &Row| new.second > old.second,
        ];
        for (held, further) in self.0.iter_mut().zip(further) {
            if held.is_none_or(|(_, old)| further(&row, &old)) {
                *held = Some((number, row));
            }
        }
    }

    /// Gives its points to `x` and `y` in the order of the rows, each once, and holds none.
    fn give(&mut self, x: &mut Vec<f64>, y: &mut Vec<f64>) {
        let mut held: Vec<(usize, Row)> = self.0.iter().flatten().copied().collect();
        held.sort_unstable_by_key(|(number, _)| *number);
        held.dedup_by_key(|(number, _)| *number);
        for (_, row) in held {
            x.push(row.first);
            y.push(row.second);
        }
        *self = Reach::default();
    }
}

impl Scatter {
    /// The points of `scan`, thinned to what a plot shows, and their line.
    fn of(scan: &Scan) -> Result<Scatter, Refusal> {
        let mut points = 0;
        scan.rows(|row| points += usize::from(scan.holds(&row)))?;
        let (mut x, mut y) = (Vec::new(), Vec::new());
        let stretch = if points > MOST_POINTS {
            points.div_ceil(MOST_POINTS / 4)
        } else {
            1
        };
        let (mut reach, mut number) = (Reach::default(), 0);
        scan.rows(|row| {
            if scan.holds(&row) {
                reach.take(number, row);
                number += 1;
                if number % stretch == 0 {
                    reach.give(&mut x, &mut y);
                }
            }
        })?;
        reach.give(&mut x, &mut y);
        if points == 0 {
            // A range between two rows holds no row, and the curves still have values over it: those of its ends.
            let mut ends: Option<(Row, Row)> = None;
            scan.pieces(|piece| {
                if piece.whole() {
                    let start = ends.map_or(piece.from, |(start, _)| start);
                    ends = Some((start, piece.to));
                }
            })?;
            if let Some((from, to)) = ends {
                (x, y) = (vec![from.first, to.first], vec![from.second, to.second]);
                points = 2;
            }
        }
        Ok(Scatter {
            x,
            y,
            points,
            line: Line::of(scan)?,
        })
    }
}

impl ResultReader {
    /// The histogram of the one column of `query`, or the scatter of its two.
    pub fn statistics(&self, query: &StatisticsQuery) -> Result<Statistics, Refusal> {
        let folder = ResultFolder::of(&query.directory, &query.analysis);
        let manifest = Manifest::read(&folder)?.ok_or_else(|| Refusal::new("the result is gone"))?;
        if manifest.run != query.run {
            return Err(Refusal::new("the result was replaced by another run"));
        }
        if manifest.state == ResultState::Running {
            return Ok(Statistics::Reason("Counted when the run ends.".to_string()));
        }
        if !(1..=2).contains(&query.columns.len()) {
            return Err(Refusal::new("statistics are of one column or two"));
        }
        let mut files = vec![ResultFolder::scale(&folder)];
        files.extend(
            query
                .columns
                .iter()
                .map(|column| ResultFolder::column(&folder, *column)),
        );
        let scan = Scan {
            files,
            rows: manifest.rows,
            range: query.from.zip(query.to).map(|(from, to)| [from.min(to), from.max(to)]),
            logarithmic: manifest.scale.as_ref().is_some_and(|scale| scale.logarithmic),
        };
        let nothing = || Statistics::Reason("The curve has no value over the range.".to_string());
        Ok(if query.columns.len() == 1 {
            Histogram::of(&scan, query.bins.clamp(1, MOST_BINS))?.map_or_else(nothing, Statistics::Histogram)
        } else {
            let scatter = Scatter::of(&scan)?;
            if scatter.points == 0 {
                nothing()
            } else {
                Statistics::Scatter(scatter)
            }
        })
    }
}
