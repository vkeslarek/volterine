//! Where a curve spends the length of its scale: the values under which and over which it stays only for a small share of
//! it. What tells a short peak from the rest of a curve.

/// The share of the scale left out at each end.
const SHARE: f64 = 0.005;
/// Bins of a histogram.
const BINS: usize = 1024;
/// Passes over the rows that narrow a bound: each by [`BINS`], so three tell it to a billionth of the range. One more
/// finds the values the curve has there.
pub(crate) const PASSES: usize = 3;

/// The length of the scale that a curve spends in each bin of a range of values, and below the range. A curve is the
/// straight lines between its rows.
struct Histogram {
    /// The start of the range.
    from: f64,
    /// Its end.
    to: f64,
    /// Length spent under `from`.
    below: f64,
    /// Length spent in a part of each bin.
    partial: Vec<f64>,
    /// Changes of the length for each unit of value, at the start of each bin that lines cross whole.
    density: Vec<f64>,
}

impl Histogram {
    /// An empty histogram of the values from `from` to `to`.
    fn over(from: f64, to: f64) -> Histogram {
        Histogram {
            from,
            to,
            below: 0.0,
            partial: vec![0.0; BINS],
            density: vec![0.0; BINS + 1],
        }
    }

    /// The width of a bin.
    fn width(&self) -> f64 {
        (self.to - self.from) / BINS as f64
    }

    /// The bin that holds `value`, which is in the range. A range too narrow to divide is one bin.
    fn bin(&self, value: f64) -> usize {
        if self.width() < f64::MIN_POSITIVE {
            return 0;
        }
        (((value - self.from) / self.width()) as usize).min(BINS - 1)
    }

    /// Takes a line from the value `low` up to `high` that spans `length` of the scale. Only ratios of lengths of values
    /// are taken, so that no line, however flat, makes a number without end.
    fn take(&mut self, low: f64, high: f64, length: f64) {
        if high <= self.from && low < self.from {
            self.below += length;
            return;
        }
        if low > self.to {
            return;
        }
        if high <= low {
            let bin = self.bin(low);
            self.partial[bin] += length;
            return;
        }
        let span = high - low;
        let (start, end) = (low.max(self.from), high.min(self.to));
        self.below += length * ((start - low) / span);
        let (first, last) = (self.bin(start), self.bin(end));
        if first == last {
            self.partial[first] += length * ((end - start) / span);
            return;
        }
        let (from, width) = (self.from, self.width());
        let edge = |bin: usize| from + bin as f64 * width;
        self.partial[first] += length * ((edge(first + 1) - start) / span);
        self.partial[last] += length * ((end - edge(last)) / span);
        // Bins crossed whole: the line is longer than each, so its length per value is within bounds.
        if last > first + 1 {
            let density = length / span;
            self.density[first + 1] += density;
            self.density[last] -= density;
        }
    }

    /// The bin where the length from the bottom reaches `target`, as its range; a point when the target is outside.
    fn reaching(&self, target: f64) -> (f64, f64) {
        let mut total = self.below;
        if total >= target {
            return (self.from, self.from);
        }
        let mut density = 0.0;
        for (bin, partial) in self.partial.iter().enumerate() {
            density += self.density[bin];
            total += partial + density * self.width();
            if total >= target {
                let start = self.from + bin as f64 * self.width();
                return (start, start + self.width());
            }
        }
        (self.to, self.to)
    }
}

/// The value a curve has that is nearest to one end of a window of values: of a row when one is there, else of a line
/// that passes through it.
struct Nearest {
    /// The window.
    from: f64,
    /// Its end.
    to: f64,
    /// Whether the greatest value is wanted, else the least.
    greatest: bool,
    /// The best row.
    row: Option<f64>,
    /// The best point of a line.
    line: Option<f64>,
}

impl Nearest {
    /// The search about the bin of `histogram`, with a bin of room at each side for what rounding moves.
    fn about(histogram: &Histogram, greatest: bool) -> Nearest {
        let room = histogram.width() * 2.0;
        Nearest {
            from: histogram.from - room,
            to: histogram.to + room,
            greatest,
            row: None,
            line: None,
        }
    }

    /// The better of `held` and `value`.
    fn better(&self, held: Option<f64>, value: f64) -> Option<f64> {
        Some(match held {
            None => value,
            Some(held) if self.greatest => held.max(value),
            Some(held) => held.min(value),
        })
    }

