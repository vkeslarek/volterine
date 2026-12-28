//! Where a curve spends the length of its scale: the values under which and over which it stays only for a small share of
//! it. What tells a short peak from the rest of a curve.

/// The share of the scale left out at each end.
const SHARE: f64 = 0.005;
/// Bins of a histogram.
const BINS: usize = 1024;
/// Passes over the rows: each narrows the bin of a bound by [`BINS`], so three tell it to a billionth of the range.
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

    /// The bin that holds `value`, which is in the range.
    fn bin(&self, value: f64) -> usize {
        (((value - self.from) / self.width()) as usize).min(BINS - 1)
    }

    /// Takes a line from the value `low` up to `high` that spans `length` of the scale.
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
        let density = length / (high - low);
        let (start, end) = (low.max(self.from), high.min(self.to));
        self.below += (start - low) * density;
        let (first, last) = (self.bin(start), self.bin(end));
        if first == last {
            self.partial[first] += (end - start) * density;
            return;
        }
        let edge = |bin: usize| self.from + bin as f64 * self.width();
        let (head, tail) = (edge(first + 1) - start, end - edge(last));
        self.partial[first] += head * density;
        self.partial[last] += tail * density;
        self.density[first + 1] += density;
        self.density[last] -= density;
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

    /// Takes the lines between the rows of the scale `at` and their `values`.
    pub(crate) fn take(&mut self, at: &[f64], values: &[f64]) {
        for (places, ends) in at.windows(2).zip(values.windows(2)) {
            let length = if self.logarithmic {
                (places[1] / places[0]).ln().abs()
            } else {
                (places[1] - places[0]).abs()
            };
            let (low, high) = (ends[0].min(ends[1]), ends[0].max(ends[1]));
            if length.is_finite() && low.is_finite() && high.is_finite() && ends[0].is_finite() && ends[1].is_finite() {
                self.length += length;
                self.lower.take(low, high, length);
                self.upper.take(low, high, length);
            }
        }
    }

    /// Ends a pass: each histogram narrows to the bin of its bound, to be filled again.
    pub(crate) fn narrow(&mut self) {
        let (from, to) = self.lower.reaching(self.length * SHARE);
        self.lower = Histogram::over(from, to);
        let (from, to) = self.upper.reaching(self.length * (1.0 - SHARE));
        self.upper = Histogram::over(from, to);
        self.length = 0.0;
    }

    /// The lower and the upper bound after the passes.
    pub(crate) fn bounds(&self) -> [f64; 2] {
        let middle = |histogram: &Histogram| histogram.from + (histogram.to - histogram.from) / 2.0;
        [middle(&self.lower), middle(&self.upper)]
    }
}
