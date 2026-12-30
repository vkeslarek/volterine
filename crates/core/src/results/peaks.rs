//! How a live run keeps rows for a long screen: as an oscilloscope's peak detect does, the rows of each short time are
//! kept as what each column reached in it, so that the rows kept grow with the screen and not with what moves in it. And
//! the time the person watching asks to see, which decides it.

use std::sync::atomic::{AtomicU64, Ordering};

/// The parts a time asked to be kept is cut in. Each keeps three rows at most, so that all of them are under the most
/// rows a live run keeps.
const BUCKETS: f64 = 300_000.0;

/// The simulated time the person watching a run asks it to keep, said while it goes.
#[derive(Debug, Default)]
pub struct AskedSpan(AtomicU64);

impl AskedSpan {
    /// Asks for `seconds`.
    pub fn ask(&self, seconds: f64) {
        self.0.store(seconds.to_bits(), Ordering::Relaxed);
    }

    /// The seconds asked now; no time where none were.
    pub(crate) fn now(&self) -> f64 {
        f64::from_bits(self.0.load(Ordering::Relaxed))
    }

    /// The time whose rows are kept as one when `asked` seconds are, of a run that keeps `keeps` seconds by itself:
    /// none while no longer is asked, so that every row is kept.
    pub(crate) fn grain(asked: f64, keeps: f64) -> f64 {
        if asked > keeps { asked / BUCKETS } else { 0.0 }
    }
}

/// What a column reached in one bucket, each with the number of the row that did.
#[derive(Debug, Clone, Copy)]
struct Reach {
    /// The least; no number once a row had none.
    least: (f64, usize),
    /// The greatest.
    greatest: (f64, usize),
}

impl Reach {
    /// Of the first row alone.
    fn of(value: f64) -> Reach {
        Reach {
            least: (value, 0),
            greatest: (value, 0),
        }
    }

    /// Takes the value of the row `number`.
    fn take(&mut self, value: f64, number: usize) {
        if value < self.least.0 || (value.is_nan() && !self.least.0.is_nan()) {
            self.least = (value, number);
        }
        if value > self.greatest.0 || (self.greatest.0.is_nan() && !value.is_nan()) {
            self.greatest = (value, number);
        }
    }

    /// The two, the one reached first before.
    fn ordered(self) -> [f64; 2] {
        if self.least.1 <= self.greatest.1 {
            [self.least.0, self.greatest.0]
        } else {
            [self.greatest.0, self.least.0]
        }
    }
}

/// The rows of the bucket under way. A bucket of three rows or fewer is kept as it is; a fuller one as two rows of what
/// every column reached, in the order it did, and its last row.
#[derive(Debug, Default)]
pub(crate) struct RowPeaks {
    /// The time of one bucket.
    grain: f64,
    /// Which bucket.
    bucket: f64,
    /// The rows it took.
    count: usize,
    /// Its first three rows, one after another.
    first: Vec<f64>,
    /// Its last row.
    last: Vec<f64>,
    /// What each column reached.
    reached: Vec<Reach>,
    /// The rows to write now, one after another.
    pub(crate) ready: Vec<f64>,
}

impl RowPeaks {
    /// Takes the row `row`, whose time is at `scale`, with buckets of `grain` seconds, none keeping every row; `ready`
    /// then holds the rows to write now.
    pub(crate) fn take(&mut self, grain: f64, scale: usize, row: &[f64]) {
        self.ready.clear();
        let Some(at) = row.get(scale).copied() else {
            return;
        };
        if grain <= 0.0 {
            self.close(scale);
            self.ready.extend_from_slice(row);
            return;
        }
        let bucket = (at / grain).floor();
        if self.count > 0 && (bucket.to_bits() != self.bucket.to_bits() || grain.to_bits() != self.grain.to_bits()) {
            self.close(scale);
        }
        if self.count == 0 {
            (self.grain, self.bucket) = (grain, bucket);
            self.reached.clear();
            self.reached.extend(row.iter().map(|value| Reach::of(*value)));
        } else {
            for (reached, value) in self.reached.iter_mut().zip(row) {
                reached.take(*value, self.count);
            }
        }
        if self.count < 3 {
            self.first.extend_from_slice(row);
        }
        self.last.clear();
        self.last.extend_from_slice(row);
        self.count += 1;
    }

    /// Ends the bucket under way; `ready` then holds its rows.
    pub(crate) fn rest(&mut self, scale: usize) {
        self.ready.clear();
        self.close(scale);
    }

    /// Adds the rows of the bucket under way to those to write.
    fn close(&mut self, scale: usize) {
        let from = self.first.get(scale).copied();
        let to = self.last.get(scale).copied();
        match (self.count, from, to) {
            (4.., Some(from), Some(to)) => {
                for (side, at) in [from, f64::midpoint(from, to)].into_iter().enumerate() {
                    let row = self.reached.iter().enumerate();
                    self.ready.extend(
                        row.map(|(column, reached)| if column == scale { at } else { reached.ordered()[side] }),
                    );
                }
                self.ready.extend_from_slice(&self.last);
            }
            _ => self.ready.extend_from_slice(&self.first),
        }
        self.first.clear();
        self.count = 0;
    }
}
