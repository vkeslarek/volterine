//! Measurements of a real curve over a range: averages, crossings and edges, each on the computed points with straight
//! lines between them.
//!
//! The levels of a curve are where it dwells: of each half of its values, the band it spends most time in, when that band
//! holds a clear share of the range and is not the outermost one; else the extreme. The troughs of a ringing are passed
//! through too quickly to count. A square wave that overshoots keeps
//! its flat levels, and a sine or a ramp keeps its extremes. An edge is a whole passage from 10 % to 90 % of the step
//! between the levels, or back; a falling edge is a rising one of the curve turned upside down.

/// The bands of a curve's values that its levels are looked for in.
const BANDS: usize = 256;
/// The share of the time of the range that a band must hold to be a level.
const DWELL: f64 = 0.05;
/// The last part of a range that a settled curve keeps within its band.
const TAIL: f64 = 0.1;

/// The rows of a curve in a range, the scale growing.
#[derive(Debug, Clone, PartialEq)]
pub struct Points {
    /// The scale.
    pub x: Vec<f64>,
    /// The curve.
    pub y: Vec<f64>,
}

/// One whole edge: when it passes 10 %, half and 90 % of its step.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Edge {
    /// Where it leaves the level it came from.
    pub start: f64,
    /// Where it is half way.
    pub middle: f64,
    /// Where it arrives.
    pub end: f64,
}

/// The two levels of a curve.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Levels {
    /// The lower.
    pub low: f64,
    /// The higher.
    pub high: f64,
}

impl Points {
    /// The rows of `y` on `x` between `range`, its ends on the straight line between rows; all rows without a range. A
    /// scale that falls is turned round.
    pub fn over(x: &[f64], y: &[f64], range: Option<[f64; 2]>) -> Result<Points, String> {
        let mut x = x.to_vec();
        let mut y = y.to_vec();
        if x.first() > x.last() {
            x.reverse();
            y.reverse();
        }
        let (Some(&first), Some(&last)) = (x.first(), x.last()) else {
            return Err("The result has no rows.".to_string());
        };
        let [from, to] = range.map_or([first, last], |[one, two]| [one.min(two), one.max(two)]);
        let (from, to) = (from.max(first), to.min(last));
        if from > to {
            return Err("The cursors are outside the curve.".to_string());
        }
        let start = x.partition_point(|at| *at < from);
        let stop = x.partition_point(|at| *at <= to);
        let mut points = Points {
            x: Vec::with_capacity(stop - start + 2),
            y: Vec::with_capacity(stop - start + 2),
        };
        let mut push = |at: f64, value: f64| {
            points.x.push(at);
            points.y.push(value);
        };
        let between = |place: usize, at: f64| {
            let share = (at - x[place - 1]) / (x[place] - x[place - 1]);
            y[place - 1] + (y[place] - y[place - 1]) * share
        };
        if start > 0 && x.get(start).is_some_and(|at| *at > from) {
            push(from, between(start, from));
        }
        for place in start..stop {
            push(x[place], y[place]);
        }
        if stop < x.len() && stop > 0 && x[stop - 1] < to {
            push(to, between(stop, to));
        }
        if let Some(place) = points.y.iter().position(|value| !value.is_finite()) {
            return Err(format!("The curve has no finite value at {:e}.", points.x[place]));
        }
        Ok(points)
    }

    /// The least value.
    pub fn minimum(&self) -> f64 {
        self.y.iter().copied().fold(f64::INFINITY, f64::min)
    }

    /// The greatest value.
    pub fn maximum(&self) -> f64 {
        self.y.iter().copied().fold(f64::NEG_INFINITY, f64::max)
    }

    /// The length of the range.
    fn width(&self) -> f64 {
        self.x.last().copied().unwrap_or(0.0) - self.x.first().copied().unwrap_or(0.0)
    }

