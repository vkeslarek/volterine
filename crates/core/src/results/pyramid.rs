//! The least and the greatest of every block of samples of a column: what lets a wide view be drawn without reading it all.

/// Samples in a block.
pub(crate) const BLOCK: usize = 16;

/// What is read of a sample on disk.
pub(crate) struct Sample;

impl Sample {
    /// The largest size of a number that an axis can still hold with room around it.
    const LARGEST: f64 = 1e300;

    /// `value` as an axis or a text may have it: a number without end is none, and one below the smallest normal number
    /// is zero.
    pub(crate) fn plain(value: f64) -> f64 {
        if value.abs() > Sample::LARGEST {
            f64::NAN
        } else if value.is_subnormal() {
            0.0
        } else {
            value
        }
    }
}

/// The least and the greatest of some samples; `least` above `greatest` means none was a number.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) struct Extent {
    /// The least.
    pub(crate) least: f64,
    /// The greatest.
    pub(crate) greatest: f64,
}

impl Extent {
    /// The extent of no sample.
    pub(crate) const EMPTY: Extent = Extent {
        least: f64::INFINITY,
        greatest: f64::NEG_INFINITY,
    };

    /// Takes a sample; one that is not a number is left out.
    pub(crate) fn take(&mut self, value: f64) {
        let value = Sample::plain(value);
        self.least = self.least.min(value);
        self.greatest = self.greatest.max(value);
    }

    /// Takes all samples of `values`.
    pub(crate) fn take_all(&mut self, values: &[f64]) {
        for value in values {
            self.take(*value);
        }
    }

    /// Takes another extent.
    pub(crate) fn join(&mut self, other: Extent) {
        self.least = self.least.min(other.least);
        self.greatest = self.greatest.max(other.greatest);
    }

    /// Whether no sample was a number.
    pub(crate) fn is_empty(self) -> bool {
        self.least > self.greatest
    }
}