    /// Takes a line from the value `low` up to `high`, its ends rows.
    fn take(&mut self, low: f64, high: f64) {
        for row in [low, high] {
            if row >= self.from && row <= self.to {
                self.row = self.better(self.row, row);
            }
        }
        if high >= self.from && low <= self.to {
            let point = if self.greatest {
                high.min(self.to)
            } else {
                low.max(self.from)
            };
            self.line = self.better(self.line, point);
        }
    }

    /// The value found, or `otherwise`.
    fn value(&self, otherwise: f64) -> f64 {
        self.row.or(self.line).unwrap_or(otherwise)
    }
}

/// One line of a curve: its least and greatest value and the length of the scale it spans.
pub(crate) type Line = (f64, f64, f64);

/// The search for the two bounds of one column, narrowed pass by pass.
pub(crate) struct SpreadSearch {
    /// The logarithm of the scale is what is measured.
    logarithmic: bool,
    /// The length of the scale the rows span.
    length: f64,
    /// The lower bound's histogram.
    lower: Histogram,
    /// The upper bound's.
    upper: Histogram,
}

impl SpreadSearch {
    /// A search over the values from `least` to `greatest`, the length of each line in the logarithm of the scale when
    /// `logarithmic`.
    pub(crate) fn over(least: f64, greatest: f64, logarithmic: bool) -> SpreadSearch {
        SpreadSearch {
            logarithmic,
            length: 0.0,
            lower: Histogram::over(least, greatest),
            upper: Histogram::over(least, greatest),
        }
    }

    /// The length of the scale from `from` to `to` as it is measured.
    pub(crate) fn length_of(logarithmic: bool, from: f64, to: f64) -> f64 {
        if logarithmic {
            (to / from).ln().abs()
        } else {
            (to - from).abs()
        }
    }

    /// The lines between the rows of the scale `at` and their `values`: the least and the greatest of each, and the
    /// length of the scale it spans.
    pub(crate) fn lines<'rows>(
        logarithmic: bool,
        at: &'rows [f64],
        values: &'rows [f64],
    ) -> impl Iterator<Item = Line> + 'rows {
        at.windows(2).zip(values.windows(2)).filter_map(move |(places, ends)| {
            let length = SpreadSearch::length_of(logarithmic, places[0], places[1]);
            let numbers = length.is_finite() && ends[0].is_finite() && ends[1].is_finite();
            numbers.then(|| (ends[0].min(ends[1]), ends[0].max(ends[1]), length))
        })
    }

    /// Takes the lines between the rows of one pass.
    pub(crate) fn take(&mut self, at: &[f64], values: &[f64]) {
        for line in SpreadSearch::lines(self.logarithmic, at, values) {
            self.add(line);
        }
    }

    /// Takes one line of a pass: its least and greatest value and the length of the scale it spans.
    pub(crate) fn add(&mut self, (low, high, length): Line) {
        self.length += length;
        self.lower.take(low, high, length);
        self.upper.take(low, high, length);
    }

    /// Ends a pass: each histogram narrows to the bin of its bound, to be filled again.
    pub(crate) fn narrow(&mut self) {
        let (from, to) = self.lower.reaching(self.length * SHARE);
        self.lower = Histogram::over(from, to);
        let (from, to) = self.upper.reaching(self.length * (1.0 - SHARE));
        self.upper = Histogram::over(from, to);
        self.length = 0.0;
    }

    /// The last pass, which finds the values the curve has in the bins of the bounds.
    pub(crate) fn finish(self) -> Bounds {
        Bounds {
            lower: Nearest::about(&self.lower, false),
            upper: Nearest::about(&self.upper, true),
            search: self,
        }
    }
}

/// The last pass of a search.
pub(crate) struct Bounds {
    /// What was narrowed.
    search: SpreadSearch,
    /// The least value the curve has at the lower bound.
    lower: Nearest,
    /// The greatest at the upper.
    upper: Nearest,
}

impl Bounds {
    /// Takes the lines between the rows.
    pub(crate) fn take(&mut self, at: &[f64], values: &[f64]) {
        for line in SpreadSearch::lines(self.search.logarithmic, at, values) {
            self.add(line);
        }
    }

    /// Takes one line.
    pub(crate) fn add(&mut self, (low, high, _): Line) {
        self.lower.take(low, high);
        self.upper.take(low, high);
    }

    /// The lower and the upper bound, both values of the curve; those of `extent` where it has no line.
    pub(crate) fn found(&self, extent: [f64; 2]) -> [f64; 2] {
        let lower = self.lower.value(extent[0]);
        let upper = self.upper.value(extent[1]);
        [lower.min(upper), lower.max(upper)]
    }
}