    /// The segments as `(length, value at the start, value at the end)`.
    fn segments(&self) -> impl Iterator<Item = (f64, f64, f64)> + '_ {
        let pairs = self.x.windows(2).zip(self.y.windows(2));
        pairs.map(|(x, y)| (x[1] - x[0], y[0], y[1]))
    }

    /// The mean over the range, each row weighted by the length it stands for.
    pub fn mean(&self) -> Result<f64, String> {
        let sum: f64 = self
            .segments()
            .map(|(length, one, two)| length * (one + two) / 2.0)
            .sum();
        self.averaged(sum)
    }

    /// The root of the mean of the square, exact for straight lines between rows.
    pub fn rms(&self) -> Result<f64, String> {
        let square = |(length, one, two): (f64, f64, f64)| length * (one * one + one * two + two * two) / 3.0;
        let sum: f64 = self.segments().map(square).sum();
        self.averaged(sum).map(f64::sqrt)
    }

    /// `sum` over the length of the range.
    fn averaged(&self, sum: f64) -> Result<f64, String> {
        if self.width() > 0.0 {
            Ok(sum / self.width())
        } else {
            Err("The range has no length to take a mean over.".to_string())
        }
    }

    /// The value at `at`.
    pub fn value_at(&self, at: f64) -> Result<f64, String> {
        let after = self.x.partition_point(|each| *each < at);
        match (after, self.x.get(after)) {
            (_, Some(&here)) if here == at => Ok(self.y[after]),
            (0, _) | (_, None) => Err(format!("{at:e} is outside the curve.")),
            (_, Some(&here)) => {
                let share = (at - self.x[after - 1]) / (here - self.x[after - 1]);
                Ok(self.y[after - 1] + (self.y[after] - self.y[after - 1]) * share)
            }
        }
    }

    /// Where the curve passes `level`, either way, in order. A row on the level counts when the curve goes on across.
    pub fn crossings(&self, level: f64) -> Vec<f64> {
        let mut found = Vec::new();
        let mut last: Option<(f64, f64)> = None;
        let mut touched: Option<f64> = None;
        for (&at, &value) in self.x.iter().zip(&self.y) {
            let over = value - level;
            if over == 0.0 {
                touched.get_or_insert(at);
                continue;
            }
            if let Some((before, was)) = last
                && (was > 0.0) != (over > 0.0)
            {
                found.push(touched.unwrap_or_else(|| before + (at - before) * was / (was - over)));
            }
            last = Some((at, over));
            touched = None;
        }
        found
    }

    /// The levels the curve dwells at.
    pub fn levels(&self) -> Result<Levels, String> {
        let (least, greatest) = (self.minimum(), self.maximum());
        let span = greatest - least;
        if span <= 1e-9 * greatest.abs().max(least.abs()) || span <= 0.0 {
            return Err("The curve is flat in this range: it has no edges.".to_string());
        }
        let mut time = [0.0; BANDS];
        let mut held = [0.0; BANDS];
        let band = |value: f64| (((value - least) / span * BANDS as f64) as usize).min(BANDS - 1);
        for (length, one, two) in self.segments() {
            // A segment's time goes to the bands it passes, in equal shares.
            let (from, to) = (band(one.min(two)), band(one.max(two)));
            let share = length / (to - from + 1) as f64;
            for place in from..=to {
                time[place] += share;
                held[place] +=
                    share * (least + span * (place as f64 + 0.5) / BANDS as f64).clamp(one.min(two), one.max(two));
            }
        }
        let level = |from: usize, to: usize, extreme: f64| {
            let fullest = (from..to)
                .max_by(|one, two| time[*one].total_cmp(&time[*two]))
                .unwrap_or(from);
            let outermost = fullest == 0 || fullest == BANDS - 1;
            if outermost || time[fullest] <= DWELL * self.width() {
                extreme
            } else {
                held[fullest] / time[fullest]
            }
        };
        Ok(Levels {
            low: level(0, BANDS / 2, least),
            high: level(BANDS / 2, BANDS, greatest),
        })
    }

    /// The whole rising edges between `levels`.
    pub fn rises(&self, levels: Levels) -> Vec<Edge> {
        Points::rising(&self.x, self.y.iter().copied(), levels.low, levels.high)
    }

    /// The whole falling edges between `levels`: the rising ones of the curve turned upside down.
    pub fn falls(&self, levels: Levels) -> Vec<Edge> {
        Points::rising(&self.x, self.y.iter().map(|value| -value), -levels.high, -levels.low)
    }

    /// The rising edges of `y` on `x` from `low` to `high`.
    fn rising(x: &[f64], mut y: impl Iterator<Item = f64>, low: f64, high: f64) -> Vec<Edge> {
        let step = high - low;
        let marks = [low + 0.1 * step, low + 0.5 * step, low + 0.9 * step];
        let mut edges = Vec::new();
        let (mut start, mut middle) = (None, None);
        let Some(mut was) = y.next() else {
            return edges;
        };
        let pairs = x.windows(2).zip(y);
        for (at, value) in pairs {
            let passes = |mark: f64| was <= mark && value > mark;
            let place = |mark: f64| at[0] + (at[1] - at[0]) * (mark - was) / (value - was);
            if passes(marks[0]) {
                start = Some(place(marks[0]));
                middle = None;
            }
            if passes(marks[1]) && middle.is_none() {
                middle = start.map(|_| place(marks[1]));
            }
            if value >= marks[2]
                && was < marks[2]
                && let (Some(from), Some(half)) = (start, middle)
            {
                edges.push(Edge {
                    start: from,
                    middle: half,
                    end: place(marks[2]),
                });
                start = None;
                middle = None;
            }
            was = value;
        }
        edges
    }

    /// The first whole edge either way, by where it is half way.
    pub fn edges(&self) -> Result<Vec<Edge>, String> {
        let levels = self.levels()?;
        let mut edges = self.rises(levels);
        edges.extend(self.falls(levels));
        edges.sort_by(|one, two| one.middle.total_cmp(&two.middle));
        Ok(edges)
    }

    /// The length of the first rise, or of the first fall.
    pub fn transition(&self, falling: bool) -> Result<f64, String> {
        let levels = self.levels()?;
        let edges = if falling {
            self.falls(levels)
        } else {
            self.rises(levels)
        };
        let first = edges.first().ok_or_else(|| {
            let (way, from, to) = if falling { ("falls", 90, 10) } else { ("rises", 10, 90) };
            format!("The curve never {way} all the way from {from} % to {to} % of its levels in this range.")
        })?;
        Ok(first.end - first.start)
    }

    /// The edges that start the periods, rises when there are two, else falls, with the levels they were found between.
    fn periods(&self) -> Result<(Vec<Edge>, bool, Levels), String> {
        let levels = self.levels()?;
        let rises = self.rises(levels);
        if rises.len() >= 2 {
            return Ok((rises, false, levels));
        }
        let falls = self.falls(levels);
        if falls.len() >= 2 {
            return Ok((falls, true, levels));
        }
        Err("Less than one period in this range: it needs two edges the same way.".to_string())
    }

    /// The mean period.
    pub fn period(&self) -> Result<f64, String> {
        let (edges, _, _) = self.periods()?;
        let span = edges.last().map_or(0.0, |edge| edge.middle) - edges.first().map_or(0.0, |edge| edge.middle);
        Ok(span / (edges.len() - 1) as f64)
    }

    /// The share of the whole periods that the curve is high, in percent.
    pub fn duty(&self) -> Result<f64, String> {
        let (edges, falling, levels) = self.periods()?;
        let back = if falling {
            self.rises(levels)
        } else {
            self.falls(levels)
        };
        let mut first = 0.0;
        let mut whole = 0.0;
        for pair in edges.windows(2) {
            let turn = back
                .iter()
                .find(|edge| edge.middle > pair[0].middle && edge.middle < pair[1].middle);
            let turn = turn.ok_or_else(|| "A period has no edge back.".to_string())?;
            first += turn.middle - pair[0].middle;
            whole += pair[1].middle - pair[0].middle;
        }
        let share = 100.0 * first / whole;
        Ok(if falling { 100.0 - share } else { share })
    }

    /// The value the curve ends at, the mean of its last tenth, with the step from where it began; refused unless that
    /// tenth stays within `band` of the step around it.
    fn settled(&self, band: f64) -> Result<(f64, f64), String> {
        let begun = self.y.first().copied().unwrap_or(0.0);
        let end = self.x.last().copied().unwrap_or(0.0);
        let from = end - TAIL * self.width();
        let tail = Points::over(&self.x, &self.y, Some([from, end]))?;
        let last = tail.mean()?;
        let step = last - begun;
        if step.abs() <= 1e-9 * last.abs().max(begun.abs()) {
            return Err("There is no step: the curve ends where it starts.".to_string());
        }
        let allowed = band * step.abs();
        if tail.y.iter().any(|value| (value - last).abs() > allowed) {
            return Err("The curve has not settled by the end of this range: run for longer.".to_string());
        }
        Ok((last, step))
    }

    /// How far beyond its final value the curve goes, in percent of the step.
    pub fn overshoot(&self) -> Result<f64, String> {
        let (last, step) = self.settled(0.02)?;
        let beyond = self
            .y
            .iter()
            .map(|value| (value - last) * step.signum())
            .fold(0.0, f64::max);
        Ok(100.0 * beyond / step.abs())
    }

    /// How long after the start the curve stays within `percent` of the step around its final value.
    pub fn settling(&self, percent: f64) -> Result<f64, String> {
        if !(percent > 0.0 && percent < 100.0) {
            return Err("The band is a percentage between 0 and 100.".to_string());
        }
        let (last, step) = self.settled(percent / 100.0)?;
        let allowed = percent / 100.0 * step.abs();
        let outside = self.y.iter().rposition(|value| (value - last).abs() > allowed);
        let Some(place) = outside else {
            return Ok(0.0);
        };
        let (one, two) = (self.y[place], self.y.get(place + 1).copied().unwrap_or(last));
        let edge = last + allowed * (one - last).signum();
        let share = if two == one {
            1.0
        } else {
            ((edge - one) / (two - one)).clamp(0.0, 1.0)
        };
        let entered = self.x[place] + (self.x.get(place + 1).copied().unwrap_or(self.x[place]) - self.x[place]) * share;
        Ok(entered - self.x.first().copied().unwrap_or(0.0))
    }

    /// The root of the integral of the square of a noise density, a power law between rows, as white and 1/f noise
    /// are: exact on a logarithmic sweep.
    pub fn total_of_density(&self) -> f64 {
        let rows = self.x.windows(2).zip(self.y.windows(2));
        let power = rows.map(|(x, y)| {
            let (one, two) = (y[0] * y[0], y[1] * y[1]);
            let straight = (x[1] - x[0]) * (one + two) / 2.0;
            if !(x[0] > 0.0 && one > 0.0 && two > 0.0 && x[1] > x[0]) {
                return straight;
            }
            let slope = (two / one).ln() / (x[1] / x[0]).ln();
            if (slope + 1.0).abs() < 1e-9 {
                one * x[0] * (x[1] / x[0]).ln()
            } else {
                (two * x[1] - one * x[0]) / (slope + 1.0)
            }
        });
        power.sum::<f64>().sqrt()
    }
}
