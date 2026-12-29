//! The histogram of a curve and the scatter of one against another, computed on every row of an ended run.
//!
//! One rule weighs both: a curve is the straight line between its rows, and each piece counts for the width of the
//! scale it takes (of the logarithm of a logarithmic scale). Rows that are uneven therefore change nothing.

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
        [self.from.first, self.from.second, self.to.first, self.to.second]
            .iter()
            .all(|value| value.is_finite())
    }

    /// The pieces between `rows`, cut to `range`, as wide as the scale or its logarithm.
    fn between(rows: &[Row], range: Option<[f64; 2]>, logarithmic: bool) -> Vec<Piece> {
        let measure = |at: f64| if logarithmic { at.ln() } else { at };
        rows.windows(2)
            .filter_map(|pair| {
                let &[from, to] = pair else { return None };
                let (from, to) = match range {
                    Some([low, high]) => Piece::cut(from, to, low.min(high), low.max(high))?,
                    None => (from, to),
                };
                let width = (measure(to.at) - measure(from.at)).abs();
                Some(Piece { from, to, width })
            })
            .collect()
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

impl Histogram {
    /// The bins of the first curve of `pieces`; none where it has no value anywhere.
    fn of(pieces: &[Piece], bins: usize) -> Option<Histogram> {
        let weighed = || pieces.iter().filter(|piece| piece.width > 0.0);
        let ends = || {
            weighed()
                .filter(|piece| piece.whole())
                .flat_map(|piece| [piece.from.first, piece.to.first])
        };
        let least = ends().reduce(f64::min)?;
        let greatest = ends().reduce(f64::max)?;
        // A curve that holds one value stands in the middle of a range around it.
        let spread = if greatest > least {
            0.0
        } else {
            least.abs().max(1.0) / 2.0
        };
        let (low, high) = (least - spread, greatest + spread);
        let step = (high - low) / bins as f64;
        let mut shares = vec![0.0; bins];
        let (mut total, mut gaps) = (0.0, 0.0);
        for piece in weighed() {
            total += piece.width;
            if !piece.whole() {
                gaps += piece.width;
                continue;
            }
            let bottom = piece.from.first.min(piece.to.first);
            let top = piece.from.first.max(piece.to.first);
            let place = |value: f64| (((value - low) / step) as usize).min(bins - 1);
            if top - bottom <= step * 1e-9 {
                shares[place(bottom)] += piece.width;
                continue;
            }
            let first = place(bottom);
            for (bin, share) in shares.iter_mut().enumerate().take(place(top) + 1).skip(first) {
                let left = low + step * bin as f64;
                let inside = (top.min(left + step) - bottom.max(left)).max(0.0);
                *share += piece.width * inside / (top - bottom);
            }
        }
        let filled = total - gaps;
        shares.iter_mut().for_each(|share| *share /= filled);
        Some(Histogram {
            low,
            high,
            shares,
            gaps: gaps / total,
        })
    }
}

impl Line {
    /// The line of the second curve of `pieces` against the first, integrated over each straight piece.
    fn of(pieces: &[Piece]) -> Option<Line> {
        let weighed = || pieces.iter().filter(|piece| piece.width > 0.0 && piece.whole());
        let total: f64 = weighed().map(|piece| piece.width).sum();
        let mean = |value: fn(Row) -> f64| {
            weighed()
                .map(|piece| piece.width * (value(piece.from) + value(piece.to)) / 2.0)
                .sum::<f64>()
                / total
        };
        let (middle_x, middle_y) = (mean(|row| row.first), mean(|row| row.second));
        let (mut xx, mut xy, mut yy) = (0.0, 0.0, 0.0);
        for piece in weighed() {
            let [a, b] = [piece.from.first - middle_x, piece.to.first - middle_x];
            let [c, d] = [piece.from.second - middle_y, piece.to.second - middle_y];
            xx += piece.width * (a * a + a * b + b * b) / 3.0;
            yy += piece.width * (c * c + c * d + d * d) / 3.0;
            xy += piece.width * ((a * c + b * d) / 3.0 + (a * d + b * c) / 6.0);
        }
        // What is left of a curve that does not move is rounding.
        let still = |moment: f64, middle: f64| moment <= total * (middle * 1e-12).powi(2);
        if total <= 0.0 || still(xx, middle_x) {
            return None;
        }
        let slope = xy / xx;
        Some(Line {
            slope,
            intercept: middle_y - slope * middle_x,
            correlation: (!still(yy, middle_y)).then(|| (xy / (xx * yy).sqrt()).clamp(-1.0, 1.0)),
        })
    }
}

impl Scatter {
    /// The points of `rows` within `range`, thinned to what a plot shows, and the line of `pieces`.
    fn of(rows: &[Row], range: Option<[f64; 2]>, pieces: &[Piece]) -> Scatter {
        let inside = |row: &&Row| {
            range.is_none_or(|[low, high]| row.at >= low.min(high) && row.at <= low.max(high))
                && row.first.is_finite()
                && row.second.is_finite()
        };
        let points = rows.iter().filter(inside).count();
        let every = points.div_ceil(MOST_POINTS).max(1);
        let (x, y) = rows
            .iter()
            .filter(inside)
            .step_by(every)
            .map(|row| (row.first, row.second))
            .unzip();
        Scatter {
            x,
            y,
            points,
            line: Line::of(pieces),
        }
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
        let read = |path: PathBuf| -> Result<Vec<f64>, Refusal> {
            let bytes = std::fs::read(&path).map_err(|error| Refusal::file(&path, &error))?;
            let (chunks, rest) = bytes.as_chunks::<8>();
            if chunks.len() != manifest.rows || !rest.is_empty() {
                return Err(Refusal::new("the result is damaged: run again."));
            }
            Ok(chunks.iter().map(|chunk| f64::from_le_bytes(*chunk)).collect())
        };
        let (&first, second) = match query.columns.as_slice() {
            [first] => (first, None),
            [first, second] => (first, Some(*second)),
            _ => return Err(Refusal::new("statistics are of one column or two")),
        };
        let scale = read(ResultFolder::scale(&folder))?;
        let across = read(ResultFolder::column(&folder, first))?;
        let up = second
            .map(|column| read(ResultFolder::column(&folder, column)))
            .transpose()?;
        let rows: Vec<Row> = scale
            .iter()
            .zip(&across)
            .enumerate()
            .map(|(place, (&at, &value))| Row {
                at,
                first: value,
                second: up.as_ref().map_or(value, |up| up[place]),
            })
            .collect();
        let range = query.from.zip(query.to).map(|(from, to)| [from, to]);
        let logarithmic = manifest.scale.as_ref().is_some_and(|scale| scale.logarithmic);
        let pieces = Piece::between(&rows, range, logarithmic);
        let nothing = || Statistics::Reason("The curve has no value over the range.".to_string());
        Ok(match second {
            None => Histogram::of(&pieces, query.bins.clamp(1, MOST_BINS)).map_or_else(nothing, Statistics::Histogram),
            Some(_) => {
                let scatter = Scatter::of(&rows, range, &pieces);
                if scatter.points == 0 {
                    nothing()
                } else {
                    Statistics::Scatter(scatter)
                }
            }
        })
    }
}
